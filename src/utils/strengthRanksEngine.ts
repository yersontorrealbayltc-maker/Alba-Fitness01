import {
  BiologicalSex,
  LIFT_MUSCLE_GROUPS,
  LiftLog,
  LiftMuscleGroup,
} from '../types';
import { normalizeExerciseKey } from './fitnessUtils';
import { computeEpley1Rm } from './progressiveOverloadEngine';
import { MuscleRegionId } from './routineBuilderUtils';

export type AlbaRankTierName =
  | 'Chispa'
  | 'Brasa'
  | 'Llama'
  | 'Forja'
  | 'Cumbre'
  | 'Élite';

export type AlbaRankSubdivision = 'I' | 'II' | 'III';

export interface AlbaRankStep {
  id: string;
  order: number;
  tier: AlbaRankTierName;
  subdivision: AlbaRankSubdivision;
  label: string;
  minRatio: number;
  colorHex: string;
  badgeBgClass: string;
  badgeTextClass: string;
}

export const ALBA_RANK_TIERS: ReadonlyArray<{
  tier: AlbaRankTierName;
  baseMinRatio: number;
  stepWidth: number;
  colorHex: string;
  badgeBgClass: string;
  badgeTextClass: string;
  description: string;
}> = [
  {
    tier: 'Chispa',
    baseMinRatio: 0.0,
    stepWidth: 0.2,
    colorHex: '#71717A',
    badgeBgClass: 'bg-zinc-500/15',
    badgeTextClass: 'text-zinc-600 dark:text-zinc-300',
    description: 'Primeros registros y base técnica consolidada.',
  },
  {
    tier: 'Brasa',
    baseMinRatio: 0.6,
    stepWidth: 0.2,
    colorHex: '#D97706',
    badgeBgClass: 'bg-amber-500/15',
    badgeTextClass: 'text-amber-700 dark:text-amber-400',
    description: 'Constancia semanal y control de carga moderada.',
  },
  {
    tier: 'Llama',
    baseMinRatio: 1.2,
    stepWidth: 0.22,
    colorHex: '#F04E23',
    badgeBgClass: 'bg-[#F04E23]/15',
    badgeTextClass: 'text-[#F04E23]',
    description: 'Fuerza relativa sólida por encima del promedio general.',
  },
  {
    tier: 'Forja',
    baseMinRatio: 1.86,
    stepWidth: 0.24,
    colorHex: '#C2410C',
    badgeBgClass: 'bg-orange-700/15',
    badgeTextClass: 'text-orange-700 dark:text-orange-300',
    description: 'Dominio avanzado de fuerza relativa e hipertrofia estructural.',
  },
  {
    tier: 'Cumbre',
    baseMinRatio: 2.58,
    stepWidth: 0.28,
    colorHex: '#EAB308',
    badgeBgClass: 'bg-yellow-500/20',
    badgeTextClass: 'text-yellow-700 dark:text-yellow-300',
    description: 'Rendimiento atlético superior en múltiples grupos musculares.',
  },
  {
    tier: 'Élite',
    baseMinRatio: 3.42,
    stepWidth: 0.35,
    colorHex: '#10B981',
    badgeBgClass: 'bg-emerald-500/15',
    badgeTextClass: 'text-emerald-700 dark:text-emerald-300',
    description: 'Cima competitiva de fuerza relativa Alba Fitness.',
  },
];

const SUBDIVISIONS: readonly AlbaRankSubdivision[] = ['I', 'II', 'III'] as const;

export const ALBA_RANK_LADDER: readonly AlbaRankStep[] = ALBA_RANK_TIERS.flatMap(
  (tierCfg, tierIndex) =>
    SUBDIVISIONS.map((sub, subIdx) => {
      const minRatio = Number((tierCfg.baseMinRatio + subIdx * tierCfg.stepWidth).toFixed(2));
      return {
        id: `${tierCfg.tier.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')}_${sub}`,
        order: tierIndex * 3 + subIdx,
        tier: tierCfg.tier,
        subdivision: sub,
        label: `${tierCfg.tier} ${sub}`,
        minRatio,
        colorHex: tierCfg.colorHex,
        badgeBgClass: tierCfg.badgeBgClass,
        badgeTextClass: tierCfg.badgeTextClass,
      };
    })
);

const MUSCLE_GROUP_TO_REGIONS: Record<LiftMuscleGroup, MuscleRegionId[]> = {
  Pecho: ['pecho'],
  Espalda: ['dorsal', 'trapecio', 'lumbar'],
  Piernas: ['cuadriceps', 'gluteo', 'isquios', 'gemelos', 'aductores'],
  Hombros: ['hombros'],
  Brazos: ['biceps', 'triceps', 'antebrazo'],
  Core: ['abdomen', 'oblicuos'],
  'Full Body': ['pecho', 'dorsal', 'cuadriceps', 'hombros'],
};

// Baseline multiplier vs bodyweight to equalize strength ratios across muscle groups
const MUSCLE_DIFFICULTY_DIVISOR: Record<LiftMuscleGroup, number> = {
  Pecho: 0.55,
  Espalda: 0.58,
  Piernas: 0.78,
  Hombros: 0.38,
  Brazos: 0.3,
  Core: 0.28,
  'Full Body': 0.65,
};

export function resolveRankForScore(scoreRatio: number): {
  current: AlbaRankStep;
  next: AlbaRankStep | null;
  progressPct: number;
  ratioToNext: number;
} {
  const safeRatio = Math.max(0, Number(scoreRatio) || 0);
  let current = ALBA_RANK_LADDER[0];
  for (const step of ALBA_RANK_LADDER) {
    if (safeRatio >= step.minRatio) {
      current = step;
    } else {
      break;
    }
  }
  const next = ALBA_RANK_LADDER[current.order + 1] ?? null;
  if (!next) {
    return { current, next: null, progressPct: 100, ratioToNext: 0 };
  }
  const span = Math.max(0.05, next.minRatio - current.minRatio);
  const progressPct = Math.min(
    100,
    Math.max(0, Math.round(((safeRatio - current.minRatio) / span) * 100))
  );
  const ratioToNext = Math.max(0, Number((next.minRatio - safeRatio).toFixed(2)));
  return { current, next, progressPct, ratioToNext };
}

export interface MuscleRankEvaluation {
  muscle: LiftMuscleGroup;
  rank: AlbaRankStep;
  nextRank: AlbaRankStep | null;
  progressPct: number;
  bestEstimated1RmKg: number;
  topExerciseName: string;
  kgToNextLevel: number;
  colorHex: string;
  sessionCount: number;
}

export function evaluateStrengthRanks(
  liftLogs: LiftLog[],
  bodyweightKg: number = 72,
  sex?: BiologicalSex
): {
  overallRank: AlbaRankStep;
  overallNextRank: AlbaRankStep | null;
  overallProgressPct: number;
  muscleRanks: Record<LiftMuscleGroup, MuscleRankEvaluation>;
  muscleColors: Partial<Record<MuscleRegionId, string>>;
  totalPrsLogged: number;
} {
  const safeBw = Math.max(40, Math.min(180, Number(bodyweightKg) || 72));
  const sexFactor = sex === 'female' ? 0.72 : 1;

  const muscleRanks = {} as Record<LiftMuscleGroup, MuscleRankEvaluation>;
  const muscleColors: Partial<Record<MuscleRegionId, string>> = {};
  const uniquePrExercises = new Set<string>();

  for (const muscle of LIFT_MUSCLE_GROUPS) {
    const groupLogs = liftLogs.filter((l) => l.muscleGroup === muscle);
    let best1Rm = 0;
    let topExerciseName = 'Sin registros aún';

    for (const log of groupLogs) {
      uniquePrExercises.add(normalizeExerciseKey(log.exerciseName));
      const sets =
        Array.isArray(log.setLogs) && log.setLogs.length > 0
          ? log.setLogs
          : [{ weightKg: log.weightKg, reps: log.reps }];
      for (const s of sets) {
        const effectiveW =
          Number(s.weightKg) > 0
            ? Number(s.weightKg)
            : log.loadType === 'bodyweight'
            ? safeBw * 0.55
            : 0;
        const est = computeEpley1Rm(effectiveW, Number(s.reps) || 0);
        if (est > best1Rm) {
          best1Rm = est;
          topExerciseName = log.exerciseName;
        }
      }
    }

    const divisor = (MUSCLE_DIFFICULTY_DIVISOR[muscle] || 0.5) * sexFactor;
    const normalizedScore = best1Rm > 0 ? best1Rm / (safeBw * divisor) : 0;
    const resolved = resolveRankForScore(normalizedScore);
    const kgToNextLevel =
      resolved.next !== null
        ? Math.max(
            0.5,
            Number((resolved.next.minRatio * safeBw * divisor - best1Rm).toFixed(1))
          )
        : 0;

    muscleRanks[muscle] = {
      muscle,
      rank: resolved.current,
      nextRank: resolved.next,
      progressPct: resolved.progressPct,
      bestEstimated1RmKg: Number(best1Rm.toFixed(1)),
      topExerciseName,
      kgToNextLevel,
      colorHex: groupLogs.length > 0 ? resolved.current.colorHex : '#71717A',
      sessionCount: groupLogs.length,
    };

    if (muscle !== 'Full Body') {
      const regions = MUSCLE_GROUP_TO_REGIONS[muscle] || [];
      for (const reg of regions) {
        if (groupLogs.length > 0) {
          muscleColors[reg] = resolved.current.colorHex;
        }
      }
    }
  }

  const coreMuscles: LiftMuscleGroup[] = [
    'Pecho',
    'Espalda',
    'Piernas',
    'Hombros',
    'Brazos',
    'Core',
  ];
  const scored = coreMuscles.filter((m) => muscleRanks[m].sessionCount > 0);
  const avgOrder =
    scored.length > 0
      ? Math.round(
          scored.reduce((sum, m) => sum + muscleRanks[m].rank.order, 0) / scored.length
        )
      : 0;

  const overallRank = ALBA_RANK_LADDER[Math.min(ALBA_RANK_LADDER.length - 1, avgOrder)];
  const overallNextRank = ALBA_RANK_LADDER[overallRank.order + 1] ?? null;
  const overallProgressPct =
    scored.length > 0
      ? Math.round(
          scored.reduce((sum, m) => sum + muscleRanks[m].progressPct, 0) / scored.length
        )
      : 0;

  return {
    overallRank,
    overallNextRank,
    overallProgressPct,
    muscleRanks,
    muscleColors,
    totalPrsLogged: uniquePrExercises.size,
  };
}

const RANK_STORAGE_KEY = 'alba_last_strength_rank_id_v1';

export function readStoredAlbaRankId(uid?: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(`${RANK_STORAGE_KEY}_${uid || 'guest'}`);
  } catch {
    return null;
  }
}

export function writeStoredAlbaRankId(rankId: string, uid?: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${RANK_STORAGE_KEY}_${uid || 'guest'}`, rankId);
  } catch {
    // ignore storage quota errors
  }
}

export function detectRankUp(
  previousRankId: string | null,
  currentRankId: string
): boolean {
  if (!previousRankId || previousRankId === currentRankId) return false;
  const prevStep = ALBA_RANK_LADDER.find((s) => s.id === previousRankId);
  const currStep = ALBA_RANK_LADDER.find((s) => s.id === currentRankId);
  if (!prevStep || !currStep) return false;
  return currStep.order > prevStep.order;
}

export interface ExerciseProgressPoint {
  dateKey: string;
  maxWeightKg: number;
  estimated1RmKg: number;
  totalVolumeKg: number;
}

export interface ExerciseProgressSummary {
  exerciseName: string;
  muscleGroup: LiftMuscleGroup;
  maxWeightKg: number;
  maxWeightDate: string;
  bestVolumeKg: number;
  bestVolumeDetail: string;
  bestSetVolumeKg: number;
  bestSetVolumeWeightKg: number;
  bestSetVolumeReps: number;
  bestSessionVolumeKg: number;
  bestEstimated1RmKg: number;
  best1RmDate: string;
  dateRangeLabel: string;
  deltaPct: number;
  series: ExerciseProgressPoint[];
}

const SHORT_ES_MONTHS = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
];

function formatShortEsDate(dateKey: string, includeYear = false): string {
  const parts = dateKey.split('-');
  if (parts.length !== 3) return dateKey;
  const year = Number(parts[0]);
  const monthIdx = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  if (!Number.isFinite(year) || monthIdx < 0 || monthIdx > 11 || !Number.isFinite(day)) {
    return dateKey;
  }
  const month = SHORT_ES_MONTHS[monthIdx];
  return includeYear ? `${day} ${month} ${year}` : `${day} ${month}`;
}

export function resolveExercisePointRank(
  estimated1RmKg: number,
  muscleGroup: LiftMuscleGroup,
  bodyWeightKg = 72,
  sex?: BiologicalSex
): AlbaRankStep {
  const safeBw = Math.max(40, Number(bodyWeightKg) || 72);
  const sexFactor = sex === 'female' ? 1.25 : 1;
  const divisor = MUSCLE_DIFFICULTY_DIVISOR[muscleGroup] || 0.55;
  const ratio =
    estimated1RmKg > 0 ? (estimated1RmKg / (safeBw * divisor)) * sexFactor : 0;
  return resolveRankForScore(ratio).current;
}

export function computeExerciseProgressSummary(
  exerciseName: string,
  liftLogs: LiftLog[]
): ExerciseProgressSummary {
  const key = normalizeExerciseKey(exerciseName);
  const matching = liftLogs
    .filter((l) => normalizeExerciseKey(l.exerciseName) === key)
    .sort((a, b) => a.dateKey.localeCompare(b.dateKey));

  let maxWeightKg = 0;
  let maxWeightDate = '';
  let bestVolumeKg = 0;
  let bestVolumeDetail = '';
  let bestSetVolumeKg = 0;
  let bestSetVolumeWeightKg = 0;
  let bestSetVolumeReps = 0;
  let bestEstimated1RmKg = 0;
  let best1RmDate = '';
  const series: ExerciseProgressPoint[] = [];
  const inferredMuscleGroup: LiftMuscleGroup =
    matching[matching.length - 1]?.muscleGroup || 'Pecho';

  for (const log of matching) {
    const sets =
      Array.isArray(log.setLogs) && log.setLogs.length > 0
        ? log.setLogs
        : Array.from({ length: Math.max(1, log.sets) }, (_, idx) => ({
            setIndex: idx,
            weightKg: log.weightKg,
            reps: log.reps,
            completed: true,
          }));

    let dayMaxW = 0;
    let dayMax1Rm = 0;
    let dayVolume = 0;

    for (const s of sets) {
      const w = Math.max(0, Number(s.weightKg) || 0);
      const r = Math.max(0, Number(s.reps) || 0);
      if (w > dayMaxW) dayMaxW = w;
      const e1 = computeEpley1Rm(w, r);
      if (e1 > dayMax1Rm) dayMax1Rm = e1;
      const setVol = w * r;
      if (setVol > bestSetVolumeKg) {
        bestSetVolumeKg = Math.round(setVol);
        bestSetVolumeWeightKg = Number(w.toFixed(1));
        bestSetVolumeReps = Math.round(r);
      }
      dayVolume += setVol;
    }

    if (dayMaxW > maxWeightKg) {
      maxWeightKg = dayMaxW;
      maxWeightDate = log.dateKey;
    }
    if (dayMax1Rm > bestEstimated1RmKg) {
      bestEstimated1RmKg = dayMax1Rm;
      best1RmDate = log.dateKey;
    }
    if (dayVolume > bestVolumeKg) {
      bestVolumeKg = Math.round(dayVolume);
      bestVolumeDetail = `${sets.length} series (${log.dateKey})`;
    }

    series.push({
      dateKey: log.dateKey,
      maxWeightKg: Number(dayMaxW.toFixed(1)),
      estimated1RmKg: Number(dayMax1Rm.toFixed(1)),
      totalVolumeKg: Math.round(dayVolume),
    });
  }

  let deltaPct = 0;
  if (series.length >= 2) {
    const first = series[0].estimated1RmKg || series[0].maxWeightKg;
    const last = series[series.length - 1].estimated1RmKg || series[series.length - 1].maxWeightKg;
    if (first > 0) {
      deltaPct = Number((((last - first) / first) * 100).toFixed(1));
    }
  }

  const dateRangeLabel =
    series.length === 0
      ? ''
      : series.length === 1
      ? formatShortEsDate(series[0].dateKey, true)
      : `${formatShortEsDate(series[0].dateKey)} – ${formatShortEsDate(
          series[series.length - 1].dateKey,
          true
        )}`;

  return {
    exerciseName,
    muscleGroup: inferredMuscleGroup,
    maxWeightKg: Number(maxWeightKg.toFixed(1)),
    maxWeightDate,
    bestVolumeKg,
    bestVolumeDetail,
    bestSetVolumeKg,
    bestSetVolumeWeightKg,
    bestSetVolumeReps,
    bestSessionVolumeKg: bestVolumeKg,
    bestEstimated1RmKg: Number(bestEstimated1RmKg.toFixed(1)),
    best1RmDate,
    dateRangeLabel,
    deltaPct,
    series,
  };
}
