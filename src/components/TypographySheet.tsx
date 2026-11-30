import { X } from 'lucide-react';
import {
  FONT_SIZE_CONFIG,
  FONT_SIZE_ORDER,
  type FontFamilyPreset,
  type FontSizePreset,
  type LineSpacingPreset,
  type ReaderSettings,
  type ReadingTheme,
} from '../constants/bookmarks.ts';

interface TypographyControlsProps {
  settings: ReaderSettings;
  onChange: (next: ReaderSettings) => void;
  compact?: boolean;
}

export function TypographyControls({ settings, onChange, compact = false }: TypographyControlsProps) {
  const themes: Array<{ id: ReadingTheme; label: string; swatchClass: string }> = [
    { id: 'light', label: 'Blanco', swatchClass: 'bg-white text-slate-900 border-slate-300' },
    { id: 'warm', label: 'Crema', swatchClass: 'bg-[#FAF6EE] text-stone-900 border-stone-300' },
    { id: 'dark', label: 'Oscuro', swatchClass: 'bg-slate-900 text-slate-100 border-slate-700' },
    { id: 'high-contrast', label: 'OLED Alto', swatchClass: 'bg-black text-white border-neutral-500' },
  ];
  const fonts: Array<{ id: FontFamilyPreset; label: string }> = [
    { id: 'sans', label: 'Moderna' },
    { id: 'serif', label: 'Libro' },
  ];
  const spacings: Array<{ id: LineSpacingPreset; label: string }> = [
    { id: 'normal', label: 'Estándar' },
    { id: 'wide', label: 'Amplio' },
  ];

  const isDarkLike = settings.theme === 'dark' || settings.theme === 'high-contrast';
  const labelColor =
    settings.theme === 'high-contrast'
      ? 'text-neutral-200'
      : isDarkLike
      ? 'text-slate-300'
      : 'text-slate-700';

  const segmentedBg =
    settings.theme === 'high-contrast'
      ? 'bg-neutral-950 border border-neutral-700'
      : isDarkLike
      ? 'bg-slate-800 border border-slate-700'
      : settings.theme === 'warm'
      ? 'bg-[#E9E1D0] border border-stone-300/70'
      : 'bg-slate-100 border border-slate-200/80';

  const currentIdx = FONT_SIZE_ORDER.indexOf(settings.fontSize);

  const stepSize = (delta: -1 | 1) => {
    const nextIdx = Math.min(FONT_SIZE_ORDER.length - 1, Math.max(0, currentIdx + delta));
    onChange({ ...settings, fontSize: FONT_SIZE_ORDER[nextIdx] });
  };

  return (
    <div className={compact ? 'space-y-4' : 'space-y-5'}>
      <div>
        <div className="flex items-center justify-between mb-2">
          <span className={`text-sm font-semibold ${labelColor}`}>Tamaño de letra</span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => stepSize(-1)}
              disabled={currentIdx <= 0}
              aria-label="Reducir tamaño de letra"
              className={`min-w-[44px] min-h-[36px] px-2.5 rounded-lg border text-sm font-bold disabled:opacity-35 cursor-pointer ${
                isDarkLike
                  ? 'border-slate-700 bg-slate-800 text-white'
                  : 'border-slate-300 bg-white text-slate-900'
              }`}
            >
              A-
            </button>
            <span className={`min-w-[48px] text-center text-sm font-bold tabular-nums ${labelColor}`}>
              {FONT_SIZE_CONFIG[settings.fontSize].px} px
            </span>
            <button
              type="button"
              onClick={() => stepSize(1)}
              disabled={currentIdx >= FONT_SIZE_ORDER.length - 1}
              aria-label="Aumentar tamaño de letra"
              className={`min-w-[44px] min-h-[36px] px-2.5 rounded-lg border text-sm font-bold disabled:opacity-35 cursor-pointer ${
                isDarkLike
                  ? 'border-slate-700 bg-slate-800 text-white'
                  : 'border-slate-300 bg-white text-slate-900'
              }`}
            >
              A+
            </button>
          </div>
        </div>
        <div className={`grid grid-cols-4 gap-1 p-1 rounded-xl ${segmentedBg}`}>
          {FONT_SIZE_ORDER.map((sizeKey) => {
            const active = settings.fontSize === sizeKey;
            return (
              <button
                key={sizeKey}
                type="button"
                onClick={() => onChange({ ...settings, fontSize: sizeKey })}
                className={`min-h-[44px] px-2 py-2 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? isDarkLike
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'bg-white text-slate-950 shadow-sm'
                    : isDarkLike
                    ? 'text-slate-300 hover:text-white'
                    : 'text-slate-700 hover:text-slate-950'
                }`}
              >
                {FONT_SIZE_CONFIG[sizeKey].label === 'Muy grande' ? 'M. Grande' : FONT_SIZE_CONFIG[sizeKey].label}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <span className={`block text-sm font-semibold mb-2 ${labelColor}`}>Tema y contraste</span>
        <div className="grid grid-cols-2 gap-2">
          {themes.map((t) => {
            const active = settings.theme === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onChange({ ...settings, theme: t.id, themePreference: t.id })}
                className={`min-h-[44px] px-3 py-2 rounded-xl border text-sm font-semibold transition-all whitespace-nowrap cursor-pointer ${
                  t.swatchClass
                } ${active ? 'ring-2 ring-blue-500 ring-offset-2 dark:ring-offset-slate-950' : 'opacity-85 hover:opacity-100'}`}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <span className={`block text-sm font-semibold mb-2 ${labelColor}`}>Tipo de letra</span>
          <div className={`grid grid-cols-2 gap-1 p-1 rounded-xl ${segmentedBg}`}>
            {fonts.map((f) => {
              const active = settings.fontFamily === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => onChange({ ...settings, fontFamily: f.id })}
                  className={`min-h-[44px] px-2 py-2 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    f.id === 'serif' ? 'font-reader-serif' : 'font-reader-sans'
                  } ${
                    active
                      ? isDarkLike
                        ? 'bg-blue-600 text-white shadow-sm'
                        : 'bg-white text-slate-950 shadow-sm'
                      : isDarkLike
                      ? 'text-slate-300 hover:text-white'
                      : 'text-slate-700 hover:text-slate-950'
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <span className={`block text-sm font-semibold mb-2 ${labelColor}`}>Espaciado</span>
          <div className={`grid grid-cols-2 gap-1 p-1 rounded-xl ${segmentedBg}`}>
            {spacings.map((sp) => {
              const active = settings.lineSpacing === sp.id;
              return (
                <button
                  key={sp.id}
                  type="button"
                  onClick={() => onChange({ ...settings, lineSpacing: sp.id })}
                  className={`min-h-[44px] px-2 py-2 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? isDarkLike
                        ? 'bg-blue-600 text-white shadow-sm'
                        : 'bg-white text-slate-950 shadow-sm'
                      : isDarkLike
                      ? 'text-slate-300 hover:text-white'
                      : 'text-slate-700 hover:text-slate-950'
                  }`}
                >
                  {sp.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="pt-1">
        <button
          type="button"
          onClick={() => onChange({ ...settings, autoTranslate: !settings.autoTranslate })}
          className={`w-full min-h-[48px] px-4 py-2.5 rounded-xl border flex items-center justify-between gap-3 transition-colors cursor-pointer ${
            settings.theme === 'high-contrast'
              ? 'border-neutral-700 bg-neutral-950 text-white'
              : isDarkLike
              ? 'border-slate-700 bg-slate-800/70 text-slate-100'
              : settings.theme === 'warm'
              ? 'border-stone-300 bg-[#EFE8D8] text-stone-900'
              : 'border-slate-200 bg-slate-50 text-slate-900'
          }`}
        >
          <span className="text-sm font-semibold text-left">Traducir páginas al español</span>
          <span
            className={`px-2.5 py-1 rounded-md text-xs font-bold shrink-0 ${
              settings.autoTranslate
                ? 'bg-blue-600 text-white'
                : isDarkLike
                ? 'bg-slate-700 text-slate-300'
                : 'bg-slate-200 text-slate-700'
            }`}
          >
            {settings.autoTranslate ? 'Activado' : 'Manual'}
          </span>
        </button>
      </div>
    </div>
  );
}

interface TypographySheetProps {
  open: boolean;
  onClose: () => void;
  settings: ReaderSettings;
  onChange: (next: ReaderSettings) => void;
}

export function TypographySheet({ open, onClose, settings, onChange }: TypographySheetProps) {
  if (!open) return null;

  const isDarkLike = settings.theme === 'dark' || settings.theme === 'high-contrast';
  const sampleSize = FONT_SIZE_CONFIG[settings.fontSize];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm lg:hidden"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Ajustes de lectura y letra grande"
    >
      <div
        className={`w-full max-w-lg rounded-t-3xl p-5 pb-8 shadow-2xl max-h-[85vh] overflow-y-auto ${
          settings.theme === 'high-contrast'
            ? 'bg-black text-white border-t border-neutral-600'
            : isDarkLike
            ? 'bg-slate-900 text-slate-100 border-t border-slate-800'
            : settings.theme === 'warm'
            ? 'bg-[#FAF6EE] text-stone-900 border-t border-stone-300'
            : 'bg-white text-slate-900 border-t border-slate-200'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1.5 bg-slate-400/50 rounded-full mx-auto mb-4" aria-hidden="true" />
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold">Accesibilidad y lectura</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ajustes"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        <div
          className={`mb-5 p-4 rounded-2xl border ${
            settings.theme === 'high-contrast'
              ? 'border-neutral-700 bg-neutral-950'
              : isDarkLike
              ? 'border-slate-800 bg-slate-950/60'
              : settings.theme === 'warm'
              ? 'border-stone-300/70 bg-[#F2ECE0]'
              : 'border-slate-200 bg-slate-50'
          }`}
        >
          <p
            className={`${
              settings.lineSpacing === 'wide' ? sampleSize.bodyWideClass : sampleSize.bodyClass
            } ${settings.fontFamily === 'serif' ? 'font-reader-serif' : 'font-reader-sans'}`}
          >
            Así se verá el texto en tu celular, claro y sin anuncios.
          </p>
        </div>

        <TypographyControls settings={settings} onChange={onChange} compact />
      </div>
    </div>
  );
}
