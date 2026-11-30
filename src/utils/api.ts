export async function fetchApiJson<T>(endpoint: string, payload: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new Error(
      'No se pudo conectar con el servidor de ClaroWeb. Verifica tu conexión e intenta de nuevo.',
    );
  }

  const rawText = await response.text();
  const trimmed = rawText.trimStart();

  if (!trimmed) {
    throw new Error(
      response.ok
        ? 'El servidor devolvió una respuesta vacía.'
        : `El servidor respondió con un error (${response.status}).`,
    );
  }

  if (trimmed.startsWith('<')) {
    throw new Error(
      `El servidor devolvió una página HTML en lugar de datos (${response.status}). Pulsa Reintentar o recarga el navegador.`,
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error(
      'La respuesta del servidor no tiene formato JSON válido. Pulsa Reintentar.',
    );
  }

  if (!response.ok) {
    const errObj = parsed as { error?: string } | null;
    throw new Error(
      errObj && typeof errObj.error === 'string' && errObj.error.trim()
        ? errObj.error
        : `Error del servidor (${response.status}).`,
    );
  }

  return parsed as T;
}
