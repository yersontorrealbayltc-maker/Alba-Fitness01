import {
  roundNutritionValue,
  type CookingMethod,
  type MicronutrientProfile,
  type PreparationContext,
} from './nutritionShared.js';
import type { VisualCalibrationReference } from './portionEstimationEngine.js';

export type ScannerGoalKind =
  | 'lose_fat'
  | 'maintain'
  | 'gain_muscle'
  | 'recomp'
  | 'strength'
  | 'endurance';

export type SportDisciplineFocus =
  | 'general'
  | 'fuerza'
  | 'hipertrofia'
  | 'calistenia'
  | 'resistencia';

export type MealTimingContext =
  | 'dia_general'
  | 'pre_entreno'
  | 'post_entreno'
  | 'descanso';

export interface FoodScannerSportContext {
  goal?: ScannerGoalKind | string;
  sportFocus?: SportDisciplineFocus;
  weightKg?: number | null;
  isTrainingDay?: boolean;
  trainingIntensity?: 'alta' | 'moderada' | 'descanso';
  trainingDayLabel?: string;
  mealTiming?: MealTimingContext;
}

export interface BrainEvaluatedItem {
  name: string;
  grams: number;
  caloriesKcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number | null;
  sodiumMg: number;
  sugarsG: number;
  source:
    | 'usda_fdc'
    | 'open_food_facts'
    | 'alba_catalog'
    | 'gemini_visual_estimate'
    | 'user_adjusted';
  cookingMethod?: CookingMethod | null;
  preparationContext?: PreparationContext | null;
  preparationAmbiguous?: boolean;
  confidence?: 'alta' | 'media' | 'baja';
  micronutrients?: MicronutrientProfile;
}

export interface BrainDailyTarget {
  targetCalories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
}

export interface BrainDailyConsumed {
  caloriesKcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
}

export type MealAlignmentStatus = 'optimo' | 'equilibrado' | 'ajustar';

export interface MealSportsGoalEvaluation {
  alignment: MealAlignmentStatus;
  alignmentLabel: string;
  goalKind: ScannerGoalKind;
  goalLabel: string;
  timing: MealTimingContext;
  timingLabel: string;
  headline: string;
  mealTotals: {
    caloriesKcal: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
    fiberG: number;
    hasPartialFiber: boolean;
    hasNoFiberData: boolean;
    sodiumMg: number;
    sugarsG: number;
    proteinDensityPer100Kcal: number;
    availableMicronutrientsCount: number;
  };
  dailyImpact: {
    hasPlan: boolean;
    caloriesPctOfDaily: number | null;
    proteinPctOfDaily: number | null;
    carbsPctOfDaily: number | null;
    fatPctOfDaily: number | null;
    remainingAfterMeal: {
      caloriesKcal: number;
      proteinG: number;
      carbsG: number;
      fatG: number;
    } | null;
    exceedsDailyCalories: boolean;
  };
  sportsSignals: {
    proteinPerMealStatus: 'optimo' | 'bajo' | 'alto';
    proteinTargetRangeG: [number, number];
    carbTimingNote: string;
    cookingContextNote: string | null;
  };
  recommendations: string[];
  transparency: {
    totalItems: number;
    verifiedDbCount: number;
    aiEstimateCount: number;
    userAdjustedCount: number;
    ambiguousItemsCount: number;
    honestyNote: string;
  };
}

export const FOOD_VISION_COMPLEX_MAX_ITEMS = 60;

export const SCANNER_GOAL_LABELS: Record<ScannerGoalKind, string> = {
  lose_fat: 'Déficit / definición',
  maintain: 'Mantenimiento',
  gain_muscle: 'Superávit / volumen',
  recomp: 'Recomposición corporal',
  strength: 'Fuerza y potencia',
  endurance: 'Resistencia deportiva',
};

export const MEAL_TIMING_LABELS: Record<MealTimingContext, string> = {
  dia_general: 'Comida general',
  pre_entreno: 'Pre-entreno',
  post_entreno: 'Post-entreno',
  descanso: 'Día de descanso',
};

export function normalizeScannerGoal(raw?: string | null): ScannerGoalKind {
  const val = (raw || '').trim().toLowerCase();
  if (val === 'fat_loss' || val === 'lose_fat' || val === 'deficit' || val === 'definicion') {
    return 'lose_fat';
  }
  if (val === 'muscle_gain' || val === 'gain_muscle' || val === 'volumen' || val === 'superavit') {
    return 'gain_muscle';
  }
  if (val === 'recomposition' || val === 'recomp' || val === 'recomposicion') {
    return 'recomp';
  }
  if (val === 'strength' || val === 'fuerza' || val === 'calistenia') {
    return 'strength';
  }
  if (val === 'endurance' || val === 'resistencia') {
    return 'endurance';
  }
  return 'maintain';
}

export function inferMealTimingContext(params: {
  mealSlot?: 'desayuno' | 'almuerzo' | 'cena' | 'snack';
  isTrainingDay?: boolean;
  trainingIntensity?: 'alta' | 'moderada' | 'descanso';
  explicitTiming?: MealTimingContext;
}): MealTimingContext {
  if (params.explicitTiming) return params.explicitTiming;
  if (params.trainingIntensity === 'descanso' || params.isTrainingDay === false) {
    return 'descanso';
  }
  if (params.mealSlot === 'snack' && params.isTrainingDay) {
    return 'post_entreno';
  }
  return 'dia_general';
}

function countAvailableMicronutrients(items: readonly BrainEvaluatedItem[]): number {
  const keys: ReadonlyArray<keyof MicronutrientProfile> = [
    'ironMg',
    'calciumMg',
    'potassiumMg',
    'vitaminDMcg',
    'vitaminCMg',
  ];
  let present = 0;
  for (const key of keys) {
    const hasAny = items.some((it) => {
      const val = it.micronutrients?.[key];
      return typeof val === 'number' && Number.isFinite(val);
    });
    if (hasAny) present += 1;
  }
  return present;
}

/**
 * CEREBRO — Razonamiento nutricional y deportivo acorde al objetivo y contexto del día.
 * Evalúa el plato frente a macros, presupuesto restante, momento deportivo, método de cocción
 * y transparencia de fuentes (sin presentar estimaciones visuales como laboratorio).
 */
export function evaluateMealAgainstGoalAndSport(params: {
  items: readonly BrainEvaluatedItem[];
  plan?: BrainDailyTarget | null;
  todayConsumed?: BrainDailyConsumed | null;
  sportContext?: FoodScannerSportContext | null;
}): MealSportsGoalEvaluation {
  const items = params.items;
  const ctx = params.sportContext || {};
  const goalKind = normalizeScannerGoal(ctx.goal);
  const goalLabel = SCANNER_GOAL_LABELS[goalKind];
  const timing = inferMealTimingContext({
    isTrainingDay: ctx.isTrainingDay,
    trainingIntensity: ctx.trainingIntensity,
    explicitTiming: ctx.mealTiming,
  });
  const timingLabel = MEAL_TIMING_LABELS[timing];

  let caloriesKcal = 0;
  let proteinG = 0;
  let carbsG = 0;
  let fatG = 0;
  let fiberG = 0;
  let fiberMissingCount = 0;
  let sodiumMg = 0;
  let sugarsG = 0;

  let verifiedDbCount = 0;
  let aiEstimateCount = 0;
  let userAdjustedCount = 0;
  let ambiguousItemsCount = 0;
  let friedOrStreetCount = 0;

  for (const it of items) {
    caloriesKcal += Math.max(0, Number(it.caloriesKcal) || 0);
    proteinG += Math.max(0, Number(it.proteinG) || 0);
    carbsG += Math.max(0, Number(it.carbsG) || 0);
    fatG += Math.max(0, Number(it.fatG) || 0);
    sodiumMg += Math.max(0, Number(it.sodiumMg) || 0);
    sugarsG += Math.max(0, Number(it.sugarsG) || 0);

    if (it.fiberG === null || it.fiberG === undefined) {
      fiberMissingCount += 1;
    } else {
      fiberG += Math.max(0, Number(it.fiberG) || 0);
    }

    if (
      it.source === 'usda_fdc' ||
      it.source === 'open_food_facts' ||
      it.source === 'alba_catalog'
    ) {
      verifiedDbCount += 1;
    } else if (it.source === 'gemini_visual_estimate') {
      aiEstimateCount += 1;
    } else {
      userAdjustedCount += 1;
    }

    if (it.preparationAmbiguous) {
      ambiguousItemsCount += 1;
    }
    if (it.cookingMethod === 'frito_empanizado' || it.preparationContext === 'calle') {
      friedOrStreetCount += 1;
    }
  }

  caloriesKcal = roundNutritionValue(caloriesKcal, 0);
  proteinG = roundNutritionValue(proteinG, 1);
  carbsG = roundNutritionValue(carbsG, 1);
  fatG = roundNutritionValue(fatG, 1);
  fiberG = roundNutritionValue(fiberG, 1);
  sodiumMg = roundNutritionValue(sodiumMg, 0);
  sugarsG = roundNutritionValue(sugarsG, 1);

  const proteinDensityPer100Kcal =
    caloriesKcal > 0 ? roundNutritionValue((proteinG / caloriesKcal) * 100, 1) : 0;
  const availableMicronutrientsCount = countAvailableMicronutrients(items);

  // Per-meal protein target calibrated to body weight (0.3–0.45 g/kg) or daily target / 4
  const weightKg = typeof ctx.weightKg === 'number' && ctx.weightKg >= 35 && ctx.weightKg <= 220
    ? ctx.weightKg
    : null;
  const minMealProtein = weightKg
    ? Math.max(20, Math.round(weightKg * 0.3))
    : params.plan
    ? Math.max(20, Math.round(params.plan.proteinG * 0.2))
    : 24;
  const maxMealProtein = weightKg
    ? Math.max(minMealProtein + 14, Math.round(weightKg * 0.5))
    : params.plan
    ? Math.max(minMealProtein + 14, Math.round(params.plan.proteinG * 0.35))
    : 45;

  const proteinPerMealStatus: 'optimo' | 'bajo' | 'alto' =
    proteinG < minMealProtein ? 'bajo' : proteinG > maxMealProtein * 1.35 ? 'alto' : 'optimo';

  const plan = params.plan || null;
  const consumed = params.todayConsumed || {
    caloriesKcal: 0,
    proteinG: 0,
    carbsG: 0,
    fatG: 0,
    fiberG: 0,
  };

  let dailyImpact: MealSportsGoalEvaluation['dailyImpact'] = {
    hasPlan: false,
    caloriesPctOfDaily: null,
    proteinPctOfDaily: null,
    carbsPctOfDaily: null,
    fatPctOfDaily: null,
    remainingAfterMeal: null,
    exceedsDailyCalories: false,
  };

  if (plan && plan.targetCalories > 0) {
    const remKcal = Math.round(plan.targetCalories - (consumed.caloriesKcal + caloriesKcal));
    const remProt = roundNutritionValue(plan.proteinG - (consumed.proteinG + proteinG), 1);
    const remCarbs = roundNutritionValue(plan.carbsG - (consumed.carbsG + carbsG), 1);
    const remFat = roundNutritionValue(plan.fatG - (consumed.fatG + fatG), 1);
    dailyImpact = {
      hasPlan: true,
      caloriesPctOfDaily: Math.round((caloriesKcal / plan.targetCalories) * 100),
      proteinPctOfDaily: Math.round((proteinG / Math.max(1, plan.proteinG)) * 100),
      carbsPctOfDaily: Math.round((carbsG / Math.max(1, plan.carbsG)) * 100),
      fatPctOfDaily: Math.round((fatG / Math.max(1, plan.fatG)) * 100),
      remainingAfterMeal: {
        caloriesKcal: remKcal,
        proteinG: remProt,
        carbsG: remCarbs,
        fatG: remFat,
      },
      exceedsDailyCalories: remKcal < -120,
    };
  }

  // Sports timing note & actionable recommendations
  const recommendations: string[] = [];
  let carbTimingNote = 'Aporte energético equilibrado para tu jornada.';
  let score = 0; // higher is better fit

  if (proteinPerMealStatus === 'optimo') {
    score += 2;
  } else if (proteinPerMealStatus === 'bajo') {
    score -= 1;
    recommendations.push(
      `Proteína moderada (${proteinG} g): sumar ~${Math.max(8, Math.round(minMealProtein - proteinG))} g de proteína magra ayuda a sostener síntesis muscular.`
    );
  } else {
    score += 1;
  }

  // Timing-specific sports nutrition reasoning
  if (timing === 'pre_entreno') {
    if (carbsG >= 25 && fatG <= 18) {
      score += 2;
      carbTimingNote = 'Buen combustible pre-entreno: carbohidratos disponibles con digestión ligera.';
    } else if (fatG > 22) {
      score -= 1;
      carbTimingNote = 'Grasa elevada para pre-entreno inmediato; deja 2–3 h antes de entrenar.';
      recommendations.push(
        `Comida rica en grasa (${fatG} g) para pre-entreno: si entrenas pronto, prioriza carbos fáciles y menor grasa.`
      );
    } else if (carbsG < 20) {
      carbTimingNote = 'Carbohidratos bajos para pre-entreno; añade fruta, avena o arroz si la sesión es exigente.';
      recommendations.push(
        'Para rendir mejor en tu sesión, suma 20–35 g de carbohidratos de fácil digestión antes de entrenar.'
      );
    }
  } else if (timing === 'post_entreno') {
    if (proteinG >= minMealProtein && carbsG >= 25) {
      score += 2;
      carbTimingNote = 'Excelente recuperación post-entreno: proteína y reposición de glucógeno cubiertas.';
    } else if (carbsG < 20 && (goalKind === 'gain_muscle' || goalKind === 'endurance' || goalKind === 'strength')) {
      carbTimingNote = 'Proteína presente, pero carbohidratos bajos para recargar glucógeno post-sesión.';
      recommendations.push(
        'Post-entreno: acompaña la proteína con una porción de carbohidratos complejos para acelerar la recuperación.'
      );
    } else {
      score += 1;
      carbTimingNote = 'Aporte sólido para recuperación post-entreno.';
    }
  } else if (timing === 'descanso') {
    if (proteinDensityPer100Kcal >= 6 || fiberG >= 6) {
      score += 1;
      carbTimingNote = 'Buen balance para día de descanso: saciedad y proteína protegida.';
    } else {
      carbTimingNote = 'Día de descanso: prioriza proteína y vegetales/fibra para mantener saciedad.';
    }
  } else {
    if (ctx.isTrainingDay && carbsG >= 30) {
      score += 1;
      carbTimingNote = 'Carbohidratos bien alineados con la demanda de tu día de entrenamiento.';
    }
  }

  // Goal-specific checks
  if (goalKind === 'lose_fat') {
    if (proteinDensityPer100Kcal >= 7) {
      score += 1;
    } else if (caloriesKcal >= 450 && proteinDensityPer100Kcal < 5) {
      score -= 1;
      recommendations.push(
        `Densidad proteica baja para déficit (${proteinDensityPer100Kcal} g/100 kcal): prioriza cortes magros o vegetales para mayor saciedad.`
      );
    }
    if (dailyImpact.exceedsDailyCalories && dailyImpact.remainingAfterMeal) {
      score -= 2;
      recommendations.push(
        `Esta comida supera tu objetivo calórico diario en ~${Math.abs(dailyImpact.remainingAfterMeal.caloriesKcal)} kcal; puedes ajustar gramos o elegir una preparación más ligera.`
      );
    }
  } else if (goalKind === 'gain_muscle') {
    if (caloriesKcal < 350 && timing !== 'pre_entreno') {
      recommendations.push(
        'Porción ligera para etapa de volumen: si te faltan calorías al cierre del día, añade carbohidratos o grasas saludables.'
      );
    } else {
      score += 1;
    }
  } else if (goalKind === 'recomp' || goalKind === 'strength') {
    if (proteinG >= minMealProtein) {
      score += 1;
    }
  } else if (goalKind === 'endurance') {
    if (carbsG >= 40) {
      score += 1;
    } else if (ctx.isTrainingDay) {
      recommendations.push(
        'En objetivo de resistencia y día activo, asegúrate de sostener carbohidratos suficientes en tus comidas principales.'
      );
    }
  }

  let cookingContextNote: string | null = null;
  if (friedOrStreetCount > 0) {
    cookingContextNote =
      friedOrStreetCount === 1
        ? 'Incluye 1 preparación frita o de calle: confirma si es casera, a la plancha o al horno para afinar calorías.'
        : `Incluye ${friedOrStreetCount} preparaciones fritas o de calle: revisa los chips de cocción o versión casera para mayor precisión.`;
  }

  if (ambiguousItemsCount > 0) {
    recommendations.push(
      ambiguousItemsCount === 1
        ? 'Hay 1 ingrediente con cocción o preparación dudosa: confírmalo con los chips de alternativa en un toque.'
        : `Hay ${ambiguousItemsCount} ingredientes con preparación dudosa: ajústalos con los chips rápidos antes de guardar.`
    );
  }

  if (sodiumMg >= 1100) {
    recommendations.push(
      `Sodio estimado elevado (${sodiumMg} mg): hidrátate bien y equilibra con alimentos frescos el resto del día.`
    );
  }

  const alignment: MealAlignmentStatus =
    score >= 3 && !dailyImpact.exceedsDailyCalories
      ? 'optimo'
      : score <= -1 || dailyImpact.exceedsDailyCalories
      ? 'ajustar'
      : 'equilibrado';

  const alignmentLabel =
    alignment === 'optimo'
      ? 'Muy alineado con tu objetivo'
      : alignment === 'equilibrado'
      ? 'Encaja con tu día'
      : 'Conviene ajustar porción o macros';

  const headline =
    alignment === 'optimo'
      ? `Plato sólido para ${goalLabel.toLowerCase()} (${timingLabel.toLowerCase()}): ${proteinG} g de proteína y ${caloriesKcal} kcal estimadas.`
      : alignment === 'equilibrado'
      ? `Aporte orientativo de ${caloriesKcal} kcal (${proteinG} g P · ${carbsG} g C · ${fatG} g G) compatible con ${goalLabel.toLowerCase()}.`
      : dailyImpact.exceedsDailyCalories
      ? `Este plato eleva tu balance del día por encima del objetivo (${caloriesKcal} kcal); ajusta gramos o preparación si quieres afinar.`
      : `Puedes mejorar el encaje para ${goalLabel.toLowerCase()} afinando proteína, porción o método de cocción.`;

  const honestyNote =
    aiEstimateCount > 0
      ? `${verifiedDbCount} de ${items.length} alimentos resueltos en catálogo/bases verificables y ${aiEstimateCount} por estimación visual IA. Valores orientativos editables, no medición clínica.`
      : `${verifiedDbCount + userAdjustedCount} de ${items.length} alimentos calculados desde catálogo/edición manual. Valores orientativos editables, no diagnóstico clínico.`;

  return {
    alignment,
    alignmentLabel,
    goalKind,
    goalLabel,
    timing,
    timingLabel,
    headline,
    mealTotals: {
      caloriesKcal,
      proteinG,
      carbsG,
      fatG,
      fiberG,
      hasPartialFiber: fiberMissingCount > 0 && fiberMissingCount < items.length,
      hasNoFiberData: items.length > 0 && fiberMissingCount === items.length,
      sodiumMg,
      sugarsG,
      proteinDensityPer100Kcal,
      availableMicronutrientsCount,
    },
    dailyImpact,
    sportsSignals: {
      proteinPerMealStatus,
      proteinTargetRangeG: [minMealProtein, maxMealProtein],
      carbTimingNote,
      cookingContextNote,
    },
    recommendations: recommendations.slice(0, 3),
    transparency: {
      totalItems: items.length,
      verifiedDbCount,
      aiEstimateCount,
      userAdjustedCount,
      ambiguousItemsCount,
      honestyNote,
    },
  };
}

function describeCalibrationForPrompt(
  calibration?: VisualCalibrationReference | null,
  hasSecondaryPhoto?: boolean
): string {
  const lines: string[] = [];
  if (calibration) {
    if (calibration.kind === 'plate') {
      if (typeof calibration.plateDiameterCm === 'number' && calibration.plateDiameterCm > 0) {
        lines.push(
          `REFERENCIA VISUAL — PLATO CALIBRADO: El usuario declaró un plato de ${calibration.plateDiameterCm} cm de diámetro (${calibration.platePreset || 'personalizado'}). Detecta los bordes del plato para escalar el área proyectada (estimatedAreaPct respecto al área total del plato) y estimar gramos/volumen con coherencia física.`
        );
      } else {
        lines.push(
          'REFERENCIA VISUAL — PLATO SIN DIÁMETRO CONFIRMADO: No asumas un diámetro universal de plato; estima un rango conservador y marca menor confianza si la escala es incierta.'
        );
      }
    } else if (calibration.kind === 'hand') {
      lines.push(
        `REFERENCIA VISUAL — MANO (SECUNDARIA, talla ${calibration.handPreset || calibration.handSize || 'mediana'}): Úsala solo como referencia orientativa de tamaño (no todas las manos miden igual); evita afirmar precisión exacta.`
      );
    } else if (calibration.kind === 'card' || calibration.kind === 'calibration_object') {
      const w = calibration.cardWidthCm ?? calibration.objectWidthCm;
      const h = calibration.cardHeightCm ?? calibration.objectHeightCm;
      const dims = w && h ? `${w}×${h} cm` : 'dimensiones aproximadas';
      const samePlane = Boolean(calibration.samePlaneConfirmed ?? calibration.objectSamePlane);
      const planeNote = samePlane
        ? 'confirmado en el mismo plano que la comida'
        : 'NO confirmado en el mismo plano (reduce confianza por posible error de perspectiva)';
      lines.push(
        `REFERENCIA VISUAL — OBJETO DE CALIBRACIÓN (${calibration.objectLabel || 'tarjeta'}, ${dims}, ${planeNote}): Usa sus bordes conocidos para calibrar dimensiones y porciones.`
      );
    } else {
      lines.push(
        'REFERENCIA VISUAL — SIN ESCALA FIABLE: No inventes una escala física exacta. Devuelve gramos orientativos conservadores, señala uncertaintyReason explicando que falta referencia de escala y reduce la confianza.'
      );
    }
  }

  if (hasSecondaryPhoto) {
    lines.push(
      'SEGUNDA FOTOGRAFÍA (LATERAL / 45°): Usa la segunda toma para estimar altura/profundidad real (estimatedHeightCm) de montículos, bowls, sopas, filetes o capas y mejorar el cálculo de volumen.'
    );
  }
  return lines.join('\n');
}

/**
 * CEREBRO — Compositor de prompts multimodales para Gemini Vision.
 * Combina fotografía (y segunda toma opcional) + referencia de calibración + contexto escrito + objetivo deportivo.
 */
export function buildFoodScannerBrainPrompt(params: {
  hintText?: string;
  sportContext?: FoodScannerSportContext | null;
  calibration?: VisualCalibrationReference | null;
  hasSecondaryPhoto?: boolean;
  simplifiedFallback?: boolean;
  defaultTargetMaxItems?: number;
}): string {
  const safeHint = (params.hintText || '').trim().slice(0, 180);
  const ctx = params.sportContext || {};
  const goalLabel = ctx.goal ? SCANNER_GOAL_LABELS[normalizeScannerGoal(ctx.goal)] : '';
  const timingLabel = ctx.mealTiming ? MEAL_TIMING_LABELS[ctx.mealTiming] : '';
  const dayDescriptor = ctx.trainingDayLabel
    ? ctx.trainingDayLabel
    : ctx.isTrainingDay === true
    ? 'Día de entrenamiento'
    : ctx.isTrainingDay === false
    ? 'Día de descanso'
    : '';

  const contextSummary = [goalLabel, timingLabel, dayDescriptor].filter(Boolean).join(' · ');
  const calibrationSummary = describeCalibrationForPrompt(
    params.calibration,
    params.hasSecondaryPhoto
  );

  if (params.simplifiedFallback) {
    return [
      'Lista los alimentos visibles en esta foto UNO POR UNO como ingredientes individuales separados (nunca agrupes todo el plato en un solo elemento genérico ni dupliques un mismo alimento).',
      'Incluye salsas, aceites, aderezos y acompañamientos visibles. Nunca inventes ingredientes ocultos; si es guiso, sopa, batido o plato mezclado marca isMixedDish: true y baja la confianza.',
      'Indica preparationState (crudo, cocido, hervido, al_vapor, asado, a_la_plancha, frito, horneado, salteado, seco, deshidratado, en_conserva, escurrido), cookingMethod y si parece casera o de calle.',
      `Devuelve JSON con dishTitle, notes e items (hasta ${FOOD_VISION_COMPLEX_MAX_ITEMS} ingredientes si el plato es complejo).`,
      'Para CADA ingrediente incluye SIEMPRE: name, searchQuery (2–4 palabras simples en español), estimatedGrams, volumeMl (si es líquido/salsa/grano/bowl), estimatedAreaPct, estimatedHeightCm, confidence ("alta", "media" o "baja"), preparationState, cookingMethod, preparationContext, preparationAmbiguous, isMixedDish, occluded, uncertaintyReason y estimación nutricional realista para esos gramos: caloriesKcal, proteinG, carbsG, fatG, fiberG, sodiumMg y sugarsG.',
      calibrationSummary,
      safeHint ? `Referencia del usuario: "${safeHint}".` : '',
      contextSummary ? `Objetivo/contexto deportivo: ${contextSummary}.` : '',
    ]
      .filter(Boolean)
      .join('\n');
  }

  const typicalCap = params.defaultTargetMaxItems ?? 12;
  return [
    'Eres el CEREBRO nutricional y de nutrición deportiva de Alba Food Scanner (estimación orientativa editable, nunca diagnóstico clínico ni medición de laboratorio).',
    `REGLA OBLIGATORIA DE DESGLOSE 1 A 1 SIN DUPLICADOS: Inspecciona toda la fotografía y separa CADA alimento visible UNO POR UNO como elementos distintos dentro de "items" (normalmente 2–${typicalCap} en platos cotidianos; hasta ${FOOD_VISION_COMPLEX_MAX_ITEMS} en platos complejos, bowls o mesas variadas). NUNCA dupliques el mismo ingrediente ni agrupes el plato completo en un ítem genérico.`,
    'INCLUYE SALSAS, ACEITES, ADEREZOS Y ACOMPAÑAMIENTOS VISIBLES: desglosa proteínas, carbohidratos, vegetales/frutas, aceites/mantequilla visibles, salsas, aderezos, toppings y bebidas por separado.',
    'HONESTIDAD ANTE INGREDIENTES OCULTOS Y PLATOS MEZCLADOS: NUNCA afirmes conocer ingredientes ocultos que no se ven (aceite oculto, azúcar disuelto, relleno interno no visible). En guisos, sopas, cremas, currys, batidos o platos mezclados marca isMixedDish: true, explica brevemente la limitación en uncertaintyReason y asigna confidence "baja" o "media". Si un alimento está parcialmente tapado u ocluido marca occluded: true.',
    'ESTADO DE PREPARACIÓN OBLIGATORIO: Clasifica cada alimento con preparationState exacto ("crudo", "cocido", "hervido", "al_vapor", "asado", "a_la_plancha", "frito", "horneado", "salteado", "seco", "deshidratado", "en_conserva", "escurrido") y cookingMethod compatible ("crudo", "al_vapor", "hervido", "al_horno", "plancha_asado", "en_salsa", "frito_empanizado"). Nunca mezcles estado crudo/seco con cocido.',
    'GEOMETRÍA Y VOLUMEN: Estima estimatedAreaPct (% aproximado del área del plato/encuadre que ocupa este alimento, 1–100), estimatedHeightCm (altura estimada en cm, 0.2–15) y volumeMl (cuando sea líquido, bebida, aceite, salsa, sopa, yogur, arroz, avena o bowl) usando densidad real del alimento y su preparación (nunca asumas 1 ml = 1 g).',
    'Para comidas rápidas o callejeras (hamburguesa, arepa, empanada, pizza, tacos, papas fritas, pollo frito, perro caliente, nuggets, tequeños, sushi, etc.) distingue preparationContext: "casera", "calle" o "desconocido".',
    'REGLA OBLIGATORIA DE VALOR NUTRICIONAL: Para CADA ingrediente en "items", devuelve SIEMPRE valores nutricionales orientativos realistas correspondientes a su "estimatedGrams": caloriesKcal, proteinG, carbsG, fatG, fiberG, sodiumMg y sugarsG (coherentes con caloriesKcal ≈ proteinG*4 + carbsG*4 + fatG*9; nunca dejes 0 kcal en alimentos con energía). El backend cruzará estos valores con el catálogo nutricional verificable.',
    'Por cada alimento devuelve: name, searchQuery (2–4 palabras limpias en español con estado de preparación), estimatedGrams, volumeMl, estimatedAreaPct, estimatedHeightCm, confidence ("alta", "media" o "baja"), preparationState, cookingMethod, preparationContext, preparationAmbiguous, isMixedDish, occluded, uncertaintyReason, caloriesKcal, proteinG, carbsG, fatG, fiberG, sodiumMg y sugarsG.',
    'No inventes marcas comerciales ilegibles ni presentes las cifras como análisis de laboratorio.',
    calibrationSummary,
    safeHint ? `Contexto escrito del usuario (respeta ingredientes, cocción, peso real o versión casera/calle si los indica): "${safeHint}".` : '',
    contextSummary
      ? `Contexto deportivo del usuario (${contextSummary}): inclúyelo en una nota breve y útil dentro de "notes" (1 frase, tono honesto y práctico).`
      : '',
  ]
    .filter(Boolean)
    .join('\n');
}

