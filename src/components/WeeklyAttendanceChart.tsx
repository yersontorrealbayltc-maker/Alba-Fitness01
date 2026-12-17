import React, { useMemo } from 'react';
import { motion } from 'motion/react';
import { BarChart3 } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ALBA_CLASSES } from '../design/tokens';
import { useReducedMotionPreference } from '../hooks/useReducedMotionPreference';
import { Card } from './ui';
import { AttendanceLog } from '../types';
import { MONTH_NAMES_ES, toDateKey } from '../utils/fitnessUtils';

interface WeeklyAttendanceChartProps {
  logs: AttendanceLog[];
  weeklyTargetDays: number;
}

interface WeekBucket {
  label: string;
  rangeLabel: string;
  days: number;
  totalMinutes: number;
  metGoal: boolean;
}

function formatShortDayMonth(date: Date): string {
  const monthShort = MONTH_NAMES_ES[date.getMonth()].slice(0, 3).toLowerCase();
  return `${date.getDate()} ${monthShort}`;
}

export const WeeklyAttendanceChart: React.FC<WeeklyAttendanceChartProps> = ({
  logs,
  weeklyTargetDays,
}) => {
  const reducedMotion = useReducedMotionPreference();
  const { buckets, totalDaysLastMonth, totalMinutesLastMonth, weeksMetGoal } = useMemo(() => {
    const today = new Date();
    const mondayOffset = (today.getDay() + 6) % 7;
    const currentMonday = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate() - mondayOffset,
      12,
      0,
      0
    );

    const logByDate = new Map<string, AttendanceLog>();
    logs.forEach((l) => logByDate.set(l.dateKey, l));

    const result: WeekBucket[] = [];
    let daysSum = 0;
    let minsSum = 0;
    let goalsMet = 0;

    for (let w = 3; w >= 0; w--) {
      const start = new Date(
        currentMonday.getFullYear(),
        currentMonday.getMonth(),
        currentMonday.getDate() - w * 7,
        12,
        0,
        0
      );
      const end = new Date(
        start.getFullYear(),
        start.getMonth(),
        start.getDate() + 6,
        12,
        0,
        0
      );

      let days = 0;
      let totalMinutes = 0;

      for (let d = 0; d < 7; d++) {
        const cursor = new Date(
          start.getFullYear(),
          start.getMonth(),
          start.getDate() + d,
          12,
          0,
          0
        );
        const key = toDateKey(cursor);
        const log = logByDate.get(key);
        if (log) {
          days++;
          totalMinutes += log.durationMinutes || 0;
        }
      }

      const metGoal = days >= weeklyTargetDays;
      if (metGoal) goalsMet++;
      daysSum += days;
      minsSum += totalMinutes;

      result.push({
        label: w === 0 ? 'Esta sem.' : formatShortDayMonth(start),
        rangeLabel: `${formatShortDayMonth(start)} – ${formatShortDayMonth(end)}`,
        days,
        totalMinutes,
        metGoal,
      });
    }

    return {
      buckets: result,
      totalDaysLastMonth: daysSum,
      totalMinutesLastMonth: minsSum,
      weeksMetGoal: goalsMet,
    };
  }, [logs, weeklyTargetDays]);

  const avgPerWeek = (totalDaysLastMonth / 4).toFixed(1);

  const canScrollReveal = !reducedMotion && typeof IntersectionObserver !== 'undefined';

  return (
    <motion.div
      data-chart-type="bar"
      initial={canScrollReveal ? { opacity: 0, y: 12 } : false}
      whileInView={canScrollReveal ? { opacity: 1, y: 0 } : undefined}
      viewport={canScrollReveal ? { once: true, amount: 0.12 } : undefined}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
    >
    <Card padding="lg" className="space-y-6">
      {/* Primary Big Metric Header — Bar Chart Framing */}
      <div className="space-y-2">
        <p className={`text-xs font-semibold ${ALBA_CLASSES.textMuted} inline-flex items-center gap-1.5`}>
          <BarChart3 className="w-4 h-4 text-[#F04E23] shrink-0" />
          <span>Comparativa · Gráfica de barras · Últimas 4 semanas</span>
        </p>
        <div className="flex items-baseline gap-2 flex-wrap">
          <span className="font-display font-mono-num text-4xl font-extrabold tracking-tight leading-none text-[#F04E23]">
            {totalDaysLastMonth}
          </span>
          <span className={`text-sm font-semibold ${ALBA_CLASSES.textMuted}`}>
            {totalDaysLastMonth === 1 ? 'día asistido' : 'días asistidos'}
          </span>
        </div>
        <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>
          Meta semanal: {weeklyTargetDays} {weeklyTargetDays === 1 ? 'día' : 'días'} por semana
        </p>
      </div>

      {/* Chart Below Primary Metric */}
      {logs.length === 0 ? (
        <div className="h-52 rounded-[var(--alba-radius-md)] border border-dashed border-[var(--alba-hairline-strong)] flex flex-col items-center justify-center text-center p-4">
          <p className={`text-sm font-semibold ${ALBA_CLASSES.textPrimary}`}>
            Sin sesiones en las últimas 4 semanas
          </p>
          <p className={`mt-1 text-xs ${ALBA_CLASSES.textMuted}`}>
            Registra tu primera asistencia para activar el seguimiento semanal.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="w-full h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={buckets} margin={{ top: 10, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#71717a" strokeOpacity={0.18} />
                <XAxis
                  dataKey="label"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#71717a', fontSize: 12, fontWeight: 500 }}
                  dy={6}
                />
                <YAxis
                  allowDecimals={false}
                  domain={[0, 7]}
                  ticks={[0, 2, 4, 6, 7]}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#71717a', fontSize: 12 }}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(113, 113, 122, 0.08)' }}
                  content={({ active, payload }) => {
                    if (!active || !payload || !payload.length) return null;
                    const item = payload[0].payload as WeekBucket;
                    return (
                      <div className="rounded-xl bg-[var(--alba-surface)] text-[var(--alba-ink)] px-3.5 py-2.5 shadow-lg border border-[var(--alba-hairline-strong)] text-xs">
                        <p className="font-semibold text-[var(--alba-ink-secondary)]">{item.rangeLabel}</p>
                        <p className="mt-1 font-mono-num font-bold text-sm text-[var(--alba-ink)]">
                          {item.days} {item.days === 1 ? 'día asistido' : 'días asistidos'}
                        </p>
                        <p className="mt-0.5 font-mono-num text-[var(--alba-ink-muted)]">
                          {item.totalMinutes} min entrenados
                        </p>
                      </div>
                    );
                  }}
                />
                <ReferenceLine
                  y={weeklyTargetDays}
                  stroke="#71717a"
                  strokeDasharray="4 4"
                  strokeOpacity={0.6}
                />
                <Bar
                  dataKey="days"
                  radius={[8, 8, 2, 2]}
                  maxBarSize={52}
                  isAnimationActive={!reducedMotion}
                  animationDuration={650}
                >
                  {buckets.map((entry, idx) => (
                    <Cell
                      key={`cell-${idx}`}
                      fill={entry.metGoal ? '#10B981' : '#F04E23'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className={`flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs ${ALBA_CLASSES.textMuted}`}>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500 inline-block" />
              Meta cumplida
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#F04E23] inline-block" />
              En progreso
            </span>
          </div>
        </div>
      )}

      {/* Secondary Breakdown Below Chart */}
      <div className="pt-4 border-t border-[var(--alba-hairline)] grid grid-cols-3 gap-3">
        <div className="min-w-0">
          <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>Promedio</p>
          <p className={`mt-0.5 font-display text-base sm:text-lg font-bold font-mono-num ${ALBA_CLASSES.textPrimary}`}>
            {avgPerWeek} d/sem
          </p>
        </div>
        <div className="min-w-0">
          <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>Metas</p>
          <p className={`mt-0.5 font-display text-base sm:text-lg font-bold font-mono-num ${ALBA_CLASSES.textPrimary}`}>
            {weeksMetGoal} / 4
          </p>
        </div>
        <div className="min-w-0">
          <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>Tiempo</p>
          <p className={`mt-0.5 font-display text-base sm:text-lg font-bold font-mono-num ${ALBA_CLASSES.textPrimary}`}>
            {totalMinutesLastMonth} min
          </p>
        </div>
      </div>
    </Card>
    </motion.div>
  );
};
