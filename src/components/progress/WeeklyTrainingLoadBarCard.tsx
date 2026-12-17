import React, { useMemo } from 'react';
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
import { BarChart3, Info } from 'lucide-react';
import type { AttendanceLog, LiftLog } from '../../types';
import { computeWeeklyTrainingLoad } from '../../utils/progressAnalyticsEngine';

import type { ProgressGlobalPeriod } from './progressTypes';

interface WeeklyTrainingLoadBarCardProps {
  attendanceLogs: AttendanceLog[];
  liftLogs: LiftLog[];
  reducedMotion?: boolean;
  globalPeriod?: ProgressGlobalPeriod;
}

const STATUS_COLOR: Record<'sin_datos' | 'ligera' | 'optima' | 'alta', string> = {
  sin_datos: '#52525B',
  ligera: '#38BDF8',
  optima: '#10B981',
  alta: '#F04E23',
};

const STATUS_LABEL: Record<'sin_datos' | 'ligera' | 'optima' | 'alta', string> = {
  sin_datos: 'Sin carga calificada',
  ligera: 'Carga ligera',
  optima: 'Carga óptima',
  alta: 'Carga elevada',
};

export const WeeklyTrainingLoadBarCard: React.FC<WeeklyTrainingLoadBarCardProps> = React.memo(
  ({ attendanceLogs, liftLogs, reducedMotion = false, globalPeriod }) => {
    const weeksCount = globalPeriod === '7d' ? 4 : globalPeriod === '90d' ? 12 : 6;
    const load = useMemo(
      () => computeWeeklyTrainingLoad(attendanceLogs, liftLogs, weeksCount),
      [attendanceLogs, liftLogs, weeksCount]
    );

    const deltaSign =
      load.deltaVsAveragePct !== null && load.deltaVsAveragePct > 0 ? '+' : '';

    return (
      <section
        data-chart-type="bar-with-average"
        aria-labelledby="progress-weekly-load-heading"
        className="bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-lg)] p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#F04E23]">
              <BarChart3 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Gráfica de barras · Carga semanal interna (RPE × min)</span>
            </div>
            <h2
              id="progress-weekly-load-heading"
              className="font-display text-lg sm:text-xl font-bold text-[var(--alba-ink)]"
            >
              Carga de entrenamiento semanal vs. promedio
            </h2>
            <p className="text-xs text-[var(--alba-ink-muted)]">
              Combina la duración de cada sesión con su RPE real registrado o tu sensación post-entreno (últimas {weeksCount} semanas).
            </p>
          </div>

          <div className="text-left sm:text-right shrink-0">
            <p className="text-xs text-[var(--alba-ink-muted)]">Esta semana</p>
            <p className="font-display text-2xl font-extrabold font-mono-num text-[var(--alba-ink)]">
              {load.currentWeekLoad > 0 ? `${load.currentWeekLoad.toLocaleString('es-ES')} UA` : '—'}
            </p>
            <p
              className="text-xs font-semibold font-mono-num"
              style={{ color: STATUS_COLOR[load.currentStatus] }}
            >
              {STATUS_LABEL[load.currentStatus]}
              {load.deltaVsAveragePct !== null ? ` (${deltaSign}${load.deltaVsAveragePct}% vs media)` : ''}
            </p>
          </div>
        </div>

        {load.hasData ? (
          <>
            <div className="h-[225px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={load.buckets}
                  margin={{ top: 12, right: 12, left: -8, bottom: 2 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="rgba(148,163,184,0.18)"
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 12, fill: '#8E95A2' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 12, fill: '#8E95A2' }}
                    axisLine={false}
                    tickLine={false}
                    allowDecimals={false}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(255,255,255,0.04)' }}
                    contentStyle={{
                      backgroundColor: '#13161B',
                      borderColor: 'rgba(255,255,255,0.12)',
                      borderRadius: '12px',
                      fontSize: '12px',
                      color: '#F4F6F9',
                    }}
                    formatter={(value) => [
                      `${Number(value ?? 0).toLocaleString('es-ES')} UA`,
                      'Carga semanal',
                    ]}
                    labelFormatter={(_, payload) => {
                      const b = payload?.[0]?.payload as {
                        rangeLabel?: string;
                        sessionsCount?: number;
                        avgRpe?: number | null;
                      } | undefined;
                      if (!b) return '';
                      return `${b.rangeLabel} · ${b.sessionsCount} ses.${b.avgRpe ? ` · RPE ${b.avgRpe}` : ''}`;
                    }}
                  />
                  {load.averageLoad > 0 && (
                    <ReferenceLine
                      y={load.averageLoad}
                      stroke="#EAB308"
                      strokeDasharray="4 4"
                      strokeWidth={1.5}
                    />
                  )}
                  <Bar
                    dataKey="loadUnits"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={42}
                    isAnimationActive={!reducedMotion}
                  >
                    {load.buckets.map((bucket) => (
                      <Cell key={bucket.weekStartKey} fill={STATUS_COLOR[bucket.status]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--alba-hairline)] text-xs">
              <div className="flex flex-wrap items-center gap-4 text-[var(--alba-ink-muted)] font-mono-num">
                <span>Promedio reciente: {load.averageLoad.toLocaleString('es-ES')} UA</span>
                {load.unratedSessionsCount > 0 && (
                  <span>
                    {load.unratedSessionsCount} {load.unratedSessionsCount === 1 ? 'sesión' : 'sesiones'} sin RPE (no estimadas)
                  </span>
                )}
              </div>
              <p className="text-[var(--alba-ink-secondary)]">{load.guidanceText}</p>
            </div>
          </>
        ) : (
          <div className="rounded-[var(--alba-radius-md)] border border-dashed border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] dark:bg-[#0A0C0F] p-5 flex items-start gap-3 text-xs">
            <Info className="w-4 h-4 text-[var(--alba-ink-muted)] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1">
              <p className="text-sm font-semibold text-[var(--alba-ink)]">
                Sin sesiones con RPE o sensación registradas en las últimas 6 semanas
              </p>
              <p className="text-[var(--alba-ink-muted)]">{load.guidanceText}</p>
            </div>
          </div>
        )}
      </section>
    );
  }
);
