import React, { useState } from 'react';
import { FlaskConical } from 'lucide-react';
import type { PilotGym4WeekBlock } from '../../trainingEngine/unifiedEngine';

interface Pilot4WeekPreviewBannerProps {
  block: PilotGym4WeekBlock;
}

export const Pilot4WeekPreviewBanner: React.FC<Pilot4WeekPreviewBannerProps> = ({ block }) => {
  const [selectedWeekIndex, setSelectedWeekIndex] = useState<number>(0);
  const activeWeek = block.weeks[selectedWeekIndex] || block.weeks[0];

  if (!activeWeek) return null;

  const activeWeekSets = activeWeek.sessions.reduce(
    (sum, s) => sum + s.exercises.reduce((acc, ex) => acc + ex.sets, 0),
    0
  );

  const nonZeroMuscles = Object.entries(activeWeek.weeklySetsByMuscle).filter(
    ([, sets]) => sets > 0
  );

  return (
    <section
      aria-label="Vista de 4 semanas del motor Piloto"
      className="rounded-[var(--alba-radius-lg)] border border-[var(--alba-accent)] bg-[var(--alba-surface)] p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[var(--alba-radius-sm)] bg-[var(--alba-accent)] text-white text-xs font-bold">
            <FlaskConical className="w-3.5 h-3.5 shrink-0" />
            Piloto
          </span>
          <h3 className="text-sm font-bold text-[var(--alba-ink)]">
            Bloque de 4 semanas · {block.splitName}
          </h3>
        </div>
        <span className="text-xs font-semibold text-[var(--alba-ink-secondary)]">
          Solo dueño (interruptor activo)
        </span>
      </div>

      {/* Selector de las 4 semanas */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2" role="tablist" aria-label="Semanas del piloto">
        {block.weeks.map((wk, idx) => {
          const wkSets = wk.sessions.reduce(
            (sum, s) => sum + s.exercises.reduce((acc, ex) => acc + ex.sets, 0),
            0
          );
          const isSelected = idx === selectedWeekIndex;
          return (
            <button
              key={wk.weekNumber}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => setSelectedWeekIndex(idx)}
              className={`min-h-[44px] px-3 py-2 rounded-[var(--alba-radius-md)] text-left transition-colors duration-200 border ${
                isSelected
                  ? 'bg-[var(--alba-ink)] text-[var(--alba-canvas)] border-[var(--alba-ink)]'
                  : 'bg-[var(--alba-surface-subtle)] text-[var(--alba-ink)] border-[var(--alba-hairline)]'
              }`}
            >
              <span className="block text-xs font-bold">Semana {wk.weekNumber}</span>
              <span
                className={`block text-xs ${
                  isSelected ? 'opacity-85' : 'text-[var(--alba-ink-secondary)]'
                }`}
              >
                {wkSets} series
              </span>
            </button>
          );
        })}
      </div>

      {/* Resumen de la semana activa */}
      <div className="rounded-[var(--alba-radius-md)] bg-[var(--alba-surface-subtle)] border border-[var(--alba-hairline)] p-3 space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-bold text-[var(--alba-ink)]">{activeWeek.weekPhaseLabel}</p>
          <p className="text-xs font-semibold text-[var(--alba-ink-secondary)]">
            {activeWeekSets} series semanales
          </p>
        </div>
        <p className="text-xs text-[var(--alba-ink-secondary)]">{activeWeek.muscleBalanceSummary}</p>
        {nonZeroMuscles.length > 0 && (
          <p className="text-xs text-[var(--alba-ink-muted)]">
            Series por músculo:{' '}
            {nonZeroMuscles.map(([muscle, sets]) => `${muscle} ${sets}`).join(' · ')}
          </p>
        )}
      </div>

      {activeWeek.professionalReferralNotice && (
        <p
          role="note"
          className="text-xs text-[var(--alba-warning)] bg-[var(--alba-surface-subtle)] border border-[var(--alba-hairline)] rounded-[var(--alba-radius-sm)] p-3"
        >
          {activeWeek.professionalReferralNotice}
        </p>
      )}

      {/* Sesiones de la semana seleccionada */}
      <div className="space-y-2.5">
        {activeWeek.sessions.map((session) => (
          <div
            key={session.id}
            className="rounded-[var(--alba-radius-md)] border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] p-3 space-y-2"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold text-[var(--alba-ink)]">
                {session.dayLabel} · {session.title}
              </p>
              <span className="text-xs font-semibold text-[var(--alba-ink-secondary)]">
                {session.estimatedMinutes} min (incl. {session.warmupMinutes} min calent.)
              </span>
            </div>
            <ul className="divide-y divide-[var(--alba-hairline)]">
              {session.exercises.map((ex) => (
                <li key={`${session.id}-${ex.exerciseId}`} className="py-1.5 space-y-0.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--alba-ink)]">{ex.name}</span>
                    <span className="font-mono-num text-[var(--alba-ink-secondary)] shrink-0">
                      {ex.sets}×{ex.reps} · RIR {ex.targetRir} · {ex.restSeconds}s
                    </span>
                  </div>
                  <p className="text-xs text-[var(--alba-ink-muted)]">{ex.progressionCue}</p>
                  {ex.note && (
                    <p className="text-xs text-[var(--alba-ink-secondary)]">{ex.note}</p>
                  )}
                  {ex.inSessionPainPrompt && (
                    <p className="text-xs text-[var(--alba-warning)]">{ex.inSessionPainPrompt}</p>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
};
