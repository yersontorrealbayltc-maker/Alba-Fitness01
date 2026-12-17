import { describe, expect, it } from 'vitest';
import type { AttendanceLog, WorkoutRoutine } from '../types';
import { calculateNutritionPlan } from './nutritionPlanner';
import {
  adjustNutritionPlanForTrainingDay,
  classifyTrainingDayForNutrition,
  MAX_CARB_DECREASE_RATIO,
  MAX_CARB_INCREASE_RATIO,
  TRAINING_NUTRITION_DISCLAIMER,
} from './trainingNutritionEngine';

// Monday 2026-06-15 -> dayCode 'lun', dateKey '2026-06-15'
const MONDAY_DATE = new Date(2026, 5, 15, 12, 0, 0);
const MONDAY_KEY = '2026-06-15';

function makeRoutine(overrides: Partial<WorkoutRoutine>): WorkoutRoutine {
  return {
    id: 'routine-1',
    userId: 'u-1',
    title: 'Empuje — Fuerza',
    focus: 'strength',
    scheduledDays: ['lun', 'jue'],
    estimatedMinutes: 60,
    assignedByCoach: false,
    exercises: [
      {
        id: 'ex-1',
        name: 'Press de banca',
        muscleGroup: 'Pecho',
        sets: 4,
        reps: '6-8',
        weightKg: 80,
        restSeconds: 120,
      },
    ],
    ...overrides,
  };
}

function makeAttendance(overrides: Partial<AttendanceLog>): AttendanceLog {
  return {
    id: 'att-1',
    userId: 'u-1',
    dateKey: MONDAY_KEY,
    routineId: 'routine-1',
    routineName: 'Empuje — Fuerza',
    durationMinutes: 60,
    notes: 'Completada desde modo entrenamiento',
    ...overrides,
  };
}

describe('trainingNutritionEngine — Fase N1', () => {
  const athleteBasePlan = calculateNutritionPlan({
    weightKg: 76,
    heightCm: 178,
    age: 27,
    sex: 'male',
    goal: 'hypertrophy',
    weeklyTargetDays: 5,
  });

  it('clasifica día sin entrenamiento programado ni completado como descanso y reduce carbohidratos manteniendo proteína constante', () => {
    const classification = classifyTrainingDayForNutrition({
      routines: [],
      attendanceLogs: [],
      referenceDate: MONDAY_DATE,
    });

    expect(classification.dayType).toBe('descanso');
    expect(classification.sessions).toHaveLength(0);
    expect(classification.needsIntraWorkoutCarbs).toBe(false);

    const adjusted = adjustNutritionPlanForTrainingDay(athleteBasePlan, classification);
    expect(adjusted.enabled).toBe(true);
    expect(adjusted.dayLabel).toBe('Día de descanso: -carbohidratos');
    expect(adjusted.adjustedPlan.proteinG).toBe(athleteBasePlan.proteinG);
    expect(adjusted.adjustedPlan.fatG).toBe(athleteBasePlan.fatG);
    expect(adjusted.adjustedPlan.carbsG).toBeLessThan(athleteBasePlan.carbsG);
    expect(adjusted.carbDeltaPct).toBeGreaterThanOrEqual(MAX_CARB_DECREASE_RATIO * 100);
    expect(adjusted.adjustedPlan.targetCalories).toBeGreaterThanOrEqual(
      adjusted.safeMinCalories
    );
    expect(adjusted.intraWorkout).toBeNull();
    expect(adjusted.disclaimer).toBe(TRAINING_NUTRITION_DISCLAIMER);
  });

  it('clasifica día de descanso cuando hay rutinas pero ninguna corresponde a hoy', () => {
    const tuesdayRoutine = makeRoutine({
      id: 'r-tue',
      scheduledDays: ['mar', 'vie'],
    });
    const classification = classifyTrainingDayForNutrition({
      routines: [tuesdayRoutine],
      attendanceLogs: [],
      referenceDate: MONDAY_DATE,
    });

    expect(classification.dayType).toBe('descanso');
    const adjusted = adjustNutritionPlanForTrainingDay(athleteBasePlan, classification);
    expect(adjusted.adjustedPlan.proteinG).toBe(athleteBasePlan.proteinG);
    expect(adjusted.carbDeltaG).toBeLessThan(0);
  });

  it('clasifica día de fuerza programado y deduplica cuando la misma rutina ya se completó hoy', () => {
    const strengthRoutine = makeRoutine({
      id: 'r-strength',
      title: 'Tren Inferior — Fuerza Pesada',
      focus: 'strength',
      scheduledDays: ['lun'],
      estimatedMinutes: 65,
    });
    const completedSameRoutine = makeAttendance({
      id: 'att-same',
      routineId: 'r-strength',
      routineName: 'Tren Inferior — Fuerza Pesada',
      durationMinutes: 70,
    });

    const classification = classifyTrainingDayForNutrition({
      routines: [strengthRoutine],
      attendanceLogs: [completedSameRoutine],
      referenceDate: MONDAY_DATE,
    });

    // Must remain 'fuerza' (not double counted as 'doble_sesion')
    expect(classification.dayType).toBe('fuerza');
    expect(classification.sessions).toHaveLength(1);
    expect(classification.longestSessionMinutes).toBe(70);
    expect(classification.needsIntraWorkoutCarbs).toBe(false);

    const adjusted = adjustNutritionPlanForTrainingDay(athleteBasePlan, classification);
    expect(adjusted.dayLabel).toBe('Día de fuerza: +carbohidratos');
    expect(adjusted.adjustedPlan.proteinG).toBe(athleteBasePlan.proteinG);
    expect(adjusted.adjustedPlan.carbsG).toBeGreaterThan(athleteBasePlan.carbsG);
    expect(adjusted.carbDeltaPct).toBe(10);
    expect(adjusted.preWorkout.localExamples.join(' ').toLowerCase()).toContain('arepa');
    expect(adjusted.postWorkout.localExamples.join(' ').toLowerCase()).toContain('arroz');
  });

  it('clasifica cardio/resistencia y sugiere carbohidratos de fácil digestión durante la sesión si dura más de 90 min', () => {
    const enduranceLog = makeAttendance({
      id: 'att-run',
      routineId: undefined,
      routineName: 'Rodaje largo running 18 km',
      durationMinutes: 105,
      notes: 'Cardio resistencia fondo',
    });

    const classification = classifyTrainingDayForNutrition({
      routines: [],
      attendanceLogs: [enduranceLog],
      referenceDate: MONDAY_DATE,
    });

    expect(classification.dayType).toBe('cardio_resistencia');
    expect(classification.needsIntraWorkoutCarbs).toBe(true);
    expect(classification.longestSessionMinutes).toBe(105);

    const adjusted = adjustNutritionPlanForTrainingDay(athleteBasePlan, classification);
    expect(adjusted.dayLabel).toBe('Día de cardio y resistencia: +carbohidratos');
    expect(adjusted.adjustedPlan.proteinG).toBe(athleteBasePlan.proteinG);
    expect(adjusted.carbDeltaPct).toBeLessThanOrEqual(MAX_CARB_INCREASE_RATIO * 100);
    expect(adjusted.carbDeltaPct).toBe(20);
    expect(adjusted.intraWorkout).not.toBeNull();
    expect(adjusted.intraWorkout?.title.toLowerCase()).toContain('fácil digestión');
    expect(adjusted.intraWorkout?.localExamples.join(' ').toLowerCase()).toContain('banano');
  });

  it('clasifica doble sesión cuando hay dos sesiones distintas hoy y sube carbohidratos hasta +20% con proteína fija', () => {
    const morningCardio = makeAttendance({
      id: 'att-am',
      routineId: 'r-cardio',
      routineName: 'Circuito HIIT matutino',
      durationMinutes: 40,
    });
    const afternoonStrength = makeRoutine({
      id: 'r-pm',
      title: 'Empuje — Hipertrofia',
      focus: 'hypertrophy',
      scheduledDays: ['lun'],
      estimatedMinutes: 55,
    });

    const classification = classifyTrainingDayForNutrition({
      routines: [afternoonStrength],
      attendanceLogs: [morningCardio],
      referenceDate: MONDAY_DATE,
    });

    expect(classification.dayType).toBe('doble_sesion');
    expect(classification.sessions).toHaveLength(2);

    const adjusted = adjustNutritionPlanForTrainingDay(athleteBasePlan, classification);
    expect(adjusted.dayLabel).toBe('Doble sesión: +carbohidratos');
    expect(adjusted.adjustedPlan.proteinG).toBe(athleteBasePlan.proteinG);
    expect(adjusted.carbDeltaPct).toBe(20);
    expect(adjusted.adjustedPlan.targetCalories).toBeGreaterThan(
      athleteBasePlan.targetCalories
    );
  });

  it('nunca reduce las calorías por debajo del mínimo seguro incluso en día de descanso con déficit calórico', () => {
    const lowCalorieProfiles = [
      calculateNutritionPlan({
        weightKg: 46,
        heightCm: 152,
        age: 34,
        sex: 'female',
        goal: 'fat_loss',
        weeklyTargetDays: 2,
      }),
      calculateNutritionPlan({
        weightKg: 54,
        heightCm: 160,
        age: 29,
        sex: 'female',
        goal: 'fat_loss',
        weeklyTargetDays: 3,
      }),
      calculateNutritionPlan({
        weightKg: 65,
        heightCm: 170,
        age: 42,
        sex: 'male',
        goal: 'fat_loss',
        weeklyTargetDays: 2,
      }),
    ];

    const restClassification = classifyTrainingDayForNutrition({
      routines: [],
      attendanceLogs: [],
      referenceDate: MONDAY_DATE,
    });

    for (const basePlan of lowCalorieProfiles) {
      const expectedFloor = Math.max(1250, Math.round(basePlan.bmr * 1.08));
      const adjusted = adjustNutritionPlanForTrainingDay(basePlan, restClassification);

      expect(adjusted.safeMinCalories).toBe(expectedFloor);
      expect(adjusted.adjustedPlan.targetCalories).toBeGreaterThanOrEqual(expectedFloor);
      expect(adjusted.adjustedPlan.proteinG).toBe(basePlan.proteinG);
      expect(adjusted.adjustedPlan.carbsG).toBeLessThanOrEqual(basePlan.carbsG);
      expect(adjusted.carbDeltaPct).toBeGreaterThanOrEqual(-15);
      expect(adjusted.carbDeltaPct).toBeLessThanOrEqual(20);
    }
  });

  it('devuelve el plan base intacto cuando el ajuste está desactivado en Ajustes', () => {
    const strengthRoutine = makeRoutine({ scheduledDays: ['lun'] });
    const classification = classifyTrainingDayForNutrition({
      routines: [strengthRoutine],
      attendanceLogs: [],
      referenceDate: MONDAY_DATE,
    });

    const disabled = adjustNutritionPlanForTrainingDay(athleteBasePlan, classification, {
      enabled: false,
    });

    expect(disabled.enabled).toBe(false);
    expect(disabled.adjustedPlan).toEqual(athleteBasePlan);
    expect(disabled.carbDeltaG).toBe(0);
    expect(disabled.calorieDeltaKcal).toBe(0);
  });
});
