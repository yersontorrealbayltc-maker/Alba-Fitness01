import {
  AttendanceLog,
  ExerciseItem,
  FitnessGoal,
  FitnessLevel,
  IntervalConfig,
  MembershipTier,
  RoutineDiscipline,
  RoutineFocus,
  UserProfile,
  WorkoutRoutine,
} from '../types';
import { calculateCurrentStreak } from './fitnessUtils';

export type AdaptiveTrainingMode = 'loads' | 'isometrics' | 'intervals' | 'speed_cardio';

export interface DisciplineUnlockStatus {
  unlocked: boolean;
  progressPct: number;
  progressText: string;
  unlockedByMembership: boolean;
}

export interface DisciplineSpec {
  id: RoutineDiscipline;
  label: string;
  tier: 'base' | 'specialized';
  adaptiveMode: AdaptiveTrainingMode;
  baseFocus: RoutineFocus;
  shortDescription: string;
  unlockRequirementLabel: string;
  defaultIntervals?: IntervalConfig;
  minSessions?: number;
  minStreak?: number;
  requiredLevel?: FitnessLevel;
  defaultMinutes: number;
}

export const DISCIPLINE_SPECS: readonly DisciplineSpec[] = [
  {
    id: 'hypertrophy',
    label: 'Hipertrofia',
    tier: 'base',
    adaptiveMode: 'loads',
    baseFocus: 'hypertrophy',
    shortDescription: 'Tensión mecánica y volumen controlado con RIR 1–2.',
    unlockRequirementLabel: 'Modalidad base disponible',
    defaultMinutes: 55,
  },
  {
    id: 'strength',
    label: 'Fuerza',
    tier: 'base',
    adaptiveMode: 'loads',
    baseFocus: 'strength',
    shortDescription: 'Cargas altas (RPE 7.5–9), pausas largas y técnica sólida.',
    unlockRequirementLabel: 'Modalidad base disponible',
    defaultMinutes: 60,
  },
  {
    id: 'cardio',
    label: 'Cardio',
    tier: 'base',
    adaptiveMode: 'speed_cardio',
    baseFocus: 'cardio',
    shortDescription: 'Base aeróbica, zonas de ritmo cardíaco y recuperación activa.',
    unlockRequirementLabel: 'Modalidad base disponible',
    defaultMinutes: 40,
  },
  {
    id: 'mobility',
    label: 'Salud / Movilidad',
    tier: 'base',
    adaptiveMode: 'isometrics',
    baseFocus: 'mobility',
    shortDescription: 'Rango articular activo, estabilidad escapular y salud lumbar.',
    unlockRequirementLabel: 'Modalidad base disponible',
    defaultMinutes: 30,
  },
  {
    id: 'fullbody',
    label: 'Cuerpo completo',
    tier: 'base',
    adaptiveMode: 'loads',
    baseFocus: 'fullbody',
    shortDescription: 'Sesión global balanceada de empuje, tracción y piernas.',
    unlockRequirementLabel: 'Modalidad base disponible',
    defaultMinutes: 50,
  },
  {
    id: 'calisthenics',
    label: 'Calistenia',
    tier: 'specialized',
    adaptiveMode: 'isometrics',
    baseFocus: 'strength',
    shortDescription: 'Dominio corporal con progresiones, retenciones isométricas y control escapular.',
    unlockRequirementLabel: '5 sesiones, racha 3 días o Pro/Elite',
    minSessions: 5,
    minStreak: 3,
    defaultMinutes: 45,
  },
  {
    id: 'weighted_calisthenics',
    label: 'Calistenia Lastrada',
    tier: 'specialized',
    adaptiveMode: 'loads',
    baseFocus: 'strength',
    shortDescription: 'Fuerza relativa con lastre (% RM añadido), rangos 3–6 reps y pausas largas.',
    unlockRequirementLabel: 'Base estricta ≥6 dominadas / ≥8 fondos',
    minSessions: 5,
    defaultMinutes: 55,
  },
  {
    id: 'conditioning',
    label: 'Acondicionamiento',
    tier: 'specialized',
    adaptiveMode: 'intervals',
    baseFocus: 'cardio',
    shortDescription: 'Capacidad de trabajo mixta, densidad metabólica e intervalos estructurados.',
    unlockRequirementLabel: 'Modalidad especializada disponible',
    defaultIntervals: { workSeconds: 40, restSeconds: 20, rounds: 10 },
    defaultMinutes: 35,
  },
  {
    id: 'endurance',
    label: 'Resistencia',
    tier: 'specialized',
    adaptiveMode: 'speed_cardio',
    baseFocus: 'cardio',
    shortDescription: 'Base aeróbica, umbral láctico y eficiencia cardiovascular progresiva.',
    unlockRequirementLabel: 'Modalidad especializada disponible',
    defaultMinutes: 45,
  },
  {
    id: 'hiit',
    label: 'HIIT',
    tier: 'specialized',
    adaptiveMode: 'intervals',
    baseFocus: 'cardio',
    shortDescription: 'Intervalos de alta intensidad (40s trabajo / 20s pausa) para VO2 máx.',
    unlockRequirementLabel: '6 sesiones, nivel Intermedio+ o Pro/Elite',
    defaultIntervals: { workSeconds: 40, restSeconds: 20, rounds: 10 },
    minSessions: 6,
    minStreak: 4,
    requiredLevel: 'intermediate',
    defaultMinutes: 25,
  },
  {
    id: 'tabata',
    label: 'Tabata',
    tier: 'specialized',
    adaptiveMode: 'intervals',
    baseFocus: 'cardio',
    shortDescription: 'Protocolo metabólico clásico 20s máximo esfuerzo / 10s descanso x 8 rondas.',
    unlockRequirementLabel: '8 sesiones, racha 5 días o Pro/Elite',
    defaultIntervals: { workSeconds: 20, restSeconds: 10, rounds: 8 },
    minSessions: 8,
    minStreak: 5,
    defaultMinutes: 20,
  },
  {
    id: 'emom',
    label: 'EMOM',
    tier: 'specialized',
    adaptiveMode: 'intervals',
    baseFocus: 'fullbody',
    shortDescription: 'Cada minuto en el minuto: densidad técnica y resistencia a la fatiga.',
    unlockRequirementLabel: '10 sesiones, racha 7 días o Pro/Elite',
    defaultIntervals: { workSeconds: 45, restSeconds: 15, rounds: 12 },
    minSessions: 10,
    minStreak: 7,
    defaultMinutes: 24,
  },
  {
    id: 'gymnastics',
    label: 'Gimnasia',
    tier: 'specialized',
    adaptiveMode: 'isometrics',
    baseFocus: 'mobility',
    shortDescription: 'Control de línea corporal, pino en pared, L-sit y fuerza en anillas.',
    unlockRequirementLabel: '12 sesiones, nivel Avanzado o Pro/Elite',
    minSessions: 12,
    requiredLevel: 'advanced',
    defaultMinutes: 45,
  },
  {
    id: 'speed_power',
    label: 'Velocidad y Potencia',
    tier: 'specialized',
    adaptiveMode: 'speed_cardio',
    baseFocus: 'strength',
    shortDescription: 'Sprints cortos, pliometría reactiva y tasa de desarrollo de fuerza.',
    unlockRequirementLabel: '14 sesiones, racha 7 días o Pro/Elite',
    minSessions: 14,
    minStreak: 7,
    defaultMinutes: 40,
  },
  {
    id: 'sports',
    label: 'Deportes específicos',
    tier: 'specialized',
    adaptiveMode: 'speed_cardio',
    baseFocus: 'fullbody',
    shortDescription: 'Agilidad multidireccional, rotación de core y transferencia deportiva.',
    unlockRequirementLabel: '5 sesiones, racha 3 días o Pro/Elite',
    minSessions: 5,
    minStreak: 3,
    defaultMinutes: 45,
  },
] as const;

const DISCIPLINE_MAP = new Map<RoutineDiscipline, DisciplineSpec>(
  DISCIPLINE_SPECS.map((d) => [d.id, d])
);

export function getDisciplineSpec(
  discipline?: RoutineDiscipline,
  fallbackFocus: RoutineFocus = 'fullbody'
): DisciplineSpec {
  if (discipline && DISCIPLINE_MAP.has(discipline)) {
    return DISCIPLINE_MAP.get(discipline)!;
  }
  if (DISCIPLINE_MAP.has(fallbackFocus as RoutineDiscipline)) {
    return DISCIPLINE_MAP.get(fallbackFocus as RoutineDiscipline)!;
  }
  return DISCIPLINE_MAP.get('fullbody')!;
}

export function getEffectiveLevelRank(level: FitnessLevel): number {
  if (level === 'advanced') return 3;
  if (level === 'intermediate') return 2;
  return 1;
}

export function getDisciplineUnlockStatus(
  disciplineId: RoutineDiscipline,
  context: {
    sessionsCount: number;
    streakDays: number;
    level: FitnessLevel;
    effectiveTier: MembershipTier;
    isAdmin?: boolean;
  }
): DisciplineUnlockStatus {
  const spec = getDisciplineSpec(disciplineId);
  if (spec.tier === 'base') {
    return {
      unlocked: true,
      progressPct: 100,
      progressText: 'Disponible para todos',
      unlockedByMembership: false,
    };
  }

  const hasPremiumTier =
    Boolean(context.isAdmin) ||
    context.effectiveTier === 'pro' ||
    context.effectiveTier === 'elite';

  return {
    unlocked: true,
    progressPct: 100,
    progressText: hasPremiumTier
      ? 'Habilitada · Nivel Pro/Elite'
      : 'Habilitada · Acceso deportivo abierto',
    unlockedByMembership: hasPremiumTier,
  };
}

export function buildDisciplineStarterRoutine(
  userId: string,
  disciplineId: RoutineDiscipline,
  level: FitnessLevel
): Omit<WorkoutRoutine, 'createdAt' | 'updatedAt'> {
  const spec = getDisciplineSpec(disciplineId);
  const scale = level === 'advanced' ? 1.2 : level === 'beginner' ? 0.8 : 1;
  const routineId = `rt-${disciplineId}-${Date.now().toString(36)}`;

  let exercises: ExerciseItem[];
  let intervals: IntervalConfig | undefined = spec.defaultIntervals
    ? { ...spec.defaultIntervals }
    : undefined;

  switch (disciplineId) {
    case 'calisthenics':
      exercises = [
        {
          id: 'ex-1',
          name: 'Dominadas pronas estrictas',
          muscleGroup: 'Espalda',
          sets: 4,
          reps: level === 'beginner' ? '4-6' : '6-10',
          weightKg: 0,
          restSeconds: 120,
          targetRir: 2,
          tempoOrNotes: 'Depresión escapular antes de flexionar codos.',
        },
        {
          id: 'ex-2',
          name: 'L-Sit isométrico en paralelas',
          muscleGroup: 'Core',
          sets: 4,
          reps: '20s',
          holdSeconds: Math.round(20 * scale),
          weightKg: 0,
          restSeconds: 75,
          tempoOrNotes: 'Empuja hacia abajo con hombros bloqueados.',
        },
        {
          id: 'ex-3',
          name: 'Fondos en paralelas profundos',
          muscleGroup: 'Pecho',
          sets: 4,
          reps: '8-12',
          weightKg: 0,
          restSeconds: 90,
          targetRir: 2,
          tempoOrNotes: 'Baja 3s hasta hombro ligeramente bajo codo.',
        },
        {
          id: 'ex-4',
          name: 'Hollow body hold',
          muscleGroup: 'Core',
          sets: 3,
          reps: '30s',
          holdSeconds: Math.round(30 * scale),
          weightKg: 0,
          restSeconds: 60,
          tempoOrNotes: 'Zona lumbar pegada al suelo sin hueco.',
        },
      ];
      break;
    case 'weighted_calisthenics':
      exercises = [
        {
          id: 'ex-1',
          name: 'Dominadas lastradas en barra',
          muscleGroup: 'Espalda',
          loadType: 'weighted_bodyweight',
          sets: 4,
          reps: '4-6',
          weightKg: 0,
          restSeconds: 180,
          targetRir: 2,
          tempoOrNotes: 'Ajusta el lastre real según tu evaluación (RIR 2); parada completa abajo.',
        },
        {
          id: 'ex-2',
          name: 'Fondos lastrados en paralelas',
          muscleGroup: 'Pecho',
          loadType: 'weighted_bodyweight',
          sets: 4,
          reps: '5-6',
          weightKg: 0,
          restSeconds: 180,
          targetRir: 2,
          tempoOrNotes: 'Estabilidad escapular sin balanceo; sube carga solo tras 2 sesiones sólidas.',
        },
      ];
      break;
    case 'conditioning':
    case 'endurance':
      exercises = [
        {
          id: 'ex-1',
          name: 'Intervalos aeróbicos o carrera en Zona 2–4',
          muscleGroup: 'Full Body',
          loadType: 'cardio_distance',
          sets: disciplineId === 'conditioning' ? 6 : 1,
          reps: disciplineId === 'conditioning' ? '45s' : '30 min',
          weightKg: 0,
          restSeconds: disciplineId === 'conditioning' ? 30 : 0,
          paceOrTarget: disciplineId === 'conditioning' ? 'RPE 7.5-8.5' : '65-75% FCmáx',
        },
      ];
      break;
    case 'gymnastics':
      exercises = [
        {
          id: 'ex-1',
          name: 'Pino asistido pecho a la pared',
          muscleGroup: 'Hombros',
          loadType: 'isometric',
          sets: 4,
          reps: '25s',
          holdSeconds: Math.round(25 * scale),
          weightKg: 0,
          restSeconds: 90,
          tempoOrNotes: 'Empuja el suelo y alinea costillas con pelvis.',
        },
        {
          id: 'ex-2',
          name: 'Soporte en anillas con giro externo',
          muscleGroup: 'Pecho',
          loadType: 'isometric',
          sets: 3,
          reps: '30s',
          holdSeconds: 30,
          weightKg: 0,
          restSeconds: 75,
          tempoOrNotes: 'Codos bloqueados y escápulas deprimidas.',
        },
        {
          id: 'ex-3',
          name: 'Skin the cat en anillas',
          muscleGroup: 'Espalda',
          loadType: 'bodyweight',
          sets: 3,
          reps: '4-5',
          weightKg: 0,
          restSeconds: 90,
          tempoOrNotes: 'Control articular lento de hombro sin balanceos.',
        },
        {
          id: 'ex-4',
          name: 'Tuck Front Lever isométrico',
          muscleGroup: 'Espalda',
          loadType: 'isometric',
          sets: 3,
          reps: '12-15s',
          holdSeconds: 15,
          weightKg: 0,
          restSeconds: 120,
          tempoOrNotes: 'Codos rectos, dorsales deprimidos y cadera a la altura de hombros.',
        },
        {
          id: 'ex-5',
          name: 'Compresión pica sentada',
          muscleGroup: 'Core',
          loadType: 'bodyweight',
          sets: 3,
          reps: '12',
          weightKg: 0,
          restSeconds: 60,
          tempoOrNotes: 'Piernas rectas y puntas extendidas.',
        },
      ];
      break;
    case 'hiit':
      intervals = { workSeconds: 40, restSeconds: 20, rounds: level === 'beginner' ? 8 : 10 };
      exercises = [
        {
          id: 'ex-1',
          name: 'Kettlebell Swing explosivo',
          muscleGroup: 'Full Body',
          sets: 4,
          reps: '40s',
          weightKg: Math.round(16 * scale),
          restSeconds: 20,
          paceOrTarget: '18-22 swings / ronda',
          tempoOrNotes: 'Bisagra rápida de cadera; brazos relajados.',
        },
        {
          id: 'ex-2',
          name: 'Burpees con control técnico',
          muscleGroup: 'Full Body',
          sets: 4,
          reps: '40s',
          weightKg: 0,
          restSeconds: 20,
          paceOrTarget: 'Ritmo constante sin colapsar lumbar',
          tempoOrNotes: 'Aterriza suave con pies completos.',
        },
        {
          id: 'ex-3',
          name: 'Thrusters con mancuernas',
          muscleGroup: 'Piernas',
          sets: 4,
          reps: '40s',
          weightKg: Math.round(10 * scale),
          restSeconds: 20,
          paceOrTarget: '12-15 reps / intervalo',
        },
      ];
      break;
    case 'tabata':
      intervals = { workSeconds: 20, restSeconds: 10, rounds: 8 };
      exercises = [
        {
          id: 'ex-1',
          name: 'Mountain climbers veloces',
          muscleGroup: 'Core',
          sets: 4,
          reps: '20s',
          weightKg: 0,
          restSeconds: 10,
          paceOrTarget: '85-95% FCmáx',
          tempoOrNotes: 'Hombros sobre muñecas, cadera estable.',
        },
        {
          id: 'ex-2',
          name: 'Sentadilla con salto reactivo',
          muscleGroup: 'Piernas',
          sets: 4,
          reps: '20s',
          weightKg: 0,
          restSeconds: 10,
          paceOrTarget: 'Máxima altura con caída suave',
          tempoOrNotes: 'Rodillas alineadas con punteras.',
        },
      ];
      break;
    case 'emom':
      intervals = { workSeconds: 45, restSeconds: 15, rounds: 12 };
      exercises = [
        {
          id: 'ex-1',
          name: 'Minuto impar: Remo con mancuerna o dominadas',
          muscleGroup: 'Espalda',
          sets: 6,
          reps: '10-12',
          weightKg: Math.round(20 * scale),
          restSeconds: 15,
          paceOrTarget: 'Completar en <40s',
          tempoOrNotes: 'Descansa el resto del minuto.',
        },
        {
          id: 'ex-2',
          name: 'Minuto par: Zancadas alternas + Push-ups',
          muscleGroup: 'Full Body',
          sets: 6,
          reps: '12+8',
          weightKg: 0,
          restSeconds: 15,
          paceOrTarget: 'Cadencia fluida en <42s',
        },
      ];
      break;
    case 'speed_power':
      exercises = [
        {
          id: 'ex-1',
          name: 'Sprint lineal aceleración máxima',
          muscleGroup: 'Piernas',
          sets: 6,
          reps: '1 sprint',
          weightKg: 0,
          restSeconds: 120,
          distanceMeters: 30,
          paceOrTarget: '95-100% velocidad máxima',
          tempoOrNotes: 'Recuperación completa entre pasadas.',
        },
        {
          id: 'ex-2',
          name: 'Salto al cajón pliométrico (Box Jump)',
          muscleGroup: 'Piernas',
          sets: 4,
          reps: '5',
          weightKg: 0,
          restSeconds: 90,
          paceOrTarget: 'Máxima potencia · bajar caminando',
          tempoOrNotes: 'Aterrizaje silencioso en media sentadilla.',
        },
        {
          id: 'ex-3',
          name: 'Empuje de trineo o cargada explosiva',
          muscleGroup: 'Full Body',
          sets: 4,
          reps: '4',
          weightKg: Math.round(40 * scale),
          restSeconds: 110,
          distanceMeters: 20,
          paceOrTarget: 'Aceleración continua',
        },
      ];
      break;
    case 'sports':
      exercises = [
        {
          id: 'ex-1',
          name: 'Cambios de dirección y agilidad en conos',
          muscleGroup: 'Piernas',
          sets: 5,
          reps: '2 pasadas',
          weightKg: 0,
          restSeconds: 60,
          distanceMeters: 20,
          paceOrTarget: 'Centro de gravedad bajo en frenado',
        },
        {
          id: 'ex-2',
          name: 'Lanzamiento rotacional o Pallof Press explosivo',
          muscleGroup: 'Core',
          sets: 4,
          reps: '8 c/lado',
          weightKg: Math.round(12 * scale),
          restSeconds: 60,
          paceOrTarget: 'Transferencia cadera-torso',
        },
        {
          id: 'ex-3',
          name: 'Zancada lateral reactiva',
          muscleGroup: 'Piernas',
          sets: 3,
          reps: '10 c/lado',
          weightKg: Math.round(10 * scale),
          restSeconds: 60,
          paceOrTarget: 'Frenado excéntrico firme',
        },
      ];
      break;
    case 'mobility':
      exercises = [
        {
          id: 'ex-1',
          name: 'Plancha con elevación alterna y control pélvico',
          muscleGroup: 'Core',
          sets: 3,
          reps: '35s',
          holdSeconds: 35,
          weightKg: 0,
          restSeconds: 45,
          tempoOrNotes: 'Respiración nasal lenta.',
        },
        {
          id: 'ex-2',
          name: 'Sentadilla goblet con pausa profunda',
          muscleGroup: 'Piernas',
          sets: 3,
          reps: '8',
          holdSeconds: 3,
          weightKg: Math.round(10 * scale),
          restSeconds: 60,
          tempoOrNotes: 'Mantén 3s abajo abriendo caderas.',
        },
        {
          id: 'ex-3',
          name: 'Face pull + rotación externa escapular',
          muscleGroup: 'Hombros',
          sets: 3,
          reps: '15',
          weightKg: Math.round(12 * scale),
          restSeconds: 45,
          tempoOrNotes: 'Control postural en toda la fase.',
        },
      ];
      break;
    case 'cardio':
      exercises = [
        {
          id: 'ex-1',
          name: 'Carrera continua o bici ergométrica Zona 2',
          muscleGroup: 'Full Body',
          sets: 1,
          reps: '25 min',
          weightKg: 0,
          restSeconds: 60,
          distanceMeters: 4000,
          paceOrTarget: '65-75% FCmáx · ritmo conversacional',
        },
        {
          id: 'ex-2',
          name: 'Cambios de ritmo progresivos en cinta',
          muscleGroup: 'Piernas',
          sets: 4,
          reps: '90s',
          weightKg: 0,
          restSeconds: 60,
          distanceMeters: 300,
          paceOrTarget: 'RPE 7.5-8 en tramos rápidos',
        },
      ];
      break;
    case 'strength':
      exercises = [
        {
          id: 'ex-1',
          name: 'Sentadilla trasera con barra',
          muscleGroup: 'Piernas',
          sets: 4,
          reps: '5',
          weightKg: Math.round(65 * scale),
          restSeconds: 150,
          targetRpe: 8,
          targetRir: 2,
          tempoOrNotes: '3-1-X-0',
        },
        {
          id: 'ex-2',
          name: 'Press de banca con barra',
          muscleGroup: 'Pecho',
          sets: 4,
          reps: '5',
          weightKg: Math.round(50 * scale),
          restSeconds: 150,
          targetRpe: 8,
          targetRir: 2,
          tempoOrNotes: 'Pausa 1s en pecho',
        },
        {
          id: 'ex-3',
          name: 'Remo con barra pendiente',
          muscleGroup: 'Espalda',
          sets: 4,
          reps: '6',
          weightKg: Math.round(45 * scale),
          restSeconds: 120,
          targetRpe: 8,
        },
      ];
      break;
    default:
      exercises = [
        {
          id: 'ex-1',
          name: 'Press inclinado con mancuernas',
          muscleGroup: 'Pecho',
          sets: 4,
          reps: '8-10',
          weightKg: Math.round(22 * scale),
          restSeconds: 90,
          targetRir: 2,
          tempoOrNotes: '3-0-1-0',
        },
        {
          id: 'ex-2',
          name: 'Jalón al pecho en polea',
          muscleGroup: 'Espalda',
          sets: 4,
          reps: '10-12',
          weightKg: Math.round(45 * scale),
          restSeconds: 75,
          targetRir: 2,
        },
        {
          id: 'ex-3',
          name: 'Sentadilla Goblet o Prensa inclinada',
          muscleGroup: 'Piernas',
          sets: 4,
          reps: '10-12',
          weightKg: Math.round(50 * scale),
          restSeconds: 90,
          targetRir: 1,
        },
      ];
      break;
  }

  return {
    id: routineId,
    userId,
    title: `${spec.label} · Plan Base`,
    focus: spec.baseFocus,
    discipline: spec.id,
    phaseLabel: disciplineId === 'strength' ? 'fuerza' : 'volumen',
    scheduledDays: ['lun', 'mie', 'vie'],
    estimatedMinutes: spec.defaultMinutes,
    ...(intervals ? { intervals } : {}),
    exercises,
    assignedByCoach: false,
  };
}

export interface SportRecommendation {
  disciplineId: RoutineDiscipline;
  sportTitle: string;
  disciplineLabel: string;
  reason: string;
  matchScore: number;
  unlockStatus: DisciplineUnlockStatus;
}

const GOAL_PRIORITY_MAP: Record<FitnessGoal, { id: RoutineDiscipline; sportTitle: string; reason: string }[]> = {
  hypertrophy: [
    {
      id: 'hypertrophy',
      sportTitle: 'Culturismo Natural / Estética',
      reason: 'Alineado a tu objetivo de hipertrofia y sobrecarga progresiva.',
    },
    {
      id: 'calisthenics',
      sportTitle: 'Street Workout & Calistenia',
      reason: 'Construye tren superior y control corporal con tracción/empuje.',
    },
    {
      id: 'emom',
      sportTitle: 'Acondicionamiento de Densidad (EMOM)',
      reason: 'Aumenta capacidad de trabajo sin perder calidad técnica.',
    },
    {
      id: 'mobility',
      sportTitle: 'Salud Articular & Movilidad',
      reason: 'Mejora rango en sentadilla y press para reclutar más fibras.',
    },
  ],
  strength: [
    {
      id: 'strength',
      sportTitle: 'Powerlifting / Fuerza Máxima',
      reason: 'Ideal para optimizar tus levantamientos básicos y marcas PR.',
    },
    {
      id: 'speed_power',
      sportTitle: 'Atletismo de Potencia & Sprints',
      reason: 'Desarrolla fuerza explosiva y velocidad de reclutamiento.',
    },
    {
      id: 'calisthenics',
      sportTitle: 'Calistenia de Fuerza & Lastrada',
      reason: 'Transfiere tu fuerza relativa a dominadas y fondos.',
    },
    {
      id: 'gymnastics',
      sportTitle: 'Gimnasia Funcional & Anillas',
      reason: 'Estabilidad escapular y core de acero para cargas pesadas.',
    },
  ],
  fat_loss: [
    {
      id: 'hiit',
      sportTitle: 'Entrenamiento Metabólico HIIT',
      reason: 'Eleva el gasto calórico en sesiones cortas y medibles.',
    },
    {
      id: 'tabata',
      sportTitle: 'Protocolo Tabata Express',
      reason: 'Ráfagas de 20s ideales cuando buscas intensidad en poco tiempo.',
    },
    {
      id: 'sports',
      sportTitle: 'Deportes de Cancha (Fútbol / Pádel / Básquet)',
      reason: 'Combina agilidad multidireccional con resistencia aeróbica.',
    },
    {
      id: 'fullbody',
      sportTitle: 'Circuito de Cuerpo Completo',
      reason: 'Mantiene masa muscular mientras mejoras composición corporal.',
    },
  ],
  endurance: [
    {
      id: 'cardio',
      sportTitle: 'Running / Ciclismo Zona 2',
      reason: 'Construye base aeróbica sostenible sin fatiga articular excesiva.',
    },
    {
      id: 'emom',
      sportTitle: 'Resistencia Muscular EMOM',
      reason: 'Sostiene la producción de potencia minuto a minuto.',
    },
    {
      id: 'sports',
      sportTitle: 'Deportes Mixtos & Trail',
      reason: 'Prepara piernas, tobillos y core para terrenos cambiantes.',
    },
    {
      id: 'hiit',
      sportTitle: 'Intervalos VO2 Máx (HIIT)',
      reason: 'Empuja tu umbral anaeróbico y recuperación entre esfuerzos.',
    },
  ],
};

export function recommendSportsAndDisciplines(
  profile: UserProfile,
  logs: AttendanceLog[],
  routines: WorkoutRoutine[],
  effectiveTier: MembershipTier,
  isAdmin = false
): SportRecommendation[] {
  const streakDays = calculateCurrentStreak(logs);
  const sessionsCount = logs.length;
  const practicedSet = new Set<string>(
    routines.map((r) => r.discipline || r.focus)
  );

  const candidates = GOAL_PRIORITY_MAP[profile.goal] || GOAL_PRIORITY_MAP.hypertrophy;

  const scored: SportRecommendation[] = candidates.map((item, idx) => {
    const spec = getDisciplineSpec(item.id);
    const unlockStatus = getDisciplineUnlockStatus(item.id, {
      sessionsCount,
      streakDays,
      level: profile.level,
      effectiveTier,
      isAdmin,
    });
    const noveltyBonus = practicedSet.has(item.id) ? 0 : 8;
    const unlockBonus = unlockStatus.unlocked ? 6 : 0;
    const levelBonus =
      profile.level === 'advanced' && spec.tier === 'specialized' ? 5 : 0;
    const matchScore = Math.min(99, 92 - idx * 4 + noveltyBonus + unlockBonus + levelBonus);

    return {
      disciplineId: item.id,
      sportTitle: item.sportTitle,
      disciplineLabel: spec.label,
      reason: !practicedSet.has(item.id)
        ? `${item.reason} Aún no tienes una rutina activa en esta disciplina.`
        : item.reason,
      matchScore,
      unlockStatus,
    };
  });

  return scored.sort((a, b) => b.matchScore - a.matchScore);
}

export interface PresetProgramSessionTemplate {
  dayLabel: string;
  scheduledDay: 'lun' | 'mar' | 'mie' | 'jue' | 'vie' | 'sab' | 'dom';
  title: string;
  focus: RoutineFocus;
  sessionRole: string;
  estimatedMinutes: number;
  exercises: ExerciseItem[];
}

export interface PresetTrainingProgram {
  id: string;
  title: string;
  description: string;
  objective: FitnessGoal;
  discipline: RoutineDiscipline;
  level: FitnessLevel;
  daysPerWeek: number;
  estimatedMinutes: number;
  equipmentLabel: string;
  splitLabel: string;
  methodologyId: string;
  methodologyLabel: string;
  periodizationLabel: string;
  targetAudience: string;
  requirements: string;
  intensityRule: string;
  progressionRule: string;
  deloadCriteria: string;
  sessions: PresetProgramSessionTemplate[];
}

export const PRESET_TRAINING_PROGRAMS: readonly PresetTrainingProgram[] = [
  {
    id: 'preset-hypertrophy-ul-4d',
    title: 'Hipertrofia Torso / Pierna 4 días',
    description:
      'Distribución equilibrada con frecuencia 2 por grupo muscular, combinando compuestos libres y máquinas guiadas para estimular hipertrofia sin fatiga axial excesiva.',
    objective: 'hypertrophy',
    discipline: 'hypertrophy',
    level: 'intermediate',
    daysPerWeek: 4,
    estimatedMinutes: 60,
    equipmentLabel: 'Gimnasio completo',
    splitLabel: 'Torso / Pierna',
    methodologyId: 'upper_lower',
    methodologyLabel: 'Torso / Pierna · Series tradicionales + Tempo controlado',
    periodizationLabel: 'Acumulación 5 semanas + Descarga semana 6 (Lineal / Doble progresión)',
    targetAudience: 'Atletas intermedios que buscan masa muscular sostenible en 4 sesiones/semana.',
    requirements: 'Dominar patrones básicos de empuje, tracción, sentadilla y bisagra de cadera.',
    intensityRule: 'RIR 1–2 en series efectivas (RPE 8–9) sin llegar al fallo técnico en compuestos.',
    progressionRule: 'Doble progresión: al completar el tope del rango en todas las series 2 sesiones seguidas, sube +2.5% a +5%.',
    deloadCriteria: 'Semana 6 al 60% de series y RIR 3–4, o antes si acumulas 2 sesiones consecutivas con caída de rendimiento.',
    sessions: [
      {
        dayLabel: 'Día 1 · Torso A',
        scheduledDay: 'lun',
        title: 'Torso A (Empuje + Tracción)',
        focus: 'hypertrophy',
        sessionRole: 'Torso fuerza-hipertrofia',
        estimatedMinutes: 60,
        exercises: [
          { id: 'p-ul-1', name: 'Press inclinado con mancuernas', muscleGroup: 'Pecho', loadType: 'external_load', sets: 4, reps: '8-10', weightKg: 0, restSeconds: 120, targetRir: 2 },
          { id: 'p-ul-2', name: 'Remo sentado en polea', muscleGroup: 'Espalda', loadType: 'external_load', sets: 4, reps: '8-12', weightKg: 0, restSeconds: 120, targetRir: 2 },
          { id: 'p-ul-3', name: 'Press convergente en máquina', muscleGroup: 'Pecho', loadType: 'external_load', sets: 3, reps: '10-12', weightKg: 0, restSeconds: 90, targetRir: 1 },
          { id: 'p-ul-4', name: 'Jalón al pecho en polea', muscleGroup: 'Espalda', loadType: 'external_load', sets: 3, reps: '10-12', weightKg: 0, restSeconds: 90, targetRir: 2 },
          { id: 'p-ul-5', name: 'Elevaciones laterales con mancuernas', muscleGroup: 'Hombros', loadType: 'external_load', sets: 3, reps: '12-15', weightKg: 0, restSeconds: 60, targetRir: 1 },
        ],
      },
      {
        dayLabel: 'Día 2 · Pierna A',
        scheduledDay: 'mar',
        title: 'Pierna A (Cuádriceps + Posterior)',
        focus: 'hypertrophy',
        sessionRole: 'Pierna dominante rodilla',
        estimatedMinutes: 60,
        exercises: [
          { id: 'p-ul-6', name: 'Sentadilla trasera con barra', muscleGroup: 'Piernas', loadType: 'external_load', sets: 4, reps: '6-8', weightKg: 0, restSeconds: 150, targetRir: 2 },
          { id: 'p-ul-7', name: 'Peso muerto rumano con barra', muscleGroup: 'Piernas', loadType: 'external_load', sets: 3, reps: '8-10', weightKg: 0, restSeconds: 120, targetRir: 2 },
          { id: 'p-ul-8', name: 'Prensa de piernas 45 grados', muscleGroup: 'Piernas', loadType: 'external_load', sets: 3, reps: '10-12', weightKg: 0, restSeconds: 120, targetRir: 1 },
          { id: 'p-ul-9', name: 'Curl femoral sentado', muscleGroup: 'Piernas', loadType: 'external_load', sets: 3, reps: '10-14', weightKg: 0, restSeconds: 90, targetRir: 1 },
        ],
      },
    ],
  },
  {
    id: 'preset-strength-phul-4d',
    title: 'Fuerza e Hipertrofia PHUL 4 días',
    description:
      'Combina días pesados orientados a fuerza máxima en básicos con días de volumen controlado para sostener hipertrofia estructural y salud articular.',
    objective: 'strength',
    discipline: 'strength',
    level: 'intermediate',
    daysPerWeek: 4,
    estimatedMinutes: 65,
    equipmentLabel: 'Gimnasio con barra y rack',
    splitLabel: 'PHUL (Fuerza / Hipertrofia)',
    methodologyId: 'phul',
    methodologyLabel: 'PHUL · Series tradicionales pesadas + volumen auxiliar',
    periodizationLabel: 'Ondulante Semanal (Bloques de 6 semanas con descarga activa)',
    targetAudience: 'Atletas que desean subir marcas en básicos mientras construyen masa muscular.',
    requirements: 'Experiencia previa con barra libre y comprensión básica de RPE/RIR.',
    intensityRule: 'Días de fuerza a RPE 7.5–8.5 (3–5 reps) y días de hipertrofia a RIR 1–2 (8–12 reps).',
    progressionRule: 'Sube +2.5 kg en básicos cuando todas las series queden en RPE <= 8 con velocidad limpia.',
    deloadCriteria: 'Reduce 40% las series y baja 10% la carga cada 5–6 semanas o ante fatiga persistente.',
    sessions: [
      {
        dayLabel: 'Día 1 · Torso Fuerza',
        scheduledDay: 'lun',
        title: 'PHUL · Torso Fuerza',
        focus: 'strength',
        sessionRole: 'Fuerza tren superior',
        estimatedMinutes: 65,
        exercises: [
          { id: 'p-ph-1', name: 'Press de banca plano con barra', muscleGroup: 'Pecho', loadType: 'external_load', sets: 4, reps: '4-5', weightKg: 0, restSeconds: 180, targetRir: 2 },
          { id: 'p-ph-2', name: 'Remo con barra pendiente', muscleGroup: 'Espalda', loadType: 'external_load', sets: 4, reps: '5-6', weightKg: 0, restSeconds: 150, targetRir: 2 },
          { id: 'p-ph-3', name: 'Press militar estricto con barra', muscleGroup: 'Hombros', loadType: 'external_load', sets: 3, reps: '5-6', weightKg: 0, restSeconds: 150, targetRir: 2 },
          { id: 'p-ph-4', name: 'Dominadas pronas estrictas', muscleGroup: 'Espalda', loadType: 'bodyweight', sets: 3, reps: '6-8', weightKg: 0, restSeconds: 150, targetRir: 2 },
        ],
      },
      {
        dayLabel: 'Día 2 · Pierna Fuerza',
        scheduledDay: 'mar',
        title: 'PHUL · Pierna Fuerza',
        focus: 'strength',
        sessionRole: 'Fuerza tren inferior',
        estimatedMinutes: 65,
        exercises: [
          { id: 'p-ph-5', name: 'Sentadilla trasera con barra', muscleGroup: 'Piernas', loadType: 'external_load', sets: 4, reps: '4-5', weightKg: 0, restSeconds: 180, targetRir: 2 },
          { id: 'p-ph-6', name: 'Peso muerto rumano con barra', muscleGroup: 'Piernas', loadType: 'external_load', sets: 4, reps: '5-6', weightKg: 0, restSeconds: 180, targetRir: 2 },
          { id: 'p-ph-7', name: 'Hack Squat en máquina', muscleGroup: 'Piernas', loadType: 'external_load', sets: 3, reps: '6-8', weightKg: 0, restSeconds: 120, targetRir: 2 },
          { id: 'p-ph-8', name: 'Curl femoral tumbado', muscleGroup: 'Piernas', loadType: 'external_load', sets: 3, reps: '8-10', weightKg: 0, restSeconds: 90, targetRir: 1 },
        ],
      },
    ],
  },
  {
    id: 'preset-calisthenics-base-4d',
    title: 'Calistenia Estricta y Fundamentos de Skills',
    description:
      'Construye tracción vertical, empuje en paralelas, línea hollow y progresiones isométricas limpias sin mezclar fatiga metabólica con trabajo técnico.',
    objective: 'strength',
    discipline: 'calisthenics',
    level: 'beginner',
    daysPerWeek: 4,
    estimatedMinutes: 50,
    equipmentLabel: 'Barra fija, paralelas y suelo',
    splitLabel: 'Empuje-Core / Tracción-Pierna',
    methodologyId: 'calisthenics',
    methodologyLabel: 'Calistenia Progresiva · Isométricos submáximos + Básicos estrictos',
    periodizationLabel: 'Periodización Técnica por Tejidos (6 semanas + test de línea)',
    targetAudience: 'Principiantes e intermedios en calistenia que quieren técnica impecable y base real para skills.',
    requirements: 'Sin dolor agudo en muñecas u hombros; se adapta a tu nivel inicial evaluado.',
    intensityRule: 'Mantén 1–2s de reserva en isométricos y 2 reps en reserva en básicos estrictos.',
    progressionRule: 'Consolida +2s limpios por serie o +1 rep estricta durante 2 sesiones antes de cambiar de palanca.',
    deloadCriteria: 'Reduce 40% las series cada 4–6 semanas o de inmediato ante sobrecarga en codos/muñecas.',
    sessions: [
      {
        dayLabel: 'Día 1 · Empuje + Línea',
        scheduledDay: 'lun',
        title: 'Calistenia · Empuje y Core',
        focus: 'strength',
        sessionRole: 'Técnica empuje y línea corporal',
        estimatedMinutes: 50,
        exercises: [
          { id: 'p-cal-1', name: 'Fondos en paralelas profundos', muscleGroup: 'Pecho', loadType: 'bodyweight', sets: 4, reps: '6-10', weightKg: 0, restSeconds: 120, targetRir: 2 },
          { id: 'p-cal-2', name: 'Flexiones con pies elevados', muscleGroup: 'Pecho', loadType: 'bodyweight', sets: 3, reps: '8-12', weightKg: 0, restSeconds: 90, targetRir: 2 },
          { id: 'p-cal-3', name: 'L-Sit isométrico en paralelas', muscleGroup: 'Core', loadType: 'isometric', sets: 4, reps: '15-20s', holdSeconds: 20, weightKg: 0, restSeconds: 90 },
          { id: 'p-cal-4', name: 'Hollow body hold', muscleGroup: 'Core', loadType: 'isometric', sets: 3, reps: '30s', holdSeconds: 30, weightKg: 0, restSeconds: 60 },
        ],
      },
      {
        dayLabel: 'Día 2 · Tracción + Escápula',
        scheduledDay: 'mie',
        title: 'Calistenia · Tracción Estricta',
        focus: 'strength',
        sessionRole: 'Fuerza de tirón y control escapular',
        estimatedMinutes: 50,
        exercises: [
          { id: 'p-cal-5', name: 'Dominadas pronas estrictas', muscleGroup: 'Espalda', loadType: 'bodyweight', sets: 4, reps: '5-8', weightKg: 0, restSeconds: 150, targetRir: 2 },
          { id: 'p-cal-6', name: 'Remo australiano en barra baja', muscleGroup: 'Espalda', loadType: 'bodyweight', sets: 4, reps: '8-12', weightKg: 0, restSeconds: 90, targetRir: 2 },
          { id: 'p-cal-7', name: 'Tuck Front Lever isométrico', muscleGroup: 'Espalda', loadType: 'isometric', sets: 3, reps: '10-15s', holdSeconds: 12, weightKg: 0, restSeconds: 120 },
        ],
      },
    ],
  },
  {
    id: 'preset-gymnastics-rings-3d',
    title: 'Gimnasia Funcional y Anillas 3 días',
    description:
      'Desarrollo de estabilidad en anillas, línea invertida, compresión de pica y salud tendinosa con volumen controlado.',
    objective: 'strength',
    discipline: 'gymnastics',
    level: 'advanced',
    daysPerWeek: 3,
    estimatedMinutes: 55,
    equipmentLabel: 'Anillas, pared libre y suelo',
    splitLabel: 'Full Body Gimnástico',
    methodologyId: 'calisthenics',
    methodologyLabel: 'Trabajo técnico fresco + fuerza en anillas',
    periodizationLabel: 'Bloques técnicos de 6 semanas con descarga tendinosa en semana 6',
    targetAudience: 'Atletas con base de calistenia que buscan dominio en anillas y pino.',
    requirements: 'Soporte estable 30s en paralelas y mínimo 8 dominadas estrictas sin dolor.',
    intensityRule: 'Calidad técnica primero; detener cualquier serie si los codos flexionan o se pierde la línea.',
    progressionRule: 'Avanza ángulo de anillas o tiempo bajo tensión solo tras 2 sesiones consecutivas sin pérdida técnica.',
    deloadCriteria: 'Semana 6 a la mitad de volumen isométrico manteniendo movilidad activa.',
    sessions: [
      {
        dayLabel: 'Sesión A · Anillas y Pino',
        scheduledDay: 'lun',
        title: 'Gimnasia · Anillas y Pino',
        focus: 'strength',
        sessionRole: 'Línea invertida y soporte en anillas',
        estimatedMinutes: 55,
        exercises: [
          { id: 'p-gym-1', name: 'Pino asistido pecho a la pared', muscleGroup: 'Hombros', loadType: 'isometric', sets: 4, reps: '25-30s', holdSeconds: 25, weightKg: 0, restSeconds: 120 },
          { id: 'p-gym-2', name: 'Soporte en anillas con giro externo', muscleGroup: 'Pecho', loadType: 'isometric', sets: 4, reps: '25-30s', holdSeconds: 25, weightKg: 0, restSeconds: 90 },
          { id: 'p-gym-3', name: 'Remo invertido en anillas', muscleGroup: 'Espalda', loadType: 'bodyweight', sets: 4, reps: '8-12', weightKg: 0, restSeconds: 90, targetRir: 2 },
          { id: 'p-gym-4', name: 'Skin the cat en anillas', muscleGroup: 'Espalda', loadType: 'bodyweight', sets: 3, reps: '4-5', weightKg: 0, restSeconds: 120 },
        ],
      },
    ],
  },
  {
    id: 'preset-endurance-mobility-3d',
    title: 'Resistencia Aeróbica y Movilidad Activa 3 días',
    description:
      'Base cardiovascular en Zona 2 combinada con intervalos controlados y movilidad articular de cadera, torácica y hombros.',
    objective: 'endurance',
    discipline: 'endurance',
    level: 'beginner',
    daysPerWeek: 3,
    estimatedMinutes: 40,
    equipmentLabel: 'Peso corporal o pista / ergómetro',
    splitLabel: 'Zona 2 + Intervalos + Movilidad',
    methodologyId: 'concurrent',
    methodologyLabel: 'Resistencia Polarizada + Movilidad Activa',
    periodizationLabel: 'Lineal aeróbica de 4 semanas con semana de asimilación',
    targetAudience: 'Deportistas que buscan mejorar capacidad cardiovascular, recuperación y rango articular.',
    requirements: 'Apto para todos los niveles regulando ritmo mediante RPE.',
    intensityRule: '80% del tiempo en Zona 2 conversacional (RPE 5–6) y 20% en bloques controlados (RPE 7.5–8).',
    progressionRule: 'Incrementa +10% de duración semanal en Zona 2 durante 3 semanas y asimila en semana 4.',
    deloadCriteria: 'Semana 4 con 30% menos volumen aeróbico manteniendo movilidad diaria.',
    sessions: [
      {
        dayLabel: 'Día 1 · Base Zona 2 + Movilidad',
        scheduledDay: 'mar',
        title: 'Resistencia Zona 2 y Movilidad',
        focus: 'cardio',
        sessionRole: 'Base aeróbica y rango articular',
        estimatedMinutes: 40,
        exercises: [
          { id: 'p-end-1', name: 'Carrera o ergómetro continuo Zona 2', muscleGroup: 'Full Body', loadType: 'cardio_distance', sets: 1, reps: '30 min', weightKg: 0, restSeconds: 0, paceOrTarget: '65-75% FCmáx · RPE 5-6' },
          { id: 'p-end-2', name: 'Movilidad torácica y cadera 90/90', muscleGroup: 'Core', loadType: 'bodyweight', sets: 3, reps: '8 c/lado', weightKg: 0, restSeconds: 45 },
        ],
      },
    ],
  },
];

export function filterPresetPrograms(filters: {
  objective?: FitnessGoal | 'all';
  level?: FitnessLevel | 'all';
  discipline?: RoutineDiscipline | 'all';
  maxDays?: number;
}): PresetTrainingProgram[] {
  return PRESET_TRAINING_PROGRAMS.filter((prog) => {
    if (filters.objective && filters.objective !== 'all' && prog.objective !== filters.objective) {
      return false;
    }
    if (filters.level && filters.level !== 'all' && prog.level !== filters.level) {
      return false;
    }
    if (filters.discipline && filters.discipline !== 'all' && prog.discipline !== filters.discipline) {
      return false;
    }
    if (typeof filters.maxDays === 'number' && prog.daysPerWeek > filters.maxDays) {
      return false;
    }
    return true;
  });
}

export function buildRoutinesFromPresetProgram(
  userId: string,
  program: PresetTrainingProgram
): Array<Omit<WorkoutRoutine, 'createdAt' | 'updatedAt'>> {
  const stamp = Date.now().toString(36);
  return program.sessions.map((session, idx) => ({
    id: `rt-preset-${program.id}-${idx + 1}-${stamp}`,
    userId,
    title: session.title,
    focus: session.focus,
    discipline: program.discipline,
    level: program.level,
    methodologyId: program.methodologyId,
    programId: program.id,
    sessionRole: session.sessionRole,
    sessionPurpose: `${program.title} · ${program.periodizationLabel}`,
    notes: `${program.intensityRule} ${program.progressionRule}`.slice(0, 480),
    scheduledDays: [session.scheduledDay],
    estimatedMinutes: session.estimatedMinutes,
    exercises: session.exercises.map((ex, exIdx) => ({
      ...ex,
      id: `${ex.id}-${stamp}-${exIdx}`,
    })),
    assignedByCoach: false,
  }));
}
