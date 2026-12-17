import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Dumbbell,
  Flame,
  Share2,
  Target,
  Trophy,
} from 'lucide-react';
import { AttendanceLog, UserProfile, WeightLog } from '../types';
import { computeMotivationSnapshot } from '../utils/motivation';

interface MotivationHubCardProps {
  profile: UserProfile;
  logs: AttendanceLog[];
  weights: WeightLog[];
  onQuickCheckInToday: () => void;
  onGoToRoutines: () => void;
}

export const MotivationHubCard: React.FC<MotivationHubCardProps> = React.memo(({
  profile,
  logs,
  weights,
  onQuickCheckInToday,
  onGoToRoutines,
}) => {
  const [shareMsg, setShareMsg] = useState('');

  const snapshot = useMemo(
    () => computeMotivationSnapshot(logs, weights, profile),
    [logs, weights, profile]
  );

  const handleShareProgress = async () => {
    const summaryText = `Alba Fitness · Nivel ${snapshot.level.levelNumber} (${snapshot.level.rankTitle}) con ${snapshot.level.totalXp} XP y racha de ${snapshot.currentStreak} días entrenando.`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: 'Mi progreso en Alba Fitness',
          text: summaryText,
        });
        setShareMsg('¡Progreso compartido!');
      } else {
        await navigator.clipboard.writeText(summaryText);
        setShareMsg('Resumen copiado para compartir');
      }
      setTimeout(() => setShareMsg(''), 2500);
    } catch {
      // User cancelled share dialog
    }
  };

  return (
    <section className="bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-lg)] p-5 sm:p-7">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
        {/* Left: Athlete Rank, XP Bar & Next Medal */}
        <div className="lg:col-span-6 space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-[#F04E23]">
                Nivel {snapshot.level.levelNumber} · {snapshot.level.rankTitle}
              </p>
              <h2
                className="mt-1 font-display text-xl sm:text-2xl font-bold text-[var(--alba-ink)] leading-snug"
                style={{ textWrap: 'balance' }}
              >
                {snapshot.headline}
              </h2>
              <p className="mt-1.5 text-xs sm:text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                {snapshot.subline}
              </p>
            </div>
            <div className="text-right shrink-0">
              <span className="font-mono-num text-xl font-extrabold text-[var(--alba-ink)]">
                {snapshot.level.totalXp}
              </span>
              <span className="ml-1 text-xs font-bold text-[#F04E23]">XP</span>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 font-mono-num">
                {snapshot.level.nextRankTitle
                  ? `-${snapshot.level.xpToNext} para subir`
                  : 'Rango máximo'}
              </p>
            </div>
          </div>

          {/* Calibrated XP Progress Bar */}
          <div>
            <div className="flex items-center justify-between text-xs font-mono-num text-zinc-500 dark:text-zinc-400 mb-1.5">
              <span>{snapshot.level.rankTitle}</span>
              <span>
                {snapshot.level.nextRankTitle
                  ? `${snapshot.level.nextRankTitle} · ${snapshot.level.progressPct}%`
                  : '100%'}
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-[#E6E6E2] dark:bg-[#1E232B] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#F04E23] transition-all duration-300"
                style={{ width: `${snapshot.level.progressPct}%` }}
              />
            </div>
          </div>

          {/* Hairline-Separated Next Medal Preview (No nested bordered box!) */}
          {snapshot.nextAchievementTitle && (
            <div className="pt-4 border-t border-[var(--alba-hairline)] flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <Trophy className="w-4 h-4 text-[#F04E23] shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#111315] dark:text-zinc-100 truncate">
                    Próxima medalla · {snapshot.nextAchievementTitle}
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    {snapshot.nextAchievementRemainingText}
                  </p>
                </div>
              </div>
              <span className="font-mono-num text-xs font-bold text-[#F04E23] shrink-0">
                {snapshot.nextAchievementProgressPct}%
              </span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            {!snapshot.attendedToday ? (
              <button
                type="button"
                onClick={onQuickCheckInToday}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#F04E23] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#D94017] active:scale-[0.98] transition-all"
              >
                <Flame className="w-4 h-4" />
                Entrenar y sumar +100 XP
              </button>
            ) : (
              <button
                type="button"
                onClick={onGoToRoutines}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#111315] dark:bg-white text-white dark:text-[#111315] text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-90 active:scale-[0.98] transition-all"
              >
                <Dumbbell className="w-4 h-4" />
                Ver mis rutinas
              </button>
            )}

            <button
              type="button"
              onClick={() => void handleShareProgress()}
              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[var(--alba-hairline-strong)] text-xs font-semibold text-zinc-800 dark:text-zinc-200 inline-flex items-center gap-1.5 hover:bg-black/[0.04] dark:hover:bg-white/[0.04] transition-colors"
            >
              <Share2 className="w-3.5 h-3.5" />
              Compartir logro
            </button>
            {shareMsg && (
              <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                {shareMsg}
              </span>
            )}
          </div>
        </div>

        {/* Right: 3 Weekly Missions Ledger (Hairline-divided, zero nested cards) */}
        <div className="lg:col-span-6 lg:border-l border-[var(--alba-hairline)] lg:pl-8 pt-5 lg:pt-0 border-t lg:border-t-0">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h3 className="font-display text-base font-bold text-[var(--alba-ink)] inline-flex items-center gap-2">
              <Target className="w-4 h-4 text-[#F04E23]" />
              Retos semanales
            </h3>
            <span className="font-mono-num text-xs font-semibold text-zinc-500 dark:text-zinc-400">
              {snapshot.completedMissionsCount} / {snapshot.missions.length} completados
            </span>
          </div>

          <div className="divide-y divide-black/[0.06] dark:divide-white/[0.06]">
            {snapshot.missions.map((mission) => {
              const pct = Math.min(
                100,
                Math.round((mission.current / Math.max(1, mission.target)) * 100)
              );
              return (
                <div key={mission.id} className="py-3.5 first:pt-2 last:pb-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {mission.completed ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                      ) : (
                        <Circle className="w-4 h-4 text-zinc-400 shrink-0" />
                      )}
                      <span
                        className={`text-xs sm:text-sm font-semibold truncate ${
                          mission.completed
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-[#111315] dark:text-zinc-100'
                        }`}
                      >
                        {mission.title}
                      </span>
                    </div>
                    <span className="font-mono-num text-xs font-bold text-[#F04E23] shrink-0">
                      +{mission.rewardXp} XP
                    </span>
                  </div>
                  <div className="mt-2 flex items-center gap-3 pl-6">
                    <div className="flex-1 h-1.5 rounded-full bg-[#E6E6E2] dark:bg-[#1E232B] overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          mission.completed ? 'bg-emerald-500' : 'bg-[#F04E23]'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="font-mono-num text-xs text-zinc-500 dark:text-zinc-400 shrink-0">
                      {mission.current}/{mission.target} {mission.unit}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
});
