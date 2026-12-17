import type { MealSlotType } from '../types';
import type { TrainingAdjustedNutritionResult } from '../utils/trainingNutritionEngine';
import {
  inferMealTimingContext,
  normalizeScannerGoal,
  type FoodScannerSportContext,
  type MealTimingContext,
} from '../../shared/foodScannerBrain';
import {
  enqueueOfflinePhoto,
  readOfflinePhotoQueue,
  removeOfflinePhoto,
  type OfflineQueuedPhoto,
} from '../utils/foodScannerLocalState';

export type FoodScannerStage = 'idle' | 'preparing' | 'analyzing' | 'calculating';

export const FOOD_SCANNER_STAGE_LABELS: Record<Exclude<FoodScannerStage, 'idle'>, string> = {
  preparing: 'Preparando foto',
  analyzing: 'Analizando alimentos',
  calculating: 'Calculando nutrientes',
};

/**
 * NÚCLEO (Cliente) — Construye el contexto deportivo y de objetivo que viaja al Cerebro.
 */
export function buildClientSportContext(params: {
  goal?: string;
  weightKg?: number | null;
  trainingAdjustment?: TrainingAdjustedNutritionResult | null;
  mealSlot: MealSlotType;
  selectedTiming?: MealTimingContext;
}): FoodScannerSportContext {
  const dayType = params.trainingAdjustment?.classification.dayType;
  const isTrainingDay = dayType ? dayType !== 'descanso' : undefined;
  const trainingIntensity: 'alta' | 'moderada' | 'descanso' | undefined = dayType
    ? dayType === 'descanso'
      ? 'descanso'
      : dayType === 'doble_sesion' || dayType === 'cardio_resistencia'
      ? 'alta'
      : 'moderada'
    : undefined;
  const trainingDayLabel = params.trainingAdjustment?.dayLabel;
  const mealTiming = inferMealTimingContext({
    mealSlot: params.mealSlot,
    isTrainingDay,
    trainingIntensity,
    explicitTiming: params.selectedTiming,
  });

  return {
    goal: normalizeScannerGoal(params.goal),
    weightKg: params.weightKg ?? null,
    isTrainingDay,
    trainingIntensity,
    trainingDayLabel,
    mealTiming,
  };
}

export function isNavigatorOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

export {
  enqueueOfflinePhoto,
  readOfflinePhotoQueue,
  removeOfflinePhoto,
  type OfflineQueuedPhoto,
};
