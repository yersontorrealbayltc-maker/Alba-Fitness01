import type { FoodPreparationState } from '../../shared/portionEstimationEngine';

export type HouseholdUnitKey =
  | 'arepa'
  | 'cachapa'
  | 'cucharon'
  | 'taza'
  | 'punado'
  | 'cucharada'
  | 'cucharadita'
  | 'vaso'
  | 'unidad'
  | 'rebanada'
  | 'tajada'
  | 'plato';

export interface HouseholdPortionOption {
  id: string;
  unitKey: HouseholdUnitKey;
  label: string;
  shortLabel: string;
  grams: number;
  isApproximate: true;
}

function normalizeFoodText(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isAny(text: string, patterns: string[]): boolean {
  return patterns.some((p) => text.includes(p));
}

/**
 * Resuelve equivalencias en gramos (aprox.) para una unidad casera específica y un alimento dado,
 * diferenciando estado crudo/seco vs cocido cuando aplica (arroz, avena, pasta, legumbres).
 */
export function resolveHouseholdUnitGrams(
  unitKey: HouseholdUnitKey,
  foodName: string,
  category?: string,
  preparationState?: FoodPreparationState | null
): { grams: number; label: string; isApproximate: true } {
  const norm = normalizeFoodText(`${foodName} ${category || ''}`);
  const isRawOrDry =
    preparationState === 'crudo' ||
    preparationState === 'seco' ||
    preparationState === 'deshidratado';
  const isCookedState =
    preparationState === 'cocido' ||
    preparationState === 'hervido' ||
    preparationState === 'al_vapor';

  switch (unitKey) {
    case 'arepa': {
      const isFilledOrFried = isAny(norm, ['rellena', 'queso', 'reina', 'pepiada', 'frita', 'pollo', 'carne']);
      return {
        grams: isFilledOrFried ? 150 : 120,
        label: '1 arepa',
        isApproximate: true,
      };
    }
    case 'cachapa': {
      const isLoaded = isAny(norm, ['queso', 'cochino', 'mantequilla', 'mano']);
      return {
        grams: isLoaded ? 240 : 180,
        label: '1 cachapa',
        isApproximate: true,
      };
    }
    case 'cucharon': {
      if (isAny(norm, ['arroz', 'pasta', 'fideo', 'quinua', 'cuscus'])) {
        return { grams: 90, label: '1 cucharón', isApproximate: true };
      }
      if (isAny(norm, ['avena cocida', 'sopa', 'caldo', 'crema'])) {
        return { grams: 120, label: '1 cucharón', isApproximate: true };
      }
      if (isAny(norm, ['caraota', 'frijol', 'lenteja', 'garbanzo', 'guis', 'mechada', 'estofado'])) {
        return { grams: 100, label: '1 cucharón', isApproximate: true };
      }
      return { grams: 100, label: '1 cucharón', isApproximate: true };
    }
    case 'taza': {
      const foodOnly = normalizeFoodText(foodName);
      if (isAny(foodOnly, ['avena'])) {
        if (isRawOrDry || isAny(foodOnly, ['avena en hojuelas', 'avena seca', 'hojuelas', 'cruda'])) {
          return { grams: 80, label: '1 taza', isApproximate: true };
        }
        if (isCookedState || isAny(foodOnly, ['avena cocida', 'porridge'])) {
          return { grams: 230, label: '1 taza', isApproximate: true };
        }
      }
      if (isAny(foodOnly, ['granola', 'corn flakes'])) {
        return { grams: 80, label: '1 taza', isApproximate: true };
      }
      if (isAny(norm, ['leche', 'jugo', 'zumo', 'agua', 'cafe', 'te ', 'papelon', 'yogur', 'avena cocida'])) {
        return { grams: 240, label: '1 taza', isApproximate: true };
      }
      if (isAny(norm, ['caraota', 'frijol', 'lenteja', 'garbanzo', 'legumbre'])) {
        return { grams: isRawOrDry ? 190 : 170, label: '1 taza', isApproximate: true };
      }
      if (isAny(norm, ['pasta', 'fideo', 'espagueti', 'macarron'])) {
        return { grams: isRawOrDry ? 100 : 140, label: '1 taza', isApproximate: true };
      }
      if (isAny(norm, ['arroz', 'quinua'])) {
        return { grams: isRawOrDry ? 185 : 160, label: '1 taza', isApproximate: true };
      }
      if (isAny(norm, ['yuca', 'papa', 'batata'])) {
        return { grams: 160, label: '1 taza', isApproximate: true };
      }
      if (isAny(norm, ['espinaca', 'lechuga', 'ensalada', 'rucula', 'repollo'])) {
        return { grams: 50, label: '1 taza', isApproximate: true };
      }
      if (isAny(norm, ['fruta', 'fresa', 'uva', 'mango', 'pina', 'melon', 'sandia', 'lechosa', 'papaya'])) {
        return { grams: 150, label: '1 taza', isApproximate: true };
      }
      return { grams: 160, label: '1 taza', isApproximate: true };
    }
    case 'punado': {
      if (isAny(norm, ['espinaca', 'lechuga', 'ensalada', 'hoja'])) {
        return { grams: 40, label: '1 puñado', isApproximate: true };
      }
      return { grams: 30, label: '1 puñado', isApproximate: true };
    }
    case 'cucharada': {
      if (isAny(norm, ['aceite', 'manteca'])) {
        return { grams: 14, label: '1 cucharada', isApproximate: true };
      }
      if (isAny(norm, ['mantequilla', 'margarina'])) {
        return { grams: 12, label: '1 cucharada', isApproximate: true };
      }
      if (isAny(norm, ['avena', 'chia', 'linaza', 'semilla', 'cacao', 'especia', 'canela'])) {
        return { grams: 10, label: '1 cucharada', isApproximate: true };
      }
      if (isAny(norm, ['miel', 'azucar', 'salsa', 'mayonesa', 'ketchup', 'guasacaca', 'mostaza', 'queso'])) {
        return { grams: 15, label: '1 cucharada', isApproximate: true };
      }
      return { grams: 15, label: '1 cucharada', isApproximate: true };
    }
    case 'cucharadita': {
      return { grams: 5, label: '1 cucharadita', isApproximate: true };
    }
    case 'vaso': {
      return { grams: 250, label: '1 vaso', isApproximate: true };
    }
    case 'rebanada': {
      if (isAny(norm, ['queso'])) return { grams: 30, label: '1 porción / rebanada', isApproximate: true };
      if (isAny(norm, ['casabe'])) return { grams: 35, label: '1 torta / trozo', isApproximate: true };
      return { grams: 30, label: '1 rebanada', isApproximate: true };
    }
    case 'tajada': {
      return { grams: 30, label: '1 tajada', isApproximate: true };
    }
    case 'plato': {
      if (isAny(norm, ['pabellon'])) return { grams: 420, label: '1 plato', isApproximate: true };
      return { grams: 300, label: '1 plato', isApproximate: true };
    }
    case 'unidad':
    default: {
      if (isAny(norm, ['arepa'])) return resolveHouseholdUnitGrams('arepa', foodName, category);
      if (isAny(norm, ['cachapa'])) return resolveHouseholdUnitGrams('cachapa', foodName, category);
      if (isAny(norm, ['empanada'])) return { grams: 130, label: '1 empanada', isApproximate: true };
      if (isAny(norm, ['tequeno'])) return { grams: 30, label: '1 tequeño', isApproximate: true };
      if (isAny(norm, ['huevo'])) return { grams: 55, label: '1 huevo', isApproximate: true };
      if (isAny(norm, ['banano', 'cambur'])) return { grams: 120, label: '1 cambur', isApproximate: true };
      if (isAny(norm, ['platano'])) return { grams: 150, label: '1 plátano', isApproximate: true };
      if (isAny(norm, ['aguacate', 'palta'])) return { grams: 150, label: '1 aguacate', isApproximate: true };
      if (isAny(norm, ['manzana', 'naranja', 'pera', 'durazno'])) {
        return { grams: 150, label: '1 unidad', isApproximate: true };
      }
      if (isAny(norm, ['yuca'])) return { grams: 120, label: '1 trozo', isApproximate: true };
      if (isAny(norm, ['queso'])) return { grams: 30, label: '1 porción', isApproximate: true };
      if (isAny(norm, ['jugo', 'leche', 'papelon', 'refresco', 'cafe', 'te '])) {
        return { grams: 250, label: '1 vaso', isApproximate: true };
      }
      if (isAny(norm, ['pabellon'])) return { grams: 420, label: '1 plato', isApproximate: true };
      if (isAny(norm, ['pan', 'tostada', 'tortilla'])) return { grams: 30, label: '1 unidad', isApproximate: true };
      return { grams: 100, label: '1 porción', isApproximate: true };
    }
  }
}

/**
 * Devuelve las 4–5 porciones caseras más útiles para un alimento en la vista de edición rápida.
 * Siempre incluye unidades familiares (1 arepa, 1 cucharón, 1 taza, 1 puñado, 1 cucharada, etc.).
 */
export function getHouseholdPortionsForFood(
  foodName: string,
  category?: string,
  preparationState?: FoodPreparationState | null
): HouseholdPortionOption[] {
  const norm = normalizeFoodText(`${foodName} ${category || ''}`);

  if (isAny(norm, ['arepa'])) {
    const one = resolveHouseholdUnitGrams('arepa', foodName, category, preparationState).grams;
    return [
      { id: 'half-arepa', unitKey: 'arepa', label: `½ arepa (${Math.round(one / 2)} g aprox.)`, shortLabel: '½ arepa', grams: Math.round(one / 2), isApproximate: true },
      { id: 'one-arepa', unitKey: 'arepa', label: `1 arepa (${one} g aprox.)`, shortLabel: '1 arepa', grams: one, isApproximate: true },
      { id: 'two-arepas', unitKey: 'arepa', label: `2 arepas (${one * 2} g aprox.)`, shortLabel: '2 arepas', grams: one * 2, isApproximate: true },
    ];
  }

  if (isAny(norm, ['cachapa'])) {
    const one = resolveHouseholdUnitGrams('cachapa', foodName, category, preparationState).grams;
    return [
      { id: 'half-cachapa', unitKey: 'cachapa', label: `½ cachapa (${Math.round(one / 2)} g aprox.)`, shortLabel: '½ cachapa', grams: Math.round(one / 2), isApproximate: true },
      { id: 'one-cachapa', unitKey: 'cachapa', label: `1 cachapa (${one} g aprox.)`, shortLabel: '1 cachapa', grams: one, isApproximate: true },
    ];
  }

  if (isAny(norm, ['pabellon'])) {
    return [
      { id: 'half-plato', unitKey: 'plato', label: '½ plato (210 g aprox.)', shortLabel: '½ plato', grams: 210, isApproximate: true },
      { id: 'one-plato', unitKey: 'plato', label: '1 plato (420 g aprox.)', shortLabel: '1 plato', grams: 420, isApproximate: true },
      { id: 'one-cucharon', unitKey: 'cucharon', label: '1 cucharón (100 g aprox.)', shortLabel: '1 cucharón', grams: 100, isApproximate: true },
    ];
  }

  if (isAny(norm, ['aceite', 'mantequilla', 'margarina', 'salsa', 'mayonesa', 'ketchup', 'guasacaca', 'miel', 'mostaza', 'especia', 'hierba'])) {
    const cda = resolveHouseholdUnitGrams('cucharada', foodName, category, preparationState).grams;
    return [
      { id: 'one-cdta', unitKey: 'cucharadita', label: '1 cdta (5 g aprox.)', shortLabel: '1 cdta', grams: 5, isApproximate: true },
      { id: 'one-cda', unitKey: 'cucharada', label: `1 cucharada (${cda} g aprox.)`, shortLabel: '1 cucharada', grams: cda, isApproximate: true },
      { id: 'two-cdas', unitKey: 'cucharada', label: `2 cucharadas (${cda * 2} g aprox.)`, shortLabel: '2 cucharadas', grams: cda * 2, isApproximate: true },
    ];
  }

  if (isAny(norm, ['jugo', 'leche', 'papelon', 'bebida', 'agua de coco', 'refresco', 'cafe', 'te '])) {
    return [
      { id: 'half-vaso', unitKey: 'vaso', label: '½ vaso (125 g aprox.)', shortLabel: '½ vaso', grams: 125, isApproximate: true },
      { id: 'one-taza', unitKey: 'taza', label: '1 taza (240 g aprox.)', shortLabel: '1 taza', grams: 240, isApproximate: true },
      { id: 'one-vaso', unitKey: 'vaso', label: '1 vaso (250 g aprox.)', shortLabel: '1 vaso', grams: 250, isApproximate: true },
    ];
  }

  if (isAny(norm, ['queso'])) {
    return [
      { id: 'one-cda-queso', unitKey: 'cucharada', label: '1 cucharada (15 g aprox.)', shortLabel: '1 cucharada', grams: 15, isApproximate: true },
      { id: 'one-reb-queso', unitKey: 'rebanada', label: '1 porción (30 g aprox.)', shortLabel: '1 porción', grams: 30, isApproximate: true },
      { id: 'two-reb-queso', unitKey: 'rebanada', label: '2 porciones (60 g aprox.)', shortLabel: '2 porciones', grams: 60, isApproximate: true },
    ];
  }

  if (isAny(norm, ['caraota', 'frijol', 'lenteja', 'garbanzo', 'arroz', 'pasta', 'quinua', 'avena'])) {
    const cucharon = resolveHouseholdUnitGrams('cucharon', foodName, category, preparationState).grams;
    const taza = resolveHouseholdUnitGrams('taza', foodName, category, preparationState).grams;
    const cda = resolveHouseholdUnitGrams('cucharada', foodName, category, preparationState).grams;
    return [
      { id: 'one-cucharon', unitKey: 'cucharon', label: `1 cucharón (${cucharon} g aprox.)`, shortLabel: '1 cucharón', grams: cucharon, isApproximate: true },
      { id: 'half-taza', unitKey: 'taza', label: `½ taza (${Math.round(taza / 2)} g aprox.)`, shortLabel: '½ taza', grams: Math.round(taza / 2), isApproximate: true },
      { id: 'one-taza', unitKey: 'taza', label: `1 taza (${taza} g aprox.)`, shortLabel: '1 taza', grams: taza, isApproximate: true },
      { id: 'one-cda', unitKey: 'cucharada', label: `1 cucharada (${cda} g aprox.)`, shortLabel: '1 cucharada', grams: cda, isApproximate: true },
    ];
  }

  if (isAny(norm, ['almendra', 'nuez', 'mani', 'cacahuete', 'pistacho', 'avellana', 'semilla', 'frutos secos', 'chia', 'linaza'])) {
    return [
      { id: 'one-cda', unitKey: 'cucharada', label: '1 cucharada (12 g aprox.)', shortLabel: '1 cucharada', grams: 12, isApproximate: true },
      { id: 'one-punado', unitKey: 'punado', label: '1 puñado (30 g aprox.)', shortLabel: '1 puñado', grams: 30, isApproximate: true },
      { id: 'two-punados', unitKey: 'punado', label: '2 puñados (60 g aprox.)', shortLabel: '2 puñados', grams: 60, isApproximate: true },
    ];
  }

  if (isAny(norm, ['tajada', 'platano'])) {
    return [
      { id: 'half-platano', unitKey: 'unidad', label: '½ plátano (75 g aprox.)', shortLabel: '½ plátano', grams: 75, isApproximate: true },
      { id: 'three-tajadas', unitKey: 'tajada', label: '3 tajadas (90 g aprox.)', shortLabel: '3 tajadas', grams: 90, isApproximate: true },
      { id: 'one-platano', unitKey: 'unidad', label: '1 plátano (150 g aprox.)', shortLabel: '1 plátano', grams: 150, isApproximate: true },
    ];
  }

  if (isAny(norm, ['yuca'])) {
    return [
      { id: 'one-trozo-yuca', unitKey: 'unidad', label: '1 trozo (120 g aprox.)', shortLabel: '1 trozo', grams: 120, isApproximate: true },
      { id: 'one-taza-yuca', unitKey: 'taza', label: '1 taza (160 g aprox.)', shortLabel: '1 taza', grams: 160, isApproximate: true },
    ];
  }

  if (isAny(norm, ['huevo'])) {
    return [
      { id: 'one-huevo', unitKey: 'unidad', label: '1 huevo (55 g aprox.)', shortLabel: '1 huevo', grams: 55, isApproximate: true },
      { id: 'two-huevos', unitKey: 'unidad', label: '2 huevos (110 g aprox.)', shortLabel: '2 huevos', grams: 110, isApproximate: true },
      { id: 'three-huevos', unitKey: 'unidad', label: '3 huevos (165 g aprox.)', shortLabel: '3 huevos', grams: 165, isApproximate: true },
    ];
  }

  if (isAny(norm, ['empanada'])) {
    return [
      { id: 'one-empanada', unitKey: 'unidad', label: '1 empanada (130 g aprox.)', shortLabel: '1 empanada', grams: 130, isApproximate: true },
      { id: 'two-empanadas', unitKey: 'unidad', label: '2 empanadas (260 g aprox.)', shortLabel: '2 empanadas', grams: 260, isApproximate: true },
    ];
  }

  if (isAny(norm, ['tequeno'])) {
    return [
      { id: 'one-tequeno', unitKey: 'unidad', label: '1 tequeño (30 g aprox.)', shortLabel: '1 tequeño', grams: 30, isApproximate: true },
      { id: 'three-tequenos', unitKey: 'unidad', label: '3 tequeños (90 g aprox.)', shortLabel: '3 tequeños', grams: 90, isApproximate: true },
      { id: 'five-tequenos', unitKey: 'unidad', label: '5 tequeños (150 g aprox.)', shortLabel: '5 tequeños', grams: 150, isApproximate: true },
    ];
  }

  // Generic useful household units for any food
  const cucharon = resolveHouseholdUnitGrams('cucharon', foodName, category, preparationState).grams;
  const taza = resolveHouseholdUnitGrams('taza', foodName, category, preparationState).grams;
  const punado = resolveHouseholdUnitGrams('punado', foodName, category, preparationState).grams;
  const cda = resolveHouseholdUnitGrams('cucharada', foodName, category, preparationState).grams;
  return [
    { id: 'one-cucharon', unitKey: 'cucharon', label: `1 cucharón (${cucharon} g aprox.)`, shortLabel: '1 cucharón', grams: cucharon, isApproximate: true },
    { id: 'one-taza', unitKey: 'taza', label: `1 taza (${taza} g aprox.)`, shortLabel: '1 taza', grams: taza, isApproximate: true },
    { id: 'one-punado', unitKey: 'punado', label: `1 puñado (${punado} g aprox.)`, shortLabel: '1 puñado', grams: punado, isApproximate: true },
    { id: 'one-cda', unitKey: 'cucharada', label: `1 cucharada (${cda} g aprox.)`, shortLabel: '1 cucharada', grams: cda, isApproximate: true },
  ];
}
