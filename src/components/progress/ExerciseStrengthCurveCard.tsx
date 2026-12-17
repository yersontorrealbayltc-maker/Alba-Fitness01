import React, { useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowUpRight, Dumbbell, TrendingUp } from 'lucide-react';
import type { LiftLog, WorkoutRoutine } from '../../types';
import {
  computeFilteredExerciseProgress,
  type ExerciseChartMetric,
  type ExerciseDateRangePreset,
} from '../../utils/progressAnalyticsEngine';
import { isCountableLiftLog, normalizeExerciseKey } from '../../utils/fitnessUtils';

import type { ProgressGlobalPeriod } from './progressTypes';

interface ExerciseStrengthCurveCardProps {
  liftLogs: LiftLog[];
  routines: WorkoutRoutine[];
  latestWeightKg?: number;
  reducedMotion?: boolean;
  globalPeriod?: ProgressGlobalPeriod;
  onGoToTraining?: () => void;
}

function mapGlobalPeriodToRange(period?: ProgressGlobalPeriod): ExerciseDateRangePreset {
  if (period === '7d' || period === '30d') return '4w';
  return '3m';
}

const METRIC_OPTIONS: Array<{ id: ExerciseChartMetric; label: string; unit: string }> = [
  { id: 'estimated1RmKg', label: '1RM estimado', unit: 'kg' },
  { id: 'maxWeightKg', label: 'Carga máx.', unit: 'kg' },
  { id: 'totalVolumeKg', label: 'Volumen', unit: 'kg' },
  { id: 'maxReps', label: 'Reps máx.', unit: 'reps' },
];

const RANGE_OPTIONS: Array<{ id: ExerciseDateRangePreset; label: string }> = [
  { id: '4w', label: '4 sem' },
  { id: '3m', label: '3 meses' },
  { id: '1y', label: '1 año' },
  { id: 'all', label: 'Todo' },
  { id: 'custom', label: 'Personalizado' },
];

export const ExerciseStrengthCurveCard: React.FC<ExerciseStrengthCurveCardProps> = React.memo(
  ({
    liftLogs,
    routines,
    latestWeightKg,
    reducedMotion = false,
    globalPeriod,
    onGoToTraining,
  }) => {
    const exerciseCatalog = useMemo(() => {
      const map = new Map<string, { name: string; count: number; lastDate: string }>();
      for (const log of liftLogs.filter(isCountableLiftLog)) {
        const key = normalizeExerciseKey(log.exerciseName);
        if (!key) continue;
        const prev = map.get(key);
        if (!prev) {
          map.set(key, { name: log.exerciseName.trim(), count: 1, lastDate: log.dateKey });
        } else {
          prev.count += 1;
          if (log.dateKey > prev.lastDate) prev.lastDate = log.dateKey;
        }
      }
      for (const r of routines) {
        for (const ex of r.exercises || []) {
          const key = normalizeExerciseKey(ex.name);
          if (key && !map.has(key)) {
            map.set(key, { name: ex.name.trim(), count: 0, lastDate: '' });
          }
        }
      }
      return Array.from(map.values()).sort(
        (a, b) => b.count - a.count || b.lastDate.localeCompare(a.lastDate) || a.name.localeCompare(b.name)
      );
    }, [liftLogs, routines]);

    const [selectedExercise, setSelectedExercise] = useState<string>(
      () => exerciseCatalog[0]?.name || ''
    );
    const [metric, setMetric] = useState<ExerciseChartMetric>('estimated1RmKg');
    const [rangePreset, setRangePreset] = useState<ExerciseDateRangePreset>(() =>
      mapGlobalPeriodToRange(globalPeriod)
    );
    const [customStartKey, setCustomStartKey] = useState<string>('');
    const [customEndKey, setCustomEndKey] = useState<string>('');

    useEffect(() => {
      if (globalPeriod) {
        setRangePreset(mapGlobalPeriodToRange(globalPeriod));
      }
    }, [globalPeriod]);

    useEffect(() => {
      if (exerciseCatalog.length === 0) return;
      const exists = exerciseCatalog.some(
        (item) => normalizeExerciseKey(item.name) === normalizeExerciseKey(selectedExercise)
      );
      if (!selectedExercise || !exists) {
        setSelectedExercise(exerciseCatalog[0].name);
      }
    }, [exerciseCatalog, selectedExercise]);

    const progress = useMemo(
      () =>
        computeFilteredExerciseProgress({
          exerciseName: selectedExercise,
          liftLogs,
          metric,
          rangePreset,
          customStartKey,
          customEndKey,
          bodyweightKg: latestWeightKg,
        }),
      [selectedExercise, liftLogs, metric, rangePreset, customStartKey, customEndKey, latestWeightKg]
    );

    const activeMetricMeta =
      METRIC_OPTIONS.find((m) => m.id === metric) || METRIC_OPTIONS[0];

    const formatMetricValue = (val: number) => {
      if (metric === 'totalVolumeKg') return `${Math.round(val).toLocaleString('es-ES')} kg`;
      if (metric === 'maxReps') return `${Math.round(val)} reps`;
      return `${val.toFixed(1)} kg`;
    };

    const hasChartPoints = progress.points.length > 0;
    const deltaSign =
      progress.deltaPct !== null && progress.deltaPct > 0 ? '+' : '';

    return (
      <section
        data-chart-type="line-area-curve"
        aria-labelledby="progress-1rm-curve-heading"
        className="bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-lg)] p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#F04E23]">
              <TrendingUp className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Curva temporal · 1RM automático (Epley)</span>
            </div>
            <h2
              id="progress-1rm-curve-heading"
              className="font-display text-lg sm:text-xl font-bold text-[var(--alba-ink)]"
            >
              Progreso por ejercicio y 1RM estimado
            </h2>
            <p className="text-xs text-[var(--alba-ink-muted)]">
              Calculado automáticamente a partir de tus series efectivas registradas (fórmula Epley: peso × (1 + reps / 30)).
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <label className="sr-only" htmlFor="progress-exercise-select">
              Seleccionar ejercicio
            </label>
            <select
              id="progress-exercise-select"
              aria-label="Seleccionar ejercicio para ver curva de 1RM"
              value={selectedExercise}
              onChange={(e) => setSelectedExercise(e.target.value)}
              disabled={exerciseCatalog.length === 0}
              className="min-h-[44px] rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] dark:bg-[#0A0C0F] px-3 py-2 text-xs font-semibold text-[var(--alba-ink)] min-w-[200px]"
            >
              {exerciseCatalog.length === 0 ? (
                <option value="">Sin ejercicios registrados</option>
              ) : (
                exerciseCatalog.map((item) => (
                  <option key={item.name} value={item.name}>
                    {item.name} ({item.count} {item.count === 1 ? 'sesión' : 'sesiones'})
                  </option>
                ))
              )}
            </select>
          </div>
        </div>

        {/* Metric & Date Range Filter Controls */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-1">
          <div
            role="group"
            aria-label="Métrica de la gráfica de ejercicio"
            className="flex flex-wrap items-center gap-1.5"
          >
            {METRIC_OPTIONS.map((opt) => {
              const active = metric === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setMetric(opt.id)}
                  aria-pressed={active}
                  className={`min-h-[44px] px-3.5 rounded-[var(--alba-radius-sm)] text-xs font-semibold border transition-colors ${
                    active
                      ? 'bg-[#F04E23] text-white border-[#F04E23]'
                      : 'bg-[var(--alba-surface-subtle)] dark:bg-[#0A0C0F] text-[var(--alba-ink-secondary)] border-[var(--alba-hairline)] hover:border-[var(--alba-hairline-strong)]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div
            role="group"
            aria-label="Rango de fechas"
            className="flex flex-wrap items-center gap-1.5"
          >
            {RANGE_OPTIONS.map((opt) => {
              const active = rangePreset === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setRangePreset(opt.id)}
                  aria-pressed={active}
                  className={`min-h-[44px] px-3 rounded-[var(--alba-radius-sm)] text-xs font-semibold border transition-colors ${
                    active
                      ? 'bg-[var(--alba-ink)] text-[var(--alba-surface)] border-[var(--alba-ink)]'
                      : 'bg-[var(--alba-surface-subtle)] dark:bg-[#0A0C0F] text-[var(--alba-ink-muted)] border-[var(--alba-hairline)] hover:text-[var(--alba-ink)]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {rangePreset === 'custom' && (
          <div className="flex flex-wrap items-center gap-3 rounded-[var(--alba-radius-md)] bg-[var(--alba-surface-subtle)] dark:bg-[#0A0C0F] border border-[var(--alba-hairline)] p-3 text-xs">
            <label className="flex items-center gap-2">
              <span className="text-[var(--alba-ink-muted)] font-medium">Desde</span>
              <input
                type="date"
                aria-label="Fecha inicial personalizada"
                value={customStartKey}
                onChange={(e) => setCustomStartKey(e.target.value)}
                className="min-h-[44px] rounded-lg border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-2.5 text-xs font-mono-num text-[var(--alba-ink)]"
              />
            </label>
            <label className="flex items-center gap-2">
              <span className="text-[var(--alba-ink-muted)] font-medium">Hasta</span>
              <input
                type="date"
                aria-label="Fecha final personalizada"
                value={customEndKey}
                onChange={(e) => setCustomEndKey(e.target.value)}
                className="min-h-[44px] rounded-lg border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-2.5 text-xs font-mono-num text-[var(--alba-ink)]"
              />
            </label>
          </div>
        )}

        {/* Headline KPI Summary Row (No fake zeros) */}
        {hasChartPoints ? (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="rounded-[var(--alba-radius-md)] bg-[var(--alba-surface-subtle)] dark:bg-[#0A0C0F] border border-[var(--alba-hairline)] p-3.5">
                <p className="text-xs text-[var(--alba-ink-muted)]">Último ({activeMetricMeta.label})</p>
                <p className="mt-1 font-display text-xl font-extrabold font-mono-num text-[var(--alba-ink)]">
                  {progress.endPoint ? formatMetricValue(progress.endPoint.value) : '—'}
                </p>
                <p className="mt-0.5 text-xs text-[var(--alba-ink-muted)] font-mono-num">
                  {progress.endPoint?.bestSetLabel || '—'}
                </p>
              </div>

              <div className="rounded-[var(--alba-radius-md)] bg-[var(--alba-surface-subtle)] dark:bg-[#0A0C0F] border border-[var(--alba-hairline)] p-3.5">
                <p className="text-xs text-[var(--alba-ink-muted)]">Inicio → Actual</p>
                <p className="mt-1 text-sm font-bold font-mono-num text-[var(--alba-ink)]">
                  {progress.startPoint ? formatMetricValue(progress.startPoint.value) : '—'} →{' '}
                  {progress.endPoint ? formatMetricValue(progress.endPoint.value) : '—'}
                </p>
                <p className="mt-0.5 text-xs text-[var(--alba-ink-muted)]">
                  {progress.points.length} {progress.points.length === 1 ? 'registro' : 'registros'} en el periodo
                </p>
              </div>

              <div className="rounded-[var(--alba-radius-md)] bg-[var(--alba-surface-subtle)] dark:bg-[#0A0C0F] border border-[var(--alba-hairline)] p-3.5">
                <p className="text-xs text-[var(--alba-ink-muted)]">Cambio en el rango</p>
                <p
                  className={`mt-1 font-display text-xl font-extrabold font-mono-num ${
                    progress.deltaPct === null
                      ? 'text-[var(--alba-ink-muted)]'
                      : progress.deltaPct > 0
                      ? 'text-emerald-500'
                      : progress.deltaPct < 0
                      ? 'text-amber-500'
                      : 'text-[var(--alba-ink)]'
                  }`}
                >
                  {progress.deltaPct !== null ? `${deltaSign}${progress.deltaPct}%` : '1 registro'}
                </p>
                <p className="mt-0.5 text-xs text-[var(--alba-ink-muted)] font-mono-num">
                  {progress.deltaAbsolute !== null
                    ? `${progress.deltaAbsolute > 0 ? '+' : ''}${progress.deltaAbsolute} ${activeMetricMeta.unit}`
                    : 'Añade otra sesión para comparar'}
                </p>
              </div>

              <div className="rounded-[var(--alba-radius-md)] bg-[var(--alba-surface-subtle)] dark:bg-[#0A0C0F] border border-[var(--alba-hairline)] p-3.5">
                <p className="text-xs text-[var(--alba-ink-muted)]">Mejor 1RM del rango</p>
                <p className="mt-1 font-display text-xl font-extrabold font-mono-num text-[#F04E23]">
                  {progress.bestEstimated1RmKg > 0 ? `${progress.bestEstimated1RmKg.toFixed(1)} kg` : 'Sin carga'}
                </p>
                <p className="mt-0.5 text-xs text-[var(--alba-ink-muted)]">
                  {progress.bestDateKey || '—'}
                </p>
              </div>
            </div>

            {/* Smooth Area/Line Curve */}
            <div className="h-[250px] w-full pt-2">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={progress.points}
                  margin={{ top: 10, right: 12, left: 0, bottom: 4 }}
                >
                  <defs>
                    <linearGradient id="albaExerciseCurveFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#F04E23" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#F04E23" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="rgba(148,163,184,0.18)"
                  />
                  <XAxis
                    dataKey="shortLabel"
                    tick={{ fontSize: 12, fill: '#8E95A2' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 12, fill: '#8E95A2' }}
                    axisLine={false}
                    tickLine={false}
                    width={46}
                    domain={['auto', 'auto']}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#13161B',
                      borderColor: 'rgba(255,255,255,0.12)',
                      borderRadius: '12px',
                      fontSize: '12px',
                      color: '#F4F6F9',
                    }}
                    formatter={(val) => [
                      formatMetricValue(Number(val ?? 0)),
                      activeMetricMeta.label,
                    ]}
                    labelFormatter={(_, payload) => {
                      const pt = payload?.[0]?.payload as { fullDate?: string; bestSetLabel?: string } | undefined;
                      return pt ? `${pt.fullDate} · Mejor serie: ${pt.bestSetLabel}` : '';
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="value"
                    stroke="#F04E23"
                    strokeWidth={2.5}
                    fill="url(#albaExerciseCurveFill)"
                    dot={{ r: 4, fill: '#F04E23', strokeWidth: 2, stroke: '#13161B' }}
                    activeDot={{ r: 6, fill: '#F04E23', stroke: '#FFFFFF', strokeWidth: 2 }}
                    isAnimationActive={!reducedMotion}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </>
        ) : (
          <div className="rounded-[var(--alba-radius-md)] border border-dashed border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] dark:bg-[#0A0C0F] p-6 text-center space-y-3">
            <Dumbbell className="w-7 h-7 mx-auto text-[var(--alba-ink-muted)]" aria-hidden="true" />
            <div className="space-y-1">
              <p className="text-sm font-semibold text-[var(--alba-ink)]">
                {exerciseCatalog.length === 0
                  ? 'Aún no hay cargas registradas para calcular tu 1RM estimado'
                  : `Sin registros de "${selectedExercise}" en el periodo seleccionado`}
              </p>
              <p className="text-xs text-[var(--alba-ink-muted)] max-w-md mx-auto">
                Registra peso y repeticiones en tus sesiones de Entrenamiento o amplía el rango de fechas a "Todo" para ver tu curva real sin estimaciones inventadas.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {rangePreset !== 'all' && exerciseCatalog.length > 0 && (
                <button
                  type="button"
                  onClick={() => setRangePreset('all')}
                  className="min-h-[44px] px-4 rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] text-xs font-semibold text-[var(--alba-ink)]"
                >
                  Ver historial completo
                </button>
              )}
              {onGoToTraining && (
                <button
                  type="button"
                  onClick={onGoToTraining}
                  className="min-h-[44px] px-4 rounded-[var(--alba-radius-sm)] bg-[#F04E23] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <span>Registrar entrenamiento</span>
                  <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        )}
      </section>
    );
  }
);
