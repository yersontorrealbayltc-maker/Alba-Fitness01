import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  Dumbbell,
  Pause,
  Play,
  PlayCircle,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  EXERCISE_CATALOG,
  ExerciseCatalogEntry,
  ExerciseDifficulty,
  ExerciseEquipmentType,
  findExerciseCatalogEntry,
} from '../data/exerciseCatalog';
import { ALBA_CLASSES } from '../design/tokens';
import { useReducedMotionPreference } from '../hooks/useReducedMotionPreference';
import {
  ENGINE_EXERCISES,
  EQUIPMENT_LABELS as ENGINE_EQUIPMENT_LABELS,
  SPORTS_CATALOG,
  type EngineExerciseEntry,
} from '../trainingEngine';
import { ExerciseItem, LIFT_MUSCLE_GROUPS } from '../types';
import { resolveVerifiedExerciseAnimation } from '../utils/albaExerciseAnimations';
import type { CameraAnglePreset } from '../utils/albaMascotPoses';
import { getExerciseMovementGuide } from '../utils/exerciseGuides';
import { normalizeExerciseKey } from '../utils/fitnessUtils';
import { useLightModeSettings } from '../utils/lightModePreference';
import { afterNextPaint, finishPerfMark, recordPerfSample } from '../utils/perf';
import {
  computeRoutineMuscleHighlights,
  MUSCLE_REGION_LABELS,
} from '../utils/routineBuilderUtils';
import { AlbaMascot3D } from './AlbaMascot3D';
import { ExerciseHeroVisual } from './routines/ExerciseHeroVisual';
import { ExerciseSchematicSvg } from './routines/ExerciseSchematicSvg';
import { Kinematic2DCanvasSvg } from './routines/Kinematic2DCanvasSvg';

interface ExerciseExplorerModalProps {
  onClose: () => void;
  onSelectForGuide: (exercise: ExerciseItem) => void;
  onAddExerciseToRoutine?: (entry: ExerciseCatalogEntry) => void;
}

interface ExplorerItem extends ExerciseCatalogEntry {
  categoryLabel?: string;
  sports?: string[];
  requiresSupervision?: boolean;
  commonMistake?: string;
  holdSeconds?: number;
  distanceMeters?: number;
}

interface FilterState {
  muscleGroup: string;
  equipment: ExerciseEquipmentType | 'all';
  difficulty: ExerciseDifficulty | 'all';
  sportFilter: string;
}

const INITIAL_FILTERS: FilterState = {
  muscleGroup: 'all',
  equipment: 'all',
  difficulty: 'all',
  sportFilter: 'all',
};

const QUICK_MUSCLE_CHIPS: ReadonlyArray<{ id: string; label: string }> = [
  { id: 'all', label: 'Todos' },
  { id: 'Pecho', label: 'Pecho' },
  { id: 'Espalda', label: 'Espalda' },
  { id: 'Piernas', label: 'Piernas' },
  { id: 'Hombros', label: 'Hombros' },
  { id: 'Brazos', label: 'Brazos' },
  { id: 'Core', label: 'Core' },
];

const SEARCH_DEBOUNCE_MS = 200;

const EQUIPMENT_LABELS: Record<ExerciseEquipmentType | 'all', string> = {
  all: 'Todo equipamiento',
  barra: 'Barra olímpica',
  mancuernas: 'Mancuernas',
  polea: 'Poleas / cables',
  maquina: 'Máquinas guiadas',
  peso_corporal: 'Peso corporal',
  barra_fija_paralelas: 'Barra fija / paralelas',
  kettlebell: 'Kettlebell',
  cardio_pista: 'Cardio / pista',
};

const DIFFICULTY_LABELS: Record<ExerciseDifficulty | 'all', string> = {
  all: 'Cualquier nivel',
  principiante: 'Principiante',
  intermedio: 'Intermedio',
  avanzado: 'Avanzado',
};

function mapEngineDifficulty(d: EngineExerciseEntry['difficulty']): ExerciseDifficulty {
  if (d === 'beginner') return 'principiante';
  if (d === 'advanced') return 'avanzado';
  return 'intermedio';
}

function mapEngineEquipmentType(ex: EngineExerciseEntry): ExerciseEquipmentType {
  const detail = (ex.equipmentLabelDetail || '').toLowerCase();
  if (detail.includes('kettlebell')) return 'kettlebell';
  if (detail.includes('polea')) return 'polea';
  if (detail.includes('maquina') || detail.includes('máquina')) return 'maquina';
  if (detail.includes('mancuerna')) return 'mancuernas';
  if (
    detail.includes('barra fija') ||
    ex.equipmentRequired.includes('barra_fija') ||
    ex.equipmentRequired.includes('paralelas') ||
    ex.equipmentRequired.includes('anillas')
  ) {
    return 'barra_fija_paralelas';
  }
  if (detail.includes('barra')) return 'barra';
  if (
    ex.equipmentRequired.includes('piscina') ||
    ex.disciplines.includes('endurance') ||
    ex.disciplines.includes('conditioning')
  ) {
    return 'cardio_pista';
  }
  if (ex.equipmentRequired.includes('home_dumbbells')) return 'mancuernas';
  if (ex.equipmentRequired.includes('gym')) return 'barra';
  return 'peso_corporal';
}

function buildUnifiedCatalog(): ExplorerItem[] {
  const out: ExplorerItem[] = [];
  const seenKeys = new Set<string>();

  for (const engineEx of ENGINE_EXERCISES) {
    const key = normalizeExerciseKey(engineEx.name);
    seenKeys.add(key);
    const catalogMatch = findExerciseCatalogEntry(engineEx.name);
    const eqLabel =
      engineEx.equipmentLabelDetail ||
      engineEx.equipmentRequired
        .map((eq) => ENGINE_EQUIPMENT_LABELS[eq] || eq)
        .slice(0, 2)
        .join(' · ') ||
      'Peso corporal';

    if (catalogMatch) {
      out.push({
        ...catalogMatch,
        id: engineEx.id,
        canonicalName: engineEx.name,
        categoryLabel: engineEx.categoryLabel || catalogMatch.patternName,
        sports: engineEx.sports,
        requiresSupervision: engineEx.requiresSupervision,
        commonMistake: engineEx.commonMistake || catalogMatch.mistakes[0],
        holdSeconds: engineEx.defaultHoldSeconds,
        distanceMeters: engineEx.defaultDistanceMeters,
      });
    } else {
      out.push({
        id: engineEx.id,
        canonicalName: engineEx.name,
        aliases: [],
        verified: true,
        patternName: engineEx.movementPattern,
        diagramType: 'unverified',
        muscleGroup: engineEx.muscleGroup,
        equipment: mapEngineEquipmentType(engineEx),
        equipmentLabel: eqLabel,
        difficulty: mapEngineDifficulty(engineEx.difficulty),
        defaultLoadType: engineEx.loadType,
        primaryMusclesList: [engineEx.muscleGroup],
        secondaryMusclesList: engineEx.secondaryMuscles,
        targetMuscles: engineEx.targetCapability,
        primaryMuscles: `${engineEx.muscleGroup} (${engineEx.targetCapability})`,
        stabilizerMuscles: engineEx.secondaryMuscles.join(', ') || 'Core y estabilizadores',
        goalTags: engineEx.disciplines,
        setup: engineEx.movementIntent,
        gripPlacement: `Equipo: ${eqLabel}`,
        phases: {
          preparacion: engineEx.cues[0] || engineEx.movementIntent,
          excentrica: 'Controla la fase de descenso sin perder alineación.',
          tensionMaxima: engineEx.cues[1] || engineEx.movementIntent,
          concentrica: engineEx.cues[2] || 'Completa el recorrido limpio.',
        },
        steps: engineEx.cues,
        breathing: 'Inhala en preparación y exhala en esfuerzo principal.',
        mistakes: engineEx.commonMistake ? [engineEx.commonMistake] : [],
        jointSafetyCues: engineEx.safetyWarning ? [engineEx.safetyWarning] : [],
        technicalCues: engineEx.cues.slice(0, 4),
        progressions: [],
        regressions: [],
        sourceAttribution: 'Catálogo técnico Alba Fitness',
        categoryLabel: engineEx.categoryLabel || engineEx.disciplines[0],
        sports: engineEx.sports,
        requiresSupervision: engineEx.requiresSupervision,
        commonMistake: engineEx.commonMistake,
        holdSeconds: engineEx.defaultHoldSeconds,
        distanceMeters: engineEx.defaultDistanceMeters,
      });
    }
  }

  for (const cat of EXERCISE_CATALOG) {
    const key = normalizeExerciseKey(cat.canonicalName);
    if (!seenKeys.has(key)) {
      seenKeys.add(key);
      out.push({
        ...cat,
        categoryLabel: cat.patternName,
      });
    }
  }

  return out;
}

function toGuideExerciseItem(entry: ExplorerItem): ExerciseItem {
  return {
    id: entry.id,
    name: entry.canonicalName,
    muscleGroup: entry.muscleGroup,
    sets: 3,
    reps: entry.defaultLoadType === 'isometric' ? '30 s' : '10',
    weightKg: entry.defaultLoadType === 'external_load' ? 20 : 0,
    restSeconds: 90,
    loadType: entry.defaultLoadType,
    ...(entry.holdSeconds ? { holdSeconds: entry.holdSeconds } : {}),
    ...(entry.distanceMeters ? { distanceMeters: entry.distanceMeters } : {}),
  };
}

function filterCatalog(
  catalog: ExplorerItem[],
  query: string,
  filters: FilterState
): ExplorerItem[] {
  const q = normalizeExerciseKey(query);
  return catalog.filter((entry) => {
    if (filters.muscleGroup !== 'all' && entry.muscleGroup !== filters.muscleGroup) return false;
    if (filters.equipment !== 'all' && entry.equipment !== filters.equipment) return false;
    if (filters.difficulty !== 'all' && entry.difficulty !== filters.difficulty) return false;
    if (filters.sportFilter !== 'all' && !(entry.sports || []).includes(filters.sportFilter)) {
      return false;
    }
    if (!q) return true;
    return (
      normalizeExerciseKey(entry.canonicalName).includes(q) ||
      normalizeExerciseKey(entry.patternName).includes(q) ||
      normalizeExerciseKey(entry.categoryLabel || '').includes(q) ||
      entry.aliases.some((al) => normalizeExerciseKey(al).includes(q)) ||
      entry.primaryMusclesList.some((m) => normalizeExerciseKey(m).includes(q))
    );
  });
}

function countActiveFilters(filters: FilterState): number {
  let count = 0;
  if (filters.muscleGroup !== 'all') count += 1;
  if (filters.equipment !== 'all') count += 1;
  if (filters.difficulty !== 'all') count += 1;
  if (filters.sportFilter !== 'all') count += 1;
  return count;
}

interface LazySchematicThumbnailProps {
  entry: ExplorerItem;
  scrollRootRef: React.RefObject<HTMLDivElement | null>;
  reducedMotion: boolean;
}

const LazySchematicThumbnail: React.FC<LazySchematicThumbnailProps> = React.memo(
  ({ entry, scrollRootRef, reducedMotion }) => {
    const holderRef = useRef<HTMLDivElement | null>(null);
    const [isVisible, setIsVisible] = useState<boolean>(
      () => typeof IntersectionObserver === 'undefined'
    );

    useEffect(() => {
      if (isVisible) return;
      const node = holderRef.current;
      if (!node || typeof IntersectionObserver === 'undefined') {
        setIsVisible(true);
        return;
      }

      const observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((item) => item.isIntersecting)) {
            setIsVisible(true);
            observer.disconnect();
          }
        },
        {
          root: scrollRootRef.current,
          rootMargin: '120px 0px',
          threshold: 0.01,
        }
      );

      observer.observe(node);
      return () => observer.disconnect();
    }, [isVisible, scrollRootRef]);

    const thumbnailGuide = useMemo(() => {
      if (!isVisible) return null;
      return getExerciseMovementGuide(entry.canonicalName, entry.muscleGroup, entry.id);
    }, [isVisible, entry.canonicalName, entry.muscleGroup, entry.id]);


    return (
      <div
        ref={holderRef}
        data-testid={`explorer-thumb-${entry.id}`}
        data-schematic-loaded={isVisible ? 'true' : 'false'}
        className="w-[72px] h-[60px] shrink-0 rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] flex items-center justify-center overflow-hidden p-0.5"
      >
        {!isVisible ? (
          <div
            aria-hidden="true"
            className={`w-full h-full rounded-lg bg-[var(--alba-hairline)] ${
              reducedMotion ? '' : 'animate-pulse'
            }`}
          />
        ) : thumbnailGuide && thumbnailGuide.brainSpec.validationStatus === 'validated' ? (
          <Kinematic2DCanvasSvg
            biomechanics={thumbnailGuide.biomechanics}
            brainSpec={thumbnailGuide.brainSpec}
            exerciseName={entry.canonicalName}
            patternTag={thumbnailGuide.schematicPattern ?? thumbnailGuide.brainSpec.archetype}
            staticSnapshot
            snapshotProgress={0.5}
            className="w-full h-full border-0 rounded-none bg-transparent"
          />
        ) : (
          <Dumbbell
            className="w-5 h-5 text-[var(--alba-ink-muted)]"
            aria-hidden="true"
          />
        )}
      </div>
    );
  }
);
LazySchematicThumbnail.displayName = 'LazySchematicThumbnail';

interface ExerciseDetailViewProps {
  entry: ExplorerItem;
  onBack: () => void;
  onClose: () => void;
  onSelectForGuide: (exercise: ExerciseItem) => void;
  onAddExerciseToRoutine?: (entry: ExerciseCatalogEntry) => void;
}

const DETAIL_CAMERA_ANGLES: ReadonlyArray<{ id: CameraAnglePreset; label: string }> = [
  { id: 'three_quarter', label: '3/4' },
  { id: 'front', label: 'Frontal' },
  { id: 'side', label: 'Lateral' },
  { id: 'back', label: 'Posterior' },
];

const ExerciseDetailView: React.FC<ExerciseDetailViewProps> = ({
  entry,
  onBack,
  onClose,
  onSelectForGuide,
  onAddExerciseToRoutine,
}) => {
  const guide = useMemo(
    () => getExerciseMovementGuide(entry.canonicalName, entry.muscleGroup, entry.id),
    [entry.canonicalName, entry.muscleGroup, entry.id]
  );

  const guideExerciseItem = useMemo(() => toGuideExerciseItem(entry), [entry]);

  const muscleHighlights = useMemo(
    () => computeRoutineMuscleHighlights([guideExerciseItem]),
    [guideExerciseItem]
  );

  const demoResolution = useMemo(
    () =>
      resolveVerifiedExerciseAnimation(entry.canonicalName, guide.diagramType, {
        exerciseId: guide.id ?? entry.id,
        patternName: guide.patternName,
        equipmentLabel: guide.equipmentLabel,
        setup: guide.setup,
        gripPlacement: guide.gripPlacement,
        phases: guide.phases,
        steps: guide.steps,
        technicalCues: guide.technicalCues,
        breathing: guide.breathing,
        muscleGroup: entry.muscleGroup,
      }),
    [entry.canonicalName, entry.id, entry.muscleGroup, guide]
  );

  const [detailVisualMode, setDetailVisualMode] = useState<'3d' | 'anatomy' | '2d'>(() =>
    demoResolution.verified ? '3d' : '2d'
  );
  const [cameraAngle, setCameraAngle] = useState<CameraAnglePreset>(
    demoResolution.verified ? demoResolution.spec.defaultCameraAngle : 'three_quarter'
  );
  const [paused, setPaused] = useState(false);
  const [restartSignal, setRestartSignal] = useState(0);
  const [phaseLabel, setPhaseLabel] = useState('');

  useEffect(() => {
    setDetailVisualMode(demoResolution.verified ? '3d' : '2d');
    setCameraAngle(
      demoResolution.verified ? demoResolution.spec.defaultCameraAngle : 'three_quarter'
    );
    setPaused(false);
    setPhaseLabel('');
  }, [entry.id, demoResolution.verified]);

  const steps = guide.steps.length > 0 ? guide.steps : entry.steps;
  const mistakes = guide.mistakes.length > 0 ? guide.mistakes : entry.mistakes;
  const regressions = guide.regressions.length > 0 ? guide.regressions : entry.regressions;
  const progressions = guide.progressions.length > 0 ? guide.progressions : entry.progressions;
  const safetyCues = guide.jointSafetyCues.length > 0 ? guide.jointSafetyCues : entry.jointSafetyCues;

  return (
    <div
      data-testid="explorer-detail-view"
      className="flex flex-col flex-1 min-h-0 overflow-hidden bg-[var(--alba-canvas)]"
    >
      {/* Barra superior fija con botón Volver */}
      <header className="shrink-0 flex items-center justify-between gap-2 px-3 sm:px-5 py-2 border-b border-[var(--alba-hairline)] bg-[var(--alba-surface)] pt-[max(0.5rem,env(safe-area-inset-top))]">
        <button
          type="button"
          data-testid="explorer-detail-back-btn"
          onClick={onBack}
          aria-label="Volver a la lista de Biblioteca"
          className={`min-h-[48px] px-3 rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] ${ALBA_CLASSES.textPrimary} hover:border-[#F04E23] hover:text-[#F04E23] inline-flex items-center gap-1.5 text-sm font-semibold shrink-0 transition-colors`}
        >
          <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Volver</span>
        </button>

        <h2
          className={`font-display text-sm sm:text-base font-extrabold ${ALBA_CLASSES.textPrimary} truncate flex-1 text-center px-1`}
        >
          {entry.canonicalName}
        </h2>

        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar biblioteca de ejercicios"
          className={`min-h-[48px] min-w-[48px] rounded-[var(--alba-radius-sm)] flex items-center justify-center ${ALBA_CLASSES.textMuted} hover:bg-[var(--alba-surface-subtle)] shrink-0 transition-colors`}
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>
      </header>

      {/* Contenido desplazable de la ficha completa */}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 sm:px-6 pt-4 pb-[calc(6rem+env(safe-area-inset-bottom))] md:pb-6 space-y-4">
        {/* Resumen principal */}
        <div className="space-y-1">
          <p className="text-xs font-semibold text-[#F04E23] capitalize">
            {entry.muscleGroup} · {DIFFICULTY_LABELS[entry.difficulty]} · {entry.equipmentLabel}
          </p>
          <h3 className={`font-display text-xl sm:text-2xl font-extrabold ${ALBA_CLASSES.textPrimary}`}>
            {entry.canonicalName}
          </h3>
          <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>
            Patrón: {entry.patternName}
            {entry.categoryLabel && entry.categoryLabel !== entry.patternName
              ? ` · ${entry.categoryLabel}`
              : ''}
          </p>
        </div>

        {/* Selector de demostración: Animación 3D / Anatomía 3D / Esquema 2D */}
        {demoResolution.verified && (
          <div
            data-testid="explorer-detail-visual-switcher"
            role="group"
            aria-label="Vista visual del ejercicio"
            className="flex flex-wrap items-center gap-1.5 p-1 rounded-[var(--alba-radius-md)] bg-[var(--alba-surface)] border border-[var(--alba-hairline)]"
          >
            <button
              type="button"
              data-testid="explorer-mode-3d-btn"
              onClick={() => setDetailVisualMode('3d')}
              aria-pressed={detailVisualMode === '3d'}
              className={`flex-1 min-h-[44px] px-3 rounded-[var(--alba-radius-sm)] text-xs font-semibold whitespace-nowrap transition-colors ${
                detailVisualMode === '3d'
                  ? 'bg-[#F04E23] text-white'
                  : 'text-[var(--alba-ink-secondary)] hover:bg-[var(--alba-surface-subtle)]'
              }`}
            >
              Animación 3D
            </button>
            <button
              type="button"
              data-testid="explorer-mode-anatomy-btn"
              onClick={() => setDetailVisualMode('anatomy')}
              aria-pressed={detailVisualMode === 'anatomy'}
              className={`flex-1 min-h-[44px] px-3 rounded-[var(--alba-radius-sm)] text-xs font-semibold whitespace-nowrap transition-colors ${
                detailVisualMode === 'anatomy'
                  ? 'bg-[#F04E23] text-white'
                  : 'text-[var(--alba-ink-secondary)] hover:bg-[var(--alba-surface-subtle)]'
              }`}
            >
              Anatomía 3D
            </button>
            <button
              type="button"
              data-testid="explorer-mode-2d-btn"
              onClick={() => setDetailVisualMode('2d')}
              aria-pressed={detailVisualMode === '2d'}
              className={`flex-1 min-h-[44px] px-3 rounded-[var(--alba-radius-sm)] text-xs font-semibold whitespace-nowrap transition-colors ${
                detailVisualMode === '2d'
                  ? 'bg-[var(--alba-ink)] text-[var(--alba-canvas)]'
                  : 'text-[var(--alba-ink-secondary)] hover:bg-[var(--alba-surface-subtle)]'
              }`}
            >
              Esquema 2D
            </button>
          </div>
        )}

        {/* Visor 3D interactivo (Personaje 3D + Maquinaria/Pesas GLB o Anatomía 3D) */}
        {demoResolution.verified && (detailVisualMode === '3d' || detailVisualMode === 'anatomy') ? (
          <div
            data-testid="explorer-3d-stage"
            className="rounded-[var(--alba-radius-md)] bg-gradient-to-br from-[#171A21] to-[#0D1014] border border-[var(--alba-hairline)] p-3.5 space-y-3 text-white"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#F04E23]">
                  {detailVisualMode === 'anatomy'
                    ? 'Anatomía 3D · Músculos trabajados'
                    : `Demostración 3D · ${demoResolution.spec.label}`}
                </p>
                <p className="text-xs text-zinc-400">
                  {detailVisualMode === 'anatomy'
                    ? 'Arrastra para girar 360° el modelo anatómico 3D'
                    : 'Arrastra para rotar 360° · Personaje y equipamiento 3D'}
                </p>
              </div>
            </div>

            <div className="relative h-64 sm:h-72 w-full rounded-xl overflow-hidden bg-[#0D1014] border border-white/[0.06]">
              <AlbaMascot3D
                pose="idle"
                interactive
                cameraAngle={cameraAngle}
                exerciseSpec={demoResolution.spec}
                displayMode={detailVisualMode === 'anatomy' ? 'anatomy' : 'exercise'}
                exerciseName={entry.canonicalName}
                primaryMuscles={muscleHighlights.primary}
                secondaryMuscles={muscleHighlights.secondary}
                paused={paused}
                loop
                restartSignal={restartSignal}
                fallback2DNode={
                  <ExerciseSchematicSvg
                    compact
                    pattern={guide.schematicPattern}
                    visual2D={guide.visual2D}
                    biomechanics={guide.biomechanics}
                    brainSpec={guide.brainSpec}
                    coherence={guide.coherence}
                    exerciseName={entry.canonicalName}
                  />
                }
                onPhaseLabelChange={setPhaseLabel}
                className="w-full h-full"
                ariaLabel={
                  detailVisualMode === 'anatomy'
                    ? `Modelo anatómico 3D de ${entry.canonicalName}`
                    : `Demostración 3D de ${entry.canonicalName}`
                }
              />
              {detailVisualMode === '3d' && phaseLabel && (
                <div className="pointer-events-none absolute bottom-2.5 left-2.5 rounded-lg bg-black/85 px-2.5 py-1 text-xs font-semibold text-white border border-white/10">
                  {phaseLabel}
                </div>
              )}
            </div>

            {detailVisualMode === 'anatomy' && (
              <div
                data-testid="explorer-anatomy-3d-legend"
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white/[0.05] border border-white/[0.08] px-3 py-2 text-xs text-zinc-200"
              >
                <span>
                  <strong className="text-[#F04E23]">Principales:</strong>{' '}
                  {muscleHighlights.primary.length > 0
                    ? muscleHighlights.primary.map((m) => MUSCLE_REGION_LABELS[m]).join(' · ')
                    : entry.muscleGroup}
                </span>
                {muscleHighlights.secondary.length > 0 && (
                  <span className="text-zinc-300">
                    <strong className="text-amber-400">Secundarios:</strong>{' '}
                    {muscleHighlights.secondary.map((m) => MUSCLE_REGION_LABELS[m]).join(' · ')}
                  </span>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Ángulo de cámara">
                {DETAIL_CAMERA_ANGLES.map((ang) => (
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

              {detailVisualMode === '3d' && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPaused((p) => !p)}
                    className="min-h-[44px] px-3 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] text-xs font-semibold inline-flex items-center gap-1"
                  >
                    {paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                    {paused ? 'Reproducir' : 'Pausa'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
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
              )}
            </div>
          </div>
        ) : (
          <>
            {/* Mapa anatómico + Esquema visual 2D */}
            <ExerciseHeroVisual
              exerciseId={entry.id}
              exerciseName={entry.canonicalName}
              muscleGroup={entry.muscleGroup}
              compact
            />

            <ExerciseSchematicSvg
              pattern={guide.schematicPattern}
              visual2D={guide.visual2D}
              biomechanics={guide.biomechanics}
              coherence={guide.coherence}
              exerciseName={entry.canonicalName}
            />
          </>
        )}

        {entry.requiresSupervision && (
          <div className="rounded-[var(--alba-radius-md)] border border-red-500/35 bg-red-500/10 p-3.5 flex items-start gap-2.5 text-xs text-red-700 dark:text-red-300 font-semibold">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>Requiere supervisión técnica y nivel mínimo recomendado antes de cargar peso.</span>
          </div>
        )}

        {/* Músculos y preparación */}
        <section className="rounded-[var(--alba-radius-md)] border border-[var(--alba-hairline)] bg-[var(--alba-surface)] p-4 space-y-2 text-xs">
          <p className={`font-display text-sm font-bold ${ALBA_CLASSES.textPrimary}`}>
            Músculos y preparación
          </p>
          <p className={ALBA_CLASSES.textSecondary}>
            <strong className={ALBA_CLASSES.textPrimary}>Primarios:</strong>{' '}
            {entry.primaryMusclesList.join(', ')}
          </p>
          {entry.secondaryMusclesList.length > 0 && (
            <p className={ALBA_CLASSES.textSecondary}>
              <strong className={ALBA_CLASSES.textPrimary}>Secundarios:</strong>{' '}
              {entry.secondaryMusclesList.join(', ')}
            </p>
          )}
          <p className={ALBA_CLASSES.textSecondary}>
            <strong className={ALBA_CLASSES.textPrimary}>Posición inicial:</strong> {entry.setup}
          </p>
          <p className={ALBA_CLASSES.textSecondary}>
            <strong className={ALBA_CLASSES.textPrimary}>Respiración:</strong> {entry.breathing}
          </p>
        </section>

        {/* Pasos de ejecución */}
        {steps.length > 0 && (
          <section className="rounded-[var(--alba-radius-md)] border border-[var(--alba-hairline)] bg-[var(--alba-surface)] p-4 space-y-2.5">
            <p className={`font-display text-sm font-bold ${ALBA_CLASSES.textPrimary}`}>
              Pasos de técnica
            </p>
            <ol className="space-y-2 text-xs">
              {steps.map((step, idx) => (
                <li
                  key={`${entry.id}-step-${idx}`}
                  className={`flex items-start gap-2.5 ${ALBA_CLASSES.textSecondary}`}
                >
                  <span className="w-5 h-5 rounded-full bg-[#F04E23]/12 text-[#F04E23] font-mono-num font-bold text-xs flex items-center justify-center shrink-0">
                    {idx + 1}
                  </span>
                  <span className="leading-relaxed">{step}</span>
                </li>
              ))}
            </ol>
          </section>
        )}

        {/* Errores comunes y seguridad */}
        {(mistakes.length > 0 || safetyCues.length > 0) && (
          <section className="rounded-[var(--alba-radius-md)] border border-[var(--alba-hairline)] bg-[var(--alba-surface)] p-4 space-y-2 text-xs">
            <p className={`font-display text-sm font-bold ${ALBA_CLASSES.textPrimary}`}>
              Errores comunes y seguridad
            </p>
            {mistakes.map((item, idx) => (
              <p
                key={`${entry.id}-mistake-${idx}`}
                className={`leading-relaxed ${ALBA_CLASSES.textSecondary}`}
              >
                • {item}
              </p>
            ))}
            {safetyCues.map((cue, idx) => (
              <p
                key={`${entry.id}-safety-${idx}`}
                className="leading-relaxed text-amber-700 dark:text-amber-300 font-medium"
              >
                • {cue}
              </p>
            ))}
          </section>
        )}

        {/* Regresiones y progresiones */}
        {(regressions.length > 0 || progressions.length > 0) && (
          <section className="rounded-[var(--alba-radius-md)] border border-[var(--alba-hairline)] bg-[var(--alba-surface)] p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            {regressions.length > 0 && (
              <div className="space-y-1">
                <p className={`font-bold ${ALBA_CLASSES.textPrimary}`}>Regresiones</p>
                <p className={ALBA_CLASSES.textMuted}>{regressions.join(' · ')}</p>
              </div>
            )}
            {progressions.length > 0 && (
              <div className="space-y-1">
                <p className={`font-bold ${ALBA_CLASSES.textPrimary}`}>Progresiones</p>
                <p className={ALBA_CLASSES.textMuted}>{progressions.join(' · ')}</p>
              </div>
            )}
          </section>
        )}

        {/* Acciones finales con altura mínima de 48 px */}
        <div className="flex flex-col sm:flex-row items-stretch gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => onSelectForGuide(toGuideExerciseItem(entry))}
            className="flex-1 min-h-[48px] px-4 rounded-[var(--alba-radius-md)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] text-[var(--alba-ink)] hover:border-[#F04E23] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
          >
            <PlayCircle className="w-4 h-4 text-[#F04E23] shrink-0" aria-hidden="true" />
            <span>Abrir guía 2D/3D</span>
          </button>

          {onAddExerciseToRoutine && (
            <button
              type="button"
              onClick={() => onAddExerciseToRoutine(entry)}
              className="flex-1 min-h-[48px] px-4 rounded-[var(--alba-radius-md)] bg-[#F04E23] hover:bg-[#DC4118] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Añadir a rutina</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export const ExerciseExplorerModal: React.FC<ExerciseExplorerModalProps> = ({
  onClose,
  onSelectForGuide,
  onAddExerciseToRoutine,
}) => {
  const reducedMotion = useReducedMotionPreference();
  const [queryText, setQueryText] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [isDebouncing, setIsDebouncing] = useState(false);

  const [filters, setFilters] = useState<FilterState>(INITIAL_FILTERS);
  const [filtersSheetOpen, setFiltersSheetOpen] = useState(false);
  const [draftFilters, setDraftFilters] = useState<FilterState>(INITIAL_FILTERS);

  const { listPageSize } = useLightModeSettings();
  const [visibleCount, setVisibleCount] = useState<number>(listPageSize);
  const [selectedEntry, setSelectedEntry] = useState<ExplorerItem | null>(null);

  const listScrollRef = useRef<HTMLDivElement | null>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const mountStartRef = useRef<number>(
    typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? performance.now()
      : Date.now()
  );

  const fullCatalog = useMemo(() => buildUnifiedCatalog(), []);

  useEffect(() => {
    return afterNextPaint(() => {
      const closed = finishPerfMark('library_open', 'library_open', {
        label: 'Abrir biblioteca de ejercicios',
        meta: { exercises: fullCatalog.length },
      });
      if (!closed) {
        const now =
          typeof performance !== 'undefined' && typeof performance.now === 'function'
            ? performance.now()
            : Date.now();
        recordPerfSample('library_open', Math.max(0, now - mountStartRef.current), {
          label: 'Abrir biblioteca de ejercicios',
          meta: { exercises: fullCatalog.length },
        });
      }
    });
  }, [fullCatalog.length]);

  // Debounce de 200 ms en el buscador
  useEffect(() => {
    if (queryText === debouncedQuery) {
      setIsDebouncing(false);
      return;
    }
    setIsDebouncing(true);
    const timer = window.setTimeout(() => {
      setDebouncedQuery(queryText);
      setIsDebouncing(false);
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [queryText, debouncedQuery]);

  // Bloquea el scroll del fondo mientras el modal está abierto y soporta Escape
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (filtersSheetOpen) {
        setFiltersSheetOpen(false);
      } else if (selectedEntry) {
        setSelectedEntry(null);
      } else {
        onClose();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [filtersSheetOpen, selectedEntry, onClose]);

  const results = useMemo(
    () => filterCatalog(fullCatalog, debouncedQuery, filters),
    [fullCatalog, debouncedQuery, filters]
  );

  const draftPreviewCount = useMemo(
    () => (filtersSheetOpen ? filterCatalog(fullCatalog, debouncedQuery, draftFilters).length : 0),
    [filtersSheetOpen, fullCatalog, debouncedQuery, draftFilters]
  );

  // Reinicia paginación (12 en modo ligero, 24 normal) al cambiar búsqueda, filtros o modo
  useEffect(() => {
    setVisibleCount(listPageSize);
    if (listScrollRef.current) {
      listScrollRef.current.scrollTop = 0;
    }
  }, [debouncedQuery, filters, listPageSize]);

  const visibleItems = useMemo(
    () => results.slice(0, visibleCount),
    [results, visibleCount]
  );
  const hasMore = visibleCount < results.length;

  // Paginación incremental con IntersectionObserver
  useEffect(() => {
    if (!hasMore || selectedEntry) return;
    const sentinel = sentinelRef.current;
    if (!sentinel || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((item) => item.isIntersecting)) {
          setVisibleCount((prev) => Math.min(results.length, prev + listPageSize));
        }
      },
      {
        root: listScrollRef.current,
        rootMargin: '220px 0px',
        threshold: 0.01,
      }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, results.length, selectedEntry, listPageSize]);

  const activeFiltersCount = countActiveFilters(filters);

  const openFiltersSheet = useCallback(() => {
    setDraftFilters(filters);
    setFiltersSheetOpen(true);
  }, [filters]);

  const applyDraftFilters = useCallback(() => {
    setFilters(draftFilters);
    setFiltersSheetOpen(false);
  }, [draftFilters]);

  const clearDraftFilters = useCallback(() => {
    setDraftFilters(INITIAL_FILTERS);
  }, []);

  const clearAllFiltersAndQuery = useCallback(() => {
    setQueryText('');
    setDebouncedQuery('');
    setIsDebouncing(false);
    setFilters(INITIAL_FILTERS);
    setDraftFilters(INITIAL_FILTERS);
  }, []);

  // Chips de filtros activos deslizables horizontalmente (equipamiento, dificultad, deporte y Full Body)
  const activeFilterChips = useMemo(() => {
    const chips: Array<{ id: string; label: string; onRemove: () => void }> = [];
    if (filters.muscleGroup !== 'all' && !QUICK_MUSCLE_CHIPS.some((c) => c.id === filters.muscleGroup)) {
      chips.push({
        id: 'muscle',
        label: filters.muscleGroup,
        onRemove: () => setFilters((prev) => ({ ...prev, muscleGroup: 'all' })),
      });
    }
    if (filters.equipment !== 'all') {
      chips.push({
        id: 'equipment',
        label: EQUIPMENT_LABELS[filters.equipment],
        onRemove: () => setFilters((prev) => ({ ...prev, equipment: 'all' })),
      });
    }
    if (filters.difficulty !== 'all') {
      chips.push({
        id: 'difficulty',
        label: DIFFICULTY_LABELS[filters.difficulty],
        onRemove: () => setFilters((prev) => ({ ...prev, difficulty: 'all' })),
      });
    }
    if (filters.sportFilter !== 'all') {
      const sport = SPORTS_CATALOG.find((s) => s.id === filters.sportFilter);
      chips.push({
        id: 'sport',
        label: sport ? sport.nombre : filters.sportFilter,
        onRemove: () => setFilters((prev) => ({ ...prev, sportFilter: 'all' })),
      });
    }
    return chips;
  }, [filters]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Biblioteca de ejercicios Alba Fitness"
      data-testid="exercise-explorer-modal"
      className="fixed inset-0 z-[60] flex items-stretch md:items-center justify-center bg-black/70 p-0 md:p-4"
    >
      <div
        data-testid="exercise-explorer-container"
        className="w-full max-w-4xl h-[100dvh] max-h-[100dvh] md:h-[88dvh] md:max-h-[88dvh] rounded-none md:rounded-3xl bg-[var(--alba-canvas)] text-[var(--alba-ink)] border-0 md:border md:border-[var(--alba-hairline-strong)] shadow-2xl flex flex-col overflow-hidden"
      >
        {selectedEntry ? (
          <ExerciseDetailView
            entry={selectedEntry}
            onBack={() => setSelectedEntry(null)}
            onClose={onClose}
            onSelectForGuide={onSelectForGuide}
            onAddExerciseToRoutine={onAddExerciseToRoutine}
          />
        ) : (
          <>
            {/* 1. Barra superior fija y compacta */}
            <header
              data-testid="explorer-top-bar"
              className="shrink-0 px-3 sm:px-5 py-2 border-b border-[var(--alba-hairline)] bg-[var(--alba-surface)] flex items-center justify-between gap-2 pt-[max(0.5rem,env(safe-area-inset-top))]"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline gap-2 min-w-0">
                  <h2
                    className={`font-display text-lg sm:text-xl font-extrabold tracking-tight ${ALBA_CLASSES.textPrimary} truncate`}
                  >
                    Biblioteca
                  </h2>
                  <span
                    data-testid="explorer-results-counter"
                    className={`text-xs font-mono-num font-semibold ${ALBA_CLASSES.textMuted} whitespace-nowrap shrink-0`}
                  >
                    {results.length} {results.length === 1 ? 'ejercicio' : 'ejercicios'}
                  </span>
                </div>
                <p className={`hidden md:block text-xs ${ALBA_CLASSES.textMuted} mt-0.5 truncate`}>
                  Fichas biomecánicas con esquema visual, pasos de técnica, errores comunes y progresiones.
                </p>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Cerrar biblioteca de ejercicios"
                className={`min-h-[48px] min-w-[48px] rounded-[var(--alba-radius-sm)] flex items-center justify-center ${ALBA_CLASSES.textMuted} hover:bg-[var(--alba-surface-subtle)] shrink-0 transition-colors`}
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </header>

            {/* 2. Buscador fijo + botón Filtros (n) */}
            <div
              data-testid="explorer-search-bar"
              className="shrink-0 px-3 sm:px-5 pt-2.5 pb-2 bg-[var(--alba-surface)] border-b border-[var(--alba-hairline)] space-y-2"
            >
              <div className="flex items-center gap-2">
                <div className="relative flex-1 min-w-0">
                  <Search
                    className="w-4 h-4 text-[var(--alba-ink-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    data-testid="explorer-search-input"
                    value={queryText}
                    onChange={(e) => setQueryText(e.target.value)}
                    placeholder="Buscar ejercicio..."
                    aria-label="Buscar ejercicio"
                    className="w-full min-h-[48px] rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] pl-10 pr-10 text-sm text-[var(--alba-ink)] placeholder:text-[var(--alba-ink-muted)]"
                  />
                  {queryText && (
                    <button
                      type="button"
                      onClick={() => {
                        setQueryText('');
                        setDebouncedQuery('');
                        setIsDebouncing(false);
                      }}
                      aria-label="Borrar búsqueda"
                      className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] flex items-center justify-center text-[var(--alba-ink-muted)] hover:text-[var(--alba-ink)] rounded-lg"
                    >
                      <X className="w-4 h-4" aria-hidden="true" />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  data-testid="explorer-open-filters-btn"
                  onClick={openFiltersSheet}
                  aria-label={`Abrir filtros${activeFiltersCount > 0 ? `, ${activeFiltersCount} activos` : ''}`}
                  className={`min-h-[48px] px-3.5 rounded-[var(--alba-radius-sm)] border text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                    activeFiltersCount > 0
                      ? 'border-[#F04E23] bg-[#F04E23]/12 text-[#F04E23]'
                      : 'border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] text-[var(--alba-ink)] hover:border-[#F04E23]/60'
                  }`}
                >
                  <SlidersHorizontal className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>
                    {activeFiltersCount > 0 ? `Filtros (${activeFiltersCount})` : 'Filtros'}
                  </span>
                </button>
              </div>

              {/* 3. Fila de chips rápidos (grupos musculares) + chips deslizables de filtros activos */}
              <div
                data-testid="explorer-quick-chips"
                className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5"
                role="group"
                aria-label="Filtros rápidos por grupo muscular"
              >
                {QUICK_MUSCLE_CHIPS.map((chip) => {
                  const isActive = filters.muscleGroup === chip.id;
                  return (
                    <button
                      key={chip.id}
                      type="button"
                      data-testid={`explorer-muscle-chip-${chip.id}`}
                      aria-pressed={isActive}
                      onClick={() =>
                        setFilters((prev) => ({ ...prev, muscleGroup: chip.id }))
                      }
                      className={`min-h-[48px] px-3.5 rounded-[var(--alba-radius-pill)] border text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                        isActive
                          ? 'bg-[#F04E23] border-[#F04E23] text-white'
                          : 'bg-[var(--alba-surface-subtle)] border-[var(--alba-hairline)] text-[var(--alba-ink-secondary)] hover:border-[#F04E23]/60'
                      }`}
                    >
                      {chip.label}
                    </button>
                  );
                })}
              </div>

              {activeFilterChips.length > 0 && (
                <div
                  data-testid="explorer-active-filter-chips"
                  className="flex items-center gap-2 overflow-x-auto no-scrollbar pt-0.5"
                  aria-label="Filtros activos"
                >
                  {activeFilterChips.map((chip) => (
                    <button
                      key={chip.id}
                      type="button"
                      data-testid={`explorer-active-chip-${chip.id}`}
                      onClick={chip.onRemove}
                      aria-label={`Quitar filtro ${chip.label}`}
                      className="min-h-[48px] px-3 rounded-[var(--alba-radius-pill)] border border-[#F04E23]/45 bg-[#F04E23]/10 text-[#F04E23] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <span>{chip.label}</span>
                      <X className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* 4. Lista principal con scroll propio ocupando TODO el espacio restante */}
            <div
              ref={listScrollRef}
              data-testid="explorer-list-scroll"
              className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 sm:px-5 pt-3 pb-[calc(6rem+env(safe-area-inset-bottom))] md:pb-6"
            >
              {isDebouncing ? (
                <div
                  data-testid="explorer-loading-skeletons"
                  role="status"
                  aria-label="Buscando ejercicios"
                  className="grid grid-cols-1 md:grid-cols-2 gap-2.5"
                >
                  {Array.from({ length: 6 }).map((_, idx) => (
                    <div
                      key={`skeleton-${idx}`}
                      className="rounded-[var(--alba-radius-md)] border border-[var(--alba-hairline)] bg-[var(--alba-surface)] p-3 flex items-center gap-3"
                    >
                      <div
                        className={`w-[72px] h-[60px] rounded-[var(--alba-radius-sm)] bg-[var(--alba-surface-subtle)] shrink-0 ${
                          reducedMotion ? '' : 'animate-pulse'
                        }`}
                      />
                      <div className="flex-1 min-w-0 space-y-2">
                        <div
                          className={`h-4 w-3/4 rounded bg-[var(--alba-surface-subtle)] ${
                            reducedMotion ? '' : 'animate-pulse'
                          }`}
                        />
                        <div
                          className={`h-3 w-1/2 rounded bg-[var(--alba-surface-subtle)] ${
                            reducedMotion ? '' : 'animate-pulse'
                          }`}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              ) : results.length === 0 ? (
                <div
                  data-testid="explorer-empty-state"
                  className="py-12 px-4 text-center space-y-4 max-w-sm mx-auto"
                >
                  <div className="w-12 h-12 mx-auto rounded-2xl bg-[var(--alba-surface)] border border-[var(--alba-hairline)] flex items-center justify-center text-[var(--alba-ink-muted)]">
                    <Dumbbell className="w-6 h-6" aria-hidden="true" />
                  </div>
                  <div className="space-y-1">
                    <p className={`text-sm font-bold ${ALBA_CLASSES.textPrimary}`}>
                      Sin resultados.
                    </p>
                    <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>
                      No hay ejercicios que coincidan con tu búsqueda o filtros actuales.
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid="explorer-clear-filters-empty"
                    onClick={clearAllFiltersAndQuery}
                    className="min-h-[48px] px-5 rounded-[var(--alba-radius-md)] bg-[#F04E23] hover:bg-[#DC4118] text-white text-sm font-semibold transition-colors"
                  >
                    Quitar filtros
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <div
                    data-testid="explorer-cards-list"
                    className="grid grid-cols-1 md:grid-cols-2 gap-2.5"
                  >
                    {visibleItems.map((entry) => (
                      <article
                        key={entry.id}
                        data-testid={`explorer-exercise-card-${entry.id}`}
                        className="rounded-[var(--alba-radius-md)] border border-[var(--alba-hairline)] bg-[var(--alba-surface)] hover:border-[#F04E23]/55 transition-colors flex items-center gap-2 pr-2"
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedEntry(entry)}
                          className="flex-1 min-w-0 min-h-[76px] p-2.5 flex items-center gap-3 text-left rounded-[var(--alba-radius-md)] focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#F04E23]"
                        >
                          <LazySchematicThumbnail
                            entry={entry}
                            scrollRootRef={listScrollRef}
                            reducedMotion={reducedMotion}
                          />

                          <div className="min-w-0 flex-1 space-y-1">
                            <h3
                              className={`font-display text-sm font-bold leading-snug ${ALBA_CLASSES.textPrimary} line-clamp-1`}
                            >
                              {entry.canonicalName}
                            </h3>
                            <p className={`text-xs ${ALBA_CLASSES.textMuted} truncate`}>
                              <span className="font-semibold text-[#F04E23]">
                                {entry.muscleGroup}
                              </span>
                              {' · '}
                              <span className="capitalize">{entry.difficulty}</span>
                            </p>
                            <p className={`text-xs ${ALBA_CLASSES.textSecondary} truncate`}>
                              {entry.equipmentLabel}
                            </p>
                          </div>

                          <ChevronRight
                            className="w-4 h-4 text-[var(--alba-ink-muted)] shrink-0"
                            aria-hidden="true"
                          />
                        </button>

                        {onAddExerciseToRoutine && (
                          <button
                            type="button"
                            onClick={() => onAddExerciseToRoutine(entry)}
                            aria-label={`Añadir ${entry.canonicalName} a la rutina`}
                            className="min-h-[48px] min-w-[48px] px-2.5 rounded-[var(--alba-radius-sm)] bg-[#F04E23]/12 text-[#F04E23] hover:bg-[#F04E23] hover:text-white text-xs font-bold inline-flex items-center justify-center shrink-0 transition-colors"
                          >
                            <Plus className="w-4 h-4" aria-hidden="true" />
                          </button>
                        )}
                      </article>
                    ))}
                  </div>

                  {hasMore && (
                    <div
                      ref={sentinelRef}
                      data-testid="explorer-load-more-sentinel"
                      className="pt-2 flex flex-col items-center gap-2"
                    >
                      <button
                        type="button"
                        data-testid="explorer-load-more-btn"
                        onClick={() =>
                          setVisibleCount((prev) => Math.min(results.length, prev + listPageSize))
                        }
                        className="min-h-[48px] px-5 rounded-[var(--alba-radius-md)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] text-[var(--alba-ink)] hover:border-[#F04E23] text-xs font-semibold transition-colors"
                      >
                        Cargar más ({results.length - visibleCount} restantes)
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Hoja inferior de filtros (4 filtros + Aplicar y Limpiar) */}
      {filtersSheetOpen && (
        <div
          data-testid="explorer-filters-sheet-backdrop"
          className="fixed inset-0 z-[70] flex items-end md:items-center justify-center bg-black/60 md:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setFiltersSheetOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Filtros de biblioteca de ejercicios"
            data-testid="explorer-filters-sheet"
            className="w-full max-w-lg max-h-[86dvh] rounded-t-3xl md:rounded-3xl bg-[var(--alba-surface)] text-[var(--alba-ink)] border-t md:border border-[var(--alba-hairline-strong)] shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="pt-2.5 pb-1 flex justify-center md:hidden" aria-hidden="true">
              <span className="w-10 h-1.5 rounded-full bg-[var(--alba-hairline-strong)]" />
            </div>

            <div className="shrink-0 px-4 sm:px-5 py-2.5 border-b border-[var(--alba-hairline)] flex items-center justify-between gap-3">
              <div>
                <h3 className={`font-display text-base font-extrabold ${ALBA_CLASSES.textPrimary}`}>
                  Filtros
                </h3>
                <p className={`text-xs font-mono-num ${ALBA_CLASSES.textMuted}`}>
                  {draftPreviewCount} {draftPreviewCount === 1 ? 'ejercicio coincide' : 'ejercicios coinciden'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFiltersSheetOpen(false)}
                aria-label="Cerrar filtros"
                className={`min-h-[48px] min-w-[48px] rounded-[var(--alba-radius-sm)] flex items-center justify-center ${ALBA_CLASSES.textMuted} hover:bg-[var(--alba-surface-subtle)]`}
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5 space-y-4">
              <label className="block space-y-1.5">
                <span className={`block text-xs font-bold ${ALBA_CLASSES.textSecondary}`}>
                  Grupo muscular
                </span>
                <select
                  data-testid="explorer-filter-muscle"
                  value={draftFilters.muscleGroup}
                  onChange={(e) =>
                    setDraftFilters((prev) => ({ ...prev, muscleGroup: e.target.value }))
                  }
                  className="w-full min-h-[48px] rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3.5 text-sm text-[var(--alba-ink)]"
                >
                  <option value="all">Todos los grupos</option>
                  {LIFT_MUSCLE_GROUPS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className={`block text-xs font-bold ${ALBA_CLASSES.textSecondary}`}>
                  Equipamiento
                </span>
                <select
                  data-testid="explorer-filter-equipment"
                  value={draftFilters.equipment}
                  onChange={(e) =>
                    setDraftFilters((prev) => ({
                      ...prev,
                      equipment: e.target.value as ExerciseEquipmentType | 'all',
                    }))
                  }
                  className="w-full min-h-[48px] rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3.5 text-sm text-[var(--alba-ink)]"
                >
                  {Object.entries(EQUIPMENT_LABELS).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className={`block text-xs font-bold ${ALBA_CLASSES.textSecondary}`}>
                  Dificultad
                </span>
                <select
                  data-testid="explorer-filter-difficulty"
                  value={draftFilters.difficulty}
                  onChange={(e) =>
                    setDraftFilters((prev) => ({
                      ...prev,
                      difficulty: e.target.value as ExerciseDifficulty | 'all',
                    }))
                  }
                  className="w-full min-h-[48px] rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3.5 text-sm text-[var(--alba-ink)]"
                >
                  {Object.entries(DIFFICULTY_LABELS).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className={`block text-xs font-bold ${ALBA_CLASSES.textSecondary}`}>
                  Deporte
                </span>
                <select
                  data-testid="explorer-filter-sport"
                  value={draftFilters.sportFilter}
                  onChange={(e) =>
                    setDraftFilters((prev) => ({ ...prev, sportFilter: e.target.value }))
                  }
                  className="w-full min-h-[48px] rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3.5 text-sm text-[var(--alba-ink)]"
                >
                  <option value="all">Todos los deportes</option>
                  {SPORTS_CATALOG.map((sp) => (
                    <option key={sp.id} value={sp.id}>
                      {sp.nombre}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="shrink-0 px-4 sm:px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-[var(--alba-hairline)] bg-[var(--alba-surface)] flex items-center gap-2.5">
              <button
                type="button"
                data-testid="explorer-filters-clear-btn"
                onClick={clearDraftFilters}
                className="flex-1 min-h-[48px] px-4 rounded-[var(--alba-radius-md)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] text-[var(--alba-ink)] text-sm font-semibold hover:border-[#F04E23]/60 transition-colors"
              >
                Limpiar
              </button>
              <button
                type="button"
                data-testid="explorer-filters-apply-btn"
                onClick={applyDraftFilters}
                className="flex-1 min-h-[48px] px-4 rounded-[var(--alba-radius-md)] bg-[#F04E23] hover:bg-[#DC4118] text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Aplicar</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
