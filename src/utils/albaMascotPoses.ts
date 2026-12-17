export type AlbaCoachMood =
  | 'idle'
  | 'greeting'
  | 'listening'
  | 'talking'
  | 'resting'
  | 'cheering'
  | 'motivation'
  | 'thinking'
  | 'supportive';

export type CameraAnglePreset = 'three_quarter' | 'front' | 'side' | 'back';

export interface JointPoseTargets {
  /** Root character Y offset relative to grounded floor pad */
  rootY: number;
  /** Root X/Z tilt in radians */
  torsoPitch: number;
  torsoRoll: number;
  torsoYaw: number;
  headPitch: number;
  headYaw: number;
  /** Upper/lower limbs in radians */
  leftShoulderX: number;
  leftShoulderY?: number; // Rotación medial/lateral de hombro
  leftShoulderZ: number;
  leftElbowX: number;
  leftForearmY?: number; // Pronación (+) / Supinación (-) / Neutro (0)
  leftWristZ?: number; // Desviación radial / cubital
  rightShoulderX: number;
  rightShoulderY?: number;
  rightShoulderZ: number;
  rightElbowX: number;
  rightForearmY?: number;
  rightWristZ?: number;
  /** Escápula: elevación (+) / depresión (-) y protracción/antepulsión (+) / retracción (-) */
  shoulderElevate?: number;
  shoulderProtract?: number;
  leftHipX: number;
  leftHipY?: number; // Rotación medial/lateral de cadera
  leftHipZ: number;
  leftKneeX: number;
  leftAnkleX?: number; // Dorsiflexión (-) / Flexión plantar (+)
  leftAnkleZ?: number; // Inversión / Eversión del pie
  rightHipX: number;
  rightHipY?: number;
  rightHipZ: number;
  rightKneeX: number;
  rightAnkleX?: number;
  rightAnkleZ?: number;
  expression: 'calm' | 'happy' | 'focused' | 'concerned';
  mouthOpen?: number;
}

export const BASE_STANDING_POSE: JointPoseTargets = {
  rootY: 0,
  torsoPitch: 0,
  torsoRoll: 0,
  torsoYaw: 0,
  headPitch: 0,
  headYaw: 0,
  leftShoulderX: 0.06,
  leftShoulderY: 0,
  leftShoulderZ: 0.14,
  leftElbowX: -0.18,
  leftForearmY: 0,
  leftWristZ: 0,
  rightShoulderX: 0.06,
  rightShoulderY: 0,
  rightShoulderZ: -0.14,
  rightElbowX: -0.18,
  rightForearmY: 0,
  rightWristZ: 0,
  shoulderElevate: 0,
  shoulderProtract: 0,
  leftHipX: 0,
  leftHipY: 0,
  leftHipZ: 0.04,
  leftKneeX: 0.04,
  leftAnkleX: 0,
  leftAnkleZ: 0,
  rightHipX: 0,
  rightHipY: 0,
  rightHipZ: -0.04,
  rightKneeX: 0.04,
  rightAnkleX: 0,
  rightAnkleZ: 0,
  expression: 'calm',
  mouthOpen: 0,
};

export function interpolateJointPose(
  a: JointPoseTargets,
  b: JointPoseTargets,
  alpha: number
): JointPoseTargets {
  const t = Math.max(0, Math.min(1, alpha));
  const lerp = (x: number, y: number) => x + (y - x) * t;
  return {
    rootY: lerp(a.rootY, b.rootY),
    torsoPitch: lerp(a.torsoPitch, b.torsoPitch),
    torsoRoll: lerp(a.torsoRoll, b.torsoRoll),
    torsoYaw: lerp(a.torsoYaw, b.torsoYaw),
    headPitch: lerp(a.headPitch, b.headPitch),
    headYaw: lerp(a.headYaw, b.headYaw),
    leftShoulderX: lerp(a.leftShoulderX, b.leftShoulderX),
    leftShoulderY: lerp(a.leftShoulderY ?? 0, b.leftShoulderY ?? 0),
    leftShoulderZ: lerp(a.leftShoulderZ, b.leftShoulderZ),
    leftElbowX: lerp(a.leftElbowX, b.leftElbowX),
    leftForearmY: lerp(a.leftForearmY ?? 0, b.leftForearmY ?? 0),
    leftWristZ: lerp(a.leftWristZ ?? 0, b.leftWristZ ?? 0),
    rightShoulderX: lerp(a.rightShoulderX, b.rightShoulderX),
    rightShoulderY: lerp(a.rightShoulderY ?? 0, b.rightShoulderY ?? 0),
    rightShoulderZ: lerp(a.rightShoulderZ, b.rightShoulderZ),
    rightElbowX: lerp(a.rightElbowX, b.rightElbowX),
    rightForearmY: lerp(a.rightForearmY ?? 0, b.rightForearmY ?? 0),
    rightWristZ: lerp(a.rightWristZ ?? 0, b.rightWristZ ?? 0),
    shoulderElevate: lerp(a.shoulderElevate ?? 0, b.shoulderElevate ?? 0),
    shoulderProtract: lerp(a.shoulderProtract ?? 0, b.shoulderProtract ?? 0),
    leftHipX: lerp(a.leftHipX, b.leftHipX),
    leftHipY: lerp(a.leftHipY ?? 0, b.leftHipY ?? 0),
    leftHipZ: lerp(a.leftHipZ, b.leftHipZ),
    leftKneeX: lerp(a.leftKneeX, b.leftKneeX),
    leftAnkleX: lerp(a.leftAnkleX ?? 0, b.leftAnkleX ?? 0),
    leftAnkleZ: lerp(a.leftAnkleZ ?? 0, b.leftAnkleZ ?? 0),
    rightHipX: lerp(a.rightHipX, b.rightHipX),
    rightHipY: lerp(a.rightHipY ?? 0, b.rightHipY ?? 0),
    rightHipZ: lerp(a.rightHipZ, b.rightHipZ),
    rightKneeX: lerp(a.rightKneeX, b.rightKneeX),
    rightAnkleX: lerp(a.rightAnkleX ?? 0, b.rightAnkleX ?? 0),
    rightAnkleZ: lerp(a.rightAnkleZ ?? 0, b.rightAnkleZ ?? 0),
    expression: t >= 0.5 ? b.expression : a.expression,
    mouthOpen: lerp(a.mouthOpen ?? 0, b.mouthOpen ?? 0),
  };
}

/**
 * Computes joint targets strictly for the interactive Michi / Alba 3D companion avatar
 * moods (idle, greeting, listening, talking, resting, cheering, motivation, thinking, supportive).
 */
export function resolveAlbaMascotPose(
  pose: AlbaCoachMood,
  phase: 0 | 1
): JointPoseTargets {
  switch (pose) {
    case 'greeting':
      return {
        ...BASE_STANDING_POSE,
        torsoYaw: -0.1,
        headPitch: -0.04,
        headYaw: 0.08,
        rightShoulderX: -1.15,
        rightShoulderZ: phase === 1 ? -0.45 : -0.25,
        rightElbowX: -1.45,
        leftShoulderX: 0.08,
        leftShoulderZ: 0.2,
        leftElbowX: -0.45,
        expression: 'happy',
      };

    case 'listening':
      return {
        ...BASE_STANDING_POSE,
        torsoPitch: 0.08,
        headPitch: -0.05,
        headYaw: -0.12,
        leftShoulderX: -0.25,
        leftShoulderZ: 0.14,
        leftElbowX: -0.65,
        rightShoulderX: -0.25,
        rightShoulderZ: -0.14,
        rightElbowX: -0.65,
        expression: 'focused',
      };

    case 'talking':
      return {
        ...BASE_STANDING_POSE,
        torsoPitch: 0.03,
        torsoYaw: phase === 1 ? 0.07 : -0.06,
        headPitch: -0.03,
        headYaw: phase === 1 ? -0.05 : 0.06,
        rightShoulderX: phase === 1 ? -0.78 : -0.58,
        rightShoulderZ: -0.22,
        rightElbowX: phase === 1 ? -1.12 : -0.92,
        leftShoulderX: phase === 1 ? -0.32 : -0.54,
        leftShoulderZ: 0.18,
        leftElbowX: -0.75,
        expression: 'happy',
        mouthOpen: phase === 1 ? 0.65 : 0.22,
      };

    case 'resting':
      return {
        ...BASE_STANDING_POSE,
        torsoPitch: 0.04,
        leftShoulderX: -0.45,
        leftShoulderZ: 0.12,
        leftElbowX: -1.35,
        rightShoulderX: -0.45,
        rightShoulderZ: -0.12,
        rightElbowX: -1.35,
        expression: 'calm',
      };

    case 'thinking':
      return {
        ...BASE_STANDING_POSE,
        headPitch: -0.08,
        headYaw: 0.18,
        rightShoulderX: -0.85,
        rightShoulderZ: -0.1,
        rightElbowX: -1.65,
        leftShoulderX: 0.1,
        leftElbowX: -0.35,
        expression: 'focused',
      };

    case 'cheering':
      return {
        ...BASE_STANDING_POSE,
        rootY: phase === 1 ? 0.08 : 0,
        rightShoulderX: -2.55,
        rightShoulderZ: -0.3,
        rightElbowX: -0.2,
        leftShoulderX: -2.4,
        leftShoulderZ: 0.35,
        leftElbowX: -0.3,
        expression: 'happy',
        mouthOpen: 0.35,
      };

    case 'motivation':
      return {
        ...BASE_STANDING_POSE,
        rootY: phase === 1 ? 0.03 : 0,
        torsoPitch: -0.04,
        torsoYaw: -0.08,
        headPitch: -0.06,
        rightShoulderX: phase === 1 ? -2.25 : -1.95,
        rightShoulderZ: -0.22,
        rightElbowX: -0.68,
        leftShoulderX: -0.38,
        leftShoulderZ: 0.2,
        leftElbowX: -1.05,
        expression: 'happy',
        mouthOpen: 0.25,
      };

    case 'supportive':
      return {
        ...BASE_STANDING_POSE,
        headPitch: 0.06,
        torsoPitch: 0.06,
        rightShoulderX: -0.95,
        rightShoulderZ: -0.18,
        rightElbowX: -0.85,
        leftShoulderX: 0.08,
        leftElbowX: -0.25,
        expression: 'concerned',
      };

    case 'idle':
    default:
      return { ...BASE_STANDING_POSE };
  }
}
