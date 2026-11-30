import type { BookmarkItem, WhitelistRule } from '../../shared/types.ts';

export const DEFAULT_BOOKMARKS: BookmarkItem[] = [
  {
    url: 'https://en.wikipedia.org/wiki/Solar_System',
    title: 'Wikipedia: Sistema Solar',
    domain: 'en.wikipedia.org',
    category: 'Enciclopedia',
  },
  {
    url: 'https://www.bbc.com/news',
    title: 'BBC News',
    domain: 'bbc.com',
    category: 'Noticias',
  },
  {
    url: 'https://www.nasa.gov/news/',
    title: 'NASA Ciencia',
    domain: 'nasa.gov',
    category: 'Ciencia',
  },
  {
    url: 'https://elpais.com/',
    title: 'El País',
    domain: 'elpais.com',
    category: 'Actualidad',
  },
  {
    url: 'https://www.who.int/news-room',
    title: 'OMS Salud',
    domain: 'who.int',
    category: 'Salud',
  },
  {
    url: 'https://www.youtube.com/watch?v=libKVRa01L8',
    title: 'Sistema Solar 101',
    domain: 'youtube.com',
    category: 'Video · Subtítulos ES',
  },
  {
    url: 'https://news.ycombinator.com/',
    title: 'Hacker News',
    domain: 'news.ycombinator.com',
    category: 'Tecnología',
  },
];

export type FontSizePreset = 'normal' | 'grande' | 'muy-grande' | 'extra';
export type FontFamilyPreset = 'sans' | 'serif';
export type ReadingTheme = 'light' | 'warm' | 'dark' | 'high-contrast';
export type ThemePreference = 'system' | ReadingTheme;
export type LineSpacingPreset = 'normal' | 'wide';
export type SpeechRatePreset = 0.8 | 1.0 | 1.2;

export interface ReaderSettings {
  fontSize: FontSizePreset;
  fontFamily: FontFamilyPreset;
  theme: ReadingTheme;
  themePreference: ThemePreference;
  lineSpacing: LineSpacingPreset;
  autoTranslate: boolean;
  autoSubtitles: boolean;
  speechRate: SpeechRatePreset;
  blockScripts: boolean;
  blockPopups: boolean;
  showShortcuts: boolean;
  whitelist: WhitelistRule[];
}
const ADULT_WHITELIST: WhitelistRule[] = [
  'pornhub.com', 'pornhub.org',
  'xvideos.com', 'xvideos.es', 'xvideos2.com',
  'xhamster.com', 'xhamster.desi', 'xhamster.xxx',
  'redtube.com', 'youporn.com', 'xnxx.com',
  'spankbang.com', 'eporner.com', 'txxx.com',
  'hclips.com', 'tnaflix.com', 'drtuber.com', 'tube8.com',
].map((domain) => ({
  domain,
  disableScriptBlocking: false,
  disableTranslation: true,
  addedAt: 0,
}));
export const DEFAULT_READER_SETTINGS: ReaderSettings = {
  fontSize: 'grande',
  fontFamily: 'sans',
  theme: 'light',
  themePreference: 'system',
  lineSpacing: 'normal',
  autoTranslate: true,
  autoSubtitles: true,
  speechRate: 1.0,
  blockScripts: true,
  blockPopups: true,
  showShortcuts: true,
  whitelist: [],
};

export function normalizeWhitelistDomain(rawInput: string): string | null {
  const trimmed = rawInput.trim().toLowerCase();
  if (!trimmed || /\s/.test(trimmed)) return null;

  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    const host = parsed.hostname.replace(/^www\./, '').replace(/\.+$/, '');
    if (!host || !host.includes('.') || host.length > 253) return null;
    if (!/^[a-z0-9.-]+$/.test(host) || host.startsWith('.') || host.includes('..')) {
      return null;
    }
    return host;
  } catch {
    return null;
  }
}

export function findMatchingWhitelistRule(
  urlOrDomain: string,
  whitelist: WhitelistRule[] | undefined,
): WhitelistRule | undefined {
  if (!whitelist || whitelist.length === 0 || !urlOrDomain.trim()) return undefined;
  const host = normalizeWhitelistDomain(urlOrDomain);
  if (!host) return undefined;

  let bestMatch: WhitelistRule | undefined;
  for (const rule of whitelist) {
    const ruleDomain = rule.domain.toLowerCase().replace(/^www\./, '');
    if (!ruleDomain) continue;
    if (host === ruleDomain || host.endsWith(`.${ruleDomain}`)) {
      if (!bestMatch || ruleDomain.length > bestMatch.domain.length) {
        bestMatch = rule;
      }
    }
  }
  return bestMatch;
}

export function resolveEffectiveTheme(
  preference: ThemePreference,
  systemPrefersDark: boolean,
): ReadingTheme {
  if (preference === 'system') {
    return systemPrefersDark ? 'dark' : 'light';
  }
  return preference;
}

export const FONT_SIZE_ORDER: FontSizePreset[] = ['normal', 'grande', 'muy-grande', 'extra'];

export const FONT_SIZE_CONFIG: Record<
  FontSizePreset,
  {
    label: string;
    px: number;
    bodyClass: string;
    bodyWideClass: string;
    h1Class: string;
    h2Class: string;
    h3Class: string;
  }
> = {
  normal: {
    label: 'Normal',
    px: 18,
    bodyClass: 'text-[18px] leading-[1.65]',
    bodyWideClass: 'text-[18px] leading-[1.9]',
    h1Class: 'text-[26px] leading-[1.25]',
    h2Class: 'text-[22px] leading-[1.3]',
    h3Class: 'text-[20px] leading-[1.35]',
  },
  grande: {
    label: 'Grande',
    px: 22,
    bodyClass: 'text-[22px] leading-[1.68]',
    bodyWideClass: 'text-[22px] leading-[1.92]',
    h1Class: 'text-[30px] leading-[1.22]',
    h2Class: 'text-[26px] leading-[1.28]',
    h3Class: 'text-[24px] leading-[1.32]',
  },
  'muy-grande': {
    label: 'Muy grande',
    px: 26,
    bodyClass: 'text-[26px] leading-[1.65]',
    bodyWideClass: 'text-[26px] leading-[1.9]',
    h1Class: 'text-[34px] leading-[1.2]',
    h2Class: 'text-[30px] leading-[1.25]',
    h3Class: 'text-[27px] leading-[1.3]',
  },
  extra: {
    label: 'Extra',
    px: 32,
    bodyClass: 'text-[32px] leading-[1.58]',
    bodyWideClass: 'text-[32px] leading-[1.82]',
    h1Class: 'text-[40px] leading-[1.18]',
    h2Class: 'text-[36px] leading-[1.22]',
    h3Class: 'text-[33px] leading-[1.28]',
  },
};
