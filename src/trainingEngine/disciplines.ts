import type { FitnessLevel, RoutineDiscipline } from '../types.js';
import type {
  CapacityEvaluationResult,
  DisciplineDefinition,
  EngineDisciplineId,
  EquipmentCategoryId,
  InitialCapacityAssessment,
  JointLimitationFlag,
} from './types.js';

export const EQUIPMENT_LABELS: Record<EquipmentCategoryId, string> = {
  gym: 'Gimnasio completo (barras/poleas/máquinas)',
  home_dumbbells: 'Mancuernas en casa',
  bodyweight: 'Peso corporal libre',
  suelo: 'Suelo / Colchoneta',
  paralelas: 'Paralelas bajas (parallettes)',
  barra_fija: 'Barra fija (dominadas)',
  anillas: 'Anillas gimnásticas',
  barras_paralelas: 'Barras paralelas altas',
  bandas_elasticas: 'Bandas elásticas',
  potro: 'Potro / Caballo con arcos',
  cinturon_lastre: 'Cinturón de lastre y discos',
  piscina: 'Piscina / Aguas abiertas',
};

export const LIMITATION_LABELS: Record<JointLimitationFlag, string> = {
  wrist_pain: 'Molestia / sensibilidad de muñeca',
  elbow_tendonitis: 'Tendinopatía / molestia de codo',
  shoulder_impingement: 'Pinzamiento / molestia de hombro',
  lower_back: 'Sobrecarga lumbar',
  knee_pain: 'Sensibilidad de rodilla',
  ankle_mobility: 'Limitación de dorsiflexión de tobillo',
  hamstring_tightness: 'Rigidez severa de isquiosurales',
};

export const ENGINE_DISCIPLINES: readonly DisciplineDefinition[] = [
  {
    id: 'hypertrophy',
    label: 'Musculación e Hipertrofia',
    tagline: 'Tensión mecánica, volumen por grupo muscular y RIR calibrado',
    description:
      'Desarrollo estructural de masa muscular, simetría, especialización por grupos y recomposición con control de volumen efectivo semanal.',
    primaryCapacities: ['Hipertrofia miofibrilar', 'Tensión mecánica', 'Capacidad de recuperación local'],
    aliases: ['hypertrophy', 'fullbody'],
    defaultPeriodization: 'undulating',
    defaultSessionMinutes: 60,
    extensibleVersion: '1.0',
  },
  {
    id: 'strength',
    label: 'Fuerza Máxima y Powerlifting',
    tagline: 'Cargas submáximas, %1RM, RPE y pausas completas',
    description:
      'Incremento de fuerza máxima neural y técnica en patrones multiarticulares básicos con manejo estricto de fatiga del SNC.',
    primaryCapacities: ['Fuerza máxima (1RM)', 'Tasa de desarrollo de fuerza', 'Eficiencia técnica bajo carga'],
    aliases: ['strength'],
    defaultPeriodization: 'linear',
    defaultSessionMinutes: 65,
    extensibleVersion: '1.0',
  },
  {
    id: 'calisthenics',
    label: 'Calistenia (Básica y Skills)',
    tagline: 'Motor dividido: Calistenia Básica vs Skills isométricas y dinámicas',
    description:
      'Separación estricta entre construcción de base corporal (dominadas, fondos, flexiones, core) y progresiones técnicas por habilidades con prerrequisitos reales.',
    primaryCapacities: ['Fuerza relativa', 'Control escapular y pélvico', 'Estabilidad articular e isometría'],
    aliases: ['calisthenics'],
    supportsSubTracks: [
      {
        id: 'basica',
        label: 'Calistenia Básica',
        description: 'Dominadas, flexiones, fondos, sentadillas, core y primeras habilidades.',
      },
      {
        id: 'skills',
        label: 'Calistenia Skills',
        description: 'Planche, Front Lever, Handstand, L-Sit/Manna, Flag, anillas y dinámicos.',
      },
    ],
    defaultPeriodization: 'skill_specific',
    defaultSessionMinutes: 55,
    extensibleVersion: '1.0',
  },
  {
    id: 'weighted_calisthenics',
    label: 'Calistenia Lastrada (Streetlifting)',
    tagline: 'Motor de fuerza específico con lastre externo, %RM y pausas largas',
    description:
      'Planificación diferenciada para dominadas lastradas, fondos lastrados y muscle up lastrado con acumulación, intensificación y realización.',
    primaryCapacities: ['Fuerza relativa lastrada', 'Potencia concéntrica', 'Estabilidad bajo lastre'],
    aliases: ['weighted_calisthenics'],
    defaultPeriodization: 'block',
    defaultSessionMinutes: 65,
    extensibleVersion: '1.0',
  },
  {
    id: 'gymnastics',
    label: 'Gimnasia Artística y Preparación',
    tagline: 'Flexibilidad, fortalecimiento articular, aparatos y elementos estáticos/dinámicos',
    description:
      'Subdividida en flexibilidad activa/pasiva, preparación progresiva de tejidos y articulaciones, trabajo dinámico, estático, aparatos y pesas complementarias específicas.',
    primaryCapacities: ['Flexibilidad activa y compresión', 'Tolerancia tendinosa progresiva', 'Control espacial y línea corporal'],
    aliases: ['gymnastics'],
    supportsSubTracks: [
      { id: 'flexibilidad', label: 'Flexibilidad y Compresión', description: 'Activa, pasiva, splits, pica y flexión de hombro.' },
      { id: 'preparacion_articular', label: 'Fortalecimiento Articular', description: 'Muñecas, codos, hombros, escápulas, cadera y tobillos.' },
      { id: 'estatico', label: 'Elementos Estáticos', description: 'Soportes, L-sit, balances, escuadras y cruces.' },
      { id: 'dinamico', label: 'Elementos Dinámicos', description: 'Kips, balanceos, entradas y rebotes controlados.' },
      { id: 'aparatos', label: 'Por Aparatos', description: 'Suelo, Potro, Anillas, Barra fija y Barras paralelas.' },
      { id: 'pesas_complementarias', label: 'Pesas Complementarias', description: 'Fuerza auxiliar gimnástica (no culturismo de congestión).' },
    ],
    defaultPeriodization: 'conjugated',
    defaultSessionMinutes: 60,
    extensibleVersion: '1.0',
  },
  {
    id: 'mobility',
    label: 'Flexibilidad y Movilidad Funcional',
    tagline: 'Rango activo al final del recorrido, control escapular y salud postural',
    description:
      'Desarrollo medible de rangos articulares activos (CARs, PAILs/RAILs adaptados, fuerza en rango final) sin promesas absolutas.',
    primaryCapacities: ['Movilidad articular activa', 'Control en rangos extremos', 'Estabilidad lumbopélvica'],
    aliases: ['mobility'],
    defaultPeriodization: 'linear',
    defaultSessionMinutes: 35,
    extensibleVersion: '1.0',
  },
  {
    id: 'conditioning',
    label: 'Acondicionamiento Físico (Metabólico)',
    tagline: 'HIIT, Tabata, EMOM y densidad de trabajo mixto',
    description:
      'Intervalos estructurados de alta intensidad, capacidad de repetición de esfuerzos y eficiencia glucolítica/oxidativa.',
    primaryCapacities: ['Capacidad glucolítica', 'Densidad de trabajo', 'Recuperación entre intervalos'],
    aliases: ['conditioning', 'hiit', 'tabata', 'emom'],
    defaultPeriodization: 'undulating',
    defaultSessionMinutes: 35,
    extensibleVersion: '1.0',
  },
  {
    id: 'endurance',
    label: 'Resistencia Cardiovascular',
    tagline: 'Base aeróbica Zona 2, umbral de lactato y VO2 máx',
    description:
      'Distribución polarizada/piramidal de intensidad aeróbica con progresión segura de volumen semanal.',
    primaryCapacities: ['Eficiencia mitocondrial Zona 2', 'Umbral anaeróbico', 'VO2 máximo'],
    aliases: ['endurance', 'cardio'],
    defaultPeriodization: 'block',
    defaultSessionMinutes: 45,
    extensibleVersion: '1.0',
  },
  {
    id: 'speed_power',
    label: 'Potencia y Explosividad',
    tagline: 'Pliometría reactiva, sprints cortos y velocidad de ejecución',
    description:
      'Entrenamiento de alta velocidad con recuperación completa entre series para maximizar reclutamiento neural sin fatiga basura.',
    primaryCapacities: ['RFD (tasa de desarrollo de fuerza)', 'Elasticidad reactiva SSC', 'Aceleración lineal'],
    aliases: ['speed_power'],
    defaultPeriodization: 'conjugated',
    defaultSessionMinutes: 45,
    extensibleVersion: '1.0',
  },
  {
    id: 'sports',
    label: 'Entrenamiento Deportivo General',
    tagline: 'Agilidad multidireccional, core antirotacional y transferencia atlética',
    description:
      'Base física integral equilibrada para deportistas de cancha o atletas híbridos que combinan fuerza, potencia y resistencia.',
    primaryCapacities: ['Frenado y cambio de dirección', 'Estabilidad unilateral', 'Resistencia intermitente'],
    aliases: ['sports'],
    defaultPeriodization: 'undulating',
    defaultSessionMinutes: 50,
    extensibleVersion: '1.0',
  },
];

const ENGINE_DISCIPLINE_MAP = new Map<EngineDisciplineId, DisciplineDefinition>(
  ENGINE_DISCIPLINES.map((d) => [d.id, d])
);

export function normalizeToEngineDiscipline(discipline: RoutineDiscipline | string): EngineDisciplineId {
  if (ENGINE_DISCIPLINE_MAP.has(discipline as EngineDisciplineId)) {
    return discipline as EngineDisciplineId;
  }
  for (const spec of ENGINE_DISCIPLINES) {
    if (spec.aliases.includes(discipline as RoutineDiscipline)) {
      return spec.id;
    }
  }
  return 'hypertrophy';
}

export function getEngineDiscipline(id: RoutineDiscipline | string): DisciplineDefinition {
  const normalized = normalizeToEngineDiscipline(id);
  return ENGINE_DISCIPLINE_MAP.get(normalized) || ENGINE_DISCIPLINES[0];
}

/**
 * Evaluates real functional/performance level instead of trusting self-declared years alone.
 */
export function evaluateCapacityLevel(
  disciplineId: EngineDisciplineId,
  assessment: InitialCapacityAssessment,
  subTrack?: string
): CapacityEvaluationResult {
  const reasons: string[] = [];
  let score = 0;

  if (disciplineId === 'hypertrophy' || disciplineId === 'strength') {
    const bw = Math.max(45, assessment.bodyweightKg || 72);
    const squatRatio = (assessment.squat1RmKg || 0) / bw;
    const benchRatio = (assessment.bench1RmKg || 0) / bw;
    const deadliftRatio = (assessment.deadlift1RmKg || 0) / bw;
    const hasStrengthData = squatRatio > 0 || benchRatio > 0 || deadliftRatio > 0;

    if (hasStrengthData) {
      if (squatRatio >= 1.75 || benchRatio >= 1.35 || deadliftRatio >= 2.1) {
        score += 3;
        reasons.push('Marcas relativas de fuerza en rango avanzado respecto al peso corporal.');
      } else if (squatRatio >= 1.2 || benchRatio >= 0.9 || deadliftRatio >= 1.5) {
        score += 2;
        reasons.push('Base de fuerza relativa intermedia verificada en levantamientos principales.');
      } else {
        score += 1;
        reasons.push('Relación carga/peso corporal en etapa inicial o de consolidación técnica.');
      }
    } else {
      // Fallback to calisthenics bodyweight control + training consistency
      if (assessment.maxStrictPullUps >= 10 && assessment.maxStrictPushUps >= 25) {
        score += 2;
        reasons.push('Control básico corporal sólido (sin 1RM registrado, se valida por repeticiones estrictas).');
      } else {
        score += 1;
        reasons.push('Sin 1RM registrado; se prioriza progresión técnica segura antes de cargas máximas.');
      }
    }
  } else if (disciplineId === 'calisthenics' || disciplineId === 'weighted_calisthenics' || disciplineId === 'gymnastics') {
    const pull = assessment.maxStrictPullUps;
    const push = assessment.maxStrictPushUps;
    const dips = assessment.maxStrictDips;
    const holdMastery =
      assessment.tuckPlancheSeconds >= 10 ||
      assessment.tuckFrontLeverSeconds >= 10 ||
      assessment.wallHandstandSeconds >= 30 ||
      assessment.freestandingHandstandSeconds >= 10 ||
      assessment.weightedPullUpMaxAddedKg >= 20 ||
      assessment.weightedDipMaxAddedKg >= 25;

    if (pull >= 14 && dips >= 18 && push >= 35 && holdMastery && assessment.wristComfortScore >= 4) {
      score = 3;
      reasons.push(
        `Capacidad verificada (${pull} dominadas estrictas, ${dips} fondos, base isométrica/lastre activa).`
      );
    } else if (pull >= 6 && dips >= 8 && push >= 15 && assessment.hollowBodySeconds >= 25) {
      score = 2;
      reasons.push(
        `Nivel intermedio validado (${pull} dominadas, ${dips} fondos, ${assessment.hollowBodySeconds}s hollow).`
      );
    } else {
      score = 1;
      reasons.push(
        `Capacidad base (${pull} dominadas, ${dips} fondos, ${push} flexiones): se requiere fase fundacional.`
      );
    }

    if (disciplineId === 'calisthenics' && subTrack === 'skills' && assessment.wristComfortScore <= 2) {
      score = Math.min(score, 1);
      reasons.push('Tolerancia actual de muñeca baja (<=2/5): se modera progresión de skills de empuje.');
    }
  } else {
    // Conditioning, endurance, mobility, speed_power, sports
    if (assessment.maxStrictPushUps >= 25 && assessment.hollowBodySeconds >= 40 && (assessment.yearsTraining || 0) >= 2) {
      score = assessment.selfReportedLevel === 'advanced' ? 3 : 2;
      reasons.push('Tolerancia sistémica y control postural validados para carga media-alta.');
    } else if (assessment.maxStrictPushUps >= 12 && assessment.hollowBodySeconds >= 20) {
      score = 2;
      reasons.push('Base atlética intermedia suficiente para trabajo progresivo.');
    } else {
      score = 1;
      reasons.push('Base física en desarrollo: volumen e impacto progresivos.');
    }
  }

  let evaluatedLevel: FitnessLevel = score >= 3 ? 'advanced' : score === 2 ? 'intermediate' : 'beginner';
  const selfRank = assessment.selfReportedLevel === 'advanced' ? 3 : assessment.selfReportedLevel === 'intermediate' ? 2 : 1;
  const evalRank = evaluatedLevel === 'advanced' ? 3 : evaluatedLevel === 'intermediate' ? 2 : 1;
  const downgradedFromSelfReport = evalRank < selfRank;

  if (downgradedFromSelfReport) {
    reasons.push(
      `El usuario indicó "${assessment.selfReportedLevel}", pero las métricas actuales sitúan la preparación en "${evaluatedLevel}" para evitar saltos de carga sin base.`
    );
  }

  return {
    evaluatedLevel,
    confidenceNote:
      downgradedFromSelfReport
        ? 'Nivel calibrado por métricas objetivas de rendimiento por encima del nivel autodeclarado.'
        : 'Nivel consistente entre autoevaluación y métricas de capacidad inicial.',
    score,
    downgradedFromSelfReport,
    reasons,
  };
}
