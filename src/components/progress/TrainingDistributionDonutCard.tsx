import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { PieChart as PieChartIcon } from 'lucide-react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { ALBA_CLASSES } from '../../design/tokens';
import { useReducedMotionPreference } from '../../hooks/useReducedMotionPreference';
import { AttendanceLog, LiftLog, LiftMuscleGroup } from '../../types';
import { Card } from '../ui';

interface TrainingDistributionDonutCardProps {
  logs: AttendanceLog[];
  liftLogs: LiftLog[];
}

interface DonutSlice {
  id: string;
  name: string;
  value: number;
  pct: number;
  color: string;
  unitLabel: string;
}

const DONUT_PALETTE = [
  '#F04E23',
  '#14B88A',
  '#0EA5E9',
  '#F59E0B',
  '#8B5CF6',
  '#EC4899',
  '#64748B',
] as const;

const MUSCLE_LABELS: Record<LiftMuscleGroup, string> = {
  Pecho: 'Pecho',
  Espalda: 'Espalda',
  Piernas: 'Piernas',
  Hombros: 'Hombros',
  Brazos: 'Brazos',
  Core: 'Core',
  'Full Body': 'Full Body',
};

/**
 * Gráfica tipo dona (Donut) adaptada para distribución real de entrenamiento:
 * - Si hay marcas registradas (`liftLogs`), muestra el reparto real de series por grupo muscular.
 * - Si no hay marcas pero sí asistencias (`logs`), muestra el reparto real de sesiones por rutina.
 * - Si no hay datos reales, muestra estado vacío honesto sin inventar métricas ni ceros falsos.
 */
export const TrainingDistributionDonutCard: React.FC<TrainingDistributionDonutCardProps> = ({
  logs,
  liftLogs,
}) => {
  const reducedMotion = useReducedMotionPreference();
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const { slices, totalValue, modeLabel, unitSingular, unitPlural } = useMemo(() => {
    if (liftLogs.length > 0) {
      const byGroup = new Map<string, number>();
      liftLogs.forEach((entry) => {
        const key = entry.muscleGroup || 'Full Body';
        const setsCount = Math.max(1, entry.sets || 1);
        byGroup.set(key, (byGroup.get(key) || 0) + setsCount);
      });
      const sorted = Array.from(byGroup.entries()).sort((a, b) => b[1] - a[1]);
      const total = sorted.reduce((acc, [, v]) => acc + v, 0);
      const result: DonutSlice[] = sorted.slice(0, 6).map(([group, val], idx) => ({
        id: group,
        name: MUSCLE_LABELS[group as LiftMuscleGroup] || group,
        value: val,
        pct: total > 0 ? Math.round((val / total) * 100) : 0,
        color: DONUT_PALETTE[idx % DONUT_PALETTE.length],
        unitLabel: val === 1 ? 'serie' : 'series',
      }));
      return {
        slices: result,
        totalValue: total,
        modeLabel: 'Series por grupo muscular',
        unitSingular: 'serie',
        unitPlural: 'series',
      };
    }

    if (logs.length > 0) {
      const byRoutine = new Map<string, number>();
      logs.forEach((entry) => {
        const label = (entry.routineName || 'Sesión general').trim() || 'Sesión general';
        byRoutine.set(label, (byRoutine.get(label) || 0) + 1);
      });
      const sorted = Array.from(byRoutine.entries()).sort((a, b) => b[1] - a[1]);
      const total = sorted.reduce((acc, [, v]) => acc + v, 0);
      const result: DonutSlice[] = sorted.slice(0, 6).map(([name, val], idx) => ({
        id: name,
        name,
        value: val,
        pct: total > 0 ? Math.round((val / total) * 100) : 0,
        color: DONUT_PALETTE[idx % DONUT_PALETTE.length],
        unitLabel: val === 1 ? 'sesión' : 'sesiones',
      }));
      return {
        slices: result,
        totalValue: total,
        modeLabel: 'Sesiones por rutina',
        unitSingular: 'sesión',
        unitPlural: 'sesiones',
      };
    }

    return {
      slices: [] as DonutSlice[],
      totalValue: 0,
      modeLabel: 'Distribución de volumen',
      unitSingular: 'sesión',
      unitPlural: 'sesiones',
    };
  }, [liftLogs, logs]);

  const highlighted = activeIndex !== null ? slices[activeIndex] ?? null : null;

  const canScrollReveal = !reducedMotion && typeof IntersectionObserver !== 'undefined';

  return (
    <motion.div
      data-testid="training-donut-chart-card"
      data-chart-type="donut"
      initial={canScrollReveal ? { opacity: 0, y: 12 } : false}
      whileInView={canScrollReveal ? { opacity: 1, y: 0 } : undefined}
      viewport={canScrollReveal ? { once: true, amount: 0.15 } : undefined}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
    >
      <Card padding="lg" className="space-y-5">
        {/* Donut-specific header framing */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <p className={`text-xs font-semibold ${ALBA_CLASSES.textMuted} inline-flex items-center gap-1.5`}>
              <PieChartIcon className="w-4 h-4 text-[#F04E23] shrink-0" />
              <span>Distribución · Gráfica de dona</span>
            </p>
            <h3 className={`font-display text-lg font-extrabold tracking-tight ${ALBA_CLASSES.textPrimary}`}>
              {modeLabel}
            </h3>
          </div>
          {totalValue > 0 && (
            <span className="font-mono-num text-xs font-semibold px-2.5 py-1 rounded-lg bg-[var(--alba-surface-subtle)] border border-[var(--alba-hairline)] text-[var(--alba-ink)]">
              {totalValue} {totalValue === 1 ? unitSingular : unitPlural}
            </span>
          )}
        </div>

        {slices.length === 0 ? (
          <div
            data-testid="donut-empty-state"
            className="h-56 rounded-[var(--alba-radius-md)] border border-dashed border-[var(--alba-hairline-strong)] flex flex-col items-center justify-center text-center p-6"
          >
            <PieChartIcon className="w-8 h-8 text-[var(--alba-ink-muted)] opacity-50" />
            <p className={`mt-2 text-sm font-semibold ${ALBA_CLASSES.textPrimary}`}>
              Sin distribución registrada todavía
            </p>
            <p className={`mt-1 text-xs ${ALBA_CLASSES.textMuted} max-w-sm`}>
              Registra tus marcas o sesiones completadas para ver el balance real por grupo muscular o rutina.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
            {/* Radial Donut Canvas with Centered Live Readout */}
            <div className="md:col-span-6 relative h-56 w-full flex items-center justify-center">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload || !payload.length) return null;
                      const slice = payload[0].payload as DonutSlice;
                      return (
                        <div className="rounded-xl bg-[var(--alba-surface)] text-[var(--alba-ink)] px-3.5 py-2.5 shadow-lg border border-[var(--alba-hairline-strong)] text-xs">
                          <p className="font-semibold text-[var(--alba-ink-secondary)]">{slice.name}</p>
                          <p className="mt-0.5 font-mono-num font-bold text-sm text-[var(--alba-ink)]">
                            {slice.value} {slice.unitLabel} ({slice.pct}%)
                          </p>
                        </div>
                      );
                    }}
                  />
                  <Pie
                    data={slices}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius="62%"
                    outerRadius="88%"
                    paddingAngle={slices.length > 1 ? 3 : 0}
                    cornerRadius={8}
                    stroke="none"
                    isAnimationActive={!reducedMotion}
                    animationDuration={650}
                    onMouseEnter={(_, idx) => setActiveIndex(idx)}
                    onMouseLeave={() => setActiveIndex(null)}
                  >
                    {slices.map((slice, idx) => (
                      <Cell
                        key={slice.id}
                        fill={slice.color}
                        fillOpacity={activeIndex === null || activeIndex === idx ? 1 : 0.38}
                        style={{ transition: 'fill-opacity 180ms ease' }}
                      />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>

              {/* Center Metric Anchor */}
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-6">
                <span className="font-display font-mono-num text-2xl sm:text-3xl font-extrabold tracking-tight leading-none text-[var(--alba-ink)]">
                  {highlighted ? `${highlighted.pct}%` : totalValue}
                </span>
                <span className={`mt-1 text-xs font-semibold ${ALBA_CLASSES.textMuted} truncate max-w-[120px]`}>
                  {highlighted
                    ? highlighted.name
                    : totalValue === 1
                    ? unitSingular
                    : unitPlural}
                </span>
              </div>
            </div>

            {/* Interactive Proportions Breakdown List */}
            <div className="md:col-span-6 space-y-2.5">
              {slices.map((slice, idx) => {
                const isSelected = activeIndex === idx;
                return (
                  <button
                    key={slice.id}
                    type="button"
                    onMouseEnter={() => setActiveIndex(idx)}
                    onMouseLeave={() => setActiveIndex(null)}
                    onFocus={() => setActiveIndex(idx)}
                    onBlur={() => setActiveIndex(null)}
                    onClick={() => setActiveIndex((prev) => (prev === idx ? null : idx))}
                    className={`w-full min-h-[44px] px-3 py-2 rounded-xl border text-left transition-colors ${
                      isSelected
                        ? 'bg-[var(--alba-surface-subtle)] border-[#F04E23]/45'
                        : 'bg-transparent border-[var(--alba-hairline)] hover:bg-[var(--alba-surface-subtle)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-2 min-w-0 font-semibold text-[var(--alba-ink)]">
                        <span
                          aria-hidden="true"
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: slice.color }}
                        />
                        <span className="truncate">{slice.name}</span>
                      </span>
                      <span className="font-mono-num font-bold text-[var(--alba-ink)] shrink-0">
                        {slice.pct}% · {slice.value}
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full rounded-full bg-[var(--alba-surface-subtle)] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{ width: `${slice.pct}%`, backgroundColor: slice.color }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </Card>
    </motion.div>
  );
};
