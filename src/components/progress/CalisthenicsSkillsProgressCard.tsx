import React, { useMemo, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowUpRight, Flame } from 'lucide-react';
import type { LiftLog } from '../../types';
import {
  computeCalisthenicsSkillProgress,
  type CalisthenicsSkillId,
} from '../../utils/progressAnalyticsEngine';

interface CalisthenicsSkillsProgressCardProps {
  liftLogs: LiftLog[];
  reducedMotion?: boolean;
  onGoToTraining?: () => void;
}

export const CalisthenicsSkillsProgressCard: React.FC<CalisthenicsSkillsProgressCardProps> =
  React.memo(({ liftLogs, reducedMotion = false, onGoToTraining }) => {
    const summary = useMemo(() => computeCalisthenicsSkillProgress(liftLogs), [liftLogs]);

    const firstTrackedId = useMemo(
      () => summary.skills.find((s) => s.sessionsCount > 0)?.id || summary.skills[0]?.id || 'planche',
      [summary.skills]
    );
    const [selectedSkillId, setSelectedSkillId] = useState<CalisthenicsSkillId>(firstTrackedId);

    const activeSkill =
      summary.skills.find((s) => s.id === selectedSkillId) || summary.skills[0];

    const chartDataKey = activeSkill?.metricMode === 'hold' ? 'holdSeconds' : 'reps';
    const chartUnit = activeSkill?.metricMode === 'hold' ? 's' : 'reps';

    return (
      <section
        data-chart-type="progression-and-curve"
        aria-labelledby="progress-calisthenics-heading"
        className="bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-lg)] p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#F04E23]">
              <Flame className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Indicadores de progresión + Curva de habilidad</span>
            </div>
            <h2
              id="progress-calisthenics-heading"
              className="font-display text-lg sm:text-xl font-bold text-[var(--alba-ink)]"
            >
              Progreso de habilidades de calistenia
            </h2>
            <p className="text-xs text-[var(--alba-ink-muted)]">
              Detecta automáticamente tus registros de Planche, Front Lever, Handstand, Back Lever, Muscle-Up y L-Sit/Manna con su etapa actual.
            </p>
          </div>
          <div className="text-xs font-mono-num text-[var(--alba-ink-muted)] shrink-0">
            {summary.trackedCount} / {summary.skills.length} habilidades activas
          </div>
        </div>

        {/* Skills Stage Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {summary.skills.map((skill) => {
            const isSelected = activeSkill?.id === skill.id;
            const hasLogs = skill.sessionsCount > 0;
            return (
              <button
                key={skill.id}
                type="button"
                onClick={() => setSelectedSkillId(skill.id)}
                aria-pressed={isSelected}
                className={`min-h-[84px] text-left rounded-[var(--alba-radius-md)] border p-3.5 space-y-2 transition-colors ${
                  isSelected
                    ? 'border-[#F04E23] bg-[#F04E23]/10'
                    : 'border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] dark:bg-[#0A0C0F] hover:border-[var(--alba-hairline-strong)]'
                }`}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-sm font-bold text-[var(--alba-ink)] truncate">
                    {skill.name}
                  </span>
                  <span className="text-xs font-mono-num text-[var(--alba-ink-muted)] shrink-0">
                    {hasLogs
                      ? skill.metricMode === 'hold' && skill.bestHoldSeconds > 0
                        ? `Máx ${skill.bestHoldSeconds} s`
                        : skill.bestReps > 0
                        ? `Máx ${skill.bestReps} reps`
                        : `${skill.sessionsCount} ses.`
                      : 'Sin registro'}
                  </span>
                </div>

                <p className="text-xs text-[var(--alba-ink-secondary)] truncate">
                  {skill.currentStageLabel}
                </p>

                {/* Step Progress Bar */}
                <div className="flex items-center gap-1" aria-hidden="true">
                  {skill.stages.map((stage, idx) => (
                    <span
                      key={stage}
                      className={`h-1.5 flex-1 rounded-full ${
                        hasLogs && idx <= skill.currentStageIndex
                          ? 'bg-[#F04E23]'
                          : 'bg-[var(--alba-ring-track)]'
                      }`}
                    />
                  ))}
                </div>
              </button>
            );
          })}
        </div>

        {/* Selected Skill Detail & Evolution Curve */}
        {activeSkill && activeSkill.series.length > 0 ? (
          <div className="rounded-[var(--alba-radius-md)] bg-[var(--alba-surface-subtle)] dark:bg-[#0A0C0F] border border-[var(--alba-hairline)] p-4 space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[var(--alba-ink)]">
                  Evolución de {activeSkill.name}
                </h3>
                <p className="text-xs text-[var(--alba-ink-muted)]">
                  Etapa actual: {activeSkill.currentStageLabel} ({activeSkill.progressPct}% de la escalera)
                </p>
              </div>
              <span className="text-xs font-mono-num text-[var(--alba-ink-muted)]">
                {activeSkill.sessionsCount} {activeSkill.sessionsCount === 1 ? 'sesión' : 'sesiones'} registradas
              </span>
            </div>

            <div className="h-[190px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={activeSkill.series}
                  margin={{ top: 8, right: 12, left: -12, bottom: 2 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="rgba(148,163,184,0.18)"
                  />
                  <XAxis
                    dataKey="shortLabel"
                    tick={{ fontSize: 12, fill: '#8E95A2' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 12, fill: '#8E95A2' }}
                    axisLine={false}
                    tickLine={false}
                    allowDecimals={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#13161B',
                      borderColor: 'rgba(255,255,255,0.12)',
                      borderRadius: '12px',
                      fontSize: '12px',
                      color: '#F4F6F9',
                    }}
                    formatter={(val) => [
                      `${Number(val ?? 0)} ${chartUnit}`,
                      activeSkill.metricMode === 'hold' ? 'Tiempo sostenido' : 'Repeticiones',
                    ]}
                    labelFormatter={(_, payload) => {
                      const pt = payload?.[0]?.payload as { progressionName?: string } | undefined;
                      return pt?.progressionName || '';
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey={chartDataKey}
                    stroke="#F04E23"
                    strokeWidth={2.5}
                    dot={{ r: 4, fill: '#F04E23', stroke: '#13161B', strokeWidth: 2 }}
                    isAnimationActive={!reducedMotion}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        ) : (
          <div className="rounded-[var(--alba-radius-md)] border border-dashed border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] dark:bg-[#0A0C0F] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-[var(--alba-ink)]">
                Sin sesiones registradas para {activeSkill?.name || 'calistenia'}
              </p>
              <p className="text-xs text-[var(--alba-ink-muted)]">
                Registra progresiones como Tuck Planche, Front Lever, Handstand o Muscle-Up (en segundos o repeticiones) para desbloquear tu escalera y curva real.
              </p>
            </div>
            {onGoToTraining && (
              <button
                type="button"
                onClick={onGoToTraining}
                className="min-h-[44px] px-4 rounded-[var(--alba-radius-sm)] bg-[#F04E23] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0"
              >
                <span>Registrar habilidad</span>
                <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </section>
    );
  });
