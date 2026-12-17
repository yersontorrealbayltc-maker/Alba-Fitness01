import { RoutineDiscipline, RoutineFocus, WorkoutRoutine } from '../types';
import { getDisciplineSpec } from './disciplineEngine';
import { FOCUS_LABELS, normalizeExerciseKey } from './fitnessUtils';

export interface DeduplicatedRoutineEntry {
  primary: WorkoutRoutine;
  duplicateIds: string[];
  variantRoutines: WorkoutRoutine[];
  totalCount: number;
  exactCopyCount: number;
}

export interface RoutineCatalogFilterOptions {
  query?: string;
  focus?: 'all' | RoutineFocus;
  discipline?: 'all' | RoutineDiscipline;
}

export function normalizeRoutineTitle(title: string): string {
  return (title || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .trim();
}

function resolveTimestampMs(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (value instanceof Date) return value.getTime();
  if (value && typeof value === 'object') {
    const maybe = value as { toMillis?: () => number; seconds?: number };
    if (typeof maybe.toMillis === 'function') {
      const ms = maybe.toMillis();
      if (Number.isFinite(ms)) return ms;
    }
    if (typeof maybe.seconds === 'number' && Number.isFinite(maybe.seconds)) {
      return maybe.seconds * 1000;
    }
  }
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

function getExerciseSignature(routine: WorkoutRoutine): string {
  return (routine.exercises || [])
    .map((ex) => normalizeExerciseKey(ex.name))
    .filter(Boolean)
    .sort()
    .join('|');
}

function compareRoutinePriority(a: WorkoutRoutine, b: WorkoutRoutine): number {
  const aScheduled = a.scheduledDays?.length || 0;
  const bScheduled = b.scheduledDays?.length || 0;
  if (aScheduled !== bScheduled) return bScheduled - aScheduled;

  const aEx = a.exercises?.length || 0;
  const bEx = b.exercises?.length || 0;
  if (aEx !== bEx) return bEx - aEx;

  if (Boolean(a.assignedByCoach) !== Boolean(b.assignedByCoach)) {
    return a.assignedByCoach ? -1 : 1;
  }

  const aTime = Math.max(resolveTimestampMs(a.updatedAt), resolveTimestampMs(a.createdAt));
  const bTime = Math.max(resolveTimestampMs(b.updatedAt), resolveTimestampMs(b.createdAt));
  return bTime - aTime;
}

export function deduplicateRoutineCatalog(
  routines: WorkoutRoutine[]
): DeduplicatedRoutineEntry[] {
  const uniqueById = new Map<string, WorkoutRoutine>();
  const orderKeys: string[] = [];

  for (const routine of routines) {
    if (!routine || !routine.id) continue;
    if (!uniqueById.has(routine.id)) {
      uniqueById.set(routine.id, routine);
    }
  }

  const groupedByTitle = new Map<string, WorkoutRoutine[]>();
  for (const routine of uniqueById.values()) {
    const key = normalizeRoutineTitle(routine.title) || `__untitled_${routine.id}`;
    if (!groupedByTitle.has(key)) {
      groupedByTitle.set(key, []);
      orderKeys.push(key);
    }
    groupedByTitle.get(key)!.push(routine);
  }

  const entries: DeduplicatedRoutineEntry[] = [];
  for (const key of orderKeys) {
    const group = groupedByTitle.get(key)!;
    if (group.length === 1) {
      entries.push({
        primary: group[0],
        duplicateIds: [],
        variantRoutines: [],
        totalCount: 1,
        exactCopyCount: 1,
      });
      continue;
    }

    const sorted = [...group].sort(compareRoutinePriority);
    const primary = sorted[0];
    const primarySig = getExerciseSignature(primary);
    const duplicateIds: string[] = [];
    const variantRoutines: WorkoutRoutine[] = [];

    for (let i = 1; i < sorted.length; i++) {
      const candidate = sorted[i];
      if (getExerciseSignature(candidate) === primarySig) {
        duplicateIds.push(candidate.id);
      } else {
        variantRoutines.push(candidate);
      }
    }

    entries.push({
      primary,
      duplicateIds,
      variantRoutines,
      totalCount: 1 + duplicateIds.length + variantRoutines.length,
      exactCopyCount: 1 + duplicateIds.length,
    });
  }

  return entries;
}

export function filterDeduplicatedRoutines(
  entries: DeduplicatedRoutineEntry[],
  options: RoutineCatalogFilterOptions
): DeduplicatedRoutineEntry[] {
  const { query = '', focus = 'all', discipline = 'all' } = options;
  const normQuery = normalizeRoutineTitle(query);

  return entries.filter((entry) => {
    const primary = entry.primary;
    const spec = getDisciplineSpec(primary.discipline, primary.focus);

    if (focus !== 'all' && primary.focus !== focus) return false;
    if (discipline !== 'all' && spec.id !== discipline) return false;

    if (normQuery) {
      const searchable = [
        primary.title,
        spec.label,
        FOCUS_LABELS[primary.focus] || '',
        ...primary.exercises.map((e) => e.name),
        ...entry.variantRoutines.flatMap((v) => [v.title, ...v.exercises.map((e) => e.name)]),
      ]
        .map(normalizeRoutineTitle)
        .join(' | ');

      if (!searchable.includes(normQuery)) return false;
    }

    return true;
  });
}
