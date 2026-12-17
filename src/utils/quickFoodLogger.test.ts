import { describe, expect, it } from 'vitest';
import { getCatalogFoodByName } from '../../shared/foodCatalog';
import {
  getHouseholdPortionsForFood,
  resolveHouseholdUnitGrams,
} from './householdPortions';
import {
  buildClonedNutritionLogPayload,
  buildHiddenIngredientStagedRow,
  getPreviousLoggedDaySummary,
  getRecentsAndFavoritesForSlot,
  parseNaturalFoodPhrase,
  type SavedMealTemplateLike,
} from './quickFoodLogger';
import type { NutritionLog } from '../types';

function makeLog(overrides: Partial<NutritionLog>): NutritionLog {
  return {
    id: overrides.id || 'log_1',
    userId: overrides.userId || 'u1',
    dateKey: overrides.dateKey || '2026-12-12',
    mealSlot: overrides.mealSlot || 'desayuno',
    dishTitle: overrides.dishTitle || 'Arepas con queso',
    entryMethod: overrides.entryMethod || 'manual',
    items: overrides.items || [
      {
        id: 'it_1',
        name: 'Arepa con queso blanco (aprox.)',
        grams: 150,
        source: 'alba_catalog',
        caloriesKcal: 357,
        proteinG: 15.9,
        carbsG: 45.3,
        fatG: 12.3,
        fiberG: 2.9,
        sodiumMg: 0,
        sugarsG: 0,
      },
    ],
    totalCalories: overrides.totalCalories ?? 357,
    totalProteinG: overrides.totalProteinG ?? 15.9,
    totalCarbsG: overrides.totalCarbsG ?? 45.3,
    totalFatG: overrides.totalFatG ?? 12.3,
    totalFiberG: overrides.totalFiberG ?? 2.9,
    totalSodiumMg: overrides.totalSodiumMg ?? 0,
    totalSugarsG: overrides.totalSugarsG ?? 0,
  };
}

describe('quickFoodLogger & householdPortions (Fase N2)', () => {
  it('interpreta "2 arepas con queso y un jugo de naranja" en elementos editables con gramos aprox.', () => {
    const parsed = parseNaturalFoodPhrase('2 arepas con queso y un jugo de naranja');
    expect(parsed.fallbackToSearch).toBe(false);
    expect(parsed.items).toHaveLength(2);

    expect(parsed.items[0].entry.name).toMatch(/Arepa con queso blanco/i);
    expect(parsed.items[0].quantity).toBe(2);
    expect(parsed.items[0].grams).toBe(300);
    expect(parsed.items[0].isApproximate).toBe(true);

    expect(parsed.items[1].entry.name).toMatch(/Jugo de naranja/i);
    expect(parsed.items[1].grams).toBe(250);
  });

  it('interpreta unidades caseras (1 taza, 1 cucharón, 1 puñado, 2 cucharadas) y gramos explícitos', () => {
    const lunch = parseNaturalFoodPhrase(
      '1 taza de arroz blanco, 1 cucharón de caraotas y 150g pechuga de pollo'
    );
    expect(lunch.fallbackToSearch).toBe(false);
    expect(lunch.items).toHaveLength(3);
    expect(lunch.items[0].entry.name).toMatch(/Arroz blanco/i);
    expect(lunch.items[0].grams).toBe(160);
    expect(lunch.items[1].entry.name).toMatch(/Caraotas/i);
    expect(lunch.items[1].grams).toBe(100);
    expect(lunch.items[2].entry.name).toMatch(/pollo/i);
    expect(lunch.items[2].grams).toBe(150);

    const snack = parseNaturalFoodPhrase('1 puñado de almendras y 2 cucharadas de aceite de oliva');
    expect(snack.fallbackToSearch).toBe(false);
    expect(snack.items).toHaveLength(2);
    expect(snack.items[0].grams).toBe(30);
    expect(snack.items[1].grams).toBe(28);
  });

  it('activa fallbackToSearch cuando la frase no coincide con ningún alimento del catálogo', () => {
    const parsed = parseNaturalFoodPhrase('xyz999 platillo inexistente');
    expect(parsed.items).toHaveLength(0);
    expect(parsed.fallbackToSearch).toBe(true);
    expect(parsed.originalQuery).toBe('xyz999 platillo inexistente');
  });

  it('incluye alimentos venezolanos clave marcados como "aprox." y equivalencias caseras', () => {
    const names = [
      'Arepa con queso blanco (aprox.)',
      'Cachapa de maíz sola (aprox.)',
      'Pabellón criollo (aprox.)',
      'Caraotas negras guisadas venezolanas (aprox.)',
      'Plátano maduro horneado / asado (aprox.)',
      'Yuca sancochada / hervida (aprox.)',
      'Queso blanco venezolano / duro (aprox.)',
    ];
    for (const name of names) {
      const entry = getCatalogFoodByName(name);
      expect(entry, `Debe existir ${name}`).toBeDefined();
      expect(entry?.isApproximate).toBe(true);
      expect(entry?.name.toLowerCase()).toContain('aprox.');
    }

    expect(resolveHouseholdUnitGrams('arepa', 'Arepa de harina de maíz, asada (aprox.)').grams).toBe(120);
    expect(resolveHouseholdUnitGrams('cucharon', 'Caraotas negras guisadas venezolanas (aprox.)').grams).toBe(100);
    expect(resolveHouseholdUnitGrams('taza', 'Arroz blanco cocido').grams).toBe(160);
    expect(resolveHouseholdUnitGrams('punado', 'Almendras').grams).toBe(30);
    expect(resolveHouseholdUnitGrams('cucharada', 'Aceite de oliva').grams).toBe(14);

    const arepaPortions = getHouseholdPortionsForFood('Arepa de harina de maíz, asada (aprox.)');
    expect(arepaPortions.some((p) => p.label.includes('1 arepa'))).toBe(true);
  });

  it('construye ingredientes añadidos tras foto (aceite, mantequilla, salsa, queso) editables', () => {
    for (const key of ['aceite', 'mantequilla', 'salsa', 'queso'] as const) {
      const row = buildHiddenIngredientStagedRow(key);
      expect(row).not.toBeNull();
      expect(row!.grams).toBeGreaterThan(0);
      expect(row!.caloriesKcal).toBeGreaterThan(0);
      expect(row!.per100gDb).toBeDefined();
    }
  });

  it('obtiene resumen del día anterior, clona comidas con nuevos IDs y filtra recientes/favoritos por franja', () => {
    const logs: NutritionLog[] = [
      makeLog({ id: 'today_1', dateKey: '2026-12-13', mealSlot: 'desayuno', dishTitle: 'Avena hoy' }),
      makeLog({ id: 'yest_1', dateKey: '2026-12-12', mealSlot: 'desayuno', dishTitle: 'Arepa con queso', totalCalories: 420 }),
      makeLog({ id: 'yest_2', dateKey: '2026-12-12', mealSlot: 'almuerzo', dishTitle: 'Pabellón criollo', totalCalories: 680 }),
      makeLog({ id: 'older_1', dateKey: '2026-12-10', mealSlot: 'desayuno', dishTitle: 'Cachapa con queso', totalCalories: 510 }),
    ];

    const prev = getPreviousLoggedDaySummary(logs, '2026-12-13');
    expect(prev).not.toBeNull();
    expect(prev?.isYesterday).toBe(true);
    expect(prev?.sourceDateKey).toBe('2026-12-12');
    expect(prev?.entries).toHaveLength(2);

    const cloned = buildClonedNutritionLogPayload(logs[2], 'cena', '2026-12-13', 'u1');
    expect(cloned.dateKey).toBe('2026-12-13');
    expect(cloned.mealSlot).toBe('cena');
    expect(cloned.items[0].id).not.toBe(logs[2].items[0].id);

    const saved: SavedMealTemplateLike[] = [
      {
        id: 'fav_1',
        title: 'Desayuno habitual',
        defaultSlot: 'desayuno',
        items: logs[1].items,
        totalCalories: 420,
        totalProteinG: 18,
        totalCarbsG: 48,
        totalFatG: 14,
      },
      {
        id: 'fav_2',
        title: 'Cena ligera',
        defaultSlot: 'cena',
        items: logs[2].items,
        totalCalories: 350,
        totalProteinG: 30,
        totalCarbsG: 20,
        totalFatG: 10,
      },
    ];

    const desayunoSlot = getRecentsAndFavoritesForSlot(logs, saved, 'desayuno');
    expect(desayunoSlot.favorites).toHaveLength(1);
    expect(desayunoSlot.favorites[0].title).toBe('Desayuno habitual');
    expect(desayunoSlot.recents.map((r) => r.title)).toContain('Arepa con queso');
    expect(desayunoSlot.recents.map((r) => r.title)).not.toContain('Pabellón criollo');
  });
});
