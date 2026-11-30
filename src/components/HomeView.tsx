import { useState } from 'react';
import { Globe, Plus, Search, ShieldCheck, X } from 'lucide-react';
import type { BookmarkItem, HistoryItem } from '../../shared/types.ts';
import { FONT_SIZE_CONFIG, type FontSizePreset, type ReadingTheme } from '../constants/bookmarks.ts';
import { looksLikeUrl } from './AddressOverlay.tsx';

interface HomeViewProps {
  theme: ReadingTheme;
  fontSize: FontSizePreset;
  bookmarks: BookmarkItem[];
  history: HistoryItem[];
  totalAdsBlocked: number;
  showShortcuts: boolean;
  onSubmitInput: (input: string, forceSearch?: boolean) => void;
  onAddBookmark: (item: BookmarkItem) => void;
  onRemoveBookmark: (url: string) => void;
  onClearHistory: () => void;
}

function getMonogram(title: string, domain: string): string {
  const clean = (title || domain).replace(/^Video:\s*/i, '').trim();
  return clean.slice(0, 2).toUpperCase() || 'W';
}

export function HomeView({
  theme,
  fontSize,
  bookmarks,
  history,
  totalAdsBlocked,
  showShortcuts,
  onSubmitInput,
  onAddBookmark,
  onRemoveBookmark,
}: HomeViewProps) {
  const [query, setQuery] = useState('');
  const [addingShortcut, setAddingShortcut] = useState(false);
  const [shortcutTitle, setShortcutTitle] = useState('');
  const [shortcutUrl, setShortcutUrl] = useState('');

  const size = FONT_SIZE_CONFIG[fontSize];
  const isDark = theme === 'dark' || theme === 'high-contrast';
  const isHighContrast = theme === 'high-contrast';
  const isUrl = looksLikeUrl(query);

  const mutedTextClass = isHighContrast
    ? 'text-neutral-300'
    : isDark
    ? 'text-slate-400'
    : theme === 'warm'
    ? 'text-stone-600'
    : 'text-slate-600';

  const tileHoverClass = isHighContrast
    ? 'hover:bg-neutral-900 text-white'
    : isDark
    ? 'hover:bg-slate-800/80 text-slate-100'
    : theme === 'warm'
    ? 'hover:bg-[#EAE1CE] text-stone-900'
    : 'hover:bg-slate-100 text-slate-900';

  const circleIconClass = isHighContrast
    ? 'bg-neutral-900 border border-neutral-600 text-sky-300'
    : isDark
    ? 'bg-slate-800 border border-slate-700 text-sky-300'
    : theme === 'warm'
    ? 'bg-[#EFE8D8] border border-stone-300 text-blue-700'
    : 'bg-slate-100 border border-slate-200 text-blue-700';

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    onSubmitInput(query.trim());
  };

  const handleSaveShortcut = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedUrl = shortcutUrl.trim();
    if (!trimmedUrl) return;
    const normalized = /^https?:\/\//i.test(trimmedUrl) ? trimmedUrl : `https://${trimmedUrl}`;
    let domain = trimmedUrl;
    try {
      domain = new URL(normalized).hostname.replace(/^www\./, '');
    } catch {
      return;
    }
    onAddBookmark({
      url: normalized,
      title: shortcutTitle.trim() || domain,
      domain,
      category: 'Guardado',
    });
    setShortcutTitle('');
    setShortcutUrl('');
    setAddingShortcut(false);
  };

  return (
    <div className="space-y-8 pt-4 sm:pt-8">
      {/* Chrome-style New Tab Header + Rounded-Full Omnibox */}
      <section className="space-y-5 text-center max-w-2xl mx-auto">
        <div className="space-y-2">
          <h1 className="text-[36px] sm:text-[46px] font-bold tracking-tight leading-none">
            ClaroWeb
          </h1>
          <p className={`text-[16px] sm:text-[18px] ${mutedTextClass}`}>
            Navegador sin publicidad · Traductor al español · Letra grande
          </p>
        </div>

        <form onSubmit={handleSearchSubmit} className="pt-1">
          <div
            className={`flex items-center rounded-full border pl-4 pr-1.5 py-1.5 shadow-sm transition-shadow focus-within:ring-2 focus-within:ring-blue-600 ${
              isHighContrast
                ? 'bg-neutral-950 border-neutral-600 text-white'
                : isDark
                ? 'bg-slate-900 border-slate-700 text-white'
                : theme === 'warm'
                ? 'bg-[#F2ECE0] border-stone-300 text-stone-900'
                : 'bg-white border-slate-300 text-slate-900'
            }`}
          >
            {isUrl ? (
              <Globe className="w-5 h-5 shrink-0 opacity-65 mr-2.5" aria-hidden="true" />
            ) : (
              <Search className="w-5 h-5 shrink-0 opacity-65 mr-2.5" aria-hidden="true" />
            )}
            <input
              type="text"
              inputMode="url"
              autoCapitalize="none"
              autoCorrect="off"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar en la web o escribir una URL"
              aria-label="Buscar en la web o escribir una dirección"
              className="flex-1 min-w-0 min-h-[44px] bg-transparent text-[18px] focus:outline-none placeholder:opacity-65"
            />
            <button
              type="submit"
              disabled={!query.trim()}
              className="min-h-[44px] px-5 rounded-full bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white font-semibold text-[16px] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              {isUrl ? 'Ir' : 'Buscar'}
            </button>
          </div>
        </form>

        <div className={`inline-flex items-center gap-2 text-sm font-medium ${mutedTextClass}`}>
          <ShieldCheck
            className={`w-4 h-4 shrink-0 ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`}
            aria-hidden="true"
          />
          <span>
            <span className="font-bold tabular-nums">{totalAdsBlocked}</span> anuncios y
            rastreadores bloqueados
          </span>
        </div>
      </section>

      {/* Chrome-style Speed Dial Shortcuts Grid */}
      {showShortcuts && (
        <section className="max-w-2xl mx-auto space-y-3">
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 sm:gap-3">
            {bookmarks.map((item) => (
              <div key={item.url} className="relative group">
                <button
                  type="button"
                  onClick={() => onSubmitInput(item.url)}
                  className={`w-full rounded-2xl p-3 flex flex-col items-center gap-2.5 transition-colors cursor-pointer ${tileHoverClass}`}
                >
                  <div
                    className={`w-14 h-14 rounded-full flex items-center justify-center text-[17px] font-bold shrink-0 ${circleIconClass}`}
                  >
                    {getMonogram(item.title, item.domain)}
                  </div>
                  <div className="w-full min-w-0 text-center">
                    <p
                      className={`${
                        size.px >= 26 ? 'text-[16px]' : 'text-[14px]'
                      } font-semibold leading-tight truncate`}
                    >
                      {item.title}
                    </p>
                  </div>
                </button>
                {item.category === 'Guardado' && (
                  <button
                    type="button"
                    onClick={() => onRemoveBookmark(item.url)}
                    aria-label={`Quitar ${item.title}`}
                    className="absolute top-1 right-1 w-7 h-7 rounded-full bg-black/10 dark:bg-white/15 flex items-center justify-center opacity-80 hover:opacity-100 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}

            <button
              type="button"
              onClick={() => setAddingShortcut((prev) => !prev)}
              className={`w-full rounded-2xl p-3 flex flex-col items-center gap-2.5 transition-colors cursor-pointer ${tileHoverClass}`}
            >
              <div
                className={`w-14 h-14 rounded-full flex items-center justify-center shrink-0 ${circleIconClass}`}
              >
                <Plus className="w-6 h-6" />
              </div>
              <span className="text-[14px] font-semibold leading-tight">Agregar acceso</span>
            </button>
          </div>

          {addingShortcut && (
            <form
              onSubmit={handleSaveShortcut}
              className={`rounded-2xl p-4 space-y-3 border ${
                isHighContrast
                  ? 'bg-neutral-950 border-neutral-600'
                  : isDark
                  ? 'bg-slate-900 border-slate-800'
                  : theme === 'warm'
                  ? 'bg-[#F2ECE0] border-stone-300'
                  : 'bg-slate-50 border-slate-200'
              }`}
            >
              <p className="text-sm font-bold">Nuevo acceso directo</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={shortcutTitle}
                  onChange={(e) => setShortcutTitle(e.target.value)}
                  placeholder="Nombre (ej: Mi diario)"
                  className={`min-h-[44px] px-3 rounded-xl border text-base ${
                    isDark
                      ? 'bg-slate-800 border-slate-700 text-white'
                      : 'bg-white border-slate-300 text-slate-900'
                  }`}
                />
                <input
                  type="text"
                  inputMode="url"
                  value={shortcutUrl}
                  onChange={(e) => setShortcutUrl(e.target.value)}
                  placeholder="Dirección (ej: clarin.com)"
                  className={`min-h-[44px] px-3 rounded-xl border text-base ${
                    isDark
                      ? 'bg-slate-800 border-slate-700 text-white'
                      : 'bg-white border-slate-300 text-slate-900'
                  }`}
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAddingShortcut(false)}
                  className="min-h-[40px] px-4 rounded-xl text-sm font-semibold opacity-75 hover:opacity-100 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={!shortcutUrl.trim()}
                  className="min-h-[40px] px-4 rounded-xl bg-blue-600 text-white text-sm font-semibold disabled:opacity-45 cursor-pointer"
                >
                  Guardar
                </button>
              </div>
            </form>
          )}
        </section>
      )}

      {history.length > 0 && (
        <section className="max-w-2xl mx-auto space-y-2.5 pt-2">
          <p className={`text-sm font-semibold ${mutedTextClass}`}>Abiertos recientemente</p>
          <div className="flex flex-wrap gap-2">
            {history.slice(0, 4).map((item) => (
              <button
                key={item.url + item.visitedAt}
                type="button"
                onClick={() => onSubmitInput(item.url)}
                className={`min-h-[42px] px-3.5 py-2 rounded-xl border text-sm font-medium truncate max-w-[240px] cursor-pointer transition-colors ${
                  isHighContrast
                    ? 'bg-neutral-950 border-neutral-700 text-white hover:bg-neutral-900'
                    : isDark
                    ? 'bg-slate-900 border-slate-800 text-slate-200 hover:bg-slate-800'
                    : theme === 'warm'
                    ? 'bg-[#F2ECE0] border-stone-300 text-stone-900 hover:bg-[#EAE1CE]'
                    : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100'
                }`}
              >
                {item.title}
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
