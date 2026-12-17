import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  ClipboardCheck,
  GripHorizontal,
  Layers,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  ShieldCheck,
  Video,
  Wind,
  X,
} from 'lucide-react';
import { ExerciseItem } from '../types';
import { getExerciseMovementGuide } from '../utils/exerciseGuides';
import { parseEmbedVideoUrl } from '../utils/mediaUtils';
import { resolveVerifiedExerciseAnimation } from '../utils/albaExerciseAnimations';
import type { CameraAnglePreset } from '../utils/albaMascotPoses';
import {
  computeRoutineMuscleHighlights,
  MUSCLE_REGION_LABELS,
} from '../utils/routineBuilderUtils';
import { AlbaMascot3D, type AlbaMascotCapabilitiesReport } from './AlbaMascot3D';
import { ExerciseSchematicSvg } from './routines/ExerciseSchematicSvg';

interface ExerciseGuideModalProps {
  exercise: ExerciseItem | null;
  onClose: () => void;
  /** Optional default visual tab when opened from user flows (defaults to 'svg' when no video). */
  initialVisualMode?: 'video' | 'svg' | '3d';
  onSaveToLibrary?: (item: {
    id?: string;
    kind: 'exercise_guide';
    title: string;
    topicId: 'exercise_technique';
    topicLabel: string;
    summary: string;
    content: string;
    exerciseName: string;
    muscleGroup: string;
    pinned?: boolean;
  }) => Promise<unknown>;
}

const CAMERA_ANGLES: Array<{ id: CameraAnglePreset; label: string }> = [
  { id: 'three_quarter', label: '3/4' },
  { id: 'front', label: 'Frontal' },
  { id: 'side', label: 'Lateral' },
  { id: 'back', label: 'Posterior' },
];

const PLAYBACK_SPEEDS = [0.5, 0.75, 1, 1.25] as const;

export const ExerciseGuideModal: React.FC<ExerciseGuideModalProps> = ({
  exercise,
  onClose,
  initialVisualMode,
  onSaveToLibrary,
}) => {
  const guide = useMemo(
    () =>
      exercise
        ? getExerciseMovementGuide(exercise.name, exercise.muscleGroup, exercise.id)
        : null,
    [exercise?.id, exercise?.name, exercise?.muscleGroup]
  );

  const rawVideoUrl = (exercise?.videoUrl || guide?.media?.videoUrl || '').trim();
  const safeVideoUrl = rawVideoUrl.startsWith('https://') ? rawVideoUrl : '';
  const parsedVideo = safeVideoUrl ? parseEmbedVideoUrl(safeVideoUrl) : null;
  const safeImageUrl =
    guide?.media?.imageUrl && guide.media.imageUrl.trim().startsWith('https://')
      ? guide.media.imageUrl.trim()
      : '';

  const muscleHighlights = useMemo(
    () => (exercise ? computeRoutineMuscleHighlights([exercise]) : { primary: [], secondary: [] }),
    [exercise]
  );

  const demoResolution = useMemo(
    () =>
      exercise && guide
        ? resolveVerifiedExerciseAnimation(exercise.name, guide.diagramType, {
            exerciseId: guide.id ?? exercise.id,
            patternName: guide.patternName,
            equipmentLabel: guide.equipmentLabel,
            setup: guide.setup,
            gripPlacement: guide.gripPlacement,
            phases: guide.phases,
            steps: guide.steps,
            technicalCues: guide.technicalCues,
            breathing: guide.breathing,
            muscleGroup: exercise.muscleGroup,
          })
        : null,
    [exercise?.id, exercise?.name, exercise?.muscleGroup, guide]
  );

  const resolveDefaultVisualMode = (): 'video' | 'svg' | '3d' => {
    if (parsedVideo) return 'video';
    if (initialVisualMode === '3d' && demoResolution?.verified) return '3d';
    return 'svg';
  };

  const [visualMode, setVisualMode] = useState<'video' | 'svg' | '3d'>(resolveDefaultVisualMode);
  const [threeDViewMode, setThreeDViewMode] = useState<'exercise' | 'anatomy'>('exercise');
  const [savingToLibrary, setSavingToLibrary] = useState(false);
  const [savedToLibrary, setSavedToLibrary] = useState(false);
  const [cameraAngle, setCameraAngle] = useState<CameraAnglePreset>(
    demoResolution?.verified ? demoResolution.spec.defaultCameraAngle : 'three_quarter'
  );
  const [paused, setPaused] = useState(false);
  const [loop, setLoop] = useState(true);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const [restartSignal, setRestartSignal] = useState(0);
  const [controlledPhaseProgress, setControlledPhaseProgress] = useState<number | null>(null);
  const [phaseLabel, setPhaseLabel] = useState('');
  const [rigReport, setRigReport] = useState<AlbaMascotCapabilitiesReport | null>(null);

  useEffect(() => {
    setVisualMode(
      parsedVideo
        ? 'video'
        : initialVisualMode === '3d' && demoResolution?.verified
          ? '3d'
          : 'svg'
    );
    setThreeDViewMode('exercise');
    setSavedToLibrary(false);
    setSavingToLibrary(false);
    setPaused(false);
    setLoop(true);
    setPlaybackSpeed(1);
    setControlledPhaseProgress(null);
    setPhaseLabel('');
    if (demoResolution?.verified) {
      setCameraAngle(demoResolution.spec.defaultCameraAngle);
    } else {
      setCameraAngle('three_quarter');
    }
  }, [exercise?.id, exercise?.name, Boolean(parsedVideo), demoResolution?.verified, initialVisualMode]);

  useEffect(() => {
    if (!exercise) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [exercise, onClose]);

  if (!exercise || !guide) return null;

  const topMistakes = guide.mistakes.slice(0, 3);

  return (
    <div
      className="fixed inset-0 z-[65] flex items-end md:items-center justify-center bg-black/80 p-0 md:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="exercise-guide-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl rounded-t-3xl md:rounded-3xl bg-[var(--alba-surface)] border border-[var(--alba-hairline)] p-5 sm:p-7 shadow-2xl max-h-[92vh] overflow-y-auto">
        <div className="w-10 h-1.5 bg-zinc-300 dark:bg-zinc-700 rounded-full mx-auto mb-4 md:hidden" />

        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#F04E23]">
              Alba Movement · {guide.verified ? 'Ficha Técnica Biomecánica' : 'Guía Técnica Orientativa'}
            </p>
            <h3
              id="exercise-guide-title"
              className="mt-0.5 font-display text-xl sm:text-2xl font-bold text-[var(--alba-ink)]"
            >
              {exercise.name}
            </h3>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              {guide.patternName} · {exercise.muscleGroup} · {guide.equipmentLabel} ·{' '}
              <span className="capitalize">{guide.difficulty}</span> ·{' '}
              {exercise.holdSeconds
                ? `Isometría ${exercise.holdSeconds}s`
                : exercise.distanceMeters
                ? `${exercise.distanceMeters} m`
                : `${exercise.sets}×${exercise.reps}`}
            </p>
            {guide.brainSpec?.openReference && (
              <p
                data-testid="exercise-open-reference-line"
                className="mt-1 text-xs text-zinc-500 dark:text-zinc-400"
              >
                {guide.brainSpec.openReference.sourceLabel}
                {guide.brainSpec.equipment.benchAngleDeg !== null
                  ? ` · Ángulo ${guide.brainSpec.equipment.benchAngleDeg}°`
                  : ''}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ficha técnica"
            className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-zinc-500 hover:bg-black/[0.04] dark:hover:bg-white/[0.04] shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* High-risk exercise supervision notice */}
        {guide.requiresSupervision && (
          <div
            role="note"
            className="mt-4 rounded-2xl border border-red-500/40 bg-red-500/10 p-3.5 text-xs text-red-800 dark:text-red-200 space-y-1"
          >
            <p className="font-bold flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              Ejercicio de riesgo · Nivel mínimo ({guide.difficulty}) y supervisión recomendada
            </p>
            <p>
              {guide.safetyWarning ||
                'Los movimientos olímpicos, gimnásticos avanzados o saltos de alta exigencia deben aprenderse con supervisión de un entrenador cualificado.'}
            </p>
          </div>
        )}

        {/* Visual Header: Prominent Top Mode Switcher + 3D Character / 3D Anatomy / 2D Schematic / Video */}
        <div className="mt-5 space-y-3 text-zinc-800 dark:text-zinc-100">
          {(parsedVideo || demoResolution?.verified) && (
            <div
              data-testid="guide-visual-mode-switcher"
              role="group"
              aria-label="Tipo de demostración visual"
              className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-[var(--alba-surface-subtle)] border border-[var(--alba-hairline)]"
            >
              {demoResolution?.verified && (
                <>
                  <button
                    type="button"
                    data-testid="guide-mode-3d-btn"
                    onClick={() => {
                      setVisualMode('3d');
                      setThreeDViewMode('exercise');
                    }}
                    aria-pressed={visualMode === '3d' && threeDViewMode === 'exercise'}
                    className={`flex-1 min-h-[44px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                      visualMode === '3d' && threeDViewMode === 'exercise'
                        ? 'bg-[#F04E23] text-white'
                        : 'text-[var(--alba-ink-secondary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    Animación 3D
                  </button>
                  <button
                    type="button"
                    data-testid="guide-mode-anatomy-btn"
                    onClick={() => {
                      setVisualMode('3d');
                      setThreeDViewMode('anatomy');
                    }}
                    aria-pressed={visualMode === '3d' && threeDViewMode === 'anatomy'}
                    className={`flex-1 min-h-[44px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                      visualMode === '3d' && threeDViewMode === 'anatomy'
                        ? 'bg-[#F04E23] text-white'
                        : 'text-[var(--alba-ink-secondary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    Anatomía 3D
                  </button>
                </>
              )}
              <button
                type="button"
                data-testid="guide-mode-2d-btn"
                onClick={() => setVisualMode('svg')}
                aria-pressed={visualMode === 'svg'}
                className={`flex-1 min-h-[44px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                  visualMode === 'svg'
                    ? 'bg-[#111315] dark:bg-white text-white dark:text-[#111315]'
                    : 'text-[var(--alba-ink-secondary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
                }`}
              >
                Esquema 2D
              </button>
              {parsedVideo && (
                <button
                  type="button"
                  data-testid="guide-mode-video-btn"
                  onClick={() => setVisualMode('video')}
                  aria-pressed={visualMode === 'video'}
                  className={`flex-1 min-h-[44px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap inline-flex items-center justify-center gap-1 transition-colors ${
                    visualMode === 'video'
                      ? 'bg-[#F04E23] text-white'
                      : 'text-[var(--alba-ink-secondary)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06]'
                  }`}
                >
                  <Video className="w-3.5 h-3.5 shrink-0" />
                  Video
                </button>
              )}
            </div>
          )}

          {parsedVideo && visualMode === 'video' ? (
            parsedVideo.kind === 'youtube' || parsedVideo.kind === 'vimeo' ? (
              <div className="w-full aspect-video rounded-2xl overflow-hidden bg-black border border-[var(--alba-hairline)]">
                <iframe
                  src={parsedVideo.src}
                  title={`Demostración técnica de ${exercise.name}`}
                  loading="lazy"
                  className="w-full h-full"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              </div>
            ) : (
              <video
                src={parsedVideo.src}
                controls
                playsInline
                preload="metadata"
                className="w-full h-52 sm:h-60 rounded-2xl bg-black object-contain border border-[var(--alba-hairline)]"
              />
            )
          ) : safeImageUrl && visualMode === 'svg' ? (
            <div className="rounded-2xl overflow-hidden border border-[var(--alba-hairline)] bg-black">
              <img
                  decoding="async"
                  loading="lazy"
                src={safeImageUrl}
                alt={`Demostración de ${exercise.name}`}
                className="w-full max-h-64 object-contain"
              />
            </div>
          ) : visualMode === '3d' && demoResolution?.verified ? (
            <div
              data-testid="guide-3d-stage"
              className="rounded-2xl bg-gradient-to-br from-[#171A21] to-[#0D1014] border border-[var(--alba-hairline)] p-3.5 sm:p-4 space-y-3 text-white"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#F04E23]">
                    <ClipboardCheck className="w-3.5 h-3.5 shrink-0" />
                    {threeDViewMode === 'anatomy'
                      ? 'Anatomía 3D · Músculos implicados'
                      : `Demostración 3D Alba Coach · ${demoResolution.spec.label}`}
                  </p>
                  <p className="text-xs text-zinc-400 font-mono-num mt-0.5">
                    {threeDViewMode === 'anatomy'
                      ? 'Modelo anatómico 3D interactivo (arrastra para rotar 360°)'
                      : rigReport?.rigBackend === 'anatomy-coach-3d'
                        ? 'Coach 3D anatómico Alba + maquinaria y pesas GLB'
                        : rigReport?.rigBackend === 'glb-rigged'
                          ? 'Modelo GLB riggeado + equipo 3D'
                          : 'Rig biomecánico 3D + maquinaria y pesas GLB'}
                  </p>
                </div>
              </div>

              <div className="relative h-64 sm:h-72 w-full rounded-xl overflow-hidden bg-[#0D1014] border border-white/[0.06]">
                <AlbaMascot3D
                  pose="idle"
                  interactive
                  cameraAngle={cameraAngle}
                  exerciseSpec={demoResolution.spec}
                  displayMode={threeDViewMode}
                  exerciseName={exercise.name}
                  primaryMuscles={muscleHighlights.primary}
                  secondaryMuscles={muscleHighlights.secondary}
                  paused={paused}
                  loop={loop}
                  playbackSpeed={playbackSpeed}
                  restartSignal={restartSignal}
                  controlledProgress01={controlledPhaseProgress}
                  fallback2DNode={
                    <ExerciseSchematicSvg
                      compact
                      pattern={guide.schematicPattern}
                      visual2D={guide.visual2D}
                      biomechanics={guide.biomechanics}
                      brainSpec={guide.brainSpec}
                      coherence={guide.coherence}
                      exerciseName={exercise.name}
                    />
                  }
                  onPhaseLabelChange={setPhaseLabel}
                  onCapabilitiesDetected={setRigReport}
                  className="w-full h-full"
                  ariaLabel={
                    threeDViewMode === 'anatomy'
                      ? `Modelo anatómico 3D de ${exercise.name}`
                      : `Demostración 3D de ${exercise.name}`
                  }
                />
                {threeDViewMode === 'exercise' && phaseLabel && (
                  <div className="pointer-events-none absolute bottom-2.5 left-2.5 rounded-lg bg-black/85 px-2.5 py-1 text-xs font-semibold text-white border border-white/10">
                    {phaseLabel}
                  </div>
                )}
              </div>

              {threeDViewMode === 'anatomy' ? (
                <div
                  data-testid="anatomy-3d-legend"
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white/[0.05] border border-white/[0.08] px-3 py-2 text-xs text-zinc-200"
                >
                  <span>
                    <strong className="text-[#F04E23]">Principales:</strong>{' '}
                    {muscleHighlights.primary.length > 0
                      ? muscleHighlights.primary.map((m) => MUSCLE_REGION_LABELS[m]).join(' · ')
                      : exercise.muscleGroup}
                  </span>
                  {muscleHighlights.secondary.length > 0 && (
                    <span className="text-zinc-300">
                      <strong className="text-amber-400">Secundarios:</strong>{' '}
                      {muscleHighlights.secondary.map((m) => MUSCLE_REGION_LABELS[m]).join(' · ')}
                    </span>
                  )}
                </div>
              ) : (
                /* Phase Selector synced identically with 2D Kinematic Core */
                <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="Fases del movimiento 3D">
                  {guide.brainSpec.phases.map((ph) => {
                    const active =
                      controlledPhaseProgress !== null &&
                      Math.abs(controlledPhaseProgress - ph.t) < 0.04;
                    return (
                      <button
                        key={ph.id}
                        type="button"
                        onClick={() => {
                          setPaused(true);
                          setControlledPhaseProgress(ph.t);
                        }}
                        aria-pressed={active}
                        className={`min-h-[44px] px-2 py-1 rounded-lg text-xs font-bold transition-colors truncate ${
                          active
                            ? 'bg-[#F04E23] text-white'
                            : 'bg-white/[0.07] text-zinc-200 hover:bg-white/[0.14]'
                        }`}
                      >
                        {ph.shortLabel}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Camera Angles & Playback Controls */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Ángulo de cámara">
                  {CAMERA_ANGLES.map((ang) => (
                    <button
                      key={ang.id}
                      type="button"
                      onClick={() => setCameraAngle(ang.id)}
                      className={`min-h-[44px] px-3 rounded-lg text-xs font-semibold transition-colors ${
                        cameraAngle === ang.id
                          ? 'bg-[#F04E23] text-white'
                          : 'bg-white/[0.07] text-zinc-300 hover:bg-white/[0.14]'
                      }`}
                    >
                      {ang.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (controlledPhaseProgress !== null) {
                        setControlledPhaseProgress(null);
                        setPaused(false);
                      } else {
                        setPaused((p) => !p);
                      }
                    }}
                    className="min-h-[44px] px-3 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] text-xs font-semibold inline-flex items-center gap-1"
                  >
                    {paused || controlledPhaseProgress !== null ? (
                      <Play className="w-3.5 h-3.5" />
                    ) : (
                      <Pause className="w-3.5 h-3.5" />
                    )}
                    {paused || controlledPhaseProgress !== null ? 'Reproducir' : 'Pausa'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLoop((v) => !v);
                    }}
                    aria-pressed={loop}
                    className={`min-h-[44px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1 transition-colors ${
                      loop
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                        : 'bg-white/[0.08] text-zinc-300'
                    }`}
                  >
                    <Repeat className="w-3.5 h-3.5" />
                    {loop ? 'Bucle' : '1 ciclo'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setControlledPhaseProgress(null);
                      setPaused(false);
                      setRestartSignal((n) => n + 1);
                    }}
                    aria-label="Repetir demostración desde el inicio"
                    className="min-h-[44px] px-3 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Repetir
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
                <span>
                  {guide.brainSpec.equipment.label}
                  {guide.brainSpec.equipment.benchAngleDeg !== null
                    ? ` · ${guide.brainSpec.equipment.benchAngleDeg}°`
                    : ''}
                </span>
                <div className="flex items-center gap-1" role="group" aria-label="Velocidad de reproducción">
                  <span>Velocidad:</span>
                  {PLAYBACK_SPEEDS.map((spd) => (
                    <button
                      key={spd}
                      type="button"
                      onClick={() => setPlaybackSpeed(spd)}
                      className={`min-h-[44px] min-w-[44px] px-2 rounded-md font-mono-num font-semibold ${
                        playbackSpeed === spd
                          ? 'bg-white text-[#111315]'
                          : 'bg-white/[0.07] text-zinc-300 hover:bg-white/[0.14]'
                      }`}
                    >
                      {spd}×
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <ExerciseSchematicSvg
              pattern={guide.schematicPattern}
              visual2D={guide.visual2D}
              biomechanics={guide.biomechanics}
              brainSpec={guide.brainSpec}
              coherence={guide.coherence}
              exerciseName={exercise.name}
              controlledProgress01={controlledPhaseProgress}
              onProgressChange={(p) => setControlledPhaseProgress(p)}
            />
          )}

          {/* Unified 2D/3D Biomechanical Engine Interpretation Strip */}
          {guide.biomechanics.confidence >= 0.55 && (
            <div
              data-testid="biomechanical-engine-summary"
              className="rounded-xl border border-[var(--alba-hairline)] bg-[#F4F4F2]/75 dark:bg-[#0D1015]/85 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
            >
              <div className="min-w-0">
                <span className="font-bold text-[#F04E23]">Motor Biomecánico 2D/3D</span>
                <span className="text-zinc-500 dark:text-zinc-400"> · </span>
                <span className="text-zinc-700 dark:text-zinc-200 font-medium">
                  {guide.biomechanics.biomechanicalDetailsSummary || guide.biomechanics.summaryLine}
                </span>
              </div>
              <span className="text-emerald-700 dark:text-emerald-400 font-semibold shrink-0">
                2D y 3D sincronizados con la técnica escrita
              </span>
            </div>
          )}

          {demoResolution && !demoResolution.verified && (
            <div className="flex justify-end">
              <span
                data-testid="exercise-3d-pending-validation"
                className="text-xs font-semibold text-zinc-500 dark:text-zinc-400"
              >
                Demo 3D: pendiente de validación técnica
              </span>
            </div>
          )}
        </div>

        {/* Pasos de técnica (3-4 pasos) + Claves rápidas */}
        <div className="mt-4 rounded-2xl border border-[var(--alba-hairline)] bg-[#F4F4F2]/70 dark:bg-[#0A0C0F]/70 p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold text-[var(--alba-ink)] flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-[#F04E23] shrink-0" />
              Pasos de técnica (3–4 claves)
            </p>
            <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
              Nivel: <span className="capitalize text-[var(--alba-ink)]">{guide.difficulty}</span>
            </span>
          </div>
          <ol className="space-y-1.5">
            {guide.steps.slice(0, 4).map((stepText, idx) => (
              <li
                key={idx}
                className="flex items-start gap-2 text-xs text-zinc-700 dark:text-zinc-200 leading-relaxed"
              >
                <span className="font-mono-num font-bold text-[#F04E23] shrink-0">
                  {idx + 1}.
                </span>
                <span>{stepText}</span>
              </li>
            ))}
          </ol>
          {guide.technicalCues.length > 0 && (
            <div className="pt-1 flex flex-wrap gap-1.5">
              {guide.technicalCues.map((cue) => (
                <span
                  key={cue}
                  className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                >
                  <CheckCircle2 className="w-3 h-3" />
                  {cue}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* 1. Posición inicial exacta & 2. Agarre / colocación del implemento */}
        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="rounded-2xl bg-[var(--alba-surface-subtle)] p-4 border border-[var(--alba-hairline)] space-y-1.5">
            <p className="text-xs font-bold uppercase tracking-wide text-[#F04E23]">
              1. Posición inicial exacta
            </p>
            <p className="text-xs leading-relaxed text-zinc-700 dark:text-zinc-200">
              {guide.setup}
            </p>
            <p className="text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
              <strong>Activación previa:</strong> {guide.phases.preparacion}
            </p>
          </div>

          <div className="rounded-2xl bg-[var(--alba-surface-subtle)] p-4 border border-[var(--alba-hairline)] space-y-1.5">
            <p className="text-xs font-bold uppercase tracking-wide text-[#F04E23] flex items-center gap-1.5">
              <GripHorizontal className="w-3.5 h-3.5 shrink-0" />
              2. Agarre y colocación del implemento
            </p>
            <p className="text-xs leading-relaxed text-zinc-700 dark:text-zinc-200">
              {guide.gripPlacement}
            </p>
            <p className="text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
              <strong>Equipo:</strong> {guide.equipmentLabel}
            </p>
          </div>
        </div>

        {/* 3. Fase excéntrica y concéntrica */}
        <div className="mt-4 rounded-2xl border border-[var(--alba-hairline)] p-4 space-y-3">
          <p className="text-xs font-bold text-[var(--alba-ink)] flex items-center gap-1.5">
            <Layers className="w-4 h-4 text-[#F04E23]" />
            3. Fase excéntrica, punto de tensión y fase concéntrica
          </p>
          <dl className="space-y-2.5">
            <div className="flex items-start gap-2.5 text-xs">
              <span className="font-mono-num font-bold text-[#F04E23] shrink-0">EXC</span>
              <div>
                <dt className="font-semibold text-[var(--alba-ink)]">Fase excéntrica</dt>
                <dd className="text-zinc-600 dark:text-zinc-300">{guide.phases.excentrica}</dd>
              </div>
            </div>
            <div className="flex items-start gap-2.5 text-xs">
              <span className="font-mono-num font-bold text-[#F04E23] shrink-0">ISO</span>
              <div>
                <dt className="font-semibold text-[var(--alba-ink)]">
                  Máxima tensión / Isometría
                </dt>
                <dd className="text-zinc-600 dark:text-zinc-300">{guide.phases.tensionMaxima}</dd>
              </div>
            </div>
            <div className="flex items-start gap-2.5 text-xs">
              <span className="font-mono-num font-bold text-[#F04E23] shrink-0">CON</span>
              <div>
                <dt className="font-semibold text-[var(--alba-ink)]">Fase concéntrica</dt>
                <dd className="text-zinc-600 dark:text-zinc-300">{guide.phases.concentrica}</dd>
              </div>
            </div>
          </dl>
        </div>

        {/* 4. Error común y errores frecuentes a evitar */}
        <div className="mt-4 rounded-2xl border border-amber-500/30 bg-amber-500/[0.06] p-4 space-y-2">
          <p className="text-xs font-bold text-[var(--alba-ink)] flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
            4. Error común y puntos a evitar
          </p>
          <ol className="space-y-1.5">
            {topMistakes.map((mistake, idx) => (
              <li
                key={idx}
                className="flex items-start gap-2 text-xs text-zinc-700 dark:text-zinc-200 leading-relaxed"
              >
                <span className="font-mono-num font-bold text-amber-600 dark:text-amber-400 shrink-0">
                  0{idx + 1}.
                </span>
                <span>{mistake}</span>
              </li>
            ))}
          </ol>
        </div>

        {/* 5. Músculos principales y estabilizadores */}
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="rounded-2xl bg-[var(--alba-surface-subtle)] p-3.5 border border-[var(--alba-hairline)]">
            <p className="text-xs font-bold uppercase tracking-wide text-[#F04E23]">
              5. Músculos principales
            </p>
            <p className="mt-1 text-xs leading-relaxed text-zinc-700 dark:text-zinc-200">
              {guide.primaryMuscles}
            </p>
          </div>
          <div className="rounded-2xl bg-[var(--alba-surface-subtle)] p-3.5 border border-[var(--alba-hairline)]">
            <p className="text-xs font-bold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
              Estabilizadores y sinergistas
            </p>
            <p className="mt-1 text-xs leading-relaxed text-zinc-700 dark:text-zinc-200">
              {guide.secondaryMusclesList.length > 0
                ? `${guide.secondaryMusclesList.join(', ')} · ${guide.stabilizerMuscles}`
                : guide.stabilizerMuscles}
            </p>
          </div>
        </div>

        {/* Additional Coaching Details */}
        <div className="mt-4 divide-y divide-black/[0.06] dark:divide-white/[0.06]">
          <div className="py-3.5 flex items-start gap-2.5">
            <Wind className="w-4 h-4 text-sky-500 shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-bold text-[var(--alba-ink)]">
                Respiración y presión intraabdominal
              </p>
              <p className="mt-0.5 text-xs text-zinc-600 dark:text-zinc-300">
                {guide.breathing}
              </p>
            </div>
          </div>

          <div className="py-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <p className="text-xs font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                <ArrowUpRight className="w-3.5 h-3.5" />
                Progresiones
              </p>
              <ul className="mt-1 space-y-1">
                {guide.progressions.map((p, idx) => (
                  <li key={idx} className="text-xs text-zinc-600 dark:text-zinc-300">
                    · {p}
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="text-xs font-bold text-sky-700 dark:text-sky-400 flex items-center gap-1">
                <ArrowDownRight className="w-3.5 h-3.5" />
                Regresiones / adaptaciones
              </p>
              <ul className="mt-1 space-y-1">
                {guide.regressions.map((r, idx) => (
                  <li key={idx} className="text-xs text-zinc-600 dark:text-zinc-300">
                    · {r}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="py-3.5">
            <p className="text-xs font-bold text-[var(--alba-ink)] flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-500" />
              Claves de seguridad articular
            </p>
            <ul className="mt-1.5 space-y-1">
              {guide.jointSafetyCues.map((cue, idx) => (
                <li key={idx} className="text-xs text-zinc-600 dark:text-zinc-300">
                  · {cue}
                </li>
              ))}
            </ul>
          </div>

          <p className="pt-3 text-xs text-zinc-500 dark:text-zinc-400">
            Referencia técnica: {guide.sourceAttribution}
          </p>
        </div>

        <div className="mt-4 flex flex-col sm:flex-row gap-2.5">
          {onSaveToLibrary && (
            <button
              type="button"
              disabled={savingToLibrary}
              onClick={async () => {
                if (savingToLibrary) return;
                setSavingToLibrary(true);
                try {
                  const slug = exercise.name
                    .toLowerCase()
                    .replace(/[^a-z0-9]+/g, '-')
                    .replace(/(^-|-$)/g, '')
                    .slice(0, 48);
                  const fullContent = [
                    `Patrón: ${guide.patternName} | Equipo: ${guide.equipmentLabel} | Nivel: ${guide.difficulty}`,
                    `Posición inicial: ${guide.setup}`,
                    `Agarre: ${guide.gripPlacement}`,
                    `Fase excéntrica: ${guide.phases.excentrica}`,
                    `Máxima tensión: ${guide.phases.tensionMaxima}`,
                    `Fase concéntrica: ${guide.phases.concentrica}`,
                    `Errores a evitar: ${topMistakes.join(' · ')}`,
                    `Músculos principales: ${guide.primaryMuscles}`,
                    `Respiración: ${guide.breathing}`,
                    `Seguridad articular: ${guide.jointSafetyCues.join(' · ')}`,
                  ].join('\n');
                  await onSaveToLibrary({
                    id: `ex-${slug || 'ficha'}`,
                    kind: 'exercise_guide',
                    title: `Ficha técnica: ${exercise.name}`,
                    topicId: 'exercise_technique',
                    topicLabel: 'Técnica de Ejercicio',
                    summary: `${guide.patternName} · ${exercise.muscleGroup} · ${guide.equipmentLabel}`,
                    content: fullContent,
                    exerciseName: exercise.name,
                    muscleGroup: exercise.muscleGroup,
                  });
                  setSavedToLibrary(true);
                } finally {
                  setSavingToLibrary(false);
                }
              }}
              className={`sm:flex-1 min-h-[48px] px-4 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors ${
                savedToLibrary
                  ? 'bg-emerald-600 text-white'
                  : 'border border-[#F04E23]/40 bg-[#F04E23]/10 text-[#F04E23] hover:bg-[#F04E23]/18'
              }`}
            >
              {savedToLibrary ? (
                <>
                  <BookmarkCheck className="w-4 h-4 shrink-0" />
                  Guardada en Biblioteca
                </>
              ) : (
                <>
                  <Bookmark className="w-4 h-4 shrink-0" />
                  {savingToLibrary ? 'Guardando...' : 'Guardar ficha en Biblioteca'}
                </>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="sm:flex-1 min-h-[48px] rounded-xl bg-[#111315] dark:bg-white text-white dark:text-[#111315] text-sm font-semibold hover:opacity-90 transition-opacity"
          >
            Cerrar ficha técnica
          </button>
        </div>
      </div>
    </div>
  );
};

export default ExerciseGuideModal;
