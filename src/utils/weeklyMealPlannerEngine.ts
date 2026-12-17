import {
  ALBA_FOOD_CATALOG,
  catalogEntryToFoodCandidate,
  getCatalogFoodByName,
  searchAlbaCatalogEntries,
  type CatalogFoodEntry,
} from '../../shared/foodCatalog';
import {
  scalePer100gMacros,
  sumFoodItemMacros,
  type DailyNutritionTotals,
} from '../../shared/nutritionShared';
import type {
  AttendanceLog,
  FoodNutritionItem,
  MealSlotType,
  WorkoutRoutine,
} from '../types';
import type { NutritionPlan } from './nutritionPlanner';
import {
  adjustNutritionPlanForTrainingDay,
  classifyTrainingDayForNutrition,
  type TrainingNutritionDayType,
} from './trainingNutritionEngine';
import { formatLocalDateKey } from './weeklyNutritionEngine';

export type MealPlanAllergyKey =
  | 'huevo'
  | 'frutos_secos'
  | 'gluten'
  | 'soja'
  | 'pescado_mariscos';

export interface MealPlanPreferences {
  vegetarian: boolean;
  dairyFree: boolean;
  allergies: MealPlanAllergyKey[];
  customAllergies: string[];
}

export const DEFAULT_MEAL_PLAN_PREFERENCES: MealPlanPreferences = {
  vegetarian: false,
  dairyFree: false,
  allergies: [],
  customAllergies: [],
};

export const MEAL_PLAN_ALLERGY_LABELS: Record<MealPlanAllergyKey, string> = {
  huevo: 'Huevo',
  frutos_secos: 'Frutos secos',
  gluten: 'Gluten / trigo',
  soja: 'Soja',
  pescado_mariscos: 'Pescado y mariscos',
};

export const MEAL_PLAN_SLOT_LABELS: Record<MealSlotType, string> = {
  desayuno: 'Desayuno',
  almuerzo: 'Almuerzo',
  cena: 'Cena',
  snack: 'Snack',
};

export interface PlannedMealIngredient {
  foodId: string;
  foodName: string;
  catalogCategory: string;
  grams: number;
  caloriesKcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number | null;
  sodiumMg: number;
  sugarsG: number;
}

export interface PlannedMeal {
  id: string;
  templateId: string;
  slot: MealSlotType;
  title: string;
  ingredients: PlannedMealIngredient[];
  totals: DailyNutritionTotals;
}

export interface PlannedDayMenu {
  dayIndex: number;
  dateKey: string;
  weekdayLabel: string;
  weekdayShort: string;
  dayType: TrainingNutritionDayType;
  dayLabel: string;
  carbDeltaPct: number;
  targetPlan: NutritionPlan;
  meals: Record<MealSlotType, PlannedMeal>;
  dayTotals: DailyNutritionTotals;
}

export type ShoppingCategoryId =
  | 'proteinas'
  | 'huevos_lacteos'
  | 'frutas'
  | 'verduras_raices'
  | 'cereales_legumbres'
  | 'semillas_grasas'
  | 'despensa';

export interface ShoppingListItem {
  id: string;
  foodName: string;
  categoryId: ShoppingCategoryId;
  categoryLabel: string;
  totalGrams: number;
  quantityLabel: string;
  occurrences: number;
}

export interface ShoppingListCategoryGroup {
  categoryId: ShoppingCategoryId;
  categoryLabel: string;
  items: ShoppingListItem[];
}

export interface WeeklyShoppingList {
  groups: ShoppingListCategoryGroup[];
  totalItemsCount: number;
  totalGramsAll: number;
}

export interface WeeklyMealPlan {
  generatedAtIso: string;
  startDateKey: string;
  endDateKey: string;
  trainingAdjustedEnabled: boolean;
  preferences: MealPlanPreferences;
  days: PlannedDayMenu[];
  shoppingList: WeeklyShoppingList;
}

interface MealTemplateIngredientSpec {
  foodName: string;
  baseGrams: number;
  role: 'protein' | 'carb' | 'fat' | 'produce';
}

interface MealTemplateSpec {
  id: string;
  slot: MealSlotType;
  title: string;
  ingredients: MealTemplateIngredientSpec[];
}

const WEEKDAY_LONG_ES = [
  'Domingo',
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
] as const;

const WEEKDAY_SHORT_ES = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'] as const;

const SLOT_ORDER: readonly MealSlotType[] = ['desayuno', 'almuerzo', 'cena', 'snack'];

const SLOT_CALORIE_SHARE: Record<MealSlotType, number> = {
  desayuno: 0.25,
  almuerzo: 0.35,
  cena: 0.25,
  snack: 0.15,
};

const SHOPPING_CATEGORY_ORDER: readonly ShoppingCategoryId[] = [
  'proteinas',
  'huevos_lacteos',
  'frutas',
  'verduras_raices',
  'cereales_legumbres',
  'semillas_grasas',
  'despensa',
];

const SHOPPING_CATEGORY_LABELS: Record<ShoppingCategoryId, string> = {
  proteinas: 'Carnes, aves y pescados',
  huevos_lacteos: 'Huevos y lácteos',
  frutas: 'Frutas',
  verduras_raices: 'Verduras, raíces y plátanos',
  cereales_legumbres: 'Cereales, panes y legumbres',
  semillas_grasas: 'Frutos secos, semillas y aceites',
  despensa: 'Otros y despensa',
};

/**
 * Plantillas de comidas respaldadas 100% por registros del catálogo Alba.
 * Cada franja incluye opciones omnívoras, vegetarianas, sin lácteos y libres
 * de los alérgenos más frecuentes (huevo, frutos secos, gluten, soja, pescado).
 */
export const MEAL_PLAN_TEMPLATES: readonly MealTemplateSpec[] = [
  // ================= DESAYUNO =================
  {
    id: 'des_arepa_huevos_aguacate',
    slot: 'desayuno',
    title: 'Arepa asada con huevos y aguacate',
    ingredients: [
      { foodName: 'Arepa de harina de maíz, asada (aprox.)', baseGrams: 120, role: 'carb' },
      { foodName: 'Huevo entero cocido', baseGrams: 110, role: 'protein' },
      { foodName: 'Aguacate / palta', baseGrams: 60, role: 'fat' },
      { foodName: 'Tomate', baseGrams: 80, role: 'produce' },
    ],
  },
  {
    id: 'des_arepa_queso_cambur',
    slot: 'desayuno',
    title: 'Arepa con queso blanco y cambur',
    ingredients: [
      { foodName: 'Arepa con queso blanco (aprox.)', baseGrams: 150, role: 'carb' },
      { foodName: 'Queso blanco venezolano / duro (aprox.)', baseGrams: 40, role: 'protein' },
      { foodName: 'Banano / cambur', baseGrams: 120, role: 'produce' },
    ],
  },
  {
    id: 'des_avena_yogur_fresa',
    slot: 'desayuno',
    title: 'Avena con yogur griego, fresas y nuez',
    ingredients: [
      { foodName: 'Avena cocida', baseGrams: 220, role: 'carb' },
      { foodName: 'Yogur griego natural 0%', baseGrams: 180, role: 'protein' },
      { foodName: 'Fresa', baseGrams: 120, role: 'produce' },
      { foodName: 'Nuez', baseGrams: 20, role: 'fat' },
    ],
  },
  {
    id: 'des_pan_integral_claras',
    slot: 'desayuno',
    title: 'Tostadas integrales con claras, huevo y espinaca',
    ingredients: [
      { foodName: 'Pan integral', baseGrams: 70, role: 'carb' },
      { foodName: 'Clara de huevo', baseGrams: 150, role: 'protein' },
      { foodName: 'Huevo entero cocido', baseGrams: 55, role: 'protein' },
      { foodName: 'Espinaca', baseGrams: 60, role: 'produce' },
      { foodName: 'Aceite de oliva', baseGrams: 10, role: 'fat' },
    ],
  },
  {
    id: 'des_arepa_caraotas_aguacate',
    slot: 'desayuno',
    title: 'Arepa asada con caraotas negras y aguacate',
    ingredients: [
      { foodName: 'Arepa de harina de maíz, asada (aprox.)', baseGrams: 120, role: 'carb' },
      { foodName: 'Caraotas / frijol negro cocido', baseGrams: 150, role: 'protein' },
      { foodName: 'Aguacate / palta', baseGrams: 70, role: 'fat' },
      { foodName: 'Tomate', baseGrams: 80, role: 'produce' },
    ],
  },
  {
    id: 'des_avena_chia_cambur',
    slot: 'desayuno',
    title: 'Avena cremosa con semillas de chía, cambur y pepitas',
    ingredients: [
      { foodName: 'Avena cocida', baseGrams: 240, role: 'carb' },
      { foodName: 'Pepitas de calabaza', baseGrams: 35, role: 'protein' },
      { foodName: 'Semillas de chía', baseGrams: 15, role: 'fat' },
      { foodName: 'Banano / cambur', baseGrams: 120, role: 'produce' },
    ],
  },
  {
    id: 'des_cachapa_queso_mano',
    slot: 'desayuno',
    title: 'Cachapa casera con queso fresco',
    ingredients: [
      { foodName: 'Cachapa con queso fresco de mano (versión casera)', baseGrams: 220, role: 'carb' },
      { foodName: 'Huevo entero cocido', baseGrams: 55, role: 'protein' },
      { foodName: 'Naranja', baseGrams: 130, role: 'produce' },
    ],
  },

  // ================= ALMUERZO =================
  {
    id: 'alm_pollo_arroz_caraotas',
    slot: 'almuerzo',
    title: 'Pechuga de pollo con arroz blanco, caraotas y aguacate',
    ingredients: [
      { foodName: 'Pechuga de pollo sin piel', baseGrams: 170, role: 'protein' },
      { foodName: 'Arroz blanco cocido', baseGrams: 180, role: 'carb' },
      { foodName: 'Caraotas / frijol negro cocido', baseGrams: 120, role: 'carb' },
      { foodName: 'Aguacate / palta', baseGrams: 60, role: 'fat' },
      { foodName: 'Brócoli', baseGrams: 100, role: 'produce' },
    ],
  },
  {
    id: 'alm_carne_mechada_yuca',
    slot: 'almuerzo',
    title: 'Carne mechada en salsa criolla con yuca sancochada',
    ingredients: [
      { foodName: 'Res, carne mechada en salsa criolla / tomate', baseGrams: 180, role: 'protein' },
      { foodName: 'Yuca sancochada / hervida (aprox.)', baseGrams: 180, role: 'carb' },
      { foodName: 'Tomate', baseGrams: 100, role: 'produce' },
      { foodName: 'Espinaca', baseGrams: 70, role: 'produce' },
      { foodName: 'Aceite de oliva', baseGrams: 10, role: 'fat' },
    ],
  },
  {
    id: 'alm_salmon_platano_brocoli',
    slot: 'almuerzo',
    title: 'Salmón al horno con plátano maduro horneado y brócoli',
    ingredients: [
      { foodName: 'Salmón del Atlántico', baseGrams: 160, role: 'protein' },
      { foodName: 'Plátano maduro horneado / asado (aprox.)', baseGrams: 170, role: 'carb' },
      { foodName: 'Brócoli', baseGrams: 130, role: 'produce' },
      { foodName: 'Aceite de oliva', baseGrams: 8, role: 'fat' },
    ],
  },
  {
    id: 'alm_lentejas_arroz_brocoli',
    slot: 'almuerzo',
    title: 'Bowl de lentejas con arroz integral, brócoli y aguacate',
    ingredients: [
      { foodName: 'Lentejas cocidas', baseGrams: 220, role: 'protein' },
      { foodName: 'Arroz integral cocido', baseGrams: 170, role: 'carb' },
      { foodName: 'Brócoli', baseGrams: 120, role: 'produce' },
      { foodName: 'Aguacate / palta', baseGrams: 70, role: 'fat' },
    ],
  },
  {
    id: 'alm_garbanzos_quinua_tomate',
    slot: 'almuerzo',
    title: 'Garbanzos con quinua, espinaca y aceite de oliva',
    ingredients: [
      { foodName: 'Garbanzos cocidos', baseGrams: 210, role: 'protein' },
      { foodName: 'Quinua cocida', baseGrams: 160, role: 'carb' },
      { foodName: 'Espinaca', baseGrams: 90, role: 'produce' },
      { foodName: 'Tomate', baseGrams: 100, role: 'produce' },
      { foodName: 'Aceite de oliva', baseGrams: 12, role: 'fat' },
    ],
  },
  {
    id: 'alm_tofu_arroz_platano',
    slot: 'almuerzo',
    title: 'Tofu firme salteado con arroz blanco y plátano horneado',
    ingredients: [
      { foodName: 'Tofu firme', baseGrams: 190, role: 'protein' },
      { foodName: 'Arroz blanco cocido', baseGrams: 170, role: 'carb' },
      { foodName: 'Plátano maduro horneado / asado (aprox.)', baseGrams: 130, role: 'carb' },
      { foodName: 'Brócoli', baseGrams: 100, role: 'produce' },
      { foodName: 'Aceite de oliva', baseGrams: 10, role: 'fat' },
    ],
  },
  {
    id: 'alm_caraotas_yuca_semillas',
    slot: 'almuerzo',
    title: 'Caraotas negras con yuca sancochada, tomate y pepitas',
    ingredients: [
      { foodName: 'Caraotas / frijol negro cocido', baseGrams: 230, role: 'protein' },
      { foodName: 'Yuca sancochada / hervida (aprox.)', baseGrams: 180, role: 'carb' },
      { foodName: 'Tomate', baseGrams: 110, role: 'produce' },
      { foodName: 'Pepitas de calabaza', baseGrams: 25, role: 'fat' },
    ],
  },

  // ================= CENA =================
  {
    id: 'cen_pollo_batata_espinaca',
    slot: 'cena',
    title: 'Pechuga de pollo con batata asada y espinaca',
    ingredients: [
      { foodName: 'Pechuga de pollo sin piel', baseGrams: 150, role: 'protein' },
      { foodName: 'Batata / camote', baseGrams: 180, role: 'carb' },
      { foodName: 'Espinaca', baseGrams: 90, role: 'produce' },
      { foodName: 'Aceite de oliva', baseGrams: 10, role: 'fat' },
    ],
  },
  {
    id: 'cen_atun_arepa_aguacate',
    slot: 'cena',
    title: 'Atún al agua con arepa asada y aguacate',
    ingredients: [
      { foodName: 'Atún en lata al agua', baseGrams: 140, role: 'protein' },
      { foodName: 'Arepa de harina de maíz, asada (aprox.)', baseGrams: 110, role: 'carb' },
      { foodName: 'Aguacate / palta', baseGrams: 60, role: 'fat' },
      { foodName: 'Tomate', baseGrams: 90, role: 'produce' },
    ],
  },
  {
    id: 'cen_huevos_platano_queso',
    slot: 'cena',
    title: 'Huevos con plátano maduro horneado y queso fresco',
    ingredients: [
      { foodName: 'Huevo entero cocido', baseGrams: 110, role: 'protein' },
      { foodName: 'Queso blanco fresco / telita / guayanés (aprox.)', baseGrams: 50, role: 'protein' },
      { foodName: 'Plátano maduro horneado / asado (aprox.)', baseGrams: 140, role: 'carb' },
      { foodName: 'Espinaca', baseGrams: 70, role: 'produce' },
    ],
  },
  {
    id: 'cen_lentejas_batata_tomate',
    slot: 'cena',
    title: 'Lentejas guisadas con batata y ensalada de tomate',
    ingredients: [
      { foodName: 'Lentejas cocidas', baseGrams: 190, role: 'protein' },
      { foodName: 'Batata / camote', baseGrams: 160, role: 'carb' },
      { foodName: 'Tomate', baseGrams: 100, role: 'produce' },
      { foodName: 'Aceite de oliva', baseGrams: 10, role: 'fat' },
    ],
  },
  {
    id: 'cen_garbanzos_casabe_aguacate',
    slot: 'cena',
    title: 'Garbanzos tibios con casabe de yuca, aguacate y espinaca',
    ingredients: [
      { foodName: 'Garbanzos cocidos', baseGrams: 180, role: 'protein' },
      { foodName: 'Casabe de yuca (aprox.)', baseGrams: 50, role: 'carb' },
      { foodName: 'Aguacate / palta', baseGrams: 60, role: 'fat' },
      { foodName: 'Espinaca', baseGrams: 80, role: 'produce' },
    ],
  },
  {
    id: 'cen_tofu_quinua_brocoli',
    slot: 'cena',
    title: 'Tofu a la plancha con quinua cocida y brócoli',
    ingredients: [
      { foodName: 'Tofu firme', baseGrams: 160, role: 'protein' },
      { foodName: 'Quinua cocida', baseGrams: 140, role: 'carb' },
      { foodName: 'Brócoli', baseGrams: 120, role: 'produce' },
      { foodName: 'Aceite de oliva', baseGrams: 10, role: 'fat' },
    ],
  },

  // ================= SNACK =================
  {
    id: 'snk_yogur_cambur_nuez',
    slot: 'snack',
    title: 'Yogur griego con cambur y nuez',
    ingredients: [
      { foodName: 'Yogur griego natural 0%', baseGrams: 160, role: 'protein' },
      { foodName: 'Banano / cambur', baseGrams: 120, role: 'carb' },
      { foodName: 'Nuez', baseGrams: 15, role: 'fat' },
    ],
  },
  {
    id: 'snk_manzana_pepitas',
    slot: 'snack',
    title: 'Manzana con pepitas de calabaza',
    ingredients: [
      { foodName: 'Manzana', baseGrams: 150, role: 'carb' },
      { foodName: 'Pepitas de calabaza', baseGrams: 35, role: 'protein' },
    ],
  },
  {
    id: 'snk_cambur_girasol',
    slot: 'snack',
    title: 'Cambur con semillas de girasol',
    ingredients: [
      { foodName: 'Banano / cambur', baseGrams: 130, role: 'carb' },
      { foodName: 'Semillas de girasol', baseGrams: 30, role: 'fat' },
    ],
  },
  {
    id: 'snk_queso_fresas_casabe',
    slot: 'snack',
    title: 'Queso blanco fresco con fresas y casabe',
    ingredients: [
      { foodName: 'Queso blanco fresco / telita / guayanés (aprox.)', baseGrams: 60, role: 'protein' },
      { foodName: 'Fresa', baseGrams: 130, role: 'produce' },
      { foodName: 'Casabe de yuca (aprox.)', baseGrams: 30, role: 'carb' },
    ],
  },
  {
    id: 'snk_huevos_naranja',
    slot: 'snack',
    title: 'Huevos cocidos con naranja fresca',
    ingredients: [
      { foodName: 'Huevo entero cocido', baseGrams: 110, role: 'protein' },
      { foodName: 'Naranja', baseGrams: 150, role: 'carb' },
    ],
  },
  {
    id: 'snk_fresas_chia_leche_almendra',
    slot: 'snack',
    title: 'Fresas con semillas de chía y bebida de almendra',
    ingredients: [
      { foodName: 'Fresa', baseGrams: 150, role: 'produce' },
      { foodName: 'Semillas de chía', baseGrams: 25, role: 'fat' },
      { foodName: 'Leche de almendra sin azúcar', baseGrams: 200, role: 'carb' },
    ],
  },
];

function normalizeText(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function resolveCatalogEntry(foodName: string): CatalogFoodEntry {
  const exact = getCatalogFoodByName(foodName);
  if (exact) return exact;
  const searched = searchAlbaCatalogEntries(foodName, { limit: 1 })[0];
  if (searched) return searched;
  return ALBA_FOOD_CATALOG[0];
}

function isIngredientMeatOrFish(entry: CatalogFoodEntry): boolean {
  if (
    entry.category === 'CARNES Y AVES' ||
    entry.category === 'PESCADOS Y MARISCOS'
  ) {
    return true;
  }
  const n = normalizeText(entry.name);
  return /\b(pollo|res|carne|cerdo|pavo|cordero|cabra|chivo|salmon|atun|pescado|camaron|calamar|pulpo|sardina|jamon|tocineta)\b/.test(
    n
  );
}

function isIngredientDairy(entry: CatalogFoodEntry): boolean {
  const n = normalizeText(entry.name);
  if (n.includes('leche de almendra') || n.includes('leche de coco') || n.includes('leche de soja')) {
    return false;
  }
  return /\b(queso|leche|yogur|mantequilla|crema de leche|requeson|cottage|whey|suero)\b/.test(
    n
  );
}

function ingredientTriggersAllergy(
  entry: CatalogFoodEntry,
  allergy: MealPlanAllergyKey
): boolean {
  const n = normalizeText(entry.name);
  switch (allergy) {
    case 'huevo':
      return /\b(huevo|clara|yema)\b/.test(n);
    case 'frutos_secos':
      return /\b(almendra|nuez|nueces|mani|cacahuete|pistacho|avellana|maranon|anacardo|pecana|macadamia)\b/.test(
        n
      );
    case 'gluten':
      return /\b(pan blanco|pan integral|pan de centeno|trigo|pasta|espagueti|fideos|cebada|centeno|cuscus|bulgur|seitan)\b/.test(
        n
      );
    case 'soja':
      return /\b(soja|tofu|tempeh|edamame|miso)\b/.test(n);
    case 'pescado_mariscos':
      return (
        entry.category === 'PESCADOS Y MARISCOS' ||
        /\b(pescado|salmon|atun|sardina|bacalao|tilapia|camaron|langostino|calamar|pulpo|marisco)\b/.test(
          n
        )
      );
    default:
      return false;
  }
}

export function isTemplateCompatibleWithPreferences(
  template: MealTemplateSpec,
  preferences: MealPlanPreferences
): boolean {
  const customTerms = (preferences.customAllergies || [])
    .map((term) => normalizeText(term))
    .filter((t) => t.length >= 2);

  for (const ing of template.ingredients) {
    const entry = resolveCatalogEntry(ing.foodName);
    if (preferences.vegetarian && isIngredientMeatOrFish(entry)) {
      return false;
    }
    if (preferences.dairyFree && isIngredientDairy(entry)) {
      return false;
    }
    for (const allergy of preferences.allergies || []) {
      if (ingredientTriggersAllergy(entry, allergy)) {
        return false;
      }
    }
    if (customTerms.length > 0) {
      const hay = normalizeText(`${entry.name} ${entry.category}`);
      if (customTerms.some((term) => hay.includes(term))) {
        return false;
      }
    }
  }
  return true;
}

function roundToNearest5(grams: number): number {
  return Math.max(5, Math.round(grams / 5) * 5);
}

function instantiatePlannedMeal(
  template: MealTemplateSpec,
  dayPlan: NutritionPlan,
  dayIndex: number,
  carbDeltaPct: number
): PlannedMeal {
  const slotTargetCalories = Math.max(
    180,
    Math.round(dayPlan.targetCalories * SLOT_CALORIE_SHARE[template.slot])
  );

  // Compute unscaled baseline calories of template
  let rawKcal = 0;
  const resolved = template.ingredients.map((spec) => {
    const entry = resolveCatalogEntry(spec.foodName);
    const cand = catalogEntryToFoodCandidate(entry);
    const baseScaled = scalePer100gMacros(cand.per100g, spec.baseGrams);
    rawKcal += baseScaled.caloriesKcal;
    return { spec, entry, cand };
  });

  const baseScale = rawKcal > 0 ? Math.max(0.65, Math.min(1.65, slotTargetCalories / rawKcal)) : 1;
  // Slightly accentuate carb role on N1 high-carb training days and lighten on rest days
  const carbBias = 1 + Math.max(-0.15, Math.min(0.2, carbDeltaPct / 100)) * 0.45;

  const ingredients: PlannedMealIngredient[] = resolved.map(({ spec, entry, cand }) => {
    const roleMultiplier = spec.role === 'carb' ? baseScale * carbBias : baseScale;
    const grams = roundToNearest5(spec.baseGrams * roleMultiplier);
    const macros = scalePer100gMacros(cand.per100g, grams);
    return {
      foodId: entry.id,
      foodName: entry.name,
      catalogCategory: entry.category,
      grams,
      caloriesKcal: macros.caloriesKcal,
      proteinG: macros.proteinG,
      carbsG: macros.carbsG,
      fatG: macros.fatG,
      fiberG: macros.fiberG,
      sodiumMg: macros.sodiumMg,
      sugarsG: macros.sugarsG,
    };
  });

  const totals = sumFoodItemMacros(ingredients);

  return {
    id: `plan_d${dayIndex}_${template.slot}_${template.id}`,
    templateId: template.id,
    slot: template.slot,
    title: template.title,
    ingredients,
    totals,
  };
}

function mapCatalogCategoryToShoppingCategory(
  catalogCategory: string
): ShoppingCategoryId {
  switch (catalogCategory) {
    case 'CARNES Y AVES':
    case 'PESCADOS Y MARISCOS':
      return 'proteinas';
    case 'HUEVOS Y LÁCTEOS':
      return 'huevos_lacteos';
    case 'FRUTAS':
      return 'frutas';
    case 'VERDURAS, HORTALIZAS, TUBÉRCULOS Y RAÍCES':
      return 'verduras_raices';
    case 'CEREALES, PANES Y DERIVADOS':
    case 'LEGUMBRES Y DERIVADOS':
      return 'cereales_legumbres';
    case 'FRUTOS SECOS Y SEMILLAS':
    case 'GRASAS Y ACEITES':
      return 'semillas_grasas';
    default:
      return 'despensa';
  }
}

function formatShoppingQuantityLabel(foodName: string, totalGrams: number): string {
  const safeGrams = Math.max(1, Math.round(totalGrams));
  const baseText =
    safeGrams >= 1000
      ? `${(safeGrams / 1000).toFixed(2).replace(/\.?0+$/, '')} kg (${safeGrams} g)`
      : `${safeGrams} g`;

  const n = normalizeText(foodName);
  if (n.includes('huevo entero')) {
    const units = Math.max(1, Math.round(safeGrams / 55));
    return `${baseText} (~${units} ${units === 1 ? 'huevo' : 'huevos'})`;
  }
  if (n.includes('banano') || n.includes('cambur')) {
    const units = Math.max(1, Math.round(safeGrams / 120));
    return `${baseText} (~${units} ${units === 1 ? 'unidad' : 'unidades'})`;
  }
  if (n.includes('manzana') || n.includes('naranja')) {
    const units = Math.max(1, Math.round(safeGrams / 150));
    return `${baseText} (~${units} ${units === 1 ? 'unidad' : 'unidades'})`;
  }
  if (n.includes('aguacate')) {
    const units = Math.max(1, Math.round(safeGrams / 150));
    return `${baseText} (~${units} ${units === 1 ? 'aguacate' : 'aguacates'})`;
  }
  return baseText;
}

/**
 * Construye la lista de compras semanal agrupada por categoría y con cantidades sumadas
 * a través de los 7 días y todas las comidas planeadas.
 */
export function buildWeeklyShoppingList(
  days: readonly PlannedDayMenu[]
): WeeklyShoppingList {
  const aggregated = new Map<
    string,
    {
      foodId: string;
      foodName: string;
      categoryId: ShoppingCategoryId;
      totalGrams: number;
      occurrences: number;
    }
  >();

  for (const day of days) {
    for (const slot of SLOT_ORDER) {
      const meal = day.meals[slot];
      if (!meal) continue;
      for (const ing of meal.ingredients) {
        const key = normalizeText(ing.foodName);
        const existing = aggregated.get(key);
        if (existing) {
          existing.totalGrams += ing.grams;
          existing.occurrences += 1;
        } else {
          aggregated.set(key, {
            foodId: ing.foodId || key,
            foodName: ing.foodName,
            categoryId: mapCatalogCategoryToShoppingCategory(ing.catalogCategory),
            totalGrams: ing.grams,
            occurrences: 1,
          });
        }
      }
    }
  }

  const byCategory = new Map<ShoppingCategoryId, ShoppingListItem[]>();
  let totalGramsAll = 0;
  let totalItemsCount = 0;

  for (const entry of aggregated.values()) {
    const roundedGrams = Math.round(entry.totalGrams);
    totalGramsAll += roundedGrams;
    totalItemsCount += 1;
    const item: ShoppingListItem = {
      id: `shop_${entry.foodId}`,
      foodName: entry.foodName,
      categoryId: entry.categoryId,
      categoryLabel: SHOPPING_CATEGORY_LABELS[entry.categoryId],
      totalGrams: roundedGrams,
      quantityLabel: formatShoppingQuantityLabel(entry.foodName, roundedGrams),
      occurrences: entry.occurrences,
    };
    const list = byCategory.get(entry.categoryId) || [];
    list.push(item);
    byCategory.set(entry.categoryId, list);
  }

  const groups: ShoppingListCategoryGroup[] = [];
  for (const catId of SHOPPING_CATEGORY_ORDER) {
    const items = byCategory.get(catId);
    if (!items || items.length === 0) continue;
    items.sort((a, b) => b.totalGrams - a.totalGrams || a.foodName.localeCompare(b.foodName));
    groups.push({
      categoryId: catId,
      categoryLabel: SHOPPING_CATEGORY_LABELS[catId],
      items,
    });
  }

  return {
    groups,
    totalItemsCount,
    totalGramsAll,
  };
}

/**
 * Formatea la lista de compras semanal como texto plano listo para compartir o copiar.
 */
export function formatShoppingListAsText(
  shoppingList: WeeklyShoppingList,
  checkedIds: ReadonlySet<string> = new Set(),
  headerRange?: string
): string {
  const lines: string[] = [
    headerRange
      ? `Lista de compras Alba Fitness (${headerRange})`
      : 'Lista de compras semanal · Alba Fitness',
    '',
  ];

  for (const group of shoppingList.groups) {
    lines.push(`${group.categoryLabel}:`);
    for (const item of group.items) {
      const mark = checkedIds.has(item.id) ? '[x]' : '[ ]';
      lines.push(`${mark} ${item.foodName} — ${item.quantityLabel}`);
    }
    lines.push('');
  }

  lines.push('Cantidades orientativas calculadas a partir de tu menú semanal.');
  return lines.join('\n').trim();
}

export function getCompatibleTemplatesForSlot(
  slot: MealSlotType,
  preferences: MealPlanPreferences
): MealTemplateSpec[] {
  const matching = MEAL_PLAN_TEMPLATES.filter(
    (tpl) => tpl.slot === slot && isTemplateCompatibleWithPreferences(tpl, preferences)
  );
  if (matching.length > 0) return matching;

  // Ultimate safe fallback: return slot templates even if user entered an overly broad custom allergy
  return MEAL_PLAN_TEMPLATES.filter((tpl) => tpl.slot === slot);
}

/**
 * Genera un menú semanal de 7 días integrado con la clasificación de entrenamiento N1,
 * preferencias dietéticas (vegetariano, sin lácteos, alergias) y lista de compras sumada.
 */
export function generateWeeklyMealPlan(input: {
  basePlan: NutritionPlan;
  routines?: readonly WorkoutRoutine[];
  attendanceLogs?: readonly AttendanceLog[];
  trainingNutritionEnabled?: boolean;
  preferences?: Partial<MealPlanPreferences>;
  referenceDate?: Date;
  selectedTemplateOverrides?: Record<string, string>;
}): WeeklyMealPlan {
  const referenceDate = input.referenceDate ?? new Date();
  const trainingEnabled = input.trainingNutritionEnabled ?? true;
  const preferences: MealPlanPreferences = {
    vegetarian: Boolean(input.preferences?.vegetarian),
    dairyFree: Boolean(input.preferences?.dairyFree),
    allergies: Array.from(new Set(input.preferences?.allergies || [])),
    customAllergies: (input.preferences?.customAllergies || [])
      .map((s) => s.trim())
      .filter(Boolean),
  };

  const compatibleBySlot: Record<MealSlotType, MealTemplateSpec[]> = {
    desayuno: getCompatibleTemplatesForSlot('desayuno', preferences),
    almuerzo: getCompatibleTemplatesForSlot('almuerzo', preferences),
    cena: getCompatibleTemplatesForSlot('cena', preferences),
    snack: getCompatibleTemplatesForSlot('snack', preferences),
  };

  const days: PlannedDayMenu[] = [];

  for (let offset = 0; offset < 7; offset += 1) {
    const dt = new Date(
      referenceDate.getFullYear(),
      referenceDate.getMonth(),
      referenceDate.getDate() + offset,
      12,
      0,
      0
    );
    const dateKey = formatLocalDateKey(dt);
    const classification = classifyTrainingDayForNutrition({
      routines: [...(input.routines || [])],
      attendanceLogs: [...(input.attendanceLogs || [])],
      referenceDate: dt,
    });
    const adjustment = adjustNutritionPlanForTrainingDay(
      input.basePlan,
      classification,
      { enabled: trainingEnabled }
    );
    const activePlan = adjustment.adjustedPlan;

    const meals = {} as Record<MealSlotType, PlannedMeal>;
    for (const slot of SLOT_ORDER) {
      const pool = compatibleBySlot[slot];
      const overrideKey = `${offset}:${slot}`;
      const overrideTemplateId = input.selectedTemplateOverrides?.[overrideKey];
      const chosenTemplate =
        (overrideTemplateId
          ? pool.find((t) => t.id === overrideTemplateId)
          : undefined) || pool[offset % pool.length];
      meals[slot] = instantiatePlannedMeal(
        chosenTemplate,
        activePlan,
        offset,
        adjustment.enabled ? adjustment.carbDeltaPct : 0
      );
    }

    const dayTotals = sumFoodItemMacros(
      SLOT_ORDER.flatMap((slot) => meals[slot].ingredients)
    );

    days.push({
      dayIndex: offset,
      dateKey,
      weekdayLabel: WEEKDAY_LONG_ES[dt.getDay()],
      weekdayShort: WEEKDAY_SHORT_ES[dt.getDay()],
      dayType: classification.dayType,
      dayLabel: adjustment.enabled
        ? adjustment.dayLabel
        : 'Plan base diario',
      carbDeltaPct: adjustment.enabled ? adjustment.carbDeltaPct : 0,
      targetPlan: activePlan,
      meals,
      dayTotals,
    });
  }

  return {
    generatedAtIso: new Date().toISOString(),
    startDateKey: days[0].dateKey,
    endDateKey: days[days.length - 1].dateKey,
    trainingAdjustedEnabled: trainingEnabled,
    preferences,
    days,
    shoppingList: buildWeeklyShoppingList(days),
  };
}

/**
 * Devuelve las alternativas compatibles para cambiar una comida específica del menú.
 */
export function getAlternativeMealsForDaySlot(
  day: PlannedDayMenu,
  slot: MealSlotType,
  preferences: MealPlanPreferences
): PlannedMeal[] {
  const pool = getCompatibleTemplatesForSlot(slot, preferences);
  return pool.map((tpl) =>
    instantiatePlannedMeal(tpl, day.targetPlan, day.dayIndex, day.carbDeltaPct)
  );
}

/**
 * Cambia una comida puntual (día + franja) por otra alternativa compatible y
 * recalcula automáticamente los totales del día y la lista de compras semanal.
 */
export function swapPlannedMealInWeeklyPlan(
  weeklyPlan: WeeklyMealPlan,
  dayIndex: number,
  slot: MealSlotType,
  nextTemplateId?: string
): WeeklyMealPlan {
  const targetDay = weeklyPlan.days[dayIndex];
  if (!targetDay) return weeklyPlan;

  const pool = getCompatibleTemplatesForSlot(slot, weeklyPlan.preferences);
  if (pool.length === 0) return weeklyPlan;

  const currentId = targetDay.meals[slot].templateId;
  let chosen: MealTemplateSpec | undefined;

  if (nextTemplateId) {
    chosen = pool.find((tpl) => tpl.id === nextTemplateId);
  }
  if (!chosen) {
    const currentIdx = pool.findIndex((tpl) => tpl.id === currentId);
    chosen = pool[(currentIdx + 1) % pool.length];
  }

  const nextMeal = instantiatePlannedMeal(
    chosen,
    targetDay.targetPlan,
    targetDay.dayIndex,
    targetDay.carbDeltaPct
  );

  const nextDays = weeklyPlan.days.map((day, idx) => {
    if (idx !== dayIndex) return day;
    const nextMeals: Record<MealSlotType, PlannedMeal> = {
      ...day.meals,
      [slot]: nextMeal,
    };
    const nextDayTotals = sumFoodItemMacros(
      SLOT_ORDER.flatMap((s) => nextMeals[s].ingredients)
    );
    return {
      ...day,
      meals: nextMeals,
      dayTotals: nextDayTotals,
    };
  });

  return {
    ...weeklyPlan,
    days: nextDays,
    shoppingList: buildWeeklyShoppingList(nextDays),
  };
}

/**
 * Convierte una comida planeada en el payload exacto para registrarla con un toque
 * en Firestore mediante saveNutritionLogEntry (sin modificar reglas de seguridad).
 */
export function plannedMealToNutritionLogPayload(
  meal: PlannedMeal,
  userId: string,
  targetDateKey: string
): {
  userId: string;
  dateKey: string;
  mealSlot: MealSlotType;
  dishTitle: string;
  entryMethod: 'manual';
  items: FoodNutritionItem[];
  notes: string;
} {
  const items: FoodNutritionItem[] = meal.ingredients.map((ing, idx) => ({
    id: `planlog_${meal.templateId}_${idx}_${Date.now().toString(36)}`,
    name: ing.foodName,
    category: ing.catalogCategory,
    grams: ing.grams,
    source: 'alba_catalog',
    caloriesKcal: ing.caloriesKcal,
    proteinG: ing.proteinG,
    carbsG: ing.carbsG,
    fatG: ing.fatG,
    fiberG: ing.fiberG,
    sodiumMg: ing.sodiumMg,
    sugarsG: ing.sugarsG,
  }));

  return {
    userId,
    dateKey: targetDateKey,
    mealSlot: meal.slot,
    dishTitle: meal.title,
    entryMethod: 'manual',
    items,
    notes: 'Registrado desde el planificador semanal de Alba',
  };
}

// ---------- LocalStorage persistence helpers ----------

function getPrefsStorageKey(userId: string): string {
  return `alba_meal_plan_prefs_v1_${userId || 'local'}`;
}

function getCheckedShoppingStorageKey(userId: string): string {
  return `alba_shopping_checked_v1_${userId || 'local'}`;
}

export function readStoredMealPlanPreferences(userId: string): MealPlanPreferences {
  if (typeof window === 'undefined') return DEFAULT_MEAL_PLAN_PREFERENCES;
  try {
    const raw = window.localStorage.getItem(getPrefsStorageKey(userId));
    if (!raw) return DEFAULT_MEAL_PLAN_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<MealPlanPreferences>;
    return {
      vegetarian: Boolean(parsed.vegetarian),
      dairyFree: Boolean(parsed.dairyFree),
      allergies: Array.isArray(parsed.allergies) ? parsed.allergies : [],
      customAllergies: Array.isArray(parsed.customAllergies)
        ? parsed.customAllergies.filter((x): x is string => typeof x === 'string')
        : [],
    };
  } catch {
    return DEFAULT_MEAL_PLAN_PREFERENCES;
  }
}

export function saveStoredMealPlanPreferences(
  userId: string,
  prefs: MealPlanPreferences
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getPrefsStorageKey(userId), JSON.stringify(prefs));
  } catch {
    // Ignore storage errors gracefully
  }
}

export function readCheckedShoppingIds(userId: string): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(getCheckedShoppingStorageKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === 'string')
      : [];
  } catch {
    return [];
  }
}

export function saveCheckedShoppingIds(userId: string, ids: readonly string[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getCheckedShoppingStorageKey(userId), JSON.stringify(ids));
  } catch {
    // Ignore storage errors gracefully
  }
}
