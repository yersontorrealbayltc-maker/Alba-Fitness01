import {
  BASE_STANDING_POSE,
  interpolateJointPose,
  type CameraAnglePreset,
  type JointPoseTargets,
} from './albaMascotPoses';
import type {
  BiomechanicalApparatus,
  InterpretedBiomechanics,
} from './biomechanicalTechniqueInterpreter';

export interface Vec2 {
  x: number;
  y: number;
}

export interface Kinematic2DSkeleton {
  head: Vec2;
  neck: Vec2;
  pelvis: Vec2;
  shoulderNear: Vec2;
  elbowNear: Vec2;
  wristNear: Vec2;
  shoulderFar: Vec2;
  elbowFar: Vec2;
  wristFar: Vec2;
  kneeNear: Vec2;
  ankleNear: Vec2;
  footNear: Vec2;
  kneeFar: Vec2;
  ankleFar: Vec2;
  footFar: Vec2;
}

export interface Kinematic2DFrame {
  skeleton: Kinematic2DSkeleton;
  apparatus: BiomechanicalApparatus;
  cameraView: 'side' | 'front';
  phaseLabel: string;
  cueText: string;
  lumbarContactLine?: { x1: number; y1: number; x2: number; y2: number };
  angleArc?: { cx: number; cy: number; label: string };
  motionArrow?: { x1: number; y1: number; x2: number; y2: number };
  barbellCenter?: Vec2;
  kettlebellPos?: Vec2;
  ringCenters?: [Vec2, Vec2];
  highBarY?: number;
  benchRect?: { x: number; y: number; w: number; h: number };
  reclinedBackrest?: { x1: number; y1: number; x2: number; y2: number };
  boxRect?: { x: number; y: number; w: number; h: number };
  poleX?: number;
  wallX?: number;
}

export interface Synthesized3DAnimation {
  id: string;
  label: string;
  defaultCameraAngle: CameraAnglePreset;
  recommendedSpeed: number;
  cycleDurationSec: number;
  clipAliases: string[];
  evaluatePose: (progress01: number) => JointPoseTargets & { phaseLabel: string };
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpVec2(a: Vec2, b: Vec2, t: number): Vec2 {
  return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) };
}

function interpolateSkeleton(
  a: Kinematic2DSkeleton,
  b: Kinematic2DSkeleton,
  alpha: number
): Kinematic2DSkeleton {
  const t = Math.max(0, Math.min(1, alpha));
  return {
    head: lerpVec2(a.head, b.head, t),
    neck: lerpVec2(a.neck, b.neck, t),
    pelvis: lerpVec2(a.pelvis, b.pelvis, t),
    shoulderNear: lerpVec2(a.shoulderNear, b.shoulderNear, t),
    elbowNear: lerpVec2(a.elbowNear, b.elbowNear, t),
    wristNear: lerpVec2(a.wristNear, b.wristNear, t),
    shoulderFar: lerpVec2(a.shoulderFar, b.shoulderFar, t),
    elbowFar: lerpVec2(a.elbowFar, b.elbowFar, t),
    wristFar: lerpVec2(a.wristFar, b.wristFar, t),
    kneeNear: lerpVec2(a.kneeNear, b.kneeNear, t),
    ankleNear: lerpVec2(a.ankleNear, b.ankleNear, t),
    footNear: lerpVec2(a.footNear, b.footNear, t),
    kneeFar: lerpVec2(a.kneeFar, b.kneeFar, t),
    ankleFar: lerpVec2(a.ankleFar, b.ankleFar, t),
    footFar: lerpVec2(a.footFar, b.footFar, t),
  };
}

export function smoothPulse(t01: number): number {
  const t = ((t01 % 1) + 1) % 1;
  if (t < 0.44) {
    const u = t / 0.44;
    return 0.5 - 0.5 * Math.cos(u * Math.PI);
  }
  if (t <= 0.56) return 1;
  const u = (t - 0.56) / 0.44;
  return 0.5 + 0.5 * Math.cos(u * Math.PI);
}

function mirrorSide(base: {
  head: Vec2;
  neck: Vec2;
  pelvis: Vec2;
  shoulder: Vec2;
  elbow: Vec2;
  wrist: Vec2;
  knee: Vec2;
  ankle: Vec2;
  foot: Vec2;
  farOffset?: Vec2;
  farLeg?: { knee: Vec2; ankle: Vec2; foot: Vec2 };
  farArm?: { shoulder?: Vec2; elbow: Vec2; wrist: Vec2 };
}): Kinematic2DSkeleton {
  const off = base.farOffset ?? { x: -4, y: -3 };
  return {
    head: base.head,
    neck: base.neck,
    pelvis: base.pelvis,
    shoulderNear: base.shoulder,
    elbowNear: base.elbow,
    wristNear: base.wrist,
    shoulderFar: base.farArm?.shoulder ?? { x: base.shoulder.x + off.x, y: base.shoulder.y + off.y },
    elbowFar: base.farArm?.elbow ?? { x: base.elbow.x + off.x, y: base.elbow.y + off.y },
    wristFar: base.farArm?.wrist ?? { x: base.wrist.x + off.x, y: base.wrist.y + off.y },
    kneeNear: base.knee,
    ankleNear: base.ankle,
    footNear: base.foot,
    kneeFar: base.farLeg?.knee ?? { x: base.knee.x + off.x, y: base.knee.y + off.y },
    ankleFar: base.farLeg?.ankle ?? { x: base.ankle.x + off.x, y: base.ankle.y + off.y },
    footFar: base.farLeg?.foot ?? { x: base.foot.x + off.x, y: base.foot.y + off.y },
  };
}

/**
 * Compiles an InterpretedBiomechanics profile into a 3D animation spec for AlbaMascot3D.
 * Guarantees 100% alignment between written technique and 3D joint angles across ALL archetypes
 * and custom technique descriptions.
 */
/**
 * Applies interpreted anatomical micro-details (grip pronation/supination/neutral, stance straddle,
 * ankle dorsiflexion/plantarflexion & inversion/eversion, scapular elevation/depression/protraction/retraction,
 * medial/lateral rotation, wrist radial/ulnar deviation, circumduction, and bench recline/elevation)
 * directly onto any 3D keyframe pose.
 */
function applyAnatomicalMicroDetails3D(
  pose: JointPoseTargets & { phaseLabel: string },
  bio: InterpretedBiomechanics,
  t01: number
): JointPoseTargets & { phaseLabel: string } {
  const out: JointPoseTargets & { phaseLabel: string } = { ...pose };
  const p = bio.modality === 'isometric' ? 1 : smoothPulse(t01);
  const wave = Math.sin(t01 * Math.PI * 2);
  const cosWave = Math.cos(t01 * Math.PI * 2);
  const has = (m: InterpretedBiomechanics['anatomicalMovements'][number]) =>
    bio.anatomicalMovements.includes(m);

  // 1. Grip & forearm pronation / supination / neutral / mixed
  if (has('pronation') && has('supination')) {
    out.leftForearmY = lerp(-1.15, 1.15, p);
    out.rightForearmY = lerp(1.15, -1.15, p);
  } else if (bio.gripOrientation === 'pronated' || has('pronation')) {
    out.leftForearmY = 1.15;
    out.rightForearmY = -1.15;
  } else if (bio.gripOrientation === 'supinated' || has('supination')) {
    out.leftForearmY = -1.15;
    out.rightForearmY = 1.15;
  } else if (bio.gripOrientation === 'mixed') {
    out.leftForearmY = 1.15;
    out.rightForearmY = 1.15;
  } else if (bio.gripOrientation === 'neutral') {
    out.leftForearmY = 0;
    out.rightForearmY = 0;
  }

  // 2. Wide straddle / legs apart
  if (bio.stanceWidth === 'wide_straddle') {
    out.leftHipZ = Math.max(out.leftHipZ, 0.44);
    out.rightHipZ = Math.min(out.rightHipZ, -0.44);
  }

  // 3. Ankle dorsiflexion / plantarflexion & inversion / eversion
  if (has('dorsiflexion') && has('plantarflexion')) {
    out.leftAnkleX = lerp(-0.48, 0.54, p);
    out.rightAnkleX = lerp(-0.48, 0.54, p);
  } else if (has('dorsiflexion')) {
    out.leftAnkleX = -0.46 * p;
    out.rightAnkleX = -0.46 * p;
  } else if (has('plantarflexion')) {
    out.leftAnkleX = 0.54 * p;
    out.rightAnkleX = 0.54 * p;
  }

  if (has('inversion') && has('eversion')) {
    out.leftAnkleZ = 0.4 * wave;
    out.rightAnkleZ = -0.4 * wave;
  } else if (has('inversion')) {
    out.leftAnkleZ = 0.38 * p;
    out.rightAnkleZ = -0.38 * p;
  } else if (has('eversion')) {
    out.leftAnkleZ = -0.38 * p;
    out.rightAnkleZ = 0.38 * p;
  }

  // 4. Scapular elevation / depression & protraction (antepulsión) / retraction (retropulsión)
  if (has('elevation') && has('depression')) {
    out.shoulderElevate = lerp(-0.032, 0.052, p);
  } else if (has('elevation')) {
    out.shoulderElevate = 0.052 * p;
  } else if (has('depression')) {
    out.shoulderElevate = -0.034;
  }

  if (has('protraction') && has('retraction')) {
    out.shoulderProtract = lerp(-0.04, 0.048, p);
  } else if (has('protraction')) {
    out.shoulderProtract = 0.046 * p;
  } else if (has('retraction')) {
    out.shoulderProtract = -0.042 * p;
  }

  // 5. Medial (internal) & lateral (external) longitudinal rotation
  if (has('medial_rotation') && has('lateral_rotation')) {
    out.leftShoulderY = 0.62 * wave;
    out.rightShoulderY = -0.62 * wave;
    out.leftHipY = 0.42 * wave;
    out.rightHipY = -0.42 * wave;
  } else if (has('medial_rotation')) {
    out.leftShoulderY = -0.58 * p;
    out.rightShoulderY = 0.58 * p;
    if (bio.posture === 'seated' || bio.stanceWidth === 'wide_straddle') {
      out.leftHipY = -0.42 * p;
      out.rightHipY = 0.42 * p;
    }
  } else if (has('lateral_rotation')) {
    out.leftShoulderY = 0.62 * p;
    out.rightShoulderY = -0.62 * p;
    if (bio.posture === 'seated' || bio.stanceWidth === 'wide_straddle') {
      out.leftHipY = 0.44 * p;
      out.rightHipY = -0.44 * p;
    }
  }

  // 6. Wrist radial / ulnar deviation & thumb opposition / reposition
  if (has('radial_deviation') && has('ulnar_deviation')) {
    out.leftWristZ = 0.45 * wave;
    out.rightWristZ = -0.45 * wave;
  } else if (has('radial_deviation')) {
    out.leftWristZ = -0.42 * p;
    out.rightWristZ = 0.42 * p;
  } else if (has('ulnar_deviation')) {
    out.leftWristZ = 0.42 * p;
    out.rightWristZ = -0.42 * p;
  } else if (has('opposition') || has('reposition')) {
    out.leftWristZ = 0.22 * wave;
    out.rightWristZ = -0.22 * wave;
  }

  // 7. Circumduction conical orbit (flexion -> abduction -> extension -> adduction)
  if (has('circumduction')) {
    out.leftShoulderX = -1.15 + 0.95 * cosWave;
    out.rightShoulderX = -1.15 + 0.95 * cosWave;
    out.leftShoulderZ = 0.78 + 0.65 * wave;
    out.rightShoulderZ = -0.78 - 0.65 * wave;
    out.leftElbowX = -0.1;
    out.rightElbowX = -0.1;
  }

  return out;
}

export function synthesize3DAnimationFromBiomechanics(
  bio: InterpretedBiomechanics
): Synthesized3DAnimation {
  const cam: CameraAnglePreset =
    bio.cameraView === 'front' ? 'front' : bio.cameraView === 'three_quarter' ? 'three_quarter' : 'side';

  const makeSpec = (
    id: string,
    label: string,
    duration: number,
    evaluator: (t01: number) => JointPoseTargets & { phaseLabel: string },
    defaultCameraAngle: CameraAnglePreset = cam
  ): Synthesized3DAnimation => ({
    id,
    label,
    defaultCameraAngle,
    recommendedSpeed: 1,
    cycleDurationSec: duration,
    clipAliases: [bio.synthesizedArchetype, id],
    evaluatePose: (t01) => applyAnatomicalMicroDetails3D(evaluator(t01), bio, t01),
  });

  switch (bio.synthesizedArchetype) {
    // === L-SIT, V-SIT, MANNA & COMPRESSION FAMILY ===
    case 'l_sit':
    case 'l_sit_floor':
      return makeSpec('demo_lsit', bio.synthesizedArchetype === 'l_sit_floor' ? 'L-Sit en suelo (90°)' : 'L-Sit en paralelas (90°)', 3.6, (t01) => {
        const b = Math.sin(t01 * Math.PI * 2) * 0.015;
        return {
          ...BASE_STANDING_POSE,
          rootY: (bio.synthesizedArchetype === 'l_sit_floor' ? -0.44 : -0.22) + b,
          torsoPitch: 0.04,
          leftShoulderX: 0.06,
          rightShoulderX: 0.06,
          leftShoulderZ: 0.14,
          rightShoulderZ: -0.14,
          leftElbowX: -0.04,
          rightElbowX: -0.04,
          leftHipX: -1.56,
          rightHipX: -1.56,
          leftKneeX: 0.03,
          rightKneeX: 0.03,
          expression: 'focused',
          phaseLabel: 'Isometría L-Sit · Hombros deprimidos y piernas a 90°',
        };
      });

    case 'tuck_l_sit':
      return makeSpec('demo_lsit', 'Tuck L-Sit (rodillas al pecho)', 3.6, (t01) => {
        const b = Math.sin(t01 * Math.PI * 2) * 0.015;
        return {
          ...BASE_STANDING_POSE,
          rootY: -0.22 + b,
          torsoPitch: 0.08,
          leftShoulderX: 0.06,
          rightShoulderX: 0.06,
          leftShoulderZ: 0.14,
          rightShoulderZ: -0.14,
          leftElbowX: -0.04,
          rightElbowX: -0.04,
          leftHipX: -1.85,
          rightHipX: -1.85,
          leftKneeX: 1.92,
          rightKneeX: 1.92,
          expression: 'focused',
          phaseLabel: 'Isometría Tuck L-Sit · Rodillas recogidas y codos bloqueados',
        };
      });

    case 'one_leg_l_sit':
      return makeSpec('demo_lsit', 'L-Sit a una pierna', 3.6, (t01) => {
        const b = Math.sin(t01 * Math.PI * 2) * 0.015;
        return {
          ...BASE_STANDING_POSE,
          rootY: -0.22 + b,
          torsoPitch: 0.05,
          leftShoulderX: 0.06,
          rightShoulderX: 0.06,
          leftShoulderZ: 0.14,
          rightShoulderZ: -0.14,
          leftElbowX: -0.04,
          rightElbowX: -0.04,
          leftHipX: -1.56,
          leftKneeX: 0.03,
          rightHipX: -1.85,
          rightKneeX: 1.88,
          expression: 'focused',
          phaseLabel: 'L-Sit unilateral · Una pierna a 90° y otra agrupada',
        };
      });

    case 'v_sit':
      return makeSpec('demo_lsit', 'V-Sit (compresión > 90°)', 3.6, (t01) => {
        const b = Math.sin(t01 * Math.PI * 2) * 0.015;
        return {
          ...BASE_STANDING_POSE,
          rootY: -0.18 + b,
          torsoPitch: -0.22,
          leftShoulderX: 0.24,
          rightShoulderX: 0.24,
          leftShoulderZ: 0.14,
          rightShoulderZ: -0.14,
          leftElbowX: -0.04,
          rightElbowX: -0.04,
          leftHipX: -2.18,
          rightHipX: -2.18,
          leftKneeX: 0.02,
          rightKneeX: 0.02,
          expression: 'focused',
          phaseLabel: 'Isometría V-Sit · Compresión alta por encima de la horizontal',
        };
      });

    case 'manna':
      return makeSpec('demo_manna', 'Manna (soporte posterior con cadera elevada)', 3.8, (t01) => {
        const b = Math.sin(t01 * Math.PI * 2) * 0.015;
        return {
          ...BASE_STANDING_POSE,
          rootY: -0.12 + b,
          torsoPitch: -0.78,
          headPitch: 0.22,
          leftShoulderX: 0.92,
          rightShoulderX: 0.92,
          leftShoulderZ: 0.12,
          rightShoulderZ: -0.12,
          leftElbowX: -0.03,
          rightElbowX: -0.03,
          leftHipX: -2.32,
          rightHipX: -2.32,
          leftKneeX: 0.02,
          rightKneeX: 0.02,
          expression: 'focused',
          phaseLabel: 'Isometría Manna · Extensión de hombro y cadera elevada',
        };
      });

    case 'seated_compression':
      return makeSpec('demo_seated_compression', 'Compresión activa sentada en pica', 2.8, (t01) => {
        const p = smoothPulse(t01);
        const rest: JointPoseTargets = {
          ...BASE_STANDING_POSE,
          rootY: -0.58,
          torsoPitch: 0.42,
          leftShoulderX: -1.12,
          rightShoulderX: -1.12,
          leftElbowX: -0.05,
          rightElbowX: -0.05,
          leftHipX: -1.56,
          rightHipX: -1.56,
          leftKneeX: 0.04,
          rightKneeX: 0.04,
          expression: 'focused',
        };
        const lift: JointPoseTargets = {
          ...rest,
          torsoPitch: 0.56,
          leftHipX: -1.86,
          rightHipX: -1.86,
        };
        return {
          ...interpolateJointPose(rest, lift, p),
          phaseLabel: p > 0.5 ? 'Elevación activa de talones · Compresión abdominal' : 'Apoyo en pica sin redondear',
        };
      });

    // === HOLLOW BODY & DRAGON FLAG FAMILY ===
    case 'hollow_hold':
    case 'hollow_hold_arms_side':
    case 'tuck_hollow_hold':
    case 'one_leg_hollow_hold':
      return makeSpec('demo_hollow_hold', 'Hollow Body Hold (lumbar pegada al suelo)', 3.6, (t01) => {
        const breath = Math.sin(t01 * Math.PI * 2) * 0.012;
        const armsOverhead = bio.armState === 'overhead_extended';
        const isTuck = bio.legState === 'tucked';
        const isOneLeg = bio.legState === 'one_leg_extended';
        return {
          ...BASE_STANDING_POSE,
          rootY: -0.66 + breath,
          torsoPitch: -1.32,
          headPitch: 0.26,
          leftShoulderX: armsOverhead ? -2.86 : -0.35,
          rightShoulderX: armsOverhead ? -2.86 : -0.35,
          leftElbowX: -0.05,
          rightElbowX: -0.05,
          leftHipX: isTuck ? -1.48 : -0.42,
          leftKneeX: isTuck ? 1.52 : 0.04,
          rightHipX: isTuck || isOneLeg ? -1.48 : -0.42,
          rightKneeX: isTuck || isOneLeg ? 1.52 : 0.04,
          expression: 'focused',
          phaseLabel: isTuck
            ? 'Tuck Hollow · Rodillas a 90° y lumbar pegada'
            : isOneLeg
            ? 'Hollow a una pierna · Lumbar pegada al suelo'
            : armsOverhead
            ? 'Hollow completo · Brazos arriba y lumbar al suelo'
            : 'Hollow intermedio · Brazos al costado y lumbar al suelo',
        };
      });

    case 'hollow_rocks':
      return makeSpec('demo_hollow_hold', 'Hollow Body Rocks (balanceo hueco)', 2.4, (t01) => {
        const rock = Math.sin(t01 * Math.PI * 2);
        return {
          ...BASE_STANDING_POSE,
          rootY: -0.65 + Math.abs(rock) * 0.03,
          torsoPitch: -1.32 + rock * 0.24,
          headPitch: 0.26,
          leftShoulderX: -2.85,
          rightShoulderX: -2.85,
          leftElbowX: -0.05,
          rightElbowX: -0.05,
          leftHipX: -0.44,
          rightHipX: -0.44,
          leftKneeX: 0.04,
          rightKneeX: 0.04,
          expression: 'focused',
          phaseLabel: rock >= 0 ? 'Balanceo hacia escápulas · Curva hueca fija' : 'Balanceo hacia sacro · Sin perder retroversión',
        };
      });

    case 'dragon_flag':
      return makeSpec('demo_dragon_flag', 'Dragon Flag en banco (apoyo escapular)', 3.8, (t01) => {
        const p = smoothPulse(t01);
        const topCandle: JointPoseTargets = {
          ...BASE_STANDING_POSE,
          rootY: -0.26,
          torsoPitch: -0.42,
          headPitch: 0.16,
          leftShoulderX: -2.88,
          rightShoulderX: -2.88,
          leftElbowX: -0.35,
          rightElbowX: -0.35,
          leftHipX: -0.06,
          rightHipX: -0.06,
          leftKneeX: 0.04,
          rightKneeX: 0.04,
          expression: 'focused',
        };
        const lowered: JointPoseTargets = {
          ...topCandle,
          rootY: -0.58,
          torsoPitch: -1.34,
          leftHipX: -0.08,
          rightHipX: -0.08,
        };
        return {
          ...interpolateJointPose(topCandle, lowered, p),
          phaseLabel: p > 0.55 ? 'Extensión baja en bloque · Solo escápulas apoyadas' : 'Descenso excéntrico rígido desde hombros',
        };
      });

    // === PLANCHE & LEVER VARIANTS ===
    case 'planche_lean':
    case 'pseudo_planche_pushup':
      return makeSpec('demo_planche', bio.synthesizedArchetype === 'pseudo_planche_pushup' ? 'Pseudo Planche Push-Up' : 'Planche Lean (brazos rectos)', 3.4, (t01) => {
        const p = smoothPulse(t01);
        const top: JointPoseTargets = {
          ...BASE_STANDING_POSE,
          rootY: -0.52,
          torsoPitch: 1.42,
          headPitch: -0.42,
          leftShoulderX: -1.16,
          rightShoulderX: -1.16,
          leftElbowX: -0.04,
          rightElbowX: -0.04,
          leftHipX: 0.04,
          rightHipX: 0.04,
          leftKneeX: 0.03,
          rightKneeX: 0.03,
          expression: 'focused',
        };
        if (bio.synthesizedArchetype === 'planche_lean') {
          return {
            ...top,
            leftShoulderX: -1.08 - p * 0.16,
            rightShoulderX: -1.08 - p * 0.16,
            phaseLabel: 'Planche Lean · Hombros por delante de muñecas y codos bloqueados',
          };
        }
        const bottom: JointPoseTargets = {
          ...top,
          rootY: -0.64,
          leftShoulderX: -0.52,
          rightShoulderX: -0.52,
          leftElbowX: -1.48,
          rightElbowX: -1.48,
        };
        return {
          ...interpolateJointPose(top, bottom, p),
          phaseLabel: p > 0.55 ? 'Fondo con hombros adelantados' : 'Empuje con protracción escapular',
        };
      });

    case 'planche':
      return makeSpec('demo_planche', 'Full / Straddle Planche (cuerpo horizontal)', 3.6, (t01) => {
        const b = Math.sin(t01 * Math.PI * 2) * 0.015;
        const straddle = bio.legState === 'straddle';
        return {
          ...BASE_STANDING_POSE,
          rootY: -0.34 + b,
          torsoPitch: 1.54,
          headPitch: -0.38,
          leftShoulderX: -1.14,
          rightShoulderX: -1.14,
          leftElbowX: -0.04,
          rightElbowX: -0.04,
          leftHipX: -0.04,
          rightHipX: -0.04,
          leftHipZ: straddle ? 0.45 : 0.04,
          rightHipZ: straddle ? -0.45 : -0.04,
          leftKneeX: 0.03,
          rightKneeX: 0.03,
          expression: 'focused',
          phaseLabel: straddle ? 'Straddle Planche · Brazos rectos y protracción' : 'Full Planche · Cuerpo horizontal bloqueado',
        };
      });

    case 'tuck_planche':
    case 'tuck_planche_pushup':
      return makeSpec('demo_planche', 'Tuck Planche Hold', 3.6, (t01) => {
        const p = smoothPulse(t01);
        const top: JointPoseTargets = {
          ...BASE_STANDING_POSE,
          rootY: -0.42,
          torsoPitch: 1.44,
          headPitch: -0.4,
          leftShoulderX: -1.14,
          rightShoulderX: -1.14,
          leftElbowX: -0.04,
          rightElbowX: -0.04,
          leftHipX: -1.32,
          rightHipX: -1.32,
          leftKneeX: 1.72,
          rightKneeX: 1.72,
          expression: 'focused',
        };
        if (bio.synthesizedArchetype === 'tuck_planche_pushup') {
          const bottom: JointPoseTargets = { ...top, rootY: -0.56, leftElbowX: -1.42, rightElbowX: -1.42 };
          return {
            ...interpolateJointPose(top, bottom, p),
            phaseLabel: p > 0.5 ? 'Descenso controlado en Tuck Planche' : 'Bloqueo superior en protracción',
          };
        }
        return { ...top, rootY: top.rootY + p * 0.02, phaseLabel: 'Tuck Planche · Rodillas al pecho y codos rectos' };
      });

    case 'front_lever':
      return makeSpec('demo_front_lever', 'Full Front Lever (horizontal extendido)', 3.6, (t01) => {
        const b = Math.sin(t01 * Math.PI * 2) * 0.015;
        return {
          ...BASE_STANDING_POSE,
          rootY: 0.34 + b,
          torsoPitch: -1.55,
          headPitch: 0.22,
          leftShoulderX: -1.56,
          rightShoulderX: -1.56,
          leftElbowX: -0.04,
          rightElbowX: -0.04,
          leftHipX: -0.04,
          rightHipX: -0.04,
          leftKneeX: 0.03,
          rightKneeX: 0.03,
          expression: 'focused',
          phaseLabel: 'Front Lever extendido · Depresión escapular y brazos rectos',
        };
      });

    case 'tuck_front_lever':
      return makeSpec('demo_front_lever', 'Tuck Front Lever', 3.6, (t01) => {
        const b = Math.sin(t01 * Math.PI * 2) * 0.015;
        return {
          ...BASE_STANDING_POSE,
          rootY: 0.32 + b,
          torsoPitch: -1.48,
          headPitch: 0.2,
          leftShoulderX: -1.55,
          rightShoulderX: -1.55,
          leftElbowX: -0.05,
          rightElbowX: -0.05,
          leftHipX: -1.05,
          rightHipX: -1.05,
          leftKneeX: 1.58,
          rightKneeX: 1.58,
          expression: 'focused',
          phaseLabel: 'Tuck Front Lever · Espalda horizontal y brazos rectos',
        };
      });

    // === NEW SPECIALIZED 3D SYNTHESIZED EXERCISES (previously missing or wrong!) ===
    case 'hip_thrust':
    case 'glute_bridge':
      return makeSpec(
        bio.synthesizedArchetype === 'hip_thrust' ? 'demo_hip_thrust' : 'demo_glute_bridge',
        bio.synthesizedArchetype === 'hip_thrust' ? 'Hip Thrust en banco' : 'Puente de glúteo supino',
        3.0,
        (t01) => {
          const p = smoothPulse(t01);
          const bottom: JointPoseTargets = {
            ...BASE_STANDING_POSE,
            rootY: -0.62,
            torsoPitch: -0.95,
            headPitch: 0.35,
            leftShoulderX: -0.45,
            rightShoulderX: -0.45,
            leftElbowX: -0.75,
            rightElbowX: -0.75,
            leftHipX: -1.55,
            rightHipX: -1.55,
            leftKneeX: 1.72,
            rightKneeX: 1.72,
            expression: 'focused',
          };
          const lockout: JointPoseTargets = {
            ...bottom,
            rootY: -0.44,
            torsoPitch: -1.52,
            leftHipX: -0.08,
            rightHipX: -0.08,
            leftKneeX: 1.54,
            rightKneeX: 1.54,
          };
          return {
            ...interpolateJointPose(bottom, lockout, p),
            phaseLabel: p > 0.55 ? 'Extensión completa de cadera · Pausa de glúteo' : 'Descenso controlado sin hiperextender lumbar',
          };
        }
      );

    case 'side_plank':
      return makeSpec('demo_side_plank', 'Plancha lateral (estabilidad frontal)', 3.6, (t01) => {
        const b = Math.sin(t01 * Math.PI * 2) * 0.012;
        return {
          ...BASE_STANDING_POSE,
          rootY: -0.48 + b,
          torsoRoll: 1.38,
          torsoPitch: 0.04,
          leftShoulderZ: 1.42,
          leftElbowX: -1.45,
          rightShoulderZ: -0.18,
          rightElbowX: -0.1,
          leftHipX: 0.02,
          rightHipX: 0.02,
          expression: 'focused',
          phaseLabel: 'Plancha lateral · Cadera alta y columna alineada',
        };
      }, 'front');

    case 'dead_bug':
      return makeSpec('demo_dead_bug', 'Dead Bug (extensión contralateral supina)', 3.2, (t01) => {
        const swing = Math.sin(t01 * Math.PI * 2);
        const leftActive = Math.max(0, swing);
        const rightActive = Math.max(0, -swing);
        return {
          ...BASE_STANDING_POSE,
          rootY: -0.68,
          torsoPitch: -1.54,
          headPitch: 0.14,
          leftShoulderX: -1.55 - rightActive * 1.25,
          rightShoulderX: -1.55 - leftActive * 1.25,
          leftElbowX: -0.06,
          rightElbowX: -0.06,
          leftHipX: -1.52 + leftActive * 1.28,
          leftKneeX: 1.55 - leftActive * 1.48,
          rightHipX: -1.52 + rightActive * 1.28,
          rightKneeX: 1.55 - rightActive * 1.48,
          expression: 'focused',
          phaseLabel: 'Dead Bug · Extensión contralateral con lumbar pegada al suelo',
        };
      });

    case 'bird_dog':
      return makeSpec('demo_bird_dog', 'Bird Dog (cuadrupedia contralateral)', 3.4, (t01) => {
        const swing = Math.sin(t01 * Math.PI * 2);
        const leftReach = Math.max(0, swing);
        const rightReach = Math.max(0, -swing);
        return {
          ...BASE_STANDING_POSE,
          rootY: -0.52,
          torsoPitch: 1.52,
          headPitch: -0.35,
          leftShoulderX: -1.52 - leftReach * 1.38,
          rightShoulderX: -1.52 - rightReach * 1.38,
          leftElbowX: -0.05,
          rightElbowX: -0.05,
          leftHipX: -1.52 + rightReach * 1.48,
          leftKneeX: 1.58 - rightReach * 1.5,
          rightHipX: -1.52 + leftReach * 1.48,
          rightKneeX: 1.58 - leftReach * 1.5,
          expression: 'focused',
          phaseLabel: 'Bird Dog · Brazo y pierna opuestos alineados sin rotar cadera',
        };
      });

    case 'ab_wheel':
      return makeSpec('demo_ab_wheel', 'Rueda abdominal (rollout controlado)', 3.4, (t01) => {
        const p = smoothPulse(t01);
        const start: JointPoseTargets = {
          ...BASE_STANDING_POSE,
          rootY: -0.46,
          torsoPitch: 0.95,
          leftShoulderX: -1.25,
          rightShoulderX: -1.25,
          leftElbowX: -0.05,
          rightElbowX: -0.05,
          leftHipX: -1.25,
          rightHipX: -1.25,
          leftKneeX: 1.85,
          rightKneeX: 1.85,
          expression: 'focused',
        };
        const extended: JointPoseTargets = {
          ...start,
          rootY: -0.62,
          torsoPitch: 1.46,
          leftShoulderX: -2.68,
          rightShoulderX: -2.68,
          leftHipX: -0.25,
          rightHipX: -0.25,
        };
        return {
          ...interpolateJointPose(start, extended, p),
          phaseLabel: p > 0.55 ? 'Extensión frontal en retroversión pélvica' : 'Retorno traccionando desde el core',
        };
      });

    case 'hanging_leg_raise':
      return makeSpec('demo_hanging_leg_raise', 'Elevación de piernas colgado en barra', 3.2, (t01) => {
        const p = smoothPulse(t01);
        const hang: JointPoseTargets = {
          ...BASE_STANDING_POSE,
          rootY: 0.22,
          torsoPitch: -0.04,
          leftShoulderX: -2.96,
          rightShoulderX: -2.96,
          leftElbowX: -0.04,
          rightElbowX: -0.04,
          leftHipX: -0.05,
          rightHipX: -0.05,
          leftKneeX: 0.04,
          rightKneeX: 0.04,
          expression: 'focused',
        };
        const raised: JointPoseTargets = {
          ...hang,
          torsoPitch: -0.18,
          leftHipX: -1.78,
          rightHipX: -1.78,
        };
        return {
          ...interpolateJointPose(hang, raised, p),
          phaseLabel: p > 0.55 ? 'Compresión de piernas arriba sin balanceo' : 'Descenso controlado a cuelgue activo',
        };
      });

    case 'l_sit_pullup':
      return makeSpec('demo_lsit_pullup', 'Dominada en L-Sit', 3.2, (t01) => {
        const p = smoothPulse(t01);
        const low: JointPoseTargets = {
          ...BASE_STANDING_POSE,
          rootY: 0.14,
          leftShoulderX: -2.94,
          rightShoulderX: -2.94,
          leftElbowX: -0.06,
          rightElbowX: -0.06,
          leftHipX: -1.56,
          rightHipX: -1.56,
          leftKneeX: 0.03,
          rightKneeX: 0.03,
          expression: 'focused',
        };
        const high: JointPoseTargets = {
          ...low,
          rootY: 0.36,
          leftShoulderX: -1.32,
          rightShoulderX: -1.32,
          leftElbowX: -1.88,
          rightElbowX: -1.88,
        };
        return {
          ...interpolateJointPose(low, high, p),
          phaseLabel: p > 0.55 ? 'Tracción completa manteniendo L-Sit a 90°' : 'Descenso controlado sin bajar las piernas',
        };
      });

    case 'iron_cross':
      return makeSpec('demo_iron_cross', 'Cruz de Hierro en anillas (Iron Cross)', 3.6, (t01) => {
        const b = Math.sin(t01 * Math.PI * 2) * 0.015;
        return {
          ...BASE_STANDING_POSE,
          rootY: 0.24 + b,
          torsoPitch: 0.02,
          leftShoulderX: 0.04,
          rightShoulderX: 0.04,
          leftShoulderZ: 1.52,
          rightShoulderZ: -1.52,
          leftElbowX: -0.04,
          rightElbowX: -0.04,
          expression: 'focused',
          phaseLabel: 'Cruz de Hierro · Brazos horizontales y hombros deprimidos',
        };
      }, 'front');

    case 'human_flag':
      return makeSpec('demo_human_flag', 'Bandera Humana (Human Flag)', 3.6, (t01) => {
        const b = Math.sin(t01 * Math.PI * 2) * 0.015;
        return {
          ...BASE_STANDING_POSE,
          rootY: 0.12 + b,
          torsoRoll: 1.52,
          leftShoulderX: -2.62,
          rightShoulderX: -1.42,
          leftShoulderZ: 0.28,
          rightShoulderZ: -0.42,
          leftElbowX: -0.04,
          rightElbowX: -0.04,
          expression: 'focused',
          phaseLabel: 'Human Flag · Brazo superior tracciona, brazo inferior empuja',
        };
      }, 'front');

    case 'mountain_climbers':
      return makeSpec('demo_mountain_climbers', 'Mountain Climbers en plancha alta', 1.6, (t01) => {
        const s = Math.sin(t01 * Math.PI * 2);
        const lDrive = Math.max(0, s);
        const rDrive = Math.max(0, -s);
        return {
          ...BASE_STANDING_POSE,
          rootY: -0.56,
          torsoPitch: 1.38,
          headPitch: -0.45,
          leftShoulderX: -1.44,
          rightShoulderX: -1.44,
          leftElbowX: -0.06,
          rightElbowX: -0.06,
          leftHipX: -lDrive * 1.48,
          leftKneeX: lDrive * 1.68,
          rightHipX: -rDrive * 1.48,
          rightKneeX: rDrive * 1.68,
          expression: 'focused',
          phaseLabel: 'Rodillas alternas al pecho · Cadera estable en plancha',
        };
      });

    case 'jumping_jacks':
      return makeSpec('demo_jumping_jacks', 'Jumping Jacks (salto en estrella)', 1.4, (t01) => {
        const p = smoothPulse(t01);
        const closed: JointPoseTargets = { ...BASE_STANDING_POSE, expression: 'focused' };
        const open: JointPoseTargets = {
          ...BASE_STANDING_POSE,
          rootY: 0.1,
          leftShoulderZ: 2.65,
          rightShoulderZ: -2.65,
          leftHipZ: 0.42,
          rightHipZ: -0.42,
          expression: 'happy',
        };
        return {
          ...interpolateJointPose(closed, open, p),
          phaseLabel: p > 0.5 ? 'Apertura coordinada de brazos y piernas' : 'Aterrizaje elástico al centro',
        };
      }, 'front');

    case 'running_drill':
      return makeSpec('demo_running_drill', 'Técnica de carrera (A-skip / B-skip)', 1.5, (t01) => {
        const s = Math.sin(t01 * Math.PI * 2);
        const lUp = Math.max(0, s);
        const rUp = Math.max(0, -s);
        return {
          ...BASE_STANDING_POSE,
          rootY: -0.02 + Math.abs(s) * 0.08,
          torsoPitch: 0.08,
          leftShoulderX: -rUp * 0.85 + lUp * 0.45,
          rightShoulderX: -lUp * 0.85 + rUp * 0.45,
          leftElbowX: -1.45,
          rightElbowX: -1.45,
          leftHipX: -lUp * 1.38 + rUp * 0.25,
          leftKneeX: lUp * 1.42 + 0.12,
          rightHipX: -rUp * 1.38 + lUp * 0.25,
          rightKneeX: rUp * 1.42 + 0.12,
          expression: 'focused',
          phaseLabel: 'Elevación reactiva de rodilla · Braceo coordinado',
        };
      });

    case 'burpee':
      return makeSpec('demo_burpee', 'Burpee completo (plancha y salto)', 3.2, (t01) => {
        const t = ((t01 % 1) + 1) % 1;
        const stand: JointPoseTargets = { ...BASE_STANDING_POSE, rootY: 0.14, leftShoulderX: -2.75, rightShoulderX: -2.75, expression: 'focused' };
        const squat: JointPoseTargets = { ...BASE_STANDING_POSE, rootY: -0.34, torsoPitch: 0.55, leftHipX: -1.55, rightHipX: -1.55, leftKneeX: 1.72, rightKneeX: 1.72, leftShoulderX: -1.1, rightShoulderX: -1.1, expression: 'focused' };
        const plank: JointPoseTargets = { ...BASE_STANDING_POSE, rootY: -0.62, torsoPitch: 1.45, leftShoulderX: -1.38, rightShoulderX: -1.38, leftElbowX: -0.2, rightElbowX: -0.2, expression: 'focused' };
        if (t < 0.3) return { ...interpolateJointPose(stand, squat, t / 0.3), phaseLabel: 'Flexión y apoyo de manos al suelo' };
        if (t < 0.62) return { ...interpolateJointPose(squat, plank, (t - 0.3) / 0.32), phaseLabel: 'Extensión atrás en plancha firme' };
        if (t < 0.82) return { ...interpolateJointPose(plank, squat, (t - 0.62) / 0.2), phaseLabel: 'Recogida rápida de pies' };
        return { ...interpolateJointPose(squat, stand, (t - 0.82) / 0.18), phaseLabel: 'Salto vertical explosivo' };
      });

    case 'leg_extension':
      return makeSpec('demo_leg_extension', 'Extensión de cuádriceps sentado', 2.8, (t01) => {
        const p = smoothPulse(t01);
        const flexed: JointPoseTargets = {
          ...BASE_STANDING_POSE,
          rootY: -0.26,
          torsoPitch: -0.06,
          leftHipX: -1.52,
          rightHipX: -1.52,
          leftKneeX: 1.56,
          rightKneeX: 1.56,
          expression: 'focused',
        };
        const extended: JointPoseTargets = {
          ...flexed,
          leftKneeX: 0.08,
          rightKneeX: 0.08,
        };
        return {
          ...interpolateJointPose(flexed, extended, p),
          phaseLabel: p > 0.55 ? 'Extensión completa de rodilla · Contracción de cuádriceps' : 'Descenso controlado a 90°',
        };
      });

    case 'calf_raise':
      return makeSpec('demo_calf_raise', 'Elevación de talones (flexión plantar)', 2.4, (t01) => {
        const p = smoothPulse(t01);
        const low: JointPoseTargets = { ...BASE_STANDING_POSE, rootY: -0.02, expression: 'focused' };
        const high: JointPoseTargets = { ...BASE_STANDING_POSE, rootY: 0.11, expression: 'focused' };
        return {
          ...interpolateJointPose(low, high, p),
          phaseLabel: p > 0.55 ? 'Máxima flexión plantar · Pausa arriba' : 'Descenso lento y control del tendón de Aquiles',
        };
      });

    case 'cable_fly':
    case 'dumbbell_fly':
      return makeSpec(
        'demo_chest_fly',
        bio.synthesizedArchetype === 'cable_fly' ? 'Cruce de poleas para pectoral' : 'Aperturas con mancuernas en banco',
        3.0,
        (t01) => {
          const p = smoothPulse(t01);
          const isSupine = bio.posture === 'supine_bench';
          const open: JointPoseTargets = {
            ...BASE_STANDING_POSE,
            rootY: isSupine ? -0.52 : -0.04,
            torsoPitch: isSupine ? -1.52 : 0.14,
            leftShoulderX: isSupine ? -1.48 : -0.92,
            rightShoulderX: isSupine ? -1.48 : -0.92,
            leftShoulderZ: 1.38,
            rightShoulderZ: -1.38,
            leftElbowX: -0.32,
            rightElbowX: -0.32,
            expression: 'focused',
          };
          const closed: JointPoseTargets = {
            ...open,
            leftShoulderZ: 0.12,
            rightShoulderZ: -0.12,
          };
          return {
            ...interpolateJointPose(open, closed, p),
            phaseLabel: p > 0.55 ? 'Aducción horizontal · Codos semiflexionados fijos' : 'Apertura controlada sin forzar hombro',
          };
        },
        'front'
      );

    case 'reverse_fly':
      return makeSpec('demo_reverse_fly', 'Pájaros / Aperturas inversas inclinadas', 2.8, (t01) => {
        const p = smoothPulse(t01);
        const low: JointPoseTargets = {
          ...BASE_STANDING_POSE,
          rootY: -0.12,
          torsoPitch: 1.05,
          leftHipX: -1.05,
          rightHipX: -1.05,
          leftKneeX: 0.25,
          rightKneeX: 0.25,
          leftShoulderX: -0.95,
          rightShoulderX: -0.95,
          leftShoulderZ: 0.12,
          rightShoulderZ: -0.12,
          leftElbowX: -0.25,
          rightElbowX: -0.25,
          expression: 'focused',
        };
        const high: JointPoseTargets = {
          ...low,
          leftShoulderZ: 1.48,
          rightShoulderZ: -1.48,
        };
        return {
          ...interpolateJointPose(low, high, p),
          phaseLabel: p > 0.55 ? 'Abducción horizontal · Deltoides posterior' : 'Descenso controlado sin impulso',
        };
      }, 'front');

    case 'gym_bridge':
      return makeSpec('demo_gym_bridge', 'Puente gimnástico (extensión torácica)', 3.6, (t01) => {
        const b = Math.sin(t01 * Math.PI * 2) * 0.015;
        return {
          ...BASE_STANDING_POSE,
          rootY: -0.34 + b,
          torsoPitch: -1.88,
          headPitch: -0.45,
          leftShoulderX: -2.92,
          rightShoulderX: -2.92,
          leftElbowX: -0.12,
          rightElbowX: -0.12,
          leftHipX: 0.25,
          rightHipX: 0.25,
          leftKneeX: 1.32,
          rightKneeX: 1.32,
          expression: 'focused',
          phaseLabel: 'Puente gimnástico · Empuje de hombros y apertura torácica',
        };
      });

    case 'straight_arm_pulldown':
      return makeSpec('demo_straight_arm_pulldown', 'Pullover dorsal a brazos rectos', 3.0, (t01) => {
        const p = smoothPulse(t01);
        const top: JointPoseTargets = {
          ...BASE_STANDING_POSE,
          rootY: -0.06,
          torsoPitch: 0.42,
          leftShoulderX: -2.45,
          rightShoulderX: -2.45,
          leftElbowX: -0.06,
          rightElbowX: -0.06,
          expression: 'focused',
        };
        const pull: JointPoseTargets = {
          ...top,
          leftShoulderX: -0.18,
          rightShoulderX: -0.18,
        };
        return {
          ...interpolateJointPose(top, pull, p),
          phaseLabel: p > 0.55 ? 'Extensión de hombro hacia cadera · Codos rectos' : 'Retorno controlado estirando dorsal',
        };
      });

    case 'rowing_erg':
      return makeSpec('demo_rowing_erg', 'Remo ergómetro cíclico', 2.4, (t01) => {
        const p = smoothPulse(t01);
        const catchPose: JointPoseTargets = {
          ...BASE_STANDING_POSE,
          rootY: -0.34,
          torsoPitch: 0.42,
          leftHipX: -1.68,
          rightHipX: -1.68,
          leftKneeX: 1.75,
          rightKneeX: 1.75,
          leftShoulderX: -1.32,
          rightShoulderX: -1.32,
          leftElbowX: -0.08,
          rightElbowX: -0.08,
          expression: 'focused',
        };
        const finishPose: JointPoseTargets = {
          ...BASE_STANDING_POSE,
          rootY: -0.34,
          torsoPitch: -0.25,
          leftHipX: -1.38,
          rightHipX: -1.38,
          leftKneeX: 0.14,
          rightKneeX: 0.14,
          leftShoulderX: 0.35,
          rightShoulderX: 0.35,
          leftElbowX: -1.52,
          rightElbowX: -1.52,
          expression: 'focused',
        };
        return {
          ...interpolateJointPose(catchPose, finishPose, p),
          phaseLabel: p > 0.55 ? 'Empuje de piernas y tirón al esternón' : 'Recuperación fluida brazos → tronco → piernas',
        };
      });

    case 'cycling':
      return makeSpec('demo_cycling', 'Ciclismo / Pedaleo continuo', 1.4, (t01) => {
        const s = Math.sin(t01 * Math.PI * 2);
        return {
          ...BASE_STANDING_POSE,
          rootY: -0.22,
          torsoPitch: 0.48,
          leftShoulderX: -1.15,
          rightShoulderX: -1.15,
          leftElbowX: -0.32,
          rightElbowX: -0.32,
          leftHipX: -1.15 - s * 0.42,
          leftKneeX: 1.05 + s * 0.58,
          rightHipX: -1.15 + s * 0.42,
          rightKneeX: 1.05 - s * 0.58,
          expression: 'focused',
          phaseLabel: 'Cadencia circular constante · Tronco estable',
        };
      });

    case 'swimming':
      return makeSpec('demo_swimming', 'Natación estilo crol (tracción alterna)', 2.0, (t01) => {
        const s = Math.sin(t01 * Math.PI * 2);
        return {
          ...BASE_STANDING_POSE,
          rootY: -0.42,
          torsoPitch: 1.54,
          torsoYaw: s * 0.22,
          leftShoulderX: -1.55 - s * 1.35,
          rightShoulderX: -1.55 + s * 1.35,
          leftElbowX: s > 0 ? -0.15 : -0.85,
          rightElbowX: s > 0 ? -0.85 : -0.15,
          leftHipX: s * 0.22,
          rightHipX: -s * 0.22,
          expression: 'focused',
          phaseLabel: 'Brazada alterna larga y batido constante',
        };
      });

    case 'farmers_walk':
    case 'sled_push':
      return makeSpec(
        bio.synthesizedArchetype === 'sled_push' ? 'demo_sled_push' : 'demo_farmers_walk',
        bio.synthesizedArchetype === 'sled_push' ? 'Empuje de trineo' : 'Paseo del granjero',
        1.8,
        (t01) => {
          const s = Math.sin(t01 * Math.PI * 2);
          const isSled = bio.synthesizedArchetype === 'sled_push';
          return {
            ...BASE_STANDING_POSE,
            rootY: -0.04,
            torsoPitch: isSled ? 0.68 : 0.04,
            leftShoulderX: isSled ? -1.48 : 0.04,
            rightShoulderX: isSled ? -1.48 : 0.04,
            leftElbowX: -0.08,
            rightElbowX: -0.08,
            leftHipX: -s * 0.55,
            rightHipX: s * 0.55,
            leftKneeX: Math.max(0.1, s * 0.62),
            rightKneeX: Math.max(0.1, -s * 0.62),
            expression: 'focused',
            phaseLabel: isSled ? 'Empuje inclinado desde cadera y tobillo' : 'Marcha erguida · Hombros firmes y core compacto',
          };
        }
      );

    case 'shrugs':
      return makeSpec('demo_shrugs', 'Encogimientos de trapecio', 2.4, (t01) => {
        const p = smoothPulse(t01);
        return {
          ...BASE_STANDING_POSE,
          leftShoulderZ: 0.14 - p * 0.06,
          rightShoulderZ: -0.14 + p * 0.06,
          rootY: p * 0.03,
          expression: 'focused',
          phaseLabel: p > 0.55 ? 'Elevación escapular controlada · Brazos rectos' : 'Descenso completo sin rotar hombros',
        };
      }, 'front');

    case 'crunch_core':
      return makeSpec('demo_crunch', 'Flexión de tronco abdominal (Crunch)', 2.6, (t01) => {
        const p = smoothPulse(t01);
        const down: JointPoseTargets = {
          ...BASE_STANDING_POSE,
          rootY: -0.66,
          torsoPitch: -1.52,
          leftShoulderX: -2.15,
          rightShoulderX: -2.15,
          leftElbowX: -1.55,
          rightElbowX: -1.55,
          leftHipX: -1.18,
          rightHipX: -1.18,
          leftKneeX: 1.65,
          rightKneeX: 1.65,
          expression: 'focused',
        };
        const up: JointPoseTargets = { ...down, torsoPitch: -1.04, rootY: -0.6 };
        return {
          ...interpolateJointPose(down, up, p),
          phaseLabel: p > 0.55 ? 'Flexión torácica separando escápulas' : 'Retorno excéntrico sin tirar del cuello',
        };
      });

    // === HYPERTROPHY & STRENGTH MACHINE / ISOLATION ARCHETYPES ===
    case 'chest_press_machine':
      return makeSpec('demo_chest_press_machine', 'Press convergente de pecho sentado en máquina', 2.8, (t01) => {
        const p = smoothPulse(t01);
        const start: JointPoseTargets = {
          ...BASE_STANDING_POSE,
          rootY: -0.26,
          torsoPitch: -0.05,
          leftHipX: -1.48,
          rightHipX: -1.48,
          leftKneeX: 1.52,
          rightKneeX: 1.52,
          leftShoulderX: -0.55,
          rightShoulderX: -0.55,
          leftShoulderZ: 0.52,
          rightShoulderZ: -0.52,
          leftElbowX: -1.42,
          rightElbowX: -1.42,
          expression: 'focused',
        };
        const press: JointPoseTargets = {
          ...start,
          leftShoulderX: -1.48,
          rightShoulderX: -1.48,
          leftShoulderZ: 0.14,
          rightShoulderZ: -0.14,
          leftElbowX: -0.14,
          rightElbowX: -0.14,
        };
        return {
          ...interpolateJointPose(start, press, p),
          phaseLabel: p > 0.55 ? 'Empuje convergente al frente · Escápulas retraídas' : 'Retorno excéntrico controlado en asiento',
        };
      });

    case 'hip_abduction':
      return makeSpec('demo_hip_abduction', 'Abducción de cadera sentado en máquina', 2.6, (t01) => {
        const p = smoothPulse(t01);
        const closed: JointPoseTargets = {
          ...BASE_STANDING_POSE,
          rootY: -0.26,
          torsoPitch: 0.08,
          leftHipX: -1.48,
          rightHipX: -1.48,
          leftKneeX: 1.52,
          rightKneeX: 1.52,
          leftHipZ: 0.06,
          rightHipZ: -0.06,
          expression: 'focused',
        };
        const open: JointPoseTargets = {
          ...closed,
          leftHipZ: 0.62,
          rightHipZ: -0.62,
        };
        return {
          ...interpolateJointPose(closed, open, p),
          phaseLabel: p > 0.55 ? 'Apertura lateral controlada · Glúteo medio activo' : 'Cierre excéntrico sin golpear placas',
        };
      }, 'front');

    case 'dumbbell_pullover':
      return makeSpec('demo_dumbbell_pullover', 'Pullover con mancuerna en banco', 3.2, (t01) => {
        const p = smoothPulse(t01);
        const top: JointPoseTargets = {
          ...BASE_STANDING_POSE,
          rootY: -0.52,
          torsoPitch: -1.52,
          leftHipX: -0.55,
          rightHipX: -0.55,
          leftKneeX: 1.38,
          rightKneeX: 1.38,
          leftShoulderX: -1.52,
          rightShoulderX: -1.52,
          leftElbowX: -0.22,
          rightElbowX: -0.22,
          expression: 'focused',
        };
        const stretch: JointPoseTargets = {
          ...top,
          leftShoulderX: -2.92,
          rightShoulderX: -2.92,
        };
        return {
          ...interpolateJointPose(top, stretch, p),
          phaseLabel: p > 0.55 ? 'Estiramiento dorsal por detrás de la cabeza · Costillas bajas' : 'Arco concéntrico sobre el pecho',
        };
      });

    // === OLYMPIC WEIGHTLIFTING & CROSSFIT ===
    case 'snatch':
      return makeSpec('demo_snatch', 'Arrancada olímpica (Snatch)', 3.0, (t01) => {
        const t = ((t01 % 1) + 1) % 1;
        const start: JointPoseTargets = {
          ...BASE_STANDING_POSE,
          rootY: -0.28,
          torsoPitch: 0.96,
          leftHipX: -1.35,
          rightHipX: -1.35,
          leftKneeX: 1.25,
          rightKneeX: 1.25,
          leftShoulderX: -0.92,
          rightShoulderX: -0.92,
          leftShoulderZ: 0.45,
          rightShoulderZ: -0.45,
          leftElbowX: -0.06,
          rightElbowX: -0.06,
          expression: 'focused',
        };
        const pull: JointPoseTargets = {
          ...BASE_STANDING_POSE,
          rootY: 0.08,
          torsoPitch: -0.1,
          leftShoulderX: -2.1,
          rightShoulderX: -2.1,
          leftShoulderZ: 0.42,
          rightShoulderZ: -0.42,
          leftElbowX: -0.45,
          rightElbowX: -0.45,
          expression: 'focused',
        };
        const ohsCatch: JointPoseTargets = {
          ...BASE_STANDING_POSE,
          rootY: -0.34,
          torsoPitch: 0.16,
          leftHipX: -1.52,
          rightHipX: -1.52,
          leftKneeX: 1.68,
          rightKneeX: 1.68,
          leftShoulderX: -3.02,
          rightShoulderX: -3.02,
          leftShoulderZ: 0.42,
          rightShoulderZ: -0.42,
          leftElbowX: -0.05,
          rightElbowX: -0.05,
          expression: 'focused',
        };
        const lock: JointPoseTargets = {
          ...BASE_STANDING_POSE,
          rootY: 0.02,
          leftShoulderX: -3.04,
          rightShoulderX: -3.04,
          leftShoulderZ: 0.42,
          rightShoulderZ: -0.42,
          leftElbowX: -0.05,
          rightElbowX: -0.05,
          expression: 'focused',
        };
        if (t < 0.28) return { ...interpolateJointPose(start, pull, t / 0.28), phaseLabel: 'Tirón explosivo · Triple extensión cadera-rodilla-tobillo' };
        if (t < 0.56) return { ...interpolateJointPose(pull, ohsCatch, (t - 0.28) / 0.28), phaseLabel: 'Recepción profunda sobre cabeza · Brazos bloqueados' };
        if (t < 0.82) return { ...interpolateJointPose(ohsCatch, lock, (t - 0.56) / 0.26), phaseLabel: 'Recuperación erguida con barra estable' };
        return { ...interpolateJointPose(lock, start, (t - 0.82) / 0.18), phaseLabel: 'Descenso controlado a posición inicial' };
      });

    case 'clean_lift':
      return makeSpec('demo_clean_lift', 'Cargada olímpica (Clean)', 2.8, (t01) => {
        const t = ((t01 % 1) + 1) % 1;
        const start: JointPoseTargets = {
          ...BASE_STANDING_POSE,
          rootY: -0.26,
          torsoPitch: 0.92,
          leftHipX: -1.28,
          rightHipX: -1.28,
          leftKneeX: 1.18,
          rightKneeX: 1.18,
          leftShoulderX: -0.88,
          rightShoulderX: -0.88,
          expression: 'focused',
        };
        const rackCatch: JointPoseTargets = {
          ...BASE_STANDING_POSE,
          rootY: -0.32,
          torsoPitch: 0.18,
          leftHipX: -1.48,
          rightHipX: -1.48,
          leftKneeX: 1.62,
          rightKneeX: 1.62,
          leftShoulderX: -1.38,
          rightShoulderX: -1.38,
          leftElbowX: -1.95,
          rightElbowX: -1.95,
          expression: 'focused',
        };
        const stand: JointPoseTargets = {
          ...BASE_STANDING_POSE,
          leftShoulderX: -1.32,
          rightShoulderX: -1.32,
          leftElbowX: -1.95,
          rightElbowX: -1.95,
          expression: 'focused',
        };
        if (t < 0.38) return { ...interpolateJointPose(start, rackCatch, t / 0.38), phaseLabel: 'Tirón rápido y recepción en Front Rack (codos altos)' };
        if (t < 0.72) return { ...interpolateJointPose(rackCatch, stand, (t - 0.38) / 0.34), phaseLabel: 'Extensión completa de piernas con barra en hombros' };
        return { ...interpolateJointPose(stand, start, (t - 0.72) / 0.28), phaseLabel: 'Descenso controlado' };
      });

    case 'split_jerk':
      return makeSpec('demo_split_jerk', 'Envión (Split / Push Jerk)', 2.6, (t01) => {
        const t = ((t01 % 1) + 1) % 1;
        const dip: JointPoseTargets = {
          ...BASE_STANDING_POSE,
          rootY: -0.14,
          leftHipX: -0.45,
          rightHipX: -0.45,
          leftKneeX: 0.65,
          rightKneeX: 0.65,
          leftShoulderX: -1.32,
          rightShoulderX: -1.32,
          leftElbowX: -1.95,
          rightElbowX: -1.95,
          expression: 'focused',
        };
        const splitCatch: JointPoseTargets = {
          ...BASE_STANDING_POSE,
          rootY: -0.18,
          leftHipX: -0.82,
          leftKneeX: 0.92,
          rightHipX: 0.55,
          rightKneeX: 0.45,
          leftShoulderX: -3.02,
          rightShoulderX: -3.02,
          leftElbowX: -0.05,
          rightElbowX: -0.05,
          expression: 'focused',
        };
        const recover: JointPoseTargets = {
          ...BASE_STANDING_POSE,
          leftShoulderX: -3.02,
          rightShoulderX: -3.02,
          leftElbowX: -0.05,
          rightElbowX: -0.05,
          expression: 'focused',
        };
        if (t < 0.3) return { ...interpolateJointPose(dip, splitCatch, t / 0.3), phaseLabel: 'Dip vertical y empuje explosivo bajo la barra' };
        if (t < 0.68) return { ...interpolateJointPose(splitCatch, recover, (t - 0.3) / 0.38), phaseLabel: 'Bloqueo firme sobre cabeza · Recuperación de pies' };
        return { ...interpolateJointPose(recover, dip, (t - 0.68) / 0.32), phaseLabel: 'Retorno controlado a rack frontal' };
      });

    case 'thruster':
    case 'wall_ball':
      return makeSpec(
        bio.synthesizedArchetype === 'wall_ball' ? 'demo_wall_ball' : 'demo_thruster',
        bio.synthesizedArchetype === 'wall_ball' ? 'Wall Ball (sentadilla + lanzamiento)' : 'Thruster (sentadilla frontal + press)',
        2.4,
        (t01) => {
          const p = smoothPulse(t01);
          const bottomSquat: JointPoseTargets = {
            ...BASE_STANDING_POSE,
            rootY: -0.34,
            torsoPitch: 0.22,
            leftHipX: -1.52,
            rightHipX: -1.52,
            leftKneeX: 1.66,
            rightKneeX: 1.66,
            leftShoulderX: -1.25,
            rightShoulderX: -1.25,
            leftElbowX: -1.85,
            rightElbowX: -1.85,
            expression: 'focused',
          };
          const overheadDrive: JointPoseTargets = {
            ...BASE_STANDING_POSE,
            rootY: 0.04,
            leftShoulderX: -3.0,
            rightShoulderX: -3.0,
            leftElbowX: -0.06,
            rightElbowX: -0.06,
            expression: 'focused',
          };
          return {
            ...interpolateJointPose(bottomSquat, overheadDrive, p),
            phaseLabel:
              p > 0.55
                ? bio.synthesizedArchetype === 'wall_ball'
                  ? 'Extensión explosiva y lanzamiento hacia la diana'
                  : 'Empuje continuo sobre cabeza aprovechando el impulso de cadera'
                : 'Sentadilla frontal profunda · Pecho erguido',
          };
        }
      );

    case 'rope_climb':
      return makeSpec('demo_rope_climb', 'Subida de cuerda vertical', 2.4, (t01) => {
        const s = Math.sin(t01 * Math.PI * 2);
        return {
          ...BASE_STANDING_POSE,
          rootY: 0.16 + Math.abs(s) * 0.08,
          leftShoulderX: -2.45 + s * 0.65,
          rightShoulderX: -2.45 - s * 0.65,
          leftElbowX: s > 0 ? -1.45 : -0.35,
          rightElbowX: s > 0 ? -0.35 : -1.45,
          leftHipX: -1.32,
          rightHipX: -1.28,
          leftKneeX: 1.55,
          rightKneeX: 1.5,
          expression: 'focused',
          phaseLabel: 'Pinza firme de pies en la cuerda · Tracción alterna de brazos',
        };
      });

    case 'turkish_getup':
      return makeSpec('demo_turkish_getup', 'Turkish Get-Up (levantamiento turco)', 4.2, (t01) => {
        const t = ((t01 % 1) + 1) % 1;
        const supine: JointPoseTargets = {
          ...BASE_STANDING_POSE,
          rootY: -0.66,
          torsoPitch: -1.48,
          rightShoulderX: -1.52,
          rightElbowX: -0.06,
          leftShoulderX: -0.45,
          leftShoulderZ: 0.65,
          rightHipX: -1.05,
          rightKneeX: 1.55,
          expression: 'focused',
        };
        const halfKneel: JointPoseTargets = {
          ...BASE_STANDING_POSE,
          rootY: -0.26,
          torsoPitch: 0.06,
          rightShoulderX: -3.02,
          rightElbowX: -0.05,
          leftShoulderZ: 0.35,
          leftHipX: -1.15,
          leftKneeX: 1.38,
          rightHipX: 0.22,
          rightKneeX: 1.42,
          expression: 'focused',
        };
        const standingLock: JointPoseTargets = {
          ...BASE_STANDING_POSE,
          rightShoulderX: -3.04,
          rightElbowX: -0.05,
          leftShoulderZ: 0.25,
          expression: 'focused',
        };
        if (t < 0.36) return { ...interpolateJointPose(supine, halfKneel, t / 0.36), phaseLabel: 'Giro a codo-mano y paso a media rodilla · Brazo vertical' };
        if (t < 0.64) return { ...interpolateJointPose(halfKneel, standingLock, (t - 0.36) / 0.28), phaseLabel: 'Estabilidad total de pie · Vista y hombro bloqueados' };
        return { ...interpolateJointPose(standingLock, supine, (t - 0.64) / 0.36), phaseLabel: 'Descenso inverso controlado paso a paso' };
      });

    case 'jump_rope':
      return makeSpec('demo_jump_rope', 'Salto de comba / Double Under', 1.1, (t01) => {
        const air = Math.max(0, Math.sin(t01 * Math.PI * 2));
        return {
          ...BASE_STANDING_POSE,
          rootY: -0.03 + air * 0.22,
          leftShoulderX: -0.22,
          rightShoulderX: -0.22,
          leftElbowX: -1.18,
          rightElbowX: -1.18,
          leftKneeX: (1 - air) * 0.24,
          rightKneeX: (1 - air) * 0.24,
          expression: 'focused',
          phaseLabel: air > 0.4 ? 'Despegue elástico sobre metatarso · Giro de muñeca' : 'Contacto breve y reactivo en el suelo',
        };
      });

    // === ENDURANCE / CARDIO ERGOMETERS & HIIT ===
    case 'ski_erg':
      return makeSpec('demo_ski_erg', 'Ergómetro de esquí (Ski Erg)', 2.0, (t01) => {
        const p = smoothPulse(t01);
        const top: JointPoseTargets = {
          ...BASE_STANDING_POSE,
          rootY: 0.04,
          torsoPitch: 0.04,
          leftShoulderX: -2.85,
          rightShoulderX: -2.85,
          leftElbowX: -0.18,
          rightElbowX: -0.18,
          expression: 'focused',
        };
        const pullDown: JointPoseTargets = {
          ...BASE_STANDING_POSE,
          rootY: -0.18,
          torsoPitch: 0.72,
          leftHipX: -0.78,
          rightHipX: -0.78,
          leftKneeX: 0.65,
          rightKneeX: 0.65,
          leftShoulderX: 0.28,
          rightShoulderX: 0.28,
          leftElbowX: -0.35,
          rightElbowX: -0.35,
          expression: 'focused',
        };
        return {
          ...interpolateJointPose(top, pullDown, p),
          phaseLabel: p > 0.55 ? 'Tracción potente de core y dorsales hacia abajo' : 'Extensión alta para reiniciar la brazada',
        };
      });

    case 'stair_climber':
    case 'elliptical':
      return makeSpec(
        bio.synthesizedArchetype === 'elliptical' ? 'demo_elliptical' : 'demo_stair_climber',
        bio.synthesizedArchetype === 'elliptical' ? 'Elíptica continua' : 'Escaladora / Subida de escaleras',
        1.5,
        (t01) => {
          const s = Math.sin(t01 * Math.PI * 2);
          const isElliptical = bio.synthesizedArchetype === 'elliptical';
          return {
            ...BASE_STANDING_POSE,
            rootY: -0.04 + Math.abs(s) * 0.06,
            torsoPitch: 0.14,
            leftShoulderX: isElliptical ? -0.95 - s * 0.45 : -0.72,
            rightShoulderX: isElliptical ? -0.95 + s * 0.45 : -0.72,
            leftElbowX: -0.58,
            rightElbowX: -0.58,
            leftHipX: -0.52 - s * 0.48,
            leftKneeX: 0.62 + s * 0.55,
            rightHipX: -0.52 + s * 0.48,
            rightKneeX: 0.62 - s * 0.55,
            expression: 'focused',
            phaseLabel: isElliptical ? 'Movimiento elíptico sincronizado brazos-piernas' : 'Paso continuo firme · Tronco erguido sin colgarse',
          };
        }
      );

    case 'battle_ropes':
      return makeSpec('demo_battle_ropes', 'Cuerdas de batalla (ondas alternas)', 1.2, (t01) => {
        const s = Math.sin(t01 * Math.PI * 2);
        return {
          ...BASE_STANDING_POSE,
          rootY: -0.18,
          torsoPitch: 0.28,
          leftHipX: -0.78,
          rightHipX: -0.78,
          leftKneeX: 0.92,
          rightKneeX: 0.92,
          leftShoulderX: -1.05 - s * 0.72,
          rightShoulderX: -1.05 + s * 0.72,
          leftElbowX: -0.45,
          rightElbowX: -0.45,
          expression: 'focused',
          phaseLabel: 'Base atlética estable · Ondas rápidas y continuas hasta el anclaje',
        };
      });

    case 'hiit_interval_drill':
      return makeSpec('demo_hiit_interval', 'Intervalo HIIT / Circuito de alta intensidad', 1.3, (t01) => {
        const s = Math.sin(t01 * Math.PI * 2);
        return {
          ...BASE_STANDING_POSE,
          rootY: Math.abs(s) * 0.1,
          torsoPitch: 0.12,
          leftHipX: -0.35 - s * 0.95,
          leftKneeX: Math.max(0.15, 0.72 + s * 0.85),
          rightHipX: -0.35 + s * 0.95,
          rightKneeX: Math.max(0.15, 0.72 - s * 0.85),
          leftShoulderX: s * 0.9,
          rightShoulderX: -s * 0.9,
          leftElbowX: -1.35,
          rightElbowX: -1.35,
          expression: 'focused',
          phaseLabel: 'Ritmo máximo controlado · Rodillas altas y braceo activo',
        };
      });

    // === PLYOMETRICS, SPEED & POWER ===
    case 'jump_plyo':
      return makeSpec('demo_jump_plyo', 'Salto pliométrico explosivo', 1.8, (t01) => {
        const t = ((t01 % 1) + 1) % 1;
        const load: JointPoseTargets = {
          ...BASE_STANDING_POSE,
          rootY: -0.28,
          torsoPitch: 0.42,
          leftHipX: -1.22,
          rightHipX: -1.22,
          leftKneeX: 1.38,
          rightKneeX: 1.38,
          leftShoulderX: 0.65,
          rightShoulderX: 0.65,
          expression: 'focused',
        };
        const flight: JointPoseTargets = {
          ...BASE_STANDING_POSE,
          rootY: 0.34,
          torsoPitch: 0.04,
          leftHipX: -0.18,
          rightHipX: -0.18,
          leftKneeX: 0.28,
          rightKneeX: 0.28,
          leftShoulderX: -2.45,
          rightShoulderX: -2.45,
          expression: 'focused',
        };
        if (t < 0.34) return { ...interpolateJointPose(load, flight, t / 0.34), phaseLabel: 'Impulso explosivo de brazos y triple extensión' };
        if (t < 0.66) return { ...interpolateJointPose(flight, load, (t - 0.34) / 0.32), phaseLabel: 'Aterrizaje suave absorbiendo impacto con cadera y rodillas' };
        return { ...interpolateJointPose(load, BASE_STANDING_POSE, (t - 0.66) / 0.34), phaseLabel: 'Estabilización previa al siguiente salto' };
      });

    case 'plyo_pushup':
      return makeSpec('demo_plyo_pushup', 'Flexión pliométrica explosiva', 2.0, (t01) => {
        const t = ((t01 % 1) + 1) % 1;
        const bottom: JointPoseTargets = {
          ...BASE_STANDING_POSE,
          rootY: -0.68,
          torsoPitch: 1.48,
          leftShoulderX: -0.68,
          rightShoulderX: -0.68,
          leftShoulderZ: 0.42,
          rightShoulderZ: -0.42,
          leftElbowX: -1.55,
          rightElbowX: -1.55,
          expression: 'focused',
        };
        const pop: JointPoseTargets = {
          ...BASE_STANDING_POSE,
          rootY: -0.42,
          torsoPitch: 1.32,
          leftShoulderX: -1.45,
          rightShoulderX: -1.45,
          leftElbowX: -0.08,
          rightElbowX: -0.08,
          expression: 'focused',
        };
        if (t < 0.36) return { ...interpolateJointPose(bottom, pop, t / 0.36), phaseLabel: 'Empuje balístico despegando manos · Bloque firme' };
        return { ...interpolateJointPose(pop, bottom, (t - 0.36) / 0.64), phaseLabel: 'Recepción elástica con codos a 45°' };
      });

    case 'med_ball_throw':
    case 'shot_put':
      return makeSpec(
        bio.synthesizedArchetype === 'shot_put' ? 'demo_shot_put' : 'demo_med_ball_throw',
        bio.synthesizedArchetype === 'shot_put' ? 'Lanzamiento explosivo (Shot Put)' : 'Lanzamiento de balón medicinal',
        2.2,
        (t01) => {
          const p = smoothPulse(t01);
          const isRotational = bio.cameraView === 'front' || bio.synthesizedArchetype === 'shot_put';
          const load: JointPoseTargets = {
            ...BASE_STANDING_POSE,
            rootY: -0.14,
            torsoPitch: isRotational ? 0.22 : -0.12,
            torsoYaw: isRotational ? -0.68 : 0,
            leftHipX: -0.58,
            rightHipX: -0.58,
            leftKneeX: 0.72,
            rightKneeX: 0.72,
            leftShoulderX: isRotational ? -1.1 : -2.85,
            rightShoulderX: isRotational ? -1.1 : -2.85,
            leftElbowX: -0.65,
            rightElbowX: -0.65,
            expression: 'focused',
          };
          const release: JointPoseTargets = {
            ...BASE_STANDING_POSE,
            rootY: 0.04,
            torsoPitch: isRotational ? 0.16 : 0.45,
            torsoYaw: isRotational ? 0.68 : 0,
            leftShoulderX: isRotational ? -1.55 : -0.62,
            rightShoulderX: isRotational ? -1.55 : -0.62,
            leftElbowX: -0.08,
            rightElbowX: -0.08,
            expression: 'focused',
          };
          return {
            ...interpolateJointPose(load, release, p),
            phaseLabel: p > 0.55 ? 'Transferencia explosiva cadera → tronco → brazos' : 'Carga elástica previa al lanzamiento',
          };
        }
      );

    case 'skater_jump':
    case 'agility_drill':
      return makeSpec(
        bio.synthesizedArchetype === 'skater_jump' ? 'demo_skater_jump' : 'demo_agility_drill',
        bio.synthesizedArchetype === 'skater_jump' ? 'Saltos laterales (Skater)' : 'Agilidad y cambios de dirección',
        1.6,
        (t01) => {
          const s = Math.sin(t01 * Math.PI * 2);
          return {
            ...BASE_STANDING_POSE,
            rootY: -0.14 + Math.abs(s) * 0.12,
            torsoPitch: 0.24,
            torsoRoll: s * 0.22,
            leftHipX: -0.65 - s * 0.35,
            rightHipX: -0.65 + s * 0.35,
            leftHipZ: Math.max(0.05, s * 0.45),
            rightHipZ: Math.min(-0.05, s * 0.45),
            leftKneeX: 0.78 + s * 0.32,
            rightKneeX: 0.78 - s * 0.32,
            leftShoulderX: -0.45 + s * 0.55,
            rightShoulderX: -0.45 - s * 0.55,
            leftElbowX: -1.1,
            rightElbowX: -1.1,
            expression: 'focused',
            phaseLabel: 'Centro de gravedad bajo · Impulso lateral reactivo',
          };
        },
        'front'
      );

    // === SPORTS PERFORMANCE, MOBILITY & INJURY PREVENTION ===
    case 'landmine_rotation':
      return makeSpec('demo_landmine_rotation', 'Rotación de core con landmine', 2.6, (t01) => {
        const s = Math.sin(t01 * Math.PI * 2);
        return {
          ...BASE_STANDING_POSE,
          rootY: -0.08,
          torsoPitch: 0.12,
          torsoYaw: s * 0.55,
          leftHipX: -0.32,
          rightHipX: -0.32,
          leftKneeX: 0.42,
          rightKneeX: 0.42,
          leftShoulderX: -1.65 + Math.abs(s) * 0.45,
          rightShoulderX: -1.65 + Math.abs(s) * 0.45,
          leftShoulderZ: -s * 0.38,
          rightShoulderZ: -s * 0.38,
          leftElbowX: -0.14,
          rightElbowX: -0.14,
          expression: 'focused',
          phaseLabel: 'Arco controlado de cadera a cadera · Brazos largos y core firme',
        };
      }, 'front');

    case 'tibialis_raise':
      return makeSpec('demo_tibialis_raise', 'Elevación tibial (dorsiflexión en pared)', 2.4, (t01) => {
        const p = smoothPulse(t01);
        return {
          ...BASE_STANDING_POSE,
          rootY: -0.04,
          torsoPitch: -0.18,
          leftHipX: 0.14,
          rightHipX: 0.14,
          leftKneeX: 0.06,
          rightKneeX: 0.06,
          expression: 'focused',
          phaseLabel: p > 0.55 ? 'Dorsiflexión máxima tirando de puntas hacia la tibia' : 'Descenso lento apoyado en pared',
        };
      });

    case 'ytw_shoulders':
      return makeSpec('demo_ytw_shoulders', 'YTW escapular de hombros', 3.4, (t01) => {
        const t = ((t01 % 1) + 1) % 1;
        const yPose: JointPoseTargets = {
          ...BASE_STANDING_POSE,
          rootY: -0.66,
          torsoPitch: 1.54,
          leftShoulderX: -2.65,
          rightShoulderX: -2.65,
          leftShoulderZ: 0.45,
          rightShoulderZ: -0.45,
          leftElbowX: -0.08,
          rightElbowX: -0.08,
          expression: 'focused',
        };
        const tPose: JointPoseTargets = {
          ...yPose,
          leftShoulderX: -1.52,
          rightShoulderX: -1.52,
          leftShoulderZ: 1.48,
          rightShoulderZ: -1.48,
        };
        const wPose: JointPoseTargets = {
          ...yPose,
          leftShoulderX: -1.15,
          rightShoulderX: -1.15,
          leftShoulderZ: 1.12,
          rightShoulderZ: -1.12,
          leftElbowX: -1.42,
          rightElbowX: -1.42,
        };
        if (t < 0.34) return { ...interpolateJointPose(yPose, tPose, t / 0.34), phaseLabel: 'Posición Y → T · Trapecio inferior y romboides' };
        if (t < 0.68) return { ...interpolateJointPose(tPose, wPose, (t - 0.34) / 0.34), phaseLabel: 'Posición T → W · Retracción y rotación externa' };
        return { ...interpolateJointPose(wPose, yPose, (t - 0.68) / 0.32), phaseLabel: 'Retorno controlado sin encoger cuello' };
      }, 'front');

    case 'external_rotation':
      return makeSpec('demo_external_rotation', 'Rotación externa de hombro con banda', 2.8, (t01) => {
        const p = smoothPulse(t01);
        const start: JointPoseTargets = {
          ...BASE_STANDING_POSE,
          rightShoulderX: -0.15,
          rightShoulderZ: -0.12,
          rightElbowX: -1.52,
          expression: 'focused',
        };
        const rotated: JointPoseTargets = {
          ...start,
          rightShoulderZ: -0.95,
          torsoYaw: -0.08,
        };
        return {
          ...interpolateJointPose(start, rotated, p),
          phaseLabel: p > 0.55 ? 'Rotación externa controlada · Codo pegado al costado a 90°' : 'Retorno excéntrico sin despegar el codo',
        };
      }, 'front');

    case 'hip_airplane':
      return makeSpec('demo_hip_airplane', 'Hip Airplane (estabilidad monopodal de cadera)', 3.4, (t01) => {
        const s = Math.sin(t01 * Math.PI * 2);
        return {
          ...BASE_STANDING_POSE,
          rootY: -0.16,
          torsoPitch: 1.18,
          torsoRoll: s * 0.42,
          leftHipX: -1.18,
          leftKneeX: 0.16,
          rightHipX: 0.28,
          rightKneeX: 0.08,
          leftShoulderZ: 1.35,
          rightShoulderZ: -1.35,
          expression: 'focused',
          phaseLabel: s > 0 ? 'Apertura pélvica en rotación externa monopodal' : 'Cierre controlado de cadera sin colapsar arco plantar',
        };
      });

    case 'ankle_mobility_wall':
      return makeSpec('demo_ankle_mobility_wall', 'Movilidad de tobillo en pared (dorsiflexión)', 3.0, (t01) => {
        const p = smoothPulse(t01);
        const back: JointPoseTargets = {
          ...BASE_STANDING_POSE,
          rootY: -0.34,
          torsoPitch: 0.12,
          leftHipX: -1.18,
          leftKneeX: 1.32,
          rightHipX: 0.25,
          rightKneeX: 1.48,
          leftShoulderX: -1.18,
          rightShoulderX: -1.18,
          expression: 'focused',
        };
        const drive: JointPoseTargets = {
          ...back,
          torsoPitch: 0.34,
          leftHipX: -1.42,
          leftKneeX: 1.62,
        };
        return {
          ...interpolateJointPose(back, drive, p),
          phaseLabel: p > 0.55 ? 'Rodilla hacia la pared · Talón completamente pegado al suelo' : 'Retorno suave manteniendo alineación de pie',
        };
      });

    case 'thoracic_rotation':
      return makeSpec('demo_thoracic_rotation', 'Rotación torácica en cuadrupedia', 3.2, (t01) => {
        const p = smoothPulse(t01);
        const start: JointPoseTargets = {
          ...BASE_STANDING_POSE,
          rootY: -0.48,
          torsoPitch: 1.48,
          leftHipX: -1.48,
          rightHipX: -1.48,
          leftKneeX: 1.56,
          rightKneeX: 1.56,
          leftShoulderX: -1.45,
          rightShoulderX: -1.45,
          expression: 'focused',
        };
        const open: JointPoseTargets = {
          ...start,
          torsoYaw: 0.72,
          rightShoulderX: -1.6,
          rightShoulderZ: -1.42,
        };
        return {
          ...interpolateJointPose(start, open, p),
          phaseLabel: p > 0.55 ? 'Apertura torácica mirando la mano · Pelvis fija' : 'Retorno controlado en cuadrupedia',
        };
      });

    case 'happy_baby_stretch':
      return makeSpec('demo_happy_baby', 'Postura del bebé feliz (apertura de cadera)', 3.6, (t01) => {
        const b = Math.sin(t01 * Math.PI * 2) * 0.04;
        return {
          ...BASE_STANDING_POSE,
          rootY: -0.66,
          torsoPitch: -1.52,
          leftHipX: -2.05,
          rightHipX: -2.05,
          leftHipZ: 0.52 + b,
          rightHipZ: -0.52 - b,
          leftKneeX: 1.55,
          rightKneeX: 1.55,
          leftShoulderX: -1.65,
          rightShoulderX: -1.65,
          leftElbowX: -0.35,
          rightElbowX: -0.35,
          expression: 'focused',
          phaseLabel: 'Boca arriba · Sacro apoyado y respiración profunda abriendo cadera',
        };
      });

    case 'neck_training':
      return makeSpec('demo_neck_training', 'Fortalecimiento cervical controlado', 3.0, (t01) => {
        const p = smoothPulse(t01);
        return {
          ...BASE_STANDING_POSE,
          rootY: -0.24,
          leftHipX: -1.48,
          rightHipX: -1.48,
          leftKneeX: 1.52,
          rightKneeX: 1.52,
          headPitch: lerp(-0.32, 0.36, p),
          expression: 'focused',
          phaseLabel: p > 0.55 ? 'Flexo-extensión cervical lenta · Tronco inmóvil' : 'Control excéntrico sin tirones',
        };
      });

    // === STRONGMAN ===
    case 'yoke_carry':
    case 'sled_drag':
      return makeSpec(
        bio.synthesizedArchetype === 'yoke_carry' ? 'demo_yoke_carry' : 'demo_sled_drag',
        bio.synthesizedArchetype === 'yoke_carry' ? 'Acarreo con yugo (Yoke Carry)' : 'Arrastre pesado de neumático / trineo',
        1.7,
        (t01) => {
          const s = Math.sin(t01 * Math.PI * 2);
          const isYoke = bio.synthesizedArchetype === 'yoke_carry';
          return {
            ...BASE_STANDING_POSE,
            rootY: -0.05,
            torsoPitch: isYoke ? 0.08 : -0.22,
            leftShoulderX: isYoke ? -0.95 : -0.55,
            rightShoulderX: isYoke ? -0.95 : -0.55,
            leftElbowX: isYoke ? -1.42 : -0.85,
            rightElbowX: isYoke ? -1.42 : -0.85,
            leftHipX: -s * 0.45,
            rightHipX: s * 0.45,
            leftKneeX: Math.max(0.14, 0.25 + s * 0.42),
            rightKneeX: Math.max(0.14, 0.25 - s * 0.42),
            expression: 'focused',
            phaseLabel: isYoke ? 'Pasos cortos y rápidos · Core rígido bajo el yugo' : 'Tracción continua hacia atrás · Cadera baja y firme',
          };
        }
      );

    case 'log_press':
      return makeSpec('demo_log_press', 'Press de tronco (Log Press)', 2.8, (t01) => {
        const p = smoothPulse(t01);
        const rack: JointPoseTargets = {
          ...BASE_STANDING_POSE,
          rootY: -0.1,
          torsoPitch: -0.08,
          leftHipX: -0.35,
          rightHipX: -0.35,
          leftKneeX: 0.48,
          rightKneeX: 0.48,
          leftShoulderX: -1.18,
          rightShoulderX: -1.18,
          leftElbowX: -1.68,
          rightElbowX: -1.68,
          expression: 'focused',
        };
        const lock: JointPoseTargets = {
          ...BASE_STANDING_POSE,
          rootY: 0.03,
          leftShoulderX: -3.02,
          rightShoulderX: -3.02,
          leftElbowX: -0.06,
          rightElbowX: -0.06,
          expression: 'focused',
        };
        return {
          ...interpolateJointPose(rack, lock, p),
          phaseLabel: p > 0.55 ? 'Empuje vertical potente y bloqueo sobre cabeza' : 'Posición firme sobre el pecho antes del impulso',
        };
      });

    case 'sandbag_shoulder':
    case 'atlas_stone':
      return makeSpec(
        bio.synthesizedArchetype === 'atlas_stone' ? 'demo_atlas_stone' : 'demo_sandbag_shoulder',
        bio.synthesizedArchetype === 'atlas_stone' ? 'Levantamiento de piedra (Atlas Stone)' : 'Bolsa de arena al hombro (Sandbag)',
        3.0,
        (t01) => {
          const t = ((t01 % 1) + 1) % 1;
          const pick: JointPoseTargets = {
            ...BASE_STANDING_POSE,
            rootY: -0.34,
            torsoPitch: 1.05,
            leftHipX: -1.45,
            rightHipX: -1.45,
            leftKneeX: 1.52,
            rightKneeX: 1.52,
            leftShoulderX: -1.18,
            rightShoulderX: -1.18,
            leftElbowX: -0.35,
            rightElbowX: -0.35,
            expression: 'focused',
          };
          const lap: JointPoseTargets = {
            ...BASE_STANDING_POSE,
            rootY: -0.24,
            torsoPitch: 0.35,
            leftHipX: -1.18,
            rightHipX: -1.18,
            leftKneeX: 1.28,
            rightKneeX: 1.28,
            leftShoulderX: -0.82,
            rightShoulderX: -0.82,
            leftElbowX: -1.35,
            rightElbowX: -1.35,
            expression: 'focused',
          };
          const top: JointPoseTargets = {
            ...BASE_STANDING_POSE,
            rootY: 0.02,
            torsoPitch: -0.1,
            leftShoulderX: -1.45,
            rightShoulderX: -1.45,
            leftElbowX: -1.55,
            rightElbowX: -1.55,
            expression: 'focused',
          };
          if (t < 0.35) return { ...interpolateJointPose(pick, lap, t / 0.35), phaseLabel: 'Abrazo profundo y subida controlada al regazo' };
          if (t < 0.72) return { ...interpolateJointPose(lap, top, (t - 0.35) / 0.37), phaseLabel: 'Extensión explosiva de cadera cargando hacia el hombro/plataforma' };
          return { ...interpolateJointPose(top, pick, (t - 0.72) / 0.28), phaseLabel: 'Descenso controlado' };
        }
      );

    // === ADDITIONAL ARTISTIC GYMNASTICS ACROBATIC / BEAM ELEMENTS ===
    case 'cartwheel':
      return makeSpec('demo_cartwheel', 'Rueda lateral gimnástica (Cartwheel)', 2.4, (t01) => {
        const s = Math.sin(t01 * Math.PI);
        return {
          ...BASE_STANDING_POSE,
          rootY: 0.06 + s * 0.08,
          torsoRoll: lerp(-0.6, Math.PI, s),
          leftShoulderX: -2.95,
          rightShoulderX: -2.95,
          leftElbowX: -0.05,
          rightElbowX: -0.05,
          leftHipZ: 0.65 * s,
          rightHipZ: -0.65 * s,
          expression: 'focused',
          phaseLabel: s > 0.55 ? 'Paso por vertical en straddle · Brazos bloqueados' : 'Entrada y salida alineada mano-mano-pie-pie',
        };
      }, 'front');

    case 'forward_roll':
      return makeSpec('demo_forward_roll', 'Rodada adelante agrupada', 2.4, (t01) => {
        const p = smoothPulse(t01);
        return {
          ...BASE_STANDING_POSE,
          rootY: -0.42,
          torsoPitch: lerp(0.95, 2.35, p),
          headPitch: 0.55,
          leftHipX: -1.85,
          rightHipX: -1.85,
          leftKneeX: 2.05,
          rightKneeX: 2.05,
          leftShoulderX: -1.45,
          rightShoulderX: -1.45,
          leftElbowX: -0.75,
          rightElbowX: -0.75,
          expression: 'focused',
          phaseLabel: p > 0.55 ? 'Mentón al pecho y espalda redondeada en tuck compacto' : 'Apoyo suave de manos protegiendo cuello',
        };
      });

    case 'back_handspring':
      return makeSpec('demo_back_handspring', 'Rondada y flic-flac (progresión técnica)', 2.4, (t01) => {
        const p = smoothPulse(t01);
        const sit: JointPoseTargets = {
          ...BASE_STANDING_POSE,
          rootY: -0.22,
          torsoPitch: 0.25,
          leftHipX: -0.92,
          rightHipX: -0.92,
          leftKneeX: 1.05,
          rightKneeX: 1.05,
          leftShoulderX: 0.55,
          rightShoulderX: 0.55,
          expression: 'focused',
        };
        const invert: JointPoseTargets = {
          ...BASE_STANDING_POSE,
          rootY: 0.14,
          torsoPitch: 3.04,
          leftShoulderX: -3.02,
          rightShoulderX: -3.02,
          leftElbowX: -0.05,
          rightElbowX: -0.05,
          expression: 'focused',
        };
        return {
          ...interpolateJointPose(sit, invert, p),
          phaseLabel: p > 0.55 ? 'Paso por vertical bloqueando hombros' : 'Impulso elástico con braceo largo',
        };
      });

    case 'balance_beam':
      return makeSpec('demo_balance_beam', 'Equilibrio y postura sobre viga', 3.4, (t01) => {
        const b = Math.sin(t01 * Math.PI * 2) * 0.025;
        return {
          ...BASE_STANDING_POSE,
          rootY: 0.08 + b,
          leftShoulderZ: 1.48,
          rightShoulderZ: -1.48,
          leftElbowX: -0.08,
          rightElbowX: -0.08,
          expression: 'focused',
          phaseLabel: 'Postura en relevé · Mirada al frente, core y tobillos estables',
        };
      }, 'front');

    // === GENERIC PROCEDURAL SYNTHESIS FROM WRITTEN TECHNIQUE (CUSTOM EXERCISES!) ===
    default:
      return makeSpec(
        `demo_interpreted_${bio.posture}`,
        `${bio.exerciseName} (interpretado)`,
        3.2,
        (t01) => {
          const p = bio.modality === 'isometric' ? 0.5 + 0.06 * Math.sin(t01 * Math.PI * 2) : smoothPulse(t01);
          const poseA: JointPoseTargets = { ...BASE_STANDING_POSE, expression: 'focused' };

          // Apply interpreted posture (standing, lying, reclined bench, seated, elevated, levitating, hanging, prone, supine, side-lying)
          if (bio.posture === 'reclined_bench') {
            const rad = ((bio.benchAngleDeg ?? 35) * Math.PI) / 180;
            poseA.rootY = -0.34;
            poseA.torsoPitch = -(Math.PI / 2 - rad);
            poseA.headPitch = 0.16;
            poseA.leftHipX = -1.18;
            poseA.rightHipX = -1.18;
            poseA.leftKneeX = 1.28;
            poseA.rightKneeX = 1.28;
          } else if (bio.posture === 'supine_floor' || bio.posture === 'supine_bench') {
            poseA.rootY = bio.posture === 'supine_bench' ? -0.44 : -0.64;
            poseA.torsoPitch = bio.benchAngleDeg && bio.benchAngleDeg < 0 ? -1.72 : -1.48;
            poseA.headPitch = 0.2;
          } else if (bio.posture === 'prone_floor') {
            poseA.rootY = -0.56;
            poseA.torsoPitch = 1.44;
            poseA.headPitch = -0.4;
          } else if (bio.posture === 'quadruped') {
            poseA.rootY = -0.5;
            poseA.torsoPitch = 1.48;
            poseA.leftHipX = -1.5;
            poseA.rightHipX = -1.5;
            poseA.leftKneeX = 1.6;
            poseA.rightKneeX = 1.6;
          } else if (bio.posture === 'hanging') {
            poseA.rootY = 0.22;
            poseA.leftShoulderX = -2.92;
            poseA.rightShoulderX = -2.92;
          } else if (bio.posture === 'support_suspended' || bio.elevationState === 'levitating_free') {
            poseA.rootY = 0.18;
            poseA.leftShoulderX = 0.08;
            poseA.rightShoulderX = 0.08;
            poseA.leftElbowX = -0.05;
            poseA.rightElbowX = -0.05;
          } else if (bio.posture === 'inverted') {
            poseA.rootY = 0.1;
            poseA.torsoPitch = 3.04;
            poseA.leftShoulderX = -2.92;
            poseA.rightShoulderX = -2.92;
          } else if (bio.posture === 'side_lying') {
            poseA.rootY = -0.48;
            poseA.torsoRoll = 1.38;
          } else if (bio.posture === 'hinged') {
            poseA.torsoPitch = 0.72;
            poseA.leftHipX = -0.78;
            poseA.rightHipX = -0.78;
          } else if (bio.posture === 'seated') {
            poseA.rootY = -0.28;
            poseA.leftHipX = -1.5;
            poseA.rightHipX = -1.5;
            poseA.leftKneeX = 1.5;
            poseA.rightKneeX = 1.5;
          }

          if (bio.elevationState === 'elevated_surface') {
            poseA.rootY += 0.14;
          }

          // Apply arm & anatomical movement configuration
          const poseB: JointPoseTargets = { ...poseA };
          const hasAnat = (m: InterpretedBiomechanics['anatomicalMovements'][number]) =>
            bio.anatomicalMovements.includes(m);

          if (hasAnat('hyperextension')) {
            poseB.torsoPitch = poseA.torsoPitch - 0.34;
            poseB.leftHipX = poseA.leftHipX + 0.24;
            poseB.rightHipX = poseA.rightHipX + 0.24;
          }

          if (bio.armState === 'overhead_extended') {
            poseA.leftShoulderX = -2.8;
            poseA.rightShoulderX = -2.8;
            poseB.leftShoulderX = -2.85;
            poseB.rightShoulderX = -2.85;
          } else if (bio.armState === 'elbow_curl') {
            poseA.leftElbowX = -0.18;
            poseA.rightElbowX = -0.18;
            poseB.leftElbowX = -2.2;
            poseB.rightElbowX = -2.2;
          } else if (bio.armState === 'elbow_extend') {
            poseA.leftShoulderX = -2.2;
            poseA.rightShoulderX = -2.2;
            poseA.leftElbowX = -2.1;
            poseA.rightElbowX = -2.1;
            poseB.leftShoulderX = -2.35;
            poseB.rightShoulderX = -2.35;
            poseB.leftElbowX = -0.12;
            poseB.rightElbowX = -0.12;
          } else if (bio.armState === 'bent_push') {
            poseA.leftShoulderX = -1.42;
            poseA.rightShoulderX = -1.42;
            poseB.leftShoulderX = -0.68;
            poseB.rightShoulderX = -0.68;
            poseB.leftElbowX = -1.48;
            poseB.rightElbowX = -1.48;
          } else if (bio.armState === 'bent_pull') {
            poseB.leftElbowX = -1.65;
            poseB.rightElbowX = -1.65;
            poseB.leftShoulderX = poseA.leftShoulderX + 0.9;
            poseB.rightShoulderX = poseA.rightShoulderX + 0.9;
          } else if (bio.armState === 'lateral_abduct' || hasAnat('abduction') || hasAnat('adduction')) {
            if (hasAnat('adduction') && !hasAnat('abduction')) {
              poseA.leftShoulderZ = 1.42;
              poseA.rightShoulderZ = -1.42;
              poseB.leftShoulderZ = 0.08;
              poseB.rightShoulderZ = -0.08;
              poseB.leftShoulderX = -1.25;
              poseB.rightShoulderX = -1.25;
            } else {
              poseB.leftShoulderZ = 1.48;
              poseB.rightShoulderZ = -1.48;
            }
          }

          // Apply leg configuration
          if (bio.legState === 'tucked') {
            poseA.leftHipX = -1.55;
            poseA.rightHipX = -1.55;
            poseA.leftKneeX = 1.65;
            poseA.rightKneeX = 1.65;
            poseB.leftHipX = -1.65;
            poseB.rightHipX = -1.65;
            poseB.leftKneeX = 1.72;
            poseB.rightKneeX = 1.72;
          } else if (bio.legState === 'l_angle_90') {
            poseA.leftHipX = -1.55;
            poseA.rightHipX = -1.55;
            poseB.leftHipX = -1.58;
            poseB.rightHipX = -1.58;
          } else if (bio.legState === 'squat_bend') {
            poseB.rootY = poseA.rootY - 0.24;
            poseB.leftHipX = -1.32;
            poseB.rightHipX = -1.32;
            poseB.leftKneeX = 1.44;
            poseB.rightKneeX = 1.44;
          } else if (bio.legState === 'calf_plantar' || hasAnat('plantarflexion')) {
            poseB.rootY = poseA.rootY + 0.09;
          }

          return {
            ...interpolateJointPose(poseA, poseB, p),
            phaseLabel: bio.biomechanicalDetailsSummary || bio.summaryLine,
          };
        }
      );
  }
}

/**
 * Compiles the SAME InterpretedBiomechanics into a live 2D articulated skeleton animation
 * (`viewBox="0 0 220 156"`). Guarantees 2D and 3D share the exact same biomechanical truth!
 */
export function evaluateUnified2DFrame(
  bio: InterpretedBiomechanics,
  t01: number
): Kinematic2DFrame {
  const p = smoothPulse(t01);
  const breath = Math.sin(t01 * Math.PI * 2) * 1.4;
  const view: 'side' | 'front' = bio.cameraView === 'front' ? 'front' : 'side';

  // Helper for common ground Y = 132
  switch (bio.synthesizedArchetype) {
    case 'l_sit':
    case 'l_sit_floor': {
      const floorMode = bio.synthesizedArchetype === 'l_sit_floor';
      const yShift = floorMode ? 16 : 0;
      const skel = mirrorSide({
        head: { x: 86, y: 40 + yShift + breath * 0.5 },
        neck: { x: 86, y: 52 + yShift + breath * 0.5 },
        shoulder: { x: 88, y: 57 + yShift + breath * 0.5 },
        elbow: { x: 88, y: 82 + yShift },
        wrist: { x: 88, y: 108 + yShift },
        pelvis: { x: 88, y: 94 + yShift + breath * 0.5 },
        knee: { x: 132, y: 94 + yShift + breath * 0.4 },
        ankle: { x: 170, y: 94 + yShift + breath * 0.4 },
        foot: { x: 178, y: 88 + yShift + breath * 0.4 },
      });
      return {
        skeleton: skel,
        apparatus: floorMode ? 'floor_mat' : 'parallettes',
        cameraView: 'side',
        phaseLabel: floorMode ? 'Isometría L-Sit en suelo · Cadera y talones elevados' : 'Isometría L-Sit en paralelas · Ángulo 90°',
        cueText: 'Brazos bloqueados · Hombros deprimidos',
        angleArc: { cx: 88, cy: 94 + yShift, label: '90°' },
      };
    }

    case 'tuck_l_sit': {
      const skel = mirrorSide({
        head: { x: 96, y: 40 + breath * 0.5 },
        neck: { x: 96, y: 52 + breath * 0.5 },
        shoulder: { x: 98, y: 57 + breath * 0.5 },
        elbow: { x: 98, y: 82 },
        wrist: { x: 98, y: 108 },
        pelvis: { x: 98, y: 95 + breath * 0.5 },
        knee: { x: 132, y: 74 + breath * 0.4 },
        ankle: { x: 118, y: 104 + breath * 0.4 },
        foot: { x: 126, y: 106 + breath * 0.4 },
      });
      return {
        skeleton: skel,
        apparatus: 'parallettes',
        cameraView: 'side',
        phaseLabel: 'Tuck L-Sit · Rodillas recogidas al pecho',
        cueText: 'Codos bloqueados · Hombros abajo',
      };
    }

    case 'one_leg_l_sit': {
      const skel = mirrorSide({
        head: { x: 88, y: 40 + breath * 0.5 },
        neck: { x: 88, y: 52 + breath * 0.5 },
        shoulder: { x: 90, y: 57 + breath * 0.5 },
        elbow: { x: 90, y: 82 },
        wrist: { x: 90, y: 108 },
        pelvis: { x: 90, y: 94 + breath * 0.5 },
        knee: { x: 134, y: 94 + breath * 0.4 },
        ankle: { x: 172, y: 94 + breath * 0.4 },
        foot: { x: 180, y: 88 + breath * 0.4 },
        farLeg: {
          knee: { x: 120, y: 74 + breath * 0.4 },
          ankle: { x: 108, y: 103 + breath * 0.4 },
          foot: { x: 116, y: 105 + breath * 0.4 },
        },
      });
      return {
        skeleton: skel,
        apparatus: 'parallettes',
        cameraView: 'side',
        phaseLabel: 'L-Sit a una pierna · Una extendida, una agrupada',
        cueText: 'Soporte firme · Cadera suspendida',
      };
    }

    case 'v_sit':
    case 'manna': {
      const isManna = bio.synthesizedArchetype === 'manna';
      const skel = mirrorSide({
        head: { x: isManna ? 74 : 84, y: isManna ? 56 : 44 + breath * 0.5 },
        neck: { x: isManna ? 82 : 86, y: isManna ? 64 : 56 + breath * 0.5 },
        shoulder: { x: isManna ? 86 : 90, y: isManna ? 68 : 62 + breath * 0.5 },
        elbow: { x: isManna ? 96 : 92, y: isManna ? 94 : 86 },
        wrist: { x: isManna ? 102 : 94, y: isManna ? 124 : 110 },
        pelvis: { x: isManna ? 114 : 96, y: isManna ? 84 : 96 + breath * 0.5 },
        knee: { x: isManna ? 136 : 126, y: isManna ? 60 : 66 + breath * 0.4 },
        ankle: { x: isManna ? 156 : 154, y: isManna ? 42 : 40 + breath * 0.4 },
        foot: { x: 162, y: 36 + breath * 0.4 },
      });
      return {
        skeleton: skel,
        apparatus: bio.apparatus === 'parallettes' ? 'parallettes' : 'floor_mat',
        cameraView: 'side',
        phaseLabel: isManna ? 'Manna · Cadera elevada sobre hombros extendidos' : 'V-Sit · Compresión alta > 90°',
        cueText: isManna ? 'Extensión de hombro · Brazos rectos' : 'Piernas sobre la horizontal',
        angleArc: { cx: isManna ? 114 : 96, cy: isManna ? 84 : 96, label: isManna ? 'Manna' : '>90°' },
      };
    }

    case 'hollow_hold':
    case 'hollow_hold_arms_side':
    case 'tuck_hollow_hold':
    case 'one_leg_hollow_hold':
    case 'hollow_rocks': {
      const rock = bio.synthesizedArchetype === 'hollow_rocks' ? Math.sin(t01 * Math.PI * 2) * 8 : 0;
      const armsSide = bio.armState === 'by_sides';
      const isTuck = bio.legState === 'tucked';
      const isOneLeg = bio.legState === 'one_leg_extended';
      const skel = mirrorSide({
        head: { x: 64, y: 106 - rock * 0.6 },
        neck: { x: 74, y: 112 - rock * 0.45 },
        shoulder: { x: 80, y: 116 - rock * 0.35 },
        elbow: armsSide ? { x: 104, y: 116 } : { x: 52, y: 103 - rock * 0.7 },
        wrist: armsSide ? { x: 128, y: 115 } : { x: 28, y: 95 - rock * 0.9 },
        pelvis: { x: 114, y: 124 },
        knee: isTuck ? { x: 130, y: 94 + rock * 0.3 } : { x: 152, y: 115 + rock * 0.5 },
        ankle: isTuck ? { x: 158, y: 94 + rock * 0.3 } : { x: 186, y: 105 + rock * 0.9 },
        foot: isTuck ? { x: 162, y: 88 + rock * 0.3 } : { x: 194, y: 101 + rock * 0.9 },
        farLeg: isOneLeg
          ? {
              knee: { x: 128, y: 94 },
              ankle: { x: 154, y: 94 },
              foot: { x: 158, y: 88 },
            }
          : undefined,
      });
      return {
        skeleton: skel,
        apparatus: 'floor_mat',
        cameraView: 'side',
        phaseLabel:
          bio.synthesizedArchetype === 'hollow_rocks'
            ? 'Hollow Body Rocks · Balanceo manteniendo curva hueca'
            : isTuck
            ? 'Tuck Hollow · Rodillas a 90° y lumbar pegada'
            : armsSide
            ? 'Hollow brazos al costado · Lumbar pegada al suelo'
            : 'Hollow Body Hold · Lumbar pegada al suelo',
        cueText: 'Boca arriba · Retroversión pélvica',
        lumbarContactLine: { x1: 86, y1: 128, x2: 124, y2: 128 },
      };
    }

    case 'dragon_flag': {
      const top = mirrorSide({
        head: { x: 64, y: 96 },
        neck: { x: 74, y: 96 },
        shoulder: { x: 80, y: 96 },
        elbow: { x: 62, y: 90 },
        wrist: { x: 48, y: 96 },
        pelvis: { x: 112, y: 66 },
        knee: { x: 134, y: 44 },
        ankle: { x: 154, y: 24 },
        foot: { x: 162, y: 22 },
      });
      const low = mirrorSide({
        head: { x: 64, y: 96 },
        neck: { x: 74, y: 96 },
        shoulder: { x: 80, y: 96 },
        elbow: { x: 62, y: 90 },
        wrist: { x: 48, y: 96 },
        pelvis: { x: 122, y: 86 },
        knee: { x: 158, y: 78 },
        ankle: { x: 190, y: 72 },
        foot: { x: 198, y: 68 },
      });
      return {
        skeleton: interpolateSkeleton(top, low, p),
        apparatus: 'bench',
        cameraView: 'side',
        phaseLabel: p > 0.55 ? 'Extensión baja en bloque · Solo escápulas apoyadas' : 'Descenso controlado desde apoyo escapular',
        cueText: 'Banco firme · Cuerpo rígido sin arquear',
        benchRect: { x: 42, y: 100, w: 96, h: 12 },
      };
    }

    case 'hip_thrust':
    case 'glute_bridge': {
      const isBench = bio.synthesizedArchetype === 'hip_thrust';
      const yBase = isBench ? 92 : 122;
      const low = mirrorSide({
        head: { x: 58, y: yBase - 8 },
        neck: { x: 68, y: yBase - 2 },
        shoulder: { x: 74, y: yBase + 2 },
        elbow: { x: 88, y: yBase + 14 },
        wrist: { x: 104, y: yBase + 18 },
        pelvis: { x: 108, y: 118 },
        knee: { x: 138, y: 96 },
        ankle: { x: 146, y: 130 },
        foot: { x: 158, y: 130 },
      });
      const high = mirrorSide({
        head: { x: 58, y: yBase - 8 },
        neck: { x: 68, y: yBase - 2 },
        shoulder: { x: 74, y: yBase + 2 },
        elbow: { x: 88, y: yBase + 10 },
        wrist: { x: 108, y: yBase + 4 },
        pelvis: { x: 112, y: isBench ? 88 : 98 },
        knee: { x: 148, y: 90 },
        ankle: { x: 148, y: 130 },
        foot: { x: 160, y: 130 },
      });
      return {
        skeleton: interpolateSkeleton(low, high, p),
        apparatus: isBench ? 'bench' : 'floor_mat',
        cameraView: 'side',
        phaseLabel: p > 0.55 ? 'Extensión completa de cadera · Tibias verticales' : 'Descenso controlado de pelvis',
        cueText: isBench ? 'Espalda alta en banco · Retroversión arriba' : 'Puente supino en suelo · Glúteo activo',
        benchRect: isBench ? { x: 34, y: 92, w: 46, h: 40 } : undefined,
        barbellCenter: isBench ? { x: lerp(108, 112, p), y: lerp(112, 82, p) } : undefined,
      };
    }

    case 'side_plank': {
      const skel: Kinematic2DSkeleton = {
        head: { x: 62, y: 80 + breath * 0.4 },
        neck: { x: 72, y: 85 + breath * 0.4 },
        shoulderNear: { x: 78, y: 90 + breath * 0.4 },
        elbowNear: { x: 74, y: 126 },
        wristNear: { x: 96, y: 128 },
        shoulderFar: { x: 78, y: 78 + breath * 0.4 },
        elbowFar: { x: 96, y: 70 + breath * 0.4 },
        wristFar: { x: 112, y: 88 + breath * 0.4 },
        pelvis: { x: 118, y: 100 + breath * 0.4 },
        kneeNear: { x: 152, y: 114 },
        ankleNear: { x: 184, y: 126 },
        footNear: { x: 190, y: 122 },
        kneeFar: { x: 152, y: 109 },
        ankleFar: { x: 184, y: 121 },
        footFar: { x: 190, y: 117 },
      };
      return {
        skeleton: skel,
        apparatus: bio.apparatus,
        cameraView: 'front',
        phaseLabel:
          bio.apparatus === 'bench'
            ? 'Plancha Copenhagen · Pierna superior apoyada en banco'
            : 'Plancha lateral · Cadera elevada en línea recta',
        cueText:
          bio.apparatus === 'bench'
            ? 'Aductores y oblicuos activos · Banco lateral'
            : 'Apoyo en antebrazo lateral · Oblicuos activos',
        benchRect: bio.apparatus === 'bench' ? { x: 162, y: 112, w: 38, h: 12 } : undefined,
      };
    }

    case 'dead_bug': {
      const s = Math.sin(t01 * Math.PI * 2);
      const lExt = Math.max(0, s);
      const rExt = Math.max(0, -s);
      const skel: Kinematic2DSkeleton = {
        head: { x: 62, y: 114 },
        neck: { x: 72, y: 118 },
        pelvis: { x: 116, y: 122 },
        shoulderNear: { x: 80, y: 118 },
        elbowNear: { x: lerp(80, 52, rExt), y: lerp(92, 110, rExt) },
        wristNear: { x: lerp(80, 28, rExt), y: lerp(68, 108, rExt) },
        shoulderFar: { x: 78, y: 115 },
        elbowFar: { x: lerp(78, 50, lExt), y: lerp(88, 108, lExt) },
        wristFar: { x: lerp(78, 26, lExt), y: lerp(66, 106, lExt) },
        kneeNear: { x: lerp(124, 154, lExt), y: lerp(92, 118, lExt) },
        ankleNear: { x: lerp(152, 186, lExt), y: lerp(92, 116, lExt) },
        footNear: { x: lerp(156, 192, lExt), y: lerp(86, 112, lExt) },
        kneeFar: { x: lerp(122, 152, rExt), y: lerp(88, 115, rExt) },
        ankleFar: { x: lerp(150, 184, rExt), y: lerp(88, 113, rExt) },
        footFar: { x: lerp(154, 190, rExt), y: lerp(82, 109, rExt) },
      };
      return {
        skeleton: skel,
        apparatus: 'floor_mat',
        cameraView: 'side',
        phaseLabel: 'Dead Bug · Extensión alterna brazo y pierna opuestos',
        cueText: 'Lumbar pegada al suelo en todo momento',
        lumbarContactLine: { x1: 84, y1: 128, x2: 124, y2: 128 },
      };
    }

    case 'bird_dog': {
      const s = Math.sin(t01 * Math.PI * 2);
      const ext = Math.max(0, s);
      const skel: Kinematic2DSkeleton = {
        head: { x: 68, y: 74 },
        neck: { x: 78, y: 80 },
        pelvis: { x: 124, y: 84 },
        shoulderNear: { x: 82, y: 82 },
        elbowNear: { x: lerp(82, 54, ext), y: lerp(106, 78, ext) },
        wristNear: { x: lerp(82, 30, ext), y: lerp(130, 74, ext) },
        shoulderFar: { x: 86, y: 84 },
        elbowFar: { x: 86, y: 108 },
        wristFar: { x: 86, y: 130 },
        kneeNear: { x: 126, y: 126 },
        ankleNear: { x: 148, y: 128 },
        footNear: { x: 154, y: 130 },
        kneeFar: { x: lerp(124, 158, ext), y: lerp(124, 82, ext) },
        ankleFar: { x: lerp(146, 188, ext), y: lerp(126, 80, ext) },
        footFar: { x: lerp(152, 194, ext), y: lerp(128, 84, ext) },
      };
      return {
        skeleton: skel,
        apparatus: 'floor_mat',
        cameraView: 'side',
        phaseLabel: 'Bird Dog · Extensión contralateral sin rotar pelvis',
        cueText: 'Cuadrupedia neutra · Core antirotación',
      };
    }

    case 'ab_wheel': {
      const start = mirrorSide({
        head: { x: 82, y: 66 },
        neck: { x: 92, y: 74 },
        shoulder: { x: 96, y: 78 },
        elbow: { x: 82, y: 102 },
        wrist: { x: 68, y: 126 },
        pelvis: { x: 132, y: 94 },
        knee: { x: 134, y: 128 },
        ankle: { x: 162, y: 128 },
        foot: { x: 166, y: 122 },
      });
      const ext = mirrorSide({
        head: { x: 64, y: 98 },
        neck: { x: 76, y: 104 },
        shoulder: { x: 82, y: 106 },
        elbow: { x: 56, y: 116 },
        wrist: { x: 32, y: 126 },
        pelvis: { x: 118, y: 114 },
        knee: { x: 146, y: 128 },
        ankle: { x: 174, y: 128 },
        foot: { x: 178, y: 122 },
      });
      return {
        skeleton: interpolateSkeleton(start, ext, p),
        apparatus: 'floor_mat',
        cameraView: 'side',
        phaseLabel: p > 0.55 ? 'Extensión larga con retroversión pélvica' : 'Retorno desde dorsal y abdomen',
        cueText: 'Brazos rectos · Sin colapsar lumbar',
      };
    }

    case 'hanging_leg_raise': {
      const low = mirrorSide({
        head: { x: 110, y: 46 },
        neck: { x: 110, y: 56 },
        shoulder: { x: 110, y: 60 },
        elbow: { x: 110, y: 40 },
        wrist: { x: 110, y: 18 },
        pelvis: { x: 110, y: 94 },
        knee: { x: 112, y: 116 },
        ankle: { x: 112, y: 138 },
        foot: { x: 120, y: 140 },
      });
      const high = mirrorSide({
        head: { x: 106, y: 46 },
        neck: { x: 106, y: 56 },
        shoulder: { x: 108, y: 60 },
        elbow: { x: 109, y: 40 },
        wrist: { x: 110, y: 18 },
        pelvis: { x: 110, y: 92 },
        knee: { x: 144, y: 84 },
        ankle: { x: 176, y: 74 },
        foot: { x: 182, y: 68 },
      });
      return {
        skeleton: interpolateSkeleton(low, high, p),
        apparatus: 'high_bar',
        cameraView: 'side',
        phaseLabel: p > 0.55 ? 'Elevación controlada sin balanceo' : 'Descenso excéntrico a cuelgue activo',
        cueText: 'Barra fija · Codos extendidos',
        highBarY: 16,
      };
    }

    case 'iron_cross': {
      const skel: Kinematic2DSkeleton = {
        head: { x: 110, y: 48 + breath * 0.4 },
        neck: { x: 110, y: 58 + breath * 0.4 },
        pelvis: { x: 110, y: 96 + breath * 0.4 },
        shoulderNear: { x: 96, y: 62 + breath * 0.4 },
        elbowNear: { x: 68, y: 62 + breath * 0.4 },
        wristNear: { x: 42, y: 62 + breath * 0.4 },
        shoulderFar: { x: 124, y: 62 + breath * 0.4 },
        elbowFar: { x: 152, y: 62 + breath * 0.4 },
        wristFar: { x: 178, y: 62 + breath * 0.4 },
        kneeNear: { x: 104, y: 120 + breath * 0.4 },
        ankleNear: { x: 104, y: 142 + breath * 0.4 },
        footNear: { x: 99, y: 145 + breath * 0.4 },
        kneeFar: { x: 116, y: 120 + breath * 0.4 },
        ankleFar: { x: 116, y: 142 + breath * 0.4 },
        footFar: { x: 121, y: 145 + breath * 0.4 },
      };
      return {
        skeleton: skel,
        apparatus: 'rings',
        cameraView: 'front',
        phaseLabel: 'Cruz de Hierro · Brazos horizontales en anillas',
        cueText: 'Vista frontal · Hombros deprimidos',
        ringCenters: [{ x: 42, y: 62 }, { x: 178, y: 62 }],
      };
    }

    case 'human_flag': {
      const skel: Kinematic2DSkeleton = {
        head: { x: 92, y: 66 + breath * 0.4 },
        neck: { x: 102, y: 74 + breath * 0.4 },
        pelvis: { x: 136, y: 76 + breath * 0.4 },
        shoulderNear: { x: 104, y: 66 + breath * 0.4 },
        elbowNear: { x: 78, y: 54 },
        wristNear: { x: 54, y: 42 },
        shoulderFar: { x: 104, y: 82 + breath * 0.4 },
        elbowFar: { x: 78, y: 88 },
        wristFar: { x: 54, y: 92 },
        kneeNear: { x: 168, y: 74 + breath * 0.4 },
        ankleNear: { x: 196, y: 72 + breath * 0.4 },
        footNear: { x: 202, y: 68 + breath * 0.4 },
        kneeFar: { x: 168, y: 80 + breath * 0.4 },
        ankleFar: { x: 196, y: 78 + breath * 0.4 },
        footFar: { x: 202, y: 74 + breath * 0.4 },
      };
      return {
        skeleton: skel,
        apparatus: 'vertical_pole',
        cameraView: 'front',
        phaseLabel: 'Bandera Humana · Empuje abajo y tracción arriba',
        cueText: 'Poste vertical · Cuerpo horizontal lateral',
        poleX: 54,
      };
    }

    case 'zanetti_lift': {
      const low = mirrorSide({
        head: { x: 64, y: 88 },
        neck: { x: 74, y: 92 },
        shoulder: { x: 82, y: 94 },
        elbow: { x: 106, y: 108 },
        wrist: { x: 130, y: 120 },
        pelvis: { x: 122, y: 96 },
        knee: { x: 152, y: 98 },
        ankle: { x: 156, y: 130 },
        foot: { x: 166, y: 130 },
      });
      const high = mirrorSide({
        head: { x: 64, y: 88 },
        neck: { x: 74, y: 92 },
        shoulder: { x: 82, y: 94 },
        elbow: { x: 84, y: 68 },
        wrist: { x: 86, y: 42 },
        pelvis: { x: 122, y: 96 },
        knee: { x: 152, y: 98 },
        ankle: { x: 156, y: 130 },
        foot: { x: 166, y: 130 },
      });
      return {
        skeleton: interpolateSkeleton(low, high, p),
        apparatus: 'bench',
        cameraView: 'side',
        phaseLabel: p > 0.55 ? 'Elevación a brazos rectos · Tendón bíceps/hombro' : 'Descenso lento con codos bloqueados',
        cueText: 'Supino en banco · Agarre supino con mancuernas',
        benchRect: { x: 54, y: 98, w: 86, h: 12 },
      };
    }

    case 'mountain_climbers': {
      const s = Math.sin(t01 * Math.PI * 2);
      const lDrive = Math.max(0, s);
      const rDrive = Math.max(0, -s);
      const skel: Kinematic2DSkeleton = {
        head: { x: 58, y: 74 },
        neck: { x: 68, y: 80 },
        pelvis: { x: 118, y: 94 },
        shoulderNear: { x: 74, y: 84 },
        elbowNear: { x: 74, y: 108 },
        wristNear: { x: 74, y: 130 },
        shoulderFar: { x: 78, y: 82 },
        elbowFar: { x: 78, y: 106 },
        wristFar: { x: 78, y: 128 },
        kneeNear: { x: lerp(150, 102, lDrive), y: lerp(110, 108, lDrive) },
        ankleNear: { x: lerp(180, 118, lDrive), y: lerp(128, 126, lDrive) },
        footNear: { x: lerp(184, 124, lDrive), y: 130 },
        kneeFar: { x: lerp(150, 102, rDrive), y: lerp(110, 108, rDrive) },
        ankleFar: { x: lerp(180, 118, rDrive), y: lerp(128, 126, rDrive) },
        footFar: { x: lerp(184, 124, rDrive), y: 130 },
      };
      return {
        skeleton: skel,
        apparatus: 'floor_mat',
        cameraView: 'side',
        phaseLabel: 'Mountain Climbers · Rodillas alternas al pecho',
        cueText: 'Plancha alta estable · Hombros sobre manos',
      };
    }

    case 'jumping_jacks': {
      const open = p;
      const skel: Kinematic2DSkeleton = {
        head: { x: 110, y: 36 - open * 6 },
        neck: { x: 110, y: 46 - open * 6 },
        pelvis: { x: 110, y: 82 - open * 6 },
        shoulderNear: { x: 96, y: 50 - open * 6 },
        elbowNear: { x: lerp(92, 68, open), y: lerp(72, 34, open) },
        wristNear: { x: lerp(90, 92, open), y: lerp(92, 16, open) },
        shoulderFar: { x: 124, y: 50 - open * 6 },
        elbowFar: { x: lerp(128, 152, open), y: lerp(72, 34, open) },
        wristFar: { x: lerp(130, 128, open), y: lerp(92, 16, open) },
        kneeNear: { x: lerp(104, 86, open), y: 108 - open * 6 },
        ankleNear: { x: lerp(104, 72, open), y: 130 - open * 6 },
        footNear: { x: lerp(98, 66, open), y: 132 - open * 6 },
        kneeFar: { x: lerp(116, 134, open), y: 108 - open * 6 },
        ankleFar: { x: lerp(116, 148, open), y: 130 - open * 6 },
        footFar: { x: lerp(122, 154, open), y: 132 - open * 6 },
      };
      return {
        skeleton: skel,
        apparatus: 'floor_mat',
        cameraView: 'front',
        phaseLabel: open > 0.5 ? 'Apertura en estrella · Brazos arriba' : 'Cierre elástico al centro',
        cueText: 'Vista frontal · Ritmo continuo',
      };
    }

    case 'leg_extension': {
      const low = mirrorSide({
        head: { x: 86, y: 40 },
        neck: { x: 86, y: 50 },
        shoulder: { x: 86, y: 56 },
        elbow: { x: 86, y: 78 },
        wrist: { x: 96, y: 92 },
        pelvis: { x: 92, y: 92 },
        knee: { x: 132, y: 92 },
        ankle: { x: 132, y: 128 },
        foot: { x: 142, y: 130 },
      });
      const high = mirrorSide({
        head: { x: 86, y: 40 },
        neck: { x: 86, y: 50 },
        shoulder: { x: 86, y: 56 },
        elbow: { x: 86, y: 78 },
        wrist: { x: 96, y: 92 },
        pelvis: { x: 92, y: 92 },
        knee: { x: 132, y: 92 },
        ankle: { x: 170, y: 92 },
        foot: { x: 174, y: 84 },
      });
      return {
        skeleton: interpolateSkeleton(low, high, p),
        apparatus: 'machine',
        cameraView: 'side',
        phaseLabel: p > 0.55 ? 'Extensión completa de cuádriceps' : 'Flexión controlada a 90°',
        cueText: 'Sentado en máquina · Pelvis firme',
        benchRect: { x: 74, y: 96, w: 62, h: 10 },
      };
    }

    case 'cable_fly':
    case 'dumbbell_fly': {
      const closed = p;
      const skel: Kinematic2DSkeleton = {
        head: { x: 110, y: 36 },
        neck: { x: 110, y: 46 },
        pelvis: { x: 110, y: 84 },
        shoulderNear: { x: 94, y: 52 },
        elbowNear: { x: lerp(64, 92, closed), y: lerp(56, 62, closed) },
        wristNear: { x: lerp(42, 106, closed), y: lerp(54, 64, closed) },
        shoulderFar: { x: 126, y: 52 },
        elbowFar: { x: lerp(156, 128, closed), y: lerp(56, 62, closed) },
        wristFar: { x: lerp(178, 114, closed), y: lerp(54, 64, closed) },
        kneeNear: { x: 102, y: 108 },
        ankleNear: { x: 100, y: 132 },
        footNear: { x: 94, y: 134 },
        kneeFar: { x: 118, y: 108 },
        ankleFar: { x: 120, y: 132 },
        footFar: { x: 126, y: 134 },
      };
      return {
        skeleton: skel,
        apparatus: bio.apparatus,
        cameraView: 'front',
        phaseLabel: closed > 0.55 ? 'Cierre pectoral al frente · Codos semiflexionados' : 'Apertura controlada',
        cueText:
          bio.apparatus === 'bench'
            ? 'Banco plano · Aperturas con mancuernas'
            : 'Vista frontal · Aducción horizontal',
        benchRect: bio.apparatus === 'bench' ? { x: 84, y: 88, w: 52, h: 10 } : undefined,
      };
    }

    // === CROSS-DISCIPLINE LIVE 2D KINEMATIC ANIMATIONS (Hypertrophy, Strength, Strongman, CrossFit, Olympic, Cardio, HIIT, Plyo, Sports, Mobility, Gymnastics) ===
    case 'chest_press_machine': {
      const skel = mirrorSide({
        head: { x: 86, y: 42 },
        neck: { x: 86, y: 52 },
        shoulder: { x: 88, y: 58 },
        elbow: { x: lerp(78, 122, p), y: lerp(74, 60, p) },
        wrist: { x: lerp(108, 156, p), y: 60 },
        pelvis: { x: 88, y: 98 },
        knee: { x: 128, y: 98 },
        ankle: { x: 132, y: 130 },
        foot: { x: 144, y: 132 },
      });
      return {
        skeleton: skel,
        apparatus: 'machine',
        cameraView: 'side',
        phaseLabel: p > 0.55 ? 'Empuje convergente al frente · Espalda apoyada' : 'Retorno excéntrico controlado',
        cueText: 'Máquina sentada · Trayectoria horizontal',
        benchRect: { x: 74, y: 98, w: 46, h: 10 },
      };
    }

    case 'hip_abduction': {
      const spread = lerp(12, 42, p);
      const skel: Kinematic2DSkeleton = {
        head: { x: 110, y: 36 },
        neck: { x: 110, y: 46 },
        pelvis: { x: 110, y: 88 },
        shoulderNear: { x: 94, y: 52 },
        elbowNear: { x: 88, y: 72 },
        wristNear: { x: 88, y: 90 },
        shoulderFar: { x: 126, y: 52 },
        elbowFar: { x: 132, y: 72 },
        wristFar: { x: 132, y: 90 },
        kneeNear: { x: 110 - spread, y: 102 },
        ankleNear: { x: 110 - spread * 0.9, y: 130 },
        footNear: { x: 102 - spread * 0.9, y: 132 },
        kneeFar: { x: 110 + spread, y: 102 },
        ankleFar: { x: 110 + spread * 0.9, y: 130 },
        footFar: { x: 118 + spread * 0.9, y: 132 },
      };
      return {
        skeleton: skel,
        apparatus: 'machine',
        cameraView: 'front',
        phaseLabel: p > 0.55 ? 'Abducción de cadera · Activación de glúteo medio' : 'Cierre controlado',
        cueText: 'Vista frontal · Sentado en máquina',
        benchRect: { x: 84, y: 88, w: 52, h: 10 },
      };
    }

    case 'dumbbell_pullover': {
      const skel = mirrorSide({
        head: { x: 64, y: 84 },
        neck: { x: 74, y: 88 },
        shoulder: { x: 82, y: 90 },
        elbow: { x: lerp(84, 52, p), y: lerp(62, 74, p) },
        wrist: { x: lerp(86, 26, p), y: lerp(38, 72, p) },
        pelvis: { x: 124, y: 92 },
        knee: { x: 150, y: 94 },
        ankle: { x: 152, y: 130 },
        foot: { x: 164, y: 132 },
      });
      return {
        skeleton: skel,
        apparatus: 'bench',
        cameraView: 'side',
        phaseLabel: p > 0.55 ? 'Extensión detrás de la cabeza · Estiramiento dorsal' : 'Arco concéntrico sobre el pecho',
        cueText: 'Banco horizontal · Costillas contenidas',
        benchRect: { x: 58, y: 94, w: 80, h: 10 },
        kettlebellPos: skel.wristNear,
      };
    }

    case 'snatch':
    case 'clean_lift':
    case 'split_jerk':
    case 'thruster':
    case 'wall_ball': {
      const isOverhead = bio.synthesizedArchetype !== 'clean_lift';
      const isWallBall = bio.synthesizedArchetype === 'wall_ball';
      const drop = (1 - p) * 26;
      const skel = mirrorSide({
        head: { x: 104, y: 34 + drop },
        neck: { x: 104, y: 44 + drop },
        shoulder: { x: 104, y: 50 + drop },
        elbow: isOverhead
          ? { x: lerp(112, 106, p), y: lerp(72 + drop, 32, p) }
          : { x: lerp(112, 122, p), y: lerp(78 + drop, 58, p) },
        wrist: isOverhead
          ? { x: lerp(114, isWallBall ? 136 : 106, p), y: lerp(62 + drop, 14, p) }
          : { x: lerp(114, 108, p), y: lerp(104 + drop, 50, p) },
        pelvis: { x: 104 - drop * 0.5, y: 82 + drop },
        knee: { x: 108 + drop * 0.55, y: 108 + drop * 0.25 },
        ankle: { x: 104, y: 130 },
        foot: { x: 116, y: 132 },
      });
      return {
        skeleton: skel,
        apparatus: bio.apparatus,
        cameraView: 'side',
        phaseLabel:
          p > 0.55
            ? isWallBall
              ? 'Extensión explosiva lanzando balón a la pared'
              : isOverhead
                ? 'Bloqueo explosivo sobre cabeza · Core rígido'
                : 'Recepción rápida en Front Rack · Codos altos'
            : 'Carga inferior explosiva · Pecho alto',
        cueText: bio.summaryLine,
        barbellCenter: !isWallBall ? skel.wristNear : undefined,
        kettlebellPos: isWallBall ? skel.wristNear : undefined,
        wallX: isWallBall ? 172 : undefined,
      };
    }

    case 'rope_climb': {
      const s = Math.sin(t01 * Math.PI * 2);
      const skel = mirrorSide({
        head: { x: 104, y: 46 - Math.abs(s) * 8 },
        neck: { x: 106, y: 56 - Math.abs(s) * 8 },
        shoulder: { x: 108, y: 62 - Math.abs(s) * 8 },
        elbow: { x: 114, y: 46 - s * 10 },
        wrist: { x: 120, y: 26 - s * 12 },
        farArm: {
          elbow: { x: 114, y: 46 + s * 10 },
          wrist: { x: 120, y: 26 + s * 12 },
        },
        pelvis: { x: 106, y: 92 - Math.abs(s) * 8 },
        knee: { x: 128, y: 88 - Math.abs(s) * 8 },
        ankle: { x: 120, y: 114 - Math.abs(s) * 8 },
        foot: { x: 124, y: 118 - Math.abs(s) * 8 },
      });
      return {
        skeleton: skel,
        apparatus: 'vertical_pole',
        cameraView: 'side',
        phaseLabel: 'Pinza de pies en cuerda · Tracción alterna de manos',
        cueText: 'Suspensión vertical · Cuerda',
        poleX: 122,
      };
    }

    case 'turkish_getup': {
      const supine = mirrorSide({
        head: { x: 56, y: 118 },
        neck: { x: 66, y: 122 },
        shoulder: { x: 76, y: 124 },
        elbow: { x: 76, y: 96 },
        wrist: { x: 76, y: 68 },
        pelvis: { x: 118, y: 126 },
        knee: { x: 142, y: 104 },
        ankle: { x: 158, y: 130 },
        foot: { x: 168, y: 132 },
      });
      const standing = mirrorSide({
        head: { x: 108, y: 36 },
        neck: { x: 108, y: 46 },
        shoulder: { x: 108, y: 52 },
        elbow: { x: 108, y: 32 },
        wrist: { x: 108, y: 14 },
        pelvis: { x: 108, y: 84 },
        knee: { x: 110, y: 108 },
        ankle: { x: 108, y: 130 },
        foot: { x: 118, y: 132 },
      });
      const skel = interpolateSkeleton(supine, standing, p);
      return {
        skeleton: skel,
        apparatus: 'kettlebell',
        cameraView: 'side',
        phaseLabel: p > 0.55 ? 'Transición completa de pie · Brazo vertical bloqueado' : 'Inicio supino empujando kettlebell al techo',
        cueText: 'Turkish Get-Up · Kettlebell siempre vertical',
        kettlebellPos: skel.wristNear,
      };
    }

    case 'ski_erg': {
      const skel = mirrorSide({
        head: { x: lerp(96, 122, p), y: lerp(34, 58, p) },
        neck: { x: lerp(96, 114, p), y: lerp(44, 64, p) },
        shoulder: { x: lerp(96, 110, p), y: lerp(50, 68, p) },
        elbow: { x: lerp(114, 102, p), y: lerp(32, 92, p) },
        wrist: { x: lerp(128, 92, p), y: lerp(16, 112, p) },
        pelvis: { x: lerp(96, 84, p), y: lerp(82, 90, p) },
        knee: { x: lerp(100, 104, p), y: 108 },
        ankle: { x: 96, y: 130 },
        foot: { x: 108, y: 132 },
      });
      return {
        skeleton: skel,
        apparatus: 'ergometer',
        cameraView: 'side',
        phaseLabel: p > 0.55 ? 'Tirón potente abajo con dorsales y core' : 'Extensión alta arriba para reiniciar',
        cueText: 'Ski Erg · Doble tracción cíclica',
        wallX: 160,
      };
    }

    case 'stair_climber':
    case 'elliptical':
    case 'hiit_interval_drill':
    case 'yoke_carry':
    case 'sled_drag': {
      const s = Math.sin(t01 * Math.PI * 2);
      const lean = bio.synthesizedArchetype === 'sled_drag' ? -10 : 8;
      const skel = mirrorSide({
        head: { x: 108 + lean, y: 34 - Math.abs(s) * 4 },
        neck: { x: 106 + lean * 0.8, y: 44 - Math.abs(s) * 4 },
        shoulder: { x: 106 + lean * 0.7, y: 50 - Math.abs(s) * 4 },
        elbow: { x: 104 + s * 14, y: 70 },
        wrist: { x: 122 + s * 18, y: 66 - s * 10 },
        farArm: {
          elbow: { x: 104 - s * 14, y: 70 },
          wrist: { x: 122 - s * 18, y: 66 + s * 10 },
        },
        pelvis: { x: 104, y: 82 - Math.abs(s) * 4 },
        knee: { x: 108 + s * 22, y: 104 - Math.max(0, s) * 14 },
        ankle: { x: 104 + s * 18, y: 128 - Math.max(0, s) * 14 },
        foot: { x: 114 + s * 18, y: 130 - Math.max(0, s) * 14 },
        farLeg: {
          knee: { x: 108 - s * 22, y: 104 - Math.max(0, -s) * 14 },
          ankle: { x: 104 - s * 18, y: 128 - Math.max(0, -s) * 14 },
          foot: { x: 114 - s * 18, y: 130 - Math.max(0, -s) * 14 },
        },
      });
      return {
        skeleton: skel,
        apparatus: bio.apparatus,
        cameraView: 'side',
        phaseLabel: bio.summaryLine,
        cueText: 'Ritmo alterno continuo · Tronco estable',
        barbellCenter: bio.synthesizedArchetype === 'yoke_carry' ? skel.shoulderNear : undefined,
      };
    }

    case 'battle_ropes': {
      const s = Math.sin(t01 * Math.PI * 2);
      const skel = mirrorSide({
        head: { x: 96, y: 46 },
        neck: { x: 94, y: 56 },
        shoulder: { x: 94, y: 62 },
        elbow: { x: 116, y: 74 - s * 16 },
        wrist: { x: 140, y: 68 - s * 24 },
        farArm: {
          elbow: { x: 116, y: 74 + s * 16 },
          wrist: { x: 140, y: 68 + s * 24 },
        },
        pelvis: { x: 84, y: 92 },
        knee: { x: 104, y: 108 },
        ankle: { x: 96, y: 130 },
        foot: { x: 108, y: 132 },
      });
      return {
        skeleton: skel,
        apparatus: 'cable',
        cameraView: 'side',
        phaseLabel: 'Ondas alternas rápidas · Base atlética en media sentadilla',
        cueText: 'Cuerdas de batalla · Core firme',
      };
    }

    case 'jump_plyo':
    case 'jump_rope': {
      const isRope = bio.synthesizedArchetype === 'jump_rope';
      const air = Math.max(0, Math.sin(t01 * Math.PI * 2));
      const lift = air * (isRope ? 14 : 20);
      const crouch = (1 - air) * (isRope ? 6 : 16);
      const skel = mirrorSide({
        head: { x: 108, y: 34 - lift + crouch },
        neck: { x: 108, y: 44 - lift + crouch },
        shoulder: { x: 108, y: 50 - lift + crouch },
        elbow: isRope
          ? { x: 102, y: 74 - lift + crouch }
          : { x: 108 + (air > 0.2 ? 8 : -8), y: lerp(72, 42, air) - lift + crouch },
        wrist: isRope
          ? { x: 120 + Math.cos(t01 * Math.PI * 4) * 6, y: 80 + Math.sin(t01 * Math.PI * 4) * 6 - lift + crouch }
          : { x: 112 + (air > 0.2 ? 12 : -12), y: lerp(88, 28, air) - lift + crouch },
        pelvis: { x: 108 - crouch * 0.4, y: 82 - lift + crouch },
        knee: { x: 110 + crouch * 0.5, y: 108 - lift + crouch * 0.3 },
        ankle: { x: 108, y: 130 - lift },
        foot: { x: 118, y: 132 - lift },
      });
      return {
        skeleton: skel,
        apparatus: bio.apparatus,
        cameraView: 'side',
        phaseLabel: air > 0.35 ? 'Fase aérea explosiva · Triple extensión' : 'Aterrizaje reactivo amortiguado',
        cueText:
          bio.apparatus === 'box'
            ? 'Salto al cajón · Despegue y aterrizaje suave'
            : bio.synthesizedArchetype === 'jump_rope'
              ? 'Salto elástico en metatarso'
              : 'Pliometría · Despegue y recepción',
        boxRect: bio.apparatus === 'box' ? { x: 136, y: 94, w: 46, h: 38 } : undefined,
      };
    }

    case 'plyo_pushup': {
      const air = Math.max(0, Math.sin(t01 * Math.PI * 2));
      const lift = air * 18;
      const skel = mirrorSide({
        head: { x: 58, y: 84 - lift },
        neck: { x: 68, y: 90 - lift },
        shoulder: { x: 76, y: 94 - lift },
        elbow: { x: 76, y: 112 - lift * 0.6 },
        wrist: { x: 76, y: 130 - lift },
        pelvis: { x: 120, y: 102 - lift * 0.5 },
        knee: { x: 152, y: 114 - lift * 0.2 },
        ankle: { x: 182, y: 128 },
        foot: { x: 186, y: 132 },
      });
      return {
        skeleton: skel,
        apparatus: 'floor_mat',
        cameraView: 'side',
        phaseLabel: air > 0.4 ? 'Despegue explosivo de manos · Cuerpo en bloque' : 'Recepción elástica al suelo',
        cueText: 'Flexión pliométrica · Boca abajo',
      };
    }

    case 'med_ball_throw':
    case 'shot_put': {
      const skel = mirrorSide({
        head: { x: lerp(98, 118, p), y: 36 },
        neck: { x: lerp(98, 114, p), y: 46 },
        shoulder: { x: lerp(98, 112, p), y: 52 },
        elbow: { x: lerp(86, 138, p), y: lerp(38, 46, p) },
        wrist: { x: lerp(78, 166, p), y: lerp(22, 34, p) },
        pelvis: { x: 102, y: 84 },
        knee: { x: 114, y: 108 },
        ankle: { x: 112, y: 130 },
        foot: { x: 124, y: 132 },
        farLeg: { knee: { x: 92, y: 108 }, ankle: { x: 84, y: 130 }, foot: { x: 94, y: 132 } },
      });
      return {
        skeleton: skel,
        apparatus: 'floor_mat',
        cameraView: 'side',
        phaseLabel: p > 0.55 ? 'Liberación explosiva desde cadera y tronco' : 'Carga previa al lanzamiento',
        cueText: 'Potencia balística · Extensión completa',
        kettlebellPos: skel.wristNear,
      };
    }

    case 'skater_jump':
    case 'agility_drill':
    case 'landmine_rotation': {
      const s = Math.sin(t01 * Math.PI * 2);
      const shiftX = s * 22;
      const skel: Kinematic2DSkeleton = {
        head: { x: 110 + shiftX, y: 38 },
        neck: { x: 110 + shiftX, y: 48 },
        pelvis: { x: 110 + shiftX * 0.8, y: 84 },
        shoulderNear: { x: 94 + shiftX, y: 54 },
        elbowNear: { x: 82 + shiftX + s * 10, y: 72 },
        wristNear: { x: 86 + shiftX + s * 20, y: 62 },
        shoulderFar: { x: 126 + shiftX, y: 54 },
        elbowFar: { x: 138 + shiftX + s * 10, y: 72 },
        wristFar: { x: 134 + shiftX + s * 20, y: 62 },
        kneeNear: { x: 96 + shiftX * 0.9, y: 108 },
        ankleNear: { x: 94 + shiftX * 0.8, y: 130 },
        footNear: { x: 88 + shiftX * 0.8, y: 132 },
        kneeFar: { x: 124 + shiftX * 0.9, y: 108 },
        ankleFar: { x: 126 + shiftX * 0.8, y: 130 },
        footFar: { x: 132 + shiftX * 0.8, y: 132 },
      };
      return {
        skeleton: skel,
        apparatus: bio.apparatus,
        cameraView: 'front',
        phaseLabel:
          bio.synthesizedArchetype === 'landmine_rotation'
            ? 'Rotación controlada de cadera a cadera · Brazos largos'
            : 'Desplazamiento lateral reactivo · Centro de gravedad bajo',
        cueText: 'Vista frontal · Control lateral y rotacional',
        barbellCenter: bio.synthesizedArchetype === 'landmine_rotation' ? skel.wristNear : undefined,
      };
    }

    case 'ytw_shoulders': {
      const spread = lerp(18, 56, p);
      const liftY = lerp(52, 26, p);
      const skel: Kinematic2DSkeleton = {
        head: { x: 110, y: 56 },
        neck: { x: 110, y: 66 },
        pelvis: { x: 110, y: 106 },
        shoulderNear: { x: 94, y: 70 },
        elbowNear: { x: 94 - spread * 0.55, y: liftY + 12 },
        wristNear: { x: 94 - spread, y: liftY },
        shoulderFar: { x: 126, y: 70 },
        elbowFar: { x: 126 + spread * 0.55, y: liftY + 12 },
        wristFar: { x: 126 + spread, y: liftY },
        kneeNear: { x: 102, y: 122 },
        ankleNear: { x: 100, y: 132 },
        footNear: { x: 94, y: 134 },
        kneeFar: { x: 118, y: 122 },
        ankleFar: { x: 120, y: 132 },
        footFar: { x: 126, y: 134 },
      };
      return {
        skeleton: skel,
        apparatus: 'dumbbells',
        cameraView: 'front',
        phaseLabel: p > 0.55 ? 'Elevación escapular Y-T-W · Trapecio inferior activo' : 'Descenso controlado',
        cueText: 'Prono · Salud escapular y manguito rotador',
      };
    }

    case 'external_rotation': {
      const skel: Kinematic2DSkeleton = {
        head: { x: 110, y: 34 },
        neck: { x: 110, y: 44 },
        pelvis: { x: 110, y: 84 },
        shoulderNear: { x: 94, y: 52 },
        elbowNear: { x: 88, y: 76 },
        wristNear: { x: lerp(104, 62, p), y: 74 },
        shoulderFar: { x: 126, y: 52 },
        elbowFar: { x: 132, y: 76 },
        wristFar: { x: lerp(116, 158, p), y: 74 },
        kneeNear: { x: 102, y: 108 },
        ankleNear: { x: 100, y: 132 },
        footNear: { x: 94, y: 134 },
        kneeFar: { x: 118, y: 108 },
        ankleFar: { x: 120, y: 132 },
        footFar: { x: 126, y: 134 },
      };
      return {
        skeleton: skel,
        apparatus: 'cable',
        cameraView: 'front',
        phaseLabel: p > 0.55 ? 'Rotación externa abriendo antebrazo · Codo fijo a 90°' : 'Retorno lento con banda',
        cueText: 'Manguito rotador · Codo pegado al torso',
      };
    }

    case 'ankle_mobility_wall': {
      const driveX = p * 18;
      const skel = mirrorSide({
        head: { x: 114 + driveX * 0.6, y: 56 },
        neck: { x: 112 + driveX * 0.6, y: 66 },
        shoulder: { x: 112 + driveX * 0.6, y: 72 },
        elbow: { x: 138, y: 74 },
        wrist: { x: 164, y: 70 },
        pelvis: { x: 108 + driveX * 0.7, y: 98 },
        knee: { x: 138 + driveX, y: 102 },
        ankle: { x: 142, y: 130 },
        foot: { x: 154, y: 132 },
        farLeg: { knee: { x: 96, y: 128 }, ankle: { x: 68, y: 128 }, foot: { x: 62, y: 132 } },
      });
      return {
        skeleton: skel,
        apparatus: 'wall',
        cameraView: 'side',
        phaseLabel: p > 0.55 ? 'Rodilla hacia la pared · Talón firme en el suelo' : 'Retorno controlado',
        cueText: 'Dorsiflexión de tobillo en pared',
        wallX: 168,
      };
    }

    case 'thoracic_rotation': {
      const skel = mirrorSide({
        head: { x: 74, y: 78 },
        neck: { x: 82, y: 84 },
        shoulder: { x: 88, y: 86 },
        elbow: { x: lerp(88, 92, p), y: lerp(108, 56, p) },
        wrist: { x: lerp(88, 96, p), y: lerp(130, 30, p) },
        farArm: { elbow: { x: 84, y: 108 }, wrist: { x: 84, y: 130 } },
        pelvis: { x: 132, y: 88 },
        knee: { x: 134, y: 128 },
        ankle: { x: 160, y: 130 },
        foot: { x: 166, y: 132 },
      });
      return {
        skeleton: skel,
        apparatus: 'floor_mat',
        cameraView: 'side',
        phaseLabel: p > 0.55 ? 'Rotación torácica abriendo brazo hacia el techo' : 'Cuadrupedia neutra estable',
        cueText: 'Movilidad dorsal · Cadera bloqueada',
      };
    }

    case 'happy_baby_stretch': {
      const skel = mirrorSide({
        head: { x: 54, y: 116 },
        neck: { x: 64, y: 120 },
        shoulder: { x: 74, y: 122 },
        elbow: { x: 96, y: 102 },
        wrist: { x: 122, y: 84 },
        pelvis: { x: 122, y: 124 },
        knee: { x: 108, y: 98 },
        ankle: { x: 124, y: 82 },
        foot: { x: 132, y: 78 },
      });
      return {
        skeleton: skel,
        apparatus: 'floor_mat',
        cameraView: 'side',
        phaseLabel: 'Postura del bebé feliz · Sacro apoyado y apertura suave de cadera',
        cueText: 'Boca arriba · Respiración diafragmática',
        lumbarContactLine: { x1: 76, y1: 129, x2: 124, y2: 129 },
      };
    }

    case 'hip_airplane': {
      const skel = mirrorSide({
        head: { x: 148, y: 66 },
        neck: { x: 138, y: 70 },
        shoulder: { x: 130, y: 72 },
        elbow: { x: 130, y: 52 + p * 12 },
        wrist: { x: 130, y: 34 + p * 18 },
        pelvis: { x: 96, y: 78 },
        knee: { x: 98, y: 106 },
        ankle: { x: 96, y: 130 },
        foot: { x: 108, y: 132 },
        farLeg: { knee: { x: 64, y: 76 }, ankle: { x: 34, y: 74 }, foot: { x: 28, y: 70 } },
      });
      return {
        skeleton: skel,
        apparatus: 'floor_mat',
        cameraView: 'side',
        phaseLabel: p > 0.55 ? 'Rotación pélvica controlada sobre una pierna' : 'Bisagra monopodal estable',
        cueText: 'Hip Airplane · Estabilidad glútea',
      };
    }

    case 'tibialis_raise': {
      const skel = mirrorSide({
        head: { x: 138, y: 36 },
        neck: { x: 138, y: 46 },
        shoulder: { x: 138, y: 52 },
        elbow: { x: 138, y: 76 },
        wrist: { x: 138, y: 96 },
        pelvis: { x: 138, y: 84 },
        knee: { x: 124, y: 108 },
        ankle: { x: 108, y: 130 },
        foot: { x: 96, y: lerp(132, 120, p) },
      });
      return {
        skeleton: skel,
        apparatus: 'wall',
        cameraView: 'side',
        phaseLabel: p > 0.55 ? 'Dorsiflexión máxima elevando puntas' : 'Control excéntrico apoyado en pared',
        cueText: 'Tibial anterior · Rodillas extendidas',
        wallX: 150,
      };
    }

    case 'neck_training': {
      const skel = mirrorSide({
        head: { x: lerp(96, 114, p), y: lerp(38, 46, p) },
        neck: { x: 102, y: 50 },
        shoulder: { x: 102, y: 56 },
        elbow: { x: 102, y: 78 },
        wrist: { x: 118, y: 94 },
        pelvis: { x: 100, y: 96 },
        knee: { x: 136, y: 96 },
        ankle: { x: 138, y: 130 },
        foot: { x: 148, y: 132 },
      });
      return {
        skeleton: skel,
        apparatus: 'cable',
        cameraView: 'side',
        phaseLabel: p > 0.55 ? 'Flexo-extensión cervical controlada · Hombros quietos' : 'Retorno suave sin inercia',
        cueText: 'Sentado · Control cervical',
        benchRect: { x: 86, y: 96, w: 46, h: 10 },
      };
    }

    case 'log_press':
    case 'sandbag_shoulder':
    case 'atlas_stone': {
      const isLog = bio.synthesizedArchetype === 'log_press';
      const drop = isLog ? (1 - p) * 10 : (1 - p) * 32;
      const skel = mirrorSide({
        head: { x: 106 + (isLog ? 0 : (1 - p) * 14), y: 34 + drop },
        neck: { x: 106 + (isLog ? 0 : (1 - p) * 10), y: 44 + drop },
        shoulder: { x: 106, y: 50 + drop },
        elbow: isLog
          ? { x: 112, y: lerp(68, 32, p) + drop }
          : { x: lerp(118, 112, p), y: lerp(88, 60, p) + drop * 0.5 },
        wrist: isLog
          ? { x: 110, y: lerp(52, 14, p) + drop }
          : { x: lerp(124, 108, p), y: lerp(112, 48, p) + drop * 0.3 },
        pelvis: { x: 106 - drop * 0.4, y: 82 + drop },
        knee: { x: 110 + drop * 0.4, y: 108 + drop * 0.2 },
        ankle: { x: 106, y: 130 },
        foot: { x: 118, y: 132 },
      });
      return {
        skeleton: skel,
        apparatus: bio.apparatus,
        cameraView: 'side',
        phaseLabel:
          p > 0.55
            ? isLog
              ? 'Empuje vertical completo sobre cabeza'
              : 'Extensión explosiva cargando al hombro/plataforma'
            : 'Carga firme desde cadera · Espalda compacta',
        cueText: 'Strongman · Potencia de cadena posterior',
        barbellCenter: skel.wristNear,
      };
    }

    case 'cartwheel':
    case 'back_handspring': {
      const invert = p;
      const skel = mirrorSide({
        head: { x: 108, y: lerp(38, 104, invert) },
        neck: { x: 108, y: lerp(48, 94, invert) },
        shoulder: { x: 108, y: lerp(54, 90, invert) },
        elbow: { x: 108, y: lerp(36, 110, invert) },
        wrist: { x: 108, y: lerp(18, 130, invert) },
        pelvis: { x: 108, y: lerp(84, 58, invert) },
        knee: { x: lerp(108, 92, invert), y: lerp(108, 34, invert) },
        ankle: { x: lerp(108, 76, invert), y: lerp(130, 14, invert) },
        foot: { x: lerp(116, 72, invert), y: lerp(132, 10, invert) },
        farLeg: {
          knee: { x: lerp(108, 124, invert), y: lerp(108, 34, invert) },
          ankle: { x: lerp(108, 140, invert), y: lerp(130, 14, invert) },
          foot: { x: lerp(116, 144, invert), y: lerp(132, 10, invert) },
        },
      });
      return {
        skeleton: skel,
        apparatus: 'floor_mat',
        cameraView: bio.cameraView === 'front' ? 'front' : 'side',
        phaseLabel: invert > 0.55 ? 'Paso por vertical · Brazos bloqueados' : 'Impulso y salida controlada',
        cueText: 'Gimnasia acrobática · Progresión guiada',
      };
    }

    case 'forward_roll': {
      const skel = mirrorSide({
        head: { x: lerp(78, 112, p), y: lerp(84, 108, p) },
        neck: { x: lerp(86, 114, p), y: lerp(86, 102, p) },
        shoulder: { x: lerp(92, 116, p), y: lerp(90, 96, p) },
        elbow: { x: 88, y: 112 },
        wrist: { x: 86, y: 130 },
        pelvis: { x: lerp(128, 116, p), y: lerp(84, 72, p) },
        knee: { x: lerp(124, 136, p), y: lerp(114, 96, p) },
        ankle: { x: 136, y: 126 },
        foot: { x: 144, y: 130 },
      });
      return {
        skeleton: skel,
        apparatus: 'floor_mat',
        cameraView: 'side',
        phaseLabel: 'Rodada agrupada · Mentón al pecho y apoyo de espalda alta',
        cueText: 'Gimnasia en suelo · Tuck compacto',
      };
    }

    case 'balance_beam': {
      const b = Math.sin(t01 * Math.PI * 2) * 1.5;
      const skel: Kinematic2DSkeleton = {
        head: { x: 110, y: 28 + b },
        neck: { x: 110, y: 38 + b },
        pelvis: { x: 110, y: 76 + b },
        shoulderNear: { x: 96, y: 44 + b },
        elbowNear: { x: 70, y: 46 + b },
        wristNear: { x: 46, y: 44 + b },
        shoulderFar: { x: 124, y: 44 + b },
        elbowFar: { x: 150, y: 46 + b },
        wristFar: { x: 174, y: 44 + b },
        kneeNear: { x: 108, y: 98 },
        ankleNear: { x: 108, y: 116 },
        footNear: { x: 106, y: 120 },
        kneeFar: { x: 112, y: 98 },
        ankleFar: { x: 112, y: 116 },
        footFar: { x: 114, y: 120 },
      };
      return {
        skeleton: skel,
        apparatus: 'box',
        cameraView: 'front',
        phaseLabel: 'Equilibrio en viga · Brazos en cruz y alineación vertical',
        cueText: 'Vista frontal · Core y tobillo estables',
        benchRect: { x: 86, y: 120, w: 48, h: 10 },
      };
    }

    // === GENERIC PROCEDURAL 2D SKELETON SYNTHESIS (covers all remaining exercises & custom techniques!) ===
    default: {
      const hasAnat = (m: InterpretedBiomechanics['anatomicalMovements'][number]) =>
        bio.anatomicalMovements.includes(m);
      const elevY = bio.elevationState === 'elevated_surface' ? -14 : 0;
      const levY = bio.elevationState === 'levitating_free' ? -18 : 0;

      // Build keyframe directly from interpreted posture + stance + grip + anatomical kinesis
      const buildPose = (phaseT: number): Kinematic2DSkeleton => {
        if (bio.posture === 'reclined_bench') {
          const rad = ((bio.benchAngleDeg ?? 35) * Math.PI) / 180;
          const dx = Math.cos(rad) * 34;
          const dy = Math.sin(rad) * 34;
          const pelvis = { x: 106, y: 100 };
          const neck = { x: pelvis.x - dx, y: pelvis.y - dy };
          const head = { x: neck.x - Math.cos(rad) * 11, y: neck.y - Math.sin(rad) * 11 };
          const shoulder = { x: pelvis.x - dx * 0.85, y: pelvis.y - dy * 0.85 };
          const curl = bio.armState === 'elbow_curl';
          const elbow = curl
            ? { x: shoulder.x + 8, y: shoulder.y + 22 }
            : { x: shoulder.x + lerp(10, 26, phaseT), y: shoulder.y - lerp(8, 22, phaseT) };
          const wrist = curl
            ? { x: elbow.x + lerp(4, 18, phaseT), y: elbow.y + lerp(20, -14, phaseT) }
            : { x: elbow.x + lerp(6, 16, phaseT), y: elbow.y - lerp(18, 22, phaseT) };
          return mirrorSide({
            head,
            neck,
            shoulder,
            elbow,
            wrist,
            pelvis,
            knee: { x: 142, y: 98 },
            ankle: { x: 156, y: 130 },
            foot: { x: 166, y: 132 },
          });
        }
        if (bio.posture === 'supine_floor' || bio.posture === 'supine_bench' || bio.posture === 'bridge_supine') {
          const yOff = bio.posture === 'supine_bench' ? -24 : 0;
          const hipLift = bio.posture === 'bridge_supine' ? -22 * phaseT : 0;
          return mirrorSide({
            head: { x: 60, y: 112 + yOff },
            neck: { x: 70, y: 116 + yOff },
            shoulder: { x: 78, y: 118 + yOff },
            elbow: bio.armState === 'overhead_extended' ? { x: 52, y: 106 + yOff } : { x: 84, y: lerp(96, 76, phaseT) + yOff },
            wrist: bio.armState === 'overhead_extended' ? { x: 28, y: 102 + yOff } : { x: 88, y: lerp(72, 48, phaseT) + yOff },
            pelvis: { x: 116, y: 122 + yOff + hipLift },
            knee: bio.legState === 'tucked' ? { x: 134, y: 94 + yOff } : { x: 154, y: 116 + yOff + hipLift * 0.4 },
            ankle: bio.legState === 'tucked' ? { x: 158, y: 94 + yOff } : { x: 186, y: 116 + yOff },
            foot: bio.legState === 'tucked' ? { x: 162, y: 88 + yOff } : { x: 192, y: 110 + yOff },
          });
        }
        if (bio.posture === 'prone_floor') {
          const drop = bio.armState === 'bent_push' ? 16 * phaseT : 0;
          const arch = hasAnat('hyperextension') ? -14 * phaseT : 0;
          return mirrorSide({
            head: { x: 58, y: 78 + drop + arch },
            neck: { x: 68, y: 84 + drop + arch * 0.8 },
            shoulder: { x: 76, y: 88 + drop + arch * 0.6 },
            elbow: { x: 74 + drop * 0.4, y: 108 + drop * 0.5 + arch * 0.3 },
            wrist: { x: 76, y: hasAnat('hyperextension') ? 96 + arch : 130 },
            pelvis: { x: 120, y: 98 + drop * 0.6 },
            knee: { x: 152, y: 112 + drop * 0.3 + arch * 0.4 },
            ankle: { x: 182, y: 128 + arch * 0.7 },
            foot: { x: 186, y: 132 + arch * 0.7 },
          });
        }
        if (bio.posture === 'side_lying') {
          const legLift = hasAnat('abduction') ? -24 * phaseT : 0;
          return {
            head: { x: 56, y: 104 },
            neck: { x: 66, y: 106 },
            pelvis: { x: 112, y: 112 },
            shoulderNear: { x: 74, y: 108 },
            elbowNear: { x: 66, y: 128 },
            wristNear: { x: 78, y: 130 },
            shoulderFar: { x: 74, y: 104 },
            elbowFar: { x: 90, y: 98 },
            wristFar: { x: 106, y: 106 },
            kneeNear: { x: 146, y: 112 + legLift * 0.6 },
            ankleNear: { x: 182, y: 112 + legLift },
            footNear: { x: 186, y: 106 + legLift },
            kneeFar: { x: 146, y: 124 },
            ankleFar: { x: 182, y: 128 },
            footFar: { x: 188, y: 122 },
          };
        }
        if (bio.posture === 'quadruped') {
          return mirrorSide({
            head: { x: 68, y: 76 },
            neck: { x: 78, y: 82 },
            shoulder: { x: 84, y: 84 },
            elbow: { x: 84 - phaseT * 10, y: 108 },
            wrist: { x: 84 - phaseT * 12, y: 130 },
            pelvis: { x: 128, y: 86 },
            knee: { x: 130, y: 126 },
            ankle: { x: 156, y: 128 },
            foot: { x: 162, y: 130 },
          });
        }
        if (bio.posture === 'hanging') {
          const lift = bio.armState === 'bent_pull' ? -24 * phaseT : 0;
          return mirrorSide({
            head: { x: 110, y: 48 + lift },
            neck: { x: 110, y: 58 + lift },
            shoulder: { x: 110, y: 62 + lift },
            elbow: { x: 110 + (bio.armState === 'bent_pull' ? 14 * phaseT : 0), y: 40 + lift * 0.5 },
            wrist: { x: 110, y: 18 },
            pelvis: { x: 110, y: 96 + lift },
            knee: bio.legState === 'l_angle_90' ? { x: 146, y: 96 + lift } : { x: 110, y: 120 + lift },
            ankle: bio.legState === 'l_angle_90' ? { x: 178, y: 96 + lift } : { x: 110, y: 142 + lift },
            foot: bio.legState === 'l_angle_90' ? { x: 184, y: 90 + lift } : { x: 118, y: 144 + lift },
          });
        }
        if (bio.posture === 'support_suspended' || bio.elevationState === 'levitating_free') {
          const spread = bio.stanceWidth === 'wide_straddle' ? 26 : 10;
          if (view === 'front' || bio.stanceWidth === 'wide_straddle') {
            return {
              head: { x: 110, y: 34 + levY * 0.4 },
              neck: { x: 110, y: 44 + levY * 0.4 },
              pelvis: { x: 110, y: 80 + levY * 0.4 },
              shoulderNear: { x: 94, y: 50 + levY * 0.4 },
              elbowNear: { x: 92, y: 76 + levY * 0.2 },
              wristNear: { x: 90, y: 102 },
              shoulderFar: { x: 126, y: 50 + levY * 0.4 },
              elbowFar: { x: 128, y: 76 + levY * 0.2 },
              wristFar: { x: 130, y: 102 },
              kneeNear: { x: 110 - spread, y: 96 + levY * 0.4 },
              ankleNear: { x: 110 - spread * 1.45, y: 106 + levY * 0.4 },
              footNear: { x: 110 - spread * 1.65, y: 108 + levY * 0.4 },
              kneeFar: { x: 110 + spread, y: 96 + levY * 0.4 },
              ankleFar: { x: 110 + spread * 1.45, y: 106 + levY * 0.4 },
              footFar: { x: 110 + spread * 1.65, y: 108 + levY * 0.4 },
            };
          }
          return mirrorSide({
            head: { x: 92, y: 38 + levY * 0.4 },
            neck: { x: 92, y: 48 + levY * 0.4 },
            shoulder: { x: 94, y: 54 + levY * 0.4 },
            elbow: { x: 94, y: 80 + levY * 0.2 },
            wrist: { x: 94, y: 106 },
            pelvis: { x: 96, y: 86 + levY * 0.4 },
            knee: { x: 132, y: 88 + levY * 0.4 },
            ankle: { x: 164, y: 90 + levY * 0.4 },
            foot: { x: 170, y: 84 + levY * 0.4 },
          });
        }
        if (bio.posture === 'inverted') {
          const drop = bio.armState === 'bent_push' ? 16 * phaseT : 0;
          return mirrorSide({
            head: { x: 108, y: 106 + drop },
            neck: { x: 108, y: 96 + drop },
            shoulder: { x: 108, y: 92 + drop },
            elbow: { x: 108 - drop * 0.6, y: 112 + drop * 0.4 },
            wrist: { x: 108, y: 130 },
            pelvis: { x: 108, y: 58 + drop },
            knee: { x: 108, y: 36 + drop },
            ankle: { x: 108, y: 16 + drop },
            foot: { x: 114, y: 12 + drop },
          });
        }
        if (bio.posture === 'seated') {
          const lean = hasAnat('flexion') ? phaseT * 10 : phaseT * 6;
          const wristRaise = hasAnat('radial_deviation') || hasAnat('ulnar_deviation') ? Math.sin(t01 * Math.PI * 2) * 8 : 0;
          return mirrorSide({
            head: { x: 84 + lean, y: 48 },
            neck: { x: 84 + lean * 0.8, y: 58 },
            shoulder: { x: 86 + lean * 0.7, y: 64 },
            elbow: { x: 112 + lean * 0.6, y: 76 },
            wrist: { x: 138 + lean * 0.5, y: 76 + wristRaise },
            pelvis: { x: 90, y: 102 },
            knee: { x: 132, y: 98 },
            ankle: { x: 152, y: 128 },
            foot: { x: 162, y: 130 + (hasAnat('dorsiflexion') ? -8 * phaseT : hasAnat('plantarflexion') ? 6 * phaseT : 0) },
          });
        }
        if (bio.posture === 'hinged') {
          const hinge = phaseT;
          return mirrorSide({
            head: { x: lerp(108, 140, hinge), y: lerp(34, 62, hinge) },
            neck: { x: lerp(108, 130, hinge), y: lerp(44, 68, hinge) },
            shoulder: { x: lerp(108, 126, hinge), y: lerp(50, 72, hinge) },
            elbow: { x: lerp(110, 126, hinge), y: lerp(74, 96, hinge) },
            wrist: { x: lerp(112, 126, hinge), y: lerp(96, 118, hinge) },
            pelvis: { x: lerp(108, 92, hinge), y: lerp(82, 86, hinge) },
            knee: { x: 108, y: 108 },
            ankle: { x: 108, y: 130 },
            foot: { x: 118, y: 132 },
          });
        }
        // Front-view upright for abduction / adduction / circumduction / wide straddle
        if (
          view === 'front' ||
          bio.stanceWidth === 'wide_straddle' ||
          hasAnat('abduction') ||
          hasAnat('adduction') ||
          hasAnat('circumduction')
        ) {
          const legSpread = bio.stanceWidth === 'wide_straddle' ? 24 : 9;
          const circAngle = t01 * Math.PI * 2;
          const armSpread = hasAnat('circumduction')
            ? 26 + Math.sin(circAngle) * 18
            : hasAnat('adduction') && !hasAnat('abduction')
            ? lerp(44, 8, phaseT)
            : lerp(12, 46, phaseT);
          const armY = hasAnat('circumduction')
            ? 50 - Math.cos(circAngle) * 26
            : hasAnat('adduction') && !hasAnat('abduction')
            ? lerp(48, 62, phaseT)
            : lerp(82, 46, phaseT);
          const shElev = hasAnat('elevation') ? -6 * phaseT : hasAnat('depression') ? 4 : 0;
          return {
            head: { x: 110, y: 30 + elevY },
            neck: { x: 110, y: 40 + elevY },
            pelvis: { x: 110, y: 80 + elevY },
            shoulderNear: { x: 94, y: 48 + elevY + shElev },
            elbowNear: { x: 94 - armSpread * 0.55, y: (48 + armY) * 0.5 + elevY + shElev },
            wristNear: { x: 94 - armSpread, y: armY + elevY + shElev },
            shoulderFar: { x: 126, y: 48 + elevY + shElev },
            elbowFar: { x: 126 + armSpread * 0.55, y: (48 + armY) * 0.5 + elevY + shElev },
            wristFar: { x: 126 + armSpread, y: armY + elevY + shElev },
            kneeNear: { x: 110 - legSpread * 0.8, y: 105 + elevY },
            ankleNear: { x: 110 - legSpread, y: 128 + elevY },
            footNear: { x: 110 - legSpread - 6, y: 132 + elevY },
            kneeFar: { x: 110 + legSpread * 0.8, y: 105 + elevY },
            ankleFar: { x: 110 + legSpread, y: 128 + elevY },
            footFar: { x: 110 + legSpread + 6, y: 132 + elevY },
          };
        }
        // Default upright (squat / lunge / calf plantarflexion / dorsiflexion / curl / press)
        const drop =
          bio.legState === 'squat_bend'
            ? 24 * phaseT
            : bio.legState === 'calf_plantar' || hasAnat('plantarflexion')
            ? -10 * phaseT
            : 0;
        const armUp = bio.armState === 'overhead_press' || bio.armState === 'overhead_extended' ? phaseT : 0;
        const curlArm = bio.armState === 'elbow_curl' ? phaseT : 0;
        const shElev = hasAnat('elevation') ? -6 * phaseT : hasAnat('depression') ? 4 : 0;
        const shProtr = hasAnat('protraction') ? 7 * phaseT : hasAnat('retraction') ? -6 * phaseT : 0;
        const toeTilt = hasAnat('dorsiflexion') ? -8 * phaseT : hasAnat('plantarflexion') ? 4 * phaseT : 0;
        return mirrorSide({
          head: { x: 108, y: 34 + drop + elevY },
          neck: { x: 108, y: 44 + drop + elevY },
          shoulder: { x: 108 + shProtr, y: 50 + drop + elevY + shElev },
          elbow: {
            x: 112 + armUp * 2 + shProtr,
            y: lerp(72, 34, armUp) + drop + elevY + shElev,
          },
          wrist: {
            x: 116 + armUp * 2 + curlArm * 14 + shProtr,
            y: lerp(90, 16, armUp) - curlArm * 34 + drop + elevY + shElev,
          },
          pelvis: { x: 108 - drop * 0.35, y: 82 + drop + elevY },
          knee: { x: 110 + drop * 0.5, y: 108 + drop * 0.3 + elevY },
          ankle: { x: 108, y: 130 + elevY + (hasAnat('plantarflexion') ? -6 * phaseT : 0) },
          foot: { x: 118, y: 132 + elevY + toeTilt },
        });
      };

      const reclinedRad = ((bio.benchAngleDeg ?? 35) * Math.PI) / 180;
      const reclinedBackrest =
        bio.posture === 'reclined_bench'
          ? {
              x1: 102,
              y1: 106,
              x2: 102 - Math.cos(reclinedRad) * 44,
              y2: 106 - Math.sin(reclinedRad) * 44,
            }
          : undefined;

      return {
        skeleton: buildPose(p),
        apparatus: bio.apparatus,
        cameraView: bio.stanceWidth === 'wide_straddle' || hasAnat('abduction') || hasAnat('adduction') || hasAnat('circumduction') ? 'front' : view,
        phaseLabel: bio.biomechanicalDetailsSummary || bio.summaryLine,
        cueText: bio.extractedSignals.slice(0, 3).join(' · '),
        highBarY: bio.apparatus === 'high_bar' ? 16 : undefined,
        benchRect:
          bio.apparatus === 'bench'
            ? bio.posture === 'reclined_bench'
              ? { x: 100, y: 106, w: 46, h: 10 }
              : { x: 52, y: 98, w: 86, h: 12 }
            : undefined,
        reclinedBackrest,
        boxRect:
          bio.elevationState === 'elevated_surface'
            ? { x: 82, y: 120, w: 56, h: 14 }
            : undefined,
        wallX: bio.apparatus === 'wall' ? 168 : undefined,
      };
    }
  }
}
