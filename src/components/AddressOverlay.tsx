import { useEffect, useRef, useState } from 'react';
import { Globe, Search, X } from 'lucide-react';
import type { HistoryItem } from '../../shared/types.ts';
import type { ReadingTheme } from '../constants/bookmarks.ts';

interface AddressOverlayProps {
  open: boolean;
  initialQuery: string;
  theme: ReadingTheme;
  history: HistoryItem[];
  onClose: () => void;
  onSubmitInput: (input: string, forceSearch?: boolean) => void;
}

export function looksLikeUrl(input: string): boolean {
  const trimmed = input.trim();
  if (!trimmed || /\s/.test(trimmed)) return false;
  if (/^https?:\/\//i.test(trimmed)) return true;
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+([/?#].*)?$/i.test(trimmed);
}

export function AddressOverlay({
  open,
  initialQuery,
  theme,
  history,
  onClose,
  onSubmitInput,
}: AddressOverlayProps) {
  const [value, setValue] = useState(initialQuery);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setValue(initialQuery);
      setTimeout(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      }, 40);
    }
  }, [open, initialQuery]);

  if (!open) return null;

  const isDark = theme === 'dark' || theme === 'high-contrast';
  const isUrl = looksLikeUrl(value);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!value.trim()) return;
    onSubmitInput(value.trim());
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex flex-col justify-start"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Escribir dirección web o buscar"
    >
      <div
        className={`w-full p-4 sm:p-6 shadow-xl border-b ${
          isDark
            ? 'bg-slate-900 text-slate-100 border-slate-800'
            : theme === 'warm'
            ? 'bg-[#FAF6EE] text-stone-900 border-stone-300'
            : 'bg-white text-slate-900 border-slate-200'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="max-w-2xl mx-auto space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-base font-bold">Ir a sitio web o buscar</span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar barra de búsqueda"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <X className="w-6 h-6" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="relative flex items-center">
              <input
                ref={inputRef}
                type="text"
                inputMode="url"
                autoCapitalize="none"
                autoCorrect="off"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                placeholder="Ej: bbc.com, wikipedia.org o recetas fáciles"
                className={`w-full min-h-[54px] pl-4 pr-12 rounded-2xl text-[18px] border focus:outline-none focus:ring-2 focus:ring-blue-600 ${
                  isDark
                    ? 'bg-slate-800 border-slate-700 text-white placeholder:text-slate-400'
                    : theme === 'warm'
                    ? 'bg-[#F2ECE0] border-stone-300 text-stone-900 placeholder:text-stone-500'
                    : 'bg-slate-50 border-slate-300 text-slate-900 placeholder:text-slate-500'
                }`}
              />
              {value && (
                <button
                  type="button"
                  onClick={() => {
                    setValue('');
                    inputRef.current?.focus();
                  }}
                  aria-label="Limpiar texto"
                  className="absolute right-2 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl opacity-70 hover:opacity-100 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={!value.trim()}
                className="flex-1 min-h-[48px] px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white font-semibold text-base flex items-center justify-center gap-2 cursor-pointer"
              >
                {isUrl ? <Globe className="w-5 h-5" /> : <Search className="w-5 h-5" />}
                <span>{isUrl ? 'Abrir sitio sin anuncios' : 'Buscar en español'}</span>
              </button>

              {isUrl && (
                <button
                  type="button"
                  onClick={() => {
                    onSubmitInput(value.trim(), true);
                    onClose();
                  }}
                  className={`min-h-[48px] px-4 py-2.5 rounded-xl border font-semibold text-sm whitespace-nowrap shrink-0 cursor-pointer ${
                    isDark
                      ? 'border-slate-700 bg-slate-800 text-slate-200'
                      : 'border-slate-300 bg-white text-slate-800'
                  }`}
                >
                  Solo buscar
                </button>
              )}
            </div>
          </form>

          {history.length > 0 && (
            <div className="pt-2">
              <p className="text-sm font-semibold opacity-70 mb-2">Visitados recientemente</p>
              <div className="divide-y divide-black/5 dark:divide-white/10 max-h-56 overflow-y-auto">
                {history.slice(0, 5).map((item) => (
                  <button
                    key={item.url}
                    type="button"
                    onClick={() => {
                      onSubmitInput(item.url);
                      onClose();
                    }}
                    className="w-full min-h-[48px] py-2.5 px-2 text-left flex items-center justify-between gap-3 hover:bg-black/5 dark:hover:bg-white/5 rounded-xl cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-base font-medium truncate">{item.title}</p>
                      <p className="text-sm opacity-65 truncate">{item.domain}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
