import { describe, expect, it } from 'vitest';
import type { FoodNutritionItem, NutritionLog, WeightLog } from '../types';
import { calculateNutritionPlan } from './nutritionPlanner';
import {
  computeDailyGentleNutritionScore,
  computeWeeklyNutritionSummary,
  getLastSevenDateKeys,
} from './weeklyNutritionEngine';

const REF_DATE = new Date(2026, 5, 21, 12, 0, 0); // 2026-06-21
const SEVEN_DAYS = getLastSevenDateKeys(REF_DATE); // 2026-06-15 .. 2026-06-21

const SAMPLE_PLAN = calculateNutritionPlan({
  weightKg: 75,
  heightCm: 175,
  age: 29,
  sex: 'male',
  goal: 'strength',
  weeklyTargetDays: 4,
});

function makeVarietyItems(): FoodNutritionItem[] {
  return [
    {
      id: 'i1',
      name: 'Pechuga de pollo sin piel',
      category: 'CARNES Y AVES',
      grams: 200,
      source: 'alba_catalog',
      caloriesKcal: 330,
      proteinG: 62,
      carbsG: 0,
      fatG: 7.2,
      fiberG: 0,
      sodiumMg: 120,
      sugarsG: 0,
    },
    {
      id: 'i2',
      name: 'Caraotas / frijol negro cocido',
      category: 'LEGUMBRES Y DERIVADOS',
      grams: 180,
      source: 'alba_catalog',
      caloriesKcal: 238,
      proteinG: 16,
      carbsG: 42.7,
      fatG: 0.9,
      fiberG: 15.7,
      sodiumMg: 20,
      sugarsG: 1,
    },
    {
      id: 'i3',
      name: 'Arepa de harina de maíz, asada (aprox.)',
      category: 'CEREALES, PANES Y DERIVADOS',
      grams: 150,
      source: 'alba_catalog',
      caloriesKcal: 285,
      proteinG: 6,
      carbsG: 60,
      fatG: 2.3,
      fiberG: 3.8,
      sodiumMg: 80,
      sugarsG: 1,
    },
    {
      id: 'i4',
      name: 'Banano / cambur',
      category: 'FRUTAS',
      grams: 150,
      source: 'alba_catalog',
      caloriesKcal: 134,
      proteinG: 1.7,
      carbsG: 34.2,
      fatG: 0.5,
      fiberG: 3.9,
      sodiumMg: 2,
      sugarsG: 18,
    },
    {
      id: 'i5',
      name: 'Aguacate / palta',
      category: 'VERDURAS, HORTALIZAS, TUBÉRCULOS Y RAÍCES',
      grams: 100,
      source: 'alba_catalog',
      caloriesKcal: 160,
      proteinG: 2,
      carbsG: 8.5,
      fatG: 14.7,
      fiberG: 6.7,
      sodiumMg: 7,
      sugarsG: 0.7,
    },
  ];
}

function makeDayLog(params: {
  id: string;
  dateKey: string;
  calories: number;
  protein: number;
  fiber: number;
  items?: FoodNutritionItem[];
}): NutritionLog {
  return {
    id: params.id,
    userId: 'u-n3',
    dateKey: params.dateKey,
    mealSlot: 'almuerzo',
    dishTitle: 'Comida del día',
    entryMethod: 'manual',
    items: params.items || makeVarietyItems(),
    totalCalories: params.calories,
    totalProteinG: params.protein,
    totalCarbsG: 220,
    totalFatG: 65,
    totalFiberG: params.fiber,
    totalSodiumMg: 900,
    totalSugarsG: 25,
  };
}

describe('weeklyNutritionEngine (Fase N3: resumen semanal y puntuación amable)', () => {
  it('calcula puntuación diaria 0–100 sobre proteína, fibra, hidratación y variedad SIN castigar excesos calóricos', () => {
    const baseInput = {
      caloriesKcal: SAMPLE_PLAN.targetCalories,
      proteinG: SAMPLE_PLAN.proteinG,
      fiberG: SAMPLE_PLAN.fiberG,
      waterMl: Math.round(SAMPLE_PLAN.waterLiters * 1000),
      items: makeVarietyItems(),
      targets: {
        caloriesKcal: SAMPLE_PLAN.targetCalories,
        proteinG: SAMPLE_PLAN.proteinG,
        fiberG: SAMPLE_PLAN.fiberG,
        waterMl: Math.round(SAMPLE_PLAN.waterLiters * 1000),
      },
    };

    const onTarget = computeDailyGentleNutritionScore(baseInput);
    expect(onTarget.score).toBe(100);
    expect(onTarget.exceededCalories).toBe(false);
    expect(onTarget.calorieTone).toBe('default');

    // Exceeding calories by +650 kcal must NEVER penalize the gentle score
    const overCalories = computeDailyGentleNutritionScore({
      ...baseInput,
      caloriesKcal: SAMPLE_PLAN.targetCalories + 650,
    });
    expect(overCalories.score).toBe(100);
    expect(overCalories.exceededCalories).toBe(true);
    expect(overCalories.excessCaloriesKcal).toBe(650);
    expect(overCalories.calorieTone).toBe('amber');
    expect(overCalories.calorieStatusMessage).toContain('+650 kcal');
  });

  it('maneja correctamente una semana vacía (0/7 días)', () => {
    const summary = computeWeeklyNutritionSummary({
      logs: [],
      weights: [],
      plan: SAMPLE_PLAN,
      waterByDateMl: {},
      referenceDate: REF_DATE,
    });

    expect(summary.weekState).toBe('empty');
    expect(summary.loggedDaysCount).toBe(0);
    expect(summary.consistencyPct).toBe(0);
    expect(summary.avgCaloriesKcal).toBe(0);
    expect(summary.avgProteinG).toBe(0);
    expect(summary.avgFiberG).toBe(0);
    expect(summary.avgGentleScore).toBe(0);
    expect(summary.proteinGoalDaysHit).toBe(0);
    expect(summary.days).toHaveLength(7);
    expect(summary.weightTrend.trendDirection).toBe('insufficient');
    expect(summary.weeklyRecommendation.length).toBeGreaterThan(20);
  });

  it('maneja correctamente una semana incompleta (4/7 días) con promedios reales, días de proteína y tendencia de peso', () => {
    const logs: NutritionLog[] = [
      makeDayLog({ id: 'd1', dateKey: SEVEN_DAYS[0], calories: 2100, protein: SAMPLE_PLAN.proteinG, fiber: 12 }),
      makeDayLog({ id: 'd2', dateKey: SEVEN_DAYS[2], calories: 2300, protein: SAMPLE_PLAN.proteinG + 5, fiber: 14 }),
      makeDayLog({ id: 'd3', dateKey: SEVEN_DAYS[4], calories: 1950, protein: 70, fiber: 10 }),
      makeDayLog({ id: 'd4', dateKey: SEVEN_DAYS[6], calories: 2250, protein: SAMPLE_PLAN.proteinG, fiber: 16 }),
    ];

    const waterByDateMl: Record<string, number> = {
      [SEVEN_DAYS[0]]: 2600,
      [SEVEN_DAYS[2]]: 2500,
      [SEVEN_DAYS[4]]: 2400,
      [SEVEN_DAYS[6]]: 2600,
    };

    const weights: WeightLog[] = [
      { id: 'w1', userId: 'u-n3', dateKey: SEVEN_DAYS[0], weightKg: 75.6 },
      { id: 'w2', userId: 'u-n3', dateKey: SEVEN_DAYS[6], weightKg: 75.1 },
    ];

    const summary = computeWeeklyNutritionSummary({
      logs,
      weights,
      plan: SAMPLE_PLAN,
      waterByDateMl,
      referenceDate: REF_DATE,
    });

    expect(summary.weekState).toBe('partial');
    expect(summary.loggedDaysCount).toBe(4);
    expect(summary.consistencyPct).toBe(57);
    expect(summary.avgCaloriesKcal).toBe(2150);
    expect(summary.avgFiberG).toBe(13);
    expect(summary.proteinGoalDaysHit).toBe(3);
    expect(summary.weightTrend.trendDirection).toBe('down');
    expect(summary.weightTrend.deltaKg).toBe(-0.5);
    expect(summary.weightTrend.latestWeightKg).toBe(75.1);
    // Weakest pillar is fiber -> recommendation focuses specifically on fiber
    expect(summary.weeklyRecommendation.toLowerCase()).toContain('fibra');
  });

  it('maneja correctamente una semana completa (7/7 días) con 5/7 días de proteína y peso estable', () => {
    const logs: NutritionLog[] = SEVEN_DAYS.map((dateKey, idx) =>
      makeDayLog({
        id: `full_${idx}`,
        dateKey,
        calories: idx === 5 ? SAMPLE_PLAN.targetCalories + 400 : SAMPLE_PLAN.targetCalories - 50,
        protein: idx < 5 ? SAMPLE_PLAN.proteinG : 80,
        fiber: SAMPLE_PLAN.fiberG,
      })
    );

    const waterByDateMl = Object.fromEntries(
      SEVEN_DAYS.map((k) => [k, Math.round(SAMPLE_PLAN.waterLiters * 1000)])
    );

    const weights: WeightLog[] = [
      { id: 'w1', userId: 'u-n3', dateKey: SEVEN_DAYS[1], weightKg: 75.0 },
      { id: 'w2', userId: 'u-n3', dateKey: SEVEN_DAYS[5], weightKg: 75.1 },
    ];

    const summary = computeWeeklyNutritionSummary({
      logs,
      weights,
      plan: SAMPLE_PLAN,
      waterByDateMl,
      referenceDate: REF_DATE,
    });

    expect(summary.weekState).toBe('complete');
    expect(summary.loggedDaysCount).toBe(7);
    expect(summary.consistencyPct).toBe(100);
    expect(summary.proteinGoalDaysHit).toBe(5);
    expect(summary.overCalorieTargetDaysCount).toBe(1);
    expect(summary.avgGentleScore).toBeGreaterThanOrEqual(85);
    expect(summary.weightTrend.trendDirection).toBe('stable');
    expect(summary.weeklyRecommendation.length).toBeGreaterThan(20);
  });
});
