import React from 'react';
import { motion } from 'motion/react';
import {
  Clock,
  Dumbbell,
  Flame,
  Info,
  Settings,
  UtensilsCrossed,
  Zap,
} from 'lucide-react';
import { ALBA_CLASSES } from '../../design/tokens';
import { useReducedMotionPreference } from '../../hooks/useReducedMotionPreference';
import type { TrainingAdjustedNutritionResult } from '../../utils/trainingNutritionEngine';
import { Button, Card, ListItem } from '../ui';

interface TrainingFuelingCardProps {
  adjustment: TrainingAdjustedNutritionResult;
  onOpenSettings?: () => void;
}

export const TrainingFuelingCard: React.FC<TrainingFuelingCardProps> = ({
  adjustment,
  onOpenSettings,
}) => {
  const reducedMotion = useReducedMotionPreference();
  const { classification, preWorkout, postWorkout, intraWorkout, disclaimer } = adjustment;

  const isRestDay = classification.dayType === 'descanso';

  const cardMotionProps = reducedMotion
    ? {}
    : {
        initial: { opacity: 0, y: 10 },
        animate: { opacity: 1, y: 0 },
        transition: { duration: 0.24, ease: [0.22, 1, 0.36, 1] as const },
      };

  return (
    <motion.div {...cardMotionProps} data-testid="training-fueling-card">
      <Card padding="none" className="overflow-hidden">
        {/* Header */}
        <div className="p-5 sm:p-6 border-b border-[var(--alba-hairline)] flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <p className={`text-xs font-semibold ${ALBA_CLASSES.textMuted} inline-flex items-center gap-1.5`}>
              {isRestDay ? (
                <Clock className="w-4 h-4 text-[#F04E23] shrink-0" />
              ) : (
                <Dumbbell className="w-4 h-4 text-[#F04E23] shrink-0" />
              )}
              <span>Combustible del día · {adjustment.dayLabel}</span>
            </p>
            <h4 className={`font-display text-lg font-bold ${ALBA_CLASSES.textPrimary}`}>
              Antes y después de entrenar
            </h4>
            <p className={`text-xs sm:text-sm ${ALBA_CLASSES.textMuted} leading-relaxed`}>
              {classification.summaryReason}
            </p>
          </div>

          {onOpenSettings && (
            <Button
              type="button"
              variant="ghost"
              leftIcon={<Settings className="w-4 h-4 text-[#F04E23]" />}
              onClick={onOpenSettings}
              className="min-h-[48px] shrink-0 self-start"
            >
              Ajustes
            </Button>
          )}
        </div>

        {/* Pre & Post Workout Suggestions */}
        <div className="divide-y divide-[var(--alba-hairline)]">
          <ListItem
            wrapSubtitle
            leading={<Flame className="w-4 h-4 text-[#F04E23]" />}
            title={
              <>
                <span className="text-[#F04E23]">{preWorkout.timingLabel}</span> · {preWorkout.headline}
              </>
            }
            subtitle={
              <div className="space-y-1.5 pt-1">
                <ul className="space-y-1 text-xs text-[var(--alba-ink)]">
                  {preWorkout.localExamples.map((example) => (
                    <li key={example} className="leading-relaxed">
                      • {example}
                    </li>
                  ))}
                </ul>
                <p className={`text-xs ${ALBA_CLASSES.textMuted} leading-relaxed`}>
                  {preWorkout.note}
                </p>
              </div>
            }
          />

          <ListItem
            wrapSubtitle
            leading={<UtensilsCrossed className="w-4 h-4 text-[#F04E23]" />}
            title={
              <>
                <span className="text-[#F04E23]">{postWorkout.timingLabel}</span> · {postWorkout.headline}
              </>
            }
            subtitle={
              <div className="space-y-1.5 pt-1">
                <ul className="space-y-1 text-xs text-[var(--alba-ink)]">
                  {postWorkout.localExamples.map((example) => (
                    <li key={example} className="leading-relaxed">
                      • {example}
                    </li>
                  ))}
                </ul>
                <p className={`text-xs ${ALBA_CLASSES.textMuted} leading-relaxed`}>
                  {postWorkout.note}
                </p>
              </div>
            }
          />

          {/* Conditional >90 min Intra-Workout Fueling */}
          {intraWorkout && (
            <div
              data-testid="intra-workout-carbs-card"
              className="bg-[#F04E23]/[0.06] dark:bg-[#F04E23]/[0.10]"
            >
              <ListItem
                wrapSubtitle
                leading={<Zap className="w-4 h-4 text-[#F04E23]" />}
                title={
                  <>
                    <span className="text-[#F04E23]">{intraWorkout.title}</span>
                  </>
                }
                subtitle={
                  <div className="space-y-1.5 pt-1">
                    <p className={`text-xs font-semibold font-mono-num ${ALBA_CLASSES.textPrimary}`}>
                      Sesión de ~{intraWorkout.durationMinutes} min · {intraWorkout.targetRangeLabel}
                    </p>
                    <ul className="space-y-1 text-xs text-[var(--alba-ink)]">
                      {intraWorkout.localExamples.map((example) => (
                        <li key={example} className="leading-relaxed">
                          • {example}
                        </li>
                      ))}
                    </ul>
                    <p className={`text-xs ${ALBA_CLASSES.textMuted} leading-relaxed`}>
                      {intraWorkout.note}
                    </p>
                  </div>
                }
              />
            </div>
          )}
        </div>

        {/* General Health Disclaimer */}
        <div
          data-testid="training-nutrition-disclaimer"
          className={`px-5 sm:px-6 py-3.5 border-t border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)]/60 flex items-start gap-2 text-xs ${ALBA_CLASSES.textMuted} leading-relaxed`}
        >
          <Info className="w-4 h-4 text-[#F04E23] shrink-0 mt-0.5" aria-hidden="true" />
          <span>{disclaimer}</span>
        </div>
      </Card>
    </motion.div>
  );
};
