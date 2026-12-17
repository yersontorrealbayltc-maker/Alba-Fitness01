import React from 'react';
import { FileText } from 'lucide-react';
import type {
  ExerciseSchematicPattern,
  ExerciseVisual2DMetadata,
  Visual2DCameraView,
  Visual2DStatus,
} from '../../trainingEngine/types';
import type {
  BiomechanicalCoherenceReport,
  InterpretedBiomechanics,
} from '../../utils/biomechanicalTechniqueInterpreter';
import {
  resolveBiomechanicalBrainSpec,
  type BiomechanicalExerciseSpec,
} from '../../utils/biomechanicalBrain';
import { getVisual2DStatusLabel } from '../../utils/exerciseVisual2DRegistry';
import { getSchematicDefinition } from './exerciseSchematicDrawers';
import { Kinematic2DCanvasSvg } from './Kinematic2DCanvasSvg';

export interface ExerciseSchematicSvgProps {
  pattern?: ExerciseSchematicPattern;
  visual2D?: ExerciseVisual2DMetadata;
  biomechanics?: InterpretedBiomechanics;
  brainSpec?: BiomechanicalExerciseSpec;
  coherence?: BiomechanicalCoherenceReport;
  exerciseName: string;
  compact?: boolean;
  staticSnapshot?: boolean;
  controlledProgress01?: number | null;
  onProgressChange?: (progress01: number) => void;
  className?: string;
}

function getCameraViewLabel(view: Visual2DCameraView): string {
  if (view === 'front') return 'vista frontal';
  if (view === 'three_quarter') return 'vista 3/4';
  return 'vista lateral';
}

export const ExerciseSchematicSvg: React.FC<ExerciseSchematicSvgProps> = ({
  pattern,
  visual2D,
  biomechanics,
  brainSpec,
  coherence,
  exerciseName,
  compact = false,
  staticSnapshot = false,
  controlledProgress01 = null,
  onProgressChange,
  className = '',
}) => {

  const rawPattern = pattern ?? visual2D?.pattern;
  const blockedByCoherence = Boolean(
    rawPattern && coherence && !coherence.coherent && biomechanics && biomechanics.confidence >= 0.55
  );
  const effectivePattern = blockedByCoherence ? undefined : rawPattern;
  const effectiveStatus: Visual2DStatus =
    visual2D?.status ?? (effectivePattern ? 'provisional' : 'unavailable');

  const resolvedBrainSpec =
    brainSpec ??
    (biomechanics ? resolveBiomechanicalBrainSpec({ exerciseName }, biomechanics) : undefined);

  const isPendingTechnicalValidation = Boolean(
    resolvedBrainSpec &&
      (resolvedBrainSpec.validationStatus !== 'validated' ||
        resolvedBrainSpec.openReference?.agreement === 'pending_technical_validation' ||
        resolvedBrainSpec.openReference?.agreement === 'conflict_detected')
  );

  const canUseUnifiedCore = Boolean(
    biomechanics &&
      resolvedBrainSpec &&
      !isPendingTechnicalValidation
  );

  // Unified 2D Kinematic Engine (Single Source of Truth shared with 3D):
  // Always active whenever validated biomechanics are supplied so 2D and 3D stay 100% synchronized.
  if (canUseUnifiedCore && biomechanics && resolvedBrainSpec) {
    return (
      <Kinematic2DCanvasSvg
        biomechanics={biomechanics}
        brainSpec={resolvedBrainSpec}
        exerciseName={exerciseName}
        patternTag={effectivePattern ?? resolvedBrainSpec.archetype}
        compact={compact}
        staticSnapshot={staticSnapshot}
        controlledProgress01={controlledProgress01}
        onProgressChange={onProgressChange}
        className={className}
      />
    );
  }

  // Honest fallback when written technique has insufficient biomechanical signals or pending validation:
  // NEVER render a generic plank_core or misleading schematic.
  if (isPendingTechnicalValidation || !effectivePattern || effectiveStatus === 'unavailable') {
    const reason =
      resolvedBrainSpec?.validationNotice ||
      visual2D?.unavailableReason ||
      'Pendiente de validación técnica. Demostración 2D específica pendiente para este ejercicio.';

    if (compact) {
      return (
        <div
          data-testid="exercise-schematic-unavailable"
          data-visual-status="unavailable"
          className={`rounded-[var(--alba-radius-sm)] bg-[var(--alba-surface)] border border-dashed border-[var(--alba-hairline)] p-3 text-left space-y-1 ${className}`}
        >
          <p className="text-xs font-semibold text-[var(--alba-ink)] inline-flex items-center gap-1.5">
            <FileText className="w-3.5 h-3.5 text-[#F04E23] shrink-0" />
            Demostración 2D específica pendiente
          </p>
          <p className="text-xs text-[var(--alba-ink-muted)] leading-snug line-clamp-2">
            {reason}
          </p>
        </div>
      );
    }

    return (
      <div
        data-testid="exercise-schematic-unavailable"
        data-visual-status="unavailable"
        className={`rounded-2xl border border-dashed border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] p-4 space-y-2 ${className}`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-bold uppercase tracking-wider text-[#F04E23] inline-flex items-center gap-1.5">
            <FileText className="w-3.5 h-3.5 shrink-0" />
            Demostración 2D específica pendiente · Pendiente de validación técnica
          </span>
          <span className="text-zinc-500 dark:text-zinc-400">
            Sin animación genérica aproximada
          </span>
        </div>
        <p className="text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed">
          {reason}
        </p>
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          Preferimos mostrar la ficha técnica escrita antes que un esquema genérico que pueda inducir una postura incorrecta.
        </p>
      </div>
    );
  }

  const def = getSchematicDefinition(effectivePattern);
  const cameraLabel = getCameraViewLabel(visual2D?.cameraView ?? def.cameraView);
  const statusLabel = getVisual2DStatusLabel(effectiveStatus);
  const isIsometricSingle = def.layout === 'isometric' || !def.renderSecondary;
  const vbWidth = def.viewBoxWidth ?? (isIsometricSingle ? 220 : 160);

  if (compact) {
    if (isIsometricSingle) {
      return (
        <div
          data-testid="exercise-schematic-svg"
          data-schematic-pattern={effectivePattern}
          data-visual-status={effectiveStatus}
          className={`rounded-[var(--alba-radius-sm)] bg-[var(--alba-surface)] border border-[var(--alba-hairline)] p-2 text-center ${className}`}
        >
          <p className="text-xs font-semibold text-[var(--alba-ink-muted)] mb-0.5 truncate">
            {visual2D?.variantLabel || def.primaryLabel}
          </p>
          <svg
            viewBox={`0 0 ${vbWidth} 132`}
            role="img"
            aria-label={`${exerciseName} - ${def.primaryLabel}`}
            className="w-full h-24 sm:h-28"
          >
            {def.renderPrimary()}
          </svg>
        </div>
      );
    }

    return (
      <div
        data-testid="exercise-schematic-svg"
        data-schematic-pattern={effectivePattern}
        data-visual-status={effectiveStatus}
        className={`grid grid-cols-2 gap-2 ${className}`}
      >
        <div className="rounded-[var(--alba-radius-sm)] bg-[var(--alba-surface)] border border-[var(--alba-hairline)] p-2 text-center">
          <p className="text-xs font-semibold text-[var(--alba-ink-muted)] mb-0.5 truncate">
            {def.primaryLabel}
          </p>
          <svg
            viewBox={`0 0 ${vbWidth} 132`}
            role="img"
            aria-label={`${exerciseName} - ${def.primaryLabel}`}
            className="w-full h-24 sm:h-28"
          >
            {def.renderPrimary()}
          </svg>
        </div>
        <div className="rounded-[var(--alba-radius-sm)] bg-[var(--alba-surface)] border border-[var(--alba-hairline)] p-2 text-center">
          <p className="text-xs font-semibold text-[var(--alba-ink-muted)] mb-0.5 truncate">
            {def.secondaryLabel}
          </p>
          <svg
            viewBox={`0 0 ${vbWidth} 132`}
            role="img"
            aria-label={`${exerciseName} - ${def.secondaryLabel}`}
            className="w-full h-24 sm:h-28"
          >
            {def.renderSecondary?.()}
          </svg>
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid="exercise-schematic-svg"
      data-schematic-pattern={effectivePattern}
      data-visual-status={effectiveStatus}
      className={`rounded-2xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] p-3.5 sm:p-4 space-y-2.5 ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-bold uppercase tracking-wider text-[#F04E23]">
          Esquema de demostración en {cameraLabel}
        </span>
        <div className="flex items-center gap-2">
          <span className="text-zinc-500 dark:text-zinc-400">
            Sin foto ni video real propio
          </span>
        </div>
      </div>

      {isIsometricSingle ? (
        <div className="rounded-xl bg-white dark:bg-[#141820] border border-[var(--alba-hairline)] p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <p className="text-xs font-semibold text-zinc-700 dark:text-zinc-200">
              {visual2D?.variantLabel || def.primaryLabel}
            </p>
            <span className="text-xs font-semibold text-[#F04E23]">
              Isometría
            </span>
          </div>
          <svg
            viewBox={`0 0 ${vbWidth} 132`}
            role="img"
            aria-label={`${exerciseName} - ${def.primaryLabel}`}
            className="w-full h-32 sm:h-36 max-w-md mx-auto"
          >
            {def.renderPrimary()}
          </svg>
          {def.alignmentCues && def.alignmentCues.length > 0 && (
            <ul className="pt-1 border-t border-[var(--alba-hairline)] grid grid-cols-1 sm:grid-cols-3 gap-1.5 text-left">
              {def.alignmentCues.map((cue) => (
                <li
                  key={cue}
                  className="text-xs text-zinc-600 dark:text-zinc-300 leading-snug"
                >
                  · {cue}
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-xl bg-white dark:bg-[#141820] border border-[var(--alba-hairline)] p-2 text-center">
            <p className="text-xs font-semibold text-zinc-600 dark:text-zinc-300 mb-1">
              {def.primaryLabel}
            </p>
            <svg
              viewBox={`0 0 ${vbWidth} 132`}
              role="img"
              aria-label={`${exerciseName} - ${def.primaryLabel}`}
              className="w-full h-28 sm:h-32"
            >
              {def.renderPrimary()}
            </svg>
          </div>
          <div className="rounded-xl bg-white dark:bg-[#141820] border border-[var(--alba-hairline)] p-2 text-center">
            <p className="text-xs font-semibold text-zinc-600 dark:text-zinc-300 mb-1">
              {def.secondaryLabel}
            </p>
            <svg
              viewBox={`0 0 ${vbWidth} 132`}
              role="img"
              aria-label={`${exerciseName} - ${def.secondaryLabel}`}
              className="w-full h-28 sm:h-32"
            >
              {def.renderSecondary?.()}
            </svg>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
        <p>
          {statusLabel}. Sirve como referencia visual; no sustituye un video ni la supervisión de un entrenador real.
        </p>
        {visual2D?.equipmentCue && (
          <span className="font-medium text-zinc-600 dark:text-zinc-300">
            {visual2D.equipmentCue}
          </span>
        )}
      </div>
    </div>
  );
};

export default ExerciseSchematicSvg;
