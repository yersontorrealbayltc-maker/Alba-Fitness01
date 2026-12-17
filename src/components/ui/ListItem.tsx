import React from 'react';
import { ChevronRight } from 'lucide-react';
import { ALBA_CLASSES } from '../../design/tokens';

export interface ListItemProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  leading?: React.ReactNode;
  trailing?: React.ReactNode;
  showChevron?: boolean;
  wrapSubtitle?: boolean;
  onClick?: () => void;
  ariaLabel?: string;
  className?: string;
}

export const ListItem: React.FC<ListItemProps> = ({
  title,
  subtitle,
  leading,
  trailing,
  showChevron = false,
  wrapSubtitle = false,
  onClick,
  ariaLabel,
  className = '',
}) => {
  const inner = (
    <>
      <span className="flex items-center gap-3.5 min-w-0 flex-1">
        {leading ? (
          <span className="w-10 h-10 rounded-[var(--alba-radius-sm)] bg-[var(--alba-surface-subtle)] flex items-center justify-center shrink-0">
            {leading}
          </span>
        ) : null}
        <span className="min-w-0 flex-1 space-y-0.5">
          <span
            className={`block text-sm font-semibold ${ALBA_CLASSES.textPrimary} ${
              wrapSubtitle ? 'break-words leading-snug' : 'truncate'
            }`}
          >
            {title}
          </span>
          {subtitle ? (
            <span
              className={`block text-xs ${ALBA_CLASSES.textMuted} ${
                wrapSubtitle ? 'leading-relaxed break-words' : 'truncate'
              }`}
            >
              {subtitle}
            </span>
          ) : null}
        </span>
      </span>

      {(trailing || showChevron) && (
        <span className="flex items-center gap-2 shrink-0">
          {trailing}
          {showChevron ? (
            <ChevronRight
              className="w-4 h-4 text-[var(--alba-ink-muted)] group-hover:text-[#F04E23] transition-colors shrink-0"
              aria-hidden="true"
            />
          ) : null}
        </span>
      )}
    </>
  );

  const sharedClasses = [
    'w-full min-h-[56px] px-5 sm:px-6 py-3.5 flex items-center justify-between gap-3 text-left min-w-0',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={ariaLabel}
        className={`${sharedClasses} group hover:bg-[var(--alba-surface-subtle)]/70 transition-colors focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#F04E23]`}
      >
        {inner}
      </button>
    );
  }

  return <div className={sharedClasses}>{inner}</div>;
};
