import {
  AttendanceLog,
  ExecutedSetEntry,
  ExerciseLoadType,
  LiftLog,
  WorkoutRoutine,
} from '../types';
import { normalizeExerciseKey } from './fitnessUtils';

export interface RpeHumanEntry {
  rpe: number;
  rir: number;
  shortLabel: string;
  description: string;
  toneClass: string;
}

export const RPE_HUMAN_SCALE: readonly RpeHumanEntry[] = [
  {
    rpe: 6,
    rir: 4,
    shortLabel: 'Muy ligero (4+ RIR)',
    description: 'Calentamiento o técnica fluida; podrías hacer 4 o más repeticiones extra.',
    toneClass: 'text-emerald-600 dark:text-emerald-400',
  },
  {
    rpe: 7,
    rir: 3,
    shortLabel: 'Moderado (~3 RIR)',
    description: 'Esfuerzo controlado; quedan unas 3 repeticiones buenas en reserva.',
    toneClass: 'text-emerald-600 dark:text-emerald-400',
  },
  {
    rpe: 7.5,
    rir: 2.5,
    shortLabel: 'Firme (2-3 RIR)',
    description: 'Serie sólida de acumulación; 2 a 3 repeticiones en recámara.',
    toneClass: 'text-sky-600 dark:text-sky-400',
  },
  {
    rpe: 8,
    rir: 2,
    shortLabel: 'Exigente (2 RIR)',
    description: 'Zona óptima de estímulo e hipertrofia; quedan 2 reps limpias.',
    toneClass: 'text-amber-600 dark:text-amber-400',
  },
  {
    rpe: 8.5,
    rir: 1.5,
    shortLabel: 'Muy exigente (1-2 RIR)',
    description: 'Últimas reps demandantes; 1 a 2 repeticiones antes del fallo técnico.',
    toneClass: 'text-amber-600 dark:text-amber-400',
  },
  {
    rpe: 9,
    rir: 1,
    shortLabel: 'Casi al límite (1 RIR)',
    description: 'Solo quedaba 1 repetición posible manteniendo buena técnica.',
    toneClass: 'text-orange-600 dark:text-orange-400',
  },
  {
    rpe: 9.5,
    rir: 0.5,
    shortLabel: 'Al filo (0-1 RIR)',
    description: 'Posible rep parcial extra, velocidad muy lenta.',
    toneClass: 'text-[#F04E23]',
  },
  {
    rpe: 10,
    rir: 0,
    shortLabel: 'Al fallo (0 RIR)',
    description: 'Esfuerzo máximo; no quedaba ninguna repetición extra.',
    toneClass: 'text-red-600 dark:text-red-400',
  },
] as const;

export function describeRpeHuman(rpe?: number): {
  label: string;
  rirLabel: string;
  description: string;
  toneClass: string;
} {
  if (typeof rpe !== 'number' || Number.isNaN(rpe)) {
    return {
      label: 'Sin esfuerzo registrado',
      rirLabel: 'RIR —',
      description: 'Selecciona tu esfuerzo percibido tras completar la serie.',
      toneClass: 'text-zinc-500 dark:text-zinc-400',
    };
  }
  const closest = RPE_HUMAN_SCALE.reduce((best, curr) =>
    Math.abs(curr.rpe - rpe) < Math.abs(best.rpe - rpe) ? curr : best
  );
  return {
    label: closest.shortLabel,
    rirLabel: `${closest.rir} RIR`,
    description: closest.description,
    toneClass: closest.toneClass,
  };
}

export interface PreviousSetBenchmark {
  setIndex: number;
  weightKg: number;
  reps: number;
  rpe?: number;
  dateKey: string;
}

export function getPreviousExercisePerformance(
  exerciseName: string,
  liftLogs: LiftLog[]
): {
  latestLog: LiftLog | null;
  bySetIndex: Record<number, PreviousSetBenchmark>;
  fallbackSummary: string;
} {
  const key = normalizeExerciseKey(exerciseName);
  if (!key) {
    return { latestLog: null, bySetIndex: {}, fallbackSummary: '—' };
  }
  const matches = liftLogs
    .filter((log) => normalizeExerciseKey(log.exerciseName) === key)
    .sort((a, b) => b.dateKey.localeCompare(a.dateKey));

  const latestLog = matches[0] ?? null;
  if (!latestLog) {
    return { latestLog: null, bySetIndex: {}, fallbackSummary: 'Sin previa' };
  }

  const bySetIndex: Record<number, PreviousSetBenchmark> = {};
  if (Array.isArray(latestLog.setLogs) && latestLog.setLogs.length > 0) {
    latestLog.setLogs.forEach((s, idx) => {
      const sIdx = typeof s.setIndex === 'number' ? s.setIndex : idx;
      const w =
        typeof s.addedLoadKg === 'number' && s.addedLoadKg > 0
          ? s.addedLoadKg
          : s.weightKg;
      bySetIndex[sIdx] = {
        setIndex: sIdx,
        weightKg: Number(w) || 0,
        reps: Number(s.reps) || 0,
        rpe: s.rpe,
        dateKey: latestLog.dateKey,
      };
    });
  } else {
    const setsCount = Math.max(1, Number(latestLog.sets) || 1);
    const w =
      typeof latestLog.addedLoadKg === 'number' && latestLog.addedLoadKg > 0
        ? latestLog.addedLoadKg
        : latestLog.weightKg;
    for (let i = 0; i < setsCount; i++) {
      bySetIndex[i] = {
        setIndex: i,
        weightKg: Number(w) || 0,
        reps: Number(latestLog.reps) || 0,
        rpe: latestLog.rpe,
        dateKey: latestLog.dateKey,
      };
    }
  }

  const baseWeight =
    typeof latestLog.addedLoadKg === 'number' && latestLog.addedLoadKg > 0
      ? latestLog.addedLoadKg
      : latestLog.weightKg;
  const fallbackSummary =
    baseWeight > 0
      ? `${baseWeight}kg × ${latestLog.reps}`
      : `${latestLog.reps} reps`;

  return { latestLog, bySetIndex, fallbackSummary };
}

export function computeEpley1Rm(weightKg: number, reps: number): number {
  const safeW = Math.max(0, Number(weightKg) || 0);
  const safeR = Math.max(0, Number(reps) || 0);
  if (safeW <= 0 || safeR <= 0) return 0;
  if (safeR === 1) return Number(safeW.toFixed(1));
  return Number((safeW * (1 + safeR / 30)).toFixed(1));
}

export interface InstantPrResult {
  isPr: boolean;
  kind: 'weight' | '1rm' | 'volume' | null;
  valueLabel: string;
  deltaLabel: string;
}

export function detectInstantSetPr(
  exerciseName: string,
  weightKg: number,
  reps: number,
  liftLogs: LiftLog[],
  loadType?: ExerciseLoadType
): InstantPrResult {
  const key = normalizeExerciseKey(exerciseName);
  const safeW = Math.max(0, Number(weightKg) || 0);
  const safeR = Math.max(0, Number(reps) || 0);
  if (!key || safeR <= 0 || (loadType !== 'bodyweight' && safeW <= 0 && safeR <= 0)) {
    return { isPr: false, kind: null, valueLabel: '', deltaLabel: '' };
  }

  const matching = liftLogs.filter((l) => normalizeExerciseKey(l.exerciseName) === key);
  if (matching.length === 0) {
    // First-ever logged set only triggers PR when weight or reps are meaningful
    if (safeW > 0 || safeR >= 5) {
      return {
        isPr: true,
        kind: safeW > 0 ? 'weight' : 'volume',
        valueLabel: safeW > 0 ? `${safeW}kg × ${safeR}` : `${safeR} reps`,
        deltaLabel: 'Primera marca',
      };
    }
    return { isPr: false, kind: null, valueLabel: '', deltaLabel: '' };
  }

  let prevMaxWeight = 0;
  let prevMax1Rm = 0;
  let prevMaxSetReps = 0;

  for (const log of matching) {
    const setsToCheck =
      Array.isArray(log.setLogs) && log.setLogs.length > 0
        ? log.setLogs
        : [{ weightKg: log.weightKg, reps: log.reps }];
    for (const s of setsToCheck) {
      const sw = Math.max(0, Number(s.weightKg) || 0);
      const sr = Math.max(0, Number(s.reps) || 0);
      if (sw > prevMaxWeight) prevMaxWeight = sw;
      if (sr > prevMaxSetReps) prevMaxSetReps = sr;
      const e1rm = computeEpley1Rm(sw, sr);
      if (e1rm > prevMax1Rm) prevMax1Rm = e1rm;
    }
  }

  if (loadType === 'bodyweight' && safeW === 0) {
    if (safeR > prevMaxSetReps) {
      return {
        isPr: true,
        kind: 'volume',
        valueLabel: `${safeR} reps`,
        deltaLabel: `+${safeR - prevMaxSetReps} reps`,
      };
    }
    return { isPr: false, kind: null, valueLabel: '', deltaLabel: '' };
  }

  if (safeW > prevMaxWeight) {
    return {
      isPr: true,
      kind: 'weight',
      valueLabel: `${safeW}kg × ${safeR}`,
      deltaLabel: `+${(safeW - prevMaxWeight).toFixed(1).replace(/\.0$/, '')}kg`,
    };
  }

  const curr1Rm = computeEpley1Rm(safeW, safeR);
  if (curr1Rm > prevMax1Rm && prevMax1Rm > 0) {
    return {
      isPr: true,
      kind: '1rm',
      valueLabel: `1RM est. ${curr1Rm}kg`,
      deltaLabel: `+${(curr1Rm - prevMax1Rm).toFixed(1).replace(/\.0$/, '')}kg 1RM`,
    };
  }

  return { isPr: false, kind: null, valueLabel: '', deltaLabel: '' };
}

function parseRepRangeMax(repSpec: string): number {
  const nums = String(repSpec || '').match(/\d+/g);
  if (!nums || nums.length === 0) return 10;
  const parsed = nums.map((n) => Number(n)).filter((n) => Number.isFinite(n) && n > 0);
  if (parsed.length === 0) return 10;
  return Math.max(...parsed);
}

function parseRepRangeMin(repSpec: string): number {
  const nums = String(repSpec || '').match(/\d+/g);
  if (!nums || nums.length === 0) return 8;
  const parsed = nums.map((n) => Number(n)).filter((n) => Number.isFinite(n) && n > 0);
  if (parsed.length === 0) return 8;
  return Math.min(...parsed);
}

export interface DoubleProgressionSuggestion {
  exerciseId: string;
  exerciseName: string;
  previousWeightKg: number;
  suggestedWeightKg: number;
  previousReps: string;
  suggestedReps: string;
  reason: string;
  readyToProgress: boolean;
}

export function computeDoubleProgressionSuggestions(
  routine: WorkoutRoutine,
  executedByExercise: Record<string, ExecutedSetEntry[]>,
  liftLogs: LiftLog[]
): DoubleProgressionSuggestion[] {
  const suggestions: DoubleProgressionSuggestion[] = [];

  for (const ex of routine.exercises) {
    const sets = (executedByExercise[ex.id] || []).filter((s) => s.completed);
    if (sets.length === 0) continue;

    const targetMinReps = parseRepRangeMin(ex.repRange || ex.reps);
    const targetMaxReps = parseRepRangeMax(ex.repRange || ex.reps);
    const avgWeight =
      sets.reduce((sum, s) => sum + (Number(s.weightKg) || 0), 0) / sets.length;
    const baseWeight = Number((avgWeight > 0 ? avgWeight : ex.weightKg || 0).toFixed(1));

    const allHitTopReps = sets.every((s) => (Number(s.reps) || 0) >= targetMaxReps);
    const rpeValues = sets
      .map((s) => s.rpe)
      .filter((r): r is number => typeof r === 'number' && Number.isFinite(r));
    const avgRpe =
      rpeValues.length > 0
        ? rpeValues.reduce((a, b) => a + b, 0) / rpeValues.length
        : 8;

    const isCompound = ['Pecho', 'Espalda', 'Piernas', 'Full Body'].includes(ex.muscleGroup);
    const stepKg = isCompound ? 2.5 : 1.25;

    if (ex.loadType === 'bodyweight' && baseWeight === 0) {
      if (allHitTopReps && avgRpe <= 8.5) {
        const nextMax = targetMaxReps + 2;
        suggestions.push({
          exerciseId: ex.id,
          exerciseName: ex.name,
          previousWeightKg: 0,
          suggestedWeightKg: 0,
          previousReps: ex.reps,
          suggestedReps: `${targetMinReps + 1}-${nextMax}`,
          reason: `Completaste ${targetMaxReps} reps en todas las series (RPE ${avgRpe.toFixed(1)}). Sube el rango o añade lastre.`,
          readyToProgress: true,
        });
      }
      continue;
    }

    if (allHitTopReps && avgRpe <= 8.5 && baseWeight > 0) {
      const nextWeight = Number((baseWeight + stepKg).toFixed(2));
      suggestions.push({
        exerciseId: ex.id,
        exerciseName: ex.name,
        previousWeightKg: baseWeight,
        suggestedWeightKg: nextWeight,
        previousReps: ex.reps,
        suggestedReps: `${targetMinReps}-${targetMaxReps}`,
        reason: `Alcanzaste ${targetMaxReps} reps en todas tus series con RPE ${avgRpe.toFixed(1)} (<= 8.5). Sube +${stepKg} kg.`,
        readyToProgress: true,
      });
    } else if (avgRpe >= 9.5 && baseWeight > 0) {
      const prevPerf = getPreviousExercisePerformance(ex.name, liftLogs);
      suggestions.push({
        exerciseId: ex.id,
        exerciseName: ex.name,
        previousWeightKg: baseWeight,
        suggestedWeightKg: baseWeight,
        previousReps: ex.reps,
        suggestedReps: ex.reps,
        reason: prevPerf.latestLog
          ? `RPE muy alto (${avgRpe.toFixed(1)}). Consolida ${baseWeight} kg antes de subir carga.`
          : `RPE elevado (${avgRpe.toFixed(1)}). Repite ${baseWeight} kg buscando más control.`,
        readyToProgress: false,
      });
    }
  }

  return suggestions;
}

export interface DailyRecoveryRecommendation {
  routine: WorkoutRoutine | null;
  readinessLabel: string;
  fatigueScore: number;
  reason: string;
  muscleRecoverySummary: Array<{
    muscle: string;
    hoursSinceLast: number;
    recoveryPct: number;
  }>;
}

const TRACKED_RECOVERY_MUSCLES = [
  'Pecho',
  'Espalda',
  'Piernas',
  'Hombros',
  'Brazos',
  'Core',
] as const;

export function recommendDailyRoutineByRecovery(
  routines: WorkoutRoutine[],
  logs: AttendanceLog[],
  liftLogs: LiftLog[],
  restDayCodes: string[] = [],
  nowDate: Date = new Date()
): DailyRecoveryRecommendation {
  const activeRoutines = routines.filter((r) => !r.archived);
  const nowMs = nowDate.getTime();

  const lastHitByMuscle = new Map<string, number>();
  for (const log of liftLogs) {
    const dt = new Date(`${log.dateKey}T12:00:00`).getTime();
    if (!Number.isFinite(dt)) continue;
    const prev = lastHitByMuscle.get(log.muscleGroup) ?? 0;
    if (dt > prev) lastHitByMuscle.set(log.muscleGroup, dt);
  }

  const muscleRecoverySummary = TRACKED_RECOVERY_MUSCLES.map((muscle) => {
    const lastMs = lastHitByMuscle.get(muscle);
    if (!lastMs) {
      return { muscle, hoursSinceLast: 120, recoveryPct: 100 };
    }
    const hours = Math.max(0, Math.round((nowMs - lastMs) / 3_600_000));
    // 72h typical full recovery baseline
    const recoveryPct = Math.min(100, Math.round((hours / 72) * 100));
    return { muscle, hoursSinceLast: hours, recoveryPct };
  });

  const sortedLogs = [...logs].sort((a, b) => b.dateKey.localeCompare(a.dateKey));
  const recent7dLogs = sortedLogs.filter((l) => {
    const dt = new Date(`${l.dateKey}T12:00:00`).getTime();
    return Number.isFinite(dt) && nowMs - dt <= 7 * 86_400_000;
  });
  const fatiguedRecent = recent7dLogs.some((l) => l.feeling === 'fatigado');
  const fatigueScore = Math.min(
    100,
    recent7dLogs.length * 14 + fatiguedBonus(fatiguedRecent)
  );

  const dayMap = ['D', 'L', 'M', 'X', 'J', 'V', 'S'];
  const todayCode = dayMap[nowDate.getDay()];

  if (restDayCodes.includes(todayCode) && activeRoutines.length > 0) {
    const mobilityRoutine =
      activeRoutines.find((r) => r.focus === 'mobility' || r.discipline === 'mobility') ??
      null;
    return {
      routine: mobilityRoutine,
      readinessLabel: 'Día de descanso programado',
      fatigueScore,
      reason: mobilityRoutine
        ? `Hoy (${todayCode}) es tu día de descanso. Te sugerimos solo movilidad suave (${mobilityRoutine.title}).`
        : `Hoy (${todayCode}) es tu día de descanso configurado para recuperar el sistema nervioso.`,
      muscleRecoverySummary,
    };
  }

  if (activeRoutines.length === 0) {
    return {
      routine: null,
      readinessLabel: 'Listo para empezar',
      fatigueScore,
      reason: 'Crea o genera tu primera rutina para recibir recomendación diaria según recuperación.',
      muscleRecoverySummary,
    };
  }

  const recoveryLookup = new Map<string, number>(
    muscleRecoverySummary.map((m) => [m.muscle, m.recoveryPct])
  );

  let bestRoutine = activeRoutines[0];
  let bestScore = -1;

  for (const routine of activeRoutines) {
    const scheduledBonus = routine.scheduledDays.includes(todayCode) ? 20 : 0;
    const muscles = routine.exercises.map((e) => e.muscleGroup);
    const avgRec =
      muscles.length > 0
        ? muscles.reduce((acc, m) => acc + (recoveryLookup.get(m) ?? 100), 0) / muscles.length
        : 90;
    const focusBoost =
      fatiguedRecent && (routine.focus === 'mobility' || routine.focus === 'cardio')
        ? 25
        : 0;
    const score = avgRec + scheduledBonus + focusBoost;
    if (score > bestScore) {
      bestScore = score;
      bestRoutine = routine;
    }
  }

  const readinessLabel =
    fatigueScore >= 75
      ? 'Fatiga acumulada · Carga moderada'
      : fatigueScore >= 40
      ? 'Recuperación óptima'
      : 'Frescura alta · Ideal para progresar';

  return {
    routine: bestRoutine,
    readinessLabel,
    fatigueScore,
    reason: `Recomendada por recuperación muscular actual y tu calendario (${bestRoutine.title}).`,
    muscleRecoverySummary,
  };
}

function fatiguedBonus(flag: boolean): number {
  return flag ? 22 : 0;
}

export interface DomainProgressionAdvice {
  domain: 'strength_hypertrophy' | 'calisthenics_bodyweight' | 'isometric_skill';
  dataProvenance: 'recorded' | 'unknown';
  status: 'progress' | 'consolidate' | 'deload_or_protect' | 'baseline_needed';
  headline: string;
  detail: string;
  targetSummary: string;
  suggestedWeightKg?: number;
  suggestedRepsOrSeconds?: string;
  plateauDetected: boolean;
}

export function computeDomainProgressionAdvice(params: {
  exerciseName: string;
  muscleGroup: string;
  repRange: string;
  loadType?: ExerciseLoadType;
  holdSeconds?: number;
  liftLogs: LiftLog[];
  reportedDiscomfort?: boolean;
  fatigueStatus?: 'fresh' | 'normal' | 'fatigued';
}): DomainProgressionAdvice {
  const key = normalizeExerciseKey(params.exerciseName);
  const isIsometric =
    params.loadType === 'isometric' ||
    (typeof params.holdSeconds === 'number' && params.holdSeconds > 0) ||
    /\b(isom[eé]trico|planche|front lever|back lever|handstand|pino|l-sit|v-sit|plancha|hold|aguante)\b/i.test(
      params.exerciseName
    );
  const isBodyweight = params.loadType === 'bodyweight' && !isIsometric;

  const domain: DomainProgressionAdvice['domain'] = isIsometric
    ? 'isometric_skill'
    : isBodyweight
    ? 'calisthenics_bodyweight'
    : 'strength_hypertrophy';

  if (params.reportedDiscomfort) {
    return {
      domain,
      dataProvenance: 'recorded',
      status: 'deload_or_protect',
      headline: 'Protección articular activa',
      detail:
        domain === 'isometric_skill'
          ? 'Reportaste molestia: regresa una palanca, acorta los aguantes un 25% y prioriza alineación sin dolor.'
          : 'Reportaste molestia: reduce la carga un 15–20% hoy o sustituye por una variante sin dolor.',
      targetSummary: 'Priorizar técnica limpia sin dolor (RPE ≤ 7)',
      plateauDetected: false,
    };
  }

  const history = params.liftLogs
    .filter((l) => normalizeExerciseKey(l.exerciseName) === key)
    .sort((a, b) => b.dateKey.localeCompare(a.dateKey));

  if (history.length === 0) {
    return {
      domain,
      dataProvenance: 'unknown',
      status: 'baseline_needed',
      headline: 'Primera referencia real pendiente',
      detail:
        domain === 'isometric_skill'
          ? 'Sin marcas previas registradas. Ejecuta 1–2 series técnicas controladas dejando 2s en reserva para fijar tu base real.'
          : domain === 'calisthenics_bodyweight'
          ? 'Sin historial previo en este movimiento. Registra tus repeticiones estrictas dejando 2 RIR; Alba calculará tu progresión a partir de hoy.'
          : 'Sin marcas previas registradas: Alba no inventa pesos. Elige una carga conservadora que te permita técnica limpia a ~2 RIR.',
      targetSummary:
        domain === 'isometric_skill'
          ? `${params.holdSeconds || 10}s limpios · 2s reserva`
          : `${params.repRange || '8-12'} reps · ~2 RIR`,
      plateauDetected: false,
    };
  }

  const latest = history[0];
  const prev = history[1];
  const latestWeight =
    typeof latest.addedLoadKg === 'number' && latest.addedLoadKg > 0
      ? latest.addedLoadKg
      : Number(latest.weightKg) || 0;
  const latestReps = Math.max(0, Number(latest.reps) || 0);
  const latestRpe = typeof latest.rpe === 'number' ? latest.rpe : 8;

  // Plateau detection: >= 2 consecutive logged sessions with identical or lower performance
  let plateauDetected = false;
  if (prev) {
    const prevWeight =
      typeof prev.addedLoadKg === 'number' && prev.addedLoadKg > 0
        ? prev.addedLoadKg
        : Number(prev.weightKg) || 0;
    const prevReps = Math.max(0, Number(prev.reps) || 0);
    if (domain === 'strength_hypertrophy') {
      plateauDetected =
        computeEpley1Rm(latestWeight, latestReps) <= computeEpley1Rm(prevWeight, prevReps) &&
        history.length >= 2;
    } else {
      plateauDetected = latestReps <= prevReps && latestWeight <= prevWeight;
    }
  }

  if (params.fatigueStatus === 'fatigued') {
    const deloadWeight =
      latestWeight > 0 ? Math.max(0, Math.round((latestWeight * 0.88) * 2) / 2) : undefined;
    return {
      domain,
      dataProvenance: 'recorded',
      status: 'deload_or_protect',
      headline: 'Fatiga acumulada · Consolida sin forzar',
      detail:
        domain === 'isometric_skill'
          ? 'Hoy conviene mantener la palanca actual con 1 serie menos y foco total en línea corporal.'
          : deloadWeight !== undefined
          ? `Reduce ligeramente a ${deloadWeight} kg (~-12%) y mantén 2–3 RIR para recuperar rendimiento.`
          : 'Reduce 1 serie y mantén 2–3 repeticiones en reserva para disipar fatiga.',
      targetSummary:
        deloadWeight !== undefined ? `${deloadWeight} kg × ${params.repRange}` : 'Volumen reducido · 2–3 RIR',
      ...(deloadWeight !== undefined ? { suggestedWeightKg: deloadWeight } : {}),
      plateauDetected,
    };
  }

  if (domain === 'isometric_skill') {
    const baseSec = latestReps > 0 ? latestReps : params.holdSeconds || 10;
    if (latestRpe <= 8.5 && !plateauDetected) {
      const targetSec = baseSec + 2;
      return {
        domain,
        dataProvenance: 'recorded',
        status: 'progress',
        headline: `Listo para progresar (+2s limpios)`,
        detail: `Última marca: ${baseSec}s (RPE ${latestRpe}). Busca ${targetSec}s manteniendo codos bloqueados y escápula activa antes de avanzar de palanca.`,
        targetSummary: `${targetSec}s por serie · calidad estricta`,
        suggestedRepsOrSeconds: `${targetSec}s`,
        plateauDetected: false,
      };
    }
    return {
      domain,
      dataProvenance: 'recorded',
      status: 'consolidate',
      headline: plateauDetected
        ? 'Estancamiento técnico detectado'
        : 'Consolidar palanca actual',
      detail: plateauDetected
        ? `Llevas ${history.length} sesiones en ~${baseSec}s. Mantén esta palanca añadiendo negativas lentas o banda de asistencia antes de subir dificultad.`
        : `Última marca: ${baseSec}s con esfuerzo alto (RPE ${latestRpe}). Repite ${baseSec}s mejorando la línea corporal.`,
      targetSummary: `${baseSec}s limpios · control escapular`,
      suggestedRepsOrSeconds: `${baseSec}s`,
      plateauDetected,
    };
  }

  const targetMaxReps = parseRepRangeMax(params.repRange);
  const targetMinReps = parseRepRangeMin(params.repRange);

  if (domain === 'calisthenics_bodyweight' && latestWeight === 0) {
    if (latestReps >= targetMaxReps && latestRpe <= 8.5) {
      return {
        domain,
        dataProvenance: 'recorded',
        status: 'progress',
        headline: 'Sube repeticiones estrictas o progresión',
        detail: `Completaste ${latestReps} reps estrictas (RPE ${latestRpe}). Apunta a ${latestReps + 1} reps con ROM completo o añade lastre ligero.`,
        targetSummary: `${latestReps + 1} reps estrictas (o +2.5 kg lastre)`,
        suggestedRepsOrSeconds: `${latestReps + 1}`,
        plateauDetected,
      };
    }
    return {
      domain,
      dataProvenance: 'recorded',
      status: 'consolidate',
      headline: plateauDetected
        ? 'Meseta en repeticiones · Ajusta tempo/asistencia'
        : 'Consolida rango objetivo',
      detail: plateauDetected
        ? `Estancado en ${latestReps} reps. Introduce pausa de 1s o una serie back-off controlada para romper la meseta.`
        : `Última marca: ${latestReps} reps. Busca sumar +1 rep limpia manteniendo rango de movimiento completo.`,
      targetSummary: `${Math.max(targetMinReps, latestReps)}–${targetMaxReps} reps estrictas`,
      suggestedRepsOrSeconds: `${Math.max(targetMinReps, latestReps)}`,
      plateauDetected,
    };
  }

  // Strength / Hypertrophy with external load or added load
  const isCompound = ['Pecho', 'Espalda', 'Piernas', 'Full Body'].includes(params.muscleGroup);
  const stepKg = isCompound ? 2.5 : 1.25;

  if (latestWeight > 0 && latestReps >= targetMaxReps && latestRpe <= 8.5) {
    const nextKg = Number((latestWeight + stepKg).toFixed(2));
    return {
      domain,
      dataProvenance: 'recorded',
      status: 'progress',
      headline: `Sube +${stepKg} kg (doble progresión)`,
      detail: `Última sesión: ${latestWeight} kg × ${latestReps} a RPE ${latestRpe}. Alcanzaste el tope del rango con margen; sube a ${nextKg} kg.`,
      targetSummary: `${nextKg} kg × ${targetMinReps}–${targetMaxReps}`,
      suggestedWeightKg: nextKg,
      suggestedRepsOrSeconds: `${targetMinReps}-${targetMaxReps}`,
      plateauDetected: false,
    };
  }

  if (latestWeight > 0) {
    const targetNextReps = Math.min(targetMaxReps, Math.max(targetMinReps, latestReps + 1));
    return {
      domain,
      dataProvenance: 'recorded',
      status: 'consolidate',
      headline: plateauDetected
        ? 'Estancamiento detectado · Revisa técnica y descanso'
        : `Mantén ${latestWeight} kg y suma +1 rep`,
      detail: plateauDetected
        ? `Dos sesiones seguidas en ${latestWeight} kg × ${latestReps}. Mantén carga, amplía 30s el descanso o considera semana de descarga si persiste.`
        : `Última sesión: ${latestWeight} kg × ${latestReps} (RPE ${latestRpe}). Repite ${latestWeight} kg buscando ${targetNextReps} reps limpias.`,
      targetSummary: `${latestWeight} kg × ${targetNextReps} reps`,
      suggestedWeightKg: latestWeight,
      suggestedRepsOrSeconds: `${targetNextReps}`,
      plateauDetected,
    };
  }

  return {
    domain,
    dataProvenance: 'unknown',
    status: 'baseline_needed',
    headline: 'Registra tu carga real hoy',
    detail: 'Hay sesiones previas sin peso numérico. Anota el peso exacto de hoy para activar progresión automática.',
    targetSummary: `${params.repRange || '8-12'} reps · ~2 RIR`,
    plateauDetected: false,
  };
}

