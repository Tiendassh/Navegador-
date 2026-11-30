import * as cheerio from 'cheerio';
import { Readability } from '@mozilla/readability';
import { parseHTML } from 'linkedom';
import type {
  BrowseResponse,
  ReaderBlock,
  ShieldStats,
  SubtitleTrackInfo,
  TextSegment,
} from '../shared/types.ts';

const TRACKER_DOMAINS = [
  'doubleclick.net',
  'googlesyndication.com',
  'googleadservices.com',
  'googletagmanager.com',
  'google-analytics.com',
  'adservice.google',
  'facebook.net',
  'connect.facebook.net',
  'taboola.com',
  'outbrain.com',
  'criteo.com',
  'adnxs.com',
  'scorecardresearch.com',
  'quantserve.com',
  'hotjar.com',
  'amazon-adsystem.com',
  'pubmatic.com',
  'rubiconproject.com',
  'openx.net',
  'mediavine.com',
  'adthrive.com',
  'mgid.com',
  'revcontent.com',
];

const AD_TOKENS = new Set([
  'ad',
  'ads',
  'advert',
  'advertisement',
  'advertorial',
  'adslot',
  'adsbygoogle',
  'adsbox',
  'adunit',
  'adwrapper',
  'sponsored',
  'sponsor',
  'taboola',
  'outbrain',
  'dfp',
  'promo-banner',
  'teads',
]);

const POPUP_TOKENS = new Set([
  'cookie',
  'cookies',
  'consent',
  'gdpr',
  'cmp',
  'newsletter',
  'subscribe-banner',
  'paywall',
  'popup',
  'pop-up',
  'modal-backdrop',
  'interstitial',
  'onetrust',
  'didomi',
  'cookiebot',
]);

function tokenize(value: string | undefined): string[] {
  if (!value) return [];
  return value
    .toLowerCase()
    .split(/[\s_-]+/)
    .filter(Boolean);
}

function hasAnyToken(value: string | undefined, tokenSet: Set<string>): boolean {
  const tokens = tokenize(value);
  return tokens.some((t) => tokenSet.has(t));
}

function matchesTrackerDomain(urlStr: string | undefined): boolean {
  if (!urlStr) return false;
  const lower = urlStr.toLowerCase();
  return TRACKER_DOMAINS.some((domain) => lower.includes(domain));
}

export function resolveSafeHttpUrl(rawHref: string | undefined, baseUrl: string): string | undefined {
  if (!rawHref) return undefined;
  const trimmed = rawHref.trim();
  if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('javascript:') || trimmed.startsWith('data:')) {
    return undefined;
  }
  try {
    const resolved = new URL(trimmed, baseUrl);
    if (resolved.protocol === 'http:' || resolved.protocol === 'https:') {
      return resolved.toString();
    }
    return undefined;
  } catch {
    return undefined;
  }
}

function detectSpanish(langAttr: string, textSample: string): boolean {
  const normalizedLang = langAttr.toLowerCase().trim();
  if (normalizedLang.startsWith('es')) return true;
  if (normalizedLang && !normalizedLang.startsWith('es') && normalizedLang !== 'und') {
    // Double check if content itself has strong Spanish markers despite misconfigured html lang
    const spanishHits = (textSample.match(/\b(que|para|como|pero|más|está|también|sobre|entre|desde|según|todos|año|años|España|México)\b/gi) || []).length;
    return spanishHits >= 12;
  }
  const spanishHits = (textSample.match(/\b(que|para|como|pero|más|está|también|sobre|entre|desde|según|todos|año|años|del|las|los)\b/gi) || []).length;
  return spanishHits >= 10;
}

function extractInlineSegments(
  $: cheerio.CheerioAPI,
  el: cheerio.Cheerio<any>,
  baseUrl: string,
): TextSegment[] {
  const segments: TextSegment[] = [];

  function walk(node: any, bold: boolean, href?: string) {
    if (!node) return;
    if (node.type === 'text') {
      const text = (node.data || '').replace(/\s+/g, ' ');
      if (text) {
        const last = segments[segments.length - 1];
        if (last && last.href === href && Boolean(last.bold) === bold) {
          last.text += text;
        } else {
          segments.push({ text, ...(href ? { href } : {}), ...(bold ? { bold: true } : {}) });
        }
      }
      return;
    }

    if (node.type !== 'tag') return;
    const tag = node.tagName?.toLowerCase() || '';
    if (tag === 'script' || tag === 'style' || tag === 'noscript' || tag === 'svg') return;

    const nextBold = bold || tag === 'strong' || tag === 'b';
    let nextHref = href;
    if (tag === 'a') {
      nextHref = resolveSafeHttpUrl($(node).attr('href'), baseUrl) ?? href;
    }

    const children = node.children || [];
    for (const child of children) {
      walk(child, nextBold, nextHref);
    }
  }

  el.contents().each((_, child) => walk(child, false, undefined));

  // Trim leading/trailing whitespace on the whole segment list
  if (segments.length > 0) {
    segments[0].text = segments[0].text.replace(/^\s+/, '');
    segments[segments.length - 1].text = segments[segments.length - 1].text.replace(/\s+$/, '');
  }
  return segments.filter((s) => s.text.length > 0);
}

function htmlFragmentToBlocks(
  htmlFragment: string,
  baseUrl: string,
  maxBlocks = 85,
): ReaderBlock[] {
  const $ = cheerio.load(htmlFragment);
  const blocks: ReaderBlock[] = [];
  const seenText = new Set<string>();
  let idx = 0;

  const pushBlock = (block: ReaderBlock) => {
    if (blocks.length < maxBlocks) {
      blocks.push(block);
    }
  };

  $('h1, h2, h3, h4, p, blockquote, ul, ol, img, figure').each((_, el) => {
    if (blocks.length >= maxBlocks) return false;

    const tag = (el as any).tagName?.toLowerCase();
    const $el = $(el);

    // Avoid duplicating elements already handled inside parent lists/blockquotes/figures
    if (tag === 'p' && $el.closest('blockquote, li').length > 0) return;
    if (tag === 'img' && $el.closest('figure').length > 0) return;
    if ((tag === 'ul' || tag === 'ol') && $el.parents('ul, ol').length > 0) return;

    if (tag === 'h1' || tag === 'h2' || tag === 'h3' || tag === 'h4') {
      const text = $el.text().replace(/\s+/g, ' ').trim();
      if (text.length >= 2 && !seenText.has(text)) {
        seenText.add(text);
        const level = tag === 'h1' ? 1 : tag === 'h2' ? 2 : 3;
        pushBlock({ id: `b-${idx++}`, type: 'heading', level, text });
      }
      return;
    }

    if (tag === 'p') {
      const segments = extractInlineSegments($, $el, baseUrl);
      const plain = segments.map((s) => s.text).join('').trim();
      if (plain.length >= 12 && !seenText.has(plain)) {
        seenText.add(plain);
        pushBlock({ id: `b-${idx++}`, type: 'paragraph', segments });
      }
      return;
    }

    if (tag === 'blockquote') {
      const text = $el.text().replace(/\s+/g, ' ').trim();
      if (text.length >= 10 && !seenText.has(text)) {
        seenText.add(text);
        pushBlock({ id: `b-${idx++}`, type: 'blockquote', text });
      }
      return;
    }

    if (tag === 'ul' || tag === 'ol') {
      const items: TextSegment[][] = [];
      $el.children('li').each((__, li) => {
        const segs = extractInlineSegments($, $(li), baseUrl);
        const plain = segs.map((s) => s.text).join('').trim();
        if (plain.length >= 2) {
          items.push(segs);
        }
      });
      if (items.length > 0) {
        pushBlock({ id: `b-${idx++}`, type: 'list', ordered: tag === 'ol', items });
      }
      return;
    }

    if (tag === 'figure' || tag === 'img') {
      const $img = tag === 'figure' ? $el.find('img').first() : $el;
      const src = resolveSafeHttpUrl($img.attr('src') || $img.attr('data-src'), baseUrl);
      if (!src || matchesTrackerDomain(src)) return;
      const w = Number($img.attr('width') || 0);
      const h = Number($img.attr('height') || 0);
      if ((w > 0 && w <= 5) || (h > 0 && h <= 5)) return;
      const alt = ($img.attr('alt') || $el.find('figcaption').text() || '').replace(/\s+/g, ' ').trim();
      pushBlock({ id: `b-${idx++}`, type: 'image', src, alt });
    }
  });

  return blocks;
}

function extractPortalLinkBlocks(
  $: cheerio.CheerioAPI,
  baseUrl: string,
  maxBlocks = 60,
): ReaderBlock[] {
  const blocks: ReaderBlock[] = [];
  const seenHrefs = new Set<string>();
  let idx = 0;

  $('main a, article a, body a').each((_, el) => {
    if (blocks.length >= maxBlocks) return false;
    const $a = $(el);
    if ($a.closest('nav, footer, header').length > 0 && $('main a').length > 8) return;
    const href = resolveSafeHttpUrl($a.attr('href'), baseUrl);
    const title = $a.text().replace(/\s+/g, ' ').trim();
    if (!href || title.length < 18 || title.length > 220) return;
    if (seenHrefs.has(href)) return;
    seenHrefs.add(href);

    let domain = '';
    try {
      domain = new URL(href).hostname.replace(/^www\./, '');
    } catch {
      domain = '';
    }
    blocks.push({ id: `b-${idx++}`, type: 'link-card', title, href, domain });
  });

  return blocks;
}

type VideoBlock = Extract<ReaderBlock, { type: 'video' }>;

export function detectDirectVideoHub(
  rawUrl: string,
): { provider: string; videoId: string; embedUrl: string } | null {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');

  if (host === 'youtube.com' || host === 'youtube-nocookie.com' || host === 'youtu.be') {
    let videoId = '';
    if (host === 'youtu.be') {
      videoId = parsed.pathname.split('/').filter(Boolean)[0] || '';
    } else if (parsed.pathname.startsWith('/watch')) {
      videoId = parsed.searchParams.get('v') || '';
    } else if (parsed.pathname.startsWith('/shorts/')) {
      videoId = parsed.pathname.split('/')[2] || '';
    } else if (parsed.pathname.startsWith('/embed/')) {
      videoId = parsed.pathname.split('/')[2] || '';
    }
    if (/^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) {
      return {
        provider: 'YouTube',
        videoId,
        embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}?cc_load_policy=1&cc_lang_pref=es&hl=es&rel=0&modestbranding=1`,
      };
    }
  }

  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const match = parsed.pathname.match(/\/(?:video\/)?(\d{5,15})/);
    if (match) {
      const videoId = match[1];
      return {
        provider: 'Vimeo',
        videoId,
        embedUrl: `https://player.vimeo.com/video/${videoId}?texttrack=es&dnt=1`,
      };
    }
  }

  if (host === 'dailymotion.com' || host === 'dai.ly') {
    const match =
      host === 'dai.ly'
        ? parsed.pathname.match(/^\/([a-zA-Z0-9]+)/)
        : parsed.pathname.match(/\/(?:embed\/)?video\/([a-zA-Z0-9]+)/);
    if (match) {
      const videoId = match[1];
      return {
        provider: 'Dailymotion',
        videoId,
        embedUrl: `https://www.dailymotion.com/embed/video/${videoId}?ui-logo=0&subtitles-default=es`,
      };
    }
  }

  return null;
}

function extractYoutubeCaptionTracks(rawHtml: string): SubtitleTrackInfo[] {
  const marker = '"captionTracks":[';
  const idx = rawHtml.indexOf(marker);
  if (idx === -1) return [];

  const start = idx + '"captionTracks":'.length;
  let depth = 0;
  let end = -1;
  for (let i = start; i < Math.min(rawHtml.length, start + 30000); i++) {
    const ch = rawHtml[i];
    if (ch === '[') depth++;
    if (ch === ']') {
      depth--;
      if (depth === 0) {
        end = i + 1;
        break;
      }
    }
  }
  if (end === -1) return [];

  try {
    const arr = JSON.parse(rawHtml.slice(start, end)) as Array<{
      baseUrl?: string;
      languageCode?: string;
      name?: { simpleText?: string };
    }>;
    const tracks: SubtitleTrackInfo[] = [];
    for (const item of arr) {
      if (!item.baseUrl || !item.baseUrl.startsWith('https://')) continue;
      const cleanUrl = item.baseUrl.replace(/\\u0026/g, '&');
      const urlWithFmt = cleanUrl.includes('fmt=') ? cleanUrl : `${cleanUrl}&fmt=json3`;
      tracks.push({
        src: urlWithFmt,
        srclang: item.languageCode || 'en',
        label: item.name?.simpleText || item.languageCode || 'Subtítulos',
        kind: 'youtube-json3',
      });
    }
    return tracks;
  } catch {
    return [];
  }
}

export interface ExtractionOptions {
  disableScriptBlocking?: boolean;
  disablePopupBlocking?: boolean;
}

export function extractAdFreePage(
  rawHtml: string,
  requestedUrl: string,
  finalUrl: string,
  options: ExtractionOptions = {},
): BrowseResponse {
  const $ = cheerio.load(rawHtml);

  const langAttr = $('html').attr('lang') || '';
  const ogSiteName = $('meta[property="og:site_name"]').attr('content')?.trim();
  const ogDescription =
    $('meta[property="og:description"]').attr('content')?.trim() ||
    $('meta[name="description"]').attr('content')?.trim();
  const rawTitle =
    $('meta[property="og:title"]').attr('content')?.trim() ||
    $('title').first().text().trim() ||
    $('h1').first().text().trim() ||
    finalUrl;

  const videoBlocks: VideoBlock[] = [];
  const seenVideoKeys = new Set<string>();
  const addVideoBlock = (v: Omit<VideoBlock, 'id'>) => {
    const key = v.embedUrl || v.videoSrc || '';
    if (!key || seenVideoKeys.has(key)) return;
    seenVideoKeys.add(key);
    videoBlocks.push({ id: `v-${videoBlocks.length}`, ...v });
  };

  // Detect if the page itself is a known video hub watch page (YouTube, Vimeo, Dailymotion)
  const directHub = detectDirectVideoHub(finalUrl) || detectDirectVideoHub(requestedUrl);
  const ytTracks = directHub?.provider === 'YouTube' ? extractYoutubeCaptionTracks(rawHtml) : [];
  if (directHub) {
    addVideoBlock({
      type: 'video',
      mode: 'embed',
      provider: directHub.provider,
      title: rawTitle,
      embedUrl: directHub.embedUrl,
      videoId: directHub.videoId,
      subtitleTracks: ytTracks,
    });
  }

  // Extract native HTML5 <video> elements and their <track> subtitle files before cleaning
  $('video').each((_, el) => {
    const $v = $(el);
    const poster = resolveSafeHttpUrl($v.attr('poster'), finalUrl);
    const directSrc = resolveSafeHttpUrl($v.attr('src'), finalUrl);
    const sourceSrc = resolveSafeHttpUrl($v.find('source[src]').first().attr('src'), finalUrl);
    const videoSrc = directSrc || sourceSrc;
    if (!videoSrc || matchesTrackerDomain(videoSrc)) return;

    const tracks: SubtitleTrackInfo[] = [];
    $v.find('track[src]').each((__, tr) => {
      const $tr = $(tr);
      const kind = ($tr.attr('kind') || 'subtitles').toLowerCase();
      if (kind !== 'subtitles' && kind !== 'captions') return;
      const trackSrc = resolveSafeHttpUrl($tr.attr('src'), finalUrl);
      if (!trackSrc || matchesTrackerDomain(trackSrc)) return;
      tracks.push({
        src: trackSrc,
        srclang: $tr.attr('srclang') || 'en',
        label: $tr.attr('label') || 'Subtítulos',
        kind: trackSrc.toLowerCase().includes('.srt') ? 'srt' : 'vtt',
      });
    });

    addVideoBlock({
      type: 'video',
      mode: 'native',
      provider: 'Video web',
      title: rawTitle,
      videoSrc,
      poster,
      subtitleTracks: tracks,
    });
  });

  // Extract JSON-LD VideoObject contentUrl / embedUrl if present
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      const rawJson = $(el).text().trim();
      if (!rawJson) return;
      const data = JSON.parse(rawJson) as Record<string, any>;
      const items = Array.isArray(data) ? data : data['@graph'] ? data['@graph'] : [data];
      for (const item of items) {
        if (!item || item['@type'] !== 'VideoObject') continue;
        const embedCandidate = resolveSafeHttpUrl(item.embedUrl, finalUrl);
        if (embedCandidate) {
          const hub = detectDirectVideoHub(embedCandidate);
          if (hub) {
            addVideoBlock({
              type: 'video',
              mode: 'embed',
              provider: hub.provider,
              title: typeof item.name === 'string' ? item.name : rawTitle,
              embedUrl: hub.embedUrl,
              videoId: hub.videoId,
              subtitleTracks: hub.provider === 'YouTube' ? ytTracks : [],
            });
          }
        }
        const contentCandidate = resolveSafeHttpUrl(item.contentUrl, finalUrl);
        if (contentCandidate && /\.(mp4|webm|m3u8)(\?|$)/i.test(contentCandidate)) {
          addVideoBlock({
            type: 'video',
            mode: 'native',
            provider: 'Video web',
            title: typeof item.name === 'string' ? item.name : rawTitle,
            videoSrc: contentCandidate,
            poster: resolveSafeHttpUrl(item.thumbnailUrl, finalUrl),
            subtitleTracks: [],
          });
        }
      }
    } catch {
      // Ignore invalid JSON-LD
    }
  });

  let scriptsRemoved = 0;
  let adsRemoved = 0;
  let trackersRemoved = 0;
  let popupsRemoved = 0;

  const disableScriptBlocking = Boolean(options.disableScriptBlocking);
  const disablePopupBlocking = Boolean(options.disablePopupBlocking) || disableScriptBlocking;

  // 1. Strip non-display <script>/<style> tags from DOM parsing; preserve <noscript> in compatibility mode
  $('script, style').each((_, el) => {
    const tag = (el as any).tagName?.toLowerCase();
    if (!disableScriptBlocking && tag === 'script') {
      const src = $(el).attr('src');
      if (matchesTrackerDomain(src)) {
        trackersRemoved++;
      } else {
        scriptsRemoved++;
      }
    }
    $(el).remove();
  });

  if (!disableScriptBlocking) {
    $('noscript').remove();
  }

  // 2. Allowlist legitimate video embeds; strip ad/unknown iframes unless script blocking is disabled
  $('iframe, ins.adsbygoogle, ins[data-ad-client], ins[data-ad-slot]').each((_, el) => {
    const tag = (el as any).tagName?.toLowerCase();
    const src = $(el).attr('src') || $(el).attr('data-src');
    const resolved = resolveSafeHttpUrl(src, finalUrl);
    if (tag === 'iframe' && resolved && !matchesTrackerDomain(resolved)) {
      const hub = detectDirectVideoHub(resolved);
      if (hub) {
        addVideoBlock({
          type: 'video',
          mode: 'embed',
          provider: hub.provider,
          title: $(el).attr('title')?.trim() || rawTitle,
          embedUrl: hub.embedUrl,
          videoId: hub.videoId,
          subtitleTracks: [],
        });
        $(el).remove();
        return;
      }
    }
    if (!disableScriptBlocking || tag !== 'iframe') {
      adsRemoved++;
      $(el).remove();
    }
  });

  if (!disableScriptBlocking) {
    // 3. Strip 1x1 tracking pixels and tracker images
    $('img').each((_, el) => {
      const $el = $(el);
      const src = $el.attr('src') || $el.attr('data-src') || '';
      const w = Number($el.attr('width') || 0);
      const h = Number($el.attr('height') || 0);
      if (matchesTrackerDomain(src) || (w > 0 && w <= 3) || (h > 0 && h <= 3)) {
        trackersRemoved++;
        $el.remove();
      }
    });

    // 4. Strip ad containers, sponsored blocks, cookie/consent popups by token check
    $('*').each((_, el) => {
      const tag = (el as any).tagName?.toLowerCase();
      if (!tag || tag === 'html' || tag === 'head' || tag === 'body' || tag === 'main' || tag === 'article') {
        return;
      }
      const $el = $(el);
      const cls = $el.attr('class');
      const id = $el.attr('id');
      const aria = $el.attr('aria-label');

      if ($el.attr('data-ad') !== undefined || $el.attr('data-ad-slot') !== undefined) {
        adsRemoved++;
        $el.remove();
        return;
      }

      if (hasAnyToken(cls, AD_TOKENS) || hasAnyToken(id, AD_TOKENS) || hasAnyToken(aria, AD_TOKENS)) {
        adsRemoved++;
        $el.remove();
        return;
      }

      if (
        !disablePopupBlocking &&
        (hasAnyToken(cls, POPUP_TOKENS) ||
          hasAnyToken(id, POPUP_TOKENS) ||
          $el.attr('aria-modal') === 'true')
      ) {
        popupsRemoved++;
        $el.remove();
        return;
      }

      if (
        tag === 'aside' ||
        $el.attr('role') === 'complementary' ||
        hasAnyToken(cls, new Set(['comments', 'comment-section', 'share', 'social-share', 'related-posts', 'sidebar', 'widget'])) ||
        hasAnyToken(id, new Set(['comments', 'respond', 'sidebar', 'secondary']))
      ) {
        if ($el.find('article').length === 0) {
          $el.remove();
        }
      }
    });
  } else if (!disablePopupBlocking) {
    // Only remove intrusive modal/cookie popups if user specifically left popup blocking enabled
    $('*').each((_, el) => {
      const tag = (el as any).tagName?.toLowerCase();
      if (!tag || tag === 'html' || tag === 'head' || tag === 'body' || tag === 'main' || tag === 'article') {
        return;
      }
      const $el = $(el);
      const cls = $el.attr('class');
      const id = $el.attr('id');
      if (
        hasAnyToken(cls, POPUP_TOKENS) ||
        hasAnyToken(id, POPUP_TOKENS) ||
        $el.attr('aria-modal') === 'true'
      ) {
        popupsRemoved++;
        $el.remove();
      }
    });
  }

  // 5. Run Readability on cleaned HTML unless compatibility mode preserves full layout/tools
  const cleanedHtml = $.html();
  let articleTitle = rawTitle;
  let byline: string | undefined;
  let siteName = ogSiteName;
  let blocks: ReaderBlock[] = [];

  if (!disableScriptBlocking) {
    try {
      const { document } = parseHTML(cleanedHtml);
      const reader = new Readability(document as unknown as Document, {
        charThreshold: 120,
      });
      const parsed = reader.parse();
      if (parsed && parsed.content && parsed.textContent && parsed.textContent.trim().length > 180) {
        articleTitle = parsed.title?.trim() || articleTitle;
        byline = parsed.byline?.trim() || undefined;
        siteName = parsed.siteName?.trim() || siteName;
        blocks = htmlFragmentToBlocks(parsed.content, finalUrl);
      }
    } catch {
      // Fall back to direct clean extraction below
    }
  }

  // Fallback or compatibility mode: extract full main/body structure and interactive portal links
  if (disableScriptBlocking || blocks.length < 3) {
    const mainHtml = $('main').html() || $('article').html() || $('body').html() || '';
    const fallbackBlocks = htmlFragmentToBlocks(mainHtml, finalUrl, disableScriptBlocking ? 90 : 75);
    const portalLinks = extractPortalLinkBlocks($, finalUrl, 45);
    if (disableScriptBlocking) {
      const combined = [...fallbackBlocks];
      if (portalLinks.length > 0 && fallbackBlocks.length < 15) {
        combined.push(...portalLinks.slice(0, 30));
      }
      blocks = combined.length > 0 ? combined : portalLinks;
    } else {
      blocks =
        fallbackBlocks.length >= portalLinks.length
          ? fallbackBlocks
          : [...fallbackBlocks.slice(0, 8), ...portalLinks];
    }
  }

  if (blocks.length === 0 && ogDescription && ogDescription.length > 20) {
    blocks = [{ id: 'b-desc', type: 'paragraph', segments: [{ text: ogDescription }] }];
  }

  // Prepend clean video players right at the top of the reading flow
  if (videoBlocks.length > 0) {
    blocks = [...videoBlocks, ...blocks];
  }

  const allText = [
    articleTitle,
    ...blocks.map((b) => {
      if (b.type === 'heading' || b.type === 'blockquote') return b.text;
      if (b.type === 'paragraph') return b.segments.map((s) => s.text).join('');
      if (b.type === 'list') return b.items.flat().map((s) => s.text).join(' ');
      if (b.type === 'link-card') return b.title;
      return '';
    }),
  ].join(' ');

  const wordCount = allText.trim().split(/\s+/).filter(Boolean).length;
  const readingMinutes = Math.max(1, Math.round(wordCount / 180));
  const isSpanish = detectSpanish(langAttr, allText);

  let domain = '';
  try {
    domain = new URL(finalUrl).hostname.replace(/^www\./, '');
  } catch {
    domain = finalUrl;
  }

  const shield: ShieldStats = {
    totalBlocked: adsRemoved + trackersRemoved + scriptsRemoved + popupsRemoved,
    adsRemoved,
    trackersRemoved,
    scriptsRemoved,
    popupsRemoved,
  };

  return {
    url: requestedUrl,
    finalUrl,
    domain,
    title: articleTitle,
    byline,
    siteName: siteName || domain,
    language: langAttr || (isSpanish ? 'es' : 'en'),
    isSpanish,
    readingMinutes,
    shield,
    compatibilityMode: disableScriptBlocking,
    blocks,
  };
}
