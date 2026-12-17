import * as THREE from 'three';
import { CCDIKSolver } from 'three/examples/jsm/animation/CCDIKSolver.js';

export type MovementPatternId =
  | 'horizontal_push' // press banca, inclinado, declinado, máquina...
  | 'horizontal_pull' // remo barra, mancuerna, polea baja...
  | 'vertical_push' // press militar, hombro máquina...
  | 'vertical_pull' // jalón al pecho, dominadas...
  | 'knee_dominant' // sentadilla, prensa, extensión, zancada...
  | 'hip_hinge' // peso muerto, hip thrust, buenos días...
  | 'arm_isolation' // curl, tríceps...
  | 'core' // plancha, crunch...
  | 'calves' // gemelos...
  | 'cardio'; // cinta, bici, remo ergómetro...

export type PatternVec3 = [number, number, number];

export interface PatternConfig {
  posture: 'supine' | 'incline' | 'seated' | 'standing' | 'bent' | 'prone' | 'hanging';
  characterRotation: PatternVec3;
  characterBaseOffset: PatternVec3;
  anchors: {
    handL?: PatternVec3;
    handR?: PatternVec3;
    footL?: PatternVec3;
    footR?: PatternVec3;
    hips?: PatternVec3;
    spine?: PatternVec3;
  };
  defaultEquipment: 'barbell' | 'dumbbell' | 'machine' | 'cable' | 'bodyweight';
}

/**
 * 10 patrones biomecánicos base que gobiernan postura, altura al suelo (y >= 0),
 * anclajes de manos/pies/cadera y equipamiento por defecto para los 240+ ejercicios de Alba Fitness.
 */
export const PATTERNS: Record<MovementPatternId, PatternConfig> = {
  horizontal_push: {
    posture: 'supine',
    characterRotation: [-Math.PI / 2, 0, 0],
    characterBaseOffset: [0, 0.45, 0],
    anchors: {
      hips: [0, 0.45, 0],
      spine: [0, 0.48, -0.15],
      handL: [0.35, 0.9, -0.28],
      handR: [-0.35, 0.9, -0.28],
      footL: [0.22, 0.0, 0.35],
      footR: [-0.22, 0.0, 0.35],
    },
    defaultEquipment: 'barbell',
  },
  horizontal_pull: {
    posture: 'bent',
    characterRotation: [0, 0, 0],
    characterBaseOffset: [0, 0, 0],
    anchors: {
      hips: [0, 0.71, 0],
      spine: [0, 0.9, 0.24],
      footL: [0.16, 0.0, 0.14],
      footR: [-0.16, 0.0, -0.22],
      handL: [0.32, 0.54, 0.36],
      handR: [-0.28, 0.72, 0.18],
    },
    defaultEquipment: 'dumbbell',
  },
  vertical_push: {
    posture: 'seated',
    characterRotation: [0, 0, 0],
    characterBaseOffset: [0, 0, 0],
    anchors: {
      hips: [0, 0.5, -0.04],
      spine: [0, 0.88, -0.08],
      handL: [0.32, 1.42, 0.04],
      handR: [-0.32, 1.42, 0.04],
      footL: [0.18, 0.0, 0.24],
      footR: [-0.18, 0.0, 0.24],
    },
    defaultEquipment: 'dumbbell',
  },
  vertical_pull: {
    posture: 'hanging',
    characterRotation: [0, 0, 0],
    characterBaseOffset: [0, 0.24, 0],
    anchors: {
      hips: [0, 1.02, 0],
      spine: [0, 1.32, 0],
      handL: [0.36, 2.08, 0.04],
      handR: [-0.36, 2.08, 0.04],
      footL: [0.1, 0.24, -0.06],
      footR: [-0.1, 0.24, -0.06],
    },
    defaultEquipment: 'cable',
  },
  knee_dominant: {
    posture: 'seated',
    characterRotation: [0, 0, 0],
    characterBaseOffset: [0, 0, 0],
    anchors: {
      hips: [0, 0.48, 0],
      spine: [0, 0.78, -0.14],
      footL: [0.18, 0.52, 0.48],
      footR: [-0.18, 0.52, 0.48],
      handL: [0.28, 0.6, 0.14],
      handR: [-0.28, 0.6, 0.14],
    },
    defaultEquipment: 'machine',
  },
  hip_hinge: {
    posture: 'bent',
    characterRotation: [0, 0, 0],
    characterBaseOffset: [0, 0, 0],
    anchors: {
      hips: [0, 0.64, -0.14],
      spine: [0, 0.92, 0.14],
      handL: [0.26, 0.42, 0.16],
      handR: [-0.26, 0.42, 0.16],
      footL: [0.16, 0.0, 0.0],
      footR: [-0.16, 0.0, 0.0],
    },
    defaultEquipment: 'barbell',
  },
  arm_isolation: {
    posture: 'standing',
    characterRotation: [0, 0, 0],
    characterBaseOffset: [0, 0, 0],
    anchors: {
      hips: [0, 0.77, 0],
      spine: [0, 1.12, 0],
      handL: [0.24, 0.94, 0.18],
      handR: [-0.24, 0.94, 0.18],
      footL: [0.14, 0.0, 0.0],
      footR: [-0.14, 0.0, 0.0],
    },
    defaultEquipment: 'dumbbell',
  },
  core: {
    posture: 'prone',
    characterRotation: [0, 0, 0],
    characterBaseOffset: [0, 0.14, 0],
    anchors: {
      hips: [0, 0.24, 0],
      spine: [0, 0.28, 0.28],
      handL: [0.22, 0.04, 0.46],
      handR: [-0.22, 0.04, 0.46],
      footL: [0.12, 0.04, -0.58],
      footR: [-0.12, 0.04, -0.58],
    },
    defaultEquipment: 'bodyweight',
  },
  calves: {
    posture: 'standing',
    characterRotation: [0, 0, 0],
    characterBaseOffset: [0, 0, 0],
    anchors: {
      hips: [0, 0.82, 0],
      spine: [0, 1.18, 0],
      footL: [0.12, 0.08, 0.0],
      footR: [-0.12, 0.08, 0.0],
      handL: [0.24, 0.84, 0.04],
      handR: [-0.24, 0.84, 0.04],
    },
    defaultEquipment: 'bodyweight',
  },
  cardio: {
    posture: 'standing',
    characterRotation: [0, 0, 0],
    characterBaseOffset: [0, 0.14, 0.04],
    anchors: {
      hips: [0, 0.91, 0.04],
      spine: [0, 1.24, 0.08],
      footL: [0.12, 0.14, 0.16],
      footR: [-0.12, 0.14, -0.16],
      handL: [0.24, 1.04, 0.2],
      handR: [-0.24, 1.04, -0.06],
    },
    defaultEquipment: 'machine',
  },
};

const PATTERN_BONE_ALIASES: Record<keyof PatternConfig['anchors'], readonly string[]> = {
  footL: ['foot.L', 'L_Ankle', 'LeftFoot', 'mixamorigLeftFoot'],
  footR: ['foot.R', 'R_Ankle', 'RightFoot', 'mixamorigRightFoot'],
  handL: ['hand.L', 'L_Wrist', 'LeftHand', 'mixamorigLeftHand'],
  handR: ['hand.R', 'R_Wrist', 'RightHand', 'mixamorigRightHand'],
  hips: ['hips', 'Pelvis', 'Hips', 'mixamorigHips'],
  spine: ['spine', 'Torso', 'Spine', 'mixamorigSpine'],
};

const _ikUp = new THREE.Vector3(0, 1, 0);
const _ikTarget = new THREE.Vector3();
const _ikParentPos = new THREE.Vector3();
const _ikDir = new THREE.Vector3();
const _ikWorldQuat = new THREE.Quaternion();
const _ikParentQuatInv = new THREE.Quaternion();
const _ikLocalQuat = new THREE.Quaternion();

function findBoneByAliases(
  root: THREE.Object3D,
  aliases: readonly string[]
): THREE.Bone | null {
  for (const name of aliases) {
    const found = root.getObjectByName(name);
    if (found && (found as THREE.Bone).isBone) {
      return found as THREE.Bone;
    }
  }
  return null;
}

/**
 * Aplica IK por patrón de movimiento sobre el personaje para que manos y pies
 * alcancen los anclajes de la máquina sin levitar ni torcerse.
 * Usa `CCDIKSolver` cuando el personaje es un `SkinnedMesh` con huesos objetivo
 * explícitos, y aplica resolución local al padre sobre cadenas de huesos en cualquier otro rig.
 */
export function applyPatternIK(
  character: THREE.Object3D,
  pattern: PatternConfig,
  blendFactor = 0.35
): number {
  character.updateMatrixWorld(true);

  const skinned = (character as THREE.SkinnedMesh).isSkinnedMesh
    ? (character as THREE.SkinnedMesh)
    : null;

  if (skinned?.skeleton?.bones?.length) {
    const bones = skinned.skeleton.bones;
    const idxOf = (aliases: readonly string[]) =>
      bones.findIndex((b) => aliases.includes(b.name));

    const ccdConfigs: Array<{
      target: number;
      effector: number;
      links: Array<{ index: number }>;
      iteration: number;
    }> = [];

    const limbChains: Array<{
      targetAliases: readonly string[];
      effectorAliases: readonly string[];
      chainAliases: readonly (readonly string[])[];
    }> = [
      {
        targetAliases: ['IK_Target_FootL', 'footL_target'],
        effectorAliases: PATTERN_BONE_ALIASES.footL,
        chainAliases: [
          ['shin.L', 'L_Knee', 'LeftLeg'],
          ['leg.L', 'L_Hip', 'LeftUpLeg'],
        ],
      },
      {
        targetAliases: ['IK_Target_FootR', 'footR_target'],
        effectorAliases: PATTERN_BONE_ALIASES.footR,
        chainAliases: [
          ['shin.R', 'R_Knee', 'RightLeg'],
          ['leg.R', 'R_Hip', 'RightUpLeg'],
        ],
      },
      {
        targetAliases: ['IK_Target_HandL', 'handL_target'],
        effectorAliases: PATTERN_BONE_ALIASES.handL,
        chainAliases: [
          ['forearm.L', 'L_Elbow', 'LeftForeArm'],
          ['arm.L', 'L_Shoulder', 'LeftArm'],
        ],
      },
      {
        targetAliases: ['IK_Target_HandR', 'handR_target'],
        effectorAliases: PATTERN_BONE_ALIASES.handR,
        chainAliases: [
          ['forearm.R', 'R_Elbow', 'RightForeArm'],
          ['arm.R', 'R_Shoulder', 'RightArm'],
        ],
      },
    ];

    for (const limb of limbChains) {
      const targetIdx = idxOf(limb.targetAliases);
      const effIdx = idxOf(limb.effectorAliases);
      const linkIndices = limb.chainAliases.map(idxOf).filter((i) => i >= 0);
      if (targetIdx >= 0 && effIdx >= 0 && linkIndices.length > 0) {
        ccdConfigs.push({
          target: targetIdx,
          effector: effIdx,
          links: linkIndices.map((index) => ({ index })),
          iteration: 4,
        });
      }
    }

    if (ccdConfigs.length > 0) {
      const solver = new CCDIKSolver(skinned, ccdConfigs);
      solver.update();
      return ccdConfigs.length;
    }
  }

  // Resolución ligera en espacio local del padre compatible con cualquier esqueleto Three.js
  let adjusted = 0;
  const clampedBlend = Math.max(0, Math.min(1, blendFactor));
  const entries = Object.entries(pattern.anchors) as Array<
    [keyof PatternConfig['anchors'], PatternVec3 | undefined]
  >;

  for (const [key, pos] of entries) {
    if (!pos) continue;
    const bone = findBoneByAliases(character, PATTERN_BONE_ALIASES[key]);
    if (!bone || !bone.parent) continue;

    _ikTarget.set(pos[0], pos[1], pos[2]);
    bone.parent.getWorldPosition(_ikParentPos);
    _ikDir.subVectors(_ikTarget, _ikParentPos);
    if (_ikDir.lengthSq() < 1e-8) continue;
    _ikDir.normalize();

    _ikWorldQuat.setFromUnitVectors(_ikUp, _ikDir);
    bone.parent.getWorldQuaternion(_ikParentQuatInv);
    _ikParentQuatInv.invert();
    _ikLocalQuat.copy(_ikParentQuatInv).multiply(_ikWorldQuat);

    bone.quaternion.slerp(_ikLocalQuat, clampedBlend);
    adjusted += 1;
  }

  return adjusted;
}
