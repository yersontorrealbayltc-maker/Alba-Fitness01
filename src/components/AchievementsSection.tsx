import React, { useMemo } from 'react';
import {
  Award,
  CalendarCheck,
  Check,
  Clock,
  Flame,
  Lock,
  Medal,
  Trophy,
} from 'lucide-react';
import { AttendanceLog, UserProfile } from '../types';
import {
  AchievementIconKey,
  computeUserAchievements,
} from '../utils/achievements';
import {
  calculateCurrentStreak,
  isCountableAttendanceLog,
  type StreakCalculationOptions,
} from '../utils/fitnessUtils';
import { buildAchievementsSharePayload } from '../utils/shareUtils';
import { ShareActionMenu } from './ShareActionMenu';
import { ALBA_CLASSES } from '../design/tokens';
import { Card } from './ui';

interface AchievementsSectionProps {
  logs: AttendanceLog[];
  profile: UserProfile;
  streakOptions?: StreakCalculationOptions;
  onShareToCommunity?: (prefillText: string) => void;
  onShareToChat?: (prefillText: string) => void;
}

function renderMedalIcon(key: AchievementIconKey, unlocked: boolean) {
  const cls = unlocked
    ? 'w-5 h-5 text-[#F04E23]'
    : 'w-5 h-5 text-zinc-400 dark:text-zinc-500';
  switch (key) {
    case 'first_session':
      return <Award className={cls} />;
    case 'weekly_goal':
      return <CalendarCheck className={cls} />;
    case 'streak_3':
      return <Flame className={cls} />;
    case 'streak_7':
      return <Trophy className={cls} />;
    case 'total_12':
      return <Medal className={cls} />;
    case 'minutes_600':
      return <Clock className={cls} />;
  }
}

export const AchievementsSection: React.FC<AchievementsSectionProps> = React.memo(({
  logs,
  profile,
  streakOptions,
  onShareToCommunity,
  onShareToChat,
}) => {
  const achievements = useMemo(
    () => computeUserAchievements(logs, profile),
    [logs, profile]
  );

  const unlockedCount = useMemo(
    () => achievements.filter((a) => a.unlocked).length,
    [achievements]
  );

  const streakDays = useMemo(
    () => calculateCurrentStreak(logs, streakOptions),
    [logs, streakOptions]
  );
  const totalCountableSessions = useMemo(
    () => logs.filter(isCountableAttendanceLog).length,
    [logs]
  );

  const sharePayload = useMemo(
    () =>
      buildAchievementsSharePayload({
        displayName: profile.displayName,
        unlockedCount,
        totalCount: achievements.length,
        streakDays,
        totalSessions: totalCountableSessions,
      }),
    [
      profile.displayName,
      unlockedCount,
      achievements.length,
      streakDays,
      totalCountableSessions,
    ]
  );

  return (
    <Card padding="lg">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-5 border-b border-[var(--alba-hairline)]">
        <div>
          <h3 className={`font-display text-lg font-bold ${ALBA_CLASSES.textPrimary}`}>
            Medallas y logros
          </h3>
          <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>
            Recompensas automáticas por tu asistencia y rachas de entrenamiento
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <span className={`font-mono-num text-xs font-bold ${ALBA_CLASSES.textSecondary}`}>
            {unlockedCount} / {achievements.length} desbloqueadas
          </span>
          <ShareActionMenu
            payload={sharePayload}
            label="Compartir logros"
            onShareToCommunity={onShareToCommunity}
            onShareToChat={onShareToChat}
          />
        </div>
      </div>

      {/* Hairline architectural grid without nested bordered boxes */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-6 pt-6">
        {achievements.map((item) => {
          const pct = Math.min(
            100,
            Math.round((item.progressCurrent / Math.max(1, item.progressTarget)) * 100)
          );

          return (
            <article
              key={item.id}
              className={`flex flex-col justify-between pb-5 border-b border-[var(--alba-hairline)] ${
                item.unlocked ? '' : 'opacity-80'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    {renderMedalIcon(item.icon, item.unlocked)}
                    <h4 className={`text-sm font-bold ${ALBA_CLASSES.textPrimary}`}>
                      {item.title}
                    </h4>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1 text-xs font-semibold shrink-0 ${
                      item.unlocked
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : ALBA_CLASSES.textMuted
                    }`}
                  >
                    {item.unlocked ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        Lograda
                      </>
                    ) : (
                      <>
                        <Lock className="w-3.5 h-3.5" />
                        {pct}%
                      </>
                    )}
                  </span>
                </div>

                <p className={`mt-1.5 text-xs ${ALBA_CLASSES.textMuted} leading-relaxed`}>
                  {item.description}
                </p>
              </div>

              <div className="mt-3.5">
                <div className={`flex items-center justify-between text-xs font-mono-num ${ALBA_CLASSES.textMuted} mb-1.5`}>
                  <span>
                    {item.progressCurrent} / {item.progressTarget} {item.unitLabel}
                  </span>
                  <span>{pct}%</span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[#E6E6E2] dark:bg-[#1E232B] overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      item.unlocked ? 'bg-emerald-500' : 'bg-[#F04E23]'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </Card>
  );
});
