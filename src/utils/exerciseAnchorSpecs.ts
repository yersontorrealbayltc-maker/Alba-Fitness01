import * as THREE from 'three';
import type { EquipmentSceneType } from './biomechanicalBrain.js';
import { EXERCISE_3D_MODELS } from './exercise3DAssets.js';

export type Vec3 = [number, number, number];

export type AnchorBoneId =
  | 'hand.L'
  | 'hand.R'
  | 'foot.L'
  | 'foot.R'
  | 'hips'
  | 'spine'
  | 'head';

export interface AnchorPoint {
  /** Nombre del hueso del personaje que debe llegar a este punto */
  bone: AnchorBoneId;
  /** Coordenadas locales de la máquina o espacio del ejercicio (metros) */
  position: Vec3;
  rotation?: Vec3;
}

export interface ExerciseSpec {
  id: string;
  name: string;
  /** null = solo peso libre (barra/mancuerna) o peso corporal */
  machineId: string | null;
  /** Ruta real del GLB de máquina empaquetado en public/models/exercises/ */
  machineUrl?: string;
  /** Sub-nodo opcional cuando la máquina vive dentro de un pack GLB */
  machineNodeName?: string;
  /** Ruta real del GLB de peso libre empaquetado en public/models/exercises/ */
  freeWeightUrl?: string;
  /** Sub-nodo opcional del peso libre (barra, mancuerna, barra Z) */
  freeWeightNodeName?: string;
  /** Nombre canónico del clip de animación para personajes GLB riggeados */
  animationClip: string;
  /** Alias adicionales de clips GLB (compatibles con OpenGym3D / free-exercise-db) */
  clipAliases?: string[];
  /** Tipo de equipamiento para aplicar reglas de visibilidad en escena 3D */
  equipmentRuleType?: 'barbell' | 'dumbbell' | 'machine' | 'bodyweight';
  /** Ángulo nominal del banco en grados (0 plano, 30/45 inclinado, -15 declinado) */
  benchAngleDeg?: number | null;
  /** Puntos de anclaje anatómicos (manos, pies, cadera, columna, cabeza) */
  anchorMap: AnchorPoint[];
  /** Offset base para alinear el personaje con la máquina */
  characterTransform: {
    position: Vec3;
    rotation: Vec3;
  };
  /** Escenas biomecánicas asociadas y alias en español/inglés para resolución automática */
  sceneTypes?: EquipmentSceneType[];
  aliases?: string[];
}

/**
 * Mapeo exacto entre los identificadores de anclaje estándar (`hand.L`, `hips`, etc.)
 * y los nombres de hueso del esqueleto de 15 huesos del Coach 3D de Alba Fitness.
 */
export const ANCHOR_BONE_TO_COACH_BONE: Record<AnchorBoneId, string> = {
  'hand.L': 'L_Wrist',
  'hand.R': 'R_Wrist',
  'foot.L': 'L_Ankle',
  'foot.R': 'R_Ankle',
  hips: 'Pelvis',
  spine: 'Torso',
  head: 'Head',
};

const EQUIPMENT_PACK_URL = EXERCISE_3D_MODELS.gymEquipmentPack.url;
const WEIGHTS_PACK_URL = EXERCISE_3D_MODELS.gymWeightsPack.url;
const LEG_PRESS_URL = EXERCISE_3D_MODELS.legPressMachine.url;
const LEG_EXTENSION_URL = EXERCISE_3D_MODELS.legExtensionMachine.url;
const TRAINING_STATION_URL = EXERCISE_3D_MODELS.trainingStation.url;
const CALISTHENICS_RIG_URL = EXERCISE_3D_MODELS.calisthenicsRig.url;

/**
 * Catálogo declarativo de especificaciones espaciales (máquina, peso libre,
 * transformada del personaje y anclajes de manos/pies/cadera) conectado a los
 * modelos GLB reales optimizados de Alba Fitness (cero rutas 404).
 */
export const EXERCISES: ExerciseSpec[] = [
  {
    id: 'bench_press',
    name: 'Press de banca plano con barra',
    machineId: 'bench',
    machineUrl: EQUIPMENT_PACK_URL,
    machineNodeName: 'Bench_press_0',
    freeWeightUrl: WEIGHTS_PACK_URL,
    freeWeightNodeName: 'Barbell5Ft',
    animationClip: 'BenchPress',
    clipAliases: ['BenchPress', 'BarbellBenchPress', 'FlatBenchPress'],
    equipmentRuleType: 'barbell',
    benchAngleDeg: 0,
    characterTransform: { position: [0, 0.45, 0], rotation: [-Math.PI / 2, 0, 0] },
    anchorMap: [
      { bone: 'hips', position: [0, 0.45, 0] },
      { bone: 'spine', position: [0, 0.48, -0.15] },
      { bone: 'head', position: [0, 0.5, -0.44] },
      { bone: 'hand.L', position: [0.35, 0.9, -0.28] },
      { bone: 'hand.R', position: [-0.35, 0.9, -0.28] },
      { bone: 'foot.L', position: [0.25, 0.0, 0.35] },
      { bone: 'foot.R', position: [-0.25, 0.0, 0.35] },
    ],
    sceneTypes: ['flat_bench_0'],
    aliases: ['press de banca plano', 'press de banca', 'press banca', 'bench press', 'press plano'],
  },
  {
    id: 'incline_bench_45',
    name: 'Press inclinado a 45° con barra',
    machineId: 'incline_bench',
    machineUrl: EQUIPMENT_PACK_URL,
    machineNodeName: 'Bench_press-up_2',
    freeWeightUrl: WEIGHTS_PACK_URL,
    freeWeightNodeName: 'Barbell5Ft',
    animationClip: 'InclineBenchPress',
    clipAliases: ['InclineBenchPress', 'BarbellInclineBenchPress', 'InclinePress'],
    equipmentRuleType: 'barbell',
    benchAngleDeg: 45,
    characterTransform: { position: [0, 0.48, 0.12], rotation: [-Math.PI / 4, 0, 0] },
    anchorMap: [
      { bone: 'hips', position: [0, 0.48, 0.12] },
      { bone: 'spine', position: [0, 0.74, -0.04] },
      { bone: 'hand.L', position: [0.34, 1.08, -0.18] },
      { bone: 'hand.R', position: [-0.34, 1.08, -0.18] },
      { bone: 'foot.L', position: [0.25, 0.0, 0.35] },
      { bone: 'foot.R', position: [-0.25, 0.0, 0.35] },
    ],
    sceneTypes: ['incline_bench_45'],
    aliases: [
      'press inclinado a 45',
      'press inclinado 45',
      'press inclinado con barra',
      'incline barbell press',
      'incline bench 45',
    ],
  },
  {
    id: 'incline_bench',
    name: 'Press inclinado con mancuernas',
    machineId: 'incline_bench',
    machineUrl: EQUIPMENT_PACK_URL,
    machineNodeName: 'Bench_press-up_2',
    freeWeightUrl: WEIGHTS_PACK_URL,
    freeWeightNodeName: 'Bases1_D_12_5_Handle2',
    animationClip: 'InclineBenchPress',
    clipAliases: ['InclineDumbbellPress', 'InclineBenchPress', 'InclinePress'],
    equipmentRuleType: 'dumbbell',
    benchAngleDeg: 30,
    characterTransform: { position: [0, 0.48, 0.12], rotation: [-Math.PI / 3, 0, 0] },
    anchorMap: [
      { bone: 'hips', position: [0, 0.48, 0.12] },
      { bone: 'spine', position: [0, 0.72, -0.06] },
      { bone: 'hand.L', position: [0.3, 1.05, -0.2] },
      { bone: 'hand.R', position: [-0.3, 1.05, -0.2] },
      { bone: 'foot.L', position: [0.25, 0.0, 0.35] },
      { bone: 'foot.R', position: [-0.25, 0.0, 0.35] },
    ],
    sceneTypes: ['incline_bench_30'],
    aliases: ['incline_bench_press', 'press inclinado con mancuernas', 'press inclinado', 'incline press', 'incline bench'],
  },
  {
    id: 'barbell_row',
    name: 'Remo con barra',
    machineId: null,
    freeWeightUrl: WEIGHTS_PACK_URL,
    freeWeightNodeName: 'Barbell5Ft',
    animationClip: 'BarbellRow',
    clipAliases: ['BarbellRow', 'BentOverRow', 'PendlayRow'],
    equipmentRuleType: 'barbell',
    benchAngleDeg: null,
    characterTransform: { position: [0, 0, 0], rotation: [0, 0, 0] },
    anchorMap: [
      { bone: 'foot.L', position: [0.18, 0.0, 0.0] },
      { bone: 'foot.R', position: [-0.18, 0.0, 0.0] },
      { bone: 'hips', position: [0, 0.84, -0.18] },
      { bone: 'hand.L', position: [0.32, 0.68, 0.24] },
      { bone: 'hand.R', position: [-0.32, 0.68, 0.24] },
    ],
    aliases: ['remo con barra', 'remo barra', 'remo pendlay', 'barbell row', 'bent over row'],
  },
  {
    id: 'dumbbell_row',
    name: 'Remo unilateral con mancuerna apoyado',
    machineId: 'row_bench',
    machineUrl: EQUIPMENT_PACK_URL,
    machineNodeName: 'Bench_press_0',
    freeWeightUrl: WEIGHTS_PACK_URL,
    freeWeightNodeName: 'Bases1_D_12_5_Handle2',
    animationClip: 'DumbbellRow',
    clipAliases: ['OneArmDumbbellRow', 'DumbbellRow'],
    equipmentRuleType: 'dumbbell',
    benchAngleDeg: 0,
    characterTransform: { position: [-0.35, 0, 0.12], rotation: [0, 0, 0] },
    anchorMap: [
      { bone: 'foot.L', position: [0.15, 0.0, 0.2] },
      { bone: 'foot.R', position: [-0.15, 0.0, 0.2] },
      { bone: 'hand.L', position: [0.3, 0.72, 0.0] },
      { bone: 'hand.R', position: [-0.3, 0.72, 0.0] },
    ],
    aliases: ['remo unilateral', 'remo con mancuerna', 'one arm row', 'dumbbell row'],
  },
  {
    id: 'decline_bench_press',
    name: 'Press declinado',
    machineId: 'decline_bench',
    machineUrl: EQUIPMENT_PACK_URL,
    machineNodeName: 'Bench_press-dn_5',
    freeWeightUrl: WEIGHTS_PACK_URL,
    freeWeightNodeName: 'Barbell5Ft',
    animationClip: 'DeclineBenchPress',
    clipAliases: ['DeclineBenchPress', 'DeclinePress'],
    equipmentRuleType: 'barbell',
    benchAngleDeg: -15,
    characterTransform: { position: [0, 0.46, -0.08], rotation: [-(Math.PI / 2 + 0.26), 0, 0] },
    anchorMap: [
      { bone: 'hips', position: [0, 0.52, 0.08] },
      { bone: 'spine', position: [0, 0.42, -0.18] },
      { bone: 'hand.L', position: [0.34, 0.82, -0.22] },
      { bone: 'hand.R', position: [-0.34, 0.82, -0.22] },
      { bone: 'foot.L', position: [0.16, 0.58, 0.48] },
      { bone: 'foot.R', position: [-0.16, 0.58, 0.48] },
    ],
    sceneTypes: ['decline_bench_15'],
    aliases: ['press de banca declinado', 'press banca declinado', 'press declinado', 'decline bench', 'decline press'],
  },
  {
    id: 'squat',
    name: 'Sentadilla con barra',
    machineId: null,
    freeWeightUrl: WEIGHTS_PACK_URL,
    freeWeightNodeName: 'Barbell5Ft',
    animationClip: 'Squat',
    characterTransform: { position: [0, 0, 0], rotation: [0, 0, 0] },
    anchorMap: [
      { bone: 'foot.L', position: [0.2, 0, 0] },
      { bone: 'foot.R', position: [-0.2, 0, 0] },
      { bone: 'hand.L', position: [0.32, 1.38, -0.06] },
      { bone: 'hand.R', position: [-0.32, 1.38, -0.06] },
      { bone: 'hips', position: [0, 0.77, 0] },
    ],
    aliases: ['sentadilla', 'sentadilla con barra', 'squat', 'back squat', 'front squat'],
  },
  {
    id: 'deadlift',
    name: 'Peso muerto con barra',
    machineId: null,
    freeWeightUrl: WEIGHTS_PACK_URL,
    freeWeightNodeName: 'Barbell5Ft',
    animationClip: 'Deadlift',
    characterTransform: { position: [0, 0, 0], rotation: [0, 0, 0] },
    anchorMap: [
      { bone: 'foot.L', position: [0.16, 0, 0] },
      { bone: 'foot.R', position: [-0.16, 0, 0] },
      { bone: 'hand.L', position: [0.26, 0.36, 0.14] },
      { bone: 'hand.R', position: [-0.26, 0.36, 0.14] },
      { bone: 'hips', position: [0, 0.62, -0.14] },
    ],
    aliases: ['peso muerto', 'deadlift', 'peso muerto rumano', 'rdl'],
  },
  {
    id: 'lunge',
    name: 'Zancada con mancuernas',
    machineId: null,
    freeWeightUrl: WEIGHTS_PACK_URL,
    freeWeightNodeName: 'Bases1_D_12_5_Handle2',
    animationClip: 'Lunge',
    characterTransform: { position: [0, 0, 0], rotation: [0, 0, 0] },
    anchorMap: [
      { bone: 'foot.L', position: [0.14, 0, 0.38] },
      { bone: 'foot.R', position: [-0.14, 0, -0.38] },
      { bone: 'hand.L', position: [0.28, 0.66, 0.02] },
      { bone: 'hand.R', position: [-0.28, 0.66, 0.02] },
    ],
    aliases: ['zancada', 'desplante', 'estocada', 'lunge', 'bulgara'],
  },
  {
    id: 'bicep_curl',
    name: 'Curl de bíceps con mancuernas',
    machineId: null,
    freeWeightUrl: WEIGHTS_PACK_URL,
    freeWeightNodeName: 'Bases1_D_12_5_Handle2',
    animationClip: 'BicepCurl',
    characterTransform: { position: [0, 0, 0], rotation: [0, 0, 0] },
    anchorMap: [
      { bone: 'foot.L', position: [0.14, 0, 0] },
      { bone: 'foot.R', position: [-0.14, 0, 0] },
      { bone: 'hand.L', position: [0.26, 0.82, 0.12] },
      { bone: 'hand.R', position: [-0.26, 0.82, 0.12] },
    ],
    aliases: ['curl de biceps', 'curl biceps', 'curl martillo', 'bicep curl'],
  },
  {
    id: 'preacher_curl',
    name: 'Curl en banco Scott',
    machineId: 'preacher_bench',
    machineUrl: EQUIPMENT_PACK_URL,
    machineNodeName: 'Arc_Bench_8',
    freeWeightUrl: WEIGHTS_PACK_URL,
    freeWeightNodeName: 'Curve_Barbell4Ft',
    animationClip: 'PreacherCurl',
    characterTransform: { position: [0, 0, 0], rotation: [0, 0, 0] },
    anchorMap: [
      { bone: 'hips', position: [0, 0.48, -0.06] },
      { bone: 'hand.L', position: [0.22, 0.92, 0.34] },
      { bone: 'hand.R', position: [-0.22, 0.92, 0.34] },
      { bone: 'foot.L', position: [0.18, 0, 0.18] },
      { bone: 'foot.R', position: [-0.18, 0, 0.18] },
    ],
    sceneTypes: ['preacher_bench'],
    aliases: ['banco scott', 'curl scott', 'preacher curl', 'predicador'],
  },
  {
    id: 'leg_press',
    name: 'Prensa de piernas 45°',
    machineId: 'leg_press_45',
    machineUrl: LEG_PRESS_URL,
    animationClip: 'LegPress',
    clipAliases: ['LegPress', 'LegPress45'],
    equipmentRuleType: 'machine',
    benchAngleDeg: 45,
    characterTransform: { position: [0, 0.22, -0.18], rotation: [-Math.PI / 4, 0, 0] },
    anchorMap: [
      { bone: 'hips', position: [0, 0.44, -0.22] },
      { bone: 'spine', position: [0, 0.68, -0.36] },
      { bone: 'foot.L', position: [0.16, 0.86, 0.46] },
      { bone: 'foot.R', position: [-0.16, 0.86, 0.46] },
      { bone: 'hand.L', position: [0.28, 0.46, -0.12] },
      { bone: 'hand.R', position: [-0.28, 0.46, -0.12] },
    ],
    sceneTypes: ['leg_press_45', 'hack_squat_sled'],
    aliases: ['prensa de piernas', 'prensa 45', 'leg press', 'hack squat'],
  },
  {
    id: 'leg_extension',
    name: 'Extensión de cuádriceps',
    machineId: 'leg_extension',
    machineUrl: LEG_EXTENSION_URL,
    animationClip: 'LegExtension',
    characterTransform: { position: [0, 0.04, 0.02], rotation: [0, 0, 0] },
    anchorMap: [
      { bone: 'hips', position: [0, 0.52, -0.02] },
      { bone: 'spine', position: [0, 0.84, -0.12] },
      { bone: 'foot.L', position: [0.14, 0.34, 0.38] },
      { bone: 'foot.R', position: [-0.14, 0.34, 0.38] },
      { bone: 'hand.L', position: [0.26, 0.52, 0.02] },
      { bone: 'hand.R', position: [-0.26, 0.52, 0.02] },
    ],
    aliases: ['extension de cuadriceps', 'leg extension', 'cuadriceps en maquina'],
  },
  {
    id: 'leg_curl',
    name: 'Curl femoral en máquina',
    machineId: 'leg_curl',
    machineUrl: LEG_EXTENSION_URL,
    animationClip: 'LegCurl',
    characterTransform: { position: [0, 0.04, 0.04], rotation: [0, 0, 0] },
    anchorMap: [
      { bone: 'hips', position: [0, 0.52, 0.0] },
      { bone: 'foot.L', position: [0.14, 0.36, 0.34] },
      { bone: 'foot.R', position: [-0.14, 0.36, 0.34] },
      { bone: 'hand.L', position: [0.26, 0.52, 0.06] },
      { bone: 'hand.R', position: [-0.26, 0.52, 0.06] },
    ],
    sceneTypes: ['prone_machine'],
    aliases: ['curl femoral', 'leg curl', 'isquios en maquina'],
  },
  {
    id: 'pec_deck',
    name: 'Aperturas en máquina (Pec-Deck)',
    machineId: 'butterfly',
    machineUrl: EQUIPMENT_PACK_URL,
    machineNodeName: 'Butterfly_4',
    animationClip: 'PecDeck',
    characterTransform: { position: [0, 0, -0.06], rotation: [0, 0, 0] },
    anchorMap: [
      { bone: 'hips', position: [0, 0.5, -0.04] },
      { bone: 'spine', position: [0, 0.86, -0.12] },
      { bone: 'hand.L', position: [0.42, 1.18, 0.24] },
      { bone: 'hand.R', position: [-0.42, 1.18, 0.24] },
      { bone: 'foot.L', position: [0.18, 0, 0.24] },
      { bone: 'foot.R', position: [-0.18, 0, 0.24] },
    ],
    aliases: ['pec deck', 'peck deck', 'mariposa', 'contractora', 'aperturas en maquina'],
  },
  {
    id: 'lat_pulldown',
    name: 'Jalón al pecho en polea',
    machineId: 'training_station',
    machineUrl: TRAINING_STATION_URL,
    animationClip: 'LatPulldown',
    characterTransform: { position: [0, 0, 0], rotation: [0, 0, 0] },
    anchorMap: [
      { bone: 'hips', position: [0, 0.5, 0.0] },
      { bone: 'hand.L', position: [0.44, 1.72, 0.14] },
      { bone: 'hand.R', position: [-0.44, 1.72, 0.14] },
      { bone: 'foot.L', position: [0.16, 0, 0.26] },
      { bone: 'foot.R', position: [-0.16, 0, 0.26] },
    ],
    sceneTypes: ['cable_high'],
    aliases: ['jalon al pecho', 'jalon dorsal', 'lat pulldown', 'polea alta'],
  },
  {
    id: 'cable_row',
    name: 'Remo en polea baja',
    machineId: 'training_station',
    machineUrl: TRAINING_STATION_URL,
    animationClip: 'CableRow',
    clipAliases: ['SeatedCableRow', 'CableRow'],
    equipmentRuleType: 'machine',
    benchAngleDeg: null,
    characterTransform: { position: [0, 0, 0], rotation: [0, 0, 0] },
    anchorMap: [
      { bone: 'hips', position: [0, 0.44, 0.0] },
      { bone: 'hand.L', position: [0.12, 0.92, 0.42] },
      { bone: 'hand.R', position: [-0.12, 0.92, 0.42] },
      { bone: 'foot.L', position: [0.16, 0.22, 0.62] },
      { bone: 'foot.R', position: [-0.16, 0.22, 0.62] },
    ],
    sceneTypes: ['cable_low', 'cable_mid'],
    aliases: ['remo en polea', 'remo sentado', 'cable row', 'gironda'],
  },
  {
    id: 'triceps_pushdown',
    name: 'Extensión de tríceps en polea',
    machineId: 'training_station',
    machineUrl: TRAINING_STATION_URL,
    animationClip: 'TricepsPushdown',
    clipAliases: ['TricepsPushdown', 'CableTricepsPushdown', 'TricepsExtension'],
    equipmentRuleType: 'machine',
    benchAngleDeg: null,
    characterTransform: { position: [0, 0, 0], rotation: [0, 0, 0] },
    anchorMap: [
      { bone: 'foot.L', position: [0.16, 0, 0] },
      { bone: 'foot.R', position: [-0.16, 0, 0] },
      { bone: 'hand.L', position: [0.14, 1.08, 0.34] },
      { bone: 'hand.R', position: [-0.14, 1.08, 0.34] },
    ],
    aliases: ['extension de triceps en polea', 'triceps en polea', 'triceps pushdown', 'jalon de triceps'],
  },
  {
    id: 'overhead_press',
    name: 'Press militar con barra de pie',
    machineId: null,
    freeWeightUrl: WEIGHTS_PACK_URL,
    freeWeightNodeName: 'Barbell5Ft',
    animationClip: 'OverheadPress',
    clipAliases: ['OverheadPress', 'MilitaryPress', 'ShoulderPress'],
    equipmentRuleType: 'barbell',
    benchAngleDeg: null,
    characterTransform: { position: [0, 0, 0], rotation: [0, 0, 0] },
    anchorMap: [
      { bone: 'foot.L', position: [0.16, 0, 0] },
      { bone: 'foot.R', position: [-0.16, 0, 0] },
      { bone: 'hand.L', position: [0.34, 1.72, 0.06] },
      { bone: 'hand.R', position: [-0.34, 1.72, 0.06] },
      { bone: 'hips', position: [0, 0.92, 0] },
    ],
    aliases: ['press militar con barra', 'press militar', 'overhead press', 'standing military press'],
  },
  {
    id: 'pull_up',
    name: 'Dominadas en barra',
    machineId: 'high_bar',
    machineUrl: CALISTHENICS_RIG_URL,
    machineNodeName: 'calistenia_3',
    animationClip: 'PullUp',
    characterTransform: { position: [0, 0.36, 0], rotation: [0, 0, 0] },
    anchorMap: [
      { bone: 'hand.L', position: [0.36, 2.16, 0] },
      { bone: 'hand.R', position: [-0.36, 2.16, 0] },
      { bone: 'hips', position: [0, 1.12, 0] },
      { bone: 'foot.L', position: [0.1, 0.36, -0.08] },
      { bone: 'foot.R', position: [-0.1, 0.36, -0.08] },
    ],
    sceneTypes: ['high_bar'],
    aliases: ['dominadas', 'pull up', 'pullup', 'chin up'],
  },
  {
    id: 'dips',
    name: 'Fondos en paralelas',
    machineId: 'parallettes',
    machineUrl: EQUIPMENT_PACK_URL,
    machineNodeName: 'Parallel_7',
    animationClip: 'Dips',
    characterTransform: { position: [0, 0.24, 0], rotation: [0, 0, 0] },
    anchorMap: [
      { bone: 'hand.L', position: [0.32, 1.18, 0] },
      { bone: 'hand.R', position: [-0.32, 1.18, 0] },
      { bone: 'hips', position: [0, 0.96, 0] },
    ],
    sceneTypes: ['parallettes'],
    aliases: ['fondos', 'fondos en paralelas', 'dips'],
  },
  {
    id: 'shoulder_press_machine',
    name: 'Press de hombros en máquina',
    machineId: 'shoulder_machine',
    machineUrl: EQUIPMENT_PACK_URL,
    machineNodeName: 'Shoulder_6',
    animationClip: 'ShoulderPress',
    characterTransform: { position: [0, 0, -0.08], rotation: [0, 0, 0] },
    anchorMap: [
      { bone: 'hips', position: [0, 0.5, -0.04] },
      { bone: 'spine', position: [0, 0.88, -0.1] },
      { bone: 'hand.L', position: [0.32, 1.38, 0.04] },
      { bone: 'hand.R', position: [-0.32, 1.38, 0.04] },
      { bone: 'foot.L', position: [0.18, 0, 0.24] },
      { bone: 'foot.R', position: [-0.18, 0, 0.24] },
    ],
    sceneTypes: ['seated_machine'],
    aliases: ['press de hombros en maquina', 'press militar en maquina', 'shoulder press'],
  },
  {
    id: 'treadmill_run',
    name: 'Carrera en cinta',
    machineId: 'treadmill',
    machineUrl: EQUIPMENT_PACK_URL,
    machineNodeName: 'Treadmill_1',
    animationClip: 'Run',
    characterTransform: { position: [0, 0.14, 0.04], rotation: [0, 0, 0] },
    anchorMap: [
      { bone: 'foot.L', position: [0.12, 0.14, 0.16] },
      { bone: 'foot.R', position: [-0.12, 0.14, -0.16] },
      { bone: 'hips', position: [0, 0.91, 0.04] },
    ],
    sceneTypes: ['ergometer'],
    aliases: ['cinta', 'correr', 'treadmill', 'carrera'],
  },
];

function normalizeKey(value?: string): string {
  return (value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

/**
 * Resuelve la especificación de anclajes y transformada base para un ejercicio
 * buscando primero por ID/nombre/alias y finalmente por tipo de escena biomecánica.
 */
export function resolveExerciseAnchorSpec(
  exerciseNameOrId?: string,
  sceneType?: EquipmentSceneType
): ExerciseSpec | null {
  const query = normalizeKey(exerciseNameOrId);
  if (query) {
    const exactId = EXERCISES.find((ex) => normalizeKey(ex.id) === query);
    if (exactId) return exactId;

    // Score candidate matches by specificity (longest matching name/alias wins)
    // so "Press de banca declinado con barra" beats generic "press de banca",
    // and "Press inclinado a 45° con barra" beats generic "press inclinado".
    let bestMatch: ExerciseSpec | null = null;
    let bestScore = 0;

    for (const ex of EXERCISES) {
      const normalizedName = normalizeKey(ex.name);
      if (normalizedName === query) return ex;
      let score = 0;
      if (query.includes(normalizedName)) {
        score = Math.max(score, normalizedName.length + 20);
      }
      for (const alias of ex.aliases || []) {
        const a = normalizeKey(alias);
        if (!a) continue;
        if (query === a) {
          score = Math.max(score, a.length + 30);
        } else if (query.includes(a)) {
          score = Math.max(score, a.length);
        }
      }
      if (score > 0 && sceneType && ex.sceneTypes?.includes(sceneType)) {
        score += 15;
      }
      if (score > bestScore) {
        bestScore = score;
        bestMatch = ex;
      }
    }
    if (bestMatch) return bestMatch;

    // Do NOT force an unrelated movement via sceneType when the query explicitly names
    // a different apparatus/exercise (e.g. rowing ergometer != treadmill, face pull != lat pulldown).
    const incompatibleSceneQuery =
      (sceneType === 'ergometer' && /(remo|row|bici|bike|ski|escalera|elipt)/.test(query)) ||
      (sceneType === 'cable_high' && /(tricep|face pull|cruce|fly|abdom|crunch|pullover)/.test(query));
    if (incompatibleSceneQuery) {
      return null;
    }
  }

  if (sceneType) {
    const byScene = EXERCISES.find((ex) => ex.sceneTypes?.includes(sceneType));
    if (byScene) return byScene;
  }

  return null;
}

/**
 * Devuelve el nombre de hueso del Coach 3D de Alba correspondiente a un AnchorBoneId.
 */
export function resolveCoachBoneNameForAnchor(bone: AnchorBoneId): string {
  return ANCHOR_BONE_TO_COACH_BONE[bone];
}

/**
 * Aplica el `characterTransform` de un ExerciseSpec a un Object3D (o lo reinicia al origen).
 */
export function applyExerciseCharacterTransform(
  target: THREE.Object3D,
  spec: ExerciseSpec | null
): void {
  if (!spec) {
    target.position.set(0, 0, 0);
    target.rotation.set(0, 0, 0);
    return;
  }
  const [px, py, pz] = spec.characterTransform.position;
  const [rx, ry, rz] = spec.characterTransform.rotation;
  target.position.set(px, py, pz);
  target.rotation.set(rx, ry, rz);
}

/**
 * Resuelve la posición 3D mundial de un punto de anclaje (`hand.L`, `foot.R`, `hips`, etc.),
 * opcionalmente transformada por la matriz mundial de la máquina 3D cargada.
 */
export function resolveAnchorWorldPoint(
  spec: ExerciseSpec,
  bone: AnchorBoneId,
  out: THREE.Vector3,
  machineMatrixWorld?: THREE.Matrix4
): THREE.Vector3 | null {
  const anchor = spec.anchorMap.find((a) => a.bone === bone);
  if (!anchor) return null;
  out.set(anchor.position[0], anchor.position[1], anchor.position[2]);
  if (machineMatrixWorld) {
    out.applyMatrix4(machineMatrixWorld);
  }
  return out;
}

const _anchorTarget = new THREE.Vector3();
const _boneWorld = new THREE.Vector3();

/**
 * Calcula el vector de desviación 3D (`outDelta = targetAnchor - boneWorldPos`)
 * entre un hueso actual del personaje y su punto de anclaje declarado en la máquina.
 */
export function computeAnchorAlignmentDelta(
  characterRoot: THREE.Object3D,
  spec: ExerciseSpec,
  bone: AnchorBoneId,
  outDelta: THREE.Vector3,
  machineMatrixWorld?: THREE.Matrix4
): boolean {
  const target = resolveAnchorWorldPoint(spec, bone, _anchorTarget, machineMatrixWorld);
  if (!target) return false;

  const coachBoneName = resolveCoachBoneNameForAnchor(bone);
  const boneObj =
    characterRoot.getObjectByName(bone) ?? characterRoot.getObjectByName(coachBoneName);
  if (!boneObj) return false;

  characterRoot.updateMatrixWorld(true);
  boneObj.getWorldPosition(_boneWorld);
  outDelta.subVectors(target, _boneWorld);
  return true;
}
