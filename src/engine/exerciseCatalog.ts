import * as THREE from 'three';
import { EXERCISE_CATALOG } from '../data/exerciseCatalog.js';
import { ENGINE_EXERCISES } from '../trainingEngine/exercisesCatalog.js';
import {
  resolveBiomechanicalBrainSpec,
  type BiomechanicalExerciseSpec,
} from '../utils/biomechanicalBrain.js';
import {
  placeOnFloor,
  resolveGlbApparatusForScene,
  resolveGlbImplementForType,
} from '../utils/exercise3DAssets.js';
import { PATTERNS, type MovementPatternId, type PatternVec3 } from './movementPatterns.js';

type BiomechanicalArchetype = BiomechanicalExerciseSpec['archetype'];

export interface ExerciseSpec {
  id: string;
  name: string;
  /** Patrón de movimiento del que hereda postura y anclajes base. */
  pattern: MovementPatternId;
  /** Nombre exacto del sub-nodo dentro del GLB de gimnasio (o undefined si es peso libre/corporal). */
  machineNode?: string;
  /** URL del GLB real empaquetado de la máquina (nunca rutas inexistentes). */
  machineUrl?: string;
  /** URL del GLB real empaquetado del peso libre (mancuerna, barra, barra Z). */
  equipmentUrl?: string;
  /** Sub-nodo exacto del peso libre dentro de gym-weights-pack.glb. */
  equipmentNode?: string;
  /** Nombre canónico del clip de animación. */
  animationClip: string;
  /** Ajuste fino opcional de escala. */
  scale?: number;
  /** Excepciones puntuales de posición/rotación respecto al patrón base. */
  fineTune?: Partial<{
    position: PatternVec3;
    rotation: PatternVec3;
  }>;
}

const ARCHETYPE_TO_PATTERN: Partial<Record<BiomechanicalArchetype, MovementPatternId>> = {
  bench_press: 'horizontal_push',
  bench_press_incline: 'horizontal_push',
  bench_press_decline: 'horizontal_push',
  dumbbell_fly: 'horizontal_push',
  pushup: 'horizontal_push',
  pushup_incline: 'horizontal_push',
  pushup_decline: 'horizontal_push',
  pushup_diamond: 'horizontal_push',
  pushup_archer: 'horizontal_push',
  pseudo_planche_pushup: 'horizontal_push',
  plyo_pushup: 'horizontal_push',
  chest_dip: 'horizontal_push',
  bench_dips: 'horizontal_push',

  barbell_row: 'horizontal_pull',
  cable_row: 'horizontal_pull',
  chest_supported_row: 'horizontal_pull',
  one_arm_db_row: 'horizontal_pull',
  inverted_row: 'horizontal_pull',
  inverted_row_rings: 'horizontal_pull',
  face_pull: 'horizontal_pull',
  reverse_fly: 'horizontal_pull',

  overhead_press_standing: 'vertical_push',
  overhead_press_seated: 'vertical_push',
  landmine_press: 'vertical_push',
  pike_pushup: 'vertical_push',
  hspu: 'vertical_push',
  lateral_raise: 'vertical_push',
  front_raise: 'vertical_push',
  ytw_shoulders: 'vertical_push',
  shrugs: 'vertical_push',

  pullup_bar: 'vertical_pull',
  lat_pulldown: 'vertical_pull',
  straight_arm_pulldown: 'vertical_pull',
  dumbbell_pullover: 'vertical_pull',
  muscle_up: 'vertical_pull',

  squat_back: 'knee_dominant',
  squat_front: 'knee_dominant',
  squat_goblet: 'knee_dominant',
  overhead_squat: 'knee_dominant',
  leg_press_45: 'knee_dominant',
  hack_squat: 'knee_dominant',
  leg_extension: 'knee_dominant',
  lunge: 'knee_dominant',
  bulgarian_split_squat: 'knee_dominant',
  step_up: 'knee_dominant',
  pistol_squat: 'knee_dominant',
  wall_sit: 'knee_dominant',

  deadlift_conventional: 'hip_hinge',
  deadlift_sumo: 'hip_hinge',
  romanian_deadlift: 'hip_hinge',
  good_morning: 'hip_hinge',
  hip_thrust: 'hip_hinge',
  glute_bridge: 'hip_hinge',
  kettlebell_swing: 'hip_hinge',
  leg_curl_seated: 'hip_hinge',
  leg_curl_lying: 'hip_hinge',
  nordic_curl: 'hip_hinge',
  back_extension: 'hip_hinge',

  bicep_curl: 'arm_isolation',
  hammer_curl: 'arm_isolation',
  preacher_curl: 'arm_isolation',
  triceps_pushdown: 'arm_isolation',
  triceps_overhead: 'arm_isolation',
  french_press: 'arm_isolation',
  wrist_prep: 'arm_isolation',

  calf_raise: 'calves',

  cardio_erg: 'cardio',
  burpee: 'cardio',
  mountain_climbers: 'cardio',
  jumping_jacks: 'cardio',
  jump_rope: 'cardio',
  swimming: 'cardio',
  a_skip: 'cardio',
};

function inferMovementPattern(
  brain: BiomechanicalExerciseSpec,
  muscleGroup: string,
  name: string
): MovementPatternId {
  const byArchetype = ARCHETYPE_TO_PATTERN[brain.archetype];
  if (byArchetype) return byArchetype;

  const lower = name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (lower.includes('gemelo') || lower.includes('pantorrilla') || lower.includes('calf')) {
    return 'calves';
  }
  if (
    lower.includes('cinta') ||
    lower.includes('bici') ||
    lower.includes('correr') ||
    lower.includes('cardio') ||
    lower.includes('ergometro') ||
    lower.includes('comba') ||
    lower.includes('sprint')
  ) {
    return 'cardio';
  }
  if (
    lower.includes('bicep') ||
    lower.includes('tricep') ||
    lower.includes('curl') ||
    lower.includes('antebrazo') ||
    lower.includes('frances')
  ) {
    return 'arm_isolation';
  }
  if (
    lower.includes('plancha') ||
    lower.includes('crunch') ||
    lower.includes('abdom') ||
    lower.includes('hollow') ||
    lower.includes('l-sit') ||
    lower.includes('dragon flag') ||
    lower.includes('lever') ||
    lower.includes('planche') ||
    lower.includes('handstand') ||
    muscleGroup === 'Core'
  ) {
    return 'core';
  }
  if (
    lower.includes('peso muerto') ||
    lower.includes('hip thrust') ||
    lower.includes('puente') ||
    lower.includes('femoral') ||
    lower.includes('isquio') ||
    lower.includes('gluteo')
  ) {
    return 'hip_hinge';
  }
  if (
    lower.includes('sentadilla') ||
    lower.includes('prensa') ||
    lower.includes('zancada') ||
    lower.includes('bulgara') ||
    lower.includes('cuadriceps') ||
    lower.includes('pierna')
  ) {
    return 'knee_dominant';
  }
  if (lower.includes('dominada') || lower.includes('jalon') || lower.includes('pulldown')) {
    return 'vertical_pull';
  }
  if (lower.includes('remo') || lower.includes('row') || lower.includes('face pull')) {
    return 'horizontal_pull';
  }
  if (
    lower.includes('militar') ||
    lower.includes('hombro') ||
    lower.includes('elevacion lateral') ||
    lower.includes('arnold')
  ) {
    return 'vertical_push';
  }
  if (
    lower.includes('press') ||
    lower.includes('pecho') ||
    lower.includes('flexion') ||
    lower.includes('fondo') ||
    lower.includes('apertura')
  ) {
    return 'horizontal_push';
  }
  return 'core';
}

function toPascalClipName(archetype: string): string {
  return archetype
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('');
}

function buildFineTune(brain: BiomechanicalExerciseSpec): ExerciseSpec['fineTune'] | undefined {
  if (brain.archetype === 'bench_press_incline') {
    return { position: [0, 0.48, 0.12], rotation: [-Math.PI / 3, 0, 0] };
  }
  if (brain.archetype === 'bench_press_decline') {
    return { position: [0, 0.52, 0.08], rotation: [-(Math.PI / 2 + 0.26), 0, 0] };
  }
  if (brain.archetype === 'one_arm_db_row') {
    return { position: [0, 0, 0], rotation: [0, 0, 0] };
  }
  if (brain.archetype === 'leg_press_45') {
    return { position: [0, 0.48, 0], rotation: [-Math.PI / 4, 0, 0] };
  }
  return undefined;
}

function buildFullPatternExerciseCatalog(): ExerciseSpec[] {
  const byId = new Map<string, { id: string; name: string; muscleGroup: string }>();

  for (const ex of ENGINE_EXERCISES) {
    byId.set(ex.id, { id: ex.id, name: ex.name, muscleGroup: ex.muscleGroup });
  }
  for (const ex of EXERCISE_CATALOG) {
    if (!byId.has(ex.id)) {
      byId.set(ex.id, {
        id: ex.id,
        name: ex.canonicalName,
        muscleGroup: ex.muscleGroup,
      });
    }
  }

  const list: ExerciseSpec[] = [];
  for (const item of byId.values()) {
    const brain = resolveBiomechanicalBrainSpec({
      exerciseId: item.id,
      exerciseName: item.name,
      muscleGroup: item.muscleGroup,
    });
    const pattern = inferMovementPattern(brain, item.muscleGroup, item.name);
    const apparatus = resolveGlbApparatusForScene(brain.equipment.sceneType, item.name);
    const implement = resolveGlbImplementForType(brain.equipment.implement);

    list.push({
      id: item.id,
      name: item.name,
      pattern,
      machineNode: apparatus?.nodeName,
      machineUrl: apparatus?.url,
      equipmentUrl: implement?.url,
      equipmentNode: implement?.nodeName,
      animationClip: toPascalClipName(brain.archetype || item.id),
      fineTune: buildFineTune(brain),
    });
  }

  return list;
}

/**
 * Catálogo unificado de los 240+ ejercicios de Alba Fitness:
 * cada ejercicio hereda automáticamente su postura y anclajes de `PATTERNS[pattern]`
 * y define únicamente su máquina individual (`machineNode`/`machineUrl`), implemento y clip.
 */
export const EXERCISES: ExerciseSpec[] = buildFullPatternExerciseCatalog();

export function resolveEngineExerciseSpec(idOrName: string): ExerciseSpec | null {
  const clean = (idOrName || '').trim().toLowerCase();
  if (!clean) return null;
  const byId = EXERCISES.find((e) => e.id.toLowerCase() === clean);
  if (byId) return byId;

  const normalized = clean.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return (
    EXERCISES.find((e) => {
      const n = e.name
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
      return n === normalized || n.includes(normalized) || normalized.includes(n);
    }) ?? null
  );
}

/**
 * Regla de oro: oculta TODAS las máquinas hermanas dentro de un pack GLB de gimnasio
 * y muestra estrictamente UNA sola máquina (`spec.machineNode`) apoyada en el suelo (`y = 0`).
 */
export function selectSingleMachineInGymGltf(
  spec: ExerciseSpec,
  gymScene: THREE.Object3D
): THREE.Object3D | null {
  // 1) Identificar y ocultar todas las máquinas del pack GLB
  gymScene.traverse((node) => {
    if (node.userData?.isMachine) {
      node.visible = false;
    }
  });

  if (!spec.machineNode) {
    return null;
  }

  const sanitized = THREE.PropertyBinding.sanitizeNodeName(spec.machineNode);
  let selected: THREE.Object3D | null =
    gymScene.getObjectByName(spec.machineNode) ?? gymScene.getObjectByName(sanitized) ?? null;

  if (!selected) {
    const key = spec.machineNode.toLowerCase().replace(/[^a-z0-9]/g, '');
    gymScene.traverse((child) => {
      if (!selected && child.name && child.name.toLowerCase().replace(/[^a-z0-9]/g, '') === key) {
        selected = child;
      }
    });
  }

  if (!selected) {
    return null;
  }

  // Ocultar hermanos directos del mismo nivel del pack aunque no tengan userData.isMachine
  if (selected.parent) {
    for (const sibling of selected.parent.children) {
      sibling.visible = sibling === selected;
    }
  }

  // Garantizar visibilidad de la cadena de ancestros y apoyar la máquina en el suelo
  let cursor: THREE.Object3D | null = selected;
  while (cursor) {
    cursor.visible = true;
    cursor = cursor.parent;
  }
  placeOnFloor(selected);
  return selected;
}

export function getResolvedPatternForExercise(spec: ExerciseSpec) {
  const base = PATTERNS[spec.pattern];
  return {
    ...base,
    characterBaseOffset: spec.fineTune?.position ?? base.characterBaseOffset,
    characterRotation: spec.fineTune?.rotation ?? base.characterRotation,
  };
}
