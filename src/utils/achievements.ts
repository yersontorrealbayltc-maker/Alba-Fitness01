import { AttendanceLog, UserProfile } from '../types';
import {
  calculateCurrentStreak,
  calculateLongestStreak,
  isCountableAttendanceLog,
  toDateKey,
} from './fitnessUtils';

export type AchievementIconKey =
  | 'first_session'
  | 'weekly_goal'
  | 'streak_3'
  | 'streak_7'
  | 'total_12'
  | 'minutes_600';

export interface AchievementItem {
  id: string;
  icon: AchievementIconKey;
  title: string;
  description: string;
  unlocked: boolean;
  progressCurrent: number;
  progressTarget: number;
  unitLabel: string;
}

export function computeUserAchievements(
  logs: AttendanceLog[],
  profile: UserProfile
): AchievementItem[] {
  const countableLogs = logs.filter(isCountableAttendanceLog);
  const totalSessions = countableLogs.length;
  const longestStreak = Math.max(
    calculateLongestStreak(countableLogs),
    calculateCurrentStreak(countableLogs)
  );
  const totalMinutes = countableLogs.reduce(
    (sum, item) => sum + (item.durationMinutes || 0),
    0
  );

  // Check if weeklyTargetDays was met in any calendar week across countable logs
  const weekCounts = new Map<string, number>();
  countableLogs.forEach((log) => {
    const [y, m, d] = log.dateKey.split('-').map(Number);
    const dt = new Date(y, (m || 1) - 1, d || 1, 12, 0, 0);
    const mondayOffset = (dt.getDay() + 6) % 7;
    const monday = new Date(
      dt.getFullYear(),
      dt.getMonth(),
      dt.getDate() - mondayOffset,
      12,
      0,
      0
    );
    const weekKey = toDateKey(monday);
    weekCounts.set(weekKey, (weekCounts.get(weekKey) || 0) + 1);
  });

  const maxWeekDays = Math.max(0, ...Array.from(weekCounts.values()));
  const weeklyTarget = Math.max(1, profile.weeklyTargetDays);

  return [
    {
      id: 'first-workout',
      icon: 'first_session',
      title: 'Primer entrenamiento',
      description: 'Registra tu primera asistencia en el calendario.',
      unlocked: totalSessions >= 1,
      progressCurrent: Math.min(totalSessions, 1),
      progressTarget: 1,
      unitLabel: 'sesión',
    },
    {
      id: 'weekly-goal',
      icon: 'weekly_goal',
      title: 'Meta semanal cumplida',
      description: `Completa tus ${weeklyTarget} ${
        weeklyTarget === 1 ? 'día objetivo' : 'días objetivo'
      } en una misma semana.`,
      unlocked: maxWeekDays >= weeklyTarget,
      progressCurrent: Math.min(maxWeekDays, weeklyTarget),
      progressTarget: weeklyTarget,
      unitLabel: 'días',
    },
    {
      id: 'streak-3',
      icon: 'streak_3',
      title: 'Racha de 3 días',
      description: 'Asiste 3 días consecutivos sin perder el ritmo.',
      unlocked: longestStreak >= 3,
      progressCurrent: Math.min(longestStreak, 3),
      progressTarget: 3,
      unitLabel: 'días',
    },
    {
      id: 'streak-7',
      icon: 'streak_7',
      title: 'Racha de 7 días',
      description: 'Mantén una semana completa de asistencia seguida.',
      unlocked: longestStreak >= 7,
      progressCurrent: Math.min(longestStreak, 7),
      progressTarget: 7,
      unitLabel: 'días',
    },
    {
      id: 'sessions-12',
      icon: 'total_12',
      title: 'Constancia de 12 sesiones',
      description: 'Acumula 12 días entrenados registrados en Alba Fitness.',
      unlocked: totalSessions >= 12,
      progressCurrent: Math.min(totalSessions, 12),
      progressTarget: 12,
      unitLabel: 'sesiones',
    },
    {
      id: 'minutes-600',
      icon: 'minutes_600',
      title: '10 horas en el gimnasio',
      description: 'Suma 600 minutos de entrenamiento registrado.',
      unlocked: totalMinutes >= 600,
      progressCurrent: Math.min(totalMinutes, 600),
      progressTarget: 600,
      unitLabel: 'min',
    },
  ];
}
