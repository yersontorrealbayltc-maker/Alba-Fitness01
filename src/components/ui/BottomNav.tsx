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
        'md:hidden fixed bottom-0 left-0 right-0 z-40 px-2 pt-1.5 pb-safe',
        'bg-[var(--alba-surface)]/95 backdrop-blur-xl',
        'border-t border-[var(--alba-hairline)] shadow-[0_-10px_28px_-14px_rgba(9,9,11,0.18)] dark:shadow-[0_-12px_32px_-12px_rgba(0,0,0,0.8)]',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <div className={`relative grid ${colsClass} items-center gap-1 min-h-[58px]`}>
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={item.onClick}
            aria-label={item.ariaLabel || item.label}
            aria-current={item.isActive ? 'page' : undefined}
            className={`alba-press relative min-h-[48px] min-w-0 px-1 py-1.5 rounded-2xl flex flex-col items-center justify-center gap-1 transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--alba-accent)]/80 ${
              item.isActive
                ? 'text-[var(--alba-accent)]'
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
                className="pointer-events-none absolute inset-x-1 inset-y-0.5 rounded-2xl overflow-hidden bg-[var(--alba-accent-soft)]"
              >
                {/* Top orange indicator rim */}
                <span className="absolute top-0 left-1/2 -translate-x-1/2 w-7 h-[2.5px] rounded-full bg-[var(--alba-accent)]" />
              </motion.span>
            )}
            <span
              className={`relative z-10 shrink-0 flex items-center justify-center transition-transform duration-200 ${
                item.isActive ? 'text-[var(--alba-accent)] scale-105' : ''
              }`}
            >
              {item.icon}
            </span>
            <span
              className={`relative z-10 text-xs font-semibold leading-none tracking-tight truncate max-w-full ${
                item.isActive ? 'text-[var(--alba-accent)]' : 'text-[var(--alba-ink-muted)]'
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

