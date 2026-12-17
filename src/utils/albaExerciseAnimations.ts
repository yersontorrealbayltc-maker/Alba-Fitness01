import { findExerciseCatalogEntry, type MovementDiagramType } from '../data/exerciseCatalog.js';
import { normalizeExerciseKey } from './fitnessUtils.js';
import {
  BASE_STANDING_POSE,
  interpolateJointPose,
  type CameraAnglePreset,
  type JointPoseTargets,
} from './albaMascotPoses.js';
import {
  interpretWrittenTechnique,
  type InterpretedBiomechanics,
  type WrittenTechniqueInput,
} from './biomechanicalTechniqueInterpreter.js';
import { synthesize3DAnimationFromBiomechanics } from './unifiedKinematicSynthesizer.js';
import {
  resolveBiomechanicalBrainSpec,
  type BiomechanicalExerciseSpec,
} from './biomechanicalBrain.js';
import {
  evaluateUnifiedKinematicState,
  type UnifiedEquipmentState3D,
  type UnifiedKinematicState,
} from './kinematicCore.js';

export interface VerifiedExerciseKeyframePose extends JointPoseTargets {
  phaseLabel: string;
}

export interface VerifiedExerciseAnimationSpec {
  id: string;
  label: string;
  defaultCameraAngle: CameraAnglePreset;
  recommendedSpeed: number;
  cycleDurationSec: number;
  clipAliases: string[];
  evaluatePose: (progress01: number) => VerifiedExerciseKeyframePose;
  brainSpec?: BiomechanicalExerciseSpec;
  evaluateEquipment?: (progress01: number) => UnifiedEquipmentState3D;
  /** Shared Layer 2 descriptor evaluated at identical phase t ∈ [0, 1] as 2D SVG */
  evaluateState?: (progress01: number) => UnifiedKinematicState;
}

export type ExerciseDemoResolution =
  | {
      verified: true;
      spec: VerifiedExerciseAnimationSpec;
      biomechanics?: InterpretedBiomechanics;
      brainSpec?: BiomechanicalExerciseSpec;
      engineMode?: 'catalog-verified' | 'interpreted-kinematic';
    }
  | {
      verified: false;
      reason: string;
      biomechanics?: InterpretedBiomechanics;
      brainSpec?: BiomechanicalExerciseSpec;
    };

function smoothPulse01(t01: number): number {
  const t = ((t01 % 1) + 1) % 1;
  // 0 -> 1 (at 0.45..0.55 pause) -> 0
  if (t < 0.44) {
    const u = t / 0.44;
    return 0.5 - 0.5 * Math.cos(u * Math.PI);
  }
  if (t <= 0.56) {
    return 1;
  }
  const u = (t - 0.56) / 0.44;
  return 0.5 + 0.5 * Math.cos(u * Math.PI);
}

function defaultPhaseLabel(t01: number, eccentricFirst = true): string {
  const t = ((t01 % 1) + 1) % 1;
  if (t < 0.08) return 'Preparación';
  if (t < 0.44) return eccentricFirst ? 'Fase excéntrica' : 'Fase concéntrica';
  if (t <= 0.58) return 'Máxima tensión / Pausa';
  if (t < 0.94) return eccentricFirst ? 'Fase concéntrica' : 'Retorno excéntrico';
  return 'Control final';
}

const VERIFIED_SPECS: Record<string, VerifiedExerciseAnimationSpec> = {
  squat: {
    id: 'demo_squat',
    label: 'Sentadilla biomecánica',
    defaultCameraAngle: 'three_quarter',
    recommendedSpeed: 1,
    cycleDurationSec: 3.4,
    clipAliases: ['squat', 'sentadilla'],
    evaluatePose: (t01) => {
      const p = smoothPulse01(t01);
      const top: JointPoseTargets = {
        ...BASE_STANDING_POSE,
        leftHipZ: 0.08,
        rightHipZ: -0.08,
        leftShoulderX: -0.45,
        rightShoulderX: -0.45,
        leftElbowX: -0.9,
        rightElbowX: -0.9,
        expression: 'focused',
      };
      const bottom: JointPoseTargets = {
        ...BASE_STANDING_POSE,
        rootY: -0.29,
        torsoPitch: 0.36,
        headPitch: -0.26,
        leftShoulderX: -1.35,
        rightShoulderX: -1.35,
        leftShoulderZ: 0.08,
        rightShoulderZ: -0.08,
        leftElbowX: -0.22,
        rightElbowX: -0.22,
        leftHipX: -1.38,
        rightHipX: -1.38,
        leftHipZ: 0.14,
        rightHipZ: -0.14,
        leftKneeX: 1.52,
        rightKneeX: 1.52,
        expression: 'focused',
      };
      return {
        ...interpolateJointPose(top, bottom, p),
        phaseLabel: defaultPhaseLabel(t01, true),
      };
    },
  },

  lunge: {
    id: 'demo_lunge',
    label: 'Zancada controlada',
    defaultCameraAngle: 'side',
    recommendedSpeed: 1,
    cycleDurationSec: 3.2,
    clipAliases: ['lunge', 'zancada'],
    evaluatePose: (t01) => {
      const p = smoothPulse01(t01);
      const splitStart: JointPoseTargets = {
        ...BASE_STANDING_POSE,
        leftHipX: -0.35,
        leftKneeX: 0.28,
        rightHipX: 0.35,
        rightKneeX: 0.25,
        leftElbowX: -0.45,
        rightElbowX: -0.45,
        expression: 'focused',
      };
      const bottom: JointPoseTargets = {
        ...BASE_STANDING_POSE,
        rootY: -0.22,
        torsoPitch: 0.12,
        headPitch: -0.08,
        leftHipX: -1.25,
        leftKneeX: 1.32,
        rightHipX: 0.55,
        rightKneeX: 1.28,
        leftShoulderX: 0.05,
        rightShoulderX: 0.05,
        leftElbowX: -0.5,
        rightElbowX: -0.5,
        expression: 'focused',
      };
      return {
        ...interpolateJointPose(splitStart, bottom, p),
        phaseLabel: defaultPhaseLabel(t01, true),
      };
    },
  },

  pushup: {
    id: 'demo_pushup',
    label: 'Flexión estricta en bloque',
    defaultCameraAngle: 'side',
    recommendedSpeed: 1,
    cycleDurationSec: 3.1,
    clipAliases: ['pushup', 'push_up', 'flexion'],
    evaluatePose: (t01) => {
      const p = smoothPulse01(t01);
      const top: JointPoseTargets = {
        ...BASE_STANDING_POSE,
        rootY: -0.56,
        torsoPitch: 1.38,
        headPitch: -0.48,
        leftShoulderX: -1.42,
        rightShoulderX: -1.42,
        leftShoulderZ: 0.16,
        rightShoulderZ: -0.16,
        leftElbowX: -0.08,
        rightElbowX: -0.08,
        leftHipX: 0.05,
        rightHipX: 0.05,
        leftKneeX: 0.04,
        rightKneeX: 0.04,
        expression: 'focused',
      };
      const bottom: JointPoseTargets = {
        ...top,
        rootY: -0.66,
        torsoPitch: 1.48,
        leftShoulderX: -0.65,
        rightShoulderX: -0.65,
        leftShoulderZ: 0.38,
        rightShoulderZ: -0.38,
        leftElbowX: -1.52,
        rightElbowX: -1.52,
        expression: 'focused',
      };
      return {
        ...interpolateJointPose(top, bottom, p),
        phaseLabel: defaultPhaseLabel(t01, true),
      };
    },
  },

  pullup_bar: {
    id: 'demo_pullup',
    label: 'Tracción vertical en barra',
    defaultCameraAngle: 'three_quarter',
    recommendedSpeed: 1,
    cycleDurationSec: 3.2,
    clipAliases: ['pullup', 'pull_up', 'dominada'],
    evaluatePose: (t01) => {
      const p = smoothPulse01(t01);
      const deadHang: JointPoseTargets = {
        ...BASE_STANDING_POSE,
        rootY: 0.14,
        torsoPitch: -0.04,
        headPitch: -0.14,
        leftShoulderX: -2.95,
        rightShoulderX: -2.95,
        leftShoulderZ: 0.22,
        rightShoulderZ: -0.22,
        leftElbowX: -0.08,
        rightElbowX: -0.08,
        leftHipX: -0.12,
        rightHipX: -0.12,
        leftKneeX: 0.18,
        rightKneeX: 0.18,
        expression: 'focused',
      };
      const topPull: JointPoseTargets = {
        ...deadHang,
        rootY: 0.36,
        torsoPitch: -0.16,
        headPitch: 0.02,
        leftShoulderX: -1.32,
        rightShoulderX: -1.32,
        leftShoulderZ: 0.32,
        rightShoulderZ: -0.32,
        leftElbowX: -1.92,
        rightElbowX: -1.92,
        leftHipX: -0.18,
        rightHipX: -0.18,
        expression: 'focused',
      };
      return {
        ...interpolateJointPose(deadHang, topPull, p),
        phaseLabel: defaultPhaseLabel(t01, false),
      };
    },
  },

  pulldown_machine: {
    id: 'demo_pulldown',
    label: 'Jalón vertical en polea (Sentado)',
    defaultCameraAngle: 'three_quarter',
    recommendedSpeed: 1,
    cycleDurationSec: 3.1,
    clipAliases: ['pulldown', 'lat_pulldown', 'jalon'],
    evaluatePose: (t01) => {
      const p = smoothPulse01(t01);
      const reachTop: JointPoseTargets = {
        ...BASE_STANDING_POSE,
        rootY: -0.24,
        torsoPitch: -0.1,
        leftHipX: -1.45,
        rightHipX: -1.45,
        leftKneeX: 1.48,
        rightKneeX: 1.48,
        leftShoulderX: -2.9,
        rightShoulderX: -2.9,
        leftShoulderZ: 0.24,
        rightShoulderZ: -0.24,
        leftElbowX: -0.1,
        rightElbowX: -0.1,
        expression: 'focused',
      };
      const chestPull: JointPoseTargets = {
        ...reachTop,
        torsoPitch: -0.18,
        leftShoulderX: -1.15,
        rightShoulderX: -1.15,
        leftShoulderZ: 0.34,
        rightShoulderZ: -0.34,
        leftElbowX: -1.85,
        rightElbowX: -1.85,
        expression: 'focused',
      };
      return {
        ...interpolateJointPose(reachTop, chestPull, p),
        phaseLabel: defaultPhaseLabel(t01, false),
      };
    },
  },

  leg_curl: {
    id: 'demo_leg_curl',
    label: 'Flexión de rodilla (Curl femoral)',
    defaultCameraAngle: 'side',
    recommendedSpeed: 1,
    cycleDurationSec: 3.0,
    clipAliases: ['leg_curl', 'curl_femoral'],
    evaluatePose: (t01) => {
      const p = smoothPulse01(t01);
      const extended: JointPoseTargets = {
        ...BASE_STANDING_POSE,
        rootY: -0.52,
        torsoPitch: 1.45,
        headPitch: -0.32,
        leftShoulderX: -1.15,
        rightShoulderX: -1.15,
        leftElbowX: -1.05,
        rightElbowX: -1.05,
        leftHipX: 0.04,
        rightHipX: 0.04,
        leftKneeX: 0.14,
        rightKneeX: 0.14,
        expression: 'focused',
      };
      const flexed: JointPoseTargets = {
        ...extended,
        leftKneeX: 1.98,
        rightKneeX: 1.98,
        expression: 'focused',
      };
      return {
        ...interpolateJointPose(extended, flexed, p),
        phaseLabel: defaultPhaseLabel(t01, false),
      };
    },
  },

  dip_bars: {
    id: 'demo_dips',
    label: 'Fondos en paralelas',
    defaultCameraAngle: 'three_quarter',
    recommendedSpeed: 1,
    cycleDurationSec: 3.0,
    clipAliases: ['dip', 'fondo'],
    evaluatePose: (t01) => {
      const p = smoothPulse01(t01);
      const supportTop: JointPoseTargets = {
        ...BASE_STANDING_POSE,
        rootY: 0.18,
        torsoPitch: 0.12,
        leftShoulderX: 0.08,
        rightShoulderX: 0.08,
        leftShoulderZ: 0.12,
        rightShoulderZ: -0.12,
        leftElbowX: -0.06,
        rightElbowX: -0.06,
        leftKneeX: 0.45,
        rightKneeX: 0.45,
        expression: 'focused',
      };
      const dipBottom: JointPoseTargets = {
        ...supportTop,
        rootY: 0.02,
        torsoPitch: 0.34,
        headPitch: -0.16,
        leftShoulderX: 0.72,
        rightShoulderX: 0.72,
        leftShoulderZ: 0.18,
        rightShoulderZ: -0.18,
        leftElbowX: -1.55,
        rightElbowX: -1.55,
        expression: 'focused',
      };
      return {
        ...interpolateJointPose(supportTop, dipBottom, p),
        phaseLabel: defaultPhaseLabel(t01, true),
      };
    },
  },

  deadlift_hinge: {
    id: 'demo_hinge',
    label: 'Bisagra de cadera (RDL)',
    defaultCameraAngle: 'side',
    recommendedSpeed: 1,
    cycleDurationSec: 3.4,
    clipAliases: ['deadlift', 'rdl', 'peso_muerto', 'hinge'],
    evaluatePose: (t01) => {
      const p = smoothPulse01(t01);
      const top: JointPoseTargets = {
        ...BASE_STANDING_POSE,
        leftShoulderX: 0.12,
        rightShoulderX: 0.12,
        leftElbowX: -0.08,
        rightElbowX: -0.08,
        leftKneeX: 0.12,
        rightKneeX: 0.12,
        expression: 'focused',
      };
      const bottom: JointPoseTargets = {
        ...top,
        rootY: -0.12,
        torsoPitch: 1.05,
        headPitch: -0.45,
        leftHipX: -1.12,
        rightHipX: -1.12,
        leftKneeX: 0.24,
        rightKneeX: 0.24,
        leftShoulderX: -0.95,
        rightShoulderX: -0.95,
        leftElbowX: -0.05,
        rightElbowX: -0.05,
        expression: 'focused',
      };
      return {
        ...interpolateJointPose(top, bottom, p),
        phaseLabel: defaultPhaseLabel(t01, true),
      };
    },
  },

  row_pull: {
    id: 'demo_row',
    label: 'Remo horizontal con torso fijo',
    defaultCameraAngle: 'side',
    recommendedSpeed: 1,
    cycleDurationSec: 3.0,
    clipAliases: ['row', 'remo'],
    evaluatePose: (t01) => {
      const p = smoothPulse01(t01);
      const hang: JointPoseTargets = {
        ...BASE_STANDING_POSE,
        rootY: -0.08,
        torsoPitch: 0.72,
        headPitch: -0.35,
        leftHipX: -0.82,
        rightHipX: -0.82,
        leftKneeX: 0.34,
        rightKneeX: 0.34,
        leftShoulderX: -0.78,
        rightShoulderX: -0.78,
        leftElbowX: -0.12,
        rightElbowX: -0.12,
        expression: 'focused',
      };
      const pulled: JointPoseTargets = {
        ...hang,
        leftShoulderX: 0.38,
        rightShoulderX: 0.38,
        leftElbowX: -1.62,
        rightElbowX: -1.62,
        expression: 'focused',
      };
      return {
        ...interpolateJointPose(hang, pulled, p),
        phaseLabel: defaultPhaseLabel(t01, false),
      };
    },
  },

  overhead_press: {
    id: 'demo_ohp',
    label: 'Empuje vertical (Press militar)',
    defaultCameraAngle: 'three_quarter',
    recommendedSpeed: 1,
    cycleDurationSec: 3.0,
    clipAliases: ['overhead_press', 'press_militar', 'ohp'],
    evaluatePose: (t01) => {
      const p = smoothPulse01(t01);
      const rack: JointPoseTargets = {
        ...BASE_STANDING_POSE,
        leftShoulderX: -0.95,
        rightShoulderX: -0.95,
        leftShoulderZ: 0.22,
        rightShoulderZ: -0.22,
        leftElbowX: -1.85,
        rightElbowX: -1.85,
        expression: 'focused',
      };
      const lockout: JointPoseTargets = {
        ...BASE_STANDING_POSE,
        leftShoulderX: -2.95,
        rightShoulderX: -2.95,
        leftShoulderZ: 0.12,
        rightShoulderZ: -0.12,
        leftElbowX: -0.08,
        rightElbowX: -0.08,
        expression: 'focused',
      };
      return {
        ...interpolateJointPose(rack, lockout, p),
        phaseLabel: defaultPhaseLabel(t01, false),
      };
    },
  },

  bench_press: {
    id: 'demo_bench',
    label: 'Empuje horizontal (Press)',
    defaultCameraAngle: 'three_quarter',
    recommendedSpeed: 1,
    cycleDurationSec: 3.1,
    clipAliases: ['bench', 'press_banca'],
    evaluatePose: (t01) => {
      const p = smoothPulse01(t01);
      const extended: JointPoseTargets = {
        ...BASE_STANDING_POSE,
        torsoPitch: -0.04,
        leftShoulderX: -1.52,
        rightShoulderX: -1.52,
        leftShoulderZ: 0.22,
        rightShoulderZ: -0.22,
        leftElbowX: -0.12,
        rightElbowX: -0.12,
        expression: 'focused',
      };
      const chestLevel: JointPoseTargets = {
        ...extended,
        leftShoulderX: -0.58,
        rightShoulderX: -0.58,
        leftShoulderZ: 0.56,
        rightShoulderZ: -0.56,
        leftElbowX: -1.58,
        rightElbowX: -1.58,
        expression: 'focused',
      };
      return {
        ...interpolateJointPose(extended, chestLevel, p),
        phaseLabel: defaultPhaseLabel(t01, true),
      };
    },
  },

  lateral_raise: {
    id: 'demo_lateral_raise',
    label: 'Elevación en plano escapular',
    defaultCameraAngle: 'front',
    recommendedSpeed: 1,
    cycleDurationSec: 2.9,
    clipAliases: ['lateral_raise', 'elevacion_lateral'],
    evaluatePose: (t01) => {
      const p = smoothPulse01(t01);
      const down: JointPoseTargets = {
        ...BASE_STANDING_POSE,
        leftShoulderX: -0.12,
        rightShoulderX: -0.12,
        leftShoulderZ: 0.16,
        rightShoulderZ: -0.16,
        leftElbowX: -0.28,
        rightElbowX: -0.28,
        expression: 'focused',
      };
      const up: JointPoseTargets = {
        ...down,
        leftShoulderX: -0.35,
        rightShoulderX: -0.35,
        leftShoulderZ: 1.48,
        rightShoulderZ: -1.48,
        leftElbowX: -0.32,
        rightElbowX: -0.32,
        expression: 'focused',
      };
      return {
        ...interpolateJointPose(down, up, p),
        phaseLabel: defaultPhaseLabel(t01, false),
      };
    },
  },

  bicep_curl: {
    id: 'demo_curl',
    label: 'Flexión estricta de codo',
    defaultCameraAngle: 'three_quarter',
    recommendedSpeed: 1,
    cycleDurationSec: 2.8,
    clipAliases: ['curl', 'bicep_curl'],
    evaluatePose: (t01) => {
      const p = smoothPulse01(t01);
      const down: JointPoseTargets = {
        ...BASE_STANDING_POSE,
        leftShoulderX: 0.04,
        rightShoulderX: 0.04,
        leftShoulderZ: 0.1,
        rightShoulderZ: -0.1,
        leftElbowX: -0.12,
        rightElbowX: -0.12,
        expression: 'focused',
      };
      const peak: JointPoseTargets = {
        ...down,
        leftShoulderX: -0.06,
        rightShoulderX: -0.06,
        leftElbowX: -2.08,
        rightElbowX: -2.08,
        expression: 'focused',
      };
      return {
        ...interpolateJointPose(down, peak, p),
        phaseLabel: defaultPhaseLabel(t01, false),
      };
    },
  },

  triceps_pushdown: {
    id: 'demo_triceps',
    label: 'Extensión de tríceps con codos fijos',
    defaultCameraAngle: 'side',
    recommendedSpeed: 1,
    cycleDurationSec: 2.8,
    clipAliases: ['triceps', 'pushdown'],
    evaluatePose: (t01) => {
      const p = smoothPulse01(t01);
      const top: JointPoseTargets = {
        ...BASE_STANDING_POSE,
        torsoPitch: 0.14,
        leftShoulderX: 0.08,
        rightShoulderX: 0.08,
        leftElbowX: -1.78,
        rightElbowX: -1.78,
        expression: 'focused',
      };
      const lockout: JointPoseTargets = {
        ...top,
        leftElbowX: -0.08,
        rightElbowX: -0.08,
        expression: 'focused',
      };
      return {
        ...interpolateJointPose(top, lockout, p),
        phaseLabel: defaultPhaseLabel(t01, false),
      };
    },
  },

  kettlebell_swing: {
    id: 'demo_swing',
    label: 'Impulso balístico de cadera',
    defaultCameraAngle: 'side',
    recommendedSpeed: 1,
    cycleDurationSec: 2.2,
    clipAliases: ['swing', 'kettlebell'],
    evaluatePose: (t01) => {
      const p = smoothPulse01(t01);
      const hingeBack: JointPoseTargets = {
        ...BASE_STANDING_POSE,
        rootY: -0.12,
        torsoPitch: 0.92,
        headPitch: -0.35,
        leftHipX: -0.96,
        rightHipX: -0.96,
        leftKneeX: 0.36,
        rightKneeX: 0.36,
        leftShoulderX: -0.15,
        rightShoulderX: -0.15,
        leftElbowX: -0.08,
        rightElbowX: -0.08,
        expression: 'focused',
      };
      const lockoutUp: JointPoseTargets = {
        ...BASE_STANDING_POSE,
        rootY: 0.02,
        torsoPitch: -0.04,
        leftShoulderX: -1.45,
        rightShoulderX: -1.45,
        leftElbowX: -0.08,
        rightElbowX: -0.08,
        expression: 'focused',
      };
      return {
        ...interpolateJointPose(hingeBack, lockoutUp, p),
        phaseLabel: defaultPhaseLabel(t01, false),
      };
    },
  },

  plank_core: {
    id: 'demo_plank',
    label: 'Estabilidad isométrica de Core',
    defaultCameraAngle: 'side',
    recommendedSpeed: 1,
    cycleDurationSec: 3.6,
    clipAliases: ['plank', 'plancha', 'hollow'],
    evaluatePose: (t01) => {
      const breath = Math.sin(t01 * Math.PI * 2) * 0.015;
      return {
        ...BASE_STANDING_POSE,
        rootY: -0.58 + breath,
        torsoPitch: 1.46,
        headPitch: -0.52,
        leftShoulderX: -1.45,
        rightShoulderX: -1.45,
        leftShoulderZ: 0.08,
        rightShoulderZ: -0.08,
        leftElbowX: -1.48,
        rightElbowX: -1.48,
        leftHipX: 0.04,
        rightHipX: 0.04,
        leftKneeX: 0.02,
        rightKneeX: 0.02,
        expression: 'focused',
        phaseLabel: 'Isometría continua · Costillas cerradas',
      };
    },
  },

  l_sit: {
    id: 'demo_lsit',
    label: 'Isometría L-Sit / Compresión',
    defaultCameraAngle: 'three_quarter',
    recommendedSpeed: 1,
    cycleDurationSec: 3.6,
    clipAliases: ['l_sit', 'lsit', 'v_sit'],
    evaluatePose: (t01) => {
      const pulse = Math.sin(t01 * Math.PI * 2) * 0.015;
      return {
        ...BASE_STANDING_POSE,
        rootY: -0.34 + pulse,
        torsoPitch: 0.04,
        leftShoulderX: 0.12,
        rightShoulderX: 0.12,
        leftShoulderZ: 0.18,
        rightShoulderZ: -0.18,
        leftElbowX: -0.06,
        rightElbowX: -0.06,
        leftHipX: -1.56,
        rightHipX: -1.56,
        leftKneeX: 0.04,
        rightKneeX: 0.04,
        expression: 'focused',
        phaseLabel: 'Isometría L-Sit · Depresión escapular',
      };
    },
  },

  handstand: {
    id: 'demo_handstand',
    label: 'Alineación vertical en Pino / Handstand',
    defaultCameraAngle: 'side',
    recommendedSpeed: 1,
    cycleDurationSec: 3.8,
    clipAliases: ['handstand', 'pino', 'hspu'],
    evaluatePose: (t01) => {
      const sway = Math.sin(t01 * Math.PI * 2) * 0.025;
      return {
        ...BASE_STANDING_POSE,
        rootY: 0.68,
        torsoPitch: Math.PI + sway,
        headPitch: -0.32,
        leftShoulderX: -3.05,
        rightShoulderX: -3.05,
        leftShoulderZ: 0.1,
        rightShoulderZ: -0.1,
        leftElbowX: -0.05,
        rightElbowX: -0.05,
        leftHipX: 0.02,
        rightHipX: 0.02,
        leftKneeX: 0.02,
        rightKneeX: 0.02,
        expression: 'focused',
        phaseLabel: 'Isometría vertical · Empuje de hombros',
      };
    },
  },

  planche: {
    id: 'demo_planche',
    label: 'Protracción e inclinación Planche',
    defaultCameraAngle: 'side',
    recommendedSpeed: 1,
    cycleDurationSec: 3.6,
    clipAliases: ['planche', 'tuck_planche', 'planche_lean'],
    evaluatePose: (t01) => {
      const pulse = smoothPulse01(t01);
      const hold: JointPoseTargets = {
        ...BASE_STANDING_POSE,
        rootY: -0.44 + pulse * 0.04,
        torsoPitch: 1.38 + pulse * 0.08,
        headPitch: -0.45,
        leftShoulderX: -1.12 - pulse * 0.16,
        rightShoulderX: -1.12 - pulse * 0.16,
        leftElbowX: -0.05,
        rightElbowX: -0.05,
        leftHipX: -1.18,
        rightHipX: -1.18,
        leftKneeX: 1.55,
        rightKneeX: 1.55,
        expression: 'focused',
      };
      return {
        ...hold,
        phaseLabel: 'Isometría Planche · Protracción y bloqueo de codos',
      };
    },
  },

  front_lever: {
    id: 'demo_front_lever',
    label: 'Suspensión horizontal Front Lever',
    defaultCameraAngle: 'side',
    recommendedSpeed: 1,
    cycleDurationSec: 3.6,
    clipAliases: ['front_lever', 'lever'],
    evaluatePose: (t01) => {
      const pulse = Math.sin(t01 * Math.PI * 2) * 0.02;
      return {
        ...BASE_STANDING_POSE,
        rootY: 0.32 + pulse,
        torsoPitch: -1.48,
        headPitch: 0.2,
        leftShoulderX: -1.55,
        rightShoulderX: -1.55,
        leftElbowX: -0.06,
        rightElbowX: -0.06,
        leftHipX: -0.82,
        rightHipX: -0.82,
        leftKneeX: 1.45,
        rightKneeX: 1.45,
        expression: 'focused',
        phaseLabel: 'Isometría Front Lever · Depresión escapular',
      };
    },
  },

  pike_pushup: {
    id: 'demo_pike_pushup',
    label: 'Empuje vertical en pica (Pike Push-Up)',
    defaultCameraAngle: 'side',
    recommendedSpeed: 1,
    cycleDurationSec: 3.1,
    clipAliases: ['pike_pushup', 'pike'],
    evaluatePose: (t01) => {
      const p = smoothPulse01(t01);
      const pikeTop: JointPoseTargets = {
        ...BASE_STANDING_POSE,
        rootY: -0.26,
        torsoPitch: 2.38,
        headPitch: -0.35,
        leftShoulderX: -2.85,
        rightShoulderX: -2.85,
        leftShoulderZ: 0.14,
        rightShoulderZ: -0.14,
        leftElbowX: -0.06,
        rightElbowX: -0.06,
        leftHipX: -1.52,
        rightHipX: -1.52,
        leftKneeX: 0.1,
        rightKneeX: 0.1,
        expression: 'focused',
      };
      const pikeBottom: JointPoseTargets = {
        ...pikeTop,
        rootY: -0.44,
        torsoPitch: 2.48,
        leftShoulderX: -1.78,
        rightShoulderX: -1.78,
        leftElbowX: -1.62,
        rightElbowX: -1.62,
        expression: 'focused',
      };
      return {
        ...interpolateJointPose(pikeTop, pikeBottom, p),
        phaseLabel: defaultPhaseLabel(t01, true),
      };
    },
  },

  hollow_hold: {
    id: 'demo_hollow_hold',
    label: 'Posición hueca gimnástica (Hollow Body)',
    defaultCameraAngle: 'side',
    recommendedSpeed: 1,
    cycleDurationSec: 3.6,
    clipAliases: ['hollow_hold', 'hollow_body'],
    evaluatePose: (t01) => {
      const breath = Math.sin(t01 * Math.PI * 2) * 0.015;
      return {
        ...BASE_STANDING_POSE,
        rootY: -0.66 + breath,
        torsoPitch: -1.32,
        headPitch: 0.25,
        leftShoulderX: -2.85,
        rightShoulderX: -2.85,
        leftElbowX: -0.05,
        rightElbowX: -0.05,
        leftHipX: -0.42,
        rightHipX: -0.42,
        leftKneeX: 0.04,
        rightKneeX: 0.04,
        expression: 'focused',
        phaseLabel: 'Isometría Hollow · Lumbar pegada al suelo',
      };
    },
  },

  muscle_up: {
    id: 'demo_muscle_up',
    label: 'Transición Muscle Up sobre barra',
    defaultCameraAngle: 'side',
    recommendedSpeed: 1,
    cycleDurationSec: 3.2,
    clipAliases: ['muscle_up', 'muscleup'],
    evaluatePose: (t01) => {
      const p = smoothPulse01(t01);
      const hang: JointPoseTargets = {
        ...BASE_STANDING_POSE,
        rootY: 0.04,
        torsoPitch: -0.08,
        leftShoulderX: -2.92,
        rightShoulderX: -2.92,
        leftElbowX: -0.08,
        rightElbowX: -0.08,
        leftHipX: -0.15,
        rightHipX: -0.15,
        expression: 'focused',
      };
      const lockoutTop: JointPoseTargets = {
        ...BASE_STANDING_POSE,
        rootY: 0.48,
        torsoPitch: 0.14,
        leftShoulderX: 0.1,
        rightShoulderX: 0.1,
        leftShoulderZ: 0.14,
        rightShoulderZ: -0.14,
        leftElbowX: -0.06,
        rightElbowX: -0.06,
        leftHipX: 0.04,
        rightHipX: 0.04,
        expression: 'focused',
      };
      return {
        ...interpolateJointPose(hang, lockoutTop, p),
        phaseLabel:
          t01 < 0.25
            ? 'Tirón explosivo en C'
            : t01 < 0.58
            ? 'Transición de muñecas y bloqueo'
            : 'Control excéntrico al cuelgue',
      };
    },
  },

  back_lever: {
    id: 'demo_back_lever',
    label: 'Extensión invertida Back Lever / Skin the Cat',
    defaultCameraAngle: 'side',
    recommendedSpeed: 1,
    cycleDurationSec: 3.6,
    clipAliases: ['back_lever', 'skin_the_cat', 'german_hang'],
    evaluatePose: (t01) => {
      const sway = Math.sin(t01 * Math.PI * 2) * 0.025;
      return {
        ...BASE_STANDING_POSE,
        rootY: 0.28 + sway,
        torsoPitch: 1.54,
        headPitch: -0.18,
        leftShoulderX: 1.48,
        rightShoulderX: 1.48,
        leftElbowX: -0.04,
        rightElbowX: -0.04,
        leftHipX: -0.45,
        rightHipX: -0.45,
        leftKneeX: 0.85,
        rightKneeX: 0.85,
        expression: 'focused',
        phaseLabel: 'Extensión posterior controlada · Agarre prono',
      };
    },
  },

  ring_support: {
    id: 'demo_ring_support',
    label: 'Soporte estático en anillas (Brazos rectos)',
    defaultCameraAngle: 'three_quarter',
    recommendedSpeed: 1,
    cycleDurationSec: 3.4,
    clipAliases: ['ring_support', 'support_hold'],
    evaluatePose: (t01) => {
      const microBalance = Math.sin(t01 * Math.PI * 2) * 0.03;
      return {
        ...BASE_STANDING_POSE,
        rootY: 0.24,
        torsoPitch: 0.04,
        leftShoulderX: 0.05,
        rightShoulderX: 0.05,
        leftShoulderZ: 0.14 + microBalance,
        rightShoulderZ: -0.14 - microBalance,
        leftElbowX: -0.04,
        rightElbowX: -0.04,
        leftHipX: -0.06,
        rightHipX: -0.06,
        expression: 'focused',
        phaseLabel: 'Soporte firme · Codos bloqueados y hombros bajos',
      };
    },
  },

  cardio_erg: {
    id: 'demo_cardio_erg',
    label: 'Zancada cíclica / Acondicionamiento atlético',
    defaultCameraAngle: 'side',
    recommendedSpeed: 1,
    cycleDurationSec: 1.6,
    clipAliases: ['cardio_erg', 'sprint', 'run', 'erg'],
    evaluatePose: (t01) => {
      const stride = Math.sin(t01 * Math.PI * 2);
      const lift = Math.abs(stride);
      return {
        ...BASE_STANDING_POSE,
        rootY: -0.04 + lift * 0.05,
        torsoPitch: 0.16,
        leftShoulderX: stride * 0.72,
        rightShoulderX: -stride * 0.72,
        leftElbowX: -1.28,
        rightElbowX: -1.28,
        leftHipX: -stride * 0.68,
        rightHipX: stride * 0.68,
        leftKneeX: stride > 0 ? 0.32 : 0.95,
        rightKneeX: stride > 0 ? 0.95 : 0.32,
        expression: 'focused',
        phaseLabel: 'Braceo fluido · Pisada activa bajo cadera',
      };
    },
  },

  wrist_prep: {
    id: 'demo_wrist_prep',
    label: 'Preparación progresiva de muñecas en cuadrupedia',
    defaultCameraAngle: 'side',
    recommendedSpeed: 1,
    cycleDurationSec: 3.4,
    clipAliases: ['wrist_prep'],
    evaluatePose: (t01) => {
      const p = smoothPulse01(t01);
      const back: JointPoseTargets = {
        ...BASE_STANDING_POSE,
        rootY: -0.52,
        torsoPitch: 1.38,
        headPitch: -0.35,
        leftShoulderX: -1.22,
        rightShoulderX: -1.22,
        leftElbowX: -0.04,
        rightElbowX: -0.04,
        leftHipX: -1.55,
        rightHipX: -1.55,
        leftKneeX: 1.62,
        rightKneeX: 1.62,
        expression: 'focused',
      };
      const forward: JointPoseTargets = {
        ...back,
        torsoPitch: 1.44,
        leftShoulderX: -1.52,
        rightShoulderX: -1.52,
        leftHipX: -1.32,
        rightHipX: -1.32,
        expression: 'focused',
      };
      return {
        ...interpolateJointPose(back, forward, p),
        phaseLabel: p > 0.55 ? 'Inclinación controlada · Codos rectos' : 'Retorno descargado',
      };
    },
  },

  shoulder_flexion: {
    id: 'demo_shoulder_flexion',
    label: 'Flexión overhead torácica y de hombro',
    defaultCameraAngle: 'side',
    recommendedSpeed: 1,
    cycleDurationSec: 3.8,
    clipAliases: ['shoulder_flexion', 'wall_slides'],
    evaluatePose: (t01) => {
      const p = smoothPulse01(t01);
      const start: JointPoseTargets = {
        ...BASE_STANDING_POSE,
        torsoPitch: 0.04,
        leftShoulderX: -1.35,
        rightShoulderX: -1.35,
        leftElbowX: -1.45,
        rightElbowX: -1.45,
        expression: 'focused',
      };
      const overhead: JointPoseTargets = {
        ...BASE_STANDING_POSE,
        torsoPitch: 0.02,
        leftShoulderX: -2.98,
        rightShoulderX: -2.98,
        leftElbowX: -0.08,
        rightElbowX: -0.08,
        expression: 'focused',
      };
      return {
        ...interpolateJointPose(start, overhead, p),
        phaseLabel: p > 0.55 ? 'Extensión overhead · Costillas cerradas' : 'Retorno escapular',
      };
    },
  },

  splits_pancake: {
    id: 'demo_splits_pancake',
    label: 'Movilidad activa de cadera (Pancake / Splits)',
    defaultCameraAngle: 'three_quarter',
    recommendedSpeed: 1,
    cycleDurationSec: 4.0,
    clipAliases: ['splits_pancake', 'pancake'],
    evaluatePose: (t01) => {
      const p = smoothPulse01(t01);
      const tall: JointPoseTargets = {
        ...BASE_STANDING_POSE,
        rootY: -0.68,
        torsoPitch: 0.05,
        leftShoulderX: -0.55,
        rightShoulderX: -0.55,
        leftHipX: -1.48,
        rightHipX: -1.48,
        leftHipZ: 0.45,
        rightHipZ: -0.45,
        leftKneeX: 0.04,
        rightKneeX: 0.04,
        expression: 'calm',
      };
      const lean: JointPoseTargets = {
        ...tall,
        torsoPitch: 0.92,
        leftShoulderX: -1.55,
        rightShoulderX: -1.55,
        expression: 'focused',
      };
      return {
        ...interpolateJointPose(tall, lean, p),
        phaseLabel: p > 0.55 ? 'Plegado desde pelvis · Espalda larga' : 'Respiración y activación PNF',
      };
    },
  },

  pommel_support: {
    id: 'demo_pommel_support',
    label: 'Transferencia lateral en soporte sobre manos',
    defaultCameraAngle: 'front',
    recommendedSpeed: 1,
    cycleDurationSec: 3.0,
    clipAliases: ['pommel_support'],
    evaluatePose: (t01) => {
      const shift = Math.sin(t01 * Math.PI * 2);
      return {
        ...BASE_STANDING_POSE,
        rootY: -0.48,
        torsoPitch: 1.44,
        headPitch: -0.45,
        leftShoulderX: -1.45,
        rightShoulderX: -1.45,
        leftShoulderZ: 0.08 + Math.max(0, shift) * 0.25,
        rightShoulderZ: -0.08 + Math.min(0, shift) * 0.25,
        leftElbowX: -0.05,
        rightElbowX: -0.05,
        leftHipX: 0.04,
        rightHipX: 0.04,
        expression: 'focused',
        phaseLabel: 'Transferencia lateral · Codos bloqueados',
      };
    },
  },

  tap_swing: {
    id: 'demo_tap_swing',
    label: 'Oscilación Hollow-Arch (Tap Swings en barra)',
    defaultCameraAngle: 'side',
    recommendedSpeed: 1,
    cycleDurationSec: 2.8,
    clipAliases: ['tap_swing'],
    evaluatePose: (t01) => {
      const swing = Math.sin(t01 * Math.PI * 2);
      return {
        ...BASE_STANDING_POSE,
        rootY: 0.14 + Math.abs(swing) * 0.06,
        torsoPitch: swing * 0.42,
        leftShoulderX: -2.92 - swing * 0.22,
        rightShoulderX: -2.92 - swing * 0.22,
        leftElbowX: -0.05,
        rightElbowX: -0.05,
        leftHipX: swing > 0 ? -0.24 : 0.18,
        rightHipX: swing > 0 ? -0.24 : 0.18,
        expression: 'focused',
        phaseLabel: swing > 0 ? 'Tap frontal hacia Hollow' : 'Extensión controlada atrás (Arch)',
      };
    },
  },

  zanetti_lift: {
    id: 'demo_zanetti_lift',
    label: 'Elevación auxiliar tendinosa con brazos rectos (Zanetti)',
    defaultCameraAngle: 'side',
    recommendedSpeed: 1,
    cycleDurationSec: 3.4,
    clipAliases: ['zanetti_lift'],
    evaluatePose: (t01) => {
      const p = smoothPulse01(t01);
      const low: JointPoseTargets = {
        ...BASE_STANDING_POSE,
        rootY: -0.58,
        torsoPitch: -1.52,
        leftShoulderX: -0.15,
        rightShoulderX: -0.15,
        leftElbowX: -0.04,
        rightElbowX: -0.04,
        leftHipX: -0.18,
        rightHipX: -0.18,
        expression: 'focused',
      };
      const up: JointPoseTargets = {
        ...low,
        leftShoulderX: -1.62,
        rightShoulderX: -1.62,
      };
      return {
        ...interpolateJointPose(low, up, p),
        phaseLabel: defaultPhaseLabel(t01, false),
      };
    },
  },

  pallof_press: {
    id: 'demo_pallof_press',
    label: 'Empuje antirotación Pallof Press',
    defaultCameraAngle: 'three_quarter',
    recommendedSpeed: 1,
    cycleDurationSec: 3.2,
    clipAliases: ['pallof_press'],
    evaluatePose: (t01) => {
      const p = smoothPulse01(t01);
      const chest: JointPoseTargets = {
        ...BASE_STANDING_POSE,
        rootY: -0.08,
        torsoPitch: 0.08,
        leftHipX: -0.32,
        rightHipX: -0.32,
        leftKneeX: 0.38,
        rightKneeX: 0.38,
        leftShoulderX: -0.62,
        rightShoulderX: -0.62,
        leftElbowX: -1.55,
        rightElbowX: -1.55,
        expression: 'focused',
      };
      const extended: JointPoseTargets = {
        ...chest,
        leftShoulderX: -1.48,
        rightShoulderX: -1.48,
        leftElbowX: -0.08,
        rightElbowX: -0.08,
      };
      return {
        ...interpolateJointPose(chest, extended, p),
        phaseLabel: p > 0.55 ? 'Extensión al frente · Pelvis sin rotación' : 'Retorno al esternón',
      };
    },
  },
};

const SPECIALIZED_SYNTHESIZED_3D_ARCHETYPES = new Set<string>([
  // Calisthenics & Skill Progressions
  'l_sit',
  'l_sit_floor',
  'tuck_l_sit',
  'one_leg_l_sit',
  'v_sit',
  'manna',
  'seated_compression',
  'hollow_hold',
  'hollow_hold_arms_side',
  'tuck_hollow_hold',
  'one_leg_hollow_hold',
  'hollow_rocks',
  'dragon_flag',
  'planche_lean',
  'pseudo_planche_pushup',
  'tuck_planche',
  'tuck_planche_pushup',
  'planche',
  'tuck_front_lever',
  'front_lever',
  'iron_cross',
  'human_flag',
  'hanging_leg_raise',
  'l_sit_pullup',
  // Core, Posterior Chain & Floor
  'hip_thrust',
  'glute_bridge',
  'gym_bridge',
  'side_plank',
  'dead_bug',
  'bird_dog',
  'ab_wheel',
  'crunch_core',
  // Hypertrophy, Machines & Isolation
  'chest_press_machine',
  'hip_abduction',
  'dumbbell_pullover',
  'leg_extension',
  'calf_raise',
  'cable_fly',
  'dumbbell_fly',
  'reverse_fly',
  'straight_arm_pulldown',
  'shrugs',
  // Olympic Weightlifting & CrossFit
  'snatch',
  'clean_lift',
  'split_jerk',
  'thruster',
  'wall_ball',
  'rope_climb',
  'turkish_getup',
  'jump_rope',
  'burpee',
  // Strongman & Loaded Carries
  'farmers_walk',
  'sled_push',
  'sled_drag',
  'yoke_carry',
  'log_press',
  'sandbag_shoulder',
  'atlas_stone',
  // Endurance, Cardio Ergometers & HIIT
  'rowing_erg',
  'ski_erg',
  'stair_climber',
  'elliptical',
  'cycling',
  'swimming',
  'battle_ropes',
  'hiit_interval_drill',
  'mountain_climbers',
  'jumping_jacks',
  'running_drill',
  // Plyometrics, Speed & Power
  'jump_plyo',
  'plyo_pushup',
  'med_ball_throw',
  'shot_put',
  'skater_jump',
  // Sports Performance, Agility, Mobility & Rehab
  'agility_drill',
  'landmine_rotation',
  'tibialis_raise',
  'ytw_shoulders',
  'external_rotation',
  'hip_airplane',
  'ankle_mobility_wall',
  'thoracic_rotation',
  'happy_baby_stretch',
  'neck_training',
  // Artistic Gymnastics & Acrobatics
  'cartwheel',
  'forward_roll',
  'back_handspring',
  'balance_beam',
]);

const UNIFIED_DEDICATED_KINEMATIC_3D_ARCHETYPES = new Set<string>([
  'bench_press',
  'bench_press_incline',
  'bench_press_decline',
  'bench_dips',
  'pushup_incline',
  'pushup_decline',
  'pushup_diamond',
  'pushup_archer',
  'barbell_row',
  'seated_cable_row',
  'one_arm_db_row',
  'inverted_row',
  'inverted_row_rings',
  'face_pull',
  'landmine_press',
  'overhead_press_seated',
  'pullup_bar',
  'leg_press_45',
  'hack_squat',
  'pistol_squat',
  'front_squat',
  'goblet_squat',
  'overhead_squat',
  'bulgarian_split_squat',
  'overhead_lunge',
  'sumo_deadlift',
  'hex_bar_deadlift',
  'rdl_hinge',
  'seated_leg_curl',
  'nordic_curl',
  'seated_calf_raise',
  'french_press',
  'triceps_overhead',
  'preacher_curl',
  'hammer_curl',
  // Extended dedicated 3D archetypes (all 21 reported + dynamic calisthenics/gymnastics/strength variants)
  'leg_curl',
  'overhead_press',
  'plank_core',
  'dip_rings',
  'dip_bars',
  'planche_lean',
  'planche_scap_shrugs',
  'pseudo_planche_pushup',
  'tuck_planche',
  'tuck_planche_pushup',
  'planche_negatives',
  'planche',
  'pike_pushup',
  'hspu_wall',
  'ring_support',
  'front_lever',
  'tuck_front_lever',
  'front_lever_negatives',
  'front_lever_raises',
  'front_lever_rows',
  'straight_arm_pulldown',
  'pommel_support',
  'lunge',
  'step_up',
  'skin_the_cat',
  'back_lever',
  'active_hang',
  'bicep_curl',
  'crunch_core',
  'cardio_run',
  'tap_swing',
]);

function attachBrainAndEquipment(
  spec: VerifiedExerciseAnimationSpec,
  brainSpec: BiomechanicalExerciseSpec
): VerifiedExerciseAnimationSpec {
  const mergedAliases = Array.from(
    new Set([...(spec.clipAliases || []), ...(brainSpec.openReference?.glbClipAliases || [])])
  );
  return {
    ...spec,
    clipAliases: mergedAliases,
    brainSpec,
    evaluatePose: (progress01: number) => {
      const state = evaluateUnifiedKinematicState(brainSpec, progress01);
      const rawPose = spec.evaluatePose(progress01);
      return {
        ...rawPose,
        phaseLabel: state.phase.label,
      };
    },
    evaluateEquipment: (t01: number) => evaluateUnifiedKinematicState(brainSpec, t01).equipment3D,
    evaluateState: (t01: number) => evaluateUnifiedKinematicState(brainSpec, t01),
  };
}

function buildUnifiedCoreSpec3D(
  brainSpec: BiomechanicalExerciseSpec
): VerifiedExerciseAnimationSpec {
  const defaultCameraAngle: CameraAnglePreset =
    brainSpec.cameraView === 'front' ? 'front' : 'three_quarter';
  const mergedAliases = Array.from(
    new Set([brainSpec.archetype, ...(brainSpec.openReference?.glbClipAliases || [])])
  );
  const canonicalSpecId =
    brainSpec.archetype === 'tuck_planche'
      ? 'demo_planche'
      : brainSpec.archetype === 'tuck_front_lever'
        ? 'demo_front_lever'
        : `demo_${brainSpec.archetype}`;
  return {
    id: canonicalSpecId,
    label: brainSpec.exerciseName,
    defaultCameraAngle,
    recommendedSpeed: 1,
    cycleDurationSec: brainSpec.isIsometric ? 4.2 : 3.2,
    clipAliases: mergedAliases,
    brainSpec,
    evaluatePose: (progress01: number) => {
      const state = evaluateUnifiedKinematicState(brainSpec, progress01);
      return {
        ...BASE_STANDING_POSE,
        ...state.joints3D,
        expression: 'focused' as const,
        phaseLabel: state.phase.label,
      };
    },
    evaluateEquipment: (progress01: number) =>
      evaluateUnifiedKinematicState(brainSpec, progress01).equipment3D,
    evaluateState: (progress01: number) =>
      evaluateUnifiedKinematicState(brainSpec, progress01),
  };
}

/**
 * Resolves a biomechanically verified 3D demonstration using the 3-layer Brain -> Kinematic Core
 * pipeline so 2D and 3D renderers always consume the exact same posture, bench angle, equipment
 * geometry, and joint kinematics. Never assigns an incompatible fallback for unrecognized custom text.
 */
export function resolveVerifiedExerciseAnimation(
  exerciseName: string,
  diagramTypeHint?: MovementDiagramType,
  techniqueContext?: Partial<WrittenTechniqueInput>
): ExerciseDemoResolution {
  const norm = normalizeExerciseKey(exerciseName);
  if (!norm) {
    return {
      verified: false,
      reason: 'Ejercicio sin nombre válido para demostración 3D.',
    };
  }

  const entry = findExerciseCatalogEntry(exerciseName);
  const techniqueInput: WrittenTechniqueInput = {
    exerciseId: techniqueContext?.exerciseId ?? entry?.id,
    exerciseName,
    patternName: techniqueContext?.patternName ?? entry?.patternName,
    equipmentLabel: techniqueContext?.equipmentLabel ?? entry?.equipmentLabel,
    setup: techniqueContext?.setup ?? entry?.setup,
    gripPlacement: techniqueContext?.gripPlacement ?? entry?.gripPlacement,
    phases: techniqueContext?.phases ?? entry?.phases,
    steps: techniqueContext?.steps ?? entry?.steps,
    technicalCues: techniqueContext?.technicalCues ?? entry?.technicalCues,
    breathing: techniqueContext?.breathing ?? entry?.breathing,
    muscleGroup: techniqueContext?.muscleGroup ?? entry?.muscleGroup,
  };
  const bio = interpretWrittenTechnique(techniqueInput);
  const brainSpec = resolveBiomechanicalBrainSpec(techniqueInput, bio);

  // Strict honesty gate: if the exercise lacks complete biomechanical validation or has
  // an unresolved open-reference conflict, refuse generic fallback explicitly.
  if (
    brainSpec.validationStatus !== 'validated' ||
    brainSpec.openReference?.agreement === 'pending_technical_validation' ||
    brainSpec.openReference?.agreement === 'conflict_detected'
  ) {
    return {
      verified: false,
      reason:
        brainSpec.validationNotice ||
        'Pendiente de validación técnica: sin referencia biomecánica exacta verificada para este ejercicio.',
      biomechanics: bio,
      brainSpec,
    };
  }

  // 0. Dedicated Unified Kinematic Core 3D specs (exact bench angles, rows, leg press 45°,
  //    seated leg curl, French press, overhead triceps, preacher curl, bench dips, squat/deadlift variants)
  if (
    brainSpec.validationStatus === 'validated' &&
    UNIFIED_DEDICATED_KINEMATIC_3D_ARCHETYPES.has(brainSpec.archetype)
  ) {
    return {
      verified: true,
      spec: buildUnifiedCoreSpec3D(brainSpec),
      biomechanics: bio,
      brainSpec,
      engineMode: 'interpreted-kinematic',
    };
  }

  // 1. Intelligent kinematic synthesis for specialized progressions, previously unmapped exercises,
  //    and variant-sensitive skills (L-Sit/Tuck/V-Sit/Manna, Hollow/Rocks/Tuck, Dragon Flag,
  //    Planche Lean/Tuck/Full, Front Lever Tuck/Full, Hip Thrust, Side Plank, Dead Bug, A-skip, etc.)
  if (bio.confidence >= 0.55 && SPECIALIZED_SYNTHESIZED_3D_ARCHETYPES.has(bio.synthesizedArchetype)) {
    return {
      verified: true,
      spec: attachBrainAndEquipment(synthesize3DAnimationFromBiomechanics(bio), brainSpec),
      biomechanics: bio,
      brainSpec,
      engineMode: 'interpreted-kinematic',
    };
  }

  // 2. Verified catalog / hint spec (guarded against posture contradictions)
  const effectiveDiagram =
    diagramTypeHint && diagramTypeHint !== 'unverified'
      ? diagramTypeHint
      : entry?.diagramType;

  if (effectiveDiagram && effectiveDiagram !== 'unverified') {
    const matchedSpec = VERIFIED_SPECS[effectiveDiagram];
    if (matchedSpec) {
      const specIsProne = effectiveDiagram === 'plank_core' || effectiveDiagram === 'pushup';
      const specIsSupine = effectiveDiagram === 'hollow_hold' || effectiveDiagram === 'bench_press';
      const specIsHanging =
        effectiveDiagram === 'pullup_bar' ||
        effectiveDiagram === 'front_lever' ||
        effectiveDiagram === 'back_lever' ||
        effectiveDiagram === 'tap_swing' ||
        effectiveDiagram === 'muscle_up';
      const techIsSupine =
        bio.posture === 'supine_floor' ||
        bio.posture === 'supine_bench' ||
        bio.posture === 'reclined_bench' ||
        bio.posture === 'bridge_supine';
      const techIsProne = bio.posture === 'prone_floor';
      const techIsHanging = bio.posture === 'hanging';

      const hasPostureContradiction =
        bio.confidence >= 0.55 &&
        ((techIsSupine && specIsProne) ||
          (techIsProne && specIsSupine) ||
          (techIsHanging !== specIsHanging && (techIsHanging || bio.posture === 'upright')));

      if (hasPostureContradiction) {
        return {
          verified: true,
          spec: attachBrainAndEquipment(synthesize3DAnimationFromBiomechanics(bio), brainSpec),
          biomechanics: bio,
          brainSpec,
          engineMode: 'interpreted-kinematic',
        };
      }

      return {
        verified: true,
        spec: attachBrainAndEquipment(matchedSpec, brainSpec),
        biomechanics: bio,
        brainSpec,
        engineMode: 'catalog-verified',
      };
    }
  }

  // 3. Custom exercises with rich, valid written technique (confidence >= 0.55)
  if (bio.confidence >= 0.55 && bio.synthesizedArchetype !== 'unknown') {
    return {
      verified: true,
      spec: attachBrainAndEquipment(synthesize3DAnimationFromBiomechanics(bio), brainSpec),
      biomechanics: bio,
      brainSpec,
      engineMode: 'interpreted-kinematic',
    };
  }

  if (entry?.diagramType === 'unverified') {
    return {
      verified: false,
      reason:
        'Pendiente de validación técnica: ejercicio técnico especializado que prioriza ficha biomecánica escrita sin animación genérica aproximada.',
      biomechanics: bio,
      brainSpec,
    };
  }

  // 4. Honest refusal when written technique lacks concrete biomechanical cues
  return {
    verified: false,
    reason:
      'Pendiente de validación técnica: añade postura, equipamiento y trayectoria para generar la demostración 3D.',
    biomechanics: bio,
    brainSpec,
  };
}
