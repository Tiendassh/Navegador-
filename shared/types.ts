export interface TextSegment {
  text: string;
  href?: string;
  bold?: boolean;
}

export interface SubtitleCue {
  startSec: number;
  endSec: number;
  text: string;
}

export interface SubtitleTrackInfo {
  src: string;
  srclang: string;
  label: string;
  kind: 'vtt' | 'srt' | 'youtube-json3' | 'youtube-xml';
}

export interface SubtitlesResponse {
  language: string;
  translated: boolean;
  cues: SubtitleCue[];
  vttContent: string;
}

export type ReaderBlock =
  | { id: string; type: 'heading'; level: 1 | 2 | 3; text: string }
  | { id: string; type: 'paragraph'; segments: TextSegment[] }
  | { id: string; type: 'blockquote'; text: string }
  | { id: string; type: 'list'; ordered: boolean; items: TextSegment[][] }
  | { id: string; type: 'image'; src: string; alt: string }
  | { id: string; type: 'link-card'; title: string; href: string; domain: string }
  | {
      id: string;
      type: 'video';
      mode: 'embed' | 'native';
      provider: string;
      title?: string;
      embedUrl?: string;
      videoSrc?: string;
      poster?: string;
      videoId?: string;
      subtitleTracks: SubtitleTrackInfo[];
    };

export interface ShieldStats {
  totalBlocked: number;
  adsRemoved: number;
  trackersRemoved: number;
  scriptsRemoved: number;
  popupsRemoved: number;
}

export interface BrowseResponse {
  url: string;
  finalUrl: string;
  domain: string;
  title: string;
  byline?: string;
  siteName?: string;
  language: string;
  isSpanish: boolean;
  readingMinutes: number;
  shield: ShieldStats;
  compatibilityMode?: boolean;
  blocks: ReaderBlock[];
}

export interface TranslateResponse {
  title: string;
  blocks: ReaderBlock[];
  sourceLanguage: string;
}

export interface SummarizeResponse {
  title: string;
  summaryParagraphs: string[];
  keyPoints: string[];
}

export interface SearchResultItem {
  title: string;
  url: string;
  domain: string;
}

export interface SearchResponse {
  query: string;
  summary: string;
  results: SearchResultItem[];
}

export interface BookmarkItem {
  url: string;
  title: string;
  domain: string;
  category: string;
}

export interface HistoryItem {
  url: string;
  title: string;
  domain: string;
  visitedAt: number;
  blockedCount: number;
}

export interface WhitelistRule {
  domain: string;
  disableScriptBlocking: boolean;
  disableTranslation: boolean;
  addedAt: number;
}
