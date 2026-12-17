import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { AlbaCoachMood, JointPoseTargets } from './albaMascotPoses.js';
import {
  OPEN_HUMANOID_BONE_ALIASES,
  type OpenHumanoidBoneKey,
} from './openSourceExerciseReferenceAdapter.js';
import { optimizeAnimationClip } from './coachAnimationEngine.js';

export type HumanoidBoneMap = Partial<Record<OpenHumanoidBoneKey, THREE.Object3D>>;

/**
 * Resolves standard humanoid bones (pose-three MIT / Mixamo / Rigify / OpenGym3D naming)
 * once at GLB load time so Alba's Kinematic Core can drive rigged skeletons at 0 allocations/frame.
 */
export function extractHumanoidBoneMap(root: THREE.Object3D): HumanoidBoneMap {
  const map: HumanoidBoneMap = {};
  root.traverse((node) => {
    const rawName = (node.name || '').trim().toLowerCase();
    if (!rawName) return;
    for (const [key, aliases] of Object.entries(OPEN_HUMANOID_BONE_ALIASES) as Array<
      [OpenHumanoidBoneKey, readonly string[]]
    >) {
      if (map[key]) continue;
      if (aliases.some((alias) => rawName === alias || rawName.endsWith(alias))) {
        map[key] = node;
      }
    }
  });
  return map;
}

/**
 * Applies Alba Kinematic Core joint pose targets directly onto a normalized humanoid bone map
 * (clean-room Three.js FK retargeting inspired by pose-three MIT conventions).
 */
export function retargetUnifiedPoseToHumanoidBones(
  boneMap: HumanoidBoneMap,
  pose: JointPoseTargets
): number {
  let appliedCount = 0;
  if (boneMap.spine) {
    boneMap.spine.rotation.set(pose.torsoPitch, pose.torsoYaw, pose.torsoRoll);
    appliedCount++;
  }
  if (boneMap.head) {
    boneMap.head.rotation.set(pose.headPitch, pose.headYaw, 0);
    appliedCount++;
  }
  if (boneMap.leftUpperArm) {
    boneMap.leftUpperArm.rotation.set(pose.leftShoulderX, pose.leftShoulderY ?? 0, pose.leftShoulderZ);
    appliedCount++;
  }
  if (boneMap.leftForeArm) {
    boneMap.leftForeArm.rotation.set(pose.leftElbowX, pose.leftForearmY ?? 0, 0);
    appliedCount++;
  }
  if (boneMap.leftHand) {
    boneMap.leftHand.rotation.set(0, 0, pose.leftWristZ ?? 0);
    appliedCount++;
  }
  if (boneMap.rightUpperArm) {
    boneMap.rightUpperArm.rotation.set(pose.rightShoulderX, pose.rightShoulderY ?? 0, pose.rightShoulderZ);
    appliedCount++;
  }
  if (boneMap.rightForeArm) {
    boneMap.rightForeArm.rotation.set(pose.rightElbowX, pose.rightForearmY ?? 0, 0);
    appliedCount++;
  }
  if (boneMap.rightHand) {
    boneMap.rightHand.rotation.set(0, 0, pose.rightWristZ ?? 0);
    appliedCount++;
  }
  if (boneMap.leftUpperLeg) {
    boneMap.leftUpperLeg.rotation.set(pose.leftHipX, pose.leftHipY ?? 0, pose.leftHipZ);
    appliedCount++;
  }
  if (boneMap.leftLowerLeg) {
    boneMap.leftLowerLeg.rotation.set(pose.leftKneeX, 0, 0);
    appliedCount++;
  }
  if (boneMap.leftFoot) {
    boneMap.leftFoot.rotation.set(pose.leftAnkleX ?? 0, 0, pose.leftAnkleZ ?? 0);
    appliedCount++;
  }
  if (boneMap.rightUpperLeg) {
    boneMap.rightUpperLeg.rotation.set(pose.rightHipX, pose.rightHipY ?? 0, pose.rightHipZ);
    appliedCount++;
  }
  if (boneMap.rightLowerLeg) {
    boneMap.rightLowerLeg.rotation.set(pose.rightKneeX, 0, 0);
    appliedCount++;
  }
  if (boneMap.rightFoot) {
    boneMap.rightFoot.rotation.set(pose.rightAnkleX ?? 0, 0, pose.rightAnkleZ ?? 0);
    appliedCount++;
  }
  return appliedCount;
}

export type AlbaRigBackend = 'procedural-threejs' | 'glb-rigged' | 'anatomy-coach-3d';

export interface AlbaGlbModelConfig {
  /** URL configured via VITE_ALBA_COACH_GLB_URL or bundled /public/models/alba-coach.glb when present */
  modelUrl: string;
  /** Standard expected repository path for the external rigged GLB character */
  expectedPublicPath: string;
}

export interface AlbaGlbCapabilities {
  hasGlbFile: boolean;
  sourceUrl: string;
  hasSkeleton: boolean;
  hasVertexWeights: boolean;
  boneCount: number;
  morphTargetCount: number;
  morphTargetNames: string[];
  clipNames: string[];
}

export interface AlbaGlbPlaybackOptions {
  paused?: boolean;
  speed?: number;
  loop?: boolean;
}

// Detect static /public/models/alba-coach.glb safely at build/dev time without emitting 404 requests when absent
const BUNDLED_GLB_MODULES: Record<string, () => Promise<string>> =
  typeof import.meta !== 'undefined' &&
  typeof (import.meta as unknown as { glob?: unknown }).glob === 'function'
    ? (import.meta as unknown as {
        glob: (
          pattern: string,
          opts: { query: string; import: string }
        ) => Record<string, () => Promise<string>>;
      }).glob('/public/models/alba-coach.glb', { query: '?url', import: 'default' })
    : {};

export function hasBundledAlbaGlbAsset(): boolean {
  return Object.keys(BUNDLED_GLB_MODULES).length > 0;
}

export const ALBA_3D_MODEL_CONFIG: AlbaGlbModelConfig = {
  modelUrl:
    typeof import.meta !== 'undefined' &&
    import.meta.env &&
    typeof import.meta.env.VITE_ALBA_COACH_GLB_URL === 'string'
      ? import.meta.env.VITE_ALBA_COACH_GLB_URL.trim()
      : '',
  expectedPublicPath: '/models/alba-coach.glb',
};

export async function resolveConfiguredAlbaGlbUrl(explicitUrl?: string): Promise<string> {
  const manual = (explicitUrl ?? ALBA_3D_MODEL_CONFIG.modelUrl).trim();
  if (manual) return manual;

  const firstKey = Object.keys(BUNDLED_GLB_MODULES)[0];
  if (firstKey) {
    try {
      const resolved = await BUNDLED_GLB_MODULES[firstKey]();
      if (resolved) return resolved;
    } catch {
      return '';
    }
  }
  return '';
}

export const MOOD_CLIP_ALIASES: Record<AlbaCoachMood, string[]> = {
  idle: ['idle', 'descanso', 'stand', 'breathing'],
  greeting: ['greeting', 'saludo', 'wave', 'hello'],
  listening: ['listening', 'escucha', 'attentive'],
  talking: ['talking', 'hablando', 'talk', 'conversacion', 'idle'],
  resting: ['resting', 'descanso', 'recovery', 'idle'],
  cheering: ['cheering', 'celebracion', 'celebration', 'victory'],
  motivation: ['motivation', 'motivacion', 'motivate', 'encourage', 'cheering'],
  thinking: ['thinking', 'pensando', 'analyze', 'idle'],
  supportive: ['supportive', 'empathy', 'apoyo', 'greeting', 'idle'],
};

interface MorphMeshEntry {
  mesh: THREE.Mesh;
  dict: Record<string, number>;
}

export interface LoadedAlbaGlbRig {
  scene: THREE.Object3D;
  mixer: THREE.AnimationMixer | null;
  clips: THREE.AnimationClip[];
  activeAction: THREE.AnimationAction | null;
  capabilities: AlbaGlbCapabilities;
  humanoidBones: HumanoidBoneMap;
  setMood: (mood: AlbaCoachMood) => void;
  setClipByAliases: (aliases: string[], options?: { loop?: boolean }) => boolean;
  setPlayback: (opts: AlbaGlbPlaybackOptions) => void;
  resetActiveClip: () => void;
  applyUnifiedJointPose: (pose: JointPoseTargets) => number;
  applyFacialExpression: (
    expression: JointPoseTargets['expression'],
    talkPulse?: number,
    blinkAmt?: number
  ) => void;
  update: (deltaSec: number) => void;
  dispose: () => void;
}

export function findMatchingClipByAliases(
  clips: THREE.AnimationClip[],
  aliases: string[]
): THREE.AnimationClip | null {
  if (clips.length === 0) return null;
  for (const alias of aliases) {
    const lowerAlias = alias.toLowerCase();
    const exact = clips.find((clip) => clip.name.toLowerCase() === lowerAlias);
    if (exact) return exact;
    const partial = clips.find((clip) => clip.name.toLowerCase().includes(lowerAlias));
    if (partial) return partial;
  }
  return null;
}

function findMatchingClip(clips: THREE.AnimationClip[], mood: AlbaCoachMood): THREE.AnimationClip | null {
  const aliases = MOOD_CLIP_ALIASES[mood] || ['idle'];
  return findMatchingClipByAliases(clips, aliases) || clips[0] || null;
}

/**
 * Clean async GLTF/GLB loader layer for Alba Coach 3D.
 * Supports DRACO-compressed or standard GLB models, inspects humanoid SkinnedMesh bones
 * and facial morph targets, drives mood/exercise clips via AnimationMixer + crossFadeTo,
 * and ensures safe GPU disposal on unmount or fallback.
 */
export async function loadAlbaRiggedGlbModel(
  url: string,
  options?: {
    targetHeightMeters?: number;
    enableShadows?: boolean;
  }
): Promise<LoadedAlbaGlbRig> {
  const cleanUrl = (url || '').trim();
  if (!cleanUrl) {
    throw new Error('No GLB model URL configured.');
  }

  const loader = new GLTFLoader();
  let dracoLoader: { setDecoderPath: (path: string) => unknown; dispose: () => void } | null = null;
  try {
    const { DRACOLoader } = await import('three/examples/jsm/loaders/DRACOLoader.js');
    const instance = new DRACOLoader();
    instance.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/');
    loader.setDRACOLoader(instance);
    dracoLoader = instance;
  } catch {
    dracoLoader = null;
  }

  let gltf: GLTF;
  try {
    gltf = await new Promise<GLTF>((resolve, reject) => {
      loader.load(cleanUrl, resolve, undefined, reject);
    });
  } finally {
    dracoLoader?.dispose();
  }

  const model = gltf.scene;
  const targetHeight = options?.targetHeightMeters ?? 1.56;
  const enableShadows = Boolean(options?.enableShadows);

  let hasSkeleton = false;
  let hasVertexWeights = false;
  let boneCount = 0;
  const morphNamesSet = new Set<string>();
  const morphMeshes: MorphMeshEntry[] = [];

  model.traverse((node) => {
    const bone = node as THREE.Bone;
    if (bone.isBone) {
      boneCount += 1;
      hasSkeleton = true;
    }

    const skinned = node as THREE.SkinnedMesh;
    if (skinned.isSkinnedMesh) {
      hasSkeleton = true;
      if (skinned.geometry?.attributes?.skinWeight) {
        hasVertexWeights = true;
      }
      if (skinned.skeleton?.bones?.length) {
        boneCount = Math.max(boneCount, skinned.skeleton.bones.length);
      }
    }

    const mesh = node as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = enableShadows;
      mesh.receiveShadow = enableShadows;
      if (mesh.morphTargetDictionary && mesh.morphTargetInfluences) {
        for (const key of Object.keys(mesh.morphTargetDictionary)) {
          morphNamesSet.add(key);
        }
        morphMeshes.push({ mesh, dict: mesh.morphTargetDictionary });
      }
    }
  });

  // Auto-normalize scale and ground bottom-center at y = 0
  const box = new THREE.Box3().setFromObject(model);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  if (size.y > 0.01) {
    const scale = targetHeight / size.y;
    model.scale.setScalar(scale);
    box.setFromObject(model);
    box.getCenter(center);
  }
  model.position.x -= center.x;
  model.position.z -= center.z;
  model.position.y -= box.min.y;

  const clips = (gltf.animations || []).map((clip) => optimizeAnimationClip(clip));
  const humanoidBones = extractHumanoidBoneMap(model);
  const mixer = clips.length > 0 ? new THREE.AnimationMixer(model) : null;
  let activeAction: THREE.AnimationAction | null = null;
  let currentClipKey = '';
  let playbackPaused = false;
  let playbackSpeed = 1;
  let playbackLoop = true;

  const capabilities: AlbaGlbCapabilities = {
    hasGlbFile: true,
    sourceUrl: cleanUrl,
    hasSkeleton,
    hasVertexWeights,
    boneCount,
    morphTargetCount: morphNamesSet.size,
    morphTargetNames: Array.from(morphNamesSet),
    clipNames: clips.map((c) => c.name).filter(Boolean),
  };

  const applyClip = (clip: THREE.AnimationClip | null, loopOverride?: boolean) => {
    if (!mixer || !clip) return false;
    const loopFlag = loopOverride ?? playbackLoop;
    const clipKey = `${clip.name}:${loopFlag ? 'loop' : 'once'}`;
    if (currentClipKey === clipKey && activeAction) {
      return true;
    }
    currentClipKey = clipKey;

    const nextAction = mixer.clipAction(clip);
    nextAction.setLoop(loopFlag ? THREE.LoopRepeat : THREE.LoopOnce, loopFlag ? Infinity : 1);
    nextAction.clampWhenFinished = !loopFlag;
    nextAction.paused = playbackPaused;
    nextAction.setEffectiveTimeScale(playbackSpeed);

    if (activeAction && activeAction !== nextAction) {
      nextAction.reset().setEffectiveWeight(1).play();
      activeAction.crossFadeTo(nextAction, 0.3, true);
    } else {
      nextAction.reset().play();
    }
    activeAction = nextAction;
    return true;
  };

  const setMood = (mood: AlbaCoachMood) => {
    const clip = findMatchingClip(clips, mood);
    applyClip(clip, true);
  };

  const setClipByAliases = (aliases: string[], opts?: { loop?: boolean }): boolean => {
    const clip = findMatchingClipByAliases(clips, aliases);
    if (!clip) return false;
    return applyClip(clip, opts?.loop);
  };

  const setPlayback = (opts: AlbaGlbPlaybackOptions) => {
    if (typeof opts.paused === 'boolean') playbackPaused = opts.paused;
    if (typeof opts.speed === 'number' && opts.speed > 0) playbackSpeed = opts.speed;
    if (typeof opts.loop === 'boolean') playbackLoop = opts.loop;
    if (activeAction) {
      activeAction.paused = playbackPaused;
      activeAction.setEffectiveTimeScale(playbackSpeed);
      activeAction.setLoop(
        playbackLoop ? THREE.LoopRepeat : THREE.LoopOnce,
        playbackLoop ? Infinity : 1
      );
      activeAction.clampWhenFinished = !playbackLoop;
    }
  };

  const resetActiveClip = () => {
    if (activeAction) {
      activeAction.reset().play();
      activeAction.paused = playbackPaused;
    }
  };

  const applyFacialExpression = (
    expression: JointPoseTargets['expression'],
    talkPulse = 0,
    blinkAmt = 0
  ) => {
    if (morphMeshes.length === 0) return;

    const smileTarget = expression === 'happy' ? 0.72 : expression === 'calm' ? 0.16 : 0;
    const concernedTarget = expression === 'concerned' ? 0.65 : 0;
    const focusTarget = expression === 'focused' ? 0.52 : 0;
    const talkTarget = Math.max(0, Math.min(1, talkPulse));
    const blinkTarget = Math.max(0, Math.min(1, blinkAmt));

    for (const { mesh, dict } of morphMeshes) {
      const influences = mesh.morphTargetInfluences;
      if (!influences) continue;
      for (const [name, idx] of Object.entries(dict)) {
        const lower = name.toLowerCase();
        if (lower.includes('smile') || lower.includes('happy') || lower.includes('joy')) {
          influences[idx] = smileTarget;
        } else if (lower.includes('concern') || lower.includes('frown') || lower.includes('sad')) {
          influences[idx] = concernedTarget;
        } else if (lower.includes('focus') || lower.includes('brow') || lower.includes('squint')) {
          influences[idx] = focusTarget;
        } else if (
          lower.includes('jaw') ||
          lower.includes('mouthopen') ||
          lower.includes('mouth_open') ||
          lower.includes('talk')
        ) {
          influences[idx] = talkTarget;
        } else if (lower.includes('blink')) {
          influences[idx] = blinkTarget;
        }
      }
    }
  };

  setMood('idle');

  const dispose = () => {
    mixer?.stopAllAction();
    model.traverse((node) => {
      const mesh = node as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.geometry?.dispose();
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mats) {
          if (!m) continue;
          const std = m as THREE.MeshStandardMaterial;
          std.map?.dispose();
          std.normalMap?.dispose();
          std.roughnessMap?.dispose();
          m.dispose();
        }
      }
    });
  };

  return {
    scene: model,
    mixer,
    clips,
    activeAction,
    capabilities,
    humanoidBones,
    setMood,
    setClipByAliases,
    setPlayback,
    resetActiveClip,
    applyUnifiedJointPose: (pose: JointPoseTargets) =>
      retargetUnifiedPoseToHumanoidBones(humanoidBones, pose),
    applyFacialExpression,
    update: (deltaSec: number) => {
      if (!playbackPaused) {
        mixer?.update(deltaSec);
      }
    },
    dispose,
  };
}
