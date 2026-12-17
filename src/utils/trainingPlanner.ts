import {
  AttendanceLog,
  ExerciseItem,
  FitnessGoal,
  FitnessLevel,
  RoutineDiscipline,
  WorkoutRoutine,
} from '../types.js';
import {
  DAY_CODES,
  DAY_LABELS,
  isCountableAttendanceLog,
  normalizeExerciseKey,
  toDateKey,
} from './fitnessUtils.js';

export type EquipmentSetting = 'gym' | 'home_dumbbells' | 'bodyweight';
export type ReadinessFatigueStatus = 'fresh' | 'normal' | 'fatigued';

export interface DuplicateRoutineCheck {
  isDuplicate: boolean;
  reason?: string;
  matchedRoutine?: WorkoutRoutine;
}

export interface ScheduleConflictItem {
  dayCode: string;
  dayLabel: string;
  routines: Array<{ id: string; title: string }>;
}

export interface WeeklyComplianceSummary {
  plannedWeekdays: string[];
  restWeekdays: string[];
  executedWeekdaysCount: number;
  plannedDaysCount: number;
  compliancePct: number;
  statusLabel: string;
}

export interface AlbaTrainingProgramRequest {
  userId: string;
  goal: FitnessGoal;
  level: FitnessLevel;
  discipline: RoutineDiscipline;
  daysPerWeek: number;
  equipment: EquipmentSetting;
  fatigueStatus: ReadinessFatigueStatus;
}

const DAY_DISTRIBUTION: Record<number, string[]> = {
  1: ['lun'],
  2: ['lun', 'jue'],
  3: ['lun', 'mie', 'vie'],
  4: ['lun', 'mar', 'jue', 'vie'],
  5: ['lun', 'mar', 'mie', 'vie', 'sab'],
  6: ['lun', 'mar', 'mie', 'jue', 'vie', 'sab'],
  7: ['lun', 'mar', 'mie', 'jue', 'vie', 'sab', 'dom'],
};

export function distributeDaysAcrossWeek(daysPerWeek: number): string[] {
  const clamped = Math.max(1, Math.min(7, Math.round(daysPerWeek || 3)));
  return [...(DAY_DISTRIBUTION[clamped] || DAY_DISTRIBUTION[3])];
}

export function getRestDaysFromRoutines(routines: WorkoutRoutine[]): string[] {
  const activeDays = new Set<string>();
  for (const r of routines) {
    for (const d of r.scheduledDays || []) {
      activeDays.add(d);
    }
  }
  return DAY_CODES.filter((d) => !activeDays.has(d));
}

export function detectDuplicateRoutine(
  candidate: { id?: string; title: string; exercises: Array<{ name: string }> },
  existingRoutines: WorkoutRoutine[]
): DuplicateRoutineCheck {
  const targetTitle = normalizeExerciseKey(candidate.title);
  const candidateExercises = new Set(
    (candidate.exercises || []).map((e) => normalizeExerciseKey(e.name)).filter(Boolean)
  );

  for (const existing of existingRoutines) {
    if (candidate.id && existing.id === candidate.id) continue;
    const existingTitle = normalizeExerciseKey(existing.title);
    if (targetTitle && existingTitle === targetTitle) {
      return {
        isDuplicate: true,
        reason: `Ya existe una rutina con el título "${existing.title}".`,
        matchedRoutine: existing,
      };
    }

    if (candidateExercises.size >= 2 && existing.exercises.length >= 2) {
      const existingSet = new Set(
        existing.exercises.map((e) => normalizeExerciseKey(e.name)).filter(Boolean)
      );
      let shared = 0;
      for (const name of candidateExercises) {
        if (existingSet.has(name)) shared += 1;
      }
      const overlapRatio = shared / Math.max(candidateExercises.size, existingSet.size);
      if (overlapRatio >= 0.8) {
        return {
          isDuplicate: true,
          reason: `Esta rutina comparte el ${Math.round(overlapRatio * 100)}% de los ejercicios con "${existing.title}".`,
          matchedRoutine: existing,
        };
      }
    }
  }

  return { isDuplicate: false };
}

export function detectScheduleDayConflicts(
  routines: WorkoutRoutine[]
): ScheduleConflictItem[] {
  const byDay = new Map<string, Array<{ id: string; title: string }>>();
  for (const routine of routines) {
    const seenInRoutine = new Set<string>();
    for (const day of routine.scheduledDays || []) {
      if (seenInRoutine.has(day)) continue;
      seenInRoutine.add(day);
      const list = byDay.get(day) || [];
      list.push({ id: routine.id, title: routine.title });
      byDay.set(day, list);
    }
  }

  const conflicts: ScheduleConflictItem[] = [];
  for (const dayCode of DAY_CODES) {
    const items = byDay.get(dayCode) || [];
    if (items.length > 1) {
      conflicts.push({
        dayCode,
        dayLabel: DAY_LABELS[dayCode] || dayCode,
        routines: items,
      });
    }
  }
  return conflicts;
}

export function computeWeeklyCompliance(
  routines: WorkoutRoutine[],
  attendanceLogs: AttendanceLog[],
  weekDates: Date[]
): WeeklyComplianceSummary {
  const plannedSet = new Set<string>();
  for (const r of routines) {
    for (const d of r.scheduledDays || []) {
      plannedSet.add(d);
    }
  }
  const plannedWeekdays = DAY_CODES.filter((d) => plannedSet.has(d));
  const restWeekdays = DAY_CODES.filter((d) => !plannedSet.has(d));
  const weekKeys = new Set(weekDates.map((d) => toDateKey(d)));
  const executedDates = new Set(
    attendanceLogs
      .filter((l) => isCountableAttendanceLog(l) && weekKeys.has(l.dateKey))
      .map((l) => l.dateKey)
  );

  const plannedDaysCount = plannedWeekdays.length;
  const executedWeekdaysCount = executedDates.size;

  if (plannedDaysCount === 0) {
    return {
      plannedWeekdays,
      restWeekdays,
      executedWeekdaysCount,
      plannedDaysCount: 0,
      compliancePct: 0,
      statusLabel: 'Sin días planificados aún',
    };
  }

  const compliancePct = Math.min(
    100,
    Math.round((executedWeekdaysCount / plannedDaysCount) * 100)
  );

  let statusLabel = 'En progreso semanal';
  if (executedWeekdaysCount >= plannedDaysCount) {
    statusLabel = 'Objetivo semanal cumplido';
  } else if (executedWeekdaysCount === 0) {
    statusLabel = 'Aún sin sesiones ejecutadas esta semana';
  }

  return {
    plannedWeekdays,
    restWeekdays,
    executedWeekdaysCount,
    plannedDaysCount,
    compliancePct,
    statusLabel,
  };
}

function buildEquipmentExercises(
  equipment: EquipmentSetting,
  split: 'upper' | 'lower' | 'fullbody' | 'conditioning',
  level: FitnessLevel,
  goal: FitnessGoal,
  fatigueStatus: ReadinessFatigueStatus
): ExerciseItem[] {
  const deload = fatigueStatus === 'fatigued';
  const baseSets = deload ? 2 : level === 'beginner' ? 3 : 4;
  const reps = goal === 'strength' ? '5-6' : goal === 'hypertrophy' ? '8-12' : '12-15';
  const rest = goal === 'strength' ? 120 : 75;
  const scale = level === 'advanced' ? 1.25 : level === 'beginner' ? 0.75 : 1;

  if (equipment === 'bodyweight') {
    if (split === 'lower') {
      return [
        { id: 'ex-1', name: 'Sentadilla libre con barra', muscleGroup: 'Piernas', sets: baseSets, reps: '15', weightKg: 0, loadType: 'bodyweight', restSeconds: 60 },
        { id: 'ex-2', name: 'Zancadas con mancuernas', muscleGroup: 'Piernas', sets: baseSets, reps: '12 c/u', weightKg: 0, loadType: 'bodyweight', restSeconds: 60 },
        { id: 'ex-3', name: 'Plancha abdominal', muscleGroup: 'Core', sets: deload ? 2 : 3, reps: '40s', holdSeconds: 40, weightKg: 0, loadType: 'isometric', restSeconds: 45 },
      ];
    }
    if (split === 'conditioning') {
      return [
        { id: 'ex-1', name: 'Burpees con control técnico', muscleGroup: 'Full Body', sets: baseSets, reps: '30s', weightKg: 0, loadType: 'bodyweight', restSeconds: 30 },
        { id: 'ex-2', name: 'Mountain climbers veloces', muscleGroup: 'Core', sets: baseSets, reps: '30s', weightKg: 0, loadType: 'cardio_distance', restSeconds: 30 },
        { id: 'ex-3', name: 'Sentadilla con salto reactivo', muscleGroup: 'Piernas', sets: deload ? 2 : 3, reps: '12', weightKg: 0, loadType: 'bodyweight', restSeconds: 60 },
      ];
    }
    return [
      { id: 'ex-1', name: 'Flexiones estrictas (Push-ups)', muscleGroup: 'Pecho', sets: baseSets, reps: '10-15', weightKg: 0, loadType: 'bodyweight', restSeconds: 75 },
      { id: 'ex-2', name: 'Dominadas pronas estrictas', muscleGroup: 'Espalda', sets: baseSets, reps: level === 'beginner' ? '4-6' : '6-10', weightKg: 0, loadType: 'bodyweight', restSeconds: 90 },
      { id: 'ex-3', name: 'Fondos en paralelas profundos', muscleGroup: 'Pecho', sets: deload ? 2 : 3, reps: '8-12', weightKg: 0, loadType: 'bodyweight', restSeconds: 75 },
      { id: 'ex-4', name: 'Hollow body hold', muscleGroup: 'Core', sets: 3, reps: '30s', holdSeconds: 30, weightKg: 0, loadType: 'isometric', restSeconds: 45 },
    ];
  }

  if (equipment === 'home_dumbbells') {
    if (split === 'lower') {
      return [
        { id: 'ex-1', name: 'Sentadilla Goblet', muscleGroup: 'Piernas', sets: baseSets, reps, weightKg: Math.round(18 * scale), loadType: 'external_load', restSeconds: rest },
        { id: 'ex-2', name: 'Peso muerto rumano', muscleGroup: 'Piernas', sets: baseSets, reps, weightKg: Math.round(20 * scale), loadType: 'external_load', restSeconds: rest },
        { id: 'ex-3', name: 'Zancadas con mancuernas', muscleGroup: 'Piernas', sets: deload ? 2 : 3, reps: '10 c/u', weightKg: Math.round(10 * scale), loadType: 'external_load', restSeconds: 60 },
      ];
    }
    if (split === 'conditioning') {
      return [
        { id: 'ex-1', name: 'Kettlebell Swing', muscleGroup: 'Full Body', sets: baseSets, reps: '15', weightKg: Math.round(16 * scale), loadType: 'external_load', restSeconds: 45 },
        { id: 'ex-2', name: 'Thrusters con mancuernas', muscleGroup: 'Piernas', sets: baseSets, reps: '12', weightKg: Math.round(10 * scale), loadType: 'external_load', restSeconds: 60 },
        { id: 'ex-3', name: 'Plancha abdominal', muscleGroup: 'Core', sets: 3, reps: '45s', holdSeconds: 45, weightKg: 0, loadType: 'isometric', restSeconds: 30 },
      ];
    }
    return [
      { id: 'ex-1', name: 'Press inclinado con mancuernas', muscleGroup: 'Pecho', sets: baseSets, reps, weightKg: Math.round(16 * scale), loadType: 'external_load', restSeconds: rest },
      { id: 'ex-2', name: 'Remo con mancuerna', muscleGroup: 'Espalda', sets: baseSets, reps, weightKg: Math.round(18 * scale), loadType: 'external_load', restSeconds: rest },
      { id: 'ex-3', name: 'Press militar con mancuernas', muscleGroup: 'Hombros', sets: deload ? 2 : 3, reps: '10', weightKg: Math.round(12 * scale), loadType: 'external_load', restSeconds: 75 },
      { id: 'ex-4', name: 'Elevaciones laterales', muscleGroup: 'Hombros', sets: 3, reps: '12-15', weightKg: Math.round(7 * scale), loadType: 'external_load', restSeconds: 60 },
    ];
  }

  // gym
  if (split === 'lower') {
    return [
      { id: 'ex-1', name: 'Sentadilla libre con barra', muscleGroup: 'Piernas', sets: baseSets, reps, weightKg: Math.round(55 * scale), loadType: 'external_load', restSeconds: rest },
      { id: 'ex-2', name: 'Peso muerto rumano', muscleGroup: 'Piernas', sets: baseSets, reps: '8-10', weightKg: Math.round(50 * scale), loadType: 'external_load', restSeconds: rest },
      { id: 'ex-3', name: 'Prensa de piernas 45°', muscleGroup: 'Piernas', sets: deload ? 2 : 3, reps: '12', weightKg: Math.round(90 * scale), loadType: 'external_load', restSeconds: 75 },
      { id: 'ex-4', name: 'Plancha abdominal', muscleGroup: 'Core', sets: 3, reps: '45s', holdSeconds: 45, weightKg: 0, loadType: 'isometric', restSeconds: 45 },
    ];
  }
  if (split === 'conditioning') {
    return [
      { id: 'ex-1', name: 'Kettlebell Swing', muscleGroup: 'Full Body', sets: baseSets, reps: '15', weightKg: Math.round(16 * scale), loadType: 'external_load', restSeconds: 45 },
      { id: 'ex-2', name: 'Caminata inclinada en cinta', muscleGroup: 'Piernas', sets: 1, reps: '20 min', weightKg: 0, distanceMeters: 2200, loadType: 'cardio_distance', restSeconds: 0 },
    ];
  }
  if (split === 'fullbody') {
    return [
      { id: 'ex-1', name: 'Sentadilla Goblet', muscleGroup: 'Piernas', sets: baseSets, reps, weightKg: Math.round(24 * scale), loadType: 'external_load', restSeconds: 90 },
      { id: 'ex-2', name: 'Press de banca plano', muscleGroup: 'Pecho', sets: baseSets, reps, weightKg: Math.round(45 * scale), loadType: 'external_load', restSeconds: rest },
      { id: 'ex-3', name: 'Jalón al pecho en polea', muscleGroup: 'Espalda', sets: baseSets, reps: '10-12', weightKg: Math.round(40 * scale), loadType: 'external_load', restSeconds: 75 },
      { id: 'ex-4', name: 'Press militar de pie', muscleGroup: 'Hombros', sets: deload ? 2 : 3, reps: '8-10', weightKg: Math.round(28 * scale), loadType: 'external_load', restSeconds: 75 },
    ];
  }
  return [
    { id: 'ex-1', name: 'Press de banca plano', muscleGroup: 'Pecho', sets: baseSets, reps, weightKg: Math.round(45 * scale), loadType: 'external_load', restSeconds: rest },
    { id: 'ex-2', name: 'Remo con barra', muscleGroup: 'Espalda', sets: baseSets, reps, weightKg: Math.round(42 * scale), loadType: 'external_load', restSeconds: rest },
    { id: 'ex-3', name: 'Jalón al pecho en polea', muscleGroup: 'Espalda', sets: deload ? 2 : 3, reps: '10-12', weightKg: Math.round(40 * scale), loadType: 'external_load', restSeconds: 75 },
    { id: 'ex-4', name: 'Elevaciones laterales', muscleGroup: 'Hombros', sets: 3, reps: '12-15', weightKg: Math.round(8 * scale), loadType: 'external_load', restSeconds: 60 },
    { id: 'ex-5', name: 'Extensión de tríceps en polea', muscleGroup: 'Brazos', sets: 3, reps: '12', weightKg: Math.round(22 * scale), loadType: 'external_load', restSeconds: 60 },
  ];
}

export function generateTrainingProgram(
  req: AlbaTrainingProgramRequest
): Omit<WorkoutRoutine, 'createdAt' | 'updatedAt'>[] {
  const days = distributeDaysAcrossWeek(req.daysPerWeek);
  const deload = req.fatigueStatus === 'fatigued';
  const phaseLabel = deload ? 'descarga' : req.goal === 'strength' ? 'fuerza' : 'volumen';
  const prefix = `alba-prog-${Date.now().toString(36)}`;
  const focus =
    req.goal === 'strength'
      ? 'strength'
      : req.goal === 'fat_loss' || req.goal === 'endurance'
      ? 'cardio'
      : 'hypertrophy';

  if (days.length <= 3) {
    return [
      {
        id: `${prefix}-1`,
        userId: req.userId,
        title: deload
          ? `Alba Training · Descarga Integral`
          : `Alba Training · Full Body (${days.length}d/sem)`,
        focus: req.equipment === 'bodyweight' ? 'fullbody' : focus,
        discipline: req.discipline,
        phaseLabel,
        scheduledDays: days,
        estimatedMinutes: deload ? 35 : 50,
        exercises: buildEquipmentExercises(
          req.equipment,
          req.goal === 'fat_loss' ? 'conditioning' : 'fullbody',
          req.level,
          req.goal,
          req.fatigueStatus
        ),
        assignedByCoach: false,
      },
    ];
  }

  const upperDays = days.filter((_, i) => i % 2 === 0);
  const lowerDays = days.filter((_, i) => i % 2 === 1);

  return [
    {
      id: `${prefix}-upper`,
      userId: req.userId,
      title: deload
        ? 'Alba Training · Torso Descarga'
        : 'Alba Training · Torso Estructural',
      focus,
      discipline: req.discipline,
      phaseLabel,
      scheduledDays: upperDays,
      estimatedMinutes: deload ? 35 : 55,
      exercises: buildEquipmentExercises(
        req.equipment,
        'upper',
        req.level,
        req.goal,
        req.fatigueStatus
      ),
      assignedByCoach: false,
    },
    {
      id: `${prefix}-lower`,
      userId: req.userId,
      title: deload
        ? 'Alba Training · Pierna y Core Descarga'
        : 'Alba Training · Pierna y Core',
      focus,
      discipline: req.discipline,
      phaseLabel,
      scheduledDays: lowerDays,
      estimatedMinutes: deload ? 35 : 55,
      exercises: buildEquipmentExercises(
        req.equipment,
        'lower',
        req.level,
        req.goal,
        req.fatigueStatus
      ),
      assignedByCoach: false,
    },
  ];
}
