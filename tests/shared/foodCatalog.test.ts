import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ALBA_FOOD_CATALOG,
  ALBA_FOOD_CATALOG_CATEGORIES,
  ALBA_FOOD_CATALOG_COOKING_NOTE,
  ALBA_FOOD_CATALOG_DISCLAIMER,
  ALBA_FOOD_CATALOG_SPICES_NOTE,
  ALBA_FOOD_CATEGORY_SUMMARY,
  catalogEntryToFoodCandidate,
  findPreparationVariantsForFood,
  getCatalogFoodByName,
  mergeFoodCatalogEntries,
  parseExpandedMeatsFastFoodText,
  parseNutritionCatalogCsv,
  searchAlbaCatalogEntries,
  searchAlbaCatalogFoods,
} from '../../shared/foodCatalog';
import {
  hasUnavailableFiber,
  sanitizeFoodNutritionItem,
  scalePer100gMacros,
  sumFoodItemMacros,
} from '../../shared/nutritionShared';

describe('shared/foodCatalog.ts (450 alimentos en 12 categorías: CSV base + carnes por cocción + comidas rápidas casera/calle)', () => {
  const csvPath = path.resolve(
    process.cwd(),
    'public/assets/aistudio/base_alimentos_nutricion_d4681656.csv'
  );
  const expandedTxtPath = path.resolve(
    process.cwd(),
    'public/assets/aistudio/Base_Nutricional_Carnes_y_Comida_Rapida_acba9ef4.txt'
  );

  it('incorpora fielmente los 286 alimentos del CSV + 165 registros de carnes/comida rápida deduplicados en 450 alimentos y 12 categorías', () => {
    const csvText = fs.readFileSync(csvPath, 'utf8');
    const parsedFromCsv = parseNutritionCatalogCsv(csvText);
    const expandedTxt = fs.readFileSync(expandedTxtPath, 'utf8');
    const parsedFromExpandedTxt = parseExpandedMeatsFastFoodText(expandedTxt);

    expect(parsedFromCsv).toHaveLength(286);
    expect(parsedFromExpandedTxt).toHaveLength(165);
    // 286 CSV + 165 carnes/rápida (-1 Calamar dup = 450) + 13 venezolanos (aprox.) => 463 unique entries
    expect(ALBA_FOOD_CATALOG).toHaveLength(463);
    expect(ALBA_FOOD_CATALOG_CATEGORIES).toHaveLength(12);
    expect(ALBA_FOOD_CATEGORY_SUMMARY).toHaveLength(12);

    const expectedCounts: Record<string, number> = {
      FRUTAS: 50,
      'VERDURAS, HORTALIZAS, TUBÉRCULOS Y RAÍCES': 56,
      'LEGUMBRES Y DERIVADOS': 25,
      'CEREALES, PANES Y DERIVADOS': 32,
      'FRUTOS SECOS Y SEMILLAS': 20,
      'CARNES Y AVES': 96,
      'PESCADOS Y MARISCOS': 39,
      'HUEVOS Y LÁCTEOS': 21,
      'GRASAS Y ACEITES': 8,
      'ESPECIAS Y HIERBAS': 32,
      'ENDULZANTES, SALSAS, DULCES Y BEBIDAS': 23,
      'COMIDAS RÁPIDAS Y CALLEJERAS': 61,
    };

    const actualCounts = Object.fromEntries(
      ALBA_FOOD_CATEGORY_SUMMARY.map((c) => [c.id, c.count])
    );
    expect(actualCounts).toEqual(expectedCounts);

    // Every single CSV row matches 1-to-1
    for (let i = 0; i < parsedFromCsv.length; i += 1) {
      expect(ALBA_FOOD_CATALOG[i]).toMatchObject({
        category: parsedFromCsv[i].category,
        name: parsedFromCsv[i].name,
        kcal100g: parsedFromCsv[i].kcal100g,
        proteinG: parsedFromCsv[i].proteinG,
        carbsG: parsedFromCsv[i].carbsG,
        fatG: parsedFromCsv[i].fatG,
        fiberG: parsedFromCsv[i].fiberG,
      });
    }

    // Every non-duplicate row from the expanded meats & fast food database is present with exact macros
    for (const row of parsedFromExpandedTxt) {
      const found = ALBA_FOOD_CATALOG.find((item) => item.normalizedKey === row.normalizedKey);
      expect(found, `Falta alimento en catálogo: ${row.name}`).toBeDefined();
      expect(found).toMatchObject({
        category: row.category,
        kcal100g: row.kcal100g,
        proteinG: row.proteinG,
        carbsG: row.carbsG,
        fatG: row.fatG,
        fiberG: row.fiberG,
      });
    }

    // Venezuelan staples are included and clearly marked as approximate ("aprox.")
    const venezuelanExpected = [
      'Arepa con queso blanco (aprox.)',
      'Cachapa de maíz sola (aprox.)',
      'Pabellón criollo (aprox.)',
      'Caraotas negras guisadas venezolanas (aprox.)',
      'Plátano maduro horneado / asado (aprox.)',
      'Yuca sancochada / hervida (aprox.)',
      'Queso blanco venezolano / duro (aprox.)',
    ];
    for (const vzlaName of venezuelanExpected) {
      const found = getCatalogFoodByName(vzlaName);
      expect(found, `Falta alimento venezolano: ${vzlaName}`).toBeDefined();
      expect(found?.isApproximate).toBe(true);
      expect(found?.name.toLowerCase()).toContain('aprox.');
    }

    // Zero duplicate normalized keys across the entire merged catalog
    const keys = new Set(ALBA_FOOD_CATALOG.map((item) => item.normalizedKey));
    expect(keys.size).toBe(463);
  });

  it('preserva valores numéricos exactos (incluyendo comas entrecomilladas) y mantiene fibra n/d como null sin inventar 0', () => {
    const tempeh = getCatalogFoodByName('Tempeh');
    expect(tempeh).toBeDefined();
    expect(tempeh).toMatchObject({
      category: 'LEGUMBRES Y DERIVADOS',
      kcal100g: 192,
      proteinG: 20.3,
      carbsG: 7.6,
      fatG: 10.8,
      fiberG: null,
    });

    const tempehCand = catalogEntryToFoodCandidate(tempeh!);
    expect(tempehCand.per100g.fiberG).toBeNull();

    const scaledTempeh = scalePer100gMacros(tempehCand.per100g, 150);
    expect(scaledTempeh.caloriesKcal).toBe(288);
    expect(scaledTempeh.proteinG).toBe(30.5);
    expect(scaledTempeh.fiberG).toBeNull();

    const sanitizedTempeh = sanitizeFoodNutritionItem({
      id: tempehCand.id,
      name: tempehCand.name,
      grams: 150,
      source: 'alba_catalog',
      ...scaledTempeh,
    });
    expect(sanitizedTempeh.fiberG).toBeNull();
    expect(hasUnavailableFiber([sanitizedTempeh])).toBe(true);

    // Also verify n/d text literal in CSV parser becomes null (never 0)
    const parsedNd = parseNutritionCatalogCsv(
      'categoria,alimento,kcal_100g,proteina_g,carbohidratos_g,grasa_g,fibra_g\nLEGUMBRES Y DERIVADOS,Tempeh prueba,192,20.3,7.6,10.8,n/d'
    );
    expect(parsedNd[0]?.fiberG).toBeNull();

    // Quoted food with comma inside name + decimals
    const arepa = getCatalogFoodByName('Arepa de harina de maíz, asada (aprox.)');
    expect(arepa).toMatchObject({
      category: 'CEREALES, PANES Y DERIVADOS',
      kcal100g: 190,
      proteinG: 4,
      carbsG: 40,
      fatG: 1.5,
      fiberG: 2.5,
      isApproximate: true,
    });

    const vinagre = getCatalogFoodByName('Vinagre');
    expect(vinagre?.carbsG).toBe(0.04);
    expect(vinagre?.fiberG).toBe(0);

    // Combining Tempeh (null fiber) + Manzana (2.4g fiber) sums only available fiber cleanly
    const manzana = getCatalogFoodByName('Manzana')!;
    const totals = sumFoodItemMacros([
      tempehCand.per100g,
      catalogEntryToFoodCandidate(manzana).per100g,
    ]);
    expect(totals.caloriesKcal).toBe(244);
    expect(totals.fiberG).toBe(2.4);
  });

  it('evita duplicados al fusionar entradas previas útiles por clave normalizada', () => {
    const existing = [
      {
        ...getCatalogFoodByName('Manzana')!,
        id: 'custom_prev_manzana',
        kcal100g: 55,
      },
    ];
    const incoming = [
      getCatalogFoodByName('Manzana')!,
      getCatalogFoodByName('Banano / cambur')!,
    ];

    const merged = mergeFoodCatalogEntries(existing, incoming);
    expect(merged).toHaveLength(2);
    expect(merged[0].id).toBe('custom_prev_manzana');
    expect(merged[0].kcal100g).toBe(55);
    expect(merged[1].name).toBe('Banano / cambur');
  });

  it('indexa carnes por método de cocción y comidas rápidas (casera vs. calle) con escalado exacto por gramos y variantes hermanas', () => {
    expect(ALBA_FOOD_CATALOG_COOKING_NOTE.toLowerCase()).toContain('asar u hornear');
    expect(ALBA_FOOD_CATALOG_COOKING_NOTE.toLowerCase()).toContain('casera vs. calle');

    // Meats by cooking method: exact per-100g values & gram scaling
    const pechugaHorno = getCatalogFoodByName('Pollo, pechuga sin piel, al horno');
    const pechugaFrita = getCatalogFoodByName('Pollo, pechuga empanizada, frita');
    expect(pechugaHorno).toMatchObject({
      category: 'CARNES Y AVES',
      kcal100g: 167,
      proteinG: 30.8,
      carbsG: 0,
      fatG: 3.9,
      primaryCookingMethod: 'al_horno',
    });
    expect(pechugaFrita).toMatchObject({
      category: 'CARNES Y AVES',
      kcal100g: 286,
      proteinG: 23.4,
      carbsG: 14.8,
      fatG: 14.6,
      primaryCookingMethod: 'frito_empanizado',
    });

    // Exact scaling for 150 g
    const scaledHorno150 = scalePer100gMacros(
      catalogEntryToFoodCandidate(pechugaHorno!).per100g,
      150
    );
    expect(scaledHorno150).toMatchObject({
      caloriesKcal: 251,
      proteinG: 46.2,
      carbsG: 0,
      fatG: 5.9,
    });
    const scaledFrita150 = scalePer100gMacros(
      catalogEntryToFoodCandidate(pechugaFrita!).per100g,
      150
    );
    expect(scaledFrita150).toMatchObject({
      caloriesKcal: 429,
      proteinG: 35.1,
      carbsG: 22.2,
      fatG: 21.9,
    });

    // Search distinguishes cooking methods & regional synonyms (sancochada -> hervida, airfryer -> horno)
    expect(
      searchAlbaCatalogEntries('pechuga empanizada frita')[0]?.name
    ).toBe('Pollo, pechuga empanizada, frita');
    expect(
      searchAlbaCatalogEntries('pechuga sancochada')[0]?.name
    ).toBe('Pollo, pechuga sin piel, hervida / sancochada');
    expect(
      searchAlbaCatalogEntries('solomillo a la plancha')[0]?.name
    ).toBe('Res, solomillo / lomito magro, a la plancha / asado');
    expect(
      searchAlbaCatalogEntries('salmon al horno')[0]?.name
    ).toBe('Salmón, al horno / a la plancha');

    // Fast/street food: casera vs. calle distinction & scaling
    const burgerCasera = getCatalogFoodByName('Hamburguesa clásica de res (versión casera)');
    const burgerCalle = getCatalogFoodByName('Hamburguesa clásica de res (calle / fast food)');
    expect(burgerCasera).toMatchObject({
      category: 'COMIDAS RÁPIDAS Y CALLEJERAS',
      kcal100g: 218,
      proteinG: 15.8,
      preparationContext: 'casera',
    });
    expect(burgerCalle).toMatchObject({
      category: 'COMIDAS RÁPIDAS Y CALLEJERAS',
      kcal100g: 268,
      proteinG: 13.2,
      preparationContext: 'calle',
    });

    const scaledBurgerCalle200 = scalePer100gMacros(
      catalogEntryToFoodCandidate(burgerCalle!).per100g,
      200
    );
    expect(scaledBurgerCalle200).toMatchObject({
      caloriesKcal: 536,
      proteinG: 26.4,
      carbsG: 49,
      fatG: 25.6,
    });

    expect(
      searchAlbaCatalogEntries('hamburguesa clasica de res', { preparationContext: 'casera' })[0]?.name
    ).toBe('Hamburguesa clásica de res (versión casera)');
    expect(
      searchAlbaCatalogEntries('hamburguesa clasica de res', { preparationContext: 'calle' })[0]?.name
    ).toBe('Hamburguesa clásica de res (calle / fast food)');
    expect(
      searchAlbaCatalogEntries('arepa frita calle')[0]?.name
    ).toBe('Arepa frita rellena con queso y salsas (calle)');

    // Preparation variant switcher finds sibling cooking methods and casera/calle pairs
    const chickenVariants = findPreparationVariantsForFood(
      {
        id: pechugaHorno!.id,
        name: pechugaHorno!.name,
        variantGroup: pechugaHorno!.variantGroup,
        cookingMethod: pechugaHorno!.primaryCookingMethod,
      },
      6
    );
    expect(chickenVariants.some((v) => v.name === 'Pollo, pechuga empanizada, frita')).toBe(true);
    expect(chickenVariants.some((v) => v.name === 'Pollo, pechuga sin piel, a la plancha / asada')).toBe(true);

    const burgerVariants = findPreparationVariantsForFood(
      {
        id: burgerCasera!.id,
        name: burgerCasera!.name,
        variantGroup: burgerCasera!.variantGroup,
        preparationContext: burgerCasera!.preparationContext,
      },
      6
    );
    expect(
      burgerVariants.some((v) => v.name === 'Hamburguesa clásica de res (calle / fast food)')
    ).toBe(true);
  });

  it('expone avisos orientativos, porción pequeña (1-5 g) en especias y búsqueda bilingüe / por sinónimos / categoría', () => {
    expect(ALBA_FOOD_CATALOG_DISCLAIMER.toLowerCase()).toContain('orientativos');
    expect(ALBA_FOOD_CATALOG_SPICES_NOTE).toContain('1 a 5 g');

    const curcuma = getCatalogFoodByName('Cúrcuma');
    expect(curcuma).toMatchObject({
      category: 'ESPECIAS Y HIERBAS',
      smallPortionCategory: true,
      defaultServingGrams: 5,
    });
    expect(curcuma?.smallPortionNote).toContain('1 a 5 g');

    // Alias / regional Spanish search
    expect(searchAlbaCatalogEntries('cambur')[0]?.name).toBe('Banano / cambur');
    expect(searchAlbaCatalogEntries('palta')[0]?.name).toBe('Aguacate / palta');
    expect(searchAlbaCatalogEntries('caraotas')[0]?.name).toBe('Caraotas / frijol negro cocido');

    // Bilingual English search (used by Gemini searchQuery)
    expect(searchAlbaCatalogFoods('cooked chicken breast')[0]?.name.toLowerCase()).toContain('pechuga');
    expect(searchAlbaCatalogFoods('avocado')[0]?.name).toBe('Aguacate / palta');

    // Category filter returns exact slice
    const spices = searchAlbaCatalogEntries('', {
      category: 'ESPECIAS Y HIERBAS',
      limit: 100,
    });
    expect(spices).toHaveLength(32);
    expect(spices.every((s) => s.category === 'ESPECIAS Y HIERBAS')).toBe(true);

    const fastFoods = searchAlbaCatalogEntries('', {
      category: 'COMIDAS RÁPIDAS Y CALLEJERAS',
      limit: 100,
    });
    expect(fastFoods).toHaveLength(61);
    expect(fastFoods.every((f) => f.category === 'COMIDAS RÁPIDAS Y CALLEJERAS')).toBe(true);
  });
});
