export type RpExperienceLevel = 'beginner' | 'intermediate' | 'advanced';

export type RpVolumeZone =
  | 'below_mv'
  | 'maintenance'
  | 'mev_to_mav'
  | 'mav_to_mrv'
  | 'above_mrv';

export interface RpMuscleLandmarks {
  muscleKey: string;
  labelEs: string;
  aliases: readonly string[];
  mv: number;
  mev: number;
  mavMin: number;
  mavMax: number;
  mrv: number;
  frequencyRange: [number, number];
  sfrNote: string;
}

export const RP_VOLUME_LANDMARKS: readonly RpMuscleLandmarks[] = [
  {
    muscleKey: 'chest',
    labelEs: 'Pecho',
    aliases: ['pecho', 'pectoral', 'pectorales', 'chest', 'banca'],
    mv: 4,
    mev: 8,
    mavMin: 12,
    mavMax: 20,
    mrv: 22,
    frequencyRange: [2, 3],
    sfrNote: 'Prioriza presses convergentes/mancuernas y aperturas en polea de alto SFR.',
  },
  {
    muscleKey: 'back',
    labelEs: 'Espalda',
    aliases: ['espalda', 'dorsal', 'dorsales', 'back', 'remo', 'jalon', 'dominadas'],
    mv: 6,
    mev: 10,
    mavMin: 14,
    mavMax: 22,
    mrv: 25,
    frequencyRange: [2, 4],
    sfrNote: 'Combina tracción vertical y remos con soporte de pecho para limitar fatiga lumbar.',
  },
  {
    muscleKey: 'quads',
    labelEs: 'Cuádriceps',
    aliases: ['cuadriceps', 'piernas', 'pierna', 'quads', 'sentadilla', 'prensa'],
    mv: 6,
    mev: 8,
    mavMin: 12,
    mavMax: 18,
    mrv: 20,
    frequencyRange: [2, 3],
    sfrNote: 'Equilibra sentadillas/hack con prensa y extensión para controlar la fatiga sistémica.',
  },
  {
    muscleKey: 'hamstrings',
    labelEs: 'Isquiotibiales',
    aliases: ['isquiotibiales', 'isquios', 'femoral', 'femorales', 'hamstrings', 'peso muerto rumano'],
    mv: 4,
    mev: 6,
    mavMin: 10,
    mavMax: 16,
    mrv: 20,
    frequencyRange: [2, 3],
    sfrNote: 'Alterna bisagra de cadera (RDL) con curl femoral sentado/acostado.',
  },
  {
    muscleKey: 'glutes',
    labelEs: 'Glúteos',
    aliases: ['gluteos', 'gluteo', 'glutes', 'hip thrust', 'cadera'],
    mv: 4,
    mev: 6,
    mavMin: 10,
    mavMax: 16,
    mrv: 20,
    frequencyRange: [2, 4],
    sfrNote: 'Empuje de cadera, zancadas y trabajo unilateral maximizan estímulo con menor fatiga axial.',
  },
  {
    muscleKey: 'side_rear_delts',
    labelEs: 'Hombros (lateral/posterior)',
    aliases: ['hombros', 'hombro', 'deltoides', 'shoulders', 'delts', 'elevaciones laterales'],
    mv: 6,
    mev: 8,
    mavMin: 14,
    mavMax: 22,
    mrv: 26,
    frequencyRange: [2, 4],
    sfrNote: 'Elevaciones laterales en polea y face pulls toleran alta frecuencia y alto SFR.',
  },
  {
    muscleKey: 'biceps',
    labelEs: 'Bíceps',
    aliases: ['biceps', 'bicep', 'brazo', 'brazos', 'curl'],
    mv: 4,
    mev: 6,
    mavMin: 12,
    mavMax: 18,
    mrv: 22,
    frequencyRange: [2, 4],
    sfrNote: 'Curls inclinados y en polea ofrecen gran tensión en estiramiento con baja fatiga sistémica.',
  },
  {
    muscleKey: 'triceps',
    labelEs: 'Tríceps',
    aliases: ['triceps', 'tricep', 'extension', 'fondos'],
    mv: 4,
    mev: 6,
    mavMin: 10,
    mavMax: 16,
    mrv: 20,
    frequencyRange: [2, 4],
    sfrNote: 'Incluye trabajo por encima de la cabeza para cabeza larga + polea para estabilidad.',
  },
  {
    muscleKey: 'calves',
    labelEs: 'Pantorrillas',
    aliases: ['pantorrillas', 'gemelos', 'calves', 'soleo'],
    mv: 4,
    mev: 6,
    mavMin: 10,
    mavMax: 16,
    mrv: 20,
    frequencyRange: [2, 4],
    sfrNote: 'Usa pausa de 1–2s en estiramiento completo para evitar rebote del tendón de Aquiles.',
  },
  {
    muscleKey: 'core',
    labelEs: 'Core y Abdominales',
    aliases: ['core', 'abdomen', 'abdominales', 'abs', 'plancha'],
    mv: 0,
    mev: 4,
    mavMin: 8,
    mavMax: 16,
    mrv: 20,
    frequencyRange: [2, 4],
    sfrNote: 'Prioriza flexión de tronco cargada (crunch en polea, elevación de piernas colgado).',
  },
] as const;

export interface RpVolumeEvaluation {
  muscleKey: string;
  labelEs: string;
  weeklySets: number;
  landmarks: {
    mv: number;
    mev: number;
    mavMin: number;
    mavMax: number;
    mrv: number;
  };
  zone: RpVolumeZone;
  recommendedSetDelta: number;
  deloadSuggested: boolean;
  guidanceEs: string;
}

export interface RpMesocycleWeek {
  weekNumber: number;
  phase: 'acumulacion' | 'pico' | 'descarga';
  targetRir: string;
  volumeMultiplier: number;
  guidanceEs: string;
}

function normalizeMuscleName(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function resolveRpMuscleLandmarks(muscleName: string): RpMuscleLandmarks | null {
  const clean = normalizeMuscleName(muscleName);
  if (!clean) return null;
  for (const entry of RP_VOLUME_LANDMARKS) {
    if (entry.muscleKey === clean || normalizeMuscleName(entry.labelEs) === clean) {
      return entry;
    }
    if (entry.aliases.some((alias) => clean.includes(alias))) {
      return entry;
    }
  }
  return null;
}

function getLevelVolumeScale(level: RpExperienceLevel): number {
  if (level === 'beginner') return 0.78;
  if (level === 'advanced') return 1.08;
  return 1.0;
}

export function evaluateMuscleVolumeRP(
  muscleName: string,
  weeklySets: number,
  level: RpExperienceLevel = 'intermediate'
): RpVolumeEvaluation {
  const matched = resolveRpMuscleLandmarks(muscleName) ?? RP_VOLUME_LANDMARKS[0];
  const scale = getLevelVolumeScale(level);
  const safeSets = Math.max(0, Math.round(Number.isFinite(weeklySets) ? weeklySets : 0));

  const mv = Math.max(0, Math.round(matched.mv * scale));
  const mev = Math.max(mv, Math.round(matched.mev * scale));
  const mavMin = Math.max(mev + 2, Math.round(matched.mavMin * scale));
  const mavMax = Math.max(mavMin + 2, Math.round(matched.mavMax * scale));
  const mrv = Math.max(mavMax + 2, Math.round(matched.mrv * scale));

  let zone: RpVolumeZone;
  let recommendedSetDelta = 0;
  let deloadSuggested = false;
  let guidanceEs = '';

  if (safeSets < mv) {
    zone = 'below_mv';
    recommendedSetDelta = Math.max(2, mev - safeSets);
    guidanceEs = `${matched.labelEs} está por debajo de MV (${safeSets}/${mv} series). Sube gradualmente hacia MEV (${mev} series/sem).`;
  } else if (safeSets < mev) {
    zone = 'maintenance';
    recommendedSetDelta = Math.max(1, mev - safeSets);
    guidanceEs = `${matched.labelEs} está en zona de mantenimiento (${safeSets} series). Añade +${recommendedSetDelta} series si buscas hipertrofia.`;
  } else if (safeSets <= mavMax) {
    zone = 'mev_to_mav';
    recommendedSetDelta = safeSets < mavMin ? 2 : 1;
    guidanceEs = `${matched.labelEs} está en zona óptima MEV–MAV (${safeSets} series; objetivo ${mavMin}–${mavMax}). Progresa +${recommendedSetDelta} serie solo si te recuperas antes de la siguiente sesión.`;
  } else if (safeSets <= mrv) {
    zone = 'mav_to_mrv';
    recommendedSetDelta = 0;
    guidanceEs = `${matched.labelEs} se acerca a su MRV (${safeSets}/${mrv} series). Mantén volumen, vigila fatiga articular y prepara descarga al cerrar el mesociclo.`;
  } else {
    zone = 'above_mrv';
    recommendedSetDelta = -Math.max(2, safeSets - mavMax);
    deloadSuggested = true;
    guidanceEs = `${matched.labelEs} supera el MRV estimado (${safeSets} > ${mrv} series). Reduce volumen o programa una semana de descarga al 50% (4 RIR).`;
  }

  return {
    muscleKey: matched.muscleKey,
    labelEs: matched.labelEs,
    weeklySets: safeSets,
    landmarks: { mv, mev, mavMin, mavMax, mrv },
    zone,
    recommendedSetDelta,
    deloadSuggested,
    guidanceEs,
  };
}

export function buildRpMesocyclePlan(
  accumulationWeeks: number = 4,
  level: RpExperienceLevel = 'intermediate'
): RpMesocycleWeek[] {
  const safeAccum = Math.max(3, Math.min(6, Math.round(accumulationWeeks)));
  const plan: RpMesocycleWeek[] = [];

  for (let week = 1; week <= safeAccum; week += 1) {
    const progress = (week - 1) / Math.max(1, safeAccum - 1);
    const isPeak = week === safeAccum;
    const baseRir =
      level === 'beginner'
        ? Math.max(1, Math.round(3 - progress * 2))
        : Math.max(0, Math.round(3 - progress * 3));
    const volumeMultiplier = Number((0.75 + progress * 0.35).toFixed(2));
    plan.push({
      weekNumber: week,
      phase: isPeak ? 'pico' : 'acumulacion',
      targetRir: isPeak && level !== 'beginner' ? '0–1 RIR' : `${baseRir} RIR`,
      volumeMultiplier,
      guidanceEs: isPeak
        ? 'Semana pico antes de descarga: máxima proximidad al fallo técnico y volumen cerca de MAV alto/MRV.'
        : week === 1
        ? 'Semana 1 cerca de MEV: prioriza técnica limpia, buen bombeo y referencia de recuperación.'
        : 'Incrementa 1–2 series en músculos recuperados y busca +1 rep o +1–2.5% de carga.',
    });
  }

  plan.push({
    weekNumber: safeAccum + 1,
    phase: 'descarga',
    targetRir: '4 RIR',
    volumeMultiplier: 0.5,
    guidanceEs:
      'Semana de descarga RP: recorta series al 50%, reduce fatiga sistémica y vuelve calorías a mantenimiento.',
  });

  return plan;
}

export interface RoutineVolumeInput {
  scheduledDays?: string[];
  exercises: Array<{ muscleGroup?: string; sets: number }>;
}

export function evaluateWeeklyRoutineVolumeRP(
  routines: readonly RoutineVolumeInput[],
  level: RpExperienceLevel = 'intermediate'
): RpVolumeEvaluation[] {
  const setsByMuscle = new Map<string, number>();

  for (const routine of routines) {
    const weeklySessions = Math.max(1, routine.scheduledDays?.length || 1);
    for (const ex of routine.exercises || []) {
      const landmark = resolveRpMuscleLandmarks(ex.muscleGroup || '');
      if (!landmark) continue;
      const sets = Math.max(0, Number(ex.sets) || 0) * weeklySessions;
      setsByMuscle.set(landmark.muscleKey, (setsByMuscle.get(landmark.muscleKey) || 0) + sets);
    }
  }

  return Array.from(setsByMuscle.entries())
    .map(([muscleKey, weeklySets]) => evaluateMuscleVolumeRP(muscleKey, weeklySets, level))
    .sort((a, b) => b.weeklySets - a.weeklySets);
}
