import type {
  BiomechanicalExerciseSpec,
  BiomechanicalPhaseSpec,
  EquipmentGeometrySpec,
} from './biomechanicalBrain';
import type { EnhancedKinematic2DFrame, UnifiedJointPose3D } from './kinematicCore';
import type { Kinematic2DSkeleton, Vec2 } from './unifiedKinematicSynthesizer';

type Point2D = Vec2;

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

function gripToForearmY(grip: EquipmentGeometrySpec['gripOrientation']): number {
  if (grip === 'supinated') return -1.35;
  if (grip === 'pronated') return 1.25;
  if (grip === 'neutral') return 0;
  return 0.45;
}

/**
 * Extended dedicated 3D joint kinematics for ALL 21 user-reported exercises plus every
 * newly separated dynamic calisthenics, gymnastics, strength, and conditioning archetype.
 */
export function evaluateExtendedDedicated3DPose(
  spec: BiomechanicalExerciseSpec,
  t01: number
): UnifiedJointPose3D | null {
  const p = pingPong(t01);
  const s = Math.sin(clamp01(t01) * Math.PI * 2);
  const breath = Math.sin(clamp01(t01) * Math.PI * 2) * 0.015;
  const a = spec.archetype;
  const forearmGrip = gripToForearmY(spec.equipment.gripOrientation);

  switch (a) {
    // 1. Curl femoral tumbado (Prone Leg Curl — strictly prone horizontal on bench, knee flexing 0° -> 125°)
    case 'leg_curl': {
      return {
        rootY: -0.22,
        torsoPitch: 1.56, // Prone face-down horizontal on pad
        headPitch: -0.35,
        leftShoulderX: -1.15,
        rightShoulderX: -1.15,
        leftShoulderZ: -0.22,
        rightShoulderZ: 0.22,
        leftElbowX: -1.15,
        rightElbowX: -1.15,
        leftHipX: 0.06, // Pelvis anchored flat into pad (no hip lift)
        rightHipX: 0.06,
        leftHipZ: 0.08,
        rightHipZ: -0.08,
        leftKneeX: lerp(0.14, 2.08, p), // Heels curl forcefully toward glutes
        rightKneeX: lerp(0.14, 2.08, p),
        leftAnkleX: lerp(-0.12, -0.32, p),
        rightAnkleX: lerp(-0.12, -0.32, p),
      };
    }

    // 2. Press militar de pie (Standing Overhead Press — crisp vertical press from front rack to locked overhead)
    case 'overhead_press': {
      const isDb = spec.equipment.implement === 'dumbbells';
      return {
        rootY: 0,
        torsoPitch: lerp(0.02, -0.04, p),
        headPitch: lerp(0.05, 0.0, p),
        leftShoulderX: lerp(-0.88, -3.06, p),
        rightShoulderX: lerp(-0.88, -3.06, p),
        leftShoulderZ: isDb ? lerp(-0.62, -0.14, p) : lerp(-0.34, -0.18, p),
        rightShoulderZ: isDb ? lerp(0.62, 0.14, p) : lerp(0.34, 0.18, p),
        leftElbowX: lerp(-1.85, -0.06, p),
        rightElbowX: lerp(-1.85, -0.06, p),
        leftForearmY: isDb ? 0.45 : 1.25,
        rightForearmY: isDb ? -0.45 : -1.25,
        shoulderElevate: lerp(0, 0.05, p),
        leftHipX: -0.04,
        rightHipX: -0.04,
        leftHipZ: 0.12,
        rightHipZ: -0.12,
        leftKneeX: 0.08,
        rightKneeX: 0.08,
      };
    }

    // 3. Plancha frontal (Forearm Plank — prone rigid line on forearms, posterior pelvic tilt, zero hip sag)
    case 'plank_core': {
      return {
        rootY: -0.58 + breath * 0.4,
        torsoPitch: 1.54, // Straight horizontal prone plank
        headPitch: -0.62,
        leftShoulderX: -1.52, // Upper arms vertical under shoulders
        rightShoulderX: -1.52,
        leftShoulderZ: -0.06,
        rightShoulderZ: 0.06,
        leftElbowX: -1.56, // Forearms flat forward on floor
        rightElbowX: -1.56,
        shoulderProtract: 0.045,
        leftHipX: -0.03, // Glutes & abs locked (posterior tilt)
        rightHipX: -0.03,
        leftHipZ: 0.06,
        rightHipZ: -0.06,
        leftKneeX: 0.04,
        rightKneeX: 0.04,
        leftAnkleX: -0.45,
        rightAnkleX: -0.45,
      };
    }

    // 4. Fondos búlgaros en anillas (Bulgarian Ring Dips — wide flared elbows, RTO at lockout)
    case 'dip_rings': {
      return {
        rootY: lerp(0.36, -0.02, p),
        torsoPitch: lerp(0.10, 0.34, p),
        headPitch: lerp(-0.08, -0.22, p),
        leftShoulderX: lerp(0.08, 0.85, p),
        rightShoulderX: lerp(0.08, 0.85, p),
        leftShoulderZ: lerp(-0.18, -1.12, p), // Wide Bulgarian flare on descent
        rightShoulderZ: lerp(0.18, 1.12, p),
        leftElbowX: lerp(-0.06, -1.78, p),
        rightElbowX: lerp(-0.06, -1.78, p),
        leftForearmY: lerp(-0.75, 0.55, p), // RTO turnout at top
        rightForearmY: lerp(0.75, -0.55, p),
        shoulderElevate: lerp(-0.05, 0.02, p),
        leftHipX: -0.10,
        rightHipX: -0.10,
        leftHipZ: 0.05,
        rightHipZ: -0.05,
        leftKneeX: 0.42,
        rightKneeX: 0.42,
      };
    }

    // 5 & 6. Fondos paralelas profundos / Fondos lastrados (Parallel Bar Dips — deep below-parallel descent)
    case 'dip_bars': {
      const isWeighted = /\blastr|\bweighted\b|\bstreetlifting\b/i.test(spec.exerciseName);
      return {
        rootY: lerp(0.34, -0.06, p),
        torsoPitch: lerp(0.08, isWeighted ? 0.24 : 0.36, p),
        headPitch: -0.14,
        leftShoulderX: lerp(0.06, 1.08, p),
        rightShoulderX: lerp(0.06, 1.08, p),
        leftShoulderZ: lerp(-0.14, -0.32, p), // Elbows track back close to parallel bars
        rightShoulderZ: lerp(0.14, 0.32, p),
        leftElbowX: lerp(-0.06, -1.92, p), // Deep dip below 90°
        rightElbowX: lerp(-0.06, -1.92, p),
        leftForearmY: 0,
        rightForearmY: 0,
        shoulderElevate: lerp(-0.05, 0.01, p),
        leftHipX: isWeighted ? -0.04 : -0.12,
        rightHipX: isWeighted ? -0.04 : -0.12,
        leftHipZ: 0.05,
        rightHipZ: -0.05,
        leftKneeX: isWeighted ? 0.14 : 0.48,
        rightKneeX: isWeighted ? 0.14 : 0.48,
      };
    }

    // 7a. Planche Lean (straight locked arms leaning far forward past wrists, toes on floor, kneeX < 0.2)
    case 'planche_lean': {
      return {
        rootY: -0.38 + breath * 0.3,
        torsoPitch: 1.44,
        headPitch: -0.68,
        leftShoulderX: -1.16, // Shoulders leaned aggressively forward ahead of hands
        rightShoulderX: -1.16,
        leftShoulderZ: -0.08,
        rightShoulderZ: 0.08,
        leftElbowX: -0.04, // Locked straight arms
        rightElbowX: -0.04,
        shoulderProtract: 0.075,
        leftHipX: -0.05,
        rightHipX: -0.05,
        leftHipZ: 0.06,
        rightHipZ: -0.06,
        leftKneeX: 0.04, // Straight legs (< 0.2 required by biomechanicalAnimationEngine test)
        rightKneeX: 0.04,
        leftAnkleX: -0.55,
        rightAnkleX: -0.55,
      };
    }

    // 11. Protracción escapular en Planche Lean (Dynamic Scapular Push-Ups — arms stay locked straight!)
    case 'planche_scap_shrugs': {
      return {
        rootY: lerp(-0.42, -0.34, p),
        torsoPitch: 1.44,
        headPitch: -0.65,
        leftShoulderX: -1.18,
        rightShoulderX: -1.18,
        leftShoulderZ: -0.08,
        rightShoulderZ: 0.08,
        leftElbowX: -0.03, // Straight elbows throughout scapular retraction -> protraction
        rightElbowX: -0.03,
        shoulderProtract: lerp(-0.04, 0.09, p), // Clear retraction -> full rounded protraction
        shoulderElevate: lerp(0.03, -0.05, p),
        leftHipX: -0.05,
        rightHipX: -0.05,
        leftHipZ: 0.06,
        rightHipZ: -0.06,
        leftKneeX: 0.04,
        rightKneeX: 0.04,
      };
    }

    // 12. Pseudo Planche Push-Up (Dynamic bent-arm push-up with hands near hips & forward lean)
    case 'pseudo_planche_pushup': {
      return {
        rootY: lerp(-0.36, -0.60, p),
        torsoPitch: lerp(1.44, 1.54, p),
        headPitch: -0.65,
        leftShoulderX: lerp(-1.14, -0.22, p),
        rightShoulderX: lerp(-1.14, -0.22, p),
        leftShoulderZ: lerp(-0.08, -0.24, p), // Elbows tucked tight to ribs
        rightShoulderZ: lerp(0.08, 0.24, p),
        leftElbowX: lerp(-0.05, -1.78, p),
        rightElbowX: lerp(-0.05, -1.78, p),
        shoulderProtract: lerp(0.075, 0.02, p),
        leftHipX: -0.04,
        rightHipX: -0.04,
        leftHipZ: 0.06,
        rightHipZ: -0.06,
        leftKneeX: 0.05,
        rightKneeX: 0.05,
      };
    }

    // 7b. Tuck / Advanced Tuck Planche (suspended horizontal torso, locked straight arms, knees tucked > 1.4)
    case 'tuck_planche': {
      const isAdv = /\badv\b|\badvanced\b/i.test(spec.exerciseName);
      return {
        rootY: -0.20 + breath * 0.3,
        torsoPitch: 1.54,
        headPitch: -0.68,
        leftShoulderX: -1.10,
        rightShoulderX: -1.10,
        leftShoulderZ: -0.10,
        rightShoulderZ: 0.10,
        leftElbowX: -0.03,
        rightElbowX: -0.03,
        shoulderProtract: 0.085,
        leftHipX: isAdv ? -1.42 : -1.92,
        rightHipX: isAdv ? -1.42 : -1.92,
        leftHipZ: 0.06,
        rightHipZ: -0.06,
        leftKneeX: isAdv ? 1.62 : 2.12, // > 1.4 satisfied for Tuck Planche
        rightKneeX: isAdv ? 1.62 : 2.12,
      };
    }

    // Tuck Planche Push-Up (Dynamic bent-arm press from suspended Tuck Planche)
    case 'tuck_planche_pushup': {
      return {
        rootY: lerp(-0.18, -0.44, p),
        torsoPitch: 1.54,
        headPitch: -0.68,
        leftShoulderX: lerp(-1.10, -0.25, p),
        rightShoulderX: lerp(-1.10, -0.25, p),
        leftShoulderZ: lerp(-0.10, -0.26, p),
        rightShoulderZ: lerp(0.10, 0.26, p),
        leftElbowX: lerp(-0.04, -1.72, p),
        rightElbowX: lerp(-0.04, -1.72, p),
        shoulderProtract: lerp(0.085, 0.02, p),
        leftHipX: -1.85,
        rightHipX: -1.85,
        leftHipZ: 0.06,
        rightHipZ: -0.06,
        leftKneeX: 2.08,
        rightKneeX: 2.08,
      };
    }

    // 9. Negativas profundas de Planche (Dynamic straight-arm controlled lowering from inverted handstand/tuck to horizontal planche)
    case 'planche_negatives': {
      const isTuck = /\btuck\b/i.test(spec.exerciseName);
      return {
        rootY: lerp(0.26, -0.22, p),
        torsoPitch: lerp(2.96, 1.54, p), // Inverted vertical -> horizontal planche
        headPitch: lerp(-0.15, -0.68, p),
        leftShoulderX: lerp(-2.85, -1.08, p), // Straight arms driving forward as body lowers
        rightShoulderX: lerp(-2.85, -1.08, p),
        leftShoulderZ: -0.10,
        rightShoulderZ: 0.10,
        leftElbowX: -0.03, // Locked straight arms throughout eccentric negative
        rightElbowX: -0.03,
        shoulderProtract: lerp(0.03, 0.085, p),
        leftHipX: isTuck ? lerp(-0.45, -1.65, p) : -0.06,
        rightHipX: isTuck ? lerp(-0.45, -1.65, p) : -0.06,
        leftHipZ: isTuck ? 0.08 : 0.35,
        rightHipZ: isTuck ? -0.08 : -0.35,
        leftKneeX: isTuck ? lerp(0.45, 1.82, p) : 0.04,
        rightKneeX: isTuck ? lerp(0.45, 1.82, p) : 0.04,
      };
    }

    // 7c. Straddle / Full Planche (suspended horizontal body, straight locked arms, straight extended/straddled legs < 0.2)
    case 'planche': {
      const isStraddle = spec.interpreted.legState === 'straddle' || /\bstraddle\b/i.test(spec.exerciseName);
      return {
        rootY: -0.18 + breath * 0.3,
        torsoPitch: 1.56,
        headPitch: -0.72,
        leftShoulderX: -1.04, // Deep shoulder lean over hands to balance center of mass
        rightShoulderX: -1.04,
        leftShoulderZ: -0.08,
        rightShoulderZ: 0.08,
        leftElbowX: -0.02,
        rightElbowX: -0.02,
        shoulderProtract: 0.09,
        leftHipX: -0.04,
        rightHipX: -0.04,
        leftHipZ: isStraddle ? 0.62 : 0.06, // Wide straddle spread vs full together
        rightHipZ: isStraddle ? -0.62 : -0.06,
        leftKneeX: 0.03, // Straight legs (< 0.2 required)
        rightKneeX: 0.03,
        leftAnkleX: 0.35,
        rightAnkleX: 0.35,
      };
    }

    // 8a. Flexiones en pica (Pike Push-Ups — inverted V hinge, head diving forward past hands in tripod)
    case 'pike_pushup': {
      return {
        rootY: lerp(-0.08, -0.34, p),
        torsoPitch: lerp(2.38, 2.52, p), // Steep ~138° inverted pike angle
        headPitch: -0.25,
        leftShoulderX: lerp(-2.42, -1.25, p),
        rightShoulderX: lerp(-2.42, -1.25, p),
        leftShoulderZ: lerp(-0.14, -0.52, p),
        rightShoulderZ: lerp(0.14, 0.52, p),
        leftElbowX: lerp(-0.08, -1.82, p),
        rightElbowX: lerp(-0.08, -1.82, p),
        leftHipX: lerp(-1.58, -1.48, p), // Sharp inverted V pike at hips
        rightHipX: lerp(-1.58, -1.48, p),
        leftHipZ: 0.12,
        rightHipZ: -0.12,
        leftKneeX: 0.08, // Straight legs
        rightKneeX: 0.08,
      };
    }

    // 8b. Flexiones en pino contra la pared (Wall HSPU — fully inverted vertical line)
    case 'hspu_wall': {
      return {
        rootY: lerp(0.28, -0.10, p),
        torsoPitch: 3.12, // Completely inverted vertical against wall
        headPitch: -0.18,
        leftShoulderX: lerp(-3.04, -1.42, p),
        rightShoulderX: lerp(-3.04, -1.42, p),
        leftShoulderZ: lerp(-0.16, -0.62, p),
        rightShoulderZ: lerp(0.16, 0.62, p),
        leftElbowX: lerp(-0.06, -1.88, p),
        rightElbowX: lerp(-0.06, -1.88, p),
        leftHipX: -0.04,
        rightHipX: -0.04,
        leftHipZ: 0.06,
        rightHipZ: -0.06,
        leftKneeX: 0.04,
        rightKneeX: 0.04,
      };
    }

    // 10. Soporte en anillas (Ring Support Hold -> RTO turnout, depressed scapulae, vertical suspended body)
    case 'ring_support': {
      return {
        rootY: 0.34 + breath * 0.3,
        torsoPitch: 0.02,
        headPitch: 0,
        leftShoulderX: 0.04,
        rightShoulderX: 0.04,
        leftShoulderZ: -0.16,
        rightShoulderZ: 0.16,
        leftElbowX: -0.02, // Strictly locked straight arms
        rightElbowX: -0.02,
        leftForearmY: -1.15, // Rings Turned Out (RTO) external rotation
        rightForearmY: 1.15,
        shoulderElevate: -0.06, // Strong scapular depression
        leftHipX: -0.04,
        rightHipX: -0.04,
        leftHipZ: 0.04,
        rightHipZ: -0.04,
        leftKneeX: 0.03,
        rightKneeX: 0.03,
        leftAnkleX: 0.35,
        rightAnkleX: 0.35,
      };
    }

    // 13. Front Lever (supine horizontal body hanging under bar with straight locked arms)
    case 'front_lever': {
      return {
        rootY: 0.18 + breath * 0.3,
        torsoPitch: -1.56, // Face-up supine horizontal line
        headPitch: 0.12,
        leftShoulderX: -1.56, // Straight arms perpendicular to horizontal torso
        rightShoulderX: -1.56,
        leftShoulderZ: -0.14,
        rightShoulderZ: 0.14,
        leftElbowX: -0.02,
        rightElbowX: -0.02,
        shoulderProtract: -0.05, // Depressed/retracted lats locked in
        leftHipX: 0.02, // Straight horizontal body
        rightHipX: 0.02,
        leftHipZ: 0.06,
        rightHipZ: -0.06,
        leftKneeX: 0.03,
        rightKneeX: 0.03,
        leftAnkleX: 0.35,
        rightAnkleX: 0.35,
      };
    }

    // 16a. Tuck / Adv Tuck Front Lever (supine horizontal back, knees tucked to chest, locked straight arms)
    case 'tuck_front_lever': {
      const isAdv = /\badv\b|\badvanced\b/i.test(spec.exerciseName);
      return {
        rootY: 0.18 + breath * 0.3,
        torsoPitch: -1.56,
        headPitch: 0.12,
        leftShoulderX: -1.56,
        rightShoulderX: -1.56,
        leftShoulderZ: -0.14,
        rightShoulderZ: 0.14,
        leftElbowX: -0.02,
        rightElbowX: -0.02,
        shoulderProtract: -0.05,
        leftHipX: isAdv ? -1.48 : -2.02,
        rightHipX: isAdv ? -1.48 : -2.02,
        leftHipZ: 0.06,
        rightHipZ: -0.06,
        leftKneeX: isAdv ? 1.55 : 2.15,
        rightKneeX: isAdv ? 1.55 : 2.15,
      };
    }

    // 14. Negativas de Front Lever (Dynamic eccentric lowering from inverted hang to horizontal front lever)
    case 'front_lever_negatives': {
      return {
        rootY: lerp(0.28, 0.16, p),
        torsoPitch: lerp(-2.98, -1.56, p), // Inverted hang -> horizontal front lever
        headPitch: lerp(0.05, 0.14, p),
        leftShoulderX: lerp(-0.18, -1.56, p), // Straight arms sweep relative to torso
        rightShoulderX: lerp(-0.18, -1.56, p),
        leftShoulderZ: -0.14,
        rightShoulderZ: 0.14,
        leftElbowX: -0.02, // Locked straight arms
        rightElbowX: -0.02,
        shoulderProtract: -0.05,
        leftHipX: 0.02,
        rightHipX: 0.02,
        leftHipZ: 0.06,
        rightHipZ: -0.06,
        leftKneeX: 0.03,
        rightKneeX: 0.03,
      };
    }

    // 15. Front Lever Raises (Dynamic straight-arm raise from dead hang to horizontal front lever)
    case 'front_lever_raises': {
      return {
        rootY: lerp(0.04, 0.18, p),
        torsoPitch: lerp(-0.04, -1.56, p), // Dead hang vertical -> supine horizontal
        headPitch: lerp(0, 0.14, p),
        leftShoulderX: lerp(-3.06, -1.56, p), // Straight-arm lat pull sweep
        rightShoulderX: lerp(-3.06, -1.56, p),
        leftShoulderZ: -0.14,
        rightShoulderZ: 0.14,
        leftElbowX: -0.02,
        rightElbowX: -0.02,
        shoulderProtract: lerp(0.02, -0.06, p),
        leftHipX: 0.02,
        rightHipX: 0.02,
        leftHipZ: 0.06,
        rightHipZ: -0.06,
        leftKneeX: 0.04,
        rightKneeX: 0.04,
      };
    }

    // 16b. Front Lever Rows (Dynamic horizontal pull in Tuck/Adv Tuck Front Lever)
    case 'front_lever_rows': {
      return {
        rootY: lerp(0.14, 0.42, p),
        torsoPitch: -1.56, // Torso stays completely horizontal!
        headPitch: 0.12,
        leftShoulderX: lerp(-1.56, 0.18, p),
        rightShoulderX: lerp(-1.56, 0.18, p),
        leftShoulderZ: lerp(-0.14, -0.58, p),
        rightShoulderZ: lerp(0.14, 0.58, p),
        leftElbowX: lerp(-0.04, -1.78, p), // Pull hips/chest up to bar
        rightElbowX: lerp(-0.04, -1.78, p),
        shoulderProtract: lerp(0.02, -0.06, p),
        leftHipX: -1.68,
        rightHipX: -1.68,
        leftHipZ: 0.06,
        rightHipZ: -0.06,
        leftKneeX: 1.85,
        rightKneeX: 1.85,
      };
    }

    // 17. Pullover con brazos rectos en polea alta (Straight-Arm Lat Pulldown)
    case 'straight_arm_pulldown': {
      return {
        rootY: -0.04,
        torsoPitch: 0.48, // Hinged ~28° facing high pulley
        headPitch: -0.22,
        leftShoulderX: lerp(-2.38, -0.22, p), // Wide straight-arm arc down to thighs
        rightShoulderX: lerp(-2.38, -0.22, p),
        leftShoulderZ: -0.10,
        rightShoulderZ: 0.10,
        leftElbowX: -0.10, // Strictly locked/soft-straight elbows
        rightElbowX: -0.10,
        leftForearmY: 1.25,
        rightForearmY: -1.25,
        shoulderProtract: lerp(0.03, -0.05, p),
        leftHipX: -0.48,
        rightHipX: -0.48,
        leftHipZ: 0.12,
        rightHipZ: -0.12,
        leftKneeX: 0.24,
        rightKneeX: 0.24,
      };
    }

    // 18. Preparación en potro (Pommel Support — straight-arm lateral weight shifts & circle prep)
    case 'pommel_support': {
      return {
        rootY: 0.26,
        rootX: s * 0.14,
        torsoPitch: 0.08,
        torsoRoll: -s * 0.18,
        torsoYaw: s * 0.16,
        leftShoulderX: 0.06,
        rightShoulderX: 0.06,
        leftShoulderZ: -0.18 - Math.max(0, s) * 0.22,
        rightShoulderZ: 0.18 + Math.max(0, -s) * 0.22,
        leftElbowX: -0.03,
        rightElbowX: -0.03,
        shoulderElevate: -0.05,
        leftHipX: -0.12,
        rightHipX: -0.12,
        leftHipZ: 0.14 + s * 0.18,
        rightHipZ: -0.14 + s * 0.18,
        leftKneeX: 0.04,
        rightKneeX: 0.04,
      };
    }

    // 19. Zancada caminando (Walking Lunge — dynamic alternating stride + deep 90/90 knee drop)
    case 'lunge': {
      return {
        rootY: lerp(0, -0.28, p),
        torsoPitch: lerp(0.04, 0.14, p),
        headPitch: -0.06,
        leftShoulderX: lerp(-0.18, 0.12, p),
        rightShoulderX: lerp(0.18, -0.12, p),
        leftShoulderZ: -0.14,
        rightShoulderZ: 0.14,
        leftElbowX: spec.equipment.implement === 'dumbbells' ? -0.12 : -0.58,
        rightElbowX: spec.equipment.implement === 'dumbbells' ? -0.12 : -0.58,
        leftHipX: lerp(-0.32, -1.42, p), // Front leg 90° lunge
        leftHipZ: 0.10,
        leftKneeX: lerp(0.24, 1.54, p),
        rightHipX: lerp(0.32, 0.62, p), // Rear leg knee drops toward floor
        rightHipZ: -0.10,
        rightKneeX: lerp(0.22, 1.48, p),
      };
    }

    // 21. Subidas al cajón (Step-Up — lead foot on elevated box, explosive drive up to standing on box)
    case 'step_up': {
      return {
        rootY: lerp(-0.10, 0.26, p), // Clear vertical elevation onto box
        torsoPitch: lerp(0.26, 0.04, p),
        headPitch: lerp(-0.14, 0, p),
        leftShoulderX: lerp(-0.42, 0.10, p),
        rightShoulderX: lerp(0.28, -0.16, p),
        leftShoulderZ: -0.14,
        rightShoulderZ: 0.14,
        leftElbowX: lerp(-0.85, -0.45, p),
        rightElbowX: lerp(-0.65, -0.85, p),
        leftHipX: lerp(-1.42, -0.06, p), // Lead leg planted on box extends straight
        leftHipZ: 0.10,
        leftKneeX: lerp(1.52, 0.08, p),
        rightHipX: lerp(0.18, -0.82, p), // Trailing leg drives up to knee high
        rightHipZ: -0.10,
        rightKneeX: lerp(0.18, 1.25, p),
      };
    }

    // 20a. Skin the Cat (Dynamic full 360° tucked shoulder rotation through inverted hang into German Hang)
    case 'skin_the_cat': {
      return {
        rootY: lerp(0.08, 0.22, Math.sin(p * Math.PI)),
        torsoPitch: lerp(-0.08, 2.75, p), // Rotates all the way through inverted to German Hang behind shoulders
        headPitch: lerp(0, -0.28, p),
        leftShoulderX: lerp(-3.04, 1.15, p), // Full straight-arm shoulder extension into German Hang
        rightShoulderX: lerp(-3.04, 1.15, p),
        leftShoulderZ: -0.14,
        rightShoulderZ: 0.14,
        leftElbowX: -0.03,
        rightElbowX: -0.03,
        leftHipX: lerp(-0.45, -1.68, Math.sin(p * Math.PI)), // Tucks knees cleanly through arms
        rightHipX: lerp(-0.45, -1.68, Math.sin(p * Math.PI)),
        leftHipZ: 0.06,
        rightHipZ: -0.06,
        leftKneeX: lerp(0.35, 1.95, Math.sin(p * Math.PI)),
        rightKneeX: lerp(0.35, 1.95, Math.sin(p * Math.PI)),
      };
    }

    // 20b. Back Lever (Prone horizontal suspended body facing down behind straight arms)
    case 'back_lever': {
      return {
        rootY: 0.16 + breath * 0.3,
        torsoPitch: 1.56, // Prone face-down horizontal body
        headPitch: -0.45,
        leftShoulderX: 1.56, // Arms extended straight behind torso up to rings/bar
        rightShoulderX: 1.56,
        leftShoulderZ: -0.14,
        rightShoulderZ: 0.14,
        leftElbowX: -0.02,
        rightElbowX: -0.02,
        leftForearmY: -1.15,
        rightForearmY: 1.15,
        leftHipX: -0.03,
        rightHipX: -0.03,
        leftHipZ: 0.06,
        rightHipZ: -0.06,
        leftKneeX: 0.03,
        rightKneeX: 0.03,
      };
    }

    // Active Hang / Scapular Pull-Ups (dynamic depression vs static hang)
    case 'active_hang': {
      const isDyn = !spec.isIsometric;
      return {
        rootY: isDyn ? lerp(0.02, 0.14, p) : 0.06 + breath * 0.3,
        torsoPitch: isDyn ? lerp(0, -0.12, p) : -0.03,
        leftShoulderX: -3.06,
        rightShoulderX: -3.06,
        leftShoulderZ: -0.22,
        rightShoulderZ: 0.22,
        leftElbowX: -0.03, // Arms stay completely straight!
        rightElbowX: -0.03,
        shoulderElevate: isDyn ? lerp(0.06, -0.06, p) : -0.04,
        leftHipX: -0.06,
        rightHipX: -0.06,
        leftHipZ: 0.05,
        rightHipZ: -0.05,
        leftKneeX: 0.18,
        rightKneeX: 0.18,
      };
    }

    // Bicep Curl (strictly differentiates Incline Reclined Bench Curl vs Standing Curl)
    case 'bicep_curl': {
      const isReclined = spec.equipment.sceneType.startsWith('incline_bench');
      const deg = spec.equipment.benchAngleDeg ?? 45;
      const torsoPitch = isReclined ? -((90 - deg) * Math.PI) / 180 : 0.02;
      return {
        rootY: isReclined ? -0.28 : 0,
        torsoPitch,
        leftShoulderX: isReclined ? 0.32 : -0.08, // Upper arms hang behind torso on incline bench
        rightShoulderX: isReclined ? 0.32 : -0.08,
        leftShoulderZ: 0.12,
        rightShoulderZ: -0.12,
        leftElbowX: lerp(-0.10, -2.22, p),
        rightElbowX: lerp(-0.10, -2.22, p),
        leftForearmY: forearmGrip || -1.35,
        rightForearmY: -(forearmGrip || -1.35),
        leftHipX: isReclined ? -1.42 : -0.04,
        rightHipX: isReclined ? -1.42 : -0.04,
        leftHipZ: 0.12,
        rightHipZ: -0.12,
        leftKneeX: isReclined ? 1.45 : 0.08,
        rightKneeX: isReclined ? 1.45 : 0.08,
      };
    }

    // Crunch Core (strictly differentiates Kneeling Cable Crunch vs Supine Floor/GHD Crunch)
    case 'crunch_core': {
      if (spec.equipment.sceneType === 'cable_high') {
        return {
          rootY: -0.32,
          torsoPitch: lerp(0.28, 1.32, p), // Kneeling spinal flexion crunching rope toward thighs
          headPitch: lerp(-0.12, 0.28, p),
          leftShoulderX: -1.72,
          rightShoulderX: -1.72,
          leftShoulderZ: -0.18,
          rightShoulderZ: 0.18,
          leftElbowX: -1.92,
          rightElbowX: -1.92,
          leftHipX: lerp(-0.22, -0.58, p),
          rightHipX: lerp(-0.22, -0.58, p),
          leftHipZ: 0.12,
          rightHipZ: -0.12,
          leftKneeX: 1.62,
          rightKneeX: 1.62,
        };
      }
      return {
        rootY: -0.54,
        torsoPitch: lerp(-1.54, -0.78, p), // Supine sit-up / crunch
        headPitch: lerp(0.15, 0.42, p),
        leftShoulderX: -0.95,
        rightShoulderX: -0.95,
        leftShoulderZ: -0.32,
        rightShoulderZ: 0.32,
        leftElbowX: -1.85,
        rightElbowX: -1.85,
        leftHipX: lerp(1.08, 1.72, p),
        rightHipX: lerp(1.08, 1.72, p),
        leftHipZ: 0.12,
        rightHipZ: -0.12,
        leftKneeX: 1.62,
        rightKneeX: 1.62,
      };
    }

    // Cardio Run / Sprints / Fartlek / Incline Walk (alternating running gait in 3D!)
    case 'cardio_run': {
      const isWalk = /\bcaminata\b|\bwalk\b/i.test(spec.exerciseName);
      const stride = isWalk ? 0.55 : 0.95;
      return {
        rootY: Math.abs(s) * (isWalk ? 0.03 : 0.08),
        torsoPitch: isWalk ? 0.10 : 0.18,
        leftShoulderX: -s * stride * 0.85,
        rightShoulderX: s * stride * 0.85,
        leftShoulderZ: -0.12,
        rightShoulderZ: 0.12,
        leftElbowX: isWalk ? -0.65 : -1.45,
        rightElbowX: isWalk ? -0.65 : -1.45,
        leftHipX: s * stride,
        rightHipX: -s * stride,
        leftHipZ: 0.06,
        rightHipZ: -0.06,
        leftKneeX: 0.25 + Math.max(0, -s) * (isWalk ? 0.55 : 1.15),
        rightKneeX: 0.25 + Math.max(0, s) * (isWalk ? 0.55 : 1.15),
      };
    }

    // Tap Swing / Kip / Giro gigante (gymnastic hanging arch <-> hollow beat swing!)
    case 'tap_swing': {
      return {
        rootY: 0.12 + Math.abs(s) * 0.08,
        torsoPitch: s * 0.62, // Rhythmic arch -> hollow tap swing under high bar
        headPitch: -s * 0.18,
        leftShoulderX: -3.02 - s * 0.38,
        rightShoulderX: -3.02 - s * 0.38,
        leftShoulderZ: -0.18,
        rightShoulderZ: 0.18,
        leftElbowX: -0.04, // Straight arms on high bar
        rightElbowX: -0.04,
        leftHipX: -s * 0.48,
        rightHipX: -s * 0.48,
        leftHipZ: 0.05,
        rightHipZ: -0.05,
        leftKneeX: 0.05,
        rightKneeX: 0.05,
      };
    }

    default:
      return null;
  }
}

/**
 * Extended dedicated 2D skeleton + synchronized equipment geometry covering ALL 55 previously
 * missing / newly separated archetypes so ZERO catalog exercises ever fall into generic 2D fallback.
 */
export function evaluateExtendedDedicated2DFrame(
  spec: BiomechanicalExerciseSpec,
  t01: number,
  phase: BiomechanicalPhaseSpec
): EnhancedKinematic2DFrame | null {
  const p = pingPong(t01);
  const s = Math.sin(clamp01(t01) * Math.PI * 2);
  const breath = Math.sin(clamp01(t01) * Math.PI * 2) * 1.1;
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
    // ── 1. Curl femoral tumbado (Prone Leg Curl) ──
    case 'leg_curl': {
      const ankle = { x: lerp(176, 134, p), y: lerp(102, 64, p) };
      const foot = { x: lerp(182, 128, p), y: lerp(96, 56, p) };
      const skel = mirrorSide({
        head: { x: 54, y: 88 },
        neck: { x: 64, y: 92 },
        shoulder: { x: 74, y: 94 },
        elbow: { x: 66, y: 112 },
        wrist: { x: 54, y: 114 },
        pelvis: { x: 112, y: 94 },
        knee: { x: 146, y: 98 },
        ankle,
        foot,
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: 'machine',
        cameraView: 'side',
        phaseLabel: phase.label,
        cueText: 'Boca abajo en máquina · Talones hacia glúteos sin despegar cadera',
        benchRect: { x: 56, y: 98, w: 86, h: 12 },
        trajectoryArrow: { x1: 176, y1: 98, x2: 136, y2: 66 },
        activeJointPoints: [skel.kneeNear, ankle],
      };
    }

    // ── 2. Press militar de pie (Overhead Press) ──
    case 'overhead_press': {
      const wrist = { x: 106, y: lerp(48, 12, p) };
      const elbow = { x: lerp(114, 106, p), y: lerp(68, 30, p) };
      const skel = mirrorSide({
        head: { x: 102, y: 34 },
        neck: { x: 102, y: 44 },
        shoulder: { x: 102, y: 50 },
        elbow,
        wrist,
        pelvis: { x: 102, y: 84 },
        knee: { x: 104, y: 108 },
        ankle: { x: 102, y: 130 },
        foot: { x: 114, y: 132 },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: eq.implement === 'dumbbells' ? 'dumbbells' : 'barbell',
        cameraView: 'side',
        phaseLabel: phase.label,
        cueText: eq.implement === 'dumbbells'
          ? 'Press vertical de pie con mancuernas · Glúteos y abdomen firmes'
          : 'Press militar con barra · Trayectoria vertical sobre cabeza',
        barbellCenter: eq.implement !== 'dumbbells' ? wrist : undefined,
        dumbbellCenters: eq.implement === 'dumbbells' ? [wrist] : undefined,
        trajectoryArrow: { x1: 106, y1: 50, x2: 106, y2: 12 },
        activeJointPoints: [skel.shoulderNear, elbow],
      };
    }

    // ── 3. Plancha frontal (Forearm Plank) ──
    case 'plank_core': {
      const skel = mirrorSide({
        head: { x: 56, y: 98 + breath * 0.4 },
        neck: { x: 66, y: 102 + breath * 0.4 },
        shoulder: { x: 74, y: 104 + breath * 0.4 },
        elbow: { x: 74, y: 128 },
        wrist: { x: 54, y: 130 },
        pelvis: { x: 118, y: 104 + breath * 0.4 },
        knee: { x: 150, y: 114 + breath * 0.2 },
        ankle: { x: 178, y: 126 },
        foot: { x: 182, y: 132 },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: 'floor_mat',
        cameraView: 'side',
        phaseLabel: 'Plancha frontal en antebrazos · Retroversión pélvica',
        cueText: 'Línea recta hombro-cadera-tobillo · Glúteo y abdomen activos',
        activeJointPoints: [skel.shoulderNear, skel.pelvis],
      };
    }

    // ── 4. Fondos búlgaros en anillas (Bulgarian Ring Dips, frontal view) ──
    case 'dip_rings': {
      const drop = p * 26;
      const flare = p * 18;
      const skel: Kinematic2DSkeleton = {
        head: { x: 110, y: 26 + drop },
        neck: { x: 110, y: 36 + drop },
        pelvis: { x: 110, y: 74 + drop },
        shoulderNear: { x: 94, y: 40 + drop },
        elbowNear: { x: 82 - flare, y: lerp(58 + drop, 46 + drop, p) },
        wristNear: { x: 76, y: 74 },
        shoulderFar: { x: 126, y: 40 + drop },
        elbowFar: { x: 138 + flare, y: lerp(58 + drop, 46 + drop, p) },
        wristFar: { x: 144, y: 74 },
        kneeNear: { x: 104, y: 100 + drop * 0.8 },
        ankleNear: { x: 104, y: 122 + drop * 0.6 },
        footNear: { x: 98, y: 126 + drop * 0.6 },
        kneeFar: { x: 116, y: 100 + drop * 0.8 },
        ankleFar: { x: 116, y: 122 + drop * 0.6 },
        footFar: { x: 122, y: 126 + drop * 0.6 },
      };
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: 'rings',
        cameraView: 'front',
        phaseLabel: phase.label,
        cueText: 'Fondos búlgaros en anillas · Codos abiertos en descenso y bloqueo RTO',
        ringCenters: [{ x: 76, y: 74 }, { x: 144, y: 74 }],
        trajectoryArrow: { x1: 110, y1: 58, x2: 110, y2: 24 },
        activeJointPoints: [skel.shoulderNear, skel.elbowNear],
      };
    }

    // ── 5 & 6. Fondos en paralelas profundos / lastrados ──
    case 'dip_bars': {
      const drop = p * 26;
      const lean = p * 10;
      const skel = mirrorSide({
        head: { x: 108 + lean, y: 24 + drop },
        neck: { x: 106 + lean * 0.8, y: 34 + drop },
        shoulder: { x: 104 + lean * 0.7, y: 40 + drop },
        elbow: { x: lerp(100, 76, p), y: lerp(58 + drop, 50 + drop, p) },
        wrist: { x: 104, y: 76 },
        pelvis: { x: 102, y: 74 + drop },
        knee: { x: 106, y: 102 + drop * 0.75 },
        ankle: { x: 96, y: 124 + drop * 0.45 },
        foot: { x: 104, y: 128 + drop * 0.45 },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: 'parallettes',
        cameraView: 'side',
        phaseLabel: phase.label,
        cueText: /\blastr|\bweighted/i.test(spec.exerciseName)
          ? 'Fondos lastrados en paralelas · Descenso profundo controlado'
          : 'Fondos profundos en paralelas · Hombros por debajo del codo',
        parallettePads: [{ x: 94, y: 76 }, { x: 114, y: 76 }],
        trajectoryArrow: { x1: 104, y1: 68, x2: 104, y2: 34 },
        activeJointPoints: [skel.shoulderNear, skel.elbowNear],
      };
    }

    // ── 11. Protracción escapular en Planche Lean (Dynamic straight-arm scapular push-ups) ──
    case 'planche_scap_shrugs': {
      const lift = p * 9;
      const onParallettes = eq.sceneType === 'parallettes';
      const wristY = onParallettes ? 118 : 130;
      const skel = mirrorSide({
        head: { x: 54, y: 84 - lift },
        neck: { x: 64, y: 88 - lift },
        shoulder: { x: 74, y: 90 - lift },
        elbow: { x: 82, y: lerp(108, 104, p) - lift * 0.5 },
        wrist: { x: 90, y: wristY },
        pelvis: { x: 122, y: 98 - lift * 0.5 },
        knee: { x: 152, y: 112 - lift * 0.2 },
        ankle: { x: 182, y: 128 },
        foot: { x: 186, y: 132 },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: onParallettes ? 'parallettes' : 'floor_mat',
        cameraView: 'side',
        phaseLabel: p > 0.5 ? 'Protracción escapular máxima · Codos bloqueados' : 'Retracción controlada sin doblar brazos',
        cueText: 'Planche Lean · Empuje escapular puro a brazos rectos',
        parallettePads: onParallettes ? [{ x: 86, y: wristY }, { x: 96, y: wristY }] : undefined,
        trajectoryArrow: { x1: 74, y1: 92, x2: 74, y2: 78 },
        activeJointPoints: [skel.shoulderNear],
      };
    }

    // ── 12. Pseudo Planche Push-Up (Dynamic bent-arm push-up with forward lean) ──
    case 'pseudo_planche_pushup': {
      const drop = p * 26;
      const skel = mirrorSide({
        head: { x: 52, y: 86 + drop },
        neck: { x: 64, y: 90 + drop },
        shoulder: { x: 74, y: 92 + drop },
        elbow: { x: lerp(84, 102, p), y: lerp(110 + drop * 0.5, 114 + drop * 0.5, p) },
        wrist: { x: 94, y: 130 },
        pelvis: { x: 122, y: 100 + drop * 0.55 },
        knee: { x: 152, y: 114 + drop * 0.25 },
        ankle: { x: 182, y: 128 },
        foot: { x: 186, y: 132 },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: eq.sceneType === 'parallettes' ? 'parallettes' : 'floor_mat',
        cameraView: 'side',
        phaseLabel: phase.label,
        cueText: 'Pseudo Planche Push-Up · Hombros adelantados y codos pegados',
        parallettePads: eq.sceneType === 'parallettes' ? [{ x: 90, y: 124 }, { x: 100, y: 124 }] : undefined,
        trajectoryArrow: { x1: 74, y1: 118, x2: 74, y2: 88 },
        activeJointPoints: [skel.shoulderNear, skel.elbowNear],
      };
    }

    // ── 7a. Planche Lean (Isometric forward lean, straight arms, toes on floor) ──
    case 'planche_lean': {
      const onParallettes = eq.sceneType === 'parallettes';
      const wristY = onParallettes ? 118 : 130;
      const skel = mirrorSide({
        head: { x: 54, y: 84 + breath * 0.4 },
        neck: { x: 64, y: 88 + breath * 0.4 },
        shoulder: { x: 74, y: 90 + breath * 0.4 },
        elbow: { x: 84, y: (90 + wristY) * 0.5 },
        wrist: { x: 94, y: wristY },
        pelvis: { x: 122, y: 98 + breath * 0.4 },
        knee: { x: 152, y: 112 },
        ankle: { x: 182, y: 128 },
        foot: { x: 186, y: 132 },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: onParallettes ? 'parallettes' : 'floor_mat',
        cameraView: 'side',
        phaseLabel: 'Planche Lean · Hombros muy por delante de las muñecas',
        cueText: 'Codos bloqueados · Protracción y retroversión pélvica',
        parallettePads: onParallettes ? [{ x: 90, y: wristY }, { x: 98, y: wristY }] : undefined,
        activeJointPoints: [skel.shoulderNear, skel.wristNear],
      };
    }

    // ── 7b. Tuck / Adv Tuck Planche & Tuck Planche Push-Up ──
    case 'tuck_planche':
    case 'tuck_planche_pushup': {
      const isPushup = a === 'tuck_planche_pushup';
      const drop = isPushup ? p * 22 : breath * 0.4;
      const onParallettes = eq.sceneType === 'parallettes';
      const wristY = onParallettes ? 116 : 130;
      const isAdv = /\badv\b|\badvanced\b/i.test(spec.exerciseName);
      const skel = mirrorSide({
        head: { x: 64, y: 74 + drop },
        neck: { x: 74, y: 78 + drop },
        shoulder: { x: 84, y: 80 + drop },
        elbow: isPushup
          ? { x: lerp(92, 110, p), y: lerp(104, 98 + drop, p) }
          : { x: 92, y: (80 + wristY) * 0.5 },
        wrist: { x: 100, y: wristY },
        pelvis: { x: 128, y: 80 + drop },
        knee: { x: isAdv ? 132 : 114, y: (isAdv ? 104 : 102) + drop * 0.7 },
        ankle: { x: isAdv ? 150 : 134, y: 108 + drop * 0.6 },
        foot: { x: isAdv ? 158 : 142, y: 108 + drop * 0.6 },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: onParallettes ? 'parallettes' : 'floor_mat',
        cameraView: 'side',
        phaseLabel: isPushup
          ? phase.label
          : isAdv
            ? 'Advanced Tuck Planche · Espalda plana y rodillas alejadas'
            : 'Tuck Planche · Rodillas recogidas en suspensión total',
        cueText: isPushup
          ? 'Tuck Planche Push-Up · Flexión en suspensión manteniendo inclinación'
          : 'Brazos rectos bloqueados · Protracción escapular activa',
        parallettePads: onParallettes ? [{ x: 96, y: wristY }, { x: 104, y: wristY }] : undefined,
        activeJointPoints: [skel.shoulderNear, skel.pelvis],
      };
    }

    // ── 9. Negativas profundas de Planche (Inverted -> Horizontal Planche lowering) ──
    case 'planche_negatives': {
      const onParallettes = eq.sceneType === 'parallettes';
      const wristY = onParallettes ? 116 : 130;
      const skel = mirrorSide({
        head: { x: lerp(96, 56, p), y: lerp(76, 76, p) },
        neck: { x: lerp(98, 66, p), y: lerp(68, 78, p) },
        shoulder: { x: lerp(100, 78, p), y: lerp(76, 80, p) },
        elbow: { x: lerp(100, 90, p), y: lerp(102, (80 + wristY) * 0.5, p) },
        wrist: { x: 102, y: wristY },
        pelvis: { x: lerp(100, 124, p), y: lerp(42, 80, p) },
        knee: { x: lerp(102, 152, p), y: lerp(24, 80, p) },
        ankle: { x: lerp(102, 180, p), y: lerp(10, 82, p) },
        foot: { x: lerp(108, 188, p), y: lerp(8, 84, p) },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: onParallettes ? 'parallettes' : 'floor_mat',
        cameraView: 'side',
        phaseLabel: p > 0.5 ? 'Descenso excéntrico lento a horizontal Planche' : 'Inicio invertido con brazos rectos',
        cueText: 'Negativa de Planche · Codos bloqueados e inclinación progresiva',
        parallettePads: onParallettes ? [{ x: 98, y: wristY }, { x: 106, y: wristY }] : undefined,
        trajectoryArrow: { x1: 112, y1: 28, x2: 158, y2: 72 },
        activeJointPoints: [skel.shoulderNear, skel.pelvis],
      };
    }

    // ── 7c. Straddle / Full Planche ──
    case 'planche': {
      const onParallettes = eq.sceneType === 'parallettes';
      const wristY = onParallettes ? 116 : 130;
      const isStraddle = spec.interpreted.legState === 'straddle' || /\bstraddle\b/i.test(spec.exerciseName);
      const skel = mirrorSide({
        head: { x: 52, y: 74 + breath * 0.4 },
        neck: { x: 62, y: 78 + breath * 0.4 },
        shoulder: { x: 74, y: 80 + breath * 0.4 },
        elbow: { x: 88, y: (80 + wristY) * 0.5 },
        wrist: { x: 102, y: wristY },
        pelvis: { x: 122, y: 80 + breath * 0.4 },
        knee: { x: 154, y: (isStraddle ? 76 : 80) + breath * 0.4 },
        ankle: { x: 184, y: (isStraddle ? 74 : 80) + breath * 0.4 },
        foot: { x: 192, y: (isStraddle ? 72 : 82) + breath * 0.4 },
        farLeg: isStraddle
          ? {
              knee: { x: 150, y: 88 + breath * 0.4 },
              ankle: { x: 178, y: 90 + breath * 0.4 },
              foot: { x: 186, y: 92 + breath * 0.4 },
            }
          : undefined,
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: onParallettes ? 'parallettes' : 'floor_mat',
        cameraView: 'side',
        phaseLabel: isStraddle
          ? 'Straddle Planche · Cuerpo horizontal en suspensión'
          : 'Full Planche · Línea horizontal completa',
        cueText: 'Brazos rectos bloqueados · Protracción y retroversión máxima',
        parallettePads: onParallettes ? [{ x: 98, y: wristY }, { x: 106, y: wristY }] : undefined,
        activeJointPoints: [skel.shoulderNear, skel.pelvis],
      };
    }

    // ── 8a. Flexiones en pica (Pike Push-Ups) ──
    case 'pike_pushup': {
      const drop = p * 24;
      const diveX = p * 12;
      const skel = mirrorSide({
        head: { x: 74 - diveX, y: 92 + drop },
        neck: { x: 82 - diveX * 0.8, y: 84 + drop * 0.85 },
        shoulder: { x: 88 - diveX * 0.6, y: 80 + drop * 0.85 },
        elbow: { x: lerp(88, 102, p), y: lerp(106, 108 + drop * 0.4, p) },
        wrist: { x: 86, y: 130 },
        pelvis: { x: 118 - diveX * 0.2, y: 42 + drop * 0.3 },
        knee: { x: 146, y: 86 + drop * 0.15 },
        ankle: { x: 168, y: 128 },
        foot: { x: 174, y: 132 },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: eq.sceneType === 'parallettes' ? 'parallettes' : 'floor_mat',
        cameraView: 'side',
        phaseLabel: phase.label,
        cueText: 'Flexión en pica (V invertida) · Cabeza hacia adelante en trípode',
        parallettePads: eq.sceneType === 'parallettes' ? [{ x: 82, y: 126 }, { x: 92, y: 126 }] : undefined,
        trajectoryArrow: { x1: 86, y1: 82, x2: 64, y2: 116 },
        activeJointPoints: [skel.shoulderNear, skel.elbowNear],
      };
    }

    // ── 8b. Flexiones en pino contra la pared (Wall HSPU) ──
    case 'hspu_wall': {
      const drop = p * 26;
      const skel = mirrorSide({
        head: { x: 132, y: 96 + drop },
        neck: { x: 136, y: 86 + drop },
        shoulder: { x: 138, y: 80 + drop },
        elbow: { x: lerp(136, 118, p), y: lerp(106 + drop * 0.4, 106 + drop * 0.5, p) },
        wrist: { x: 138, y: 130 },
        pelvis: { x: 146, y: 46 + drop },
        knee: { x: 152, y: 24 + drop },
        ankle: { x: 158, y: 6 + drop },
        foot: { x: 164, y: 8 + drop },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: 'wall',
        cameraView: 'side',
        phaseLabel: phase.label,
        cueText: 'HSPU contra pared · Descenso controlado hasta trípode y empuje vertical',
        wallX: 166,
        trajectoryArrow: { x1: 126, y1: 72, x2: 126, y2: 108 },
        activeJointPoints: [skel.shoulderNear, skel.elbowNear],
      };
    }

    // ── 10. Soporte en anillas (Ring Support Hold -> RTO, frontal) ──
    case 'ring_support': {
      const skel: Kinematic2DSkeleton = {
        head: { x: 110, y: 26 + breath * 0.4 },
        neck: { x: 110, y: 36 + breath * 0.4 },
        pelvis: { x: 110, y: 74 + breath * 0.4 },
        shoulderNear: { x: 94, y: 40 + breath * 0.4 },
        elbowNear: { x: 88, y: 58 },
        wristNear: { x: 86, y: 76 },
        shoulderFar: { x: 126, y: 40 + breath * 0.4 },
        elbowFar: { x: 132, y: 58 },
        wristFar: { x: 134, y: 76 },
        kneeNear: { x: 104, y: 102 + breath * 0.4 },
        ankleNear: { x: 104, y: 128 + breath * 0.4 },
        footNear: { x: 98, y: 132 + breath * 0.4 },
        kneeFar: { x: 116, y: 102 + breath * 0.4 },
        ankleFar: { x: 116, y: 128 + breath * 0.4 },
        footFar: { x: 122, y: 132 + breath * 0.4 },
      };
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: 'rings',
        cameraView: 'front',
        phaseLabel: 'Soporte en Anillas · Brazos bloqueados y rotación externa RTO',
        cueText: 'Hombros deprimidos · Anillas pegadas a la cadera',
        ringCenters: [{ x: 86, y: 76 }, { x: 134, y: 76 }],
        activeJointPoints: [skel.shoulderNear, skel.shoulderFar],
      };
    }

    // ── 13 & 16a. Front Lever & Tuck Front Lever ──
    case 'front_lever':
    case 'tuck_front_lever': {
      const isTuck = a === 'tuck_front_lever';
      const isRings = eq.sceneType === 'rings';
      const barY = 18;
      const skel = mirrorSide({
        head: { x: 64, y: 76 + breath * 0.4 },
        neck: { x: 74, y: 76 + breath * 0.4 },
        shoulder: { x: 84, y: 76 + breath * 0.4 },
        elbow: { x: 84, y: 48 },
        wrist: { x: 84, y: barY },
        pelvis: { x: 124, y: 76 + breath * 0.4 },
        knee: isTuck ? { x: 114, y: 50 + breath * 0.4 } : { x: 156, y: 76 + breath * 0.4 },
        ankle: isTuck ? { x: 134, y: 44 + breath * 0.4 } : { x: 186, y: 76 + breath * 0.4 },
        foot: isTuck ? { x: 142, y: 42 + breath * 0.4 } : { x: 194, y: 70 + breath * 0.4 },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: isRings ? 'rings' : 'high_bar',
        cameraView: 'side',
        phaseLabel: isTuck
          ? 'Tuck / Adv Tuck Front Lever · Espalda horizontal'
          : 'Front Lever · Cuerpo supino horizontal',
        cueText: 'Brazos rectos bloqueados · Dorsales deprimidos',
        highBarY: !isRings ? barY : undefined,
        ringCenters: isRings ? [{ x: 84, y: barY }, { x: 92, y: barY }] : undefined,
        activeJointPoints: [skel.shoulderNear, skel.pelvis],
      };
    }

    // ── 14. Negativas de Front Lever (Inverted Hang -> Horizontal Front Lever, clamped >= y:6) ──
    case 'front_lever_negatives': {
      const isRings = eq.sceneType === 'rings';
      const barY = 18;
      const skel = mirrorSide({
        head: { x: lerp(84, 62, p), y: lerp(94, 78, p) },
        neck: { x: lerp(84, 72, p), y: lerp(84, 78, p) },
        shoulder: { x: lerp(84, 84, p), y: lerp(78, 78, p) },
        elbow: { x: 84, y: 48 },
        wrist: { x: 84, y: barY },
        pelvis: { x: lerp(86, 124, p), y: lerp(48, 78, p) },
        knee: { x: lerp(90, 156, p), y: lerp(26, 78, p) },
        ankle: { x: lerp(94, 186, p), y: lerp(10, 78, p) },
        foot: { x: lerp(102, 194, p), y: lerp(8, 72, p) },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: isRings ? 'rings' : 'high_bar',
        cameraView: 'side',
        phaseLabel: p > 0.5 ? 'Descenso lento a horizontal Front Lever' : 'Inicio invertido con brazos rectos',
        cueText: 'Negativa de Front Lever · Control excéntrico 4–6s con codos bloqueados',
        highBarY: !isRings ? barY : undefined,
        ringCenters: isRings ? [{ x: 84, y: barY }, { x: 92, y: barY }] : undefined,
        trajectoryArrow: { x1: 102, y1: 24, x2: 162, y2: 68 },
        activeJointPoints: [skel.shoulderNear, skel.pelvis],
      };
    }

    // ── 15. Front Lever Raises (Dead Hang -> Horizontal Front Lever) ──
    case 'front_lever_raises': {
      const isRings = eq.sceneType === 'rings';
      const barY = 18;
      const skel = mirrorSide({
        head: { x: lerp(86, 62, p), y: lerp(54, 76, p) },
        neck: { x: lerp(86, 72, p), y: lerp(62, 76, p) },
        shoulder: { x: 86, y: lerp(66, 76, p) },
        elbow: { x: 86, y: 44 },
        wrist: { x: 86, y: barY },
        pelvis: { x: lerp(88, 124, p), y: lerp(96, 76, p) },
        knee: { x: lerp(90, 156, p), y: lerp(118, 76, p) },
        ankle: { x: lerp(90, 186, p), y: lerp(138, 76, p) },
        foot: { x: lerp(98, 194, p), y: lerp(140, 70, p) },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: isRings ? 'rings' : 'high_bar',
        cameraView: 'side',
        phaseLabel: p > 0.5 ? 'Elevación a horizontal con brazos rectos' : 'Descenso controlado a cuelgue activo',
        cueText: 'Front Lever Raises · Tracción pura de dorsal sin doblar codos',
        highBarY: !isRings ? barY : undefined,
        ringCenters: isRings ? [{ x: 86, y: barY }, { x: 94, y: barY }] : undefined,
        trajectoryArrow: { x1: 104, y1: 124, x2: 168, y2: 84 },
        activeJointPoints: [skel.shoulderNear, skel.pelvis],
      };
    }

    // ── 16b. Front Lever Rows (Horizontal pull in Tuck/Adv Tuck Front Lever) ──
    case 'front_lever_rows': {
      const isRings = eq.sceneType === 'rings';
      const barY = 20;
      const lift = p * 32;
      const skel = mirrorSide({
        head: { x: 64, y: 80 - lift },
        neck: { x: 74, y: 80 - lift },
        shoulder: { x: 84, y: 80 - lift },
        elbow: { x: lerp(84, 64, p), y: lerp(50 - lift * 0.4, 72 - lift, p) },
        wrist: { x: 84, y: barY },
        pelvis: { x: 124, y: 80 - lift },
        knee: { x: 118, y: 54 - lift },
        ankle: { x: 140, y: 50 - lift },
        foot: { x: 148, y: 48 - lift },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: isRings ? 'rings' : 'high_bar',
        cameraView: 'side',
        phaseLabel: phase.label,
        cueText: 'Remos en Front Lever · Lleva la cadera a la barra manteniendo torso horizontal',
        highBarY: !isRings ? barY : undefined,
        ringCenters: isRings ? [{ x: 84, y: barY }, { x: 92, y: barY }] : undefined,
        trajectoryArrow: { x1: 104, y1: 80, x2: 104, y2: 46 },
        activeJointPoints: [skel.shoulderNear, skel.elbowNear],
      };
    }

    // ── 17. Pullover con brazos rectos en polea alta (Straight-Arm Lat Pulldown) ──
    case 'straight_arm_pulldown': {
      const shoulder = { x: 96, y: 54 };
      const angle = lerp(-0.45, 1.38, p);
      const elbow = { x: shoulder.x + Math.cos(angle) * 26, y: shoulder.y + Math.sin(angle) * 26 };
      const wrist = { x: shoulder.x + Math.cos(angle) * 50, y: shoulder.y + Math.sin(angle) * 50 };
      const skel = mirrorSide({
        head: { x: 104, y: 40 },
        neck: { x: 100, y: 48 },
        shoulder,
        elbow,
        wrist,
        pelvis: { x: 82, y: 82 },
        knee: { x: 94, y: 106 },
        ankle: { x: 88, y: 130 },
        foot: { x: 100, y: 132 },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: 'cable',
        cameraView: 'side',
        phaseLabel: phase.label,
        cueText: 'Polea alta · Arco amplio a brazos rectos hacia los muslos',
        pulleyAnchor: { x: 186, y: 20 },
        cableTargets: [wrist],
        trajectoryArrow: { x1: 144, y1: 38, x2: 112, y2: 100 },
        activeJointPoints: [shoulder, wrist],
      };
    }

    // ── 18. Preparación en potro (Pommel Support — dynamic frontal weight shifts) ──
    case 'pommel_support': {
      const shift = s * 16;
      const skel: Kinematic2DSkeleton = {
        head: { x: 110 + shift, y: 30 },
        neck: { x: 110 + shift, y: 40 },
        pelvis: { x: 110 + shift * 0.9, y: 78 },
        shoulderNear: { x: 94 + shift, y: 44 },
        elbowNear: { x: 88 + shift * 0.5, y: 66 },
        wristNear: { x: 84, y: 88 },
        shoulderFar: { x: 126 + shift, y: 44 },
        elbowFar: { x: 132 + shift * 0.5, y: 66 },
        wristFar: { x: 136, y: 88 },
        kneeNear: { x: 104 + shift * 1.15, y: 106 },
        ankleNear: { x: 102 + shift * 1.25, y: 130 },
        footNear: { x: 96 + shift * 1.25, y: 132 },
        kneeFar: { x: 116 + shift * 1.15, y: 106 },
        ankleFar: { x: 118 + shift * 1.25, y: 130 },
        footFar: { x: 124 + shift * 1.25, y: 132 },
      };
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: 'parallettes',
        cameraView: 'front',
        phaseLabel: 'Preparación en Potro · Desplazamientos laterales en soporte',
        cueText: 'Brazos bloqueados · Empuje activo de hombros sobre arcos',
        parallettePads: [{ x: 84, y: 88 }, { x: 136, y: 88 }],
        trajectoryArrow: { x1: 92, y1: 22, x2: 128, y2: 22 },
        activeJointPoints: [skel.shoulderNear, skel.shoulderFar],
      };
    }

    // ── 19. Zancada caminando (Walking Lunge) ──
    case 'lunge': {
      const drop = p * 24;
      const isDb = eq.implement === 'dumbbells';
      const wrist = { x: 108, y: (isDb ? 84 : 70) + drop };
      const skel = mirrorSide({
        head: { x: 108, y: 32 + drop },
        neck: { x: 106, y: 42 + drop },
        shoulder: { x: 106, y: 48 + drop },
        elbow: { x: isDb ? 106 : 98, y: (isDb ? 66 : 64) + drop },
        wrist,
        pelvis: { x: 104, y: 80 + drop },
        knee: { x: lerp(124, 140, p), y: lerp(104, 102, p) },
        ankle: { x: 138, y: 130 },
        foot: { x: 150, y: 132 },
        farLeg: {
          knee: { x: lerp(86, 82, p), y: lerp(106, 126, p) },
          ankle: { x: 64, y: 128 },
          foot: { x: 58, y: 132 },
        },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: isDb ? 'dumbbells' : 'floor_mat',
        cameraView: 'side',
        phaseLabel: phase.label,
        cueText: 'Zancada controlada · Rodilla trasera desciende vertical a 90°/90°',
        dumbbellCenters: isDb ? [wrist] : undefined,
        trajectoryArrow: { x1: 104, y1: 106, x2: 104, y2: 76 },
        activeJointPoints: [skel.kneeNear, skel.pelvis],
      };
    }

    // ── 21. Subidas al cajón (Step-Up on Box Platform) ──
    case 'step_up': {
      const box = { x: 124, y: 94, w: 54, h: 38 };
      const lift = p * 34;
      const skel = mirrorSide({
        head: { x: lerp(96, 140, p), y: lerp(42, 16, p) },
        neck: { x: lerp(96, 140, p), y: lerp(52, 26, p) },
        shoulder: { x: lerp(96, 140, p), y: lerp(58, 32, p) },
        elbow: { x: lerp(94, 134, p), y: lerp(78, 52, p) },
        wrist: { x: lerp(110, 150, p), y: lerp(80, 46, p) },
        pelvis: { x: lerp(92, 138, p), y: lerp(86, 56, p) },
        knee: { x: lerp(136, 142, p), y: lerp(76, 76, p) },
        ankle: { x: 142, y: 92 },
        foot: { x: 154, y: 94 },
        farLeg: {
          knee: { x: lerp(88, 152, p), y: lerp(108, 66, p) },
          ankle: { x: lerp(82, 148, p), y: lerp(130, 88, p) },
          foot: { x: lerp(92, 158, p), y: lerp(132, 90, p) },
        },
      });
      void lift;
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: 'box',
        cameraView: 'side',
        phaseLabel: p > 0.5 ? 'Empuje completo arriba sobre el cajón' : 'Pie firme en cajón · Control excéntrico',
        cueText: 'Step-Up en cajón · Impulso desde talón de la pierna elevada',
        boxRect: box,
        trajectoryArrow: { x1: 100, y1: 86, x2: 138, y2: 44 },
        activeJointPoints: [skel.kneeNear, skel.pelvis],
      };
    }

    // ── 20a & 20b. Skin the Cat & Back Lever ──
    case 'skin_the_cat': {
      const isRings = eq.sceneType === 'rings';
      const barY = 18;
      // Smooth full rotation: hang (p=0) -> tucked inverted (p=0.5) -> German Hang behind shoulders (p=1)
      const inv = Math.sin(p * Math.PI);
      const skel = mirrorSide({
        head: { x: lerp(96, 126, p), y: lerp(52, 82, p) + inv * 12 },
        neck: { x: lerp(96, 120, p), y: lerp(60, 76, p) + inv * 8 },
        shoulder: { x: lerp(96, 114, p), y: lerp(64, 70, p) },
        elbow: { x: lerp(96, 106, p), y: 44 },
        wrist: { x: 96, y: barY },
        pelvis: { x: lerp(96, 144, p), y: lerp(96, 92, p) - inv * 44 },
        knee: { x: lerp(98, 152, p), y: lerp(118, 116, p) - inv * 76 },
        ankle: { x: lerp(98, 156, p), y: lerp(138, 136, p) - inv * 92 },
        foot: { x: lerp(106, 164, p), y: lerp(140, 138, p) - inv * 92 },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: isRings ? 'rings' : 'high_bar',
        cameraView: 'side',
        phaseLabel:
          p < 0.35
            ? 'Cuelgue inicial y elevación agrupada'
            : p < 0.7
              ? 'Inversión controlada entre los brazos'
              : 'German Hang / Extensión posterior de hombros',
        cueText: 'Skin the Cat · Brazos rectos durante toda la rotación 360°',
        highBarY: !isRings ? barY : undefined,
        ringCenters: isRings ? [{ x: 96, y: barY }, { x: 104, y: barY }] : undefined,
        trajectoryArrow: { x1: 106, y1: 106, x2: 146, y2: 64 },
        activeJointPoints: [skel.shoulderNear, skel.pelvis],
      };
    }

    case 'back_lever': {
      const isRings = eq.sceneType === 'rings';
      const barY = 18;
      const skel = mirrorSide({
        head: { x: 56, y: 78 + breath * 0.4 },
        neck: { x: 66, y: 76 + breath * 0.4 },
        shoulder: { x: 78, y: 76 + breath * 0.4 },
        elbow: { x: 88, y: 48 },
        wrist: { x: 96, y: barY },
        pelvis: { x: 122, y: 76 + breath * 0.4 },
        knee: { x: 154, y: 76 + breath * 0.4 },
        ankle: { x: 184, y: 76 + breath * 0.4 },
        foot: { x: 192, y: 80 + breath * 0.4 },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: isRings ? 'rings' : 'high_bar',
        cameraView: 'side',
        phaseLabel: 'Back Lever · Cuerpo prono horizontal bajo la barra',
        cueText: 'Brazos rectos atrás · Core y glúteos en bloqueo horizontal',
        highBarY: !isRings ? barY : undefined,
        ringCenters: isRings ? [{ x: 96, y: barY }, { x: 104, y: barY }] : undefined,
        activeJointPoints: [skel.shoulderNear, skel.pelvis],
      };
    }

    // ── Remaining 35 previously missing 2D archetypes (0/240 left in generic default!) ──

    case 'squat': {
      const drop = p * 32;
      const isBar = eq.implement === 'barbell';
      const wrist = isBar ? { x: 92, y: 46 + drop } : { x: 138, y: 54 + drop };
      const skel = mirrorSide({
        head: { x: 102 + p * 8, y: 32 + drop },
        neck: { x: 100 + p * 6, y: 42 + drop },
        shoulder: { x: 100 + p * 6, y: 48 + drop },
        elbow: isBar ? { x: 94, y: 64 + drop } : { x: 122, y: 54 + drop },
        wrist,
        pelvis: { x: 98 - p * 14, y: 80 + drop },
        knee: { x: 104 + p * 20, y: 106 + drop * 0.15 },
        ankle: { x: 100, y: 130 },
        foot: { x: 112, y: 132 },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: isBar ? 'barbell' : 'floor_mat',
        cameraView: 'side',
        phaseLabel: phase.label,
        cueText: isBar ? 'Sentadilla con barra trasera · Profundidad controlada' : 'Sentadilla libre · Pecho alto y talones firmes',
        barbellCenter: isBar ? { x: 96, y: 46 + drop } : undefined,
        trajectoryArrow: { x1: 98, y1: 112, x2: 98, y2: 76 },
        activeJointPoints: [skel.kneeNear, skel.pelvis],
      };
    }

    case 'deadlift_hinge': {
      const wrist = { x: lerp(112, 126, p), y: lerp(88, 120, p) };
      const skel = mirrorSide({
        head: { x: lerp(104, 140, p), y: lerp(34, 54, p) },
        neck: { x: lerp(102, 130, p), y: lerp(44, 60, p) },
        shoulder: { x: lerp(102, 124, p), y: lerp(50, 64, p) },
        elbow: { x: lerp(106, 125, p), y: lerp(70, 92, p) },
        wrist,
        pelvis: { x: lerp(100, 78, p), y: lerp(82, 86, p) },
        knee: { x: lerp(104, 112, p), y: lerp(108, 108, p) },
        ankle: { x: 102, y: 130 },
        foot: { x: 114, y: 132 },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: 'barbell',
        cameraView: 'side',
        phaseLabel: phase.label,
        cueText: 'Peso muerto convencional · Barra pegada a tibias y espalda neutra',
        barbellCenter: wrist,
        trajectoryArrow: { x1: 122, y1: 120, x2: 112, y2: 86 },
        activeJointPoints: [skel.pelvis, skel.kneeNear],
      };
    }

    case 'pushup':
    case 'pushup_diamond':
    case 'pushup_archer': {
      const drop = p * 22;
      const skel = mirrorSide({
        head: { x: 56, y: 88 + drop },
        neck: { x: 66, y: 92 + drop },
        shoulder: { x: 74, y: 94 + drop },
        elbow: { x: lerp(74, 88, p), y: lerp(112 + drop * 0.5, 110 + drop * 0.5, p) },
        wrist: { x: 74, y: 130 },
        pelvis: { x: 120, y: 102 + drop * 0.5 },
        knee: { x: 150, y: 114 + drop * 0.2 },
        ankle: { x: 180, y: 128 },
        foot: { x: 184, y: 132 },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: 'floor_mat',
        cameraView: 'side',
        phaseLabel: phase.label,
        cueText:
          a === 'pushup_diamond'
            ? 'Flexiones en diamante · Manos juntas bajo esternón'
            : a === 'pushup_archer'
              ? 'Flexiones arqueras · Carga unilateral con brazo asistente recto'
              : 'Flexiones estrictas · Cuerpo rígido en bloque',
        trajectoryArrow: { x1: 74, y1: 118, x2: 74, y2: 90 },
        activeJointPoints: [skel.shoulderNear, skel.elbowNear],
      };
    }

    case 'pullup_bar':
    case 'l_sit_pullup': {
      const lift = p * 32;
      const isLSit = a === 'l_sit_pullup';
      const isRings = eq.sceneType === 'rings';
      const barY = 18;
      const skel = mirrorSide({
        head: { x: 104, y: 58 - lift },
        neck: { x: 104, y: 66 - lift },
        shoulder: { x: 104, y: 70 - lift },
        elbow: { x: lerp(104, 92, p), y: lerp(44 - lift * 0.5, 64 - lift, p) },
        wrist: { x: 104, y: barY },
        pelvis: { x: 104, y: 100 - lift },
        knee: isLSit ? { x: 136, y: 98 - lift } : { x: 108, y: 122 - lift },
        ankle: isLSit ? { x: 168, y: 98 - lift } : { x: 102, y: 140 - lift },
        foot: isLSit ? { x: 174, y: 92 - lift } : { x: 110, y: 142 - lift },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: isRings ? 'rings' : 'high_bar',
        cameraView: 'side',
        phaseLabel: phase.label,
        cueText: isLSit
          ? 'Dominadas en L-Sit · Piernas a 90° durante toda la tracción'
          : 'Dominadas estrictas · Barbilla sobre la barra y descenso completo',
        highBarY: !isRings ? barY : undefined,
        ringCenters: isRings ? [{ x: 104, y: barY }, { x: 112, y: barY }] : undefined,
        trajectoryArrow: { x1: 104, y1: 94, x2: 104, y2: 56 },
        activeJointPoints: [skel.shoulderNear, skel.elbowNear],
      };
    }

    case 'lat_pulldown': {
      const wrist = { x: 106, y: lerp(18, 54, p) };
      const skel = mirrorSide({
        head: { x: 102, y: 42 },
        neck: { x: 102, y: 52 },
        shoulder: { x: 102, y: 58 },
        elbow: { x: lerp(104, 96, p), y: lerp(38, 76, p) },
        wrist,
        pelvis: { x: 102, y: 96 },
        knee: { x: 136, y: 96 },
        ankle: { x: 138, y: 130 },
        foot: { x: 150, y: 132 },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: 'cable',
        cameraView: 'side',
        phaseLabel: phase.label,
        cueText: 'Jalón al pecho en polea alta · Codos hacia abajo y atrás',
        benchRect: { x: 84, y: 100, w: 46, h: 10 },
        pulleyAnchor: { x: 112, y: 10 },
        cableTargets: [wrist],
        trajectoryArrow: { x1: 118, y1: 22, x2: 118, y2: 56 },
        activeJointPoints: [skel.shoulderNear, skel.elbowNear],
      };
    }

    case 'muscle_up': {
      const barY = 54;
      const isRings = eq.sceneType === 'rings';
      const lift = p * 54;
      const skel = mirrorSide({
        head: { x: lerp(104, 108, p), y: lerp(78, 22, p) },
        neck: { x: lerp(104, 108, p), y: lerp(86, 30, p) },
        shoulder: { x: 106, y: lerp(90, 36, p) },
        elbow: { x: lerp(104, 92, p), y: lerp(72, 46, p) },
        wrist: { x: 106, y: barY },
        pelvis: { x: 104, y: lerp(116, 66, p) },
        knee: { x: 108, y: lerp(132, 92, p) },
        ankle: { x: 104, y: lerp(144, 118, p) },
        foot: { x: 112, y: lerp(146, 122, p) },
      });
      void lift;
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: isRings ? 'rings' : 'high_bar',
        cameraView: 'side',
        phaseLabel: p < 0.45 ? 'Tracción explosiva al pecho' : 'Transición rápida y empuje de fondo arriba',
        cueText: 'Muscle-Up estricto · Falso agarre y transición fluida',
        highBarY: !isRings ? barY : undefined,
        ringCenters: isRings ? [{ x: 106, y: barY }, { x: 114, y: barY }] : undefined,
        trajectoryArrow: { x1: 122, y1: 92, x2: 122, y2: 34 },
        activeJointPoints: [skel.shoulderNear, skel.elbowNear],
      };
    }

    case 'active_hang': {
      const lift = spec.isIsometric ? breath * 0.4 : p * 10;
      const barY = 18;
      const skel = mirrorSide({
        head: { x: 104, y: 54 - lift },
        neck: { x: 104, y: 62 - lift },
        shoulder: { x: 104, y: 66 - lift },
        elbow: { x: 104, y: 42 },
        wrist: { x: 104, y: barY },
        pelvis: { x: 104, y: 96 - lift },
        knee: { x: 106, y: 118 - lift },
        ankle: { x: 104, y: 138 - lift },
        foot: { x: 112, y: 140 - lift },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: 'high_bar',
        cameraView: 'side',
        phaseLabel: spec.isIsometric
          ? 'Cuelgue activo · Hombros deprimidos y brazos rectos'
          : p > 0.5
            ? 'Depresión escapular máxima · Codos bloqueados'
            : 'Elevación escapular controlada en cuelgue',
        cueText: 'Barra fija · Codos 100% extendidos',
        highBarY: barY,
        activeJointPoints: [skel.shoulderNear],
      };
    }

    case 'tap_swing': {
      const swing = s * 22;
      const barY = 18;
      const skel = mirrorSide({
        head: { x: 104 + swing * 0.4, y: 54 },
        neck: { x: 104 + swing * 0.45, y: 62 },
        shoulder: { x: 104 + swing * 0.5, y: 66 },
        elbow: { x: 104 + swing * 0.25, y: 42 },
        wrist: { x: 104, y: barY },
        pelvis: { x: 104 + swing * 0.9, y: 94 },
        knee: { x: 104 + swing * 1.4, y: 116 - Math.abs(swing) * 0.2 },
        ankle: { x: 104 + swing * 1.8, y: 136 - Math.abs(swing) * 0.4 },
        foot: { x: 110 + swing * 1.85, y: 138 - Math.abs(swing) * 0.4 },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: 'high_bar',
        cameraView: 'side',
        phaseLabel: s > 0 ? 'Fase Hollow (patada adelante)' : 'Fase Arch (extensión trasera)',
        cueText: 'Tap Swing en barra fija · Brazos rectos y latido rítmico',
        highBarY: barY,
        trajectoryArrow: { x1: 82, y1: 126, x2: 128, y2: 126 },
        activeJointPoints: [skel.shoulderNear, skel.pelvis],
      };
    }

    case 'handstand': {
      const isWall = eq.sceneType === 'wall';
      const skel = mirrorSide({
        head: { x: 124, y: 98 + breath * 0.3 },
        neck: { x: 124, y: 88 + breath * 0.3 },
        shoulder: { x: 124, y: 82 + breath * 0.3 },
        elbow: { x: 124, y: 106 },
        wrist: { x: 124, y: 130 },
        pelvis: { x: 124, y: 48 + breath * 0.3 },
        knee: { x: 124, y: 26 + breath * 0.3 },
        ankle: { x: 124, y: 8 + breath * 0.3 },
        foot: { x: 130, y: 6 + breath * 0.3 },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: isWall ? 'wall' : 'floor_mat',
        cameraView: 'side',
        phaseLabel: isWall ? 'Pino pecho a la pared · Línea vertical apilada' : 'Handstand libre · Equilibrio en manos',
        cueText: 'Empuje activo de hombros · Costillas contenidas y glúteos firmes',
        wallX: isWall ? 148 : undefined,
        activeJointPoints: [skel.shoulderNear, skel.wristNear],
      };
    }

    case 'lateral_raise': {
      const lift = p;
      const skel: Kinematic2DSkeleton = {
        head: { x: 110, y: 32 },
        neck: { x: 110, y: 42 },
        pelvis: { x: 110, y: 82 },
        shoulderNear: { x: 94, y: 48 },
        elbowNear: { x: lerp(90, 62, lift), y: lerp(72, 50, lift) },
        wristNear: { x: lerp(90, 36, lift), y: lerp(94, 48, lift) },
        shoulderFar: { x: 126, y: 48 },
        elbowFar: { x: lerp(130, 158, lift), y: lerp(72, 50, lift) },
        wristFar: { x: lerp(130, 184, lift), y: lerp(94, 48, lift) },
        kneeNear: { x: 104, y: 106 },
        ankleNear: { x: 102, y: 130 },
        footNear: { x: 96, y: 132 },
        kneeFar: { x: 116, y: 106 },
        ankleFar: { x: 118, y: 130 },
        footFar: { x: 124, y: 132 },
      };
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: 'dumbbells',
        cameraView: 'front',
        phaseLabel: phase.label,
        cueText: 'Elevaciones laterales · Plano escapular sin encoger trapecio',
        dumbbellCenters: [skel.wristNear, skel.wristFar],
        activeJointPoints: [skel.shoulderNear, skel.shoulderFar],
      };
    }

    case 'reverse_fly': {
      const open = p;
      const skel: Kinematic2DSkeleton = {
        head: { x: 110, y: 50 },
        neck: { x: 110, y: 58 },
        pelvis: { x: 110, y: 92 },
        shoulderNear: { x: 94, y: 62 },
        elbowNear: { x: lerp(94, 62, open), y: lerp(86, 62, open) },
        wristNear: { x: lerp(96, 36, open), y: lerp(108, 60, open) },
        shoulderFar: { x: 126, y: 62 },
        elbowFar: { x: lerp(126, 158, open), y: lerp(86, 62, open) },
        wristFar: { x: lerp(124, 184, open), y: lerp(108, 60, open) },
        kneeNear: { x: 102, y: 112 },
        ankleNear: { x: 100, y: 130 },
        footNear: { x: 94, y: 132 },
        kneeFar: { x: 118, y: 112 },
        ankleFar: { x: 120, y: 130 },
        footFar: { x: 126, y: 132 },
      };
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: 'dumbbells',
        cameraView: 'front',
        phaseLabel: phase.label,
        cueText: 'Pájaros inclinados · Deltoides posterior en abducción horizontal',
        dumbbellCenters: [skel.wristNear, skel.wristFar],
        activeJointPoints: [skel.shoulderNear, skel.shoulderFar],
      };
    }

    case 'bicep_curl':
    case 'hammer_curl': {
      const isReclined = eq.sceneType.startsWith('incline_bench');
      const deg = eq.benchAngleDeg ?? 45;
      if (isReclined) {
        const rad = (deg * Math.PI) / 180;
        const seat = { x: 112, y: 102 };
        const neck = { x: seat.x - Math.cos(rad) * 38, y: seat.y - Math.sin(rad) * 38 };
        const head = { x: neck.x - Math.cos(rad) * 11, y: neck.y - Math.sin(rad) * 11 };
        const shoulder = { x: seat.x - Math.cos(rad) * 30, y: seat.y - Math.sin(rad) * 30 };
        const elbow = { x: shoulder.x - 4, y: shoulder.y + 24 };
        const wrist = { x: lerp(elbow.x, elbow.x + 22, p), y: lerp(elbow.y + 24, elbow.y - 14, p) };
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
          phaseLabel: `${phase.label} · Banco inclinado ${deg}°`,
          cueText: 'Curl inclinado · Codos fijos detrás del torso para estirar cabeza larga',
          reclinedBackrest: {
            x1: seat.x - Math.cos(rad) * 50,
            y1: seat.y - Math.sin(rad) * 50 + 8,
            x2: seat.x + 4,
            y2: seat.y + 8,
            angleDeg: deg,
          },
          dumbbellCenters: [wrist],
          trajectoryArrow: { x1: elbow.x + 4, y1: elbow.y + 20, x2: elbow.x + 22, y2: elbow.y - 12 },
          activeJointPoints: [elbow],
        };
      }
      const shoulder = { x: 102, y: 52 };
      const elbow = { x: 102, y: 78 };
      const wrist = { x: lerp(104, 122, p), y: lerp(104, 56, p) };
      const skel = mirrorSide({
        head: { x: 102, y: 34 },
        neck: { x: 102, y: 44 },
        shoulder,
        elbow,
        wrist,
        pelvis: { x: 102, y: 84 },
        knee: { x: 104, y: 108 },
        ankle: { x: 102, y: 130 },
        foot: { x: 114, y: 132 },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: eq.implement === 'dumbbells' ? 'dumbbells' : 'barbell',
        cameraView: 'side',
        phaseLabel: phase.label,
        cueText: a === 'hammer_curl' ? 'Curl martillo neutro · Codos pegados' : 'Curl de bíceps estricto · Sin balanceo lumbar',
        barbellCenter: eq.implement !== 'dumbbells' ? wrist : undefined,
        dumbbellCenters: eq.implement === 'dumbbells' ? [wrist] : undefined,
        trajectoryArrow: { x1: 114, y1: 100, x2: 124, y2: 58 },
        activeJointPoints: [elbow],
      };
    }

    case 'triceps_extension': {
      const shoulder = { x: 96, y: 52 };
      const elbow = { x: 98, y: 76 };
      const wrist = { x: lerp(118, 102, p), y: lerp(60, 102, p) };
      const skel = mirrorSide({
        head: { x: 96, y: 34 },
        neck: { x: 96, y: 44 },
        shoulder,
        elbow,
        wrist,
        pelvis: { x: 94, y: 84 },
        knee: { x: 98, y: 108 },
        ankle: { x: 96, y: 130 },
        foot: { x: 108, y: 132 },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: 'cable',
        cameraView: 'side',
        phaseLabel: phase.label,
        cueText: 'Extensión de tríceps en polea alta · Codos fijos a los costados',
        pulleyAnchor: { x: 162, y: 16 },
        cableTargets: [wrist],
        trajectoryArrow: { x1: 118, y1: 62, x2: 106, y2: 102 },
        activeJointPoints: [elbow],
      };
    }

    case 'shrugs': {
      const elev = p * 9;
      const skel: Kinematic2DSkeleton = {
        head: { x: 110, y: 32 },
        neck: { x: 110, y: 42 },
        pelvis: { x: 110, y: 82 },
        shoulderNear: { x: 94, y: 50 - elev },
        elbowNear: { x: 92, y: 76 - elev },
        wristNear: { x: 92, y: 100 - elev },
        shoulderFar: { x: 126, y: 50 - elev },
        elbowFar: { x: 128, y: 76 - elev },
        wristFar: { x: 128, y: 100 - elev },
        kneeNear: { x: 104, y: 106 },
        ankleNear: { x: 102, y: 130 },
        footNear: { x: 96, y: 132 },
        kneeFar: { x: 116, y: 106 },
        ankleFar: { x: 118, y: 130 },
        footFar: { x: 124, y: 132 },
      };
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: 'dumbbells',
        cameraView: 'front',
        phaseLabel: phase.label,
        cueText: 'Encogimientos de trapecio · Elevación vertical pura sin rotar hombros',
        dumbbellCenters: [skel.wristNear, skel.wristFar],
        activeJointPoints: [skel.shoulderNear, skel.shoulderFar],
      };
    }

    case 'calf_raise': {
      const lift = p * 12;
      const skel = mirrorSide({
        head: { x: 106, y: 32 - lift },
        neck: { x: 106, y: 42 - lift },
        shoulder: { x: 106, y: 48 - lift },
        elbow: { x: 106, y: 72 - lift },
        wrist: { x: 106, y: 94 - lift },
        pelvis: { x: 106, y: 82 - lift },
        knee: { x: 108, y: 106 - lift },
        ankle: { x: 106, y: 128 - lift },
        foot: { x: 118, y: 132 },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: 'floor_mat',
        cameraView: 'side',
        phaseLabel: phase.label,
        cueText: 'Elevación de talones de pie · Flexión plantar completa con pausa',
        trajectoryArrow: { x1: 122, y1: 128, x2: 122, y2: 108 },
        activeJointPoints: [skel.ankleNear],
      };
    }

    case 'kettlebell_swing': {
      const kb = { x: lerp(92, 162, p), y: lerp(104, 52, p) };
      const skel = mirrorSide({
        head: { x: lerp(128, 102, p), y: lerp(54, 34, p) },
        neck: { x: lerp(120, 102, p), y: lerp(60, 44, p) },
        shoulder: { x: lerp(116, 102, p), y: lerp(64, 50, p) },
        elbow: { x: lerp(104, 132, p), y: lerp(84, 52, p) },
        wrist: kb,
        pelvis: { x: lerp(78, 104, p), y: lerp(86, 82, p) },
        knee: { x: lerp(102, 106, p), y: 108 },
        ankle: { x: 100, y: 130 },
        foot: { x: 112, y: 132 },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: 'kettlebell',
        cameraView: 'side',
        phaseLabel: phase.label,
        cueText: 'Kettlebell Swing · Extensión explosiva de cadera con brazos relajados',
        kettlebellPos: kb,
        trajectoryArrow: { x1: 98, y1: 102, x2: 158, y2: 52 },
        activeJointPoints: [skel.pelvis],
      };
    }

    case 'crunch_core': {
      if (eq.sceneType === 'cable_high') {
        const skel = mirrorSide({
          head: { x: lerp(108, 134, p), y: lerp(54, 96, p) },
          neck: { x: lerp(104, 126, p), y: lerp(62, 92, p) },
          shoulder: { x: lerp(102, 120, p), y: lerp(68, 90, p) },
          elbow: { x: lerp(114, 134, p), y: lerp(62, 104, p) },
          wrist: { x: lerp(114, 136, p), y: lerp(52, 94, p) },
          pelvis: { x: 96, y: 98 },
          knee: { x: 106, y: 128 },
          ankle: { x: 76, y: 128 },
          foot: { x: 72, y: 132 },
        });
        return {
          ...baseMeta,
          skeleton: skel,
          apparatus: 'cable',
          cameraView: 'side',
          phaseLabel: phase.label,
          cueText: 'Crunch de rodillas en polea alta · Flexión dorsal con cadera fija',
          pulleyAnchor: { x: 184, y: 18 },
          cableTargets: [skel.wristNear],
          trajectoryArrow: { x1: 116, y1: 58, x2: 134, y2: 96 },
          activeJointPoints: [skel.shoulderNear, skel.pelvis],
        };
      }
      const skel = mirrorSide({
        head: { x: lerp(56, 94, p), y: lerp(120, 74, p) },
        neck: { x: lerp(66, 98, p), y: lerp(122, 84, p) },
        shoulder: { x: lerp(74, 102, p), y: lerp(122, 90, p) },
        elbow: { x: lerp(72, 114, p), y: lerp(104, 82, p) },
        wrist: { x: lerp(62, 102, p), y: lerp(112, 74, p) },
        pelvis: { x: 116, y: 124 },
        knee: { x: 142, y: 96 },
        ankle: { x: 162, y: 130 },
        foot: { x: 172, y: 132 },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: 'floor_mat',
        cameraView: 'side',
        phaseLabel: phase.label,
        cueText: 'Crunch abdominal · Flexión controlada sin tirar del cuello',
        activeJointPoints: [skel.pelvis],
      };
    }

    case 'pallof_press': {
      const ext = p;
      const skel = mirrorSide({
        head: { x: 96, y: 34 },
        neck: { x: 96, y: 44 },
        shoulder: { x: 96, y: 50 },
        elbow: { x: lerp(100, 122, ext), y: lerp(72, 62, ext) },
        wrist: { x: lerp(112, 148, ext), y: 62 },
        pelvis: { x: 96, y: 84 },
        knee: { x: 102, y: 108 },
        ankle: { x: 98, y: 130 },
        foot: { x: 110, y: 132 },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: 'cable',
        cameraView: 'side',
        phaseLabel: phase.label,
        cueText: 'Pallof Press · Antirotación estricta del tronco frente a la polea',
        pulleyAnchor: { x: 186, y: 62 },
        cableTargets: [skel.wristNear],
        trajectoryArrow: { x1: 114, y1: 62, x2: 150, y2: 62 },
        activeJointPoints: [skel.pelvis, skel.wristNear],
      };
    }

    case 'cardio_run':
    case 'running_drill': {
      const isDrill = a === 'running_drill';
      const skel = mirrorSide({
        head: { x: 112, y: 32 - Math.abs(s) * 4 },
        neck: { x: 108, y: 42 - Math.abs(s) * 4 },
        shoulder: { x: 106, y: 48 - Math.abs(s) * 4 },
        elbow: { x: 106 + s * 16, y: 68 },
        wrist: { x: 122 + s * 20, y: 58 - s * 10 },
        farArm: {
          elbow: { x: 106 - s * 16, y: 68 },
          wrist: { x: 122 - s * 20, y: 58 + s * 10 },
        },
        pelvis: { x: 102, y: 82 - Math.abs(s) * 4 },
        knee: { x: 106 + s * 26, y: 104 - Math.max(0, s) * (isDrill ? 22 : 14) },
        ankle: { x: 100 + s * 22, y: 128 - Math.max(0, s) * (isDrill ? 20 : 12) },
        foot: { x: 112 + s * 22, y: 130 - Math.max(0, s) * (isDrill ? 20 : 12) },
        farLeg: {
          knee: { x: 106 - s * 26, y: 104 - Math.max(0, -s) * (isDrill ? 22 : 14) },
          ankle: { x: 100 - s * 22, y: 128 - Math.max(0, -s) * (isDrill ? 20 : 12) },
          foot: { x: 112 - s * 22, y: 130 - Math.max(0, -s) * (isDrill ? 20 : 12) },
        },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: 'floor_mat',
        cameraView: 'side',
        phaseLabel: isDrill ? 'Técnica de carrera (A/B-Skip) · Rodilla alta y tobillo armado' : 'Zancada cíclica continua · Braceo coordinado',
        cueText: 'Cadencia fluida · Tronco ligeramente inclinado',
        activeJointPoints: [skel.kneeNear, skel.pelvis],
      };
    }

    case 'cycling': {
      const ang = clamp01(t01) * Math.PI * 2;
      const cx = 114;
      const cy = 118;
      const r = 14;
      const footNear = { x: cx + Math.cos(ang) * r, y: cy + Math.sin(ang) * r };
      const footFar = { x: cx - Math.cos(ang) * r, y: cy - Math.sin(ang) * r };
      const skel = mirrorSide({
        head: { x: 126, y: 40 },
        neck: { x: 118, y: 48 },
        shoulder: { x: 112, y: 54 },
        elbow: { x: 132, y: 66 },
        wrist: { x: 152, y: 64 },
        pelvis: { x: 82, y: 78 },
        knee: { x: (82 + footNear.x) * 0.5 + 14, y: (78 + footNear.y) * 0.5 - 10 },
        ankle: { x: footNear.x - 4, y: footNear.y - 2 },
        foot: footNear,
        farLeg: {
          knee: { x: (82 + footFar.x) * 0.5 + 14, y: (78 + footFar.y) * 0.5 - 10 },
          ankle: { x: footFar.x - 4, y: footFar.y - 2 },
          foot: footFar,
        },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: 'ergometer',
        cameraView: 'side',
        phaseLabel: 'Ciclismo · Pedaleo redondo y constante',
        cueText: 'Bicicleta ergométrica · Cadencia estable',
        activeJointPoints: [skel.kneeNear],
      };
    }

    case 'rowing_erg': {
      const skel = mirrorSide({
        head: { x: lerp(104, 74, p), y: 44 },
        neck: { x: lerp(102, 76, p), y: 54 },
        shoulder: { x: lerp(100, 78, p), y: 60 },
        elbow: { x: lerp(128, 66, p), y: lerp(72, 78, p) },
        wrist: { x: lerp(154, 94, p), y: 78 },
        pelvis: { x: lerp(114, 86, p), y: 98 },
        knee: { x: lerp(142, 128, p), y: lerp(76, 98, p) },
        ankle: { x: 162, y: 108 },
        foot: { x: 168, y: 98 },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: 'ergometer',
        cameraView: 'side',
        phaseLabel: p > 0.5 ? 'Empuje de piernas y tirón al esternón' : 'Recuperación controlada adelante',
        cueText: 'Remo ergómetro · Secuencia piernas -> cadera -> brazos',
        pulleyAnchor: { x: 186, y: 78 },
        cableTargets: [skel.wristNear],
        activeJointPoints: [skel.kneeNear, skel.elbowNear],
      };
    }

    case 'swimming': {
      const skel = mirrorSide({
        head: { x: 56, y: 78 },
        neck: { x: 66, y: 80 },
        shoulder: { x: 76, y: 80 },
        elbow: { x: 76 + Math.cos(t01 * Math.PI * 2) * 20, y: 80 + Math.sin(t01 * Math.PI * 2) * 18 },
        wrist: { x: 76 + Math.cos(t01 * Math.PI * 2) * 38, y: 80 + Math.sin(t01 * Math.PI * 2) * 26 },
        farArm: {
          elbow: { x: 76 - Math.cos(t01 * Math.PI * 2) * 20, y: 80 - Math.sin(t01 * Math.PI * 2) * 18 },
          wrist: { x: 76 - Math.cos(t01 * Math.PI * 2) * 38, y: 80 - Math.sin(t01 * Math.PI * 2) * 26 },
        },
        pelvis: { x: 118, y: 82 },
        knee: { x: 150, y: 82 + s * 6 },
        ankle: { x: 180, y: 82 + s * 12 },
        foot: { x: 188, y: 84 + s * 12 },
        farLeg: {
          knee: { x: 150, y: 82 - s * 6 },
          ankle: { x: 180, y: 82 - s * 12 },
          foot: { x: 188, y: 84 - s * 12 },
        },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: 'floor_mat',
        cameraView: 'side',
        phaseLabel: 'Natación crol · Brazada alterna y patada continua',
        cueText: 'Cuerpo hidrodinámico horizontal · Rotación controlada',
        activeJointPoints: [skel.shoulderNear],
      };
    }

    case 'burpee': {
      const standing = p > 0.55;
      const u = standing ? (p - 0.55) / 0.45 : p / 0.55;
      const skel = mirrorSide({
        head: { x: lerp(56, 108, u), y: lerp(96, 26, u) },
        neck: { x: lerp(66, 108, u), y: lerp(100, 36, u) },
        shoulder: { x: lerp(74, 108, u), y: lerp(102, 42, u) },
        elbow: { x: lerp(74, 108, u), y: lerp(116, 24, u) },
        wrist: { x: lerp(74, 108, u), y: lerp(130, 8, u) },
        pelvis: { x: lerp(120, 108, u), y: lerp(108, 76, u) },
        knee: { x: lerp(150, 110, u), y: lerp(118, 102, u) },
        ankle: { x: lerp(180, 108, u), y: lerp(128, 124, u) },
        foot: { x: lerp(184, 118, u), y: lerp(132, 126, u) },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: 'floor_mat',
        cameraView: 'side',
        phaseLabel: standing ? 'Salto vertical con extensión completa' : 'Plancha baja en suelo',
        cueText: 'Burpee completo · Transición fluida suelo-salto',
        activeJointPoints: [skel.pelvis],
      };
    }

    case 'farmers_walk':
    case 'sled_push':
    case 'log_press':
    case 'sandbag_shoulder':
    case 'atlas_stone': {
      if (a === 'sled_push') {
        const skel = mirrorSide({
          head: { x: 118, y: 54 },
          neck: { x: 110, y: 60 },
          shoulder: { x: 104, y: 64 },
          elbow: { x: 126, y: 68 },
          wrist: { x: 146, y: 72 },
          pelvis: { x: 76, y: 84 },
          knee: { x: 86 + s * 22, y: 106 - Math.max(0, s) * 10 },
          ankle: { x: 68 + s * 22, y: 130 - Math.max(0, s) * 8 },
          foot: { x: 78 + s * 22, y: 132 - Math.max(0, s) * 8 },
          farLeg: {
            knee: { x: 86 - s * 22, y: 106 - Math.max(0, -s) * 10 },
            ankle: { x: 68 - s * 22, y: 130 - Math.max(0, -s) * 8 },
            foot: { x: 78 - s * 22, y: 132 - Math.max(0, -s) * 8 },
          },
        });
        return {
          ...baseMeta,
          skeleton: skel,
          apparatus: 'box',
          cameraView: 'side',
          phaseLabel: 'Empuje de trineo pesado · Inclinación 45° y zancada potente',
          cueText: 'Brazos rígidos contra postes · Impulso continuo',
          boxRect: { x: 146, y: 68, w: 42, h: 64 },
          activeJointPoints: [skel.kneeNear, skel.pelvis],
        };
      }
      if (a === 'log_press' || a === 'sandbag_shoulder' || a === 'atlas_stone') {
        const lift = p;
        const wrist = { x: lerp(116, 108, lift), y: lerp(108, a === 'log_press' ? 14 : 44, lift) };
        const skel = mirrorSide({
          head: { x: lerp(120, 104, lift), y: lerp(54, 34, lift) },
          neck: { x: lerp(114, 104, lift), y: lerp(62, 44, lift) },
          shoulder: { x: lerp(110, 104, lift), y: lerp(66, 50, lift) },
          elbow: { x: lerp(114, 108, lift), y: lerp(88, a === 'log_press' ? 32 : 66, lift) },
          wrist,
          pelvis: { x: lerp(88, 104, lift), y: lerp(90, 82, lift) },
          knee: { x: lerp(112, 106, lift), y: 108 },
          ankle: { x: 102, y: 130 },
          foot: { x: 114, y: 132 },
        });
        return {
          ...baseMeta,
          skeleton: skel,
          apparatus: a === 'log_press' ? 'barbell' : 'floor_mat',
          cameraView: 'side',
          phaseLabel: phase.label,
          cueText:
            a === 'log_press'
              ? 'Log Press · Empuje vertical sobre cabeza'
              : a === 'atlas_stone'
                ? 'Atlas Stone · Carga explosiva desde suelo a extensión'
                : 'Sandbag al hombro · Extensión de cadera y carga limpia',
          barbellCenter: a === 'log_press' ? wrist : undefined,
          kettlebellPos: a !== 'log_press' ? wrist : undefined,
          activeJointPoints: [skel.pelvis, skel.shoulderNear],
        };
      }
      // farmers_walk
      const skel = mirrorSide({
        head: { x: 106, y: 34 },
        neck: { x: 106, y: 44 },
        shoulder: { x: 106, y: 50 },
        elbow: { x: 106, y: 76 },
        wrist: { x: 106, y: 98 },
        pelvis: { x: 106, y: 82 },
        knee: { x: 106 + s * 18, y: 106 },
        ankle: { x: 104 + s * 22, y: 130 },
        foot: { x: 114 + s * 22, y: 132 },
        farLeg: {
          knee: { x: 106 - s * 18, y: 106 },
          ankle: { x: 104 - s * 22, y: 130 },
          foot: { x: 114 - s * 22, y: 132 },
        },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: 'dumbbells',
        cameraView: 'side',
        phaseLabel: 'Paseo del granjero · Pasos firmes y tronco vertical',
        cueText: 'Hombros atrás y abajo · Agarre de hierro',
        dumbbellCenters: [skel.wristNear],
        activeJointPoints: [skel.shoulderNear, skel.pelvis],
      };
    }

    case 'tibialis_raise': {
      const lift = p * 8;
      const skel = mirrorSide({
        head: { x: 150, y: 34 },
        neck: { x: 150, y: 44 },
        shoulder: { x: 150, y: 50 },
        elbow: { x: 150, y: 74 },
        wrist: { x: 148, y: 94 },
        pelvis: { x: 148, y: 82 },
        knee: { x: 132, y: 106 },
        ankle: { x: 116, y: 128 },
        foot: { x: 102, y: 130 - lift },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: 'wall',
        cameraView: 'side',
        phaseLabel: phase.label,
        cueText: 'Elevación tibial en pared · Dorsiflexión completa sobre talones',
        wallX: 162,
        activeJointPoints: [skel.ankleNear, skel.footNear],
      };
    }

    case 'hip_airplane': {
      const roll = s * 14;
      const skel = mirrorSide({
        head: { x: 64, y: 66 },
        neck: { x: 74, y: 70 },
        shoulder: { x: 82, y: 72 },
        elbow: { x: 82, y: 56 + roll },
        wrist: { x: 82, y: 40 + roll },
        farArm: {
          elbow: { x: 82, y: 88 - roll },
          wrist: { x: 82, y: 104 - roll },
        },
        pelvis: { x: 114, y: 76 },
        knee: { x: 116, y: 104 },
        ankle: { x: 114, y: 130 },
        foot: { x: 124, y: 132 },
        farLeg: {
          knee: { x: 148, y: 74 },
          ankle: { x: 180, y: 74 },
          foot: { x: 186, y: 68 },
        },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: 'floor_mat',
        cameraView: 'side',
        phaseLabel: 'Hip Airplane · Rotación pélvica controlada en apoyo monopodal',
        cueText: 'Equilibrio sobre una pierna · Apertura y cierre de cadera',
        activeJointPoints: [skel.pelvis],
      };
    }

    case 'thoracic_rotation': {
      const open = p;
      const skel = mirrorSide({
        head: { x: 70, y: 74 },
        neck: { x: 80, y: 80 },
        shoulder: { x: 86, y: 82 },
        elbow: { x: lerp(88, 78, open), y: lerp(106, 54, open) },
        wrist: { x: lerp(90, 72, open), y: lerp(128, 28, open) },
        farArm: {
          elbow: { x: 88, y: 106 },
          wrist: { x: 88, y: 130 },
        },
        pelvis: { x: 128, y: 84 },
        knee: { x: 128, y: 126 },
        ankle: { x: 158, y: 128 },
        foot: { x: 164, y: 130 },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: 'floor_mat',
        cameraView: 'side',
        phaseLabel: phase.label,
        cueText: 'Cuadrupedia · Rotación torácica abriendo pecho al techo',
        trajectoryArrow: { x1: 92, y1: 112, x2: 74, y2: 34 },
        activeJointPoints: [skel.shoulderNear],
      };
    }

    case 'happy_baby_stretch': {
      const skel = mirrorSide({
        head: { x: 58, y: 118 },
        neck: { x: 68, y: 122 },
        shoulder: { x: 78, y: 122 },
        elbow: { x: 102, y: 104 },
        wrist: { x: 128, y: 88 + breath * 0.6 },
        pelvis: { x: 122, y: 124 },
        knee: { x: 112, y: 100 + breath * 0.6 },
        ankle: { x: 128, y: 86 + breath * 0.6 },
        foot: { x: 136, y: 84 + breath * 0.6 },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: 'floor_mat',
        cameraView: 'side',
        phaseLabel: 'Bebé feliz · Apertura profunda de cadera y lumbar relajada',
        cueText: 'Supino · Manos toman borde externo de los pies',
        activeJointPoints: [skel.pelvis],
      };
    }

    case 'neck_training': {
      const nod = s * 8;
      const skel = mirrorSide({
        head: { x: 106 + nod, y: 34 + Math.abs(nod) * 0.4 },
        neck: { x: 104, y: 46 },
        shoulder: { x: 104, y: 52 },
        elbow: { x: 104, y: 76 },
        wrist: { x: 106, y: 96 },
        pelvis: { x: 104, y: 86 },
        knee: { x: 106, y: 108 },
        ankle: { x: 104, y: 130 },
        foot: { x: 116, y: 132 },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: 'cable',
        cameraView: 'side',
        phaseLabel: phase.label,
        cueText: 'Fortalecimiento cervical controlado con banda o arnés',
        pulleyAnchor: { x: 184, y: 36 },
        cableTargets: [skel.head],
        activeJointPoints: [skel.neck],
      };
    }

    case 'wrist_prep': {
      const lean = p * 18;
      const skel = mirrorSide({
        head: { x: 74 - lean * 0.6, y: 66 },
        neck: { x: 84 - lean * 0.6, y: 74 },
        shoulder: { x: 90 - lean * 0.7, y: 80 },
        elbow: { x: 92 - lean * 0.35, y: 104 },
        wrist: { x: 94, y: 130 },
        pelvis: { x: 134 - lean * 0.4, y: 86 },
        knee: { x: 134, y: 128 },
        ankle: { x: 162, y: 128 },
        foot: { x: 168, y: 132 },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: 'floor_mat',
        cameraView: 'side',
        phaseLabel: phase.label,
        cueText: 'Movilidad y carga progresiva de muñecas · Brazos rectos',
        trajectoryArrow: { x1: 94, y1: 72, x2: 72, y2: 72 },
        activeJointPoints: [skel.wristNear],
      };
    }

    case 'shoulder_flexion': {
      const slide = p * 26;
      const skel = mirrorSide({
        head: { x: 112, y: 36 },
        neck: { x: 112, y: 46 },
        shoulder: { x: 112, y: 52 },
        elbow: { x: 136, y: 60 - slide * 0.7 },
        wrist: { x: 158, y: 42 - slide },
        pelvis: { x: 112, y: 84 },
        knee: { x: 114, y: 108 },
        ankle: { x: 112, y: 130 },
        foot: { x: 124, y: 132 },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: 'wall',
        cameraView: 'side',
        phaseLabel: phase.label,
        cueText: 'Wall Slides / Flexión de hombro · Costillas bajas sin arquear lumbar',
        wallX: 162,
        trajectoryArrow: { x1: 152, y1: 44, x2: 152, y2: 16 },
        activeJointPoints: [skel.shoulderNear],
      };
    }

    case 'splits_pancake': {
      const fold = p * 28;
      const skel = mirrorSide({
        head: { x: 104 + fold * 1.1, y: 54 + fold },
        neck: { x: 100 + fold * 0.9, y: 64 + fold * 0.9 },
        shoulder: { x: 96 + fold * 0.8, y: 72 + fold * 0.85 },
        elbow: { x: 118 + fold * 0.9, y: 88 + fold * 0.7 },
        wrist: { x: 142 + fold * 0.9, y: 102 + fold * 0.6 },
        pelvis: { x: 88, y: 122 },
        knee: { x: 132, y: 126 },
        ankle: { x: 174, y: 128 },
        foot: { x: 180, y: 122 },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: 'floor_mat',
        cameraView: 'side',
        phaseLabel: phase.label,
        cueText: 'Pancake / Splits · Bisagra pélvica larga con columna recta',
        trajectoryArrow: { x1: 106, y1: 60, x2: 134, y2: 96 },
        activeJointPoints: [skel.pelvis],
      };
    }

    case 'gym_bridge': {
      const skel = mirrorSide({
        head: { x: 78, y: 92 + breath * 0.4 },
        neck: { x: 82, y: 84 + breath * 0.4 },
        shoulder: { x: 82, y: 78 + breath * 0.4 },
        elbow: { x: 74, y: 104 },
        wrist: { x: 68, y: 130 },
        pelvis: { x: 116, y: 66 + breath * 0.4 },
        knee: { x: 146, y: 92 + breath * 0.2 },
        ankle: { x: 158, y: 128 },
        foot: { x: 168, y: 132 },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: 'floor_mat',
        cameraView: 'side',
        phaseLabel: 'Puente gimnástico · Apertura torácica y empuje de hombros',
        cueText: 'Manos y pies firmes · Extensión uniforme de espalda',
        activeJointPoints: [skel.shoulderNear, skel.pelvis],
      };
    }

    case 'cartwheel': {
      const ang = lerp(-1.1, 1.1, p);
      const cx = 110;
      const cy = 74;
      const skel: Kinematic2DSkeleton = {
        head: { x: cx - Math.sin(ang) * 26, y: cy + Math.cos(ang) * 26 },
        neck: { x: cx - Math.sin(ang) * 18, y: cy + Math.cos(ang) * 18 },
        pelvis: { x: cx + Math.sin(ang) * 12, y: cy - Math.cos(ang) * 12 },
        shoulderNear: { x: cx - Math.sin(ang) * 16 - 10, y: cy + Math.cos(ang) * 16 },
        elbowNear: { x: cx - Math.sin(ang) * 34 - 14, y: cy + Math.cos(ang) * 34 },
        wristNear: { x: cx - Math.sin(ang) * 52 - 16, y: Math.min(130, cy + Math.cos(ang) * 52) },
        shoulderFar: { x: cx - Math.sin(ang) * 16 + 10, y: cy + Math.cos(ang) * 16 },
        elbowFar: { x: cx - Math.sin(ang) * 34 + 14, y: cy + Math.cos(ang) * 34 },
        wristFar: { x: cx - Math.sin(ang) * 52 + 16, y: Math.min(130, cy + Math.cos(ang) * 52) },
        kneeNear: { x: cx + Math.sin(ang) * 28 - 18, y: Math.max(12, cy - Math.cos(ang) * 28) },
        ankleNear: { x: cx + Math.sin(ang) * 46 - 30, y: Math.max(8, cy - Math.cos(ang) * 46) },
        footNear: { x: cx + Math.sin(ang) * 52 - 34, y: Math.max(6, cy - Math.cos(ang) * 52) },
        kneeFar: { x: cx + Math.sin(ang) * 28 + 18, y: Math.max(12, cy - Math.cos(ang) * 28) },
        ankleFar: { x: cx + Math.sin(ang) * 46 + 30, y: Math.max(8, cy - Math.cos(ang) * 46) },
        footFar: { x: cx + Math.sin(ang) * 52 + 34, y: Math.max(6, cy - Math.cos(ang) * 52) },
      };
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: 'floor_mat',
        cameraView: 'front',
        phaseLabel: 'Rueda lateral (Cartwheel) · Paso por vertical con piernas extendidas',
        cueText: 'Apoyo alterno mano-mano-pie-pie en línea recta',
        activeJointPoints: [skel.pelvis],
      };
    }

    case 'forward_roll': {
      const prog = p;
      const cx = lerp(74, 146, prog);
      const skel = mirrorSide({
        head: { x: cx - 10, y: lerp(112, 72, prog) },
        neck: { x: cx - 4, y: lerp(102, 78, prog) },
        shoulder: { x: cx, y: lerp(96, 82, prog) },
        elbow: { x: cx + 10, y: lerp(112, 96, prog) },
        wrist: { x: cx + 16, y: lerp(128, 108, prog) },
        pelvis: { x: cx + 14, y: lerp(88, 114, prog) },
        knee: { x: cx + 26, y: lerp(104, 108, prog) },
        ankle: { x: cx + 18, y: lerp(126, 128, prog) },
        foot: { x: cx + 26, y: 132 },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: 'floor_mat',
        cameraView: 'side',
        phaseLabel: 'Rodada adelante · Mentón al pecho y espalda redondeada',
        cueText: 'Apoyo en escápulas (nunca en coronilla)',
        activeJointPoints: [skel.pelvis],
      };
    }

    case 'back_handspring': {
      const arch = Math.sin(p * Math.PI);
      const skel = mirrorSide({
        head: { x: lerp(146, 72, p), y: lerp(42, 86, arch) },
        neck: { x: lerp(144, 78, p), y: lerp(52, 80, arch) },
        shoulder: { x: lerp(140, 84, p), y: lerp(58, 76, arch) },
        elbow: { x: lerp(136, 80, p), y: lerp(42, 102, arch) },
        wrist: { x: lerp(132, 78, p), y: lerp(26, 128, arch) },
        pelvis: { x: lerp(138, 114, p), y: lerp(86, 52, arch) },
        knee: { x: lerp(142, 138, p), y: lerp(108, 66, arch) },
        ankle: { x: lerp(138, 152, p), y: lerp(130, 88, arch) },
        foot: { x: lerp(148, 160, p), y: lerp(132, 92, arch) },
      });
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: 'floor_mat',
        cameraView: 'side',
        phaseLabel: 'Flic-flac / Rondada · Impulso atrás con empuje de hombros',
        cueText: 'Arco elástico y bloqueo rápido de manos',
        activeJointPoints: [skel.shoulderNear, skel.pelvis],
      };
    }

    case 'balance_beam': {
      const skel: Kinematic2DSkeleton = {
        head: { x: 110, y: 24 + breath * 0.3 },
        neck: { x: 110, y: 34 + breath * 0.3 },
        pelvis: { x: 110, y: 68 + breath * 0.3 },
        shoulderNear: { x: 96, y: 38 + breath * 0.3 },
        elbowNear: { x: 68, y: 40 + breath * 0.3 },
        wristNear: { x: 42, y: 40 + breath * 0.3 },
        shoulderFar: { x: 124, y: 38 + breath * 0.3 },
        elbowFar: { x: 152, y: 40 + breath * 0.3 },
        wristFar: { x: 178, y: 40 + breath * 0.3 },
        kneeNear: { x: 106, y: 86 },
        ankleNear: { x: 106, y: 102 },
        footNear: { x: 102, y: 104 },
        kneeFar: { x: 118, y: 82 },
        ankleFar: { x: 112, y: 94 },
        footFar: { x: 112, y: 98 },
      };
      return {
        ...baseMeta,
        skeleton: skel,
        apparatus: 'box',
        cameraView: 'front',
        phaseLabel: 'Equilibrio en viga · Postura erguida en relevé',
        cueText: 'Brazos en cruz · Centro de gravedad alineado sobre la viga',
        boxRect: { x: 84, y: 104, w: 52, h: 28 },
        activeJointPoints: [skel.ankleNear, skel.pelvis],
      };
    }

    default:
      return null;
  }
}
