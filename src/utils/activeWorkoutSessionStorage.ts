import type {
  ExerciseItem,
  LiftLog,
  LiftMuscleGroup,
  PostWorkoutFeeling,
  WorkoutRoutine,
} from '../types';
import { getTodayKey } from './fitnessUtils';
import {
  computeEffectiveElapsedSeconds,
  type WorkoutTimerSnapshot,
} from './workoutSessionTimerEngine';

export const ACTIVE_WORKOUT_SESSION_SCHEMA_VERSION = 2 as const;
export const ACTIVE_WORKOUT_SESSION_TTL_MS = 6 * 3_600_000; // 6 horas sin actividad
/** Ventana de concesión exclusiva por pestaña para impedir escrituras simultáneas entre dos pestañas. */
export const ACTIVE_WORKOUT_TAB_LEASE_MS = 15_000;

const WORKOUT_TAB_ID_SESSION_KEY = 'alba_workout_tab_id';
let fallbackMemoryTabId: string | null = null;

export function getCurrentWorkoutTabId(): string {
  if (typeof sessionStorage !== 'undefined') {
    try {
      const existing = sessionStorage.getItem(WORKOUT_TAB_ID_SESSION_KEY);
      if (existing) return existing;
      const generated = `tab_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
      sessionStorage.setItem(WORKOUT_TAB_ID_SESSION_KEY, generated);
      return generated;
    } catch {
      // Fallback a memoria si sessionStorage está restringido
    }
  }
  if (!fallbackMemoryTabId) {
    fallbackMemoryTabId = `tab_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  }
  return fallbackMemoryTabId;
}

export interface ActiveWorkoutBackgroundSummary {
  routineId: string;
  routineTitle: string;
  currentExerciseName: string;
  effectiveSeconds: number;
  isPaused: boolean;
  doneSets: number;
  totalSets: number;
  minimized: boolean;
  restSecondsLeft: number;
  restDurationTotal: number;
  /** Marca temporal absoluta (ms) en la que el descanso activo llega a 00:00, o null si no corre. */
  restEndAtMs: number | null;
  /** Marca temporal absoluta (ms) en la que finalizó el último descanso ("Listo: siguiente serie"). */
  restFinishedAtMs: number | null;
  /** Última actividad real registrada (ms) para caducidad automática a las 6 horas. */
  lastActivityAtMs: number;
  /** Indica si la sesión fue recuperada desde almacenamiento local al abrir/recargar la app. */
  recoveredFromStorage?: boolean;
}

export interface PersistedExecutedExerciseLog {
  weightInput: string;
  repsInput: string;
  rpeInput: string;
}

export interface PersistedExecutedSetDraft {
  weightKg: number;
  addedLoadKg: number;
  assistanceKg: number;
  reps: number;
  durationSeconds: number;
  rpe: string;
  rir: string;
  completed: boolean;
}

export interface PersistedActiveWorkoutSession {
  schemaVersion: typeof ACTIVE_WORKOUT_SESSION_SCHEMA_VERSION;
  routineId: string;
  routineTitle: string;
  savedAtMs: number;
  lastActivityAtMs: number;
  /** Identificador de la pestaña propietaria actual para coordinar escrituras entre pestañas. */
  ownerTabId?: string;
  /** Última renovación de concesión (ms) de la pestaña propietaria. */
  leaseUpdatedAtMs?: number;
  completedSets: Record<string, boolean>;
  executedStats: Record<string, PersistedExecutedExerciseLog>;
  executedSetRows?: Record<string, PersistedExecutedSetDraft[]>;
  activeExerciseIndex: number;
  exercisesOverride?: ExerciseItem[];
  workoutSeconds: number;
  workoutFeeling: PostWorkoutFeeling | '';
  timerSnapshot?: WorkoutTimerSnapshot;
  restDurationTotal?: number;
  restFinishedAtMs?: number | null;
  activeSessionSummary: ActiveWorkoutBackgroundSummary;
}

/**
 * Instantánea inmutable de una sesión que caducó (> 6 h) pero tenía series registradas,
 * permitiendo al atleta pulsar "Guardar lo registrado" sin mantener montado Entrenamiento.
 */
export interface ExpiredActiveWorkoutSnapshot {
  routineId: string;
  routineTitle: string;
  doneSets: number;
  totalSets: number;
  effectiveSeconds: number;
  completedSets: Record<string, boolean>;
  executedStats: Record<string, PersistedExecutedExerciseLog>;
  executedSetRows?: Record<string, PersistedExecutedSetDraft[]>;
  exercisesOverride?: ExerciseItem[];
  workoutFeeling: PostWorkoutFeeling | '';
  lastActivityAtMs: number;
}

export interface ReadPersistedActiveWorkoutResult {
  session: PersistedActiveWorkoutSession | null;
  expired: boolean;
  expiredSnapshot: ExpiredActiveWorkoutSnapshot | null;
}

export interface WritePersistedActiveWorkoutOptions {
  tabId?: string;
  forceTakeover?: boolean;
  nowMs?: number;
}

export interface WritePersistedActiveWorkoutResult {
  written: boolean;
  lockedByOtherTab: boolean;
  ownerTabId: string;
}

export function getActiveWorkoutStorageKey(uid: string): string {
  return `alba_active_workout_${uid}`;
}

export function isWorkoutSessionExpired(
  lastActivityAtMs: number,
  nowMs = Date.now()
): boolean {
  if (!Number.isFinite(lastActivityAtMs) || lastActivityAtMs <= 0) return true;
  return nowMs - lastActivityAtMs >= ACTIVE_WORKOUT_SESSION_TTL_MS;
}

/**
 * Recalcula el estado del descanso y la caducidad usando exclusivamente reloj de pared (Date.now()),
 * sin depender de que setInterval haya corrido con la pantalla apagada o en segundo plano.
 */
export function reconcileRestCountdownFromWallClock(
  summary: ActiveWorkoutBackgroundSummary,
  nowMs = Date.now()
): {
  summary: ActiveWorkoutBackgroundSummary;
  justFinished: boolean;
  expired: boolean;
} {
  if (isWorkoutSessionExpired(summary.lastActivityAtMs, nowMs)) {
    return { summary, justFinished: false, expired: true };
  }

  if (summary.isPaused) {
    return { summary, justFinished: false, expired: false };
  }

  if (typeof summary.restEndAtMs === 'number' && Number.isFinite(summary.restEndAtMs)) {
    const remaining = Math.max(0, Math.ceil((summary.restEndAtMs - nowMs) / 1000));
    if (remaining <= 0) {
      const finishedAt = summary.restFinishedAtMs ?? summary.restEndAtMs;
      const justFinished = summary.restFinishedAtMs === null;
      return {
        summary: {
          ...summary,
          restSecondsLeft: 0,
          restEndAtMs: null,
          restFinishedAtMs: finishedAt,
        },
        justFinished,
        expired: false,
      };
    }

    if (remaining !== summary.restSecondsLeft || summary.restFinishedAtMs !== null) {
      return {
        summary: {
          ...summary,
          restSecondsLeft: remaining,
          restFinishedAtMs: null,
        },
        justFinished: false,
        expired: false,
      };
    }
  }

  return { summary, justFinished: false, expired: false };
}

/**
 * Dispara una vibración breve SOLO cuando la pestaña está visible y el dispositivo la soporta.
 * Nunca asume que vibrará con la pantalla apagada ni lanza errores si el navegador no tiene API.
 */
export function tryVibrateIfVisible(pattern: number | number[] = 180): boolean {
  if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
    return false;
  }
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') {
    return false;
  }
  try {
    navigator.vibrate(pattern);
    return true;
  } catch {
    return false;
  }
}

export function clearPersistedActiveWorkoutSession(uid: string): void {
  if (!uid || typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(getActiveWorkoutStorageKey(uid));
  } catch {
    // Ignorar errores de acceso a almacenamiento
  }
}

/**
 * Verifica si otra pestaña del navegador posee una concesión vigente sobre la sesión persistida.
 */
export function isActiveWorkoutOwnedByOtherTab(
  uid: string,
  options?: { tabId?: string; nowMs?: number }
): { lockedByOtherTab: boolean; ownerTabId: string | null } {
  if (!uid || typeof localStorage === 'undefined') {
    return { lockedByOtherTab: false, ownerTabId: null };
  }
  const currentTabId = options?.tabId ?? getCurrentWorkoutTabId();
  const nowMs = options?.nowMs ?? Date.now();
  try {
    const raw = localStorage.getItem(getActiveWorkoutStorageKey(uid));
    if (!raw) return { lockedByOtherTab: false, ownerTabId: null };
    const parsed = JSON.parse(raw) as {
      ownerTabId?: unknown;
      leaseUpdatedAtMs?: unknown;
      savedAtMs?: unknown;
    };
    const ownerTabId = typeof parsed.ownerTabId === 'string' ? parsed.ownerTabId : null;
    if (!ownerTabId || ownerTabId === currentTabId) {
      return { lockedByOtherTab: false, ownerTabId };
    }
    const leaseTs =
      typeof parsed.leaseUpdatedAtMs === 'number' && Number.isFinite(parsed.leaseUpdatedAtMs)
        ? parsed.leaseUpdatedAtMs
        : typeof parsed.savedAtMs === 'number' && Number.isFinite(parsed.savedAtMs)
        ? parsed.savedAtMs
        : 0;
    const isFresh = leaseTs > 0 && nowMs - leaseTs < ACTIVE_WORKOUT_TAB_LEASE_MS;
    return { lockedByOtherTab: isFresh, ownerTabId };
  } catch {
    return { lockedByOtherTab: false, ownerTabId: null };
  }
}

/**
 * Escribe la sesión persistida en la única clave existente `alba_active_workout_${uid}`.
 * Si otra pestaña tiene una concesión vigente (< 15 s) y no se pidió `forceTakeover`,
 * omite la escritura para impedir corrupción o sobrescritura concurrente entre pestañas.
 */
export function writePersistedActiveWorkoutSession(
  uid: string,
  payload: PersistedActiveWorkoutSession,
  options?: WritePersistedActiveWorkoutOptions
): WritePersistedActiveWorkoutResult {
  const currentTabId = options?.tabId ?? getCurrentWorkoutTabId();
  const nowMs = options?.nowMs ?? Date.now();
  if (!uid || typeof localStorage === 'undefined') {
    return { written: false, lockedByOtherTab: false, ownerTabId: currentTabId };
  }

  if (!options?.forceTakeover) {
    const lock = isActiveWorkoutOwnedByOtherTab(uid, { tabId: currentTabId, nowMs });
    if (lock.lockedByOtherTab && lock.ownerTabId) {
      return {
        written: false,
        lockedByOtherTab: true,
        ownerTabId: lock.ownerTabId,
      };
    }
  }

  try {
    localStorage.setItem(
      getActiveWorkoutStorageKey(uid),
      JSON.stringify({
        ...payload,
        schemaVersion: ACTIVE_WORKOUT_SESSION_SCHEMA_VERSION,
        ownerTabId: currentTabId,
        leaseUpdatedAtMs: nowMs,
      })
    );
    return { written: true, lockedByOtherTab: false, ownerTabId: currentTabId };
  } catch {
    // Ignorar cuota llena de localStorage
    return { written: false, lockedByOtherTab: false, ownerTabId: currentTabId };
  }
}

/**
 * Suscribe una pestaña a cambios externos en `alba_active_workout_${uid}` (evento nativo `storage`),
 * manteniendo sincronizado el estado entre múltiples pestañas sin duplicar fuentes de datos.
 */
export function subscribeActiveWorkoutStorageSync(
  uid: string,
  onExternalChange: (result: ReadPersistedActiveWorkoutResult) => void
): () => void {
  if (!uid || typeof window === 'undefined') return () => {};
  const targetKey = getActiveWorkoutStorageKey(uid);
  const handleStorage = (event: StorageEvent) => {
    if (event.key !== null && event.key !== targetKey) return;
    onExternalChange(readPersistedActiveWorkoutSession(uid));
  };
  window.addEventListener('storage', handleStorage);
  return () => {
    window.removeEventListener('storage', handleStorage);
  };
}

function countCompletedAndTotalSets(
  completedSets: Record<string, boolean>,
  executedSetRows?: Record<string, PersistedExecutedSetDraft[]>,
  exercisesOverride?: ExerciseItem[]
): { doneSets: number; totalSets: number } {
  if (executedSetRows && Object.keys(executedSetRows).length > 0) {
    let doneSets = 0;
    let totalSets = 0;
    for (const [exId, rows] of Object.entries(executedSetRows)) {
      if (!Array.isArray(rows)) continue;
      rows.forEach((row, idx) => {
        totalSets += 1;
        if (completedSets[`${exId}:${idx}`] || row?.completed) {
          doneSets += 1;
        }
      });
    }
    return { doneSets, totalSets };
  }

  if (Array.isArray(exercisesOverride) && exercisesOverride.length > 0) {
    let doneSets = 0;
    let totalSets = 0;
    for (const ex of exercisesOverride) {
      const sets = Math.max(1, Number(ex.sets) || 1);
      for (let i = 0; i < sets; i += 1) {
        totalSets += 1;
        if (completedSets[`${ex.id}:${i}`]) doneSets += 1;
      }
    }
    return { doneSets, totalSets };
  }

  const doneSets = Object.values(completedSets).filter(Boolean).length;
  return { doneSets, totalSets: doneSets };
}

export function readPersistedActiveWorkoutSession(
  uid: string,
  nowMs = Date.now()
): ReadPersistedActiveWorkoutResult {
  if (!uid || typeof localStorage === 'undefined') {
    return { session: null, expired: false, expiredSnapshot: null };
  }
  const key = getActiveWorkoutStorageKey(uid);
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return { session: null, expired: false, expiredSnapshot: null };
    const parsed = JSON.parse(raw) as Partial<
      Omit<PersistedActiveWorkoutSession, 'schemaVersion'>
    > & {
      schemaVersion?: unknown;
    };

    // Solo aceptar versión actual (2) o borrador legado sin versión (v1) para migración segura
    const rawVersion: unknown = parsed.schemaVersion;
    if (
      rawVersion !== undefined &&
      rawVersion !== 1 &&
      rawVersion !== ACTIVE_WORKOUT_SESSION_SCHEMA_VERSION
    ) {
      localStorage.removeItem(key);
      return { session: null, expired: false, expiredSnapshot: null };
    }

    if (!parsed.routineId || typeof parsed.routineId !== 'string') {
      localStorage.removeItem(key);
      return { session: null, expired: false, expiredSnapshot: null };
    }

    const lastActivityAtMs =
      typeof parsed.lastActivityAtMs === 'number' && Number.isFinite(parsed.lastActivityAtMs)
        ? parsed.lastActivityAtMs
        : typeof parsed.savedAtMs === 'number' && Number.isFinite(parsed.savedAtMs)
        ? parsed.savedAtMs
        : 0;

    const completedSets =
      parsed.completedSets && typeof parsed.completedSets === 'object'
        ? parsed.completedSets
        : {};
    const executedStats =
      parsed.executedStats && typeof parsed.executedStats === 'object'
        ? parsed.executedStats
        : {};
    const executedSetRows =
      parsed.executedSetRows && typeof parsed.executedSetRows === 'object'
        ? parsed.executedSetRows
        : undefined;
    const exercisesOverride = Array.isArray(parsed.exercisesOverride)
      ? parsed.exercisesOverride
      : undefined;
    const counts = countCompletedAndTotalSets(completedSets, executedSetRows, exercisesOverride);
    const routineTitle =
      (typeof parsed.routineTitle === 'string' && parsed.routineTitle.trim()) ||
      parsed.activeSessionSummary?.routineTitle ||
      'Sesión en curso';
    const timerSnapshot = parsed.timerSnapshot;
    const hydratedSeconds = timerSnapshot
      ? computeEffectiveElapsedSeconds(timerSnapshot, nowMs)
      : Math.max(0, Number(parsed.workoutSeconds) || 0);

    if (isWorkoutSessionExpired(lastActivityAtMs, nowMs)) {
      localStorage.removeItem(key);
      const doneSets = Math.max(
        counts.doneSets,
        typeof parsed.activeSessionSummary?.doneSets === 'number'
          ? parsed.activeSessionSummary.doneSets
          : 0
      );
      const totalSets = Math.max(
        counts.totalSets,
        typeof parsed.activeSessionSummary?.totalSets === 'number'
          ? parsed.activeSessionSummary.totalSets
          : doneSets
      );
      const expiredSnapshot: ExpiredActiveWorkoutSnapshot | null =
        doneSets > 0
          ? {
              routineId: parsed.routineId,
              routineTitle,
              doneSets,
              totalSets: Math.max(doneSets, totalSets),
              effectiveSeconds: Math.max(
                0,
                Number(parsed.workoutSeconds ?? parsed.activeSessionSummary?.effectiveSeconds ?? 0) ||
                  0
              ),
              completedSets,
              executedStats,
              ...(executedSetRows ? { executedSetRows } : {}),
              ...(exercisesOverride && exercisesOverride.length > 0 ? { exercisesOverride } : {}),
              workoutFeeling: parsed.workoutFeeling || '',
              lastActivityAtMs,
            }
          : null;
      return { session: null, expired: true, expiredSnapshot };
    }

    const activeExerciseIndex =
      typeof parsed.activeExerciseIndex === 'number' && Number.isFinite(parsed.activeExerciseIndex)
        ? Math.max(0, Math.floor(parsed.activeExerciseIndex))
        : 0;

    const derivedExerciseName =
      exercisesOverride?.[activeExerciseIndex]?.name ||
      parsed.activeSessionSummary?.currentExerciseName ||
      '';

    const rawSummary = parsed.activeSessionSummary;
    const restEndAtMs =
      typeof rawSummary?.restEndAtMs === 'number'
        ? rawSummary.restEndAtMs
        : typeof timerSnapshot?.restEndAtMs === 'number'
        ? timerSnapshot.restEndAtMs
        : null;
    const restFinishedAtMs =
      typeof rawSummary?.restFinishedAtMs === 'number'
        ? rawSummary.restFinishedAtMs
        : typeof parsed.restFinishedAtMs === 'number'
        ? parsed.restFinishedAtMs
        : null;
    const restDurationTotal = Math.max(
      0,
      Number(rawSummary?.restDurationTotal ?? parsed.restDurationTotal ?? 0) || 0
    );
    const baseRestSecondsLeft = Math.max(
      0,
      Number(rawSummary?.restSecondsLeft ?? timerSnapshot?.restRemainingSeconds ?? 0) || 0
    );

    const baseSummary: ActiveWorkoutBackgroundSummary = {
      routineId: parsed.routineId,
      routineTitle,
      currentExerciseName: derivedExerciseName,
      effectiveSeconds: hydratedSeconds,
      isPaused: Boolean(rawSummary?.isPaused ?? timerSnapshot?.isPaused ?? false),
      doneSets:
        typeof rawSummary?.doneSets === 'number' ? rawSummary.doneSets : counts.doneSets,
      totalSets:
        typeof rawSummary?.totalSets === 'number' && rawSummary.totalSets > 0
          ? rawSummary.totalSets
          : counts.totalSets,
      minimized: Boolean(rawSummary?.minimized ?? false),
      restSecondsLeft: baseRestSecondsLeft,
      restDurationTotal,
      restEndAtMs,
      restFinishedAtMs,
      lastActivityAtMs,
      recoveredFromStorage: true,
    };

    const reconciled = reconcileRestCountdownFromWallClock(baseSummary, nowMs);
    if (reconciled.expired) {
      localStorage.removeItem(key);
      return {
        session: null,
        expired: true,
        expiredSnapshot:
          baseSummary.doneSets > 0
            ? {
                routineId: parsed.routineId,
                routineTitle,
                doneSets: baseSummary.doneSets,
                totalSets: Math.max(baseSummary.doneSets, baseSummary.totalSets),
                effectiveSeconds: baseSummary.effectiveSeconds,
                completedSets,
                executedStats,
                ...(executedSetRows ? { executedSetRows } : {}),
                ...(exercisesOverride && exercisesOverride.length > 0 ? { exercisesOverride } : {}),
                workoutFeeling: parsed.workoutFeeling || '',
                lastActivityAtMs,
              }
            : null,
      };
    }

    const session: PersistedActiveWorkoutSession = {
      schemaVersion: ACTIVE_WORKOUT_SESSION_SCHEMA_VERSION,
      routineId: parsed.routineId,
      routineTitle,
      savedAtMs: typeof parsed.savedAtMs === 'number' ? parsed.savedAtMs : lastActivityAtMs,
      lastActivityAtMs,
      ...(typeof parsed.ownerTabId === 'string' ? { ownerTabId: parsed.ownerTabId } : {}),
      ...(typeof parsed.leaseUpdatedAtMs === 'number'
        ? { leaseUpdatedAtMs: parsed.leaseUpdatedAtMs }
        : {}),
      completedSets,
      executedStats,
      ...(executedSetRows ? { executedSetRows } : {}),
      activeExerciseIndex,
      ...(exercisesOverride && exercisesOverride.length > 0 ? { exercisesOverride } : {}),
      workoutSeconds: hydratedSeconds,
      workoutFeeling: parsed.workoutFeeling || '',
      ...(timerSnapshot ? { timerSnapshot } : {}),
      restDurationTotal,
      restFinishedAtMs: reconciled.summary.restFinishedAtMs,
      activeSessionSummary: reconciled.summary,
    };

    return { session, expired: false, expiredSnapshot: null };
  } catch {
    try {
      localStorage.removeItem(key);
    } catch {
      // Ignorar
    }
    return { session: null, expired: false, expiredSnapshot: null };
  }
}

function normalizeLiftMuscleGroup(raw?: string): LiftMuscleGroup {
  const s = (raw || '').toLowerCase();
  if (s.includes('pecho') || s.includes('pector')) return 'Pecho';
  if (s.includes('espalda') || s.includes('dorsal') || s.includes('remo')) return 'Espalda';
  if (s.includes('pierna') || s.includes('cuádriceps') || s.includes('glúteo') || s.includes('femoral')) return 'Piernas';
  if (s.includes('hombro') || s.includes('deltoid')) return 'Hombros';
  if (s.includes('brazo') || s.includes('bíceps') || s.includes('tríceps')) return 'Brazos';
  if (s.includes('core') || s.includes('abdom')) return 'Core';
  return 'Full Body';
}

/**
 * Construye los registros de asistencia y levantamientos a partir de una sesión caducada (> 6 h)
 * para la acción "Guardar lo registrado" sin perder el trabajo realizado.
 */
export function buildPartialWorkoutSaveFromExpiredSnapshot(
  snapshot: ExpiredActiveWorkoutSnapshot,
  routines: WorkoutRoutine[]
): {
  dateKey: string;
  elapsedMinutes: number;
  attendancePayload: {
    routineId: string;
    routineName: string;
    durationMinutes: number;
    notes: string;
    feeling?: PostWorkoutFeeling | '';
  };
  liftPayloads: Array<Omit<LiftLog, 'id' | 'userId'>>;
} {
  const dateKey = getTodayKey();
  const elapsedMinutes = Math.max(1, Math.round(snapshot.effectiveSeconds / 60));
  const matchedRoutine = routines.find((r) => r.id === snapshot.routineId);
  const exercises =
    snapshot.exercisesOverride && snapshot.exercisesOverride.length > 0
      ? snapshot.exercisesOverride
      : matchedRoutine?.exercises || [];

  const liftPayloads: Array<Omit<LiftLog, 'id' | 'userId'>> = [];

  for (const ex of exercises) {
    const muscleGroup = normalizeLiftMuscleGroup(ex.muscleGroup);
    const rows = snapshot.executedSetRows?.[ex.id];
    const completedRows = rows
      ? rows.filter((row, idx) => Boolean(row?.completed || snapshot.completedSets[`${ex.id}:${idx}`]))
      : [];

    if (completedRows.length > 0) {
      const topWeight = completedRows.reduce(
        (max, r) => Math.max(max, Number(r.weightKg || r.addedLoadKg || 0)),
        0
      );
      const topReps = completedRows.reduce(
        (max, r) => Math.max(max, Number(r.reps || 0)),
        0
      );
      if (topWeight > 0) {
        liftPayloads.push({
          exerciseName: ex.name,
          muscleGroup,
          dateKey,
          weightKg: topWeight,
          reps: Math.max(1, topReps || Number(ex.reps) || 1),
          sets: completedRows.length,
          notes: `${snapshot.routineTitle} · Guardado desde sesión caducada (>6 h)`,
        });
      }
      continue;
    }

    const totalSets = Math.max(1, Number(ex.sets) || 1);
    let doneCount = 0;
    for (let i = 0; i < totalSets; i += 1) {
      if (snapshot.completedSets[`${ex.id}:${i}`]) doneCount += 1;
    }
    if (doneCount > 0) {
      const stat = snapshot.executedStats[ex.id];
      const weightKg = Number(stat?.weightInput || ex.weightKg || 0);
      const reps = Math.max(1, Number(stat?.repsInput || parseInt(String(ex.reps), 10) || 1));
      if (weightKg > 0) {
        liftPayloads.push({
          exerciseName: ex.name,
          muscleGroup,
          dateKey,
          weightKg,
          reps,
          sets: doneCount,
          notes: `${snapshot.routineTitle} · Guardado desde sesión caducada (>6 h)`,
        });
      }
    }
  }

  return {
    dateKey,
    elapsedMinutes,
    attendancePayload: {
      routineId: snapshot.routineId,
      routineName: snapshot.routineTitle,
      durationMinutes: elapsedMinutes,
      notes: `Sesión parcial guardada tras caducidad (${snapshot.doneSets}/${snapshot.totalSets} series)`,
      feeling: snapshot.workoutFeeling || '',
    },
    liftPayloads,
  };
}
