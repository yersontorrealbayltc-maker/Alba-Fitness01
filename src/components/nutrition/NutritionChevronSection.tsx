import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronDown } from 'lucide-react';
import { ALBA_CLASSES } from '../../design/tokens';
import { useReducedMotionPreference } from '../../hooks/useReducedMotionPreference';

export interface NutritionChevronSectionProps {
  id: string;
  title: string;
  subtitle?: string;
  summary?: string;
  icon: React.ReactNode;
  isOpen: boolean;
  onToggle: () => void;
  triggerTestId?: string;
  panelTestId?: string;
  children: React.ReactNode;
}

const EASE_SETTLE = [0.16, 1, 0.3, 1] as const;

/**
 * Pestaña / acordeón tipo Chevron para el área de Nutrición de Alba Fitness.
 * Estética limpia tipo Cal AI con superficies claras/oscuras de Alba,
 * objetivos táctiles >= 48 px, tipografía >= 12 px y soporte completo de teclado.
 */
export const NutritionChevronSection: React.FC<NutritionChevronSectionProps> = ({
  id,
  title,
  subtitle,
  summary,
  icon,
  isOpen,
  onToggle,
  triggerTestId,
  panelTestId,
  children,
}) => {
  const reducedMotion = useReducedMotionPreference();
  const triggerId = `nutrition-chevron-trigger-${id}`;
  const panelId = `nutrition-chevron-panel-${id}`;

  return (
    <section
      data-testid={`nutrition-chevron-section-${id}`}
      className={`rounded-[var(--alba-radius-lg)] border transition-colors duration-200 overflow-hidden ${
        isOpen
          ? 'bg-[var(--alba-surface)] border-[#F04E23]/30 shadow-[var(--alba-shadow-card)]'
          : 'bg-[var(--alba-surface)] border-[var(--alba-hairline)] hover:border-[var(--alba-hairline-strong)] shadow-[var(--alba-shadow-card)]'
      }`}
    >
      <button
        id={triggerId}
        type="button"
        aria-expanded={isOpen}
        aria-controls={panelId}
        data-testid={triggerTestId ?? `nutrition-chevron-trigger-${id}`}
        onClick={onToggle}
        className="w-full min-h-[64px] px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#F04E23] transition-colors hover:bg-[var(--alba-surface-subtle)]/55"
      >
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <span
            aria-hidden="true"
            className={`w-10 h-10 rounded-[var(--alba-radius-sm)] shrink-0 flex items-center justify-center transition-colors ${
              isOpen
                ? 'bg-[#F04E23]/14 text-[#F04E23]'
                : 'bg-[var(--alba-surface-subtle)] text-[var(--alba-ink-secondary)]'
            }`}
          >
            {icon}
          </span>
          <div className="min-w-0 flex-1 space-y-0.5">
            <p className={`font-display text-sm sm:text-base font-bold leading-snug ${ALBA_CLASSES.textPrimary} truncate`}>
              {title}
            </p>
            {(subtitle || summary) && (
              <p className={`text-xs leading-snug ${ALBA_CLASSES.textMuted} truncate`}>
                {summary ? (
                  <span className="font-mono-num font-semibold text-[var(--alba-ink-secondary)]">
                    {summary}
                  </span>
                ) : null}
                {summary && subtitle ? <span aria-hidden="true"> · </span> : null}
                {subtitle ? <span>{subtitle}</span> : null}
              </p>
            )}
          </div>
        </div>

        <span
          aria-hidden="true"
          className={`w-10 h-10 rounded-[var(--alba-radius-sm)] shrink-0 flex items-center justify-center border transition-colors ${
            isOpen
              ? 'border-[#F04E23]/35 bg-[#F04E23]/12 text-[#F04E23]'
              : 'border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] text-[var(--alba-ink-muted)]'
          }`}
        >
          <motion.span
            animate={{ rotate: isOpen ? 180 : 0 }}
            transition={
              reducedMotion
                ? { duration: 0.01 }
                : { duration: 0.2, ease: EASE_SETTLE }
            }
            className="inline-flex items-center justify-center"
          >
            <ChevronDown className="w-4 h-4 stroke-[2.5]" />
          </motion.span>
        </span>
      </button>

      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            id={panelId}
            role="region"
            aria-labelledby={triggerId}
            data-testid={panelTestId ?? `nutrition-chevron-panel-${id}`}
            initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
            transition={
              reducedMotion
                ? { duration: 0.01 }
                : { duration: 0.18, ease: EASE_SETTLE }
            }
            className="border-t border-[var(--alba-hairline)] bg-[var(--alba-canvas)]/45 dark:bg-[#0A0C0F]/60 px-3.5 sm:px-5 py-4"
          >
            {children}
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
};
