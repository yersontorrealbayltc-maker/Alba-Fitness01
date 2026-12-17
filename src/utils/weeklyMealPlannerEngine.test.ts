import { describe, expect, it } from 'vitest';
import { ALBA_FOOD_CATALOG } from '../../shared/foodCatalog';
import { calculateNutritionPlan } from './nutritionPlanner';
import {
  buildWeeklyShoppingList,
  formatShoppingListAsText,
  generateWeeklyMealPlan,
  getAlternativeMealsForDaySlot,
  plannedMealToNutritionLogPayload,
  swapPlannedMealInWeeklyPlan,
  type MealPlanPreferences,
} from './weeklyMealPlannerEngine';
import type { WorkoutRoutine } from '../types';

const BASE_PLAN = calculateNutritionPlan({
  weightKg: 74,
  age: 28,
  goal: 'hypertrophy',
  weeklyTargetDays: 4,
  heightCm: 176,
  sex: 'male',
});

// Monday 2026-06-15
const MONDAY_REF = new Date(2026, 5, 15, 12, 0, 0);

const SAMPLE_ROUTINES: WorkoutRoutine[] = [
  {
    id: 'r-lun',
    userId: 'u-n4',
    title: 'Empuje Fuerza',
    focus: 'strength',
    estimatedMinutes: 55,
    assignedByCoach: false,
    scheduledDays: ['LUN'],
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
  },
  {
    id: 'r-mie',
    userId: 'u-n4',
    title: 'Pierna Fuerza',
    focus: 'strength',
    estimatedMinutes: 60,
    assignedByCoach: false,
    scheduledDays: ['MIE'],
    exercises: [
      {
        id: 'ex-2',
        name: 'Sentadilla con barra',
        muscleGroup: 'Piernas',
        sets: 4,
        reps: '6-8',
        weightKg: 100,
        restSeconds: 150,
      },
    ],
  },
];

describe('weeklyMealPlannerEngine — Fase N4', () => {
  it('genera un menú de 7 días integrado con N1 y respaldado por alimentos reales del catálogo Alba', () => {
    const plan = generateWeeklyMealPlan({
      basePlan: BASE_PLAN,
      routines: SAMPLE_ROUTINES,
      trainingNutritionEnabled: true,
      referenceDate: MONDAY_REF,
    });

    expect(plan.days).toHaveLength(7);

    // Lunes (index 0) es fuerza, Martes (index 1) es descanso
    const monday = plan.days[0];
    const tuesday = plan.days[1];
    expect(monday.dayType).toBe('fuerza');
    expect(tuesday.dayType).toBe('descanso');
    expect(monday.targetPlan.carbsG).toBeGreaterThan(tuesday.targetPlan.carbsG);
    expect(monday.targetPlan.proteinG).toBe(tuesday.targetPlan.proteinG);

    // Todos los ingredientes existen en el catálogo real de Alba
    const catalogIds = new Set(ALBA_FOOD_CATALOG.map((c) => c.id));
    for (const day of plan.days) {
      for (const slot of ['desayuno', 'almuerzo', 'cena', 'snack'] as const) {
        const meal = day.meals[slot];
        expect(meal.ingredients.length).toBeGreaterThan(0);
        for (const ing of meal.ingredients) {
          expect(catalogIds.has(ing.foodId)).toBe(true);
          expect(ing.grams).toBeGreaterThan(0);
        }
      }
    }
  });

  it('suma exactamente las cantidades de los 7 días en la lista de compras agrupada por categoría', () => {
    const plan = generateWeeklyMealPlan({
      basePlan: BASE_PLAN,
      routines: SAMPLE_ROUTINES,
      trainingNutritionEnabled: true,
      referenceDate: MONDAY_REF,
    });

    // Manual sum of every ingredient gram across all 7 days x 4 meals
    let expectedTotalGrams = 0;
    const manualByName = new Map<string, number>();

    for (const day of plan.days) {
      for (const slot of ['desayuno', 'almuerzo', 'cena', 'snack'] as const) {
        for (const ing of day.meals[slot].ingredients) {
          expectedTotalGrams += ing.grams;
          manualByName.set(
            ing.foodName,
            (manualByName.get(ing.foodName) || 0) + ing.grams
          );
        }
      }
    }

    expect(plan.shoppingList.groups.length).toBeGreaterThanOrEqual(4);
    expect(plan.shoppingList.totalGramsAll).toBe(expectedTotalGrams);

    const flatItems = plan.shoppingList.groups.flatMap((g) => g.items);
    expect(flatItems.length).toBe(plan.shoppingList.totalItemsCount);

    for (const item of flatItems) {
      expect(item.totalGrams).toBe(manualByName.get(item.foodName));
    }

    // Rebuilding directly gives identical result
    const rebuilt = buildWeeklyShoppingList(plan.days);
    expect(rebuilt.totalGramsAll).toBe(expectedTotalGrams);
  });

  it('respeta restricciones vegetarianas y sin lácteos en todos los días y alternativas', () => {
    const prefs: MealPlanPreferences = {
      vegetarian: true,
      dairyFree: true,
      allergies: [],
      customAllergies: [],
    };

    const plan = generateWeeklyMealPlan({
      basePlan: BASE_PLAN,
      routines: SAMPLE_ROUTINES,
      preferences: prefs,
      referenceDate: MONDAY_REF,
    });

    const forbiddenMeatOrDairy =
      /\b(pollo|res|carne|cerdo|salmon|salmón|atun|atún|pescado|queso|yogur|mantequilla)\b/i;

    for (const day of plan.days) {
      for (const slot of ['desayuno', 'almuerzo', 'cena', 'snack'] as const) {
        for (const ing of day.meals[slot].ingredients) {
          expect(forbiddenMeatOrDairy.test(ing.foodName)).toBe(false);
        }
      }
    }

    const lunchAlts = getAlternativeMealsForDaySlot(plan.days[0], 'almuerzo', prefs);
    expect(lunchAlts.length).toBeGreaterThan(0);
    for (const alt of lunchAlts) {
      for (const ing of alt.ingredients) {
        expect(forbiddenMeatOrDairy.test(ing.foodName)).toBe(false);
      }
    }
  });

  it('excluye todas las alergias declaradas (presets + personalizadas) al armar el menú', () => {
    const prefs: MealPlanPreferences = {
      vegetarian: true,
      dairyFree: true,
      allergies: ['huevo', 'frutos_secos', 'gluten', 'soja', 'pescado_mariscos'],
      customAllergies: ['tomate'],
    };

    const plan = generateWeeklyMealPlan({
      basePlan: BASE_PLAN,
      preferences: prefs,
      referenceDate: MONDAY_REF,
    });

    const forbidden =
      /\b(huevo|clara|nuez|almendra|pan integral|tofu|soja|salmon|salmón|atun|atún|tomate|queso|yogur|pollo|res)\b/i;

    for (const day of plan.days) {
      for (const slot of ['desayuno', 'almuerzo', 'cena', 'snack'] as const) {
        for (const ing of day.meals[slot].ingredients) {
          expect(forbidden.test(ing.foodName)).toBe(false);
        }
      }
    }
  });

  it('permite cambiar una comida individual y recalcula totales del día y lista de compras', () => {
    const initial = generateWeeklyMealPlan({
      basePlan: BASE_PLAN,
      routines: SAMPLE_ROUTINES,
      referenceDate: MONDAY_REF,
    });

    const originalLunch = initial.days[0].meals.almuerzo;
    const alts = getAlternativeMealsForDaySlot(
      initial.days[0],
      'almuerzo',
      initial.preferences
    );
    const differentAlt = alts.find((a) => a.templateId !== originalLunch.templateId);
    expect(differentAlt).toBeTruthy();

    const updated = swapPlannedMealInWeeklyPlan(
      initial,
      0,
      'almuerzo',
      differentAlt!.templateId
    );

    expect(updated.days[0].meals.almuerzo.templateId).toBe(differentAlt!.templateId);
    // Other days and other slots on day 0 stay untouched
    expect(updated.days[0].meals.desayuno.templateId).toBe(
      initial.days[0].meals.desayuno.templateId
    );
    expect(updated.days[1].meals.almuerzo.templateId).toBe(
      initial.days[1].meals.almuerzo.templateId
    );

    // Shopping list stays strictly consistent with the updated 7-day plan
    const recalculatedGrams = updated.days
      .flatMap((d) => ['desayuno', 'almuerzo', 'cena', 'snack'].flatMap((s) => d.meals[s as keyof typeof d.meals].ingredients))
      .reduce((acc, ing) => acc + ing.grams, 0);
    expect(updated.shoppingList.totalGramsAll).toBe(recalculatedGrams);
  });

  it('formatea la lista de compras como texto compartible y genera payload válido para registro en 1 toque', () => {
    const plan = generateWeeklyMealPlan({
      basePlan: BASE_PLAN,
      referenceDate: MONDAY_REF,
    });

    const firstItem = plan.shoppingList.groups[0].items[0];
    const checked = new Set([firstItem.id]);
    const text = formatShoppingListAsText(plan.shoppingList, checked, '15/6 – 21/6');

    expect(text).toContain('Lista de compras Alba Fitness (15/6 – 21/6)');
    expect(text).toContain(`${plan.shoppingList.groups[0].categoryLabel}:`);
    expect(text).toContain(`[x] ${firstItem.foodName}`);
    expect(text).toContain('[ ] ');

    const lunch = plan.days[0].meals.almuerzo;
    const payload = plannedMealToNutritionLogPayload(lunch, 'user-123', '2026-06-15');
    expect(payload.userId).toBe('user-123');
    expect(payload.dateKey).toBe('2026-06-15');
    expect(payload.mealSlot).toBe('almuerzo');
    expect(payload.dishTitle).toBe(lunch.title);
    expect(payload.entryMethod).toBe('manual');
    expect(payload.items).toHaveLength(lunch.ingredients.length);
    expect(payload.items[0].source).toBe('alba_catalog');
  });
});
