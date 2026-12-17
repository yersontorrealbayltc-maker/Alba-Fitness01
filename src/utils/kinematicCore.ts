import {
  type BiomechanicalExerciseSpec,
  type BiomechanicalPhaseSpec,
  type EquipmentGeometrySpec,
  resolveBiomechanicalBrainSpec,
} from './biomechanicalBrain';
import type { InterpretedBiomechanics, WrittenTechniqueInput } from './biomechanicalTechniqueInterpreter';
import {
  type Kinematic2DFrame,
  type Kinematic2DSkeleton,
  type Vec2,
  evaluateUnified2DFrame,
  synthesize3DAnimationFromBiomechanics,
} from './unifiedKinematicSynthesizer';
import {
  evaluateExtendedDedicated2DFrame,
  evaluateExtendedDedicated3DPose,
} from './kinematicCoreExtended';

type Point2D = Vec2;

export interface UnifiedJointPose3D {
  rootY: number;
  rootX?: number;
  rootZ?: number;
  torsoPitch: number;
  torsoRoll?: number;
  torsoYaw?: number;
  headPitch?: number;
  headYaw?: number;
  leftShoulderX: number;
  leftShoulderY?: number;
  leftShoulderZ: number;
  rightShoulderX: number;
  rightShoulderY?: number;
  rightShoulderZ: number;
  leftElbowX: number;
  rightElbowX: number;
  leftForearmY?: number;
  rightForearmY?: number;
  leftWristX?: number;
  rightWristX?: number;
  leftWristZ?: number;
  rightWristZ?: number;
  leftThumbAdduct?: number;
  rightThumbAdduct?: number;
  shoulderElevate?: number;
  shoulderProtract?: number;
  leftHipX: number;
  leftHipY?: number;
  leftHipZ: number;
  rightHipX: number;
  rightHipY?: number;
  rightHipZ: number;
  leftKneeX: number;
  rightKneeX: number;
  leftAnkleX?: number;
  rightAnkleX?: number;
  leftAnkleZ?: number;
  rightAnkleZ?: number;
}

export interface UnifiedEquipmentState3D {
  sceneType: EquipmentGeometrySpec['sceneType'];
  implement: EquipmentGeometrySpec['implement'];
  benchAngleDeg: number | null;
  pulleyHeight: EquipmentGeometrySpec['pulleyHeight'];
  gripOrientation: EquipmentGeometrySpec['gripOrientation'];
  gripWidth: EquipmentGeometrySpec['gripWidth'];
  /** Normalized exercise excursion [0..1] for moving machine carriages/sleds */
  excursion: number;
  /** Whether hands hold the implement symmetrically or unilaterally (right hand active) */
  unilateral: boolean;
}

export interface EnhancedKinematic2DFrame extends Omit<Kinematic2DFrame, 'reclinedBackrest'> {
  /** Exact equipment angle & visual descriptors synchronized with 3D */
  benchAngleDeg: number | null;
  equipmentSceneType: EquipmentGeometrySpec['sceneType'];
  implementType: EquipmentGeometrySpec['implement'];
  pulleyHeight: EquipmentGeometrySpec['pulleyHeight'];
  pulleyAnchor?: Point2D;
  cableTargets?: Point2D[];
  lowBarY?: number;
  reclinedBackrest?: { x1: number; y1: number; x2: number; y2: number; angleDeg?: number };
  parallettePads?: Point2D[];
  declineBench?: { x1: number; y1: number; x2: number; y2: number };
  preacherPad?: { x1: number; y1: number; x2: number; y2: number; seatX: number; seatY: number };
  legPressSled?: { footplateTop: Point2D; footplateBottom: Point2D; railStart: Point2D; railEnd: Point2D };
  landminePivot?: Point2D;
  dumbbellCenters?: Point2D[];
  trajectoryArrow?: { x1: number; y1: number; x2: number; y2: number };
  activeJointPoints?: Point2D[];
  phaseId: BiomechanicalPhaseSpec['id'];
}

export interface UnifiedKinematicState {
  t: number;
  /** True only when the exercise has validated biomechanical specification without unresolved open-reference conflicts */
  isVerifiedForAnimation: boolean;
  phase: BiomechanicalPhaseSpec;
  spec: BiomechanicalExerciseSpec;
  joints3D: UnifiedJointPose3D;
  equipment3D: UnifiedEquipmentState3D;
  frame2D: EnhancedKinematic2DFrame;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const pingPong = (t01: number) => 0.5 - 0.5 * Math.cos(clamp01(t01) * Math.PI * 2);

function mirrorSide(p: {
  head: Point2D;
  neck: Point2D;
  shoulder: Point2D;
  elbow: Point2D;
  wrist: Point2D;
  pelvis: Point2D;
  knee: Point2D;
  ankle: Point2D;
  foot: Point2D;
  farArm?: { shoulder?: Point2D; elbow: Point2D; wrist: Point2D };
  farLeg?: { knee: Point2D; ankle: Point2D; foot: Point2D };
}): Kinematic2DSkeleton {
  return {
    head: p.head,
    neck: p.neck,
    pelvis: p.pelvis,
    shoulderNear: p.shoulder,
    elbowNear: p.elbow,
    wristNear: p.wrist,
    shoulderFar: p.farArm?.shoulder ?? { x: p.shoulder.x + 3, y: p.shoulder.y - 2 },
    elbowFar: p.farArm?.elbow ?? { x: p.elbow.x + 4, y: p.elbow.y - 2 },
    wristFar: p.farArm?.wrist ?? { x: p.wrist.x + 4, y: p.wrist.y - 2 },
    kneeNear: p.knee,
    ankleNear: p.ankle,
    footNear: p.foot,
    kneeFar: p.farLeg?.knee ?? { x: p.knee.x + 4, y: p.knee.y - 2 },
    ankleFar: p.farLeg?.ankle ?? { x: p.ankle.x + 4, y: p.ankle.y - 1 },
    footFar: p.farLeg?.foot ?? { x: p.foot.x + 4, y: p.foot.y - 1 },
  };
}

function resolveActivePhase(spec: BiomechanicalExerciseSpec, t01: number): BiomechanicalPhaseSpec {
  const t = clamp01(t01);
  if (t < 0.14 || t >= 0.94) return spec.phases[0];
  if (t < 0.40) return spec.phases[1];
  if (t < 0.64) return spec.phases[2];
  return spec.phases[3];
}

function gripToForearmY(grip: EquipmentGeometrySpec['gripOrientation']): number {
  if (grip === 'supinated') return -1.35;
  if (grip === 'pronated') return 1.25;
  if (grip === 'neutral') return 0;
  return 0.45;
}

/**
 * Evaluates dedicated, biomechanically rigorous 3D joint angles for all core gym/calisthenics
 * families where generic poses previously collided (flat/incline/decline bench, barbell vs seated cable
 * vs inverted vs DB row, face pull, 45° leg press, hack squat, seated leg curl, nordic curl,
 * French press, overhead triceps, preacher curl, bench dips, pistol/front/goblet/overhead squats,
 * conventional/RDL/sumo/hex deadlifts, landmine press, pushup variants).
 */
function evaluateDedicated3DPose(
  spec: BiomechanicalExerciseSpec,
  t01: number
): UnifiedJointPose3D | null {
  const p = pingPong(t01); // 0 -> 1 (max tension / bottom or peak contraction) -> 0
  const a = spec.archetype;
  const forearmGrip = gripToForearmY(spec.equipment.gripOrientation);

  switch (a) {
    // ── HORIZONTAL PUSHES: FLAT 0° / INCLINE 30°–45° / DECLINE -15° ──
    case 'bench_press': {
      // Supine flat at 0° (pelvis flush on 0.45 m bench pad, feet planted on floor y ≈ 0)
      // At p=0: lockout straight up; at p=1: bar touches lower chest (elbows flared ~45°)
      return {
        rootY: -0.32,
        torsoPitch: -1.55,
        headPitch: 0.12,
        leftShoulderX: lerp(-1.55, -0.45, p),
        rightShoulderX: lerp(-1.55, -0.45, p),
        leftShoulderZ: lerp(0.18, 0.56, p),
        rightShoulderZ: lerp(-0.18, -0.56, p),
        leftElbowX: lerp(-0.08, -1.62, p),
        rightElbowX: lerp(-0.08, -1.62, p),
        leftForearmY: 1.2,
        rightForearmY: -1.2,
        shoulderProtract: lerp(-0.03, -0.05, p),
        leftHipX: -1.48,
        rightHipX: -1.48,
        leftHipZ: 0.16,
        rightHipZ: -0.16,
        leftKneeX: 1.48,
        rightKneeX: 1.48,
      };
    }

    case 'bench_press_incline': {
      // Reclined on exact bench angle (30°, 35°, 45°) -> pelvis seated at 0.48 m, feet planted on floor
      const angleDeg = spec.equipment.benchAngleDeg ?? 35;
      const torsoPitch = -((90 - angleDeg) * Math.PI) / 180;
      return {
        rootY: -0.29,
        torsoPitch,
        headPitch: 0.18,
        leftShoulderX: lerp(-1.85 - (angleDeg - 30) * 0.012, -0.68, p),
        rightShoulderX: lerp(-1.85 - (angleDeg - 30) * 0.012, -0.68, p),
        leftShoulderZ: lerp(0.2, 0.58, p),
        rightShoulderZ: lerp(-0.2, -0.58, p),
        leftElbowX: lerp(-0.08, -1.58, p),
        rightElbowX: lerp(-0.08, -1.58, p),
        leftForearmY: spec.equipment.implement === 'dumbbells' ? 0.65 : 1.2,
        rightForearmY: spec.equipment.implement === 'dumbbells' ? -0.65 : -1.2,
        shoulderProtract: -0.04,
        leftHipX: -(1.38 - (angleDeg - 30) * 0.008),
        rightHipX: -(1.38 - (angleDeg - 30) * 0.008),
        leftHipZ: 0.16,
        rightHipZ: -0.16,
        leftKneeX: 1.38,
        rightKneeX: 1.38,
      };
    }

    case 'bench_press_decline': {
      // Head slightly lower than hips (-15° bench -> torsoPitch -1.80 rad, thighs hooked forward)
      return {
        rootY: -0.24,
        torsoPitch: -1.80,
        headPitch: 0.2,
        leftShoulderX: lerp(-1.30, -0.28, p),
        rightShoulderX: lerp(-1.30, -0.28, p),
        leftShoulderZ: lerp(0.2, 0.58, p),
        rightShoulderZ: lerp(-0.2, -0.58, p),
        leftElbowX: lerp(-0.08, -1.58, p),
        rightElbowX: lerp(-0.08, -1.58, p),
        leftForearmY: 1.2,
        rightForearmY: -1.2,
        shoulderProtract: -0.04,
        leftHipX: -1.35,
        rightHipX: -1.35,
        leftHipZ: 0.12,
        rightHipZ: -0.12,
        leftKneeX: 1.45,
        rightKneeX: 1.45,
      };
    }

    case 'bench_dips': {
      // Hands behind hips on bench edge, legs extended forward, vertical drop
      return {
        rootY: lerp(-0.14, -0.34, p),
        torsoPitch: lerp(0.06, 0.14, p),
        leftShoulderX: lerp(0.45, 1.05, p),
        rightShoulderX: lerp(0.45, 1.05, p),
        leftShoulderZ: -0.12,
        rightShoulderZ: 0.12,
        leftElbowX: lerp(-0.12, -1.52, p),
        rightElbowX: lerp(-0.12, -1.52, p),
        leftHipX: lerp(-1.25, -1.55, p),
        rightHipX: lerp(-1.25, -1.55, p),
        leftHipZ: 0.08,
        rightHipZ: -0.08,
        leftKneeX: lerp(0.28, 0.45, p),
        rightKneeX: lerp(0.28, 0.45, p),
      };
    }

    case 'pushup_incline': {
      return {
        rootY: lerp(-0.12, -0.26, p),
        torsoPitch: 0.96, // ~55° inclined body (hands elevated on bench)
        headPitch: -0.45,
        leftShoulderX: lerp(-0.98, -0.25, p),
        rightShoulderX: lerp(-0.98, -0.25, p),
        leftShoulderZ: lerp(-0.14, -0.68, p),
        rightShoulderZ: lerp(0.14, 0.68, p),
        leftElbowX: lerp(-0.08, -1.48, p),
        rightElbowX: lerp(-0.08, -1.48, p),
        leftHipX: 0.02,
        rightHipX: 0.02,
        leftHipZ: 0.06,
        rightHipZ: -0.06,
        leftKneeX: 0.05,
        rightKneeX: 0.05,
      };
    }

    case 'pushup_decline': {
      return {
        rootY: lerp(-0.42, -0.58, p),
        torsoPitch: 1.72, // feet elevated on bench, chest angled down
        headPitch: -0.55,
        leftShoulderX: lerp(-1.62, -0.82, p),
        rightShoulderX: lerp(-1.62, -0.82, p),
        leftShoulderZ: lerp(-0.16, -0.72, p),
        rightShoulderZ: lerp(0.16, 0.72, p),
        leftElbowX: lerp(-0.08, -1.52, p),
        rightElbowX: lerp(-0.08, -1.52, p),
        leftHipX: -0.04,
        rightHipX: -0.04,
        leftHipZ: 0.06,
        rightHipZ: -0.06,
        leftKneeX: 0.05,
        rightKneeX: 0.05,
      };
    }

    case 'pushup_diamond': {
      return {
        rootY: lerp(-0.42, -0.62, p),
        torsoPitch: 1.48,
        headPitch: -0.6,
        leftShoulderX: lerp(-1.42, -0.55, p),
        rightShoulderX: lerp(-1.42, -0.55, p),
        leftShoulderZ: lerp(0.18, -0.32, p),
        rightShoulderZ: lerp(-0.18, 0.32, p),
        leftElbowX: lerp(-0.08, -1.62, p),
        rightElbowX: lerp(-0.08, -1.62, p),
        leftHipX: -0.04,
        rightHipX: -0.04,
        leftHipZ: 0.06,
        rightHipZ: -0.06,
        leftKneeX: 0.06,
        rightKneeX: 0.06,
      };
    }

    case 'pushup_archer': {
      return {
        rootY: lerp(-0.42, -0.60, p),
        rootX: lerp(0, -0.14, p),
        torsoPitch: 1.48,
        headPitch: -0.55,
        leftShoulderX: lerp(-1.42, -0.55, p),
        rightShoulderX: lerp(-1.42, -1.25, p),
        leftShoulderZ: lerp(-0.24, -0.72, p),
        rightShoulderZ: lerp(0.24, 1.18, p),
        leftElbowX: lerp(-0.08, -1.58, p),
        rightElbowX: -0.08, // assisting arm remains straight
        leftHipX: -0.04,
        rightHipX: -0.04,
        leftHipZ: 0.08,
        rightHipZ: -0.08,
        leftKneeX: 0.05,
        rightKneeX: 0.05,
      };
    }

    // ── HORIZONTAL PULLS: BARBELL ROW vs SEATED CABLE ROW vs UNILATERAL DB ROW vs INVERTED ROW vs FACE PULL ──
    case 'barbell_row': {
      return {
        rootY: -0.08,
        torsoPitch: 0.78, // 45° hinged forward torso
        headPitch: -0.35,
        leftShoulderX: lerp(-0.78, 0.42, p),
        rightShoulderX: lerp(-0.78, 0.42, p),
        leftShoulderZ: lerp(-0.12, -0.34, p),
        rightShoulderZ: lerp(0.12, 0.34, p),
        leftElbowX: lerp(-0.10, -1.52, p),
        rightElbowX: lerp(-0.10, -1.52, p),
        leftForearmY: 1.2,
        rightForearmY: -1.2,
        shoulderProtract: lerp(0.02, -0.05, p),
        leftHipX: -0.78,
        rightHipX: -0.78,
        leftHipZ: 0.14,
        rightHipZ: -0.14,
        leftKneeX: 0.32,
        rightKneeX: 0.32,
      };
    }

    case 'seated_cable_row': {
      // Seated upright, legs extended slightly bent toward footplate, pulling low cable horizontally
      return {
        rootY: -0.28,
        torsoPitch: lerp(0.10, -0.04, p),
        headPitch: 0,
        leftShoulderX: lerp(-1.42, 0.38, p),
        rightShoulderX: lerp(-1.42, 0.38, p),
        leftShoulderZ: lerp(-0.06, -0.24, p),
        rightShoulderZ: lerp(0.06, 0.24, p),
        leftElbowX: lerp(-0.10, -1.58, p),
        rightElbowX: lerp(-0.10, -1.58, p),
        leftForearmY: 0, // neutral V-handle grip
        rightForearmY: 0,
        shoulderProtract: lerp(0.04, -0.055, p),
        leftHipX: -1.42,
        rightHipX: -1.42,
        leftHipZ: 0.10,
        rightHipZ: -0.10,
        leftKneeX: 0.38,
        rightKneeX: 0.38,
      };
    }

    case 'one_arm_db_row': {
      // Standing beside bench in split stance: left arm braced on bench, right arm rowing dumbbell
      return {
        rootY: -0.06,
        torsoPitch: 0.92,
        torsoYaw: lerp(0.05, -0.14, p),
        headPitch: -0.38,
        leftShoulderX: -0.98, // support arm braced straight on side bench
        leftShoulderZ: 0.24,
        leftElbowX: -0.08,
        rightShoulderX: lerp(-0.92, 0.48, p),
        rightShoulderZ: lerp(-0.12, -0.24, p),
        rightElbowX: lerp(-0.08, -1.58, p),
        rightForearmY: 0,
        shoulderProtract: lerp(0.02, -0.04, p),
        leftHipX: -0.42,
        rightHipX: 0.28,
        leftHipZ: 0.12,
        rightHipZ: -0.12,
        leftKneeX: 0.46,
        rightKneeX: 0.24,
      };
    }

    case 'inverted_row':
    case 'inverted_row_rings': {
      // Supine suspended straight body under bar/rings, pulling chest up to bar
      return {
        rootY: lerp(-0.34, -0.08, p),
        torsoPitch: -1.08, // supine inclined body
        headPitch: 0.2,
        leftShoulderX: lerp(-1.55, 0.22, p),
        rightShoulderX: lerp(-1.55, 0.22, p),
        leftShoulderZ: lerp(-0.16, -0.68, p),
        rightShoulderZ: lerp(0.16, 0.68, p),
        leftElbowX: lerp(-0.08, -1.62, p),
        rightElbowX: lerp(-0.08, -1.62, p),
        leftForearmY: a === 'inverted_row_rings' ? 0 : 1.15,
        rightForearmY: a === 'inverted_row_rings' ? 0 : -1.15,
        shoulderProtract: lerp(0.03, -0.05, p),
        leftHipX: 0.04,
        rightHipX: 0.04,
        leftHipZ: 0.08,
        rightHipZ: -0.08,
        leftKneeX: 0.06,
        rightKneeX: 0.06,
      };
    }

    case 'face_pull': {
      // Standing upright facing high pulley, pulling rope to forehead with external rotation
      return {
        rootY: -0.02,
        torsoPitch: -0.06,
        leftShoulderX: lerp(-1.68, -1.42, p),
        rightShoulderX: lerp(-1.68, -1.42, p),
        leftShoulderY: lerp(0, 0.95, p),
        rightShoulderY: lerp(0, -0.95, p),
        leftShoulderZ: lerp(-0.18, -1.18, p),
        rightShoulderZ: lerp(0.18, 1.18, p),
        leftElbowX: lerp(-0.12, -1.65, p),
        rightElbowX: lerp(-0.12, -1.65, p),
        shoulderProtract: lerp(0.03, -0.055, p),
        leftHipX: -0.08,
        rightHipX: 0.08,
        leftHipZ: 0.14,
        rightHipZ: -0.14,
        leftKneeX: 0.16,
        rightKneeX: 0.16,
      };
    }

    // ── VERTICAL PUSHES ──
    case 'landmine_press': {
      // Standing split-stance pressing diagonal bar upward/forward with right arm
      return {
        rootY: -0.02,
        torsoPitch: 0.08,
        torsoYaw: lerp(0.1, -0.12, p),
        leftShoulderX: -0.25,
        leftShoulderZ: -0.2,
        leftElbowX: -0.45,
        rightShoulderX: lerp(-0.82, -2.35, p),
        rightShoulderZ: lerp(0.18, 0.12, p),
        rightElbowX: lerp(-1.68, -0.08, p),
        rightForearmY: 0,
        leftHipX: -0.22,
        rightHipX: 0.22,
        leftHipZ: 0.12,
        rightHipZ: -0.12,
        leftKneeX: 0.25,
        rightKneeX: 0.18,
      };
    }

    case 'overhead_press_seated': {
      return {
        rootY: -0.26,
        torsoPitch: -0.14,
        leftShoulderX: lerp(-0.85, -3.02, p),
        rightShoulderX: lerp(-0.85, -3.02, p),
        leftShoulderZ: lerp(-0.52, -0.16, p),
        rightShoulderZ: lerp(0.52, 0.16, p),
        leftElbowX: lerp(-1.72, -0.08, p),
        rightElbowX: lerp(-1.72, -0.08, p),
        leftForearmY: forearmGrip,
        rightForearmY: -forearmGrip,
        leftHipX: -1.42,
        rightHipX: -1.42,
        leftHipZ: 0.16,
        rightHipZ: -0.16,
        leftKneeX: 1.45,
        rightKneeX: 1.45,
      };
    }

    // ── VERTICAL PULLS (respecting supinated/neutral/pronated & unilateral) ──
    case 'pullup_bar': {
      const isOneArm = spec.isUnilateral;
      const isSupinated = spec.equipment.gripOrientation === 'supinated';
      const isNeutral = spec.equipment.gripOrientation === 'neutral';
      const fY = isSupinated ? -1.45 : isNeutral ? 0 : 1.25;
      return {
        rootY: lerp(0.06, 0.44, p),
        torsoPitch: lerp(-0.03, -0.10, p),
        leftShoulderX: isOneArm ? lerp(-0.35, -0.55, p) : lerp(-3.04, -0.82, p),
        rightShoulderX: lerp(-3.04, -0.82, p),
        leftShoulderZ: isOneArm ? 0.35 : lerp(0.32, 0.72, p),
        rightShoulderZ: lerp(-0.32, -0.72, p),
        leftElbowX: isOneArm ? -0.9 : lerp(-0.08, -2.02, p),
        rightElbowX: lerp(-0.08, -2.02, p),
        leftForearmY: fY,
        rightForearmY: -fY,
        shoulderElevate: lerp(0.03, -0.04, p),
        leftHipX: -0.08,
        rightHipX: -0.08,
        leftHipZ: 0.06,
        rightHipZ: -0.06,
        leftKneeX: 0.34,
        rightKneeX: 0.34,
      };
    }

    // ── KNEE DOMINANT: LEG PRESS 45° / HACK SQUAT / PISTOL / FRONT / GOBLET / OVERHEAD / BULGARIAN ──
    case 'leg_press_45': {
      // Seated in 45° sled seat (pelvis y ≈ 0.48 m), pushing footplate diagonally up at 45°
      return {
        rootY: -0.29,
        torsoPitch: -0.785, // -45° reclined backrest
        headPitch: 0.25,
        leftShoulderX: 0.15,
        rightShoulderX: 0.15,
        leftShoulderZ: 0.18,
        rightShoulderZ: -0.18,
        leftElbowX: -0.65,
        rightElbowX: -0.65,
        leftHipX: lerp(-2.12, -2.52, p),
        rightHipX: lerp(-2.12, -2.52, p),
        leftHipZ: 0.14,
        rightHipZ: -0.14,
        leftKneeX: lerp(0.18, 1.56, p),
        rightKneeX: lerp(0.18, 1.56, p),
        leftAnkleX: lerp(-0.18, -0.38, p),
        rightAnkleX: lerp(-0.18, -0.38, p),
      };
    }

    case 'hack_squat': {
      // Back reclined against 45° Hack Squat carriage with shoulder pads
      return {
        rootY: lerp(-0.04, -0.36, p),
        torsoPitch: -0.52, // reclined carriage
        leftShoulderX: -0.78,
        rightShoulderX: -0.78,
        leftShoulderZ: -0.32,
        rightShoulderZ: 0.32,
        leftElbowX: -1.45,
        rightElbowX: -1.45,
        leftHipX: lerp(-0.15, -1.45, p),
        rightHipX: lerp(-0.15, -1.45, p),
        leftHipZ: 0.14,
        rightHipZ: -0.14,
        leftKneeX: lerp(0.12, 1.92, p),
        rightKneeX: lerp(0.12, 1.92, p),
      };
    }

    case 'pistol_squat': {
      // Single-leg deep squat on right leg; left leg held straight forward off floor
      return {
        rootY: lerp(0, -0.38, p),
        torsoPitch: lerp(0.08, 0.38, p),
        leftShoulderX: lerp(-0.95, -1.48, p),
        rightShoulderX: lerp(-0.95, -1.48, p),
        leftShoulderZ: -0.1,
        rightShoulderZ: 0.1,
        leftElbowX: -0.12,
        rightElbowX: -0.12,
        leftHipX: lerp(-0.85, -1.68, p), // free leg straight forward
        leftHipZ: 0.08,
        leftKneeX: 0.06,
        rightHipX: lerp(-0.12, -1.82, p), // standing leg deep squat
        rightHipZ: -0.06,
        rightKneeX: lerp(0.14, 2.08, p),
      };
    }

    case 'front_squat': {
      // Upright torso, elbows driven high forward supporting front-rack barbell
      return {
        rootY: lerp(0, -0.34, p),
        torsoPitch: lerp(0.04, 0.18, p),
        leftShoulderX: -1.48,
        rightShoulderX: -1.48,
        leftShoulderZ: -0.14,
        rightShoulderZ: 0.14,
        leftElbowX: -2.18,
        rightElbowX: -2.18,
        leftHipX: lerp(-0.08, -1.56, p),
        rightHipX: lerp(-0.08, -1.56, p),
        leftHipZ: 0.16,
        rightHipZ: -0.16,
        leftKneeX: lerp(0.10, 1.88, p),
        rightKneeX: lerp(0.10, 1.88, p),
      };
    }

    case 'goblet_squat': {
      // Holding dumbbell/kettlebell vertically at chest, elbows tucked down
      return {
        rootY: lerp(0, -0.34, p),
        torsoPitch: lerp(0.04, 0.22, p),
        leftShoulderX: -0.58,
        rightShoulderX: -0.58,
        leftShoulderZ: 0.12,
        rightShoulderZ: -0.12,
        leftElbowX: -1.85,
        rightElbowX: -1.85,
        leftHipX: lerp(-0.08, -1.56, p),
        rightHipX: lerp(-0.08, -1.56, p),
        leftHipZ: 0.18,
        rightHipZ: -0.18,
        leftKneeX: lerp(0.10, 1.86, p),
        rightKneeX: lerp(0.10, 1.86, p),
      };
    }

    case 'overhead_squat': {
      // Barbell locked straight overhead through full squat
      return {
        rootY: lerp(0, -0.34, p),
        torsoPitch: lerp(0.02, 0.22, p),
        leftShoulderX: -3.02,
        rightShoulderX: -3.02,
        leftShoulderZ: 0.45,
        rightShoulderZ: -0.45,
        leftElbowX: -0.06,
        rightElbowX: -0.06,
        leftHipX: lerp(-0.08, -1.56, p),
        rightHipX: lerp(-0.08, -1.56, p),
        leftHipZ: 0.18,
        rightHipZ: -0.18,
        leftKneeX: lerp(0.10, 1.86, p),
        rightKneeX: lerp(0.10, 1.86, p),
      };
    }

    case 'bulgarian_split_squat': {
      return {
        rootY: lerp(0, -0.28, p),
        torsoPitch: lerp(0.08, 0.24, p),
        leftShoulderX: 0.08,
        rightShoulderX: 0.08,
        leftShoulderZ: -0.16,
        rightShoulderZ: 0.16,
        leftElbowX: -0.12,
        rightElbowX: -0.12,
        leftHipX: lerp(-0.38, -1.32, p), // front leg
        leftHipZ: 0.10,
        leftKneeX: lerp(0.32, 1.56, p),
        rightHipX: lerp(0.45, 0.72, p), // rear leg elevated on bench
        rightHipZ: -0.10,
        rightKneeX: lerp(0.92, 1.58, p),
      };
    }

    case 'overhead_lunge': {
      return {
        rootY: lerp(0, -0.26, p),
        torsoPitch: 0.05,
        leftShoulderX: -3.02,
        rightShoulderX: -3.02,
        leftShoulderZ: -0.42,
        rightShoulderZ: 0.42,
        leftElbowX: -0.06,
        rightElbowX: -0.06,
        leftHipX: lerp(-0.35, -1.28, p),
        leftHipZ: 0.10,
        leftKneeX: lerp(0.28, 1.52, p),
        rightHipX: lerp(0.35, 0.62, p),
        rightHipZ: -0.10,
        rightKneeX: lerp(0.28, 1.48, p),
      };
    }

    // ── HIP DOMINANT: CONVENTIONAL / RDL / SUMO / HEX BAR / SEATED & NORDIC LEG CURL ──
    case 'sumo_deadlift': {
      return {
        rootY: lerp(0, -0.24, p),
        torsoPitch: lerp(0.04, 0.54, p), // more upright torso than conventional
        leftShoulderX: lerp(-0.04, -0.52, p),
        rightShoulderX: lerp(-0.04, -0.52, p),
        leftShoulderZ: -0.05,
        rightShoulderZ: 0.05,
        leftElbowX: -0.05,
        rightElbowX: -0.05,
        leftHipX: lerp(-0.06, -1.18, p),
        rightHipX: lerp(-0.06, -1.18, p),
        leftHipZ: 0.56, // wide sumo stance
        rightHipZ: -0.56,
        leftKneeX: lerp(0.08, 1.05, p),
        rightKneeX: lerp(0.08, 1.05, p),
      };
    }

    case 'hex_bar_deadlift': {
      return {
        rootY: lerp(0, -0.26, p),
        torsoPitch: lerp(0.04, 0.58, p),
        leftShoulderX: lerp(-0.04, -0.54, p),
        rightShoulderX: lerp(-0.04, -0.54, p),
        leftShoulderZ: -0.22, // hands at sides holding hex bar neutral handles
        rightShoulderZ: 0.22,
        leftElbowX: -0.06,
        rightElbowX: -0.06,
        leftForearmY: 0,
        rightForearmY: 0,
        leftHipX: lerp(-0.06, -1.16, p),
        rightHipX: lerp(-0.06, -1.16, p),
        leftHipZ: 0.16,
        rightHipZ: -0.16,
        leftKneeX: lerp(0.08, 1.18, p),
        rightKneeX: lerp(0.08, 1.18, p),
      };
    }

    case 'rdl_hinge': {
      return {
        rootY: lerp(0, -0.08, p),
        torsoPitch: lerp(0.04, 1.12, p),
        headPitch: lerp(0, -0.35, p),
        leftShoulderX: lerp(-0.04, -1.06, p),
        rightShoulderX: lerp(-0.04, -1.06, p),
        leftShoulderZ: -0.10,
        rightShoulderZ: 0.10,
        leftElbowX: -0.05,
        rightElbowX: -0.05,
        leftHipX: lerp(-0.06, -1.16, p),
        rightHipX: lerp(-0.06, -1.16, p),
        leftHipZ: 0.12,
        rightHipZ: -0.12,
        leftKneeX: lerp(0.10, 0.24, p), // soft knee only
        rightKneeX: lerp(0.10, 0.24, p),
      };
    }

    case 'seated_leg_curl': {
      // Seated upright (NEVER prone!), curling legs underneath seat
      return {
        rootY: -0.28,
        torsoPitch: 0.04,
        leftShoulderX: -0.35,
        rightShoulderX: -0.35,
        leftShoulderZ: -0.18,
        rightShoulderZ: 0.18,
        leftElbowX: -0.65,
        rightElbowX: -0.65,
        leftHipX: -1.52,
        rightHipX: -1.52,
        leftHipZ: 0.10,
        rightHipZ: -0.10,
        leftKneeX: lerp(0.18, 1.82, p),
        rightKneeX: lerp(0.18, 1.82, p),
      };
    }

    case 'nordic_curl': {
      // Kneeling upright, hinging slowly forward from knees while keeping hips extended
      return {
        rootY: lerp(-0.24, -0.48, p),
        torsoPitch: lerp(0.08, 1.18, p),
        leftShoulderX: lerp(-0.32, -1.12, p),
        rightShoulderX: lerp(-0.32, -1.12, p),
        leftShoulderZ: -0.15,
        rightShoulderZ: 0.15,
        leftElbowX: lerp(-1.1, -0.25, p),
        rightElbowX: lerp(-1.1, -0.25, p),
        leftHipX: -0.06,
        rightHipX: -0.06,
        leftHipZ: 0.10,
        rightHipZ: -0.10,
        leftKneeX: lerp(1.55, 0.52, p),
        rightKneeX: lerp(1.55, 0.52, p),
      };
    }

    case 'seated_calf_raise': {
      return {
        rootY: -0.28,
        torsoPitch: 0.04,
        leftShoulderX: -0.42,
        rightShoulderX: -0.42,
        leftShoulderZ: -0.16,
        rightShoulderZ: 0.16,
        leftElbowX: -0.82,
        rightElbowX: -0.82,
        leftHipX: -1.52,
        rightHipX: -1.52,
        leftHipZ: 0.12,
        rightHipZ: -0.12,
        leftKneeX: 1.52,
        rightKneeX: 1.52,
        leftAnkleX: lerp(-0.28, 0.48, p),
        rightAnkleX: lerp(-0.28, 0.48, p),
      };
    }

    // ── ARM ISOLATION: FRENCH PRESS (SUPINE) / OVERHEAD TRICEPS / PREACHER CURL / HAMMER CURL ──
    case 'french_press': {
      // Supine flat on 0° bench (pelvis y ≈ 0.45 m, feet planted on floor), elbows flexing to forehead
      return {
        rootY: -0.32,
        torsoPitch: -1.55,
        headPitch: 0.1,
        leftShoulderX: -1.62,
        rightShoulderX: -1.62,
        leftShoulderZ: 0.08,
        rightShoulderZ: -0.08,
        leftElbowX: lerp(-0.08, -1.92, p),
        rightElbowX: lerp(-0.08, -1.92, p),
        leftForearmY: 0.9,
        rightForearmY: -0.9,
        leftHipX: -1.48,
        rightHipX: -1.48,
        leftHipZ: 0.14,
        rightHipZ: -0.14,
        leftKneeX: 1.48,
        rightKneeX: 1.48,
      };
    }

    case 'triceps_overhead': {
      // Standing upright with upper arms raised overhead (-2.95 rad), extending forearms skyward
      return {
        rootY: 0,
        torsoPitch: 0.02,
        leftShoulderX: -2.92,
        rightShoulderX: -2.92,
        leftShoulderZ: -0.12,
        rightShoulderZ: 0.12,
        leftElbowX: lerp(-0.10, -2.02, p),
        rightElbowX: lerp(-0.10, -2.02, p),
        leftForearmY: 0,
        rightForearmY: 0,
        leftHipX: -0.05,
        rightHipX: 0.05,
        leftHipZ: 0.12,
        rightHipZ: -0.12,
        leftKneeX: 0.10,
        rightKneeX: 0.10,
      };
    }

    case 'preacher_curl': {
      // Seated at 45° Scott preacher bench, upper arms braced forward at -0.78 rad
      return {
        rootY: -0.28,
        torsoPitch: 0.18,
        leftShoulderX: -0.78,
        rightShoulderX: -0.78,
        leftShoulderZ: -0.10,
        rightShoulderZ: 0.10,
        leftElbowX: lerp(-0.18, -2.08, p),
        rightElbowX: lerp(-0.18, -2.08, p),
        leftForearmY: -1.35,
        rightForearmY: 1.35,
        leftHipX: -1.48,
        rightHipX: -1.48,
        leftHipZ: 0.14,
        rightHipZ: -0.14,
        leftKneeX: 1.48,
        rightKneeX: 1.48,
      };
    }

    case 'hammer_curl': {
      return {
        rootY: 0,
        torsoPitch: 0.02,
        leftShoulderX: -0.08,
        rightShoulderX: -0.08,
        leftShoulderZ: -0.12,
        rightShoulderZ: 0.12,
        leftElbowX: lerp(-0.12, -2.18, p),
        rightElbowX: lerp(-0.12, -2.18, p),
        leftForearmY: 0, // neutral hammer grip
        rightForearmY: 0,
        leftHipX: -0.04,
        rightHipX: -0.04,
        leftHipZ: 0.12,
        rightHipZ: -0.12,
        leftKneeX: 0.08,
        rightKneeX: 0.08,
      };
    }

    default:
      return null;
  }
}

/**
 * Evaluates dedicated, biomechanically exact 2D side/front skeletons + equipment geometry
 * for all core gym/calisthenics archetypes so 2D and 3D match 100% (angles, posture, equipment).
 */
function evaluateDedicated2DFrame(
  spec: BiomechanicalExerciseSpec,
  t01: number,
  phase: BiomechanicalPhaseSpec
): EnhancedKinematic2DFrame | null {
  const p = pingPong(t01);
  const a = spec.archetype;
  const eq = spec.equipment;
  const baseMeta = {
    benchAngleDeg: eq.benchAngleDeg,
    equipmentSceneType: eq.sceneType,
    implementType: eq.implement,
    pulleyHeight: eq.pulleyHeight,
    phaseId: phase.id,
  };

  switch (a) {
    case 'bench_press': {
      // Flat 0° bench, supine horizontal, barbell/dumbbells moving vertically over chest
      const pressY = lerp(52, 82, p);
      const skel = mirrorSide({
        head: { x: 60, y: 88 },
        neck: { x: 70, y: 92 },
        shoulder: { x: 78, y: 94 },
        elbow: { x: lerp(80, 74, p), y: lerp(72, 102, p) },
        wrist: { x: 82, y: pressY },
        pelvis: { x: 120, y: 94 },
        knee: { x: 148, y: 96 },
        ankle: { x: 152, y: 130 },
        foot: { x: 164, y: 132 },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: 'bench',
        cameraView: 'side',
        phaseLabel: phase.label,
        cueText: eq.label,
        benchRect: { x: 52, y: 98, w: 80, h: 10 },
        barbellCenter: eq.implement === 'barbell' || eq.implement === 'ez_bar' ? skel.wristNear : undefined,
        dumbbellCenters: eq.implement === 'dumbbells' ? [skel.wristNear] : undefined,
        trajectoryArrow: { x1: 82, y1: 84, x2: 82, y2: 46 },
        activeJointPoints: [skel.shoulderNear, skel.elbowNear],
      };
    }

    case 'bench_press_incline': {
      // Exact inclined backrest at 30° / 35° / 45°!
      const deg = eq.benchAngleDeg ?? 35;
      const rad = (deg * Math.PI) / 180;
      const seat = { x: 112, y: 102 };
      const torsoLen = 40;
      const neck = { x: seat.x - Math.cos(rad) * torsoLen, y: seat.y - Math.sin(rad) * torsoLen };
      const head = { x: neck.x - Math.cos(rad) * 11, y: neck.y - Math.sin(rad) * 11 };
      const shoulder = { x: seat.x - Math.cos(rad) * 32, y: seat.y - Math.sin(rad) * 32 };
      const wristTop = { x: shoulder.x + 8, y: shoulder.y - 42 };
      const wristBot = { x: shoulder.x + 6, y: shoulder.y - 12 };
      const wrist = { x: lerp(wristTop.x, wristBot.x, p), y: lerp(wristTop.y, wristBot.y, p) };
      const elbow = {
        x: lerp(shoulder.x + 4, shoulder.x - 10, p),
        y: lerp(shoulder.y - 20, shoulder.y + 8, p),
      };
      const skel = mirrorSide({
        head,
        neck,
        shoulder,
        elbow,
        wrist,
        pelvis: seat,
        knee: { x: 144, y: 100 },
        ankle: { x: 148, y: 130 },
        foot: { x: 160, y: 132 },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: 'bench',
        cameraView: 'side',
        phaseLabel: `${phase.label} · Respaldo ${deg}°`,
        cueText: eq.label,
        reclinedBackrest: {
          x1: seat.x - Math.cos(rad) * 52,
          y1: seat.y - Math.sin(rad) * 52 + 8,
          x2: seat.x + 4,
          y2: seat.y + 8,
          angleDeg: deg,
        },
        barbellCenter: eq.implement === 'barbell' ? wrist : undefined,
        dumbbellCenters: eq.implement === 'dumbbells' ? [wrist] : undefined,
        trajectoryArrow: { x1: wristBot.x, y1: wristBot.y, x2: wristTop.x, y2: wristTop.y },
        activeJointPoints: [shoulder, elbow],
      };
    }

    case 'bench_press_decline': {
      // Head lower than pelvis (-15° decline bench)
      const wristTop = { x: 84, y: 54 };
      const wristBot = { x: 84, y: 86 };
      const wrist = { x: 84, y: lerp(wristTop.y, wristBot.y, p) };
      const skel = mirrorSide({
        head: { x: 56, y: 102 },
        neck: { x: 66, y: 98 },
        shoulder: { x: 76, y: 95 },
        elbow: { x: lerp(80, 72, p), y: lerp(74, 108, p) },
        wrist,
        pelvis: { x: 118, y: 84 },
        knee: { x: 146, y: 78 },
        ankle: { x: 158, y: 106 },
        foot: { x: 168, y: 106 },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: 'bench',
        cameraView: 'side',
        phaseLabel: `${phase.label} · Declinado -15°`,
        cueText: eq.label,
        declineBench: { x1: 48, y1: 108, x2: 142, y2: 84 },
        barbellCenter: eq.implement === 'barbell' ? wrist : undefined,
        dumbbellCenters: eq.implement === 'dumbbells' ? [wrist] : undefined,
        trajectoryArrow: { x1: 84, y1: 88, x2: 84, y2: 50 },
        activeJointPoints: [skel.shoulderNear, skel.elbowNear],
      };
    }

    case 'bench_dips': {
      const drop = p * 22;
      const skel = mirrorSide({
        head: { x: 96, y: 50 + drop },
        neck: { x: 96, y: 60 + drop },
        shoulder: { x: 96, y: 66 + drop },
        elbow: { x: lerp(84, 72, p), y: lerp(82 + drop, 78 + drop, p) },
        wrist: { x: 80, y: 96 },
        pelvis: { x: 100, y: 96 + drop },
        knee: { x: 138, y: 110 + drop * 0.4 },
        ankle: { x: 174, y: 126 },
        foot: { x: 180, y: 120 },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: 'bench',
        cameraView: 'side',
        phaseLabel: phase.label,
        cueText: 'Manos apoyadas en borde de banco plano',
        benchRect: { x: 40, y: 96, w: 46, h: 10 },
        trajectoryArrow: { x1: 100, y1: 118, x2: 100, y2: 88 },
        activeJointPoints: [skel.shoulderNear, skel.elbowNear],
      };
    }

    case 'pushup_incline': {
      const drop = p * 16;
      const skel = mirrorSide({
        head: { x: 64, y: 52 + drop },
        neck: { x: 74, y: 60 + drop },
        shoulder: { x: 82, y: 66 + drop },
        elbow: { x: lerp(78, 92, p), y: lerp(82 + drop * 0.5, 86 + drop * 0.5, p) },
        wrist: { x: 74, y: 96 },
        pelvis: { x: 122, y: 92 + drop * 0.55 },
        knee: { x: 152, y: 110 + drop * 0.25 },
        ankle: { x: 180, y: 128 },
        foot: { x: 184, y: 132 },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: 'bench',
        cameraView: 'side',
        phaseLabel: phase.label,
        cueText: 'Manos elevadas sobre banco · Cuerpo en bloque',
        benchRect: { x: 40, y: 96, w: 44, h: 10 },
        activeJointPoints: [skel.shoulderNear, skel.elbowNear],
      };
    }

    case 'pushup_decline': {
      const drop = p * 18;
      const skel = mirrorSide({
        head: { x: 56, y: 94 + drop },
        neck: { x: 66, y: 98 + drop },
        shoulder: { x: 74, y: 100 + drop },
        elbow: { x: lerp(74, 88, p), y: lerp(114 + drop * 0.5, 108 + drop * 0.6, p) },
        wrist: { x: 74, y: 130 },
        pelvis: { x: 118, y: 94 + drop * 0.5 },
        knee: { x: 150, y: 92 + drop * 0.2 },
        ankle: { x: 174, y: 92 },
        foot: { x: 178, y: 96 },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: 'bench',
        cameraView: 'side',
        phaseLabel: phase.label,
        cueText: 'Pies elevados en banco · Mayor énfasis clavicular',
        benchRect: { x: 156, y: 96, w: 42, h: 10 },
        activeJointPoints: [skel.shoulderNear, skel.elbowNear],
      };
    }

    case 'barbell_row': {
      // Hinged 45° forward with BARBELL (never cable!)
      const wrist = { x: lerp(128, 114, p), y: lerp(112, 78, p) };
      const skel = mirrorSide({
        head: { x: 142, y: 50 },
        neck: { x: 132, y: 56 },
        shoulder: { x: 124, y: 60 },
        elbow: { x: lerp(126, 98, p), y: lerp(86, 56, p) },
        wrist,
        pelvis: { x: 88, y: 78 },
        knee: { x: 102, y: 106 },
        ankle: { x: 96, y: 130 },
        foot: { x: 108, y: 132 },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: 'barbell',
        cameraView: 'side',
        phaseLabel: `${phase.label} · Bisagra 45°`,
        cueText: 'Barra recta hacia el ombligo · Columna neutra',
        barbellCenter: wrist,
        trajectoryArrow: { x1: 128, y1: 114, x2: 112, y2: 76 },
        activeJointPoints: [skel.shoulderNear, skel.elbowNear],
      };
    }

    case 'seated_cable_row': {
      // Seated upright facing low pulley tower on right!
      const wrist = { x: lerp(144, 96, p), y: lerp(82, 86, p) };
      const skel = mirrorSide({
        head: { x: 82, y: 42 },
        neck: { x: 82, y: 52 },
        shoulder: { x: 82, y: 58 },
        elbow: { x: lerp(114, 66, p), y: lerp(72, 84, p) },
        wrist,
        pelvis: { x: 84, y: 98 },
        knee: { x: 124, y: 96 },
        ankle: { x: 158, y: 106 },
        foot: { x: 162, y: 96 },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: 'cable',
        cameraView: 'side',
        phaseLabel: phase.label,
        cueText: 'Sentado en polea baja · Retracción escapular',
        benchRect: { x: 64, y: 102, w: 46, h: 10 },
        pulleyAnchor: { x: 192, y: 92 },
        cableTargets: [wrist],
        trajectoryArrow: { x1: 146, y1: 82, x2: 94, y2: 86 },
        activeJointPoints: [skel.shoulderNear, skel.elbowNear],
      };
    }

    case 'one_arm_db_row': {
      // Left hand supported on flat bench, right arm pulling dumbbell
      const wrist = { x: lerp(124, 108, p), y: lerp(114, 78, p) };
      const skel = mirrorSide({
        head: { x: 142, y: 60 },
        neck: { x: 132, y: 64 },
        shoulder: { x: 124, y: 66 },
        elbow: { x: lerp(124, 96, p), y: lerp(90, 56, p) },
        wrist,
        farArm: {
          elbow: { x: 128, y: 82 },
          wrist: { x: 128, y: 96 },
        },
        pelvis: { x: 84, y: 74 },
        knee: { x: 96, y: 102 },
        ankle: { x: 86, y: 130 },
        foot: { x: 98, y: 132 },
        farLeg: {
          knee: { x: 82, y: 96 },
          ankle: { x: 58, y: 96 },
          foot: { x: 54, y: 100 },
        },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: 'dumbbells',
        cameraView: 'side',
        phaseLabel: phase.label,
        cueText: 'Unilateral apoyado en banco · Mancuerna a la cadera',
        benchRect: { x: 54, y: 98, w: 84, h: 10 },
        dumbbellCenters: [wrist],
        trajectoryArrow: { x1: 124, y1: 114, x2: 106, y2: 76 },
        activeJointPoints: [skel.shoulderNear, skel.elbowNear],
      };
    }

    case 'inverted_row':
    case 'inverted_row_rings': {
      // Supine rigid body under low bar/rings pulling chest up!
      const lift = p * 28;
      const barY = 58;
      const skel = mirrorSide({
        head: { x: 64, y: 94 - lift },
        neck: { x: 74, y: 98 - lift },
        shoulder: { x: 82, y: 100 - lift },
        elbow: { x: lerp(82, 72, p), y: lerp(78 - lift * 0.5, 92 - lift, p) },
        wrist: { x: 84, y: barY },
        pelvis: { x: 122, y: 108 - lift * 0.65 },
        knee: { x: 154, y: 118 - lift * 0.3 },
        ankle: { x: 184, y: 128 },
        foot: { x: 188, y: 120 },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: a === 'inverted_row_rings' ? 'rings' : 'high_bar',
        cameraView: 'side',
        phaseLabel: phase.label,
        cueText: a === 'inverted_row_rings' ? 'Anillas bajas · Pecho a manos en bloque' : 'Barra baja · Remo invertido en bloque',
        lowBarY: a === 'inverted_row' ? barY : undefined,
        ringCenters: a === 'inverted_row_rings' ? [{ x: 84, y: barY }, { x: 92, y: barY }] : undefined,
        trajectoryArrow: { x1: 82, y1: 102, x2: 82, y2: 68 },
        activeJointPoints: [skel.shoulderNear, skel.elbowNear],
      };
    }

    case 'face_pull': {
      // Standing upright facing high pulley tower on right, pulling rope toward face
      const wrist = { x: lerp(142, 98, p), y: lerp(42, 38, p) };
      const skel = mirrorSide({
        head: { x: 88, y: 36 },
        neck: { x: 88, y: 46 },
        shoulder: { x: 88, y: 52 },
        elbow: { x: lerp(116, 74, p), y: lerp(48, 44, p) },
        wrist,
        pelvis: { x: 88, y: 86 },
        knee: { x: 96, y: 108 },
        ankle: { x: 92, y: 130 },
        foot: { x: 104, y: 132 },
        farLeg: { knee: { x: 78, y: 108 }, ankle: { x: 74, y: 130 }, foot: { x: 86, y: 132 } },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: 'cable',
        cameraView: 'side',
        phaseLabel: phase.label,
        cueText: 'Polea alta · Cuerda hacia la frente con rotación externa',
        pulleyAnchor: { x: 192, y: 34 },
        cableTargets: [wrist],
        trajectoryArrow: { x1: 146, y1: 42, x2: 96, y2: 38 },
        activeJointPoints: [skel.shoulderNear, skel.elbowNear],
      };
    }

    case 'leg_press_45': {
      // Reclined 45° sled machine pushing footplate diagonally up/right!
      const push = 1 - p; // p=0 extended, p=1 bent deep
      const footX = lerp(128, 162, push);
      const footY = lerp(80, 46, push);
      const skel = mirrorSide({
        head: { x: 54, y: 66 },
        neck: { x: 62, y: 74 },
        shoulder: { x: 68, y: 80 },
        elbow: { x: 80, y: 96 },
        wrist: { x: 94, y: 104 },
        pelvis: { x: 94, y: 106 },
        knee: { x: lerp(104, 130, push), y: lerp(78, 76, push) },
        ankle: { x: footX - 4, y: footY + 4 },
        foot: { x: footX, y: footY },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: 'machine',
        cameraView: 'side',
        phaseLabel: `${phase.label} · Carro 45°`,
        cueText: 'Prensa 45° · Pelvis firme en respaldo sin despegar lumbar',
        reclinedBackrest: { x1: 50, y1: 72, x2: 94, y2: 114, angleDeg: 45 },
        legPressSled: {
          footplateTop: { x: footX - 8, y: footY - 14 },
          footplateBottom: { x: footX + 12, y: footY + 6 },
          railStart: { x: 116, y: 104 },
          railEnd: { x: 178, y: 42 },
        },
        trajectoryArrow: { x1: 126, y1: 82, x2: 164, y2: 44 },
        activeJointPoints: [skel.kneeNear, skel.pelvis],
      };
    }

    case 'hack_squat': {
      // Back supported on 45° carriage sliding down/up
      const drop = p * 26;
      const skel = mirrorSide({
        head: { x: 84 - drop * 0.55, y: 36 + drop * 0.85 },
        neck: { x: 86 - drop * 0.55, y: 46 + drop * 0.85 },
        shoulder: { x: 88 - drop * 0.55, y: 52 + drop * 0.85 },
        elbow: { x: 96 - drop * 0.55, y: 66 + drop * 0.85 },
        wrist: { x: 94 - drop * 0.55, y: 54 + drop * 0.85 },
        pelvis: { x: 102 - drop * 0.55, y: 80 + drop * 0.85 },
        knee: { x: lerp(118, 134, p), y: lerp(102, 100, p) },
        ankle: { x: 132, y: 126 },
        foot: { x: 144, y: 122 },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: 'machine',
        cameraView: 'side',
        phaseLabel: `${phase.label} · Trineo 45°`,
        cueText: 'Hack Squat · Espalda pegada al carro',
        reclinedBackrest: { x1: 74 - drop * 0.55, y1: 42 + drop * 0.85, x2: 96 - drop * 0.55, y2: 88 + drop * 0.85, angleDeg: 45 },
        trajectoryArrow: { x1: 80, y1: 68, x2: 98, y2: 36 },
        activeJointPoints: [skel.kneeNear, skel.pelvis],
      };
    }

    case 'pistol_squat': {
      const drop = p * 34;
      const skel = mirrorSide({
        head: { x: 100 + p * 8, y: 34 + drop },
        neck: { x: 98 + p * 6, y: 44 + drop },
        shoulder: { x: 98 + p * 6, y: 50 + drop },
        elbow: { x: 124 + p * 8, y: 54 + drop },
        wrist: { x: 148 + p * 8, y: 54 + drop },
        pelvis: { x: 94 - p * 8, y: 82 + drop },
        knee: { x: 104 + p * 14, y: 106 + drop * 0.25 },
        ankle: { x: 100, y: 130 },
        foot: { x: 112, y: 132 },
        farLeg: {
          knee: { x: 124 + p * 6, y: 88 + drop * 0.85 },
          ankle: { x: 158 + p * 6, y: 90 + drop * 0.85 },
          foot: { x: 164 + p * 6, y: 84 + drop * 0.85 },
        },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: 'floor_mat',
        cameraView: 'side',
        phaseLabel: phase.label,
        cueText: 'Unilateral · Pierna libre extendida al frente',
        trajectoryArrow: { x1: 96, y1: 114, x2: 96, y2: 76 },
        activeJointPoints: [skel.kneeNear, skel.pelvis],
      };
    }

    case 'front_squat':
    case 'goblet_squat':
    case 'overhead_squat': {
      const drop = p * 32;
      const isOverhead = a === 'overhead_squat';
      const isFront = a === 'front_squat';
      const wrist = isOverhead
        ? { x: 106, y: 16 + drop }
        : isFront
          ? { x: 112, y: 50 + drop }
          : { x: 122, y: 64 + drop };
      const elbow = isOverhead
        ? { x: 106, y: 34 + drop }
        : isFront
          ? { x: 132, y: 54 + drop }
          : { x: 114, y: 74 + drop };
      const skel = mirrorSide({
        head: { x: 106, y: 34 + drop },
        neck: { x: 106, y: 44 + drop },
        shoulder: { x: 106, y: 50 + drop },
        elbow,
        wrist,
        pelvis: { x: 104 - p * 16, y: 82 + drop },
        knee: { x: 108 + p * 18, y: 106 + drop * 0.2 },
        ankle: { x: 104, y: 130 },
        foot: { x: 116, y: 132 },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: eq.implement === 'barbell' ? 'barbell' : eq.implement === 'kettlebell' ? 'kettlebell' : 'dumbbells',
        cameraView: 'side',
        phaseLabel: phase.label,
        cueText: eq.label,
        barbellCenter: eq.implement === 'barbell' ? wrist : undefined,
        kettlebellPos: eq.implement === 'kettlebell' ? wrist : undefined,
        dumbbellCenters: eq.implement === 'dumbbells' ? [wrist] : undefined,
        trajectoryArrow: { x1: wrist.x, y1: wrist.y + 18, x2: wrist.x, y2: wrist.y - 12 },
        activeJointPoints: [skel.kneeNear, skel.pelvis],
      };
    }

    case 'bulgarian_split_squat': {
      const drop = p * 26;
      const skel = mirrorSide({
        head: { x: 114, y: 34 + drop },
        neck: { x: 112, y: 44 + drop },
        shoulder: { x: 112, y: 50 + drop },
        elbow: { x: 112, y: 74 + drop },
        wrist: { x: 114, y: 94 + drop },
        pelvis: { x: 108, y: 82 + drop },
        knee: { x: 132 + p * 6, y: 104 + drop * 0.3 },
        ankle: { x: 132, y: 130 },
        foot: { x: 144, y: 132 },
        farLeg: {
          knee: { x: 96, y: 106 + drop * 0.7 },
          ankle: { x: 68, y: 96 },
          foot: { x: 60, y: 96 },
        },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: 'bench',
        cameraView: 'side',
        phaseLabel: phase.label,
        cueText: 'Pie trasero elevado en banco · Rodilla delantera estable',
        benchRect: { x: 36, y: 98, w: 38, h: 10 },
        dumbbellCenters: eq.implement === 'dumbbells' ? [skel.wristNear] : undefined,
        barbellCenter: eq.implement === 'barbell' ? skel.shoulderNear : undefined,
        trajectoryArrow: { x1: 110, y1: 108, x2: 110, y2: 74 },
        activeJointPoints: [skel.kneeNear, skel.pelvis],
      };
    }

    case 'overhead_lunge': {
      const drop = p * 24;
      const skel = mirrorSide({
        head: { x: 108, y: 36 + drop },
        neck: { x: 108, y: 46 + drop },
        shoulder: { x: 108, y: 52 + drop },
        elbow: { x: 108, y: 32 + drop },
        wrist: { x: 108, y: 14 + drop },
        pelvis: { x: 108, y: 84 + drop },
        knee: { x: 136, y: 104 + drop * 0.3 },
        ankle: { x: 136, y: 130 },
        foot: { x: 148, y: 132 },
        farLeg: {
          knee: { x: 84, y: 108 + drop * 0.75 },
          ankle: { x: 66, y: 130 },
          foot: { x: 74, y: 132 },
        },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: 'barbell',
        cameraView: 'side',
        phaseLabel: phase.label,
        cueText: 'Barra bloqueada sobre la cabeza · Zancada estable',
        barbellCenter: skel.wristNear,
        activeJointPoints: [skel.kneeNear, skel.shoulderNear],
      };
    }

    case 'sumo_deadlift': {
      const drop = p * 24;
      const skel: Kinematic2DSkeleton = {
        head: { x: 110, y: 34 + drop },
        neck: { x: 110, y: 44 + drop },
        pelvis: { x: 110, y: 82 + drop },
        shoulderNear: { x: 96, y: 50 + drop },
        elbowNear: { x: 98, y: 74 + drop },
        wristNear: { x: 100, y: 98 + drop },
        shoulderFar: { x: 124, y: 50 + drop },
        elbowFar: { x: 122, y: 74 + drop },
        wristFar: { x: 120, y: 98 + drop },
        kneeNear: { x: 82 - p * 8, y: 104 + drop * 0.25 },
        ankleNear: { x: 72, y: 130 },
        footNear: { x: 64, y: 132 },
        kneeFar: { x: 138 + p * 8, y: 104 + drop * 0.25 },
        ankleFar: { x: 148, y: 130 },
        footFar: { x: 156, y: 132 },
      };
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: 'barbell',
        cameraView: 'front',
        phaseLabel: phase.label,
        cueText: 'Postura Sumo amplia · Brazos por dentro de rodillas',
        barbellCenter: { x: 110, y: 98 + drop },
        trajectoryArrow: { x1: 110, y1: 120, x2: 110, y2: 86 },
        activeJointPoints: [skel.pelvis, skel.kneeNear],
      };
    }

    case 'hex_bar_deadlift':
    case 'rdl_hinge': {
      const isHex = a === 'hex_bar_deadlift';
      const drop = isHex ? p * 24 : p * 10;
      const hingeX = isHex ? p * 16 : p * 34;
      const skel = mirrorSide({
        head: { x: 106 + hingeX, y: 34 + drop + (isHex ? 6 : 24) * p },
        neck: { x: 106 + hingeX * 0.85, y: 44 + drop + (isHex ? 5 : 20) * p },
        shoulder: { x: 106 + hingeX * 0.72, y: 50 + drop + (isHex ? 4 : 18) * p },
        elbow: { x: 106 + hingeX * 0.65, y: 74 + drop + (isHex ? 8 : 22) * p },
        wrist: { x: 106 + hingeX * 0.6, y: 98 + drop + (isHex ? 12 : 22) * p },
        pelvis: { x: 104 - p * (isHex ? 14 : 20), y: 82 + drop },
        knee: { x: 108 + p * (isHex ? 12 : 2), y: 106 + drop * 0.2 },
        ankle: { x: 104, y: 130 },
        foot: { x: 116, y: 132 },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: eq.implement === 'dumbbells' ? 'dumbbells' : 'barbell',
        cameraView: 'side',
        phaseLabel: phase.label,
        cueText: isHex ? 'Barra hexagonal · Tronco más erguido' : 'RDL · Bisagra pura con rodilla semirrígida',
        barbellCenter: eq.implement !== 'dumbbells' ? skel.wristNear : undefined,
        dumbbellCenters: eq.implement === 'dumbbells' ? [skel.wristNear] : undefined,
        trajectoryArrow: { x1: skel.wristNear.x, y1: 122, x2: skel.wristNear.x, y2: 84 },
        activeJointPoints: [skel.pelvis],
      };
    }

    case 'seated_leg_curl': {
      // Seated upright curling legs underneath seat (NEVER prone!)
      const ankle = { x: lerp(172, 118, p), y: lerp(96, 128, p) };
      const skel = mirrorSide({
        head: { x: 82, y: 40 },
        neck: { x: 82, y: 50 },
        shoulder: { x: 82, y: 56 },
        elbow: { x: 84, y: 78 },
        wrist: { x: 100, y: 92 },
        pelvis: { x: 88, y: 94 },
        knee: { x: 130, y: 94 },
        ankle,
        foot: { x: ankle.x + 8, y: ankle.y + 2 },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: 'machine',
        cameraView: 'side',
        phaseLabel: phase.label,
        cueText: 'Sentado en máquina · Flexión de rodilla bajo el asiento',
        benchRect: { x: 70, y: 98, w: 62, h: 10 },
        trajectoryArrow: { x1: 168, y1: 100, x2: 124, y2: 128 },
        activeJointPoints: [skel.kneeNear],
      };
    }

    case 'nordic_curl': {
      // Kneeling upright, hinging body straight forward from knees
      const leanRad = lerp(0.1, 1.12, p);
      const knee = { x: 122, y: 128 };
      const pelvis = { x: knee.x - Math.sin(leanRad) * 32, y: knee.y - Math.cos(leanRad) * 32 };
      const shoulder = { x: pelvis.x - Math.sin(leanRad) * 34, y: pelvis.y - Math.cos(leanRad) * 34 };
      const neck = { x: shoulder.x - Math.sin(leanRad) * 6, y: shoulder.y - Math.cos(leanRad) * 6 };
      const head = { x: neck.x - Math.sin(leanRad) * 10, y: neck.y - Math.cos(leanRad) * 10 };
      const skel = mirrorSide({
        head,
        neck,
        shoulder,
        elbow: { x: shoulder.x - 10, y: shoulder.y + 18 },
        wrist: { x: shoulder.x - 18, y: shoulder.y + 34 },
        pelvis,
        knee,
        ankle: { x: 158, y: 128 },
        foot: { x: 162, y: 122 },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: 'floor_mat',
        cameraView: 'side',
        phaseLabel: phase.label,
        cueText: 'De rodillas · Excéntrica lenta de isquiotibiales sin doblar cadera',
        activeJointPoints: [knee],
      };
    }

    case 'seated_calf_raise': {
      const heelLift = p * 10;
      const skel = mirrorSide({
        head: { x: 84, y: 40 },
        neck: { x: 84, y: 50 },
        shoulder: { x: 84, y: 56 },
        elbow: { x: 94, y: 78 },
        wrist: { x: 124, y: 86 - heelLift * 0.5 },
        pelvis: { x: 88, y: 94 },
        knee: { x: 132, y: 92 - heelLift },
        ankle: { x: 132, y: 128 - heelLift },
        foot: { x: 146, y: 130 },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: 'machine',
        cameraView: 'side',
        phaseLabel: phase.label,
        cueText: 'Sentado · Énfasis en sóleo con pausa arriba y abajo',
        benchRect: { x: 70, y: 98, w: 46, h: 10 },
        activeJointPoints: [skel.ankleNear],
      };
    }

    case 'landmine_press': {
      // Diagonal 45° forward/upward bar anchored at floor pivot on right!
      const pivot = { x: 174, y: 130 };
      const wrist = { x: lerp(110, 146, p), y: lerp(58, 22, p) };
      const skel = mirrorSide({
        head: { x: 88, y: 36 },
        neck: { x: 88, y: 46 },
        shoulder: { x: 88, y: 52 },
        elbow: { x: lerp(90, 118, p), y: lerp(72, 36, p) },
        wrist,
        pelvis: { x: 86, y: 84 },
        knee: { x: 100, y: 108 },
        ankle: { x: 98, y: 130 },
        foot: { x: 110, y: 132 },
        farLeg: { knee: { x: 74, y: 108 }, ankle: { x: 66, y: 130 }, foot: { x: 78, y: 132 } },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: 'barbell',
        cameraView: 'side',
        phaseLabel: phase.label,
        cueText: 'Barra en Landmine · Empuje diagonal unilateral a 45°',
        landminePivot: pivot,
        trajectoryArrow: { x1: 110, y1: 58, x2: 148, y2: 20 },
        activeJointPoints: [skel.shoulderNear, skel.elbowNear],
      };
    }

    case 'overhead_press_seated': {
      const wrist = { x: 94, y: lerp(52, 16, p) };
      const skel = mirrorSide({
        head: { x: 92, y: 40 },
        neck: { x: 92, y: 50 },
        shoulder: { x: 92, y: 56 },
        elbow: { x: lerp(96, 94, p), y: lerp(74, 34, p) },
        wrist,
        pelvis: { x: 96, y: 96 },
        knee: { x: 134, y: 96 },
        ankle: { x: 136, y: 130 },
        foot: { x: 148, y: 132 },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: 'bench',
        cameraView: 'side',
        phaseLabel: phase.label,
        cueText: eq.label,
        reclinedBackrest: { x1: 80, y1: 42, x2: 86, y2: 100, angleDeg: 75 },
        barbellCenter: eq.implement === 'barbell' ? wrist : undefined,
        dumbbellCenters: eq.implement === 'dumbbells' ? [wrist] : undefined,
        trajectoryArrow: { x1: 94, y1: 54, x2: 94, y2: 16 },
        activeJointPoints: [skel.shoulderNear, skel.elbowNear],
      };
    }

    case 'french_press': {
      // Supine on 0° bench, upper arms vertical, elbows flexing toward forehead
      const shoulder = { x: 80, y: 94 };
      const elbow = { x: 78, y: 66 };
      const wrist = { x: lerp(78, 52, p), y: lerp(38, 72, p) };
      const skel = mirrorSide({
        head: { x: 60, y: 88 },
        neck: { x: 70, y: 92 },
        shoulder,
        elbow,
        wrist,
        pelvis: { x: 122, y: 94 },
        knee: { x: 150, y: 96 },
        ankle: { x: 152, y: 130 },
        foot: { x: 164, y: 132 },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: 'bench',
        cameraView: 'side',
        phaseLabel: phase.label,
        cueText: 'Supino en banco plano · Codos fijos apuntando al techo',
        benchRect: { x: 52, y: 98, w: 80, h: 10 },
        barbellCenter: eq.implement !== 'dumbbells' ? wrist : undefined,
        dumbbellCenters: eq.implement === 'dumbbells' ? [wrist] : undefined,
        trajectoryArrow: { x1: 54, y1: 72, x2: 78, y2: 38 },
        activeJointPoints: [elbow],
      };
    }

    case 'triceps_overhead': {
      // Standing upright, upper arms raised straight overhead, extending forearms up
      const shoulder = { x: 106, y: 52 };
      const elbow = { x: 104, y: 26 };
      const wrist = { x: lerp(104, 82, p), y: lerp(8, 38, p) };
      const skel = mirrorSide({
        head: { x: 106, y: 36 },
        neck: { x: 106, y: 46 },
        shoulder,
        elbow,
        wrist,
        pelvis: { x: 106, y: 84 },
        knee: { x: 108, y: 108 },
        ankle: { x: 106, y: 130 },
        foot: { x: 118, y: 132 },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: eq.implement === 'dumbbells' ? 'dumbbells' : 'cable',
        cameraView: 'side',
        phaseLabel: phase.label,
        cueText: 'Brazos sobre la cabeza · Estiramiento completo cabeza larga tríceps',
        pulleyAnchor: eq.pulleyHeight === 'low' ? { x: 52, y: 116 } : undefined,
        cableTargets: eq.pulleyHeight === 'low' ? [wrist] : undefined,
        dumbbellCenters: eq.implement === 'dumbbells' ? [wrist] : undefined,
        trajectoryArrow: { x1: 84, y1: 38, x2: 104, y2: 10 },
        activeJointPoints: [elbow],
      };
    }

    case 'preacher_curl': {
      // Seated at 45° Scott preacher bench, upper arm resting on angled pad!
      const shoulder = { x: 96, y: 56 };
      const elbow = { x: 120, y: 74 };
      const wrist = { x: lerp(144, 114, p), y: lerp(90, 52, p) };
      const skel = mirrorSide({
        head: { x: 96, y: 38 },
        neck: { x: 96, y: 48 },
        shoulder,
        elbow,
        wrist,
        pelvis: { x: 84, y: 96 },
        knee: { x: 118, y: 104 },
        ankle: { x: 116, y: 130 },
        foot: { x: 128, y: 132 },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: 'bench',
        cameraView: 'side',
        phaseLabel: phase.label,
        cueText: 'Banco predicador 45° · Brazos fijos sobre el soporte',
        preacherPad: { x1: 108, y1: 62, x2: 126, y2: 86, seatX: 70, seatY: 98 },
        barbellCenter: eq.implement !== 'dumbbells' ? wrist : undefined,
        dumbbellCenters: eq.implement === 'dumbbells' ? [wrist] : undefined,
        trajectoryArrow: { x1: 144, y1: 88, x2: 114, y2: 52 },
        activeJointPoints: [elbow],
      };
    }

    default:
      return null;
  }
}

/**
 * Layer 2 — Shared Kinematic Core (Single Source of Truth for 2D & 3D).
 * Both Kinematic2DCanvasSvg and AlbaMascot3D consume this exact evaluator at phase `t ∈ [0, 1]`.
 */
export function evaluateUnifiedKinematicState(
  spec: BiomechanicalExerciseSpec,
  t01: number
): UnifiedKinematicState {
  const t = clamp01(t01);
  const phase = resolveActivePhase(spec, t);
  const excursion = pingPong(t);

  // 1. Evaluate 3D joints (dedicated exact kinematics first, else extended dedicated, else unified synthesizer)
  const dedicated3D =
    evaluateDedicated3DPose(spec, t) ?? evaluateExtendedDedicated3DPose(spec, t);
  const joints3D: UnifiedJointPose3D =
    dedicated3D ?? synthesize3DAnimationFromBiomechanics(spec.interpreted).evaluatePose(t);

  // 2. Evaluate 3D equipment state synchronized with exact spec + excursion
  const equipment3D: UnifiedEquipmentState3D = {
    sceneType: spec.equipment.sceneType,
    implement: spec.equipment.implement,
    benchAngleDeg: spec.equipment.benchAngleDeg,
    pulleyHeight: spec.equipment.pulleyHeight,
    gripOrientation: spec.equipment.gripOrientation,
    gripWidth: spec.equipment.gripWidth,
    excursion,
    unilateral: spec.isUnilateral,
  };

  // 3. Evaluate 2D frame (dedicated exact kinematics first, else extended dedicated, else unified 2D synthesizer enriched with equipment metadata)
  const dedicated2D =
    evaluateDedicated2DFrame(spec, t, phase) ??
    evaluateExtendedDedicated2DFrame(spec, t, phase);
  let frame2D: EnhancedKinematic2DFrame;
  if (dedicated2D) {
    frame2D = dedicated2D;
  } else {
    const base2D = evaluateUnified2DFrame(spec.interpreted, t);
    const eq = spec.equipment;
    const pulleyAnchor: Point2D | undefined =
      eq.pulleyHeight === 'high'
        ? { x: 186, y: 20 }
        : eq.pulleyHeight === 'mid'
          ? { x: 186, y: 66 }
          : eq.pulleyHeight === 'low'
            ? { x: 186, y: 114 }
            : undefined;
    const parallettePads: Point2D[] | undefined =
      eq.sceneType === 'parallettes'
        ? [base2D.skeleton.wristNear, base2D.skeleton.wristFar]
        : undefined;
    const benchRect =
      base2D.benchRect ??
      (eq.sceneType === 'flat_bench_0'
        ? { x: 56, y: 102, w: 84, h: 10 }
        : undefined);
    const boxRect =
      base2D.boxRect ??
      (eq.sceneType === 'box_platform'
        ? { x: 132, y: 94, w: 48, h: 38 }
        : undefined);
    const wallX =
      base2D.wallX ??
      (eq.sceneType === 'wall' ? 168 : undefined);
    const ringCenters =
      base2D.ringCenters ??
      (eq.sceneType === 'rings'
        ? [base2D.skeleton.wristNear, base2D.skeleton.wristFar]
        : undefined);
    const highBarY =
      base2D.highBarY ??
      (eq.sceneType === 'high_bar' ? Math.min(base2D.skeleton.wristNear.y, 24) : undefined);

    frame2D = {
      ...base2D,
      benchRect,
      boxRect,
      wallX,
      ringCenters,
      highBarY,
      parallettePads,
      benchAngleDeg: eq.benchAngleDeg,
      equipmentSceneType: eq.sceneType,
      implementType: eq.implement,
      pulleyHeight: eq.pulleyHeight,
      pulleyAnchor: base2D.cameraView === 'side' ? pulleyAnchor : undefined,
      cableTargets:
        base2D.cameraView === 'side' && pulleyAnchor ? [base2D.skeleton.wristNear] : undefined,
      dumbbellCenters:
        eq.implement === 'dumbbells' && !base2D.barbellCenter
          ? [base2D.skeleton.wristNear]
          : undefined,
      phaseId: phase.id,
      phaseLabel: base2D.phaseLabel || phase.label,
      cueText: base2D.cueText || eq.label,
    };
  }

  const isVerifiedForAnimation =
    spec.validationStatus === 'validated' &&
    spec.openReference?.agreement !== 'pending_technical_validation' &&
    spec.openReference?.agreement !== 'conflict_detected';

  return {
    t,
    isVerifiedForAnimation,
    phase,
    spec,
    joints3D,
    equipment3D,
    frame2D,
  };
}

/**
 * Convenience helper to build the Brain Spec and immediately evaluate Kinematic Core at `t`.
 */
export function resolveAndEvaluateKinematics(
  input: WrittenTechniqueInput,
  t01: number,
  preInterpreted?: InterpretedBiomechanics
): UnifiedKinematicState {
  const spec = resolveBiomechanicalBrainSpec(input, preInterpreted);
  return evaluateUnifiedKinematicState(spec, t01);
}
