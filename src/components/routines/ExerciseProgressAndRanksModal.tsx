import React, { useEffect, useId, useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Award,
  BarChart3,
  HelpCircle,
  Medal,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import { ALBA_CLASSES } from '../../design/tokens';
import {
  LIFT_MUSCLE_GROUPS,
  LiftLog,
  LiftMuscleGroup,
  UserProfile,
  WeightUnit,
  WorkoutRoutine,
} from '../../types';
import { formatWeightUnit } from '../../utils/i18n';
import {
  MUSCLE_REGION_LABELS,
  MuscleRegionId,
} from '../../utils/routineBuilderUtils';
import {
  computeExerciseProgressSummary,
  detectRankUp,
  evaluateStrengthRanks,
  readStoredAlbaRankId,
  resolveExercisePointRank,
  writeStoredAlbaRankId,
} from '../../utils/strengthRanksEngine';
import { Button, Card } from '../ui';
import { ExerciseHeroVisual } from './ExerciseHeroVisual';
import { MuscleMapSvg } from './MuscleMapSvg';

export interface ExerciseProgressAndRanksModalProps {
  profile: UserProfile;
  liftLogs: LiftLog[];
  routines: WorkoutRoutine[];
  latestWeightKg?: number;
  weightUnit?: WeightUnit;
  initialTab?: 'progress' | 'ranks';
  initialExercise?: string;
  onClose: () => void;
}

type ProgressMetricKey = 'maxWeightKg' | 'estimated1RmKg' | 'totalVolumeKg';

const METRIC_LABELS: Record<ProgressMetricKey, string> = {
  maxWeightKg: 'Peso máximo',
  estimated1RmKg: '1RM estimado',
  totalVolumeKg: 'Volumen de sesión',
};

const REGION_TO_GROUP: Record<MuscleRegionId, LiftMuscleGroup> = {
  pecho: 'Pecho',
  hombros: 'Hombros',
  biceps: 'Brazos',
  triceps: 'Brazos',
  antebrazo: 'Brazos',
  abdomen: 'Core',
  oblicuos: 'Core',
  trapecio: 'Espalda',
  dorsal: 'Espalda',
  lumbar: 'Espalda',
  cuadriceps: 'Piernas',
  aductores: 'Piernas',
  gluteo: 'Piernas',
  isquios: 'Piernas',
  gemelos: 'Piernas',
};

function buildSmoothCurvePaths(coords: Array<{ x: number; y: number }>, baselineY: number) {
  if (coords.length === 0) return { linePath: '', areaPath: '' };
  if (coords.length === 1) {
    const p = coords[0];
    const linePath = `M ${Math.max(24, p.x - 40)} ${p.y} L ${Math.min(316, p.x + 40)} ${p.y}`;
    const areaPath = `${linePath} L ${Math.min(316, p.x + 40)} ${baselineY} L ${Math.max(24, p.x - 40)} ${baselineY} Z`;
    return { linePath, areaPath };
  }

  let d = `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
  for (let i = 0; i < coords.length - 1; i += 1) {
    const p0 = coords[i];
    const p1 = coords[i + 1];
    const midX = (p0.x + p1.x) / 2;
    d += ` C ${midX.toFixed(1)} ${p0.y.toFixed(1)}, ${midX.toFixed(1)} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
  }
  const first = coords[0];
  const last = coords[coords.length - 1];
  const areaPath = `${d} L ${last.x.toFixed(1)} ${baselineY} L ${first.x.toFixed(1)} ${baselineY} Z`;
  return { linePath: d, areaPath };
}

const RankHexBadgeSvg: React.FC<{
  cx: number;
  cy: number;
  color: string;
  label: string;
  sublabel?: string;
}> = ({ cx, cy, color, label, sublabel }) => {
  const r = 13;
  const hexPoints = Array.from({ length: 6 }, (_, i) => {
    const angle = (Math.PI / 3) * i - Math.PI / 2;
    return `${(cx + r * Math.cos(angle)).toFixed(1)},${(cy + r * Math.sin(angle)).toFixed(1)}`;
  }).join(' ');

  return (
    <g>
      <text
        x={cx}
        y={cy - 20}
        textAnchor="middle"
        fontSize="12"
        fontWeight="800"
        fill={color}
      >
        {label}
      </text>
      {sublabel && (
        <text
          x={cx}
          y={cy + 25}
          textAnchor="middle"
          fontSize="12"
          fontWeight="700"
          fill="currentColor"
          opacity="0.7"
        >
          {sublabel}
        </text>
      )}
      <polygon
        points={hexPoints}
        fill={color}
        fillOpacity="0.22"
        stroke={color}
        strokeWidth="2"
      />
      <path
        d={`M ${cx} ${cy - 5} L ${cx + 1.8} ${cy - 1.8} L ${cx + 5} ${cy} L ${cx + 1.8} ${cy + 1.8} L ${cx} ${cy + 5} L ${cx - 1.8} ${cy + 1.8} L ${cx - 5} ${cy} L ${cx - 1.8} ${cy - 1.8} Z`}
        fill={color}
      />
    </g>
  );
};

export const ExerciseProgressAndRanksModal: React.FC<
  ExerciseProgressAndRanksModalProps
> = ({
  profile,
  liftLogs,
  routines,
  latestWeightKg,
  weightUnit = 'kg',
  initialTab = 'progress',
  initialExercise,
  onClose,
}) => {
  const gradId = useId().replace(/:/g, '');
  const [activeTab, setActiveTab] = useState<'progress' | 'ranks'>(initialTab);
  const [selectedMetric, setSelectedMetric] = useState<ProgressMetricKey>('maxWeightKg');
  const [activeTooltip, setActiveTooltip] = useState<'set_volume' | 'session_volume' | '1rm' | null>(
    null
  );
  const [selectedMuscleRegion, setSelectedMuscleRegion] =
    useState<MuscleRegionId | null>('pecho');

  const exerciseOptions = useMemo(() => {
    const names = new Set<string>();
    if (initialExercise?.trim()) names.add(initialExercise.trim());
    for (const l of liftLogs) {
      if (l.exerciseName?.trim()) names.add(l.exerciseName.trim());
    }
    for (const r of routines) {
      for (const ex of r.exercises || []) {
        if (ex.name?.trim()) names.add(ex.name.trim());
      }
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [liftLogs, routines, initialExercise]);

  const [selectedExercise, setSelectedExercise] = useState<string>(
    () => initialExercise?.trim() || exerciseOptions[0] || ''
  );

  useEffect(() => {
    if (initialExercise?.trim()) {
      setSelectedExercise(initialExercise.trim());
    } else if (!selectedExercise && exerciseOptions.length > 0) {
      setSelectedExercise(exerciseOptions[0]);
    }
  }, [initialExercise, exerciseOptions, selectedExercise]);

  const matchedExerciseMuscleGroup = useMemo(() => {
    for (const r of routines) {
      const found = (r.exercises || []).find(
        (ex) => ex.name.trim().toLowerCase() === selectedExercise.trim().toLowerCase()
      );
      if (found?.muscleGroup) return found.muscleGroup;
    }
    return undefined;
  }, [routines, selectedExercise]);

  const progressSummary = useMemo(
    () => computeExerciseProgressSummary(selectedExercise, liftLogs),
    [selectedExercise, liftLogs]
  );

  const rankEval = useMemo(
    () => evaluateStrengthRanks(liftLogs, latestWeightKg || 72, profile.sex),
    [liftLogs, latestWeightKg, profile.sex]
  );

  const [rankUpBanner, setRankUpBanner] = useState<string | null>(null);
  useEffect(() => {
    const prevId = readStoredAlbaRankId(profile.uid);
    if (prevId && detectRankUp(prevId, rankEval.overallRank.id)) {
      setRankUpBanner(`Subiste al Rango Alba ${rankEval.overallRank.label}`);
    }
    writeStoredAlbaRankId(rankEval.overallRank.id, profile.uid);
  }, [profile.uid, rankEval.overallRank.id, rankEval.overallRank.label]);

  const selectedGroup: LiftMuscleGroup =
    (selectedMuscleRegion && REGION_TO_GROUP[selectedMuscleRegion]) || 'Pecho';
  const selectedMuscleEval = rankEval.muscleRanks[selectedGroup];

  // Dynamic metric series values, headline, delta, and smooth SVG chart geometry
  const chartData = useMemo(() => {
    const pts = progressSummary.series;
    if (pts.length === 0) {
      return {
        coords: [] as Array<{ x: number; y: number; value: number; dateKey: string; label: string }>,
        linePath: '',
        areaPath: '',
        headlineValue: 0,
        firstValue: 0,
        lastValue: 0,
        deltaPct: 0,
        startRank: null as ReturnType<typeof resolveExercisePointRank> | null,
        endRank: null as ReturnType<typeof resolveExercisePointRank> | null,
      };
    }

    const getVal = (p: (typeof pts)[number]) =>
      selectedMetric === 'totalVolumeKg'
        ? p.totalVolumeKg
        : selectedMetric === 'estimated1RmKg'
        ? p.estimated1RmKg
        : p.maxWeightKg;

    const values = pts.map(getVal);
    const minVal = Math.min(...values);
    const maxVal = Math.max(...values);
    const span = Math.max(1, maxVal - minVal);
    const baselineY = 132;

    const coords = pts.map((p, idx) => {
      const x = pts.length === 1 ? 170 : 34 + (idx / (pts.length - 1)) * 272;
      const value = getVal(p);
      const y = pts.length === 1 ? 74 : 114 - ((value - minVal) / span) * 62;
      return {
        x,
        y,
        value,
        dateKey: p.dateKey,
        label: `SEM ${idx + 1}`,
      };
    });

    const { linePath, areaPath } = buildSmoothCurvePaths(coords, baselineY);
    const firstValue = values[0];
    const lastValue = values[values.length - 1];
    const headlineValue =
      selectedMetric === 'totalVolumeKg'
        ? progressSummary.bestSessionVolumeKg
        : selectedMetric === 'estimated1RmKg'
        ? progressSummary.bestEstimated1RmKg
        : progressSummary.maxWeightKg;

    const deltaPct =
      pts.length >= 2 && firstValue > 0
        ? Number((((lastValue - firstValue) / firstValue) * 100).toFixed(0))
        : 0;

    const startRank = resolveExercisePointRank(
      pts[0].estimated1RmKg || pts[0].maxWeightKg,
      progressSummary.muscleGroup,
      latestWeightKg || 72,
      profile.sex
    );
    const endRank = resolveExercisePointRank(
      pts[pts.length - 1].estimated1RmKg || pts[pts.length - 1].maxWeightKg,
      progressSummary.muscleGroup,
      latestWeightKg || 72,
      profile.sex
    );

    return {
      coords,
      linePath,
      areaPath,
      headlineValue,
      firstValue,
      lastValue,
      deltaPct,
      startRank,
      endRank,
    };
  }, [progressSummary, selectedMetric, latestWeightKg, profile.sex]);

  const metricDecimals = selectedMetric === 'totalVolumeKg' ? 0 : 1;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/75 md:backdrop-blur-sm p-0 md:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Progreso por ejercicio y Rangos de Fuerza Alba"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl rounded-t-[var(--alba-radius-lg)] md:rounded-[var(--alba-radius-lg)] bg-[var(--alba-surface)] border border-[var(--alba-hairline-strong)] p-4 sm:p-6 shadow-2xl max-h-[92dvh] overflow-y-auto space-y-5">
        <div className="w-10 h-1 bg-[var(--alba-hairline-strong)] rounded-full mx-auto md:hidden" />

        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-wide text-[var(--alba-accent)]">
              Analítica Alba Fitness
            </p>
            <h2 className={`font-display text-xl sm:text-2xl font-extrabold tracking-tight ${ALBA_CLASSES.textPrimary}`}>
              Visualiza tu progreso
            </h2>
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label="Cerrar progreso y rangos"
          >
            <X className="w-5 h-5" />
          </Button>
        </div>

        {/* Tab Selector */}
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-[var(--alba-radius-md)] bg-[var(--alba-surface-subtle)] border border-[var(--alba-hairline)]">
          <button
            type="button"
            onClick={() => setActiveTab('progress')}
            className={`min-h-[48px] rounded-[var(--alba-radius-sm)] text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-all ${
              activeTab === 'progress'
                ? 'bg-[var(--alba-surface)] text-[var(--alba-ink)] shadow-xs'
                : ALBA_CLASSES.textMuted
            }`}
          >
            <BarChart3 className="w-4 h-4 text-[var(--alba-accent)]" />
            Progreso y récords
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('ranks')}
            className={`min-h-[48px] rounded-[var(--alba-radius-sm)] text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-all ${
              activeTab === 'ranks'
                ? 'bg-[var(--alba-surface)] text-[var(--alba-ink)] shadow-xs'
                : ALBA_CLASSES.textMuted
            }`}
          >
            <Award className="w-4 h-4 text-[var(--alba-accent)]" />
            Rangos Alba
          </button>
        </div>

        {rankUpBanner && (
          <div
            role="status"
            className="rounded-[var(--alba-radius-md)] border border-[var(--alba-accent)]/40 bg-[var(--alba-accent)]/10 px-4 py-3 flex items-center justify-between gap-3 text-xs"
          >
            <span className="font-bold text-[var(--alba-accent)] inline-flex items-center gap-2">
              <Sparkles className="w-4 h-4 shrink-0" />
              {rankUpBanner}
            </span>
            <button
              type="button"
              onClick={() => setRankUpBanner(null)}
              className="text-xs font-semibold underline shrink-0"
            >
              Cerrar
            </button>
          </div>
        )}

        {activeTab === 'progress' ? (
          <div className="space-y-5">
            {/* Exercise Hero Visual (Anatomical silhouette + lateral technical pose) */}
            {selectedExercise && (
              <ExerciseHeroVisual
                exerciseName={selectedExercise}
                muscleGroup={matchedExerciseMuscleGroup || progressSummary.muscleGroup}
                compact
              />
            )}

            {/* Exercise Selector + Title */}
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2.5">
              <div className="min-w-0 flex-1">
                <label
                  htmlFor="alba-progress-ex-select"
                  className={`block text-xs font-semibold mb-1 ${ALBA_CLASSES.textMuted}`}
                >
                  Ejercicio
                </label>
                <select
                  id="alba-progress-ex-select"
                  value={selectedExercise}
                  onChange={(e) => setSelectedExercise(e.target.value)}
                  className="w-full min-h-[48px] px-3.5 rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] font-display text-base font-extrabold text-[var(--alba-ink)]"
                >
                  {exerciseOptions.length === 0 ? (
                    <option value="">Sin ejercicios registrados</option>
                  ) : (
                    exerciseOptions.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div className="sm:w-48 shrink-0">
                <label
                  htmlFor="alba-progress-metric-select"
                  className={`block text-xs font-semibold mb-1 ${ALBA_CLASSES.textMuted}`}
                >
                  Métrica
                </label>
                <select
                  id="alba-progress-metric-select"
                  value={selectedMetric}
                  onChange={(e) => setSelectedMetric(e.target.value as ProgressMetricKey)}
                  className="w-full min-h-[48px] px-3 rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] text-xs font-bold text-[var(--alba-ink)]"
                >
                  {(Object.entries(METRIC_LABELS) as [ProgressMetricKey, string][]).map(
                    ([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    )
                  )}
                </select>
              </div>
            </div>

            {/* Big Headline Metric + Delta + Date Range + Smooth Gradient Area Curve (Screenshot 2) */}
            <Card as="div" padding="md" className="space-y-4">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div className="space-y-1">
                  <p className={`text-xs font-semibold ${ALBA_CLASSES.textMuted}`}>
                    {METRIC_LABELS[selectedMetric]}
                  </p>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className={`font-display font-mono-num text-3xl sm:text-4xl font-extrabold leading-none ${ALBA_CLASSES.textPrimary}`}>
                      {chartData.headlineValue > 0
                        ? formatWeightUnit(chartData.headlineValue, weightUnit, metricDecimals)
                        : '—'}
                    </span>

                    {progressSummary.series.length >= 2 && (
                      <span
                        data-testid="progress-delta-badge"
                        className={`inline-flex items-center gap-0.5 px-2.5 py-1 rounded-[var(--alba-radius-pill)] font-mono-num text-xs font-extrabold ${
                          chartData.deltaPct >= 0
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                            : 'bg-red-500/15 text-red-600 dark:text-red-400'
                        }`}
                      >
                        {chartData.deltaPct >= 0 ? '+' : ''}
                        {chartData.deltaPct}%
                        {chartData.deltaPct >= 0 ? (
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        ) : (
                          <ArrowDownRight className="w-3.5 h-3.5" />
                        )}
                      </span>
                    )}
                  </div>
                  {progressSummary.dateRangeLabel && (
                    <p className={`text-xs font-mono-num ${ALBA_CLASSES.textMuted}`}>
                      {progressSummary.dateRangeLabel}
                    </p>
                  )}
                </div>

                {chartData.endRank && (
                  <div className="text-right">
                    <span className={`block text-xs font-semibold ${ALBA_CLASSES.textMuted}`}>
                      Nivel actual
                    </span>
                    <span
                      className="font-display text-sm font-extrabold"
                      style={{ color: chartData.endRank.colorHex }}
                    >
                      {chartData.endRank.label}
                    </span>
                  </div>
                )}
              </div>

              {progressSummary.series.length === 0 ? (
                <p className={`py-8 text-center text-xs ${ALBA_CLASSES.textMuted}`}>
                  Completa al menos una sesión con este ejercicio para graficar tu curva de progreso y récords personales.
                </p>
              ) : (
                <div className="pt-1">
                  <svg
                    viewBox="0 0 340 162"
                    role="img"
                    aria-label={`Gráfica de progresión de ${selectedExercise}`}
                    className="w-full h-44 sm:h-48 overflow-visible"
                  >
                    <defs>
                      <linearGradient id={`alba-curve-fill-${gradId}`} x1="0%" y1="0%" x2="100%" y2="0%">
                        <stop offset="0%" stopColor="var(--alba-accent)" stopOpacity="0.82" />
                        <stop offset="55%" stopColor="var(--alba-status-warn)" stopOpacity="0.72" />
                        <stop
                          offset="100%"
                          stopColor={chartData.deltaPct >= 0 ? '"var(--alba-status-ok)"' : '"var(--alba-accent)"'}
                          stopOpacity="0.88"
                        />
                      </linearGradient>
                      <linearGradient id={`alba-curve-stroke-${gradId}`} x1="0%" y1="0%" x2="100%" y2="0%">
                        <stop offset="0%" stopColor="var(--alba-accent)" />
                        <stop offset="55%" stopColor="var(--alba-status-warn)" />
                        <stop
                          offset="100%"
                          stopColor={chartData.deltaPct >= 0 ? '"var(--alba-status-ok)"' : '"var(--alba-accent)"'}
                        />
                      </linearGradient>
                    </defs>

                    {/* Baseline */}
                    <line
                      x1="20"
                      y1="132"
                      x2="320"
                      y2="132"
                      stroke="currentColor"
                      strokeOpacity="0.14"
                    />

                    {/* Gradient Area & Smooth Stroke */}
                    {chartData.areaPath && (
                      <path
                        d={chartData.areaPath}
                        fill={`url(#alba-curve-fill-${gradId})`}
                      />
                    )}
                    {chartData.linePath && (
                      <path
                        d={chartData.linePath}
                        fill="none"
                        stroke={`url(#alba-curve-stroke-${gradId})`}
                        strokeWidth="2.8"
                        strokeLinecap="round"
                      />
                    )}

                    {/* Start & End Hexagonal Alba Rank Milestone Badges */}
                    {chartData.coords.length >= 2 && chartData.startRank && (
                      <RankHexBadgeSvg
                        cx={chartData.coords[0].x}
                        cy={Math.max(38, chartData.coords[0].y - 24)}
                        color="var(--alba-accent)"
                        label={formatWeightUnit(
                          chartData.firstValue,
                          weightUnit,
                          metricDecimals
                        ).replace(/\s+/, '')}
                      />
                    )}

                    {chartData.coords.length >= 1 && chartData.endRank && (
                      <RankHexBadgeSvg
                        cx={chartData.coords[chartData.coords.length - 1].x}
                        cy={Math.max(38, chartData.coords[chartData.coords.length - 1].y - 24)}
                        color={chartData.deltaPct >= 0 ? '"var(--alba-status-ok)"' : '"var(--alba-accent)"'}
                        label={formatWeightUnit(
                          chartData.lastValue,
                          weightUnit,
                          metricDecimals
                        ).replace(/\s+/, '')}
                      />
                    )}

                    {/* X-Axis Labels (SEM 1 .. SEM N) */}
                    {chartData.coords.map((pt, idx) => {
                      const total = chartData.coords.length;
                      const showLabel =
                        total <= 4 ||
                        idx === 0 ||
                        idx === total - 1 ||
                        idx === Math.floor(total / 2);
                      if (!showLabel) return null;
                      return (
                        <text
                          key={`${pt.dateKey}-${idx}`}
                          x={pt.x}
                          y="152"
                          textAnchor="middle"
                          fontSize="12"
                          fontWeight="700"
                          fill="currentColor"
                          opacity="0.58"
                        >
                          {pt.label}
                        </text>
                      );
                    })}
                  </svg>
                </div>
              )}
            </Card>

            {/* Personal Records List (Screenshot 2: Tus récords personales) */}
            <Card as="section" padding="md" className="space-y-3" aria-label="Tus récords personales">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-[var(--alba-radius-sm)] bg-[var(--alba-accent)]/12 text-[var(--alba-accent)] flex items-center justify-center shrink-0">
                  <Medal className="w-4 h-4" />
                </span>
                <h3 className={`font-display text-base font-extrabold ${ALBA_CLASSES.textPrimary}`}>
                  Tus récords personales
                </h3>
              </div>

              <div className="divide-y divide-[var(--alba-hairline)]">
                {/* 1. Serie de volumen */}
                <div className="py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`text-sm font-medium ${ALBA_CLASSES.textMuted}`}>
                      Serie de volumen
                    </span>
                    <button
                      type="button"
                      aria-label="Explicación de Serie de volumen"
                      onClick={() =>
                        setActiveTooltip((t) => (t === 'set_volume' ? null : 'set_volume'))
                      }
                      className="min-h-[44px] min-w-[36px] rounded-full flex items-center justify-center text-[var(--alba-ink-muted)] hover:text-[var(--alba-accent)] transition-colors"
                    >
                      <HelpCircle className="w-4 h-4" />
                    </button>
                  </div>
                  <span className={`font-mono-num text-sm sm:text-base font-extrabold ${ALBA_CLASSES.textPrimary} shrink-0`}>
                    {progressSummary.bestSetVolumeKg > 0
                      ? `${formatWeightUnit(progressSummary.bestSetVolumeWeightKg, weightUnit, 1)} × ${progressSummary.bestSetVolumeReps}`
                      : '—'}
                  </span>
                </div>

                {/* 2. Sesión de volumen */}
                <div className="py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`text-sm font-medium ${ALBA_CLASSES.textMuted}`}>
                      Sesión de volumen
                    </span>
                    <button
                      type="button"
                      aria-label="Explicación de Sesión de volumen"
                      onClick={() =>
                        setActiveTooltip((t) => (t === 'session_volume' ? null : 'session_volume'))
                      }
                      className="min-h-[44px] min-w-[36px] rounded-full flex items-center justify-center text-[var(--alba-ink-muted)] hover:text-[var(--alba-accent)] transition-colors"
                    >
                      <HelpCircle className="w-4 h-4" />
                    </button>
                  </div>
                  <span className={`font-mono-num text-sm sm:text-base font-extrabold ${ALBA_CLASSES.textPrimary} shrink-0`}>
                    {progressSummary.bestSessionVolumeKg > 0
                      ? formatWeightUnit(progressSummary.bestSessionVolumeKg, weightUnit, 0)
                      : '—'}
                  </span>
                </div>

                {/* 3. 1 repetición máxima */}
                <div className="py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`text-sm font-medium ${ALBA_CLASSES.textMuted}`}>
                      1 repetición máxima
                    </span>
                    <button
                      type="button"
                      aria-label="Explicación de 1RM Estimado (1 repetición máxima)"
                      onClick={() => setActiveTooltip((t) => (t === '1rm' ? null : '1rm'))}
                      className="min-h-[44px] min-w-[36px] rounded-full flex items-center justify-center text-[var(--alba-ink-muted)] hover:text-[var(--alba-accent)] transition-colors"
                    >
                      <HelpCircle className="w-4 h-4" />
                    </button>
                  </div>
                  <span className="font-mono-num text-sm sm:text-base font-extrabold text-[var(--alba-accent)] shrink-0">
                    {progressSummary.bestEstimated1RmKg > 0
                      ? formatWeightUnit(progressSummary.bestEstimated1RmKg, weightUnit, 1)
                      : '—'}
                  </span>
                </div>
              </div>

              {activeTooltip && (
                <div
                  role="note"
                  className={`rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] px-3.5 py-2.5 text-xs leading-relaxed ${ALBA_CLASSES.textPrimary}`}
                >
                  {activeTooltip === 'set_volume'
                    ? 'Serie individual con mayor tonelaje (peso × repeticiones) registrada en este ejercicio.'
                    : activeTooltip === 'session_volume'
                    ? 'Sesión completa con mayor volumen total acumulado sumando todas las series ejecutadas.'
                    : 'Repetición máxima estimada mediante la fórmula Epley: peso × (1 + reps / 30).'}
                </div>
              )}
            </Card>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Overall Alba Rank Banner */}
            <Card as="div" padding="md" className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <p className={`text-xs font-semibold ${ALBA_CLASSES.textMuted}`}>
                  Rango Global Alba Fitness
                </p>
                <div className="flex flex-wrap items-center gap-2.5">
                  <span
                    className={`px-3 py-1 rounded-[var(--alba-radius-sm)] text-sm font-extrabold ${rankEval.overallRank.badgeBgClass} ${rankEval.overallRank.badgeTextClass}`}
                  >
                    <Trophy className="w-3.5 h-3.5 inline mr-1 -mt-0.5" />
                    {rankEval.overallRank.label}
                  </span>
                  <span className={`text-xs font-mono-num ${ALBA_CLASSES.textMuted}`}>
                    {rankEval.totalPrsLogged} ejercicios medidos
                  </span>
                </div>
              </div>

              <div className="sm:w-52 space-y-1.5">
                <div className={`flex justify-between text-xs font-mono-num ${ALBA_CLASSES.textMuted}`}>
                  <span>Progreso</span>
                  <span>
                    {rankEval.overallNextRank
                      ? `Sig: ${rankEval.overallNextRank.label}`
                      : 'Rango máximo'}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[var(--alba-surface-subtle)] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${rankEval.overallProgressPct}%`,
                      backgroundColor: rankEval.overallRank.colorHex,
                    }}
                  />
                </div>
              </div>
            </Card>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
              <Card as="div" padding="sm" className="md:col-span-5 flex flex-col items-center">
                <MuscleMapSvg
                  primaryMuscles={[]}
                  muscleColors={rankEval.muscleColors}
                  interactive
                  selectedMuscle={selectedMuscleRegion}
                  onSelectMuscle={setSelectedMuscleRegion}
                />
                <p className={`mt-2 text-xs ${ALBA_CLASSES.textMuted} text-center`}>
                  Toca una zona muscular para inspeccionar su Rango Alba.
                </p>
              </Card>

              <div className="md:col-span-7 space-y-3">
                {/* Selected Muscle Detail Card */}
                <div className="rounded-[var(--alba-radius-md)] border border-[var(--alba-accent)]/30 bg-[var(--alba-accent)]/[0.06] p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className={`text-xs font-semibold ${ALBA_CLASSES.textMuted}`}>
                        {selectedMuscleRegion
                          ? MUSCLE_REGION_LABELS[selectedMuscleRegion]
                          : selectedMuscleEval.muscle}
                      </p>
                      <h3 className={`font-display text-base font-extrabold ${ALBA_CLASSES.textPrimary}`}>
                        {selectedMuscleEval.muscle} · {selectedMuscleEval.rank.label}
                      </h3>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-[var(--alba-radius-sm)] text-xs font-extrabold ${selectedMuscleEval.rank.badgeBgClass} ${selectedMuscleEval.rank.badgeTextClass}`}
                    >
                      {selectedMuscleEval.progressPct}%
                    </span>
                  </div>

                  <p className={`text-xs ${ALBA_CLASSES.textPrimary}`}>
                    Mejor marca:{' '}
                    <strong className="font-mono-num">
                      {selectedMuscleEval.topExerciseName}
                    </strong>{' '}
                    {selectedMuscleEval.bestEstimated1RmKg > 0 &&
                      `(1RM est. ${formatWeightUnit(
                        selectedMuscleEval.bestEstimated1RmKg,
                        weightUnit
                      )})`}
                  </p>

                  {selectedMuscleEval.nextRank ? (
                    <p className="text-xs font-semibold text-[var(--alba-accent)] font-mono-num">
                      +{formatWeightUnit(selectedMuscleEval.kgToNextLevel, weightUnit)} est.
                      para subir a {selectedMuscleEval.nextRank.label}
                    </p>
                  ) : (
                    <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                      Cima Élite III alcanzada en este grupo muscular.
                    </p>
                  )}
                </div>

                {/* All Muscle Group Ranks */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {LIFT_MUSCLE_GROUPS.filter((g) => g !== 'Full Body').map((muscle) => {
                    const ev = rankEval.muscleRanks[muscle];
                    return (
                      <button
                        key={muscle}
                        type="button"
                        onClick={() => {
                          const regionMatch = (
                            Object.entries(REGION_TO_GROUP) as [
                              MuscleRegionId,
                              LiftMuscleGroup,
                            ][]
                          ).find(([, grp]) => grp === muscle);
                          if (regionMatch) setSelectedMuscleRegion(regionMatch[0]);
                        }}
                        className={`min-h-[68px] rounded-[var(--alba-radius-sm)] border p-2.5 text-left transition-colors ${
                          selectedGroup === muscle
                            ? 'border-[var(--alba-accent)] bg-[var(--alba-accent)]/[0.06]'
                            : 'border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)]'
                        }`}
                      >
                        <p className={`text-xs font-semibold ${ALBA_CLASSES.textMuted}`}>
                          {muscle}
                        </p>
                        <p
                          className="text-xs font-extrabold truncate"
                          style={{ color: ev.colorHex }}
                        >
                          {ev.rank.label}
                        </p>
                        <p className={`text-xs font-mono-num ${ALBA_CLASSES.textMuted}`}>
                          {ev.bestEstimated1RmKg > 0
                            ? formatWeightUnit(ev.bestEstimated1RmKg, weightUnit)
                            : 'Sin marcas'}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
