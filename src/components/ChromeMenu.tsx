import {
  Bookmark,
  ExternalLink,
  History,
  Moon,
  Plus,
  Settings,
  ShieldCheck,
  Sun,
  Type as TypeIcon,
  X,
} from 'lucide-react';
import type { ReadingTheme } from '../constants/bookmarks.ts';

interface ChromeMenuProps {
  open: boolean;
  theme: ReadingTheme;
  isDarkLike: boolean;
  currentDomain?: string;
  currentUrl?: string;
  isWhitelisted?: boolean;
  onToggleCurrentSiteWhitelist?: () => void;
  onClose: () => void;
  onNewTab: () => void;
  onOpenBookmarks: () => void;
  onOpenHistory: () => void;
  onOpenSettings: () => void;
  onOpenTypography: () => void;
  onToggleDark: () => void;
}

export function ChromeMenu({
  open,
  theme,
  isDarkLike,
  currentDomain,
  currentUrl,
  isWhitelisted,
  onToggleCurrentSiteWhitelist,
  onClose,
  onNewTab,
  onOpenBookmarks,
  onOpenHistory,
  onOpenSettings,
  onOpenTypography,
  onToggleDark,
}: ChromeMenuProps) {
  if (!open) return null;

  const isHighContrast = theme === 'high-contrast';
  const surfaceClass = isHighContrast
    ? 'bg-black border border-neutral-600 text-white'
    : isDarkLike
    ? 'bg-slate-900 border border-slate-700 text-slate-100'
    : theme === 'warm'
    ? 'bg-[#FAF6EE] border border-stone-300 text-stone-900'
    : 'bg-white border border-slate-200 text-slate-900';

  const rowHoverClass = isHighContrast
    ? 'hover:bg-neutral-900'
    : isDarkLike
    ? 'hover:bg-slate-800'
    : 'hover:bg-slate-100';

  const actions = [
    {
      label: 'Nueva pestaña',
      icon: Plus,
      onClick: () => {
        onNewTab();
        onClose();
      },
    },
    {
      label: 'Marcadores guardados',
      icon: Bookmark,
      onClick: () => {
        onOpenBookmarks();
        onClose();
      },
    },
    {
      label: 'Historial de navegación',
      icon: History,
      onClick: () => {
        onOpenHistory();
        onClose();
      },
    },
    {
      label: 'Tamaño de letra grande',
      icon: TypeIcon,
      onClick: () => {
        onOpenTypography();
        onClose();
      },
    },
    {
      label: isDarkLike ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro',
      icon: isDarkLike ? Sun : Moon,
      onClick: () => {
        onToggleDark();
        onClose();
      },
    },
    ...(currentDomain && onToggleCurrentSiteWhitelist
      ? [
          {
            label: isWhitelisted
              ? `Quitar ${currentDomain} de lista blanca`
              : `Confiar en ${currentDomain} (Lista blanca)`,
            icon: ShieldCheck,
            onClick: () => {
              onToggleCurrentSiteWhitelist();
              onClose();
            },
          },
        ]
      : []),
    {
      label: 'Configuración',
      icon: Settings,
      onClick: () => {
        onOpenSettings();
        onClose();
      },
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/35"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Menú del navegador"
    >
      <div
        className={`fixed top-14 right-3 w-72 rounded-2xl shadow-2xl overflow-hidden py-2 ${surfaceClass}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-2 flex items-center justify-between border-b border-black/10 dark:border-white/10">
          <span className="text-sm font-bold opacity-75">Menú de ClaroWeb</span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar menú"
            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="py-1">
          {currentUrl && /^https?:\/\//i.test(currentUrl) && (
            <a
              href={currentUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={onClose}
              className={`w-full min-h-[48px] px-4 py-2.5 flex items-center gap-3 text-left text-[16px] font-medium transition-colors ${rowHoverClass}`}
            >
              <ExternalLink className="w-5 h-5 shrink-0 opacity-80" aria-hidden="true" />
              <span>Abrir en pestaña nueva</span>
            </a>
          )}
          {actions.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.label}
                type="button"
                onClick={item.onClick}
                className={`w-full min-h-[48px] px-4 py-2.5 flex items-center gap-3 text-left text-[16px] font-medium transition-colors cursor-pointer ${rowHoverClass}`}
              >
                <Icon className="w-5 h-5 shrink-0 opacity-80" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
