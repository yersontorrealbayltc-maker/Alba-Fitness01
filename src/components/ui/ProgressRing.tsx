import React, { useId } from 'react';
import { ALBA_TOKENS } from '../../design/tokens';

export interface ProgressRingProps {
  /** Percentage from 0 to 100 */
  value: number;
  /** Diameter in pixels */
  size?: number;
  /** Ring stroke width in pixels */
  strokeWidth?: number;
  /** Optional custom center label (defaults to `${clamped}%`) */
  label?: string;
  /** Optional secondary line rendered inside larger rings (e.g. "4 / 6 días") */
  sublabel?: string;
  /** Accessible description for screen readers */
  ariaLabel?: string;
  /** Tone: accent uses Alba #F04E23 gradient (turns emerald at 100%), teal uses crisp emerald-teal #14B88A */
  tone?: 'accent' | 'success' | 'info' | 'teal';
  /** Invert track/text when rendered inside a dark surface */
  onDark?: boolean;
  className?: string;
}

export const ProgressRing: React.FC<ProgressRingProps> = ({
  value,
  size = 76,
  strokeWidth = 6,
  label,
  sublabel,
  ariaLabel = 'Progreso',
  tone = 'accent',
  onDark = false,
  className = '',
}) => {
  const gradientId = useId();
  const clamped = Math.max(0, Math.min(100, Math.round(Number.isFinite(value) ? value : 0)));
  const radius = Math.max(8, (size - strokeWidth) / 2);
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  const useAccentGradient = tone === 'accent' && clamped < 100;

  const strokeColor =
    tone === 'teal'
      ? ALBA_TOKENS.colors.semantic.success
      : tone === 'info'
      ? ALBA_TOKENS.colors.brand.accent
      : tone === 'success' || clamped >= 100
      ? ALBA_TOKENS.colors.semantic.success
      : `url(#${gradientId})`;

  const isLarge = size >= 112;

  return (
    <div
      role="progressbar"
      aria-label={ariaLabel}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={clamped}
      className={`relative inline-flex items-center justify-center shrink-0 ${className}`}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90 block"
        aria-hidden="true"
      >
        {useAccentGradient && (
          <defs>
            <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#F97316" />
              <stop offset="55%" stopColor="#F04E23" />
              <stop offset="100%" stopColor="#EA580C" />
            </linearGradient>
          </defs>
        )}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={onDark ? 'rgba(255, 255, 255, 0.14)' : 'var(--alba-ring-track)'}
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="alba-ring-transition"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2">
        <span
          className={`font-mono-num font-extrabold leading-none ${
            isLarge ? 'text-2xl tracking-tight' : 'text-xs font-bold'
          } ${onDark ? 'text-white' : 'text-[var(--alba-ink)]'}`}
        >
          {label ?? `${clamped}%`}
        </span>
        {sublabel && (
          <span
            className={`mt-1 text-xs font-medium leading-none ${
              onDark ? 'text-zinc-300' : 'text-[var(--alba-ink-muted)]'
            }`}
          >
            {sublabel}
          </span>
        )}
      </div>
    </div>
  );
};
