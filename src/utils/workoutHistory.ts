import {
  AttendanceLog,
  LiftLog,
  PostWorkoutFeeling,
  RoutineDiscipline,
  RoutineFocus,
  WorkoutRoutine,
} from '../types';
import { getDisciplineSpec } from './disciplineEngine';
import { getTodayKey } from './fitnessUtils';
import {
  normalizeSessionIntegrityStatus,
  type SessionIntegrityStatus,
} from './sessionIntegrity';
import type { FreeFormWorkoutRecord } from '../trainingEngine/freeFormWorkoutParser';

export type WorkoutHistoryStatus = SessionIntegrityStatus;
export type WorkoutHistoryDateRange = 'all' | '7d' | '30d' | '90d' | 'custom';

export interface QuickTestExerciseSummary {
  name: string;
  muscleGroup: string;
  plannedSets: number;
  completedSets: number;
  reps: string;
  weightKg: number;
}

export interface QuickTestSessionRecord {
  id: string;
  userId: string;
  dateKey: string;
  createdAtMs: number;
  routineId: string;
  routineName: string;
  discipline?: RoutineDiscipline;
  focus?: RoutineFocus;
  status?: WorkoutHistoryStatus;
  durationSeconds: number;
  completedSetsCount: number;
  totalPlannedSets: number;
  reasonTitle: string;
  explanation: string;
  exercisesSummary: QuickTestExerciseSummary[];
}

export interface WorkoutHistoryEntry {
  id: string;
  source: 'attendance' | 'quick_test';
  status: WorkoutHistoryStatus;
  dateKey: string;
  createdAtMs: number;
  routineId: string;
  routineName: string;
  discipline: RoutineDiscipline;
  disciplineLabel: string;
  durationMinutes: number;
  durationSeconds: number;
  feeling?: PostWorkoutFeeling;
  notes: string;
  matchedRoutine: WorkoutRoutine | null;
  matchedLiftLogs: LiftLog[];
  exerciseNames: string[];
  completedSetsCount: number;
  totalSetsCount: number;
  integrityTitle?: string;
  integrityExplanation?: string;
  quickTestExercises?: QuickTestExerciseSummary[];
}

export interface WorkoutHistoryFilterOptions {
  query?: string;
  discipline?: RoutineDiscipline | 'all';
  status?: WorkoutHistoryStatus | 'all';
  dateRange?: WorkoutHistoryDateRange;
  fromDate?: string;
  toDate?: string;
  todayKey?: string;
}

const MAX_LOCAL_QUICK_TESTS = 50;

function normalizeText(value?: string | null): string {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function getQuickTestStorageKey(uid: string): string {
  return `alba_quick_test_sessions_${uid}`;
}

export function readLocalQuickTestSessions(uid: string): QuickTestSessionRecord[] {
  if (!uid || typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(getQuickTestStorageKey(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is QuickTestSessionRecord =>
          Boolean(item && typeof item === 'object' && item.id && item.dateKey && item.routineName)
      )
      .slice(0, MAX_LOCAL_QUICK_TESTS);
  } catch {
    return [];
  }
}

export function saveLocalQuickTestSession(
  uid: string,
  record: QuickTestSessionRecord
): QuickTestSessionRecord[] {
  const existing = readLocalQuickTestSessions(uid);
  const filtered = existing.filter((item) => {
    if (item.id === record.id) return false;
    const sameRoutine =
      (item.routineId && record.routineId && item.routineId === record.routineId) ||
      normalizeText(item.routineName) === normalizeText(record.routineName);
    const nearInTime = Math.abs((record.createdAtMs || 0) - (item.createdAtMs || 0)) <= 60_000;
    const sameWork =
      item.dateKey === record.dateKey &&
      item.completedSetsCount === record.completedSetsCount &&
      Math.abs((item.durationSeconds || 0) - (record.durationSeconds || 0)) <= 5;
    return !(sameRoutine && nearInTime && sameWork);
  });
  const next = [record, ...filtered].slice(0, MAX_LOCAL_QUICK_TESTS);
  if (typeof window !== 'undefined' && window.localStorage && uid) {
    try {
      window.localStorage.setItem(getQuickTestStorageKey(uid), JSON.stringify(next));
    } catch {
      // Ignore storage quota errors cleanly
    }
  }
  return next;
}

function resolveCreatedAtMs(createdAt: unknown, dateKey: string): number {
  if (typeof createdAt === 'number' && Number.isFinite(createdAt)) {
    return createdAt;
  }
  if (createdAt instanceof Date) {
    return createdAt.getTime();
  }
  if (createdAt && typeof createdAt === 'object') {
    const maybe = createdAt as { toMillis?: () => number; seconds?: number };
    if (typeof maybe.toMillis === 'function') {
      const ms = maybe.toMillis();
      if (Number.isFinite(ms)) return ms;
    }
    if (typeof maybe.seconds === 'number' && Number.isFinite(maybe.seconds)) {
      return maybe.seconds * 1000;
    }
  }
  if (typeof createdAt === 'string') {
    const parsed = Date.parse(createdAt);
    if (Number.isFinite(parsed)) return parsed;
  }
  const fallback = Date.parse(`${dateKey}T12:00:00Z`);
  return Number.isFinite(fallback) ? fallback : 0;
}

function inferDisciplineFromTitle(title: string): RoutineDiscipline {
  const norm = normalizeText(title);
  if (norm.includes('tabata')) return 'tabata';
  if (norm.includes('emom')) return 'emom';
  if (norm.includes('hiit')) return 'hiit';
  if (norm.includes('lastrad')) return 'weighted_calisthenics';
  if (norm.includes('calisten')) return 'calisthenics';
  if (norm.includes('gimnas')) return 'gymnastics';
  if (norm.includes('movil') || norm.includes('estir') || norm.includes('yoga')) return 'mobility';
  if (norm.includes('fuerza') || norm.includes('power') || norm.includes('torso') || norm.includes('empuje')) {
    return 'strength';
  }
  if (norm.includes('hipertrof')) return 'hypertrophy';
  if (norm.includes('cardio') || norm.includes('running') || norm.includes('resistencia')) return 'cardio';
  return 'fullbody';
}

function shiftDateKey(dateKey: string, deltaDays: number): string {
  const parts = dateKey.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return dateKey;
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  d.setUTCDate(d.getUTCDate() + deltaDays);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function buildWorkoutHistoryEntries(params: {
  logs: AttendanceLog[];
  liftLogs: LiftLog[];
  routines: WorkoutRoutine[];
  quickTestSessions?: QuickTestSessionRecord[];
  freeFormWorkouts?: FreeFormWorkoutRecord[];
}): WorkoutHistoryEntry[] {
  const { logs, liftLogs, routines, quickTestSessions = [], freeFormWorkouts = [] } = params;
  const routineById = new Map<string, WorkoutRoutine>();
  const routineByTitle = new Map<string, WorkoutRoutine>();
  for (const r of routines) {
    routineById.set(r.id, r);
    routineByTitle.set(normalizeText(r.title), r);
  }

  const freeByDateAndShortHash = new Map<string, FreeFormWorkoutRecord>();
  const matchedFreeIds = new Set<string>();
  for (const fw of freeFormWorkouts) {
    const shortHash = fw.fingerprint.replace(/[^a-zA-Z0-9]/g, '').slice(0, 12) || 'libre';
    freeByDateAndShortHash.set(`${fw.dateKey}::free-workout-${shortHash}`, fw);
  }

  const attendanceCountByDate = new Map<string, number>();
  for (const log of logs) {
    attendanceCountByDate.set(log.dateKey, (attendanceCountByDate.get(log.dateKey) || 0) + 1);
  }

  const liftsByDate = new Map<string, LiftLog[]>();
  for (const lift of liftLogs) {
    const arr = liftsByDate.get(lift.dateKey) || [];
    arr.push(lift);
    liftsByDate.set(lift.dateKey, arr);
  }

  const entries: WorkoutHistoryEntry[] = [];

  for (const log of logs) {
    const matchedFree =
      (log.routineId
        ? freeByDateAndShortHash.get(`${log.dateKey}::${log.routineId}`)
        : undefined) ||
      freeFormWorkouts.find(
        (fw) =>
          fw.dateKey === log.dateKey &&
          (log.notes || '').includes(fw.fingerprint.slice(0, 24))
      );
    if (matchedFree) matchedFreeIds.add(matchedFree.id);

    const matchedRoutine =
      matchedFree
        ? null
        : (log.routineId ? routineById.get(log.routineId) : undefined) ||
          routineByTitle.get(normalizeText(log.routineName)) ||
          null;

    const discipline: RoutineDiscipline = matchedRoutine
      ? getDisciplineSpec(matchedRoutine.discipline, matchedRoutine.focus).id
      : inferDisciplineFromTitle(log.routineName);
    const spec = getDisciplineSpec(discipline, matchedRoutine?.focus);

    const dayLifts = liftsByDate.get(log.dateKey) || [];
    const sameDaySessionsCount = attendanceCountByDate.get(log.dateKey) || 1;
    const routineNameNorm = normalizeText(log.routineName);
    const routineExerciseSet = new Set(
      (matchedRoutine?.exercises || []).map((ex) => normalizeText(ex.name))
    );

    const matchedLiftLogs = matchedFree
      ? []
      : dayLifts.filter((lift) => {
          const noteNorm = normalizeText(lift.notes || '');
          if (routineNameNorm && noteNorm.includes(routineNameNorm)) return true;
          if (routineExerciseSet.has(normalizeText(lift.exerciseName))) return true;
          if (sameDaySessionsCount === 1) {
            const hasDifferentRoutineHint =
              noteNorm.startsWith('desde rutina "') &&
              routineNameNorm.length > 0 &&
              !noteNorm.includes(routineNameNorm);
            return !hasDifferentRoutineHint;
          }
          return false;
        });

    const exerciseNamesSet = new Set<string>();
    if (matchedFree) {
      for (const ex of matchedFree.exercises) {
        if (ex.name.trim()) exerciseNamesSet.add(ex.name.trim());
      }
    }
    for (const lift of matchedLiftLogs) {
      if (lift.exerciseName.trim()) exerciseNamesSet.add(lift.exerciseName.trim());
    }
    for (const ex of matchedRoutine?.exercises || []) {
      if (ex.name.trim()) exerciseNamesSet.add(ex.name.trim());
    }

    const completedSetsFromLifts = matchedLiftLogs.reduce(
      (acc, l) => acc + Math.max(0, l.setLogs?.length || l.sets || 0),
      0
    );
    const plannedSets = (matchedRoutine?.exercises || []).reduce(
      (acc, ex) => acc + Math.max(0, ex.sets || 0),
      0
    );

    const noteLower = normalizeText(log.notes || '');
    const isExplorationAttendance =
      log.durationMinutes <= 2 ||
      noteLower.includes('prueba rapida') ||
      noteLower.includes('exploracion');
    const isReviewAttendance = noteLower.includes('[estado: en revision]');
    const incompleteMatch = noteLower.match(/\[estado:\s*incompleta(?:\s*[^\d]*(\d+)\/(\d+))?/);
    const attendanceStatus: WorkoutHistoryStatus = isExplorationAttendance
      ? 'exploratory_test'
      : isReviewAttendance
      ? 'review'
      : incompleteMatch
      ? 'incomplete'
      : 'verified';

    const parsedDone = incompleteMatch?.[1] ? Number(incompleteMatch[1]) : 0;
    const parsedTotal = incompleteMatch?.[2] ? Number(incompleteMatch[2]) : 0;
    const resolvedCompletedSets = matchedFree
      ? matchedFree.completedRounds * matchedFree.exercises.length
      : Math.max(completedSetsFromLifts, parsedDone || 0);
    const resolvedTotalSets = matchedFree
      ? resolvedCompletedSets
      : parsedTotal > 0
        ? parsedTotal
        : plannedSets > 0
        ? plannedSets
        : resolvedCompletedSets;

    entries.push({
      id: `att:${log.id}`,
      source: 'attendance',
      status: attendanceStatus,
      dateKey: log.dateKey,
      createdAtMs: resolveCreatedAtMs(log.createdAt, log.dateKey),
      routineId: log.routineId || '',
      routineName: log.routineName,
      discipline: spec.id,
      disciplineLabel: matchedFree ? 'Entrenamiento libre' : spec.label,
      durationMinutes: Math.max(1, Math.round(log.durationMinutes || 0)),
      durationSeconds: Math.max(60, Math.round((log.durationMinutes || 1) * 60)),
      feeling: log.feeling ? log.feeling : undefined,
      notes: log.notes || '',
      matchedRoutine,
      matchedLiftLogs,
      exerciseNames: Array.from(exerciseNamesSet),
      completedSetsCount: resolvedCompletedSets,
      totalSetsCount: resolvedTotalSets,
    });
  }

  // Add any locally stored free-form workouts not yet matched to an attendance log (e.g. offline)
  for (const fw of freeFormWorkouts) {
    if (matchedFreeIds.has(fw.id)) continue;
    const rpeText = fw.rpe1To10 ? `RPE ${fw.rpe1To10}/10` : 'RPE sin indicar';
    const painText = fw.painScore0To10 > 0 ? ` · Dolor ${fw.painScore0To10}/10` : '';
    entries.push({
      id: `free:${fw.id}`,
      source: 'attendance',
      status: 'verified',
      dateKey: fw.dateKey,
      createdAtMs: resolveCreatedAtMs(fw.createdAtIso, fw.dateKey),
      routineId: `free-workout-${fw.id}`,
      routineName: `Entrenamiento libre · ${fw.formatLabel} (${fw.durationMinutes} min)`,
      discipline: 'fullbody',
      disciplineLabel: 'Entrenamiento libre',
      durationMinutes: Math.max(1, Math.round(fw.durationMinutes)),
      durationSeconds: Math.max(60, Math.round(fw.durationMinutes * 60)),
      notes: `[Entrenamiento libre · Sustituye hoy] ${fw.completedRounds} rondas · ${fw.totals.totalReps} reps · ${rpeText}${painText}`,
      matchedRoutine: null,
      matchedLiftLogs: [],
      exerciseNames: fw.exercises.map((e) => e.name),
      completedSetsCount: fw.completedRounds * fw.exercises.length,
      totalSetsCount: fw.completedRounds * fw.exercises.length,
    });
  }

  for (const qt of quickTestSessions) {
    const matchedRoutine =
      (qt.routineId ? routineById.get(qt.routineId) : undefined) ||
      routineByTitle.get(normalizeText(qt.routineName)) ||
      null;

    const discipline: RoutineDiscipline = qt.discipline
      ? qt.discipline
      : matchedRoutine
      ? getDisciplineSpec(matchedRoutine.discipline, matchedRoutine.focus).id
      : inferDisciplineFromTitle(qt.routineName);
    const spec = getDisciplineSpec(discipline, qt.focus || matchedRoutine?.focus);

    const names = Array.from(
      new Set([
        ...qt.exercisesSummary.map((e) => e.name).filter(Boolean),
        ...(matchedRoutine?.exercises.map((e) => e.name).filter(Boolean) || []),
      ])
    );

    entries.push({
      id: `qt:${qt.id}`,
      source: 'quick_test',
      status: normalizeSessionIntegrityStatus(qt.status || 'exploratory_test'),
      dateKey: qt.dateKey,
      createdAtMs: qt.createdAtMs || resolveCreatedAtMs(undefined, qt.dateKey),
      routineId: qt.routineId,
      routineName: qt.routineName,
      discipline: spec.id,
      disciplineLabel: spec.label,
      durationMinutes: Math.max(0, Math.round(qt.durationSeconds / 60)),
      durationSeconds: Math.max(0, Math.round(qt.durationSeconds)),
      notes: qt.explanation,
      matchedRoutine,
      matchedLiftLogs: [],
      exerciseNames: names,
      completedSetsCount: qt.completedSetsCount,
      totalSetsCount: qt.totalPlannedSets,
      integrityTitle: qt.reasonTitle,
      integrityExplanation: qt.explanation,
      quickTestExercises: qt.exercisesSummary,
    });
  }

  entries.sort((a, b) => {
    if (a.dateKey !== b.dateKey) return b.dateKey.localeCompare(a.dateKey);
    return b.createdAtMs - a.createdAtMs;
  });

  return entries;
}

export function filterWorkoutHistoryEntries(
  entries: WorkoutHistoryEntry[],
  filters: WorkoutHistoryFilterOptions
): WorkoutHistoryEntry[] {
  const {
    query = '',
    discipline = 'all',
    status = 'all',
    dateRange = 'all',
    fromDate = '',
    toDate = '',
    todayKey = getTodayKey(),
  } = filters;

  const normQuery = normalizeText(query);
  let minDateKey = '';
  let maxDateKey = '';

  if (dateRange === '7d') {
    minDateKey = shiftDateKey(todayKey, -6);
    maxDateKey = todayKey;
  } else if (dateRange === '30d') {
    minDateKey = shiftDateKey(todayKey, -29);
    maxDateKey = todayKey;
  } else if (dateRange === '90d') {
    minDateKey = shiftDateKey(todayKey, -89);
    maxDateKey = todayKey;
  } else if (dateRange === 'custom') {
    minDateKey = fromDate.trim();
    maxDateKey = toDate.trim();
  }

  return entries.filter((entry) => {
    if (discipline !== 'all' && entry.discipline !== discipline) return false;
    if (status !== 'all' && entry.status !== status) return false;
    if (minDateKey && entry.dateKey < minDateKey) return false;
    if (maxDateKey && entry.dateKey > maxDateKey) return false;

    if (normQuery) {
      const searchable = [
        entry.routineName,
        entry.disciplineLabel,
        entry.notes,
        entry.integrityTitle || '',
        ...entry.exerciseNames,
        ...entry.matchedLiftLogs.map((l) => l.notes || ''),
      ]
        .map(normalizeText)
        .join(' | ');
      if (!searchable.includes(normQuery)) return false;
    }

    return true;
  });
}

export function formatHistoryDuration(durationSeconds: number, durationMinutes: number): string {
  if (durationSeconds > 0 && durationSeconds < 90) {
    return `${durationSeconds} s`;
  }
  const mins = Math.max(1, durationMinutes || Math.round(durationSeconds / 60));
  return `${mins} min`;
}
