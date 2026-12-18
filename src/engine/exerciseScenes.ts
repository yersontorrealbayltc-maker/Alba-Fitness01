import * as THREE from 'three';
import { EXERCISE_3D_MODELS, placeOnFloor } from '../utils/exercise3DAssets.js';
import type { Vec3 } from '../utils/exerciseAnchorSpecs.js';

export { placeOnFloor };

export interface ExerciseSceneEntry {
  /** URL del GLB real empaquetado (null si el ejercicio es solo peso libre o corporal). */
  machineUrl: string | null;
  /** Sub-nodo exacto dentro del pack GLB para garantizar UNA sola máquina por escena. */
  machineNodeName?: string;
  /** Posición base [x, y, z] de la máquina ya apoyada en el suelo (y = 0). */
  machineOffset: Vec3;
  /** Rotación en Y (radianes) de la máquina para mirar +Z hacia la cámara. */
  machineRotationY: number;
  /** Altura objetivo normalizada de la máquina en metros. */
  machineHeightMeters?: number;
  /** URL opcional del peso libre (barra/mancuerna/barra Z). */
  freeWeightUrl?: string;
  /** Sub-nodo exacto del peso libre. */
  freeWeightNodeName?: string;
  /** Offset base [x, y, z] del personaje respecto a la máquina. */
  characterOffset: Vec3;
  /** Rotación base [rx, ry, rz] del personaje (ej. acostado boca arriba en banco plano). */
  characterRotation: Vec3;
  /** Clip de animación canónico del ejercicio. */
  clipName: string;
  /** Punto de anclaje de la barra / agarre de manos [x, y, z]. */
  barAnchor: Vec3;
}

const EQUIPMENT_PACK = EXERCISE_3D_MODELS.gymEquipmentPack.url;
const WEIGHTS_PACK = EXERCISE_3D_MODELS.gymWeightsPack.url;
const LEG_PRESS = EXERCISE_3D_MODELS.legPressMachine.url;
const LEG_EXTENSION = EXERCISE_3D_MODELS.legExtensionMachine.url;
const TRAINING_STATION = EXERCISE_3D_MODELS.trainingStation.url;
const CALISTHENICS_RIG = EXERCISE_3D_MODELS.calisthenicsRig.url;

/**
 * Regla de oro: una escena = un ejercicio = UNA sola máquina activa apoyada en y = 0.
 * Cada entrada apunta únicamente a activos GLB reales y sub-nodos verificados de Alba Fitness.
 */
export const EXERCISE_SCENES = {
  bench_press: {
    machineUrl: EQUIPMENT_PACK,
    machineNodeName: 'Bench_press_0',
    machineOffset: [0, 0, -0.06],
    machineRotationY: 0,
    machineHeightMeters: 1.08,
    freeWeightUrl: WEIGHTS_PACK,
    freeWeightNodeName: 'Barbell5Ft',
    characterOffset: [0, 0.45, -0.2],
    characterRotation: [-Math.PI / 2, 0, 0],
    clipName: 'BenchPress',
    barAnchor: [0, 0.88, -0.24],
  },
  incline_bench: {
    machineUrl: EQUIPMENT_PACK,
    machineNodeName: 'Bench_press-up_2',
    machineOffset: [0, 0, -0.08],
    machineRotationY: 0,
    machineHeightMeters: 1.22,
    freeWeightUrl: WEIGHTS_PACK,
    freeWeightNodeName: 'Bases1_D_12_5_Handle2',
    characterOffset: [0, 0.48, 0.12],
    characterRotation: [-Math.PI / 3, 0, 0],
    clipName: 'InclineBenchPress',
    barAnchor: [0, 1.05, -0.2],
  },
  incline_bench_press: {
    machineUrl: EQUIPMENT_PACK,
    machineNodeName: 'Bench_press-up_2',
    machineOffset: [0, 0, -0.08],
    machineRotationY: 0,
    machineHeightMeters: 1.22,
    freeWeightUrl: WEIGHTS_PACK,
    freeWeightNodeName: 'Barbell5Ft',
    characterOffset: [0, 0.48, 0.12],
    characterRotation: [-Math.PI / 3, 0, 0],
    clipName: 'InclineBenchPress',
    barAnchor: [0, 1.05, -0.2],
  },
  incline_bench_45: {
    machineUrl: EQUIPMENT_PACK,
    machineNodeName: 'Bench_press-up_2',
    machineOffset: [0, 0, -0.08],
    machineRotationY: 0,
    machineHeightMeters: 1.22,
    freeWeightUrl: WEIGHTS_PACK,
    freeWeightNodeName: 'Barbell5Ft',
    characterOffset: [0, 0.48, 0.12],
    characterRotation: [-Math.PI / 4, 0, 0],
    clipName: 'InclineBenchPress',
    barAnchor: [0, 1.08, -0.18],
  },
  barbell_row: {
    machineUrl: null,
    machineOffset: [0, 0, 0],
    machineRotationY: 0,
    freeWeightUrl: WEIGHTS_PACK,
    freeWeightNodeName: 'Barbell5Ft',
    characterOffset: [0, 0, 0],
    characterRotation: [0, 0, 0],
    clipName: 'BarbellRow',
    barAnchor: [0, 0.68, 0.24],
  },
  dumbbell_row: {
    machineUrl: EQUIPMENT_PACK,
    machineNodeName: 'Bench_press_0',
    machineOffset: [0.46, 0, 0.14],
    machineRotationY: 0,
    machineHeightMeters: 1.04,
    freeWeightUrl: WEIGHTS_PACK,
    freeWeightNodeName: 'Bases1_D_12_5_Handle2',
    characterOffset: [0, 0, 0],
    characterRotation: [0, 0, 0],
    clipName: 'DumbbellRow',
    barAnchor: [0, 0.72, 0],
  },
  decline_bench_press: {
    machineUrl: EQUIPMENT_PACK,
    machineNodeName: 'Bench_press-dn_5',
    machineOffset: [0, 0, -0.08],
    machineRotationY: 0,
    machineHeightMeters: 1.18,
    freeWeightUrl: WEIGHTS_PACK,
    freeWeightNodeName: 'Barbell5Ft',
    characterOffset: [0, 0.46, -0.08],
    characterRotation: [-(Math.PI / 2 + 0.26), 0, 0],
    clipName: 'DeclineBenchPress',
    barAnchor: [0, 0.82, -0.22],
  },
  squat: {
    machineUrl: null,
    machineOffset: [0, 0, 0],
    machineRotationY: 0,
    freeWeightUrl: WEIGHTS_PACK,
    freeWeightNodeName: 'Barbell5Ft',
    characterOffset: [0, 0, 0],
    characterRotation: [0, 0, 0],
    clipName: 'Squat',
    barAnchor: [0, 1.38, -0.06],
  },
  deadlift: {
    machineUrl: null,
    machineOffset: [0, 0, 0],
    machineRotationY: 0,
    freeWeightUrl: WEIGHTS_PACK,
    freeWeightNodeName: 'Barbell5Ft',
    characterOffset: [0, 0, 0],
    characterRotation: [0, 0, 0],
    clipName: 'Deadlift',
    barAnchor: [0, 0.36, 0.14],
  },
  bicep_curl: {
    machineUrl: null,
    machineOffset: [0, 0, 0],
    machineRotationY: 0,
    freeWeightUrl: WEIGHTS_PACK,
    freeWeightNodeName: 'Bases1_D_12_5_Handle2',
    characterOffset: [0, 0, 0],
    characterRotation: [0, 0, 0],
    clipName: 'BicepCurl',
    barAnchor: [0, 0.82, 0.12],
  },
  preacher_curl: {
    machineUrl: EQUIPMENT_PACK,
    machineNodeName: 'Arc_Bench_8',
    machineOffset: [0, 0, 0.12],
    machineRotationY: Math.PI / 2,
    machineHeightMeters: 0.94,
    freeWeightUrl: WEIGHTS_PACK,
    freeWeightNodeName: 'Curve_Barbell4Ft',
    characterOffset: [0, 0, 0],
    characterRotation: [0, 0, 0],
    clipName: 'PreacherCurl',
    barAnchor: [0, 0.92, 0.34],
  },
  leg_press: {
    machineUrl: LEG_PRESS,
    machineOffset: [0, 0, 0.26],
    machineRotationY: -Math.PI / 2,
    machineHeightMeters: 1.48,
    characterOffset: [0, 0.48, 0],
    characterRotation: [-Math.PI / 4, 0, 0],
    clipName: 'LegPress',
    barAnchor: [0, 1.02, 0.47],
  },
  leg_extension: {
    machineUrl: LEG_EXTENSION,
    machineOffset: [0, 0, 0.04],
    machineRotationY: Math.PI / 2,
    machineHeightMeters: 1.48,
    characterOffset: [0, 0.04, 0.02],
    characterRotation: [0, 0, 0],
    clipName: 'LegExtension',
    barAnchor: [0, 0.52, 0.02],
  },
  leg_curl: {
    machineUrl: LEG_EXTENSION,
    machineOffset: [0, 0, 0.05],
    machineRotationY: Math.PI / 2,
    machineHeightMeters: 1.42,
    characterOffset: [0, 0.04, 0.04],
    characterRotation: [0, 0, 0],
    clipName: 'LegCurl',
    barAnchor: [0, 0.52, 0.06],
  },
  pec_deck: {
    machineUrl: EQUIPMENT_PACK,
    machineNodeName: 'Butterfly_4',
    machineOffset: [0, 0, -0.1],
    machineRotationY: 0,
    machineHeightMeters: 1.72,
    characterOffset: [0, 0, -0.06],
    characterRotation: [0, 0, 0],
    clipName: 'PecDeck',
    barAnchor: [0, 1.18, 0.24],
  },
  lat_pulldown: {
    machineUrl: TRAINING_STATION,
    machineOffset: [0, 0, 1.05],
    machineRotationY: 0,
    machineHeightMeters: 2.18,
    characterOffset: [0, 0, 0],
    characterRotation: [0, 0, 0],
    clipName: 'LatPulldown',
    barAnchor: [0, 1.72, 0.14],
  },
  cable_row: {
    machineUrl: TRAINING_STATION,
    machineOffset: [0, 0, 1.05],
    machineRotationY: 0,
    machineHeightMeters: 2.18,
    characterOffset: [0, 0, 0],
    characterRotation: [0, 0, 0],
    clipName: 'CableRow',
    barAnchor: [0, 0.92, 0.42],
  },
  triceps_pushdown: {
    machineUrl: TRAINING_STATION,
    machineOffset: [0, 0, 1.05],
    machineRotationY: 0,
    machineHeightMeters: 2.18,
    characterOffset: [0, 0, 0],
    characterRotation: [0, 0, 0],
    clipName: 'TricepsPushdown',
    barAnchor: [0, 1.08, 0.34],
  },
  overhead_press: {
    machineUrl: null,
    machineOffset: [0, 0, 0],
    machineRotationY: 0,
    freeWeightUrl: WEIGHTS_PACK,
    freeWeightNodeName: 'Barbell5Ft',
    characterOffset: [0, 0, 0],
    characterRotation: [0, 0, 0],
    clipName: 'OverheadPress',
    barAnchor: [0, 1.72, 0.06],
  },
  pull_up: {
    machineUrl: CALISTHENICS_RIG,
    machineNodeName: 'calistenia_3',
    machineOffset: [0, 0, 0],
    machineRotationY: 0,
    machineHeightMeters: 2.22,
    characterOffset: [0, 0.36, 0],
    characterRotation: [0, 0, 0],
    clipName: 'PullUp',
    barAnchor: [0, 2.16, 0],
  },
  dips: {
    machineUrl: EQUIPMENT_PACK,
    machineNodeName: 'Parallel_7',
    machineOffset: [0, 0, 0],
    machineRotationY: 0,
    machineHeightMeters: 1.24,
    characterOffset: [0, 0.24, 0],
    characterRotation: [0, 0, 0],
    clipName: 'Dips',
    barAnchor: [0, 1.18, 0],
  },
  shoulder_press_machine: {
    machineUrl: EQUIPMENT_PACK,
    machineNodeName: 'Shoulder_6',
    machineOffset: [0, 0, -0.1],
    machineRotationY: 0,
    machineHeightMeters: 1.62,
    characterOffset: [0, 0, -0.08],
    characterRotation: [0, 0, 0],
    clipName: 'ShoulderPress',
    barAnchor: [0, 1.38, 0.04],
  },
  treadmill_run: {
    machineUrl: EQUIPMENT_PACK,
    machineNodeName: 'Treadmill_1',
    machineOffset: [0, 0, 0.08],
    machineRotationY: Math.PI / 2,
    machineHeightMeters: 1.32,
    characterOffset: [0, 0.14, 0.04],
    characterRotation: [0, 0, 0],
    clipName: 'Run',
    barAnchor: [0, 1.05, 0.32],
  },
} as const satisfies Record<string, ExerciseSceneEntry>;

export type ExerciseSceneId = keyof typeof EXERCISE_SCENES;

/** Alias semántico solicitado para el catálogo 1:1 de escenas por ejercicio. */
export const EXERCISE_SCENE_MAP = EXERCISE_SCENES;

export function getExerciseSceneEntry(id: string): ExerciseSceneEntry | null {
  if (Object.prototype.hasOwnProperty.call(EXERCISE_SCENES, id)) {
    return EXERCISE_SCENES[id as ExerciseSceneId];
  }
  return null;
}

/**
 * Garantiza que un grupo de máquina recién cargado quede apoyado exactamente
 * en el piso (y = 0) y desplazado según `spec.machineOffset`.
 */
export function positionMachineFromSceneSpec(
  machine: THREE.Object3D,
  spec: ExerciseSceneEntry
): void {
  machine.rotation.y = spec.machineRotationY;
  placeOnFloor(machine);
  machine.position.x += spec.machineOffset[0];
  machine.position.y += spec.machineOffset[1];
  machine.position.z += spec.machineOffset[2];
  machine.updateMatrixWorld(true);
}
