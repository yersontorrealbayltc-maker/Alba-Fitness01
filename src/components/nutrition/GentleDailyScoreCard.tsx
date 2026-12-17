import React from 'react';
import { motion } from 'motion/react';
import { HeartHandshake, Sparkles } from 'lucide-react';
import { ALBA_CLASSES } from '../../design/tokens';
import { Card } from '../ui';
import { useReducedMotionPreference } from '../../hooks/useReducedMotionPreference';
import type { DailyGentleScoreResult } from '../../utils/weeklyNutritionEngine';

interface GentleDailyScoreCardProps {
  score: DailyGentleScoreResult;
  title?: string;
  compact?: boolean;
}

export const GentleDailyScoreCard: React.FC<GentleDailyScoreCardProps> = ({
  score,
  title = 'Puntuación amable del día',
  compact = false,
}) => {
  const reducedMotion = useReducedMotionPreference();
  const pillarList = [
    score.pillars.protein,
    score.pillars.fiber,
    score.pillars.hydration,
    score.pillars.variety,
  ];

  const scoreAccentClass = !score.hasData
    ? ALBA_CLASSES.textMuted
    : score.tone === 'emerald'
      ? 'text-emerald-600 dark:text-emerald-400'
      : 'text-amber-600 dark:text-amber-400';

  return (
    <motion.div
      data-testid="gentle-daily-score-card"
      initial={reducedMotion ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={reducedMotion ? { duration: 0.01 } : { duration: 0.22 }}
    >
      <Card padding={compact ? 'md' : 'lg'} className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <p className={`text-xs font-semibold ${ALBA_CLASSES.textMuted} inline-flex items-center gap-1.5`}>
              <HeartHandshake className="w-4 h-4 text-[#F04E23] shrink-0" />
              <span>{title}</span>
            </p>
            <div className="flex items-baseline gap-2 flex-wrap">
              <span
                data-testid="gentle-score-value"
                className={`font-display font-mono-num text-3xl font-extrabold leading-none ${scoreAccentClass}`}
              >
                {score.score}
              </span>
              <span className={`text-xs font-semibold ${ALBA_CLASSES.textMuted}`}>
                / 100 · {score.statusLabel}
              </span>
            </div>
          </div>

          <p className={`text-xs ${ALBA_CLASSES.textMuted} max-w-xs`}>
            Evalúa proteína, fibra, hidratación y variedad sin castigar excesos puntuales.
          </p>
        </div>

        {/* Positive amber message when exceeding daily calorie reference (never red) */}
        {score.exceededCalories && score.calorieStatusMessage && (
          <div
            data-testid="gentle-score-excess-banner"
            className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2"
          >
            <Sparkles className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <span className="leading-relaxed">{score.calorieStatusMessage}</span>
          </div>
        )}

        {/* 4 balanced pillars (25 pts each) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
          {pillarList.map((pillar) => {
            const pct = Math.min(100, Math.round((pillar.points / pillar.maxPoints) * 100));
            return (
              <div
                key={pillar.key}
                className="rounded-xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] p-3 space-y-2 min-w-0"
              >
                <div className="flex items-center justify-between gap-1 text-xs">
                  <span className={`font-semibold truncate ${ALBA_CLASSES.textPrimary}`}>
                    {pillar.label}
                  </span>
                  <span
                    className={`font-mono-num font-bold shrink-0 ${
                      pillar.met
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : pillar.points > 0
                          ? 'text-amber-600 dark:text-amber-400'
                          : ALBA_CLASSES.textMuted
                    }`}
                  >
                    {pillar.points}/{pillar.maxPoints}
                  </span>
                </div>

                <div className="h-1.5 w-full rounded-full bg-black/[0.08] dark:bg-white/[0.08] overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-transform origin-left ${
                      pillar.met
                        ? 'bg-emerald-500'
                        : pillar.points > 0
                          ? 'bg-amber-500'
                          : 'bg-zinc-400'
                    }`}
                    style={{
                      transform: `scaleX(${pct / 100})`,
                    }}
                  />
                </div>

                <p className={`text-xs font-mono-num truncate ${ALBA_CLASSES.textMuted}`}>
                  {pillar.achievedLabel} / {pillar.targetLabel}
                </p>
              </div>
            );
          })}
        </div>
      </Card>
    </motion.div>
  );
};
