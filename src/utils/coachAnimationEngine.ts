import * as THREE from 'three';
import {
  applyExerciseCharacterTransform,
  type ExerciseSpec,
} from './exerciseAnchorSpecs.js';

export const COACH_DEFAULT_MAX_FPS = 30;

export interface ExerciseClip {
  name: string;
  clip: THREE.AnimationClip;
  loop: boolean;
  duration?: number;
}

export interface OptimizeClipOptions {
  /** Tolerance for pruning redundant interior keyframes (default 1e-4). */
  epsilon?: number;
  /** Round timestamps to 1 ms precision for compact keyframe timing (default true). */
  roundTimesMs?: boolean;
}

export interface CoachAnimationEngineOptions {
  /** Maximum animation update rate in FPS to save mobile battery (default 30). */
  maxFps?: number;
  /** Optional custom Draco decoder directory path (defaults to official CDN when Draco is used). */
  dracoDecoderPath?: string;
  /** Optional Basis/KTX2 transcoder directory path; only configured when provided. */
  ktx2TranscoderPath?: string;
  /** Enable shadows on loaded meshes (default false for mobile performance). */
  enableShadows?: boolean;
  /** Optimize loaded animation clips by removing redundant keyframes (default true). */
  optimizeClips?: boolean;
}

function areKeyframeValuesClose(
  values: ArrayLike<number>,
  idxA: number,
  idxB: number,
  stride: number,
  epsilon: number
): boolean {
  const offsetA = idxA * stride;
  const offsetB = idxB * stride;
  for (let c = 0; c < stride; c++) {
    if (Math.abs(values[offsetA + c] - values[offsetB + c]) > epsilon) {
      return false;
    }
  }
  return true;
}

function reconstructTrackWithSameType(
  source: THREE.KeyframeTrack,
  times: number[],
  values: number[]
): THREE.KeyframeTrack {
  const interpolation = source.getInterpolation();
  if (source instanceof THREE.QuaternionKeyframeTrack) {
    return new THREE.QuaternionKeyframeTrack(source.name, times, values, interpolation);
  }
  if (source instanceof THREE.VectorKeyframeTrack) {
    return new THREE.VectorKeyframeTrack(source.name, times, values, interpolation);
  }
  if (source instanceof THREE.NumberKeyframeTrack) {
    return new THREE.NumberKeyframeTrack(source.name, times, values, interpolation);
  }
  if (source instanceof THREE.ColorKeyframeTrack) {
    return new THREE.ColorKeyframeTrack(source.name, times, values, interpolation);
  }
  return source.clone();
}

/**
 * Removes redundant interior keyframes from an AnimationClip while strictly
 * preserving each Three.js KeyframeTrack subclass (Quaternion, Vector, Number, Color)
 * and maintaining exact start/end endpoints for seamless loops.
 */
export function optimizeAnimationClip(
  clip: THREE.AnimationClip,
  options?: OptimizeClipOptions
): THREE.AnimationClip {
  const epsilon = options?.epsilon ?? 1e-4;
  const roundTimesMs = options?.roundTimesMs ?? true;

  const optimizedTracks = clip.tracks.map((track) => {
    if (
      !(
        track instanceof THREE.QuaternionKeyframeTrack ||
        track instanceof THREE.VectorKeyframeTrack ||
        track instanceof THREE.NumberKeyframeTrack ||
        track instanceof THREE.ColorKeyframeTrack
      )
    ) {
      return track.clone();
    }

    const stride = track.getValueSize();
    const keyCount = track.times.length;
    if (keyCount <= 2) {
      const times = Array.from(track.times, (t) =>
        roundTimesMs ? Math.round(t * 1000) / 1000 : t
      );
      const values = Array.from(track.values);
      return reconstructTrackWithSameType(track, times, values);
    }

    const keptTimes: number[] = [];
    const keptValues: number[] = [];
    let lastKeptIndex = 0;

    const pushKey = (index: number) => {
      const rawTime = track.times[index];
      keptTimes.push(roundTimesMs ? Math.round(rawTime * 1000) / 1000 : rawTime);
      const offset = index * stride;
      for (let c = 0; c < stride; c++) {
        keptValues.push(track.values[offset + c]);
      }
      lastKeptIndex = index;
    };

    // Always keep first keyframe
    pushKey(0);

    // Keep interior keyframes only when they differ from either the last kept keyframe
    // or the immediate next keyframe (so plateaus keep their entry and exit knees).
    for (let i = 1; i < keyCount - 1; i++) {
      const sameAsPrev = areKeyframeValuesClose(track.values, lastKeptIndex, i, stride, epsilon);
      const sameAsNext = areKeyframeValuesClose(track.values, i, i + 1, stride, epsilon);
      if (!(sameAsPrev && sameAsNext)) {
        pushKey(i);
      }
    }

    // Always keep final keyframe to preserve clip duration and loop alignment
    pushKey(keyCount - 1);

    return reconstructTrackWithSameType(track, keptTimes, keptValues);
  });

  return new THREE.AnimationClip(clip.name, clip.duration, optimizedTracks, clip.blendMode);
}

/**
 * Safely disposes all geometries, materials, and PBR textures inside a Three.js Object3D tree.
 */
export function disposeObject3DResources(root: THREE.Object3D): void {
  const textureKeys = [
    'map',
    'normalMap',
    'roughnessMap',
    'metalnessMap',
    'emissiveMap',
    'aoMap',
    'alphaMap',
    'bumpMap',
    'lightMap',
  ] as const;

  root.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry?.dispose();
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of materials) {
      if (!mat) continue;
      const record = mat as unknown as Record<string, unknown>;
      for (const key of textureKeys) {
        const tex = record[key];
        if (tex && typeof (tex as { dispose?: () => void }).dispose === 'function') {
          (tex as { dispose: () => void }).dispose();
        }
      }
      mat.dispose();
    }
  });
}

/**
 * Lightweight, mobile-friendly 3D Coach animation engine with:
 * - Configurable 30 FPS update limiter to save battery and GPU heat
 * - Lazy Draco + optional KTX2 loader integration (zero initial bundle overhead)
 * - Keyframe deduplication via optimizeAnimationClip
 * - Smooth crossFadeTo transitions between exercise clips
 * - Automatic visibility pause and thorough GPU resource disposal
 */
export class CoachAnimationEngine {
  public mixer: THREE.AnimationMixer | null = null;
  public model: THREE.Object3D | null = null;
  public actions: Map<string, THREE.AnimationAction> = new Map();
  public currentAction: THREE.AnimationAction | null = null;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly maxFps: number;
  private readonly minFrameIntervalMs: number;
  private readonly dracoDecoderPath: string;
  private readonly ktx2TranscoderPath?: string;
  private readonly enableShadows: boolean;
  private readonly shouldOptimizeClips: boolean;

  private lastUpdateMs = 0;
  private isVisible = true;
  private disposed = false;
  private dracoLoader: { dispose: () => void } | null = null;
  private ktx2Loader: { dispose: () => void } | null = null;

  constructor(renderer: THREE.WebGLRenderer, options?: CoachAnimationEngineOptions) {
    this.renderer = renderer;
    this.maxFps = Math.max(1, options?.maxFps ?? COACH_DEFAULT_MAX_FPS);
    this.minFrameIntervalMs = 1000 / this.maxFps;
    this.dracoDecoderPath =
      options?.dracoDecoderPath ?? 'https://www.gstatic.com/draco/versioned/decoders/1.5.7/';
    this.ktx2TranscoderPath = options?.ktx2TranscoderPath;
    this.enableShadows = Boolean(options?.enableShadows);
    this.shouldOptimizeClips = options?.optimizeClips ?? true;
  }

  public async loadCoachModel(url: string): Promise<THREE.Object3D> {
    const cleanUrl = (url || '').trim();
    if (!cleanUrl) {
      throw new Error('CoachAnimationEngine: missing model URL.');
    }

    const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
    const loader = new GLTFLoader();

    try {
      const { DRACOLoader } = await import('three/examples/jsm/loaders/DRACOLoader.js');
      const draco = new DRACOLoader();
      draco.setDecoderPath(this.dracoDecoderPath);
      loader.setDRACOLoader(draco);
      this.dracoLoader = draco;
    } catch {
      this.dracoLoader = null;
    }

    if (this.ktx2TranscoderPath) {
      try {
        const { KTX2Loader } = await import('three/examples/jsm/loaders/KTX2Loader.js');
        const ktx2 = new KTX2Loader();
        ktx2.setTranscoderPath(this.ktx2TranscoderPath);
        ktx2.detectSupport(this.renderer);
        loader.setKTX2Loader(ktx2);
        this.ktx2Loader = ktx2;
      } catch {
        this.ktx2Loader = null;
      }
    }

    const gltf = await loader.loadAsync(cleanUrl);
    return this.attachPreloadedModel(gltf.scene, gltf.animations || []);
  }

  public attachPreloadedModel(
    model: THREE.Object3D,
    clips: THREE.AnimationClip[]
  ): THREE.Object3D {
    if (this.model && this.model !== model) {
      this.mixer?.stopAllAction();
      this.mixer?.uncacheRoot(this.model);
      disposeObject3DResources(this.model);
    }

    this.model = model;
    this.actions.clear();
    this.currentAction = null;

    model.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.castShadow = this.enableShadows;
        mesh.receiveShadow = this.enableShadows;
        mesh.frustumCulled = true;
      }
    });

    this.mixer = new THREE.AnimationMixer(model);
    this.mixer.timeScale = this.isVisible ? 1 : 0;

    for (const rawClip of clips) {
      this.registerClip({ name: rawClip.name, clip: rawClip, loop: true });
    }

    return model;
  }

  public registerClip(entry: ExerciseClip): THREE.AnimationAction | null {
    if (!this.mixer || this.disposed) return null;
    const optimized = this.shouldOptimizeClips ? optimizeAnimationClip(entry.clip) : entry.clip;
    if (typeof entry.duration === 'number' && entry.duration > 0) {
      optimized.duration = entry.duration;
    }
    const action = this.mixer.clipAction(optimized);
    action.setLoop(entry.loop ? THREE.LoopRepeat : THREE.LoopOnce, entry.loop ? Infinity : 1);
    action.clampWhenFinished = !entry.loop;
    this.actions.set(entry.name || optimized.name, action);
    return action;
  }

  public getClipNames(): string[] {
    return Array.from(this.actions.keys());
  }

  public playExercise(exerciseName: string, fadeDuration = 0.25): boolean {
    if (!this.mixer || this.disposed) return false;

    let nextAction = this.actions.get(exerciseName);
    if (!nextAction) {
      const targetLower = exerciseName.toLowerCase();
      for (const [name, action] of this.actions.entries()) {
        if (name.toLowerCase() === targetLower || name.toLowerCase().includes(targetLower)) {
          nextAction = action;
          break;
        }
      }
    }

    if (!nextAction) return false;
    if (this.currentAction === nextAction) return true;

    nextAction.reset();
    nextAction.setEffectiveWeight(1);
    nextAction.play();

    if (this.currentAction) {
      this.currentAction.crossFadeTo(nextAction, Math.max(0, fadeDuration), true);
    }

    this.currentAction = nextAction;
    return true;
  }

  /**
   * Aligns the loaded coach model using an ExerciseSpec's `characterTransform`
   * and smoothly transitions to its declared `animationClip`.
   */
  public applyExerciseSpec(spec: ExerciseSpec, fadeDuration = 0.25): boolean {
    if (this.model) {
      applyExerciseCharacterTransform(this.model, spec);
    }
    return this.playExercise(spec.animationClip, fadeDuration);
  }

  /**
   * Advances the animation mixer while enforcing the configured FPS cap (default 30 FPS).
   * Returns true if an update step was executed, false if throttled or paused.
   */
  public update(nowMs?: number): boolean {
    if (!this.isVisible || !this.mixer || this.disposed) return false;

    const currentMs =
      typeof nowMs === 'number'
        ? nowMs
        : typeof performance !== 'undefined'
          ? performance.now()
          : Date.now();

    if (this.lastUpdateMs > 0) {
      const elapsedMs = currentMs - this.lastUpdateMs;
      if (elapsedMs < this.minFrameIntervalMs) {
        return false;
      }
      const deltaSec = Math.min(Math.max(elapsedMs / 1000, 0), 0.1);
      this.lastUpdateMs = currentMs;
      this.mixer.update(deltaSec);
      return true;
    }

    this.lastUpdateMs = currentMs;
    this.mixer.update(0);
    return true;
  }

  public setVisible(visible: boolean): void {
    this.isVisible = visible;
    if (this.mixer) {
      this.mixer.timeScale = visible ? 1 : 0;
    }
    if (visible) {
      // Reset timestamp so resuming after being hidden does not jump forward
      this.lastUpdateMs = 0;
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.mixer?.stopAllAction();
    if (this.model) {
      this.mixer?.uncacheRoot(this.model);
      disposeObject3DResources(this.model);
    }
    this.actions.clear();
    this.currentAction = null;
    this.mixer = null;
    this.model = null;
    this.dracoLoader?.dispose();
    this.dracoLoader = null;
    this.ktx2Loader?.dispose();
    this.ktx2Loader = null;
  }
}
