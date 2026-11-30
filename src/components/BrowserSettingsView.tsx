import { useState } from 'react';
import {
  Check,
  Languages,
  Palette,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Volume2,
} from 'lucide-react';
import {
  FONT_SIZE_CONFIG,
  FONT_SIZE_ORDER,
  type FontFamilyPreset,
  type LineSpacingPreset,
  type ReaderSettings,
  type SpeechRatePreset,
  type ThemePreference,
} from '../constants/bookmarks.ts';

interface BrowserSettingsViewProps {
  settings: ReaderSettings;
  totalAdsBlocked: number;
  historyCount: number;
  onUpdateSettings: (updater: (prev: ReaderSettings) => ReaderSettings) => void;
  onClearHistory: () => void;
  onClearCache: () => void;
  onResetAllSettings: () => void;
}

export function BrowserSettingsView({
  settings,
  totalAdsBlocked,
  historyCount,
  onUpdateSettings,
  onClearHistory,
  onClearCache,
  onResetAllSettings,
}: BrowserSettingsViewProps) {
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearedFeedback, setClearedFeedback] = useState<string | null>(null);

  const isDarkLike = settings.theme === 'dark' || settings.theme === 'high-contrast';
  const isHighContrast = settings.theme === 'high-contrast';
  const isWarm = settings.theme === 'warm';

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

  const segmentedBg = isHighContrast
    ? 'bg-black border border-neutral-700'
    : isDarkLike
    ? 'bg-slate-800 border border-slate-700'
    : isWarm
    ? 'bg-[#E9E1D0] border border-stone-300/70'
    : 'bg-slate-100 border border-slate-200/80';

  const themeOptions: Array<{ id: ThemePreference; label: string }> = [
    { id: 'system', label: 'Sistema' },
    { id: 'light', label: 'Blanco' },
    { id: 'warm', label: 'Crema' },
    { id: 'dark', label: 'Oscuro' },
    { id: 'high-contrast', label: 'OLED Alto' },
  ];

  const speechRates: Array<{ id: SpeechRatePreset; label: string }> = [
    { id: 0.8, label: 'Pausada (0.8x)' },
    { id: 1.0, label: 'Normal (1.0x)' },
    { id: 1.2, label: 'Ágil (1.2x)' },
  ];

  const handleConfirmClearAll = () => {
    onClearHistory();
    onClearCache();
    setConfirmClear(false);
    setClearedFeedback('Se borraron el historial y las páginas en caché.');
    setTimeout(() => setClearedFeedback(null), 4000);
  };

  return (
    <div className="space-y-6 pb-6">
      <div className="space-y-1">
        <h1 className="text-[26px] sm:text-[30px] font-bold tracking-tight">
          Configuración del navegador
        </h1>
        <p className={`text-[16px] ${mutedClass}`}>
          Ajusta el aspecto, la accesibilidad de letra grande, el traductor al español y la protección sin publicidad.
        </p>
      </div>

      {/* 1. Aspecto y Accesibilidad */}
      <section className={`rounded-2xl p-5 sm:p-6 space-y-5 ${cardClass}`}>
        <div className="flex items-center gap-2.5">
          <Palette className="w-5 h-5 text-blue-600 dark:text-sky-400" aria-hidden="true" />
          <h2 className="text-[19px] font-bold">Aspecto y letra grande</h2>
        </div>

        <div className="space-y-2">
          <span className={`block text-sm font-semibold ${mutedClass}`}>Tema del navegador</span>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {themeOptions.map((opt) => {
              const active = settings.themePreference === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    onUpdateSettings((prev) => ({ ...prev, themePreference: opt.id }))
                  }
                  className={`min-h-[44px] px-3 py-2 rounded-xl border text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-blue-600 border-blue-600 text-white'
                      : isDarkLike
                      ? 'border-slate-700 bg-slate-800/60 text-slate-200 hover:bg-slate-800'
                      : 'border-slate-200 bg-slate-50 text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className={`text-sm font-semibold ${mutedClass}`}>Tamaño de fuente predeterminado</span>
            <span className="text-sm font-bold tabular-nums">
              {FONT_SIZE_CONFIG[settings.fontSize].px} px
            </span>
          </div>
          <div className={`grid grid-cols-4 gap-1 p-1 rounded-xl ${segmentedBg}`}>
            {FONT_SIZE_ORDER.map((sz) => {
              const active = settings.fontSize === sz;
              return (
                <button
                  key={sz}
                  type="button"
                  onClick={() => onUpdateSettings((prev) => ({ ...prev, fontSize: sz }))}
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
                  {FONT_SIZE_CONFIG[sz].label === 'Muy grande' ? 'M. Grande' : FONT_SIZE_CONFIG[sz].label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-2">
            <span className={`block text-sm font-semibold ${mutedClass}`}>Tipo de letra</span>
            <div className={`grid grid-cols-2 gap-1 p-1 rounded-xl ${segmentedBg}`}>
              {(['sans', 'serif'] as FontFamilyPreset[]).map((f) => {
                const active = settings.fontFamily === f;
                return (
                  <button
                    key={f}
                    type="button"
                    onClick={() => onUpdateSettings((prev) => ({ ...prev, fontFamily: f }))}
                    className={`min-h-[44px] px-3 py-2 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
                      active
                        ? isDarkLike
                          ? 'bg-blue-600 text-white shadow-sm'
                          : 'bg-white text-slate-950 shadow-sm'
                        : isDarkLike
                        ? 'text-slate-300 hover:text-white'
                        : 'text-slate-700 hover:text-slate-950'
                    }`}
                  >
                    {f === 'sans' ? 'Moderna' : 'Libro'}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <span className={`block text-sm font-semibold ${mutedClass}`}>Interlineado</span>
            <div className={`grid grid-cols-2 gap-1 p-1 rounded-xl ${segmentedBg}`}>
              {(['normal', 'wide'] as LineSpacingPreset[]).map((sp) => {
                const active = settings.lineSpacing === sp;
                return (
                  <button
                    key={sp}
                    type="button"
                    onClick={() => onUpdateSettings((prev) => ({ ...prev, lineSpacing: sp }))}
                    className={`min-h-[44px] px-3 py-2 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
                      active
                        ? isDarkLike
                          ? 'bg-blue-600 text-white shadow-sm'
                          : 'bg-white text-slate-950 shadow-sm'
                        : isDarkLike
                        ? 'text-slate-300 hover:text-white'
                        : 'text-slate-700 hover:text-slate-950'
                    }`}
                  >
                    {sp === 'normal' ? 'Estándar' : 'Amplio'}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <SettingToggleRow
          label="Mostrar accesos directos en Nueva pestaña"
          description="Muestra tus sitios recomendados y guardados al abrir una pestaña nueva."
          enabled={settings.showShortcuts}
          isDarkLike={isDarkLike}
          mutedClass={mutedClass}
          onToggle={() =>
            onUpdateSettings((prev) => ({ ...prev, showShortcuts: !prev.showShortcuts }))
          }
        />
      </section>

      {/* 2. Idiomas, Traducción y Voz */}
      <section className={`rounded-2xl p-5 sm:p-6 space-y-5 ${cardClass}`}>
        <div className="flex items-center gap-2.5">
          <Languages className="w-5 h-5 text-blue-600 dark:text-sky-400" aria-hidden="true" />
          <h2 className="text-[19px] font-bold">Idiomas, traducción y audio</h2>
        </div>

        <SettingToggleRow
          label="Traducir páginas automáticamente al español"
          description="Convierte sitios en inglés u otros idiomas al español al abrirlos."
          enabled={settings.autoTranslate}
          isDarkLike={isDarkLike}
          mutedClass={mutedClass}
          onToggle={() =>
            onUpdateSettings((prev) => ({ ...prev, autoTranslate: !prev.autoTranslate }))
          }
        />

        <SettingToggleRow
          label="Activar subtítulos en español en videos"
          description="Solicita y traduce automáticamente pistas de subtítulos en YouTube, Vimeo y videos web."
          enabled={settings.autoSubtitles}
          isDarkLike={isDarkLike}
          mutedClass={mutedClass}
          onToggle={() =>
            onUpdateSettings((prev) => ({ ...prev, autoSubtitles: !prev.autoSubtitles }))
          }
        />

        <div className="space-y-2 pt-1">
          <div className="flex items-center gap-2">
            <Volume2 className="w-4 h-4 opacity-75" aria-hidden="true" />
            <span className={`text-sm font-semibold ${mutedClass}`}>Velocidad de lectura en voz alta</span>
          </div>
          <div className={`grid grid-cols-3 gap-1 p-1 rounded-xl ${segmentedBg}`}>
            {speechRates.map((rate) => {
              const active = settings.speechRate === rate.id;
              return (
                <button
                  key={rate.id}
                  type="button"
                  onClick={() => onUpdateSettings((prev) => ({ ...prev, speechRate: rate.id }))}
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
                  {rate.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* 3. Privacidad y Bloqueo de Publicidad */}
      <section className={`rounded-2xl p-5 sm:p-6 space-y-5 ${cardClass}`}>
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ShieldCheck
              className={`w-5 h-5 ${isDarkLike ? 'text-emerald-400' : 'text-emerald-700'}`}
              aria-hidden="true"
            />
            <h2 className="text-[19px] font-bold">Privacidad y sin publicidad</h2>
          </div>
          <span className={`text-sm font-bold tabular-nums ${mutedClass}`}>
            {totalAdsBlocked} bloqueados
          </span>
        </div>

        <SettingToggleRow
          label="Bloquear scripts de seguimiento"
          description="Impide que las páginas ejecuten rastreadores de terceros o códigos ocultos."
          enabled={settings.blockScripts}
          isDarkLike={isDarkLike}
          mutedClass={mutedClass}
          onToggle={() =>
            onUpdateSettings((prev) => ({ ...prev, blockScripts: !prev.blockScripts }))
          }
        />

        <SettingToggleRow
          label="Eliminar avisos de cookies y ventanas emergentes"
          description="Oculta carteles intrusivos, suscripciones forzadas y banners superpuestos."
          enabled={settings.blockPopups}
          isDarkLike={isDarkLike}
          mutedClass={mutedClass}
          onToggle={() =>
            onUpdateSettings((prev) => ({ ...prev, blockPopups: !prev.blockPopups }))
          }
        />

        <div className="pt-2 border-t border-black/10 dark:border-white/10 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[16px] font-semibold">Datos de navegación</p>
              <p className={`text-sm ${mutedClass}`}>
                Tienes <span className="tabular-nums font-semibold">{historyCount}</span> páginas en el historial.
              </p>
            </div>
            {!confirmClear ? (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className={`min-h-[44px] px-4 py-2 rounded-xl border text-sm font-semibold flex items-center gap-2 cursor-pointer ${
                  isDarkLike
                    ? 'border-slate-700 bg-slate-800 text-red-300 hover:bg-slate-700'
                    : 'border-slate-300 bg-white text-red-700 hover:bg-red-50'
                }`}
              >
                <Trash2 className="w-4 h-4" />
                <span>Borrar datos</span>
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleConfirmClearAll}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold cursor-pointer"
                >
                  Confirmar borrado
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className={`min-h-[44px] px-3 py-2 rounded-xl border text-sm font-semibold cursor-pointer ${
                    isDarkLike ? 'border-slate-700 text-slate-200' : 'border-slate-300 text-slate-700'
                  }`}
                >
                  Cancelar
                </button>
              </div>
            )}
          </div>

          {clearedFeedback && (
            <div className="flex items-center gap-2 text-sm font-semibold text-emerald-600 dark:text-emerald-400">
              <Check className="w-4 h-4" />
              <span>{clearedFeedback}</span>
            </div>
          )}

          <div className="pt-2">
            <button
              type="button"
              onClick={() => {
                onResetAllSettings();
                setClearedFeedback('Configuración restablecida a los valores predeterminados.');
                setTimeout(() => setClearedFeedback(null), 4000);
              }}
              className={`min-h-[44px] px-4 py-2 rounded-xl border text-sm font-semibold flex items-center gap-2 cursor-pointer ${
                isDarkLike
                  ? 'border-slate-700 bg-slate-800/70 text-slate-200 hover:bg-slate-800'
                  : 'border-slate-300 bg-slate-50 text-slate-800 hover:bg-slate-100'
              }`}
            >
              <RotateCcw className="w-4 h-4" />
              <span>Restablecer configuración</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

function SettingToggleRow({
  label,
  description,
  enabled,
  isDarkLike,
  mutedClass,
  onToggle,
}: {
  label: string;
  description: string;
  enabled: boolean;
  isDarkLike: boolean;
  mutedClass: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className="w-full min-h-[54px] py-2 text-left flex items-center justify-between gap-4 cursor-pointer"
    >
      <div className="min-w-0">
        <p className="text-[16px] font-semibold">{label}</p>
        <p className={`text-sm leading-snug mt-0.5 ${mutedClass}`}>{description}</p>
      </div>
      <span
        className={`px-3 py-1.5 rounded-lg text-xs font-bold shrink-0 transition-colors ${
          enabled
            ? 'bg-blue-600 text-white'
            : isDarkLike
            ? 'bg-slate-800 text-slate-300 border border-slate-700'
            : 'bg-slate-200 text-slate-700'
        }`}
      >
        {enabled ? 'Activado' : 'Desactivado'}
      </span>
    </button>
  );
}
