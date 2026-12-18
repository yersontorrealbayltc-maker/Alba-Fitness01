import React, { useMemo, useState } from 'react';
import { Check, Circle } from 'lucide-react';
import { ALBA_CLASSES } from '../design/tokens';
import type { AttendanceLog, UserProfile, WorkoutRoutine } from '../types';
import {
  buildFitnessNutritionProtocol,
  evaluateProfileOptimization,
  evaluateSocialMediaSetup,
  evaluateWeeklyRoutineVolumeRP,
  runAthleticAssessment,
} from '../skills';
import { Button, CollapsibleSection } from './ui';

interface ProfileSkillsOptimizationCardProps {
  profile: UserProfile;
  logs: AttendanceLog[];
  routines: WorkoutRoutine[];
  postsCount: number;
  highlightsCount: number;
  followersCount: number;
  latestWeightKg: number | null;
  streakDays: number;
  onEditProfile?: () => void;
}

type OptimizationTab = 'profile' | 'social' | 'fitness';

export const ProfileSkillsOptimizationCard: React.FC<ProfileSkillsOptimizationCardProps> = ({
  profile,
  logs,
  routines,
  postsCount,
  highlightsCount,
  followersCount,
  latestWeightKg,
  streakDays,
  onEditProfile,
}) => {
  const [activeTab, setActiveTab] = useState<OptimizationTab>('profile');

  const sessionsLast7Days = useMemo(() => {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 7);
    const cutoffKey = cutoff.toISOString().slice(0, 10);
    return logs.filter((l) => l.dateKey >= cutoffKey).length;
  }, [logs]);

  const profileAudit = useMemo(
    () =>
      evaluateProfileOptimization({
        displayName: profile.displayName,
        username: profile.username,
        bio: profile.bio,
        photoUrl: profile.photoUrl,
        coverUrl: profile.coverUrl,
        goal: profile.goal,
        level: profile.level,
        heightCm: profile.heightCm,
        age: profile.age,
        sex: profile.sex,
        weeklyTargetDays: profile.weeklyTargetDays,
        streakDays,
      }),
    [profile, streakDays]
  );

  const socialAudit = useMemo(
    () =>
      evaluateSocialMediaSetup({
        username: profile.username,
        bio: profile.bio,
        photoUrl: profile.photoUrl,
        coverUrl: profile.coverUrl,
        postsCount,
        highlightsCount,
        followersCount,
        hasNotificationsEnabled: profile.socialNotificationsEnabled,
      }),
    [profile, postsCount, highlightsCount, followersCount]
  );

  const assessment = useMemo(
    () =>
      runAthleticAssessment({
        level: profile.level,
        goal: profile.goal,
        weeklyTargetDays: profile.weeklyTargetDays,
        actualSessionsLast7Days: sessionsLast7Days,
        hasAnthropometrics: Boolean(profile.heightCm && profile.age && profile.sex),
      }),
    [profile, sessionsLast7Days]
  );

  const rpVolume = useMemo(
    () => evaluateWeeklyRoutineVolumeRP(routines, profile.level).slice(0, 4),
    [routines, profile.level]
  );

  const nutritionProtocol = useMemo(
    () =>
      buildFitnessNutritionProtocol({
        weightKg: latestWeightKg ?? 72,
        goal: profile.goal,
        trainingDaysPerWeek: profile.weeklyTargetDays,
      }),
    [latestWeightKg, profile.goal, profile.weeklyTargetDays]
  );

  return (
    <div data-testid="profile-skills-optimization-card">
      <CollapsibleSection
        title="Diagnóstico de Perfil, Fitness y Alba Social"
        description={`Perfil ${profileAudit.score}/100 · Alba Social ${socialAudit.readinessScore}/100 · Preparación ${assessment.readinessScore}/100`}
        defaultOpen={false}
      >
        <div className="space-y-4">
          <div
            role="tablist"
            aria-label="Secciones de diagnóstico"
            className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[var(--alba-surface-subtle)] border border-[var(--alba-hairline)]"
          >
            {(
              [
                { id: 'profile', label: 'Perfil' },
                { id: 'social', label: 'Alba Social' },
                { id: 'fitness', label: 'RP y Nutrición' },
              ] as const
            ).map((tab) => {
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveTab(tab.id)}
                  className={`min-h-[44px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                    selected
                      ? 'bg-[var(--alba-surface)] text-[var(--alba-ink)] shadow-sm'
                      : `${ALBA_CLASSES.textMuted} hover:text-[var(--alba-ink)]`
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {activeTab === 'profile' && (
            <div className="space-y-3">
              <div className="flex items-baseline justify-between gap-2 text-xs">
                <span className={`font-semibold ${ALBA_CLASSES.textPrimary}`}>
                  Estado: {profileAudit.tierEs}
                </span>
                <span className="font-mono-num font-bold text-[#F04E23]">
                  {profileAudit.score}/100
                </span>
              </div>
              <ul className="divide-y divide-[var(--alba-hairline)]">
                {profileAudit.checks.map((item) => (
                  <li key={item.id} className="py-2.5 flex items-start gap-2.5 text-xs">
                    {item.passed ? (
                      <Check
                        className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                    ) : (
                      <Circle
                        className={`w-4 h-4 ${ALBA_CLASSES.textMuted} shrink-0 mt-0.5`}
                        aria-hidden="true"
                      />
                    )}
                    <div className="min-w-0">
                      <p className={`font-semibold ${ALBA_CLASSES.textPrimary}`}>{item.labelEs}</p>
                      {!item.passed && (
                        <p className={`mt-0.5 ${ALBA_CLASSES.textMuted}`}>{item.actionEs}</p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
              {onEditProfile && profileAudit.nextActionsEs.length > 0 && (
                <Button type="button" variant="secondary" fullWidth onClick={onEditProfile}>
                  Completar perfil ahora
                </Button>
              )}
            </div>
          )}

          {activeTab === 'social' && (
            <div className="space-y-3">
              <div className="flex items-baseline justify-between gap-2 text-xs">
                <span className={`font-semibold ${ALBA_CLASSES.textPrimary}`}>
                  Alba Social · {socialAudit.stageEs}
                </span>
                <span className="font-mono-num font-bold text-[#F04E23]">
                  {socialAudit.readinessScore}/100
                </span>
              </div>
              <ul className="divide-y divide-[var(--alba-hairline)]">
                {socialAudit.checklist.map((item) => (
                  <li key={item.id} className="py-2.5 flex items-start gap-2.5 text-xs">
                    {item.completed ? (
                      <Check
                        className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                    ) : (
                      <Circle
                        className={`w-4 h-4 ${ALBA_CLASSES.textMuted} shrink-0 mt-0.5`}
                        aria-hidden="true"
                      />
                    )}
                    <div className="min-w-0">
                      <p className={`font-semibold ${ALBA_CLASSES.textPrimary}`}>{item.labelEs}</p>
                      {!item.completed && (
                        <p className={`mt-0.5 ${ALBA_CLASSES.textMuted}`}>{item.tipEs}</p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {activeTab === 'fitness' && (
            <div className="space-y-4 text-xs">
              <div className="space-y-1">
                <p className={`font-semibold ${ALBA_CLASSES.textPrimary}`}>
                  Evaluación atlética · {assessment.adherencePct}% adherencia semanal
                </p>
                <p className={ALBA_CLASSES.textSecondary}>{assessment.recommendedSplitEs}</p>
                <p className={ALBA_CLASSES.textMuted}>{assessment.startingVolumeTierEs}</p>
              </div>

              <div className="pt-3 border-t border-[var(--alba-hairline)] space-y-1.5">
                <p className={`font-semibold ${ALBA_CLASSES.textPrimary}`}>
                  Sincronía Fitness-Nutrición · {nutritionProtocol.phaseLabelEs}
                </p>
                <p className={`font-mono-num ${ALBA_CLASSES.textSecondary}`}>
                  {nutritionProtocol.targetCalories} kcal · P {nutritionProtocol.proteinGrams}g · C{' '}
                  {nutritionProtocol.carbsGrams}g · G {nutritionProtocol.fatGrams}g · Agua{' '}
                  {nutritionProtocol.hydrationLiters}L
                </p>
                <p className={ALBA_CLASSES.textMuted}>{nutritionProtocol.trainingSyncNoteEs}</p>
              </div>

              {rpVolume.length > 0 && (
                <div className="pt-3 border-t border-[var(--alba-hairline)] space-y-2">
                  <p className={`font-semibold ${ALBA_CLASSES.textPrimary}`}>
                    Volumen semanal RP (MEV / MAV / MRV)
                  </p>
                  <div className="divide-y divide-[var(--alba-hairline)]">
                    {rpVolume.map((entry) => (
                      <div key={entry.muscleKey} className="py-2 space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className={`font-semibold ${ALBA_CLASSES.textPrimary}`}>
                            {entry.labelEs}
                          </span>
                          <span className="font-mono-num text-[var(--alba-ink-secondary)]">
                            {entry.weeklySets} series · MEV {entry.landmarks.mev} / MRV{' '}
                            {entry.landmarks.mrv}
                          </span>
                        </div>
                        <p className={ALBA_CLASSES.textMuted}>{entry.guidanceEs}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </CollapsibleSection>
    </div>
  );
};
