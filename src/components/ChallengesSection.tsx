import React, { useMemo, useState } from 'react';
import { Award, CheckCircle2, Lock, ShieldCheck } from 'lucide-react';
import { AttendanceLog, ChallengeCadence, LiftLog, NutritionLog } from '../types';
import { computeVerifiedChallenges } from '../utils/challengeEngine';
import { ALBA_CLASSES } from '../design/tokens';
import { Card } from './ui';

interface ChallengesSectionProps {
  logs: AttendanceLog[];
  liftLogs: LiftLog[];
  nutritionLogs?: NutritionLog[];
}

const CADENCE_LABELS: Record<'all' | ChallengeCadence, string> = {
  all: 'Todos',
  daily: 'Diario',
  weekly: 'Semanal',
  monthly: 'Mensual',
  seasonal: 'Temporada',
};

export const ChallengesSection: React.FC<ChallengesSectionProps> = ({
  logs,
  liftLogs,
  nutritionLogs = [],
}) => {
  const [cadenceFilter, setCadenceFilter] = useState<'all' | ChallengeCadence>('all');

  const challenges = useMemo(
    () =>
      computeVerifiedChallenges({
        attendanceLogs: logs,
        liftLogs,
        nutritionLogs,
      }),
    [logs, liftLogs, nutritionLogs]
  );

  const visibleChallenges = useMemo(
    () =>
      cadenceFilter === 'all'
        ? challenges
        : challenges.filter((c) => c.cadence === cadenceFilter),
    [challenges, cadenceFilter]
  );

  const completedCount = challenges.filter((c) => c.completed).length;

  return (
    <Card padding="lg" className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-[#F04E23] inline-flex items-center gap-1.5">
            <Award className="w-3.5 h-3.5" />
            Retos y desafíos verificados
          </p>
          <h2 className={`font-display text-lg font-bold ${ALBA_CLASSES.textPrimary}`}>
            Objetivos diarios, semanales, mensuales y de temporada
          </h2>
        </div>
        <span className="font-mono-num text-xs font-bold text-emerald-600 dark:text-emerald-400">
          {completedCount} / {challenges.length} completados
        </span>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {(['all', 'daily', 'weekly', 'monthly', 'seasonal'] as const).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setCadenceFilter(key)}
            className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold transition-colors ${
              cadenceFilter === key
                ? 'bg-[#111315] dark:bg-white text-white dark:text-[#111315]'
                : 'bg-[var(--alba-surface-subtle)] text-[var(--alba-ink-secondary)] hover:text-[var(--alba-ink)]'
            }`}
          >
            {CADENCE_LABELS[key]}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {visibleChallenges.map((item) => {
          const pct = Math.min(
            100,
            Math.round((item.currentValue / Math.max(1, item.targetValue)) * 100)
          );
          return (
            <div
              key={item.id}
              className={`rounded-2xl p-4 border space-y-2.5 ${
                item.completed
                  ? 'border-emerald-500/35 bg-emerald-500/[0.06]'
                  : 'border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)]'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#F04E23]">
                    {CADENCE_LABELS[item.cadence]}
                  </p>
                  <h3 className={`font-display text-sm font-bold ${ALBA_CLASSES.textPrimary}`}>
                    {item.title}
                  </h3>
                  <p className={`text-xs ${ALBA_CLASSES.textMuted} mt-0.5`}>
                    {item.description}
                  </p>
                </div>
                {item.completed ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-bold shrink-0">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Logrado
                  </span>
                ) : (
                  <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-black/[0.05] dark:bg-white/[0.06] ${ALBA_CLASSES.textMuted} text-xs font-semibold shrink-0`}>
                    <Lock className="w-3.5 h-3.5" />
                    En curso
                  </span>
                )}
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs font-mono-num">
                  <span className={`${ALBA_CLASSES.textSecondary} font-semibold`}>
                    {item.currentValue} / {item.targetValue} {item.unit}
                  </span>
                  <span className={item.completed ? 'text-emerald-600 font-bold' : 'text-[#F04E23] font-bold'}>
                    {pct}%
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-black/[0.08] dark:bg-white/[0.08] overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      item.completed ? 'bg-emerald-500' : 'bg-[#F04E23]'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>

              <p className={`text-xs ${ALBA_CLASSES.textMuted} inline-flex items-center gap-1.5`}>
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                {item.verificationRule}
              </p>
            </div>
          );
        })}
      </div>
    </Card>
  );
};
