import { BiologicalSex, FitnessGoal, WeightLog } from '../types';
import {
  type DailyNutritionTotals,
  type Per100gNutrition,
  scalePer100gMacros,
  sumFoodItemMacros,
} from '../../shared/nutritionShared';

export type DietStyle = 'omnivora' | 'saciedad' | 'vegetariana';

export interface NutritionCalculationInput {
  weightKg: number;
  age: number;
  goal: FitnessGoal;
  weeklyTargetDays: number;
  heightCm?: number;
  sex?: BiologicalSex;
}

export interface NutritionPlan {
  bmr: number;
  tdee: number;
  targetCalories: number;
  calorieAdjustment: number;
  goalStrategyTitle: string;
  goalStrategyNote: string;
  proteinG: number;
  carbsG: number;
  fatG: number;
  proteinPct: number;
  carbsPct: number;
  fatPct: number;
  proteinPerKg: number;
  fiberG: number;
  sodiumMaxMg: number;
  addedSugarMaxG: number;
  waterLiters: number;
  activityLabel: string;
  usedFallbackHeight: boolean;
  usedNeutralSex: boolean;
}

export interface AdaptiveNutritionCalibration {
  hasEnoughData: boolean;
  weeklyRateKg: number | null;
  suggestedDeltaKcal: number;
  adjustedTargetCalories: number;
  status: 'insufficient_data' | 'on_track' | 'adjust_down' | 'adjust_up';
  statusLabel: string;
  rationale: string;
}

export interface HydrationProgressSummary {
  loggedMl: number;
  targetMl: number;
  pct: number;
  remainingMl: number;
}

export interface DietMealItem {
  slot: string;
  timing: string;
  title: string;
  portions: string;
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
}

export interface DietProposal {
  style: DietStyle;
  title: string;
  subtitle: string;
  swapTip: string;
  meals: DietMealItem[];
}

function getActivityFactor(weeklyTargetDays: number): { factor: number; label: string } {
  if (weeklyTargetDays <= 2) {
    return { factor: 1.375, label: 'Actividad ligera (1–2 días/sem)' };
  }
  if (weeklyTargetDays <= 4) {
    return { factor: 1.55, label: 'Actividad moderada (3–4 días/sem)' };
  }
  if (weeklyTargetDays <= 6) {
    return { factor: 1.725, label: 'Entrenamiento intenso (5–6 días/sem)' };
  }
  return { factor: 1.82, label: 'Atleta diario (7 días/sem)' };
}

export function calculateNutritionPlan(
  input: NutritionCalculationInput
): NutritionPlan {
  const safeWeight = Math.min(350, Math.max(20, input.weightKg));
  const safeAge = Math.min(100, Math.max(13, Math.round(input.age)));
  const usedFallbackHeight = !input.heightCm || input.heightCm < 100;
  const effectiveHeightCm = usedFallbackHeight ? 170 : input.heightCm!;
  const usedNeutralSex = !input.sex;

  // Mifflin-St Jeor equation
  const sexOffset =
    input.sex === 'male' ? 5 : input.sex === 'female' ? -161 : -78;
  const bmr = Math.round(
    10 * safeWeight + 6.25 * effectiveHeightCm - 5 * safeAge + sexOffset
  );

  const { factor, label: activityLabel } = getActivityFactor(input.weeklyTargetDays);
  const tdee = Math.round(bmr * factor);

  let calorieAdjustment = 0;
  let proteinPerKg = 1.8;
  let fatRatio = 0.27;
  let goalStrategyTitle = '';
  let goalStrategyNote = '';

  switch (input.goal) {
    case 'fat_loss':
      calorieAdjustment = -400;
      proteinPerKg = 2.1;
      fatRatio = 0.28;
      goalStrategyTitle = 'Déficit moderado y preservación muscular';
      goalStrategyNote =
        'Prioriza proteína alta (~2.1 g/kg) y volumen vegetal para sostener fuerza y saciedad mientras reduces grasa corporal.';
      break;
    case 'hypertrophy':
      calorieAdjustment = 275;
      proteinPerKg = 1.9;
      fatRatio = 0.25;
      goalStrategyTitle = 'Superávit limpio para síntesis muscular';
      goalStrategyNote =
        'Superávit controlado (+275 kcal) con carbohidratos suficientes para maximizar el rendimiento en series de 8–15 reps.';
      break;
    case 'strength':
      calorieAdjustment = 200;
      proteinPerKg = 1.8;
      fatRatio = 0.27;
      goalStrategyTitle = 'Soporte neural y recuperación de fuerza';
      goalStrategyNote =
        'Aporte energético ligeramente positivo para recuperar el SNC entre cargas pesadas y progresar semana a semana.';
      break;
    case 'endurance':
    default:
      calorieAdjustment = 100;
      proteinPerKg = 1.6;
      fatRatio = 0.25;
      goalStrategyTitle = 'Recarga de glucógeno y resistencia sostenida';
      goalStrategyNote =
        'Mayor proporción de carbohidratos complejos para sostener sesiones prolongadas o circuitos metabólicos.';
      break;
  }

  const safeMinCalories = Math.max(1250, Math.round(bmr * 1.08));
  const rawTarget = tdee + calorieAdjustment;
  const targetCalories = Math.max(safeMinCalories, Math.round(rawTarget / 10) * 10);

  const proteinG = Math.round(safeWeight * proteinPerKg);
  const proteinKcal = proteinG * 4;

  const minFatG = Math.round(safeWeight * 0.65);
  const targetFatG = Math.round((targetCalories * fatRatio) / 9);
  const fatG = Math.max(minFatG, targetFatG);
  const fatKcal = fatG * 9;

  const remainingForCarbs = Math.max(400, targetCalories - proteinKcal - fatKcal);
  const carbsG = Math.round(remainingForCarbs / 4);
  const carbsKcal = carbsG * 4;

  const actualTotalKcal = proteinKcal + fatKcal + carbsKcal;
  const proteinPct = Math.round((proteinKcal / actualTotalKcal) * 100);
  const fatPct = Math.round((fatKcal / actualTotalKcal) * 100);
  const carbsPct = Math.max(0, 100 - proteinPct - fatPct);

  const fiberG = Math.round((targetCalories / 1000) * 14);
  const sodiumMaxMg = 2300;
  const addedSugarMaxG = Math.round((targetCalories * 0.1) / 4);
  const waterLiters = Number(((safeWeight * 35) / 1000).toFixed(1));

  return {
    bmr,
    tdee,
    targetCalories,
    calorieAdjustment: targetCalories - tdee,
    goalStrategyTitle,
    goalStrategyNote,
    proteinG,
    carbsG,
    fatG,
    proteinPct,
    carbsPct,
    fatPct,
    proteinPerKg,
    fiberG,
    sodiumMaxMg,
    addedSugarMaxG,
    waterLiters,
    activityLabel,
    usedFallbackHeight,
    usedNeutralSex,
  };
}

export function calibrateNutritionTargetsFromWeightTrend(
  plan: NutritionPlan,
  weights: WeightLog[],
  goal: FitnessGoal
): AdaptiveNutritionCalibration {
  const sorted = [...weights]
    .filter((w) => Number.isFinite(w.weightKg) && w.weightKg > 0 && w.dateKey)
    .sort((a, b) => a.dateKey.localeCompare(b.dateKey));

  const safeMinCalories = Math.max(1250, Math.round(plan.bmr * 1.08));

  if (sorted.length < 2) {
    return {
      hasEnoughData: false,
      weeklyRateKg: null,
      suggestedDeltaKcal: 0,
      adjustedTargetCalories: plan.targetCalories,
      status: 'insufficient_data',
      statusLabel: 'Calibración pendiente',
      rationale:
        'Registra al menos 2 pesajes separados por 7 días para calibrar calorías según tu tendencia real.',
    };
  }

  // Use last 28 days window if at least 7 days apart inside it, else full span
  const latest = sorted[sorted.length - 1];
  const latestMs = Date.parse(`${latest.dateKey}T12:00:00Z`);
  const minWindowMs = latestMs - 28 * 86_400_000;
  const recentWindow = sorted.filter((w) => Date.parse(`${w.dateKey}T12:00:00Z`) >= minWindowMs);
  const baseline =
    recentWindow.length >= 2 &&
    (latestMs - Date.parse(`${recentWindow[0].dateKey}T12:00:00Z`)) / 86_400_000 >= 7
      ? recentWindow[0]
      : sorted[0];

  const spanDays = (latestMs - Date.parse(`${baseline.dateKey}T12:00:00Z`)) / 86_400_000;
  if (!Number.isFinite(spanDays) || spanDays < 7) {
    return {
      hasEnoughData: false,
      weeklyRateKg: null,
      suggestedDeltaKcal: 0,
      adjustedTargetCalories: plan.targetCalories,
      status: 'insufficient_data',
      statusLabel: 'Ventana corta (< 7 días)',
      rationale:
        'Necesitamos al menos 7 días entre pesajes para evitar ajustar calorías por retención hídrica diaria.',
    };
  }

  const weeklyRateKg = Number((((latest.weightKg - baseline.weightKg) / spanDays) * 7).toFixed(2));

  let suggestedDeltaKcal = 0;
  let status: AdaptiveNutritionCalibration['status'] = 'on_track';
  let statusLabel = 'Tendencia alineada con tu objetivo';
  let rationale = `Ritmo real: ${weeklyRateKg > 0 ? '+' : ''}${weeklyRateKg} kg/sem. Mantén el objetivo actual de ${plan.targetCalories} kcal.`;

  if (goal === 'fat_loss') {
    if (weeklyRateKg > 0.15) {
      suggestedDeltaKcal = -150;
      status = 'adjust_down';
      statusLabel = 'Ajuste sugerido: -150 kcal/día';
      rationale = `Tu peso subió +${weeklyRateKg} kg/sem en los últimos ${Math.round(spanDays)} días; reducir ~150 kcal recupera déficit sostenible.`;
    } else if (weeklyRateKg < -1.0) {
      suggestedDeltaKcal = 150;
      status = 'adjust_up';
      statusLabel = 'Pérdida muy rápida: +150 kcal/día';
      rationale = `Bajas a ${weeklyRateKg} kg/sem; subir ~150 kcal protege masa muscular y recuperación.`;
    }
  } else if (goal === 'hypertrophy' || goal === 'strength') {
    if (weeklyRateKg < -0.15) {
      suggestedDeltaKcal = 150;
      status = 'adjust_up';
      statusLabel = 'Ajuste sugerido: +150 kcal/día';
      rationale = `Tendencia de ${weeklyRateKg} kg/sem; añadir ~150 kcal en carbohidratos apoya progresión y recuperación.`;
    } else if (weeklyRateKg > 0.65) {
      suggestedDeltaKcal = -120;
      status = 'adjust_down';
      statusLabel = 'Moderación sugerida: -120 kcal/día';
      rationale = `Subida rápida (+${weeklyRateKg} kg/sem); moderar ~120 kcal evita ganancia grasa innecesaria.`;
    }
  } else {
    // endurance / performance maintenance
    if (weeklyRateKg < -0.45) {
      suggestedDeltaKcal = 150;
      status = 'adjust_up';
      statusLabel = 'Reposición energética: +150 kcal/día';
      rationale = `Pérdida de ${weeklyRateKg} kg/sem puede mermar glucógeno; suma ~150 kcal alrededor del entreno.`;
    }
  }

  const adjustedTargetCalories = Math.max(
    safeMinCalories,
    Math.round((plan.targetCalories + suggestedDeltaKcal) / 10) * 10
  );

  return {
    hasEnoughData: true,
    weeklyRateKg,
    suggestedDeltaKcal: adjustedTargetCalories - plan.targetCalories,
    adjustedTargetCalories,
    status,
    statusLabel,
    rationale,
  };
}

export function computeHydrationProgress(
  loggedMl: number,
  targetLiters: number
): HydrationProgressSummary {
  const safeLogged = Math.max(0, Math.round(loggedMl || 0));
  const targetMl = Math.max(1000, Math.round((targetLiters || 2.2) * 1000));
  const pct = Math.min(100, Math.round((safeLogged / targetMl) * 100));
  return {
    loggedMl: safeLogged,
    targetMl,
    pct,
    remainingMl: Math.max(0, targetMl - safeLogged),
  };
}

function scaleGrams(baseGrams: number, factor: number, step = 5): number {
  const scaled = Math.max(step, Math.round((baseGrams * factor) / step) * step);
  return scaled;
}

function buildMealSplit(
  plan: NutritionPlan,
  shares: [number, number, number, number]
): Array<{ kcal: number; p: number; c: number; f: number }> {
  return shares.map((ratio) => {
    const p = Math.round(plan.proteinG * ratio);
    const c = Math.round(plan.carbsG * ratio);
    const f = Math.round(plan.fatG * ratio);
    return {
      kcal: p * 4 + c * 4 + f * 9,
      p,
      c,
      f,
    };
  });
}

export function buildDietProposals(
  plan: NutritionPlan,
  goal: FitnessGoal
): Record<DietStyle, DietProposal> {
  const calScale = plan.targetCalories / 2200;
  const proScale = plan.proteinG / 140;
  const carbScale = plan.carbsG / 230;
  const fatScale = plan.fatG / 65;

  const splitStd = buildMealSplit(plan, [0.24, 0.34, 0.16, 0.26]);
  const splitSatiety = buildMealSplit(plan, [0.27, 0.33, 0.14, 0.26]);
  const splitVeg = buildMealSplit(plan, [0.24, 0.33, 0.17, 0.26]);

  const carbSourceMain =
    goal === 'fat_loss'
      ? `${scaleGrams(160, carbScale, 10)} g de papa cocida o arroz integral`
      : `${scaleGrams(220, carbScale, 10)} g de arroz blanco o pasta integral cocida`;

  const carbBreakfast =
    goal === 'fat_loss'
      ? `${scaleGrams(45, carbScale)} g de avena en hojuelas + 120 g de frutos rojos`
      : `${scaleGrams(70, carbScale)} g de avena en hojuelas + 1 banano mediano`;

  const omnivora: DietProposal = {
    style: 'omnivora',
    title: 'Propuesta 1 · Omnívora Fitness Equilibrada',
    subtitle: 'Distribución clásica en 4 tiempos pensada para sostener energía antes y después del gimnasio.',
    swapTip:
      'Intercambios rápidos: pechuga de pollo <-> lomo magro de res o filete de pescado blanco; arroz <-> papa, camote o quinoa cocida.',
    meals: [
      {
        slot: 'Comida 1',
        timing: 'Desayuno',
        title: 'Huevos revueltos con avena y fruta',
        portions: `${Math.max(2, Math.round(3 * proScale))} claras + 2 huevos enteros, ${carbBreakfast}, 1 cdita (${scaleGrams(8, fatScale, 2)} g) de mantequilla de maní.`,
        kcal: splitStd[0].kcal,
        proteinG: splitStd[0].p,
        carbsG: splitStd[0].c,
        fatG: splitStd[0].f,
      },
      {
        slot: 'Comida 2',
        timing: 'Almuerzo principal',
        title: 'Pollo a la plancha con carbohidrato complejo',
        portions: `${scaleGrams(160, proScale, 10)} g de pechuga de pollo (peso en crudo), ${carbSourceMain}, 200 g de vegetales salteados, ${scaleGrams(10, fatScale, 2)} ml de aceite de oliva.`,
        kcal: splitStd[1].kcal,
        proteinG: splitStd[1].p,
        carbsG: splitStd[1].c,
        fatG: splitStd[1].f,
      },
      {
        slot: 'Comida 3',
        timing: 'Pre / Post Entreno',
        title: 'Yogur griego proteico con fruta o pan integral',
        portions: `${scaleGrams(180, proScale, 10)} g de yogur griego natural alto en proteína (o 1 scoop whey), ${Math.max(1, Math.round(2 * carbScale))} rebanadas de pan integral o 1 manzana, ${scaleGrams(12, fatScale, 2)} g de almendras.`,
        kcal: splitStd[2].kcal,
        proteinG: splitStd[2].p,
        carbsG: splitStd[2].c,
        fatG: splitStd[2].f,
      },
      {
        slot: 'Comida 4',
        timing: 'Cena recuperadora',
        title: 'Salmón o carne magra con vegetales y camote',
        portions: `${scaleGrams(145, proScale, 10)} g de salmón o carne magra, ${scaleGrams(150, carbScale, 10)} g de camote o arroz cocido, ensalada verde abundante con limón.`,
        kcal: splitStd[3].kcal,
        proteinG: splitStd[3].p,
        carbsG: splitStd[3].c,
        fatG: splitStd[3].f,
      },
    ],
  };

  const saciedad: DietProposal = {
    style: 'saciedad',
    title: 'Propuesta 2 · Alta Saciedad y Control Glucémico',
    subtitle: 'Mayor volumen de fibra, proteínas magras y grasas saludables para evitar ansiedad entre comidas.',
    swapTip:
      'Ideal si buscas recomposición corporal o pérdida de grasa sin pasar hambre; añade 1 taza extra de hojas verdes en almuerzo y cena.',
    meals: [
      {
        slot: 'Comida 1',
        timing: 'Desayuno saciante',
        title: 'Omelette de espinaca con tostadas integrales y aguacate',
        portions: `${Math.max(2, Math.round(2 * proScale))} huevos + ${scaleGrams(120, proScale, 10)} ml de claras, espinaca y tomate, ${Math.max(1, Math.round(2 * carbScale))} tostadas integrales, ${scaleGrams(45, fatScale)} g de aguacate.`,
        kcal: splitSatiety[0].kcal,
        proteinG: splitSatiety[0].p,
        carbsG: splitSatiety[0].c,
        fatG: splitSatiety[0].f,
      },
      {
        slot: 'Comida 2',
        timing: 'Almuerzo',
        title: 'Bowl de pavo o atún con legumbres y vegetales',
        portions: `${scaleGrams(165, proScale, 10)} g de pavo o atún al natural, ${scaleGrams(140, carbScale, 10)} g de lentejas o garbanzos cocidos, pepino, pimentón y ${scaleGrams(10, fatScale, 2)} ml de aceite de oliva.`,
        kcal: splitSatiety[1].kcal,
        proteinG: splitSatiety[1].p,
        carbsG: splitSatiety[1].c,
        fatG: splitSatiety[1].f,
      },
      {
        slot: 'Comida 3',
        timing: 'Merienda',
        title: 'Requesón / queso fresco batido con chía y fresas',
        portions: `${scaleGrams(190, proScale, 10)} g de queso fresco batido 0% o requesón, 150 g de fresas, 10 g de semillas de chía o nueces.`,
        kcal: splitSatiety[2].kcal,
        proteinG: splitSatiety[2].p,
        carbsG: splitSatiety[2].c,
        fatG: splitSatiety[2].f,
      },
      {
        slot: 'Comida 4',
        timing: 'Cena ligera',
        title: 'Merluza o pechuga con brócoli y papa al horno',
        portions: `${scaleGrams(170, proScale, 10)} g de merluza, tilapia o pollo, ${scaleGrams(190, carbScale, 10)} g de papa horneada (muy saciante), 250 g de brócoli y coliflor con ${scaleGrams(8, fatScale, 2)} ml de aceite de oliva.`,
        kcal: splitSatiety[3].kcal,
        proteinG: splitSatiety[3].p,
        carbsG: splitSatiety[3].c,
        fatG: splitSatiety[3].f,
      },
    ],
  };

  const vegetariana: DietProposal = {
    style: 'vegetariana',
    title: 'Propuesta 3 · Vegetariana Alta en Proteína',
    subtitle: 'Combinación de proteínas completas vegetales, huevos/lácteos y legumbres adaptada a tus calorías.',
    swapTip:
      'Si prefieres 100% vegetal sin huevos ni lácteos, reemplaza huevos/yogur por bebida de soya enriquecida + proteína aislada de arveja/soya y tofu extra.',
    meals: [
      {
        slot: 'Comida 1',
        timing: 'Desayuno',
        title: 'Porridge proteico con semillas y yogur',
        portions: `${scaleGrams(55, carbScale)} g de avena cocida, ${scaleGrams(160, proScale, 10)} g de yogur griego o proteína vegetal en polvo, 1 manzana picada, ${scaleGrams(15, fatScale, 2)} g de nueces.`,
        kcal: splitVeg[0].kcal,
        proteinG: splitVeg[0].p,
        carbsG: splitVeg[0].c,
        fatG: splitVeg[0].f,
      },
      {
        slot: 'Comida 2',
        timing: 'Almuerzo',
        title: 'Tofu firme o tempeh salteado con quinoa y edamame',
        portions: `${scaleGrams(180, proScale, 10)} g de tofu firme o tempeh marinado, ${scaleGrams(160, carbScale, 10)} g de quinoa cocida, ${scaleGrams(70, calScale)} g de edamame, verduras y ${scaleGrams(10, fatScale, 2)} ml de aceite de sésamo/oliva.`,
        kcal: splitVeg[1].kcal,
        proteinG: splitVeg[1].p,
        carbsG: splitVeg[1].c,
        fatG: splitVeg[1].f,
      },
      {
        slot: 'Comida 3',
        timing: 'Pre / Post Entreno',
        title: 'Batido de proteína con plátano y crema de maní',
        portions: `1 a ${Math.max(1, Math.round(1.3 * proScale))} medida(s) de proteína vegetal o whey con 250 ml de leche o bebida de soya, 1 banano, ${scaleGrams(12, fatScale, 2)} g de crema de maní.`,
        kcal: splitVeg[2].kcal,
        proteinG: splitVeg[2].p,
        carbsG: splitVeg[2].c,
        fatG: splitVeg[2].f,
      },
      {
        slot: 'Comida 4',
        timing: 'Cena',
        title: 'Revuelto de claras y huevo o seitán con garbanzos y vegetales',
        portions: `${scaleGrams(150, proScale, 10)} g de seitán o mezcla de huevos/claras, ${scaleGrams(130, carbScale, 10)} g de garbanzos cocidos, pimientos asados y ${scaleGrams(40, fatScale)} g de aguacate.`,
        kcal: splitVeg[3].kcal,
        proteinG: splitVeg[3].p,
        carbsG: splitVeg[3].c,
        fatG: splitVeg[3].f,
      },
    ],
  };

  return {
    omnivora,
    saciedad,
    vegetariana,
  };
}

export type NutritionBreakdown = Per100gNutrition;

export function scaleNutritionByGrams(
  per100g: NutritionBreakdown,
  grams: number
): NutritionBreakdown {
  return scalePer100gMacros(per100g, grams);
}

export function computeDailyNutritionTotals(
  entries: Array<{
    totalCalories: number;
    totalProteinG: number;
    totalCarbsG: number;
    totalFatG: number;
    totalFiberG?: number;
    totalSodiumMg?: number;
    totalSugarsG?: number;
  }>
): DailyNutritionTotals {
  return sumFoodItemMacros(
    entries.map((e) => ({
      caloriesKcal: e.totalCalories,
      proteinG: e.totalProteinG,
      carbsG: e.totalCarbsG,
      fatG: e.totalFatG,
      fiberG: e.totalFiberG || 0,
      sodiumMg: e.totalSodiumMg || 0,
      sugarsG: e.totalSugarsG || 0,
    }))
  );
}

