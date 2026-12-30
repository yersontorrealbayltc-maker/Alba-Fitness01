import React, { useMemo, useState } from 'react';
import { FlaskConical } from 'lucide-react';
import {
  generatePilotGym4WeekBlock,
  OWNER_PILOT_GYM_STORAGE_KEY,
  readOwnerPilotGymFlag,
  type PilotGymPlanRequest,
} from '../../trainingEngine/unifiedEngine';

export { OWNER_PILOT_GYM_STORAGE_KEY, readOwnerPilotGymFlag };

interface OwnerPilotGymToggleCardProps {
  isOwner: boolean;
}

const OWNER_PRESETS: Record<string, { label: string; req: PilotGymPlanRequest }> = {
  beginner: {
    label: 'Principiante · 3d · 45 min',
    req: {
      level: 'beginner',
      daysPerWeek: 3,
      sessionMinutes: 45,
      goalIds: ['gym_general_hypertrophy'],
    },
  },
  shoulder: {
    label: 'Intermedio · 4d · Hombro',
    req: {
      level: 'intermediate',
      daysPerWeek: 4,
      sessionMinutes: 55,
      goalIds: ['gym_general_hypertrophy'],
      limitations: ['shoulder_impingement'],
      localPainScore0To10: { hombro: 4 },
    },
  },
  advanced_sleep: {
    label: 'Avanzado · 5d · 5 h sueño',
    req: {
      level: 'advanced',
      ageYears: 30,
      daysPerWeek: 5,
      sessionMinutes: 60,
      goalIds: ['gym_general_base_strength', 'gym_general_hypertrophy'],
      sleepHoursLastNight: 5,
      chronicSleepHoursAvg: 5,
    },
  },
};

export const OwnerPilotGymToggleCard: React.FC<OwnerPilotGymToggleCardProps> = ({ isOwner }) => {
  const [enabled, setEnabled] = useState<boolean>(() => readOwnerPilotGymFlag());
  const [presetKey, setPresetKey] = useState<string>('beginner');

  const previewBlock = useMemo(() => {
    if (!enabled || !isOwner) return null;
    const preset = OWNER_PRESETS[presetKey] || OWNER_PRESETS.beginner;
    return generatePilotGym4WeekBlock(preset.req);
  }, [enabled, isOwner, presetKey]);

  if (!isOwner) return null;

  const handleToggle = () => {
    const next = !enabled;
    setEnabled(next);
    try {
      window.localStorage.setItem(OWNER_PILOT_GYM_STORAGE_KEY, next ? 'true' : 'false');
    } catch {
      // Ignore storage errors in restricted environments
    }
  };

  return (
    <section
      aria-label="Piloto interno de motor de gimnasio"
      className="bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-lg)] p-5 sm:p-6 space-y-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <FlaskConical className="w-5 h-5 text-[var(--alba-accent)] shrink-0 mt-0.5" />
          <div>
            <h3 className="text-base font-bold text-[var(--alba-ink)]">
              Piloto: Motor Gym General (solo dueño)
            </h3>
            <p className="text-xs text-[var(--alba-ink-muted)] mt-0.5">
              Interruptor interno desactivado por defecto. Los usuarios siguen usando el motor actual.
            </p>
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          onClick={handleToggle}
          className={`min-h-[44px] px-4 rounded-[var(--alba-radius-md)] text-xs font-bold transition-colors duration-200 shrink-0 ${
            enabled
              ? 'bg-[var(--alba-accent)] text-white'
              : 'bg-[var(--alba-surface-subtle)] text-[var(--alba-ink)] border border-[var(--alba-hairline)]'
          }`}
        >
          {enabled ? 'Activado' : 'Desactivado'}
        </button>
      </div>

      {enabled && previewBlock && (
        <div className="space-y-3 pt-2 border-t border-[var(--alba-hairline)]">
          <div className="flex flex-wrap gap-2">
            {Object.entries(OWNER_PRESETS).map(([key, item]) => (
              <button
                key={key}
                type="button"
                onClick={() => setPresetKey(key)}
                className={`min-h-[44px] px-3 rounded-[var(--alba-radius-sm)] text-xs font-semibold transition-colors duration-200 ${
                  presetKey === key
                    ? 'bg-[var(--alba-ink)] text-[var(--alba-canvas)]'
                    : 'bg-[var(--alba-surface-subtle)] text-[var(--alba-ink-secondary)] border border-[var(--alba-hairline)]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <p className="text-xs text-[var(--alba-ink-secondary)]">
            <span className="font-semibold text-[var(--alba-ink)]">{previewBlock.splitName}:</span>{' '}
            {previewBlock.weeks[0].muscleBalanceSummary}
          </p>

          {previewBlock.weeks[0].professionalReferralNotice && (
            <p className="text-xs text-[var(--alba-warning)] bg-[var(--alba-surface-subtle)] border border-[var(--alba-hairline)] rounded-[var(--alba-radius-sm)] p-3">
              {previewBlock.weeks[0].professionalReferralNotice}
            </p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {previewBlock.weeks.map((week) => {
              const totalSets = week.sessions.reduce(
                (sum, s) => sum + s.exercises.reduce((a, e) => a + e.sets, 0),
                0
              );
              return (
                <div
                  key={week.weekNumber}
                  className="bg-[var(--alba-surface-subtle)] border border-[var(--alba-hairline)] rounded-[var(--alba-radius-sm)] p-3 space-y-1"
                >
                  <p className="text-xs font-bold text-[var(--alba-ink)]">{week.weekPhaseLabel}</p>
                  <p className="text-xs text-[var(--alba-ink-secondary)]">
                    {totalSets} series semanales · máx.{' '}
                    {Math.max(...week.sessions.map((s) => s.estimatedMinutes))} min/sesión
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
};
