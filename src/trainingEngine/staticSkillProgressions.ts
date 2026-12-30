import type { ModalityProgressionLadder } from '../coachDecisionEngine/progressionLadders.js';
import type {
  EngineExerciseEntry,
  EquipmentCategoryId,
  ExerciseQualityTag,
  ExerciseSchematicPattern,
  GymnasticsApparatusId,
  InitialCapacityAssessment,
  JointLimitationFlag,
  SkillDefinition,
  SkillModality,
  SkillProgressionStep,
} from './types.js';

export type StaticSkillId = 'skill_full_planche' | 'skill_front_lever';

export type StaticSkillStageKey =
  | 'lean'
  | 'tuck'
  | 'advanced_tuck'
  | 'one_leg'
  | 'straddle'
  | 'half_lay'
  | 'full';

export type StaticSkillAlternativeBranchGroup = 'intermediate_lever';

export type StaticSkillVisual2DPattern =
  | 'planche_lean'
  | 'tuck_planche'
  | 'planche'
  | 'tuck_front_lever'
  | 'front_lever';

export interface StaticSkillStageDefinition {
  id: string;
  skillId: StaticSkillId;
  stageKey: StaticSkillStageKey;
  order: number;
  name: string;
  shortLabel: string;
  exerciseId: string;
  catalogId: string;
  libraryId?: string;
  legacyExerciseIds: string[];
  legacyStepIds: string[];
  aliases: string[];
  /**
   * Alternative intermediate branch group (one-leg / half-lay / straddle):
   * athletes do NOT need to complete all branches in the group to advance to Full.
   */
  alternativeBranchGroup?: StaticSkillAlternativeBranchGroup;
  alternativeStageIds?: string[];
  holdSecondsTarget: string;
  minAdvanceSeconds: number;
  defaultHoldSeconds: number;
  defaultRestSeconds: number;
  difficulty: 'beginner' | 'intermediate' | 'advanced';
  equipmentRequired: EquipmentCategoryId[];
  equipmentLabel: string;
  jointStress: JointLimitationFlag[];
  prerequisites: string[];
  advancementCriteria: string[];
  regression: string;
  regressionTrigger: string;
  commonMistakes: string[];
  jointPainWarning: string;
  technicalCues: string[];
  movementPattern: string;
  movementIntent: string;
  /**
   * Dedicated 2D drawing pattern ONLY when an exact stage drawing exists.
   * null means no dedicated drawing exists yet and UI must NOT reuse another stage's drawing.
   */
  dedicatedVisual2DPattern: StaticSkillVisual2DPattern | null;
  progressionOf?: string;
  regressionOf?: string;
}

export interface StaticSkillSupportWorkDefinition {
  id: string;
  skillId: StaticSkillId;
  modality: Exclude<SkillModality, 'isometric'>;
  name: string;
  muscleGroup: 'Hombros' | 'Espalda' | 'Core';
  secondaryMuscles: Array<'Pecho' | 'Core' | 'Brazos' | 'Espalda'>;
  disciplines: Array<'calisthenics' | 'gymnastics' | 'hypertrophy'>;
  subTracks: string[];
  equipmentRequired: EquipmentCategoryId[];
  loadType: 'bodyweight' | 'external_load';
  difficulty: 'beginner' | 'intermediate' | 'advanced';
  jointStress: JointLimitationFlag[];
  movementPattern: string;
  targetCapability: string;
  movementIntent: string;
  defaultReps: string;
  defaultRestSeconds: number;
  cues: string[];
  substituteFamily: string;
  progressionOf?: string;
  regressionOf?: string;
  dedicatedVisual2DPattern: StaticSkillVisual2DPattern | null;
}

export interface StaticSkillProgressionSpec {
  skillId: StaticSkillId;
  ladderId: 'planche' | 'front_lever';
  analyticsId: 'planche' | 'front_lever';
  legacyCatalogId: 'cat-planche' | 'cat-front-lever';
  title: string;
  shortName: string;
  category: 'empuje_estatico' | 'traccion_estatica';
  difficultyTier: 'avanzado' | 'elite';
  surfacesAndEquipment: EquipmentCategoryId[];
  apparatusTags?: GymnasticsApparatusId[];
  muscleGroup: 'Hombros' | 'Espalda';
  secondaryMuscles: Array<'Pecho' | 'Core' | 'Brazos'>;
  prerequisiteThresholds: SkillDefinition['prerequisiteThresholds'];
  jointDemands: string[];
  anatomicalNotes: string;
  stages: readonly StaticSkillStageDefinition[];
  supportWork: readonly StaticSkillSupportWorkDefinition[];
}

export const STATIC_SKILL_PROGRESSIONS: Record<StaticSkillId, StaticSkillProgressionSpec> = {
  skill_full_planche: {
    skillId: 'skill_full_planche',
    ladderId: 'planche',
    analyticsId: 'planche',
    legacyCatalogId: 'cat-planche',
    title: 'Planche (Lean -> Tuck -> Advanced Tuck -> One-Leg / Straddle / Half-Lay -> Full)',
    shortName: 'Planche',
    category: 'empuje_estatico',
    difficultyTier: 'elite',
    surfacesAndEquipment: ['suelo', 'paralelas', 'anillas', 'bandas_elasticas', 'gym', 'home_dumbbells'],
    muscleGroup: 'Hombros',
    secondaryMuscles: ['Pecho', 'Core', 'Brazos'],
    prerequisiteThresholds: {
      minPushUps: 30,
      minDips: 18,
      minPlancheLeanSec: 25,
      minTuckPlancheSec: 12,
      minAdvTuckPlancheSec: 10,
      minStraddlePlancheSec: 6,
      minWristScore: 4,
      minHollowSec: 35,
    },
    jointDemands: [
      'Extensión máxima de muñeca bajo compresión anterior',
      'Tendón distal del bíceps en codo bloqueado (brazos rectos)',
      'Deltoides anterior y serrato en protracción escapular sostenida',
    ],
    anatomicalNotes:
      'La longitud del fémur y del torso modifica la palanca mecánica: One-Leg, Straddle y Half-Lay funcionan como caminos alternativos antes de Full Planche sin obligar a completar los tres.',
    stages: [
      {
        id: 'pl_lean',
        skillId: 'skill_full_planche',
        stageKey: 'lean',
        order: 1,
        name: 'Planche Lean',
        shortLabel: 'Planche Lean',
        exerciseId: 'ex-planche-lean',
        catalogId: 'cat-planche-lean',
        libraryId: 'lib-planche-lean',
        legacyExerciseIds: ['lib-planche-lean', 'cat-planche'],
        legacyStepIds: [],
        aliases: ['planche lean', 'planche lean en suelo', 'planche lean en paralelas', 'frog stand'],
        holdSecondsTarget: '20-30s',
        minAdvanceSeconds: 25,
        defaultHoldSeconds: 20,
        defaultRestSeconds: 120,
        difficulty: 'beginner',
        equipmentRequired: ['suelo', 'paralelas'],
        equipmentLabel: 'Suelo o Paralelas bajas',
        jointStress: ['wrist_pain', 'elbow_tendonitis'],
        prerequisites: [
          '20+ flexiones estrictas y 30s de Hollow Body limpio.',
          'Tolerancia de muñeca >= 3/5 sin dolor agudo en apoyo.',
        ],
        advancementCriteria: [
          'Sostener 4x25s continuos con hombros claramente adelantados sobre muñecas, codos 100% bloqueados y retroversión pélvica estable en 2 sesiones seguidas.',
        ],
        regression: 'Reducir inclinación anterior de hombros, rotar dedos 30-45° afuera o pasar a paralelas bajas.',
        regressionTrigger: 'Molestia en muñeca, pérdida de bloqueo de codo o hundimiento lumbar.',
        commonMistakes: [
          'Flexionar ligeramente los codos para aliviar el bíceps distal.',
          'Retraer escápulas o dejar caer la zona lumbar.',
          'Inclinar demasiado rápido sin calentar muñecas ni respetar el bloqueo de codo.',
        ],
        jointPainWarning:
          'Aviso articular (muñecas, codos y hombros): si aparece dolor punzante en muñeca, cara anterior del codo (bíceps distal) o parte frontal del hombro, detén la serie, pasa a paralelas y reduce la inclinación.',
        technicalCues: ['Protracción y depresión escapular', 'Codos 100% bloqueados', 'Retroversión pélvica (hollow)'],
        movementPattern: 'Protracción e inclinación de brazos rectos',
        movementIntent: 'Mantener codos bloqueados y hombros adelantados con protracción escapular máxima',
        dedicatedVisual2DPattern: 'planche_lean',
        progressionOf: 'ex-tuck-planche',
        regressionOf: 'ex-planche-scap-shrugs',
      },
      {
        id: 'pl_tuck',
        skillId: 'skill_full_planche',
        stageKey: 'tuck',
        order: 2,
        name: 'Tuck Planche',
        shortLabel: 'Tuck Planche',
        exerciseId: 'ex-tuck-planche',
        catalogId: 'cat-tuck-planche',
        libraryId: 'lib-tuck-planche',
        legacyExerciseIds: ['lib-tuck-planche'],
        legacyStepIds: [],
        aliases: ['tuck planche', 'tuck planche hold'],
        holdSecondsTarget: '12-15s',
        minAdvanceSeconds: 12,
        defaultHoldSeconds: 12,
        defaultRestSeconds: 150,
        difficulty: 'intermediate',
        equipmentRequired: ['paralelas', 'suelo'],
        equipmentLabel: 'Paralelas bajas o Suelo',
        jointStress: ['wrist_pain', 'elbow_tendonitis'],
        prerequisites: [
          'Planche Lean >= 25s limpios y >= 8 fondos estrictos en paralelas.',
          'Tolerancia de muñeca y codo >= 3/5 sin molestias 48h post-sesión.',
        ],
        advancementCriteria: [
          'Acumular 4x12-15s continuos con cadera alineada a la altura de los hombros, escápulas protruidas y codos bloqueados en 2 sesiones consecutivas.',
        ],
        regression: 'Volver a Planche Lean con pies elevados o Tuck Planche asistido con banda ligera.',
        regressionTrigger: 'Doblar codos, caer por debajo de 6s por fatiga o molestia en antebrazo/bíceps.',
        commonMistakes: [
          'Dejar la cadera muy por debajo de los hombros.',
          'Flexionar codos al despegar los pies del suelo.',
          'Perder la protracción escapular hundiendo el pecho entre los hombros.',
        ],
        jointPainWarning:
          'Aviso articular (muñecas, codos y hombros): controla el volumen de brazos rectos; ante dolor en muñecas, tendón distal del bíceps o deltoides anterior, baja a Planche Lean en paralelas.',
        technicalCues: ['Rodillas pegadas al pecho', 'Hombros adelantados sobre manos', 'Cadera a la altura de hombros'],
        movementPattern: 'Isometría agrupada de empuje horizontal en suspensión',
        movementIntent: 'Sostener suspensión agrupada dejando 1-2s en reserva con bloqueo total de codos',
        dedicatedVisual2DPattern: 'tuck_planche',
        progressionOf: 'ex-adv-tuck-planche',
        regressionOf: 'ex-planche-lean',
      },
      {
        id: 'pl_adv_tuck',
        skillId: 'skill_full_planche',
        stageKey: 'advanced_tuck',
        order: 3,
        name: 'Advanced Tuck Planche',
        shortLabel: 'Adv. Tuck Planche',
        exerciseId: 'ex-adv-tuck-planche',
        catalogId: 'cat-adv-tuck-planche',
        legacyExerciseIds: [],
        legacyStepIds: [],
        aliases: ['advanced tuck planche', 'adv tuck planche', 'adv. tuck planche'],
        holdSecondsTarget: '8-12s',
        minAdvanceSeconds: 10,
        defaultHoldSeconds: 10,
        defaultRestSeconds: 150,
        difficulty: 'intermediate',
        equipmentRequired: ['paralelas', 'suelo'],
        equipmentLabel: 'Paralelas bajas o Suelo',
        jointStress: ['wrist_pain', 'elbow_tendonitis', 'shoulder_impingement'],
        prerequisites: [
          'Tuck Planche limpio >= 12s con cadera a la altura de hombros.',
          'Tolerancia de muñeca >= 4/5 y 15+ fondos estrictos.',
        ],
        advancementCriteria: [
          'Sostener 4x10s continuos con espalda plana paralela al suelo, rodillas alejadas del pecho (~90° cadera) y protracción firme sin doblar codos.',
        ],
        regression: 'Regresar a Tuck Planche compacto o usar banda elástica calibrada para mantener espalda plana.',
        regressionTrigger: 'Colapso lumbar, pérdida de inclinación o irritación en bíceps distal/hombro.',
        commonMistakes: [
          'Mantener las rodillas pegadas al pecho creyendo que es Advanced Tuck.',
          'Arquear la zona lumbar perdiendo la retroversión pélvica.',
          'Doblar codos al abrir el ángulo de cadera.',
        ],
        jointPainWarning:
          'Aviso articular (muñecas, codos y hombros): la palanca aumenta bruscamente; si notas tirón en tendón del bíceps, muñeca o pinzamiento anterior de hombro, reduce la apertura a Tuck.',
        technicalCues: ['Espalda plana horizontal', 'Rodillas abiertas ~90° respecto al torso', 'Protracción constante'],
        movementPattern: 'Isometría de Planche con extensión parcial de cadera',
        movementIntent: 'Alinear espalda horizontal abriendo el ángulo de cadera sin perder bloqueo de codos',
        dedicatedVisual2DPattern: null,
        progressionOf: 'ex-straddle-planche-band',
        regressionOf: 'ex-tuck-planche',
      },
      {
        id: 'pl_one_leg',
        skillId: 'skill_full_planche',
        stageKey: 'one_leg',
        order: 4,
        name: 'One-Leg Planche',
        shortLabel: 'One-Leg Planche',
        exerciseId: 'ex-one-leg-planche',
        catalogId: 'cat-one-leg-planche',
        legacyExerciseIds: [],
        legacyStepIds: [],
        aliases: ['one-leg planche', 'one leg planche', 'planche una pierna'],
        alternativeBranchGroup: 'intermediate_lever',
        alternativeStageIds: ['pl_straddle', 'pl_half_lay'],
        holdSecondsTarget: '6-10s',
        minAdvanceSeconds: 8,
        defaultHoldSeconds: 8,
        defaultRestSeconds: 180,
        difficulty: 'intermediate',
        equipmentRequired: ['paralelas', 'suelo', 'bandas_elasticas'],
        equipmentLabel: 'Paralelas bajas o Suelo',
        jointStress: ['wrist_pain', 'elbow_tendonitis', 'shoulder_impingement'],
        prerequisites: [
          'Advanced Tuck Planche limpio >= 10s con espalda horizontal.',
          'Camino alternativo a Straddle y Half-Lay: no es obligatorio completar los tres.',
        ],
        advancementCriteria: [
          'Sostener 4x8s alternando pierna izquierda y derecha con pelvis nivelada, glúteo extendido firme y codos 100% bloqueados.',
        ],
        regression: 'Regresar a Advanced Tuck Planche o asistir con banda elástica en cadera.',
        regressionTrigger: 'Rotación pélvica marcada, flexión de codos o molestia en hombro/codo.',
        commonMistakes: [
          'Dejar caer la pierna extendida por debajo de la línea horizontal.',
          'Rotar la cadera hacia el lado de la pierna recogida.',
          'Compensar doblando los codos o perdiendo protracción escapular.',
        ],
        jointPainWarning:
          'Aviso articular (muñecas, codos y hombros): alterna siempre ambos lados y detén la serie ante cualquier molestia en muñecas, bíceps distal u hombros.',
        technicalCues: ['Pelvis cuadrada sin rotar', 'Pierna extendida en línea con torso', 'Alternar lado cada serie'],
        movementPattern: 'Isometría asimétrica de palanca intermedia en Planche',
        movementIntent: 'Transferir la palanca de Advanced Tuck hacia extensión completa manteniendo simetría pélvica',
        dedicatedVisual2DPattern: null,
        progressionOf: 'ex-full-planche',
        regressionOf: 'ex-adv-tuck-planche',
      },
      {
        id: 'pl_straddle',
        skillId: 'skill_full_planche',
        stageKey: 'straddle',
        order: 5,
        name: 'Straddle Planche',
        shortLabel: 'Straddle Planche',
        exerciseId: 'ex-straddle-planche-band',
        catalogId: 'cat-straddle-planche',
        legacyExerciseIds: [],
        legacyStepIds: [],
        aliases: ['straddle planche', 'straddle planche hold', 'planche abierta'],
        alternativeBranchGroup: 'intermediate_lever',
        alternativeStageIds: ['pl_one_leg', 'pl_half_lay'],
        holdSecondsTarget: '5-8s',
        minAdvanceSeconds: 6,
        defaultHoldSeconds: 6,
        defaultRestSeconds: 180,
        difficulty: 'intermediate',
        equipmentRequired: ['paralelas', 'suelo', 'bandas_elasticas'],
        equipmentLabel: 'Paralelas bajas o Suelo',
        jointStress: ['wrist_pain', 'elbow_tendonitis', 'shoulder_impingement'],
        prerequisites: [
          'Advanced Tuck Planche limpio >= 10s y tolerancia articular >= 4/5.',
          'Camino alternativo a One-Leg y Half-Lay: puedes avanzar a Full desde cualquiera de las tres variantes.',
        ],
        advancementCriteria: [
          'Sostener 4x6-8s continuos en Straddle horizontal limpio con glúteos apretados, sin piking y con bloqueo total de codos.',
        ],
        regression: 'Usar banda elástica ligera o volver a Advanced Tuck / One-Leg Planche.',
        regressionTrigger: 'Piking excesivo de cadera, pérdida de protracción o irritación en bíceps/muñeca.',
        commonMistakes: [
          'Elevar demasiado la cadera (piking) para acortar la palanca.',
          'Doblar rodillas o codos al abrir piernas.',
          'Hundir escápulas perdiendo la protracción sobre las manos.',
        ],
        jointPainWarning:
          'Aviso articular (muñecas, codos y hombros): exige máxima carga en tendón distal del bíceps, muñecas y deltoides anterior; para ante dolor agudo y descarga a paralelas o banda.',
        technicalCues: ['Apertura activa de cadera', 'Glúteos y piernas tensos en línea', 'Cero flexión de codo'],
        movementPattern: 'Isometría avanzada de Planche en apertura lateral',
        movementIntent: 'Mantener línea horizontal en Straddle sin arquear lumbar ni perder protracción',
        dedicatedVisual2DPattern: null,
        progressionOf: 'ex-full-planche',
        regressionOf: 'ex-adv-tuck-planche',
      },
      {
        id: 'pl_half_lay',
        skillId: 'skill_full_planche',
        stageKey: 'half_lay',
        order: 6,
        name: 'Half-Lay Planche',
        shortLabel: 'Half-Lay Planche',
        exerciseId: 'ex-half-lay-planche',
        catalogId: 'cat-half-lay-planche',
        legacyExerciseIds: [],
        legacyStepIds: [],
        aliases: ['half-lay planche', 'half lay planche', 'planche half lay'],
        alternativeBranchGroup: 'intermediate_lever',
        alternativeStageIds: ['pl_one_leg', 'pl_straddle'],
        holdSecondsTarget: '5-8s',
        minAdvanceSeconds: 6,
        defaultHoldSeconds: 6,
        defaultRestSeconds: 180,
        difficulty: 'intermediate',
        equipmentRequired: ['paralelas', 'suelo', 'bandas_elasticas'],
        equipmentLabel: 'Paralelas bajas o Suelo',
        jointStress: ['wrist_pain', 'elbow_tendonitis', 'shoulder_impingement'],
        prerequisites: [
          'Advanced Tuck Planche limpio >= 10s (alternativa directa a One-Leg y Straddle, ideal si falta apertura de cadera).',
        ],
        advancementCriteria: [
          'Sostener 4x6-8s con caderas completamente extendidas en línea horizontal, rodillas flexionadas a ~90° y codos 100% rectos.',
        ],
        regression: 'Regresar a Advanced Tuck Planche o asistir con banda calibrada.',
        regressionTrigger: 'Caída lumbar, flexión de codos o sobrecarga en muñecas/hombros.',
        commonMistakes: [
          'Flexionar la cadera convirtiéndolo en un Advanced Tuck.',
          'Hiperextender la zona lumbar al llevar los muslos atrás.',
          'Perder el bloqueo de codos o la inclinación de hombros sobre muñecas.',
        ],
        jointPainWarning:
          'Aviso articular (muñecas, codos y hombros): palanca muy cercana a Full; respeta descansos de 3 min y detén ante dolor en muñecas, bíceps distal u hombros.',
        technicalCues: ['Cadera alineada y extendida', 'Rodillas flexionadas a 90° juntas', 'Retroversión pélvica activa'],
        movementPattern: 'Isometría de Planche con cadera extendida y rodillas flexionadas',
        movementIntent: 'Acercar el centro de masa a Full Planche sin depender de flexibilidad Straddle',
        dedicatedVisual2DPattern: null,
        progressionOf: 'ex-full-planche',
        regressionOf: 'ex-adv-tuck-planche',
      },
      {
        id: 'pl_full',
        skillId: 'skill_full_planche',
        stageKey: 'full',
        order: 7,
        name: 'Full Planche',
        shortLabel: 'Full Planche',
        exerciseId: 'ex-full-planche',
        catalogId: 'cat-full-planche',
        legacyExerciseIds: ['cal-full-planche'],
        legacyStepIds: [],
        aliases: ['full planche', 'full planche hold', 'planche completa'],
        holdSecondsTarget: '4-6s',
        minAdvanceSeconds: 5,
        defaultHoldSeconds: 5,
        defaultRestSeconds: 210,
        difficulty: 'advanced',
        equipmentRequired: ['paralelas', 'suelo', 'anillas'],
        equipmentLabel: 'Paralelas bajas, Suelo o Anillas',
        jointStress: ['wrist_pain', 'elbow_tendonitis', 'shoulder_impingement'],
        prerequisites: [
          'Dominar al menos una variante intermedia (One-Leg >= 8s, Straddle >= 6s o Half-Lay >= 6s) con técnica limpia.',
          'Tolerancia articular >= 4/5 sin dolor en muñecas, codos ni hombros.',
        ],
        advancementCriteria: [
          'Consolidar 4x5-6s de Full Planche completamente horizontal (línea cabeza-cadera-tobillos) con codos bloqueados y protracción limpia.',
        ],
        regression: 'Regresar a Straddle, Half-Lay o One-Leg Planche con control de volumen.',
        regressionTrigger: 'Cualquier señal de sobrecarga en tendón distal del bíceps, muñecas u hombro anterior.',
        commonMistakes: [
          'Hundir la zona lumbar (banana back) o elevar cadera en pica.',
          'Flexionar codos para sostener más segundos.',
          'Perder protracción escapular o intentar Full sin consolidar palancas intermedias.',
        ],
        jointPainWarning:
          'Aviso articular (muñecas, codos y hombros): máxima exigencia de brazo recto; suspende intentos de Full ante cualquier dolor en muñecas, bíceps distal o parte anterior del hombro.',
        technicalCues: ['Línea recta cabeza-tobillos', 'Protracción escapular sostenida', 'Codos 100% bloqueados'],
        movementPattern: 'Isometría completa de Planche horizontal',
        movementIntent: 'Sostener cuerpo extendido horizontal con proyección controlada del centro de masa',
        dedicatedVisual2DPattern: 'planche',
        regressionOf: 'ex-straddle-planche-band',
      },
    ],
    supportWork: [
      {
        id: 'ex-planche-scap-shrugs',
        skillId: 'skill_full_planche',
        modality: 'accessory',
        name: 'Protracción escapular en Planche Lean (Scapular Push-Ups en paralelas)',
        muscleGroup: 'Hombros',
        secondaryMuscles: ['Pecho', 'Core'],
        disciplines: ['calisthenics', 'gymnastics'],
        subTracks: ['skills', 'preparacion_articular'],
        equipmentRequired: ['paralelas', 'suelo', 'bodyweight'],
        loadType: 'bodyweight',
        difficulty: 'beginner',
        jointStress: [],
        movementPattern: 'Protracción y depresión escapular de brazos rectos',
        targetCapability: 'Planche · Apoyo accesorio escapular',
        movementIntent: 'Empujar serrato al máximo sin doblar codos y sostener 2s en cada repetición',
        defaultReps: '10-12',
        defaultRestSeconds: 75,
        cues: ['Usar paralelas si hay sensibilidad de muñeca', 'Codos totalmente bloqueados'],
        substituteFamily: 'planche_accessory',
        progressionOf: 'ex-planche-lean',
        dedicatedVisual2DPattern: 'planche_lean',
      },
      {
        id: 'ex-planche-zanetti-press',
        skillId: 'skill_full_planche',
        modality: 'accessory',
        name: 'Elevaciones frontales a brazos rectos tipo Zanetti para Planche',
        muscleGroup: 'Hombros',
        secondaryMuscles: ['Pecho', 'Brazos'],
        disciplines: ['calisthenics', 'gymnastics'],
        subTracks: ['skills', 'pesas_complementarias'],
        equipmentRequired: ['home_dumbbells', 'gym', 'bandas_elasticas'],
        loadType: 'external_load',
        difficulty: 'intermediate',
        jointStress: ['elbow_tendonitis'],
        movementPattern: 'Fuerza accesoria de deltoides anterior y tendón bicipital',
        targetCapability: 'Planche · Apoyo accesorio específico',
        movementIntent: 'Subida controlada a brazos rectos hasta línea horizontal y pausa 2s',
        defaultReps: '8-10',
        defaultRestSeconds: 90,
        cues: ['Cero impulso de torso', 'Priorizar tensión tendinosa limpia sobre peso alto'],
        substituteFamily: 'planche_accessory',
        progressionOf: 'ex-tuck-planche',
        dedicatedVisual2DPattern: null,
      },
      {
        id: 'ex-pseudo-planche-pushup',
        skillId: 'skill_full_planche',
        modality: 'dynamic',
        name: 'Pseudo Planche Push-Ups (con pausa en inclinación)',
        muscleGroup: 'Hombros',
        secondaryMuscles: ['Pecho', 'Brazos'],
        disciplines: ['calisthenics'],
        subTracks: ['skills', 'basica'],
        equipmentRequired: ['suelo', 'paralelas'],
        loadType: 'bodyweight',
        difficulty: 'beginner',
        jointStress: ['wrist_pain'],
        movementPattern: 'Empuje dinámico inclinado específico de Planche',
        targetCapability: 'Planche · Apoyo dinámico',
        movementIntent: 'Mantener hombros delante de las manos durante todo el recorrido',
        defaultReps: '6-8',
        defaultRestSeconds: 120,
        cues: ['Codos pegados a costillas', 'Protracción arriba de 1s'],
        substituteFamily: 'planche_dynamic',
        progressionOf: 'ex-tuck-planche-pushup',
        dedicatedVisual2DPattern: 'planche_lean',
      },
      {
        id: 'ex-tuck-planche-pushup',
        skillId: 'skill_full_planche',
        modality: 'dynamic',
        name: 'Tuck Planche Push-Ups / Press progresivo a Tuck',
        muscleGroup: 'Hombros',
        secondaryMuscles: ['Pecho', 'Brazos', 'Core'],
        disciplines: ['calisthenics', 'gymnastics'],
        subTracks: ['skills', 'dinamico'],
        equipmentRequired: ['paralelas', 'suelo'],
        loadType: 'bodyweight',
        difficulty: 'intermediate',
        jointStress: ['wrist_pain', 'elbow_tendonitis'],
        movementPattern: 'Empuje dinámico suspendido específico de Planche',
        targetCapability: 'Planche · Apoyo dinámico suspendido',
        movementIntent: 'Bajada controlada manteniendo inclinación anterior y bloqueo firme arriba',
        defaultReps: '4-6',
        defaultRestSeconds: 150,
        cues: ['Rodillas compactas en Tuck', 'Hombros adelantados durante toda la rep'],
        substituteFamily: 'planche_dynamic',
        regressionOf: 'ex-pseudo-planche-pushup',
        dedicatedVisual2DPattern: 'tuck_planche',
      },
      {
        id: 'ex-planche-negatives',
        skillId: 'skill_full_planche',
        modality: 'negative',
        name: 'Negativas controladas de Planche (bajada 3–5s desde pino/tuck)',
        muscleGroup: 'Hombros',
        secondaryMuscles: ['Pecho', 'Core'],
        disciplines: ['calisthenics', 'gymnastics'],
        subTracks: ['skills', 'dinamico'],
        equipmentRequired: ['paralelas', 'suelo'],
        loadType: 'bodyweight',
        difficulty: 'intermediate',
        jointStress: ['wrist_pain', 'elbow_tendonitis'],
        movementPattern: 'Excéntrica lenta a brazos rectos',
        targetCapability: 'Planche · Apoyo de negativas controladas',
        movementIntent: 'Frenar el descenso 3–5 segundos pasando por horizontal sin flexionar codos',
        defaultReps: '3-4 (4s exc.)',
        defaultRestSeconds: 150,
        cues: ['Protracción sostenida en la bajada', 'No colapsar cadera debajo de hombros'],
        substituteFamily: 'planche_negative',
        progressionOf: 'ex-tuck-planche',
        regressionOf: 'ex-planche-lean',
        dedicatedVisual2DPattern: 'planche',
      },
    ],
  },

  skill_front_lever: {
    skillId: 'skill_front_lever',
    ladderId: 'front_lever',
    analyticsId: 'front_lever',
    legacyCatalogId: 'cat-front-lever',
    title: 'Front Lever (Tuck -> Advanced Tuck -> One-Leg / Half-Lay / Straddle -> Full)',
    shortName: 'Front Lever',
    category: 'traccion_estatica',
    difficultyTier: 'avanzado',
    surfacesAndEquipment: ['barra_fija', 'anillas', 'bandas_elasticas', 'gym'],
    apparatusTags: ['barra_fija', 'anillas'],
    muscleGroup: 'Espalda',
    secondaryMuscles: ['Core', 'Brazos'],
    prerequisiteThresholds: {
      minPullUps: 12,
      minHollowSec: 35,
      minTuckFlSec: 12,
      minAdvTuckFlSec: 10,
    },
    jointDemands: [
      'Cintura escapular en depresión y retracción neutra bajo brazos rectos',
      'Tracción dorsal isométrica y porción larga del tríceps',
      'Antiextensión lumbopélvica',
    ],
    anatomicalNotes:
      'One-Leg, Half-Lay y Straddle son caminos alternativos antes de Full Front Lever: cada atleta puede elegir la palanca que mejor se adapte a su antropometría sin obligación de pasar por las tres.',
    stages: [
      {
        id: 'fl_tuck',
        skillId: 'skill_front_lever',
        stageKey: 'tuck',
        order: 1,
        name: 'Tuck Front Lever',
        shortLabel: 'Tuck Front Lever',
        exerciseId: 'ex-tuck-front-lever',
        catalogId: 'cat-tuck-front-lever',
        libraryId: 'lib-front-lever-progresion',
        legacyExerciseIds: ['lib-front-lever-progresion', 'cat-front-lever'],
        legacyStepIds: [],
        aliases: ['tuck front lever', 'tuck front lever hold', 'front lever tuck'],
        holdSecondsTarget: '12-18s',
        minAdvanceSeconds: 15,
        defaultHoldSeconds: 12,
        defaultRestSeconds: 150,
        difficulty: 'beginner',
        equipmentRequired: ['barra_fija', 'anillas', 'bandas_elasticas'],
        equipmentLabel: 'Barra fija o Anillas',
        jointStress: ['elbow_tendonitis'],
        prerequisites: [
          '6+ dominadas pronas estrictas (o cuelgue activo firme) y 30s de Hollow Body.',
          'Sin dolor agudo en epitróclea (cara interna del codo) ni hombro.',
        ],
        advancementCriteria: [
          'Sostener 4x15s continuos con torso paralelo al suelo, escápulas deprimidas y brazos 100% extendidos en 2 sesiones seguidas.',
        ],
        regression: 'Usar banda elástica en cadera o bajar a trabajo de apoyo (Active Hang y Pullover con brazos rectos).',
        regressionTrigger: 'Flexión de codos, encogimiento de hombros hacia orejas o molestia en epitróclea.',
        commonMistakes: [
          'Doblar los codos convirtiendo el lever en un remo suspendido.',
          'Subir los hombros hacia las orejas perdiendo depresión escapular.',
          'Dejar caer la cadera por debajo de la línea de los hombros.',
        ],
        jointPainWarning:
          'Aviso articular (muñecas, codos y hombros): si aparece dolor en la cara interna del codo (epitróclea), agarre/muñeca o parte posterior del hombro, detén las isometrías y pasa a anillas o apoyo ligero.',
        technicalCues: ['Torso paralelo al suelo', 'Brazos 100% rectos empujando barra hacia cadera', 'Escápulas deprimidas'],
        movementPattern: 'Isometría agrupada de tracción horizontal invertida',
        movementIntent: 'Mantener torso horizontal con brazos completamente bloqueados y depresión escapular',
        dedicatedVisual2DPattern: 'tuck_front_lever',
        progressionOf: 'ex-adv-tuck-front-lever',
        regressionOf: 'ex-straight-arm-lat-pull',
      },
      {
        id: 'fl_adv_tuck',
        skillId: 'skill_front_lever',
        stageKey: 'advanced_tuck',
        order: 2,
        name: 'Advanced Tuck Front Lever',
        shortLabel: 'Adv. Tuck Front Lever',
        exerciseId: 'ex-adv-tuck-front-lever',
        catalogId: 'cat-adv-tuck-front-lever',
        legacyExerciseIds: [],
        legacyStepIds: [],
        aliases: ['advanced tuck front lever', 'adv tuck front lever', 'adv. tuck front lever'],
        holdSecondsTarget: '10-15s',
        minAdvanceSeconds: 12,
        defaultHoldSeconds: 10,
        defaultRestSeconds: 150,
        difficulty: 'intermediate',
        equipmentRequired: ['barra_fija', 'anillas'],
        equipmentLabel: 'Barra fija o Anillas',
        jointStress: ['elbow_tendonitis'],
        prerequisites: [
          'Tuck Front Lever limpio >= 15s y >= 10 dominadas estrictas.',
          'Sin sobrecarga tendinosa en codo ni hombro.',
        ],
        advancementCriteria: [
          'Mantener 4x12s limpios con espalda plana, cadera a la altura de hombros y muslos a ~90° del torso sin perder depresión escapular.',
        ],
        regression: 'Regresar a Tuck Front Lever compacto o asistir con banda ligera.',
        regressionTrigger: 'Caída de cadera >15° bajo la horizontal o flexión de codos.',
        commonMistakes: [
          'Redondear la espalda en vez de abrir la cadera manteniendo el torso plano.',
          'Hundir la cadera al alejar las rodillas del pecho.',
          'Flexionar codos o perder la depresión escapular al abrir la palanca.',
        ],
        jointPainWarning:
          'Aviso articular (muñecas, codos y hombros): vigila la fatiga de epitróclea, flexores de muñeca y cabeza larga del tríceps/hombro; si duele, vuelve a Tuck o anillas neutras.',
        technicalCues: ['Espalda completamente plana', 'Cadera abierta a ~90°', 'Empujar barra hacia muslos'],
        movementPattern: 'Isometría de Front Lever con apertura de cadera',
        movementIntent: 'Aumentar brazo de palanca manteniendo espalda plana y codos bloqueados',
        dedicatedVisual2DPattern: null,
        progressionOf: 'ex-one-leg-front-lever',
        regressionOf: 'ex-tuck-front-lever',
      },
      {
        id: 'fl_one_leg',
        skillId: 'skill_front_lever',
        stageKey: 'one_leg',
        order: 3,
        name: 'One-Leg Front Lever',
        shortLabel: 'One-Leg Front Lever',
        exerciseId: 'ex-one-leg-front-lever',
        catalogId: 'cat-one-leg-front-lever',
        legacyExerciseIds: [],
        legacyStepIds: [],
        aliases: ['one-leg front lever', 'one leg front lever', 'front lever una pierna'],
        alternativeBranchGroup: 'intermediate_lever',
        alternativeStageIds: ['fl_half_lay', 'fl_straddle'],
        holdSecondsTarget: '8-10s',
        minAdvanceSeconds: 10,
        defaultHoldSeconds: 8,
        defaultRestSeconds: 165,
        difficulty: 'intermediate',
        equipmentRequired: ['barra_fija', 'anillas', 'bandas_elasticas'],
        equipmentLabel: 'Barra fija o Anillas',
        jointStress: ['elbow_tendonitis'],
        prerequisites: [
          'Advanced Tuck Front Lever limpio >= 12s.',
          'Camino alternativo a Half-Lay y Straddle: no es obligatorio completar los tres.',
        ],
        advancementCriteria: [
          'Sostener 4x10s por lado alternando piernas con pelvis neutra, glúteos firmes y torso 100% horizontal.',
        ],
        regression: 'Regresar a Advanced Tuck Front Lever o doblar ligeramente la rodilla recogida.',
        regressionTrigger: 'Rotación pélvica marcada, arqueo lumbar o molestia en codo/hombro.',
        commonMistakes: [
          'Dejar caer la pierna extendida o arquear la zona lumbar.',
          'Trabajar siempre con la misma pierna dominante.',
          'Flexionar los codos o rotar la pelvis hacia el lado extendido.',
        ],
        jointPainWarning:
          'Aviso articular (muñecas, codos y hombros): alterna lados de forma simétrica y detén el trabajo ante dolor en epitróclea, muñecas o parte anterior/posterior del hombro.',
        technicalCues: ['Pelvis neutra sin rotar', 'Pierna extendida alineada con torso', 'Alternar pierna cada serie'],
        movementPattern: 'Isometría asimétrica de palanca intermedia en Front Lever',
        movementIntent: 'Transferir la fuerza dorsal hacia línea horizontal manteniendo simetría lumbopélvica',
        dedicatedVisual2DPattern: null,
        progressionOf: 'ex-full-front-lever',
        regressionOf: 'ex-adv-tuck-front-lever',
      },
      {
        id: 'fl_half_lay',
        skillId: 'skill_front_lever',
        stageKey: 'half_lay',
        order: 4,
        name: 'Half-Lay Front Lever',
        shortLabel: 'Half-Lay Front Lever',
        exerciseId: 'ex-half-lay-front-lever',
        catalogId: 'cat-half-lay-front-lever',
        legacyExerciseIds: [],
        legacyStepIds: [],
        aliases: ['half-lay front lever', 'half lay front lever', 'front lever half lay'],
        alternativeBranchGroup: 'intermediate_lever',
        alternativeStageIds: ['fl_one_leg', 'fl_straddle'],
        holdSecondsTarget: '6-10s',
        minAdvanceSeconds: 8,
        defaultHoldSeconds: 8,
        defaultRestSeconds: 180,
        difficulty: 'intermediate',
        equipmentRequired: ['barra_fija', 'anillas', 'bandas_elasticas'],
        equipmentLabel: 'Barra fija o Anillas',
        jointStress: ['elbow_tendonitis'],
        prerequisites: [
          'Advanced Tuck Front Lever limpio >= 12s (alternativa directa a One-Leg y Straddle).',
        ],
        advancementCriteria: [
          'Sostener 4x8-10s con caderas completamente extendidas en horizontal, rodillas flexionadas a ~90° y brazos rectos sin caída pélvica.',
        ],
        regression: 'Regresar a Advanced Tuck o One-Leg Front Lever.',
        regressionTrigger: 'Caída de cadera, flexión de codos o sobrecarga en epitróclea/hombro.',
        commonMistakes: [
          'Flexionar caderas convirtiéndolo en Advanced Tuck.',
          'Arquear la espalda baja al extender muslos.',
          'Doblar codos o encoger hombros hacia las orejas.',
        ],
        jointPainWarning:
          'Aviso articular (muñecas, codos y hombros): controla el volumen de brazo recto; si aparece dolor en codo interno, muñecas o hombro, reduce la palanca inmediatamente.',
        technicalCues: ['Caderas extendidas en línea', 'Rodillas flexionadas a 90° juntas', 'Retroversión pélvica firme'],
        movementPattern: 'Isometría simétrica de Front Lever con rodillas flexionadas',
        movementIntent: 'Consolidar alineación simétrica de cadera antes de extender completamente las rodillas',
        dedicatedVisual2DPattern: null,
        progressionOf: 'ex-full-front-lever',
        regressionOf: 'ex-adv-tuck-front-lever',
      },
      {
        id: 'fl_straddle',
        skillId: 'skill_front_lever',
        stageKey: 'straddle',
        order: 5,
        name: 'Straddle Front Lever',
        shortLabel: 'Straddle Front Lever',
        exerciseId: 'ex-straddle-front-lever',
        catalogId: 'cat-straddle-front-lever',
        legacyExerciseIds: [],
        legacyStepIds: ['fl_straddle_full'],
        aliases: ['straddle front lever', 'straddle front lever hold', 'front lever abierto'],
        alternativeBranchGroup: 'intermediate_lever',
        alternativeStageIds: ['fl_one_leg', 'fl_half_lay'],
        holdSecondsTarget: '6-10s',
        minAdvanceSeconds: 8,
        defaultHoldSeconds: 8,
        defaultRestSeconds: 180,
        difficulty: 'intermediate',
        equipmentRequired: ['barra_fija', 'anillas', 'bandas_elasticas'],
        equipmentLabel: 'Barra fija o Anillas',
        jointStress: ['elbow_tendonitis'],
        prerequisites: [
          'Advanced Tuck Front Lever limpio >= 12s (camino alternativo a One-Leg y Half-Lay).',
        ],
        advancementCriteria: [
          'Sostener 4x8s limpios en línea horizontal completa con piernas abiertas rectas, escápulas deprimidas y brazos 100% bloqueados.',
        ],
        regression: 'Usar banda elástica ligera o pasar a Half-Lay / One-Leg Front Lever.',
        regressionTrigger: 'Doblar codos, hundir la cadera o molestia en epitróclea/hombro.',
        commonMistakes: [
          'Flexionar rodillas o dejar caer la cadera debajo de la horizontal.',
          'Tirar con bíceps doblando codos.',
          'Perder la depresión escapular o arquear la zona lumbar.',
        ],
        jointPainWarning:
          'Aviso articular (muñecas, codos y hombros): alta tensión en epitróclea, agarre y cápsula del hombro; detén ante dolor agudo y descarga a banda o Half-Lay.',
        technicalCues: ['Piernas rectas en apertura activa', 'Torso y pelvis horizontales', 'Codos 100% bloqueados'],
        movementPattern: 'Isometría avanzada de Front Lever en apertura lateral',
        movementIntent: 'Sostener línea horizontal completa reduciendo ligeramente la palanca respecto a Full',
        dedicatedVisual2DPattern: null,
        progressionOf: 'ex-full-front-lever',
        regressionOf: 'ex-adv-tuck-front-lever',
      },
      {
        id: 'fl_full',
        skillId: 'skill_front_lever',
        stageKey: 'full',
        order: 6,
        name: 'Full Front Lever',
        shortLabel: 'Full Front Lever',
        exerciseId: 'ex-full-front-lever',
        catalogId: 'cat-full-front-lever',
        legacyExerciseIds: [],
        legacyStepIds: [],
        aliases: ['full front lever', 'full front lever hold', 'front lever completo'],
        holdSecondsTarget: '5-8s',
        minAdvanceSeconds: 5,
        defaultHoldSeconds: 6,
        defaultRestSeconds: 180,
        difficulty: 'advanced',
        equipmentRequired: ['barra_fija', 'anillas'],
        equipmentLabel: 'Barra fija o Anillas',
        jointStress: ['elbow_tendonitis'],
        prerequisites: [
          'Dominar al menos una variante intermedia (One-Leg >= 10s, Half-Lay >= 8s o Straddle >= 8s) con técnica limpia.',
          '12+ dominadas estrictas, 35s+ Hollow Body y codos/hombros sin dolor.',
        ],
        advancementCriteria: [
          'Consolidar 4x5-8s limpios de Full Front Lever en línea perfecta hombro-cadera-tobillos con brazos 100% extendidos.',
        ],
        regression: 'Regresar a Straddle, Half-Lay o One-Leg Front Lever.',
        regressionTrigger: 'Cualquier flexión de codo, caída pélvica o dolor en epitróclea/hombro.',
        commonMistakes: [
          'Hundir la cadera (piking invertido) o hiperextender la zona lumbar.',
          'Flexionar codos para sostener el tiempo objetivo.',
          'Subir los hombros hacia las orejas perdiendo depresión escapular.',
        ],
        jointPainWarning:
          'Aviso articular (muñecas, codos y hombros): máxima carga de tracción a brazos rectos; detén de inmediato si aparece dolor en epitróclea, muñecas u hombro.',
        technicalCues: ['Línea perfecta hombro-cadera-tobillos', 'Depresión escapular constante', 'Brazos 100% rectos'],
        movementPattern: 'Isometría completa de Front Lever horizontal',
        movementIntent: 'Mantener el cuerpo completamente extendido paralelo al suelo con control escapular',
        dedicatedVisual2DPattern: 'front_lever',
        regressionOf: 'ex-straddle-front-lever',
      },
    ],
    supportWork: [
      {
        id: 'ex-straight-arm-lat-pull',
        skillId: 'skill_front_lever',
        modality: 'accessory',
        name: 'Pullover con brazos rectos (barra, banda o polea para Front Lever)',
        muscleGroup: 'Espalda',
        secondaryMuscles: ['Core', 'Brazos'],
        disciplines: ['calisthenics', 'gymnastics', 'hypertrophy'],
        subTracks: ['skills', 'pesas_complementarias'],
        equipmentRequired: ['gym', 'bandas_elasticas', 'barra_fija'],
        loadType: 'external_load',
        difficulty: 'beginner',
        jointStress: [],
        movementPattern: 'Extensión de hombro a brazos rectos',
        targetCapability: 'Front Lever · Apoyo accesorio dorsal',
        movementIntent: 'Tirar con codos bloqueados desde flexión overhead hasta caderas con depresión escapular',
        defaultReps: '10-12',
        defaultRestSeconds: 75,
        cues: ['Costillas cerradas', 'Aprieta dorsal abajo 1–2s'],
        substituteFamily: 'front_lever_accessory',
        progressionOf: 'ex-front-lever-raises',
        dedicatedVisual2DPattern: null,
      },
      {
        id: 'ex-dragon-flag-prep',
        skillId: 'skill_front_lever',
        modality: 'accessory',
        name: 'Dragon Flag progresivo / Negativas de antiextensión lumbar',
        muscleGroup: 'Core',
        secondaryMuscles: ['Espalda'],
        disciplines: ['calisthenics', 'gymnastics'],
        subTracks: ['skills', 'estatico'],
        equipmentRequired: ['suelo', 'bodyweight', 'gym', 'barra_fija'],
        loadType: 'bodyweight',
        difficulty: 'beginner',
        jointStress: [],
        movementPattern: 'Antiextensión pélvica y tensión de dorsal-core',
        targetCapability: 'Front Lever · Apoyo accesorio core',
        movementIntent: 'Bajar el bloque torso-piernas en 4s manteniendo escápulas fijas y lumbar neutra',
        defaultReps: '5-8',
        defaultRestSeconds: 90,
        cues: ['Solo apoyan hombros y parte alta de espalda', 'Sin arquear cintura al descender'],
        substituteFamily: 'front_lever_accessory',
        dedicatedVisual2DPattern: null,
      },
      {
        id: 'ex-front-lever-negatives',
        skillId: 'skill_front_lever',
        modality: 'negative',
        name: 'Negativas lentas de Front Lever (4–6s desde invertido a horizontal)',
        muscleGroup: 'Espalda',
        secondaryMuscles: ['Core', 'Brazos'],
        disciplines: ['calisthenics', 'gymnastics'],
        subTracks: ['skills', 'dinamico'],
        equipmentRequired: ['barra_fija', 'anillas'],
        loadType: 'bodyweight',
        difficulty: 'intermediate',
        jointStress: ['elbow_tendonitis'],
        movementPattern: 'Excéntrica de tracción a brazos rectos',
        targetCapability: 'Front Lever · Apoyo de negativas controladas',
        movementIntent: 'Bajar en 4–6 segundos desde pica invertida frenando en horizontal sin doblar codos',
        defaultReps: '3-5 (5s exc.)',
        defaultRestSeconds: 150,
        cues: ['Escápulas deprimidas en todo el descenso', 'Ajustar palanca si cae de golpe'],
        substituteFamily: 'front_lever_neg',
        progressionOf: 'ex-tuck-front-lever',
        dedicatedVisual2DPattern: 'front_lever',
      },
      {
        id: 'ex-front-lever-raises',
        skillId: 'skill_front_lever',
        modality: 'dynamic',
        name: 'Front Lever Raises (Brazos rectos desde cuelgue a horizontal)',
        muscleGroup: 'Espalda',
        secondaryMuscles: ['Core'],
        disciplines: ['calisthenics', 'gymnastics'],
        subTracks: ['skills', 'dinamico'],
        equipmentRequired: ['barra_fija', 'anillas'],
        loadType: 'bodyweight',
        difficulty: 'intermediate',
        jointStress: ['elbow_tendonitis'],
        movementPattern: 'Extensión dinámica de hombro con brazos rectos',
        targetCapability: 'Front Lever · Apoyo dinámico',
        movementIntent: 'Subir en tuck/one-leg con brazos bloqueados y frenar bajada en 3s',
        defaultReps: '4-6',
        defaultRestSeconds: 135,
        cues: ['Cero impulso de cadera', 'Escápulas firmes'],
        substituteFamily: 'front_lever_dyn',
        dedicatedVisual2DPattern: 'front_lever',
      },
      {
        id: 'ex-front-lever-rows',
        skillId: 'skill_front_lever',
        modality: 'dynamic',
        name: 'Tuck / Adv Tuck Front Lever Rows (Remos en Front Lever)',
        muscleGroup: 'Espalda',
        secondaryMuscles: ['Brazos', 'Core'],
        disciplines: ['calisthenics', 'gymnastics'],
        subTracks: ['skills', 'dinamico'],
        equipmentRequired: ['barra_fija', 'anillas'],
        loadType: 'bodyweight',
        difficulty: 'intermediate',
        jointStress: ['elbow_tendonitis'],
        movementPattern: 'Tracción horizontal suspendida en posición de Front Lever',
        targetCapability: 'Front Lever · Apoyo dinámico de tracción',
        movementIntent: 'Mantener torso horizontal mientras llevas la barra hacia la cadera sin colapsar',
        defaultReps: '5-8',
        defaultRestSeconds: 135,
        cues: ['Pecho arriba hacia la barra', 'Evita caer de cadera al extender brazos'],
        substituteFamily: 'front_lever_dyn',
        regressionOf: 'ex-tuck-front-lever',
        dedicatedVisual2DPattern: 'tuck_front_lever',
      },
    ],
  },
};

export const ALL_STATIC_SKILL_STAGES: readonly StaticSkillStageDefinition[] = [
  ...STATIC_SKILL_PROGRESSIONS.skill_full_planche.stages,
  ...STATIC_SKILL_PROGRESSIONS.skill_front_lever.stages,
];

export const ALL_STATIC_SKILL_SUPPORT_WORK: readonly StaticSkillSupportWorkDefinition[] = [
  ...STATIC_SKILL_PROGRESSIONS.skill_full_planche.supportWork,
  ...STATIC_SKILL_PROGRESSIONS.skill_front_lever.supportWork,
];

function normalizeText(value: string): string {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function getStaticSkillSpec(skillId: StaticSkillId): StaticSkillProgressionSpec {
  return STATIC_SKILL_PROGRESSIONS[skillId];
}

export function getStaticSkillStageById(stageId: string): StaticSkillStageDefinition | undefined {
  const direct = ALL_STATIC_SKILL_STAGES.find((s) => s.id === stageId);
  if (direct) return direct;
  return ALL_STATIC_SKILL_STAGES.find((s) => s.legacyStepIds.includes(stageId));
}

export function getStaticSkillStageByExerciseId(
  exerciseId: string
): StaticSkillStageDefinition | undefined {
  const direct = ALL_STATIC_SKILL_STAGES.find((s) => s.exerciseId === exerciseId);
  if (direct) return direct;
  // Conservative legacy ID lookup (never promotes a legacy grouped record to a higher stage)
  return ALL_STATIC_SKILL_STAGES.find(
    (s) => s.catalogId === exerciseId || s.legacyExerciseIds.includes(exerciseId)
  );
}

/**
 * Resolves a historical user log or exercise name/ID conservatively to its stage index (0-based).
 * CRITICAL RULE: A legacy grouped record (e.g. "Tuck / Advanced Tuck Planche",
 * "Straddle / Full Planche", "Front Lever Progression (Tuck / Adv Tuck / One Leg / Straddle)",
 * or legacy IDs like `ex-tuck-planche`, `ex-tuck-front-lever`, `cat-planche`, `cat-front-lever`)
 * MUST NEVER count as a more advanced stage — it always resolves to the LOWEST (earliest)
 * matching stage in that grouped label.
 */
export function resolveConservativeStaticSkillStageIndex(
  skillId: StaticSkillId,
  recordText: string,
  recordId?: string
): number {
  const spec = STATIC_SKILL_PROGRESSIONS[skillId];

  // 1. Exact ID lookup first (already conservative for legacy grouped IDs)
  if (recordId) {
    const byId = getStaticSkillStageByExerciseId(recordId) || getStaticSkillStageById(recordId);
    if (byId && byId.skillId === skillId) {
      return spec.stages.findIndex((s) => s.id === byId.id);
    }
  }

  const norm = normalizeText(recordText);
  if (!norm) return 0;

  // Support work (negatives, raises, rows, pseudo planche, scap shrugs, zanetti, pullover, dragon flag)
  // never advances the athlete's static hold stage beyond stage 0.
  if (
    /\b(pseudo|scap|zanetti|negativ|raises?|rows?|remos?|pullover|dragon\s*flag|push[\s-]?ups?)\b/.test(
      norm
    )
  ) {
    return 0;
  }

  // Detect all stage cues mentioned in the text
  const matchedIndices: number[] = [];
  if (skillId === 'skill_full_planche') {
    if (/\blean\b|\bfrog\b/.test(norm)) matchedIndices.push(0); // lean
    const hasAdvTuck = /\badv(?:anced)?\s*tuck\b/.test(norm);
    // Check if standalone "tuck" (not solely "adv tuck") appears
    const normWithoutAdvTuck = norm.replace(/\badv(?:anced)?\s*tuck\b/g, '').trim();
    if (/\btuck\b/.test(normWithoutAdvTuck)) matchedIndices.push(1); // tuck
    if (hasAdvTuck) matchedIndices.push(2); // advanced_tuck
    if (/\bone[\s-]?leg\b|\buna pierna\b/.test(norm)) matchedIndices.push(3); // one_leg
    if (/\bstraddle\b|\babierta\b/.test(norm)) matchedIndices.push(4); // straddle
    if (/\bhalf[\s-]?lay\b/.test(norm)) matchedIndices.push(5); // half_lay
    if (/\bfull\b|\bcompleta\b/.test(norm)) matchedIndices.push(6); // full
  } else {
    const hasAdvTuck = /\badv(?:anced)?\s*(?:tuck|front)\b/.test(norm);
    const normWithoutAdvTuck = norm.replace(/\badv(?:anced)?\s*(?:tuck|front)\b/g, '').trim();
    if (/\btuck\b/.test(normWithoutAdvTuck)) matchedIndices.push(0); // tuck
    if (hasAdvTuck) matchedIndices.push(1); // advanced_tuck
    if (/\bone[\s-]?leg\b|\buna pierna\b/.test(norm)) matchedIndices.push(2); // one_leg
    if (/\bhalf[\s-]?lay\b/.test(norm)) matchedIndices.push(3); // half_lay
    if (/\bstraddle\b|\babiert/.test(norm)) matchedIndices.push(4); // straddle
    if (/\bfull\b|\bcomplet/.test(norm)) matchedIndices.push(5); // full
  }

  if (matchedIndices.length === 0) {
    // Generic / unlabelled record ("Planche", "Front lever progresión") -> lowest stage (0)
    return 0;
  }

  // If multiple stages are mentioned in a legacy grouped label (e.g. "Tuck / Adv Tuck" or "Straddle / Full"),
  // ALWAYS return the MINIMUM (most conservative) index!
  return Math.min(...matchedIndices);
}

export interface StaticSkillPrescriptionPlan {
  skillId: StaticSkillId;
  mainStage: StaticSkillStageDefinition;
  mainStageMaxSeconds: number;
  mainStageAssistedRegression: boolean;
  mainStageTargetHoldSeconds: number;
  nextStageAssisted: StaticSkillStageDefinition | null;
  nextStageAssistedHoldSeconds: number;
  downgradedByJointReadiness: boolean;
  downgradeReason?: string;
}

export interface StaticSkillExercisePrescriptionOverride {
  name: string;
  sets?: number;
  reps: string;
  holdSeconds?: number;
  noteSuffix?: string;
  isAssistedRegression?: boolean;
  isNextStageAssistedAttempt?: boolean;
}

/**
 * Computes a safe isometric working hold strictly between 50% and 70% of the
 * athlete's demonstrated max seconds (never exceeding the demonstrated max).
 * When downgraded for pain or low joint readiness, targets the conservative 50% bound.
 */
export function computeSafeIsometricHoldSeconds(
  maxDemonstratedSeconds: number,
  downgraded = false
): number {
  const maxSec = Math.max(0, Math.floor(maxDemonstratedSeconds));
  if (maxSec <= 0) return 6; // assisted regression default
  if (maxSec === 1) return 1;
  const low = Math.ceil(maxSec * 0.5);
  const high = Math.floor(maxSec * 0.7);
  if (low > high) {
    return Math.max(1, Math.min(maxSec, Math.round(maxSec * 0.6)));
  }
  if (downgraded) return low;
  return Math.max(low, Math.min(high, Math.round(maxSec * 0.6)));
}

function getDemonstratedSecondsForStage(
  stage: StaticSkillStageDefinition,
  assessment: InitialCapacityAssessment
): number {
  const perSkill =
    assessment.perSkillEvaluations?.[stage.skillId] ||
    assessment.perSkillEvaluations?.[
      stage.skillId === 'skill_full_planche' ? 'cal_skill_planche' : 'cal_skill_front_lever'
    ];

  if (stage.skillId === 'skill_full_planche') {
    switch (stage.stageKey) {
      case 'lean':
        return Math.max(0, Number(assessment.plancheLeanSeconds) || 0);
      case 'tuck':
        return Math.max(0, Number(assessment.tuckPlancheSeconds) || 0);
      case 'advanced_tuck':
        return Math.max(0, Number(assessment.advTuckPlancheSeconds) || 0);
      case 'one_leg':
      case 'straddle':
      case 'half_lay':
        return Math.max(0, Number(assessment.straddlePlancheSeconds) || 0);
      case 'full':
        return perSkill?.level === 'full' ? Math.max(0, Number(perSkill.holdSeconds) || 0) : 0;
    }
  } else {
    switch (stage.stageKey) {
      case 'tuck':
        return Math.max(0, Number(assessment.tuckFrontLeverSeconds) || 0);
      case 'advanced_tuck':
        return Math.max(0, Number(assessment.advTuckFrontLeverSeconds) || 0);
      case 'one_leg':
      case 'half_lay':
      case 'straddle':
        return Math.max(0, Number(assessment.straddleFrontLeverSeconds) || 0);
      case 'full':
        return perSkill?.level === 'full' ? Math.max(0, Number(perSkill.holdSeconds) || 0) : 0;
      default:
        return 0;
    }
  }
}

function checkJointDowngrade(
  skillId: StaticSkillId,
  assessment: InitialCapacityAssessment
): { downgraded: boolean; reason?: string } {
  const perSkill =
    assessment.perSkillEvaluations?.[skillId] ||
    assessment.perSkillEvaluations?.[
      skillId === 'skill_full_planche' ? 'cal_skill_planche' : 'cal_skill_front_lever'
    ];

  const reasons: string[] = [];
  if (perSkill?.hasPain) {
    reasons.push(perSkill.painNotes?.trim() || 'dolor reportado en la habilidad');
  }
  if (skillId === 'skill_full_planche') {
    if (assessment.limitations.includes('wrist_pain')) reasons.push('dolor de muñeca');
    if (assessment.limitations.includes('elbow_tendonitis')) reasons.push('molestia tendinosa de codo');
    if (assessment.limitations.includes('shoulder_impingement')) reasons.push('molestia de hombro');
    if (assessment.wristComfortScore <= 2) reasons.push(`muñeca baja (${assessment.wristComfortScore}/5)`);
    if (assessment.shoulderFlexionScore <= 2) reasons.push(`hombro bajo (${assessment.shoulderFlexionScore}/5)`);
  } else {
    if (assessment.limitations.includes('elbow_tendonitis')) reasons.push('molestia tendinosa de codo');
    if (assessment.limitations.includes('shoulder_impingement')) reasons.push('molestia de hombro');
    if (assessment.wristComfortScore <= 2) reasons.push(`muñeca baja (${assessment.wristComfortScore}/5)`);
    if (assessment.shoulderFlexionScore <= 2) reasons.push(`hombro bajo (${assessment.shoulderFlexionScore}/5)`);
  }

  return reasons.length > 0
    ? { downgraded: true, reason: `Dificultad reducida por ${reasons.join(', ')}.` }
    : { downgraded: false };
}

/**
 * Resolves the athlete's safe prescription plan for Planche or Front Lever:
 * 1. Main stage is ALWAYS the highest stage ALREADY demonstrated with valid seconds (> 0),
 *    never the next unverified stage. If 0s on stage 1, uses an assisted regression.
 * 2. Next stage appears ONLY as short assisted attempts (2–3s) AND ONLY if the athlete
 *    meets the advancement criterion of their main stage without joint pain/low comfort.
 * 3. Isometric holds are strictly 50%–70% of the demonstrated max (never above max).
 * 4. Pain or low wrist/shoulder readiness downgrades difficulty by 1 stage and blocks
 *    next-stage attempts.
 */
export function resolveStaticSkillPrescriptionPlan(
  skillId: StaticSkillId,
  assessment: InitialCapacityAssessment
): StaticSkillPrescriptionPlan {
  const spec = STATIC_SKILL_PROGRESSIONS[skillId];
  const byId = (id: string) => spec.stages.find((s) => s.id === id) || spec.stages[0];
  const jointCheck = checkJointDowngrade(skillId, assessment);

  // Ordered canonical spine for demonstrated stage selection
  // (for the intermediate alternative branch, straddlePlancheSeconds / straddleFrontLeverSeconds
  // represents demonstrated mastery of the intermediate lever branch).
  const spineIds =
    skillId === 'skill_full_planche'
      ? ['pl_lean', 'pl_tuck', 'pl_adv_tuck', 'pl_straddle', 'pl_full']
      : ['fl_tuck', 'fl_adv_tuck', 'fl_straddle', 'fl_full'];

  let highestDemonstratedIdx = -1;
  let highestDemonstratedSeconds = 0;

  for (let i = 0; i < spineIds.length; i += 1) {
    const stage = byId(spineIds[i]);
    const sec = getDemonstratedSecondsForStage(stage, assessment);
    if (sec > 0) {
      highestDemonstratedIdx = i;
      highestDemonstratedSeconds = sec;
    }
  }

  // Case A: 0s demonstrated even in the first stage -> assisted regression on stage 1
  if (highestDemonstratedIdx < 0) {
    const baseStage = byId(spineIds[0]);
    return {
      skillId,
      mainStage: baseStage,
      mainStageMaxSeconds: 0,
      mainStageAssistedRegression: true,
      mainStageTargetHoldSeconds: 6,
      nextStageAssisted: null,
      nextStageAssistedHoldSeconds: 0,
      downgradedByJointReadiness: jointCheck.downgraded,
      ...(jointCheck.reason ? { downgradeReason: jointCheck.reason } : {}),
    };
  }

  // Apply joint downgrade if pain or low wrist/shoulder score is present
  let effectiveIdx = highestDemonstratedIdx;
  let forcedAssistedRegression = false;
  if (jointCheck.downgraded) {
    if (effectiveIdx > 0) {
      effectiveIdx -= 1;
    } else {
      forcedAssistedRegression = true;
    }
  }

  const mainStage = byId(spineIds[effectiveIdx]);
  const mainStageMaxSeconds = getDemonstratedSecondsForStage(mainStage, assessment);
  const effectiveMaxForHold =
    mainStageMaxSeconds > 0 ? mainStageMaxSeconds : highestDemonstratedSeconds;
  const mainStageAssistedRegression = forcedAssistedRegression || effectiveMaxForHold <= 0;
  const mainStageTargetHoldSeconds = mainStageAssistedRegression
    ? Math.min(6, effectiveMaxForHold > 0 ? computeSafeIsometricHoldSeconds(effectiveMaxForHold, true) : 6)
    : computeSafeIsometricHoldSeconds(effectiveMaxForHold, jointCheck.downgraded);

  // Next stage ONLY as short assisted attempts AND ONLY if advancement criteria are met
  // AND there is no joint downgrade.
  let nextStageAssisted: StaticSkillStageDefinition | null = null;
  let nextStageAssistedHoldSeconds = 0;

  if (!jointCheck.downgraded && effectiveIdx < spineIds.length - 1) {
    const meetsHoldCriterion = mainStageMaxSeconds >= mainStage.minAdvanceSeconds;
    let meetsExtraGate = true;
    if (skillId === 'skill_full_planche') {
      if (mainStage.id === 'pl_lean') {
        meetsExtraGate = assessment.maxStrictDips >= 8 && assessment.wristComfortScore >= 3;
      } else if (mainStage.id === 'pl_tuck') {
        meetsExtraGate = assessment.wristComfortScore >= 3;
      } else if (mainStage.id === 'pl_adv_tuck') {
        meetsExtraGate = assessment.wristComfortScore >= 4;
      } else if (mainStage.id === 'pl_straddle') {
        meetsExtraGate =
          assessment.wristComfortScore >= 4 &&
          assessment.maxStrictDips >= 18 &&
          assessment.maxStrictPushUps >= 30 &&
          assessment.hollowBodySeconds >= 35;
      }
    } else {
      if (mainStage.id === 'fl_tuck') {
        meetsExtraGate = assessment.maxStrictPullUps >= 10;
      } else if (mainStage.id === 'fl_straddle') {
        meetsExtraGate = assessment.maxStrictPullUps >= 12 && assessment.hollowBodySeconds >= 35;
      }
    }

    if (meetsHoldCriterion && meetsExtraGate) {
      nextStageAssisted = byId(spineIds[effectiveIdx + 1]);
      nextStageAssistedHoldSeconds = nextStageAssisted.stageKey === 'full' ? 2 : 3;
    }
  }

  return {
    skillId,
    mainStage,
    mainStageMaxSeconds,
    mainStageAssistedRegression,
    mainStageTargetHoldSeconds,
    nextStageAssisted,
    nextStageAssistedHoldSeconds,
    downgradedByJointReadiness: jointCheck.downgraded,
    ...(jointCheck.reason ? { downgradeReason: jointCheck.reason } : {}),
  };
}

/**
 * Determines the athlete's current appropriate main stage for Planche or Front Lever
 * based strictly on objective demonstrated seconds and joint readiness.
 */
export function resolveAssignedStaticSkillStage(
  skillId: StaticSkillId,
  assessment: InitialCapacityAssessment,
  _missingPrerequisitesCount: number
): StaticSkillStageDefinition {
  return resolveStaticSkillPrescriptionPlan(skillId, assessment).mainStage;
}

/**
 * Per-support minimum prerequisites for Planche and Front Lever support exercises
 * (negatives, raises, rows, dragon flag, Zanetti, PPPU, Tuck Planche PU, scap shrugs, pullover).
 */
export function isStaticSkillSupportWorkEligible(
  exerciseId: string,
  assessment: InitialCapacityAssessment
): boolean {
  const noWristPain = !assessment.limitations.includes('wrist_pain');
  const noElbowPain = !assessment.limitations.includes('elbow_tendonitis');
  const noShoulderPain = !assessment.limitations.includes('shoulder_impingement');
  const wristOk = assessment.wristComfortScore >= 3 && noWristPain;
  const shoulderOk = assessment.shoulderFlexionScore >= 3 && noShoulderPain;

  switch (exerciseId) {
    // Planche support work
    case 'ex-planche-scap-shrugs':
      return assessment.maxStrictPushUps >= 10;
    case 'ex-pseudo-planche-pushup':
      return assessment.maxStrictPushUps >= 12 && wristOk;
    case 'ex-planche-zanetti-press':
      return (
        assessment.maxStrictPushUps >= 15 &&
        assessment.plancheLeanSeconds >= 10 &&
        noElbowPain &&
        shoulderOk
      );
    case 'ex-planche-negatives':
      return (
        assessment.plancheLeanSeconds >= 20 &&
        assessment.maxStrictDips >= 10 &&
        wristOk &&
        noElbowPain &&
        shoulderOk
      );
    case 'ex-tuck-planche-pushup':
      return (
        assessment.tuckPlancheSeconds >= 8 &&
        assessment.maxStrictDips >= 12 &&
        assessment.wristComfortScore >= 4 &&
        noWristPain &&
        noElbowPain &&
        shoulderOk
      );

    // Front Lever support work
    case 'ex-straight-arm-lat-pull':
      return noShoulderPain;
    case 'ex-dragon-flag-prep':
      return assessment.hollowBodySeconds >= 30;
    case 'ex-front-lever-raises':
      return (
        assessment.maxStrictPullUps >= 8 &&
        assessment.hollowBodySeconds >= 30 &&
        noElbowPain &&
        shoulderOk
      );
    case 'ex-front-lever-rows':
      return (
        assessment.maxStrictPullUps >= 8 &&
        assessment.tuckFrontLeverSeconds >= 6 &&
        noElbowPain &&
        shoulderOk
      );
    case 'ex-front-lever-negatives':
      return (
        assessment.maxStrictPullUps >= 10 &&
        assessment.tuckFrontLeverSeconds >= 8 &&
        noElbowPain &&
        shoulderOk
      );
    default:
      return true;
  }
}

/**
 * Checks whether a Planche or Front Lever exercise (stage or support work)
 * is appropriate for the athlete's current verified metrics and joint readiness.
 */
export function isStaticSkillExerciseAppropriateForAssessment(
  exerciseId: string,
  assessment: InitialCapacityAssessment
): boolean {
  const stage = ALL_STATIC_SKILL_STAGES.find((s) => s.exerciseId === exerciseId);
  if (stage) {
    const plan = resolveStaticSkillPrescriptionPlan(stage.skillId, assessment);
    if (stage.id === plan.mainStage.id) return true;
    if (plan.nextStageAssisted && stage.id === plan.nextStageAssisted.id) return true;
    return false;
  }

  return isStaticSkillSupportWorkEligible(exerciseId, assessment);
}

/**
 * Returns exact prescription overrides (name, safe 50–70% holdSeconds, assisted/regression tags)
 * for Planche & Front Lever stage exercises when building workout items.
 */
export function getStaticSkillExercisePrescriptionOverride(
  exerciseId: string,
  assessment: InitialCapacityAssessment
): StaticSkillExercisePrescriptionOverride | null {
  const stage = ALL_STATIC_SKILL_STAGES.find((s) => s.exerciseId === exerciseId);
  if (!stage) return null;

  const plan = resolveStaticSkillPrescriptionPlan(stage.skillId, assessment);

  if (stage.id === plan.mainStage.id) {
    if (plan.mainStageAssistedRegression) {
      return {
        name: `${stage.name} (asistido / regresión)`,
        reps: `${plan.mainStageTargetHoldSeconds}s`,
        holdSeconds: plan.mainStageTargetHoldSeconds,
        noteSuffix: plan.downgradeReason
          ? `Regresión asistida · ${plan.downgradeReason}`
          : 'Regresión asistida (0s registrados en etapa base): usa banda o inclinación suave.',
        isAssistedRegression: true,
      };
    }
    return {
      name: stage.name,
      reps: `${plan.mainStageTargetHoldSeconds}s`,
      holdSeconds: plan.mainStageTargetHoldSeconds,
      noteSuffix: `50-70% de tu máximo (${plan.mainStageMaxSeconds}s)${
        plan.downgradeReason ? ` · ${plan.downgradeReason}` : ''
      }`,
    };
  }

  if (plan.nextStageAssisted && stage.id === plan.nextStageAssisted.id) {
    return {
      name: `${stage.name} (intentos cortos asistidos)`,
      sets: 3,
      reps: `${plan.nextStageAssistedHoldSeconds}s`,
      holdSeconds: plan.nextStageAssistedHoldSeconds,
      noteSuffix: 'Intentos cortos asistidos con banda/apoyo tras cumplir criterio de avance.',
      isNextStageAssistedAttempt: true,
    };
  }

  return null;
}

// ==================== PROJECTIONS FOR ALL CATALOGS (READ BY ID, ZERO DUPLICATION) ====================

export function buildStaticSkillDefinition(skillId: StaticSkillId): SkillDefinition {
  const spec = STATIC_SKILL_PROGRESSIONS[skillId];
  const progressionSteps: SkillProgressionStep[] = spec.stages.map((stage) => ({
    id: stage.id,
    name: stage.name,
    order: stage.order,
    modality: 'isometric',
    holdSecondsTarget: stage.holdSecondsTarget,
    technicalCues: [...stage.technicalCues],
    advancementCriteria: [...stage.advancementCriteria],
    equipmentSurfaces: [...stage.equipmentRequired],
    prerequisites: [...stage.prerequisites],
    regression: stage.regression,
    commonMistakes: [...stage.commonMistakes],
    jointPainWarning: stage.jointPainWarning,
    ...(stage.alternativeBranchGroup
      ? {
          alternativeBranchGroup: stage.alternativeBranchGroup,
          alternativeStageIds: [...(stage.alternativeStageIds || [])],
        }
      : {}),
  }));

  return {
    id: spec.skillId,
    name: spec.title,
    category: spec.category,
    discipline: 'calisthenics',
    difficultyTier: spec.difficultyTier,
    surfacesAndEquipment: [...spec.surfacesAndEquipment],
    ...(spec.apparatusTags ? { apparatusTags: [...spec.apparatusTags] } : {}),
    prerequisiteSkillIds: [],
    prerequisiteThresholds: { ...spec.prerequisiteThresholds },
    jointDemands: [...spec.jointDemands],
    anatomicalNotes: spec.anatomicalNotes,
    evidenceLevel: 'criterio_tecnico',
    progressionSteps,
    supportWorkIds: spec.supportWork.map((w) => w.id),
  };
}

export function buildStaticSkillEngineExercises(skillId: StaticSkillId): EngineExerciseEntry[] {
  const spec = STATIC_SKILL_PROGRESSIONS[skillId];
  const stageEntries: EngineExerciseEntry[] = spec.stages.map((stage) => ({
    id: stage.exerciseId,
    name: stage.name,
    muscleGroup: spec.muscleGroup,
    secondaryMuscles: [...spec.secondaryMuscles],
    disciplines: ['calisthenics', 'gymnastics'],
    subTracks: ['skills', 'estatico'],
    equipmentRequired: [...stage.equipmentRequired],
    loadType: 'isometric',
    difficulty: stage.difficulty,
    jointStress: [...stage.jointStress],
    movementPattern: stage.movementPattern,
    targetCapability: `${spec.shortName} · Etapa ${stage.order}: ${stage.shortLabel}`,
    movementIntent: stage.movementIntent,
    defaultReps: stage.holdSecondsTarget,
    defaultHoldSeconds: stage.defaultHoldSeconds,
    defaultRestSeconds: stage.defaultRestSeconds,
    cues: [...stage.technicalCues],
    substituteFamily:
      skillId === 'skill_full_planche'
        ? stage.stageKey === 'lean'
          ? 'planche_prep'
          : 'planche_isometric'
        : 'front_lever_iso',
    skillId,
    modality: 'isometric',
  }));

  const supportEntries: EngineExerciseEntry[] = spec.supportWork.map((work) => ({
    id: work.id,
    name: work.name,
    muscleGroup: work.muscleGroup,
    secondaryMuscles: [...work.secondaryMuscles],
    disciplines: [...work.disciplines],
    subTracks: [...work.subTracks],
    equipmentRequired: [...work.equipmentRequired],
    loadType: work.loadType,
    difficulty: work.difficulty,
    jointStress: [...work.jointStress],
    movementPattern: work.movementPattern,
    targetCapability: work.targetCapability,
    movementIntent: work.movementIntent,
    defaultReps: work.defaultReps,
    defaultRestSeconds: work.defaultRestSeconds,
    cues: [...work.cues],
    substituteFamily: work.substituteFamily,
    skillId,
    modality: work.modality,
  }));

  return [...stageEntries, ...supportEntries];
}

export function buildStaticSkillProgressionMetadataMap(): Record<
  string,
  {
    commonMistake: string;
    sports: string[];
    qualities: ExerciseQualityTag[];
    schematicPattern: ExerciseSchematicPattern;
    progressionOf?: string;
    regressionOf?: string;
    requiresSupervision?: boolean;
    safetyWarning?: string;
  }
> {
  const map: Record<
    string,
    {
      commonMistake: string;
      sports: string[];
      qualities: ExerciseQualityTag[];
      schematicPattern: ExerciseSchematicPattern;
      progressionOf?: string;
      regressionOf?: string;
      requiresSupervision?: boolean;
      safetyWarning?: string;
    }
  > = {};
  const sharedSports = ['calistenia', 'gimnasia'];

  for (const stage of ALL_STATIC_SKILL_STAGES) {
    const isFull = stage.stageKey === 'full';
    const isPlanche = stage.skillId === 'skill_full_planche';
    map[stage.exerciseId] = {
      commonMistake: stage.commonMistakes[0] || 'Perder alineación corporal o flexionar los codos',
      sports: isPlanche ? sharedSports : [...sharedSports, 'escalada_deportiva'],
      qualities: isPlanche ? ['fuerza', 'equilibrio'] : ['fuerza'],
      schematicPattern: isPlanche ? 'pushup' : 'pullup_bar',
      ...(stage.progressionOf ? { progressionOf: stage.progressionOf } : {}),
      ...(stage.regressionOf ? { regressionOf: stage.regressionOf } : {}),
      ...(isFull
        ? {
            safetyWarning: stage.jointPainWarning,
          }
        : {}),
    };
  }
  for (const work of ALL_STATIC_SKILL_SUPPORT_WORK) {
    const schematicPattern: ExerciseSchematicPattern =
      work.id === 'ex-planche-zanetti-press'
        ? 'overhead_press'
        : work.id === 'ex-front-lever-rows' || work.id === 'ex-straight-arm-lat-pull'
          ? 'row_pull'
          : work.id === 'ex-dragon-flag-prep'
            ? 'plank_core'
            : work.skillId === 'skill_full_planche'
              ? 'pushup'
              : 'pullup_bar';
    map[work.id] = {
      commonMistake:
        work.id === 'ex-planche-scap-shrugs'
          ? 'Flexionar los codos en lugar de mover solo las escápulas'
          : work.id === 'ex-planche-zanetti-press'
            ? 'Usar mancuernas excesivas balanceando el tronco para subirlas'
            : work.id === 'ex-pseudo-planche-pushup'
              ? 'Perder la inclinación adelantada al empujar arriba'
              : work.id === 'ex-tuck-planche-pushup'
                ? 'Abrir los codos lateralmente y colapsar la cadera al bajar'
                : work.id === 'ex-planche-negatives'
                  ? 'Dejar caer la cadera bajo los hombros al pasar por la horizontal'
                  : work.id === 'ex-front-lever-negatives'
                    ? 'Perder la depresión escapular al atravesar la línea horizontal'
                    : work.id === 'ex-front-lever-raises'
                      ? 'Generar impulso con las piernas en vez de tirar con dorsal a brazos rectos'
                      : work.id === 'ex-front-lever-rows'
                        ? 'Dejar caer la cadera al extender los brazos en el fondo'
                        : work.id === 'ex-straight-arm-lat-pull'
                          ? 'Doblar los codos y arquear la zona lumbar arriba'
                          : 'Doblar la cadera o arquear la zona lumbar al bajar',
      sports: sharedSports,
      qualities:
        work.id === 'ex-planche-scap-shrugs' ? ['movilidad', 'fuerza'] : ['fuerza'],
      schematicPattern,
      ...(work.progressionOf ? { progressionOf: work.progressionOf } : {}),
      ...(work.regressionOf ? { regressionOf: work.regressionOf } : {}),
    };
  }
  return map;
}

export function buildStaticSkillProgressionLadder(
  skillId: StaticSkillId
): ModalityProgressionLadder {
  const spec = STATIC_SKILL_PROGRESSIONS[skillId];
  return {
    id: spec.ladderId,
    title:
      skillId === 'skill_full_planche'
        ? 'Progresión de Planche (Brazo Recto)'
        : 'Progresión de Front Lever',
    discipline: 'calisthenics',
    aliases: Array.from(
      new Set([
        spec.shortName.toLowerCase(),
        ...spec.stages.flatMap((s) => s.aliases),
      ])
    ),
    steps: spec.stages.map((stage) => ({
      level: stage.order,
      name: stage.alternativeBranchGroup
        ? `${stage.name} (camino alternativo)`
        : stage.name,
      advanceCriteria: stage.advancementCriteria[0] || `${stage.minAdvanceSeconds}s limpios`,
      regressionTrigger: `${stage.regressionTrigger} -> ${stage.regression}`,
      keyTechnicalCue: stage.technicalCues.join(' · '),
      minRepsOrSeconds: stage.minAdvanceSeconds,
      metricUnit: 'seconds',
    })),
  };
}

export function buildStaticSkillLibraryEntries(): Array<Record<string, unknown>> {
  const lean = getStaticSkillStageById('pl_lean')!;
  const tuckPl = getStaticSkillStageById('pl_tuck')!;
  const tuckFl = getStaticSkillStageById('fl_tuck')!;

  const toLibEntry = (
    id: string,
    name: string,
    stage: StaticSkillStageDefinition,
    schematicPattern: string,
    equipmentLabelDetail: string
  ) => ({
    id,
    name,
    muscleGroup: STATIC_SKILL_PROGRESSIONS[stage.skillId].muscleGroup,
    secondaryMuscles: [...STATIC_SKILL_PROGRESSIONS[stage.skillId].secondaryMuscles],
    disciplines: ['calisthenics', 'gymnastics'],
    equipmentRequired: [...stage.equipmentRequired],
    loadType: 'isometric',
    difficulty: stage.difficulty,
    jointStress: [...stage.jointStress],
    movementPattern: 'Calistenia',
    targetCapability: `${STATIC_SKILL_PROGRESSIONS[stage.skillId].shortName} · Etapa ${stage.order}: ${stage.shortLabel}`,
    movementIntent: stage.movementIntent,
    defaultReps: stage.holdSecondsTarget,
    defaultHoldSeconds: stage.defaultHoldSeconds,
    defaultRestSeconds: stage.defaultRestSeconds,
    cues: [...stage.technicalCues],
    commonMistake: stage.commonMistakes[0] || '',
    substituteFamily: stage.skillId === 'skill_full_planche' ? 'pushup' : 'pullup_bar',
    skillId: stage.skillId,
    modality: 'isometric',
    sports: ['gimnasia', 'calistenia', 'escalada_deportiva', 'parkour'],
    qualities: ['fuerza'],
    ...(stage.progressionOf ? { progressionOf: stage.progressionOf } : {}),
    ...(stage.regressionOf ? { regressionOf: stage.regressionOf } : {}),
    media: { imageUrl: '', videoUrl: '', source: '', license: '' },
    categoryLabel: 'Calistenia',
    equipmentLabelDetail,
    schematicPattern,
  });

  // Preserves exact legacy library IDs while sourcing every field from STATIC_SKILL_PROGRESSIONS
  return [
    toLibEntry('lib-planche-lean', 'Planche lean', lean, 'planche_lean', 'Suelo o paralelas'),
    toLibEntry('lib-tuck-planche', 'Tuck planche', tuckPl, 'tuck_planche', 'Paralelas o suelo'),
    toLibEntry(
      'lib-front-lever-progresion',
      'Front lever progresión',
      tuckFl,
      'tuck_front_lever',
      'Barra o anillas'
    ),
  ];
}
