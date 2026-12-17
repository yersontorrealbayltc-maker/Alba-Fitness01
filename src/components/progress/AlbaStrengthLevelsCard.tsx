import React, { useMemo } from 'react';
import { Award, ChevronRight } from 'lucide-react';
import type { BiologicalSex, LiftLog, LiftMuscleGroup } from '../../types';
import { ALBA_RANK_TIERS, evaluateStrengthRanks } from '../../utils/strengthRanksEngine';

interface AlbaStrengthLevelsCardProps {
  liftLogs: LiftLog[];
  latestWeightKg?: number;
  sex?: BiologicalSex;
  onOpenDetailedRanks: () => void;
}

const DISPLAY_GROUPS: LiftMuscleGroup[] = [
  'Pecho',
  'Espalda',
  'Piernas',
  'Hombros',
  'Brazos',
  'Core',
];

export const AlbaStrengthLevelsCard: React.FC<AlbaStrengthLevelsCardProps> = React.memo(
  ({ liftLogs, latestWeightKg, sex, onOpenDetailedRanks }) => {
    const hasCustomWeight =
      typeof latestWeightKg === 'number' && Number.isFinite(latestWeightKg) && latestWeightKg >= 35;
    const referenceBw = hasCustomWeight ? latestWeightKg : 72;

    const evalResult = useMemo(
      () => evaluateStrengthRanks(liftLogs, referenceBw, sex),
      [liftLogs, referenceBw, sex]
    );

    const hasAnyLift = liftLogs.length > 0;

    return (
      <section
        data-chart-type="rank-ladder-ranges"
        aria-labelledby="progress-strength-ranks-heading"
        className="bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-lg)] p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#F04E23]">
              <Award className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Indicadores de rango · Niveles de fuerza Alba</span>
            </div>
            <h2
              id="progress-strength-ranks-heading"
              className="font-display text-lg sm:text-xl font-bold text-[var(--alba-ink)]"
            >
              Rangos de fuerza relativa por grupo muscular
            </h2>
            <p className="text-xs text-[var(--alba-ink-muted)]">
              Basado en tu mejor 1RM estimado (Epley) dividido por tu peso corporal de referencia (
              {referenceBw.toFixed(1)} kg{hasCustomWeight ? '' : ' estimado hasta registrar peso'}).
            </p>
          </div>

          <button
            type="button"
            onClick={onOpenDetailedRanks}
            className="min-h-[44px] px-4 rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] dark:bg-[#0A0C0F] text-xs font-semibold text-[var(--alba-ink)] hover:border-[#F04E23] transition-colors inline-flex items-center justify-center gap-1.5 shrink-0"
          >
            <span>Explorar todos los rangos</span>
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Overall Tier Ladder Indicator */}
        <div className="rounded-[var(--alba-radius-md)] bg-[var(--alba-surface-subtle)] dark:bg-[#0A0C0F] border border-[var(--alba-hairline)] p-4 space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <p className="text-xs text-[var(--alba-ink-muted)]">Nivel global actual</p>
              <p
                className="font-display text-2xl font-extrabold"
                style={{ color: hasAnyLift ? evalResult.overallRank.colorHex : '#8E95A2' }}
              >
                {hasAnyLift ? evalResult.overallRank.label : 'Sin registros aún'}
              </p>
            </div>
            <div className="text-right text-xs font-mono-num text-[var(--alba-ink-muted)]">
              {hasAnyLift && evalResult.overallNextRank
                ? `${evalResult.overallProgressPct}% hacia ${evalResult.overallNextRank.label}`
                : hasAnyLift
                ? 'Nivel máximo alcanzado'
                : 'Registra cargas para clasificar'}
            </div>
          </div>

          {/* 6-tier visual progression ladder */}
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 text-xs">
            {ALBA_RANK_TIERS.map((tierCfg) => {
              const isCurrentTier = hasAnyLift && evalResult.overallRank.tier === tierCfg.tier;
              return (
                <div
                  key={tierCfg.tier}
                  className={`rounded-[var(--alba-radius-sm)] px-2.5 py-2 border text-center ${
                    isCurrentTier
                      ? 'border-[#F04E23] bg-[#F04E23]/12'
                      : 'border-[var(--alba-hairline)] bg-[var(--alba-surface)]'
                  }`}
                >
                  <p
                    className="font-bold text-xs"
                    style={{ color: isCurrentTier ? '#F04E23' : tierCfg.colorHex }}
                  >
                    {tierCfg.tier}
                  </p>
                  <p className="text-[11px] font-mono-num text-[var(--alba-ink-muted)]">
                    ≥ {tierCfg.baseMinRatio.toFixed(1)}×
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Per-Muscle Range Indicators */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {DISPLAY_GROUPS.map((group) => {
            const item = evalResult.muscleRanks[group];
            const logged = item && item.sessionCount > 0;
            return (
              <div
                key={group}
                className="rounded-[var(--alba-radius-md)] bg-[var(--alba-surface-subtle)] dark:bg-[#0A0C0F] border border-[var(--alba-hairline)] p-3.5 space-y-2"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-sm font-bold text-[var(--alba-ink)]">{group}</span>
                  <span
                    className="text-xs font-bold"
                    style={{ color: logged ? item.colorHex : '#8E95A2' }}
                  >
                    {logged ? item.rank.label : 'Sin dato'}
                  </span>
                </div>

                <div className="h-2 rounded-full bg-[var(--alba-ring-track)] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${logged ? Math.max(8, item.progressPct) : 0}%`,
                      backgroundColor: item.colorHex,
                    }}
                  />
                </div>

                <div className="flex items-center justify-between gap-2 text-xs text-[var(--alba-ink-muted)] font-mono-num">
                  <span className="truncate">
                    {logged ? `${item.bestEstimated1RmKg} kg · ${item.topExerciseName}` : 'Registra ejercicios'}
                  </span>
                  {logged && item.nextRank && (
                    <span className="shrink-0">+{item.kgToNextLevel} kg</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    );
  }
);
