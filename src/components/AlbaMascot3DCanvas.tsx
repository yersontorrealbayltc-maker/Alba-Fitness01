import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  AlbaCoachMood,
  CameraAnglePreset,
  resolveAlbaMascotPose,
  type JointPoseTargets,
} from '../utils/albaMascotPoses';
import type {
  AlbaRigBackend,
  LoadedAlbaGlbRig,
} from '../utils/albaGlbRigAdapter';
import type { VerifiedExerciseAnimationSpec } from '../utils/albaExerciseAnimations';
import {
  isMobile3DViewport,
  registerActiveWebGLRenderer,
  unregisterActiveWebGLRenderer,
} from '../utils/webglContextGuard';
import { createThreeEquipmentRig, type ThreeEquipmentRig } from '../utils/threeEquipmentRig';
import {
  ANATOMY_MUSCLE_SPOTS_3D,
  loadNormalizedAnatomyBasemesh,
} from '../utils/exercise3DAssets';
import {
  loadAlbaAnatomyCoachAvatar,
  type AlbaAnatomyCoachAvatar,
} from '../utils/albaCoachAnatomyAvatar';
import { COACH_DEFAULT_MAX_FPS } from '../utils/coachAnimationEngine';
import {
  applyExerciseCharacterTransform,
  resolveExerciseAnchorSpec,
} from '../utils/exerciseAnchorSpecs';
import type { MuscleRegionId } from '../utils/routineBuilderUtils';
import type { AlbaMascotCapabilitiesReport } from './AlbaMascot3D';

const MIN_FRAME_INTERVAL_MS = 1000 / COACH_DEFAULT_MAX_FPS;
const _leftHandWorld = new THREE.Vector3();
const _rightHandWorld = new THREE.Vector3();

// Lightweight check for bundled GLB asset without statically pulling GLTFLoader/DRACOLoader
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

function hasConfiguredGlbCandidate(explicitUrl?: string): boolean {
  const manual = (
    explicitUrl ??
    (typeof import.meta !== 'undefined' &&
    import.meta.env &&
    typeof import.meta.env.VITE_ALBA_COACH_GLB_URL === 'string'
      ? import.meta.env.VITE_ALBA_COACH_GLB_URL
      : '')
  ).trim();
  if (manual) return true;
  return Object.keys(BUNDLED_GLB_MODULES).length > 0;
}

export interface AlbaMascot3DCanvasProps {
  slotId: string;
  pose: AlbaCoachMood;
  phase: 0 | 1;
  interactive: boolean;
  compact: boolean;
  glbModelUrl?: string;
  cameraAngle: CameraAnglePreset;
  exerciseSpec: VerifiedExerciseAnimationSpec | null;
  paused: boolean;
  loop: boolean;
  playbackSpeed: number;
  restartSignal: number;
  controlledProgress01: number | null;
  displayMode?: 'exercise' | 'anatomy';
  exerciseName?: string;
  primaryMuscles?: MuscleRegionId[];
  secondaryMuscles?: MuscleRegionId[];
  onPhaseLabelChange?: (label: string) => void;
  onCapabilitiesDetected?: (report: AlbaMascotCapabilitiesReport) => void;
  onWebGLFailed: () => void;
  className?: string;
  ariaLabel: string;
}

function createAlbaBadgeTexture(text = 'ALBA\nFITNESS'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // Torii-barbell icon
    ctx.fillStyle = '#F04E23';
    ctx.fillRect(22, 34, 68, 9);
    ctx.fillRect(32, 43, 8, 44);
    ctx.fillRect(72, 43, 8, 44);
    ctx.fillRect(25, 53, 62, 6);
    // Text
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 34px system-ui, -apple-system, sans-serif';
    const lines = text.split('\n');
    ctx.fillText(lines[0] || 'ALBA', 102, 58);
    ctx.font = 'bold 26px system-ui, -apple-system, sans-serif';
    ctx.fillText(lines[1] || 'FITNESS', 102, 90);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function isSoftwareRenderer(gl: WebGLRenderingContext | WebGL2RenderingContext | null): boolean {
  if (!gl) return false;
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (!ext) return false;
    const rendererStr = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
    return /SwiftShader|llvmpipe|Microsoft Basic Render/i.test(rendererStr);
  } catch {
    return false;
  }
}

function resolveCameraPresetCoordinates(
  angle: CameraAnglePreset,
  compact: boolean
): [number, number, number] {
  const dist = compact ? 2.55 : 3.05;
  switch (angle) {
    case 'front':
      return [0, compact ? 1.2 : 1.15, dist];
    case 'side':
      return [dist, compact ? 1.15 : 1.12, 0.08];
    case 'back':
      return [0, compact ? 1.2 : 1.16, -dist];
    case 'three_quarter':
    default:
      return [compact ? 0.24 : 0.45, compact ? 1.24 : 1.16, compact ? 2.52 : 2.95];
  }
}

export const AlbaMascot3DCanvas: React.FC<AlbaMascot3DCanvasProps> = ({
  slotId,
  pose,
  phase,
  interactive,
  compact,
  glbModelUrl,
  cameraAngle,
  exerciseSpec,
  paused,
  loop,
  playbackSpeed,
  restartSignal,
  controlledProgress01,
  displayMode = 'exercise',
  exerciseName,
  primaryMuscles,
  secondaryMuscles,
  onPhaseLabelChange,
  onCapabilitiesDetected,
  onWebGLFailed,
  className = '',
  ariaLabel,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const poseRef = useRef<AlbaCoachMood>(pose);
  const phaseRef = useRef<0 | 1>(phase);
  const exerciseSpecRef = useRef<VerifiedExerciseAnimationSpec | null>(exerciseSpec);
  const displayModeRef = useRef<'exercise' | 'anatomy'>(displayMode);
  const exerciseNameRef = useRef<string | undefined>(exerciseName);
  const primaryMusclesRef = useRef<MuscleRegionId[]>(primaryMuscles ?? []);
  const secondaryMusclesRef = useRef<MuscleRegionId[]>(secondaryMuscles ?? []);
  const pausedRef = useRef<boolean>(paused);
  const loopRef = useRef<boolean>(loop);
  const speedRef = useRef<number>(playbackSpeed);
  const controlledProgressRef = useRef<number | null>(controlledProgress01);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const glbRigRef = useRef<LoadedAlbaGlbRig | null>(null);
  const cycleElapsedRef = useRef<number>(0);
  const lastPhaseLabelRef = useRef<string>('');
  const onPhaseLabelRef = useRef(onPhaseLabelChange);
  const onCapabilitiesRef = useRef(onCapabilitiesDetected);
  const onWebGLFailedRef = useRef(onWebGLFailed);
  const reducedMotionRef = useRef<boolean>(false);
  const forceRenderRef = useRef<boolean>(true);

  const [rigBackend, setRigBackend] = useState<AlbaRigBackend>('procedural-threejs');

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    reducedMotionRef.current = mq.matches;
    const onChange = (ev: MediaQueryListEvent) => {
      reducedMotionRef.current = ev.matches;
    };
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  useEffect(() => {
    poseRef.current = pose;
    forceRenderRef.current = true;
  }, [pose]);

  useEffect(() => {
    phaseRef.current = phase;
    forceRenderRef.current = true;
  }, [phase]);

  useEffect(() => {
    controlledProgressRef.current = controlledProgress01;
    forceRenderRef.current = true;
  }, [controlledProgress01]);

  useEffect(() => {
    displayModeRef.current = displayMode;
    forceRenderRef.current = true;
  }, [displayMode]);

  useEffect(() => {
    exerciseNameRef.current = exerciseName;
  }, [exerciseName]);

  useEffect(() => {
    primaryMusclesRef.current = primaryMuscles ?? [];
    secondaryMusclesRef.current = secondaryMuscles ?? [];
    forceRenderRef.current = true;
  }, [primaryMuscles, secondaryMuscles]);

  useEffect(() => {
    exerciseSpecRef.current = exerciseSpec;
    cycleElapsedRef.current = 0;
    lastPhaseLabelRef.current = '';
    forceRenderRef.current = true;
    if (glbRigRef.current && exerciseSpec) {
      glbRigRef.current.setClipByAliases(exerciseSpec.clipAliases, { loop: loopRef.current });
    } else if (glbRigRef.current) {
      glbRigRef.current.setMood(poseRef.current);
    }
  }, [exerciseSpec]);

  useEffect(() => {
    pausedRef.current = paused;
    glbRigRef.current?.setPlayback({ paused });
  }, [paused]);

  useEffect(() => {
    loopRef.current = loop;
    glbRigRef.current?.setPlayback({ loop });
  }, [loop]);

  useEffect(() => {
    speedRef.current = playbackSpeed;
    glbRigRef.current?.setPlayback({ speed: playbackSpeed });
  }, [playbackSpeed]);

  useEffect(() => {
    cycleElapsedRef.current = 0;
    glbRigRef.current?.resetActiveClip();
  }, [restartSignal]);

  useEffect(() => {
    onPhaseLabelRef.current = onPhaseLabelChange;
  }, [onPhaseLabelChange]);

  useEffect(() => {
    onCapabilitiesRef.current = onCapabilitiesDetected;
  }, [onCapabilitiesDetected]);

  useEffect(() => {
    onWebGLFailedRef.current = onWebGLFailed;
  }, [onWebGLFailed]);

  useEffect(() => {
    const cam = cameraRef.current;
    if (!cam) return;
    const [x, y, z] = resolveCameraPresetCoordinates(cameraAngle, compact);
    cam.position.set(x, y, z);
    cam.lookAt(0, 0.96, 0);
    if (controlsRef.current) {
      controlsRef.current.target.set(0, 0.96, 0);
      controlsRef.current.update();
    }
    forceRenderRef.current = true;
  }, [cameraAngle, compact]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer | null = null;
    let controls: OrbitControls | null = null;
    let pmremTarget: THREE.WebGLRenderTarget | null = null;
    let glbRig: LoadedAlbaGlbRig | null = null;
    let anatomyCoach: AlbaAnatomyCoachAvatar | null = null;
    let equipmentRig: ThreeEquipmentRig | null = null;
    let anatomyModel: { group: THREE.Group; dispose: () => void } | null = null;
    let anatomyLoading = false;
    let anatomyFailed = false;
    let rafId = 0;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    let disposed = false;
    let resizeObserver: ResizeObserver | null = null;
    let intersectionObserver: IntersectionObserver | null = null;
    let isElementVisible = true;
    let isPageVisible =
      typeof document === 'undefined' ? true : document.visibilityState !== 'hidden';
    let contextLost = false;
    let activeLoopRunning = false;
    let registeredRenderer = false;

    setRigBackend('procedural-threejs');

    const disposableGeometries: THREE.BufferGeometry[] = [];
    const disposableMaterials: THREE.Material[] = [];
    const disposableTextures: THREE.Texture[] = [];

    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      disposableGeometries.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      disposableMaterials.push(m);
      return m;
    };

    const stopLoopImmediately = () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      if (timeoutId) {
        clearTimeout(timeoutId);
        timeoutId = null;
      }
      activeLoopRunning = false;
    };

    let handleContextLost: ((event: Event) => void) | null = null;
    let handleContextRestored: (() => void) | null = null;
    let handleVisibilityChange: (() => void) | null = null;
    let handleControlsChange: (() => void) | null = null;

    const cleanupResources = () => {
      disposed = true;
      stopLoopImmediately();
      intersectionObserver?.disconnect();
      if (typeof document !== 'undefined' && handleVisibilityChange) {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
      if (renderer?.domElement) {
        if (handleContextLost) {
          renderer.domElement.removeEventListener('webglcontextlost', handleContextLost, false);
        }
        if (handleContextRestored) {
          renderer.domElement.removeEventListener(
            'webglcontextrestored',
            handleContextRestored,
            false
          );
        }
      }
      resizeObserver?.disconnect();
      if (controls && handleControlsChange && typeof controls.removeEventListener === 'function') {
        controls.removeEventListener('change', handleControlsChange);
      }
      controls?.dispose();
      controlsRef.current = null;
      cameraRef.current = null;
      glbRigRef.current = null;
      glbRig?.dispose();
      anatomyCoach?.dispose();
      anatomyCoach = null;
      equipmentRig?.dispose();
      anatomyModel?.dispose();
      anatomyModel = null;
      disposableGeometries.forEach((g) => g.dispose());
      disposableMaterials.forEach((m) => m.dispose());
      disposableTextures.forEach((t) => t.dispose());
      pmremTarget?.dispose();
      if (renderer) {
        try {
          renderer.renderLists?.dispose?.();
        } catch {
          // Ignore renderLists disposal errors
        }
        try {
          renderer.dispose();
        } catch {
          // Ignore renderer dispose errors
        }
        try {
          renderer.forceContextLoss();
        } catch {
          // Ignore context loss errors if already lost
        }
        if (renderer.domElement && renderer.domElement.parentNode === container) {
          container.removeChild(renderer.domElement);
        }
      }
      if (registeredRenderer) {
        unregisterActiveWebGLRenderer(slotId);
        registeredRenderer = false;
      }
    };

    try {
      const width = Math.max(container.clientWidth || 160, 56);
      const height = Math.max(container.clientHeight || 160, 56);
      const mobileViewport = isMobile3DViewport();

      renderer = new THREE.WebGLRenderer({
        antialias: !mobileViewport,
        alpha: true,
        powerPreference: compact || mobileViewport ? 'low-power' : 'high-performance',
      });
      registerActiveWebGLRenderer(slotId);
      registeredRenderer = true;

      const gl = renderer.getContext();
      const swRenderer = isSoftwareRenderer(gl);
      const maxDpr = mobileViewport || compact ? 1.5 : 1.75;
      renderer.setPixelRatio(swRenderer ? 1 : Math.min(window.devicePixelRatio || 1, maxDpr));
      renderer.setSize(width, height, false);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;

      const shadowsAllowed = !swRenderer && !compact && !mobileViewport;
      renderer.shadowMap.enabled = shadowsAllowed;
      if (shadowsAllowed) {
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      }

      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.display = 'block';
      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      const scene = new THREE.Scene();

      // Grounded environment reflection (RoomEnvironment)
      const pmrem = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      pmremTarget = pmrem.fromScene(roomEnv, 0.04);
      scene.environment = pmremTarget.texture;
      scene.environmentIntensity = 0.65;
      roomEnv.dispose();
      pmrem.dispose();

      // Studio lighting: warm key + cool rim/hemi
      const hemi = new THREE.HemisphereLight('#F5F7FF', '#23262F', 0.95);
      scene.add(hemi);

      const keyLight = new THREE.DirectionalLight('#FFEAD8', 1.85);
      keyLight.position.set(2.4, 3.8, 3.2);
      if (renderer.shadowMap.enabled) {
        keyLight.castShadow = true;
        keyLight.shadow.mapSize.set(512, 512);
        keyLight.shadow.camera.near = 0.5;
        keyLight.shadow.camera.far = 12;
        keyLight.shadow.bias = -0.0005;
      }
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight('#F04E23', 0.9);
      rimLight.position.set(-2.5, 2.2, -2.5);
      scene.add(rimLight);

      const camera = new THREE.PerspectiveCamera(compact ? 34 : 38, width / height, 0.1, 30);
      const [initCamX, initCamY, initCamZ] = resolveCameraPresetCoordinates(cameraAngle, compact);
      camera.position.set(initCamX, initCamY, initCamZ);
      camera.lookAt(0, 0.96, 0);
      cameraRef.current = camera;

      if (interactive) {
        controls = new OrbitControls(camera, renderer.domElement);
        controls.target.set(0, 0.96, 0);
        controls.enableDamping = true;
        controls.dampingFactor = 0.08;
        controls.enableZoom = false;
        controls.enablePan = false;
        controls.minPolarAngle = Math.PI * 0.2;
        controls.maxPolarAngle = Math.PI * 0.62;
        controls.update();
        if (typeof controls.addEventListener === 'function') {
          handleControlsChange = () => {
            forceRenderRef.current = true;
          };
          controls.addEventListener('change', handleControlsChange);
        }
        controlsRef.current = controls;
      }

      // Materials matching Alba reference turnaround
      const skinMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: '#F0A882',
          roughness: 0.62,
          metalness: 0.02,
        })
      );
      const hairMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: '#4A2C1D',
          roughness: 0.72,
          metalness: 0.05,
        })
      );
      const hoodieMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: '#15181D',
          roughness: 0.82,
          metalness: 0.04,
        })
      );
      const orangeMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: '#F04E23',
          roughness: 0.48,
          metalness: 0.08,
        })
      );
      const joggerMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: '#181B21',
          roughness: 0.85,
          metalness: 0.03,
        })
      );
      const whiteMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: '#F4F4F2',
          roughness: 0.42,
          metalness: 0.05,
        })
      );
      const eyeWhiteMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: '#FFFFFF',
          roughness: 0.2,
        })
      );
      const irisMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: '#3A1F12',
          roughness: 0.15,
        })
      );
      const browMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: '#261812',
          roughness: 0.65,
        })
      );

      const badgeTex = createAlbaBadgeTexture();
      disposableTextures.push(badgeTex);
      const badgeMat = trackMat(
        new THREE.MeshStandardMaterial({
          map: badgeTex,
          transparent: true,
          roughness: 0.4,
        })
      );

      // Grounded training pad at y = 0
      const floorGroup = new THREE.Group();
      const padGeo = trackGeo(new THREE.CylinderGeometry(1.05, 1.1, 0.04, 32));
      const padMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: '#191D24',
          roughness: 0.85,
          metalness: 0.1,
        })
      );
      const padMesh = new THREE.Mesh(padGeo, padMat);
      padMesh.position.y = -0.02;
      padMesh.receiveShadow = shadowsAllowed;
      floorGroup.add(padMesh);

      const ringGeo = trackGeo(new THREE.TorusGeometry(1.03, 0.015, 10, 48));
      const ringMesh = new THREE.Mesh(ringGeo, orangeMat);
      ringMesh.rotation.x = Math.PI / 2;
      ringMesh.position.y = 0.002;
      floorGroup.add(ringMesh);
      scene.add(floorGroup);

      // Procedural fallback character root (active while dressed 3D anatomy coach loads or if GLB unavailable)
      const characterRoot = new THREE.Group();
      scene.add(characterRoot);

      // Load the dressed, vertex-painted, GPU-skinned Alba Fitness 3D Anatomy Coach by default
      if (!hasConfiguredGlbCandidate(glbModelUrl)) {
        onCapabilitiesRef.current?.({
          rigBackend: 'procedural-threejs',
          glbCapabilities: null,
        });
        void loadAlbaAnatomyCoachAvatar({ enableShadows: shadowsAllowed })
          .then((loadedCoach) => {
            if (disposed || glbRig) {
              loadedCoach.dispose();
              return;
            }
            anatomyCoach = loadedCoach;
            loadedCoach.root.visible = displayModeRef.current !== 'anatomy';
            scene.add(loadedCoach.root);
            characterRoot.visible = false;
            setRigBackend('anatomy-coach-3d');
            onCapabilitiesRef.current?.({
              rigBackend: 'anatomy-coach-3d',
              glbCapabilities: null,
            });
          })
          .catch(() => {
            // Keep instant procedural fallback if GLB fetch is unavailable
          });
      } else {
        void import('../utils/albaGlbRigAdapter')
          .then(async ({ resolveConfiguredAlbaGlbUrl, loadAlbaRiggedGlbModel }) => {
            if (disposed) return;
            const resolvedUrl = await resolveConfiguredAlbaGlbUrl(glbModelUrl);
            if (disposed) return;
            if (!resolvedUrl) {
              onCapabilitiesRef.current?.({
                rigBackend: 'procedural-threejs',
                glbCapabilities: null,
              });
              return;
            }
            return loadAlbaRiggedGlbModel(resolvedUrl, {
              enableShadows: renderer?.shadowMap.enabled ?? false,
            })
              .then((loaded) => {
                if (disposed) {
                  loaded.dispose();
                  return;
                }
                glbRig = loaded;
                glbRigRef.current = loaded;
                loaded.setPlayback({
                  paused: pausedRef.current,
                  speed: speedRef.current,
                  loop: loopRef.current,
                });
                const activeSpec = exerciseSpecRef.current;
                if (activeSpec) {
                  const matched = loaded.setClipByAliases(activeSpec.clipAliases, {
                    loop: loopRef.current,
                  });
                  if (matched) {
                    scene.add(loaded.scene);
                    characterRoot.visible = false;
                    setRigBackend('glb-rigged');
                    onCapabilitiesRef.current?.({
                      rigBackend: 'glb-rigged',
                      glbCapabilities: loaded.capabilities,
                    });
                    return;
                  }
                }
                loaded.setMood(poseRef.current);
                scene.add(loaded.scene);
                characterRoot.visible = false;
                setRigBackend('glb-rigged');
                onCapabilitiesRef.current?.({
                  rigBackend: 'glb-rigged',
                  glbCapabilities: loaded.capabilities,
                });
              })
              .catch(() => {
                characterRoot.visible = true;
                setRigBackend('procedural-threejs');
                onCapabilitiesRef.current?.({
                  rigBackend: 'procedural-threejs',
                  glbCapabilities: null,
                });
              });
          })
          .catch(() => {
            onCapabilitiesRef.current?.({
              rigBackend: 'procedural-threejs',
              glbCapabilities: null,
            });
          });
      }

      // Pelvis / Torso Pivot (grounded leg length ~0.78m)
      const pelvisGroup = new THREE.Group();
      pelvisGroup.position.set(0, 0.78, 0);
      characterRoot.add(pelvisGroup);

      const torsoGroup = new THREE.Group();
      pelvisGroup.add(torsoGroup);

      const chestGeo = trackGeo(new THREE.CapsuleGeometry(0.165, 0.24, 10, 20));
      const chestMesh = new THREE.Mesh(chestGeo, hoodieMat);
      chestMesh.position.set(0, 0.25, 0);
      chestMesh.scale.set(1.08, 1, 0.76);
      chestMesh.castShadow = shadowsAllowed;
      torsoGroup.add(chestMesh);

      const zipGeo = trackGeo(new THREE.BoxGeometry(0.014, 0.34, 0.014));
      const zipMesh = new THREE.Mesh(zipGeo, orangeMat);
      zipMesh.position.set(0, 0.22, 0.132);
      torsoGroup.add(zipMesh);

      const chestBadgeGeo = trackGeo(new THREE.PlaneGeometry(0.11, 0.055));
      const chestBadge = new THREE.Mesh(chestBadgeGeo, badgeMat);
      chestBadge.position.set(0.078, 0.31, 0.132);
      torsoGroup.add(chestBadge);

      const backBadgeGeo = trackGeo(new THREE.PlaneGeometry(0.2, 0.1));
      const backBadge = new THREE.Mesh(backBadgeGeo, badgeMat);
      backBadge.position.set(0, 0.28, -0.134);
      backBadge.rotation.y = Math.PI;
      torsoGroup.add(backBadge);

      const collarGeo = trackGeo(new THREE.TorusGeometry(0.125, 0.045, 10, 22));
      const collarMesh = new THREE.Mesh(collarGeo, orangeMat);
      collarMesh.rotation.x = Math.PI / 2 + 0.18;
      collarMesh.position.set(0, 0.44, -0.025);
      collarMesh.castShadow = shadowsAllowed;
      torsoGroup.add(collarMesh);

      const hoodDropGeo = trackGeo(new THREE.SphereGeometry(0.11, 14, 12));
      const hoodDrop = new THREE.Mesh(hoodDropGeo, orangeMat);
      hoodDrop.scale.set(1.05, 0.7, 0.8);
      hoodDrop.position.set(0, 0.4, -0.11);
      torsoGroup.add(hoodDrop);

      const cordGeo = trackGeo(new THREE.CylinderGeometry(0.008, 0.008, 0.14, 8));
      const leftCord = new THREE.Mesh(cordGeo, orangeMat);
      leftCord.position.set(-0.045, 0.35, 0.138);
      const rightCord = new THREE.Mesh(cordGeo, orangeMat);
      rightCord.position.set(0.045, 0.35, 0.138);
      torsoGroup.add(leftCord, rightCord);

      // Head Pivot + Stylized Alba Face & Wavy Brown Hair
      const headPivot = new THREE.Group();
      headPivot.position.set(0, 0.49, 0.01);
      torsoGroup.add(headPivot);

      const headGeo = trackGeo(new THREE.SphereGeometry(0.165, 24, 20));
      const headMesh = new THREE.Mesh(headGeo, skinMat);
      headMesh.scale.set(0.95, 1.03, 0.96);
      headMesh.position.set(0, 0.14, 0);
      headMesh.castShadow = shadowsAllowed;
      headPivot.add(headMesh);

      const earGeo = trackGeo(new THREE.SphereGeometry(0.036, 12, 10));
      const leftEar = new THREE.Mesh(earGeo, skinMat);
      leftEar.position.set(-0.155, 0.135, -0.01);
      const rightEar = new THREE.Mesh(earGeo, skinMat);
      rightEar.position.set(0.155, 0.135, -0.01);
      headPivot.add(leftEar, rightEar);

      const eyeScleraGeo = trackGeo(new THREE.SphereGeometry(0.032, 14, 12));
      const irisGeo = trackGeo(new THREE.SphereGeometry(0.02, 12, 10));
      const leftEye = new THREE.Mesh(eyeScleraGeo, eyeWhiteMat);
      leftEye.position.set(-0.056, 0.15, 0.136);
      leftEye.scale.set(1, 1.15, 0.55);
      const leftIris = new THREE.Mesh(irisGeo, irisMat);
      leftIris.position.set(-0.055, 0.15, 0.15);
      leftIris.scale.set(1, 1.1, 0.5);

      const rightEye = new THREE.Mesh(eyeScleraGeo, eyeWhiteMat);
      rightEye.position.set(0.056, 0.15, 0.136);
      rightEye.scale.set(1, 1.15, 0.55);
      const rightIris = new THREE.Mesh(irisGeo, irisMat);
      rightIris.position.set(0.055, 0.15, 0.15);
      rightIris.scale.set(1, 1.1, 0.5);

      const browGeo = trackGeo(new THREE.BoxGeometry(0.058, 0.015, 0.018));
      const leftBrow = new THREE.Mesh(browGeo, browMat);
      leftBrow.position.set(-0.058, 0.198, 0.145);
      const rightBrow = new THREE.Mesh(browGeo, browMat);
      rightBrow.position.set(0.058, 0.198, 0.145);

      const mouthGeo = trackGeo(new THREE.TorusGeometry(0.028, 0.006, 8, 16, Math.PI));
      const mouthMesh = new THREE.Mesh(mouthGeo, browMat);
      mouthMesh.position.set(0, 0.088, 0.147);
      mouthMesh.rotation.z = Math.PI;

      const noseGeo = trackGeo(new THREE.SphereGeometry(0.02, 10, 10));
      const noseMesh = new THREE.Mesh(noseGeo, skinMat);
      noseMesh.position.set(0, 0.125, 0.162);
      headPivot.add(
        leftEye,
        leftIris,
        rightEye,
        rightIris,
        leftBrow,
        rightBrow,
        mouthMesh,
        noseMesh
      );

      const hairGroup = new THREE.Group();
      headPivot.add(hairGroup);
      const hairBaseGeo = trackGeo(new THREE.SphereGeometry(0.172, 20, 16));
      const hairBase = new THREE.Mesh(hairBaseGeo, hairMat);
      hairBase.position.set(0, 0.185, -0.025);
      hairBase.scale.set(1.02, 0.88, 1.04);
      hairGroup.add(hairBase);

      const tuftGeo = trackGeo(new THREE.ConeGeometry(0.068, 0.14, 10));
      const tuftSpecs: Array<[number, number, number, number, number, number]> = [
        [-0.06, 0.31, 0.04, 0.35, 0, 0.35],
        [0.01, 0.33, 0.03, 0.28, 0.1, -0.15],
        [0.08, 0.3, 0.04, 0.4, -0.1, -0.4],
        [-0.1, 0.26, -0.04, -0.2, 0, 0.7],
        [0.1, 0.26, -0.04, -0.2, 0, -0.7],
        [0.0, 0.25, -0.13, -0.65, 0, 0],
      ];
      for (const [x, y, z, rx, ry, rz] of tuftSpecs) {
        const tuft = new THREE.Mesh(tuftGeo, hairMat);
        tuft.position.set(x, y, z);
        tuft.rotation.set(rx, ry, rz);
        tuft.castShadow = shadowsAllowed;
        hairGroup.add(tuft);
      }

      const buildArm = (side: -1 | 1) => {
        const shoulderPivot = new THREE.Group();
        shoulderPivot.position.set(side * 0.215, 0.38, 0);
        torsoGroup.add(shoulderPivot);

        const upperArmGeo = trackGeo(new THREE.CapsuleGeometry(0.052, 0.18, 8, 14));
        const upperArm = new THREE.Mesh(upperArmGeo, hoodieMat);
        upperArm.position.set(0, -0.12, 0);
        upperArm.castShadow = shadowsAllowed;
        shoulderPivot.add(upperArm);

        const armStripeGeo = trackGeo(new THREE.BoxGeometry(0.016, 0.19, 0.028));
        const armStripe = new THREE.Mesh(armStripeGeo, orangeMat);
        armStripe.position.set(side * 0.048, -0.12, 0);
        shoulderPivot.add(armStripe);

        const elbowPivot = new THREE.Group();
        elbowPivot.position.set(0, -0.24, 0);
        shoulderPivot.add(elbowPivot);

        const forearmGeo = trackGeo(new THREE.CapsuleGeometry(0.043, 0.16, 8, 12));
        const forearm = new THREE.Mesh(forearmGeo, skinMat);
        forearm.position.set(0, -0.1, 0);
        forearm.castShadow = shadowsAllowed;
        elbowPivot.add(forearm);

        const bandGeo = trackGeo(new THREE.CylinderGeometry(0.044, 0.044, 0.032, 14));
        const band = new THREE.Mesh(bandGeo, hoodieMat);
        band.position.set(0, -0.175, 0);
        elbowPivot.add(band);

        const wristPivot = new THREE.Group();
        wristPivot.position.set(0, -0.21, 0);
        elbowPivot.add(wristPivot);

        const handGeo = trackGeo(new THREE.BoxGeometry(0.068, 0.068, 0.036));
        const hand = new THREE.Mesh(handGeo, skinMat);
        hand.position.set(0, -0.02, 0);
        wristPivot.add(hand);

        const thumbGeo = trackGeo(new THREE.CapsuleGeometry(0.014, 0.028, 6, 8));
        const thumb = new THREE.Mesh(thumbGeo, skinMat);
        thumb.position.set(-side * 0.036, -0.015, 0.018);
        thumb.rotation.z = side * 0.45;
        wristPivot.add(thumb);

        return { shoulderPivot, elbowPivot, wristPivot };
      };

      const leftArm = buildArm(-1);
      const rightArm = buildArm(1);

      const buildLeg = (side: -1 | 1) => {
        const hipPivot = new THREE.Group();
        hipPivot.position.set(side * 0.095, 0.02, 0);
        pelvisGroup.add(hipPivot);

        const thighGeo = trackGeo(new THREE.CapsuleGeometry(0.068, 0.25, 8, 14));
        const thigh = new THREE.Mesh(thighGeo, joggerMat);
        thigh.position.set(0, -0.17, 0);
        thigh.castShadow = shadowsAllowed;
        hipPivot.add(thigh);

        const legStripeGeo = trackGeo(new THREE.BoxGeometry(0.016, 0.27, 0.032));
        const thighStripe = new THREE.Mesh(legStripeGeo, orangeMat);
        thighStripe.position.set(side * 0.062, -0.17, 0);
        hipPivot.add(thighStripe);

        const kneePivot = new THREE.Group();
        kneePivot.position.set(0, -0.35, 0);
        hipPivot.add(kneePivot);

        const shinGeo = trackGeo(new THREE.CapsuleGeometry(0.055, 0.24, 8, 14));
        const shin = new THREE.Mesh(shinGeo, joggerMat);
        shin.position.set(0, -0.16, 0);
        shin.castShadow = shadowsAllowed;
        kneePivot.add(shin);

        const shinStripe = new THREE.Mesh(legStripeGeo, orangeMat);
        shinStripe.scale.set(1, 0.85, 1);
        shinStripe.position.set(side * 0.05, -0.16, 0);
        kneePivot.add(shinStripe);

        const footGroup = new THREE.Group();
        footGroup.position.set(0, -0.34, 0.035);
        const soleGeo = trackGeo(new THREE.BoxGeometry(0.105, 0.036, 0.21));
        const sole = new THREE.Mesh(soleGeo, whiteMat);
        sole.position.y = -0.025;
        const upperGeo = trackGeo(new THREE.BoxGeometry(0.095, 0.06, 0.175));
        const upper = new THREE.Mesh(upperGeo, hoodieMat);
        upper.position.set(0, 0.015, -0.008);
        const toeAccentGeo = trackGeo(new THREE.BoxGeometry(0.098, 0.04, 0.065));
        const toeAccent = new THREE.Mesh(toeAccentGeo, orangeMat);
        toeAccent.position.set(0, 0.01, 0.045);
        footGroup.add(sole, upper, toeAccent);
        kneePivot.add(footGroup);

        return { hipPivot, kneePivot, anklePivot: footGroup };
      };

      const leftLeg = buildLeg(-1);
      const rightLeg = buildLeg(1);

      equipmentRig = createThreeEquipmentRig({
        enableGlbAssets: Boolean(exerciseSpecRef.current || interactive),
        enableShadows: shadowsAllowed,
      });
      scene.add(equipmentRig.root);

      // 3D Sculpted Anatomy View (loaded lazily ONLY when user activates "Anatomía 3D")
      const anatomyRoot = new THREE.Group();
      anatomyRoot.name = 'AlbaAnatomy3DRoot';
      anatomyRoot.visible = false;
      scene.add(anatomyRoot);

      const anatomyHighlightsGroup = new THREE.Group();
      anatomyHighlightsGroup.name = 'AlbaAnatomyHighlights';
      anatomyRoot.add(anatomyHighlightsGroup);

      const highlightSphereGeo = trackGeo(new THREE.SphereGeometry(1, 16, 12));
      const primaryHighlightMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xf04e23,
          emissive: 0xf04e23,
          emissiveIntensity: 0.65,
          roughness: 0.35,
          metalness: 0.05,
          transparent: true,
          opacity: 0.72,
          depthWrite: false,
        })
      );
      const secondaryHighlightMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xf59e0b,
          emissive: 0xf59e0b,
          emissiveIntensity: 0.45,
          roughness: 0.4,
          metalness: 0.05,
          transparent: true,
          opacity: 0.5,
          depthWrite: false,
        })
      );

      let lastHighlightSignature = '';
      const syncAnatomyHighlights = () => {
        const primaries = primaryMusclesRef.current;
        const secondaries = secondaryMusclesRef.current;
        const sig = `${primaries.join(',')}|${secondaries.join(',')}`;
        if (sig === lastHighlightSignature) return;
        lastHighlightSignature = sig;

        while (anatomyHighlightsGroup.children.length > 0) {
          anatomyHighlightsGroup.remove(anatomyHighlightsGroup.children[0]);
        }

        const addSpots = (ids: MuscleRegionId[], mat: THREE.MeshStandardMaterial) => {
          for (const id of ids) {
            const spot = ANATOMY_MUSCLE_SPOTS_3D[id];
            if (!spot) continue;
            for (const [px, py, pz] of spot.positions) {
              const marker = new THREE.Mesh(highlightSphereGeo, mat);
              marker.position.set(px, py, pz);
              marker.scale.set(spot.radius[0], spot.radius[1], spot.radius[2]);
              marker.renderOrder = 2;
              anatomyHighlightsGroup.add(marker);
            }
          }
        };

        addSpots(secondaries, secondaryHighlightMat);
        addSpots(primaries, primaryHighlightMat);
      };

      const ensureAnatomyModelLoaded = () => {
        if (anatomyModel || anatomyLoading || anatomyFailed || disposed) return;
        anatomyLoading = true;
        void loadNormalizedAnatomyBasemesh({ enableShadows: shadowsAllowed })
          .then((loaded) => {
            anatomyLoading = false;
            if (disposed) {
              loaded.dispose();
              return;
            }
            anatomyModel = loaded;
            anatomyRoot.add(loaded.group);
          })
          .catch(() => {
            anatomyLoading = false;
            anatomyFailed = true;
          });
      };

      const afterDrawSoftware = (fn: () => void) => {
        if (!renderer) return;
        const gl2 = renderer.getContext() as WebGL2RenderingContext;
        if (typeof gl2?.fenceSync === 'function') {
          const sync = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
          gl2.flush();
          const poll = () => {
            if (disposed || contextLost || !isElementVisible || !isPageVisible) {
              if (sync) gl2.deleteSync(sync);
              activeLoopRunning = false;
              return;
            }
            if (!sync || gl2.getSyncParameter(sync, gl2.SYNC_STATUS) === gl2.SIGNALED) {
              if (sync) gl2.deleteSync(sync);
              rafId = requestAnimationFrame(fn);
            } else {
              timeoutId = setTimeout(poll, 8);
            }
          };
          poll();
        } else {
          timeoutId = setTimeout(() => {
            if (!disposed && !contextLost && isElementVisible && isPageVisible) {
              rafId = requestAnimationFrame(fn);
            } else {
              activeLoopRunning = false;
            }
          }, 33);
        }
      };

      const clock = new THREE.Clock();
      const current: JointPoseTargets = {
        ...resolveAlbaMascotPose(poseRef.current, phaseRef.current),
      };

      const scheduleNextFrame = () => {
        if (disposed || contextLost || !isElementVisible || !isPageVisible) {
          activeLoopRunning = false;
          return;
        }
        activeLoopRunning = true;
        if (swRenderer) {
          afterDrawSoftware(renderFrame);
        } else {
          rafId = requestAnimationFrame(renderFrame);
        }
      };

      let lastRenderedAtMs = 0;

      const renderFrame = () => {
        if (disposed || contextLost || !isElementVisible || !isPageVisible) {
          activeLoopRunning = false;
          return;
        }

        const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
        if (
          !swRenderer &&
          lastRenderedAtMs > 0 &&
          !forceRenderRef.current &&
          nowMs - lastRenderedAtMs < MIN_FRAME_INTERVAL_MS
        ) {
          scheduleNextFrame();
          return;
        }
        forceRenderRef.current = false;
        lastRenderedAtMs = nowMs;

        const dt = Math.min(clock.getDelta(), 0.05);
        const t = clock.elapsedTime;

        const isAnatomyMode = displayModeRef.current === 'anatomy';
        if (isAnatomyMode) {
          ensureAnatomyModelLoaded();
          syncAnatomyHighlights();
          anatomyRoot.visible = true;
          characterRoot.visible = false;
          if (anatomyCoach) anatomyCoach.root.visible = false;
          if (glbRig) glbRig.scene.visible = false;
          if (equipmentRig) equipmentRig.root.visible = false;
          if (!reducedMotionRef.current) {
            primaryHighlightMat.emissiveIntensity = 0.55 + 0.25 * Math.sin(t * 2.4);
          }
          controls?.update();
          renderer?.render(scene, camera);
          scheduleNextFrame();
          return;
        }

        anatomyRoot.visible = false;
        if (glbRig) {
          glbRig.scene.visible = true;
          characterRoot.visible = false;
          if (anatomyCoach) anatomyCoach.root.visible = false;
        } else if (anatomyCoach) {
          anatomyCoach.root.visible = true;
          characterRoot.visible = false;
        } else {
          characterRoot.visible = true;
        }

        const spec = exerciseSpecRef.current;
        let target: JointPoseTargets;
        let phaseLabel = '';
        let currentProgress01 = 0;

        if (spec) {
          const explicitProgress = controlledProgressRef.current;
          if (explicitProgress !== null && explicitProgress !== undefined) {
            currentProgress01 = Math.max(0, Math.min(1, explicitProgress));
          } else if (reducedMotionRef.current) {
            currentProgress01 = 0.5;
          } else {
            const speed = Math.max(0.25, speedRef.current || spec.recommendedSpeed || 1);
            if (!pausedRef.current) {
              cycleElapsedRef.current += dt * speed;
            }
            const duration = Math.max(0.8, spec.cycleDurationSec);
            const rawRatio = cycleElapsedRef.current / duration;
            currentProgress01 = loopRef.current ? rawRatio % 1 : Math.min(0.999, rawRatio);
          }
          const evaluated = spec.evaluatePose(currentProgress01);
          target = evaluated;
          phaseLabel = evaluated.phaseLabel;
        } else {
          target = resolveAlbaMascotPose(poseRef.current, phaseRef.current);
        }

        if (phaseLabel && phaseLabel !== lastPhaseLabelRef.current) {
          lastPhaseLabelRef.current = phaseLabel;
          onPhaseLabelRef.current?.(phaseLabel);
        }

        const blinkCycle = t % 3.9;
        const blinkAmt = blinkCycle > 3.72 ? Math.sin(((blinkCycle - 3.72) / 0.18) * Math.PI) : 0;
        const talkPulse =
          poseRef.current === 'talking'
            ? 0.25 + 0.55 * Math.abs(Math.sin(t * 9.5))
            : target.mouthOpen ?? 0;

        if (glbRig) {
          let matchedClip = false;
          if (spec) {
            const eqStateForAnchor = spec.evaluateEquipment
              ? spec.evaluateEquipment(currentProgress01)
              : null;
            const anchorSpec = resolveExerciseAnchorSpec(
              exerciseNameRef.current || spec.label,
              eqStateForAnchor?.sceneType
            );
            const clipAliases = anchorSpec
              ? [anchorSpec.animationClip, ...spec.clipAliases]
              : spec.clipAliases;
            matchedClip = glbRig.setClipByAliases(clipAliases, { loop: loopRef.current });
            if (matchedClip && anchorSpec) {
              applyExerciseCharacterTransform(glbRig.scene, anchorSpec);
            } else {
              applyExerciseCharacterTransform(glbRig.scene, null);
            }
            if (!matchedClip) {
              glbRig.applyUnifiedJointPose(target);
            }
          } else {
            applyExerciseCharacterTransform(glbRig.scene, null);
            glbRig.setMood(poseRef.current);
          }
          glbRig.applyFacialExpression(target.expression, talkPulse, blinkAmt);
          if (matchedClip || !spec) {
            glbRig.update(dt);
          }
        } else {
          const snapInstant =
            controlledProgressRef.current !== null && controlledProgressRef.current !== undefined;
          const dampSpeed = snapInstant ? 60 : spec ? 18 : 10;
          const d = (a: number, b: number) => THREE.MathUtils.damp(a, b, dampSpeed, dt);
          current.rootY = d(current.rootY, target.rootY);
          current.torsoPitch = d(current.torsoPitch, target.torsoPitch);
          current.torsoRoll = d(current.torsoRoll, target.torsoRoll);
          current.torsoYaw = d(current.torsoYaw, target.torsoYaw);
          current.headPitch = d(current.headPitch, target.headPitch);
          current.headYaw = d(current.headYaw, target.headYaw);
          current.leftShoulderX = d(current.leftShoulderX, target.leftShoulderX);
          current.leftShoulderY = d(current.leftShoulderY ?? 0, target.leftShoulderY ?? 0);
          current.leftShoulderZ = d(current.leftShoulderZ, target.leftShoulderZ);
          current.leftElbowX = d(current.leftElbowX, target.leftElbowX);
          current.leftForearmY = d(current.leftForearmY ?? 0, target.leftForearmY ?? 0);
          current.leftWristZ = d(current.leftWristZ ?? 0, target.leftWristZ ?? 0);
          current.rightShoulderX = d(current.rightShoulderX, target.rightShoulderX);
          current.rightShoulderY = d(current.rightShoulderY ?? 0, target.rightShoulderY ?? 0);
          current.rightShoulderZ = d(current.rightShoulderZ, target.rightShoulderZ);
          current.rightElbowX = d(current.rightElbowX, target.rightElbowX);
          current.rightForearmY = d(current.rightForearmY ?? 0, target.rightForearmY ?? 0);
          current.rightWristZ = d(current.rightWristZ ?? 0, target.rightWristZ ?? 0);
          current.shoulderElevate = d(current.shoulderElevate ?? 0, target.shoulderElevate ?? 0);
          current.shoulderProtract = d(current.shoulderProtract ?? 0, target.shoulderProtract ?? 0);
          current.leftHipX = d(current.leftHipX, target.leftHipX);
          current.leftHipY = d(current.leftHipY ?? 0, target.leftHipY ?? 0);
          current.leftHipZ = d(current.leftHipZ, target.leftHipZ);
          current.leftKneeX = d(current.leftKneeX, target.leftKneeX);
          current.leftAnkleX = d(current.leftAnkleX ?? 0, target.leftAnkleX ?? 0);
          current.leftAnkleZ = d(current.leftAnkleZ ?? 0, target.leftAnkleZ ?? 0);
          current.rightHipX = d(current.rightHipX, target.rightHipX);
          current.rightHipY = d(current.rightHipY ?? 0, target.rightHipY ?? 0);
          current.rightHipZ = d(current.rightHipZ, target.rightHipZ);
          current.rightKneeX = d(current.rightKneeX, target.rightKneeX);
          current.rightAnkleX = d(current.rightAnkleX ?? 0, target.rightAnkleX ?? 0);
          current.rightAnkleZ = d(current.rightAnkleZ ?? 0, target.rightAnkleZ ?? 0);

          const breath = spec ? 0 : Math.sin(t * 2.1) * 0.012;

          if (anatomyCoach) {
            anatomyCoach.applyPose(current, breath, blinkAmt, talkPulse);
            if (equipmentRig) {
              anatomyCoach.getHandWorldPositions(_leftHandWorld, _rightHandWorld);
              const eqState = spec?.evaluateEquipment
                ? spec.evaluateEquipment(currentProgress01)
                : null;
              equipmentRig.update(eqState, _leftHandWorld, _rightHandWorld, exerciseNameRef.current);
            }
          } else {
            pelvisGroup.position.y = 0.78 + current.rootY + breath;
            torsoGroup.rotation.set(current.torsoPitch, current.torsoYaw, current.torsoRoll);
            headPivot.rotation.set(current.headPitch, current.headYaw, 0);

            const elev = current.shoulderElevate ?? 0;
            const protr = current.shoulderProtract ?? 0;
            leftArm.shoulderPivot.position.set(-0.215, 0.38 + elev, protr);
            rightArm.shoulderPivot.position.set(0.215, 0.38 + elev, protr);

            leftArm.shoulderPivot.rotation.set(
              current.leftShoulderX,
              current.leftShoulderY ?? 0,
              current.leftShoulderZ
            );
            leftArm.elbowPivot.rotation.set(current.leftElbowX, current.leftForearmY ?? 0, 0);
            leftArm.wristPivot.rotation.set(0, 0, current.leftWristZ ?? 0);
            rightArm.shoulderPivot.rotation.set(
              current.rightShoulderX,
              current.rightShoulderY ?? 0,
              current.rightShoulderZ
            );
            rightArm.elbowPivot.rotation.set(current.rightElbowX, current.rightForearmY ?? 0, 0);
            rightArm.wristPivot.rotation.set(0, 0, current.rightWristZ ?? 0);

            leftLeg.hipPivot.rotation.set(current.leftHipX, current.leftHipY ?? 0, current.leftHipZ);
            leftLeg.kneePivot.rotation.set(current.leftKneeX, 0, 0);
            leftLeg.anklePivot.rotation.set(current.leftAnkleX ?? 0, 0, current.leftAnkleZ ?? 0);
            rightLeg.hipPivot.rotation.set(
              current.rightHipX,
              current.rightHipY ?? 0,
              current.rightHipZ
            );
            rightLeg.kneePivot.rotation.set(current.rightKneeX, 0, 0);
            rightLeg.anklePivot.rotation.set(current.rightAnkleX ?? 0, 0, current.rightAnkleZ ?? 0);

            if (equipmentRig) {
              characterRoot.updateWorldMatrix(true, true);
              leftArm.wristPivot.getWorldPosition(_leftHandWorld);
              rightArm.wristPivot.getWorldPosition(_rightHandWorld);
              const eqState = spec?.evaluateEquipment
                ? spec.evaluateEquipment(currentProgress01)
                : null;
              equipmentRig.update(eqState, _leftHandWorld, _rightHandWorld, exerciseNameRef.current);
            }

            const eyeScaleY = Math.max(0.14, 1.15 * (1 - blinkAmt * 0.85));
            leftEye.scale.y = eyeScaleY;
            rightEye.scale.y = eyeScaleY;
            leftIris.scale.y = Math.max(0.12, 1.1 * (1 - blinkAmt * 0.85));
            rightIris.scale.y = Math.max(0.12, 1.1 * (1 - blinkAmt * 0.85));

            const browTilt =
              target.expression === 'focused'
                ? 0.16
                : target.expression === 'concerned'
                  ? -0.2
                  : target.expression === 'happy'
                    ? 0.08
                    : 0;
            leftBrow.rotation.z = -browTilt;
            rightBrow.rotation.z = browTilt;
            mouthMesh.rotation.z = target.expression === 'concerned' ? 0 : Math.PI;
            mouthMesh.position.y = target.expression === 'concerned' ? 0.078 : 0.088;
            mouthMesh.scale.y = 1 + talkPulse * 0.85;
          }
        }

        controls?.update();
        renderer?.render(scene, camera);
        scheduleNextFrame();
      };

      const wakeLoopIfNeeded = () => {
        if (!disposed && !contextLost && isElementVisible && isPageVisible && !activeLoopRunning) {
          clock.getDelta();
          lastRenderedAtMs = 0;
          forceRenderRef.current = true;
          scheduleNextFrame();
        }
      };

      handleContextLost = (event: Event) => {
        event.preventDefault();
        contextLost = true;
        stopLoopImmediately();
        onWebGLFailedRef.current();
      };

      handleContextRestored = () => {
        contextLost = false;
        wakeLoopIfNeeded();
      };

      renderer.domElement.addEventListener('webglcontextlost', handleContextLost, false);
      renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored, false);

      if (typeof IntersectionObserver !== 'undefined') {
        intersectionObserver = new IntersectionObserver(
          (entries) => {
            const first = entries[0];
            if (!first) return;
            isElementVisible = first.isIntersecting;
            if (isElementVisible) {
              wakeLoopIfNeeded();
            } else {
              stopLoopImmediately();
            }
          },
          { threshold: 0.05 }
        );
        intersectionObserver.observe(container);
      }

      handleVisibilityChange = () => {
        isPageVisible = document.visibilityState !== 'hidden';
        if (isPageVisible) {
          wakeLoopIfNeeded();
        } else {
          stopLoopImmediately();
        }
      };
      if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', handleVisibilityChange);
      }

      if (isPageVisible) {
        renderFrame();
      }

      if (typeof ResizeObserver !== 'undefined') {
        resizeObserver = new ResizeObserver((entries) => {
          if (!renderer || !container) return;
          const entry = entries[0];
          if (!entry) return;
          const w = Math.max(Math.round(entry.contentRect.width), 56);
          const h = Math.max(Math.round(entry.contentRect.height), 56);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h, false);
        });
        resizeObserver.observe(container);
      }

      return cleanupResources;
    } catch {
      cleanupResources();
      onWebGLFailedRef.current();
    }

    return cleanupResources;
  }, [slotId, interactive, compact, glbModelUrl]);

  return (
    <div
      ref={containerRef}
      data-testid="alba-3d-webgl-canvas"
      data-rig-backend={rigBackend}
      role="img"
      aria-label={ariaLabel}
      className={`relative overflow-hidden rounded-2xl bg-gradient-to-b from-[#171A21] to-[#0D1014] border border-black/[0.08] dark:border-white/[0.08] select-none ${
        interactive ? 'cursor-grab active:cursor-grabbing' : ''
      } ${className}`}
    />
  );
};

export default AlbaMascot3DCanvas;
