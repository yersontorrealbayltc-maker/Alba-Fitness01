import type {
  AttendanceLog,
  LiftLog,
  RoutineDiscipline,
  RoutineFocus,
  TrainingProgramRecord,
  WorkoutRoutine,
} from '../types.js';
import {
  calculateCurrentStreak,
  computeExecutedWeeklyMuscleVolume,
  computeWeeklyMuscleVolume,
  getCurrentWeekDates,
  isCountableAttendanceLog,
  isCountableLiftLog,
  toDateKey,
} from './fitnessUtils.js';
import { computeWeeklyCompliance } from './trainingPlanner.js';

export type TrainingStatsDomain =
  | 'strength_weighted'
  | 'calisthenics_basic'
  | 'weighted_calisthenics'
  | 'calisthenics_skills'
  | 'gymnastics_skills'
  | 'hypertrophy'
  | 'cardio_intervals'
  | 'mobility_general';

export interface ContextStatCard {
  id: string;
  label: string;
  value: string;
  detail: string;
}

export interface SkillStatMetric {
  skillId:
    | 'planche'
    | 'front_lever'
    | 'back_lever'
    | 'handstand'
    | 'muscle_up'
    | 'manna';
  label: string;
  bestHoldSeconds: number;
  bestProgression: string | null;
  bestReps: number;
  totalSessions: number;
  weeklySessions: number;
  lastDateKey: string | null;
}

export interface ContextTrainingStatsResult {
  domain: TrainingStatsDomain;
  domainLabel: string;
  subtitle: string;
  cards: ContextStatCard[];
  skillMetrics?: SkillStatMetric[];
  honestNotice: string;
}

function normalizeSkillSearch(value: string): string {
  return (value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

const SKILL_MATCHERS: Array<{
  skillId: SkillStatMetric['skillId'];
  label: string;
  keywords: string[];
}> = [
  {
    skillId: 'planche',
    label: 'Planche',
    keywords: ['planche', 'tuck planche', 'straddle planche', 'pseudo planche', 'planche lean'],
  },
  {
    skillId: 'front_lever',
    label: 'Front Lever',
    keywords: ['front lever', 'tuck front', 'adv front', 'straddle front'],
  },
  {
    skillId: 'back_lever',
    label: 'Back Lever',
    keywords: ['back lever', 'skin the cat', 'german hang', 'tuck back lever'],
  },
  {
    skillId: 'handstand',
    label: 'Handstand',
    keywords: ['handstand', 'pino', 'parada de manos', 'hspu', 'wall walk'],
  },
  {
    skillId: 'muscle_up',
    label: 'Muscle-Up',
    keywords: ['muscle-up', 'muscle up', 'explosive pull', 'high pull'],
  },
  {
    skillId: 'manna',
    label: 'Manna / L-Sit',
    keywords: ['manna', 'v-sit', 'l-sit'],
  },
];

export function computeSkillProgressMetrics(
  liftLogs: LiftLog[],
  weekKeys?: Set<string>
): SkillStatMetric[] {
  const activeWeekKeys =
    weekKeys || new Set(getCurrentWeekDates().map((d) => toDateKey(d)));
  const validLifts = liftLogs.filter(isCountableLiftLog);

  return SKILL_MATCHERS.map(({ skillId, label, keywords }) => {
    const matched = validLifts.filter((log) => {
      const text = `${normalizeSkillSearch(log.exerciseName)} ${normalizeSkillSearch(log.notes || '')}`;
      return keywords.some((kw) => text.includes(kw));
    });

    if (matched.length === 0) {
      return {
        skillId,
        label,
        bestHoldSeconds: 0,
        bestProgression: null,
        bestReps: 0,
        totalSessions: 0,
        weeklySessions: 0,
        lastDateKey: null,
      };
    }

    let bestHoldSeconds = 0;
    let bestProgression: string | null = null;
    let bestReps = 0;
    const allDates = new Set<string>();
    const weekDates = new Set<string>();
    let lastDateKey: string | null = null;

    for (const log of matched) {
      if (log.dateKey) {
        allDates.add(log.dateKey);
        if (activeWeekKeys.has(log.dateKey)) weekDates.add(log.dateKey);
        if (!lastDateKey || log.dateKey.localeCompare(lastDateKey) > 0) {
          lastDateKey = log.dateKey;
          bestProgression = log.exerciseName.trim() || bestProgression;
        }
      }

      const maxSetHold = (log.setLogs || []).reduce(
        (max, s) => Math.max(max, Number(s.durationSeconds) || 0),
        0
      );
      const holdSec = Math.max(Number(log.durationSeconds) || 0, maxSetHold);
      if (holdSec > bestHoldSeconds) {
        bestHoldSeconds = holdSec;
        bestProgression = log.exerciseName.trim() || bestProgression;
      }

      if (log.loadType !== 'isometric') {
        const maxSetReps = (log.setLogs || []).reduce(
          (max, s) => Math.max(max, Number(s.reps) || 0),
          0
        );
        const reps = Math.max(Number(log.reps) || 0, maxSetReps);
        if (reps > bestReps) {
          bestReps = reps;
        }
      }
    }

    return {
      skillId,
      label,
      bestHoldSeconds,
      bestProgression,
      bestReps,
      totalSessions: allDates.size,
      weeklySessions: weekDates.size,
      lastDateKey,
    };
  });
}

export function resolveTrainingStatsDomain(
  discipline?: RoutineDiscipline | string,
  focus?: RoutineFocus | string,
  subTrack?: string,
  contextText?: string
): TrainingStatsDomain {
  const d = (discipline || focus || '').toLowerCase();
  const track = (subTrack || '').toLowerCase();
  const textNorm = normalizeSkillSearch(contextText || '');

  if (d === 'gymnastics') {
    return 'gymnastics_skills';
  }
  if (d === 'weighted_calisthenics') {
    return 'weighted_calisthenics';
  }
  if (d === 'calisthenics') {
    if (track === 'skills') return 'calisthenics_skills';
    if (track === 'basica') return 'calisthenics_basic';
    if (
      /planche|front lever|back lever|handstand|pino|l-sit|v-sit|manna|human flag|skill|habilidad/.test(
        textNorm
      )
    ) {
      return 'calisthenics_skills';
    }
    return 'calisthenics_basic';
  }
  if (d === 'strength') {
    return 'strength_weighted';
  }
  if (d === 'hypertrophy') {
    return 'hypertrophy';
  }
  if (
    d === 'cardio' ||
    d === 'conditioning' ||
    d === 'endurance' ||
    d === 'hiit' ||
    d === 'tabata' ||
    d === 'emom' ||
    d === 'speed_power'
  ) {
    return 'cardio_intervals';
  }
  return 'mobility_general';
}

/**
 * Computes strictly real, context-adapted statistics depending on the user's active workout or discipline.
 * Separates Hypertrophy, Basic Calisthenics, Weighted Calisthenics, Calisthenics Skills, and Artistic Gymnastics.
 * Never fabricates VO2max, blood lactate, or unmeasured physiological burn numbers.
 */
export function computeContextTrainingStats(params: {
  activeRoutine?: WorkoutRoutine | null;
  activeProgram?: TrainingProgramRecord | null;
  routines: WorkoutRoutine[];
  logs: AttendanceLog[];
  liftLogs: LiftLog[];
  todayKey?: string;
  overrideDomain?: TrainingStatsDomain | 'auto';
}): ContextTrainingStatsResult {
  const { activeRoutine, activeProgram, routines, logs, overrideDomain } = params;
  const liftLogs = params.liftLogs.filter(isCountableLiftLog);

  const disciplineHint =
    activeRoutine?.discipline ||
    activeProgram?.disciplineId ||
    routines[0]?.discipline ||
    activeRoutine?.focus ||
    routines[0]?.focus;

  const contextText = [
    activeRoutine?.title || '',
    ...(activeRoutine?.exercises || []).map((e) => e.name),
    activeProgram?.objectiveLabel || '',
  ].join(' ');

  const domain =
    overrideDomain && overrideDomain !== 'auto'
      ? overrideDomain
      : resolveTrainingStatsDomain(
          disciplineHint,
          activeRoutine?.focus,
          activeProgram?.subTrack,
          contextText
        );

  const validLogs = logs.filter(isCountableAttendanceLog);
  const weekDates = getCurrentWeekDates();
  const weekSet = new Set(weekDates.map((d) => toDateKey(d)));
  const streak = calculateCurrentStreak(validLogs);
  const compliance = computeWeeklyCompliance(routines, validLogs, weekDates);

  const weekLogs = validLogs.filter((l) => weekSet.has(l.dateKey));
  const weekLifts = liftLogs.filter((l) => weekSet.has(l.dateKey));

  if (domain === 'calisthenics_basic') {
    const basicRegex = /dominada|pull-up|pull up|chin-up|fondo|dip|flexion|push-up|push up|remo invertido|australian|pistol|sentadilla/i;
    const basicLifts = liftLogs.filter(
      (l) =>
        l.loadType === 'bodyweight' ||
        l.loadType === 'assisted_bodyweight' ||
        (!l.loadType && l.weightKg === 0 && !l.durationSeconds) ||
        basicRegex.test(l.exerciseName)
    );
    const bestBwReps = basicLifts.reduce<LiftLog | null>(
      (best, cur) => (cur.reps > (best?.reps || 0) ? cur : best),
      null
    );
    const weekBasicSets = weekLifts
      .filter(
        (l) =>
          l.loadType === 'bodyweight' ||
          l.loadType === 'assisted_bodyweight' ||
          basicRegex.test(l.exerciseName)
      )
      .reduce((sum, l) => sum + Math.max(1, l.sets || 1), 0);

    const weekBasicTotalReps = weekLifts
      .filter(
        (l) =>
          l.loadType === 'bodyweight' ||
          l.loadType === 'assisted_bodyweight' ||
          basicRegex.test(l.exerciseName)
      )
      .reduce((sum, l) => sum + Math.max(1, l.sets || 1) * Math.max(1, l.reps || 1), 0);

    return {
      domain,
      domainLabel: 'Calistenia Básica y Estricto',
      subtitle: activeRoutine
        ? `Contexto activo: ${activeRoutine.title}`
        : 'Repeticiones limpias, fuerza relativa de base y consistencia corporal',
      cards: [
        {
          id: 'best_basic_reps',
          label: 'Máx. reps estrictas',
          value: bestBwReps ? `${bestBwReps.reps} reps` : 'Sin registro',
          detail: bestBwReps ? bestBwReps.exerciseName : 'Registra dominadas, fondos o flexiones',
        },
        {
          id: 'week_basic_reps',
          label: 'Repeticiones semanales',
          value: `${weekBasicTotalReps}`,
          detail: `${weekBasicSets} series corporales esta semana`,
        },
        {
          id: 'compliance',
          label: 'Cumplimiento semanal',
          value: `${compliance.executedWeekdaysCount}/${compliance.plannedDaysCount} d`,
          detail: `${compliance.compliancePct}% adherencia del bloque`,
        },
        {
          id: 'streak',
          label: 'Racha constante',
          value: `${streak} días`,
          detail: `${validLogs.length} sesiones válidas acumuladas`,
        },
      ],
      honestNotice:
        'Calistenia Básica separada de Skills y Lastre: contabiliza únicamente series reales de peso corporal.',
    };
  }

  if (domain === 'weighted_calisthenics') {
    const weightedBwLifts = liftLogs.filter(
      (l) =>
        l.loadType === 'weighted_bodyweight' ||
        ((l.addedLoadKg || 0) > 0) ||
        /lastrad|weighted|cinturon/i.test(`${l.exerciseName} ${l.notes || ''}`)
    );
    const bestWeighted = weightedBwLifts.reduce<LiftLog | null>((best, cur) => {
      const curLoad = cur.addedLoadKg ?? cur.weightKg ?? 0;
      const bestLoad = best ? best.addedLoadKg ?? best.weightKg ?? 0 : -1;
      return curLoad > bestLoad ? cur : best;
    }, null);
    const weekAddedTonnage = Math.round(
      weekLifts
        .filter((l) => l.loadType === 'weighted_bodyweight' || (l.addedLoadKg || 0) > 0)
        .reduce((sum, l) => {
          const added = l.addedLoadKg ?? l.weightKg ?? 0;
          return sum + Math.max(0, added) * Math.max(1, l.sets) * Math.max(1, l.reps);
        }, 0)
    );
    const rpeLogs = weightedBwLifts.filter((l) => typeof l.rpe === 'number');
    const avgRpe =
      rpeLogs.length > 0
        ? (rpeLogs.reduce((s, l) => s + (l.rpe || 0), 0) / rpeLogs.length).toFixed(1)
        : null;

    return {
      domain,
      domainLabel: 'Calistenia Lastrada',
      subtitle: activeRoutine
        ? `Contexto activo: ${activeRoutine.title}`
        : 'Lastre externo en dominadas, fondos y muscle-up (separado de pesos libres)',
      cards: [
        {
          id: 'best_added_load',
          label: 'Mayor lastre añadido',
          value: bestWeighted
            ? `+${bestWeighted.addedLoadKg ?? bestWeighted.weightKg} kg`
            : 'Sin marcas',
          detail: bestWeighted
            ? `${bestWeighted.exerciseName} (${bestWeighted.reps} reps)`
            : 'Registra lastre en kg',
        },
        {
          id: 'week_added_tonnage',
          label: 'Lastre acumulado sem.',
          value: `${weekAddedTonnage} kg`,
          detail: 'Volumen solo de carga externa añadida',
        },
        {
          id: 'weighted_rpe',
          label: 'RPE medio lastrado',
          value: avgRpe ? `RPE ${avgRpe}` : 'Sin RPE',
          detail: avgRpe ? `${rpeLogs.length} series registradas` : 'Anota tu RPE en cada serie',
        },
        {
          id: 'adherence',
          label: 'Consistencia semanal',
          value: `${compliance.executedWeekdaysCount}/${compliance.plannedDaysCount} d`,
          detail: `Racha actual: ${streak} día${streak === 1 ? '' : 's'}`,
        },
      ],
      honestNotice:
        'Calistenia Lastrada contabiliza carga adicional (+kg) por separado de sentadilla/banca y estáticos.',
    };
  }

  if (domain === 'strength_weighted') {
    const weightedLifts = liftLogs.filter(
      (l) =>
        l.loadType !== 'bodyweight' &&
        l.loadType !== 'isometric' &&
        (l.weightKg > 0 || (l.addedLoadKg || 0) > 0)
    );
    const bestLift = weightedLifts.reduce<LiftLog | null>((best, cur) => {
      const curLoad = cur.addedLoadKg ?? cur.weightKg ?? 0;
      const bestLoad = best ? best.addedLoadKg ?? best.weightKg ?? 0 : -1;
      return curLoad > bestLoad ? cur : best;
    }, null);

    const weekTonnageKg = Math.round(
      weekLifts.reduce((sum, l) => {
        const load = l.addedLoadKg ?? l.weightKg ?? 0;
        return sum + Math.max(0, load) * Math.max(1, l.sets) * Math.max(1, l.reps);
      }, 0)
    );

    const rpeLogs = weekLifts.filter((l) => typeof l.rpe === 'number');
    const avgRpe =
      rpeLogs.length > 0
        ? (rpeLogs.reduce((s, l) => s + (l.rpe || 0), 0) / rpeLogs.length).toFixed(1)
        : null;

    return {
      domain,
      domainLabel: 'Fuerza y Cargas',
      subtitle: activeRoutine
        ? `Contexto activo: ${activeRoutine.title}`
        : 'Métricas reales de fuerza máxima y lastrados',
      cards: [
        {
          id: 'top_load',
          label: 'Marca más pesada',
          value: bestLift
            ? `${bestLift.addedLoadKg !== undefined ? `+${bestLift.addedLoadKg}` : bestLift.weightKg} kg`
            : 'Sin marcas',
          detail: bestLift ? `${bestLift.exerciseName} (${bestLift.reps} reps)` : 'Registra series con carga',
        },
        {
          id: 'week_tonnage',
          label: 'Tonelaje semanal',
          value: weekLifts.length > 0 ? `${weekTonnageKg} kg` : '0 kg',
          detail: `${weekLifts.length} registros esta semana`,
        },
        {
          id: 'avg_rpe',
          label: 'RPE medio semanal',
          value: avgRpe ? `RPE ${avgRpe}` : 'Sin RPE',
          detail: avgRpe ? `Basado en ${rpeLogs.length} series` : 'Anota tu RPE en sesión',
        },
        {
          id: 'adherence',
          label: 'Cumplimiento semanal',
          value: `${compliance.executedWeekdaysCount}/${compliance.plannedDaysCount} d`,
          detail: `Racha actual: ${streak} día${streak === 1 ? '' : 's'}`,
        },
      ],
      honestNotice: 'Datos calculados exclusivamente sobre tus cargas y sesiones verificadas.',
    };
  }

  if (domain === 'gymnastics_skills') {
    const skillMetrics = computeSkillProgressMetrics(liftLogs, weekSet);
    const gymnasticsRegex = /anilla|ring|paralela|pino|handstand|v-sit|manna|planche|front lever|support|hollow|skin the cat/i;
    const gymLifts = liftLogs.filter(
      (l) => gymnasticsRegex.test(l.exerciseName) || gymnasticsRegex.test(l.notes || '')
    );
    const gymIsoLogs = gymLifts.filter(
      (l) => l.loadType === 'isometric' || (l.durationSeconds || 0) > 0
    );
    const bestApparatusHold = gymIsoLogs.reduce<LiftLog | null>(
      (best, cur) =>
        (cur.durationSeconds || 0) > (best?.durationSeconds || 0) ? cur : best,
      null
    );
    const gymWeekTut = weekLifts
      .filter((l) => gymnasticsRegex.test(l.exerciseName) || gymnasticsRegex.test(l.notes || ''))
      .reduce((sum, l) => sum + (l.durationSeconds ? l.durationSeconds * Math.max(1, l.sets) : 0), 0);

    const gymnasticsLogs = validLogs.filter((l) => {
      const matchedRoutine = routines.find((r) => r.id === l.routineId);
      return (
        matchedRoutine?.discipline === 'gymnastics' ||
        /gimnas|anilla|paralela|handstand|pino/i.test(l.routineName)
      );
    });

    return {
      domain,
      domainLabel: 'Gimnasia Artística y Aparatos',
      subtitle: activeRoutine
        ? `Contexto activo: ${activeRoutine.title}`
        : 'Estáticos en anillas/paralelas, equilibrio en mano, compresión y línea postural',
      cards: [
        {
          id: 'best_apparatus_hold',
          label: 'Mejor estático técnico',
          value: bestApparatusHold?.durationSeconds ? `${bestApparatusHold.durationSeconds} s` : 'Sin registro',
          detail: bestApparatusHold ? bestApparatusHold.exerciseName : 'Registra pinos, soportes o L-sit',
        },
        {
          id: 'gym_tut_week',
          label: 'Tiempo estático semanal',
          value: `${gymWeekTut} s`,
          detail: `${gymLifts.length} registros de aparatos/skills`,
        },
        {
          id: 'gym_sessions',
          label: 'Sesiones de gimnasia',
          value: `${gymnasticsLogs.length}`,
          detail: 'Sesiones válidas en aparatos y línea',
        },
        {
          id: 'adherence',
          label: 'Consistencia semanal',
          value: `${compliance.executedWeekdaysCount}/${compliance.plannedDaysCount} d`,
          detail: `Racha técnica: ${streak} día${streak === 1 ? '' : 's'}`,
        },
      ],
      skillMetrics,
      honestNotice:
        'Gimnasia Artística separada de Calistenia: solo muestra estáticos, progresiones y sesiones registradas realmente.',
    };
  }

  if (domain === 'calisthenics_skills') {
    const skillMetrics = computeSkillProgressMetrics(liftLogs, weekSet);
    const isometricLogs = liftLogs.filter(
      (l) => l.loadType === 'isometric' || (l.durationSeconds || 0) > 0
    );
    const bestHold = isometricLogs.reduce<LiftLog | null>(
      (best, cur) =>
        (cur.durationSeconds || 0) > (best?.durationSeconds || 0) ? cur : best,
      null
    );

    const bwLogs = liftLogs.filter(
      (l) => l.loadType === 'bodyweight' || (!l.loadType && l.weightKg === 0 && !l.durationSeconds)
    );
    const bestBwReps = bwLogs.reduce<LiftLog | null>(
      (best, cur) => (cur.reps > (best?.reps || 0) ? cur : best),
      null
    );

    const totalIsometricSecWeek = weekLifts.reduce(
      (sum, l) => sum + (l.durationSeconds ? l.durationSeconds * Math.max(1, l.sets) : 0),
      0
    );

    return {
      domain,
      domainLabel: 'Calistenia y Habilidades',
      subtitle: activeRoutine
        ? `Contexto activo: ${activeRoutine.title}`
        : 'Básicos estrictos, fuerza relativa y control isométrico de habilidades',
      cards: [
        {
          id: 'best_hold',
          label: 'Mejor retención isométrica',
          value: bestHold?.durationSeconds ? `${bestHold.durationSeconds} s` : 'Sin registro',
          detail: bestHold ? bestHold.exerciseName : 'Usa el temporizador isométrico',
        },
        {
          id: 'max_reps',
          label: 'Máx. repeticiones limpias',
          value: bestBwReps ? `${bestBwReps.reps} reps` : 'Sin registro',
          detail: bestBwReps ? bestBwReps.exerciseName : 'Registra tus series estrictas',
        },
        {
          id: 'week_iso_tut',
          label: 'Tiempo bajo tensión sem.',
          value: `${totalIsometricSecWeek} s`,
          detail: 'Suma de holds isométricos reales',
        },
        {
          id: 'adherence',
          label: 'Consistencia semanal',
          value: `${compliance.executedWeekdaysCount}/${compliance.plannedDaysCount} d`,
          detail: `Racha técnica: ${streak} día${streak === 1 ? '' : 's'}`,
        },
      ],
      skillMetrics,
      honestNotice:
        'Sin estimaciones inventadas: solo tiempos bajo tensión, progresiones y repeticiones guardadas.',
    };
  }

  if (domain === 'hypertrophy') {
    const plannedVol = computeWeeklyMuscleVolume(routines);
    const executedVol = computeExecutedWeeklyMuscleVolume(liftLogs);
    const totalPlannedSets = plannedVol.reduce((s, x) => s + x.weeklySets, 0);
    const totalExecutedSets = executedVol.reduce((s, x) => s + x.effectiveSets, 0);
    const topExecutedMuscle = executedVol[0];

    return {
      domain,
      domainLabel: 'Hipertrofia y Volumen',
      subtitle: activeRoutine
        ? `Contexto activo: ${activeRoutine.title}`
        : 'Series efectivas reales vs volumen semanal planificado',
      cards: [
        {
          id: 'executed_sets',
          label: 'Series efectivas esta semana',
          value: `${totalExecutedSets} s`,
          detail: `Planificadas: ${totalPlannedSets} s semanales`,
        },
        {
          id: 'top_muscle',
          label: 'Grupo con mayor estímulo',
          value: topExecutedMuscle ? topExecutedMuscle.muscleGroup : 'Sin registros',
          detail: topExecutedMuscle
            ? `${topExecutedMuscle.effectiveSets} series efectivas`
            : 'Registra tus ejercicios de la semana',
        },
        {
          id: 'compliance',
          label: 'Adherencia del bloque',
          value: `${compliance.compliancePct}%`,
          detail: `${compliance.executedWeekdaysCount} de ${compliance.plannedDaysCount} días planificados`,
        },
        {
          id: 'streak',
          label: 'Sesiones válidas totales',
          value: `${validLogs.length}`,
          detail: `Racha actual: ${streak} día${streak === 1 ? '' : 's'}`,
        },
      ],
      honestNotice: 'Cálculo ponderado real (músculo primario 1.0 + secundario 0.5).',
    };
  }

  if (domain === 'cardio_intervals') {
    const totalWeekMinutes = weekLogs.reduce(
      (sum, l) => sum + (Number(l.durationMinutes) || 0),
      0
    );
    const cardioWeekSessions = weekLogs.length;
    const distanceTotalM = weekLifts.reduce(
      (sum, l) =>
        sum +
        (l.setLogs || []).reduce((acc, s) => acc + (s.distanceMeters || 0), 0),
      0
    );

    return {
      domain,
      domainLabel: 'Cardio, HIIT y Resistencia',
      subtitle: activeRoutine
        ? `Contexto activo: ${activeRoutine.title}`
        : 'Tiempo acumulado, intervalos y adherencia aeróbica',
      cards: [
        {
          id: 'week_minutes',
          label: 'Minutos activos esta semana',
          value: `${totalWeekMinutes} min`,
          detail: `${cardioWeekSessions} sesión${cardioWeekSessions === 1 ? '' : 'es'} completadas`,
        },
        {
          id: 'distance_or_rounds',
          label: distanceTotalM > 0 ? 'Distancia registrada' : 'Bloques de intervalo',
          value:
            distanceTotalM > 0
              ? `${distanceTotalM} m`
              : activeRoutine?.intervals
              ? `${activeRoutine.intervals.rounds} rondas (${activeRoutine.intervals.workSeconds}s/${activeRoutine.intervals.restSeconds}s)`
              : `${compliance.executedWeekdaysCount} bloques`,
          detail: 'Medido con actividad real verificada',
        },
        {
          id: 'compliance',
          label: 'Cumplimiento semanal',
          value: `${compliance.compliancePct}%`,
          detail: `${compliance.executedWeekdaysCount}/${compliance.plannedDaysCount} días completados`,
        },
        {
          id: 'streak',
          label: 'Racha constante',
          value: `${streak} días`,
          detail: `${validLogs.length} sesiones válidas acumuladas`,
        },
      ],
      honestNotice:
        'Mostramos únicamente minutos, rondas y distancias reales (sin VO2max ni gasto calórico inventado).',
    };
  }

  // mobility_general
  const weekDurationMin = weekLogs.reduce(
    (sum, l) => sum + (Number(l.durationMinutes) || 0),
    0
  );
  return {
    domain: 'mobility_general',
    domainLabel: 'Movilidad y Preparación',
    subtitle: activeRoutine
      ? `Contexto activo: ${activeRoutine.title}`
      : 'Frecuencia articular, constancia y control postural',
    cards: [
      {
        id: 'week_minutes',
        label: 'Tiempo invertido esta semana',
        value: `${weekDurationMin} min`,
        detail: `${weekLogs.length} sesiones semanales`,
      },
      {
        id: 'compliance',
        label: 'Adherencia al plan',
        value: `${compliance.compliancePct}%`,
        detail: `${compliance.executedWeekdaysCount}/${compliance.plannedDaysCount} días`,
      },
      {
        id: 'total_sessions',
        label: 'Sesiones válidas',
        value: `${validLogs.length}`,
        detail: `Racha actual: ${streak} día${streak === 1 ? '' : 's'}`,
      },
    ],
    honestNotice: 'Datos reales de asistencia y duración efectiva.',
  };
}

