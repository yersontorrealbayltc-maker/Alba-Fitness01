import * as THREE from 'three';
import { EXERCISE_CATALOG } from '../data/exerciseCatalog.js';
import { ENGINE_EXERCISES } from '../trainingEngine/exercisesCatalog.js';
import {
  resolveBiomechanicalBrainSpec,
  type BiomechanicalExerciseSpec,
  type ValidationStatus,
} from '../utils/biomechanicalBrain.js';
import type { OpenReferenceAgreement } from '../utils/openSourceExerciseReferenceAdapter.js';
import {
  placeOnFloor,
  resolveGlbApparatusForScene,
  resolveGlbImplementForType,
} from '../utils/exercise3DAssets.js';
import type { EquipmentRuleType } from './equipmentRules.js';
import { PATTERNS, type MovementPatternId, type PatternVec3 } from './movementPatterns.js';

type BiomechanicalArchetype = BiomechanicalExerciseSpec['archetype'];

export interface ExerciseSpec {
  id: string;
  name: string;
  /** Arquetipo biomecánico autoritativo emitido por Alba Biomechanical Brain. */
  archetype: BiomechanicalArchetype;
  /** Patrón de movimiento del que hereda postura y anclajes base. */
  pattern: MovementPatternId;
  /** Regla estricta de visibilidad de equipo 3D (barra vs mancuerna vs máquina vs corporal). */
  equipmentRuleType: EquipmentRuleType;
  /** Ángulo nominal del banco en grados (0 plano, 30/45 inclinado, -15 declinado) sin sobrescritura externa. */
  benchAngleDeg: number | null;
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
  /** Alias de clips GLB (incluye convenciones OpenGym3D / free-exercise-db). */
  clipAliases: string[];
  /** Estado explícito de validación técnica (nunca reutilizar animaciones no validadas). */
  validationStatus: ValidationStatus;
  /** Aviso explícito cuando el ejercicio está pendiente de validación técnica. */
  validationNotice?: string;
  /** Referencia abierta enlazada (solo contraste/metadata; Alba mantiene autoridad cinemática). */
  openReferenceId: string | null;
  openReferenceAgreement: OpenReferenceAgreement;
  /** Ajuste fino opcional de escala. */
  scale?: number;
  /** Excepciones puntuales de posición/rotación respecto al patrón base. */
  fineTune?: Partial<{
    position: PatternVec3;
    rotation: PatternVec3;
  }>;
}

const ARCHETYPE_TO_PATTERN: Partial<Record<BiomechanicalArchetype, MovementPatternId>> = {
  // Horizontal push
  bench_press: 'horizontal_push',
  bench_press_incline: 'horizontal_push',
  bench_press_decline: 'horizontal_push',
  chest_press_machine: 'horizontal_push',
  cable_fly: 'horizontal_push',
  dumbbell_fly: 'horizontal_push',
  pushup: 'horizontal_push',
  pushup_incline: 'horizontal_push',
  pushup_decline: 'horizontal_push',
  pushup_diamond: 'horizontal_push',
  pushup_archer: 'horizontal_push',
  pseudo_planche_pushup: 'horizontal_push',
  tuck_planche_pushup: 'horizontal_push',
  planche_scap_shrugs: 'horizontal_push',
  plyo_pushup: 'horizontal_push',
  dip_bars: 'horizontal_push',
  dip_rings: 'horizontal_push',
  bench_dips: 'horizontal_push',

  // Horizontal pull
  barbell_row: 'horizontal_pull',
  seated_cable_row: 'horizontal_pull',
  one_arm_db_row: 'horizontal_pull',
  inverted_row: 'horizontal_pull',
  inverted_row_rings: 'horizontal_pull',
  front_lever_rows: 'horizontal_pull',
  face_pull: 'horizontal_pull',
  reverse_fly: 'horizontal_pull',

  // Vertical push
  overhead_press: 'vertical_push',
  overhead_press_seated: 'vertical_push',
  log_press: 'vertical_push',
  split_jerk: 'vertical_push',
  landmine_press: 'vertical_push',
  pike_pushup: 'vertical_push',
  hspu_wall: 'vertical_push',
  handstand: 'vertical_push',
  lateral_raise: 'vertical_push',
  ytw_shoulders: 'vertical_push',
  shoulder_flexion: 'vertical_push',
  shrugs: 'vertical_push',
  pommel_support: 'vertical_push',
  sandbag_shoulder: 'vertical_push',

  // Vertical pull
  pullup_bar: 'vertical_pull',
  l_sit_pullup: 'vertical_pull',
  active_hang: 'vertical_pull',
  rope_climb: 'vertical_pull',
  lat_pulldown: 'vertical_pull',
  straight_arm_pulldown: 'vertical_pull',
  dumbbell_pullover: 'vertical_pull',
  muscle_up: 'vertical_pull',

  // Knee dominant
  squat: 'knee_dominant',
  front_squat: 'knee_dominant',
  goblet_squat: 'knee_dominant',
  overhead_squat: 'knee_dominant',
  leg_press_45: 'knee_dominant',
  hack_squat: 'knee_dominant',
  leg_extension: 'knee_dominant',
  lunge: 'knee_dominant',
  overhead_lunge: 'knee_dominant',
  bulgarian_split_squat: 'knee_dominant',
  step_up: 'knee_dominant',
  pistol_squat: 'knee_dominant',
  thruster: 'knee_dominant',
  wall_ball: 'knee_dominant',
  jump_plyo: 'knee_dominant',
  skater_jump: 'knee_dominant',
  hip_abduction: 'knee_dominant',

  // Hip hinge & posterior chain
  deadlift_hinge: 'hip_hinge',
  sumo_deadlift: 'hip_hinge',
  rdl_hinge: 'hip_hinge',
  hex_bar_deadlift: 'hip_hinge',
  clean_lift: 'hip_hinge',
  snatch: 'hip_hinge',
  atlas_stone: 'hip_hinge',
  hip_thrust: 'hip_hinge',
  glute_bridge: 'hip_hinge',
  gym_bridge: 'hip_hinge',
  kettlebell_swing: 'hip_hinge',
  seated_leg_curl: 'hip_hinge',
  leg_curl: 'hip_hinge',
  nordic_curl: 'hip_hinge',

  // Arm isolation
  bicep_curl: 'arm_isolation',
  hammer_curl: 'arm_isolation',
  preacher_curl: 'arm_isolation',
  triceps_extension: 'arm_isolation',
  triceps_overhead: 'arm_isolation',
  french_press: 'arm_isolation',
  wrist_prep: 'arm_isolation',

  // Calves / lower leg
  calf_raise: 'calves',
  seated_calf_raise: 'calves',
  tibialis_raise: 'calves',

  // Cardio / conditioning / locomotion
  cardio_run: 'cardio',
  running_drill: 'cardio',
  rowing_erg: 'cardio',
  ski_erg: 'cardio',
  cycling: 'cardio',
  elliptical: 'cardio',
  stair_climber: 'cardio',
  hiit_interval_drill: 'cardio',
  battle_ropes: 'cardio',
  sled_push: 'cardio',
  sled_drag: 'cardio',
  burpee: 'cardio',
  mountain_climbers: 'cardio',
  jumping_jacks: 'cardio',
  jump_rope: 'cardio',
  swimming: 'cardio',

  // Core / gymnastics / mobility (explicit so regexes never misclassify as horizontal_push!)
  plank_core: 'core',
  side_plank: 'core',
  crunch_core: 'core',
  ab_wheel: 'core',
  hollow_hold: 'core',
  hollow_rocks: 'core',
  dead_bug: 'core',
  bird_dog: 'core',
  pallof_press: 'core',
  landmine_rotation: 'core',
  hanging_leg_raise: 'core',
  dragon_flag: 'core',
  l_sit: 'core',
  v_sit: 'core',
  seated_compression: 'core',
  planche: 'core',
  tuck_planche: 'core',
  planche_lean: 'core',
  planche_negatives: 'core',
  front_lever: 'core',
  tuck_front_lever: 'core',
  front_lever_negatives: 'core',
  front_lever_raises: 'core',
  skin_the_cat: 'core',
  ring_support: 'core',
  iron_cross: 'core',
  human_flag: 'core',
  tap_swing: 'core',
  happy_baby_stretch: 'core',
  splits_pancake: 'core',
  thoracic_rotation: 'core',
  ankle_mobility_wall: 'core',
  hip_airplane: 'core',
  external_rotation: 'core',
  neck_training: 'core',
  farmers_walk: 'core',
  yoke_carry: 'core',
  turkish_getup: 'core',
  med_ball_throw: 'core',
  shot_put: 'core',
  agility_drill: 'core',
  forward_roll: 'core',
  cartwheel: 'core',
  back_handspring: 'core',
  balance_beam: 'core',
  zanetti_lift: 'core',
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

function resolveEquipmentRuleType(brain: BiomechanicalExerciseSpec): EquipmentRuleType {
  const impl = brain.equipment.implement;
  if (impl === 'barbell' || impl === 'ez_bar' || impl === 'hex_bar' || impl === 'landmine_bar') {
    return 'barbell';
  }
  if (impl === 'dumbbells' || impl === 'kettlebell') {
    return 'dumbbell';
  }
  if (
    brain.equipment.sceneType === 'seated_machine' ||
    brain.equipment.sceneType === 'prone_machine' ||
    brain.equipment.sceneType === 'leg_press_45' ||
    brain.equipment.sceneType === 'hack_squat_sled' ||
    brain.equipment.sceneType.startsWith('cable_') ||
    brain.equipment.sceneType === 'ergometer'
  ) {
    return 'machine';
  }
  return 'bodyweight';
}

function buildFineTune(brain: BiomechanicalExerciseSpec): ExerciseSpec['fineTune'] | undefined {
  if (brain.archetype === 'bench_press_incline') {
    // Preserve exact incline bench angle from Alba Biomechanical Brain (30° -> -60° torso, 45° -> -45° torso)
    const angleDeg =
      typeof brain.equipment.benchAngleDeg === 'number'
        ? Math.min(60, Math.max(15, brain.equipment.benchAngleDeg))
        : brain.equipment.sceneType === 'incline_bench_45'
          ? 45
          : 30;
    const torsoRotX = -((90 - angleDeg) * Math.PI) / 180;
    return { position: [0, 0.48, 0.12], rotation: [torsoRotX, 0, 0] };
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

function buildExerciseSpecFromBrain(
  id: string,
  name: string,
  muscleGroup: string,
  brain: BiomechanicalExerciseSpec
): ExerciseSpec {
  const pattern = inferMovementPattern(brain, muscleGroup, name);
  const apparatus = resolveGlbApparatusForScene(brain.equipment.sceneType, name);
  const implement = resolveGlbImplementForType(brain.equipment.implement);
  const isUnvalidated =
    brain.validationStatus !== 'validated' ||
    brain.openReference?.agreement === 'pending_technical_validation' ||
    brain.openReference?.agreement === 'conflict_detected';

  const canonicalClip = isUnvalidated
    ? 'PendingValidation'
    : toPascalClipName(brain.archetype || id);
  const clipAliases = isUnvalidated
    ? []
    : Array.from(new Set([canonicalClip, ...(brain.openReference?.glbClipAliases ?? [])]));

  return {
    id,
    name,
    archetype: brain.archetype,
    pattern,
    equipmentRuleType: resolveEquipmentRuleType(brain),
    benchAngleDeg: brain.equipment.benchAngleDeg,
    machineNode: apparatus?.nodeName,
    machineUrl: apparatus?.url,
    equipmentUrl: implement?.url,
    equipmentNode: implement?.nodeName,
    animationClip: canonicalClip,
    clipAliases,
    validationStatus: isUnvalidated ? 'pending_technical_validation' : 'validated',
    validationNotice: isUnvalidated
      ? brain.validationNotice ||
        'Pendiente de validación técnica: sin especificación biomecánica completa para demostración 3D.'
      : undefined,
    openReferenceId: brain.openReference?.referenceId ?? null,
    openReferenceAgreement: brain.openReference?.agreement ?? 'alba_native_only',
    fineTune: buildFineTune(brain),
  };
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
    list.push(buildExerciseSpecFromBrain(item.id, item.name, item.muscleGroup, brain));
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
  const exact = EXERCISES.find((e) => {
    const n = e.name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    return n === normalized;
  });
  if (exact) return exact;

  return (
    EXERCISES.find((e) => {
      const n = e.name
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
      return n.includes(normalized) || normalized.includes(n);
    }) ?? null
  );
}

export interface EngineExerciseResolution {
  validated: boolean;
  validationStatus: ValidationStatus;
  validationNotice?: string;
  spec: ExerciseSpec | null;
}

/**
 * Resuelve cualquier ejercicio (del catálogo o personalizado) garantizando honestidad técnica:
 * si carece de validación biomecánica completa o presenta conflicto abierto, devuelve
 * explícitamente `validationStatus: 'pending_technical_validation'` y nunca reutiliza otro movimiento.
 */
export function resolveEngineExerciseSpecWithValidation(
  idOrName: string,
  muscleGroup = ''
): EngineExerciseResolution {
  const existing = resolveEngineExerciseSpec(idOrName);
  if (existing && existing.validationStatus === 'validated') {
    return {
      validated: true,
      validationStatus: 'validated',
      spec: existing,
    };
  }

  const brain = resolveBiomechanicalBrainSpec({
    exerciseName: idOrName,
    muscleGroup,
  });
  if (
    brain.validationStatus !== 'validated' ||
    brain.openReference?.agreement === 'pending_technical_validation' ||
    brain.openReference?.agreement === 'conflict_detected'
  ) {
    return {
      validated: false,
      validationStatus: 'pending_technical_validation',
      validationNotice:
        brain.validationNotice ||
        'Pendiente de validación técnica: este ejercicio aún no dispone de trayectoria 3D verificada.',
      spec: null,
    };
  }

  const dynamicSpec = buildExerciseSpecFromBrain(
    `dynamic_${brain.archetype}`,
    idOrName,
    muscleGroup,
    brain
  );
  return {
    validated: true,
    validationStatus: 'validated',
    spec: dynamicSpec,
  };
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
