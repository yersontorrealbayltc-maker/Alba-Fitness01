import type {
  AttendanceLog,
  DailyCheckInLog,
  HydrationLog,
  LiftLog,
  LiftMuscleGroup,
  NutritionLog,
  PostWorkoutFeeling,
  UserProfile,
  WeightLog,
} from '../types';
import type { MicronutrientSummaryItem } from '../types/futureIntegrations';
import {
  resolveConservativeStaticSkillStageIndex,
  STATIC_SKILL_PROGRESSIONS,
} from '../trainingEngine/staticSkillProgressions';
import {
  formatReadableDateEs,
  getCurrentWeekDates,
  getTodayKey,
  isCountableAttendanceLog,
  isCountableLiftLog,
  MONTH_NAMES_ES,
  normalizeExerciseKey,
  parseDateKey,
  toDateKey,
} from './fitnessUtils';
import { computeAdaptiveTdeeAndCalorieTarget } from './measurementsAndTdee';
import { computeEpley1Rm } from './progressiveOverloadEngine';
import {
  MUSCLE_REGION_IDS,
  MUSCLE_REGION_LABELS,
  MuscleRegionId,
} from './routineBuilderUtils';

function formatShortDateEs(dateKey: string): string {
  if (!dateKey || dateKey.length < 10) return dateKey;
  const d = parseDateKey(dateKey);
  const mon = MONTH_NAMES_ES[d.getMonth()]?.slice(0, 3).toLowerCase() || '';
  return `${d.getDate()} ${mon}`;
}

function addDaysToKey(dateKey: string, deltaDays: number): string {
  const dt = parseDateKey(dateKey);
  dt.setDate(dt.getDate() + deltaDays);
  return toDateKey(dt);
}

// ============================================================================
// 1. 1RM ESTIMADO AUTOMÁTICO Y GRÁFICA POR EJERCICIO CON FILTRO DE FECHAS
// ============================================================================

export type ExerciseChartMetric =
  | 'estimated1RmKg'
  | 'maxWeightKg'
  | 'totalVolumeKg'
  | 'maxReps';

export type ExerciseDateRangePreset = '4w' | '3m' | '1y' | 'all' | 'custom';

export interface FilteredExercisePoint {
  dateKey: string;
  shortLabel: string;
  fullDate: string;
  estimated1RmKg: number;
  maxWeightKg: number;
  totalVolumeKg: number;
  maxReps: number;
  setsCount: number;
  bestSetLabel: string;
  value: number;
}

export interface FilteredExerciseProgressResult {
  exerciseName: string;
  metric: ExerciseChartMetric;
  rangePreset: ExerciseDateRangePreset;
  startDateKey: string;
  endDateKey: string;
  points: FilteredExercisePoint[];
  startPoint: FilteredExercisePoint | null;
  endPoint: FilteredExercisePoint | null;
  bestValue: number;
  bestDateKey: string;
  latestEstimated1RmKg: number;
  bestEstimated1RmKg: number;
  deltaAbsolute: number | null;
  deltaPct: number | null;
}

export function resolveRangeWindow(
  preset: ExerciseDateRangePreset,
  todayKey: string,
  customStartKey?: string,
  customEndKey?: string
): { startKey: string; endKey: string } {
  if (preset === 'custom') {
    const start = customStartKey?.trim() || '';
    const end = customEndKey?.trim() || todayKey;
    if (start && end && start > end) {
      return { startKey: end, endKey: start };
    }
    return { startKey: start, endKey: end };
  }
  if (preset === '4w') {
    return { startKey: addDaysToKey(todayKey, -27), endKey: todayKey };
  }
  if (preset === '3m') {
    return { startKey: addDaysToKey(todayKey, -89), endKey: todayKey };
  }
  if (preset === '1y') {
    return { startKey: addDaysToKey(todayKey, -364), endKey: todayKey };
  }
  return { startKey: '', endKey: todayKey };
}

export function extractEffectiveSetsFromLiftLog(
  log: LiftLog,
  bodyweightKg?: number
): Array<{ weightKg: number; reps: number }> {
  const safeBw =
    typeof bodyweightKg === 'number' && Number.isFinite(bodyweightKg) && bodyweightKg >= 35
      ? bodyweightKg
      : 0;
  const rawSets =
    Array.isArray(log.setLogs) && log.setLogs.length > 0
      ? log.setLogs.filter((s) => s.completed !== false)
      : Array.from({ length: Math.max(1, log.sets || 1) }, () => ({
          weightKg: log.weightKg,
          reps: log.reps,
        }));

  return rawSets.map((s) => {
    const rawW = Number(s.weightKg) || 0;
    let effectiveWeight = rawW;
    if (log.loadType === 'weighted_bodyweight') {
      const added = Number(log.addedLoadKg ?? rawW) || 0;
      effectiveWeight = safeBw > 0 ? safeBw + added : added;
    } else if (log.loadType === 'assisted_bodyweight') {
      const assist = Number(log.assistanceKg ?? rawW) || 0;
      effectiveWeight = safeBw > 0 ? Math.max(0, safeBw - assist) : 0;
    } else if (log.loadType === 'bodyweight' && rawW === 0 && safeBw > 0) {
      effectiveWeight = Number((safeBw * 0.65).toFixed(1));
    }
    return {
      weightKg: Math.max(0, effectiveWeight),
      reps: Math.max(0, Math.round(Number(s.reps) || 0)),
    };
  });
}

export function computeFilteredExerciseProgress(params: {
  exerciseName: string;
  liftLogs: LiftLog[];
  metric: ExerciseChartMetric;
  rangePreset: ExerciseDateRangePreset;
  customStartKey?: string;
  customEndKey?: string;
  bodyweightKg?: number;
  referenceTodayKey?: string;
}): FilteredExerciseProgressResult {
  const todayKey = params.referenceTodayKey || getTodayKey();
  const key = normalizeExerciseKey(params.exerciseName);
  const { startKey, endKey } = resolveRangeWindow(
    params.rangePreset,
    todayKey,
    params.customStartKey,
    params.customEndKey
  );

  const matching = params.liftLogs
    .filter(isCountableLiftLog)
    .filter((l) => normalizeExerciseKey(l.exerciseName) === key)
    .filter((l) => {
      if (!l.dateKey) return false;
      if (startKey && l.dateKey < startKey) return false;
      if (endKey && l.dateKey > endKey) return false;
      return true;
    })
    .sort((a, b) => a.dateKey.localeCompare(b.dateKey));

  // Group by dateKey so multiple entries on the same day aggregate cleanly
  const byDate = new Map<
    string,
    {
      maxWeightKg: number;
      estimated1RmKg: number;
      totalVolumeKg: number;
      maxReps: number;
      setsCount: number;
      bestSetWeight: number;
      bestSetReps: number;
    }
  >();

  for (const log of matching) {
    const sets = extractEffectiveSetsFromLiftLog(log, params.bodyweightKg);
    const cur = byDate.get(log.dateKey) || {
      maxWeightKg: 0,
      estimated1RmKg: 0,
      totalVolumeKg: 0,
      maxReps: 0,
      setsCount: 0,
      bestSetWeight: 0,
      bestSetReps: 0,
    };

    for (const s of sets) {
      const e1rm = s.weightKg > 0 && s.reps > 0 ? computeEpley1Rm(s.weightKg, s.reps) : 0;
      if (s.weightKg > cur.maxWeightKg) cur.maxWeightKg = s.weightKg;
      if (e1rm > cur.estimated1RmKg) {
        cur.estimated1RmKg = e1rm;
        cur.bestSetWeight = s.weightKg;
        cur.bestSetReps = s.reps;
      } else if (cur.estimated1RmKg === 0 && s.reps > cur.bestSetReps) {
        cur.bestSetWeight = s.weightKg;
        cur.bestSetReps = s.reps;
      }
      if (s.reps > cur.maxReps) cur.maxReps = s.reps;
      cur.totalVolumeKg += s.weightKg * s.reps;
      cur.setsCount += 1;
    }
    byDate.set(log.dateKey, cur);
  }

  const getMetricValue = (pt: {
    estimated1RmKg: number;
    maxWeightKg: number;
    totalVolumeKg: number;
    maxReps: number;
  }) => {
    switch (params.metric) {
      case 'estimated1RmKg':
        return pt.estimated1RmKg;
      case 'maxWeightKg':
        return pt.maxWeightKg;
      case 'totalVolumeKg':
        return pt.totalVolumeKg;
      case 'maxReps':
        return pt.maxReps;
    }
  };

  const points: FilteredExercisePoint[] = Array.from(byDate.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([dateKey, agg]) => {
      const rounded = {
        estimated1RmKg: Number(agg.estimated1RmKg.toFixed(1)),
        maxWeightKg: Number(agg.maxWeightKg.toFixed(1)),
        totalVolumeKg: Math.round(agg.totalVolumeKg),
        maxReps: Math.round(agg.maxReps),
      };
      return {
        dateKey,
        shortLabel: formatShortDateEs(dateKey),
        fullDate: formatReadableDateEs(dateKey),
        ...rounded,
        setsCount: agg.setsCount,
        bestSetLabel:
          agg.bestSetWeight > 0
            ? `${Number(agg.bestSetWeight.toFixed(1))} kg × ${agg.bestSetReps}`
            : `${agg.bestSetReps} reps`,
        value: getMetricValue(rounded),
      };
    });

  const startPoint = points.length > 0 ? points[0] : null;
  const endPoint = points.length > 0 ? points[points.length - 1] : null;

  let bestValue = 0;
  let bestDateKey = '';
  let bestEstimated1RmKg = 0;
  for (const pt of points) {
    if (pt.value >= bestValue && pt.value > 0) {
      bestValue = pt.value;
      bestDateKey = pt.dateKey;
    }
    if (pt.estimated1RmKg > bestEstimated1RmKg) {
      bestEstimated1RmKg = pt.estimated1RmKg;
    }
  }

  const deltaAbsolute =
    points.length >= 2 && startPoint && endPoint
      ? Number((endPoint.value - startPoint.value).toFixed(1))
      : null;

  const deltaPct =
    points.length >= 2 && startPoint && endPoint && startPoint.value > 0
      ? Number((((endPoint.value - startPoint.value) / startPoint.value) * 100).toFixed(1))
      : null;

  return {
    exerciseName: params.exerciseName,
    metric: params.metric,
    rangePreset: params.rangePreset,
    startDateKey: startPoint?.dateKey || startKey,
    endDateKey: endPoint?.dateKey || endKey,
    points,
    startPoint,
    endPoint,
    bestValue,
    bestDateKey,
    latestEstimated1RmKg: endPoint?.estimated1RmKg || 0,
    bestEstimated1RmKg,
    deltaAbsolute,
    deltaPct,
  };
}

// ============================================================================
// 2. MAPA MUSCULAR CORPORAL SVG + ZONAS DE VOLUMEN SEMANAL EN PROGRESO
// ============================================================================

export type MuscleVolumeZone = 'sin_estimulo' | 'baja' | 'optima' | 'alta';

export interface MuscleRegionVolumeDetail {
  regionId: MuscleRegionId;
  label: string;
  primarySets: number;
  secondarySets: number;
  weeklyEffectiveSets: number;
  zone: MuscleVolumeZone;
  zoneLabel: string;
  colorHex: string;
  exercises: string[];
}

export interface MuscleGroupBarDatum {
  group: LiftMuscleGroup;
  weeklySets: number;
  zone: MuscleVolumeZone;
  colorHex: string;
}

export interface WeeklyMuscleZoneMapResult {
  windowDays: number;
  totalEffectiveSets: number;
  regions: MuscleRegionVolumeDetail[];
  regionById: Record<MuscleRegionId, MuscleRegionVolumeDetail>;
  muscleColors: Partial<Record<MuscleRegionId, string>>;
  muscleGroupBars: MuscleGroupBarDatum[];
  zoneCounts: Record<MuscleVolumeZone, number>;
  hasData: boolean;
}

export const VOLUME_ZONE_META: Record<
  MuscleVolumeZone,
  { label: string; shortLabel: string; rangeText: string; colorHex: string }
> = {
  sin_estimulo: {
    label: 'Sin registro',
    shortLabel: 'Sin dato',
    rangeText: '0 series/sem',
    colorHex: 'rgba(130, 138, 150, 0.24)',
  },
  baja: {
    label: 'Zona baja',
    shortLabel: 'Baja',
    rangeText: '1 – 5.9 series/sem',
    colorHex: '#38BDF8',
  },
  optima: {
    label: 'Zona óptima',
    shortLabel: 'Óptima',
    rangeText: '6 – 18 series/sem',
    colorHex: '#10B981',
  },
  alta: {
    label: 'Zona alta',
    shortLabel: 'Alta',
    rangeText: '> 18 series/sem',
    colorHex: '#F04E23',
  },
};

export function classifyWeeklyVolumeZone(weeklySets: number): MuscleVolumeZone {
  if (weeklySets <= 0) return 'sin_estimulo';
  if (weeklySets < 6) return 'baja';
  if (weeklySets <= 18) return 'optima';
  return 'alta';
}

function inferExerciseRegions(
  exerciseName: string,
  muscleGroup: LiftMuscleGroup
): { primary: MuscleRegionId[]; secondary: MuscleRegionId[] } {
  const n = normalizeExerciseKey(exerciseName);

  if (/press.*banca|pecho|apertura|cruces|flexion|push.?up|fondo.*pecho|dip/.test(n)) {
    return { primary: ['pecho'], secondary: ['triceps', 'hombros'] };
  }
  if (/dominad|jalon|pull.?up|chin.?up|remo|pulldown|front lever/.test(n)) {
    return { primary: ['dorsal'], secondary: ['biceps', 'trapecio', 'antebrazo'] };
  }
  if (/peso muerto|deadlift|hip thrust|puente.*gluteo/.test(n)) {
    return { primary: ['isquios', 'gluteo'], secondary: ['lumbar', 'antebrazo'] };
  }
  if (/sentadilla|squat|prensa|zancada|bulgara|extension.*cuadriceps/.test(n)) {
    return { primary: ['cuadriceps'], secondary: ['gluteo', 'aductores'] };
  }
  if (/curl.*femoral|isquio|rumano/.test(n)) {
    return { primary: ['isquios'], secondary: ['gluteo', 'lumbar'] };
  }
  if (/gemelo|pantorrilla|talon|calf/.test(n)) {
    return { primary: ['gemelos'], secondary: [] };
  }
  if (/press militar|hombro|elevacion.*lateral|pajaro|face pull|handstand|pino|planche/.test(n)) {
    return { primary: ['hombros'], secondary: ['triceps', 'trapecio'] };
  }
  if (/curl.*biceps|martillo|predicador|biceps/.test(n)) {
    return { primary: ['biceps'], secondary: ['antebrazo'] };
  }
  if (/triceps|frances|rompecraneos|fondos.*triceps|extension.*polea/.test(n)) {
    return { primary: ['triceps'], secondary: [] };
  }
  if (/plancha|abdom|crunch|l-sit|v-sit|manna|dragon flag|rueda|hollow/.test(n)) {
    return { primary: ['abdomen'], secondary: ['oblicuos'] };
  }
  if (/encogimiento|trapecio/.test(n)) {
    return { primary: ['trapecio'], secondary: ['antebrazo'] };
  }

  switch (muscleGroup) {
    case 'Pecho':
      return { primary: ['pecho'], secondary: ['triceps', 'hombros'] };
    case 'Espalda':
      return { primary: ['dorsal'], secondary: ['trapecio', 'biceps', 'lumbar'] };
    case 'Piernas':
      return { primary: ['cuadriceps', 'gluteo'], secondary: ['isquios', 'gemelos'] };
    case 'Hombros':
      return { primary: ['hombros'], secondary: ['triceps'] };
    case 'Brazos':
      return { primary: ['biceps', 'triceps'], secondary: ['antebrazo'] };
    case 'Core':
      return { primary: ['abdomen'], secondary: ['oblicuos', 'lumbar'] };
    case 'Full Body':
    default:
      return { primary: ['pecho', 'dorsal', 'cuadriceps'], secondary: ['hombros', 'abdomen'] };
  }
}

export function computeWeeklyMuscleZoneMap(
  liftLogs: LiftLog[],
  windowDays: 7 | 14 | 28 = 7,
  referenceTodayKey?: string
): WeeklyMuscleZoneMapResult {
  const todayKey = referenceTodayKey || getTodayKey();
  const startKey = addDaysToKey(todayKey, -(windowDays - 1));
  const weeksFactor = windowDays / 7;

  const primaryAcc = new Map<MuscleRegionId, number>();
  const secondaryAcc = new Map<MuscleRegionId, number>();
  const exercisesAcc = new Map<MuscleRegionId, Set<string>>();
  const groupAcc = new Map<LiftMuscleGroup, number>();

  for (const id of MUSCLE_REGION_IDS) {
    primaryAcc.set(id, 0);
    secondaryAcc.set(id, 0);
    exercisesAcc.set(id, new Set());
  }

  const validLogs = liftLogs
    .filter(isCountableLiftLog)
    .filter((l) => l.dateKey >= startKey && l.dateKey <= todayKey);

  for (const log of validLogs) {
    const completedSets =
      Array.isArray(log.setLogs) && log.setLogs.length > 0
        ? log.setLogs.filter((s) => s.completed !== false).length || Math.max(1, log.sets || 1)
        : Math.max(0, Math.round(log.sets || 0));
    if (completedSets <= 0) continue;

    const grp = log.muscleGroup || 'Full Body';
    groupAcc.set(grp, (groupAcc.get(grp) || 0) + completedSets);

    const { primary, secondary } = inferExerciseRegions(log.exerciseName, grp);
    for (const reg of primary) {
      primaryAcc.set(reg, (primaryAcc.get(reg) || 0) + completedSets);
      exercisesAcc.get(reg)?.add(log.exerciseName.trim());
    }
    for (const reg of secondary) {
      secondaryAcc.set(reg, (secondaryAcc.get(reg) || 0) + completedSets * 0.5);
      exercisesAcc.get(reg)?.add(log.exerciseName.trim());
    }
  }

  const zoneCounts: Record<MuscleVolumeZone, number> = {
    sin_estimulo: 0,
    baja: 0,
    optima: 0,
    alta: 0,
  };
  const muscleColors: Partial<Record<MuscleRegionId, string>> = {};
  const regionById = {} as Record<MuscleRegionId, MuscleRegionVolumeDetail>;
  let totalEffectiveSets = 0;

  const regions: MuscleRegionVolumeDetail[] = MUSCLE_REGION_IDS.map((regionId) => {
    const pRaw = primaryAcc.get(regionId) || 0;
    const sRaw = secondaryAcc.get(regionId) || 0;
    const primarySets = Number((pRaw / weeksFactor).toFixed(1));
    const secondarySets = Number((sRaw / weeksFactor).toFixed(1));
    const weeklyEffectiveSets = Number(((pRaw + sRaw) / weeksFactor).toFixed(1));
    const zone = classifyWeeklyVolumeZone(weeklyEffectiveSets);
    const meta = VOLUME_ZONE_META[zone];

    zoneCounts[zone] += 1;
    if (zone !== 'sin_estimulo') {
      muscleColors[regionId] = meta.colorHex;
      totalEffectiveSets += primarySets;
    }

    const detail: MuscleRegionVolumeDetail = {
      regionId,
      label: MUSCLE_REGION_LABELS[regionId],
      primarySets,
      secondarySets,
      weeklyEffectiveSets,
      zone,
      zoneLabel: meta.label,
      colorHex: meta.colorHex,
      exercises: Array.from(exercisesAcc.get(regionId) || []).slice(0, 5),
    };
    regionById[regionId] = detail;
    return detail;
  });

  const mainGroups: LiftMuscleGroup[] = ['Pecho', 'Espalda', 'Piernas', 'Hombros', 'Brazos', 'Core'];
  const muscleGroupBars: MuscleGroupBarDatum[] = mainGroups.map((group) => {
    const weeklySets = Number(((groupAcc.get(group) || 0) / weeksFactor).toFixed(1));
    const zone = classifyWeeklyVolumeZone(weeklySets);
    return {
      group,
      weeklySets,
      zone,
      colorHex: zone === 'sin_estimulo' ? '#52525B' : VOLUME_ZONE_META[zone].colorHex,
    };
  });

  return {
    windowDays,
    totalEffectiveSets: Number(totalEffectiveSets.toFixed(1)),
    regions: [...regions].sort((a, b) => b.weeklyEffectiveSets - a.weeklyEffectiveSets),
    regionById,
    muscleColors,
    muscleGroupBars,
    zoneCounts,
    hasData: validLogs.length > 0,
  };
}

// ============================================================================
// 3. PROGRESO DE HABILIDADES DE CALISTENIA (PROGRESIONES + CURVAS)
// ============================================================================

export type CalisthenicsSkillId =
  | 'planche'
  | 'front_lever'
  | 'back_lever'
  | 'handstand'
  | 'muscle_up'
  | 'l_sit_manna';

export interface CalisthenicsSkillPoint {
  dateKey: string;
  shortLabel: string;
  holdSeconds: number;
  reps: number;
  progressionName: string;
  stageIndex: number;
}

export interface CalisthenicsSkillProgressItem {
  id: CalisthenicsSkillId;
  name: string;
  metricMode: 'hold' | 'reps';
  stages: string[];
  currentStageIndex: number; // -1 if no logs
  currentStageLabel: string;
  bestHoldSeconds: number;
  bestReps: number;
  sessionsCount: number;
  lastDateKey: string | null;
  progressPct: number;
  series: CalisthenicsSkillPoint[];
}

interface SkillBlueprint {
  id: CalisthenicsSkillId;
  name: string;
  metricMode: 'hold' | 'reps';
  keywords: string[];
  stages: Array<{ label: string; regex: RegExp }>;
}

const CALISTHENICS_SKILL_BLUEPRINTS: SkillBlueprint[] = [
  {
    id: 'planche',
    name: STATIC_SKILL_PROGRESSIONS.skill_full_planche.shortName,
    metricMode: 'hold',
    keywords: ['planche', 'frog stand', 'pseudo planche'],
    stages: STATIC_SKILL_PROGRESSIONS.skill_full_planche.stages.map((stage) => ({
      label: stage.shortLabel,
      regex: new RegExp(
        stage.aliases.map((a) => a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'),
        'i'
      ),
    })),
  },
  {
    id: 'front_lever',
    name: STATIC_SKILL_PROGRESSIONS.skill_front_lever.shortName,
    metricMode: 'hold',
    keywords: ['front lever', 'tuck front', 'adv front', 'straddle front', 'half lay front', 'one leg front'],
    stages: STATIC_SKILL_PROGRESSIONS.skill_front_lever.stages.map((stage) => ({
      label: stage.shortLabel,
      regex: new RegExp(
        stage.aliases.map((a) => a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'),
        'i'
      ),
    })),
  },
  {
    id: 'handstand',
    name: 'Handstand (Pino)',
    metricMode: 'hold',
    keywords: ['handstand', 'pino', 'parada de manos', 'wall walk', 'hspu'],
    stages: [
      { label: 'Wall Walk / Pared', regex: /wall|pared/i },
      { label: 'Pecho a pared', regex: /pecho.*pared|chest.?to.?wall/i },
      { label: 'Equilibrio libre', regex: /libre|freestanding|handstand|pino/i },
      { label: 'HSPU / Flexión pino', regex: /hspu|flexion.*pino|push.?up/i },
      { label: 'One-Arm / Press', regex: /one.?arm|una mano|press.*handstand/i },
    ],
  },
  {
    id: 'back_lever',
    name: 'Back Lever',
    metricMode: 'hold',
    keywords: ['back lever', 'skin the cat', 'german hang'],
    stages: [
      { label: 'German Hang / Skin the Cat', regex: /german|skin the cat/i },
      { label: 'Tuck Back Lever', regex: /tuck/i },
      { label: 'Adv. Tuck Back Lever', regex: /adv|advanced/i },
      { label: 'Straddle Back Lever', regex: /straddle/i },
      { label: 'Full Back Lever', regex: /full/i },
    ],
  },
  {
    id: 'muscle_up',
    name: 'Muscle-Up',
    metricMode: 'reps',
    keywords: ['muscle-up', 'muscle up', 'high pull', 'dominada explosiva'],
    stages: [
      { label: 'Dominada explosiva / High Pull', regex: /high pull|explosiv|asistid|banda/i },
      { label: 'Muscle-Up con kip', regex: /kip|impulso/i },
      { label: 'Muscle-Up estricto', regex: /estricto|strict|muscle.?up/i },
      { label: 'Muscle-Up lento / anillas', regex: /lento|slow|anilla|ring/i },
      { label: 'Muscle-Up lastrado', regex: /lastrad|weighted|\+/i },
    ],
  },
  {
    id: 'l_sit_manna',
    name: 'L-Sit / V-Sit / Manna',
    metricMode: 'hold',
    keywords: ['l-sit', 'l sit', 'v-sit', 'v sit', 'manna'],
    stages: [
      { label: 'Tuck L-Sit', regex: /tuck/i },
      { label: 'L-Sit completo', regex: /l.?sit/i },
      { label: 'V-Sit', regex: /v.?sit/i },
      { label: 'Manna', regex: /manna/i },
    ],
  },
];

function detectStageIndex(blueprint: SkillBlueprint, text: string): number {
  if (blueprint.id === 'planche') {
    return resolveConservativeStaticSkillStageIndex('skill_full_planche', text);
  }
  if (blueprint.id === 'front_lever') {
    return resolveConservativeStaticSkillStageIndex('skill_front_lever', text);
  }
  let detected = 0;
  for (let idx = 0; idx < blueprint.stages.length; idx += 1) {
    if (blueprint.stages[idx].regex.test(text)) {
      detected = idx;
    }
  }
  return detected;
}

export function computeCalisthenicsSkillProgress(
  liftLogs: LiftLog[]
): {
  skills: CalisthenicsSkillProgressItem[];
  trackedCount: number;
  totalSkillSessions: number;
} {
  const validLogs = liftLogs
    .filter(isCountableLiftLog)
    .sort((a, b) => a.dateKey.localeCompare(b.dateKey));

  let trackedCount = 0;
  const sessionDateSet = new Set<string>();

  const skills: CalisthenicsSkillProgressItem[] = CALISTHENICS_SKILL_BLUEPRINTS.map((bp) => {
    const matched = validLogs.filter((log) => {
      const text = normalizeExerciseKey(`${log.exerciseName} ${log.notes || ''}`);
      return bp.keywords.some((kw) => text.includes(kw));
    });

    if (matched.length === 0) {
      return {
        id: bp.id,
        name: bp.name,
        metricMode: bp.metricMode,
        stages: bp.stages.map((s) => s.label),
        currentStageIndex: -1,
        currentStageLabel: 'Sin registro',
        bestHoldSeconds: 0,
        bestReps: 0,
        sessionsCount: 0,
        lastDateKey: null,
        progressPct: 0,
        series: [],
      };
    }

    trackedCount += 1;
    let highestStage = 0;
    let bestHoldSeconds = 0;
    let bestReps = 0;
    let lastDateKey: string | null = null;
    const dates = new Set<string>();
    const byDate = new Map<string, CalisthenicsSkillPoint>();

    for (const log of matched) {
      dates.add(log.dateKey);
      sessionDateSet.add(`${bp.id}:${log.dateKey}`);
      if (!lastDateKey || log.dateKey > lastDateKey) lastDateKey = log.dateKey;

      const stageIdx = detectStageIndex(bp, `${log.exerciseName} ${log.notes || ''}`);
      if (stageIdx > highestStage) highestStage = stageIdx;

      const maxSetHold = (log.setLogs || []).reduce(
        (m, s) => Math.max(m, Number(s.durationSeconds) || 0),
        0
      );
      const holdSec = Math.max(Number(log.durationSeconds) || 0, maxSetHold);
      const maxSetReps = (log.setLogs || []).reduce(
        (m, s) => Math.max(m, Number(s.reps) || 0),
        0
      );
      const reps = Math.max(Number(log.reps) || 0, maxSetReps);

      if (holdSec > bestHoldSeconds) bestHoldSeconds = holdSec;
      if (reps > bestReps) bestReps = reps;

      const prev = byDate.get(log.dateKey);
      if (
        !prev ||
        (bp.metricMode === 'hold' ? holdSec >= prev.holdSeconds : reps >= prev.reps)
      ) {
        byDate.set(log.dateKey, {
          dateKey: log.dateKey,
          shortLabel: formatShortDateEs(log.dateKey),
          holdSeconds: holdSec,
          reps,
          progressionName: log.exerciseName.trim(),
          stageIndex: stageIdx,
        });
      }
    }

    const progressPct = Math.round(((highestStage + 1) / bp.stages.length) * 100);
    return {
      id: bp.id,
      name: bp.name,
      metricMode: bp.metricMode,
      stages: bp.stages.map((s) => s.label),
      currentStageIndex: highestStage,
      currentStageLabel: bp.stages[highestStage]?.label || bp.name,
      bestHoldSeconds,
      bestReps,
      sessionsCount: dates.size,
      lastDateKey,
      progressPct,
      series: Array.from(byDate.values()).sort((a, b) => a.dateKey.localeCompare(b.dateKey)),
    };
  });

  return {
    skills,
    trackedCount,
    totalSkillSessions: sessionDateSet.size,
  };
}

// ============================================================================
// 4. CARGA SEMANAL (RPE × MINUTOS) VS. PROMEDIO RECIENTE
// ============================================================================

export interface WeeklyLoadBucket {
  weekStartKey: string;
  label: string;
  rangeLabel: string;
  loadUnits: number;
  sessionsCount: number;
  ratedSessionsCount: number;
  totalMinutes: number;
  avgRpe: number | null;
  status: 'sin_datos' | 'ligera' | 'optima' | 'alta';
}

export interface WeeklyTrainingLoadResult {
  buckets: WeeklyLoadBucket[];
  currentWeekLoad: number;
  averageLoad: number;
  deltaVsAveragePct: number | null;
  currentStatus: 'sin_datos' | 'ligera' | 'optima' | 'alta';
  guidanceText: string;
  unratedSessionsCount: number;
  hasData: boolean;
}

const FEELING_TO_RPE: Record<PostWorkoutFeeling, number> = {
  ligero: 5.5,
  optimo: 7,
  exigente: 8.5,
  fatigado: 9,
};

export function computeWeeklyTrainingLoad(
  attendanceLogs: AttendanceLog[],
  liftLogs: LiftLog[],
  weeksCount = 6,
  referenceTodayKey?: string
): WeeklyTrainingLoadResult {
  const todayKey = referenceTodayKey || getTodayKey();
  const todayDate = parseDateKey(todayKey);
  const mondayOffset = (todayDate.getDay() + 6) % 7;
  const currentMonday = new Date(
    todayDate.getFullYear(),
    todayDate.getMonth(),
    todayDate.getDate() - mondayOffset,
    12,
    0,
    0
  );

  // Build average logged RPE per dateKey from liftLogs
  const rpeByDate = new Map<string, number>();
  const rpeBuckets = new Map<string, number[]>();
  for (const lift of liftLogs.filter(isCountableLiftLog)) {
    const vals: number[] = [];
    if (typeof lift.rpe === 'number' && lift.rpe >= 1 && lift.rpe <= 10) {
      vals.push(lift.rpe);
    }
    for (const s of lift.setLogs || []) {
      if (typeof s.rpe === 'number' && s.rpe >= 1 && s.rpe <= 10) {
        vals.push(s.rpe);
      }
    }
    if (vals.length > 0) {
      const existing = rpeBuckets.get(lift.dateKey) || [];
      rpeBuckets.set(lift.dateKey, [...existing, ...vals]);
    }
  }
  rpeBuckets.forEach((vals, dk) => {
    const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
    rpeByDate.set(dk, Number(avg.toFixed(1)));
  });

  const validAttendance = attendanceLogs.filter(isCountableAttendanceLog);
  let unratedSessionsCount = 0;

  const rawBuckets: Array<Omit<WeeklyLoadBucket, 'status'>> = [];
  for (let w = weeksCount - 1; w >= 0; w -= 1) {
    const start = new Date(
      currentMonday.getFullYear(),
      currentMonday.getMonth(),
      currentMonday.getDate() - w * 7,
      12,
      0,
      0
    );
    const end = new Date(
      start.getFullYear(),
      start.getMonth(),
      start.getDate() + 6,
      12,
      0,
      0
    );
    const startKey = toDateKey(start);
    const endKey = toDateKey(end);

    const weekSessions = validAttendance.filter(
      (l) => l.dateKey >= startKey && l.dateKey <= endKey
    );

    let loadSum = 0;
    let totalMinutes = 0;
    let ratedSessions = 0;
    let rpeSum = 0;

    for (const session of weekSessions) {
      const mins = Math.max(0, Number(session.durationMinutes) || 0);
      totalMinutes += mins;
      const loggedRpe = rpeByDate.get(session.dateKey);
      const feelingRpe =
        session.feeling && session.feeling in FEELING_TO_RPE
          ? FEELING_TO_RPE[session.feeling as PostWorkoutFeeling]
          : undefined;
      const effectiveRpe = loggedRpe ?? feelingRpe;
      if (effectiveRpe !== undefined && mins > 0) {
        loadSum += mins * effectiveRpe;
        rpeSum += effectiveRpe;
        ratedSessions += 1;
      } else if (mins > 0) {
        unratedSessionsCount += 1;
      }
    }

    rawBuckets.push({
      weekStartKey: startKey,
      label: w === 0 ? 'Esta sem.' : formatShortDateEs(startKey),
      rangeLabel: `${formatShortDateEs(startKey)} – ${formatShortDateEs(endKey)}`,
      loadUnits: Math.round(loadSum),
      sessionsCount: weekSessions.length,
      ratedSessionsCount: ratedSessions,
      totalMinutes,
      avgRpe: ratedSessions > 0 ? Number((rpeSum / ratedSessions).toFixed(1)) : null,
    });
  }

  const priorNonZero = rawBuckets.slice(0, -1).filter((b) => b.loadUnits > 0);
  const allNonZero = rawBuckets.filter((b) => b.loadUnits > 0);
  const baselinePool = priorNonZero.length > 0 ? priorNonZero : allNonZero;
  const averageLoad =
    baselinePool.length > 0
      ? Math.round(baselinePool.reduce((s, b) => s + b.loadUnits, 0) / baselinePool.length)
      : 0;

  const classifyLoad = (loadUnits: number): WeeklyLoadBucket['status'] => {
    if (loadUnits <= 0) return 'sin_datos';
    if (averageLoad <= 0) return 'optima';
    const ratio = loadUnits / averageLoad;
    if (ratio < 0.75) return 'ligera';
    if (ratio > 1.3) return 'alta';
    return 'optima';
  };

  const buckets: WeeklyLoadBucket[] = rawBuckets.map((b) => ({
    ...b,
    status: classifyLoad(b.loadUnits),
  }));

  const currentBucket = buckets[buckets.length - 1];
  const currentWeekLoad = currentBucket?.loadUnits || 0;
  const deltaVsAveragePct =
    averageLoad > 0 && currentWeekLoad > 0
      ? Math.round(((currentWeekLoad - averageLoad) / averageLoad) * 100)
      : null;
  const currentStatus = currentBucket?.status || 'sin_datos';

  let guidanceText =
    'Registra duración y RPE (o sensación post-entreno) para estimar tu carga semanal interna (RPE × min).';
  if (currentStatus === 'ligera') {
    guidanceText =
      'Semana más ligera que tu promedio reciente: útil para descargar o recuperar antes de subir volumen.';
  } else if (currentStatus === 'optima') {
    guidanceText =
      'Carga dentro de tu rango habitual de trabajo: buen equilibrio entre estímulo y recuperación.';
  } else if (currentStatus === 'alta') {
    guidanceText =
      'Carga por encima de tu promedio (+30%): vigila sueño, energía y molestias en tu chequeo diario.';
  }

  return {
    buckets,
    currentWeekLoad,
    averageLoad,
    deltaVsAveragePct,
    currentStatus,
    guidanceText,
    unratedSessionsCount,
    hasData: allNonZero.length > 0,
  };
}

// ============================================================================
// 5. CHEQUEO DIARIO 30s + SUEÑO MANUAL CRUZADO CON RENDIMIENTO
// ============================================================================

export interface WellnessPerformancePoint {
  dateKey: string;
  shortLabel: string;
  energy: number | null; // 1..5
  sleepQuality: number | null; // 1..5
  sleepHours: number | null;
  soreness: number | null; // 1..5
  stress: number | null; // 1..5
  sessionMinutes: number | null;
  sessionVolumeSets: number | null;
  performanceScore: number | null; // 1..5 normalized from real session duration/sets/feeling
}

export interface WellnessPerformanceSummary {
  series: WellnessPerformancePoint[];
  checkInsCount: number;
  pairedTrainingDays: number;
  avgEnergy: number | null;
  avgSleepHours: number | null;
  avgSleepQuality: number | null;
  avgSoreness: number | null;
  avgStress: number | null;
  insightText: string;
}

export function computeWellnessPerformanceSeries(
  checkIns: DailyCheckInLog[],
  attendanceLogs: AttendanceLog[],
  liftLogs: LiftLog[],
  windowDays = 14,
  referenceTodayKey?: string
): WellnessPerformanceSummary {
  const todayKey = referenceTodayKey || getTodayKey();
  const startKey = addDaysToKey(todayKey, -(windowDays - 1));

  const checkInByDate = new Map(
    checkIns
      .filter((c) => c.dateKey >= startKey && c.dateKey <= todayKey)
      .map((c) => [c.dateKey, c])
  );
  const attendanceByDate = new Map(
    attendanceLogs
      .filter(isCountableAttendanceLog)
      .filter((l) => l.dateKey >= startKey && l.dateKey <= todayKey)
      .map((l) => [l.dateKey, l])
  );

  const setsByDate = new Map<string, number>();
  for (const lift of liftLogs.filter(isCountableLiftLog)) {
    if (lift.dateKey < startKey || lift.dateKey > todayKey) continue;
    const sets = Math.max(1, lift.sets || 1);
    setsByDate.set(lift.dateKey, (setsByDate.get(lift.dateKey) || 0) + sets);
  }

  const allDates = Array.from(
    new Set([
      ...checkInByDate.keys(),
      ...attendanceByDate.keys(),
      ...setsByDate.keys(),
    ])
  ).sort((a, b) => a.localeCompare(b));

  const series: WellnessPerformancePoint[] = allDates.map((dateKey) => {
    const ci = checkInByDate.get(dateKey);
    const att = attendanceByDate.get(dateKey);
    const sets = setsByDate.get(dateKey) ?? null;

    let performanceScore: number | null = null;
    if (att || (sets !== null && sets > 0)) {
      const mins = att?.durationMinutes || 0;
      const baseFromMins = mins >= 60 ? 4.4 : mins >= 40 ? 3.8 : mins >= 20 ? 3.2 : 2.6;
      const feelingBonus =
        att?.feeling === 'optimo'
          ? 0.5
          : att?.feeling === 'exigente'
          ? 0.3
          : att?.feeling === 'fatigado'
          ? -0.5
          : 0;
      const setsBonus = sets && sets >= 12 ? 0.3 : 0;
      performanceScore = Number(
        Math.max(1, Math.min(5, baseFromMins + feelingBonus + setsBonus)).toFixed(1)
      );
    }

    return {
      dateKey,
      shortLabel: formatShortDateEs(dateKey),
      energy: ci ? ci.energy : null,
      sleepQuality: ci ? ci.sleepQuality : null,
      sleepHours: ci && typeof ci.sleepHours === 'number' ? ci.sleepHours : null,
      soreness: ci ? ci.soreness : null,
      stress: ci ? ci.stress : null,
      sessionMinutes: att ? att.durationMinutes : null,
      sessionVolumeSets: sets,
      performanceScore,
    };
  });

  const validCheckIns = Array.from(checkInByDate.values());
  const avg = (nums: number[]) =>
    nums.length > 0
      ? Number((nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(1))
      : null;

  const avgEnergy = avg(validCheckIns.map((c) => c.energy));
  const avgSleepQuality = avg(validCheckIns.map((c) => c.sleepQuality));
  const avgSleepHours = avg(
    validCheckIns
      .map((c) => c.sleepHours)
      .filter((h): h is number => typeof h === 'number' && Number.isFinite(h) && h > 0)
  );
  const avgSoreness = avg(validCheckIns.map((c) => c.soreness));
  const avgStress = avg(validCheckIns.map((c) => c.stress));

  const paired = series.filter(
    (p) => p.energy !== null && p.performanceScore !== null
  );

  let insightText =
    'Completa al menos 3 días con chequeo diario y sesión entrenada para cruzar tu sueño/energía con tu rendimiento real.';
  if (paired.length >= 3) {
    const goodSleepDays = paired.filter((p) => (p.sleepHours ?? 0) >= 7 || (p.sleepQuality ?? 0) >= 4);
    const lowSleepDays = paired.filter((p) => (p.sleepHours !== null && p.sleepHours < 7) || (p.sleepQuality !== null && p.sleepQuality <= 2));
    if (goodSleepDays.length > 0 && lowSleepDays.length > 0) {
      const goodAvg =
        goodSleepDays.reduce((s, p) => s + (p.performanceScore || 0), 0) / goodSleepDays.length;
      const lowAvg =
        lowSleepDays.reduce((s, p) => s + (p.performanceScore || 0), 0) / lowSleepDays.length;
      const diff = Number((goodAvg - lowAvg).toFixed(1));
      insightText =
        diff > 0.2
          ? `En tus últimos ${paired.length} días emparejados, tu rendimiento fue +${diff} pts mayor cuando descansaste bien (≥ 7 h o sueño 4–5/5).`
          : `En ${paired.length} días emparejados mantienes un rendimiento estable independientemente de las variaciones de sueño.`;
    } else {
      insightText = `Llevas ${paired.length} días emparejados entre chequeo diario y entrenamientos: energía media ${avgEnergy ?? '—'}/5${
        avgSleepHours !== null ? ` y sueño ${avgSleepHours} h` : ''
      }.`;
    }
  }

  return {
    series,
    checkInsCount: validCheckIns.length,
    pairedTrainingDays: paired.length,
    avgEnergy,
    avgSleepHours,
    avgSleepQuality,
    avgSoreness,
    avgStress,
    insightText,
  };
}

// ============================================================================
// 6. PESO SUAVIZADO (EWMA) + META CON FECHA ESTIMADA
// ============================================================================

export interface SmoothedWeightPoint {
  dateKey: string;
  shortLabel: string;
  fullDate: string;
  rawWeightKg: number;
  smoothedWeightKg: number;
  notes?: string;
}

export interface SmoothedWeightGoalProjection {
  points: SmoothedWeightPoint[];
  latestRawKg: number | null;
  latestSmoothedKg: number | null;
  startWeightKg: number | null;
  targetWeightKg: number | null;
  remainingKg: number | null;
  progressPct: number | null;
  weeklyRateKg: number | null;
  estimatedDateKey: string | null;
  weeksRemaining: number | null;
  adaptiveTdeeKcal: number | null;
  recommendedKcal: number | null;
  status: 'no_data' | 'no_goal' | 'goal_reached' | 'insufficient_trend' | 'on_track' | 'off_track';
  statusMessage: string;
}

export function computeSmoothedWeightAndGoal(params: {
  weights: WeightLog[];
  targetWeightKg?: number;
  profile?: UserProfile;
  nutritionLogs?: NutritionLog[];
  attendanceLogs?: AttendanceLog[];
  referenceTodayKey?: string;
}): SmoothedWeightGoalProjection {
  const todayKey = params.referenceTodayKey || getTodayKey();
  const sorted = [...params.weights]
    .filter((w) => typeof w.weightKg === 'number' && Number.isFinite(w.weightKg) && w.weightKg > 0)
    .sort((a, b) => a.dateKey.localeCompare(b.dateKey));

  const target =
    typeof params.targetWeightKg === 'number' &&
    Number.isFinite(params.targetWeightKg) &&
    params.targetWeightKg >= 25 &&
    params.targetWeightKg <= 300
      ? Number(params.targetWeightKg.toFixed(1))
      : null;

  if (sorted.length === 0) {
    return {
      points: [],
      latestRawKg: null,
      latestSmoothedKg: null,
      startWeightKg: null,
      targetWeightKg: target,
      remainingKg: null,
      progressPct: null,
      weeklyRateKg: null,
      estimatedDateKey: null,
      weeksRemaining: null,
      adaptiveTdeeKcal: null,
      recommendedKcal: null,
      status: 'no_data',
      statusMessage: 'Registra al menos 2 pesajes para activar la curva de peso suavizado.',
    };
  }

  // Exponential weighted moving average (alpha = 0.28)
  const alpha = 0.28;
  let running = sorted[0].weightKg;
  const points: SmoothedWeightPoint[] = sorted.map((w, idx) => {
    running = idx === 0 ? w.weightKg : alpha * w.weightKg + (1 - alpha) * running;
    return {
      dateKey: w.dateKey,
      shortLabel: formatShortDateEs(w.dateKey),
      fullDate: formatReadableDateEs(w.dateKey),
      rawWeightKg: Number(w.weightKg.toFixed(1)),
      smoothedWeightKg: Number(running.toFixed(1)),
      notes: w.notes,
    };
  });

  const first = points[0];
  const latest = points[points.length - 1];

  // Weekly trend rate from smoothed points over recent window (up to last 28 days or full span)
  let weeklyRateKg: number | null = null;
  if (points.length >= 2) {
    const recentCutoff = addDaysToKey(latest.dateKey, -28);
    const windowPts = points.filter((p) => p.dateKey >= recentCutoff);
    const anchor = windowPts.length >= 2 ? windowPts[0] : first;
    const spanDays = Math.max(
      1,
      Math.round(
        (parseDateKey(latest.dateKey).getTime() - parseDateKey(anchor.dateKey).getTime()) /
          86_400_000
      )
    );
    if (spanDays >= 5) {
      weeklyRateKg = Number(
        (((latest.smoothedWeightKg - anchor.smoothedWeightKg) / spanDays) * 7).toFixed(2)
      );
    }
  }

  let adaptiveTdeeKcal: number | null = null;
  let recommendedKcal: number | null = null;
  if (params.profile) {
    const adaptive = computeAdaptiveTdeeAndCalorieTarget(
      params.profile,
      sorted,
      params.nutritionLogs || [],
      params.attendanceLogs || []
    );
    adaptiveTdeeKcal = adaptive.estimatedTdeeKcal;
    recommendedKcal = adaptive.recommendedTargetKcal;
  }

  if (target === null) {
    return {
      points,
      latestRawKg: latest.rawWeightKg,
      latestSmoothedKg: latest.smoothedWeightKg,
      startWeightKg: first.rawWeightKg,
      targetWeightKg: null,
      remainingKg: null,
      progressPct: null,
      weeklyRateKg,
      estimatedDateKey: null,
      weeksRemaining: null,
      adaptiveTdeeKcal,
      recommendedKcal,
      status: 'no_goal',
      statusMessage: 'Define tu peso objetivo para estimar fecha de cumplimiento con tu ritmo real.',
    };
  }

  const remainingKg = Number((target - latest.smoothedWeightKg).toFixed(1));
  const absRemaining = Math.abs(remainingKg);

  // Progress % from start weight to target
  let progressPct: number | null = null;
  const totalSpan = target - first.rawWeightKg;
  if (Math.abs(totalSpan) >= 0.3) {
    const moved = latest.smoothedWeightKg - first.rawWeightKg;
    progressPct = Math.max(0, Math.min(100, Math.round((moved / totalSpan) * 100)));
  }

  if (absRemaining <= 0.3) {
    return {
      points,
      latestRawKg: latest.rawWeightKg,
      latestSmoothedKg: latest.smoothedWeightKg,
      startWeightKg: first.rawWeightKg,
      targetWeightKg: target,
      remainingKg: 0,
      progressPct: 100,
      weeklyRateKg,
      estimatedDateKey: todayKey,
      weeksRemaining: 0,
      adaptiveTdeeKcal,
      recommendedKcal,
      status: 'goal_reached',
      statusMessage: `Peso objetivo alcanzado (${target.toFixed(1)} kg en tendencia suavizada).`,
    };
  }

  if (weeklyRateKg === null) {
    return {
      points,
      latestRawKg: latest.rawWeightKg,
      latestSmoothedKg: latest.smoothedWeightKg,
      startWeightKg: first.rawWeightKg,
      targetWeightKg: target,
      remainingKg,
      progressPct,
      weeklyRateKg: null,
      estimatedDateKey: null,
      weeksRemaining: null,
      adaptiveTdeeKcal,
      recommendedKcal,
      status: 'insufficient_trend',
      statusMessage:
        'Registra pesajes en al menos 5 días distintos para proyectar una fecha estimada realista.',
    };
  }

  const movingTowardGoal =
    (remainingKg < 0 && weeklyRateKg < -0.05) || (remainingKg > 0 && weeklyRateKg > 0.05);

  if (!movingTowardGoal) {
    return {
      points,
      latestRawKg: latest.rawWeightKg,
      latestSmoothedKg: latest.smoothedWeightKg,
      startWeightKg: first.rawWeightKg,
      targetWeightKg: target,
      remainingKg,
      progressPct,
      weeklyRateKg,
      estimatedDateKey: null,
      weeksRemaining: null,
      adaptiveTdeeKcal,
      recommendedKcal,
      status: 'off_track',
      statusMessage:
        remainingKg < 0
          ? `Tu tendencia suavizada actual (${weeklyRateKg > 0 ? '+' : ''}${weeklyRateKg} kg/sem) aún no desciende hacia ${target.toFixed(1)} kg.`
          : `Tu tendencia suavizada actual (${weeklyRateKg > 0 ? '+' : ''}${weeklyRateKg} kg/sem) aún no asciende hacia ${target.toFixed(1)} kg.`,
    };
  }

  const rawWeeks = absRemaining / Math.abs(weeklyRateKg);
  const clampedWeeks = Math.min(104, Math.max(1, Math.round(rawWeeks)));
  const estimatedDateKey = addDaysToKey(todayKey, clampedWeeks * 7);

  return {
    points,
    latestRawKg: latest.rawWeightKg,
    latestSmoothedKg: latest.smoothedWeightKg,
    startWeightKg: first.rawWeightKg,
    targetWeightKg: target,
    remainingKg,
    progressPct,
    weeklyRateKg,
    estimatedDateKey,
    weeksRemaining: clampedWeeks,
    adaptiveTdeeKcal,
    recommendedKcal,
    status: 'on_track',
    statusMessage: `A tu ritmo suavizado (${weeklyRateKg > 0 ? '+' : ''}${weeklyRateKg} kg/sem), estimas llegar hacia ${formatReadableDateEs(estimatedDateKey)}.`,
  };
}

// ============================================================================
// 7. RESUMEN SEMANAL DE ACTIVIDAD Y PROGRESO + MICRONUTRIENTES HONESTOS
// ============================================================================

export interface WeeklyProgressDigest {
  sessionsThisWeek: number;
  sessionsPrevWeek: number;
  minutesThisWeek: number;
  setsThisWeek: number;
  weeklyLoadUnits: number;
  avgHydrationMl: number | null;
  hydrationDaysLogged: number;
  avgSleepHours: number | null;
  avgEnergy: number | null;
  vacationActiveToday: boolean;
}

export function computeWeeklyProgressDigest(params: {
  attendanceLogs: AttendanceLog[];
  liftLogs: LiftLog[];
  hydrationLogs: HydrationLog[];
  checkIns: DailyCheckInLog[];
  vacationActiveToday?: boolean;
  referenceTodayKey?: string;
}): WeeklyProgressDigest {
  const todayKey = params.referenceTodayKey || getTodayKey();
  const weekDates = getCurrentWeekDates();
  const weekStartKey = toDateKey(weekDates[0]);
  const weekEndKey = toDateKey(weekDates[6]);
  const prevStartKey = addDaysToKey(weekStartKey, -7);
  const prevEndKey = addDaysToKey(weekStartKey, -1);

  const validAtt = params.attendanceLogs.filter(isCountableAttendanceLog);
  const thisWeekAtt = validAtt.filter(
    (l) => l.dateKey >= weekStartKey && l.dateKey <= weekEndKey
  );
  const prevWeekAtt = validAtt.filter(
    (l) => l.dateKey >= prevStartKey && l.dateKey <= prevEndKey
  );

  const setsThisWeek = params.liftLogs
    .filter(isCountableLiftLog)
    .filter((l) => l.dateKey >= weekStartKey && l.dateKey <= weekEndKey)
    .reduce((sum, l) => sum + Math.max(0, l.sets || 0), 0);

  const loadSummary = computeWeeklyTrainingLoad(
    params.attendanceLogs,
    params.liftLogs,
    4,
    todayKey
  );

  const weekHydration = params.hydrationLogs.filter(
    (h) => h.dateKey >= weekStartKey && h.dateKey <= weekEndKey && h.waterMl > 0
  );
  const avgHydrationMl =
    weekHydration.length > 0
      ? Math.round(
          weekHydration.reduce((sum, h) => sum + h.waterMl, 0) / weekHydration.length
        )
      : null;

  const weekCheckIns = params.checkIns.filter(
    (c) => c.dateKey >= weekStartKey && c.dateKey <= weekEndKey
  );
  const sleepEntries = weekCheckIns
    .map((c) => c.sleepHours)
    .filter((h): h is number => typeof h === 'number' && Number.isFinite(h) && h > 0);
  const avgSleepHours =
    sleepEntries.length > 0
      ? Number((sleepEntries.reduce((a, b) => a + b, 0) / sleepEntries.length).toFixed(1))
      : null;
  const avgEnergy =
    weekCheckIns.length > 0
      ? Number(
          (
            weekCheckIns.reduce((sum, c) => sum + c.energy, 0) / weekCheckIns.length
          ).toFixed(1)
        )
      : null;

  return {
    sessionsThisWeek: thisWeekAtt.length,
    sessionsPrevWeek: prevWeekAtt.length,
    minutesThisWeek: thisWeekAtt.reduce((sum, l) => sum + (Number(l.durationMinutes) || 0), 0),
    setsThisWeek,
    weeklyLoadUnits: loadSummary.currentWeekLoad,
    avgHydrationMl,
    hydrationDaysLogged: weekHydration.length,
    avgSleepHours,
    avgEnergy,
    vacationActiveToday: Boolean(params.vacationActiveToday),
  };
}

export function computeKeyMicronutrientsSummary(
  nutritionLogs: NutritionLog[],
  dateKey?: string
): MicronutrientSummaryItem[] {
  const targetKey = dateKey || getTodayKey();
  const dayLogs = nutritionLogs.filter((n) => n.dateKey === targetKey);
  const sodiumSum = dayLogs.reduce((sum, l) => sum + (Number(l.totalSodiumMg) || 0), 0);
  const hasSodium = dayLogs.some((l) => typeof l.totalSodiumMg === 'number' && l.totalSodiumMg > 0);

  return [
    {
      id: 'sodium_mg',
      label: 'Sodio',
      unit: 'mg',
      loggedValue: hasSodium ? Math.round(sodiumSum) : null,
      referenceNote: 'Detectado desde comidas registradas con etiqueta o base verificada',
      status: hasSodium ? 'measured' : 'untracked',
    },
    {
      id: 'iron_mg',
      label: 'Hierro',
      unit: 'mg',
      loggedValue: null,
      referenceNote: 'Contrato listo para catálogo extendido o importación de analítica',
      status: 'untracked',
    },
    {
      id: 'vitamin_d_mcg',
      label: 'Vitamina D',
      unit: 'mcg',
      loggedValue: null,
      referenceNote: 'Sin medición registrada (nunca se inventa un 0)',
      status: 'untracked',
    },
    {
      id: 'calcium_mg',
      label: 'Calcio',
      unit: 'mg',
      loggedValue: null,
      referenceNote: 'Sin medición registrada',
      status: 'untracked',
    },
    {
      id: 'magnesium_mg',
      label: 'Magnesio',
      unit: 'mg',
      loggedValue: null,
      referenceNote: 'Sin medición registrada',
      status: 'untracked',
    },
    {
      id: 'potassium_mg',
      label: 'Potasio',
      unit: 'mg',
      loggedValue: null,
      referenceNote: 'Sin medición registrada',
      status: 'untracked',
    },
    {
      id: 'omega3_g',
      label: 'Omega-3',
      unit: 'g',
      loggedValue: null,
      referenceNote: 'Sin medición registrada',
      status: 'untracked',
    },
  ];
}
