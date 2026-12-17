import { describe, expect, it } from 'vitest';
import {
  clampFoodGrams,
  roundNutritionValue,
  sanitizeBarcodeCode,
  sanitizeFoodNutritionItem,
  sanitizeNutritionSearchQuery,
  scalePer100gMacros,
  sumFoodItemMacros,
} from '../../shared/nutritionShared';
import { scalePer100gMacros as serverScale } from '../../server/nutritionService';
import { scaleNutritionByGrams as clientScale } from '../../src/utils/nutritionPlanner';

describe('shared/nutritionShared.ts (Lógica unificada cliente/servidor)', () => {
  it('redondea y acota gramos de forma segura e idéntica', () => {
    expect(roundNutritionValue(-5, 1)).toBe(0);
    expect(roundNutritionValue('not-a-number', 1)).toBe(0);
    expect(roundNutritionValue(12.345, 1)).toBe(12.3);
    expect(roundNutritionValue(12.6, 0)).toBe(13);

    expect(clampFoodGrams(NaN, 1, 5000)).toBe(1);
    expect(clampFoodGrams(-20)).toBe(0);
    expect(clampFoodGrams(99999)).toBe(5000);
    expect(clampFoodGrams(175)).toBe(175);
  });

  it('usa exactamente la misma función de escalado en servidor y cliente', () => {
    const per100g = {
      caloriesKcal: 165,
      proteinG: 31,
      carbsG: 0,
      fatG: 3.6,
      fiberG: 0,
      sodiumMg: 74,
      sugarsG: 0,
    };
    const sharedRes = scalePer100gMacros(per100g, 150);
    expect(serverScale(per100g, 150)).toEqual(sharedRes);
    expect(clientScale(per100g, 150)).toEqual(sharedRes);
    expect(sharedRes).toEqual({
      caloriesKcal: 248,
      proteinG: 46.5,
      carbsG: 0,
      fatG: 5.4,
      fiberG: 0,
      sodiumMg: 111,
      sugarsG: 0,
    });
  });

  it('sanitiza códigos de barras, búsquedas y entradas nutricionales y suma totales diarios', () => {
    expect(sanitizeBarcodeCode(' 7501-0553-1122a ')).toBe('750105531122');
    expect(sanitizeNutritionSearchQuery('  pechuga de pollo  ')).toBe('pechuga de pollo');
    expect(sanitizeNutritionSearchQuery('x'.repeat(140)).length).toBe(100);

    const sanitized = sanitizeFoodNutritionItem({
      id: 'item-1',
      name: '  ',
      brand: '  Marca Pro ',
      barcode: ' 12345 ',
      grams: 0,
      source: 'open_food_facts',
      confidence: 'alta',
      plausibilityWarning: '  aviso  ',
      selectionReason: '  razon ',
      caloriesKcal: -10,
      proteinG: 12.34,
      carbsG: 20.46,
      fatG: 4.12,
      fiberG: 2.55,
      sodiumMg: 120.4,
      sugarsG: 3.14,
    });

    expect(sanitized.name).toBe('Alimento');
    expect(sanitized.grams).toBe(1);
    expect(sanitized.caloriesKcal).toBe(0);
    expect(sanitized.proteinG).toBe(12.3);
    expect(sanitized.carbsG).toBe(20.5);
    expect(sanitized.sodiumMg).toBe(120);

    const totals = sumFoodItemMacros([
      sanitized,
      {
        caloriesKcal: 250,
        proteinG: 20.1,
        carbsG: 30.2,
        fatG: 5.3,
        fiberG: 3.1,
        sodiumMg: 100,
        sugarsG: 2.2,
      },
    ]);

    expect(totals).toEqual({
      caloriesKcal: 250,
      proteinG: 32.4,
      carbsG: 50.7,
      fatG: 9.4,
      fiberG: 5.7,
      sodiumMg: 220,
      sugarsG: 5.3,
    });
  });

  it('preserva fiberG como null cuando es n/d al escalar y sanitizar sin inventar 0', () => {
    const tempehPer100 = {
      caloriesKcal: 192,
      proteinG: 20.3,
      carbsG: 7.6,
      fatG: 10.8,
      fiberG: null,
      sodiumMg: 0,
      sugarsG: 0,
    };

    const scaled = scalePer100gMacros(tempehPer100, 150);
    expect(scaled.fiberG).toBeNull();
    expect(scaled.caloriesKcal).toBe(288);

    const sanitized = sanitizeFoodNutritionItem({
      id: 'alba_cat_tempeh',
      name: 'Tempeh',
      grams: 150,
      source: 'alba_catalog',
      ...scaled,
    });
    expect(sanitized.fiberG).toBeNull();

    const totals = sumFoodItemMacros([sanitized]);
    expect(totals.fiberG).toBe(0);
    expect(totals.caloriesKcal).toBe(288);
  });
});
