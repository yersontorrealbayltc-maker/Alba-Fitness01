import { describe, expect, it } from 'vitest';
import type { FoodNutritionItem } from '../types';
import {
  computeDailyMicronutrientsSummary,
  computeFastingTimerSnapshot,
  DEFAULT_FASTING_STATE,
  DEFAULT_SUPPLEMENTS_STATE,
  FASTING_HEALTH_DISCLAIMER,
  formatDurationHhMm,
  getOrientativeMicronutrientTargets,
  isSupplementReminderDue,
  MICRONUTRIENTS_DISCLAIMER,
  SUPPLEMENTS_DISCLAIMER,
  toggleSupplementEnabled,
  toggleSupplementTakenOnDate,
  updateSupplementReminder,
} from './nutritionExtrasEngine';

function makeFoodItem(overrides: Partial<FoodNutritionItem> = {}): FoodNutritionItem {
  return {
    id: 'item_1',
    name: 'Alimento prueba',
    grams: 100,
    caloriesKcal: 150,
    proteinG: 20,
    carbsG: 10,
    fatG: 4,
    fiberG: 2,
    sodiumMg: 120,
    sugarsG: 1,
    source: 'usda_fdc',
    ...overrides,
  };
}

describe('nutritionExtrasEngine — micronutrients, supplements & fasting (Fase N6)', () => {
  it('shows "Dato no disponible" when food items have no micronutrient data and never invents zeros', () => {
    const summary = computeDailyMicronutrientsSummary([
      makeFoodItem({ micronutrients: undefined }),
    ]);

    expect(summary.itemsWithAnyMicroData).toBe(0);
    expect(summary.items).toHaveLength(5);
    for (const item of summary.items) {
      expect(item.total).toBeNull();
      expect(item.hasData).toBe(false);
      expect(item.pct).toBeNull();
      expect(item.displayValue).toBe('Dato no disponible');
    }
    expect(summary.disclaimer).toBe(MICRONUTRIENTS_DISCLAIMER);
  });

  it('aggregates USDA/label micronutrients when available and keeps missing ones as "Dato no disponible"', () => {
    const summary = computeDailyMicronutrientsSummary(
      [
        makeFoodItem({
          id: 'spinach',
          name: 'Espinaca USDA',
          micronutrients: {
            ironMg: 2.7,
            calciumMg: 99,
            potassiumMg: 558,
            vitaminDMcg: null,
            vitaminCMg: 28.1,
          },
        }),
        makeFoodItem({
          id: 'salmon',
          name: 'Salmón USDA',
          micronutrients: {
            ironMg: 0.8,
            calciumMg: null,
            potassiumMg: 363,
            vitaminDMcg: 11,
            vitaminCMg: null,
          },
        }),
      ],
      'female'
    );

    expect(summary.itemsWithAnyMicroData).toBe(2);
    const byKey = Object.fromEntries(summary.items.map((i) => [i.key, i]));

    expect(byKey.ironMg.total).toBe(3.5);
    expect(byKey.ironMg.orientativeTarget).toBe(18); // female orientative target
    expect(byKey.ironMg.displayValue).toBe('3.5 mg');

    expect(byKey.calciumMg.total).toBe(99);
    expect(byKey.calciumMg.displayValue).toBe('99 mg');

    expect(byKey.potassiumMg.total).toBe(921);
    expect(byKey.potassiumMg.displayValue).toBe('921 mg');

    expect(byKey.vitaminDMcg.total).toBe(11);
    expect(byKey.vitaminDMcg.displayValue).toBe('11 µg');

    expect(byKey.vitaminCMg.total).toBe(28.1);
    expect(byKey.vitaminCMg.displayValue).toBe('28.1 mg');

    // Also test partial case where vitamin D is completely absent
    const partial = computeDailyMicronutrientsSummary(
      [
        makeFoodItem({
          micronutrients: {
            ironMg: 4,
            calciumMg: null,
            potassiumMg: null,
            vitaminDMcg: null,
            vitaminCMg: null,
          },
        }),
      ],
      'male'
    );
    const partialByKey = Object.fromEntries(partial.items.map((i) => [i.key, i]));
    expect(partialByKey.ironMg.total).toBe(4);
    expect(partialByKey.ironMg.orientativeTarget).toBe(8);
    expect(partialByKey.vitaminDMcg.total).toBeNull();
    expect(partialByKey.vitaminDMcg.displayValue).toBe('Dato no disponible');
    expect(partialByKey.calciumMg.displayValue).toBe('Dato no disponible');
  });

  it('provides sex-calibrated orientative micronutrient targets', () => {
    const male = getOrientativeMicronutrientTargets('male');
    const female = getOrientativeMicronutrientTargets('female');
    expect(male.ironMg).toBe(8);
    expect(female.ironMg).toBe(18);
    expect(male.potassiumMg).toBe(3400);
    expect(female.potassiumMg).toBe(2600);
  });

  it('tracks optional creatine and protein powder with daily reminder due check and non-medical disclaimer', () => {
    expect(DEFAULT_SUPPLEMENTS_STATE.items.map((i) => i.id)).toEqual([
      'creatina',
      'proteina_polvo',
    ]);
    expect(DEFAULT_SUPPLEMENTS_STATE.items.every((i) => i.enabled === false)).toBe(true);
    expect(SUPPLEMENTS_DISCLAIMER.toLowerCase()).toContain('no recomienda ni prescribe dosis médicas');

    let state = toggleSupplementEnabled(DEFAULT_SUPPLEMENTS_STATE, 'creatina');
    state = updateSupplementReminder(state, 'creatina', {
      reminderEnabled: true,
      reminderTime: '09:00',
    });

    const creatine = state.items.find((i) => i.id === 'creatina')!;
    expect(creatine.enabled).toBe(true);
    expect(creatine.reminderTime).toBe('09:00');

    // Before 09:00 -> not due yet
    expect(
      isSupplementReminderDue(creatine, '2026-05-12', new Date(2026, 4, 12, 8, 30))
    ).toBe(false);
    // At 10:15 -> due
    expect(
      isSupplementReminderDue(creatine, '2026-05-12', new Date(2026, 4, 12, 10, 15))
    ).toBe(true);

    // Once marked taken today -> no longer due
    state = toggleSupplementTakenOnDate(state, 'creatina', '2026-05-12');
    const creatineTaken = state.items.find((i) => i.id === 'creatina')!;
    expect(creatineTaken.takenDates).toContain('2026-05-12');
    expect(
      isSupplementReminderDue(creatineTaken, '2026-05-12', new Date(2026, 4, 12, 10, 15))
    ).toBe(false);
  });

  it('keeps intermittent fasting disabled by default with health disclaimer and calculates timer progress', () => {
    expect(DEFAULT_FASTING_STATE.enabled).toBe(false);
    expect(DEFAULT_FASTING_STATE.activeFastStartedAtMs).toBeNull();
    expect(FASTING_HEALTH_DISCLAIMER.toLowerCase()).toContain('profesional de la salud');

    const startMs = Date.UTC(2026, 4, 12, 20, 0, 0);
    const eightHoursLaterMs = startMs + 8 * 3600 * 1000;
    const seventeenHoursLaterMs = startMs + 17 * 3600 * 1000;

    const runningState = {
      ...DEFAULT_FASTING_STATE,
      enabled: true,
      protocol: '16:8' as const,
      activeFastStartedAtMs: startMs,
    };

    const halfway = computeFastingTimerSnapshot(runningState, eightHoursLaterMs);
    expect(halfway.isRunning).toBe(true);
    expect(halfway.progressPct).toBe(50);
    expect(halfway.isGoalReached).toBe(false);
    expect(halfway.elapsedLabel).toBe('8h 00m');
    expect(halfway.remainingLabel).toBe('8h 00m');

    const finished = computeFastingTimerSnapshot(runningState, seventeenHoursLaterMs);
    expect(finished.progressPct).toBe(100);
    expect(finished.isGoalReached).toBe(true);
    expect(finished.remainingMs).toBe(0);
    expect(formatDurationHhMm(95 * 60 * 1000)).toBe('1h 35m');
  });
});
