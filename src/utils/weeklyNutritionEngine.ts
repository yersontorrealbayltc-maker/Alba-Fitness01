import type { FoodNutritionItem, NutritionLog, WeightLog } from '../types';
import type { NutritionPlan } from './nutritionPlanner';

export type GentleScoreTone = 'emerald' | 'amber' | 'neutral';

export interface GentleScorePillar {
  key: 'protein' | 'fiber' | 'hydration' | 'variety';
  label: string;
  points: number;
  maxPoints: 25;
  achievedLabel: string;
  targetLabel: string;
  met: boolean;
}

export interface DailyGentleScoreResult {
  score: number;
  hasData: boolean;
  tone: GentleScoreTone;
  statusLabel: string;
  pillars: {
    protein: GentleScorePillar;
    fiber: GentleScorePillar;
    hydration: GentleScorePillar;
    variety: GentleScorePillar;
  };
  hitProteinGoal: boolean;
  exceededCalories: boolean;
  excessCaloriesKcal: number;
  calorieTone: 'default' | 'amber';
  calorieStatusMessage: string | null;
  distinctFoodGroups: number;
  distinctFoodsCount: number;
}

export interface DailyWeeklyNutritionPoint {
  dateKey: string;
  weekdayShort: string;
  dayNumber: number;
  isToday: boolean;
  hasMeals: boolean;
  mealsCount: number;
  caloriesKcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  waterMl: number;
  gentleScore: DailyGentleScoreResult;
}

export interface WeeklyWeightTrendSummary {
  latestWeightKg: number | null;
  weekAvgWeightKg: number | null;
  deltaKg: number | null;
  weighInsInWeek: number;
  trendDirection: 'down' | 'up' | 'stable' | 'insufficient';
  trendLabel: string;
}

export interface WeeklyNutritionSummary {
  startDateKey: string;
  endDateKey: string;
  weekState: 'empty' | 'partial' | 'complete';
  loggedDaysCount: number;
  totalDays: 7;
  consistencyPct: number;
  avgCaloriesKcal: number;
  avgProteinG: number;
  avgFiberG: number;
  avgWaterMl: number;
  avgGentleScore: number;
  proteinGoalDaysHit: number;
  overCalorieTargetDaysCount: number;
  targetCaloriesKcal: number;
  targetProteinG: number;
  targetFiberG: number;
  targetWaterMl: number;
  days: DailyWeeklyNutritionPoint[];
  todayPoint: DailyWeeklyNutritionPoint;
  weightTrend: WeeklyWeightTrendSummary;
  weeklyRecommendation: string;
}

const WEEKDAY_SHORT_ES = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'] as const;

export function formatLocalDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getLastSevenDateKeys(referenceDate: Date = new Date()): string[] {
  const keys: string[] = [];
  for (let offset = 6; offset >= 0; offset -= 1) {
    const dt = new Date(
      referenceDate.getFullYear(),
      referenceDate.getMonth(),
      referenceDate.getDate() - offset,
      12,
      0,
      0
    );
    keys.push(formatLocalDateKey(dt));
  }
  return keys;
}

export function readStoredWaterMapForDates(
  userId: string,
  dateKeys: readonly string[]
): Record<string, number> {
  const result: Record<string, number> = {};
  if (typeof window === 'undefined') return result;
  for (const dateKey of dateKeys) {
    try {
      const raw = window.localStorage.getItem(
        `alba_water_${userId || 'local'}_${dateKey}`
      );
      const parsed = Number(raw);
      result[dateKey] =
        Number.isFinite(parsed) && parsed > 0 ? Math.min(12000, Math.round(parsed)) : 0;
    } catch {
      result[dateKey] = 0;
    }
  }
  return result;
}

function normalizeFoodText(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function inferFoodVarietyGroup(item: FoodNutritionItem): string {
  const cat = normalizeFoodText(item.category || '');
  if (cat) {
    if (cat.includes('fruta')) return 'frutas';
    if (cat.includes('verdura') || cat.includes('hortaliza') || cat.includes('tuberculo')) {
      return 'verduras_raices';
    }
    if (cat.includes('legumbre')) return 'legumbres';
    if (cat.includes('cereal') || cat.includes('pan')) return 'cereales';
    if (cat.includes('frutos secos') || cat.includes('semilla')) return 'frutos_secos';
    if (cat.includes('carne') || cat.includes('ave')) return 'carnes';
    if (cat.includes('pescado') || cat.includes('marisco')) return 'pescados';
    if (cat.includes('huevo') || cat.includes('lacteo')) return 'huevos_lacteos';
    if (cat.includes('grasa') || cat.includes('aceite')) return 'grasas';
    if (cat.includes('comida rapida') || cat.includes('callejera')) return 'platos_mixtos';
  }

  const name = normalizeFoodText(item.name || '');
  if (/manzana|banano|cambur|naranja|fresa|uva|mango|pina|melon|sandia|pera|aguacate|fruta|jugo/.test(name)) {
    return 'frutas';
  }
  if (/brocoli|espinaca|lechuga|tomate|zanahoria|ensalada|papa|yuca|platano|tajada|pepino|cebolla/.test(name)) {
    return 'verduras_raices';
  }
  if (/caraota|frijol|lenteja|garbanzo|tempeh|tofu|soja/.test(name)) {
    return 'legumbres';
  }
  if (/arepa|cachapa|arroz|avena|pan|pasta|quinua|casabe|harina/.test(name)) {
    return 'cereales';
  }
  if (/pollo|res|carne|cerdo|pavo|atun|salmon|pescado|camaron|pabellon/.test(name)) {
    return 'proteinas';
  }
  if (/huevo|queso|leche|yogur|whey/.test(name)) {
    return 'huevos_lacteos';
  }
  if (/almendra|nuez|mani|chia|linaza|aceite|mantequilla/.test(name)) {
    return 'grasas_semillas';
  }
  return 'otros';
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function roundOne(n: number): number {
  return Math.round(n * 10) / 10;
}

/**
 * Calcula la puntuación diaria amable (0 a 100) basada en 4 pilares:
 * proteína (25), fibra (25), hidratación (25) y variedad (25).
 * Nunca castiga los excesos puntuales de calorías ni macros: cualquier exceso
 * se comunica en tono positivo con color ámbar en lugar de rojo.
 */
export function computeDailyGentleNutritionScore(input: {
  caloriesKcal: number;
  proteinG: number;
  fiberG: number;
  waterMl: number;
  items: readonly FoodNutritionItem[];
  targets?: {
    caloriesKcal?: number;
    proteinG?: number;
    fiberG?: number;
    waterMl?: number;
  };
}): DailyGentleScoreResult {
  const targetCalories = Math.max(1200, Math.round(input.targets?.caloriesKcal || 2000));
  const targetProtein = Math.max(40, Math.round(input.targets?.proteinG || 120));
  const targetFiber = Math.max(15, Math.round(input.targets?.fiberG || 28));
  const targetWaterMl = Math.max(1500, Math.round(input.targets?.waterMl || 2500));

  const calories = Math.max(0, Math.round(input.caloriesKcal || 0));
  const protein = Math.max(0, roundOne(input.proteinG || 0));
  const fiber = Math.max(0, roundOne(input.fiberG || 0));
  const waterMl = Math.max(0, Math.round(input.waterMl || 0));

  const hasMeals = input.items.length > 0 || calories > 0 || protein > 0;
  const hasData = hasMeals || waterMl > 0;

  // Pillar 1: Protein (full 25 pts at >=90% of target; never penalized for going above)
  const proteinThreshold = targetProtein * 0.9;
  const proteinPts = hasData
    ? Math.round(clamp(protein / Math.max(1, proteinThreshold), 0, 1) * 25)
    : 0;
  const hitProteinGoal = protein >= proteinThreshold;

  // Pillar 2: Fiber (full 25 pts at >=85% of target; never penalized for going above)
  const fiberThreshold = targetFiber * 0.85;
  const fiberPts = hasData
    ? Math.round(clamp(fiber / Math.max(1, fiberThreshold), 0, 1) * 25)
    : 0;
  const hitFiberGoal = fiber >= fiberThreshold;

  // Pillar 3: Hydration (full 25 pts at >=85% of target; never penalized for going above)
  const waterThreshold = targetWaterMl * 0.85;
  const hydrationPts = hasData
    ? Math.round(clamp(waterMl / Math.max(1, waterThreshold), 0, 1) * 25)
    : 0;
  const hitWaterGoal = waterMl >= waterThreshold;

  // Pillar 4: Variety (distinct food groups & distinct foods logged)
  const distinctGroups = new Set<string>();
  const distinctFoods = new Set<string>();
  for (const item of input.items) {
    const foodKey = normalizeFoodText(item.name);
    if (foodKey) distinctFoods.add(foodKey);
    distinctGroups.add(inferFoodVarietyGroup(item));
  }
  const groupCount = distinctGroups.size;
  const foodCount = distinctFoods.size;

  let varietyPts = 0;
  if (groupCount >= 4 || (groupCount >= 3 && foodCount >= 5)) {
    varietyPts = 25;
  } else if (groupCount === 3) {
    varietyPts = 20;
  } else if (groupCount === 2) {
    varietyPts = foodCount >= 3 ? 16 : 13;
  } else if (groupCount === 1) {
    varietyPts = foodCount >= 2 ? 10 : 7;
  }
  const hitVarietyGoal = varietyPts >= 20;

  // Gentle total: strictly additive, ZERO deduction for excess calories
  const totalScore = hasData
    ? clamp(proteinPts + fiberPts + hydrationPts + varietyPts, 0, 100)
    : 0;

  const exceededCalories = calories > targetCalories;
  const excessCaloriesKcal = exceededCalories ? calories - targetCalories : 0;
  const calorieTone: 'default' | 'amber' = exceededCalories ? 'amber' : 'default';
  const calorieStatusMessage = exceededCalories
    ? `Meta del día completada (+${excessCaloriesKcal} kcal extra): un día con más energía no borra tu constancia.`
    : null;

  let tone: GentleScoreTone = 'neutral';
  let statusLabel = 'Sin registro aún';
  if (hasData) {
    if (totalScore >= 85) {
      tone = 'emerald';
      statusLabel = 'Día muy completo';
    } else if (totalScore >= 65) {
      tone = 'emerald';
      statusLabel = 'Buen equilibrio';
    } else if (totalScore >= 40) {
      tone = 'amber';
      statusLabel = 'En progreso positivo';
    } else {
      tone = 'amber';
      statusLabel = 'Buen comienzo';
    }
  }

  return {
    score: totalScore,
    hasData,
    tone,
    statusLabel,
    pillars: {
      protein: {
        key: 'protein',
        label: 'Proteína',
        points: proteinPts,
        maxPoints: 25,
        achievedLabel: `${protein} g`,
        targetLabel: `${targetProtein} g`,
        met: hitProteinGoal,
      },
      fiber: {
        key: 'fiber',
        label: 'Fibra',
        points: fiberPts,
        maxPoints: 25,
        achievedLabel: `${fiber} g`,
        targetLabel: `${targetFiber} g`,
        met: hitFiberGoal,
      },
      hydration: {
        key: 'hydration',
        label: 'Hidratación',
        points: hydrationPts,
        maxPoints: 25,
        achievedLabel: `${(waterMl / 1000).toFixed(1)} L`,
        targetLabel: `${(targetWaterMl / 1000).toFixed(1)} L`,
        met: hitWaterGoal,
      },
      variety: {
        key: 'variety',
        label: 'Variedad',
        points: varietyPts,
        maxPoints: 25,
        achievedLabel: `${groupCount} ${groupCount === 1 ? 'grupo' : 'grupos'}`,
        targetLabel: '4 grupos',
        met: hitVarietyGoal,
      },
    },
    hitProteinGoal,
    exceededCalories,
    excessCaloriesKcal,
    calorieTone,
    calorieStatusMessage,
    distinctFoodGroups: groupCount,
    distinctFoodsCount: foodCount,
  };
}

function computeWeeklyWeightTrend(
  weights: readonly WeightLog[],
  startDateKey: string,
  endDateKey: string
): WeeklyWeightTrendSummary {
  const sorted = [...weights]
    .filter((w) => Number.isFinite(w.weightKg) && w.weightKg > 0 && Boolean(w.dateKey))
    .sort((a, b) => a.dateKey.localeCompare(b.dateKey));

  const inWeek = sorted.filter(
    (w) => w.dateKey >= startDateKey && w.dateKey <= endDateKey
  );
  const upToEnd = sorted.filter((w) => w.dateKey <= endDateKey);
  const latest = upToEnd.length > 0 ? upToEnd[upToEnd.length - 1] : null;

  if (inWeek.length === 0) {
    return {
      latestWeightKg: latest ? roundOne(latest.weightKg) : null,
      weekAvgWeightKg: null,
      deltaKg: null,
      weighInsInWeek: 0,
      trendDirection: 'insufficient',
      trendLabel: latest
        ? 'Sin pesajes nuevos esta semana (se muestra tu último registro)'
        : 'Registra tu peso para seguir la tendencia semanal',
    };
  }

  const weekAvg = roundOne(
    inWeek.reduce((acc, w) => acc + w.weightKg, 0) / inWeek.length
  );

  // Compare first vs last weight in week, or against latest prior weight if only 1 weigh-in this week
  let baselineWeight: WeightLog | null = null;
  const lastInWeek = inWeek[inWeek.length - 1];

  if (inWeek.length >= 2) {
    baselineWeight = inWeek[0];
  } else {
    const prior = sorted.filter((w) => w.dateKey < startDateKey);
    baselineWeight = prior.length > 0 ? prior[prior.length - 1] : null;
  }

  if (!baselineWeight) {
    return {
      latestWeightKg: roundOne(lastInWeek.weightKg),
      weekAvgWeightKg: weekAvg,
      deltaKg: null,
      weighInsInWeek: inWeek.length,
      trendDirection: 'insufficient',
      trendLabel: '1 pesaje esta semana · añade otro para ver tendencia',
    };
  }

  const deltaKg = roundOne(lastInWeek.weightKg - baselineWeight.weightKg);
  if (Math.abs(deltaKg) <= 0.15) {
    return {
      latestWeightKg: roundOne(lastInWeek.weightKg),
      weekAvgWeightKg: weekAvg,
      deltaKg,
      weighInsInWeek: inWeek.length,
      trendDirection: 'stable',
      trendLabel: `Peso estable esta semana (${deltaKg >= 0 ? '+' : ''}${deltaKg.toFixed(1)} kg)`,
    };
  }

  if (deltaKg < 0) {
    return {
      latestWeightKg: roundOne(lastInWeek.weightKg),
      weekAvgWeightKg: weekAvg,
      deltaKg,
      weighInsInWeek: inWeek.length,
      trendDirection: 'down',
      trendLabel: `Tendencia a la baja (${deltaKg.toFixed(1)} kg)`,
    };
  }

  return {
    latestWeightKg: roundOne(lastInWeek.weightKg),
    weekAvgWeightKg: weekAvg,
    deltaKg,
    weighInsInWeek: inWeek.length,
    trendDirection: 'up',
    trendLabel: `Tendencia al alza (+${deltaKg.toFixed(1)} kg)`,
  };
}

function buildSingleWeeklyRecommendation(params: {
  weekState: 'empty' | 'partial' | 'complete';
  loggedDaysCount: number;
  proteinGoalDaysHit: number;
  avgProteinPts: number;
  avgFiberPts: number;
  avgHydrationPts: number;
  avgVarietyPts: number;
}): string {
  const {
    weekState,
    loggedDaysCount,
    proteinGoalDaysHit,
    avgProteinPts,
    avgFiberPts,
    avgHydrationPts,
    avgVarietyPts,
  } = params;

  if (weekState === 'empty') {
    return 'Empieza registrando solo tu próxima comida con texto rápido o voz: en menos de 10 segundos verás tu resumen de la semana.';
  }

  if (loggedDaysCount <= 3) {
    return 'Usa el botón «Repetir» en tu desayuno habitual para registrar al menos 4 días esta semana y descubrir tu ritmo real.';
  }

  const pillars = [
    { key: 'protein', avg: avgProteinPts },
    { key: 'fiber', avg: avgFiberPts },
    { key: 'hydration', avg: avgHydrationPts },
    { key: 'variety', avg: avgVarietyPts },
  ].sort((a, b) => a.avg - b.avg);

  const weakest = pillars[0];

  if (weakest.avg >= 21 && proteinGoalDaysHit >= Math.min(5, loggedDaysCount)) {
    return 'Excelente constancia semanal: mantén tus comidas base y repite tus favoritos en los días con menos tiempo.';
  }

  switch (weakest.key) {
    case 'protein':
      return 'Suma 1 porción extra de proteína (2 huevos, queso blanco o 120 g de pollo) en tu primera comida para elevar tus días de proteína.';
    case 'fiber':
      return 'Agrega 1 cucharón de caraotas, lentejas o 1 fruta entera al día para impulsar tu promedio de fibra sin complicarte.';
    case 'hydration':
      return 'Toma 1 vaso de agua (250–500 ml) al despertar y otro con el almuerzo para completar tu hidratación diaria con facilidad.';
    case 'variety':
    default:
      return 'Incluye mañana un alimento de un grupo que hoy faltó (fruta, vegetal verde o legumbre) para enriquecer tu variedad.';
  }
}

/**
 * Construye el resumen semanal (últimos 7 días) con promedios, días que logró proteína (X/7),
 * constancia de registro, tendencia de peso, puntuación diaria amable y 1 recomendación accionable.
 */
export function computeWeeklyNutritionSummary(input: {
  logs: readonly NutritionLog[];
  weights?: readonly WeightLog[];
  plan?: NutritionPlan | null;
  waterByDateMl?: Record<string, number>;
  referenceDate?: Date;
}): WeeklyNutritionSummary {
  const referenceDate = input.referenceDate ?? new Date();
  const dateKeys = getLastSevenDateKeys(referenceDate);
  const startDateKey = dateKeys[0];
  const endDateKey = dateKeys[dateKeys.length - 1];

  const targetCaloriesKcal = input.plan?.targetCalories ?? 2000;
  const targetProteinG = input.plan?.proteinG ?? 120;
  const targetFiberG = input.plan?.fiberG ?? 28;
  const targetWaterMl = Math.round((input.plan?.waterLiters ?? 2.5) * 1000);

  const logsByDate = new Map<string, NutritionLog[]>();
  for (const log of input.logs) {
    if (!log.dateKey) continue;
    const bucket = logsByDate.get(log.dateKey) || [];
    bucket.push(log);
    logsByDate.set(log.dateKey, bucket);
  }

  const days: DailyWeeklyNutritionPoint[] = dateKeys.map((dateKey, idx) => {
    const [y, m, d] = dateKey.split('-').map(Number);
    const dt = new Date(y, (m || 1) - 1, d || 1, 12, 0, 0);
    const dayLogs = logsByDate.get(dateKey) || [];
    const items = dayLogs.flatMap((l) => l.items || []);

    const caloriesKcal = Math.round(
      dayLogs.reduce((acc, l) => acc + Math.max(0, Number(l.totalCalories) || 0), 0)
    );
    const proteinG = roundOne(
      dayLogs.reduce((acc, l) => acc + Math.max(0, Number(l.totalProteinG) || 0), 0)
    );
    const carbsG = roundOne(
      dayLogs.reduce((acc, l) => acc + Math.max(0, Number(l.totalCarbsG) || 0), 0)
    );
    const fatG = roundOne(
      dayLogs.reduce((acc, l) => acc + Math.max(0, Number(l.totalFatG) || 0), 0)
    );
    const fiberG = roundOne(
      dayLogs.reduce((acc, l) => acc + Math.max(0, Number(l.totalFiberG) || 0), 0)
    );
    const waterMl = Math.max(0, Math.round(input.waterByDateMl?.[dateKey] || 0));

    const gentleScore = computeDailyGentleNutritionScore({
      caloriesKcal,
      proteinG,
      fiberG,
      waterMl,
      items,
      targets: {
        caloriesKcal: targetCaloriesKcal,
        proteinG: targetProteinG,
        fiberG: targetFiberG,
        waterMl: targetWaterMl,
      },
    });

    return {
      dateKey,
      weekdayShort: WEEKDAY_SHORT_ES[dt.getDay()],
      dayNumber: dt.getDate(),
      isToday: idx === dateKeys.length - 1,
      hasMeals: dayLogs.length > 0,
      mealsCount: dayLogs.length,
      caloriesKcal,
      proteinG,
      carbsG,
      fatG,
      fiberG,
      waterMl,
      gentleScore,
    };
  });

  const loggedDays = days.filter((d) => d.hasMeals);
  const loggedDaysCount = loggedDays.length;
  const consistencyPct = Math.round((loggedDaysCount / 7) * 100);
  const weekState: 'empty' | 'partial' | 'complete' =
    loggedDaysCount === 0 ? 'empty' : loggedDaysCount === 7 ? 'complete' : 'partial';

  const divisor = Math.max(1, loggedDaysCount);
  const avgCaloriesKcal =
    loggedDaysCount > 0
      ? Math.round(loggedDays.reduce((acc, d) => acc + d.caloriesKcal, 0) / divisor)
      : 0;
  const avgProteinG =
    loggedDaysCount > 0
      ? roundOne(loggedDays.reduce((acc, d) => acc + d.proteinG, 0) / divisor)
      : 0;
  const avgFiberG =
    loggedDaysCount > 0
      ? roundOne(loggedDays.reduce((acc, d) => acc + d.fiberG, 0) / divisor)
      : 0;
  const avgWaterMl =
    loggedDaysCount > 0
      ? Math.round(loggedDays.reduce((acc, d) => acc + d.waterMl, 0) / divisor)
      : 0;
  const avgGentleScore =
    loggedDaysCount > 0
      ? Math.round(loggedDays.reduce((acc, d) => acc + d.gentleScore.score, 0) / divisor)
      : 0;

  const proteinGoalDaysHit = days.filter(
    (d) => d.hasMeals && d.gentleScore.hitProteinGoal
  ).length;

  const overCalorieTargetDaysCount = days.filter(
    (d) => d.hasMeals && d.gentleScore.exceededCalories
  ).length;

  const avgProteinPts =
    loggedDaysCount > 0
      ? loggedDays.reduce((acc, d) => acc + d.gentleScore.pillars.protein.points, 0) / divisor
      : 0;
  const avgFiberPts =
    loggedDaysCount > 0
      ? loggedDays.reduce((acc, d) => acc + d.gentleScore.pillars.fiber.points, 0) / divisor
      : 0;
  const avgHydrationPts =
    loggedDaysCount > 0
      ? loggedDays.reduce((acc, d) => acc + d.gentleScore.pillars.hydration.points, 0) / divisor
      : 0;
  const avgVarietyPts =
    loggedDaysCount > 0
      ? loggedDays.reduce((acc, d) => acc + d.gentleScore.pillars.variety.points, 0) / divisor
      : 0;

  const weightTrend = computeWeeklyWeightTrend(
    input.weights || [],
    startDateKey,
    endDateKey
  );

  const weeklyRecommendation = buildSingleWeeklyRecommendation({
    weekState,
    loggedDaysCount,
    proteinGoalDaysHit,
    avgProteinPts,
    avgFiberPts,
    avgHydrationPts,
    avgVarietyPts,
  });

  return {
    startDateKey,
    endDateKey,
    weekState,
    loggedDaysCount,
    totalDays: 7,
    consistencyPct,
    avgCaloriesKcal,
    avgProteinG,
    avgFiberG,
    avgWaterMl,
    avgGentleScore,
    proteinGoalDaysHit,
    overCalorieTargetDaysCount,
    targetCaloriesKcal,
    targetProteinG,
    targetFiberG,
    targetWaterMl,
    days,
    todayPoint: days[days.length - 1],
    weightTrend,
    weeklyRecommendation,
  };
}
