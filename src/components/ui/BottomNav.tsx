import React from 'react';
import { motion } from 'motion/react';
import { useReducedMotionPreference } from '../../hooks/useReducedMotionPreference';

export interface BottomNavItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  isActive: boolean;
  onClick: () => void;
  ariaLabel?: string;
}

export interface BottomNavProps {
  items: BottomNavItem[];
  ariaLabel?: string;
  className?: string;
}

/**
 * Navegación inferior móvil con lente óptica adaptativa al tema (Alba Fitness):
 * - Superficies basadas en tokens del tema (--alba-canvas / --alba-surface) con acento #F04E23
 * - Botones con altura táctil mínima de 48 px y etiquetas de 12 px (text-xs)
 * - Respeta prefers-reduced-motion y la preferencia del usuario
 */
export const BottomNav: React.FC<BottomNavProps> = ({
  items,
  ariaLabel = 'Navegación principal móvil',
  className = '',
}) => {
  const reducedMotion = useReducedMotionPreference();

  const colsClass =
    items.length <= 3
      ? 'grid-cols-3'
      : items.length === 4
      ? 'grid-cols-4'
      : 'grid-cols-5';

  return (
    <nav
      aria-label={ariaLabel}
      data-testid="alba-bottom-nav"
      className={[
        'md:hidden fixed bottom-0 left-0 right-0 z-40 px-2.5 pt-1.5 pb-safe',
        'bg-[var(--alba-canvas)]/92 backdrop-blur-2xl',
        'border-t border-[var(--alba-hairline)] shadow-[0_-10px_28px_-14px_rgba(15,17,21,0.22)] dark:shadow-[0_-12px_32px_-12px_rgba(0,0,0,0.75)]',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <div
        className={`relative grid ${colsClass} items-center gap-1 min-h-[62px] p-1 rounded-[22px] bg-[var(--alba-surface)]/95 border border-[var(--alba-hairline-strong)] shadow-xs`}
      >
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={item.onClick}
            aria-label={item.ariaLabel || item.label}
            aria-current={item.isActive ? 'page' : undefined}
            className={`relative min-h-[48px] min-w-0 px-1.5 py-1.5 rounded-[18px] flex flex-col items-center justify-center gap-0.5 transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F04E23]/80 ${
              item.isActive
                ? 'text-[#F04E23] dark:text-[var(--alba-ink)]'
                : 'text-[var(--alba-ink-muted)] hover:text-[var(--alba-ink)]'
            }`}
          >
            {item.isActive && (
              <motion.span
                layoutId="alba-bottom-nav-neon-lens"
                data-testid="bottom-nav-neon-lens"
                aria-hidden="true"
                transition={
                  reducedMotion
                    ? { duration: 0 }
                    : { type: 'spring', stiffness: 460, damping: 34, mass: 0.75 }
                }
                className="pointer-events-none absolute inset-0 rounded-[18px] overflow-hidden bg-[#F04E23]/12 dark:bg-[#F04E23]/16 border border-[#F04E23]/55 shadow-[0_0_16px_-6px_rgba(240,78,35,0.45)]"
              >
                {/* Top optical accent rim */}
                <span className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-[2px] rounded-full bg-[#F04E23] shadow-[0_0_8px_1px_rgba(240,78,35,0.65)]" />
                {/* Radial lens core */}
                <span className="absolute -inset-2 bg-[radial-gradient(ellipse_at_50%_15%,rgba(240,78,35,0.22),rgba(240,78,35,0.04)_55%,transparent_80%)]" />
              </motion.span>
            )}
            <span
              className={`relative z-10 shrink-0 flex items-center justify-center transition-transform duration-200 ${
                item.isActive
                  ? 'text-[#F04E23] scale-105'
                  : ''
              }`}
            >
              {item.icon}
            </span>
            <span
              className={`relative z-10 text-xs font-semibold leading-none tracking-tight truncate max-w-full ${
                item.isActive
                  ? 'text-[#F04E23] dark:text-[var(--alba-ink)]'
                  : 'text-[var(--alba-ink-muted)]'
              }`}
            >
              {item.label}
            </span>
          </button>
        ))}
      </div>
    </nav>
  );
};

