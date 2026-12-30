import React, { useMemo } from 'react';
import { Play } from 'lucide-react';
import { ALBA_CLASSES } from '../../design/tokens';
import { CustomExerciseRecord, ExerciseItem } from '../../types';
import { getExerciseMovementGuide } from '../../utils/exerciseGuides';
import {
  computeRoutineMuscleHighlights,
  MUSCLE_REGION_LABELS,
} from '../../utils/routineBuilderUtils';
import { ExerciseSchematicSvg } from './ExerciseSchematicSvg';
import { MuscleMapSvg } from './MuscleMapSvg';

export interface ExerciseHeroVisualProps {
  exerciseId?: string;
  exerciseName: string;
  muscleGroup?: string;
  customExercises?: CustomExerciseRecord[];
  onOpenTechnique?: () => void;
  techniqueButtonLabel?: string;
  compact?: boolean;
  className?: string;
}

export const ExerciseHeroVisual: React.FC<ExerciseHeroVisualProps> = ({
  exerciseId,
  exerciseName,
  muscleGroup = 'Full Body',
  customExercises = [],
  onOpenTechnique,
  techniqueButtonLabel = 'Ver técnica',
  compact = false,
  className = '',
}) => {
  const highlights = useMemo(() => {
    const synthetic: ExerciseItem = {
      id: exerciseId || 'hero-preview',
      name: exerciseName,
      muscleGroup,
      sets: 1,
      reps: '10',
      weightKg: 0,
      restSeconds: 60,
    };
    return computeRoutineMuscleHighlights([synthetic], customExercises);
  }, [exerciseId, exerciseName, muscleGroup, customExercises]);

  const guide = useMemo(
    () => getExerciseMovementGuide(exerciseName, muscleGroup, exerciseId),
    [exerciseName, muscleGroup, exerciseId]
  );

  const primaryLabels = highlights.primary
    .slice(0, 2)
    .map((m) => MUSCLE_REGION_LABELS[m])
    .join(' · ');

  return (
    <div
      data-testid="exercise-hero-visual"
      className={`relative rounded-[var(--alba-radius-lg)] border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] p-3.5 sm:p-4 overflow-hidden ${className}`}
    >
      {/* Top row: primary muscle readout + floating Ver técnica button */}
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="min-w-0">
          <p className="text-xs font-bold text-[var(--alba-accent)] truncate">
            {primaryLabels || muscleGroup}
          </p>
          {!compact && highlights.secondary.length > 0 && (
            <p className={`text-xs ${ALBA_CLASSES.textMuted} truncate`}>
              Secundario:{' '}
              {highlights.secondary
                .slice(0, 2)
                .map((m) => MUSCLE_REGION_LABELS[m])
                .join(', ')}
            </p>
          )}
        </div>

        {onOpenTechnique && (
          <button
            type="button"
            onClick={onOpenTechnique}
            className="min-h-[44px] px-3.5 rounded-[var(--alba-radius-pill)] bg-[var(--alba-surface)] border border-[var(--alba-hairline-strong)] shadow-xs text-xs font-bold text-[var(--alba-ink)] hover:border-[var(--alba-accent)]/60 hover:text-[var(--alba-accent)] inline-flex items-center gap-1.5 transition-colors shrink-0"
          >
            <Play className="w-3.5 h-3.5 fill-current text-[var(--alba-accent)]" />
            <span>{techniqueButtonLabel}</span>
          </button>
        )}
      </div>

      {/* Main anatomical silhouette + canonical 2D technical schematic */}
      <div className="grid grid-cols-[92px_minmax(0,1fr)] sm:grid-cols-[112px_minmax(0,1fr)] items-center gap-3">
        <div className="rounded-[var(--alba-radius-md)] bg-[var(--alba-surface)] border border-[var(--alba-hairline)] py-2 flex items-center justify-center">
          <MuscleMapSvg
            viewMode="auto"
            size="sm"
            primaryMuscles={highlights.primary}
            secondaryMuscles={highlights.secondary}
          />
        </div>

        <ExerciseSchematicSvg
          compact
          pattern={guide.schematicPattern}
          visual2D={guide.visual2D}
          biomechanics={guide.biomechanics}
          brainSpec={guide.brainSpec}
          coherence={guide.coherence}
          exerciseName={exerciseName}
        />
      </div>
    </div>
  );
};

export default ExerciseHeroVisual;
