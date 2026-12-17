import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Area,
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Activity, BarChart3, Scale, TrendingUp } from 'lucide-react';
import { AttendanceLog, WeightLog } from '../types';
import { comparePeriodAttendanceAndVolume, toDateKey } from '../utils/fitnessUtils';
import { buildAnalyticsSharePayload } from '../utils/shareUtils';
import { ALBA_CLASSES } from '../design/tokens';
import { useReducedMotionPreference } from '../hooks/useReducedMotionPreference';
import { Card } from './ui';
import { ShareActionMenu } from './ShareActionMenu';

interface ProfileAnalyticsChartProps {
  displayName: string;
  logs: AttendanceLog[];
  weights: WeightLog[];
  weeklyTargetDays: number;
  onShareToCommunity?: (prefillText: string) => void;
  onShareToChat?: (prefillText: string) => void;
}

type WindowWeeks = 4 | 8 | 12;
type AnalyticsChartVariant = 'composed' | 'bar' | 'line';

export const ProfileAnalyticsChart: React.FC<ProfileAnalyticsChartProps> = ({
  displayName,
  logs,
  weights,
  weeklyTargetDays,
  onShareToCommunity,
  onShareToChat,
}) => {
  const reducedMotion = useReducedMotionPreference();
  const [weeksWindow, setWeeksWindow] = useState<WindowWeeks>(8);
  const [chartVariant, setChartVariant] = useState<AnalyticsChartVariant>('composed');

  const sortedWeights = useMemo(
    () => [...weights].sort((a, b) => a.dateKey.localeCompare(b.dateKey)),
    [weights]
  );

  const chartData = useMemo(() => {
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

    const rows: {
      label: string;
      sessions: number;
      minutes: number;
      avgWeightKg: number | null;
      metGoal: boolean;
    }[] = [];

    for (let i = weeksWindow - 1; i >= 0; i--) {
      const weekStart = new Date(currentMonday);
      weekStart.setDate(currentMonday.getDate() - i * 7);
      const weekEnd = new Date(weekStart);
      weekEnd.setDate(weekStart.getDate() + 6);

      const startKey = toDateKey(weekStart);
      const endKey = toDateKey(weekEnd);

      const weekLogs = logs.filter((l) => l.dateKey >= startKey && l.dateKey <= endKey);
      const weekWeights = sortedWeights.filter((w) => w.dateKey >= startKey && w.dateKey <= endKey);

      let avgWeightKg: number | null = null;
      if (weekWeights.length > 0) {
        const sum = weekWeights.reduce((acc, w) => acc + w.weightKg, 0);
        avgWeightKg = Number((sum / weekWeights.length).toFixed(1));
      }

      const d = String(weekStart.getDate()).padStart(2, '0');
      const m = String(weekStart.getMonth() + 1).padStart(2, '0');

      rows.push({
        label: i === 0 ? 'Actual' : `${d}/${m}`,
        sessions: weekLogs.length,
        minutes: weekLogs.reduce((acc, l) => acc + l.durationMinutes, 0),
        avgWeightKg,
        metGoal: weekLogs.length >= weeklyTargetDays,
      });
    }
    return rows;
  }, [logs, sortedWeights, weeklyTargetDays, weeksWindow]);

  const metrics = useMemo(() => {
    const totalSessions = chartData.reduce((acc, row) => acc + row.sessions, 0);
    const totalMinutes = chartData.reduce((acc, row) => acc + row.minutes, 0);
    const avgWeeklySessions = (totalSessions / weeksWindow).toFixed(1);
    const latestWeight =
      sortedWeights.length > 0 ? sortedWeights[sortedWeights.length - 1].weightKg : null;
    const firstWeight = sortedWeights.length > 1 ? sortedWeights[0].weightKg : null;
    const delta =
      latestWeight !== null && firstWeight !== null
        ? Number((latestWeight - firstWeight).toFixed(1))
        : null;
    const weightDeltaLabel =
      delta === null
        ? sortedWeights.length === 1
          ? '1 pesaje registrado'
          : 'Sin registros'
        : delta === 0
        ? 'Sin variación'
        : `${delta > 0 ? '+' : ''}${delta} kg`;
    const periodComp = comparePeriodAttendanceAndVolume(logs, [], Math.round((weeksWindow * 7) / 2));

    return {
      totalSessions,
      totalMinutes,
      avgWeeklySessions,
      latestWeight,
      weightDeltaLabel,
      hasWeightPoints: chartData.filter((d) => d.avgWeightKg !== null).length >= 2,
      hasAnyData: logs.length > 0 || sortedWeights.length > 0,
      sessionsDelta: periodComp.sessionsDelta,
      hasPeriodComp: periodComp.hasEnoughData,
    };
  }, [chartData, logs, sortedWeights, weeksWindow]);

  const sharePayload = useMemo(
    () =>
      buildAnalyticsSharePayload({
        displayName,
        windowLabel: `últimas ${weeksWindow} semanas`,
        totalSessions: metrics.totalSessions,
        avgWeeklySessions: metrics.avgWeeklySessions,
        latestWeightKg: metrics.latestWeight,
        weightDeltaLabel: metrics.weightDeltaLabel,
      }),
    [displayName, weeksWindow, metrics]
  );

  const variantLabel =
    chartVariant === 'bar'
      ? 'Gráfica de barras'
      : chartVariant === 'line'
      ? 'Gráfica de líneas'
      : 'Mixta (barras + líneas)';

  const canScrollReveal = !reducedMotion && typeof IntersectionObserver !== 'undefined';

  return (
    <motion.div
      data-chart-type={chartVariant}
      initial={canScrollReveal ? { opacity: 0, y: 12 } : false}
      whileInView={canScrollReveal ? { opacity: 1, y: 0 } : undefined}
      viewport={canScrollReveal ? { once: true, amount: 0.12 } : undefined}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
    >
    <Card padding="lg" className="space-y-6">
      {/* Header + Primary Big Metric */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div className="space-y-2 min-w-0">
          <p className={`text-xs font-semibold ${ALBA_CLASSES.textMuted} inline-flex items-center gap-1.5`}>
            {chartVariant === 'bar' ? (
              <BarChart3 className="w-4 h-4 text-[#F04E23] shrink-0" />
            ) : chartVariant === 'line' ? (
              <TrendingUp className="w-4 h-4 text-[#0EA5E9] shrink-0" />
            ) : (
              <Activity className="w-4 h-4 text-[#F04E23] shrink-0" />
            )}
            <span>
              Asistencia y peso · {variantLabel} · {weeksWindow} sem
            </span>
          </p>
          <div className="flex items-baseline gap-2 flex-wrap">
            <span className="font-display font-mono-num text-4xl font-extrabold tracking-tight leading-none text-[#F04E23]">
              {metrics.avgWeeklySessions}
            </span>
            <span className={`text-sm font-semibold ${ALBA_CLASSES.textMuted}`}>
              ses/sem promedio
            </span>
          </div>
          {metrics.hasPeriodComp ? (
            <p className={`text-xs font-mono-num ${ALBA_CLASSES.textMuted}`}>
              vs. periodo previo: {metrics.sessionsDelta >= 0 ? '+' : ''}
              {metrics.sessionsDelta} sesiones
            </p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div
            role="group"
            aria-label="Tipo de gráfica"
            className="inline-flex items-center gap-1 p-1 rounded-[var(--alba-radius-md)] bg-[var(--alba-surface-subtle)] border border-[var(--alba-hairline)]"
          >
            {(
              [
                { id: 'composed', label: 'Mixta' },
                { id: 'bar', label: 'Barras' },
                { id: 'line', label: 'Líneas' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setChartVariant(opt.id)}
                className={`min-h-[40px] px-2.5 rounded-[var(--alba-radius-sm)] text-xs font-semibold transition-colors ${
                  chartVariant === opt.id
                    ? 'bg-[var(--alba-surface)] text-[var(--alba-ink)] shadow-xs'
                    : `${ALBA_CLASSES.textMuted} hover:text-[var(--alba-ink)]`
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div
            role="group"
            aria-label="Ventana de tiempo"
            className="inline-flex items-center gap-1 p-1 rounded-[var(--alba-radius-md)] bg-[var(--alba-surface-subtle)] border border-[var(--alba-hairline)]"
          >
            {([4, 8, 12] as const).map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => setWeeksWindow(w)}
                className={`min-h-[40px] px-3 rounded-[var(--alba-radius-sm)] text-xs font-mono-num font-semibold transition-colors ${
                  weeksWindow === w
                    ? 'bg-[var(--alba-surface)] text-[var(--alba-ink)] shadow-xs'
                    : `${ALBA_CLASSES.textMuted} hover:text-[var(--alba-ink)]`
                }`}
              >
                {w} sem
              </button>
            ))}
          </div>

          <ShareActionMenu
            payload={sharePayload}
            label="Compartir"
            onShareToCommunity={onShareToCommunity}
            onShareToChat={onShareToChat}
          />
        </div>
      </div>

      {/* Chart Area */}
      {!metrics.hasAnyData ? (
        <div className="h-52 rounded-[var(--alba-radius-md)] border border-dashed border-[var(--alba-hairline-strong)] flex flex-col items-center justify-center text-center p-4">
          <p className={`text-sm font-semibold ${ALBA_CLASSES.textPrimary}`}>
            Datos insuficientes todavía
          </p>
          <p className={`mt-1 text-xs ${ALBA_CLASSES.textMuted} max-w-sm`}>
            Registra al menos 2 sesiones de asistencia o 2 pesajes corporales para ver la tendencia comparativa real sin interpolaciones vacías.
          </p>
        </div>
      ) : (
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={chartData}
              margin={{ top: 12, right: 8, left: -18, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#88888822" />
              <XAxis
                dataKey="label"
                axisLine={false}
                tickLine={false}
                tick={{ fill: '#8B909A', fontSize: 12, fontWeight: 500 }}
              />
              <YAxis
                yAxisId="left"
                allowDecimals={false}
                domain={[0, 7]}
                axisLine={false}
                tickLine={false}
                tick={{ fill: '#8B909A', fontSize: 12 }}
              />
              <YAxis
                yAxisId="right"
                orientation="right"
                domain={['dataMin - 2', 'dataMax + 2']}
                hide={!metrics.hasWeightPoints}
                axisLine={false}
                tickLine={false}
                tick={{ fill: '#0284C7', fontSize: 12 }}
                tickFormatter={(v) => `${v}kg`}
              />
              <Tooltip
                cursor={{ fill: 'rgba(240, 78, 35, 0.06)' }}
                contentStyle={{
                  backgroundColor: '#111315',
                  border: '1px solid rgba(255,255,255,0.12)',
                  borderRadius: '12px',
                  fontSize: '12px',
                  color: '#fff',
                }}
                formatter={(value, name) => {
                  if (name === 'sessions') return [`${value} sesiones`, 'Asistencia'];
                  if (name === 'avgWeightKg') return [`${value} kg`, 'Promedio semanal peso'];
                  return [String(value), String(name)];
                }}
              />
              <defs>
                <linearGradient id="albaSessionLineArea" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#F04E23" stopOpacity={0.28} />
                  <stop offset="100%" stopColor="#F04E23" stopOpacity={0.01} />
                </linearGradient>
              </defs>
              <ReferenceLine
                yAxisId="left"
                y={weeklyTargetDays}
                stroke="#10B981"
                strokeDasharray="4 4"
              />
              {chartVariant !== 'line' ? (
                <Bar
                  yAxisId="left"
                  dataKey="sessions"
                  name="sessions"
                  radius={[7, 7, 3, 3]}
                  maxBarSize={32}
                  isAnimationActive={!reducedMotion}
                  animationDuration={620}
                >
                  {chartData.map((entry, idx) => (
                    <Cell
                      key={`bar-${idx}`}
                      fill={entry.metGoal ? '#10B981' : '#F04E23'}
                      fillOpacity={entry.sessions === 0 ? 0.25 : 0.9}
                    />
                  ))}
                </Bar>
              ) : (
                <Area
                  yAxisId="left"
                  type="monotone"
                  dataKey="sessions"
                  name="sessions"
                  stroke="#F04E23"
                  strokeWidth={2.75}
                  fill="url(#albaSessionLineArea)"
                  isAnimationActive={!reducedMotion}
                  animationDuration={680}
                  dot={{ r: 4, fill: '#fff', stroke: '#F04E23', strokeWidth: 2.25 }}
                  activeDot={{ r: 6, fill: '#F04E23', stroke: '#fff', strokeWidth: 2 }}
                />
              )}
              {metrics.hasWeightPoints && chartVariant !== 'bar' && (
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="avgWeightKg"
                  name="avgWeightKg"
                  stroke="#0EA5E9"
                  strokeWidth={2.5}
                  connectNulls
                  isAnimationActive={!reducedMotion}
                  animationDuration={720}
                  dot={{ r: 3.5, fill: '#0EA5E9', strokeWidth: 2, stroke: '#fff' }}
                  activeDot={{ r: 5.5, fill: '#0EA5E9' }}
                />
              )}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* Secondary Details Below Chart */}
      <div className="pt-4 border-t border-[var(--alba-hairline)] space-y-4">
        <div className="grid grid-cols-3 gap-3 sm:gap-5">
          <div className="min-w-0">
            <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>Sesiones</p>
            <p className={`mt-0.5 font-display text-lg font-bold font-mono-num ${ALBA_CLASSES.textPrimary}`}>
              {metrics.totalSessions}
            </p>
          </div>
          <div className="min-w-0">
            <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>Tiempo total</p>
            <p className={`mt-0.5 font-display text-lg font-bold font-mono-num ${ALBA_CLASSES.textPrimary}`}>
              {metrics.totalMinutes} min
            </p>
          </div>
          <div className="min-w-0">
            <p className={`text-xs ${ALBA_CLASSES.textMuted} inline-flex items-center gap-1`}>
              <Scale className="w-3.5 h-3.5 text-sky-500 shrink-0" />
              <span>Peso actual</span>
            </p>
            <p className={`mt-0.5 font-display text-lg font-bold font-mono-num ${ALBA_CLASSES.textPrimary}`}>
              {metrics.latestWeight !== null ? `${metrics.latestWeight.toFixed(1)} kg` : '—'}
            </p>
            <p className={`text-xs font-mono-num ${ALBA_CLASSES.textMuted}`}>
              {metrics.weightDeltaLabel}
            </p>
          </div>
        </div>

        <div className={`flex flex-wrap items-center justify-between gap-2 text-xs ${ALBA_CLASSES.textMuted}`}>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#10B981]" />
              Meta cumplida ({weeklyTargetDays} ses/sem)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#F04E23]" />
              Asistencia semanal
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-[#0EA5E9] rounded-full" />
              Peso corporal (kg)
            </span>
          </div>
          <span>Semanas naturales (Lun–Dom)</span>
        </div>
      </div>
    </Card>
    </motion.div>
  );
};
