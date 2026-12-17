import {
  type BiomechanicalApparatus,
  type BiomechanicalGripOrientation,
  type BiomechanicalPosture,
  type InterpretedBiomechanics,
  type WrittenTechniqueInput,
  interpretWrittenTechnique,
} from './biomechanicalTechniqueInterpreter';
import { normalizeExerciseKey } from './fitnessUtils';
import {
  crossValidateBrainWithOpenReference,
  type OpenReferenceValidationReport,
} from './openSourceExerciseReferenceAdapter.js';

export type BiomechanicalFamily =
  | 'horizontal_push'
  | 'vertical_push'
  | 'horizontal_pull'
  | 'vertical_pull'
  | 'knee_dominant'
  | 'hip_dominant'
  | 'arm_isolation'
  | 'core_calisthenics'
  | 'conditioning_mobility'
  | 'unverified';

export type EquipmentSceneType =
  | 'flat_bench_0'
  | 'incline_bench_30'
  | 'incline_bench_45'
  | 'decline_bench_15'
  | 'preacher_bench'
  | 'leg_press_45'
  | 'hack_squat_sled'
  | 'seated_machine'
  | 'prone_machine'
  | 'cable_high'
  | 'cable_mid'
  | 'cable_low'
  | 'high_bar'
  | 'low_bar'
  | 'parallettes'
  | 'rings'
  | 'box_platform'
  | 'wall'
  | 'vertical_pole'
  | 'ergometer'
  | 'floor_mat';

export type EquipmentImplementType =
  | 'barbell'
  | 'ez_bar'
  | 'hex_bar'
  | 'dumbbells'
  | 'kettlebell'
  | 'cable_handle'
  | 'cable_rope'
  | 'cable_bar'
  | 'landmine_bar'
  | 'med_ball'
  | 'ab_wheel'
  | 'none';

export type PulleyHeight = 'high' | 'mid' | 'low' | null;

export type TrajectoryKind =
  | 'horizontal_press'
  | 'incline_press'
  | 'decline_press'
  | 'vertical_press'
  | 'diagonal_press'
  | 'horizontal_pull'
  | 'vertical_pull'
  | 'squat_vertical'
  | 'sled_press_45'
  | 'hip_hinge'
  | 'arc_curl'
  | 'arc_extension'
  | 'abduction_adduction'
  | 'isometric_hold'
  | 'locomotion_ballistic'
  | 'mobility_rotation';

export type BiomechanicalPhaseId = 'start' | 'eccentric' | 'peak' | 'concentric';

export interface BiomechanicalPhaseSpec {
  id: BiomechanicalPhaseId;
  label: string;
  shortLabel: string;
  t: number;
  cue: string;
}

export interface EquipmentGeometrySpec {
  sceneType: EquipmentSceneType;
  implement: EquipmentImplementType;
  benchAngleDeg: number | null;
  pulleyHeight: PulleyHeight;
  gripOrientation: BiomechanicalGripOrientation;
  gripWidth: 'narrow' | 'shoulder' | 'wide' | 'unilateral';
  label: string;
}

export interface MovementTrajectorySpec {
  kind: TrajectoryKind;
  label: string;
  pathAngleDeg: number;
  /** Unit direction vector in side-view 2D SVG coordinates (+x right, +y down) */
  vector2D: { dx: number; dy: number };
}

export type ValidationStatus = 'validated' | 'pending_technical_validation';

/**
 * Layer 1 — Biomechanical Brain (Single Source of Truth Specification).
 * Consumed identically by Layer 2 (Kinematic Core) and Layer 3 (2D SVG & 3D Three.js Renderers).
 */
export interface BiomechanicalExerciseSpec {
  exerciseId?: string;
  exerciseName: string;
  canonicalKey: string;
  archetype: string;
  family: BiomechanicalFamily;
  validationStatus: ValidationStatus;
  validationNotice?: string;
  /** Base body posture */
  posture: BiomechanicalPosture;
  /**
   * Exact torso inclination in degrees from vertical:
   *  0° = upright standing/seated
   * +45° = hinged forward 45° (barbell row / RDL)
   * +90° = prone horizontal (push-up / plank / prone leg curl)
   * -90° = supine flat (0° flat bench / hollow hold)
   * -60° = supine reclined on 30° incline bench
   * -45° = supine reclined on 45° incline bench
   * -105° = supine on -15° decline bench
   * 180° = inverted (handstand)
   */
  torsoInclinationDeg: number;
  equipment: EquipmentGeometrySpec;
  trajectory: MovementTrajectorySpec;
  activeJoints: string[];
  phases: BiomechanicalPhaseSpec[];
  safetyCues: string[];
  isIsometric: boolean;
  isUnilateral: boolean;
  cameraView: 'side' | 'front';
  interpreted: InterpretedBiomechanics;
  /** Auxiliary open-source reference validation report (Alba Kinematic Core stays final authority) */
  openReference?: OpenReferenceValidationReport;
}

function resolveFamily(bio: InterpretedBiomechanics): BiomechanicalFamily {
  if (bio.confidence < 0.45 || bio.synthesizedArchetype === 'unknown') {
    return 'unverified';
  }
  const a = bio.synthesizedArchetype;
  if (
    a.startsWith('bench_press') ||
    a.startsWith('pushup') ||
    a === 'chest_press_machine' ||
    a === 'dip_bars' ||
    a === 'dip_rings' ||
    a === 'bench_dips' ||
    a === 'cable_fly' ||
    a === 'dumbbell_fly' ||
    a === 'plyo_pushup'
  ) {
    return 'horizontal_push';
  }
  if (
    a.startsWith('overhead_press') ||
    a === 'landmine_press' ||
    a === 'lateral_raise' ||
    a === 'pike_pushup' ||
    a === 'hspu_wall' ||
    a === 'log_press' ||
    a === 'shrugs' ||
    a === 'ytw_shoulders'
  ) {
    return 'vertical_push';
  }
  if (
    a === 'barbell_row' ||
    a === 'seated_cable_row' ||
    a === 'one_arm_db_row' ||
    a === 'inverted_row' ||
    a === 'inverted_row_rings' ||
    a === 'face_pull' ||
    a === 'row_pull' ||
    a === 'reverse_fly' ||
    a === 'rowing_erg'
  ) {
    return 'horizontal_pull';
  }
  if (
    a === 'pullup_bar' ||
    a === 'lat_pulldown' ||
    a === 'straight_arm_pulldown' ||
    a === 'dumbbell_pullover' ||
    a === 'muscle_up' ||
    a === 'active_hang' ||
    a === 'tap_swing' ||
    a === 'rope_climb' ||
    a === 'ski_erg'
  ) {
    return 'vertical_pull';
  }
  if (
    a === 'squat' ||
    a === 'front_squat' ||
    a === 'goblet_squat' ||
    a === 'overhead_squat' ||
    a === 'pistol_squat' ||
    a === 'leg_press_45' ||
    a === 'hack_squat' ||
    a === 'lunge' ||
    a === 'step_up' ||
    a === 'bulgarian_split_squat' ||
    a === 'overhead_lunge' ||
    a === 'leg_extension' ||
    a === 'calf_raise' ||
    a === 'seated_calf_raise' ||
    a === 'tibialis_raise'
  ) {
    return 'knee_dominant';
  }
  if (
    a === 'deadlift_hinge' ||
    a === 'rdl_hinge' ||
    a === 'sumo_deadlift' ||
    a === 'hex_bar_deadlift' ||
    a === 'hip_thrust' ||
    a === 'glute_bridge' ||
    a === 'leg_curl' ||
    a === 'seated_leg_curl' ||
    a === 'nordic_curl' ||
    a === 'kettlebell_swing' ||
    a === 'hip_abduction' ||
    a === 'hip_airplane'
  ) {
    return 'hip_dominant';
  }
  if (
    a === 'bicep_curl' ||
    a === 'hammer_curl' ||
    a === 'preacher_curl' ||
    a === 'triceps_extension' ||
    a === 'triceps_overhead' ||
    a === 'french_press' ||
    a === 'external_rotation' ||
    a === 'zanetti_lift'
  ) {
    return 'arm_isolation';
  }
  if (
    a.includes('l_sit') ||
    a.includes('hollow') ||
    a.includes('planche') ||
    a.includes('lever') ||
    a === 'skin_the_cat' ||
    a === 'v_sit' ||
    a === 'manna' ||
    a === 'seated_compression' ||
    a === 'dragon_flag' ||
    a === 'plank_core' ||
    a === 'side_plank' ||
    a === 'dead_bug' ||
    a === 'bird_dog' ||
    a === 'ab_wheel' ||
    a === 'hanging_leg_raise' ||
    a === 'crunch_core' ||
    a === 'pallof_press' ||
    a === 'ring_support' ||
    a === 'handstand' ||
    a === 'iron_cross' ||
    a === 'human_flag' ||
    a === 'pommel_support'
  ) {
    return 'core_calisthenics';
  }
  return 'conditioning_mobility';
}

function resolveTorsoInclinationDeg(bio: InterpretedBiomechanics): number {
  const a = bio.synthesizedArchetype;
  if (a === 'bench_press_incline') {
    const deg = bio.benchAngleDeg ?? 35;
    return -(90 - deg); // 45° bench -> -45°, 30° bench -> -60°
  }
  if (a === 'bench_press_decline') return -105; // -15° decline bench
  if (a === 'bench_press' || a === 'french_press' || a === 'dumbbell_pullover' || a === 'zanetti_lift') {
    return -90;
  }
  if (a === 'leg_press_45') return -45;
  if (a === 'hack_squat') return -45;
  if (a === 'barbell_row' || a === 'one_arm_db_row' || a === 'reverse_fly') return 45;
  if (a === 'inverted_row' || a === 'inverted_row_rings') return -60;
  if (a === 'seated_cable_row' || a === 'lat_pulldown' || a === 'seated_leg_curl' || a === 'preacher_curl' || a === 'seated_calf_raise') {
    return 0;
  }
  if (a === 'deadlift_hinge' || a === 'rdl_hinge' || a === 'kettlebell_swing') return 48;
  if (a === 'sumo_deadlift' || a === 'hex_bar_deadlift') return 32;
  if (a === 'pushup_incline') return 55;
  if (a === 'pushup_decline') return 102;
  if (a === 'pushup' || a === 'pushup_diamond' || a === 'pushup_archer' || a === 'plank_core' || a === 'leg_curl') {
    return 90;
  }
  if (a === 'nordic_curl') return 35;
  if (a === 'pike_pushup') return 135;
  if (a === 'handstand' || a === 'hspu_wall') return 180;
  if (a === 'planche_lean' || a === 'planche_scap_shrugs' || a === 'pseudo_planche_pushup') return 82;
  if (a === 'tuck_planche' || a === 'tuck_planche_pushup' || a === 'planche_negatives' || a === 'planche') return 90;
  if (a === 'front_lever' || a === 'tuck_front_lever' || a === 'front_lever_negatives' || a === 'front_lever_raises' || a === 'front_lever_rows') return -90;
  if (a === 'back_lever' || a === 'skin_the_cat') return 90;

  switch (bio.posture) {
    case 'upright':
    case 'seated':
    case 'hanging':
    case 'support_suspended':
      return 0;
    case 'hinged':
      return 45;
    case 'reclined_bench': {
      const deg = bio.benchAngleDeg ?? 35;
      return -(90 - deg);
    }
    case 'supine_bench':
    case 'supine_floor':
    case 'bridge_supine':
      return -90;
    case 'prone_floor':
    case 'quadruped':
      return 90;
    case 'inverted':
      return 180;
    case 'side_lying':
    case 'side_flag':
      return 90;
    default:
      return 0;
  }
}

function resolveEquipmentGeometry(
  bio: InterpretedBiomechanics,
  input: WrittenTechniqueInput
): EquipmentGeometrySpec {
  const a = bio.synthesizedArchetype;
  const nameNorm = normalizeExerciseKey(input.exerciseName);
  const fullNorm = normalizeExerciseKey(`${input.exerciseName} ${input.equipmentLabel || ''} ${input.setup || ''}`);

  let sceneType: EquipmentSceneType = 'floor_mat';
  let implement: EquipmentImplementType = 'none';
  let benchAngleDeg: number | null = bio.benchAngleDeg ?? null;
  let pulleyHeight: PulleyHeight = null;
  let gripWidth: EquipmentGeometrySpec['gripWidth'] = bio.isUnilateral ? 'unilateral' : 'shoulder';

  const hasDumbbellName = /\bmancuerna|\bdumbbell\b|\bdb\b/.test(nameNorm);
  const hasBarbellName = /\bbarra\b|\bbarbell\b|\bpendlay\b|\byates\b/.test(nameNorm);
  const hasEzName = /\bbarra z\b|\bez[\s-]?bar\b|\bfrances\b|\bpredicador\b|\bscott\b/.test(fullNorm);
  const hasKettlebellName = /\bkettlebell\b|\bpesa rusa\b/.test(nameNorm);
  const hasRopeName = /\bcuerda\b|\brope\b|\bface pull\b/.test(fullNorm);

  if (a === 'bench_press') {
    sceneType = 'flat_bench_0';
    benchAngleDeg = 0;
    implement = hasDumbbellName ? 'dumbbells' : 'barbell';
    gripWidth = /\bestrecho\b|\bcerrado\b|\bclose\b/.test(nameNorm) ? 'narrow' : 'wide';
  } else if (a === 'bench_press_incline') {
    const angle = bio.benchAngleDeg ?? 35;
    benchAngleDeg = angle;
    sceneType = angle >= 40 ? 'incline_bench_45' : 'incline_bench_30';
    implement = hasDumbbellName || (!hasBarbellName && /\bmancuerna/.test(fullNorm)) ? 'dumbbells' : 'barbell';
    gripWidth = 'wide';
  } else if (a === 'bench_press_decline') {
    sceneType = 'decline_bench_15';
    benchAngleDeg = -15;
    implement = hasDumbbellName ? 'dumbbells' : 'barbell';
    gripWidth = 'wide';
  } else if (a === 'chest_press_machine') {
    sceneType = 'seated_machine';
    implement = 'none';
  } else if (a === 'bench_dips') {
    sceneType = 'flat_bench_0';
    benchAngleDeg = 0;
    implement = 'none';
  } else if (a === 'pushup_incline' || a === 'pushup_decline') {
    sceneType = 'flat_bench_0';
    benchAngleDeg = 0;
    implement = 'none';
  } else if (a === 'pushup_diamond') {
    sceneType = 'floor_mat';
    gripWidth = 'narrow';
  } else if (a === 'barbell_row') {
    sceneType = 'floor_mat';
    implement = 'barbell';
    gripWidth = 'shoulder';
  } else if (a === 'seated_cable_row') {
    sceneType = 'cable_low';
    pulleyHeight = 'low';
    implement = 'cable_handle';
    gripWidth = 'narrow';
  } else if (a === 'one_arm_db_row') {
    sceneType = 'flat_bench_0';
    benchAngleDeg = 0;
    implement = 'dumbbells';
    gripWidth = 'unilateral';
  } else if (a === 'inverted_row') {
    sceneType = 'low_bar';
    implement = 'none';
    gripWidth = 'shoulder';
  } else if (a === 'inverted_row_rings') {
    sceneType = 'rings';
    implement = 'none';
    gripWidth = 'shoulder';
  } else if (a === 'face_pull') {
    sceneType = 'cable_high';
    pulleyHeight = 'high';
    implement = 'cable_rope';
    gripWidth = 'shoulder';
  } else if (a === 'lat_pulldown' || a === 'straight_arm_pulldown') {
    sceneType = 'cable_high';
    pulleyHeight = 'high';
    implement = 'cable_bar';
    gripWidth = a === 'lat_pulldown' ? 'wide' : 'shoulder';
  } else if (a === 'dip_bars') {
    sceneType = 'parallettes';
    implement = 'none';
    gripWidth = 'shoulder';
  } else if (a === 'dip_rings') {
    sceneType = 'rings';
    implement = 'none';
    gripWidth = 'wide';
  } else if (a === 'step_up') {
    sceneType = 'box_platform';
    implement = hasDumbbellName ? 'dumbbells' : hasBarbellName ? 'barbell' : 'none';
    gripWidth = 'unilateral';
  } else if (a === 'hspu_wall') {
    sceneType = 'wall';
    implement = 'none';
    gripWidth = 'shoulder';
  } else if (a === 'pike_pushup') {
    sceneType = bio.apparatus === 'parallettes' ? 'parallettes' : 'floor_mat';
    implement = 'none';
    gripWidth = 'shoulder';
  } else if (
    a === 'planche_lean' ||
    a === 'planche_scap_shrugs' ||
    a === 'pseudo_planche_pushup' ||
    a === 'tuck_planche' ||
    a === 'tuck_planche_pushup' ||
    a === 'planche_negatives' ||
    a === 'planche'
  ) {
    sceneType = bio.apparatus === 'parallettes' ? 'parallettes' : 'floor_mat';
    implement = 'none';
    gripWidth = 'shoulder';
  } else if (
    a === 'pullup_bar' ||
    a === 'l_sit_pullup' ||
    a === 'muscle_up' ||
    a === 'hanging_leg_raise' ||
    a === 'active_hang' ||
    a === 'tap_swing' ||
    a === 'front_lever' ||
    a === 'tuck_front_lever' ||
    a === 'front_lever_negatives' ||
    a === 'front_lever_raises' ||
    a === 'front_lever_rows' ||
    a === 'back_lever' ||
    a === 'skin_the_cat'
  ) {
    const explicitlyRingsOnly = /\banilla|\brings?\b/.test(nameNorm) && !/\bbarra\b/.test(nameNorm);
    sceneType = explicitlyRingsOnly || (a === 'skin_the_cat' && bio.apparatus === 'rings') ? 'rings' : 'high_bar';
    implement = 'none';
    gripWidth = bio.isUnilateral ? 'unilateral' : /\bampli|\bwide\b/.test(nameNorm) ? 'wide' : 'shoulder';
  } else if (a === 'leg_press_45') {
    sceneType = 'leg_press_45';
    benchAngleDeg = 45;
    implement = 'none';
  } else if (a === 'hack_squat') {
    sceneType = 'hack_squat_sled';
    benchAngleDeg = 45;
    implement = 'none';
  } else if (a === 'seated_leg_curl' || a === 'leg_extension' || a === 'seated_calf_raise' || a === 'hip_abduction') {
    sceneType = 'seated_machine';
    implement = 'none';
  } else if (a === 'leg_curl') {
    sceneType = 'prone_machine';
    implement = 'none';
  } else if (a === 'preacher_curl') {
    sceneType = 'preacher_bench';
    benchAngleDeg = 45;
    implement = hasDumbbellName ? 'dumbbells' : 'ez_bar';
  } else if (a === 'french_press') {
    sceneType = 'flat_bench_0';
    benchAngleDeg = 0;
    implement = hasDumbbellName ? 'dumbbells' : 'ez_bar';
    gripWidth = 'narrow';
  } else if (a === 'triceps_overhead') {
    sceneType = bio.apparatus === 'cable' ? 'cable_low' : 'floor_mat';
    pulleyHeight = bio.apparatus === 'cable' ? 'low' : null;
    implement = bio.apparatus === 'cable' ? 'cable_rope' : 'dumbbells';
    gripWidth = 'narrow';
  } else if (a === 'triceps_extension') {
    sceneType = 'cable_high';
    pulleyHeight = 'high';
    implement = hasRopeName ? 'cable_rope' : 'cable_bar';
    gripWidth = 'narrow';
  } else if (a === 'bicep_curl' || a === 'hammer_curl') {
    const isReclinedCurl = bio.posture === 'reclined_bench';
    const curlAngle = isReclinedCurl ? (bio.benchAngleDeg ?? 45) : null;
    sceneType = isReclinedCurl
      ? (curlAngle !== null && curlAngle >= 40 ? 'incline_bench_45' : 'incline_bench_30')
      : bio.apparatus === 'cable'
        ? 'cable_low'
        : 'floor_mat';
    pulleyHeight = bio.apparatus === 'cable' ? 'low' : null;
    benchAngleDeg = curlAngle;
    implement =
      a === 'hammer_curl'
        ? 'dumbbells'
        : bio.apparatus === 'cable'
          ? 'cable_bar'
          : bio.apparatus === 'barbell'
            ? (hasEzName ? 'ez_bar' : 'barbell')
            : 'dumbbells';
  } else if (a === 'landmine_press' || a === 'landmine_rotation') {
    sceneType = 'floor_mat';
    implement = 'landmine_bar';
    gripWidth = a === 'landmine_press' ? 'unilateral' : 'narrow';
  } else if (a === 'overhead_press' || a === 'overhead_press_seated' || a === 'log_press') {
    sceneType = a === 'overhead_press_seated' ? 'incline_bench_45' : 'floor_mat';
    benchAngleDeg = a === 'overhead_press_seated' ? 75 : null;
    implement = hasBarbellName ? 'barbell' : (hasDumbbellName || bio.apparatus === 'dumbbells' ? 'dumbbells' : 'barbell');
  } else if (a === 'hex_bar_deadlift') {
    sceneType = 'floor_mat';
    implement = 'hex_bar';
  } else if (a === 'deadlift_hinge' || a === 'rdl_hinge' || a === 'sumo_deadlift') {
    sceneType = 'floor_mat';
    implement = bio.apparatus === 'dumbbells' ? 'dumbbells' : 'barbell';
  } else if (a === 'squat' || a === 'front_squat' || a === 'overhead_squat' || a === 'goblet_squat' || a === 'pistol_squat') {
    sceneType = 'floor_mat';
    implement =
      a === 'pistol_squat'
        ? 'none'
        : a === 'goblet_squat'
          ? (hasKettlebellName ? 'kettlebell' : 'dumbbells')
          : bio.apparatus === 'barbell'
            ? 'barbell'
            : 'none';
    gripWidth = a === 'overhead_squat' ? 'wide' : 'shoulder';
  } else if (a === 'bulgarian_split_squat') {
    sceneType = 'flat_bench_0';
    benchAngleDeg = 0;
    implement = hasBarbellName ? 'barbell' : 'dumbbells';
    gripWidth = 'unilateral';
  } else if (a === 'overhead_lunge') {
    sceneType = 'floor_mat';
    implement = 'barbell';
    gripWidth = 'wide';
  } else if (a === 'hip_thrust') {
    sceneType = 'flat_bench_0';
    benchAngleDeg = 0;
    implement = 'barbell';
  } else if (a === 'dumbbell_pullover' || a === 'dumbbell_fly' || a === 'zanetti_lift' || a === 'dragon_flag') {
    sceneType = 'flat_bench_0';
    benchAngleDeg = 0;
    implement = a === 'dragon_flag' ? 'none' : 'dumbbells';
  } else if (a === 'cable_fly' || a === 'pallof_press' || a === 'external_rotation') {
    sceneType = 'cable_mid';
    pulleyHeight = 'mid';
    implement = 'cable_handle';
  } else if (a === 'ab_wheel') {
    sceneType = 'floor_mat';
    implement = 'ab_wheel';
  } else if (a === 'med_ball_throw' || a === 'wall_ball') {
    sceneType = a === 'wall_ball' ? 'wall' : 'floor_mat';
    implement = 'med_ball';
  } else if (a === 'crunch_core') {
    const isCable = bio.apparatus === 'cable';
    sceneType = isCable ? 'cable_high' : 'floor_mat';
    pulleyHeight = isCable ? 'high' : null;
    implement = isCable ? 'cable_rope' : 'none';
  } else if (a === 'atlas_stone' || a === 'sled_drag') {
    sceneType = 'floor_mat';
    implement = 'none';
  } else {
    // Map remaining apparatus cleanly
    const mapApparatus = (app: BiomechanicalApparatus): EquipmentSceneType => {
      switch (app) {
        case 'bench':
          if (bio.posture === 'reclined_bench') {
            return (bio.benchAngleDeg ?? 35) >= 40 ? 'incline_bench_45' : 'incline_bench_30';
          }
          return (bio.benchAngleDeg ?? 0) < 0 ? 'decline_bench_15' : 'flat_bench_0';
        case 'high_bar':
          return 'high_bar';
        case 'parallettes':
          return 'parallettes';
        case 'rings':
          return 'rings';
        case 'cable':
          pulleyHeight = 'mid';
          return 'cable_mid';
        case 'machine':
          return 'seated_machine';
        case 'box':
          return 'box_platform';
        case 'wall':
          return 'wall';
        case 'vertical_pole':
          return 'vertical_pole';
        case 'ergometer':
          return 'ergometer';
        default:
          return 'floor_mat';
      }
    };
    sceneType = mapApparatus(bio.apparatus);
    if (bio.apparatus === 'barbell') implement = 'barbell';
    else if (bio.apparatus === 'dumbbells') implement = 'dumbbells';
    else if (bio.apparatus === 'kettlebell') implement = 'kettlebell';
    else if (bio.apparatus === 'cable') implement = 'cable_handle';
  }

  const label = buildEquipmentLabel(sceneType, implement, benchAngleDeg, pulleyHeight);
  return {
    sceneType,
    implement,
    benchAngleDeg,
    pulleyHeight,
    gripOrientation: bio.gripOrientation,
    gripWidth,
    label,
  };
}

function buildEquipmentLabel(
  sceneType: EquipmentSceneType,
  implement: EquipmentImplementType,
  benchAngleDeg: number | null,
  pulleyHeight: PulleyHeight
): string {
  const sceneLabels: Record<EquipmentSceneType, string> = {
    flat_bench_0: 'Banco plano 0°',
    incline_bench_30: `Banco inclinado ${benchAngleDeg ?? 30}°`,
    incline_bench_45: `Banco inclinado ${benchAngleDeg ?? 45}°`,
    decline_bench_15: `Banco declinado ${benchAngleDeg ?? -15}°`,
    preacher_bench: 'Banco predicador (Scott) 45°',
    leg_press_45: 'Prensa de piernas 45°',
    hack_squat_sled: 'Máquina Hack Squat 45°',
    seated_machine: 'Máquina guiada (sentado)',
    prone_machine: 'Máquina guiada (prono)',
    cable_high: 'Polea alta',
    cable_mid: 'Polea media',
    cable_low: 'Polea baja',
    high_bar: 'Barra fija alta',
    low_bar: 'Barra baja / soporte invertido',
    parallettes: 'Paralelas',
    rings: 'Anillas gimnásticas',
    box_platform: 'Cajón / Plataforma',
    wall: 'Pared de apoyo',
    vertical_pole: 'Poste vertical',
    ergometer: 'Ergómetro',
    floor_mat: 'Suelo / Esterilla',
  };

  const implementLabels: Record<EquipmentImplementType, string> = {
    barbell: 'Barra recta',
    ez_bar: 'Barra Z',
    hex_bar: 'Barra hexagonal',
    dumbbells: 'Mancuernas',
    kettlebell: 'Kettlebell',
    cable_handle: 'Agarre de polea',
    cable_rope: 'Cuerda de polea',
    cable_bar: 'Barra de polea',
    landmine_bar: 'Barra en Landmine',
    med_ball: 'Balón medicinal',
    ab_wheel: 'Rueda abdominal',
    none: '',
  };

  const baseScene = sceneLabels[sceneType];
  const imp = implementLabels[implement];
  if (sceneType === 'floor_mat' && imp) return imp;
  if (imp) return `${baseScene} · ${imp}`;
  if (pulleyHeight) {
    const h = pulleyHeight === 'high' ? 'alta' : pulleyHeight === 'low' ? 'baja' : 'media';
    return `Polea ${h}`;
  }
  return baseScene;
}

function resolveTrajectory(
  bio: InterpretedBiomechanics,
  equipment: EquipmentGeometrySpec
): MovementTrajectorySpec {
  const a = bio.synthesizedArchetype;
  if (bio.modality === 'isometric') {
    return {
      kind: 'isometric_hold',
      label: 'Tensión isométrica estable sin desplazamiento',
      pathAngleDeg: 0,
      vector2D: { dx: 0, dy: 0 },
    };
  }
  if (a === 'bench_press_incline') {
    const angle = equipment.benchAngleDeg ?? 35;
    return {
      kind: 'incline_press',
      label: `Empuje vertical sobre banco inclinado ${angle}°`,
      pathAngleDeg: 90,
      vector2D: { dx: 0.15, dy: -0.98 },
    };
  }
  if (a === 'bench_press_decline') {
    return {
      kind: 'decline_press',
      label: 'Empuje vertical sobre banco declinado -15°',
      pathAngleDeg: 90,
      vector2D: { dx: -0.1, dy: -0.99 },
    };
  }
  if (
    a === 'bench_press' ||
    a === 'chest_press_machine' ||
    a.startsWith('pushup') ||
    a === 'bench_dips' ||
    a === 'dip_bars' ||
    a === 'dip_rings' ||
    a === 'pseudo_planche_pushup' ||
    a === 'tuck_planche_pushup'
  ) {
    return {
      kind: 'horizontal_press',
      label:
        a === 'dip_bars' || a === 'dip_rings' || a === 'bench_dips'
          ? 'Empuje vertical descendente/ascendente'
          : 'Empuje horizontal controlado',
      pathAngleDeg: a === 'chest_press_machine' ? 0 : 90,
      vector2D: a === 'chest_press_machine' ? { dx: 1, dy: 0 } : { dx: 0, dy: -1 },
    };
  }
  if (a === 'landmine_press') {
    return {
      kind: 'diagonal_press',
      label: 'Empuje diagonal ascendente a 45°',
      pathAngleDeg: 45,
      vector2D: { dx: 0.7, dy: -0.7 },
    };
  }
  if (a.startsWith('overhead_press') || a === 'pike_pushup' || a === 'hspu_wall' || a === 'log_press') {
    return {
      kind: 'vertical_press',
      label: 'Empuje vertical sobre la línea de hombros',
      pathAngleDeg: 90,
      vector2D: { dx: 0, dy: -1 },
    };
  }
  if (a === 'barbell_row' || a === 'one_arm_db_row') {
    return {
      kind: 'horizontal_pull',
      label: 'Tracción hacia la cadera con tronco inclinado a 45°',
      pathAngleDeg: 75,
      vector2D: { dx: -0.22, dy: -0.97 },
    };
  }
  if (a === 'seated_cable_row' || a === 'face_pull') {
    return {
      kind: 'horizontal_pull',
      label: a === 'face_pull' ? 'Tracción horizontal alta hacia la frente con rotación externa' : 'Tracción horizontal en polea baja hacia el abdomen',
      pathAngleDeg: 0,
      vector2D: { dx: -1, dy: a === 'face_pull' ? 0.15 : 0 },
    };
  }
  if (a === 'inverted_row' || a === 'inverted_row_rings') {
    return {
      kind: 'horizontal_pull',
      label: 'Tracción de pecho hacia barra/anillas en cuerpo supino rígido',
      pathAngleDeg: 90,
      vector2D: { dx: 0, dy: -1 },
    };
  }
  if (a === 'pullup_bar' || a === 'lat_pulldown' || a === 'straight_arm_pulldown' || a === 'muscle_up') {
    return {
      kind: 'vertical_pull',
      label: 'Tracción vertical de arriba hacia abajo',
      pathAngleDeg: 90,
      vector2D: { dx: 0, dy: a === 'pullup_bar' ? -1 : 1 },
    };
  }
  if (a === 'leg_press_45' || a === 'hack_squat') {
    return {
      kind: 'sled_press_45',
      label: 'Empuje de carro guiado a 45°',
      pathAngleDeg: 45,
      vector2D: { dx: 0.71, dy: -0.71 },
    };
  }
  if (a === 'squat' || a === 'front_squat' || a === 'goblet_squat' || a === 'overhead_squat' || a === 'pistol_squat' || a === 'lunge' || a === 'step_up' || a === 'bulgarian_split_squat' || a === 'overhead_lunge') {
    return {
      kind: 'squat_vertical',
      label: a === 'step_up' ? 'Empuje vertical unilateral sobre el cajón' : 'Descenso y empuje vertical sobre el mediopié',
      pathAngleDeg: 90,
      vector2D: { dx: 0, dy: -1 },
    };
  }
  if (a === 'deadlift_hinge' || a === 'rdl_hinge' || a === 'sumo_deadlift' || a === 'hex_bar_deadlift' || a === 'hip_thrust' || a === 'glute_bridge' || a === 'kettlebell_swing') {
    return {
      kind: 'hip_hinge',
      label: 'Bisagra de cadera con barra pegada al centro de masa',
      pathAngleDeg: 90,
      vector2D: { dx: 0, dy: -1 },
    };
  }
  if (a === 'bicep_curl' || a === 'hammer_curl' || a === 'preacher_curl' || a === 'leg_curl' || a === 'seated_leg_curl' || a === 'nordic_curl') {
    return {
      kind: 'arc_curl',
      label: 'Flexión articular en arco controlado',
      pathAngleDeg: 60,
      vector2D: { dx: -0.4, dy: -0.9 },
    };
  }
  if (a === 'triceps_extension' || a === 'triceps_overhead' || a === 'french_press' || a === 'leg_extension') {
    return {
      kind: 'arc_extension',
      label: 'Extensión articular en arco sin desplazar el pivote',
      pathAngleDeg: 60,
      vector2D: { dx: 0.35, dy: a === 'triceps_extension' ? 0.92 : -0.92 },
    };
  }
  if (a === 'lateral_raise' || a === 'cable_fly' || a === 'dumbbell_fly' || a === 'reverse_fly' || a === 'hip_abduction') {
    return {
      kind: 'abduction_adduction',
      label: 'Arco de abducción / aducción en plano frontal o escapular',
      pathAngleDeg: 0,
      vector2D: { dx: 0.9, dy: -0.4 },
    };
  }
  return {
    kind: bio.functionalPatterns.includes('locomotion') ? 'locomotion_ballistic' : 'mobility_rotation',
    label: bio.summaryLine,
    pathAngleDeg: 0,
    vector2D: { dx: 0.7, dy: -0.7 },
  };
}

function resolveActiveJoints(bio: InterpretedBiomechanics, family: BiomechanicalFamily): string[] {
  switch (family) {
    case 'horizontal_push':
      return ['Hombro (aducción/flexión)', 'Codo (extensión)', 'Escápula (retracción estable)'];
    case 'vertical_push':
      return ['Hombro (flexión/abducción)', 'Codo (extensión)', 'Escápula (rotación superior)'];
    case 'horizontal_pull':
      return ['Escápula (retracción)', 'Hombro (extensión horizontal)', 'Codo (flexión)'];
    case 'vertical_pull':
      return ['Escápula (depresión)', 'Hombro (aducción/extensión)', 'Codo (flexión)'];
    case 'knee_dominant':
      return ['Rodilla (flexo-extensión)', 'Cadera (flexo-extensión)', 'Tobillo (dorsiflexión)'];
    case 'hip_dominant':
      return ['Cadera (bisagra / extensión)', 'Rodilla (estabilización)', 'Columna (bloqueo neutro)'];
    case 'arm_isolation':
      return bio.armState === 'elbow_curl'
        ? ['Codo (flexión concéntrica)', 'Antebrazo (orientación fija)', 'Hombro (estabilizado)']
        : ['Codo (extensión concéntrica)', 'Hombro (pivote fijo)', 'Muñeca (neutra)'];
    case 'core_calisthenics':
      return ['Columna (control pélvico)', 'Hombro (empuje/tracción)', 'Cadera (compresión/extensión)'];
    default:
      return ['Cadera', 'Hombro', 'Columna neutra'];
  }
}

function resolvePhases(bio: InterpretedBiomechanics, family: BiomechanicalFamily): BiomechanicalPhaseSpec[] {
  if (bio.modality === 'isometric') {
    return [
      { id: 'start', label: 'Alineación inicial', shortLabel: 'Inicio', t: 0, cue: 'Ajusta apoyo, respiración y bloqueo articular.' },
      { id: 'eccentric', label: 'Tensión progresiva', shortLabel: 'Carga', t: 0.25, cue: 'Activa abdomen, glúteo y cintura escapular.' },
      { id: 'peak', label: 'Isometría máxima', shortLabel: 'Máx. tensión', t: 0.5, cue: bio.summaryLine },
      { id: 'concentric', label: 'Control de salida', shortLabel: 'Control', t: 0.78, cue: 'Mantén la línea corporal sin perder tensión.' },
    ];
  }

  switch (family) {
    case 'horizontal_push':
      return [
        { id: 'start', label: 'Inicio (brazos extendidos)', shortLabel: 'Inicio', t: 0, cue: 'Escápulas firmes y muñecas alineadas.' },
        { id: 'eccentric', label: 'Excéntrica (descenso controlado)', shortLabel: 'Excéntrica', t: 0.28, cue: 'Desciende en 2–3 s con codos a ~45°.' },
        { id: 'peak', label: 'Máxima tensión (punto bajo)', shortLabel: 'Máx. tensión', t: 0.5, cue: 'Pausa breve sin rebote ni perder postura.' },
        { id: 'concentric', label: 'Concéntrica (empuje firme)', shortLabel: 'Concéntrica', t: 0.8, cue: 'Empuja en línea estable hasta bloqueo controlado.' },
      ];
    case 'vertical_push':
      return [
        { id: 'start', label: 'Inicio (posición de rack)', shortLabel: 'Inicio', t: 0, cue: 'Core compacto y costillas contenidas.' },
        { id: 'eccentric', label: 'Concéntrica (subida)', shortLabel: 'Subida', t: 0.28, cue: 'Empuja sin hiperextender la zona lumbar.' },
        { id: 'peak', label: 'Máxima tensión (bloqueo alto)', shortLabel: 'Máx. tensión', t: 0.5, cue: 'Alinea brazos sobre hombros y cadera.' },
        { id: 'concentric', label: 'Excéntrica (bajada controlada)', shortLabel: 'Excéntrica', t: 0.8, cue: 'Desciende controlando la trayectoria.' },
      ];
    case 'horizontal_pull':
    case 'vertical_pull':
      return [
        { id: 'start', label: 'Inicio (extensión completa)', shortLabel: 'Inicio', t: 0, cue: 'Estira dorsal manteniendo columna neutra.' },
        { id: 'eccentric', label: 'Concéntrica (tracción)', shortLabel: 'Tracción', t: 0.28, cue: 'Inicia retrayendo o deprimiendo escápulas.' },
        { id: 'peak', label: 'Máxima tensión (contracción dorsal)', shortLabel: 'Máx. tensión', t: 0.5, cue: 'Codos atrás/abajo sin encoger trapecio.' },
        { id: 'concentric', label: 'Excéntrica (retorno controlado)', shortLabel: 'Excéntrica', t: 0.8, cue: 'Controla la vuelta sin balancear el tronco.' },
      ];
    case 'knee_dominant':
      return [
        { id: 'start', label: 'Inicio (extensión)', shortLabel: 'Inicio', t: 0, cue: 'Pie en trípode y tronco presurizado.' },
        { id: 'eccentric', label: 'Excéntrica (flexión)', shortLabel: 'Excéntrica', t: 0.28, cue: 'Rodillas alineadas con punteras.' },
        { id: 'peak', label: 'Máxima tensión (profundidad)', shortLabel: 'Máx. tensión', t: 0.5, cue: 'Controla el fondo manteniendo columna neutra.' },
        { id: 'concentric', label: 'Concéntrica (empuje)', shortLabel: 'Concéntrica', t: 0.8, cue: 'Empuja el suelo/carro extendiendo rodilla y cadera.' },
      ];
    case 'hip_dominant':
      return [
        { id: 'start', label: 'Inicio (columna neutra)', shortLabel: 'Inicio', t: 0, cue: 'Activa dorsal y abdomen antes de mover.' },
        { id: 'eccentric', label: 'Excéntrica (bisagra)', shortLabel: 'Excéntrica', t: 0.28, cue: 'Lleva cadera atrás manteniendo carga pegada.' },
        { id: 'peak', label: 'Máxima tensión (estiramiento/bloqueo)', shortLabel: 'Máx. tensión', t: 0.5, cue: 'Tensión firme en isquios y glúteos.' },
        { id: 'concentric', label: 'Concéntrica (extensión de cadera)', shortLabel: 'Concéntrica', t: 0.8, cue: 'Extiende cadera sin hiperextender lumbar.' },
      ];
    default:
      return [
        { id: 'start', label: 'Inicio', shortLabel: 'Inicio', t: 0, cue: 'Estabiliza postura base antes de iniciar.' },
        { id: 'eccentric', label: 'Fase de transición', shortLabel: 'Excéntrica', t: 0.28, cue: 'Controla el recorrido sin inercia.' },
        { id: 'peak', label: 'Máxima tensión', shortLabel: 'Máx. tensión', t: 0.5, cue: bio.summaryLine },
        { id: 'concentric', label: 'Retorno / Empuje', shortLabel: 'Concéntrica', t: 0.8, cue: 'Completa el rango manteniendo técnica limpia.' },
      ];
  }
}

function resolveSafetyCues(
  bio: InterpretedBiomechanics,
  equipment: EquipmentGeometrySpec,
  input: WrittenTechniqueInput
): string[] {
  const cues: string[] = [];
  if (input.technicalCues?.length) {
    cues.push(...input.technicalCues.slice(0, 2));
  }
  if (equipment.benchAngleDeg !== null && equipment.benchAngleDeg !== 0) {
    cues.push(`Respeta el ángulo real del respaldo (${equipment.benchAngleDeg}°) y mantén escápulas apoyadas.`);
  }
  if (bio.requiresStraightArms) {
    cues.push('Mantén codos bloqueados en todo el recorrido.');
  }
  if (bio.requiresLumbarFloorContact) {
    cues.push('Zona lumbar en contacto constante con el suelo.');
  }
  if (cues.length === 0) {
    cues.push('Controla el tempo excéntrico y mantén la columna neutra.');
  }
  return Array.from(new Set(cues)).slice(0, 3);
}

/**
 * Resolves the complete Layer 1 Biomechanical Brain specification for any catalog or custom exercise.
 * Never assigns an incompatible motor pattern by default: if written technique lacks sufficient
 * biomechanical cues, returns `validationStatus: 'pending_technical_validation'`.
 */
export function resolveBiomechanicalBrainSpec(
  input: WrittenTechniqueInput,
  preInterpreted?: InterpretedBiomechanics
): BiomechanicalExerciseSpec {
  const bio = preInterpreted ?? interpretWrittenTechnique(input);
  const isUnverified = bio.confidence < 0.45 || bio.synthesizedArchetype === 'unknown';
  const family = resolveFamily(bio);
  const equipment = resolveEquipmentGeometry(bio, input);
  const trajectory = resolveTrajectory(bio, equipment);
  const torsoInclinationDeg = resolveTorsoInclinationDeg(bio);
  const activeJoints = resolveActiveJoints(bio, family);
  const phases = resolvePhases(bio, family);
  const safetyCues = resolveSafetyCues(bio, equipment, input);

  const spec: BiomechanicalExerciseSpec = {
    exerciseId: input.exerciseId,
    exerciseName: input.exerciseName,
    canonicalKey: bio.canonicalKey,
    archetype: isUnverified ? 'pending_validation' : bio.synthesizedArchetype,
    family,
    validationStatus: isUnverified ? 'pending_technical_validation' : 'validated',
    validationNotice: isUnverified
      ? 'Pendiente de validación técnica: añade detalles de postura, equipamiento y recorrido para activar la demostración biomecánica.'
      : undefined,
    posture: bio.posture,
    torsoInclinationDeg,
    equipment,
    trajectory,
    activeJoints,
    phases,
    safetyCues,
    isIsometric: bio.modality === 'isometric',
    isUnilateral: bio.isUnilateral,
    cameraView: bio.cameraView === 'front' ? 'front' : 'side',
    interpreted: bio,
  };

  spec.openReference = crossValidateBrainWithOpenReference(spec);
  return spec;
}
