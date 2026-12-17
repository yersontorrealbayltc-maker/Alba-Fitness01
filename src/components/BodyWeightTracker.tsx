import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { Scale, Target, Trash2, TrendingDown, TrendingUp } from 'lucide-react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ALBA_CLASSES } from '../design/tokens';
import { useReducedMotionPreference } from '../hooks/useReducedMotionPreference';
import { Button, Card, ListItem } from './ui';
import {
  AppLanguageCode,
  AttendanceLog,
  NutritionLog,
  SCHEMA_BOUNDS,
  UserProfile,
  WeightLog,
  WeightUnit,
} from '../types';
import {
  formatReadableDateEs,
  getTodayKey,
} from '../utils/fitnessUtils';
import {
  convertDisplayToKg,
  convertKgToDisplay,
  formatWeightUnit,
  tAlba,
} from '../utils/i18n';
import { computeSmoothedWeightAndGoal } from '../utils/progressAnalyticsEngine';

interface BodyWeightTrackerProps {
  weights: WeightLog[];
  weightUnit?: WeightUnit;
  language?: AppLanguageCode;
  targetWeightKg?: number;
  profile?: UserProfile;
  nutritionLogs?: NutritionLog[];
  attendanceLogs?: AttendanceLog[];
  onSaveTargetWeight?: (targetWeightKg: number) => Promise<unknown> | void;
  onSaveWeight: (dateKey: string, weightKg: number, notes?: string) => Promise<void>;
  onDeleteWeight: (dateKey: string) => Promise<void>;
}

interface ChartPoint {
  dateKey: string;
  shortLabel: string;
  fullDate: string;
  weightKg: number;
  smoothedKg: number;
  weightDisplay: number;
  smoothedDisplay: number;
  notes?: string;
}

export const BodyWeightTracker: React.FC<BodyWeightTrackerProps> = ({
  weights,
  weightUnit = 'kg',
  language = 'es',
  targetWeightKg,
  profile,
  nutritionLogs,
  attendanceLogs,
  onSaveTargetWeight,
  onSaveWeight,
  onDeleteWeight,
}) => {
  const reducedMotion = useReducedMotionPreference();
  const sortedWeights = useMemo(
    () => [...weights].sort((a, b) => a.dateKey.localeCompare(b.dateKey)),
    [weights]
  );

  const todayKey = getTodayKey();
  const latest = sortedWeights.length > 0 ? sortedWeights[sortedWeights.length - 1] : null;
  const previous = sortedWeights.length > 1 ? sortedWeights[sortedWeights.length - 2] : null;
  const first = sortedWeights.length > 1 ? sortedWeights[0] : null;

  const [dateKey, setDateKey] = useState(todayKey);
  const [weightInput, setWeightInput] = useState<string>(
    latest ? String(convertKgToDisplay(latest.weightKg, weightUnit)) : String(convertKgToDisplay(70, weightUnit))
  );
  const [weightTouched, setWeightTouched] = useState(false);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [goalInput, setGoalInput] = useState<string>(
    targetWeightKg && targetWeightKg >= 25
      ? String(convertKgToDisplay(targetWeightKg, weightUnit))
      : ''
  );
  const [goalBusy, setGoalBusy] = useState(false);
  const [goalMsg, setGoalMsg] = useState('');

  useEffect(() => {
    if (!weightTouched) {
      const baseKg = latest ? latest.weightKg : 70;
      setWeightInput(String(convertKgToDisplay(baseKg, weightUnit)));
    }
  }, [latest, weightTouched, weightUnit]);

  useEffect(() => {
    if (targetWeightKg && targetWeightKg >= 25) {
      setGoalInput(String(convertKgToDisplay(targetWeightKg, weightUnit)));
    } else {
      setGoalInput('');
    }
  }, [targetWeightKg, weightUnit]);

  const projection = useMemo(
    () =>
      computeSmoothedWeightAndGoal({
        weights: sortedWeights,
        targetWeightKg: targetWeightKg && targetWeightKg >= 25 ? targetWeightKg : undefined,
        profile,
        nutritionLogs,
        attendanceLogs,
      }),
    [sortedWeights, targetWeightKg, profile, nutritionLogs, attendanceLogs]
  );

  const chartData: ChartPoint[] = useMemo(() => {
    return projection.points.slice(-20).map((p) => ({
      dateKey: p.dateKey,
      shortLabel: p.shortLabel,
      fullDate: p.fullDate,
      weightKg: p.rawWeightKg,
      smoothedKg: p.smoothedWeightKg,
      weightDisplay: convertKgToDisplay(p.rawWeightKg, weightUnit),
      smoothedDisplay: convertKgToDisplay(p.smoothedWeightKg, weightUnit),
      notes: p.notes,
    }));
  }, [projection.points, weightUnit]);

  const targetDisplay =
    projection.targetWeightKg !== null
      ? convertKgToDisplay(projection.targetWeightKg, weightUnit)
      : null;

  const weeklyDelta =
    latest && previous
      ? Number((latest.weightKg - previous.weightKg).toFixed(1))
      : null;

  const totalDelta =
    latest && first
      ? Number((latest.weightKg - first.weightKg).toFixed(1))
      : null;

  const minDisplay = convertKgToDisplay(SCHEMA_BOUNDS.MIN_WEIGHT_KG, weightUnit);
  const maxDisplay = convertKgToDisplay(SCHEMA_BOUNDS.MAX_WEIGHT_KG, weightUnit);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const numericDisplay = Number(weightInput);
    const numericWeightKg = convertDisplayToKg(numericDisplay, weightUnit);
    if (
      !Number.isFinite(numericDisplay) ||
      numericWeightKg < SCHEMA_BOUNDS.MIN_WEIGHT_KG ||
      numericWeightKg > SCHEMA_BOUNDS.MAX_WEIGHT_KG
    ) {
      setErrorMsg(
        `Ingresa un peso válido entre ${minDisplay} y ${maxDisplay} ${weightUnit}.`
      );
      return;
    }
    setSaving(true);
    try {
      await onSaveWeight(dateKey || todayKey, Number(numericWeightKg.toFixed(1)), notes);
      setNotes('');
      setWeightTouched(false);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo guardar tu registro de peso.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSaveGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveTargetWeight || goalBusy) return;
    setGoalMsg('');
    const trimmed = goalInput.trim();
    if (!trimmed) {
      setGoalBusy(true);
      try {
        await onSaveTargetWeight(0);
        setGoalMsg('Meta de peso eliminada.');
      } finally {
        setGoalBusy(false);
      }
      return;
    }
    const numericDisplay = Number(trimmed);
    const kg = convertDisplayToKg(numericDisplay, weightUnit);
    if (!Number.isFinite(numericDisplay) || kg < 25 || kg > 300) {
      setGoalMsg(`Define un peso objetivo entre ${minDisplay} y ${maxDisplay} ${weightUnit}.`);
      return;
    }
    setGoalBusy(true);
    try {
      await onSaveTargetWeight(Number(kg.toFixed(1)));
      setGoalMsg(`Meta guardada: ${formatWeightUnit(kg, weightUnit)}.`);
    } catch {
      setGoalMsg('No pudimos guardar tu peso objetivo.');
    } finally {
      setGoalBusy(false);
    }
  };

  const handleDeleteEntry = async (entryDateKey: string) => {
    setErrorMsg('');
    try {
      await onDeleteWeight(entryDateKey);
    } catch {
      setErrorMsg('No se pudo eliminar el registro de peso.');
    }
  };

  const selectEntryForEdit = (entry: WeightLog) => {
    setErrorMsg('');
    setDateKey(entry.dateKey);
    setWeightInput(String(convertKgToDisplay(entry.weightKg, weightUnit)));
    setWeightTouched(true);
    setNotes(entry.notes || '');
  };

  const formatDelta = (deltaKg: number | null) => {
    if (deltaKg === null) return 'Sin comparativa';
    const converted = convertKgToDisplay(Math.abs(deltaKg), weightUnit);
    if (deltaKg === 0 || converted === 0) return `0.0 ${weightUnit}`;
    return `${deltaKg > 0 ? '+' : '-'}${converted.toFixed(1)} ${weightUnit}`;
  };

  const canScrollReveal = !reducedMotion && typeof IntersectionObserver !== 'undefined';

  return (
    <motion.div
      data-chart-type="smoothed-line-and-goal"
      initial={canScrollReveal ? { opacity: 0, y: 12 } : false}
      whileInView={canScrollReveal ? { opacity: 1, y: 0 } : undefined}
      viewport={canScrollReveal ? { once: true, amount: 0.12 } : undefined}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
    >
    <Card padding="lg" className="space-y-6">
      {/* Primary Big Datum Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <p className={`text-xs font-semibold ${ALBA_CLASSES.textMuted} inline-flex items-center gap-1.5`}>
            <Scale className="w-4 h-4 text-[#F04E23] shrink-0" />
            <span>Curva de tendencia suavizada (EWMA) + Meta de peso</span>
          </p>
          <p className={`font-display text-lg font-extrabold tracking-tight ${ALBA_CLASSES.textPrimary}`}>
            {tAlba(language, 'tracker.weightTitle')}
          </p>
          <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>
            {latest
              ? `Último registro: ${formatReadableDateEs(latest.dateKey)}${
                  projection.latestSmoothedKg !== null
                    ? ` · Tendencia suavizada: ${formatWeightUnit(projection.latestSmoothedKg, weightUnit)}`
                    : ''
                }`
              : `Evolución real y suavizada de tu peso corporal (${weightUnit})`}
          </p>
        </div>

        <div className="text-right shrink-0">
          <p className={`font-display font-mono-num text-3xl sm:text-4xl font-extrabold tracking-tight leading-none ${ALBA_CLASSES.textPrimary}`}>
            {latest ? formatWeightUnit(latest.weightKg, weightUnit) : '--'}
          </p>
          {weeklyDelta !== null && (
            <p className="mt-1 font-mono-num text-xs font-bold text-[#F04E23]">
              {formatDelta(weeklyDelta)}
            </p>
          )}
        </div>
      </div>

      {/* Composed Chart: Raw Weight Points + Smooth EWMA Trend Line + Target Reference Line */}
      {chartData.length === 0 ? (
        <div className="h-56 rounded-[var(--alba-radius-md)] border border-dashed border-[var(--alba-hairline-strong)] flex flex-col items-center justify-center p-6 text-center">
          <Scale className="w-8 h-8 text-[var(--alba-ink-muted)] opacity-50" />
          <p className={`mt-2 text-sm font-semibold ${ALBA_CLASSES.textPrimary}`}>
            Aún no hay registros de peso
          </p>
          <p className={`mt-1 text-xs ${ALBA_CLASSES.textMuted}`}>
            Guarda tu primer pesaje para ver la curva suavizada y estimar tu fecha objetivo.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--alba-ink-muted)]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-[#F04E23]" aria-hidden="true" />
              Tendencia suavizada (EWMA)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-zinc-400/70" aria-hidden="true" />
              Pesaje diario
            </span>
            {targetDisplay !== null && (
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 border-t border-dashed border-emerald-500" aria-hidden="true" />
                Meta ({formatWeightUnit(projection.targetWeightKg!, weightUnit)})
              </span>
            )}
          </div>

          <div className="w-full h-60">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={chartData}
                margin={{ top: 12, right: 14, left: -16, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="albaWeightAreaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#F04E23" stopOpacity={0.22} />
                    <stop offset="100%" stopColor="#F04E23" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="#71717a"
                  strokeOpacity={0.18}
                />
                <XAxis
                  dataKey="shortLabel"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#71717a', fontSize: 12, fontWeight: 500 }}
                  dy={6}
                />
                <YAxis
                  domain={['dataMin - 2', 'dataMax + 2']}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#71717a', fontSize: 12 }}
                  tickFormatter={(val: number) => `${val}`}
                />
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload || !payload.length) return null;
                    const pt = payload[0].payload as ChartPoint;
                    return (
                      <div className="rounded-xl bg-[var(--alba-surface)] text-[var(--alba-ink)] px-3.5 py-2.5 shadow-lg border border-[var(--alba-hairline-strong)] text-xs space-y-1">
                        <p className="font-semibold text-[var(--alba-ink-secondary)]">{pt.fullDate}</p>
                        <p className="font-mono-num text-sm font-bold text-[var(--alba-ink)]">
                          Pesaje: {formatWeightUnit(pt.weightKg, weightUnit)}
                        </p>
                        <p className="font-mono-num text-xs font-semibold text-[#F04E23]">
                          Suavizado: {formatWeightUnit(pt.smoothedKg, weightUnit)}
                        </p>
                        {pt.notes && <p className="text-[var(--alba-ink-muted)]">{pt.notes}</p>}
                      </div>
                    );
                  }}
                />
                {targetDisplay !== null && (
                  <ReferenceLine
                    y={targetDisplay}
                    stroke="#10B981"
                    strokeDasharray="5 4"
                    strokeWidth={1.5}
                  />
                )}
                <Area
                  type="monotone"
                  dataKey="smoothedDisplay"
                  stroke="#F04E23"
                  strokeWidth={3}
                  fill="url(#albaWeightAreaGrad)"
                  isAnimationActive={!reducedMotion}
                  dot={false}
                  activeDot={{ r: 5.5, fill: '#F04E23', stroke: '#ffffff', strokeWidth: 2 }}
                />
                <Line
                  type="monotone"
                  dataKey="weightDisplay"
                  stroke="rgba(161,161,170,0.45)"
                  strokeWidth={1.25}
                  strokeDasharray="2 3"
                  isAnimationActive={!reducedMotion}
                  dot={{ r: 3.5, fill: '#A1A1AA', strokeWidth: 1.5, stroke: '#13161B' }}
                  activeDot={{ r: 5, fill: '#ffffff', stroke: '#F04E23', strokeWidth: 2 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Weight Goal & Estimated Target Date Indicator */}
      <div className="rounded-[var(--alba-radius-md)] bg-[var(--alba-surface-subtle)] dark:bg-[#0A0C0F] border border-[var(--alba-hairline)] p-4 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-[#F04E23] inline-flex items-center gap-1.5">
              <Target className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Meta de peso y fecha estimada</span>
            </p>
            <p className="text-xs text-[var(--alba-ink-secondary)]">
              {projection.statusMessage}
            </p>
            {projection.adaptiveTdeeKcal !== null && (
              <p className="text-xs font-mono-num text-[var(--alba-ink-muted)]">
                TDEE adaptativo estimado: {projection.adaptiveTdeeKcal} kcal/día
                {projection.recommendedKcal ? ` · Objetivo sugerido: ${projection.recommendedKcal} kcal` : ''}
              </p>
            )}
          </div>

          {onSaveTargetWeight && (
            <form onSubmit={handleSaveGoal} className="flex items-center gap-2 shrink-0">
              <label className="sr-only" htmlFor="target-weight-input">
                Peso objetivo ({weightUnit})
              </label>
              <input
                id="target-weight-input"
                type="number"
                step="0.1"
                min={minDisplay}
                max={maxDisplay}
                placeholder={`Meta (${weightUnit})`}
                value={goalInput}
                onChange={(e) => setGoalInput(e.target.value)}
                className="w-28 min-h-[44px] rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-2.5 text-xs font-mono-num text-[var(--alba-ink)]"
              />
              <button
                type="submit"
                disabled={goalBusy}
                className="min-h-[44px] px-3.5 rounded-[var(--alba-radius-sm)] bg-[#F04E23] text-white text-xs font-bold shrink-0 disabled:opacity-50"
              >
                {goalBusy ? '...' : 'Guardar meta'}
              </button>
            </form>
          )}
        </div>

        {projection.targetWeightKg !== null && (
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono-num">
              <span className="text-[var(--alba-ink-muted)]">
                Tendencia: {projection.latestSmoothedKg !== null ? formatWeightUnit(projection.latestSmoothedKg, weightUnit) : '—'} → Meta:{' '}
                {formatWeightUnit(projection.targetWeightKg, weightUnit)}
              </span>
              <span className="font-bold text-[var(--alba-ink)]">
                {projection.progressPct !== null ? `${projection.progressPct}%` : '—'}
                {projection.estimatedDateKey ? ` · Est. ${formatReadableDateEs(projection.estimatedDateKey)}` : ''}
              </span>
            </div>
            <div className="h-2 rounded-full bg-[var(--alba-ring-track)] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#F04E23] transition-all duration-300"
                style={{ width: `${projection.progressPct ?? 0}%` }}
              />
            </div>
          </div>
        )}

        {goalMsg && (
          <p role="status" className="text-xs font-medium text-emerald-500">
            {goalMsg}
          </p>
        )}
      </div>

      {/* Secondary Deltas Below Chart */}
      <div className="grid grid-cols-3 gap-4 pt-4 border-t border-[var(--alba-hairline)]">
        <div className="min-w-0">
          <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>
            {tAlba(language, 'tracker.lastChange')}
          </p>
          <p className={`mt-0.5 font-display text-lg font-bold font-mono-num ${ALBA_CLASSES.textPrimary} inline-flex items-center gap-1`}>
            {weeklyDelta !== null && weeklyDelta < 0 ? (
              <TrendingDown className="w-4 h-4 text-emerald-500 shrink-0" />
            ) : weeklyDelta !== null && weeklyDelta > 0 ? (
              <TrendingUp className="w-4 h-4 text-[#F04E23] shrink-0" />
            ) : null}
            <span>{formatDelta(weeklyDelta)}</span>
          </p>
        </div>
        <div className="min-w-0">
          <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>
            Ritmo semanal (suav.)
          </p>
          <p className={`mt-0.5 font-display text-lg font-bold font-mono-num ${ALBA_CLASSES.textPrimary}`}>
            {projection.weeklyRateKg !== null
              ? `${formatDelta(projection.weeklyRateKg)}/sem`
              : 'Sin tendencia'}
          </p>
        </div>
        <div className="min-w-0">
          <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>
            {tAlba(language, 'tracker.totalChange')}
          </p>
          <p className={`mt-0.5 font-display text-lg font-bold font-mono-num ${ALBA_CLASSES.textPrimary}`}>
            {formatDelta(totalDelta)}
          </p>
        </div>
      </div>

      {/* Form & Recent History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start pt-4 border-t border-[var(--alba-hairline)]">
        <form onSubmit={handleSubmit} className="lg:col-span-5 space-y-3.5">
          <p className={`text-sm font-bold ${ALBA_CLASSES.textPrimary}`}>
            Nuevo pesaje
          </p>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={`block text-xs font-semibold ${ALBA_CLASSES.textMuted} mb-1.5`}>
                Peso ({weightUnit})
              </label>
              <input
                type="number"
                step="0.1"
                required
                min={minDisplay}
                max={maxDisplay}
                value={weightInput}
                onChange={(e) => {
                  setWeightTouched(true);
                  setWeightInput(e.target.value);
                }}
                className="w-full min-h-[48px] rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-sm font-mono-num text-[var(--alba-ink)]"
              />
            </div>

            <div>
              <label className={`block text-xs font-semibold ${ALBA_CLASSES.textMuted} mb-1.5`}>
                Fecha
              </label>
              <input
                type="date"
                required
                max={todayKey}
                value={dateKey}
                onChange={(e) => setDateKey(e.target.value)}
                className="w-full min-h-[48px] rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-2.5 text-xs font-mono-num text-[var(--alba-ink)]"
              />
            </div>
          </div>

          <div>
            <label className={`block text-xs font-semibold ${ALBA_CLASSES.textMuted} mb-1.5`}>
              Nota opcional
            </label>
            <input
              type="text"
              maxLength={SCHEMA_BOUNDS.MAX_WEIGHT_NOTES}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ej. En ayunas, lunes"
              className="w-full min-h-[48px] rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-sm text-[var(--alba-ink)]"
            />
          </div>

          <Button type="submit" fullWidth disabled={saving}>
            {saving ? tAlba(language, 'nav.saving') : 'Guardar peso'}
          </Button>

          {errorMsg && (
            <p className="text-xs font-semibold text-red-600 dark:text-red-400">
              {errorMsg}
            </p>
          )}
        </form>

        {sortedWeights.length > 0 && (
          <div className="lg:col-span-7 space-y-2">
            <p className={`text-sm font-bold ${ALBA_CLASSES.textPrimary}`}>
              Registros recientes
            </p>
            <Card tone="subtle" padding="none" className="overflow-hidden divide-y divide-[var(--alba-hairline)]">
              {sortedWeights
                .slice()
                .reverse()
                .slice(0, 4)
                .map((entry) => (
                  <div key={entry.dateKey} className="flex items-center min-w-0">
                    <div className="flex-1 min-w-0">
                      <ListItem
                        title={formatReadableDateEs(entry.dateKey)}
                        subtitle={entry.notes || 'Toca para editar este pesaje'}
                        onClick={() => selectEntryForEdit(entry)}
                        trailing={
                          <span className={`font-mono-num text-sm font-bold ${ALBA_CLASSES.textPrimary}`}>
                            {formatWeightUnit(entry.weightKg, weightUnit)}
                          </span>
                        }
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeleteEntry(entry.dateKey)}
                      aria-label={`Eliminar registro del ${entry.dateKey}`}
                      className="min-h-[48px] min-w-[48px] mr-2 rounded-[var(--alba-radius-sm)] flex items-center justify-center text-[var(--alba-ink-muted)] hover:text-red-500 hover:bg-[var(--alba-surface)] transition-colors shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
            </Card>
          </div>
        )}
      </div>
    </Card>
    </motion.div>
  );
};
