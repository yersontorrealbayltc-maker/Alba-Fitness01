import React from 'react';
import { ChevronRight } from 'lucide-react';
import { ALBA_CLASSES } from '../../design/tokens';

export interface CompactMetricCardProps {
  title: string;
  kicker?: string;
  value: string;
  helper?: string;
  accentValue?: boolean;
  icon?: React.ReactNode;
  miniVisual?: React.ReactNode;
  onOpenDetail: () => void;
  testId?: string;
}

export const CompactMetricCard: React.FC<CompactMetricCardProps> = React.memo(
  ({
    title,
    kicker,
    value,
    helper,
    accentValue = false,
    icon,
    miniVisual,
    onOpenDetail,
    testId,
  }) => {
    return (
      <button
        type="button"
        data-testid={testId}
        onClick={onOpenDetail}
        className={[
          'group w-full min-h-[126px] text-left rounded-[var(--alba-radius-lg)]',
          'bg-[var(--alba-surface)]',
          'border border-[var(--alba-hairline)] hover:border-[#F04E23]/55',
          'shadow-[var(--alba-shadow-card)] p-4 flex flex-col justify-between gap-3',
          'transition-colors duration-150',
          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F04E23]',
        ].join(' ')}
      >
        <div className="flex items-start justify-between gap-3 w-full min-w-0">
          <div className="min-w-0 flex-1 space-y-0.5">
            {kicker && (
              <p className="text-xs font-semibold text-[#F04E23] inline-flex items-center gap-1.5 max-w-full truncate">
                {icon}
                <span className="truncate">{kicker}</span>
              </p>
            )}
            <h3
              className={`font-display text-sm sm:text-base font-bold ${ALBA_CLASSES.textPrimary} leading-snug`}
            >
              {title}
            </h3>
          </div>
          <span
            aria-hidden="true"
            className="w-8 h-8 rounded-lg bg-[var(--alba-surface-subtle)] dark:bg-[#0A0C0F] border border-[var(--alba-hairline)] group-hover:border-[#F04E23]/40 flex items-center justify-center shrink-0 text-[var(--alba-ink-muted)] group-hover:text-[#F04E23] transition-colors"
          >
            <ChevronRight className="w-4 h-4" />
          </span>
        </div>

        <div className="flex items-end justify-between gap-3 w-full min-w-0">
          <div className="min-w-0 flex-1 space-y-0.5">
            <p
              className={`font-display font-mono-num text-xl sm:text-2xl font-extrabold tracking-tight leading-none truncate ${
                accentValue ? 'text-[#F04E23]' : ALBA_CLASSES.textPrimary
              }`}
            >
              {value}
            </p>
            {helper && (
              <p className={`text-xs ${ALBA_CLASSES.textMuted} truncate leading-snug`}>
                {helper}
              </p>
            )}
          </div>

          {miniVisual && <div className="shrink-0">{miniVisual}</div>}
        </div>
      </button>
    );
  }
);

export const MiniSparklineSvg: React.FC<{
  values: number[];
  stroke?: string;
  ariaLabel?: string;
}> = ({ values, stroke = '#F04E23', ariaLabel }) => {
  const clean = values.filter((v) => Number.isFinite(v));
  const width = 92;
  const height = 34;

  if (clean.length < 2) {
    return (
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        aria-hidden={!ariaLabel}
        aria-label={ariaLabel}
        className="overflow-visible"
      >
        <line
          x1={4}
          y1={height - 10}
          x2={width - 4}
          y2={height - 10}
          stroke="currentColor"
          strokeOpacity={0.22}
          strokeDasharray="3 3"
          strokeWidth={1.5}
        />
        {clean.length === 1 && (
          <circle cx={width / 2} cy={height / 2} r={3.5} fill={stroke} />
        )}
      </svg>
    );
  }

  const min = Math.min(...clean);
  const max = Math.max(...clean);
  const range = max - min || 1;
  const pts = clean.map((val, idx) => {
    const x = 4 + (idx / (clean.length - 1)) * (width - 8);
    const y = height - 6 - ((val - min) / range) * (height - 12);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const lastPt = pts[pts.length - 1].split(',');

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden={!ariaLabel}
      aria-label={ariaLabel}
      className="overflow-visible"
    >
      <polyline
        fill="none"
        stroke={stroke}
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
        points={pts.join(' ')}
      />
      <circle cx={Number(lastPt[0])} cy={Number(lastPt[1])} r={3} fill={stroke} />
    </svg>
  );
};

export const MiniBarsSvg: React.FC<{
  values: Array<{ value: number; color?: string }>;
  defaultColor?: string;
}> = ({ values, defaultColor = '#F04E23' }) => {
  const width = 92;
  const height = 34;
  const sliced = values.slice(-6);
  const max = Math.max(...sliced.map((v) => v.value), 1);

  if (sliced.length === 0) {
    return (
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
        {[0, 1, 2, 3, 4].map((i) => (
          <rect
            key={i}
            x={6 + i * 17}
            y={height - 8}
            width={10}
            height={4}
            rx={2}
            fill="currentColor"
            fillOpacity={0.18}
          />
        ))}
      </svg>
    );
  }

  const gap = 4;
  const barWidth = Math.max(8, Math.floor((width - gap * (sliced.length - 1) - 4) / sliced.length));

  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      {sliced.map((item, idx) => {
        const barH = item.value > 0 ? Math.max(5, Math.round((item.value / max) * (height - 6))) : 4;
        const x = 2 + idx * (barWidth + gap);
        const y = height - barH - 2;
        return (
          <rect
            key={idx}
            x={x}
            y={y}
            width={barWidth}
            height={barH}
            rx={3}
            fill={item.value > 0 ? item.color || defaultColor : 'currentColor'}
            fillOpacity={item.value > 0 ? 0.92 : 0.16}
          />
        );
      })}
    </svg>
  );
};

export const MiniProgressBar: React.FC<{
  percent: number;
  color?: string;
}> = ({ percent, color = '#F04E23' }) => {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  return (
    <div className="w-[88px] space-y-1 text-right" aria-hidden="true">
      <span className="block text-xs font-mono-num font-bold text-[var(--alba-ink-muted)]">
        {clamped}%
      </span>
      <div className="h-2 w-full rounded-full bg-[var(--alba-surface-subtle)] dark:bg-[#0A0C0F] overflow-hidden border border-[var(--alba-hairline)]">
        <div
          className="h-full rounded-full"
          style={{ width: `${clamped}%`, backgroundColor: color }}
        />
      </div>
    </div>
  );
};

export const MiniDotsStrip: React.FC<{
  activeFlags: boolean[];
  activeColor?: string;
}> = ({ activeFlags, activeColor = '#F04E23' }) => (
  <div className="flex items-center gap-1.5" aria-hidden="true">
    {activeFlags.slice(-7).map((active, idx) => (
      <span
        key={idx}
        className="w-2.5 h-6 rounded-sm"
        style={{
          backgroundColor: active ? activeColor : 'rgba(148,163,184,0.22)',
        }}
      />
    ))}
  </div>
);
