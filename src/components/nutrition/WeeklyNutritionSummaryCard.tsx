import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  CalendarDays,
  Camera,
  Lightbulb,
  Minus,
  Scale,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { ALBA_CLASSES } from '../../design/tokens';
import { Button, Card } from '../ui';
import { useReducedMotionPreference } from '../../hooks/useReducedMotionPreference';
import type { WeeklyNutritionSummary } from '../../utils/weeklyNutritionEngine';
import { GentleDailyScoreCard } from './GentleDailyScoreCard';

interface WeeklyNutritionSummaryCardProps {
  summary: WeeklyNutritionSummary;
  onOpenScanner?: () => void;
}

export const WeeklyNutritionSummaryCard: React.FC<WeeklyNutritionSummaryCardProps> = ({
  summary,
  onOpenScanner,
}) => {
  const reducedMotion = useReducedMotionPreference();
  const [selectedDateKey, setSelectedDateKey] = useState<string>(
    summary.todayPoint.dateKey
  );

  useEffect(() => {
    if (!summary.days.some((d) => d.dateKey === selectedDateKey)) {
      setSelectedDateKey(summary.todayPoint.dateKey);
    }
  }, [summary.days, summary.todayPoint.dateKey, selectedDateKey]);

  const selectedDay =
    summary.days.find((d) => d.dateKey === selectedDateKey) || summary.todayPoint;

  const avgCalExceeds =
    summary.loggedDaysCount > 0 &&
    summary.avgCaloriesKcal > summary.targetCaloriesKcal;

  const stateSubtitle =
    summary.weekState === 'empty'
      ? 'Aún no hay comidas registradas en los últimos 7 días'
      : summary.weekState === 'complete'
        ? 'Semana completa (7/7 días registrados)'
        : `Semana en curso (${summary.loggedDaysCount}/7 días registrados)`;

  const TrendIcon =
    summary.weightTrend.trendDirection === 'down'
      ? TrendingDown
      : summary.weightTrend.trendDirection === 'up'
        ? TrendingUp
        : Minus;

  return (
    <motion.div
      data-testid="weekly-nutrition-summary-card"
      initial={reducedMotion ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={reducedMotion ? { duration: 0.01 } : { duration: 0.22 }}
      className="space-y-5"
    >
      {/* Weekly KPI Overview Card */}
      <Card padding="lg" className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <p className={`text-xs font-semibold ${ALBA_CLASSES.textMuted} inline-flex items-center gap-1.5`}>
              <CalendarDays className="w-4 h-4 text-[#F04E23] shrink-0" />
              <span>Resumen semanal · {summary.startDateKey} a {summary.endDateKey}</span>
            </p>
            <h3 className={`font-display text-xl font-extrabold ${ALBA_CLASSES.textPrimary}`}>
              Tu semana nutricional
            </h3>
            <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>
              {stateSubtitle}
              {summary.loggedDaysCount > 0 && (
                <>
                  {' · '}
                  <span className="font-mono-num font-semibold text-[var(--alba-ink)]">
                    Puntuación media {summary.avgGentleScore}/100
                  </span>
                </>
              )}
            </p>
          </div>

          {onOpenScanner && (
            <Button
              variant="primary"
              leftIcon={<Camera className="w-4 h-4" />}
              onClick={onOpenScanner}
              className="min-h-[48px] shrink-0"
            >
              {summary.weekState === 'empty'
                ? 'Registrar primera comida'
                : 'Registrar comida'}
            </Button>
          )}
        </div>

        {/* 4 Core Weekly Metrics (2x2 on 360px mobile, 4-col on desktop) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-4 border-t border-[var(--alba-hairline)]">
          <div className="rounded-2xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] p-3.5 space-y-1 min-w-0">
            <p className={`text-xs font-semibold ${ALBA_CLASSES.textMuted}`}>
              Calorías promedio
            </p>
            <p
              data-testid="weekly-avg-calories"
              className={`font-display font-mono-num text-2xl font-extrabold leading-tight ${
                avgCalExceeds
                  ? 'text-amber-600 dark:text-amber-400'
                  : ALBA_CLASSES.textPrimary
              }`}
            >
              {summary.loggedDaysCount > 0 ? `${summary.avgCaloriesKcal}` : '—'}
            </p>
            <p className={`text-xs font-mono-num ${ALBA_CLASSES.textMuted}`}>
              {avgCalExceeds
                ? `kcal/día · ref. ${summary.targetCaloriesKcal} (energía extra)`
                : `kcal/día · ref. ${summary.targetCaloriesKcal}`}
            </p>
          </div>

          <div className="rounded-2xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] p-3.5 space-y-1 min-w-0">
            <p className={`text-xs font-semibold ${ALBA_CLASSES.textMuted}`}>
              Proteína y meta
            </p>
            <p
              data-testid="weekly-avg-protein"
              className={`font-display font-mono-num text-2xl font-extrabold leading-tight ${ALBA_CLASSES.textPrimary}`}
            >
              {summary.loggedDaysCount > 0 ? `${summary.avgProteinG} g` : '—'}
            </p>
            <p
              data-testid="weekly-protein-days"
              className="text-xs font-mono-num font-semibold text-emerald-600 dark:text-emerald-400"
            >
              Lograda {summary.proteinGoalDaysHit}/7 días
            </p>
          </div>

          <div className="rounded-2xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] p-3.5 space-y-1 min-w-0">
            <p className={`text-xs font-semibold ${ALBA_CLASSES.textMuted}`}>
              Fibra promedio
            </p>
            <p
              data-testid="weekly-avg-fiber"
              className={`font-display font-mono-num text-2xl font-extrabold leading-tight ${ALBA_CLASSES.textPrimary}`}
            >
              {summary.loggedDaysCount > 0 ? `${summary.avgFiberG} g` : '—'}
            </p>
            <p className={`text-xs font-mono-num ${ALBA_CLASSES.textMuted}`}>
              Meta ~{summary.targetFiberG} g/día
            </p>
          </div>

          <div className="rounded-2xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] p-3.5 space-y-1 min-w-0">
            <p className={`text-xs font-semibold ${ALBA_CLASSES.textMuted}`}>
              Constancia
            </p>
            <p
              data-testid="weekly-consistency"
              className={`font-display font-mono-num text-2xl font-extrabold leading-tight ${ALBA_CLASSES.textPrimary}`}
            >
              {summary.loggedDaysCount}/7
            </p>
            <p className={`text-xs font-mono-num ${ALBA_CLASSES.textMuted}`}>
              {summary.consistencyPct}% días registrados
            </p>
          </div>
        </div>

        {/* Weight & Weekly Trend Strip */}
        <div
          data-testid="weekly-weight-trend"
          className="rounded-2xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <Scale className="w-4 h-4 text-[#F04E23] shrink-0 mt-0.5" />
            <div className="space-y-0.5 min-w-0">
              <p className={`text-xs font-bold ${ALBA_CLASSES.textPrimary}`}>
                Peso y tendencia de la semana
              </p>
              <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>
                {summary.weightTrend.trendLabel}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 font-mono-num shrink-0">
            <div className="text-right">
              <p className={`text-sm font-extrabold ${ALBA_CLASSES.textPrimary}`}>
                {summary.weightTrend.latestWeightKg !== null
                  ? `${summary.weightTrend.latestWeightKg.toFixed(1)} kg`
                  : 'Sin peso'}
              </p>
              {summary.weightTrend.weekAvgWeightKg !== null && (
                <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>
                  Prom. {summary.weightTrend.weekAvgWeightKg.toFixed(1)} kg
                </p>
              )}
            </div>
            <TrendIcon
              className={`w-5 h-5 shrink-0 ${
                summary.weightTrend.trendDirection === 'down'
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : summary.weightTrend.trendDirection === 'up'
                    ? 'text-amber-600 dark:text-amber-400'
                    : ALBA_CLASSES.textMuted
              }`}
            />
          </div>
        </div>

        {/* Single Actionable Weekly Recommendation */}
        <div
          data-testid="weekly-single-recommendation"
          className="rounded-2xl border border-[#F04E23]/30 bg-[#F04E23]/[0.06] dark:bg-[#F04E23]/10 p-4 flex items-start gap-3"
        >
          <Lightbulb className="w-4 h-4 text-[#F04E23] shrink-0 mt-0.5" />
          <div className="space-y-0.5 min-w-0">
            <p className={`text-xs font-bold ${ALBA_CLASSES.textPrimary}`}>
              Recomendación de la semana
            </p>
            <p className={`text-xs sm:text-sm ${ALBA_CLASSES.textSecondary} leading-relaxed`}>
              {summary.weeklyRecommendation}
            </p>
          </div>
        </div>
      </Card>

      {/* Interactive 7-Day Gentle Score Strip + Selected Day Detail */}
      <Card padding="lg" className="space-y-4">
        <div className="space-y-1">
          <h4 className={`text-sm font-bold ${ALBA_CLASSES.textPrimary}`}>
            Puntuación diaria amable (7 días)
          </h4>
          <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>
            Toca cualquier día para ver proteína, fibra, hidratación y variedad. Los días por encima de calorías se marcan en ámbar sin restar puntos.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Seleccionar día de la semana nutricional"
          className="grid grid-cols-7 gap-1.5"
        >
          {summary.days.map((day) => {
            const isSelected = day.dateKey === selectedDay.dateKey;
            const isExceeded = day.hasMeals && day.gentleScore.exceededCalories;
            const scoreDisplay = day.gentleScore.hasData ? `${day.gentleScore.score}` : '—';
            return (
              <motion.button
                key={day.dateKey}
                type="button"
                role="tab"
                aria-selected={isSelected}
                aria-label={`${day.weekdayShort} ${day.dayNumber}: puntuación ${scoreDisplay}`}
                whileTap={reducedMotion ? undefined : { scale: 0.96 }}
                onClick={() => setSelectedDateKey(day.dateKey)}
                className={`min-h-[60px] rounded-xl border px-1 py-2 flex flex-col items-center justify-center gap-0.5 transition-colors ${
                  isSelected
                    ? 'border-[#F04E23] bg-[#F04E23] text-white'
                    : isExceeded
                      ? 'border-amber-500/45 bg-amber-500/10 text-amber-800 dark:text-amber-300'
                      : day.hasMeals
                        ? 'border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] text-[var(--alba-ink)] hover:border-[#F04E23]/60'
                        : 'border-[var(--alba-hairline)] bg-transparent text-[var(--alba-ink-muted)] hover:text-[var(--alba-ink)]'
                }`}
              >
                <span className="text-xs font-semibold leading-none">
                  {day.weekdayShort}
                </span>
                <span className="text-xs font-mono-num font-bold leading-tight">
                  {scoreDisplay}
                </span>
              </motion.button>
            );
          })}
        </div>

        <GentleDailyScoreCard
          compact
          score={selectedDay.gentleScore}
          title={`${selectedDay.isToday ? 'Hoy' : `${selectedDay.weekdayShort} ${selectedDay.dayNumber}`} (${selectedDay.dateKey}) · ${selectedDay.caloriesKcal} kcal`}
        />
      </Card>
    </motion.div>
  );
};
