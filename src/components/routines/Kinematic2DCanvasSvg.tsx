import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import type { InterpretedBiomechanics } from '../../utils/biomechanicalTechniqueInterpreter';
import {
  resolveBiomechanicalBrainSpec,
  type BiomechanicalExerciseSpec,
} from '../../utils/biomechanicalBrain';
import {
  evaluateUnifiedKinematicState,
  type EnhancedKinematic2DFrame,
} from '../../utils/kinematicCore';

interface Kinematic2DCanvasSvgProps {
  biomechanics: InterpretedBiomechanics;
  brainSpec?: BiomechanicalExerciseSpec;
  exerciseName: string;
  /** Optional canonical schematic pattern tag for accessibility & audit attributes */
  patternTag?: string;
  className?: string;
  compact?: boolean;
  /** Render a static keyframe snapshot with no controls or animation loop (ideal for Explorer cards) */
  staticSnapshot?: boolean;
  snapshotProgress?: number;
  /** Optional controlled phase progress [0..1] synced with 3D view */
  controlledProgress01?: number | null;
  onProgressChange?: (progress01: number) => void;
}

const FLOOR_Y = 132;
const VIEW_W = 220;
const VIEW_H = 152;

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const onChange = (ev: MediaQueryListEvent) => setReduced(ev.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);
  return reduced;
}

export const Kinematic2DCanvasSvg: React.FC<Kinematic2DCanvasSvgProps> = ({
  biomechanics,
  brainSpec: providedBrainSpec,
  exerciseName,
  patternTag,
  className = '',
  compact = false,
  staticSnapshot = false,
  snapshotProgress = 0.5,
  controlledProgress01 = null,
  onProgressChange,
}) => {
  const prefersReducedMotion = usePrefersReducedMotion();
  const [isPlaying, setIsPlaying] = useState(!staticSnapshot && !prefersReducedMotion);
  const [speed, setSpeed] = useState<1 | 0.5>(1);
  const [internalProgress, setInternalProgress] = useState(staticSnapshot ? snapshotProgress : 0.08);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastTsRef = useRef<number>(0);
  const [isVisibleOnScreen, setIsVisibleOnScreen] = useState(true);
  const [isPageVisible, setIsPageVisible] = useState(
    typeof document === 'undefined' ? true : document.visibilityState !== 'hidden'
  );

  const brainSpec = useMemo<BiomechanicalExerciseSpec>(
    () =>
      providedBrainSpec ??
      resolveBiomechanicalBrainSpec({ exerciseName }, biomechanics),
    [providedBrainSpec, exerciseName, biomechanics]
  );

  const effectiveProgress =
    controlledProgress01 !== null && controlledProgress01 !== undefined
      ? controlledProgress01
      : internalProgress;

  useEffect(() => {
    if (prefersReducedMotion || staticSnapshot) {
      setIsPlaying(false);
    }
  }, [prefersReducedMotion, staticSnapshot]);

  useEffect(() => {
    if (staticSnapshot || typeof document === 'undefined') return;
    const onVis = () => setIsPageVisible(document.visibilityState !== 'hidden');
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [staticSnapshot]);

  useEffect(() => {
    if (staticSnapshot || typeof IntersectionObserver === 'undefined') return;
    const el = containerRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const first = entries[0];
        if (first) setIsVisibleOnScreen(first.isIntersecting);
      },
      { threshold: 0.05 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [staticSnapshot]);

  useEffect(() => {
    if (
      staticSnapshot ||
      !isPlaying ||
      !isVisibleOnScreen ||
      !isPageVisible ||
      controlledProgress01 !== null
    ) {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      return;
    }

    lastTsRef.current = performance.now();
    const cycleSec = brainSpec.isIsometric ? 4.4 : 3.2;

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastTsRef.current) / 1000));
      lastTsRef.current = now;
      setInternalProgress((prev) => {
        const next = (prev + (dt * speed) / cycleSec) % 1;
        return next;
      });
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [
    isPlaying,
    isVisibleOnScreen,
    isPageVisible,
    speed,
    brainSpec.isIsometric,
    staticSnapshot,
    controlledProgress01,
  ]);

  const kinematicState = useMemo(
    () => evaluateUnifiedKinematicState(brainSpec, effectiveProgress),
    [brainSpec, effectiveProgress]
  );

  if (!kinematicState.isVerifiedForAnimation) {
    return (
      <div
        ref={containerRef}
        data-testid="exercise-schematic-unavailable"
        data-kinematic-engine="pending-technical-validation"
        data-visual-status="unavailable"
        className={`rounded-2xl border border-dashed border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] p-4 space-y-1.5 ${className}`}
      >
        <p className="text-xs font-bold uppercase tracking-wider text-[#F04E23]">
          Pendiente de validación técnica
        </p>
        <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
          {brainSpec.validationNotice ||
            'Este ejercicio no dispone todavía de validación biomecánica completa para demostración 2D.'}
        </p>
      </div>
    );
  }

  const frame: EnhancedKinematic2DFrame = kinematicState.frame2D;
  const skel = frame.skeleton;
  const isFrontView = frame.cameraView === 'front';

  const handleSelectPhase = (phaseT: number) => {
    setIsPlaying(false);
    setInternalProgress(phaseT);
    onProgressChange?.(phaseT);
  };

  const handleScrub = (val: number) => {
    setIsPlaying(false);
    setInternalProgress(val);
    onProgressChange?.(val);
  };

  const handleReset = () => {
    setInternalProgress(0);
    onProgressChange?.(0);
    setIsPlaying(!prefersReducedMotion);
  };

  const schematicAttr = patternTag ?? brainSpec.archetype;

  return (
    <div
      ref={containerRef}
      data-testid="exercise-schematic-svg"
      data-kinematic-engine="unified-2d"
      data-schematic-pattern={schematicAttr}
      data-archetype={brainSpec.archetype}
      data-bench-angle={frame.benchAngleDeg ?? 'none'}
      data-equipment-scene={frame.equipmentSceneType}
      className={`rounded-2xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] overflow-hidden ${className}`}
    >
      {/* Header metadata strip (hidden in ultra-compact static thumbnails) */}
      {!staticSnapshot && (
        <div className="px-3.5 py-2 border-b border-[var(--alba-hairline)] flex flex-wrap items-center justify-between gap-2 bg-[var(--alba-surface)]">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xs font-bold text-[#F04E23] shrink-0">
              {kinematicState.phase.shortLabel}
            </span>
            <span className="text-zinc-300 dark:text-zinc-700">·</span>
            <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-200 truncate">
              {brainSpec.equipment.label}
            </span>
          </div>
          <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
            {frame.benchAngleDeg !== null && (
              <span className="font-mono font-bold text-zinc-700 dark:text-zinc-200">
                {frame.benchAngleDeg}°
              </span>
            )}
            <span>{isFrontView ? 'Frontal' : 'Lateral'}</span>
            {!compact && (
              <>
                <span className="text-zinc-300 dark:text-zinc-700">·</span>
                <span>Sin foto ni video real propio</span>
              </>
            )}
          </div>
        </div>
      )}

      {/* Vector Kinematic Canvas */}
      <div className={staticSnapshot ? 'p-1.5' : compact ? 'p-2.5' : 'p-3.5'}>
        <svg
          viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
          role="img"
          aria-label={`Animación biomecánica 2D de ${exerciseName}: ${frame.phaseLabel}`}
          className={`w-full h-auto ${
            staticSnapshot ? 'max-h-[120px]' : compact ? 'max-h-[190px]' : 'max-h-[250px]'
          } rounded-xl bg-[var(--alba-surface)] border border-[var(--alba-hairline)]`}
        >
          <defs>
            <pattern id="albaKinGrid2D" width="16" height="16" patternUnits="userSpaceOnUse">
              <path
                d="M 16 0 L 0 0 0 16"
                fill="none"
                stroke="currentColor"
                strokeOpacity="0.06"
                strokeWidth="0.6"
              />
            </pattern>
            <marker
              id="albaTrajArrow"
              markerWidth="6"
              markerHeight="6"
              refX="5"
              refY="3"
              orient="auto"
            >
              <path d="M 0 0.5 L 5.5 3 L 0 5.5 Z" fill="#F04E23" />
            </marker>
          </defs>

          <rect x="0" y="0" width={VIEW_W} height={VIEW_H} fill="url(#albaKinGrid2D)" className="text-zinc-900 dark:text-white" />

          {/* Floor line */}
          <line x1="10" y1={FLOOR_Y} x2={VIEW_W - 10} y2={FLOOR_Y} stroke="#71717A" strokeOpacity="0.4" strokeWidth="1.5" />

          {/* ── EXACT SCENE EQUIPMENT GEOMETRY (SYNCHRONIZED WITH 3D) ── */}

          {/* High Pull-Up Bar */}
          {typeof frame.highBarY === 'number' && (
            <g data-equipment-part="high-bar">
              <line x1="36" y1={frame.highBarY} x2="184" y2={frame.highBarY} stroke="#52525B" strokeWidth="4" strokeLinecap="round" />
              <line x1="42" y1={frame.highBarY} x2="42" y2={FLOOR_Y} stroke="#52525B" strokeOpacity="0.35" strokeWidth="2.5" />
              <line x1="178" y1={frame.highBarY} x2="178" y2={FLOOR_Y} stroke="#52525B" strokeOpacity="0.35" strokeWidth="2.5" />
            </g>
          )}

          {/* Low Inverted Row Bar */}
          {typeof frame.lowBarY === 'number' && (
            <g data-equipment-part="low-bar">
              <line x1="56" y1={frame.lowBarY} x2="112" y2={frame.lowBarY} stroke="#52525B" strokeWidth="4" strokeLinecap="round" />
              <line x1="60" y1={frame.lowBarY} x2="60" y2={FLOOR_Y} stroke="#52525B" strokeOpacity="0.5" strokeWidth="3" />
              <line x1="108" y1={frame.lowBarY} x2="108" y2={FLOOR_Y} stroke="#52525B" strokeOpacity="0.5" strokeWidth="3" />
            </g>
          )}

          {/* Gymnastics Rings */}
          {frame.ringCenters && frame.ringCenters.length > 0 && (
            <g data-equipment-part="rings">
              {frame.ringCenters.map((rc, idx) => (
                <g key={idx}>
                  <line x1={rc.x} y1="2" x2={rc.x} y2={rc.y - 6} stroke="#71717A" strokeWidth="2" />
                  <circle cx={rc.x} cy={rc.y} r="6.5" fill="none" stroke="#F04E23" strokeWidth="2.4" />
                </g>
              ))}
            </g>
          )}

          {/* Parallettes */}
          {frame.parallettePads && frame.parallettePads.length > 0 && (
            <g data-equipment-part="parallettes">
              {frame.parallettePads.map((pad, idx) => (
                <g key={idx}>
                  <rect x={pad.x - 14} y={pad.y} width="28" height="4.5" rx="2" fill="#52525B" />
                  <line x1={pad.x - 10} y1={pad.y + 4} x2={pad.x - 10} y2={FLOOR_Y} stroke="#52525B" strokeWidth="2.5" />
                  <line x1={pad.x + 10} y1={pad.y + 4} x2={pad.x + 10} y2={FLOOR_Y} stroke="#52525B" strokeWidth="2.5" />
                </g>
              ))}
            </g>
          )}

          {/* Flat Bench 0° */}
          {frame.benchRect && (
            <g data-equipment-part="flat-bench">
              <rect
                x={frame.benchRect.x}
                y={frame.benchRect.y}
                width={frame.benchRect.w}
                height={frame.benchRect.h}
                rx="3"
                fill="#3F3F46"
              />
              <line
                x1={frame.benchRect.x + 10}
                y1={frame.benchRect.y + frame.benchRect.h}
                x2={frame.benchRect.x + 10}
                y2={FLOOR_Y}
                stroke="#52525B"
                strokeWidth="3"
              />
              <line
                x1={frame.benchRect.x + frame.benchRect.w - 10}
                y1={frame.benchRect.y + frame.benchRect.h}
                x2={frame.benchRect.x + frame.benchRect.w - 10}
                y2={FLOOR_Y}
                stroke="#52525B"
                strokeWidth="3"
              />
            </g>
          )}

          {/* Angled Incline Bench (30° / 35° / 45° / 75°) */}
          {frame.reclinedBackrest && (
            <g data-equipment-part="incline-bench">
              {/* Seat horizontal pad */}
              <rect
                x={frame.reclinedBackrest.x2 - 4}
                y={frame.reclinedBackrest.y2 - 3}
                width="32"
                height="7"
                rx="2.5"
                fill="#3F3F46"
              />
              {/* Angled backrest */}
              <line
                x1={frame.reclinedBackrest.x1}
                y1={frame.reclinedBackrest.y1}
                x2={frame.reclinedBackrest.x2}
                y2={frame.reclinedBackrest.y2}
                stroke="#3F3F46"
                strokeWidth="8"
                strokeLinecap="round"
              />
              {/* Support strut & floor legs */}
              <line
                x1={(frame.reclinedBackrest.x1 + frame.reclinedBackrest.x2) / 2}
                y1={(frame.reclinedBackrest.y1 + frame.reclinedBackrest.y2) / 2 + 2}
                x2={(frame.reclinedBackrest.x1 + frame.reclinedBackrest.x2) / 2 - 4}
                y2={FLOOR_Y}
                stroke="#52525B"
                strokeWidth="3"
              />
              <line
                x1={frame.reclinedBackrest.x2 + 20}
                y1={frame.reclinedBackrest.y2 + 3}
                x2={frame.reclinedBackrest.x2 + 20}
                y2={FLOOR_Y}
                stroke="#52525B"
                strokeWidth="3"
              />
              {/* Angle reference arc & degree callout */}
              <line
                x1={frame.reclinedBackrest.x2 - 28}
                y1={frame.reclinedBackrest.y2}
                x2={frame.reclinedBackrest.x2}
                y2={frame.reclinedBackrest.y2}
                stroke="#F04E23"
                strokeOpacity="0.45"
                strokeWidth="1"
                strokeDasharray="2 2"
              />
              <text
                x={frame.reclinedBackrest.x1 - 2}
                y={Math.max(18, frame.reclinedBackrest.y1 - 8)}
                fontSize="9"
                fontWeight="700"
                fill="#F04E23"
              >
                {frame.reclinedBackrest.angleDeg}°
              </text>
            </g>
          )}

          {/* Decline Bench (-15°) */}
          {frame.declineBench && (
            <g data-equipment-part="decline-bench">
              <line
                x1={frame.declineBench.x1}
                y1={frame.declineBench.y1}
                x2={frame.declineBench.x2}
                y2={frame.declineBench.y2}
                stroke="#3F3F46"
                strokeWidth="8"
                strokeLinecap="round"
              />
              <line x1={frame.declineBench.x1 + 12} y1={frame.declineBench.y1 + 2} x2={frame.declineBench.x1 + 12} y2={FLOOR_Y} stroke="#52525B" strokeWidth="3" />
              <line x1={frame.declineBench.x2 - 10} y1={frame.declineBench.y2 + 2} x2={frame.declineBench.x2 - 10} y2={FLOOR_Y} stroke="#52525B" strokeWidth="3" />
              <circle cx={frame.declineBench.x2 + 8} cy={frame.declineBench.y2 + 20} r="4.5" fill="#F04E23" fillOpacity="0.7" />
              <text x={frame.declineBench.x1} y={frame.declineBench.y1 + 16} fontSize="8.5" fontWeight="700" fill="#F04E23">
                -15°
              </text>
            </g>
          )}

          {/* Preacher / Scott Bench */}
          {frame.preacherPad && (
            <g data-equipment-part="preacher-bench">
              <rect x={frame.preacherPad.seatX} y={frame.preacherPad.seatY} width="32" height="8" rx="2.5" fill="#3F3F46" />
              <line x1={frame.preacherPad.seatX + 14} y1={frame.preacherPad.seatY + 8} x2={frame.preacherPad.seatX + 14} y2={FLOOR_Y} stroke="#52525B" strokeWidth="3" />
              <line
                x1={frame.preacherPad.x1}
                y1={frame.preacherPad.y1}
                x2={frame.preacherPad.x2}
                y2={frame.preacherPad.y2}
                stroke="#3F3F46"
                strokeWidth="8"
                strokeLinecap="round"
              />
              <line x1={frame.preacherPad.x2 - 4} y1={frame.preacherPad.y2} x2={frame.preacherPad.x2 - 4} y2={FLOOR_Y} stroke="#52525B" strokeWidth="3" />
            </g>
          )}

          {/* Leg Press 45° Sled & Rails */}
          {frame.legPressSled && (
            <g data-equipment-part="leg-press-sled">
              <line
                x1={frame.legPressSled.railStart.x}
                y1={frame.legPressSled.railStart.y}
                x2={frame.legPressSled.railEnd.x}
                y2={frame.legPressSled.railEnd.y}
                stroke="#52525B"
                strokeOpacity="0.6"
                strokeWidth="3"
                strokeDasharray="4 2"
              />
              <line
                x1={frame.legPressSled.footplateTop.x}
                y1={frame.legPressSled.footplateTop.y}
                x2={frame.legPressSled.footplateBottom.x}
                y2={frame.legPressSled.footplateBottom.y}
                stroke="#F04E23"
                strokeWidth="5"
                strokeLinecap="round"
              />
            </g>
          )}

          {/* Cable Tower & Pulley (High / Mid / Low) */}
          {frame.pulleyAnchor && (
            <g data-equipment-part={`cable-${frame.pulleyHeight ?? 'mid'}`}>
              <line
                x1={frame.pulleyAnchor.x}
                y1="14"
                x2={frame.pulleyAnchor.x}
                y2={FLOOR_Y}
                stroke="#52525B"
                strokeWidth="4"
                strokeLinecap="round"
              />
              <circle
                cx={frame.pulleyAnchor.x}
                cy={frame.pulleyAnchor.y}
                r="5.5"
                fill="#18181B"
                stroke="#F04E23"
                strokeWidth="2"
              />
              {(frame.cableTargets ?? []).map((target, idx) => (
                <line
                  key={idx}
                  x1={frame.pulleyAnchor!.x}
                  y1={frame.pulleyAnchor!.y}
                  x2={target.x}
                  y2={target.y}
                  stroke="#F04E23"
                  strokeOpacity="0.85"
                  strokeWidth="1.8"
                  strokeDasharray="3 2"
                />
              ))}
            </g>
          )}

          {/* Landmine Bar */}
          {frame.landminePivot && (
            <g data-equipment-part="landmine">
              <circle cx={frame.landminePivot.x} cy={frame.landminePivot.y} r="4.5" fill="#52525B" />
              <line
                x1={frame.landminePivot.x}
                y1={frame.landminePivot.y}
                x2={skel.wristNear.x}
                y2={skel.wristNear.y}
                stroke="#F04E23"
                strokeWidth="3.2"
                strokeLinecap="round"
              />
              <circle cx={skel.wristNear.x} cy={skel.wristNear.y} r="6" fill="none" stroke="#3F3F46" strokeWidth="2.5" />
            </g>
          )}

          {/* Box / Platform */}
          {frame.boxRect && (
            <rect
              x={frame.boxRect.x}
              y={frame.boxRect.y}
              width={frame.boxRect.w}
              height={frame.boxRect.h}
              rx="3"
              fill="#3F3F46"
              fillOpacity="0.55"
              stroke="#52525B"
              strokeWidth="1.5"
            />
          )}

          {/* Wall */}
          {typeof frame.wallX === 'number' && (
            <line x1={frame.wallX} y1="10" x2={frame.wallX} y2={FLOOR_Y} stroke="#52525B" strokeWidth="5" strokeOpacity="0.55" />
          )}

          {/* Vertical Pole */}
          {typeof frame.poleX === 'number' && (
            <line x1={frame.poleX} y1="8" x2={frame.poleX} y2={FLOOR_Y} stroke="#52525B" strokeWidth="4.5" />
          )}

          {/* Lumbar floor contact indicator */}
          {frame.lumbarContactLine && (
            <g>
              <line
                x1={frame.lumbarContactLine.x1}
                y1={frame.lumbarContactLine.y1}
                x2={frame.lumbarContactLine.x2}
                y2={frame.lumbarContactLine.y2}
                stroke="#10B981"
                strokeWidth="3.5"
                strokeLinecap="round"
              />
            </g>
          )}

          {/* Trajectory / Line of force arrow */}
          {frame.trajectoryArrow && !staticSnapshot && (
            <line
              x1={frame.trajectoryArrow.x1}
              y1={frame.trajectoryArrow.y1}
              x2={frame.trajectoryArrow.x2}
              y2={frame.trajectoryArrow.y2}
              stroke="#F04E23"
              strokeOpacity="0.55"
              strokeWidth="1.6"
              strokeDasharray="3 3"
              markerEnd="url(#albaTrajArrow)"
            />
          )}

          {/* ── FAR LIMBS (depth shading) ── */}
          <g stroke="#71717A" strokeOpacity="0.55" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" fill="none">
            <path d={`M ${skel.pelvis.x} ${skel.pelvis.y} L ${skel.kneeFar.x} ${skel.kneeFar.y} L ${skel.ankleFar.x} ${skel.ankleFar.y} L ${skel.footFar.x} ${skel.footFar.y}`} />
            <path d={`M ${skel.shoulderFar.x} ${skel.shoulderFar.y} L ${skel.elbowFar.x} ${skel.elbowFar.y} L ${skel.wristFar.x} ${skel.wristFar.y}`} />
          </g>

          {/* ── TORSO & HEAD ── */}
          <line
            x1={skel.pelvis.x}
            y1={skel.pelvis.y}
            x2={skel.neck.x}
            y2={skel.neck.y}
            stroke="currentColor"
            className="text-zinc-900 dark:text-zinc-100"
            strokeWidth="6.5"
            strokeLinecap="round"
          />
          <circle
            cx={skel.head.x}
            cy={skel.head.y}
            r="7.2"
            fill="currentColor"
            className="text-zinc-900 dark:text-zinc-100"
          />

          {/* ── NEAR LIMBS (primary accent) ── */}
          <g stroke="#F04E23" strokeWidth="4.8" strokeLinecap="round" strokeLinejoin="round" fill="none">
            <path d={`M ${skel.pelvis.x} ${skel.pelvis.y} L ${skel.kneeNear.x} ${skel.kneeNear.y} L ${skel.ankleNear.x} ${skel.ankleNear.y} L ${skel.footNear.x} ${skel.footNear.y}`} />
            <path d={`M ${skel.shoulderNear.x} ${skel.shoulderNear.y} L ${skel.elbowNear.x} ${skel.elbowNear.y} L ${skel.wristNear.x} ${skel.wristNear.y}`} />
          </g>

          {/* ── IMPLEMENTS IN HANDS (Barbell / Dumbbells / Kettlebell) ── */}
          {frame.barbellCenter && (
            <g data-equipment-part="barbell">
              {isFrontView ? (
                <>
                  <line
                    x1={frame.barbellCenter.x - 42}
                    y1={frame.barbellCenter.y}
                    x2={frame.barbellCenter.x + 42}
                    y2={frame.barbellCenter.y}
                    stroke="#3F3F46"
                    strokeWidth="3"
                  />
                  <rect x={frame.barbellCenter.x - 46} y={frame.barbellCenter.y - 10} width="6" height="20" rx="2" fill="#F04E23" />
                  <rect x={frame.barbellCenter.x + 40} y={frame.barbellCenter.y - 10} width="6" height="20" rx="2" fill="#F04E23" />
                </>
              ) : (
                <>
                  <circle cx={frame.barbellCenter.x} cy={frame.barbellCenter.y} r="9.5" fill="#27272A" stroke="#F04E23" strokeWidth="2.4" />
                  <circle cx={frame.barbellCenter.x} cy={frame.barbellCenter.y} r="3" fill="#E4E4E7" />
                </>
              )}
            </g>
          )}

          {frame.dumbbellCenters && frame.dumbbellCenters.length > 0 && (
            <g data-equipment-part="dumbbells">
              {frame.dumbbellCenters.map((dc, idx) => (
                <g key={idx}>
                  <rect x={dc.x - 6} y={dc.y - 4.5} width="12" height="9" rx="2.5" fill="#27272A" stroke="#F04E23" strokeWidth="1.8" />
                </g>
              ))}
            </g>
          )}

          {frame.kettlebellPos && (
            <g data-equipment-part="kettlebell">
              <circle cx={frame.kettlebellPos.x} cy={frame.kettlebellPos.y + 6} r="6.5" fill="#27272A" stroke="#F04E23" strokeWidth="2" />
            </g>
          )}

          {/* ── ACTIVE JOINT MARKERS ── */}
          {(frame.activeJointPoints ?? [skel.shoulderNear, skel.elbowNear, skel.pelvis, skel.kneeNear]).map(
            (pt, idx) => (
              <circle
                key={idx}
                cx={pt.x}
                cy={pt.y}
                r="3.2"
                fill="#FFFFFF"
                stroke="#F04E23"
                strokeWidth="1.8"
              />
            )
          )}

          {/* Angle arc callout if present */}
          {frame.angleArc && (
            <text x={frame.angleArc.cx + 8} y={frame.angleArc.cy - 6} fontSize="8.5" fontWeight="700" fill="#F04E23">
              {frame.angleArc.label}
            </text>
          )}

          {/* Bottom live phase caption inside SVG */}
          {!staticSnapshot && (
            <text
              x="12"
              y="146"
              fontSize="8.5"
              fontWeight="600"
              fill="#71717A"
            >
              {frame.phaseLabel.slice(0, 48)}
            </text>
          )}
        </svg>
      </div>

      {/* ── EDUCATIONAL PLAYBACK, SPEED & PHASE CONTROLS ── */}
      {!staticSnapshot && (
        <div className="px-3.5 pb-3.5 space-y-2.5">
          {/* Phase selector buttons (Inicio / Excéntrica / Máx. tensión / Concéntrica) */}
          <div
            role="group"
            aria-label="Fases del movimiento"
            className="grid grid-cols-4 gap-1.5"
          >
            {brainSpec.phases.map((ph) => {
              const active = kinematicState.phase.id === ph.id;
              return (
                <button
                  key={ph.id}
                  type="button"
                  onClick={() => handleSelectPhase(ph.t)}
                  aria-pressed={active}
                  className={`min-h-[44px] px-2 py-1.5 rounded-xl text-xs font-bold transition-colors border text-center truncate ${
                    active
                      ? 'bg-[#F04E23] text-white border-[#F04E23]'
                      : 'bg-[var(--alba-surface)] text-zinc-700 dark:text-zinc-300 border-[var(--alba-hairline)] hover:border-[#F04E23]/50'
                  }`}
                >
                  {ph.shortLabel}
                </button>
              );
            })}
          </div>

          {/* Transport controls + scrubber */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setIsPlaying((v) => !v)}
              aria-label={isPlaying ? 'Pausar animación 2D' : 'Reproducir animación 2D'}
              className="min-h-[44px] px-3 rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 text-xs font-bold inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity"
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {isPlaying ? 'Pausar' : 'Reproducir'}
            </button>

            <button
              type="button"
              onClick={() => setSpeed((s) => (s === 1 ? 0.5 : 1))}
              aria-label={`Cambiar velocidad (actual ${speed}x)`}
              className={`min-h-[44px] px-3 rounded-xl border text-xs font-bold transition-colors ${
                speed === 0.5
                  ? 'border-[#F04E23] bg-[#F04E23]/10 text-[#F04E23]'
                  : 'border-[var(--alba-hairline)] bg-[var(--alba-surface)] text-zinc-700 dark:text-zinc-200'
              }`}
            >
              {speed === 0.5 ? '0.5× Lento' : '1× Normal'}
            </button>

            <button
              type="button"
              onClick={handleReset}
              aria-label="Reiniciar ciclo"
              className="min-h-[44px] min-w-[44px] rounded-xl border border-[var(--alba-hairline)] bg-[var(--alba-surface)] text-zinc-600 dark:text-zinc-300 inline-flex items-center justify-center hover:border-[#F04E23]/50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>

            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(effectiveProgress * 100)}
              onChange={(e) => handleScrub(Number(e.target.value) / 100)}
              aria-label="Progreso de la repetición 2D"
              className="flex-1 min-w-[90px] accent-[#F04E23] cursor-pointer"
            />
          </div>

          {/* Concise active phase biomechanical cue */}
          <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
            <span className="font-semibold text-zinc-800 dark:text-zinc-200">Clave técnica:</span>{' '}
            {kinematicState.phase.cue}
          </p>
        </div>
      )}
    </div>
  );
};

export default Kinematic2DCanvasSvg;
