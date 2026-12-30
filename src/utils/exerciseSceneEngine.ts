import * as THREE from 'three';
import {
  COACH_DEFAULT_MAX_FPS,
  disposeObject3DResources,
  optimizeAnimationClip,
} from './coachAnimationEngine.js';
import {
  EXERCISE_3D_MODELS,
  extractNormalizedSubNode,
  normalizeGlbObjectToBounds,
  placeOnFloor,
} from './exercise3DAssets.js';
import { getExerciseSceneEntry } from '../engine/exerciseScenes.js';
import { applyEquipmentRules, type EquipmentRuleType } from '../engine/equipmentRules.js';
import { resolveBiomechanicalBrainSpec } from './biomechanicalBrain.js';
import {
  OPEN_HUMANOID_BONE_ALIASES,
  type OpenHumanoidBoneKey,
} from './openSourceExerciseReferenceAdapter.js';
import {
  applyExerciseCharacterTransform,
  EXERCISES,
  resolveCoachBoneNameForAnchor,
  resolveExerciseAnchorSpec,
  type AnchorBoneId,
  type ExerciseSpec,
} from './exerciseAnchorSpecs.js';

const ANCHOR_TO_OPEN_HUMANOID_KEY: Record<AnchorBoneId, OpenHumanoidBoneKey> = {
  'hand.L': 'leftHand',
  'hand.R': 'rightHand',
  'foot.L': 'leftFoot',
  'foot.R': 'rightFoot',
  hips: 'hips',
  spine: 'spine',
  head: 'head',
};

export interface ExerciseSceneEngineOptions {
  /** Target standing character height in meters (default 1.75 m, grounded at y = 0). */
  targetCharacterHeightMeters?: number;
  /** Maximum update rate in FPS to save mobile battery (default 30). */
  maxFps?: number;
  /** Optional Draco decoder directory path (defaults to official CDN when needed). */
  dracoDecoderPath?: string;
  /** Optional KTX2/Basis transcoder path (enabled only when provided). */
  ktx2TranscoderPath?: string;
  /** Enable mesh shadow casting/receiving (default false for mobile performance). */
  enableShadows?: boolean;
  /** Anchor IK blend factor per frame in [0, 1] (default 0.35). */
  anchorBlendFactor?: number;
}

// Module-scope scratch math helpers (ZERO GC allocations inside per-frame update/IK loop)
const _up = new THREE.Vector3(0, 1, 0);
const _targetWorld = new THREE.Vector3();
const _parentWorld = new THREE.Vector3();
const _direction = new THREE.Vector3();
const _targetWorldQuat = new THREE.Quaternion();
const _parentWorldQuatInv = new THREE.Quaternion();
const _targetLocalQuat = new THREE.Quaternion();
const _leftAnchor = new THREE.Vector3();
const _rightAnchor = new THREE.Vector3();

/**
 * Modular 3D Exercise Scene Engine that:
 * - Loads and normalizes a single character model once (grounded at y = 0, facing +Z)
 * - Loads ONLY the active exercise's gym machine and free weight on demand, disposing previous ones
 * - Extracts individual sub-nodes cleanly from multi-machine GLB packs (zero 404s)
 * - Applies ExerciseSpec characterTransform, smooth clip crossfades, and parent-local bone anchor IK
 * - Caps updates at 30 FPS by default and frees all GPU geometries, materials, and textures on dispose
 */
export class ExerciseSceneEngine {
  public readonly scene = new THREE.Scene();

  private readonly renderer: THREE.WebGLRenderer;
  private readonly characterUrl: string;
  private readonly targetCharacterHeight: number;
  private readonly minFrameIntervalMs: number;
  private readonly dracoDecoderPath: string;
  private readonly ktx2TranscoderPath?: string;
  private readonly enableShadows: boolean;
  private readonly anchorBlendFactor: number;

  private loaderPromise: Promise<{
    loadAsync: (url: string) => Promise<{
      scene: THREE.Group;
      animations: THREE.AnimationClip[];
    }>;
  }> | null = null;
  private dracoLoader: { dispose: () => void } | null = null;
  private ktx2Loader: { dispose: () => void } | null = null;

  private characterRoot: THREE.Object3D | null = null;
  private machineRoot: THREE.Group | null = null;
  private weightRoot: THREE.Group | null = null;
  private mixer: THREE.AnimationMixer | null = null;
  private currentAction: THREE.AnimationAction | null = null;
  private clips = new Map<string, THREE.AnimationClip>();
  private boneMap = new Map<string, THREE.Bone>();
  private boneMapLower = new Map<string, THREE.Bone>();
  private currentSpec: ExerciseSpec | null = null;
  private pendingValidationNotice: string | null = null;

  private selectionToken = 0;
  private isVisible = true;
  private lastUpdateMs = 0;
  private disposed = false;

  constructor(
    renderer: THREE.WebGLRenderer,
    characterUrl: string = EXERCISE_3D_MODELS.anatomyBasemesh.url,
    options?: ExerciseSceneEngineOptions
  ) {
    this.renderer = renderer;
    this.characterUrl = characterUrl;
    this.targetCharacterHeight = options?.targetCharacterHeightMeters ?? 1.75;
    const maxFps = Math.max(1, options?.maxFps ?? COACH_DEFAULT_MAX_FPS);
    this.minFrameIntervalMs = 1000 / maxFps;
    this.dracoDecoderPath =
      options?.dracoDecoderPath ?? 'https://www.gstatic.com/draco/versioned/decoders/1.5.7/';
    this.ktx2TranscoderPath = options?.ktx2TranscoderPath;
    this.enableShadows = Boolean(options?.enableShadows);
    this.anchorBlendFactor = Math.max(0, Math.min(1, options?.anchorBlendFactor ?? 0.35));
  }

  public get activeSpec(): ExerciseSpec | null {
    return this.currentSpec;
  }

  public get validationNotice(): string | null {
    return this.pendingValidationNotice;
  }

  public get character(): THREE.Object3D | null {
    return this.characterRoot;
  }

  public get machine(): THREE.Group | null {
    return this.machineRoot;
  }

  public get weight(): THREE.Group | null {
    return this.weightRoot;
  }

  private async getLoader() {
    if (this.loaderPromise) return this.loaderPromise;

    this.loaderPromise = (async () => {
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

      return loader;
    })();

    return this.loaderPromise;
  }

  /** Carga una sola vez el personaje normalizado (pies en y=0, mirando +Z). */
  public async loadCharacter(): Promise<THREE.Object3D> {
    const loader = await this.getLoader();
    const gltf = await loader.loadAsync(this.characterUrl);
    return this.attachCharacter(gltf.scene, gltf.animations || []);
  }

  /** Permite inyectar un personaje ya cargado (ej. Coach 3D de Alba o pruebas unitarias). */
  public attachCharacter(
    root: THREE.Object3D,
    animations: THREE.AnimationClip[] = []
  ): THREE.Object3D {
    if (this.characterRoot && this.characterRoot !== root) {
      this.mixer?.stopAllAction();
      this.mixer?.uncacheRoot(this.characterRoot);
      this.clearGroup(this.characterRoot);
    }

    this.characterRoot = root;
    this.normalizeCharacter(this.characterRoot);
    this.configureMeshes(this.characterRoot);

    this.clips.clear();
    for (const rawClip of animations) {
      const optimized = optimizeAnimationClip(rawClip);
      this.clips.set(optimized.name, optimized);
    }

    this.mixer = new THREE.AnimationMixer(this.characterRoot);
    this.mixer.timeScale = this.isVisible ? 1 : 0;
    this.currentAction = null;

    this.boneMap.clear();
    this.boneMapLower.clear();
    this.characterRoot.traverse((obj) => {
      if ((obj as THREE.Bone).isBone && obj.name) {
        this.boneMap.set(obj.name, obj as THREE.Bone);
        this.boneMapLower.set(obj.name.toLowerCase(), obj as THREE.Bone);
      }
    });

    this.scene.add(this.characterRoot);
    return this.characterRoot;
  }

  /** Escala el personaje a `targetCharacterHeight` (1.75 m por defecto) y apoya los pies en y=0. */
  private normalizeCharacter(root: THREE.Object3D): void {
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root);
    if (box.isEmpty()) return;

    const size = new THREE.Vector3();
    box.getSize(size);
    if (size.y > 1e-4) {
      const scale = this.targetCharacterHeight / size.y;
      root.scale.setScalar(scale);
    }

    root.updateMatrixWorld(true);
    const box2 = new THREE.Box3().setFromObject(root);
    const center = new THREE.Vector3();
    box2.getCenter(center);
    root.position.x -= center.x;
    root.position.z -= center.z;
    root.position.y -= box2.min.y;
  }

  private configureMeshes(root: THREE.Object3D): void {
    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.frustumCulled = true;
        mesh.castShadow = this.enableShadows;
        mesh.receiveShadow = this.enableShadows;
      }
    });
  }

  /** Carga SOLO la máquina y el peso libre del ejercicio actual y libera los anteriores. */
  public async selectExercise(
    exerciseIdOrName: string,
    options?: { skipAssetLoading?: boolean; fadeDuration?: number }
  ): Promise<ExerciseSpec> {
    const directSpec = EXERCISES.find((e) => e.id === exerciseIdOrName) ?? null;
    const brainSpec = resolveBiomechanicalBrainSpec({
      exerciseName: directSpec?.name ?? exerciseIdOrName,
    });

    if (
      !directSpec &&
      (brainSpec.validationStatus !== 'validated' ||
        brainSpec.openReference?.agreement === 'pending_technical_validation' ||
        brainSpec.openReference?.agreement === 'conflict_detected')
    ) {
      this.clearGroup(this.machineRoot);
      this.machineRoot = null;
      this.clearGroup(this.weightRoot);
      this.weightRoot = null;
      this.currentSpec = null;
      const baseNotice =
        brainSpec.validationNotice ||
        'Pendiente de validación técnica: sin referencia biomecánica verificada para animación 3D.';
      this.pendingValidationNotice = `Ejercicio no encontrado en el catálogo (${exerciseIdOrName}). ${baseNotice}`;
      throw new Error(this.pendingValidationNotice);
    }

    const spec =
      directSpec ?? resolveExerciseAnchorSpec(exerciseIdOrName, brainSpec.equipment.sceneType);
    if (!spec) {
      this.clearGroup(this.machineRoot);
      this.machineRoot = null;
      this.clearGroup(this.weightRoot);
      this.weightRoot = null;
      this.currentSpec = null;
      this.pendingValidationNotice = `Pendiente de validación técnica: sin anclajes 3D verificados para ${exerciseIdOrName}.`;
      throw new Error(this.pendingValidationNotice);
    }

    this.pendingValidationNotice = null;
    const token = ++this.selectionToken;
    const enrichedSpec: ExerciseSpec = {
      ...spec,
      clipAliases: Array.from(
        new Set([
          spec.animationClip,
          ...(spec.clipAliases ?? []),
          ...(brainSpec.openReference?.glbClipAliases ?? []),
        ])
      ),
    };
    this.currentSpec = enrichedSpec;

    // 1) Liberar máquina y peso libre previos inmediatamente
    this.clearGroup(this.machineRoot);
    this.machineRoot = null;
    this.clearGroup(this.weightRoot);
    this.weightRoot = null;

    if (!options?.skipAssetLoading) {
      const loader = await this.getLoader();

      // 2) Cargar UNA sola máquina correspondiente (si existe) y apoyarla en el suelo
      const sceneEntry = getExerciseSceneEntry(spec.id);
      if (spec.machineUrl) {
        const machineGltf = await loader.loadAsync(spec.machineUrl);
        if (this.disposed || token !== this.selectionToken) {
          disposeObject3DResources(machineGltf.scene);
          return spec;
        }
        const extracted = extractNormalizedSubNode(
          machineGltf.scene,
          sceneEntry?.machineNodeName ?? spec.machineNodeName
        );
        this.configureMeshes(extracted);
        this.machineRoot = normalizeGlbObjectToBounds(extracted, {
          targetHeightMeters: sceneEntry?.machineHeightMeters ?? 1.45,
          anchorMode: 'ground',
          rotationY: sceneEntry?.machineRotationY ?? 0,
          offset: sceneEntry ? [...sceneEntry.machineOffset] : [0, 0, 0],
        });
        placeOnFloor(this.machineRoot);
        this.scene.add(this.machineRoot);
      }

      // 3) Cargar peso libre (barra/mancuerna) si aplica
      if (spec.freeWeightUrl) {
        const weightGltf = await loader.loadAsync(spec.freeWeightUrl);
        if (this.disposed || token !== this.selectionToken) {
          disposeObject3DResources(weightGltf.scene);
          return spec;
        }
        const extracted = extractNormalizedSubNode(weightGltf.scene, spec.freeWeightNodeName);
        this.configureMeshes(extracted);
        this.weightRoot = normalizeGlbObjectToBounds(extracted, {
          targetWidthMeters: spec.freeWeightNodeName?.includes('Barbell') ? 1.56 : 0.34,
          anchorMode: 'center',
          rotationY: Math.PI / 2,
        });
        this.positionWeightAtAnchors(this.weightRoot, spec);
        this.scene.add(this.weightRoot);
      }
    }

    // 4) Aplicar reglas estrictas de equipo (oculta barras en mancuernas y viceversa)
    const ruleType: EquipmentRuleType =
      enrichedSpec.equipmentRuleType ??
      (enrichedSpec.freeWeightNodeName?.toLowerCase().includes('barbell')
        ? 'barbell'
        : enrichedSpec.freeWeightNodeName?.toLowerCase().startsWith('bases1_d_')
          ? 'dumbbell'
          : enrichedSpec.machineUrl
            ? 'machine'
            : 'bodyweight');
    applyEquipmentRules(this.scene, ruleType);

    // 5) Alinear personaje con la máquina mediante characterTransform
    if (this.characterRoot) {
      applyExerciseCharacterTransform(this.characterRoot, enrichedSpec);
    }

    // 6) Reproducir clip del ejercicio con crossfade suave (soportando alias OpenGym3D/free-exercise-db)
    if (this.mixer) {
      const clip = this.findClipForSpec(enrichedSpec);
      if (clip) {
        const nextAction = this.mixer.clipAction(clip);
        nextAction.reset();
        nextAction.setEffectiveWeight(1);
        nextAction.play();
        if (this.currentAction && this.currentAction !== nextAction) {
          this.currentAction.crossFadeTo(nextAction, options?.fadeDuration ?? 0.25, true);
        }
        this.currentAction = nextAction;
      }
    }

    // 7) Aplicar IK a los anclajes declarados
    this.applyAnchors(enrichedSpec);
    return enrichedSpec;
  }

  private findClipForSpec(spec: ExerciseSpec): THREE.AnimationClip | null {
    const candidates = Array.from(new Set([spec.animationClip, ...(spec.clipAliases ?? [])]));
    for (const candidate of candidates) {
      const exact = this.clips.get(candidate);
      if (exact) return exact;
    }
    for (const candidate of candidates) {
      const targetLower = candidate.toLowerCase();
      for (const [name, clip] of this.clips.entries()) {
        const lower = name.toLowerCase();
        if (lower === targetLower || lower.includes(targetLower)) {
          return clip;
        }
      }
    }
    return null;
  }

  private positionWeightAtAnchors(group: THREE.Group, spec: ExerciseSpec): void {
    const leftHand = spec.anchorMap.find((a) => a.bone === 'hand.L');
    const rightHand = spec.anchorMap.find((a) => a.bone === 'hand.R');
    if (leftHand && rightHand) {
      _leftAnchor.set(...leftHand.position);
      _rightAnchor.set(...rightHand.position);
      group.position.addVectors(_leftAnchor, _rightAnchor).multiplyScalar(0.5);
    } else if (leftHand) {
      group.position.set(...leftHand.position);
    } else if (rightHand) {
      group.position.set(...rightHand.position);
    }
  }

  private resolveBone(anchorBone: ExerciseSpec['anchorMap'][number]['bone']): THREE.Bone | null {
    const direct = this.boneMap.get(anchorBone);
    if (direct) return direct;
    const coachName = resolveCoachBoneNameForAnchor(anchorBone);
    const byCoach = this.boneMap.get(coachName);
    if (byCoach) return byCoach;
    const openKey = ANCHOR_TO_OPEN_HUMANOID_KEY[anchorBone];
    for (const alias of OPEN_HUMANOID_BONE_ALIASES[openKey]) {
      const found = this.boneMapLower.get(alias);
      if (found) return found;
    }
    return null;
  }

  /**
   * Aplica IK ligero por hueso en espacio local del padre (cero asignaciones de memoria por frame),
   * orientando suavemente cada hueso hacia su punto de anclaje declarado en la máquina.
   */
  public applyAnchors(spec: ExerciseSpec): number {
    if (!this.characterRoot) return 0;
    this.characterRoot.updateMatrixWorld(true);
    let adjustedCount = 0;

    for (const anchor of spec.anchorMap) {
      const bone = this.resolveBone(anchor.bone);
      if (!bone || !bone.parent) continue;

      _targetWorld.set(anchor.position[0], anchor.position[1], anchor.position[2]);
      if (this.machineRoot) {
        _targetWorld.applyMatrix4(this.machineRoot.matrixWorld);
      }

      bone.parent.getWorldPosition(_parentWorld);
      _direction.subVectors(_targetWorld, _parentWorld);
      if (_direction.lengthSq() < 1e-8) continue;
      _direction.normalize();

      // Convertir la rotación objetivo de espacio mundo al espacio local del hueso padre
      _targetWorldQuat.setFromUnitVectors(_up, _direction);
      bone.parent.getWorldQuaternion(_parentWorldQuatInv);
      _parentWorldQuatInv.invert();
      _targetLocalQuat.copy(_parentWorldQuatInv).multiply(_targetWorldQuat);

      bone.quaternion.slerp(_targetLocalQuat, this.anchorBlendFactor);
      adjustedCount += 1;
    }

    return adjustedCount;
  }

  public setVisible(visible: boolean): void {
    this.isVisible = visible;
    if (this.mixer) {
      this.mixer.timeScale = visible ? 1 : 0;
    }
    if (visible) {
      this.lastUpdateMs = 0;
    }
  }

  /**
   * Actualiza animaciones e IK respetando visibilidad y el límite de 30 FPS cuando se pasa `nowMs`
   * (o avanza por `deltaSec` directo si el llamador ya controla su propio reloj de 30 FPS).
   */
  public update(deltaSec?: number, nowMs?: number): boolean {
    if (this.disposed || !this.isVisible) return false;

    let dt = deltaSec;
    if (typeof dt !== 'number') {
      const currentMs =
        typeof nowMs === 'number'
          ? nowMs
          : typeof performance !== 'undefined'
            ? performance.now()
            : Date.now();
      if (this.lastUpdateMs > 0) {
        const elapsedMs = currentMs - this.lastUpdateMs;
        if (elapsedMs < this.minFrameIntervalMs) return false;
        dt = Math.min(Math.max(elapsedMs / 1000, 0), 0.1);
      } else {
        dt = 0;
      }
      this.lastUpdateMs = currentMs;
    }

    this.mixer?.update(Math.min(Math.max(dt, 0), 0.1));
    if (this.currentSpec) {
      this.applyAnchors(this.currentSpec);
    }
    return true;
  }

  private clearGroup(group: THREE.Object3D | null): void {
    if (!group) return;
    disposeObject3DResources(group);
    this.scene.remove(group);
  }

  public dispose(): void {
    this.disposed = true;
    this.selectionToken += 1;
    this.mixer?.stopAllAction();
    if (this.characterRoot) {
      this.mixer?.uncacheRoot(this.characterRoot);
    }
    this.clearGroup(this.machineRoot);
    this.machineRoot = null;
    this.clearGroup(this.weightRoot);
    this.weightRoot = null;
    this.clearGroup(this.characterRoot);
    this.characterRoot = null;
    this.clips.clear();
    this.boneMap.clear();
    this.boneMapLower.clear();
    this.currentAction = null;
    this.mixer = null;
    this.currentSpec = null;
    this.pendingValidationNotice = null;
    this.dracoLoader?.dispose();
    this.dracoLoader = null;
    this.ktx2Loader?.dispose();
    this.ktx2Loader = null;
  }
}
