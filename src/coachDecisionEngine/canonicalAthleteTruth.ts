import type {
  AlbaCoachMemory,
  AttendanceLog,
  FitnessGoal,
  FitnessLevel,
  LiftLog,
  TrainingProgramRecord,
  UserProfile,
  WeightLog,
  WorkoutRoutine,
} from '../types.js';
import { getExerciseAnatomicalMap } from '../anatomyEngine/index.js';
import { estimate1RM, roundTo } from '../sportsMath/index.js';

export interface MuscleParticipationCoefficients {
  agonist: number;
  synergist: number;
  stabilizer: number;
  isConfigurableEstimate: true;
  note: string;
}

export const DEFAULT_MUSCLE_PARTICIPATION_COEFFICIENTS: MuscleParticipationCoefficients = {
  agonist: 1.0,
  synergist: 0.5,
  stabilizer: 0.25,
  isConfigurableEstimate: true,
  note: 'Coeficientes orientativos configurables (agonista 1.0, sinergista 0.5, estabilizador 0.25); son una estimación práctica de volumen y no una medición fisiológica directa de hipertrofia.',
};

export interface WindowMetrics {
  windowDays: 7 | 28 | 56 | 84;
  startDateKey: string;
  endDateKey: string;
  sessionsCount: number;
  liftLogsCount: number;
  totalSets: number;
  totalReps: number;
  totalHoldSeconds: number;
  tonnageKg: number;
}

export interface ExerciseChronologicalSummary {
  exerciseName: string;
  normalizedKey: string;
  muscleGroup: string;
  sessionsCount: number;
  firstDateKey: string;
  lastDateKey: string;
  lastValidLog: LiftLog;
  recentLogs: LiftLog[];
  bestHistorical1RM: number;
  recent1RM: number;
  bestHoldSeconds: number;
  averageRpe: number | null;
}

export interface WeightedMuscleVolumeEntry {
  muscleOrGroup: string;
  directSets: number;
  synergistWeightedSets: number;
  stabilizerWeightedSets: number;
  totalWeightedSets: number;
}

export interface CanonicalAthleteTruth {
  schemaVersion: '2.1.0';
  uid: string;
  referenceDateKey: string;
  timeZone: string;
  profile: {
    displayName: string;
    goal: FitnessGoal | null;
    level: FitnessLevel | null;
    weeklyTargetDays: number | null;
    heightCm: number | null;
    age: number | null;
    sex: 'male' | 'female' | null;
    equipment: string[];
    jointLimitations: string[];
    preferredExercises: string[];
    avoidedExercises: string[];
  };
  activeProgram: TrainingProgramRecord | null;
  programVersion: number;
  allPrograms: TrainingProgramRecord[];
  routines: WorkoutRoutine[];
  programLinkedRoutines: WorkoutRoutine[];
  standaloneTemplateRoutines: WorkoutRoutine[];
  chronologicalAttendanceLogs: AttendanceLog[];
  chronologicalLiftLogs: LiftLog[];
  chronologicalWeightLogs: WeightLog[];
  timeWindows: {
    d7: WindowMetrics;
    d28: WindowMetrics;
    d56: WindowMetrics;
    d84: WindowMetrics;
  };
  exerciseChronology: ExerciseChronologicalSummary[];
  muscleVolumeModel: {
    coefficients: MuscleParticipationCoefficients;
    last7Days: WeightedMuscleVolumeEntry[];
    weeklyAverageLast56Days: WeightedMuscleVolumeEntry[];
  };
  missingData: string[];
  dataIntegrity: {
    filteredForeignUidCount: number;
    deduplicatedAttendanceCount: number;
    deduplicatedLiftCount: number;
    invalidRecordsDroppedCount: number;
    usedSyntheticRecords: false;
  };
}

function normalizeText(value: string): string {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function isValidDateKey(dateKey: unknown): dateKey is string {
  return typeof dateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateKey);
}

export function parseDateKeyUtcMs(dateKey: string): number {
  const m = dateKey.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return 0;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

export function formatUtcMsToDateKey(ms: number): string {
  const d = new Date(ms);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getLocalTodayDateKey(timeZone?: string): string {
  try {
    const tz = timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // Fallback to local clock
  }
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function computeWindowMetrics(
  windowDays: 7 | 28 | 56 | 84,
  refMs: number,
  attendance: AttendanceLog[],
  lifts: LiftLog[]
): WindowMetrics {
  const DAY_MS = 86_400_000;
  const startMs = refMs - (windowDays - 1) * DAY_MS;
  const startDateKey = formatUtcMsToDateKey(startMs);
  const endDateKey = formatUtcMsToDateKey(refMs);

  const inAtt = attendance.filter((a) => {
    const ms = parseDateKeyUtcMs(a.dateKey);
    return ms >= startMs && ms <= refMs;
  });
  const inLifts = lifts.filter((l) => {
    const ms = parseDateKeyUtcMs(l.dateKey);
    return ms >= startMs && ms <= refMs;
  });

  const uniqueDays = new Set<string>([...inAtt.map((a) => a.dateKey), ...inLifts.map((l) => l.dateKey)]);
  let totalSets = 0;
  let totalReps = 0;
  let totalHoldSeconds = 0;
  let tonnageKg = 0;

  for (const lift of inLifts) {
    const sets = Math.max(1, lift.sets || 1);
    const reps = Math.max(0, lift.reps || 0);
    const load = (lift.weightKg || 0) > 0 ? lift.weightKg : Math.max(0, lift.addedLoadKg || 0);
    totalSets += sets;
    totalReps += sets * reps;
    totalHoldSeconds += Math.max(0, lift.durationSeconds || 0) * sets;
    tonnageKg += load * sets * Math.max(1, reps);
  }

  return {
    windowDays,
    startDateKey,
    endDateKey,
    sessionsCount: uniqueDays.size,
    liftLogsCount: inLifts.length,
    totalSets,
    totalReps,
    totalHoldSeconds: roundTo(totalHoldSeconds, 1),
    tonnageKg: roundTo(tonnageKg, 1),
  };
}

function computeWeightedMuscleVolume(
  lifts: LiftLog[],
  coefficients: MuscleParticipationCoefficients,
  divisorWeeks = 1
): WeightedMuscleVolumeEntry[] {
  const map = new Map<
    string,
    { direct: number; synergist: number; stabilizer: number }
  >();

  const add = (key: string, field: 'direct' | 'synergist' | 'stabilizer', amount: number) => {
    if (!key || amount <= 0) return;
    const prev = map.get(key) || { direct: 0, synergist: 0, stabilizer: 0 };
    prev[field] += amount;
    map.set(key, prev);
  };

  for (const lift of lifts) {
    const sets = Math.max(1, lift.sets || 1);
    const anat = getExerciseAnatomicalMap(lift.exerciseName);
    if (anat) {
      for (const m of anat.agonists) {
        add(m.anatomicalName.split('(')[0].trim(), 'direct', sets * coefficients.agonist);
      }
      for (const m of anat.synergists) {
        add(m.anatomicalName.split('(')[0].trim(), 'synergist', sets * coefficients.synergist);
      }
      for (const m of anat.stabilizers.slice(0, 3)) {
        add(m.anatomicalName.split('(')[0].trim(), 'stabilizer', sets * coefficients.stabilizer);
      }
    } else if (lift.muscleGroup) {
      add(lift.muscleGroup, 'direct', sets * coefficients.agonist);
    }
  }

  const safeDiv = Math.max(1, divisorWeeks);
  return Array.from(map.entries())
    .map(([muscleOrGroup, v]) => {
      const directSets = roundTo(v.direct / safeDiv, 1);
      const synergistWeightedSets = roundTo(v.synergist / safeDiv, 1);
      const stabilizerWeightedSets = roundTo(v.stabilizer / safeDiv, 1);
      return {
        muscleOrGroup,
        directSets,
        synergistWeightedSets,
        stabilizerWeightedSets,
        totalWeightedSets: roundTo(
          directSets + synergistWeightedSets + stabilizerWeightedSets,
          1
        ),
      };
    })
    .sort((a, b) => b.totalWeightedSets - a.totalWeightedSets);
}

/**
 * Builds the canonical, UID-isolated, chronologically preserved single source of truth
 * for Entrenamiento, Progreso, and Alba Intelligence.
 * NEVER fabricates synthetic sessions or silently assumes a missing training goal.
 */
export function buildCanonicalAthleteTruth(input: {
  uid?: string;
  profile?: Partial<UserProfile> | null;
  trainingPrograms?: TrainingProgramRecord[];
  routines?: WorkoutRoutine[];
  attendanceLogs?: AttendanceLog[];
  liftLogs?: LiftLog[];
  weightLogs?: WeightLog[];
  coachMemory?: AlbaCoachMemory | null;
  referenceDateKey?: string;
  timeZone?: string;
  muscleCoefficients?: Partial<MuscleParticipationCoefficients>;
}): CanonicalAthleteTruth {
  const expectedUid = (input.uid || input.profile?.uid || '').trim();
  const timeZone =
    input.timeZone ||
    (typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone : 'UTC') ||
    'UTC';

  const coefficients: MuscleParticipationCoefficients = {
    ...DEFAULT_MUSCLE_PARTICIPATION_COEFFICIENTS,
    ...(input.muscleCoefficients || {}),
    isConfigurableEstimate: true,
  };

  let filteredForeignUidCount = 0;
  let deduplicatedAttendanceCount = 0;
  let deduplicatedLiftCount = 0;
  let invalidRecordsDroppedCount = 0;

  const belongsToUser = (recordUserId?: string): boolean => {
    if (!expectedUid) return true;
    const normalizedRecordUid = typeof recordUserId === 'string' ? recordUserId.trim() : '';
    if (!normalizedRecordUid) {
      invalidRecordsDroppedCount += 1;
      return false;
    }
    if (normalizedRecordUid !== expectedUid) {
      filteredForeignUidCount += 1;
      return false;
    }
    return true;
  };

  const isTaggedTestRecord = (record: unknown): boolean => {
    const rec = record as Record<string, unknown> | null | undefined;
    return Boolean(rec?.isTestData === true || rec?.recordOrigin === 'test');
  };

  // 1. Deduplicate & validate AttendanceLogs chronologically (ascending)
  const seenAttKeys = new Set<string>();
  const chronologicalAttendanceLogs: AttendanceLog[] = [];
  for (const log of input.attendanceLogs || []) {
    if (!belongsToUser(log.userId)) continue;
    if (!isValidDateKey(log.dateKey) || isTaggedTestRecord(log)) {
      invalidRecordsDroppedCount += 1;
      continue;
    }
    const dedupKey = `${log.id || ''}|${log.dateKey}|${normalizeText(log.routineName || '')}`;
    if (seenAttKeys.has(dedupKey)) {
      deduplicatedAttendanceCount += 1;
      continue;
    }
    seenAttKeys.add(dedupKey);
    chronologicalAttendanceLogs.push(log);
  }
  chronologicalAttendanceLogs.sort((a, b) => a.dateKey.localeCompare(b.dateKey));

  // 2. Deduplicate & validate LiftLogs chronologically (ascending) — preserving EVERY original field
  const seenLiftKeys = new Set<string>();
  const chronologicalLiftLogs: LiftLog[] = [];
  for (const lift of input.liftLogs || []) {
    if (!belongsToUser(lift.userId)) continue;
    if (
      !isValidDateKey(lift.dateKey) ||
      !lift.exerciseName?.trim() ||
      isTaggedTestRecord(lift)
    ) {
      invalidRecordsDroppedCount += 1;
      continue;
    }
    const hasValidPerformance =
      (Number.isFinite(lift.reps) && lift.reps > 0) ||
      (Number.isFinite(lift.durationSeconds) && (lift.durationSeconds ?? 0) > 0);
    if (!hasValidPerformance) {
      invalidRecordsDroppedCount += 1;
      continue;
    }
    const dedupKey = lift.id
      ? `id:${lift.id}`
      : `${lift.dateKey}|${normalizeText(lift.exerciseName)}|${lift.weightKg}|${lift.sets}|${lift.reps}|${lift.durationSeconds || 0}`;
    if (seenLiftKeys.has(dedupKey)) {
      deduplicatedLiftCount += 1;
      continue;
    }
    seenLiftKeys.add(dedupKey);
    chronologicalLiftLogs.push(lift);
  }
  chronologicalLiftLogs.sort((a, b) => a.dateKey.localeCompare(b.dateKey));

  // 3. Deduplicate WeightLogs
  const seenWeightDates = new Set<string>();
  const chronologicalWeightLogs: WeightLog[] = [];
  for (const w of input.weightLogs || []) {
    if (!belongsToUser(w.userId)) continue;
    if (!isValidDateKey(w.dateKey) || !Number.isFinite(w.weightKg) || w.weightKg <= 0) {
      invalidRecordsDroppedCount += 1;
      continue;
    }
    const key = w.id || `${w.dateKey}:${w.weightKg}`;
    if (seenWeightDates.has(key)) continue;
    seenWeightDates.add(key);
    chronologicalWeightLogs.push(w);
  }
  chronologicalWeightLogs.sort((a, b) => a.dateKey.localeCompare(b.dateKey));

  // 4. Filter Programs & Routines by UID ownership
  const allPrograms = (input.trainingPrograms || []).filter((p) => belongsToUser(p.userId));
  const activeProgram =
    allPrograms.find((p) => p.status === 'active') ||
    allPrograms.find((p) => p.status !== 'archived') ||
    null;

  const seenRoutineIds = new Set<string>();
  const routines: WorkoutRoutine[] = [];
  for (const r of input.routines || []) {
    if (!belongsToUser(r.userId)) continue;
    if (!r.id || seenRoutineIds.has(r.id)) continue;
    seenRoutineIds.add(r.id);
    routines.push(r);
  }

  const programLinkedRoutines = routines.filter(
    (r) => !r.archived && Boolean(activeProgram && r.programId === activeProgram.id)
  );
  const programLinkedSet = new Set(programLinkedRoutines.map((r) => r.id));
  const standaloneTemplateRoutines = routines.filter(
    (r) => !r.archived && !programLinkedSet.has(r.id)
  );

  // 5. Reference date (respects explicit referenceDateKey or local timezone today)
  const referenceDateKey = isValidDateKey(input.referenceDateKey)
    ? input.referenceDateKey
    : getLocalTodayDateKey(timeZone);
  const refMs = parseDateKeyUtcMs(referenceDateKey);

  // 6. Compute real multi-window metrics (7d, 28d, 56d, 84d)
  const timeWindows = {
    d7: computeWindowMetrics(7, refMs, chronologicalAttendanceLogs, chronologicalLiftLogs),
    d28: computeWindowMetrics(28, refMs, chronologicalAttendanceLogs, chronologicalLiftLogs),
    d56: computeWindowMetrics(56, refMs, chronologicalAttendanceLogs, chronologicalLiftLogs),
    d84: computeWindowMetrics(84, refMs, chronologicalAttendanceLogs, chronologicalLiftLogs),
  };

  // 7. Build chronological exercise histories (ordered by date, NEVER sorted only by max weight!)
  const groupedExercises = new Map<string, LiftLog[]>();
  for (const lift of chronologicalLiftLogs) {
    const key = normalizeText(lift.exerciseName);
    const list = groupedExercises.get(key) || [];
    list.push(lift);
    groupedExercises.set(key, list);
  }

  const exerciseChronology: ExerciseChronologicalSummary[] = Array.from(groupedExercises.entries())
    .map(([normalizedKey, list]) => {
      const sorted = [...list].sort((a, b) => a.dateKey.localeCompare(b.dateKey));
      const oneRms = sorted.map((l) => {
        const effLoad = (l.weightKg || 0) > 0 ? l.weightKg : Math.max(0, l.addedLoadKg || 0);
        return effLoad > 0 && l.reps > 0
          ? estimate1RM({ weightKg: effLoad, reps: l.reps, rpe: l.rpe, rir: l.rir }).value.selected1RM
          : 0;
      });
      const rpes = sorted.map((l) => l.rpe).filter((v): v is number => typeof v === 'number' && v > 0);
      const last = sorted[sorted.length - 1];
      return {
        exerciseName: last.exerciseName,
        normalizedKey,
        muscleGroup: last.muscleGroup,
        sessionsCount: sorted.length,
        firstDateKey: sorted[0].dateKey,
        lastDateKey: last.dateKey,
        lastValidLog: last,
        recentLogs: sorted.slice(-10),
        bestHistorical1RM: roundTo(Math.max(0, ...oneRms), 1),
        recent1RM: roundTo(oneRms[oneRms.length - 1] || 0, 1),
        bestHoldSeconds: roundTo(Math.max(0, ...sorted.map((l) => l.durationSeconds || 0)), 1),
        averageRpe: rpes.length > 0 ? roundTo(rpes.reduce((a, b) => a + b, 0) / rpes.length, 1) : null,
      };
    })
    .sort((a, b) => b.lastDateKey.localeCompare(a.lastDateKey));

  // 8. Weighted muscle volume (7d & 56d weekly avg)
  const DAY_MS = 86_400_000;
  const lifts7d = chronologicalLiftLogs.filter((l) => {
    const ms = parseDateKeyUtcMs(l.dateKey);
    return ms >= refMs - 6 * DAY_MS && ms <= refMs;
  });
  const lifts56d = chronologicalLiftLogs.filter((l) => {
    const ms = parseDateKeyUtcMs(l.dateKey);
    return ms >= refMs - 55 * DAY_MS && ms <= refMs;
  });
  const activeSpanWeeks56 = (() => {
    if (lifts56d.length === 0) return 1;
    const minMs = Math.min(...lifts56d.map((l) => parseDateKeyUtcMs(l.dateKey)));
    return Math.min(8, Math.max(1, (refMs - minMs) / (7 * DAY_MS) + 1 / 7));
  })();

  // 9. Honest missing-data inventory (NEVER fabricate missing goal or metrics)
  const missingData: string[] = [];
  const resolvedGoal: FitnessGoal | null = input.profile?.goal ?? null;
  const resolvedLevel: FitnessLevel | null = input.profile?.level ?? null;
  const resolvedWeeklyTargetDays =
    typeof input.profile?.weeklyTargetDays === 'number' && input.profile.weeklyTargetDays > 0
      ? Math.min(7, Math.max(1, Math.round(input.profile.weeklyTargetDays)))
      : activeProgram?.daysPerWeek ?? null;

  if (!resolvedGoal) {
    missingData.push('Objetivo principal del perfil no definido (no se asume hipertrofia ni fuerza por defecto).');
  }
  if (!resolvedLevel) {
    missingData.push('Nivel de experiencia no definido en el perfil.');
  }
  if (!resolvedWeeklyTargetDays) {
    missingData.push('Frecuencia semanal disponible no definida.');
  }
  if (chronologicalAttendanceLogs.length === 0) {
    missingData.push('Sin sesiones reales registradas en el historial.');
  }
  if (chronologicalLiftLogs.length === 0) {
    missingData.push('Sin registros de series/cargas/isometrías en el historial.');
  }
  if (!activeProgram && routines.length === 0) {
    missingData.push('Sin programa activo ni rutinas programadas.');
  }

  return {
    schemaVersion: '2.1.0',
    uid: expectedUid,
    referenceDateKey,
    timeZone,
    profile: {
      displayName: input.profile?.displayName || 'Atleta',
      goal: resolvedGoal,
      level: resolvedLevel,
      weeklyTargetDays: resolvedWeeklyTargetDays,
      heightCm: typeof input.profile?.heightCm === 'number' ? input.profile.heightCm : null,
      age: typeof input.profile?.age === 'number' ? input.profile.age : null,
      sex: input.profile?.sex ?? null,
      equipment: input.coachMemory?.preferredEquipment || [],
      jointLimitations: input.coachMemory?.jointLimitations || [],
      preferredExercises: input.coachMemory?.preferredExercises || [],
      avoidedExercises: input.coachMemory?.avoidedExercises || [],
    },
    activeProgram,
    programVersion: activeProgram?.currentVersion ?? 1,
    allPrograms,
    routines,
    programLinkedRoutines,
    standaloneTemplateRoutines,
    chronologicalAttendanceLogs,
    chronologicalLiftLogs,
    chronologicalWeightLogs,
    timeWindows,
    exerciseChronology,
    muscleVolumeModel: {
      coefficients,
      last7Days: computeWeightedMuscleVolume(lifts7d, coefficients, 1),
      weeklyAverageLast56Days: computeWeightedMuscleVolume(lifts56d, coefficients, activeSpanWeeks56),
    },
    missingData,
    dataIntegrity: {
      filteredForeignUidCount,
      deduplicatedAttendanceCount,
      deduplicatedLiftCount,
      invalidRecordsDroppedCount,
      usedSyntheticRecords: false,
    },
  };
}
