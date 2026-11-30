import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileText,
  Globe,
  Home,
  Languages,
  Loader2,
  Moon,
  MoreVertical,
  Plus,
  RotateCw,
  Search,
  Settings,
  ShieldCheck,
  Square,
  Sun,
  Type as TypeIcon,
  Volume2,
  X,
} from 'lucide-react';
import type {
  BookmarkItem,
  BrowseResponse,
  HistoryItem,
  ReaderBlock,
  SearchResponse,
  SummarizeResponse,
  TranslateResponse,
  WhitelistRule,
} from '../shared/types.ts';
import {
  DEFAULT_BOOKMARKS,
  DEFAULT_READER_SETTINGS,
  whitelist: ADULT_WHITELIST,
FONT_SIZE_CONFIG,
  findMatchingWhitelistRule,
  normalizeWhitelistDomain,
  resolveEffectiveTheme,
  type ReaderSettings,
} from './constants/bookmarks.ts';
import { AddressOverlay, looksLikeUrl } from './components/AddressOverlay.tsx';
import { BrowserSettingsView } from './components/BrowserSettingsView.tsx';
import { ChromeMenu } from './components/ChromeMenu.tsx';
import { HomeView } from './components/HomeView.tsx';
import { LibraryView } from './components/LibraryView.tsx';
import { ReaderContent } from './components/ReaderContent.tsx';
import { SearchResultsView } from './components/SearchResultsView.tsx';
import { TabSwitcherModal, type TabSummary } from './components/TabSwitcherModal.tsx';
import { TypographyControls, TypographySheet } from './components/TypographySheet.tsx';
import { fetchApiJson } from './utils/api.ts';

type NavEntry =
  | { kind: 'home' }
  | { kind: 'page'; url: string }
  | { kind: 'search'; query: string }
  | { kind: 'settings' }
  | { kind: 'bookmarks' }
  | { kind: 'history' };

interface BrowserTab {
  id: string;
  navStack: NavEntry[];
  navIndex: number;
}

const STORAGE_SETTINGS_KEY = 'claroweb_settings_v2';
const STORAGE_BOOKMARKS_KEY = 'claroweb_bookmarks_v1';
const STORAGE_HISTORY_KEY = 'claroweb_history_v1';
const STORAGE_BLOCKED_KEY = 'claroweb_blocked_total_v1';

function readStoredJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function getSystemDark(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-color-scheme: dark)').matches
  );
}

function getInitialSettings(): ReaderSettings {
  const sysDark = getSystemDark();
  try {
    const raw = localStorage.getItem(STORAGE_SETTINGS_KEY) || localStorage.getItem('claroweb_settings_v1');
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ReaderSettings>;
      const merged = {
        ...DEFAULT_READER_SETTINGS,
        ...parsed,
        whitelist: Array.isArray(parsed.whitelist) ? parsed.whitelist : [],
      };
      return {
        ...merged,
        theme: resolveEffectiveTheme(merged.themePreference, sysDark),
      };
    }
  } catch {
    // Ignore storage errors
  }
  return {
    ...DEFAULT_READER_SETTINGS,
    theme: resolveEffectiveTheme(DEFAULT_READER_SETTINGS.themePreference, sysDark),
  };
}

function blocksToPlainText(title: string, blocks: ReaderBlock[]): string {
  const parts = [title];
  for (const b of blocks) {
    if (b.type === 'heading' || b.type === 'blockquote') {
      parts.push(b.text);
    } else if (b.type === 'paragraph') {
      parts.push(b.segments.map((s) => s.text).join(''));
    } else if (b.type === 'list') {
      for (const item of b.items) {
        parts.push(item.map((s) => s.text).join(''));
      }
    }
  }
  return parts.join('. ');
}

function makeTab(entry: NavEntry = { kind: 'home' }): BrowserTab {
  return {
    id: `tab-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    navStack: [entry],
    navIndex: 0,
  };
}

export default function App() {
  const [settings, setSettings] = useState<ReaderSettings>(getInitialSettings);
  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>(() =>
    readStoredJson<BookmarkItem[]>(STORAGE_BOOKMARKS_KEY, DEFAULT_BOOKMARKS),
  );
  const [history, setHistory] = useState<HistoryItem[]>(() =>
    readStoredJson<HistoryItem[]>(STORAGE_HISTORY_KEY, []),
  );
  const [totalAdsBlocked, setTotalAdsBlocked] = useState<number>(() =>
    readStoredJson<number>(STORAGE_BLOCKED_KEY, 0),
  );

  const [tabs, setTabs] = useState<BrowserTab[]>(() => [makeTab({ kind: 'home' })]);
  const [activeTabId, setActiveTabId] = useState<string>(() => '');

  // Ensure activeTabId always points to an existing tab
  const activeTab = useMemo(
    () => tabs.find((t) => t.id === activeTabId) || tabs[0],
    [activeTabId, tabs],
  );
  const resolvedActiveTabId = activeTab.id;
  const navStack = activeTab.navStack;
  const navIndex = activeTab.navIndex;
  const currentNav = navStack[navIndex] || { kind: 'home' };

  const [pageCache, setPageCache] = useState<Record<string, BrowseResponse>>({});
  const [translationCache, setTranslationCache] = useState<Record<string, TranslateResponse>>({});
  const [summaryCache, setSummaryCache] = useState<Record<string, SummarizeResponse>>({});
  const [searchCache, setSearchCache] = useState<Record<string, SearchResponse>>({});

  const [showSpanish, setShowSpanish] = useState<boolean>(true);
  const [showSummary, setShowSummary] = useState<boolean>(false);
  const [loadingPage, setLoadingPage] = useState<boolean>(false);
  const [translating, setTranslating] = useState<boolean>(false);
  const [summarizing, setSummarizing] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [translationError, setTranslationError] = useState<string | null>(null);
  const [inlineErrorKind, setInlineErrorKind] = useState<'translate' | 'summarize' | null>(null);

  const [addressOverlayOpen, setAddressOverlayOpen] = useState<boolean>(false);
  const [typographySheetOpen, setTypographySheetOpen] = useState<boolean>(false);
  const [chromeMenuOpen, setChromeMenuOpen] = useState<boolean>(false);
  const [tabSwitcherOpen, setTabSwitcherOpen] = useState<boolean>(false);
  const [desktopInput, setDesktopInput] = useState<string>('');
  const [isSpeaking, setIsSpeaking] = useState<boolean>(false);

  const activeRequestId = useRef<number>(0);

  const currentPage = currentNav.kind === 'page' ? pageCache[currentNav.url] : undefined;
  const currentTranslation =
    currentPage ? translationCache[currentPage.finalUrl] || translationCache[currentPage.url] : undefined;
  const currentSummary =
    currentPage ? summaryCache[currentPage.finalUrl] || summaryCache[currentPage.url] : undefined;
  const currentSearch = currentNav.kind === 'search' ? searchCache[currentNav.query] : undefined;
  const activeWhitelistRule = useMemo(() => {
    if (currentNav.kind !== 'page') return undefined;
    return findMatchingWhitelistRule(currentPage?.finalUrl || currentNav.url, settings.whitelist);
  }, [currentNav, currentPage?.finalUrl, settings.whitelist]);

  const isDarkLike = settings.theme === 'dark' || settings.theme === 'high-contrast';
  const isHighContrast = settings.theme === 'high-contrast';
  const isWarm = settings.theme === 'warm';

  // Listen to OS dark mode changes when themePreference === 'system'
  useEffect(() => {
    const media = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!media) return;
    const syncSystem = () => {
      setSettings((prev) => {
        if (prev.themePreference !== 'system') return prev;
        const nextTheme = media.matches ? 'dark' : 'light';
        if (prev.theme === nextTheme) return prev;
        return { ...prev, theme: nextTheme };
      });
    };
    syncSystem();
    media.addEventListener('change', syncSystem);
    return () => media.removeEventListener('change', syncSystem);
  }, []);

  // Sync themePreference -> theme & documentElement .dark class
  const updateSettings = useCallback(
    (updater: ReaderSettings | ((prev: ReaderSettings) => ReaderSettings)) => {
      setSettings((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        const resolvedTheme = resolveEffectiveTheme(next.themePreference, getSystemDark());
        return { ...next, theme: resolvedTheme };
      });
    },
    [],
  );

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDarkLike);
    try {
      localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // Ignore
    }
  }, [isDarkLike, settings]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_BOOKMARKS_KEY, JSON.stringify(bookmarks));
    } catch {
      // Ignore
    }
  }, [bookmarks]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_HISTORY_KEY, JSON.stringify(history));
    } catch {
      // Ignore
    }
  }, [history]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_BLOCKED_KEY, JSON.stringify(totalAdsBlocked));
    } catch {
      // Ignore
    }
  }, [totalAdsBlocked]);

  const stopSpeaking = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }, []);

  useEffect(() => {
    return () => stopSpeaking();
  }, [stopSpeaking]);

  const syncOmniboxToEntry = useCallback(
    (entry: NavEntry) => {
      if (entry.kind === 'home') setDesktopInput('');
      else if (entry.kind === 'page') setDesktopInput(pageCache[entry.url]?.finalUrl || entry.url);
      else if (entry.kind === 'search') setDesktopInput(entry.query);
      else if (entry.kind === 'settings') setDesktopInput('claroweb://configuracion');
      else if (entry.kind === 'bookmarks') setDesktopInput('claroweb://marcadores');
      else if (entry.kind === 'history') setDesktopInput('claroweb://historial');
    },
    [pageCache],
  );

  const pushEntryToActiveTab = useCallback(
    (entry: NavEntry) => {
      setTabs((prev) =>
        prev.map((tab) => {
          if (tab.id !== resolvedActiveTabId) return tab;
          const nextStack = [...tab.navStack.slice(0, tab.navIndex + 1), entry];
          return {
            ...tab,
            navStack: nextStack,
            navIndex: nextStack.length - 1,
          };
        }),
      );
      syncOmniboxToEntry(entry);
    },
    [resolvedActiveTabId, syncOmniboxToEntry],
  );

  const openNewTab = useCallback(
    (entry: NavEntry = { kind: 'home' }) => {
      stopSpeaking();
      activeRequestId.current++;
      setLoadingPage(false);
      setTranslating(false);
      setSummarizing(false);
      setShowSummary(false);
      setErrorMsg(null);
      setTranslationError(null);
      const created = makeTab(entry);
      setTabs((prev) => [...prev, created]);
      setActiveTabId(created.id);
      syncOmniboxToEntry(entry);
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    [stopSpeaking, syncOmniboxToEntry],
  );

  const selectTab = useCallback(
    (tabId: string) => {
      const target = tabs.find((t) => t.id === tabId);
      if (!target) return;
      stopSpeaking();
      activeRequestId.current++;
      setLoadingPage(false);
      setTranslating(false);
      setSummarizing(false);
      setShowSummary(false);
      setErrorMsg(null);
      setTranslationError(null);
      setActiveTabId(tabId);
      const entry = target.navStack[target.navIndex] || { kind: 'home' };
      syncOmniboxToEntry(entry);
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    [stopSpeaking, syncOmniboxToEntry, tabs],
  );

  const closeTab = useCallback(
    (tabId: string) => {
      stopSpeaking();
      setTabs((prev) => {
        if (prev.length <= 1) {
          const fresh = makeTab({ kind: 'home' });
          setActiveTabId(fresh.id);
          setDesktopInput('');
          return [fresh];
        }
        const idx = prev.findIndex((t) => t.id === tabId);
        const remaining = prev.filter((t) => t.id !== tabId);
        if (tabId === resolvedActiveTabId) {
          const nextTab = remaining[Math.min(idx, remaining.length - 1)] || remaining[0];
          setActiveTabId(nextTab.id);
          const entry = nextTab.navStack[nextTab.navIndex] || { kind: 'home' };
          syncOmniboxToEntry(entry);
        }
        return remaining;
      });
    },
    [resolvedActiveTabId, stopSpeaking, syncOmniboxToEntry],
  );

  const toggleQuickDarkTheme = useCallback(() => {
    updateSettings((prev) => {
      const nextTheme =
        prev.theme === 'dark' || prev.theme === 'high-contrast' ? 'light' : 'dark';
      return { ...prev, themePreference: nextTheme, theme: nextTheme };
    });
  }, [updateSettings]);

  const translatePage = useCallback(
    async (page: BrowseResponse, requestId: number) => {
      const cacheKey = page.finalUrl || page.url;
      if (translationCache[cacheKey]) {
        setShowSpanish(true);
        return;
      }

      setTranslating(true);
      setTranslationError(null);
      setInlineErrorKind(null);
      try {
        const data = await fetchApiJson<TranslateResponse>('/api/translate', {
          title: page.title,
          blocks: page.blocks,
          sourceLanguage: page.language,
        });
        if (requestId !== activeRequestId.current) return;
        setTranslationCache((prev) => ({ ...prev, [cacheKey]: data }));
        setShowSpanish(true);
      } catch (err) {
        if (requestId !== activeRequestId.current) return;
        setInlineErrorKind('translate');
        setTranslationError(
          err instanceof Error ? err.message : 'Error al traducir al español.',
        );
      } finally {
        if (requestId === activeRequestId.current) {
          setTranslating(false);
        }
      }
    },
    [translationCache],
  );

  const handleToggleSummary = useCallback(async () => {
    if (!currentPage) return;
    const cacheKey = currentPage.finalUrl || currentPage.url;
    if (showSummary) {
      setShowSummary(false);
      return;
    }
    if (summaryCache[cacheKey]) {
      setShowSummary(true);
      return;
    }

    const reqId = activeRequestId.current;
    setSummarizing(true);
    setTranslationError(null);
    setInlineErrorKind(null);
    try {
      const data = await fetchApiJson<SummarizeResponse>('/api/summarize', {
        title: currentTranslation?.title || currentPage.title,
        blocks: currentTranslation?.blocks || currentPage.blocks,
      });
      if (reqId !== activeRequestId.current) return;
      setSummaryCache((prev) => ({ ...prev, [cacheKey]: data }));
      setShowSummary(true);
    } catch (err) {
      if (reqId !== activeRequestId.current) return;
      setInlineErrorKind('summarize');
      setTranslationError(
        err instanceof Error ? err.message : 'Error al generar el resumen en lectura fácil.',
      );
    } finally {
      if (reqId === activeRequestId.current) {
        setSummarizing(false);
      }
    }
  }, [currentPage, currentTranslation, showSummary, summaryCache]);

  const loadUrl = useCallback(
    async (
      rawUrl: string,
      pushHistory = true,
      forceReload = false,
      whitelistOverride?: WhitelistRule[],
    ) => {
      stopSpeaking();
      const trimmed = rawUrl.trim();
      if (!trimmed) return;

      const normalizedUrl = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
      const reqId = ++activeRequestId.current;
      const effectiveWhitelist = whitelistOverride ?? settings.whitelist;
      const matchedRule = findMatchingWhitelistRule(normalizedUrl, effectiveWhitelist);

      setErrorMsg(null);
      setTranslationError(null);
      setShowSummary(false);
      setDesktopInput(normalizedUrl);

      if (pushHistory) {
        pushEntryToActiveTab({ kind: 'page', url: normalizedUrl });
      }

      if (!forceReload && pageCache[normalizedUrl]) {
        const cached = pageCache[normalizedUrl];
        const cachedRule = findMatchingWhitelistRule(
          cached.finalUrl || normalizedUrl,
          effectiveWhitelist,
        );
        setLoadingPage(false);
        if (cachedRule?.disableTranslation) {
          setShowSpanish(false);
        } else if (settings.autoTranslate && !cached.isSpanish && !translationCache[cached.finalUrl]) {
          void translatePage(cached, reqId);
        } else {
          setShowSpanish(true);
        }
        window.scrollTo({ top: 0, behavior: 'auto' });
        return;
      }

      setLoadingPage(true);
      window.scrollTo({ top: 0, behavior: 'auto' });

      try {
        const disableScriptBlocking = matchedRule
          ? matchedRule.disableScriptBlocking
          : !settings.blockScripts;
        const disablePopupBlocking = matchedRule
          ? matchedRule.disableScriptBlocking
          : !settings.blockPopups;

        const page = await fetchApiJson<BrowseResponse>('/api/browse', {
          url: normalizedUrl,
          disableScriptBlocking,
          disablePopupBlocking,
        });
        if (reqId !== activeRequestId.current) return;

        setPageCache((prev) => ({
          ...prev,
          [normalizedUrl]: page,
          [page.finalUrl]: page,
        }));
        setDesktopInput(page.finalUrl);
        setTotalAdsBlocked((prev) => prev + page.shield.totalBlocked);
        setHistory((prev) => {
          const filtered = prev.filter((h) => h.url !== page.finalUrl);
          return [
            {
              url: page.finalUrl,
              title: page.title,
              domain: page.domain,
              visitedAt: Date.now(),
              blockedCount: page.shield.totalBlocked,
            },
            ...filtered,
          ].slice(0, 25);
        });

        setLoadingPage(false);

        const finalRule = findMatchingWhitelistRule(
          page.finalUrl || normalizedUrl,
          effectiveWhitelist,
        );
        if (finalRule?.disableTranslation) {
          setShowSpanish(false);
        } else if (settings.autoTranslate && !page.isSpanish) {
          void translatePage(page, reqId);
        } else {
          setShowSpanish(true);
        }
      } catch (err) {
        if (reqId !== activeRequestId.current) return;
        setLoadingPage(false);
        setErrorMsg(
          err instanceof Error ? err.message : 'No se pudo cargar el sitio solicitado.',
        );
      }
    },
    [
      pageCache,
      pushEntryToActiveTab,
      settings.autoTranslate,
      settings.blockPopups,
      settings.blockScripts,
      settings.whitelist,
      stopSpeaking,
      translatePage,
      translationCache,
    ],
  );

  const toggleCurrentSiteWhitelist = useCallback(() => {
    if (!currentPage) return;
    const domain = normalizeWhitelistDomain(currentPage.domain || currentPage.finalUrl);
    if (!domain) return;

    const existing = findMatchingWhitelistRule(currentPage.finalUrl, settings.whitelist);
    const nextWhitelist: WhitelistRule[] = existing
      ? settings.whitelist.filter((item) => item.domain !== existing.domain)
      : [
          {
            domain,
            disableScriptBlocking: true,
            disableTranslation: true,
            addedAt: Date.now(),
          },
          ...settings.whitelist.filter((item) => item.domain !== domain),
        ];

    updateSettings((prev) => ({
      ...prev,
      whitelist: nextWhitelist,
    }));
    setPageCache((prev) => {
      const next = { ...prev };
      delete next[currentPage.url];
      delete next[currentPage.finalUrl];
      return next;
    });
    void loadUrl(currentPage.finalUrl, false, true, nextWhitelist);
  }, [currentPage, loadUrl, settings.whitelist, updateSettings]);

  const runSearch = useCallback(
    async (query: string, pushHistory = true, forceReload = false) => {
      stopSpeaking();
      const trimmed = query.trim();
      if (!trimmed) return;

      const reqId = ++activeRequestId.current;
      setErrorMsg(null);
      setTranslationError(null);
      setShowSummary(false);
      setDesktopInput(trimmed);

      if (pushHistory) {
        pushEntryToActiveTab({ kind: 'search', query: trimmed });
      }

      if (!forceReload && searchCache[trimmed]) {
        setLoadingPage(false);
        window.scrollTo({ top: 0, behavior: 'auto' });
        return;
      }

      setLoadingPage(true);
      window.scrollTo({ top: 0, behavior: 'auto' });

      try {
        const data = await fetchApiJson<SearchResponse>('/api/search', {
          query: trimmed,
        });
        if (reqId !== activeRequestId.current) return;

        setSearchCache((prev) => ({ ...prev, [trimmed]: data }));
        setLoadingPage(false);
      } catch (err) {
        if (reqId !== activeRequestId.current) return;
        setLoadingPage(false);
        setErrorMsg(err instanceof Error ? err.message : 'Error al buscar en la web.');
      }
    },
    [pushEntryToActiveTab, searchCache, stopSpeaking],
  );

  const handleSubmitInput = useCallback(
    (input: string, forceSearch = false) => {
      const lower = input.trim().toLowerCase();
      if (lower === 'claroweb://configuracion' || lower === 'chrome://settings') {
        pushEntryToActiveTab({ kind: 'settings' });
        return;
      }
      if (lower === 'claroweb://marcadores' || lower === 'chrome://bookmarks') {
        pushEntryToActiveTab({ kind: 'bookmarks' });
        return;
      }
      if (lower === 'claroweb://historial' || lower === 'chrome://history') {
        pushEntryToActiveTab({ kind: 'history' });
        return;
      }

      if (!forceSearch && looksLikeUrl(input)) {
        void loadUrl(input, true);
      } else {
        void runSearch(input, true);
      }
    },
    [loadUrl, pushEntryToActiveTab, runSearch],
  );

  const goHome = useCallback(() => {
    stopSpeaking();
    activeRequestId.current++;
    setLoadingPage(false);
    setTranslating(false);
    setSummarizing(false);
    setShowSummary(false);
    setErrorMsg(null);
    setTranslationError(null);
    if (currentNav.kind !== 'home') {
      pushEntryToActiveTab({ kind: 'home' });
    } else {
      setDesktopInput('');
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [currentNav.kind, pushEntryToActiveTab, stopSpeaking]);

  const goBack = useCallback(() => {
    if (navIndex <= 0) return;
    stopSpeaking();
    const targetIdx = navIndex - 1;
    const target = navStack[targetIdx];
    setTabs((prev) =>
      prev.map((tab) =>
        tab.id === resolvedActiveTabId ? { ...tab, navIndex: targetIdx } : tab,
      ),
    );
    setErrorMsg(null);
    setTranslationError(null);
    setShowSummary(false);
    setLoadingPage(false);
    setTranslating(false);
    setSummarizing(false);
    syncOmniboxToEntry(target);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [navIndex, navStack, resolvedActiveTabId, stopSpeaking, syncOmniboxToEntry]);

  const goForward = useCallback(() => {
    if (navIndex >= navStack.length - 1) return;
    stopSpeaking();
    const targetIdx = navIndex + 1;
    const target = navStack[targetIdx];
    setTabs((prev) =>
      prev.map((tab) =>
        tab.id === resolvedActiveTabId ? { ...tab, navIndex: targetIdx } : tab,
      ),
    );
    setErrorMsg(null);
    setTranslationError(null);
    setShowSummary(false);
    syncOmniboxToEntry(target);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [navIndex, navStack, resolvedActiveTabId, stopSpeaking, syncOmniboxToEntry]);

  const handleToggleTranslation = useCallback(() => {
    if (!currentPage) {
      setAddressOverlayOpen(true);
      return;
    }
    setShowSummary(false);
    if (currentPage.isSpanish && !currentTranslation) {
      return;
    }
    if (!currentTranslation) {
      void translatePage(currentPage, ++activeRequestId.current);
      return;
    }
    setShowSpanish((prev) => !prev);
  }, [currentPage, currentTranslation, translatePage]);

  const displayedTitle =
    currentPage && showSummary && currentSummary
      ? currentSummary.title
      : currentPage && showSpanish && currentTranslation
      ? currentTranslation.title
      : currentPage?.title || '';

  const displayedBlocks =
    currentPage && showSpanish && currentTranslation
      ? currentTranslation.blocks
      : currentPage?.blocks || [];

  const handleToggleSpeak = useCallback(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setErrorMsg('Tu navegador no admite lectura en voz alta.');
      return;
    }

    if (isSpeaking) {
      stopSpeaking();
      return;
    }

    let textToRead = '';
    if (currentNav.kind === 'page' && currentPage) {
      if (showSummary && currentSummary) {
        textToRead = [
          currentSummary.title,
          ...currentSummary.summaryParagraphs,
          ...currentSummary.keyPoints,
        ].join('. ');
      } else {
        textToRead = blocksToPlainText(displayedTitle, displayedBlocks);
      }
    } else if (currentNav.kind === 'search' && currentSearch) {
      textToRead = `${currentSearch.query}. ${currentSearch.summary}`;
    } else {
      textToRead =
        'ClaroWeb. Escribe una dirección web o busca cualquier tema para leerlo sin publicidad, en español y en letra grande.';
    }

    if (!textToRead.trim()) return;

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(textToRead.slice(0, 6000));
    utterance.lang =
      currentPage && !showSpanish && !showSummary && !currentPage.isSpanish
        ? currentPage.language || 'en-US'
        : 'es-ES';
    utterance.rate = settings.speechRate;
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);
    setIsSpeaking(true);
    window.speechSynthesis.speak(utterance);
  }, [
    currentNav.kind,
    currentPage,
    currentSearch,
    currentSummary,
    displayedBlocks,
    displayedTitle,
    isSpeaking,
    settings.speechRate,
    showSpanish,
    showSummary,
    stopSpeaking,
  ]);

  const isBookmarked =
    currentPage !== undefined &&
    bookmarks.some((b) => b.url === currentPage.finalUrl || b.url === currentPage.url);

  const toggleBookmark = useCallback(() => {
    if (!currentPage) return;
    if (isBookmarked) {
      setBookmarks((prev) =>
        prev.filter((b) => b.url !== currentPage.finalUrl && b.url !== currentPage.url),
      );
    } else {
      setBookmarks((prev) => [
        {
          url: currentPage.finalUrl,
          title: displayedTitle || currentPage.title,
          domain: currentPage.domain,
          category: 'Guardado',
        },
        ...prev,
      ]);
    }
  }, [bookmarks, currentPage, displayedTitle, isBookmarked]);

  const tabSummaries: TabSummary[] = useMemo(
    () =>
      tabs.map((tab) => {
        const entry = tab.navStack[tab.navIndex] || { kind: 'home' };
        if (entry.kind === 'home') {
          return { id: tab.id, title: 'Nueva pestaña', subtitle: 'ClaroWeb' };
        }
        if (entry.kind === 'settings') {
          return { id: tab.id, title: 'Configuración', subtitle: 'claroweb://configuracion', isSettings: true };
        }
        if (entry.kind === 'bookmarks') {
          return { id: tab.id, title: 'Marcadores', subtitle: 'claroweb://marcadores' };
        }
        if (entry.kind === 'history') {
          return { id: tab.id, title: 'Historial', subtitle: 'claroweb://historial' };
        }
        if (entry.kind === 'search') {
          return { id: tab.id, title: `Buscar: ${entry.query}`, subtitle: 'Búsqueda' };
        }
        const pg = pageCache[entry.url];
        const tr = pg ? translationCache[pg.finalUrl] || translationCache[pg.url] : undefined;
        return {
          id: tab.id,
          title: tr?.title || pg?.title || entry.url,
          subtitle: pg?.domain || entry.url.replace(/^https?:\/\//, ''),
        };
      }),
    [pageCache, tabs, translationCache],
  );

  const size = FONT_SIZE_CONFIG[settings.fontSize];
  const bodySizeClass = settings.lineSpacing === 'wide' ? size.bodyWideClass : size.bodyClass;

  const rootThemeClass = isHighContrast
    ? 'bg-black text-white'
    : isDarkLike
    ? 'bg-[#0B0F19] text-slate-100'
    : isWarm
    ? 'bg-[#FAF6EE] text-stone-900'
    : 'bg-white text-slate-950';

  const tabStripClass = isHighContrast
    ? 'bg-neutral-950 border-neutral-800 text-neutral-200'
    : isDarkLike
    ? 'bg-[#171C28] border-slate-800 text-slate-300'
    : isWarm
    ? 'bg-[#EAE1CE] border-stone-300 text-stone-700'
    : 'bg-[#DFE3EA] border-slate-200 text-slate-700';

  const barSurfaceClass = isHighContrast
    ? 'bg-black border-neutral-700 text-white'
    : isDarkLike
    ? 'bg-[#202636] border-slate-800 text-slate-100'
    : isWarm
    ? 'bg-[#FAF6EE] border-stone-300/80 text-stone-900'
    : 'bg-white border-slate-200 text-slate-900';

  const omniboxClass = isHighContrast
    ? 'bg-neutral-950 border border-neutral-600 text-white'
    : isDarkLike
    ? 'bg-[#131824] border border-slate-700 text-slate-100'
    : isWarm
    ? 'bg-[#F2ECE0] border border-stone-300 text-stone-900'
    : 'bg-[#F1F3F4] border border-transparent focus-within:border-blue-500 focus-within:bg-white text-slate-900';

  const panelSurfaceClass = isHighContrast
    ? 'bg-neutral-950 border border-neutral-600 text-white'
    : isDarkLike
    ? 'bg-slate-900 border border-slate-800 text-slate-100'
    : isWarm
    ? 'bg-[#F2ECE0] border border-stone-300/80 text-stone-900'
    : 'bg-slate-50 border border-slate-200 text-slate-900';

  const mutedTextClass = isHighContrast
    ? 'text-neutral-300'
    : isDarkLike
    ? 'text-slate-400'
    : isWarm
    ? 'text-stone-600'
    : 'text-slate-600';

  const mobileAddressLabel =
    currentNav.kind === 'page'
      ? currentPage?.domain || currentNav.url.replace(/^https?:\/\//, '')
      : currentNav.kind === 'search'
      ? currentNav.query
      : currentNav.kind === 'settings'
      ? 'Configuración'
      : currentNav.kind === 'bookmarks'
      ? 'Marcadores'
      : currentNav.kind === 'history'
      ? 'Historial'
      : 'Buscar o escribir web...';

  const showReaderSidebar = currentNav.kind === 'page' || currentNav.kind === 'search';

  return (
    <div className={`min-h-screen transition-colors duration-150 ${rootThemeClass}`}>
      {/* Chrome Mobile Sticky Top Bar (54px) */}
      <header
        className={`lg:hidden sticky top-0 z-30 h-[54px] px-1.5 border-b flex items-center gap-1 ${barSurfaceClass}`}
      >
        <button
          type="button"
          onClick={goBack}
          disabled={navIndex <= 0}
          aria-label="Página anterior"
          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full disabled:opacity-30 hover:bg-black/5 dark:hover:bg-white/10 shrink-0 cursor-pointer"
        >
          <ChevronLeft className="w-6 h-6" />
        </button>

        <button
          type="button"
          onClick={() => setAddressOverlayOpen(true)}
          className={`flex-1 min-w-0 h-[40px] px-3.5 rounded-full flex items-center gap-2 text-left cursor-pointer ${omniboxClass}`}
        >
          {currentNav.kind === 'page' ? (
            <ShieldCheck
              className={`w-4 h-4 shrink-0 ${isDarkLike ? 'text-emerald-400' : 'text-emerald-700'}`}
              aria-hidden="true"
            />
          ) : currentNav.kind === 'settings' ? (
            <Settings className="w-4 h-4 shrink-0 opacity-70" aria-hidden="true" />
          ) : (
            <Search className="w-4 h-4 shrink-0 opacity-65" aria-hidden="true" />
          )}
          <span className="text-[15px] font-medium truncate">{mobileAddressLabel}</span>
        </button>

        {/* Chrome Mobile Tab Counter [ N ] */}
        <button
          type="button"
          onClick={() => setTabSwitcherOpen(true)}
          aria-label={`${tabs.length} pestañas abiertas`}
          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10 shrink-0 cursor-pointer"
        >
          <span className="w-[22px] h-[22px] rounded-[6px] border-2 border-current flex items-center justify-center text-[11px] font-bold tabular-nums leading-none">
            {tabs.length}
          </span>
        </button>

        {/* Chrome Three-Dot Menu */}
        <button
          type="button"
          onClick={() => setChromeMenuOpen(true)}
          aria-label="Menú del navegador"
          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10 shrink-0 cursor-pointer"
        >
          <MoreVertical className="w-5 h-5" />
        </button>
      </header>

      {/* Chrome Desktop Top Strip (Tabs + Omnibox Toolbar) */}
      <header className="hidden lg:block sticky top-0 z-30">
        {/* Row 1: Chrome Tab Strip */}
        <div className={`px-3 pt-2 border-b flex items-end gap-1 overflow-x-auto ${tabStripClass}`}>
          <div className="flex items-end gap-1 min-w-0 max-w-6xl">
            {tabSummaries.map((tab) => {
              const active = tab.id === resolvedActiveTabId;
              return (
                <div
                  key={tab.id}
                  className={`group flex items-center gap-2 pl-3 pr-1.5 h-10 min-w-[140px] max-w-[220px] rounded-t-xl text-sm transition-colors ${
                    active
                      ? isHighContrast
                        ? 'bg-black text-white font-semibold'
                        : isDarkLike
                        ? 'bg-[#202636] text-white font-semibold'
                        : isWarm
                        ? 'bg-[#FAF6EE] text-stone-950 font-semibold'
                        : 'bg-white text-slate-950 font-semibold'
                      : 'opacity-80 hover:opacity-100 hover:bg-black/5 dark:hover:bg-white/5'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => selectTab(tab.id)}
                    className="flex-1 min-w-0 h-full flex items-center gap-2 text-left cursor-pointer"
                  >
                    {tab.isSettings ? (
                      <Settings className="w-4 h-4 shrink-0 opacity-75" />
                    ) : (
                      <Globe className="w-4 h-4 shrink-0 opacity-75" />
                    )}
                    <span className="truncate text-[13px]">{tab.title}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => closeTab(tab.id)}
                    aria-label={`Cerrar pestaña ${tab.title}`}
                    className="w-6 h-6 rounded-full flex items-center justify-center opacity-60 hover:opacity-100 hover:bg-black/10 dark:hover:bg-white/15 shrink-0 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}

            <button
              type="button"
              onClick={() => openNewTab({ kind: 'home' })}
              aria-label="Nueva pestaña"
              className="w-9 h-9 mb-0.5 ml-1 rounded-full flex items-center justify-center hover:bg-black/10 dark:hover:bg-white/10 shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Row 2: Chrome Omnibox Toolbar */}
        <div className={`px-4 h-[52px] border-b flex items-center gap-3 ${barSurfaceClass}`}>
          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={goBack}
              disabled={navIndex <= 0}
              aria-label="Atrás"
              className="w-9 h-9 flex items-center justify-center rounded-full disabled:opacity-30 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={goForward}
              disabled={navIndex >= navStack.length - 1}
              aria-label="Adelante"
              className="w-9 h-9 flex items-center justify-center rounded-full disabled:opacity-30 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => {
                if (currentNav.kind === 'page') void loadUrl(currentNav.url, false, true);
                else if (currentNav.kind === 'search') void runSearch(currentNav.query, false, true);
              }}
              aria-label="Recargar"
              className="w-9 h-9 flex items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <RotateCw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={goHome}
              aria-label="Nueva pestaña / Inicio"
              className="w-9 h-9 flex items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <Home className="w-4 h-4" />
            </button>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (desktopInput.trim()) {
                handleSubmitInput(desktopInput.trim());
              }
            }}
            className="flex-1 max-w-4xl"
          >
            <div className={`h-[38px] rounded-full px-3.5 flex items-center gap-2 ${omniboxClass}`}>
              {currentNav.kind === 'page' ? (
                <ShieldCheck
                  className={`w-4 h-4 shrink-0 ${isDarkLike ? 'text-emerald-400' : 'text-emerald-700'}`}
                  aria-hidden="true"
                />
              ) : (
                <Search className="w-4 h-4 shrink-0 opacity-60" aria-hidden="true" />
              )}
              <input
                type="text"
                value={desktopInput}
                onChange={(e) => setDesktopInput(e.target.value)}
                placeholder="Busca en la web o escribe una dirección..."
                aria-label="Barra de direcciones"
                className="flex-1 min-w-0 bg-transparent text-[14px] focus:outline-none placeholder:opacity-60"
              />
              {currentNav.kind === 'page' && currentPage && (
                <button
                  type="button"
                  onClick={toggleBookmark}
                  aria-label={isBookmarked ? 'Quitar marcador' : 'Añadir esta pestaña a marcadores'}
                  className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 shrink-0 cursor-pointer"
                >
                  <Bookmark
                    className={`w-4 h-4 ${isBookmarked ? 'fill-blue-500 text-blue-500' : 'opacity-70'}`}
                  />
                </button>
              )}
            </div>
          </form>

          <div className="flex items-center gap-1.5 ml-auto shrink-0">
            <button
              type="button"
              onClick={toggleQuickDarkTheme}
              aria-label={isDarkLike ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'}
              className="h-9 px-3 rounded-full text-sm font-semibold whitespace-nowrap flex items-center gap-1.5 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              {isDarkLike ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              <span>{isDarkLike ? 'Claro' : 'Oscuro'}</span>
            </button>

            <button
              type="button"
              onClick={() => pushEntryToActiveTab({ kind: 'settings' })}
              aria-label="Configuración del navegador"
              className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <Settings className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setChromeMenuOpen(true)}
              aria-label="Menú de Chrome"
              className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <MoreVertical className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-5 pb-24 lg:py-8">
        <div
          className={
            showReaderSidebar
              ? 'lg:grid lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-10 lg:items-start'
              : 'max-w-4xl mx-auto'
          }
        >
          {/* Primary Reading / Browsing Column */}
          <div className="min-w-0 max-w-3xl mx-auto w-full">
            {loadingPage ? (
              <div className={`rounded-2xl p-8 text-center space-y-4 ${panelSurfaceClass}`}>
                <Loader2 className="w-9 h-9 mx-auto animate-spin text-blue-600" />
                <div className="space-y-1">
                  <p className="text-[20px] font-bold">
                    {currentNav.kind === 'search'
                      ? 'Buscando en español...'
                      : 'Detectando contenido principal y quitando anuncios...'}
                  </p>
                  <p className={`text-[16px] ${mutedTextClass}`}>
                    Bloqueando publicidad, rastreadores y ventanas emergentes.
                  </p>
                </div>
              </div>
            ) : errorMsg ? (
              <div className={`rounded-2xl p-6 space-y-4 ${panelSurfaceClass}`}>
                <h2 className="text-[22px] font-bold">
                  {currentNav.kind === 'search'
                    ? 'No se pudo completar la búsqueda'
                    : 'No se pudo abrir esta página'}
                </h2>
                <p className={`text-[18px] leading-relaxed ${mutedTextClass}`}>{errorMsg}</p>
                <div className="flex flex-wrap gap-3 pt-1">
                  {(currentNav.kind === 'page' || currentNav.kind === 'search') && (
                    <button
                      type="button"
                      onClick={() => {
                        if (currentNav.kind === 'page') {
                          void loadUrl(currentNav.url, false, true);
                        } else if (currentNav.kind === 'search') {
                          void runSearch(currentNav.query, false, true);
                        }
                      }}
                      className="min-h-[48px] px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-base inline-flex items-center gap-2 cursor-pointer"
                    >
                      <RotateCw className="w-4 h-4" />
                      <span>Reintentar</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={goHome}
                    className={`min-h-[48px] px-5 py-2.5 rounded-xl border font-semibold text-base cursor-pointer ${
                      isDarkLike
                        ? 'border-slate-700 bg-slate-800 text-white hover:bg-slate-700'
                        : 'border-slate-300 bg-white text-slate-900 hover:bg-slate-100'
                    }`}
                  >
                    Volver al inicio
                  </button>
                  {currentNav.kind === 'page' && (
                    <>
                      <button
                        type="button"
                        onClick={() => void runSearch(currentNav.url.replace(/^https?:\/\//, ''), true)}
                        className={`min-h-[48px] px-5 py-2.5 rounded-xl border font-semibold text-base cursor-pointer ${
                          isDarkLike
                            ? 'border-slate-700 bg-slate-800 text-white hover:bg-slate-700'
                            : 'border-slate-300 bg-white text-slate-900 hover:bg-slate-100'
                        }`}
                      >
                        Buscar en su lugar
                      </button>
                      {/^https?:\/\//i.test(currentNav.url) && (
                        <a
                          href={currentNav.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`min-h-[48px] px-5 py-2.5 rounded-xl border font-semibold text-base inline-flex items-center gap-2 ${
                            isDarkLike
                              ? 'border-slate-700 bg-slate-800 text-white hover:bg-slate-700'
                              : 'border-slate-300 bg-white text-slate-900 hover:bg-slate-100'
                          }`}
                        >
                          <ExternalLink className="w-4 h-4" />
                          <span>Abrir en pestaña nueva</span>
                        </a>
                      )}
                    </>
                  )}
                </div>
              </div>
            ) : currentNav.kind === 'home' ? (
              <HomeView
                theme={settings.theme}
                fontSize={settings.fontSize}
                bookmarks={bookmarks}
                history={history}
                totalAdsBlocked={totalAdsBlocked}
                showShortcuts={settings.showShortcuts}
                onSubmitInput={handleSubmitInput}
                onAddBookmark={(item) =>
                  setBookmarks((prev) => [item, ...prev.filter((b) => b.url !== item.url)])
                }
                onRemoveBookmark={(url) =>
                  setBookmarks((prev) => prev.filter((b) => b.url !== url))
                }
                onClearHistory={() => setHistory([])}
              />
            ) : currentNav.kind === 'settings' ? (
              <BrowserSettingsView
                settings={settings}
                totalAdsBlocked={totalAdsBlocked}
                historyCount={history.length}
                activePageDomain={currentPage?.domain || history[0]?.domain}
                onUpdateSettings={updateSettings}
                onClearHistory={() => setHistory([])}
                onClearCache={() => {
                  setPageCache({});
                  setTranslationCache({});
                  setSummaryCache({});
                  setSearchCache({});
                }}
                onResetAllSettings={() => {
                  const sysDark = getSystemDark();
                  setSettings({
                    ...DEFAULT_READER_SETTINGS,
                    theme: resolveEffectiveTheme(DEFAULT_READER_SETTINGS.themePreference, sysDark),
                  });
                }}
              />
            ) : currentNav.kind === 'bookmarks' || currentNav.kind === 'history' ? (
              <LibraryView
                mode={currentNav.kind}
                theme={settings.theme}
                bookmarks={bookmarks}
                history={history}
                onOpenUrl={(url) => void loadUrl(url, true)}
                onRemoveBookmark={(url) =>
                  setBookmarks((prev) => prev.filter((b) => b.url !== url))
                }
                onClearHistory={() => setHistory([])}
              />
            ) : currentNav.kind === 'search' && currentSearch ? (
              <SearchResultsView
                searchResult={currentSearch}
                fontSize={settings.fontSize}
                fontFamily={settings.fontFamily}
                theme={settings.theme}
                onOpenUrl={(url) => void loadUrl(url, true)}
              />
            ) : currentNav.kind === 'page' && currentPage ? (
              <article className="space-y-6">
                <div className="space-y-3 border-b border-black/10 dark:border-white/15 pb-5">
                  <div className={`flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[15px] font-medium ${mutedTextClass}`}>
                    <span className="font-semibold">{currentPage.siteName || currentPage.domain}</span>
                    <span aria-hidden="true">·</span>
                    {activeWhitelistRule || currentPage.compatibilityMode ? (
                      <span>Lista blanca activa</span>
                    ) : (
                      <span>
                        <span className="tabular-nums font-semibold">{currentPage.shield.totalBlocked}</span>{' '}
                        anuncios bloqueados
                      </span>
                    )}
                    <span aria-hidden="true">·</span>
                    <span>
                      <span className="tabular-nums">{currentPage.readingMinutes}</span> min de lectura
                    </span>
                  </div>

                  <h1
                    className={`${size.h1Class} font-bold text-balance ${
                      settings.fontFamily === 'serif' ? 'font-reader-serif' : 'font-reader-sans'
                    }`}
                  >
                    {displayedTitle}
                  </h1>

                  {currentPage.byline && (
                    <p className={`text-[15px] ${mutedTextClass}`}>{currentPage.byline}</p>
                  )}

                  <div className="pt-1 flex flex-wrap items-center gap-2.5">
                    {!currentPage.isSpanish && (
                      translating ? (
                        <div className="min-h-[44px] flex items-center gap-2 text-[15px] font-semibold text-blue-600 dark:text-sky-400">
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Traduciendo al español...</span>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={handleToggleTranslation}
                          className={`min-h-[44px] px-4 py-2 rounded-xl border text-[15px] font-semibold flex items-center gap-2 cursor-pointer transition-colors whitespace-nowrap ${
                            isHighContrast
                              ? 'border-neutral-600 bg-neutral-950 text-sky-300 hover:bg-neutral-900'
                              : isDarkLike
                              ? 'border-slate-700 bg-slate-900 text-sky-300 hover:bg-slate-800'
                              : isWarm
                              ? 'border-stone-300 bg-[#EFE8D8] text-blue-800 hover:bg-[#E7DEC9]'
                              : 'border-slate-200 bg-slate-50 text-blue-700 hover:bg-slate-100'
                          }`}
                        >
                          <Languages className="w-4 h-4" />
                          <span>
                            {showSpanish && currentTranslation
                              ? 'En español · Ver original'
                              : 'Traducir al español'}
                          </span>
                        </button>
                      )
                    )}

                    <button
                      type="button"
                      onClick={() => void handleToggleSummary()}
                      disabled={summarizing || currentPage.blocks.length === 0}
                      className={`min-h-[44px] px-4 py-2 rounded-xl border text-[15px] font-semibold flex items-center gap-2 cursor-pointer transition-colors whitespace-nowrap disabled:opacity-45 ${
                        showSummary
                          ? 'bg-blue-600 border-blue-600 text-white'
                          : isHighContrast
                          ? 'border-neutral-600 bg-neutral-950 text-white hover:bg-neutral-900'
                          : isDarkLike
                          ? 'border-slate-700 bg-slate-900 text-slate-100 hover:bg-slate-800'
                          : isWarm
                          ? 'border-stone-300 bg-[#EFE8D8] text-stone-900 hover:bg-[#E7DEC9]'
                          : 'border-slate-200 bg-slate-50 text-slate-900 hover:bg-slate-100'
                      }`}
                    >
                      {summarizing ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <FileText className="w-4 h-4" />
                      )}
                      <span>
                        {summarizing
                          ? 'Resumiendo...'
                          : showSummary
                          ? 'Ver artículo completo'
                          : 'Resumen fácil'}
                      </span>
                    </button>

                    {/^https?:\/\//i.test(currentPage.finalUrl) && (
                      <a
                        href={currentPage.finalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`min-h-[44px] px-4 py-2 rounded-xl border text-[15px] font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap ${
                          isHighContrast
                            ? 'border-neutral-600 bg-neutral-950 text-white hover:bg-neutral-900'
                            : isDarkLike
                            ? 'border-slate-700 bg-slate-900 text-slate-100 hover:bg-slate-800'
                            : isWarm
                            ? 'border-stone-300 bg-[#EFE8D8] text-stone-900 hover:bg-[#E7DEC9]'
                            : 'border-slate-200 bg-slate-50 text-slate-900 hover:bg-slate-100'
                        }`}
                      >
                        <ExternalLink className="w-4 h-4" />
                        <span>Abrir fuera</span>
                      </a>
                    )}

                    {translationError && (
                      <div className="w-full pt-1 flex flex-wrap items-center gap-3">
                        <span className="text-[15px] font-medium text-red-600 dark:text-red-400">
                          {translationError}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            if (inlineErrorKind === 'summarize') {
                              void handleToggleSummary();
                            } else {
                              void translatePage(currentPage, ++activeRequestId.current);
                            }
                          }}
                          className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                            isDarkLike
                              ? 'border-slate-700 bg-slate-800 text-white hover:bg-slate-700'
                              : 'border-slate-300 bg-white text-slate-900 hover:bg-slate-100'
                          }`}
                        >
                          <RotateCw className="w-4 h-4" />
                          <span>
                            {inlineErrorKind === 'summarize' ? 'Reintentar resumen' : 'Reintentar traducción'}
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {(activeWhitelistRule || currentPage.compatibilityMode) && (
                  <div className={`rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${panelSurfaceClass}`}>
                    <div className="space-y-1 min-w-0">
                      <p className="text-[15px] font-bold">
                        Modo compatible en lista blanca ({activeWhitelistRule?.domain || currentPage.domain})
                      </p>
                      <p className={`text-sm leading-snug ${mutedTextClass}`}>
                        {activeWhitelistRule?.disableScriptBlocking || currentPage.compatibilityMode
                          ? 'Bloqueo de scripts desactivado para conservar la visualización del sitio.'
                          : 'Traducción automática desactivada para mantener el idioma original.'}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {/^https?:\/\//i.test(currentPage.finalUrl) && (
                        <a
                          href={currentPage.finalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[44px] px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <ExternalLink className="w-4 h-4" />
                          <span>Abrir web original</span>
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => pushEntryToActiveTab({ kind: 'settings' })}
                        className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-sm font-semibold whitespace-nowrap cursor-pointer ${
                          isDarkLike
                            ? 'border-slate-700 bg-slate-800 text-slate-100 hover:bg-slate-700'
                            : 'border-slate-300 bg-white text-slate-900 hover:bg-slate-100'
                        }`}
                      >
                        Ajustar lista
                      </button>
                    </div>
                  </div>
                )}

                {showSummary && currentSummary ? (
                  <div
                    className={`space-y-6 ${
                      settings.fontFamily === 'serif' ? 'font-reader-serif' : 'font-reader-sans'
                    } ${isDarkLike ? 'tracking-[0.01em]' : ''}`}
                  >
                    <div className={`rounded-2xl p-5 sm:p-6 space-y-4 ${panelSurfaceClass}`}>
                      <p className={`text-sm font-bold uppercase tracking-wide ${mutedTextClass}`}>
                        Resumen en lectura fácil
                      </p>
                      {currentSummary.summaryParagraphs.map((para, idx) => (
                        <p key={idx} className={bodySizeClass}>
                          {para}
                        </p>
                      ))}
                    </div>

                    {currentSummary.keyPoints.length > 0 && (
                      <div className="space-y-3">
                        <h2 className={`${size.h2Class} font-bold`}>Puntos clave</h2>
                        <ul className={`${bodySizeClass} pl-6 space-y-3 list-disc`}>
                          {currentSummary.keyPoints.map((pt, idx) => (
                            <li key={idx}>{pt}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                ) : (
                  <ReaderContent
                    blocks={displayedBlocks}
                    fontSize={settings.fontSize}
                    fontFamily={settings.fontFamily}
                    theme={settings.theme}
                    lineSpacing={settings.lineSpacing}
                    autoSubtitles={settings.autoSubtitles}
                    onNavigate={(href) => void loadUrl(href, true)}
                  />
                )}
              </article>
            ) : null}
          </div>

          {/* Desktop Right Control & Shield Sidebar (on article/search pages) */}
          {showReaderSidebar && (
            <aside className="hidden lg:block sticky top-32 space-y-5">
              {currentPage && (
                <div className={`rounded-2xl p-5 space-y-3 ${panelSurfaceClass}`}>
                  <div className="flex items-center gap-2.5">
                    <ShieldCheck
                      className={`w-5 h-5 ${isDarkLike ? 'text-emerald-400' : 'text-emerald-700'}`}
                    />
                    <h2 className="text-base font-bold">Protección sin publicidad</h2>
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-sm pt-1">
                    <div>
                      <p className={`text-xs ${mutedTextClass}`}>Anuncios</p>
                      <p className="text-lg font-bold tabular-nums">{currentPage.shield.adsRemoved}</p>
                    </div>
                    <div>
                      <p className={`text-xs ${mutedTextClass}`}>Rastreadores</p>
                      <p className="text-lg font-bold tabular-nums">{currentPage.shield.trackersRemoved}</p>
                    </div>
                    <div>
                      <p className={`text-xs ${mutedTextClass}`}>Scripts ocultos</p>
                      <p className="text-lg font-bold tabular-nums">{currentPage.shield.scriptsRemoved}</p>
                    </div>
                    <div>
                      <p className={`text-xs ${mutedTextClass}`}>Ventanas / cookies</p>
                      <p className="text-lg font-bold tabular-nums">{currentPage.shield.popupsRemoved}</p>
                    </div>
                  </div>
                  <div className="pt-2 flex gap-2">
                    <button
                      type="button"
                      onClick={toggleBookmark}
                      className={`flex-1 min-h-[44px] px-3 py-2 rounded-xl border text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer ${
                        isHighContrast
                          ? 'border-neutral-600 bg-black text-white hover:bg-neutral-900'
                          : isDarkLike
                          ? 'border-slate-700 bg-slate-800 hover:bg-slate-700'
                          : 'border-slate-200 bg-white hover:bg-slate-100'
                      }`}
                    >
                      <Bookmark className={`w-4 h-4 ${isBookmarked ? 'fill-blue-500 text-blue-500' : ''}`} />
                      <span>{isBookmarked ? 'Guardado' : 'Guardar'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleToggleSpeak}
                      className={`flex-1 min-h-[44px] px-3 py-2 rounded-xl border text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer ${
                        isHighContrast
                          ? 'border-neutral-600 bg-black text-white hover:bg-neutral-900'
                          : isDarkLike
                          ? 'border-slate-700 bg-slate-800 hover:bg-slate-700'
                          : 'border-slate-200 bg-white hover:bg-slate-100'
                      }`}
                    >
                      {isSpeaking ? <Square className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                      <span>{isSpeaking ? 'Detener' : 'Escuchar'}</span>
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={toggleCurrentSiteWhitelist}
                    className={`w-full min-h-[44px] px-3 py-2 rounded-xl border text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer ${
                      activeWhitelistRule
                        ? 'bg-blue-600 border-blue-600 text-white hover:bg-blue-700'
                        : isHighContrast
                        ? 'border-neutral-600 bg-black text-white hover:bg-neutral-900'
                        : isDarkLike
                        ? 'border-slate-700 bg-slate-800 hover:bg-slate-700'
                        : 'border-slate-200 bg-white hover:bg-slate-100'
                    }`}
                  >
                    <Globe className="w-4 h-4 shrink-0" />
                    <span className="truncate">
                      {activeWhitelistRule ? 'En lista blanca · Desactivar' : 'Añadir a lista blanca'}
                    </span>
                  </button>
                </div>
              )}

              <div className={`rounded-2xl p-5 space-y-4 ${panelSurfaceClass}`}>
                <h2 className="text-base font-bold">Accesibilidad y letra grande</h2>
                <TypographyControls settings={settings} onChange={updateSettings} />
              </div>
            </aside>
          )}
        </div>
      </main>

      {/* Mobile Fixed Bottom Thumb Bar (52px) */}
      <nav
        aria-label="Navegación inferior"
        className={`lg:hidden fixed bottom-0 left-0 right-0 z-40 border-t backdrop-blur-md pb-safe ${barSurfaceClass}`}
      >
        <div className="grid grid-cols-4 items-center h-[52px]">
          <button
            type="button"
            onClick={goHome}
            className={`min-h-[46px] flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
              currentNav.kind === 'home'
                ? 'text-blue-600 dark:text-sky-400 font-bold'
                : 'opacity-75 hover:opacity-100'
            }`}
          >
            <Home className="w-[21px] h-[21px]" />
            <span className="text-[11px] leading-none whitespace-nowrap">Inicio</span>
          </button>

          <button
            type="button"
            onClick={handleToggleTranslation}
            disabled={translating || (currentPage?.isSpanish && !currentTranslation)}
            className={`min-h-[46px] flex flex-col items-center justify-center gap-0.5 cursor-pointer disabled:opacity-40 ${
              currentPage && showSpanish && currentTranslation
                ? 'text-blue-600 dark:text-sky-400 font-bold'
                : 'opacity-75 hover:opacity-100'
            }`}
          >
            {translating ? (
              <Loader2 className="w-[21px] h-[21px] animate-spin" />
            ) : (
              <Languages className="w-[21px] h-[21px]" />
            )}
            <span className="text-[11px] leading-none whitespace-nowrap">
              {currentPage && showSpanish && currentTranslation ? 'Original' : 'Español'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setTypographySheetOpen(true)}
            className={`min-h-[46px] flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
              typographySheetOpen
                ? 'text-blue-600 dark:text-sky-400 font-bold'
                : 'opacity-75 hover:opacity-100'
            }`}
          >
            <TypeIcon className="w-[21px] h-[21px]" />
            <span className="text-[11px] leading-none whitespace-nowrap">Letra Aa</span>
          </button>

          <button
            type="button"
            onClick={handleToggleSpeak}
            className={`min-h-[46px] flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
              isSpeaking ? 'text-blue-600 dark:text-sky-400 font-bold' : 'opacity-75 hover:opacity-100'
            }`}
          >
            {isSpeaking ? (
              <Square className="w-[21px] h-[21px]" />
            ) : (
              <Volume2 className="w-[21px] h-[21px]" />
            )}
            <span className="text-[11px] leading-none whitespace-nowrap">
              {isSpeaking ? 'Detener' : 'Escuchar'}
            </span>
          </button>
        </div>
      </nav>

      {/* Modals & Menus */}
      <AddressOverlay
        open={addressOverlayOpen}
        initialQuery={
          currentNav.kind === 'page'
            ? currentPage?.finalUrl || currentNav.url
            : currentNav.kind === 'search'
            ? currentNav.query
            : ''
        }
        theme={settings.theme}
        history={history}
        onClose={() => setAddressOverlayOpen(false)}
        onSubmitInput={handleSubmitInput}
      />

      <TypographySheet
        open={typographySheetOpen}
        onClose={() => setTypographySheetOpen(false)}
        settings={settings}
        onChange={updateSettings}
      />

      <ChromeMenu
        open={chromeMenuOpen}
        theme={settings.theme}
        isDarkLike={isDarkLike}
        currentDomain={currentPage?.domain}
        currentUrl={currentNav.kind === 'page' ? currentPage?.finalUrl || currentNav.url : undefined}
        isWhitelisted={Boolean(activeWhitelistRule)}
        onToggleCurrentSiteWhitelist={currentPage ? toggleCurrentSiteWhitelist : undefined}
        onClose={() => setChromeMenuOpen(false)}
        onNewTab={() => openNewTab({ kind: 'home' })}
        onOpenBookmarks={() => pushEntryToActiveTab({ kind: 'bookmarks' })}
        onOpenHistory={() => pushEntryToActiveTab({ kind: 'history' })}
        onOpenSettings={() => pushEntryToActiveTab({ kind: 'settings' })}
        onOpenTypography={() => setTypographySheetOpen(true)}
        onToggleDark={toggleQuickDarkTheme}
      />

      <TabSwitcherModal
        open={tabSwitcherOpen}
        tabs={tabSummaries}
        activeTabId={resolvedActiveTabId}
        theme={settings.theme}
        onSelectTab={selectTab}
        onCloseTab={closeTab}
        onNewTab={() => openNewTab({ kind: 'home' })}
        onClose={() => setTabSwitcherOpen(false)}
      />
    </div>
  );
}
