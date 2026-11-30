import { Globe, Plus, Settings, X } from 'lucide-react';
import type { ReadingTheme } from '../constants/bookmarks.ts';

export interface TabSummary {
  id: string;
  title: string;
  subtitle: string;
  isSettings?: boolean;
}

interface TabSwitcherModalProps {
  open: boolean;
  tabs: TabSummary[];
  activeTabId: string;
  theme: ReadingTheme;
  onSelectTab: (id: string) => void;
  onCloseTab: (id: string) => void;
  onNewTab: () => void;
  onClose: () => void;
}

export function TabSwitcherModal({
  open,
  tabs,
  activeTabId,
  theme,
  onSelectTab,
  onCloseTab,
  onNewTab,
  onClose,
}: TabSwitcherModalProps) {
  if (!open) return null;

  const isDarkLike = theme === 'dark' || theme === 'high-contrast';
  const isHighContrast = theme === 'high-contrast';

  const overlayBg = isHighContrast
    ? 'bg-black text-white'
    : isDarkLike
    ? 'bg-[#0B0F19] text-slate-100'
    : theme === 'warm'
    ? 'bg-[#FAF6EE] text-stone-900'
    : 'bg-slate-100 text-slate-900';

  const cardClass = (active: boolean) =>
    active
      ? isHighContrast
        ? 'bg-neutral-900 border-2 border-sky-400 text-white'
        : isDarkLike
        ? 'bg-slate-800 border-2 border-blue-500 text-white'
        : 'bg-white border-2 border-blue-600 text-slate-950 shadow-sm'
      : isHighContrast
      ? 'bg-neutral-950 border border-neutral-700 text-white'
      : isDarkLike
      ? 'bg-slate-900 border border-slate-800 text-slate-200'
      : 'bg-white border border-slate-200 text-slate-900';

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col ${overlayBg}`}
      role="dialog"
      aria-modal="true"
      aria-label="Pestañas abiertas"
    >
      <div className="h-[56px] px-3 border-b border-black/10 dark:border-white/10 flex items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          onClick={() => {
            onNewTab();
            onClose();
          }}
          className="min-h-[44px] px-4 py-2 rounded-full bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold flex items-center gap-2 cursor-pointer"
        >
          <Plus className="w-5 h-5" />
          <span>Nueva pestaña</span>
        </button>

        <span className="text-sm font-bold tabular-nums opacity-75">
          {tabs.length} {tabs.length === 1 ? 'pestaña' : 'pestañas'}
        </span>

        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar vista de pestañas"
          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
        >
          <X className="w-6 h-6" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 max-w-4xl mx-auto">
          {tabs.map((tab) => {
            const active = tab.id === activeTabId;
            return (
              <div
                key={tab.id}
                className={`rounded-2xl overflow-hidden flex flex-col justify-between min-h-[136px] ${cardClass(active)}`}
              >
                <div className="px-3 pt-2.5 pb-1 flex items-center justify-between gap-1 border-b border-black/5 dark:border-white/10">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {tab.isSettings ? (
                      <Settings className="w-4 h-4 shrink-0 opacity-70" />
                    ) : (
                      <Globe className="w-4 h-4 shrink-0 opacity-70" />
                    )}
                    <span className="text-xs font-semibold truncate opacity-75">
                      {tab.subtitle}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onCloseTab(tab.id)}
                    aria-label={`Cerrar pestaña ${tab.title}`}
                    className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg opacity-65 hover:opacity-100 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onSelectTab(tab.id);
                    onClose();
                  }}
                  className="flex-1 p-3 text-left flex items-start cursor-pointer"
                >
                  <p className="text-[16px] font-bold leading-snug line-clamp-3">
                    {tab.title}
                  </p>
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
