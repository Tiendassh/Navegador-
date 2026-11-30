import { ArrowRight, Bookmark, History, Trash2 } from 'lucide-react';
import type { BookmarkItem, HistoryItem } from '../../shared/types.ts';
import type { ReadingTheme } from '../constants/bookmarks.ts';

interface LibraryViewProps {
  mode: 'bookmarks' | 'history';
  theme: ReadingTheme;
  bookmarks: BookmarkItem[];
  history: HistoryItem[];
  onOpenUrl: (url: string) => void;
  onRemoveBookmark: (url: string) => void;
  onClearHistory: () => void;
}

export function LibraryView({
  mode,
  theme,
  bookmarks,
  history,
  onOpenUrl,
  onRemoveBookmark,
  onClearHistory,
}: LibraryViewProps) {
  const isDarkLike = theme === 'dark' || theme === 'high-contrast';
  const isHighContrast = theme === 'high-contrast';
  const isWarm = theme === 'warm';

  const cardClass = isHighContrast
    ? 'bg-neutral-950 border border-neutral-600 text-white'
    : isDarkLike
    ? 'bg-slate-900 border border-slate-800 text-slate-100'
    : isWarm
    ? 'bg-[#F2ECE0] border border-stone-300/80 text-stone-900'
    : 'bg-white border border-slate-200 text-slate-900';

  const mutedClass = isHighContrast
    ? 'text-neutral-300'
    : isDarkLike
    ? 'text-slate-400'
    : isWarm
    ? 'text-stone-600'
    : 'text-slate-600';

  if (mode === 'bookmarks') {
    return (
      <div className="space-y-5">
        <div className="flex items-center gap-2.5">
          <Bookmark className="w-6 h-6 text-blue-600 dark:text-sky-400" aria-hidden="true" />
          <h1 className="text-[26px] font-bold">Marcadores</h1>
        </div>
        <div className="space-y-3">
          {bookmarks.map((item) => (
            <div
              key={item.url}
              className={`rounded-2xl p-4 flex items-center justify-between gap-3 ${cardClass}`}
            >
              <button
                type="button"
                onClick={() => onOpenUrl(item.url)}
                className="flex-1 min-w-0 min-h-[44px] text-left flex items-center justify-between gap-3 cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="text-[18px] font-semibold truncate">{item.title}</p>
                  <p className={`text-sm truncate ${mutedClass}`}>
                    {item.category} · {item.domain}
                  </p>
                </div>
                <ArrowRight className="w-5 h-5 shrink-0 opacity-60" />
              </button>
              {item.category === 'Guardado' && (
                <button
                  type="button"
                  onClick={() => onRemoveBookmark(item.url)}
                  aria-label={`Eliminar ${item.title}`}
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl opacity-65 hover:opacity-100 cursor-pointer"
                >
                  <Trash2 className="w-5 h-5" />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <History className="w-6 h-6 text-blue-600 dark:text-sky-400" aria-hidden="true" />
          <h1 className="text-[26px] font-bold">Historial</h1>
        </div>
        {history.length > 0 && (
          <button
            type="button"
            onClick={onClearHistory}
            className={`min-h-[44px] px-4 py-2 rounded-xl border text-sm font-semibold cursor-pointer ${
              isDarkLike ? 'border-slate-700 text-red-300' : 'border-slate-300 text-red-700'
            }`}
          >
            Borrar historial
          </button>
        )}
      </div>

      {history.length === 0 ? (
        <div className={`rounded-2xl p-6 text-center ${cardClass}`}>
          <p className={`text-[18px] ${mutedClass}`}>Aún no has visitado páginas en esta sesión.</p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {history.map((item) => (
            <button
              key={item.url + item.visitedAt}
              type="button"
              onClick={() => onOpenUrl(item.url)}
              className={`w-full rounded-2xl p-4 text-left flex items-center justify-between gap-3 min-h-[58px] cursor-pointer ${cardClass}`}
            >
              <div className="min-w-0">
                <p className="text-[18px] font-semibold truncate">{item.title}</p>
                <p className={`text-sm truncate ${mutedClass}`}>
                  {item.domain} · <span className="tabular-nums">{item.blockedCount}</span> bloqueados
                </p>
              </div>
              <ArrowRight className="w-5 h-5 shrink-0 opacity-60" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
