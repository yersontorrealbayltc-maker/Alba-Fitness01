import {
  AttendanceLog,
  FitnessGoal,
  FitnessLevel,
  LiftLog,
  PostWorkoutFeeling,
  RoutineFocus,
  RoutinePhase,
  WorkoutRoutine,
} from '../types.js';

export const MONTH_NAMES_ES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

export const WEEKDAYS_SHORT_ES = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

export const DAY_CODES = ['lun', 'mar', 'mie', 'jue', 'vie', 'sab', 'dom'] as const;

export const DAY_LABELS: Record<string, string> = {
  lun: 'Lun',
  mar: 'Mar',
  mie: 'Mié',
  jue: 'Jue',
  vie: 'Vie',
  sab: 'Sáb',
  dom: 'Dom',
};

export const GOAL_LABELS: Record<FitnessGoal, string> = {
  hypertrophy: 'Hipertrofia muscular',
  strength: 'Fuerza máxima',
  fat_loss: 'Pérdida de grasa',
  endurance: 'Resistencia física',
};

export const LEVEL_LABELS: Record<FitnessLevel, string> = {
  beginner: 'Principiante',
  intermediate: 'Intermedio',
  advanced: 'Avanzado',
};

export const FOCUS_LABELS: Record<RoutineFocus, string> = {
  strength: 'Fuerza',
  hypertrophy: 'Hipertrofia',
  cardio: 'Cardio / HIIT',
  mobility: 'Movilidad',
  fullbody: 'Cuerpo completo',
};

export const ROUTINE_PHASE_LABELS: Record<RoutinePhase, string> = {
  adaptacion: 'Adaptación',
  acumulacion: 'Acumulación',
  intensificacion: 'Intensificación',
  pico: 'Pico',
  descarga: 'Descarga',
  volumen: 'Volumen / Hipertrofia',
  fuerza: 'Fuerza',
  mantenimiento: 'Mantenimiento',
};

export const FEELING_LABELS: Record<PostWorkoutFeeling, string> = {
  ligero: 'Ligero',
  optimo: 'Óptimo',
  exigente: 'Exigente',
  fatigado: 'Fatigado',
};

export function getTodayDayCode(): (typeof DAY_CODES)[number] {
  const idx = (new Date().getDay() + 6) % 7;
  return DAY_CODES[idx] || 'lun';
}

export function normalizeExerciseKey(name: string): string {
  return (name || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface ExerciseLiftSummary {
  last: LiftLog;
  prWeight: LiftLog;
  prReps: LiftLog;
  effectiveLoadType: string;
  formattedLastMetric: string;
  formattedPrMetric: string;
}

export function formatLiftMetricLabel(log: LiftLog): string {
  const loadType = log.loadType || (log.weightKg > 0 ? 'external_load' : 'bodyweight');
  if (loadType === 'isometric') {
    const secs = log.durationSeconds || log.reps || 0;
    return `${log.sets}×${secs}s`;
  }
  if (loadType === 'cardio_distance') {
    const secs = log.durationSeconds || 0;
    return secs > 0 ? `${log.sets}×${secs}s` : `${log.sets}×${log.reps}`;
  }
  if (loadType === 'bodyweight') {
    return `Peso corporal · ${log.sets}×${log.reps}`;
  }
  if (loadType === 'weighted_bodyweight') {
    const extra = log.addedLoadKg ?? log.weightKg;
    return `PC +${extra} kg · ${log.sets}×${log.reps}`;
  }
  if (loadType === 'assisted_bodyweight') {
    const assist = log.assistanceKg ?? log.weightKg;
    return `Asistida -${assist} kg · ${log.sets}×${log.reps}`;
  }
  return `${log.weightKg} kg · ${log.sets}×${log.reps}`;
}

function getEffectiveLoadScore(log: LiftLog): number {
  const loadType = log.loadType || (log.weightKg > 0 ? 'external_load' : 'bodyweight');
  if (loadType === 'assisted_bodyweight') {
    // Lower assistance means stronger performance
    const assist = log.assistanceKg ?? log.weightKg;
    return 1000 - assist;
  }
  if (loadType === 'weighted_bodyweight') {
    return log.addedLoadKg ?? log.weightKg;
  }
  if (loadType === 'bodyweight') {
    return 0;
  }
  if (loadType === 'isometric') {
    return log.durationSeconds || log.reps || 0;
  }
  return log.weightKg;
}

export function computeExerciseLiftStats(
  liftLogs: LiftLog[]
): Map<string, ExerciseLiftSummary> {
  const map = new Map<string, ExerciseLiftSummary>();
  for (const log of liftLogs) {
    const key = normalizeExerciseKey(log.exerciseName);
    if (!key) continue;
    const existing = map.get(key);
    if (!existing) {
      const loadType = log.loadType || (log.weightKg > 0 ? 'external_load' : 'bodyweight');
      map.set(key, {
        last: log,
        prWeight: log,
        prReps: log,
        effectiveLoadType: loadType,
        formattedLastMetric: formatLiftMetricLabel(log),
        formattedPrMetric: formatLiftMetricLabel(log),
      });
      continue;
    }
    const nextLast =
      log.dateKey.localeCompare(existing.last.dateKey) >= 0 ? log : existing.last;

    const candidateScore = getEffectiveLoadScore(log);
    const existingPrScore = getEffectiveLoadScore(existing.prWeight);
    const nextPrWeight =
      candidateScore > existingPrScore ||
      (candidateScore === existingPrScore && log.reps > existing.prWeight.reps)
        ? log
        : existing.prWeight;

    const nextPrReps =
      log.reps > existing.prReps.reps ||
      (log.reps === existing.prReps.reps && candidateScore > getEffectiveLoadScore(existing.prReps))
        ? log
        : existing.prReps;

    const effectiveLoadType =
      nextLast.loadType || (nextLast.weightKg > 0 ? 'external_load' : 'bodyweight');

    map.set(key, {
      last: nextLast,
      prWeight: nextPrWeight,
      prReps: nextPrReps,
      effectiveLoadType,
      formattedLastMetric: formatLiftMetricLabel(nextLast),
      formattedPrMetric:
        effectiveLoadType === 'bodyweight'
          ? formatLiftMetricLabel(nextPrReps)
          : formatLiftMetricLabel(nextPrWeight),
    });
  }
  return map;
}

export interface WeeklyMuscleVolumeItem {
  muscleGroup: string;
  weeklySets: number;
}

export interface ExecutedMuscleVolumeItem {
  muscleGroup: string;
  primarySets: number;
  secondarySets: number;
  effectiveSets: number;
}

export function computeWeeklyMuscleVolume(
  routines: WorkoutRoutine[]
): WeeklyMuscleVolumeItem[] {
  const totals = new Map<string, number>();
  for (const routine of routines) {
    const frequency = Math.max(1, routine.scheduledDays?.length || 0);
    for (const ex of routine.exercises || []) {
      const group = (ex.muscleGroup || 'General').trim() || 'General';
      const effectiveSets = Math.max(0, Math.round(ex.sets || 0)) * frequency;
      totals.set(group, (totals.get(group) || 0) + effectiveSets);
    }
  }
  return Array.from(totals.entries())
    .map(([muscleGroup, weeklySets]) => ({ muscleGroup, weeklySets }))
    .sort((a, b) => b.weeklySets - a.weeklySets);
}

const SECONDARY_MUSCLE_MAP: Record<string, string[]> = {
  pecho: ['Brazos', 'Hombros'],
  espalda: ['Brazos'],
  piernas: ['Core'],
  hombros: ['Brazos'],
  'full body': ['Piernas', 'Espalda', 'Core'],
};

export function computeExecutedWeeklyMuscleVolume(
  liftLogs: LiftLog[],
  windowDays = 7,
  referenceTodayKey?: string
): ExecutedMuscleVolumeItem[] {
  const todayKey = referenceTodayKey || getTodayKey();
  const cutoffDate = parseDateKey(todayKey);
  cutoffDate.setDate(cutoffDate.getDate() - (windowDays - 1));
  const cutoffKey = toDateKey(cutoffDate);

  const primaryTotals = new Map<string, number>();
  const secondaryTotals = new Map<string, number>();

  for (const log of liftLogs) {
    if (!log.dateKey || log.dateKey < cutoffKey || log.dateKey > todayKey) continue;
    const sets = log.setLogs && log.setLogs.length > 0
      ? log.setLogs.filter((s) => s.completed).length || log.sets
      : Math.max(0, Math.round(log.sets || 0));
    if (sets <= 0) continue;

    const primaryGroup = (log.muscleGroup || 'Full Body').trim();
    primaryTotals.set(primaryGroup, (primaryTotals.get(primaryGroup) || 0) + sets);

    const secondaryList = SECONDARY_MUSCLE_MAP[primaryGroup.toLowerCase()] || [];
    for (const sec of secondaryList) {
      secondaryTotals.set(sec, (secondaryTotals.get(sec) || 0) + sets * 0.5);
    }
  }

  const allGroups = new Set<string>([
    ...Array.from(primaryTotals.keys()),
    ...Array.from(secondaryTotals.keys()),
  ]);

  return Array.from(allGroups)
    .map((muscleGroup) => {
      const primarySets = primaryTotals.get(muscleGroup) || 0;
      const secondarySets = Number((secondaryTotals.get(muscleGroup) || 0).toFixed(1));
      return {
        muscleGroup,
        primarySets,
        secondarySets,
        effectiveSets: Number((primarySets + secondarySets).toFixed(1)),
      };
    })
    .filter((item) => item.effectiveSets > 0)
    .sort((a, b) => b.effectiveSets - a.effectiveSets);
}

export interface PeriodComparisonSummary {
  windowDays: number;
  currentSessions: number;
  previousSessions: number;
  sessionsDelta: number;
  currentMinutes: number;
  previousMinutes: number;
  currentExecutedSets: number;
  previousExecutedSets: number;
  hasEnoughData: boolean;
}

export function isCountableAttendanceLog(log: AttendanceLog): boolean {
  const noteNorm = (log.notes || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (
    noteNorm.includes('exploracion') ||
    noteNorm.includes('prueba rapida') ||
    noteNorm.includes('[estado: en revision]')
  ) {
    return false;
  }
  if (typeof log.durationMinutes === 'number' && log.durationMinutes <= 2) {
    return false;
  }
  return true;
}

export function isCountableLiftLog(log: LiftLog): boolean {
  const noteNorm = (log.notes || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (
    noteNorm.includes('exploracion') ||
    noteNorm.includes('prueba rapida') ||
    noteNorm.includes('[estado: en revision]') ||
    noteNorm.includes('[no_1rm_circuit]') ||
    noteNorm.includes('[entrenamiento libre')
  ) {
    return false;
  }
  return true;
}

export function comparePeriodAttendanceAndVolume(
  attendanceLogs: AttendanceLog[],
  liftLogs: LiftLog[],
  windowDays = 7,
  referenceTodayKey?: string
): PeriodComparisonSummary {
  const todayKey = referenceTodayKey || getTodayKey();
  const todayDate = parseDateKey(todayKey);

  const curStart = new Date(todayDate);
  curStart.setDate(curStart.getDate() - (windowDays - 1));
  const curStartKey = toDateKey(curStart);

  const prevEnd = new Date(curStart);
  prevEnd.setDate(prevEnd.getDate() - 1);
  const prevEndKey = toDateKey(prevEnd);

  const prevStart = new Date(prevEnd);
  prevStart.setDate(prevStart.getDate() - (windowDays - 1));
  const prevStartKey = toDateKey(prevStart);

  const validAttendance = attendanceLogs.filter(isCountableAttendanceLog);
  const curAttendance = validAttendance.filter(
    (l) => l.dateKey >= curStartKey && l.dateKey <= todayKey
  );
  const prevAttendance = validAttendance.filter(
    (l) => l.dateKey >= prevStartKey && l.dateKey <= prevEndKey
  );

  const validLifts = liftLogs.filter(isCountableLiftLog);
  const curSets = validLifts
    .filter((l) => l.dateKey >= curStartKey && l.dateKey <= todayKey)
    .reduce((sum, l) => sum + Math.max(0, l.sets || 0), 0);
  const prevSets = validLifts
    .filter((l) => l.dateKey >= prevStartKey && l.dateKey <= prevEndKey)
    .reduce((sum, l) => sum + Math.max(0, l.sets || 0), 0);

  return {
    windowDays,
    currentSessions: curAttendance.length,
    previousSessions: prevAttendance.length,
    sessionsDelta: curAttendance.length - prevAttendance.length,
    currentMinutes: curAttendance.reduce((s, l) => s + (l.durationMinutes || 0), 0),
    previousMinutes: prevAttendance.reduce((s, l) => s + (l.durationMinutes || 0), 0),
    currentExecutedSets: curSets,
    previousExecutedSets: prevSets,
    hasEnoughData: curAttendance.length + prevAttendance.length >= 2,
  };
}

export function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayKey(): string {
  return toDateKey(new Date());
}

export function parseDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
}

export function formatReadableDateEs(dateKey: string): string {
  if (!dateKey) return 'Sin registro';
  const d = parseDateKey(dateKey);
  return `${d.getDate()} de ${MONTH_NAMES_ES[d.getMonth()]} ${d.getFullYear()}`;
}

export function daysBetween(olderKey: string, newerKey: string): number {
  if (!olderKey || !newerKey) return 0;
  const a = parseDateKey(olderKey).getTime();
  const b = parseDateKey(newerKey).getTime();
  return Math.max(0, Math.round((b - a) / (1000 * 60 * 60 * 24)));
}

export function getMonthCalendarCells(year: number, month: number): (Date | null)[] {
  const firstDay = new Date(year, month, 1, 12, 0, 0);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  // Monday = 0 ... Sunday = 6
  const startOffset = (firstDay.getDay() + 6) % 7;
  const cells: (Date | null)[] = [];
  for (let i = 0; i < startOffset; i++) {
    cells.push(null);
  }
  for (let day = 1; day <= daysInMonth; day++) {
    cells.push(new Date(year, month, day, 12, 0, 0));
  }
  while (cells.length % 7 !== 0) {
    cells.push(null);
  }
  return cells;
}

export function getCurrentWeekDates(): Date[] {
  const today = new Date();
  const mondayOffset = (today.getDay() + 6) % 7;
  const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - mondayOffset, 12, 0, 0);
  return Array.from({ length: 7 }, (_, i) => {
    return new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i, 12, 0, 0);
  });
}

export function calculateDaysSinceLastVisit(
  logs: AttendanceLog[],
  fallbackLastDate?: string
): number | null {
  const todayKey = getTodayKey();
  const sortedDates = logs
    .filter(isCountableAttendanceLog)
    .map((l) => l.dateKey)
    .filter((d) => d <= todayKey)
    .sort((a, b) => b.localeCompare(a));

  const latest = sortedDates[0] || (fallbackLastDate && fallbackLastDate <= todayKey ? fallbackLastDate : '');
  if (!latest) return null;
  return daysBetween(latest, todayKey);
}

export interface VacationStreakRange {
  enabled: boolean;
  startDateKey?: string;
  endDateKey?: string;
}

export interface StreakCalculationOptions {
  protectedDateKeys?: string[];
  restDayCodes?: string[];
  vacationRange?: VacationStreakRange;
  todayDate?: Date;
}

const REST_CODE_TO_WEEKDAY: Record<string, number> = {
  D: 0,
  DOM: 0,
  L: 1,
  LUN: 1,
  M: 2,
  MAR: 2,
  X: 3,
  MIE: 3,
  J: 4,
  JUE: 4,
  V: 5,
  VIE: 5,
  S: 6,
  SAB: 6,
};

function buildRestWeekdaySet(restDayCodes?: string[]): Set<number> {
  const set = new Set<number>();
  if (!Array.isArray(restDayCodes)) return set;
  for (const raw of restDayCodes) {
    const key = String(raw || '').trim().toUpperCase();
    if (key in REST_CODE_TO_WEEKDAY) {
      set.add(REST_CODE_TO_WEEKDAY[key]);
    }
  }
  return set;
}

export function isDateInVacationRange(
  dateKey: string,
  vacationRange?: VacationStreakRange
): boolean {
  if (!vacationRange?.enabled) return false;
  const start = (vacationRange.startDateKey || '').trim();
  const end = (vacationRange.endDateKey || '').trim();
  if (!start && !end) return true;
  if (start && dateKey < start) return false;
  if (end && dateKey > end) return false;
  return true;
}

function isExcusedStreakGapDay(
  dt: Date,
  dateKey: string,
  protectedSet: Set<string>,
  restWeekdays: Set<number>,
  vacationRange?: VacationStreakRange
): boolean {
  return (
    protectedSet.has(dateKey) ||
    restWeekdays.has(dt.getDay()) ||
    isDateInVacationRange(dateKey, vacationRange)
  );
}

export function calculateCurrentStreak(
  logs: AttendanceLog[],
  options?: StreakCalculationOptions
): number {
  const attendedSet = new Set(logs.filter(isCountableAttendanceLog).map((l) => l.dateKey));
  if (attendedSet.size === 0) return 0;

  const baseToday = options?.todayDate ? new Date(options.todayDate) : new Date();
  baseToday.setHours(12, 0, 0, 0);
  const todayKey = toDateKey(baseToday);
  const protectedSet = new Set(options?.protectedDateKeys || []);
  const restWeekdays = buildRestWeekdaySet(options?.restDayCodes);
  const vacationRange = options?.vacationRange;
  const maxExcusedGap = vacationRange?.enabled ? 45 : 14;

  const cursor = new Date(baseToday);

  // If today is not attended yet, step backward across today and any contiguous rest/protected/vacation days
  if (!attendedSet.has(todayKey)) {
    cursor.setDate(cursor.getDate() - 1);
    let skipped = 0;
    while (
      !attendedSet.has(toDateKey(cursor)) &&
      isExcusedStreakGapDay(cursor, toDateKey(cursor), protectedSet, restWeekdays, vacationRange) &&
      skipped < maxExcusedGap
    ) {
      cursor.setDate(cursor.getDate() - 1);
      skipped++;
    }
    if (!attendedSet.has(toDateKey(cursor))) {
      return 0;
    }
  }

  let streak = 0;
  let consecutiveExcused = 0;
  let guard = 0;
  while (guard < 730) {
    const key = toDateKey(cursor);
    if (attendedSet.has(key)) {
      streak++;
      consecutiveExcused = 0;
    } else if (
      consecutiveExcused < maxExcusedGap &&
      isExcusedStreakGapDay(cursor, key, protectedSet, restWeekdays, vacationRange)
    ) {
      consecutiveExcused++;
    } else {
      break;
    }
    cursor.setDate(cursor.getDate() - 1);
    guard++;
  }
  return streak;
}

export function calculateLongestStreak(
  logs: AttendanceLog[],
  options?: StreakCalculationOptions
): number {
  const keys = Array.from(new Set(logs.filter(isCountableAttendanceLog).map((l) => l.dateKey))).sort();
  if (keys.length === 0) return 0;
  const protectedSet = new Set(options?.protectedDateKeys || []);
  const restWeekdays = buildRestWeekdaySet(options?.restDayCodes);
  const vacationRange = options?.vacationRange;
  const maxGap = vacationRange?.enabled ? 46 : 15;

  let longest = 1;
  let current = 1;
  for (let i = 1; i < keys.length; i++) {
    const gap = daysBetween(keys[i - 1], keys[i]);
    if (gap === 1) {
      current++;
      if (current > longest) longest = current;
    } else if (
      gap > 1 &&
      gap <= maxGap &&
      (protectedSet.size > 0 || restWeekdays.size > 0 || Boolean(vacationRange?.enabled))
    ) {
      let allExcused = true;
      const probe = parseDateKey(keys[i - 1]);
      for (let d = 1; d < gap; d++) {
        probe.setDate(probe.getDate() + 1);
        const probeKey = toDateKey(probe);
        if (!isExcusedStreakGapDay(probe, probeKey, protectedSet, restWeekdays, vacationRange)) {
          allExcused = false;
          break;
        }
      }
      if (allExcused) {
        current++;
        if (current > longest) longest = current;
      } else {
        current = 1;
      }
    } else {
      current = 1;
    }
  }
  return longest;
}

export function buildPersonalizedStarterRoutines(
  userId: string,
  goal: FitnessGoal,
  level: FitnessLevel
): Omit<WorkoutRoutine, 'createdAt' | 'updatedAt'>[] {
  const multSets = level === 'beginner' ? 3 : level === 'intermediate' ? 4 : 4;
  const baseWeight = level === 'beginner' ? 15 : level === 'intermediate' ? 30 : 45;

  if (goal === 'fat_loss' || goal === 'endurance') {
    return [
      {
        id: `rutina-fullbody-${Date.now().toString(36)}-1`,
        userId,
        title: 'Circuito Metabólico Total',
        focus: 'cardio',
        scheduledDays: ['lun', 'jue'],
        estimatedMinutes: 40,
        assignedByCoach: false,
        exercises: [
          { id: 'ex-1', name: 'Remo en máquina', muscleGroup: 'Cardio / Espalda', sets: multSets, reps: '3 min', weightKg: 0, restSeconds: 45 },
          { id: 'ex-2', name: 'Kettlebell Swing', muscleGroup: 'Cadena posterior', sets: multSets, reps: '15', weightKg: 16, restSeconds: 45 },
          { id: 'ex-3', name: 'Zancadas con mancuernas', muscleGroup: 'Piernas', sets: multSets, reps: '12 c/u', weightKg: 12, restSeconds: 60 },
          { id: 'ex-4', name: 'Flexiones o Press inclinado', muscleGroup: 'Pecho', sets: multSets, reps: '12-15', weightKg: baseWeight, restSeconds: 45 },
          { id: 'ex-5', name: 'Plancha abdominal', muscleGroup: 'Core', sets: 3, reps: '45 seg', weightKg: 0, restSeconds: 30 },
        ],
      },
      {
        id: `rutina-fuerza-${Date.now().toString(36)}-2`,
        userId,
        title: 'Fuerza Base y Resistencia',
        focus: 'fullbody',
        scheduledDays: ['mie', 'sab'],
        estimatedMinutes: 50,
        assignedByCoach: false,
        exercises: [
          { id: 'ex-6', name: 'Sentadilla Goblet', muscleGroup: 'Cuádriceps', sets: multSets, reps: '12', weightKg: 20, restSeconds: 60 },
          { id: 'ex-7', name: 'Jalón al pecho en polea', muscleGroup: 'Espalda', sets: multSets, reps: '12', weightKg: baseWeight + 10, restSeconds: 60 },
          { id: 'ex-8', name: 'Press militar con mancuernas', muscleGroup: 'Hombros', sets: multSets, reps: '10', weightKg: 12, restSeconds: 60 },
          { id: 'ex-9', name: 'Cuerda de batalla (Battle Rope)', muscleGroup: 'Acondicionamiento', sets: 4, reps: '30 seg', weightKg: 0, restSeconds: 45 },
        ],
      },
      {
        id: `rutina-movilidad-${Date.now().toString(36)}-3`,
        userId,
        title: 'Recuperación Activa y Core',
        focus: 'mobility',
        scheduledDays: ['vie'],
        estimatedMinutes: 30,
        assignedByCoach: false,
        exercises: [
          { id: 'ex-10', name: 'Movilidad torácica y cadera', muscleGroup: 'Movilidad', sets: 3, reps: '60 seg', weightKg: 0, restSeconds: 20 },
          { id: 'ex-11', name: 'Dead Bug controlado', muscleGroup: 'Core', sets: 3, reps: '12 c/u', weightKg: 0, restSeconds: 30 },
          { id: 'ex-12', name: 'Caminata inclinada en cinta', muscleGroup: 'Cardio Zona 2', sets: 1, reps: '20 min', weightKg: 0, restSeconds: 0 },
        ],
      },
    ];
  }

  const focus: RoutineFocus = goal === 'strength' ? 'strength' : 'hypertrophy';
  const repRange = goal === 'strength' ? '5-6' : '8-12';
  const restTime = goal === 'strength' ? 120 : 75;

  return [
    {
      id: `rutina-empuje-${Date.now().toString(36)}-1`,
      userId,
      title: goal === 'strength' ? 'Empuje — Fuerza Pesada' : 'Empuje — Pecho, Hombro y Tríceps',
      focus,
      scheduledDays: ['lun', 'jue'],
      estimatedMinutes: 55,
      assignedByCoach: false,
      exercises: [
        { id: 'ex-1', name: 'Press de banca plano', muscleGroup: 'Pecho', sets: multSets, reps: repRange, weightKg: baseWeight + 20, restSeconds: restTime },
        { id: 'ex-2', name: 'Press inclinado con mancuernas', muscleGroup: 'Pecho superior', sets: multSets, reps: '10', weightKg: 18, restSeconds: 75 },
        { id: 'ex-3', name: 'Press militar de pie', muscleGroup: 'Hombros', sets: multSets, reps: repRange, weightKg: baseWeight, restSeconds: 90 },
        { id: 'ex-4', name: 'Elevaciones laterales', muscleGroup: 'Deltoides lateral', sets: 3, reps: '12-15', weightKg: 8, restSeconds: 60 },
        { id: 'ex-5', name: 'Extensión de tríceps en polea', muscleGroup: 'Tríceps', sets: 3, reps: '12', weightKg: 25, restSeconds: 60 },
      ],
    },
    {
      id: `rutina-traccion-${Date.now().toString(36)}-2`,
      userId,
      title: 'Tracción — Espalda y Bíceps',
      focus,
      scheduledDays: ['mar', 'vie'],
      estimatedMinutes: 55,
      assignedByCoach: false,
      exercises: [
        { id: 'ex-6', name: 'Dominadas o Jalón al pecho', muscleGroup: 'Dorsales', sets: multSets, reps: '8-10', weightKg: baseWeight + 15, restSeconds: restTime },
        { id: 'ex-7', name: 'Remo con barra', muscleGroup: 'Espalda media', sets: multSets, reps: repRange, weightKg: baseWeight + 10, restSeconds: 90 },
        { id: 'ex-8', name: 'Face Pull en polea', muscleGroup: 'Deltoides posterior', sets: 3, reps: '15', weightKg: 18, restSeconds: 60 },
        { id: 'ex-9', name: 'Curl de bíceps con barra Z', muscleGroup: 'Bíceps', sets: 3, reps: '10-12', weightKg: 22, restSeconds: 60 },
      ],
    },
    {
      id: `rutina-pierna-${Date.now().toString(36)}-3`,
      userId,
      title: 'Tren Inferior y Core',
      focus,
      scheduledDays: ['mie', 'sab'],
      estimatedMinutes: 60,
      assignedByCoach: false,
      exercises: [
        { id: 'ex-10', name: 'Sentadilla libre con barra', muscleGroup: 'Cuádriceps / Glúteo', sets: multSets, reps: repRange, weightKg: baseWeight + 30, restSeconds: restTime },
        { id: 'ex-11', name: 'Peso muerto rumano', muscleGroup: 'Isquiosurales', sets: multSets, reps: '8-10', weightKg: baseWeight + 25, restSeconds: 90 },
        { id: 'ex-12', name: 'Prensa de piernas 45°', muscleGroup: 'Piernas', sets: 3, reps: '12', weightKg: 90, restSeconds: 75 },
        { id: 'ex-13', name: 'Elevación de talones de pie', muscleGroup: 'Pantorrillas', sets: 4, reps: '15', weightKg: 40, restSeconds: 45 },
      ],
    },
  ];
}
