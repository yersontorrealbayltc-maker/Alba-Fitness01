import React from 'react';
import { ALBA_CLASSES } from '../../design/tokens';
import { Card } from './Card';

export interface StatCardProps {
  /** Short category label (>= 12px) */
  label: string;
  /** Single primary big datum for this card */
  value: React.ReactNode;
  /** Optional unit or suffix next to the big metric */
  unit?: string;
  /** Optional concise supporting note (>= 12px) */
  helper?: React.ReactNode;
  /** Optional leading icon next to label */
  icon?: React.ReactNode;
  /** Optional right-side visual such as ProgressRing or action button */
  rightSlot?: React.ReactNode;
  /** Optional bottom content such as a 7-day strip or progress bar */
  footer?: React.ReactNode;
  /** Use #F04E23 exclusively when this stat is a key metric */
  highlightValue?: boolean;
  /** Optional click handler to make the whole card an accessible button target */
  onClick?: () => void;
  ariaLabel?: string;
  className?: string;
}

export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  unit,
  helper,
  icon,
  rightSlot,
  footer,
  highlightValue = false,
  onClick,
  ariaLabel,
  className = '',
}) => {
  const body = (
    <div className="flex flex-col justify-between gap-4 h-full min-w-0">
      <div className="flex items-start justify-between gap-4 min-w-0">
        <div className="min-w-0 flex-1 space-y-2">
          <p
            className={`text-xs font-semibold ${ALBA_CLASSES.textMuted} flex items-center gap-2 min-w-0`}
          >
            {icon ? <span className="shrink-0 inline-flex items-center">{icon}</span> : null}
            <span className="truncate">{label}</span>
          </p>

          <div className="flex items-baseline gap-1.5 flex-wrap min-w-0">
            <span
              className={`font-display font-mono-num text-3xl sm:text-4xl font-extrabold tracking-tight leading-none break-words ${
                highlightValue ? ALBA_CLASSES.textAccent : ALBA_CLASSES.textPrimary
              }`}
            >
              {value}
            </span>
            {unit ? (
              <span className={`text-sm font-semibold ${ALBA_CLASSES.textMuted}`}>
                {unit}
              </span>
            ) : null}
          </div>

          {helper ? (
            <div className={`text-xs sm:text-sm ${ALBA_CLASSES.textMuted} leading-snug break-words`}>
              {helper}
            </div>
          ) : null}
        </div>

        {rightSlot ? <div className="shrink-0">{rightSlot}</div> : null}
      </div>

      {footer ? <div className="min-w-0">{footer}</div> : null}
    </div>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={ariaLabel || label}
        className={[
          'w-full text-left min-w-0 min-h-[48px] block',
          ALBA_CLASSES.surfaceCard,
          'p-5 sm:p-6 transition-colors duration-150 hover:border-[#F04E23]/45',
          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F04E23]',
          className,
        ]
          .filter(Boolean)
          .join(' ')}
      >
        {body}
      </button>
    );
  }

  return (
    <Card padding="md" className={className}>
      {body}
    </Card>
  );
};
