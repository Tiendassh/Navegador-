import { ArrowUpRight, Search } from 'lucide-react';
import type { SearchResponse } from '../../shared/types.ts';
import { FONT_SIZE_CONFIG, type FontFamilyPreset, type FontSizePreset, type ReadingTheme } from '../constants/bookmarks.ts';

interface SearchResultsViewProps {
  searchResult: SearchResponse;
  fontSize: FontSizePreset;
  fontFamily: FontFamilyPreset;
  theme: ReadingTheme;
  onOpenUrl: (url: string) => void;
}

export function SearchResultsView({
  searchResult,
  fontSize,
  fontFamily,
  theme,
  onOpenUrl,
}: SearchResultsViewProps) {
  const size = FONT_SIZE_CONFIG[fontSize];
  const fontClass = fontFamily === 'serif' ? 'font-reader-serif' : 'font-reader-sans';
  const isDark = theme === 'dark' || theme === 'high-contrast';
  const isHighContrast = theme === 'high-contrast';

  const summaryBoxClass = isHighContrast
    ? 'bg-neutral-950 border border-neutral-600 text-white'
    : isDark
    ? 'bg-slate-900 border border-slate-800 text-slate-100'
    : theme === 'warm'
    ? 'bg-[#F2ECE0] border border-stone-300/80 text-stone-900'
    : 'bg-slate-50 border border-slate-200 text-slate-900';

  const resultCardClass = isHighContrast
    ? 'bg-neutral-950 border border-neutral-600 hover:bg-neutral-900 text-white'
    : isDark
    ? 'bg-slate-900 border border-slate-800 hover:bg-slate-800 text-slate-100'
    : theme === 'warm'
    ? 'bg-[#F2ECE0] border border-stone-300/80 hover:bg-[#EAE1CE] text-stone-900'
    : 'bg-white border border-slate-200 hover:bg-slate-50 text-slate-900';

  const mutedClass = isHighContrast
    ? 'text-neutral-300'
    : isDark
    ? 'text-slate-400'
    : theme === 'warm'
    ? 'text-stone-600'
    : 'text-slate-600';

  const paragraphs = searchResult.summary
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <div className={`flex items-center gap-2 text-sm font-semibold ${mutedClass}`}>
          <Search className="w-4 h-4" aria-hidden="true" />
          <span>Resultados en español sin publicidad</span>
        </div>
        <h1 className={`${size.h1Class} font-bold text-balance`}>
          {searchResult.query}
        </h1>
      </div>

      {paragraphs.length > 0 && (
        <div className={`rounded-2xl p-5 sm:p-6 space-y-4 ${summaryBoxClass} ${fontClass}`}>
          {paragraphs.map((p, idx) => (
            <p key={idx} className={size.bodyClass}>
              {p}
            </p>
          ))}
        </div>
      )}

      <div className="space-y-3">
        <h2 className="text-[20px] font-bold">Páginas encontradas para leer sin anuncios</h2>
        {searchResult.results.length === 0 ? (
          <p className={`${size.bodyClass} ${mutedClass}`}>
            No se encontraron enlaces externos adicionales para esta búsqueda.
          </p>
        ) : (
          <div className="space-y-3">
            {searchResult.results.map((item) => (
              <button
                key={item.url}
                type="button"
                onClick={() => onOpenUrl(item.url)}
                className={`w-full rounded-2xl p-4 sm:p-5 text-left transition-colors min-h-[64px] flex items-start justify-between gap-3 cursor-pointer ${resultCardClass}`}
              >
                <div className="min-w-0">
                  <p className={`${size.px >= 24 ? 'text-[20px]' : 'text-[18px]'} font-semibold leading-snug`}>
                    {item.title}
                  </p>
                  <p className={`mt-1 text-sm truncate ${mutedClass}`}>{item.domain}</p>
                </div>
                <ArrowUpRight className="w-5 h-5 shrink-0 mt-1 opacity-60" aria-hidden="true" />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
