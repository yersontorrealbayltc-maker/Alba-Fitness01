import React from 'react';
import { ALBA_CLASSES } from '../../design/tokens';
import { useReducedMotionPreference } from '../../hooks/useReducedMotionPreference';
import type {
  MealSportsGoalEvaluation,
  MealTimingContext,
} from '../../../shared/foodScannerBrain';

export interface MealSportsGoalAnalysisCardProps {
  evaluation: MealSportsGoalEvaluation;
  selectedTiming: MealTimingContext;
  onSelectTiming: (timing: MealTimingContext) => void;
}

const TIMING_OPTIONS: ReadonlyArray<{ id: MealTimingContext; label: string }> = [
  { id: 'dia_general', label: 'General' },
  { id: 'pre_entreno', label: 'Pre-entreno' },
  { id: 'post_entreno', label: 'Post-entreno' },
  { id: 'descanso', label: 'Descanso' },
];

export const MealSportsGoalAnalysisCard: React.FC<MealSportsGoalAnalysisCardProps> = ({
  evaluation,
  selectedTiming,
  onSelectTiming,
}) => {
  const reducedMotion = useReducedMotionPreference();

  const alignmentToneClass =
    evaluation.alignment === 'optimo'
      ? 'text-emerald-700 dark:text-emerald-400'
      : evaluation.alignment === 'ajustar'
      ? 'text-amber-700 dark:text-amber-300'
      : 'text-[#F04E23]';

  const barToneClass =
    evaluation.dailyImpact.exceedsDailyCalories
      ? 'bg-amber-500'
      : evaluation.alignment === 'optimo'
      ? 'bg-emerald-500'
      : 'bg-[#F04E23]';

  const kcalShareScale =
    evaluation.dailyImpact.caloriesPctOfDaily !== null
      ? Math.max(0, Math.min(1, evaluation.dailyImpact.caloriesPctOfDaily / 100))
      : 0;

  return (
    <section
      data-testid="meal-sports-goal-analysis"
      aria-label="Análisis nutricional y deportivo del plato"
      className="rounded-[var(--alba-radius-md)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] p-4 space-y-3.5"
    >
      {/* Header + clean unboxed metadata */}
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
          <span className={`font-bold ${alignmentToneClass}`} data-testid="meal-alignment-label">
            {evaluation.alignmentLabel}
          </span>
          <span className={ALBA_CLASSES.textMuted} aria-hidden="true">
            ·
          </span>
          <span className={`font-semibold ${ALBA_CLASSES.textPrimary}`}>{evaluation.goalLabel}</span>
          <span className={ALBA_CLASSES.textMuted} aria-hidden="true">
            ·
          </span>
          <span className={ALBA_CLASSES.textMuted}>{evaluation.timingLabel}</span>
        </div>
        <p className={`text-sm font-bold leading-snug ${ALBA_CLASSES.textPrimary}`}>
          {evaluation.headline}
        </p>
      </div>

      {/* Interactive sports timing selector (48px touch targets, single-line) */}
      <div
        role="group"
        aria-label="Contexto deportivo de esta comida"
        className="flex items-center gap-1 p-1 rounded-[var(--alba-radius-sm)] bg-[var(--alba-surface-subtle)] border border-[var(--alba-hairline)] overflow-x-auto no-scrollbar"
      >
        {TIMING_OPTIONS.map((opt) => {
          const active = selectedTiming === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              aria-pressed={active}
              data-testid={`meal-timing-btn-${opt.id}`}
              onClick={() => onSelectTiming(opt.id)}
              className={`min-h-[48px] flex-1 px-3 rounded-[calc(var(--alba-radius-sm)-2px)] text-xs font-semibold whitespace-nowrap shrink-0 transition-colors motion-reduce:transition-none ${
                active
                  ? 'bg-[var(--alba-surface)] text-[var(--alba-ink)] shadow-xs'
                  : `${ALBA_CLASSES.textMuted} hover:text-[var(--alba-ink)]`
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {/* Remaining daily budget impact */}
      {evaluation.dailyImpact.hasPlan && evaluation.dailyImpact.remainingAfterMeal && (
        <div
          data-testid="meal-daily-budget-impact"
          className="space-y-2 pt-1 border-t border-[var(--alba-hairline)]"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs font-mono-num">
            <span className={`font-semibold ${ALBA_CLASSES.textSecondary}`}>
              Impacto en tu día: {evaluation.dailyImpact.caloriesPctOfDaily}% kcal ·{' '}
              {evaluation.dailyImpact.proteinPctOfDaily}% proteína
            </span>
            <span
              className={`font-bold ${
                evaluation.dailyImpact.exceedsDailyCalories
                  ? 'text-amber-700 dark:text-amber-300'
                  : ALBA_CLASSES.textPrimary
              }`}
            >
              {evaluation.dailyImpact.remainingAfterMeal.caloriesKcal >= 0
                ? `Te quedarían ${evaluation.dailyImpact.remainingAfterMeal.caloriesKcal} kcal`
                : `Supera en ${Math.abs(evaluation.dailyImpact.remainingAfterMeal.caloriesKcal)} kcal`}
            </span>
          </div>

          <div className="h-1.5 w-full rounded-full bg-black/[0.08] dark:bg-white/[0.08] overflow-hidden">
            <div
              className={`h-full w-full origin-left rounded-full ${barToneClass} ${
                reducedMotion ? '' : 'transition-transform duration-300 ease-out'
              }`}
              style={{ transform: `scaleX(${kcalShareScale})` }}
            />
          </div>

          <div className={`grid grid-cols-3 gap-2 text-xs font-mono-num ${ALBA_CLASSES.textMuted}`}>
            <div className="min-w-0">
              <span>Restante P: </span>
              <strong className={ALBA_CLASSES.textPrimary}>
                {evaluation.dailyImpact.remainingAfterMeal.proteinG}g
              </strong>
            </div>
            <div className="min-w-0">
              <span>Restante C: </span>
              <strong className={ALBA_CLASSES.textPrimary}>
                {evaluation.dailyImpact.remainingAfterMeal.carbsG}g
              </strong>
            </div>
            <div className="min-w-0">
              <span>Restante G: </span>
              <strong className={ALBA_CLASSES.textPrimary}>
                {evaluation.dailyImpact.remainingAfterMeal.fatG}g
              </strong>
            </div>
          </div>
        </div>
      )}

      {/* Sports nutrition signals & recommendations */}
      <div className="space-y-1.5 pt-2 border-t border-[var(--alba-hairline)] text-xs">
        <p className={ALBA_CLASSES.textSecondary}>
          <span className={`font-semibold ${ALBA_CLASSES.textPrimary}`}>Nutrición deportiva: </span>
          {evaluation.sportsSignals.carbTimingNote}
          {' · '}
          <span className="font-mono-num">
            Densidad proteica {evaluation.mealTotals.proteinDensityPer100Kcal} g/100 kcal
          </span>
          {evaluation.mealTotals.availableMicronutrientsCount > 0 && (
            <>
              {' · '}
              <span className="font-mono-num">
                {evaluation.mealTotals.availableMicronutrientsCount}/5 micronutrientes disponibles
              </span>
            </>
          )}
        </p>

        {evaluation.sportsSignals.cookingContextNote && (
          <p className="text-amber-700 dark:text-amber-300 font-medium">
            {evaluation.sportsSignals.cookingContextNote}
          </p>
        )}

        {evaluation.recommendations.length > 0 && (
          <ul className={`space-y-1 list-disc pl-4 ${ALBA_CLASSES.textSecondary}`}>
            {evaluation.recommendations.map((rec, idx) => (
              <li key={idx}>{rec}</li>
            ))}
          </ul>
        )}

        <p className={`pt-1 text-xs leading-relaxed ${ALBA_CLASSES.textMuted}`}>
          {evaluation.transparency.honestyNote}
        </p>
      </div>
    </section>
  );
};
