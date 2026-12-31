import React, { useId, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { ALBA_CLASSES } from '../../design/tokens';
import { Card } from './Card';

export interface CollapsibleSectionProps {
  title: string;
  description?: string;
  icon?: React.ReactNode;
  badge?: React.ReactNode;
  defaultOpen?: boolean;
  open?: boolean;
  onToggle?: (nextOpen: boolean) => void;
  testId?: string;
  children: React.ReactNode;
  className?: string;
}

export const CollapsibleSection: React.FC<CollapsibleSectionProps> = ({
  title,
  description,
  icon,
  badge,
  defaultOpen = false,
  open: controlledOpen,
  onToggle,
  testId,
  children,
  className = '',
}) => {
  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const contentId = useId();
  const isOpen = controlledOpen !== undefined ? controlledOpen : internalOpen;

  const handleToggle = () => {
    const next = !isOpen;
    if (controlledOpen === undefined) {
      setInternalOpen(next);
    }
    onToggle?.(next);
  };

  return (
    <Card
      padding="none"
      className={`overflow-hidden transition-colors ${
        isOpen ? 'border-[#F04E23]/40' : ''
      } ${className}`}
    >
      <button
        type="button"
        data-testid={testId}
        onClick={handleToggle}
        aria-expanded={isOpen}
        aria-controls={contentId}
        className={`w-full min-h-[60px] px-5 sm:px-6 py-4 flex items-center justify-between gap-3 text-left transition-colors hover:bg-[var(--alba-surface-subtle)]/60 focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#F04E23]`}
      >
        <span className="flex items-center gap-3.5 min-w-0 flex-1">
          {icon ? (
            <span className="w-10 h-10 rounded-[var(--alba-radius-sm)] bg-[var(--alba-surface-subtle)] flex items-center justify-center shrink-0">
              {icon}
            </span>
          ) : null}
          <span className="min-w-0 flex-1 space-y-0.5">
            <span
              className={`block font-display text-base font-bold ${ALBA_CLASSES.textPrimary} leading-snug break-words`}
            >
              {title}
            </span>
            {description ? (
              <span
                className={`block text-xs ${ALBA_CLASSES.textMuted} leading-snug break-words`}
              >
                {description}
              </span>
            ) : null}
          </span>
        </span>

        <span className="flex items-center gap-2 shrink-0">
          {badge}
          <ChevronDown
            className={`w-5 h-5 text-[var(--alba-ink-muted)] transition-transform duration-200 shrink-0 ${
              isOpen ? 'rotate-180 text-[#F04E23]' : ''
            }`}
            aria-hidden="true"
          />
        </span>
      </button>

      {isOpen ? (
        <div
          id={contentId}
          className="alba-panel-reveal px-5 sm:px-6 pb-6 pt-4 border-t border-[var(--alba-hairline)] space-y-5 min-w-0"
        >
          {children}
        </div>
      ) : null}
    </Card>
  );
};
