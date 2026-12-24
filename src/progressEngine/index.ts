import type { AttendanceLog, LiftLog, UserProfile, WeightLog, WorkoutRoutine } from '../types.js';
import {
  calculateDescriptiveStats,
  calculateLinearRegression,
  calculateLoadFatigueACWR,
  estimate1RM,
  estimateEffectiveHypertrophySets,
  roundTo,
} from '../sportsMath/index.js';

export type LongitudinalAdaptationState =
  | 'real_progression'
  | 'normal_variation'
  | 'plateau'
  | 'isolated_dip'
  | 'sustained_decline'
  | 'accumulated_fatigue'
  | 'insufficient_recovery'
  | 'low_adherence'
  | 'insufficient_data';

export const ADAPTATION_STATE_LABELS: Record<LongitudinalAdaptationState, string> = {
  real_progression: 'Progreso real sostenido',
  normal_variation: 'Variación normal / consolidación',
  plateau: 'Estancamiento real',
  isolated_dip: 'Caída aislada (1 sesión)',
  sustained_decline: 'Descenso sostenido',
  accumulated_fatigue: 'Fatiga acumulada',
  insufficient_recovery: 'Recuperación insuficiente',
  low_adherence: 'Baja adherencia',
  insufficient_data: 'Datos insuficientes',
};

export type ConfidenceTier = 'alta' | 'media' | 'baja';

export interface ExerciseSessionPoint {
  dateKey: string;
  weightKg: number;
  reps: number;
  sets: number;
  rpe?: number;
  rir?: number;
  durationSeconds?: number;
  estimated1RM: number;
  tonnageKg: number;
  notes?: string;
}

export interface ExerciseLongitudinalSnapshot {
  exerciseName: string;
  muscleGroup: string;
  sessionsCount: number;
  firstObservedDate: string;
  lastObservedDate: string;
  /** Strictly observed values from logged sessions */
  observedBest1RM: number;
  observedRecent1RM: number;
  observedBaseline1RM: number;
  observedDeltaPct: number;
  observedLatestWeightKg: number;
  observedLatestReps: number;
  observedLatestSets: number;
  observedLatestHoldSeconds: number;
  observedAverageRpe: number | null;
  /** Explicitly projected trend (NOT an observed achievement) */
  projected4Session1RM: number | null;
  regressionSlopePerSession: number;
  regressionRSquared: number;
  state: LongitudinalAdaptationState;
  stateLabel: string;
  confidence: ConfidenceTier;
  explanation: string;
  recentPoints: ExerciseSessionPoint[];
}

export interface Window8WeeksSummary {
  sessionsCount: number;
  weeklyTargetDays: number | null;
  weeklyTargetConfigured: boolean;
  expectedSessions: number | null;
  adherencePct: number | null;
  tonnageKg: number;
  estimatedEffectiveSetsTotal: number;
  weeklyFrequencyAvg: number;
  fatiguedSessionsCount: number;
  fatigueRatioPct: number;
  weeklySetsAverageByMuscle: Record<string, number>;
}

export interface DiscomfortFlag {
  dateKey: string;
  source: 'attendance' | 'lift';
  exerciseName?: string;
  excerpt: string;
  severity: 'acute_pain' | 'mild_discomfort';
}

export interface AthleteLongitudinalAnalysis {
  referenceDateKey: string;
  overallState: LongitudinalAdaptationState;
  overallStateLabel: string;
  confidence: ConfidenceTier;
  window8Weeks: Window8WeeksSummary;
  current7dSessionsCount: number;
  current7dSetsByMuscle: Record<string, number>;
  acwr: {
    acuteLoad7d: number;
    chronicLoad28d: number;
    ratio: number | null;
    status: string;
    warnings: string[];
  };
  bodyweightTrend: {
    latestKg: number | null;
    delta4WeeksKg: number | null;
    observationsCount: number;
  };
  exercises: ExerciseLongitudinalSnapshot[];
  discomfortFlags: DiscomfortFlag[];
  observedSummary: string;
  projectedTrendNote: string;
  missingDataNotices: string[];
}

const ACUTE_PAIN_REGEX =
  /\b(pinchazo|dolor agudo|chasquido|calambre fuerte|desgarro|no puedo mover|bloqueo articular|inflamacion aguda|lesion|me duele mucho)\b/i;
const MILD_DISCOMFORT_REGEX =
  /\b(molestia|dolor|tendon|hombro cargado|codo cargado|lumbar cargada|rodilla molesta|muneca molesta|sobrecarga)\b/i;

function parseDateKeyToMs(dateKey: string): number {
  const m = String(dateKey || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return 0;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

function formatMsToDateKey(ms: number): string {
  const d = new Date(ms);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getReferenceDateMs(logs: AttendanceLog[], liftLogs: LiftLog[], referenceDateKey?: string): number {
  if (referenceDateKey) {
    const parsed = parseDateKeyToMs(referenceDateKey);
    if (parsed > 0) return parsed;
  }
  let latest = 0;
  for (const l of logs) latest = Math.max(latest, parseDateKeyToMs(l.dateKey));
  for (const l of liftLogs) latest = Math.max(latest, parseDateKeyToMs(l.dateKey));
  if (latest > 0) return latest;
  const now = new Date();
  return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
}

function normalizeName(name: string): string {
  return String(name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function computeLiftPoint(lift: LiftLog): ExerciseSessionPoint {
  const effectiveWeight =
    (lift.weightKg || 0) > 0 ? lift.weightKg : Math.max(0, lift.addedLoadKg || 0);
  const oneRm =
    effectiveWeight > 0 && lift.reps > 0
      ? estimate1RM({
          weightKg: effectiveWeight,
          reps: lift.reps,
          rpe: lift.rpe,
          rir: lift.rir,
        }).value.selected1RM
      : 0;
  const tonnageKg = roundTo(effectiveWeight * Math.max(1, lift.sets) * Math.max(1, lift.reps), 1);

  return {
    dateKey: lift.dateKey,
    weightKg: effectiveWeight,
    reps: lift.reps,
    sets: lift.sets,
    rpe: lift.rpe,
    rir: lift.rir,
    durationSeconds: lift.durationSeconds,
    estimated1RM: oneRm,
    tonnageKg,
    notes: lift.notes,
  };
}

function classifyExerciseHistory(
  exerciseName: string,
  muscleGroup: string,
  rawPoints: ExerciseSessionPoint[]
): ExerciseLongitudinalSnapshot {
  const points = [...rawPoints].sort(
    (a, b) => parseDateKeyToMs(a.dateKey) - parseDateKeyToMs(b.dateKey)
  );
  const n = points.length;
  const first = points[0];
  const latest = points[n - 1];

  const metricValues = points.map((p) =>
    p.estimated1RM > 0
      ? p.estimated1RM
      : p.durationSeconds && p.durationSeconds > 0
        ? p.durationSeconds
        : p.reps * Math.max(1, p.sets)
  );
  const stats = calculateDescriptiveStats(metricValues).value;
  const best1RM = roundTo(Math.max(...points.map((p) => p.estimated1RM)), 1);
  const recent1RM = roundTo(latest.estimated1RM, 1);
  const baseline1RM = roundTo(first.estimated1RM, 1);

  const baselineVal = metricValues[0] || 0;
  const latestVal = metricValues[n - 1] || 0;
  const deltaPct =
    baselineVal > 0 ? roundTo(((latestVal - baselineVal) / baselineVal) * 100, 1) : 0;

  const rpes = points.map((p) => p.rpe).filter((v): v is number => typeof v === 'number' && v > 0);
  const avgRpe = rpes.length > 0 ? roundTo(rpes.reduce((a, b) => a + b, 0) / rpes.length, 1) : null;

  const reg = calculateLinearRegression(metricValues.map((y, idx) => ({ x: idx + 1, y })));
  const slope = reg.value.slope;
  const r2 = reg.value.rSquared;

  let state: LongitudinalAdaptationState = 'insufficient_data';
  let confidence: ConfidenceTier = 'baja';
  let explanation = '';

  if (n < 2) {
    state = 'insufficient_data';
    confidence = 'baja';
    explanation = `Solo existe ${n} registro de ${exerciseName}; se necesitan al menos 2–3 sesiones para evaluar tendencia real.`;
  } else if (n === 2) {
    const diffPct = baselineVal > 0 ? ((latestVal - baselineVal) / baselineVal) * 100 : 0;
    confidence = 'baja';
    if (diffPct >= 2.5) {
      state = 'real_progression';
      explanation = `Mejora inicial observada de +${roundTo(diffPct, 1)}% en 2 sesiones; pendiente confirmar en una 3.ª sesión.`;
    } else if (diffPct <= -5) {
      state = 'isolated_dip';
      explanation = `Caída aislada de ${roundTo(diffPct, 1)}% en la última sesión. Nunca se penaliza 1 sola sesión mala sin confirmar tendencia.`;
    } else {
      state = 'normal_variation';
      explanation = `Estabilidad normal entre las 2 sesiones registradas (${roundTo(diffPct, 1)}%).`;
    }
  } else {
    confidence = n >= 5 ? 'alta' : 'media';
    const prevSlice = metricValues.slice(0, -1);
    const prevMean = prevSlice.reduce((a, b) => a + b, 0) / prevSlice.length;
    const prev2 = metricValues[n - 2];
    const prev3 = metricValues[n - 3];

    const lastDropVsPrevPct = prev2 > 0 ? ((latestVal - prev2) / prev2) * 100 : 0;
    const prevDropVsPrev3Pct = prev3 > 0 ? ((prev2 - prev3) / prev3) * 100 : 0;
    const recent3 = metricValues.slice(-3);
    const recent3SpreadPct =
      prevMean > 0 ? ((Math.max(...recent3) - Math.min(...recent3)) / prevMean) * 100 : 0;
    const recentRpes = points
      .slice(-3)
      .map((p) => p.rpe)
      .filter((v): v is number => typeof v === 'number');
    const highChronicRpe = recentRpes.length >= 2 && recentRpes.every((r) => r >= 9);

    if (lastDropVsPrevPct <= -4 && prevDropVsPrev3Pct <= -3) {
      state = highChronicRpe ? 'insufficient_recovery' : 'sustained_decline';
      explanation = highChronicRpe
        ? `Descenso en 2 sesiones consecutivas con RPE ≥ 9: señal clara de recuperación insuficiente en ${exerciseName}.`
        : `Descenso sostenido en 2 sesiones consecutivas (${roundTo(lastDropVsPrevPct, 1)}% reciente); requiere ajuste controlado.`;
    } else if (lastDropVsPrevPct <= -5 && prevDropVsPrev3Pct >= -2) {
      state = 'isolated_dip';
      explanation = `Caída puntual solo en la última sesión (${roundTo(lastDropVsPrevPct, 1)}%) tras sesiones estables/positivas; mantener plan y reevaluar en la próxima sesión.`;
    } else if (slope > 0 && deltaPct >= 2.5) {
      state = 'real_progression';
      explanation = `Progresión real observada (+${deltaPct}% en ${n} sesiones, pendiente +${roundTo(slope, 2)}/sesión, R²=${roundTo(r2, 2)}).`;
    } else if (n >= 4 && recent3SpreadPct <= 2.2 && Math.abs(slope) <= Math.max(0.25, stats.mean * 0.005)) {
      state = 'plateau';
      explanation = `Estancamiento real detectado: las últimas 3+ sesiones variaron menos del ${roundTo(recent3SpreadPct, 1)}% sin mejora neta.`;
    } else {
      state = 'normal_variation';
      explanation = `Variación normal de rendimiento (${deltaPct >= 0 ? '+' : ''}${deltaPct}% acumulado en ${n} sesiones, CV ${stats.coefficientOfVariationPct ?? 0}%).`;
    }
  }

  const projected4Session1RM =
    n >= 3 && recent1RM > 0
      ? roundTo(Math.max(recent1RM * 0.85, Math.min(recent1RM * 1.18, reg.value.intercept + reg.value.slope * (n + 4))), 1)
      : null;

  return {
    exerciseName,
    muscleGroup,
    sessionsCount: n,
    firstObservedDate: first.dateKey,
    lastObservedDate: latest.dateKey,
    observedBest1RM: best1RM,
    observedRecent1RM: recent1RM,
    observedBaseline1RM: baseline1RM,
    observedDeltaPct: deltaPct,
    observedLatestWeightKg: latest.weightKg,
    observedLatestReps: latest.reps,
    observedLatestSets: latest.sets,
    observedLatestHoldSeconds: latest.durationSeconds ?? 0,
    observedAverageRpe: avgRpe,
    projected4Session1RM,
    regressionSlopePerSession: roundTo(slope, 3),
    regressionRSquared: roundTo(r2, 3),
    state,
    stateLabel: ADAPTATION_STATE_LABELS[state],
    confidence,
    explanation,
    recentPoints: points.slice(-6),
  };
}

export function analyzeAthleteLongitudinalProgress(input: {
  profile?: Partial<UserProfile> | null;
  routines?: WorkoutRoutine[];
  logs: AttendanceLog[];
  liftLogs: LiftLog[];
  weightLogs?: WeightLog[];
  weeklyTargetDays?: number;
  referenceDateKey?: string;
}): AthleteLongitudinalAnalysis {
  const { logs, liftLogs, weightLogs = [] } = input;
  const rawWeeklyTarget = input.weeklyTargetDays ?? input.profile?.weeklyTargetDays;
  const targetWeeklyDays: number | null =
    typeof rawWeeklyTarget === 'number' && Number.isFinite(rawWeeklyTarget) && rawWeeklyTarget > 0
      ? Math.max(1, Math.min(7, Math.round(rawWeeklyTarget)))
      : null;

  const refMs = getReferenceDateMs(logs, liftLogs, input.referenceDateKey);
  const referenceDateKey = formatMsToDateKey(refMs);
  const DAY_MS = 86_400_000;
  const start8wMs = refMs - 55 * DAY_MS;
  const start7dMs = refMs - 6 * DAY_MS;

  const logs8w = logs.filter((l) => {
    const ms = parseDateKeyToMs(l.dateKey);
    return ms >= start8wMs && ms <= refMs;
  });
  const lifts8w = liftLogs.filter((l) => {
    const ms = parseDateKeyToMs(l.dateKey);
    return ms >= start8wMs && ms <= refMs;
  });
  const lifts7d = liftLogs.filter((l) => {
    const ms = parseDateKeyToMs(l.dateKey);
    return ms >= start7dMs && ms <= refMs;
  });
  const logs7d = logs.filter((l) => {
    const ms = parseDateKeyToMs(l.dateKey);
    return ms >= start7dMs && ms <= refMs;
  });

  // Extract discomfort / pain flags safely from notes
  const discomfortFlags: DiscomfortFlag[] = [];
  for (const log of logs8w) {
    if (!log.notes) continue;
    if (ACUTE_PAIN_REGEX.test(log.notes)) {
      discomfortFlags.push({
        dateKey: log.dateKey,
        source: 'attendance',
        excerpt: log.notes.slice(0, 140),
        severity: 'acute_pain',
      });
    } else if (MILD_DISCOMFORT_REGEX.test(log.notes)) {
      discomfortFlags.push({
        dateKey: log.dateKey,
        source: 'attendance',
        excerpt: log.notes.slice(0, 140),
        severity: 'mild_discomfort',
      });
    }
  }
  for (const lift of lifts8w) {
    if (!lift.notes) continue;
    if (ACUTE_PAIN_REGEX.test(lift.notes)) {
      discomfortFlags.push({
        dateKey: lift.dateKey,
        source: 'lift',
        exerciseName: lift.exerciseName,
        excerpt: lift.notes.slice(0, 140),
        severity: 'acute_pain',
      });
    } else if (MILD_DISCOMFORT_REGEX.test(lift.notes)) {
      discomfortFlags.push({
        dateKey: lift.dateKey,
        source: 'lift',
        exerciseName: lift.exerciseName,
        excerpt: lift.notes.slice(0, 140),
        severity: 'mild_discomfort',
      });
    }
  }
  discomfortFlags.sort((a, b) => parseDateKeyToMs(b.dateKey) - parseDateKeyToMs(a.dateKey));

  // Build daily load array across last 28 days for EWMA ACWR
  const dailyLoadMap = new Map<string, number>();
  for (const log of logs8w) {
    const base = Math.max(15, log.durationMinutes || 45);
    const mult =
      log.feeling === 'fatigado' ? 1.35 : log.feeling === 'exigente' ? 1.15 : log.feeling === 'ligero' ? 0.8 : 1.0;
    dailyLoadMap.set(log.dateKey, (dailyLoadMap.get(log.dateKey) ?? 0) + base * mult);
  }
  for (const lift of lifts8w) {
    const loadUnits = Math.max(4, lift.sets * (lift.rpe ? lift.rpe / 2 : 3.5));
    dailyLoadMap.set(lift.dateKey, (dailyLoadMap.get(lift.dateKey) ?? 0) + loadUnits);
  }

  const dailyLoads28: number[] = [];
  for (let d = 27; d >= 0; d -= 1) {
    const key = formatMsToDateKey(refMs - d * DAY_MS);
    dailyLoads28.push(roundTo(dailyLoadMap.get(key) ?? 0, 1));
  }
  const activeDaysIn28 = dailyLoads28.filter((v) => v > 0).length;
  const acwrRes = calculateLoadFatigueACWR(activeDaysIn28 >= 3 ? dailyLoads28 : []);

  // Group lifts by normalized exercise name
  const grouped = new Map<string, { displayName: string; muscleGroup: string; points: ExerciseSessionPoint[] }>();
  for (const lift of liftLogs) {
    const key = normalizeName(lift.exerciseName);
    if (!key) continue;
    const existing = grouped.get(key);
    const point = computeLiftPoint(lift);
    if (existing) {
      existing.points.push(point);
    } else {
      grouped.set(key, {
        displayName: lift.exerciseName,
        muscleGroup: lift.muscleGroup || 'fullbody',
        points: [point],
      });
    }
  }

  const exercises: ExerciseLongitudinalSnapshot[] = Array.from(grouped.values())
    .map((entry) => classifyExerciseHistory(entry.displayName, entry.muscleGroup, entry.points))
    .sort((a, b) => b.sessionsCount - a.sessionsCount || b.observedRecent1RM - a.observedRecent1RM);

  // Weekly sets & effective sets in 8 weeks and current 7 days
  const sets8wByMuscle: Record<string, number> = {};
  let totalTonnage8w = 0;
  const flatSets8w: Array<{ reps: number; rir?: number; rpe?: number }> = [];
  for (const lift of lifts8w) {
    const mg = lift.muscleGroup || 'otros';
    sets8wByMuscle[mg] = (sets8wByMuscle[mg] ?? 0) + Math.max(0, lift.sets || 0);
    totalTonnage8w += (lift.weightKg || lift.addedLoadKg || 0) * Math.max(1, lift.sets) * Math.max(1, lift.reps);
    for (let s = 0; s < Math.min(20, Math.max(0, lift.sets || 0)); s += 1) {
      flatSets8w.push({ reps: lift.reps, rpe: lift.rpe, rir: lift.rir });
    }
  }
  const effectiveSetsRes = estimateEffectiveHypertrophySets(flatSets8w);

  const current7dSetsByMuscle: Record<string, number> = {};
  for (const lift of lifts7d) {
    const mg = lift.muscleGroup || 'otros';
    current7dSetsByMuscle[mg] = (current7dSetsByMuscle[mg] ?? 0) + Math.max(0, lift.sets || 0);
  }

  // Unique training days across attendance + lifts in 8w
  const uniqueDays8w = new Set<string>([...logs8w.map((l) => l.dateKey), ...lifts8w.map((l) => l.dateKey)]);
  const uniqueDays7d = new Set<string>([...logs7d.map((l) => l.dateKey), ...lifts7d.map((l) => l.dateKey)]);
  const sessionsCount8w = uniqueDays8w.size;
  const expectedSessions8w: number | null = targetWeeklyDays !== null ? targetWeeklyDays * 8 : null;
  const adherencePct: number | null =
    expectedSessions8w !== null
      ? roundTo(Math.min(100, (sessionsCount8w / Math.max(1, expectedSessions8w)) * 100), 1)
      : null;

  const activeWeeksSpan = (() => {
    const allMs = Array.from(uniqueDays8w).map(parseDateKeyToMs).filter((m) => m > 0);
    if (allMs.length === 0) return 1;
    const spanDays = Math.max(7, Math.ceil((refMs - Math.min(...allMs)) / DAY_MS) + 1);
    return Math.min(8, Math.max(1, spanDays / 7));
  })();

  const weeklySetsAverageByMuscle: Record<string, number> = {};
  for (const [mg, total] of Object.entries(sets8wByMuscle)) {
    weeklySetsAverageByMuscle[mg] = roundTo(total / activeWeeksSpan, 1);
  }

  const fatiguedSessionsCount = logs8w.filter((l) => l.feeling === 'fatigado').length;
  const fatigueRatioPct =
    logs8w.length > 0 ? roundTo((fatiguedSessionsCount / logs8w.length) * 100, 1) : 0;

  // Bodyweight trend
  const sortedWeights = [...weightLogs]
    .filter((w) => Number.isFinite(w.weightKg) && w.weightKg > 0)
    .sort((a, b) => parseDateKeyToMs(a.dateKey) - parseDateKeyToMs(b.dateKey));
  const latestWeightKg = sortedWeights.length > 0 ? sortedWeights[sortedWeights.length - 1].weightKg : null;
  const olderWeights = sortedWeights.filter((w) => parseDateKeyToMs(w.dateKey) <= refMs - 21 * DAY_MS);
  const delta4WeeksKg =
    latestWeightKg !== null && olderWeights.length > 0
      ? roundTo(latestWeightKg - olderWeights[olderWeights.length - 1].weightKg, 2)
      : null;

  // Classify overall state cleanly with strict scientific separation
  const missingDataNotices: string[] = [];
  if (sessionsCount8w < 3) {
    missingDataNotices.push('Menos de 3 sesiones registradas en las últimas 8 semanas.');
  }
  if (lifts8w.length === 0) {
    missingDataNotices.push('No hay registros de cargas/series (LiftLogs) en las últimas 8 semanas.');
  }
  if (targetWeeklyDays === null) {
    missingDataNotices.push(
      'Frecuencia semanal objetivo no configurada en tu perfil; no se asume un objetivo predeterminado.'
    );
  }
  if (sortedWeights.length === 0) {
    missingDataNotices.push('Sin registros de peso corporal reciente.');
  }

  const progressingCount = exercises.filter((e) => e.state === 'real_progression').length;
  const decliningCount = exercises.filter(
    (e) => e.state === 'sustained_decline' || e.state === 'insufficient_recovery'
  ).length;
  const plateauCount = exercises.filter((e) => e.state === 'plateau').length;
  const isolatedDipCount = exercises.filter((e) => e.state === 'isolated_dip').length;
  const recoveryIssueCount = exercises.filter((e) => e.state === 'insufficient_recovery').length;

  let overallState: LongitudinalAdaptationState = 'insufficient_data';
  let confidence: ConfidenceTier = 'baja';

  const sum7dLoad = dailyLoads28.slice(-7).reduce((a, b) => a + b, 0);
  const avgWeekly28dLoad = dailyLoads28.reduce((a, b) => a + b, 0) / 4;
  const weeklyLoadSpikeRatio = avgWeekly28dLoad > 0 ? sum7dLoad / avgWeekly28dLoad : 1;

  if (sessionsCount8w < 2 && lifts8w.length < 2) {
    overallState = 'insufficient_data';
    confidence = 'baja';
  } else if (
    (acwrRes.value.acwr !== null &&
      acwrRes.value.acwr > 1.45 &&
      (weeklyLoadSpikeRatio >= 1.4 || fatigueRatioPct >= 25)) ||
    (logs8w.length >= 4 && fatigueRatioPct >= 45)
  ) {
    overallState = recoveryIssueCount > 0 ? 'insufficient_recovery' : 'accumulated_fatigue';
    confidence = logs8w.length >= 6 ? 'alta' : 'media';
  } else if (recoveryIssueCount > 0) {
    overallState = 'insufficient_recovery';
    confidence = 'media';
  } else if (decliningCount >= 2 || (decliningCount >= 1 && progressingCount === 0)) {
    overallState = 'sustained_decline';
    confidence = exercises.length >= 2 ? 'media' : 'baja';
  } else if (
    sessionsCount8w >= 2 &&
    activeWeeksSpan >= 2 &&
    adherencePct !== null &&
    adherencePct < 45
  ) {
    overallState = 'low_adherence';
    confidence = 'media';
  } else if (progressingCount > 0 && progressingCount >= plateauCount) {
    overallState = 'real_progression';
    confidence = sessionsCount8w >= 8 && lifts8w.length >= 6 ? 'alta' : 'media';
  } else if (plateauCount > 0) {
    overallState = 'plateau';
    confidence = 'media';
  } else if (isolatedDipCount > 0 && progressingCount === 0) {
    overallState = 'isolated_dip';
    confidence = 'media';
  } else {
    overallState = 'normal_variation';
    confidence = sessionsCount8w >= 6 ? 'media' : 'baja';
  }

  const adherenceText =
    adherencePct !== null ? `adherencia ${adherencePct}%` : 'sin meta semanal definida';
  const observedSummary =
    overallState === 'insufficient_data'
      ? `Datos observados insuficientes (${sessionsCount8w} sesiones en las últimas 8 semanas). Registra 2–3 entrenamientos con peso, repeticiones y sensaciones para activar inferencias con confianza.`
      : `Observado (últimas 8 semanas): ${sessionsCount8w} sesiones (${roundTo(sessionsCount8w / activeWeeksSpan, 1)}/sem, ${adherenceText}), ${roundTo(totalTonnage8w, 0)} kg de tonelaje, ${effectiveSetsRes.value.estimatedEffectiveSets} series efectivas estimadas y ${fatiguedSessionsCount} sesiones fatigadas (${fatigueRatioPct}%). Estado global: ${ADAPTATION_STATE_LABELS[overallState]}.`;

  const topProjected = exercises.find((e) => e.projected4Session1RM !== null);
  const projectedTrendNote = topProjected
    ? `Tendencia proyectada (estimación, NO resultado observado): en ${topProjected.exerciseName}, si mantienes la pendiente actual (${topProjected.regressionSlopePerSession >= 0 ? '+' : ''}${topProjected.regressionSlopePerSession}/sesión), el modelo lineal proyecta ~${topProjected.projected4Session1RM} kg de 1RM estimado en ~4 sesiones.`
    : 'Sin proyección cuantitativa: se requieren al menos 3 registros longitudinales en un mismo ejercicio para proyectar tendencia.';

  return {
    referenceDateKey,
    overallState,
    overallStateLabel: ADAPTATION_STATE_LABELS[overallState],
    confidence,
    window8Weeks: {
      sessionsCount: sessionsCount8w,
      weeklyTargetDays: targetWeeklyDays,
      weeklyTargetConfigured: targetWeeklyDays !== null,
      expectedSessions: expectedSessions8w,
      adherencePct,
      tonnageKg: roundTo(totalTonnage8w, 1),
      estimatedEffectiveSetsTotal: effectiveSetsRes.value.estimatedEffectiveSets,
      weeklyFrequencyAvg: roundTo(sessionsCount8w / activeWeeksSpan, 1),
      fatiguedSessionsCount,
      fatigueRatioPct,
      weeklySetsAverageByMuscle,
    },
    current7dSessionsCount: uniqueDays7d.size,
    current7dSetsByMuscle,
    acwr: {
      acuteLoad7d: acwrRes.value.acuteLoad7d,
      chronicLoad28d: acwrRes.value.chronicLoad28d,
      ratio: acwrRes.value.acwr,
      status: acwrRes.value.status,
      warnings: acwrRes.warnings,
    },
    bodyweightTrend: {
      latestKg: latestWeightKg,
      delta4WeeksKg,
      observationsCount: sortedWeights.length,
    },
    exercises,
    discomfortFlags,
    observedSummary,
    projectedTrendNote,
    missingDataNotices,
  };
}
