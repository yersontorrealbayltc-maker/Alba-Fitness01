import type {
  AttendanceLog,
  RoutinePhase,
  TrainingProgramRecord,
  WorkoutRoutine,
} from '../types.js';
import {
  formatUtcMsToDateKey,
  parseDateKeyUtcMs,
} from './canonicalAthleteTruth.js';

export type DayCode = 'lun' | 'mar' | 'mie' | 'jue' | 'vie' | 'sab' | 'dom';

export type ScheduledInstanceStatus =
  | 'planned'
  | 'completed'
  | 'skipped'
  | 'rescheduled'
  | 'cancelled';

export type MissedSessionReason =
  | 'unknown'
  | 'voluntary_rest'
  | 'busy'
  | 'illness'
  | 'pain_or_injury'
  | 'cancelled_by_user';

export type SessionPriorityTier = 'key' | 'complementary' | 'optional';

export interface ScheduledSessionInstance {
  id: string;
  programId: string | null;
  routineId: string;
  routineTitle: string;
  dateKey: string;
  dayCode: DayCode;
  timeZone: string;
  microcycleOrder: number;
  status: ScheduledInstanceStatus;
  reason?: MissedSessionReason;
  executedAttendanceId?: string;
  rescheduledFromDateKey?: string;
  rescheduledToDateKey?: string;
  adjustedSetsDelta?: number;
  combinedFromRoutineId?: string;
  combinedFromRoutineTitle?: string;
  optionCode?: RescheduleOptionCode;
  programVersion: number;
  priority: SessionPriorityTier;
  isSkillOrderSensitive: boolean;
  muscleGroups: string[];
  movementPatterns: string[];
  estimatedSets: number;
  fatigueProfile: 'high' | 'moderate' | 'low';
}

export type RescheduleOptionCode =
  | 'A_shift_forward'
  | 'B_keep_today_skip_missed'
  | 'C_combine_compatible_reduced'
  | 'D_distribute_pending_work'
  | 'E_drop_secondary_keep_priority'
  | 'F_reorganize_microcycle';

export interface RescheduleOptionEvaluation {
  code: RescheduleOptionCode;
  label: string;
  allowed: boolean;
  blockedReason?: string;
  score: number;
  explanation: string;
  whatMoves: string;
  whatStays: string;
  whatCombinesOrDrops: string;
  resultingWeeklySets: number;
  volumeDuplicated: boolean;
  proposedOverrides: CalendarInstanceOverride[];
}

export interface MissedSessionReschedulePlan {
  hasMissedSessions: boolean;
  missedInstances: ScheduledSessionInstance[];
  todayInstance: ScheduledSessionInstance | null;
  recommendedOption: RescheduleOptionEvaluation | null;
  alternatives: RescheduleOptionEvaluation[];
  requiresConfirmation: true;
  historicalRecordsUntouched: true;
  insufficientDataNotice: string | null;
  summary: string;
}

export interface CalendarInstanceOverride {
  id: string;
  uid: string;
  instanceId: string;
  routineId: string;
  originalDateKey: string;
  newDateKey?: string;
  status: ScheduledInstanceStatus;
  reason?: MissedSessionReason;
  adjustedSetsDelta?: number;
  combinedFromRoutineId?: string;
  combinedFromRoutineTitle?: string;
  optionCode?: RescheduleOptionCode;
  decisionId?: string;
  programVersion: number;
  createdAtIso: string;
}

export interface TodayCalendarResolution {
  kind:
    | 'scheduled_today'
    | 'rescheduled_today'
    | 'completed_today'
    | 'rest_day'
    | 'no_program_scheduled';
  dateKey: string;
  dayCode: DayCode;
  instance: ScheduledSessionInstance | null;
  routine: WorkoutRoutine | null;
  nextUpcomingInstance: ScheduledSessionInstance | null;
  reason: string;
}

export interface MicrocycleCalendarSnapshot {
  weekStartDateKey: string;
  weekEndDateKey: string;
  referenceDateKey: string;
  timeZone: string;
  activeProgramId: string | null;
  activeProgramTitle: string | null;
  programVersion: number;
  instances: ScheduledSessionInstance[];
  todayResolution: TodayCalendarResolution;
  completedCount: number;
  plannedRemainingCount: number;
  missedCount: number;
  rescheduledCount: number;
  plannedTotalSets: number;
  completedTotalSets: number;
}

const DAY_CODES_BY_UTC_DAY: DayCode[] = ['dom', 'lun', 'mar', 'mie', 'jue', 'vie', 'sab'];
const ORDERED_WEEK_DAYS: DayCode[] = ['lun', 'mar', 'mie', 'jue', 'vie', 'sab', 'dom'];

const DAY_ALIASES: Record<string, DayCode> = {
  lun: 'lun',
  lunes: 'lun',
  mon: 'lun',
  monday: 'lun',
  mar: 'mar',
  martes: 'mar',
  tue: 'mar',
  tuesday: 'mar',
  mie: 'mie',
  miercoles: 'mie',
  miércoles: 'mie',
  wed: 'mie',
  wednesday: 'mie',
  jue: 'jue',
  jueves: 'jue',
  thu: 'jue',
  thursday: 'jue',
  vie: 'vie',
  viernes: 'vie',
  fri: 'vie',
  friday: 'vie',
  sab: 'sab',
  sabado: 'sab',
  sábado: 'sab',
  sat: 'sab',
  saturday: 'sab',
  dom: 'dom',
  domingo: 'dom',
  sun: 'dom',
  sunday: 'dom',
};

export function normalizeDayCode(raw: string): DayCode | null {
  const clean = String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
  return DAY_ALIASES[clean] ?? null;
}

export function getDayCodeForDateKey(dateKey: string): DayCode {
  const ms = parseDateKeyUtcMs(dateKey);
  const utcDay = new Date(ms).getUTCDay();
  return DAY_CODES_BY_UTC_DAY[utcDay] ?? 'lun';
}

export function getMondayDateKey(referenceDateKey: string): string {
  const ms = parseDateKeyUtcMs(referenceDateKey);
  const utcDay = new Date(ms).getUTCDay(); // 0=Sun..6=Sat
  const offsetFromMonday = utcDay === 0 ? 6 : utcDay - 1;
  return formatUtcMsToDateKey(ms - offsetFromMonday * 86_400_000);
}

export function addDaysToDateKey(dateKey: string, deltaDays: number): string {
  return formatUtcMsToDateKey(parseDateKeyUtcMs(dateKey) + deltaDays * 86_400_000);
}

function classifyRoutineBiomechanics(routine: WorkoutRoutine): {
  muscleGroups: string[];
  movementPatterns: string[];
  estimatedSets: number;
  fatigueProfile: 'high' | 'moderate' | 'low';
  priority: SessionPriorityTier;
  isSkillOrderSensitive: boolean;
} {
  const muscles = new Set<string>();
  const patterns = new Set<string>();
  let totalSets = 0;

  for (const ex of routine.exercises || []) {
    totalSets += Math.max(1, ex.sets || 3);
    const mg = (ex.muscleGroup || '').toLowerCase();
    const nm = (ex.name || '').toLowerCase();

    if (/pierna|cuadricep|femoral|isquio|gluteo|gemelo|sentadilla|peso muerto|zancada/.test(`${mg} ${nm}`)) {
      muscles.add('pierna');
      patterns.add('lower_body');
    }
    if (/pecho|pectoral|empuje|banca|fondo|dip|flexion|planche|hspu/.test(`${mg} ${nm}`)) {
      muscles.add('empuje_superior');
      patterns.add('upper_push');
    }
    if (/espalda|dorsal|traccion|dominad|remo|pull|front lever|muscle/.test(`${mg} ${nm}`)) {
      muscles.add('traccion_superior');
      patterns.add('upper_pull');
    }
    if (/hombro|deltoid|lateral|militar|handstand|pino/.test(`${mg} ${nm}`)) {
      muscles.add('hombro');
      patterns.add('shoulder');
    }
    if (/brazo|bicep|tricep|antebrazo/.test(`${mg} ${nm}`)) {
      muscles.add('brazos');
      patterns.add('arms');
    }
    if (/core|abdom|plancha|l-sit|hollow/.test(`${mg} ${nm}`)) {
      muscles.add('core');
      patterns.add('core');
    }
    if (/cardio|carrera|hiit|movilidad|estiramiento/.test(`${mg} ${nm}`)) {
      muscles.add('acondicionamiento');
      patterns.add('conditioning');
    }
  }

  if (muscles.size === 0) {
    muscles.add(routine.focus || 'general');
    patterns.add(routine.focus || 'general');
  }

  const titleLower = `${routine.title} ${routine.sessionRole || ''}`.toLowerCase();
  const isSkillOrderSensitive =
    routine.discipline === 'gymnastics' ||
    routine.discipline === 'calisthenics' ||
    /skill|planche|front lever|handstand|pino|muscle.?up|tecnica|habilidad/.test(titleLower);

  const priority: SessionPriorityTier =
    /opcional|extra|movilidad|accesorio|complement|cardio suave/.test(titleLower) ||
    routine.focus === 'mobility'
      ? 'complementary'
      : 'key';

  const fatigueProfile: 'high' | 'moderate' | 'low' =
    totalSets >= 18 || /fuerza|pierna|peso muerto|sentadilla|planche|front lever|full/.test(titleLower)
      ? 'high'
      : totalSets <= 10 || routine.focus === 'mobility'
        ? 'low'
        : 'moderate';

  return {
    muscleGroups: Array.from(muscles),
    movementPatterns: Array.from(patterns),
    estimatedSets: totalSets,
    fatigueProfile,
    priority,
    isSkillOrderSensitive,
  };
}

export function computeMuscleOverlapRatio(a: string[], b: string[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  const setA = new Set(a);
  const shared = b.filter((m) => setA.has(m)).length;
  return shared / Math.max(1, Math.min(setA.size, new Set(b).size));
}

function getStorageKey(uid: string): string {
  return `alba_calendar_overrides_v1_${uid || 'anon'}`;
}

export function loadCalendarOverrides(uid: string): CalendarInstanceOverride[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(getStorageKey(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is CalendarInstanceOverride =>
        Boolean(item && typeof item.instanceId === 'string' && (!uid || item.uid === uid))
    );
  } catch {
    return [];
  }
}

/**
 * Trims stored overrides to at most `maxCount` entries while NEVER splitting
 * a multi-override `decisionId` group (e.g., Option E's cancel + reschedule pair).
 * Whole oldest decision groups are evicted atomically.
 */
export function pruneOverridesAtomicallyByDecision(
  overrides: CalendarInstanceOverride[],
  maxCount = 60
): CalendarInstanceOverride[] {
  const byInstance = new Map<string, CalendarInstanceOverride>();
  for (const ov of overrides) {
    if (!ov || typeof ov.instanceId !== 'string' || !ov.instanceId) continue;
    byInstance.set(ov.instanceId, ov);
  }
  const deduped = Array.from(byInstance.values());
  if (deduped.length <= maxCount) {
    return deduped;
  }

  // Group overrides atomically by decisionId (fallback to instanceId if decisionId missing)
  const groupsMap = new Map<string, CalendarInstanceOverride[]>();
  for (const ov of deduped) {
    const groupKey = ov.decisionId ? `dec:${ov.decisionId}` : `inst:${ov.instanceId}`;
    const list = groupsMap.get(groupKey) || [];
    list.push(ov);
    groupsMap.set(groupKey, list);
  }

  // Sort groups newest-first by latest createdAtIso in the group
  const groups = Array.from(groupsMap.entries())
    .map(([key, items]) => {
      let newestIso = '';
      for (const item of items) {
        if ((item.createdAtIso || '') > newestIso) {
          newestIso = item.createdAtIso || '';
        }
      }
      return { key, items, newestIso };
    })
    .sort((a, b) => b.newestIso.localeCompare(a.newestIso));

  const kept: CalendarInstanceOverride[] = [];
  for (const group of groups) {
    if (kept.length + group.items.length <= maxCount) {
      kept.push(...group.items);
    } else if (kept.length === 0) {
      // Never half-split even if the single newest group exceeds maxCount
      kept.push(...group.items);
      break;
    }
  }

  return kept.sort((a, b) => (a.createdAtIso || '').localeCompare(b.createdAtIso || ''));
}

export function saveCalendarOverrides(
  uid: string,
  overrides: CalendarInstanceOverride[]
): CalendarInstanceOverride[] {
  const owned = overrides.filter((ov) => !uid || ov.uid === uid);
  const clean = pruneOverridesAtomicallyByDecision(owned, 60);
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(getStorageKey(uid), JSON.stringify(clean));
    } catch {
      // ignore quota
    }
  }
  return clean;
}

export function applyCalendarOverridesTransactional(
  uid: string,
  existing: CalendarInstanceOverride[],
  incoming: CalendarInstanceOverride[]
): CalendarInstanceOverride[] {
  // Never duplicate an already rescheduled instance to the same date
  const byInstance = new Map<string, CalendarInstanceOverride>();
  for (const item of existing) {
    if (!uid || item.uid === uid) {
      byInstance.set(item.instanceId, item);
    }
  }
  for (const next of incoming) {
    if (uid && next.uid !== uid) continue;
    byInstance.set(next.instanceId, next);
  }
  return saveCalendarOverrides(uid, Array.from(byInstance.values()));
}

export function revertCalendarOverridesByDecision(
  uid: string,
  existing: CalendarInstanceOverride[],
  decisionId: string
): CalendarInstanceOverride[] {
  const remaining = existing.filter((o) => o.decisionId !== decisionId);
  return saveCalendarOverrides(uid, remaining);
}

export interface MaterializeScheduledRoutineResult {
  routine: WorkoutRoutine;
  materialized: boolean;
  skippedReason?: 'not_combining_option' | 'source_routine_missing' | 'source_routine_empty';
}

/**
 * Detailed safe materialization for Options C (combine compatible reduced) and D (distribute pending work).
 * Fails safely by returning `baseRoutine` completely unmodified whenever the source routine cannot be
 * positively identified or has zero exercises (never mutating unrelated exercises as a fallback).
 */
export function materializeScheduledRoutineForInstanceDetailed(
  baseRoutine: WorkoutRoutine,
  instance: ScheduledSessionInstance,
  allRoutines: WorkoutRoutine[]
): MaterializeScheduledRoutineResult {
  const isOptionC = instance.optionCode === 'C_combine_compatible_reduced';
  const isOptionD = instance.optionCode === 'D_distribute_pending_work';
  if (!isOptionC && !isOptionD) {
    return {
      routine: baseRoutine,
      materialized: false,
      skippedReason: 'not_combining_option',
    };
  }

  const normalizeExName = (name: string): string =>
    (name || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim();

  const sourceRoutine =
    (instance.combinedFromRoutineId
      ? allRoutines.find((r) => r.id === instance.combinedFromRoutineId)
      : undefined) ||
    (instance.combinedFromRoutineTitle
      ? allRoutines.find((r) =>
          instance.combinedFromRoutineTitle!
            .toLowerCase()
            .startsWith(r.title.trim().toLowerCase())
        )
      : undefined) ||
    null;

  if (!sourceRoutine) {
    return {
      routine: baseRoutine,
      materialized: false,
      skippedReason: 'source_routine_missing',
    };
  }

  if (!Array.isArray(sourceRoutine.exercises) || sourceRoutine.exercises.length === 0) {
    return {
      routine: baseRoutine,
      materialized: false,
      skippedReason: 'source_routine_empty',
    };
  }

  const clonedExercises = baseRoutine.exercises.map((ex) => ({ ...ex }));

  if (isOptionC) {
    // 1. Reduce accessory/later exercises' sets first without dropping any exercise below 1 set
    let setsToTrim = Math.max(1, Math.abs(instance.adjustedSetsDelta || 2));
    for (let i = clonedExercises.length - 1; i >= 0 && setsToTrim > 0; i -= 1) {
      const currentSets = Math.max(1, clonedExercises[i].sets);
      if (currentSets > 1) {
        const cut = Math.min(setsToTrim, currentSets - 1);
        clonedExercises[i] = {
          ...clonedExercises[i],
          sets: currentSets - cut,
          selectionReason:
            clonedExercises[i].selectionReason ||
            'Volumen recortado para combinar bloque compatible (Opción C)',
        };
        setsToTrim -= cut;
      }
    }

    // 2. Inject 1–2 primary compound exercises from the missed compatible routine with reduced sets
    const existingNames = new Set(clonedExercises.map((e) => normalizeExName(e.name)));
    const primaryFromSource = sourceRoutine.exercises.slice(0, 2);
    for (const srcEx of primaryFromSource) {
      if (clonedExercises.length >= 20) break;
      const norm = normalizeExName(srcEx.name);
      if (existingNames.has(norm)) continue;
      existingNames.add(norm);
      const reducedSets = Math.max(2, Math.min(3, Math.ceil((srcEx.sets || 3) * 0.65)));
      clonedExercises.push({
        ...srcEx,
        id: `${srcEx.id}_comb_${instance.dateKey}`,
        sets: reducedSets,
        selectionReason: `Bloque integrado de ${sourceRoutine.title} (Opción C · series reducidas)`,
      });
    }

    const baseNote = baseRoutine.notes ? `${baseRoutine.notes} · ` : '';
    return {
      materialized: true,
      routine: {
        ...baseRoutine,
        exercises: clonedExercises,
        estimatedMinutes: Math.min(
          180,
          Math.max(baseRoutine.estimatedMinutes, baseRoutine.estimatedMinutes + 8)
        ),
        notes: `${baseNote}Ajuste temporal (${instance.dateKey}): bloques combinados con ${sourceRoutine.title} con volumen reducido.`.slice(
          0,
          500
        ),
      },
    };
  }

  // Option D: Distribute +2 key sets strictly from the identified missed priority routine
  const setsToAdd = Math.max(1, Math.min(4, instance.adjustedSetsDelta || 2));
  const primaryEx = sourceRoutine.exercises[0];
  const normPrimary = normalizeExName(primaryEx.name);
  const existingIdx = clonedExercises.findIndex((e) => normalizeExName(e.name) === normPrimary);
  if (existingIdx >= 0) {
    clonedExercises[existingIdx] = {
      ...clonedExercises[existingIdx],
      sets: Math.min(20, clonedExercises[existingIdx].sets + setsToAdd),
      selectionReason: `Estímulo clave distribuido (+${setsToAdd} series, Opción D)`,
    };
  } else if (clonedExercises.length < 20) {
    clonedExercises.push({
      ...primaryEx,
      id: `${primaryEx.id}_dist_${instance.dateKey}`,
      sets: setsToAdd,
      selectionReason: `Estímulo clave distribuido de ${sourceRoutine.title} (+${setsToAdd} series, Opción D)`,
    });
  }

  const baseNote = baseRoutine.notes ? `${baseRoutine.notes} · ` : '';
  return {
    materialized: true,
    routine: {
      ...baseRoutine,
      exercises: clonedExercises,
      estimatedMinutes: Math.min(180, baseRoutine.estimatedMinutes + 6),
      notes: `${baseNote}Ajuste temporal (${instance.dateKey}): +${setsToAdd} series clave distribuidas de ${sourceRoutine.title}.`.slice(
        0,
        500
      ),
    },
  };
}

/**
 * Materializes real executable exercises and sets for a scheduled session instance
 * when a rescheduling override (Option C combine or Option D distribute) modifies it.
 * Never mutates the original routine template in place; fails safely by returning `baseRoutine`
 * untouched if the source routine cannot be resolved.
 */
export function materializeScheduledRoutineForInstance(
  baseRoutine: WorkoutRoutine,
  instance: ScheduledSessionInstance,
  allRoutines: WorkoutRoutine[]
): WorkoutRoutine {
  return materializeScheduledRoutineForInstanceDetailed(baseRoutine, instance, allRoutines).routine;
}

/**
 * Builds the canonical weekly microcycle calendar directly from:
 * 1) Active Program's linked routines (primary planning truth), OR
 * 2) Explicitly scheduled routines if no active program exists.
 * NEVER fabricates a session on a rest day by falling back to routines[0].
 */
export function buildMicrocycleCalendar(input: {
  activeProgram: TrainingProgramRecord | null;
  routines: WorkoutRoutine[];
  attendanceLogs: AttendanceLog[];
  referenceDateKey: string;
  timeZone?: string;
  overrides?: CalendarInstanceOverride[];
  restDayCodes?: string[];
  dayClosedForToday?: boolean;
}): MicrocycleCalendarSnapshot {
  const {
    activeProgram,
    routines,
    attendanceLogs,
    referenceDateKey,
    timeZone = 'UTC',
    overrides = [],
    restDayCodes = [],
    dayClosedForToday = false,
  } = input;

  const weekStartDateKey = getMondayDateKey(referenceDateKey);
  const weekEndDateKey = addDaysToDateKey(weekStartDateKey, 6);
  const programVersion = activeProgram?.currentVersion ?? 1;

  // Determine canonical scheduled routines: active program routines take strict precedence
  const nonArchivedRoutines = routines.filter((r) => !r.archived);
  const linkedProgramRoutines = activeProgram
    ? nonArchivedRoutines.filter((r) => r.programId === activeProgram.id)
    : [];

  // Only routines in active program OR explicitly scheduled by the user enter the active calendar
  const calendarRoutines =
    linkedProgramRoutines.length > 0
      ? linkedProgramRoutines
      : nonArchivedRoutines.filter((r) => Array.isArray(r.scheduledDays) && r.scheduledDays.length > 0);

  const restSet = new Set(
    restDayCodes.map(normalizeDayCode).filter((d): d is DayCode => Boolean(d))
  );
  const overrideByInstanceId = new Map<string, CalendarInstanceOverride>(
    overrides.map((o) => [o.instanceId, o])
  );

  // Map real attendance logs inside this week by dateKey
  const attendanceByDate = new Map<string, AttendanceLog[]>();
  for (const att of attendanceLogs) {
    if (att.dateKey >= weekStartDateKey && att.dateKey <= weekEndDateKey) {
      const list = attendanceByDate.get(att.dateKey) || [];
      list.push(att);
      attendanceByDate.set(att.dateKey, list);
    }
  }

  const instances: ScheduledSessionInstance[] = [];
  let orderCounter = 0;

  for (let offset = 0; offset < 7; offset += 1) {
    const dateKey = addDaysToDateKey(weekStartDateKey, offset);
    const dayCode = ORDERED_WEEK_DAYS[offset];
    if (restSet.has(dayCode)) continue;

    const matchingRoutines = calendarRoutines.filter((r) =>
      (r.scheduledDays || []).some((d) => normalizeDayCode(d) === dayCode)
    );

    for (const routine of matchingRoutines) {
      orderCounter += 1;
      const instanceId = `inst_${activeProgram?.id || 'custom'}_${routine.id}_${dateKey}`;
      const bio = classifyRoutineBiomechanics(routine);
      const ov = overrideByInstanceId.get(instanceId);

      const effectiveDateKey = ov?.newDateKey && ov.status === 'rescheduled' ? ov.newDateKey : dateKey;
      const effectiveDayCode = getDayCodeForDateKey(effectiveDateKey);

      // Check real execution strictly matching routineId (if present) or exact routine title.
      // NEVER falls back to an unrelated attendance log on the same day.
      const logsOnDay = attendanceByDate.get(effectiveDateKey) || [];
      const matchingAtt = logsOnDay.find((a) => {
        const attRoutineId = typeof a.routineId === 'string' ? a.routineId.trim() : '';
        if (attRoutineId) {
          return attRoutineId === routine.id;
        }
        const attName = (a.routineName || '').trim().toLowerCase();
        const routineTitle = (routine.title || '').trim().toLowerCase();
        return Boolean(attName && routineTitle && attName === routineTitle);
      });

      let status: ScheduledInstanceStatus = 'planned';
      let reason: MissedSessionReason | undefined = ov?.reason;

      if (matchingAtt) {
        status = 'completed';
      } else if (ov) {
        status = ov.status;
      } else if (
        effectiveDateKey < referenceDateKey ||
        (dayClosedForToday && effectiveDateKey === referenceDateKey)
      ) {
        // Past planned session with no real execution -> detected as missed (never marked completed!)
        status = 'skipped';
        reason = reason || 'unknown';
      }

      instances.push({
        id: instanceId,
        programId: activeProgram?.id ?? routine.programId ?? null,
        routineId: routine.id,
        routineTitle: routine.title,
        dateKey: effectiveDateKey,
        dayCode: effectiveDayCode,
        timeZone,
        microcycleOrder: orderCounter,
        status,
        reason,
        executedAttendanceId: matchingAtt?.id,
        rescheduledFromDateKey: ov?.newDateKey ? dateKey : undefined,
        rescheduledToDateKey: ov?.newDateKey,
        adjustedSetsDelta: ov?.adjustedSetsDelta,
        combinedFromRoutineId: ov?.combinedFromRoutineId,
        combinedFromRoutineTitle: ov?.combinedFromRoutineTitle,
        optionCode: ov?.optionCode,
        programVersion,
        priority: bio.priority,
        isSkillOrderSensitive: bio.isSkillOrderSensitive,
        muscleGroups: bio.muscleGroups,
        movementPatterns: bio.movementPatterns,
        estimatedSets: Math.max(4, bio.estimatedSets + (ov?.adjustedSetsDelta || 0)),
        fatigueProfile: bio.fatigueProfile,
      });
    }
  }

  // Deduplicate instances strictly by stable ID and sort chronologically
  const uniqueInstances = Array.from(new Map(instances.map((i) => [i.id, i])).values()).sort(
    (a, b) => a.dateKey.localeCompare(b.dateKey) || a.microcycleOrder - b.microcycleOrder
  );

  // Explicit Today Resolution (NEVER silently picks routines[0] on a rest day!)
  const todayDayCode = getDayCodeForDateKey(referenceDateKey);
  const todayInstances = uniqueInstances.filter(
    (i) => i.dateKey === referenceDateKey && i.status !== 'cancelled' && i.status !== 'skipped'
  );
  const primaryToday =
    todayInstances.find((i) => i.status === 'rescheduled') ||
    todayInstances.find((i) => i.status === 'planned') ||
    todayInstances.find((i) => i.status === 'completed') ||
    null;

  const nextUpcoming =
    uniqueInstances.find(
      (i) => i.dateKey > referenceDateKey && (i.status === 'planned' || i.status === 'rescheduled')
    ) || null;

  const routineById = new Map(routines.map((r) => [r.id, r]));
  let todayResolution: TodayCalendarResolution;

  if (primaryToday) {
    const baseRoutine = routineById.get(primaryToday.routineId) || null;
    const routine = baseRoutine
      ? materializeScheduledRoutineForInstance(baseRoutine, primaryToday, routines)
      : null;
    todayResolution = {
      kind:
        primaryToday.status === 'completed'
          ? 'completed_today'
          : primaryToday.status === 'rescheduled'
            ? 'rescheduled_today'
            : 'scheduled_today',
      dateKey: referenceDateKey,
      dayCode: todayDayCode,
      instance: primaryToday,
      routine,
      nextUpcomingInstance: nextUpcoming,
      reason:
        primaryToday.status === 'completed'
          ? `Sesión completada hoy (${primaryToday.routineTitle}).`
          : primaryToday.status === 'rescheduled'
            ? `Sesión reprogramada para hoy desde ${primaryToday.rescheduledFromDateKey}: ${primaryToday.routineTitle}.`
            : `Instancia programada para hoy en tu calendario activo: ${primaryToday.routineTitle}.`,
    };
  } else if (calendarRoutines.length === 0) {
    todayResolution = {
      kind: 'no_program_scheduled',
      dateKey: referenceDateKey,
      dayCode: todayDayCode,
      instance: null,
      routine: null,
      nextUpcomingInstance: null,
      reason:
        'No tienes un programa activo ni rutinas con días asignados en el calendario. Asigna días o activa un programa para activar el mando diario.',
    };
  } else {
    todayResolution = {
      kind: 'rest_day',
      dateKey: referenceDateKey,
      dayCode: todayDayCode,
      instance: null,
      routine: null,
      nextUpcomingInstance: nextUpcoming,
      reason: nextUpcoming
        ? `Hoy es día de recuperación planificada (sin sesión asignada). Próxima sesión: ${nextUpcoming.routineTitle} el ${nextUpcoming.dateKey}.`
        : 'Hoy es día de recuperación planificada según tu calendario activo.',
    };
  }

  return {
    weekStartDateKey,
    weekEndDateKey,
    referenceDateKey,
    timeZone,
    activeProgramId: activeProgram?.id ?? null,
    activeProgramTitle: activeProgram?.title ?? null,
    programVersion,
    instances: uniqueInstances,
    todayResolution,
    completedCount: uniqueInstances.filter((i) => i.status === 'completed').length,
    plannedRemainingCount: uniqueInstances.filter(
      (i) => (i.status === 'planned' || i.status === 'rescheduled') && i.dateKey >= referenceDateKey
    ).length,
    missedCount: uniqueInstances.filter(
      (i) => i.status === 'skipped' && i.reason !== 'voluntary_rest' && i.reason !== 'cancelled_by_user'
    ).length,
    rescheduledCount: uniqueInstances.filter((i) => i.status === 'rescheduled').length,
    plannedTotalSets: uniqueInstances.reduce((acc, i) => acc + i.estimatedSets, 0),
    completedTotalSets: uniqueInstances
      .filter((i) => i.status === 'completed')
      .reduce((acc, i) => acc + i.estimatedSets, 0),
  };
}

/**
 * Intelligent Missed-Session Microcycle Rescheduler.
 * Evaluates all 6 options (A–F) using real overlap, recovery, fatigue, remaining days,
 * skill-order constraints, and strict anti-overtraining guardrails.
 */
export function evaluateMissedSessionReschedule(input: {
  uid: string;
  calendar: MicrocycleCalendarSnapshot;
  currentPhase: RoutinePhase;
  fatigueHigh?: boolean;
  reportedReason?: MissedSessionReason;
  remainingAvailableDaysThisWeek?: number;
  hasSufficientHistory?: boolean;
}): MissedSessionReschedulePlan {
  const {
    uid,
    calendar,
    currentPhase,
    fatigueHigh = false,
    reportedReason = 'unknown',
    hasSufficientHistory = true,
  } = input;

  const missedInstances = calendar.instances.filter(
    (i) => i.status === 'skipped' && i.reason !== 'voluntary_rest' && i.reason !== 'cancelled_by_user'
  );

  if (missedInstances.length === 0) {
    return {
      hasMissedSessions: false,
      missedInstances: [],
      todayInstance: calendar.todayResolution.instance,
      recommendedOption: null,
      alternatives: [],
      requiresConfirmation: true,
      historicalRecordsUntouched: true,
      insufficientDataNotice: null,
      summary: 'Calendario al día: no hay sesiones omitidas pendientes de replanificación esta semana.',
    };
  }

  const latestMissed = missedInstances[missedInstances.length - 1];
  const todayInstance = calendar.todayResolution.instance;
  const remainingPlanned = calendar.instances.filter(
    (i) => i.dateKey >= calendar.referenceDateKey && (i.status === 'planned' || i.status === 'rescheduled')
  );

  const daysLeftKeys: string[] = [];
  for (let d = 0; d < 7; d += 1) {
    const dk = addDaysToDateKey(calendar.referenceDateKey, d);
    if (dk <= calendar.weekEndDateKey) daysLeftKeys.push(dk);
  }
  const occupiedKeys = new Set(remainingPlanned.map((i) => i.dateKey));
  const freeDaysLeft = daysLeftKeys.filter((dk) => !occupiedKeys.has(dk));
  const effectiveAvailableDays =
    typeof input.remainingAvailableDaysThisWeek === 'number'
      ? Math.max(0, input.remainingAvailableDaysThisWeek)
      : daysLeftKeys.length;

  const overlapWithToday = todayInstance
    ? computeMuscleOverlapRatio(latestMissed.muscleGroups, todayInstance.muscleGroups)
    : 0;

  const isIllnessOrPain =
    reportedReason === 'illness' ||
    reportedReason === 'pain_or_injury' ||
    missedInstances.some((m) => m.reason === 'illness' || m.reason === 'pain_or_injury');

  const isMultipleConsecutiveMissed = missedInstances.length >= 2;
  const isDeloadOrHighFatigue = currentPhase === 'descarga' || fatigueHigh;
  const isSkillOrderRequired =
    latestMissed.isSkillOrderSensitive || remainingPlanned.some((i) => i.isSkillOrderSensitive);
  const nowIso = new Date().toISOString();
  const baseWeeklySets = calendar.plannedTotalSets;
  const completedPlusRemainingSets =
    calendar.completedTotalSets + remainingPlanned.reduce((a, b) => a + b.estimatedSets, 0);

  const options: RescheduleOptionEvaluation[] = [];

  // OPTION A: Move missed session to next available day & shift remaining
  const canShiftCleanly =
    !isIllnessOrPain &&
    !isDeloadOrHighFatigue &&
    !isMultipleConsecutiveMissed &&
    freeDaysLeft.length >= 1 &&
    effectiveAvailableDays >= remainingPlanned.length + 1;

  const shiftTargetDay =
    todayInstance === null && daysLeftKeys.includes(calendar.referenceDateKey)
      ? calendar.referenceDateKey
      : freeDaysLeft[0] || calendar.referenceDateKey;

  // Check if shifting creates adjacent overlapping high-fatigue days
  const prevDay = addDaysToDateKey(shiftTargetDay, -1);
  const nextDay = addDaysToDateKey(shiftTargetDay, 1);
  const adjacentInstances = calendar.instances.filter(
    (i) => (i.dateKey === prevDay || i.dateKey === nextDay) && i.status !== 'skipped'
  );
  const adjacentOverlap = adjacentInstances.reduce(
    (max, adj) => Math.max(max, computeMuscleOverlapRatio(latestMissed.muscleGroups, adj.muscleGroups)),
    0
  );

  const optionAOverrides: CalendarInstanceOverride[] = [];
  if (canShiftCleanly) {
    if (todayInstance && overlapWithToday === 0 && freeDaysLeft.length >= 1) {
      // Example: Missed Legs, today is Upper -> move missed Legs to today or next free slot without overlap
      optionAOverrides.push({
        id: `ov_shift_${latestMissed.id}`,
        uid,
        instanceId: latestMissed.id,
        routineId: latestMissed.routineId,
        originalDateKey: latestMissed.dateKey,
        newDateKey: shiftTargetDay,
        status: 'rescheduled',
        reason: reportedReason,
        optionCode: 'A_shift_forward',
        programVersion: calendar.programVersion,
        createdAtIso: nowIso,
      });
    } else {
      optionAOverrides.push({
        id: `ov_shift_${latestMissed.id}`,
        uid,
        instanceId: latestMissed.id,
        routineId: latestMissed.routineId,
        originalDateKey: latestMissed.dateKey,
        newDateKey: shiftTargetDay,
        status: 'rescheduled',
        reason: reportedReason,
        optionCode: 'A_shift_forward',
        programVersion: calendar.programVersion,
        createdAtIso: nowIso,
      });
    }
  }

  const optionAAllowed =
    canShiftCleanly && !(adjacentOverlap >= 0.5 && latestMissed.fatigueProfile === 'high');

  options.push({
    code: 'A_shift_forward',
    label: 'Mover la sesión omitida al próximo día disponible sin solapamiento',
    allowed: optionAAllowed,
    blockedReason: !optionAAllowed
      ? isIllnessOrPain
        ? 'Bloqueada por enfermedad o dolor reportado: prioridad recuperación.'
        : isDeloadOrHighFatigue
          ? 'Bloqueada por fatiga alta o semana de descarga.'
          : isMultipleConsecutiveMissed
            ? 'Hay 2 o más sesiones omitidas: desplazar todas comprimiría demasiado el descanso.'
            : adjacentOverlap >= 0.5
              ? 'Desplazar la sesión causaría solapamiento muscular en días consecutivos.'
              : 'No hay suficientes días libres esta semana para desplazar la sesión.'
      : undefined,
    score: optionAAllowed
      ? 86 + (isSkillOrderRequired ? 10 : 0) + (overlapWithToday === 0 ? 6 : -8)
      : 0,
    explanation: optionAAllowed
      ? `Reprogramar "${latestMissed.routineTitle}" al ${shiftTargetDay} respeta la recuperación (${Math.round(adjacentOverlap * 100)}% solapamiento adyacente) y mantiene íntegro el orden del microciclo sin duplicar volumen.`
      : 'No es viable desplazar la sesión sin comprometer el descanso o la disponibilidad semanal.',
    whatMoves: optionAAllowed ? `"${latestMissed.routineTitle}" pasa del ${latestMissed.dateKey} al ${shiftTargetDay}.` : 'Ninguna sesión se mueve.',
    whatStays: todayInstance ? `Hoy se conserva "${todayInstance.routineTitle}".` : 'El resto de días planificados se mantiene estable.',
    whatCombinesOrDrops: 'No se elimina ni duplica ningún bloque.',
    resultingWeeklySets: Math.min(baseWeeklySets, completedPlusRemainingSets + latestMissed.estimatedSets),
    volumeDuplicated: false,
    proposedOverrides: optionAOverrides,
  });

  // OPTION B: Keep today's session & skip missed cleanly
  const optionBScore =
    (isIllnessOrPain ? 82 : 0) +
    (isDeloadOrHighFatigue ? 88 : 0) +
    (overlapWithToday >= 0.5 ? 85 : 64) +
    (latestMissed.priority === 'complementary' ? 14 : 0) -
    (isSkillOrderRequired && !isIllnessOrPain ? 18 : 0);

  options.push({
    code: 'B_keep_today_skip_missed',
    label: 'Mantener la sesión de hoy y omitir la atrasada sin compensar',
    allowed: true,
    score: optionBScore,
    explanation:
      overlapWithToday >= 0.5
        ? `La sesión omitida ("${latestMissed.routineTitle}") comparte grupos musculares (${Math.round(overlapWithToday * 100)}%) con hoy ("${todayInstance?.routineTitle}"). Mantener hoy y dejar pasar la omitida evita acumular fatiga local excesiva.`
        : isIllnessOrPain || isDeloadOrHighFatigue
          ? 'Ante enfermedad, molestia o fatiga alta, intentar recuperar una sesión perdida empeora la recuperación. Mantener el ritmo normal protege la continuidad.'
          : 'Mantiene tu calendario estable y predecible sin comprimir descansos ni forzar volumen extra.',
    whatMoves: 'Ninguna sesión se desplaza.',
    whatStays: todayInstance
      ? `Se mantiene "${todayInstance.routineTitle}" hoy (${calendar.referenceDateKey}) y el resto del calendario.`
      : 'Se mantiene el calendario restante tal como está.',
    whatCombinesOrDrops: `"${latestMissed.routineTitle}" (${latestMissed.dateKey}) queda registrada como omitida (no completada).`,
    resultingWeeklySets: completedPlusRemainingSets,
    volumeDuplicated: false,
    proposedOverrides: [
      {
        id: `ov_skip_${latestMissed.id}`,
        uid,
        instanceId: latestMissed.id,
        routineId: latestMissed.routineId,
        originalDateKey: latestMissed.dateKey,
        status: 'skipped',
        reason: reportedReason === 'unknown' ? 'busy' : reportedReason,
        optionCode: 'B_keep_today_skip_missed',
        programVersion: calendar.programVersion,
        createdAtIso: nowIso,
      },
    ],
  });

  // OPTION C: Combine ONLY compatible non-overlapping blocks with reduced sets (NEVER duplicates volume!)
  const optionCAllowed =
    Boolean(todayInstance) &&
    !isIllnessOrPain &&
    !isDeloadOrHighFatigue &&
    !isMultipleConsecutiveMissed &&
    overlapWithToday === 0 &&
    !(latestMissed.fatigueProfile === 'high' && todayInstance!.fatigueProfile === 'high') &&
    effectiveAvailableDays <= remainingPlanned.length;

  const combinedSetDelta = todayInstance
    ? -Math.max(2, Math.round(todayInstance.estimatedSets * 0.25))
    : 0;

  options.push({
    code: 'C_combine_compatible_reduced',
    label: 'Combinar bloques compatibles hoy reduciendo series (-25%)',
    allowed: optionCAllowed,
    blockedReason: !optionCAllowed
      ? overlapWithToday > 0
        ? 'Prohibido combinar sesiones con solapamiento muscular.'
        : latestMissed.fatigueProfile === 'high' && todayInstance?.fatigueProfile === 'high'
          ? 'Prohibido apilar dos sesiones de fatiga sistémica alta en el mismo día.'
          : isIllnessOrPain || isDeloadOrHighFatigue
            ? 'No se combinan bloques ante enfermedad, dolor o fatiga acumulada.'
            : 'No es necesario combinar bloques hoy.'
      : undefined,
    score: optionCAllowed ? 78 : 0,
    explanation: optionCAllowed
      ? `"${latestMissed.routineTitle}" y "${todayInstance?.routineTitle}" no solapan musculatura; puedes incorporar solo 1–2 ejercicios clave reduciendo series totales para evitar duplicar volumen.`
      : 'Combinar ambas sesiones hoy vulneraría la gestión de fatiga o solapamiento muscular.',
    whatMoves: optionCAllowed
      ? `Se integra solo el bloque principal de "${latestMissed.routineTitle}" dentro de hoy con recorte de series.`
      : 'Ningún bloque se combina.',
    whatStays: todayInstance ? `Se mantiene el patrón prioritario de "${todayInstance.routineTitle}".` : 'Calendario sin cambios.',
    whatCombinesOrDrops: optionCAllowed
      ? `Se recortan ${Math.abs(combinedSetDelta)} series accesorias para mantener el volumen semanal controlado.`
      : 'No aplica.',
    resultingWeeklySets: completedPlusRemainingSets + Math.max(0, Math.round(latestMissed.estimatedSets * 0.35) + combinedSetDelta),
    volumeDuplicated: false,
    proposedOverrides:
      optionCAllowed && todayInstance
        ? [
            {
              id: `ov_comb_skip_${latestMissed.id}`,
              uid,
              instanceId: latestMissed.id,
              routineId: latestMissed.routineId,
              originalDateKey: latestMissed.dateKey,
              status: 'skipped',
              reason: reportedReason,
              optionCode: 'C_combine_compatible_reduced',
              programVersion: calendar.programVersion,
              createdAtIso: nowIso,
            },
            {
              id: `ov_comb_today_${todayInstance.id}`,
              uid,
              instanceId: todayInstance.id,
              routineId: todayInstance.routineId,
              originalDateKey: todayInstance.dateKey,
              newDateKey: todayInstance.dateKey,
              status: 'rescheduled',
              adjustedSetsDelta: combinedSetDelta,
              combinedFromRoutineId: latestMissed.routineId,
              combinedFromRoutineTitle: latestMissed.routineTitle,
              optionCode: 'C_combine_compatible_reduced',
              programVersion: calendar.programVersion,
              createdAtIso: nowIso,
            },
          ]
        : [],
  });

  // OPTION D: Distribute 1–2 key pending sets across remaining compatible sessions
  const compatibleTargets = remainingPlanned.filter(
    (inst) => computeMuscleOverlapRatio(latestMissed.muscleGroups, inst.muscleGroups) < 0.5
  );
  const optionDAllowed =
    !isIllnessOrPain &&
    !isDeloadOrHighFatigue &&
    !isMultipleConsecutiveMissed &&
    compatibleTargets.length >= 1 &&
    latestMissed.priority === 'key';

  options.push({
    code: 'D_distribute_pending_work',
    label: 'Repartir solo el estímulo clave pendiente en sesiones posteriores',
    allowed: optionDAllowed,
    blockedReason: !optionDAllowed
      ? 'No hay sesiones posteriores compatibles o la fatiga/salud desaconseja añadir series.'
      : undefined,
    score: optionDAllowed ? (overlapWithToday >= 0.5 ? 74 : 80) : 0,
    explanation: optionDAllowed
      ? `En lugar de duplicar una sesión entera, reparte únicamente +2 series del ejercicio principal de "${latestMissed.routineTitle}" en ${compatibleTargets[0].routineTitle} (${compatibleTargets[0].dateKey}).`
      : 'No conviene repartir trabajo adicional en las sesiones restantes.',
    whatMoves: optionDAllowed
      ? `+2 series del patrón clave de "${latestMissed.routineTitle}" se añaden a "${compatibleTargets[0].routineTitle}" (${compatibleTargets[0].dateKey}).`
      : 'Nada se redistribuye.',
    whatStays: 'Todas las sesiones programadas conservan su día original.',
    whatCombinesOrDrops: `Se descartan los accesorios secundarios de "${latestMissed.routineTitle}" para no exceder el volumen semanal.`,
    resultingWeeklySets: completedPlusRemainingSets + (optionDAllowed ? 2 : 0),
    volumeDuplicated: false,
    proposedOverrides: optionDAllowed
      ? [
          {
            id: `ov_dist_skip_${latestMissed.id}`,
            uid,
            instanceId: latestMissed.id,
            routineId: latestMissed.routineId,
            originalDateKey: latestMissed.dateKey,
            status: 'skipped',
            reason: reportedReason,
            optionCode: 'D_distribute_pending_work',
            programVersion: calendar.programVersion,
            createdAtIso: nowIso,
          },
          {
            id: `ov_dist_add_${compatibleTargets[0].id}`,
            uid,
            instanceId: compatibleTargets[0].id,
            routineId: compatibleTargets[0].routineId,
            originalDateKey: compatibleTargets[0].dateKey,
            newDateKey: compatibleTargets[0].dateKey,
            status: 'rescheduled',
            adjustedSetsDelta: 2,
            combinedFromRoutineId: latestMissed.routineId,
            combinedFromRoutineTitle: `${latestMissed.routineTitle} (solo bloque clave)`,
            optionCode: 'D_distribute_pending_work',
            programVersion: calendar.programVersion,
            createdAtIso: nowIso,
          },
        ]
      : [],
  });

  // OPTION E: Drop secondary/complementary work and preserve priority sessions when days are tight
  const complementaryRemaining = remainingPlanned.filter((i) => i.priority !== 'key');
  const optionEAllowed =
    !isIllnessOrPain &&
    (effectiveAvailableDays < remainingPlanned.length || complementaryRemaining.length > 0);
  const droppedSecondary = complementaryRemaining[0] || latestMissed;
  const shouldPromoteMissedIntoFreedSlot =
    optionEAllowed &&
    droppedSecondary.id !== latestMissed.id &&
    latestMissed.priority === 'key';

  const optionEOverrides: CalendarInstanceOverride[] = [];
  if (optionEAllowed) {
    optionEOverrides.push({
      id: `ov_drop_${droppedSecondary.id}`,
      uid,
      instanceId: droppedSecondary.id,
      routineId: droppedSecondary.routineId,
      originalDateKey: droppedSecondary.dateKey,
      status: 'cancelled',
      reason: 'busy',
      optionCode: 'E_drop_secondary_keep_priority',
      programVersion: calendar.programVersion,
      createdAtIso: nowIso,
    });
    if (shouldPromoteMissedIntoFreedSlot) {
      optionEOverrides.push({
        id: `ov_promote_${latestMissed.id}`,
        uid,
        instanceId: latestMissed.id,
        routineId: latestMissed.routineId,
        originalDateKey: latestMissed.dateKey,
        newDateKey: droppedSecondary.dateKey,
        status: 'rescheduled',
        reason: reportedReason,
        optionCode: 'E_drop_secondary_keep_priority',
        programVersion: calendar.programVersion,
        createdAtIso: nowIso,
      });
    }
  }

  options.push({
    code: 'E_drop_secondary_keep_priority',
    label: 'Eliminar estímulo secundario esta semana y conservar lo prioritario',
    allowed: optionEAllowed,
    blockedReason: !optionEAllowed
      ? isIllnessOrPain
        ? 'Ante enfermedad o dolor priorizamos reorganizar hacia recuperación.'
        : 'Todas tus sesiones restantes son prioritarias y caben en tu disponibilidad.'
      : undefined,
    score:
      optionEAllowed
        ? effectiveAvailableDays < remainingPlanned.length
          ? 91
          : 72
        : 0,
    explanation: optionEAllowed
      ? shouldPromoteMissedIntoFreedSlot
        ? `Al disponer de ${effectiveAvailableDays} día(s) útil(es) esta semana, cancelamos "${droppedSecondary.routineTitle}" (secundaria) y reprogramamos "${latestMissed.routineTitle}" (clave) en su hueco del ${droppedSecondary.dateKey} sin duplicar volumen.`
        : `Al disponer de ${effectiveAvailableDays} día(s) útil(es) esta semana, recortamos "${droppedSecondary.routineTitle}" (secundaria) para proteger los estímulos clave sin saturar la recuperación.`
      : 'No es necesario eliminar sesiones secundarias.',
    whatMoves: shouldPromoteMissedIntoFreedSlot
      ? `"${latestMissed.routineTitle}" (clave) toma el hueco del ${droppedSecondary.dateKey}.`
      : 'Las sesiones prioritarias mantienen su hueco.',
    whatStays: 'Se conservan intactas las sesiones clave del microciclo.',
    whatCombinesOrDrops: `Se cancela esta semana "${droppedSecondary.routineTitle}" para ajustar el volumen a tu disponibilidad real.`,
    resultingWeeklySets: shouldPromoteMissedIntoFreedSlot
      ? Math.max(0, completedPlusRemainingSets - droppedSecondary.estimatedSets + latestMissed.estimatedSets)
      : Math.max(0, completedPlusRemainingSets - (droppedSecondary.id !== latestMissed.id ? droppedSecondary.estimatedSets : 0)),
    volumeDuplicated: false,
    proposedOverrides: optionEOverrides,
  });

  // OPTION F: Reorganize remaining microcycle / recovery-adjusted week
  const optionFScore =
    (isIllnessOrPain ? 96 : 0) +
    (isMultipleConsecutiveMissed ? 94 : 0) +
    (isDeloadOrHighFatigue ? 86 : 0) +
    (effectiveAvailableDays <= 1 ? 84 : 58);

  const recoveryOverrides: CalendarInstanceOverride[] = missedInstances.map((m) => ({
    id: `ov_reorg_skip_${m.id}`,
    uid,
    instanceId: m.id,
    routineId: m.routineId,
    originalDateKey: m.dateKey,
    status: 'skipped',
    reason: reportedReason !== 'unknown' ? reportedReason : m.reason || 'busy',
    optionCode: 'F_reorganize_microcycle',
    programVersion: calendar.programVersion,
    createdAtIso: nowIso,
  }));

  if (isIllnessOrPain && todayInstance) {
    recoveryOverrides.push({
      id: `ov_reorg_today_rest_${todayInstance.id}`,
      uid,
      instanceId: todayInstance.id,
      routineId: todayInstance.routineId,
      originalDateKey: todayInstance.dateKey,
      status: 'cancelled',
      reason: reportedReason,
      optionCode: 'F_reorganize_microcycle',
      programVersion: calendar.programVersion,
      createdAtIso: nowIso,
    });
  }

  options.push({
    code: 'F_reorganize_microcycle',
    label: isIllnessOrPain
      ? 'Priorizar recuperación y reajustar el resto de la semana'
      : 'Reorganizar el microciclo restante sin intentar recuperar atrasos',
    allowed: true,
    score: optionFScore,
    explanation: isIllnessOrPain
      ? 'Se reportó enfermedad o dolor: Alba prioriza descanso y recuperación sobre el calendario. Nunca se fuerza una sesión atrasada con síntomas activos.'
      : isMultipleConsecutiveMissed
        ? `Al acumular ${missedInstances.length} sesiones omitidas esta semana, reorganizar el resto del microciclo evita comprimir trabajo y mantiene intacto el objetivo del ciclo.`
        : 'Cierra las omisiones como una semana de menor carga y retoma el orden normal del programa en la próxima sesión viable.',
    whatMoves: isIllnessOrPain
      ? 'Se pausa la carga exigente hasta confirmar recuperación.'
      : 'Se cierra el bloque atrasado y se continúa con el orden del programa desde la siguiente fecha viable.',
    whatStays: 'El objetivo del macrociclo y los registros históricos permanecen 100% intactos.',
    whatCombinesOrDrops: `${missedInstances.length} sesión(es) omitida(s) se cierran sin acumular volumen compensatorio.`,
    resultingWeeklySets: isIllnessOrPain && todayInstance
      ? Math.max(0, completedPlusRemainingSets - todayInstance.estimatedSets)
      : completedPlusRemainingSets,
    volumeDuplicated: false,
    proposedOverrides: recoveryOverrides,
  });

  const sortedAllowed = options
    .filter((o) => o.allowed)
    .sort((a, b) => b.score - a.score);

  const recommended = sortedAllowed[0] || options[options.length - 1];
  const insufficientDataNotice = !hasSufficientHistory
    ? 'Historial previo limitado: recomendación conservadora basada en la estructura de tu calendario actual; podrás ajustar tras registrar más sesiones.'
    : null;

  return {
    hasMissedSessions: true,
    missedInstances,
    todayInstance,
    recommendedOption: recommended,
    alternatives: options.filter((o) => o.code !== recommended.code),
    requiresConfirmation: true,
    historicalRecordsUntouched: true,
    insufficientDataNotice,
    summary: `Detectamos ${missedInstances.length} sesión(es) omitida(s) (${missedInstances.map((m) => `${m.routineTitle} ${m.dateKey}`).join(', ')}). Recomendación: ${recommended.label}. ${recommended.explanation}`,
  };
}
