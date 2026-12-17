import {
  AttendanceLog,
  RoutineDiscipline,
  RoutineFocus,
  WorkoutRoutine,
} from '../types';
import {
  DAY_CODES,
  isCountableAttendanceLog,
  toDateKey,
} from './fitnessUtils';
import type { NutritionPlan } from './nutritionPlanner';

export type TrainingNutritionDayType =
  | 'descanso'
  | 'fuerza'
  | 'cardio_resistencia'
  | 'doble_sesion';

export type SessionPrimaryKind = 'fuerza' | 'cardio_resistencia' | 'movilidad_ligera';

export interface ClassifiedTrainingSession {
  id: string;
  title: string;
  source: 'completed' | 'scheduled';
  kind: SessionPrimaryKind;
  durationMinutes: number;
}

export interface TrainingDayClassification {
  dateKey: string;
  dayCode: (typeof DAY_CODES)[number];
  dayType: TrainingNutritionDayType;
  sessions: ClassifiedTrainingSession[];
  completedCount: number;
  scheduledCount: number;
  totalDurationMinutes: number;
  longestSessionMinutes: number;
  needsIntraWorkoutCarbs: boolean;
  summaryReason: string;
}

export interface FuelingSuggestionBlock {
  timingLabel: string;
  headline: string;
  localExamples: string[];
  note: string;
}

export interface IntraWorkoutFuelingGuide {
  title: string;
  durationMinutes: number;
  targetRangeLabel: string;
  localExamples: string[];
  note: string;
}

export interface TrainingAdjustedNutritionResult {
  enabled: boolean;
  classification: TrainingDayClassification;
  basePlan: NutritionPlan;
  adjustedPlan: NutritionPlan;
  safeMinCalories: number;
  dayLabel: string;
  carbDeltaG: number;
  carbDeltaPct: number;
  calorieDeltaKcal: number;
  hitSafeCalorieFloor: boolean;
  preWorkout: FuelingSuggestionBlock;
  postWorkout: FuelingSuggestionBlock;
  intraWorkout: IntraWorkoutFuelingGuide | null;
  disclaimer: string;
}

export const TRAINING_NUTRITION_DISCLAIMER =
  'Orientaciones generales para acompañar tu entrenamiento; no sustituyen la evaluación ni el plan de un nutricionista o profesional de la salud.';

export const TRAINING_NUTRITION_PREF_EVENT = 'alba:training-nutrition-pref-updated';

const TRAINING_NUTRITION_STORAGE_PREFIX = 'alba_training_nutrition_enabled_v1_';

export const MAX_CARB_INCREASE_RATIO = 0.2;
export const MAX_CARB_DECREASE_RATIO = -0.15;

export function getTrainingNutritionStorageKey(userId: string): string {
  const safeId = (userId || 'guest').trim() || 'guest';
  return `${TRAINING_NUTRITION_STORAGE_PREFIX}${safeId}`;
}

export function getTrainingNutritionEnabled(userId: string): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return true;
  try {
    const raw = window.localStorage.getItem(getTrainingNutritionStorageKey(userId));
    if (raw === null) return true;
    return raw !== 'false' && raw !== '0';
  } catch {
    return true;
  }
}

export function setTrainingNutritionEnabled(userId: string, enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage?.setItem(
      getTrainingNutritionStorageKey(userId),
      enabled ? 'true' : 'false'
    );
  } catch {
    // Ignore storage quota or private mode failures gracefully
  }
  try {
    window.dispatchEvent(
      new CustomEvent(TRAINING_NUTRITION_PREF_EVENT, {
        detail: { userId, enabled },
      })
    );
  } catch {
    // Ignore CustomEvent dispatch issues in restricted environments
  }
}

function normalizeText(raw: string): string {
  return (raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const DAY_TOKEN_TO_CODE: Record<string, (typeof DAY_CODES)[number]> = {
  l: 'lun',
  lun: 'lun',
  lunes: 'lun',
  mon: 'lun',
  monday: 'lun',
  m: 'mar',
  mar: 'mar',
  martes: 'mar',
  tue: 'mar',
  tuesday: 'mar',
  x: 'mie',
  mi: 'mie',
  mie: 'mie',
  miercoles: 'mie',
  wed: 'mie',
  wednesday: 'mie',
  j: 'jue',
  jue: 'jue',
  jueves: 'jue',
  thu: 'jue',
  thursday: 'jue',
  v: 'vie',
  vie: 'vie',
  viernes: 'vie',
  fri: 'vie',
  friday: 'vie',
  s: 'sab',
  sab: 'sab',
  sabado: 'sab',
  sat: 'sab',
  saturday: 'sab',
  d: 'dom',
  dom: 'dom',
  domingo: 'dom',
  sun: 'dom',
  sunday: 'dom',
};

function normalizeDayCode(token: string): (typeof DAY_CODES)[number] | null {
  const norm = normalizeText(token);
  return DAY_TOKEN_TO_CODE[norm] || null;
}

const CARDIO_DISCIPLINES = new Set<RoutineDiscipline>([
  'cardio',
  'endurance',
  'hiit',
  'tabata',
  'emom',
  'conditioning',
  'sports',
]);

const STRENGTH_DISCIPLINES = new Set<RoutineDiscipline>([
  'strength',
  'hypertrophy',
  'fullbody',
  'calisthenics',
  'weighted_calisthenics',
  'gymnastics',
  'speed_power',
]);

const CARDIO_KEYWORDS = [
  'cardio',
  'resistencia',
  'endurance',
  'hiit',
  'tabata',
  'emom',
  'running',
  'correr',
  'carrera',
  'trote',
  'maraton',
  'ciclismo',
  'bicicleta',
  'bici',
  'spinning',
  'natacion',
  'nadar',
  'remo',
  'metabolico',
  'circuito',
  'acondicionamiento',
  'aerobico',
  'zona 2',
  'sprint',
  'eliptica',
  'caminata inclinada',
  'futbol',
  'boxeo',
  'combate',
  'triatlon',
];

const MOBILITY_KEYWORDS = [
  'movilidad',
  'estiramiento',
  'stretching',
  'yoga suave',
  'recuperacion activa',
  'descarga suave',
  'foam roller',
];

function containsAnyKeyword(text: string, keywords: string[]): boolean {
  if (!text) return false;
  return keywords.some((kw) => text.includes(kw));
}

export function classifyRoutineKind(routine: WorkoutRoutine): SessionPrimaryKind {
  if (routine.discipline) {
    if (CARDIO_DISCIPLINES.has(routine.discipline)) return 'cardio_resistencia';
    if (STRENGTH_DISCIPLINES.has(routine.discipline)) return 'fuerza';
    if (routine.discipline === 'mobility') {
      const text = normalizeText(
        `${routine.title} ${(routine.exercises || []).map((e) => `${e.name} ${e.muscleGroup}`).join(' ')}`
      );
      return containsAnyKeyword(text, CARDIO_KEYWORDS)
        ? 'cardio_resistencia'
        : 'movilidad_ligera';
    }
  }

  const focus: RoutineFocus | undefined = routine.focus;
  if (focus === 'cardio') return 'cardio_resistencia';
  if (focus === 'strength' || focus === 'hypertrophy') return 'fuerza';
  if (focus === 'mobility') {
    const text = normalizeText(
      `${routine.title} ${(routine.exercises || []).map((e) => `${e.name} ${e.muscleGroup}`).join(' ')}`
    );
    return containsAnyKeyword(text, CARDIO_KEYWORDS)
      ? 'cardio_resistencia'
      : 'movilidad_ligera';
  }

  const combinedText = normalizeText(
    `${routine.title} ${routine.notes || ''} ${(routine.exercises || [])
      .map((e) => `${e.name} ${e.muscleGroup} ${e.loadType || ''}`)
      .join(' ')}`
  );

  const cardioExercisesCount = (routine.exercises || []).filter(
    (ex) =>
      ex.loadType === 'cardio_distance' ||
      containsAnyKeyword(normalizeText(`${ex.name} ${ex.muscleGroup}`), CARDIO_KEYWORDS)
  ).length;

  if (
    routine.intervals ||
    (routine.exercises &&
      routine.exercises.length > 0 &&
      cardioExercisesCount >= Math.ceil(routine.exercises.length / 2))
  ) {
    return 'cardio_resistencia';
  }

  if (containsAnyKeyword(combinedText, CARDIO_KEYWORDS) && focus !== 'fullbody') {
    return 'cardio_resistencia';
  }

  return 'fuerza';
}

export function classifyAttendanceLogKind(
  log: AttendanceLog,
  routinesById: Map<string, WorkoutRoutine>
): SessionPrimaryKind {
  if (log.routineId && routinesById.has(log.routineId)) {
    return classifyRoutineKind(routinesById.get(log.routineId)!);
  }
  const combined = normalizeText(`${log.routineName || ''} ${log.notes || ''}`);
  if (containsAnyKeyword(combined, CARDIO_KEYWORDS)) {
    return 'cardio_resistencia';
  }
  if (containsAnyKeyword(combined, MOBILITY_KEYWORDS)) {
    return 'movilidad_ligera';
  }
  return 'fuerza';
}

export interface ClassifyTrainingDayInput {
  routines?: WorkoutRoutine[];
  attendanceLogs?: AttendanceLog[];
  referenceDate?: Date;
}

export function classifyTrainingDayForNutrition(
  input: ClassifyTrainingDayInput
): TrainingDayClassification {
  const date = input.referenceDate ? new Date(input.referenceDate) : new Date();
  date.setHours(12, 0, 0, 0);
  const dateKey = toDateKey(date);
  const dayCode = DAY_CODES[(date.getDay() + 6) % 7] || 'lun';

  const routines = Array.isArray(input.routines) ? input.routines : [];
  const attendanceLogs = Array.isArray(input.attendanceLogs) ? input.attendanceLogs : [];

  const routinesById = new Map<string, WorkoutRoutine>();
  for (const r of routines) {
    if (r && r.id) routinesById.set(r.id, r);
  }

  const completedTodayLogs = attendanceLogs.filter(
    (log) => log && log.dateKey === dateKey && isCountableAttendanceLog(log)
  );

  const completedRoutineIds = new Set<string>();
  const completedNormalizedTitles = new Set<string>();

  const completedSessions: ClassifiedTrainingSession[] = completedTodayLogs.map(
    (log, idx) => {
      if (log.routineId) completedRoutineIds.add(log.routineId);
      const normTitle = normalizeText(log.routineName || '');
      if (normTitle) completedNormalizedTitles.add(normTitle);

      return {
        id: log.id || `completed-${dateKey}-${idx}`,
        title: log.routineName || 'Sesión completada',
        source: 'completed',
        kind: classifyAttendanceLogKind(log, routinesById),
        durationMinutes: Math.max(0, Math.round(log.durationMinutes || 0)),
      };
    }
  );

  const scheduledTodayRoutines = routines.filter((routine) => {
    if (!routine || routine.archived) return false;
    const days = Array.isArray(routine.scheduledDays) ? routine.scheduledDays : [];
    return days.some((token) => normalizeDayCode(token) === dayCode);
  });

  const remainingScheduledSessions: ClassifiedTrainingSession[] = [];
  for (const routine of scheduledTodayRoutines) {
    const normTitle = normalizeText(routine.title || '');
    const alreadyCompleted =
      completedRoutineIds.has(routine.id) ||
      (normTitle.length > 0 && completedNormalizedTitles.has(normTitle));
    if (alreadyCompleted) continue;

    remainingScheduledSessions.push({
      id: `scheduled-${routine.id}`,
      title: routine.title || 'Rutina programada',
      source: 'scheduled',
      kind: classifyRoutineKind(routine),
      durationMinutes: Math.max(0, Math.round(routine.estimatedMinutes || 45)),
    });
  }

  const allSessions = [...completedSessions, ...remainingScheduledSessions];
  const activeSessions = allSessions.filter((s) => s.kind !== 'movilidad_ligera');

  const totalDurationMinutes = activeSessions.reduce(
    (sum, s) => sum + s.durationMinutes,
    0
  );
  const longestSessionMinutes = activeSessions.reduce(
    (max, s) => Math.max(max, s.durationMinutes),
    0
  );
  const needsIntraWorkoutCarbs = longestSessionMinutes > 90;

  let dayType: TrainingNutritionDayType = 'descanso';
  let summaryReason = 'Sin sesiones de fuerza o cardio programadas ni completadas hoy.';

  if (activeSessions.length >= 2) {
    dayType = 'doble_sesion';
    summaryReason = `${activeSessions.length} sesiones activas hoy (${activeSessions
      .map((s) => s.title)
      .slice(0, 2)
      .join(' + ')}).`;
  } else if (activeSessions.length === 1) {
    const only = activeSessions[0];
    dayType = only.kind === 'cardio_resistencia' ? 'cardio_resistencia' : 'fuerza';
    const originLabel = only.source === 'completed' ? 'completada' : 'programada';
    summaryReason = `Sesión ${originLabel} hoy: ${only.title}${
      only.durationMinutes > 0 ? ` (~${only.durationMinutes} min)` : ''
    }.`;
  } else if (allSessions.length > 0) {
    dayType = 'descanso';
    summaryReason = `Recuperación activa / movilidad suave hoy (${allSessions[0].title}).`;
  }

  return {
    dateKey,
    dayCode,
    dayType,
    sessions: allSessions,
    completedCount: completedSessions.filter((s) => s.kind !== 'movilidad_ligera').length,
    scheduledCount: scheduledTodayRoutines.filter(
      (r) => classifyRoutineKind(r) !== 'movilidad_ligera'
    ).length,
    totalDurationMinutes,
    longestSessionMinutes,
    needsIntraWorkoutCarbs,
    summaryReason,
  };
}

function getRawCarbRatioForDay(classification: TrainingDayClassification): number {
  switch (classification.dayType) {
    case 'descanso':
      return MAX_CARB_DECREASE_RATIO; // -15%
    case 'fuerza':
      return classification.longestSessionMinutes > 90 ? 0.15 : 0.1; // +10% a +15%
    case 'cardio_resistencia':
      return classification.longestSessionMinutes > 90 ? 0.2 : 0.15; // +15% a +20%
    case 'doble_sesion':
      return MAX_CARB_INCREASE_RATIO; // +20%
  }
}

function buildFuelingSuggestions(
  classification: TrainingDayClassification
): {
  preWorkout: FuelingSuggestionBlock;
  postWorkout: FuelingSuggestionBlock;
  intraWorkout: IntraWorkoutFuelingGuide | null;
} {
  let preWorkout: FuelingSuggestionBlock;
  let postWorkout: FuelingSuggestionBlock;

  switch (classification.dayType) {
    case 'fuerza':
      preWorkout = {
        timingLabel: 'Antes de entrenar (60–90 min)',
        headline: 'Carbohidrato digerible + proteína moderada',
        localExamples: [
          '1 arepa asada con queso blanco bajo en grasa + 1 banano (cambur)',
          'Avena cocida con leche o yogur + 1 cambur en ruedas',
          '2 rebanadas de pan integral con huevo sancochado o pavo',
        ],
        note: 'Evita comidas muy grasosas justo antes para rendir con energía en las series pesadas.',
      };
      postWorkout = {
        timingLabel: 'Después de entrenar (0–2 h)',
        headline: 'Proteína completa + carbohidrato para recuperar glucógeno',
        localExamples: [
          'Huevos revueltos con arroz blanco o yuca sancochada',
          'Pechuga de pollo a la plancha con arroz y ensalada fresca',
          'Carne magra mechada o asada con papa cocida o arepa asada',
        ],
        note: 'Mantén tu proteína constante y repón líquidos tras la sesión.',
      };
      break;

    case 'cardio_resistencia':
      preWorkout = {
        timingLabel: 'Antes de entrenar (45–90 min)',
        headline: 'Combustible ligero y fácil de digerir',
        localExamples: [
          '1 banano maduro + 1 arepa asada pequeña con un toque de queso fresco',
          'Avena suave con cambur y una cucharadita de miel',
          'Pan tostado con mermelada o cambur + un vaso de agua',
        ],
        note: 'Prioriza carbohidratos simples o moderados en fibra para evitar pesadez estomacal.',
      };
      postWorkout = {
        timingLabel: 'Después de entrenar (0–2 h)',
        headline: 'Recarga de carbohidratos + proteína + sales',
        localExamples: [
          'Pollo a la plancha o atún con arroz blanco y plátano horneado',
          'Huevos con arroz blanco y jugo natural o fruta entera',
          'Arepa asada con carne magra o pollo mechado y agua con electrolitos',
        ],
        note: 'Rehidratar bien y reponer glucógeno acelera la recuperación para tu siguiente día.',
      };
      break;

    case 'doble_sesion':
      preWorkout = {
        timingLabel: 'Antes y entre sesiones',
        headline: 'Recarga prioritaria para sostener dos entrenamientos',
        localExamples: [
          'Antes de la 1.ª sesión: arepa asada con queso blanco + 1 banano',
          'Entre sesiones: pollo a la plancha con arroz blanco o pasta + fruta',
          'Antes de la 2.ª sesión: cambur maduro o yogur con avena y miel',
        ],
        note: 'No saltes la comida entre sesiones: te ayuda a llegar con glucógeno a la segunda tanda.',
      };
      postWorkout = {
        timingLabel: 'Después de la 2.ª sesión',
        headline: 'Cena completa para reparar músculo y energía',
        localExamples: [
          'Huevos con arroz y aguacate, o carne magra con yuca/papa sancochada',
          'Pechuga de pollo o pescado a la plancha con arroz y vegetales',
          'Cachapa o arepa asada con queso blanco y proteína magra',
        ],
        note: 'Prioriza buen descanso nocturno e hidratación extra (+0.5 L).',
      };
      break;

    case 'descanso':
    default:
      preWorkout = {
        timingLabel: 'Primera mitad del día',
        headline: 'Proteína constante y carbohidratos moderados',
        localExamples: [
          'Huevos revueltos con 1 arepa asada pequeña, queso blanco y aguacate',
          'Yogur griego o cuajada con fruta entera y frutos secos',
          'Tortilla de espinaca con tostada integral o casabe',
        ],
        note: 'En descanso bajas ligeramente los carbohidratos sin recortar tu proteína diaria.',
      };
      postWorkout = {
        timingLabel: 'Almuerzo y cena de recuperación',
        headline: 'Saciedad, fibra y micronutrientes para reparar tejido',
        localExamples: [
          'Pollo a la plancha o pescado con vegetales salteados y porción moderada de arroz o papa',
          'Carne magra con ensalada verde abundante, aguacate y caraotas',
          'Sopa de pollo o pescado con verduras y yuca en porción moderada',
        ],
        note: 'Buen momento para sumar vegetales, fibra e hidratación sostenida.',
      };
      break;
  }

  const intraWorkout: IntraWorkoutFuelingGuide | null =
    classification.needsIntraWorkoutCarbs
      ? {
          title: 'Durante la sesión (+90 min): carbohidratos de fácil digestión',
          durationMinutes: classification.longestSessionMinutes,
          targetRangeLabel: '30–60 g de carbohidratos por hora (orientativo)',
          localExamples: [
            '1 banano maduro a mitad de sesión',
            'Bebida isotónica casera (500 ml de agua + jugo de naranja o limón + 1 cda de miel + pizca de sal)',
            'Bocadillo de guayaba, dátiles o gel energético deportivo',
          ],
          note: 'En sesiones mayores a 90 minutos, ingerir carbohidratos rápidos ayuda a mantener el rendimiento y retrasar la fatiga.',
        }
      : null;

  return { preWorkout, postWorkout, intraWorkout };
}

export function buildDayLabel(
  dayType: TrainingNutritionDayType,
  carbDeltaG: number,
  hitSafeCalorieFloor: boolean
): string {
  switch (dayType) {
    case 'fuerza':
      return 'Día de fuerza: +carbohidratos';
    case 'cardio_resistencia':
      return 'Día de cardio y resistencia: +carbohidratos';
    case 'doble_sesion':
      return 'Doble sesión: +carbohidratos';
    case 'descanso':
    default:
      if (hitSafeCalorieFloor && carbDeltaG === 0) {
        return 'Día de descanso: mínimo calórico seguro protegido';
      }
      return 'Día de descanso: -carbohidratos';
  }
}

export function adjustNutritionPlanForTrainingDay(
  basePlan: NutritionPlan,
  classification: TrainingDayClassification,
  options?: { enabled?: boolean }
): TrainingAdjustedNutritionResult {
  const enabled = options?.enabled ?? true;
  const safeMinCalories = Math.max(1250, Math.round(basePlan.bmr * 1.08));
  const fueling = buildFuelingSuggestions(classification);

  if (!enabled) {
    return {
      enabled: false,
      classification,
      basePlan,
      adjustedPlan: basePlan,
      safeMinCalories,
      dayLabel: 'Ajuste por entrenamiento desactivado',
      carbDeltaG: 0,
      carbDeltaPct: 0,
      calorieDeltaKcal: 0,
      hitSafeCalorieFloor: false,
      preWorkout: fueling.preWorkout,
      postWorkout: fueling.postWorkout,
      intraWorkout: fueling.intraWorkout,
      disclaimer: TRAINING_NUTRITION_DISCLAIMER,
    };
  }

  const rawRatio = Math.min(
    MAX_CARB_INCREASE_RATIO,
    Math.max(MAX_CARB_DECREASE_RATIO, getRawCarbRatioForDay(classification))
  );

  // Protein and fat remain strictly constant; only carbohydrates shift
  const proteinG = basePlan.proteinG;
  const fatG = basePlan.fatG;
  const fixedKcal = proteinG * 4 + fatG * 9;

  const rawCarbsG = Math.max(50, Math.round(basePlan.carbsG * (1 + rawRatio)));

  // Guarantee safe minimum calorie floor
  const minCarbsForSafeFloor = Math.ceil(Math.max(0, safeMinCalories - fixedKcal) / 4);
  let adjustedCarbsG = rawCarbsG;
  let hitSafeCalorieFloor = false;

  if (rawRatio < 0) {
    const projectedMacroKcal = fixedKcal + adjustedCarbsG * 4;
    const projectedTargetKcal = basePlan.targetCalories + (adjustedCarbsG - basePlan.carbsG) * 4;
    if (projectedMacroKcal < safeMinCalories || projectedTargetKcal < safeMinCalories) {
      const minCarbsFromTarget = Math.ceil(
        Math.max(0, safeMinCalories - (basePlan.targetCalories - basePlan.carbsG * 4)) / 4
      );
      const floorCarbs = Math.max(minCarbsForSafeFloor, minCarbsFromTarget);
      adjustedCarbsG = Math.min(basePlan.carbsG, Math.max(adjustedCarbsG, floorCarbs));
      hitSafeCalorieFloor = true;
    }
  } else {
    // Even on training days, never allow target below safeMinCalories
    if (fixedKcal + adjustedCarbsG * 4 < safeMinCalories) {
      adjustedCarbsG = Math.max(adjustedCarbsG, minCarbsForSafeFloor);
      hitSafeCalorieFloor = true;
    }
  }

  const carbDeltaG = adjustedCarbsG - basePlan.carbsG;
  const carbDeltaPct =
    basePlan.carbsG > 0 ? Math.round((carbDeltaG / basePlan.carbsG) * 100) : 0;

  const rawAdjustedTargetCalories =
    Math.round((basePlan.targetCalories + carbDeltaG * 4) / 10) * 10;
  const targetCalories = Math.max(safeMinCalories, rawAdjustedTargetCalories);
  const calorieDeltaKcal = targetCalories - basePlan.targetCalories;

  const actualTotalKcal = Math.max(1, proteinG * 4 + fatG * 9 + adjustedCarbsG * 4);
  const proteinPct = Math.round(((proteinG * 4) / actualTotalKcal) * 100);
  const fatPct = Math.round(((fatG * 9) / actualTotalKcal) * 100);
  const carbsPct = Math.max(0, 100 - proteinPct - fatPct);

  const fiberG = Math.round((targetCalories / 1000) * 14);
  const addedSugarMaxG = Math.round((targetCalories * 0.1) / 4);

  const hydrationBonusL =
    classification.dayType === 'descanso'
      ? 0
      : classification.needsIntraWorkoutCarbs
      ? 0.6
      : classification.dayType === 'doble_sesion' ||
        classification.dayType === 'cardio_resistencia'
      ? 0.5
      : 0.3;
  const waterLiters = Number((basePlan.waterLiters + hydrationBonusL).toFixed(1));

  const adjustedPlan: NutritionPlan = {
    ...basePlan,
    targetCalories,
    calorieAdjustment: targetCalories - basePlan.tdee,
    proteinG, // strictly constant
    carbsG: adjustedCarbsG,
    fatG,
    proteinPct,
    carbsPct,
    fatPct,
    fiberG,
    addedSugarMaxG,
    waterLiters,
  };

  return {
    enabled: true,
    classification,
    basePlan,
    adjustedPlan,
    safeMinCalories,
    dayLabel: buildDayLabel(classification.dayType, carbDeltaG, hitSafeCalorieFloor),
    carbDeltaG,
    carbDeltaPct,
    calorieDeltaKcal,
    hitSafeCalorieFloor,
    preWorkout: fueling.preWorkout,
    postWorkout: fueling.postWorkout,
    intraWorkout: fueling.intraWorkout,
    disclaimer: TRAINING_NUTRITION_DISCLAIMER,
  };
}
