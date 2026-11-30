import dns from 'node:dns/promises';
import net from 'node:net';

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata.google.internal',
  'metadata',
]);

function ipv4ToInt(ip: string): number {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((p) => Number.isNaN(p) || p < 0 || p > 255)) {
    return -1;
  }
  return ((parts[0] << 24) >>> 0) + (parts[1] << 16) + (parts[2] << 8) + parts[3];
}

function inCidr4(ipInt: number, base: string, maskBits: number): boolean {
  const baseInt = ipv4ToInt(base);
  if (ipInt < 0 || baseInt < 0) return true;
  const mask = maskBits === 0 ? 0 : (~0 << (32 - maskBits)) >>> 0;
  return (ipInt & mask) === (baseInt & mask);
}

export function isBlockedIp(rawIp: string): boolean {
  const ip = rawIp.trim().toLowerCase();
  if (!ip) return true;

  if (ip.startsWith('::ffff:')) {
    const v4Part = ip.slice('::ffff:'.length);
    if (net.isIPv4(v4Part)) {
      return isBlockedIp(v4Part);
    }
  }

  if (net.isIPv4(ip)) {
    const ipInt = ipv4ToInt(ip);
    if (ipInt < 0) return true;
    return (
      inCidr4(ipInt, '0.0.0.0', 8) ||
      inCidr4(ipInt, '10.0.0.0', 8) ||
      inCidr4(ipInt, '100.64.0.0', 10) ||
      inCidr4(ipInt, '127.0.0.0', 8) ||
      inCidr4(ipInt, '169.254.0.0', 16) ||
      inCidr4(ipInt, '172.16.0.0', 12) ||
      inCidr4(ipInt, '192.0.0.0', 24) ||
      inCidr4(ipInt, '192.0.2.0', 24) ||
      inCidr4(ipInt, '192.168.0.0', 16) ||
      inCidr4(ipInt, '198.18.0.0', 15) ||
      inCidr4(ipInt, '198.51.100.0', 24) ||
      inCidr4(ipInt, '203.0.113.0', 24) ||
      inCidr4(ipInt, '224.0.0.0', 4) ||
      inCidr4(ipInt, '240.0.0.0', 4)
    );
  }

  if (net.isIPv6(ip)) {
    if (ip === '::' || ip === '::1') return true;
    if (ip.startsWith('fc') || ip.startsWith('fd')) return true; // fc00::/7 ULA
    if (ip.startsWith('fe8') || ip.startsWith('fe9') || ip.startsWith('fea') || ip.startsWith('feb')) {
      return true; // fe80::/10 link-local
    }
    if (ip.startsWith('ff')) return true; // ff00::/8 multicast
    return false;
  }

  return true;
}

export async function validateAndNormalizeUrl(rawInput: string): Promise<URL> {
  const trimmed = rawInput.trim();
  if (!trimmed || trimmed.length > 2048) {
    throw new Error('La dirección web no es válida.');
  }

  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(withProtocol);
  } catch {
    throw new Error('Formato de dirección web inválido.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Solo se permiten direcciones http o https.');
  }

  if (parsed.username || parsed.password) {
    throw new Error('No se permiten credenciales en la dirección web.');
  }

  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    BLOCKED_HOSTNAMES.has(host) ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost')
  ) {
    throw new Error('Dirección de red local o reservada no permitida.');
  }

  if (net.isIP(host)) {
    if (isBlockedIp(host)) {
      throw new Error('Dirección IP privada o reservada no permitida.');
    }
    return parsed;
  }

  let addresses: Array<{ address: string; family: number }>;
  try {
    addresses = await dns.lookup(host, { all: true });
  } catch {
    throw new Error(`No se pudo encontrar el sitio "${host}". Verifica la dirección.`);
  }

  if (!addresses.length || addresses.some((a) => isBlockedIp(a.address))) {
    throw new Error('El sitio apunta a una red privada o no permitida.');
  }

  return parsed;
}

const MAX_BYTES = 4 * 1024 * 1024;
const REQUEST_TIMEOUT_MS = 12000;
const MAX_REDIRECTS = 5;

export async function safeFetchPage(rawUrl: string): Promise<{
  finalUrl: string;
  html: string;
  contentType: string;
}> {
  let currentUrl = await validateAndNormalizeUrl(rawUrl);

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    let response: Response;
    try {
      response = await fetch(currentUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
          Accept: 'text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.5',
          'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8',
        },
      });
    } catch (err) {
      clearTimeout(timer);
      const message =
        err instanceof Error && err.name === 'AbortError'
          ? 'El sitio tardó demasiado en responder.'
          : 'No se pudo conectar con el sitio web.';
      throw new Error(message);
    }

    clearTimeout(timer);

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location) {
        throw new Error('Redirección inválida del sitio web.');
      }
      const nextUrl = new URL(location, currentUrl);
      currentUrl = await validateAndNormalizeUrl(nextUrl.toString());
      continue;
    }

    if (!response.ok) {
      if (response.status === 403 || response.status === 401) {
        throw new Error(
          `Este sitio bloqueó la lectura directa (${response.status}). Prueba buscar el tema en el buscador.`,
        );
      }
      if (response.status === 404) {
        throw new Error('La página solicitada no existe (404).');
      }
      throw new Error(`El sitio devolvió un error (${response.status}).`);
    }

    const contentType = (response.headers.get('content-type') || 'text/html').toLowerCase();
    if (
      !contentType.includes('text/html') &&
      !contentType.includes('application/xhtml') &&
      !contentType.includes('text/plain')
    ) {
      throw new Error('Este enlace apunta a un archivo descargable y no a una página web.');
    }

    const reader = response.body?.getReader();
    if (!reader) {
      const text = await response.text();
      return { finalUrl: currentUrl.toString(), html: text.slice(0, MAX_BYTES), contentType };
    }

    const chunks: Uint8Array[] = [];
    let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (total > MAX_BYTES) {
          await reader.cancel();
          break;
        }
        chunks.push(value);
      }
    }

    const combined = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      combined.set(chunk, offset);
      offset += chunk.byteLength;
    }

    const decoder = new TextDecoder('utf-8', { fatal: false });
    const html = decoder.decode(combined);
    return { finalUrl: currentUrl.toString(), html, contentType };
  }

  throw new Error('Demasiadas redirecciones al intentar abrir el sitio.');
}

export async function safeFetchText(rawUrl: string, maxBytes = 2 * 1024 * 1024): Promise<string> {
  let currentUrl = await validateAndNormalizeUrl(rawUrl);

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    let response: Response;
    try {
      response = await fetch(currentUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
          Accept: 'text/vtt,text/plain,application/json,application/xml,text/xml,*/*;q=0.5',
          'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8',
        },
      });
    } catch {
      clearTimeout(timer);
      throw new Error('No se pudieron descargar los subtítulos.');
    }

    clearTimeout(timer);

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location) throw new Error('Redirección inválida.');
      const nextUrl = new URL(location, currentUrl);
      currentUrl = await validateAndNormalizeUrl(nextUrl.toString());
      continue;
    }

    if (!response.ok) {
      throw new Error(`No se pudieron obtener los subtítulos (${response.status}).`);
    }

    const text = await response.text();
    return text.slice(0, maxBytes);
  }

  throw new Error('Demasiadas redirecciones al descargar subtítulos.');
}
