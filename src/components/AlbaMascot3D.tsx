import React, { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import type { AlbaCoachMood, CameraAnglePreset } from '../utils/albaMascotPoses';
import type { AlbaGlbCapabilities, AlbaRigBackend } from '../utils/albaGlbRigAdapter';
import type { VerifiedExerciseAnimationSpec } from '../utils/albaExerciseAnimations';
import type { MuscleRegionId } from '../utils/routineBuilderUtils';
import { acquireWebGLSlot } from '../utils/webglContextGuard';
import { useLightModeSettings } from '../utils/lightModePreference';
import albaMascotFront from '../assets/images/alba_mascot_front.png';

const AlbaMascot3DCanvas = lazy(() =>
  import('./AlbaMascot3DCanvas').then((m) => ({ default: m.AlbaMascot3DCanvas }))
);

let nextMascotSlotSeq = 1;

export interface AlbaMascotCapabilitiesReport {
  rigBackend: AlbaRigBackend;
  glbCapabilities: AlbaGlbCapabilities | null;
}

export interface AlbaMascot3DProps {
  pose: AlbaCoachMood;
  phase?: 0 | 1;
  interactive?: boolean;
  compact?: boolean;
  glbModelUrl?: string;
  cameraAngle?: CameraAnglePreset;
  exerciseSpec?: VerifiedExerciseAnimationSpec | null;
  paused?: boolean;
  loop?: boolean;
  playbackSpeed?: number;
  restartSignal?: number;
  /** Optional explicit normalized phase [0..1] for synced 2D/3D phase inspection */
  controlledProgress01?: number | null;
  /** Switch between animated exercise demo and sculpted 3D anatomy inspection without recreating WebGL */
  displayMode?: 'exercise' | 'anatomy';
  /** Exercise display name used to pick the most specific 3D GLB gym machine */
  exerciseName?: string;
  /** Highlighted muscle regions rendered on the 3D anatomy model */
  primaryMuscles?: MuscleRegionId[];
  secondaryMuscles?: MuscleRegionId[];
  /** Lightweight fallback node (e.g., 2D kinematic canvas) for constrained devices */
  fallback2DNode?: React.ReactNode;
  onPhaseLabelChange?: (label: string) => void;
  onCapabilitiesDetected?: (report: AlbaMascotCapabilitiesReport) => void;
  className?: string;
  ariaLabel?: string;
}

/**
 * Lightweight zero-Three.js wrapper for AlbaMascot3D.
 *
 * - On constrained devices (`deviceMemory <= 4`, `hardwareConcurrency <= 4`, or
 *   `prefers-reduced-motion: reduce`), renders a static image (or `fallback2DNode`)
 *   and NEVER downloads `three.js` / `draco_decoder` or initializes WebGL.
 * - Coordinates strict single-active WebGL ownership via `acquireWebGLSlot` BEFORE
 *   mounting `AlbaMascot3DCanvas`, so yielded instances unmount and release their
 *   WebGL context completely instead of keeping two contexts alive.
 */
export const AlbaMascot3D: React.FC<AlbaMascot3DProps> = ({
  pose,
  phase = 0,
  interactive = false,
  compact = false,
  glbModelUrl,
  cameraAngle = 'three_quarter',
  exerciseSpec = null,
  paused = false,
  loop = true,
  playbackSpeed = 1,
  restartSignal = 0,
  controlledProgress01 = null,
  displayMode = 'exercise',
  exerciseName,
  primaryMuscles,
  secondaryMuscles,
  fallback2DNode,
  onPhaseLabelChange,
  onCapabilitiesDetected,
  className = '',
  ariaLabel = 'Mini Coach Alba 3D',
}) => {
  const slotIdRef = useRef<string>(`alba-webgl-${nextMascotSlotSeq++}`);
  const [webglFailed, setWebglFailed] = useState(false);
  const [lowMemoryBypass, setLowMemoryBypass] = useState(false);
  const { mascot3DEnabled } = useLightModeSettings();
  const [hasActiveSlot, setHasActiveSlot] = useState<boolean>(false);

  const isPendingTechnicalValidation = Boolean(
    exerciseSpec?.brainSpec &&
      (exerciseSpec.brainSpec.validationStatus !== 'validated' ||
        exerciseSpec.brainSpec.openReference?.agreement === 'pending_technical_validation' ||
        exerciseSpec.brainSpec.openReference?.agreement === 'conflict_detected')
  );

  const shouldUseConstrainedFallback = !mascot3DEnabled && !lowMemoryBypass;
  const wantsWebGL =
    !isPendingTechnicalValidation && !shouldUseConstrainedFallback && !webglFailed;

  // Acquire exclusive WebGL ownership BEFORE mounting the lazy Three.js canvas
  useEffect(() => {
    if (!wantsWebGL) {
      setHasActiveSlot(false);
      return;
    }
    const release = acquireWebGLSlot(
      slotIdRef.current,
      interactive ? 10 : 1,
      (yielded) => {
        setHasActiveSlot(!yielded);
      }
    );
    return () => {
      setHasActiveSlot(false);
      release();
    };
  }, [wantsWebGL, interactive]);

  const handleWebGLFailed = useCallback(() => {
    setWebglFailed(true);
  }, []);

  if (isPendingTechnicalValidation) {
    return (
      <div
        data-testid="alba-3d-pending-validation"
        data-rig-backend="pending-technical-validation"
        className={`relative overflow-hidden rounded-2xl bg-[#12151B] border border-dashed border-white/[0.16] flex flex-col items-center justify-center p-4 gap-2 text-center ${className}`}
        role="region"
        aria-label={ariaLabel}
      >
        <p className="text-xs font-bold uppercase tracking-wider text-[#F04E23]">
          Pendiente de validación técnica
        </p>
        <p className="text-xs text-zinc-300 max-w-sm leading-relaxed">
          {exerciseSpec?.brainSpec?.validationNotice ||
            'Este ejercicio todavía no cuenta con validación biomecánica completa; no se muestra una animación genérica de otro movimiento.'}
        </p>
      </div>
    );
  }

  if (shouldUseConstrainedFallback) {
    if (compact) {
      return (
        <div
          data-testid="alba-3d-low-memory-fallback"
          data-rig-backend="static-fallback"
          className={`relative overflow-hidden rounded-2xl bg-[#12151B] border border-black/[0.08] dark:border-white/[0.08] flex items-center justify-center ${className}`}
          role="img"
          aria-label={ariaLabel}
        >
          <img
            src={albaMascotFront}
            alt={ariaLabel}
            loading="lazy"
            decoding="async"
            className="w-full h-full object-contain select-none"
          />
        </div>
      );
    }

    return (
      <div
        data-testid="alba-3d-low-memory-fallback"
        data-rig-backend="low-memory-fallback"
        className={`relative overflow-hidden rounded-2xl bg-[#12151B] border border-black/[0.08] dark:border-white/[0.08] flex flex-col items-center justify-between p-2.5 gap-2 text-center ${className}`}
        role="region"
        aria-label={ariaLabel}
      >
        <div className="min-h-0 flex-1 w-full flex items-center justify-center overflow-hidden">
          {fallback2DNode ? (
            <div className="w-full h-full flex items-center justify-center overflow-hidden [&>div]:w-full">
              {fallback2DNode}
            </div>
          ) : (
            <img
              src={albaMascotFront}
              alt={ariaLabel}
              loading="lazy"
              decoding="async"
              className="max-h-full w-auto object-contain select-none"
            />
          )}
        </div>
        <div className="shrink-0 w-full rounded-xl bg-black/75 border border-white/10 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-200">
          <span className="text-left">Modo ligero activo (3D pausado).</span>
          <button
            type="button"
            onClick={() => setLowMemoryBypass(true)}
            className="min-h-[44px] px-3.5 rounded-lg bg-[#F04E23] text-white font-semibold hover:opacity-90 shrink-0"
          >
            Activar 3D igualmente
          </button>
        </div>
      </div>
    );
  }

  const staticFallbackNode = (
    <div
      data-testid={webglFailed ? 'alba-3d-static-fallback' : 'alba-3d-slot-standby'}
      data-rig-backend="static-fallback"
      className={`relative overflow-hidden rounded-2xl bg-[#12151B] border border-black/[0.08] dark:border-white/[0.08] flex items-center justify-center ${className}`}
      role="img"
      aria-label={ariaLabel}
    >
      {fallback2DNode && !compact ? (
        <div className="w-full p-2">{fallback2DNode}</div>
      ) : (
        <img
          src={albaMascotFront}
          alt={ariaLabel}
          loading="lazy"
          decoding="async"
          className="h-full w-auto object-contain select-none"
        />
      )}
    </div>
  );

  if (webglFailed || !hasActiveSlot) {
    return staticFallbackNode;
  }

  return (
    <Suspense fallback={staticFallbackNode}>
      <AlbaMascot3DCanvas
        slotId={slotIdRef.current}
        pose={pose}
        phase={phase}
        interactive={interactive}
        compact={compact}
        glbModelUrl={glbModelUrl}
        cameraAngle={cameraAngle}
        exerciseSpec={exerciseSpec}
        paused={paused}
        loop={loop}
        playbackSpeed={playbackSpeed}
        restartSignal={restartSignal}
        controlledProgress01={controlledProgress01}
        displayMode={displayMode}
        exerciseName={exerciseName}
        primaryMuscles={primaryMuscles}
        secondaryMuscles={secondaryMuscles}
        onPhaseLabelChange={onPhaseLabelChange}
        onCapabilitiesDetected={onCapabilitiesDetected}
        onWebGLFailed={handleWebGLFailed}
        className={className}
        ariaLabel={ariaLabel}
      />
    </Suspense>
  );
};

export default AlbaMascot3D;
