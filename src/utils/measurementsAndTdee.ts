import {
  AttendanceLog,
  BodyMeasurementLog,
  NutritionLog,
  UserProfile,
  WeightLog,
} from '../types';

export interface MeasurementTrendSummary {
  latest: BodyMeasurementLog | null;
  previous: BodyMeasurementLog | null;
  waistDeltaCm: number | null;
  chestDeltaCm: number | null;
  armsDeltaCm: number | null;
  waistToHeightRatio: number | null;
  waistToHeightLabel: string;
  bodyFatEstimatePct: number | null;
  estimatedLeanMassKg: number | null;
  waistSeries: Array<{ dateKey: string; waistCm: number }>;
}

function avgArm(log: BodyMeasurementLog | null): number | null {
  if (!log) return null;
  const vals = [log.armLeftCm, log.armRightCm].filter(
    (v): v is number => typeof v === 'number' && v > 0
  );
  if (vals.length === 0) return null;
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}

export function computeMeasurementTrends(
  logs: BodyMeasurementLog[],
  profile: UserProfile,
  latestWeightKg?: number
): MeasurementTrendSummary {
  const sorted = [...logs].sort((a, b) => b.dateKey.localeCompare(a.dateKey));
  const latest = sorted[0] ?? null;
  const previous = sorted[1] ?? null;

  const waistDeltaCm =
    latest?.waistCm && previous?.waistCm
      ? Number((latest.waistCm - previous.waistCm).toFixed(1))
      : null;

  const chestDeltaCm =
    latest?.chestCm && previous?.chestCm
      ? Number((latest.chestCm - previous.chestCm).toFixed(1))
      : null;

  const latestArm = avgArm(latest);
  const prevArm = avgArm(previous);
  const armsDeltaCm =
    latestArm !== null && prevArm !== null
      ? Number((latestArm - prevArm).toFixed(1))
      : null;

  const heightCm = Number(profile.heightCm) || 0;
  const waistToHeightRatio =
    latest?.waistCm && heightCm >= 100
      ? Number((latest.waistCm / heightCm).toFixed(2))
      : null;

  let waistToHeightLabel = 'Completa estatura y cintura';
  if (waistToHeightRatio !== null) {
    if (waistToHeightRatio < 0.43) waistToHeightLabel = 'Muy delgado (< 0.43)';
    else if (waistToHeightRatio <= 0.5) waistToHeightLabel = 'Rango saludable (0.43 - 0.50)';
    else if (waistToHeightRatio <= 0.57) waistToHeightLabel = 'Precaución metabólica (0.51 - 0.57)';
    else waistToHeightLabel = 'Riesgo elevado (> 0.57)';
  }

  // US Navy formula estimate when waist, neck & height exist (optional hips for female)
  let bodyFatEstimatePct: number | null = latest?.bodyFatPct ?? null;
  if (bodyFatEstimatePct === null && latest?.waistCm && latest?.neckCm && heightCm >= 100) {
    if (profile.sex === 'female' && latest.hipsCm) {
      const sum = latest.waistCm + latest.hipsCm - latest.neckCm;
      if (sum > 0) {
        const bf =
          495 / (1.29579 - 0.35004 * Math.log10(sum) + 0.221 * Math.log10(heightCm)) - 450;
        if (Number.isFinite(bf) && bf >= 5 && bf <= 60) {
          bodyFatEstimatePct = Number(bf.toFixed(1));
        }
      }
    } else if (latest.waistCm > latest.neckCm) {
      const diff = latest.waistCm - latest.neckCm;
      const bf =
        495 / (1.0324 - 0.19077 * Math.log10(diff) + 0.15456 * Math.log10(heightCm)) - 450;
      if (Number.isFinite(bf) && bf >= 3 && bf <= 55) {
        bodyFatEstimatePct = Number(bf.toFixed(1));
      }
    }
  }

  const estimatedLeanMassKg =
    bodyFatEstimatePct !== null && typeof latestWeightKg === 'number' && latestWeightKg > 0
      ? Number((latestWeightKg * (1 - bodyFatEstimatePct / 100)).toFixed(1))
      : null;

  const waistSeries = [...logs]
    .filter((l): l is BodyMeasurementLog & { waistCm: number } => typeof l.waistCm === 'number' && l.waistCm > 0)
    .sort((a, b) => a.dateKey.localeCompare(b.dateKey))
    .map((l) => ({ dateKey: l.dateKey, waistCm: Number(l.waistCm.toFixed(1)) }));

  return {
    latest,
    previous,
    waistDeltaCm,
    chestDeltaCm,
    armsDeltaCm,
    waistToHeightRatio,
    waistToHeightLabel,
    bodyFatEstimatePct,
    estimatedLeanMassKg,
    waistSeries,
  };
}

export interface AdaptiveTdeeSummary {
  status: 'insufficient_data' | 'calibrated';
  bmrKcal: number;
  estimatedTdeeKcal: number;
  recommendedTargetKcal: number;
  weeklyWeightTrendKg: number | null;
  avgDailyLoggedKcal: number | null;
  adherenceDays: number;
  note: string;
}

export function computeAdaptiveTdeeAndCalorieTarget(
  profile: UserProfile,
  weights: WeightLog[],
  nutritionLogs: NutritionLog[],
  attendanceLogs: AttendanceLog[]
): AdaptiveTdeeSummary {
  const sortedWeights = [...weights].sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  const latestW = sortedWeights[sortedWeights.length - 1]?.weightKg ?? 72;
  const heightCm = Number(profile.heightCm) || 172;
  const age = Number(profile.age) || 28;
  const s = profile.sex === 'female' ? -161 : 5;
  const bmrKcal = Math.round(10 * latestW + 6.25 * heightCm - 5 * age + s);

  const recentSessions = attendanceLogs.filter((l) => {
    const dt = new Date(`${l.dateKey}T12:00:00`).getTime();
    return Number.isFinite(dt) && Date.now() - dt <= 14 * 86_400_000;
  }).length;
  const activityFactor =
    recentSessions >= 10 ? 1.65 : recentSessions >= 6 ? 1.5 : recentSessions >= 3 ? 1.38 : 1.25;
  const baselineTdee = Math.round(bmrKcal * activityFactor);

  // Aggregate daily calories over last 21 days
  const dailyTotals = new Map<string, number>();
  for (const meal of nutritionLogs) {
    dailyTotals.set(
      meal.dateKey,
      (dailyTotals.get(meal.dateKey) ?? 0) + (Number(meal.totalCalories) || 0)
    );
  }
  const validCalDays = Array.from(dailyTotals.entries()).filter(([, kcal]) => kcal >= 600);
  const adherenceDays = validCalDays.length;

  let avgDailyLoggedKcal: number | null = null;
  if (validCalDays.length > 0) {
    avgDailyLoggedKcal = Math.round(
      validCalDays.reduce((sum, [, k]) => sum + k, 0) / validCalDays.length
    );
  }

  let weeklyWeightTrendKg: number | null = null;
  if (sortedWeights.length >= 2) {
    const first = sortedWeights[0];
    const last = sortedWeights[sortedWeights.length - 1];
    const daysDiff = Math.max(
      1,
      (new Date(`${last.dateKey}T12:00:00`).getTime() -
        new Date(`${first.dateKey}T12:00:00`).getTime()) /
        86_400_000
    );
    if (daysDiff >= 5) {
      weeklyWeightTrendKg = Number((((last.weightKg - first.weightKg) / daysDiff) * 7).toFixed(2));
    }
  }

  const isCalibrated =
    adherenceDays >= 5 && weeklyWeightTrendKg !== null && avgDailyLoggedKcal !== null;

  let estimatedTdeeKcal = baselineTdee;
  if (isCalibrated && avgDailyLoggedKcal !== null && weeklyWeightTrendKg !== null) {
    // 1 kg bodyweight ≈ 7700 kcal => daily surplus/deficit ≈ (weeklyWeightTrendKg * 7700) / 7
    const dailyImbalance = Math.round((weeklyWeightTrendKg * 7700) / 7);
    const adaptive = Math.round(avgDailyLoggedKcal - dailyImbalance);
    estimatedTdeeKcal = Math.max(
      Math.round(bmrKcal * 1.1),
      Math.min(Math.round(bmrKcal * 2.2), adaptive)
    );
  }

  const goalAdjustment =
    profile.goal === 'fat_loss'
      ? -350
      : profile.goal === 'hypertrophy'
      ? 220
      : profile.goal === 'strength'
      ? 150
      : 0;
  const recommendedTargetKcal = Math.max(1200, estimatedTdeeKcal + goalAdjustment);

  return {
    status: isCalibrated ? 'calibrated' : 'insufficient_data',
    bmrKcal,
    estimatedTdeeKcal,
    recommendedTargetKcal,
    weeklyWeightTrendKg,
    avgDailyLoggedKcal,
    adherenceDays,
    note: isCalibrated
      ? `Calibrado con ${adherenceDays} días de registro calórico y tendencia real de peso.`
      : `Estimación Mifflin-St Jeor (BMR ${bmrKcal} kcal × factor ${activityFactor}). Registra >=5 días de comidas y >=2 pesajes en 5+ días para calibración adaptativa.`,
  };
}

export function buildProgressCsvExport(
  measurements: BodyMeasurementLog[],
  weights: WeightLog[]
): string {
  const header = [
    'fecha',
    'peso_kg',
    'cintura_cm',
    'pecho_cm',
    'cadera_cm',
    'brazo_izq_cm',
    'brazo_der_cm',
    'muslo_izq_cm',
    'muslo_der_cm',
    'pantorrilla_cm',
    'cuello_cm',
    'hombros_cm',
    'grasa_pct',
    'notas',
  ].join(',');

  const weightMap = new Map(weights.map((w) => [w.dateKey, w.weightKg]));
  const measurementMap = new Map(measurements.map((m) => [m.dateKey, m]));
  const allDates = Array.from(
    new Set([...weightMap.keys(), ...measurementMap.keys()])
  ).sort((a, b) => a.localeCompare(b));

  const escapeCsv = (val: string | number | undefined) => {
    if (val === undefined || val === null) return '';
    const str = String(val).replace(/"/g, '""');
    return `"${str}"`;
  };

  const rows = allDates.map((dateKey) => {
    const m = measurementMap.get(dateKey);
    const w = weightMap.get(dateKey);
    return [
      dateKey,
      w ?? '',
      m?.waistCm ?? '',
      m?.chestCm ?? '',
      m?.hipsCm ?? '',
      m?.armLeftCm ?? '',
      m?.armRightCm ?? '',
      m?.thighLeftCm ?? '',
      m?.thighRightCm ?? '',
      m?.calfCm ?? '',
      m?.neckCm ?? '',
      m?.shouldersCm ?? '',
      m?.bodyFatPct ?? '',
      escapeCsv(m?.notes),
    ].join(',');
  });

  return [header, ...rows].join('\n');
}
