export type FitnessGoalKey = 'hypertrophy' | 'strength' | 'fat_loss' | 'endurance';

export interface NutritionAnalyzerInput {
  weightKg: number;
  goal: FitnessGoalKey;
  targetCalories: number;
  actualCalories: number;
  proteinGrams: number;
  carbsGrams: number;
  fatGrams: number;
  fiberGrams?: number;
  waterLiters?: number;
}

export interface NutritionAnalysisReport {
  score: number;
  status: 'optimo' | 'ajustar' | 'atencion';
  proteinPerKg: number;
  recommendedProteinRangeG: [number, number];
  estimatedMacroCalories: number;
  caloriePlausibilityDiffPct: number;
  isMacroMathPlausible: boolean;
  calorieDeltaKcal: number;
  fatFloorGrams: number;
  fiberTargetGrams: number;
  hydrationTargetLiters: number;
  findingsEs: string[];
  actionsEs: string[];
}

export type DeloadNutritionPolicy = 'maintenance' | 'gentle_deficit';

export interface FitnessNutritionProtocolInput {
  weightKg: number;
  goal: FitnessGoalKey;
  trainingDaysPerWeek: number;
  maintenanceCalories?: number;
  isDeloadWeek?: boolean;
  /** Default 'maintenance' (0%). 'gentle_deficit' (-8% con proteína alta) cuando el usuario en definición llega con buena recuperación y sin lesión/fatiga severa. */
  deloadNutritionPolicy?: DeloadNutritionPolicy;
}

export interface FitnessNutritionProtocol {
  phaseLabelEs: string;
  deloadPolicyApplied?: DeloadNutritionPolicy | 'none';
  targetCalories: number;
  calorieAdjustmentPct: number;
  proteinGrams: number;
  carbsGrams: number;
  fatGrams: number;
  fiberGrams: number;
  hydrationLiters: number;
  periWorkoutEs: {
    preWorkout: string;
    postWorkout: string;
  };
  trainingSyncNoteEs: string;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function getProteinPerKgRange(goal: FitnessGoalKey): [number, number] {
  switch (goal) {
    case 'fat_loss':
      return [1.8, 2.4];
    case 'hypertrophy':
      return [1.6, 2.2];
    case 'strength':
      return [1.6, 2.0];
    case 'endurance':
      return [1.4, 1.8];
  }
}

/**
 * Runtime implementation of the `nutrition-analyzer` skill.
 */
export function analyzeNutritionIntake(input: NutritionAnalyzerInput): NutritionAnalysisReport {
  const safeWeight = clamp(Number(input.weightKg) || 70, 35, 220);
  const safeTargetKcal = Math.max(1200, Math.round(Number(input.targetCalories) || 2200));
  const actualCalories = Math.max(0, Math.round(Number(input.actualCalories) || 0));
  const proteinGrams = Math.max(0, Number(input.proteinGrams) || 0);
  const carbsGrams = Math.max(0, Number(input.carbsGrams) || 0);
  const fatGrams = Math.max(0, Number(input.fatGrams) || 0);

  const estimatedMacroCalories = Math.round(proteinGrams * 4 + carbsGrams * 4 + fatGrams * 9);
  const baselineForDiff = Math.max(1, actualCalories, estimatedMacroCalories);
  const caloriePlausibilityDiffPct = Number(
    ((Math.abs(actualCalories - estimatedMacroCalories) / baselineForDiff) * 100).toFixed(1)
  );
  const isMacroMathPlausible =
    actualCalories === 0 && estimatedMacroCalories === 0
      ? true
      : caloriePlausibilityDiffPct <= 15;

  const [minP, maxP] = getProteinPerKgRange(input.goal);
  const recommendedProteinRangeG: [number, number] = [
    Math.round(safeWeight * minP),
    Math.round(safeWeight * maxP),
  ];
  const proteinPerKg = Number((proteinGrams / safeWeight).toFixed(2));
  const fatFloorGrams = Math.round(safeWeight * 0.6);
  const fiberTargetGrams = Math.round((safeTargetKcal / 1000) * 14);
  const hydrationTargetLiters = Number(((safeWeight * 35) / 1000 + 0.5).toFixed(2));
  const calorieDeltaKcal = actualCalories - safeTargetKcal;

  let score = 100;
  const findingsEs: string[] = [];
  const actionsEs: string[] = [];

  if (!isMacroMathPlausible) {
    score -= 15;
    findingsEs.push(
      `Discrepancia del ${caloriePlausibilityDiffPct}% entre calorías registradas (${actualCalories} kcal) y suma 4P+4C+9G (${estimatedMacroCalories} kcal).`
    );
    actionsEs.push('Revisa porciones o etiquetas nutricionales para corregir el desajuste calórico.');
  }

  if (proteinGrams < recommendedProteinRangeG[0]) {
    const gap = Math.round(recommendedProteinRangeG[0] - proteinGrams);
    score -= gap > 30 ? 28 : 16;
    findingsEs.push(
      `Proteína por debajo del objetivo (${proteinPerKg} g/kg; rango ideal ${minP}–${maxP} g/kg).`
    );
    actionsEs.push(`Añade ~${gap} g de proteína magra repartidos en tus comidas principales.`);
  } else {
    findingsEs.push(`Proteína bien alineada (${proteinPerKg} g/kg).`);
  }

  const calorieTol = Math.round(safeTargetKcal * 0.12);
  if (Math.abs(calorieDeltaKcal) > calorieTol) {
    score -= Math.abs(calorieDeltaKcal) > safeTargetKcal * 0.25 ? 25 : 14;
    if (calorieDeltaKcal < 0) {
      findingsEs.push(
        `Ingesta energética ${Math.abs(calorieDeltaKcal)} kcal por debajo de tu meta (${safeTargetKcal} kcal).`
      );
      actionsEs.push('Aumenta carbohidratos complejos alrededor del entrenamiento para sostener rendimiento.');
    } else {
      findingsEs.push(
        `Excedente de +${calorieDeltaKcal} kcal respecto a tu objetivo diario (${safeTargetKcal} kcal).`
      );
      actionsEs.push('Modera grasas añadidas o porciones nocturnas para volver al rango objetivo.');
    }
  }

  if (fatGrams > 0 && fatGrams < fatFloorGrams) {
    score -= 12;
    findingsEs.push(`Grasas por debajo del suelo hormonal recomendado (${Math.round(fatGrams)} g vs ${fatFloorGrams} g).`);
    actionsEs.push(`Incluye ~${Math.round(fatFloorGrams - fatGrams)} g de grasas saludables (aceite de oliva, aguacate, frutos secos).`);
  }

  if (typeof input.fiberGrams === 'number' && input.fiberGrams < fiberTargetGrams * 0.75) {
    score -= 8;
    actionsEs.push(`Eleva la fibra hacia ${fiberTargetGrams} g/día con vegetales, legumbres o avena.`);
  }

  if (typeof input.waterLiters === 'number' && input.waterLiters < hydrationTargetLiters * 0.75) {
    score -= 8;
    actionsEs.push(`Sube tu hidratación diaria hacia ${hydrationTargetLiters} L (+electrolitos si entrenas fuerte).`);
  }

  const boundedScore = clamp(Math.round(score), 0, 100);
  const status: NutritionAnalysisReport['status'] =
    boundedScore >= 80 ? 'optimo' : boundedScore >= 60 ? 'ajustar' : 'atencion';

  if (actionsEs.length === 0) {
    actionsEs.push('Mantén esta distribución de macros y reparte la proteína en 3–5 tomas diarias.');
  }

  return {
    score: boundedScore,
    status,
    proteinPerKg,
    recommendedProteinRangeG,
    estimatedMacroCalories,
    caloriePlausibilityDiffPct,
    isMacroMathPlausible,
    calorieDeltaKcal,
    fatFloorGrams,
    fiberTargetGrams,
    hydrationTargetLiters,
    findingsEs,
    actionsEs,
  };
}

/**
 * Runtime implementation of the `fitness-nutrition` (SKILL.md) synchronized training + fueling protocol.
 */
export function buildFitnessNutritionProtocol(
  input: FitnessNutritionProtocolInput
): FitnessNutritionProtocol {
  const safeWeight = clamp(Number(input.weightKg) || 70, 35, 220);
  const days = clamp(Math.round(Number(input.trainingDaysPerWeek) || 4), 1, 7);
  const activityFactor = days >= 6 ? 35 : days >= 4 ? 32 : 29;
  const maintenance = Math.max(
    1400,
    Math.round(Number(input.maintenanceCalories) || safeWeight * activityFactor)
  );

  const isDeload = Boolean(input.isDeloadWeek);
  const deloadPolicy: DeloadNutritionPolicy =
    isDeload && input.goal === 'fat_loss' && input.deloadNutritionPolicy === 'gentle_deficit'
      ? 'gentle_deficit'
      : 'maintenance';
  let calorieAdjustmentPct = 0;
  let phaseLabelEs = 'Mantenimiento y rendimiento';
  let proteinFactor = 1.9;
  let fatFactor = 0.8;

  if (isDeload) {
    if (deloadPolicy === 'gentle_deficit') {
      calorieAdjustmentPct = -8;
      phaseLabelEs = 'Semana de descarga con déficit suave (-8% kcal, recuperación favorable)';
      proteinFactor = 2.2;
      fatFactor = 0.75;
    } else {
      calorieAdjustmentPct = 0;
      phaseLabelEs = 'Semana de descarga (calorías en mantenimiento)';
      proteinFactor = 2.0;
      fatFactor = 0.85;
    }
  } else if (input.goal === 'fat_loss') {
    calorieAdjustmentPct = -18;
    phaseLabelEs = 'Definición controlada (-18% kcal)';
    proteinFactor = 2.15;
    fatFactor = 0.7;
  } else if (input.goal === 'hypertrophy') {
    calorieAdjustmentPct = 10;
    phaseLabelEs = 'Volumen limpio (+10% kcal)';
    proteinFactor = 2.0;
    fatFactor = 0.85;
  } else if (input.goal === 'strength') {
    calorieAdjustmentPct = 4;
    phaseLabelEs = 'Fuerza y recuperación neural (+4% kcal)';
    proteinFactor = 1.85;
    fatFactor = 0.85;
  } else {
    calorieAdjustmentPct = 8;
    phaseLabelEs = 'Resistencia y recarga de glucógeno (+8% kcal)';
    proteinFactor = 1.65;
    fatFactor = 0.75;
  }

  const targetCalories = Math.max(
    1250,
    Math.round(maintenance * (1 + calorieAdjustmentPct / 100))
  );
  const proteinGrams = Math.round(safeWeight * proteinFactor);
  const fatGrams = Math.max(Math.round(safeWeight * 0.6), Math.round(safeWeight * fatFactor));
  const remainingKcal = Math.max(240, targetCalories - proteinGrams * 4 - fatGrams * 9);
  const carbsGrams = Math.round(remainingKcal / 4);
  const fiberGrams = Math.round((targetCalories / 1000) * 14);
  const hydrationLiters = Number(((safeWeight * 35) / 1000 + (days >= 4 ? 0.6 : 0.4)).toFixed(2));

  const preCarbs = Math.round(safeWeight * (input.goal === 'fat_loss' ? 0.45 : 0.75));
  const preProtein = Math.round(safeWeight * 0.35);
  const postCarbs = Math.round(safeWeight * (input.goal === 'endurance' ? 1.0 : 0.8));
  const postProtein = Math.round(safeWeight * 0.4);

  return {
    phaseLabelEs,
    deloadPolicyApplied: isDeload ? deloadPolicy : 'none',
    targetCalories,
    calorieAdjustmentPct,
    proteinGrams,
    carbsGrams,
    fatGrams,
    fiberGrams,
    hydrationLiters,
    periWorkoutEs: {
      preWorkout: `60–90 min antes: ~${preProtein} g proteína + ~${preCarbs} g carbohidratos de digestión fácil + agua.`,
      postWorkout: `0–90 min después: ~${postProtein} g proteína + ~${postCarbs} g carbohidratos para reponer glucógeno.`,
    },
    trainingSyncNoteEs: isDeload
      ? deloadPolicy === 'gentle_deficit'
        ? 'Descarga con buena recuperación en fase de definición: se modera el déficit a -8% con proteína alta (2.2 g/kg) para conservar masa muscular sin frenar por completo el progreso.'
        : 'Durante descarga RP con fatiga acumulada reduce series según el ratio calibrado y sostén calorías en mantenimiento para acelerar la recuperación.'
      : input.goal === 'fat_loss'
      ? 'Mantén intensidad mecánica alta con volumen entre MV y MAV bajo para conservar masa muscular en déficit.'
      : 'Sincroniza tus días de mayor volumen de pierna/espalda con el tramo alto de carbohidratos.',
  };
}
