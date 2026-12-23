export type MathPrecisionKind = 'exact_calculation' | 'estimated_model' | 'insufficient_data';

export interface MathCalculationResult<T> {
  value: T;
  unit: string;
  formula: string;
  inputs: Record<string, number | string | number[] | undefined>;
  rounding: string;
  assumptions: string[];
  warnings: string[];
  modelSelected: string;
  modelSelectionReason: string;
  precisionKind: MathPrecisionKind;
  meaning: string;
}

export interface DescriptiveStatsValue {
  count: number;
  mean: number;
  median: number;
  min: number;
  max: number;
  range: number;
  varianceSample: number;
  stdDevSample: number;
  coefficientOfVariationPct: number | null;
}

export interface LinearRegressionValue {
  slope: number;
  intercept: number;
  rSquared: number;
  pearsonR: number;
  predictedNext: number;
}

export interface OneRmModelComparison {
  selected1RM: number;
  brzycki: number | null;
  epley: number;
  lombardi: number;
  effectiveRepsUsed: number;
  trainingLoadsByPct: Record<string, number>;
}
