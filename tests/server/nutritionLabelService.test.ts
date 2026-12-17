import { afterEach, describe, expect, it, vi } from 'vitest';
import { validateAndNormalizeNutritionLabelPayload } from '../../server/gemini/nutritionLabelService';
import { searchUsdaFoods } from '../../server/nutritionService';

describe('Fase N6 server — Nutrition Label Scanner & USDA Micronutrients', () => {
  const originalUsdaKey = process.env.USDA_FDC_API_KEY;
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    if (originalUsdaKey === undefined) {
      delete process.env.USDA_FDC_API_KEY;
    } else {
      process.env.USDA_FDC_API_KEY = originalUsdaKey;
    }
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('normalizes valid nutrition label JSON and keeps absent micronutrients as null', () => {
    const raw = JSON.stringify({
      productName: 'Yogur griego natural',
      brand: 'Alba Dairy',
      servingGrams: 150,
      basis: 'per_serving',
      caloriesKcal: 135,
      proteinG: 15.2,
      carbsG: 6.1,
      fatG: 5.0,
      fiberG: null,
      sugarsG: 4.8,
      sodiumMg: 62,
      ironMg: null,
      calciumMg: 180,
      potassiumMg: 220,
      vitaminDMcg: null,
      vitaminCMg: null,
      notes: 'Valores por envase de 150 g.',
    });

    const parsed = validateAndNormalizeNutritionLabelPayload(raw);
    expect(parsed.productName).toBe('Yogur griego natural');
    expect(parsed.servingGrams).toBe(150);
    expect(parsed.caloriesKcal).toBe(135);
    expect(parsed.proteinG).toBe(15.2);
    expect(parsed.fiberG).toBeNull();
    expect(parsed.micronutrients).toEqual({
      ironMg: null,
      calciumMg: 180,
      potassiumMg: 220,
      vitaminDMcg: null,
      vitaminCMg: null,
    });
  });

  it('rejects empty or invalid nutrition label JSON payloads', () => {
    expect(() => validateAndNormalizeNutritionLabelPayload('not json')).toThrow();
    expect(() =>
      validateAndNormalizeNutritionLabelPayload(
        JSON.stringify({
          servingGrams: 100,
          basis: 'per_100g',
          caloriesKcal: 0,
          proteinG: 0,
          carbsG: 0,
          fatG: 0,
          sugarsG: 0,
          sodiumMg: 0,
        })
      )
    ).toThrow();
  });

  it('extracts USDA FoodData Central key micronutrients (iron, calcium, potassium, vitamin D IU->mcg, vitamin C) and leaves missing ones null', async () => {
    process.env.USDA_FDC_API_KEY = 'test-usda-real-key-12345';

    const mockResponse = {
      ok: true,
      json: async () => ({
        foods: [
          {
            fdcId: 175167,
            description: 'Salmon, Atlantic, farmed, cooked, dry heat',
            dataType: 'SR Legacy',
            foodNutrients: [
              { nutrientNumber: '208', nutrientName: 'Energy', unitName: 'KCAL', value: 206 },
              { nutrientNumber: '203', nutrientName: 'Protein', unitName: 'G', value: 22.1 },
              { nutrientNumber: '205', nutrientName: 'Carbohydrate', unitName: 'G', value: 0 },
              { nutrientNumber: '204', nutrientName: 'Total lipid (fat)', unitName: 'G', value: 12.3 },
              { nutrientNumber: '291', nutrientName: 'Fiber', unitName: 'G', value: 0 },
              { nutrientNumber: '307', nutrientName: 'Sodium', unitName: 'MG', value: 61 },
              { nutrientNumber: '303', nutrientName: 'Iron, Fe', unitName: 'MG', value: 0.34 },
              { nutrientNumber: '301', nutrientName: 'Calcium, Ca', unitName: 'MG', value: 15 },
              { nutrientNumber: '306', nutrientName: 'Potassium, K', unitName: 'MG', value: 384 },
              { nutrientNumber: '324', nutrientName: 'Vitamin D', unitName: 'IU', value: 520 },
              // Vitamin C intentionally omitted -> must stay null
            ],
          },
        ],
      }),
    };

    globalThis.fetch = vi.fn().mockResolvedValue(mockResponse as unknown as Response);

    const results = await searchUsdaFoods('salmon');
    expect(results).toHaveLength(1);
    const salmon = results[0];
    expect(salmon.source).toBe('usda_fdc');
    expect(salmon.per100g.micronutrients).toEqual({
      ironMg: 0.34,
      calciumMg: 15,
      potassiumMg: 384,
      vitaminDMcg: 13, // 520 IU / 40 = 13 mcg
      vitaminCMg: null,
    });
  });
});
