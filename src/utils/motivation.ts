import { AttendanceLog, UserProfile, WeightLog } from '../types';
import { computeUserAchievements } from './achievements';
import {
  calculateCurrentStreak,
  calculateDaysSinceLastVisit,
  getCurrentWeekDates,
  getTodayKey,
  toDateKey,
} from './fitnessUtils';

export interface AthleteLevelInfo {
  levelNumber: number;
  rankTitle: string;
  totalXp: number;
  currentLevelFloorXp: number;
  nextLevelXp: number;
  nextRankTitle: string | null;
  progressPct: number;
  xpToNext: number;
}

export interface WeeklyMission {
  id: string;
  title: string;
  current: number;
  target: number;
  unit: string;
  completed: boolean;
  rewardXp: number;
}

export interface MotivationSnapshot {
  level: AthleteLevelInfo;
  missions: WeeklyMission[];
  completedMissionsCount: number;
  headline: string;
  subline: string;
  nextAchievementTitle: string | null;
  nextAchievementProgressPct: number;
  nextAchievementRemainingText: string | null;
  currentStreak: number;
  attendedToday: boolean;
}

const RANK_TIERS = [
  { minXp: 0, title: 'Inicio Activo' },
  { minXp: 300, title: 'Constante' },
  { minXp: 800, title: 'Disciplina de Hierro' },
  { minXp: 1500, title: 'Atleta Alba' },
  { minXp: 3000, title: 'Referente Elite' },
];

export function computeMotivationSnapshot(
  logs: AttendanceLog[],
  weights: WeightLog[],
  profile: UserProfile
): MotivationSnapshot {
  const todayKey = getTodayKey();
  const attendedSet = new Set(logs.map((l) => l.dateKey));
  const attendedToday = attendedSet.has(todayKey);
  const currentStreak = calculateCurrentStreak(logs);
  const daysSinceLast = calculateDaysSinceLastVisit(logs, profile.lastAttendanceDate);

  const weekDates = getCurrentWeekDates().map((d) => toDateKey(d));
  const weekSet = new Set(weekDates);
  const weekLogs = logs.filter((l) => weekSet.has(l.dateKey));
  const weekDaysCount = weekLogs.length;
  const weekMinutes = weekLogs.reduce((sum, l) => sum + (l.durationMinutes || 0), 0);

  const weeklyTarget = Math.max(1, profile.weeklyTargetDays);
  const weekGoalDone = weekDaysCount >= weeklyTarget;

  const hasWeightThisWeek = weights.some((w) => weekSet.has(w.dateKey));

  // Total XP earned from real tracked habits
  const sessionXp = logs.length * 100;
  const minutesXp = logs.reduce((sum, l) => sum + Math.round(l.durationMinutes || 0), 0);
  const streakBonusXp = currentStreak * 25;
  const weightXp = weights.length * 40;
  const weeklyGoalBonusXp = weekGoalDone ? 150 : 0;
  const totalXp = sessionXp + minutesXp + streakBonusXp + weightXp + weeklyGoalBonusXp;

  let tierIdx = 0;
  for (let i = 0; i < RANK_TIERS.length; i++) {
    if (totalXp >= RANK_TIERS[i].minXp) tierIdx = i;
  }
  const currentTier = RANK_TIERS[tierIdx];
  const nextTier = RANK_TIERS[tierIdx + 1] || null;
  const span = nextTier ? nextTier.minXp - currentTier.minXp : 1;
  const progressPct = nextTier
    ? Math.min(100, Math.round(((totalXp - currentTier.minXp) / span) * 100))
    : 100;

  const level: AthleteLevelInfo = {
    levelNumber: tierIdx + 1,
    rankTitle: currentTier.title,
    totalXp,
    currentLevelFloorXp: currentTier.minXp,
    nextLevelXp: nextTier ? nextTier.minXp : currentTier.minXp,
    nextRankTitle: nextTier ? nextTier.title : null,
    progressPct,
    xpToNext: nextTier ? Math.max(0, nextTier.minXp - totalXp) : 0,
  };

  const missions: WeeklyMission[] = [
    {
      id: 'week-attendance',
      title: `Asistir ${weeklyTarget} ${weeklyTarget === 1 ? 'día' : 'días'} esta semana`,
      current: Math.min(weekDaysCount, weeklyTarget),
      target: weeklyTarget,
      unit: 'días',
      completed: weekGoalDone,
      rewardXp: 150,
    },
    {
      id: 'week-minutes',
      title: 'Acumular 150 min activos esta semana',
      current: Math.min(weekMinutes, 150),
      target: 150,
      unit: 'min',
      completed: weekMinutes >= 150,
      rewardXp: 100,
    },
    {
      id: 'week-weight',
      title: 'Registrar tu peso corporal semanal',
      current: hasWeightThisWeek ? 1 : 0,
      target: 1,
      unit: 'registro',
      completed: hasWeightThisWeek,
      rewardXp: 40,
    },
  ];

  const completedMissionsCount = missions.filter((m) => m.completed).length;

  // Next closest locked achievement
  const achievements = computeUserAchievements(logs, profile);
  const locked = achievements
    .filter((a) => !a.unlocked)
    .sort((a, b) => {
      const pctA = a.progressCurrent / Math.max(1, a.progressTarget);
      const pctB = b.progressCurrent / Math.max(1, b.progressTarget);
      return pctB - pctA;
    });

  const nextAch = locked[0] || null;
  const nextAchievementProgressPct = nextAch
    ? Math.min(100, Math.round((nextAch.progressCurrent / Math.max(1, nextAch.progressTarget)) * 100))
    : 100;
  const nextRemaining = nextAch
    ? Math.max(1, nextAch.progressTarget - nextAch.progressCurrent)
    : 0;
  const nextAchievementRemainingText = nextAch
    ? `Te faltan ${nextRemaining} ${nextAch.unitLabel}`
    : null;

  // Contextual encouraging daily message
  let headline = 'Cada sesión cuenta para tu mejor versión';
  let subline =
    'Registra tu entrenamiento de hoy para sumar +100 XP y mantener tu impulso semanal.';

  if (attendedToday) {
    headline =
      currentStreak >= 3
        ? `¡Imparable! Racha de ${currentStreak} días en marcha`
        : '¡Objetivo de hoy cumplido!';
    subline = nextAch
      ? `Ya sumaste puntos hoy. Siguiente medalla: "${nextAch.title}" (${nextAchievementProgressPct}%).`
      : '¡Desbloqueaste todas las medallas disponibles! Sigue sumando XP para liderar tu constancia.';
  } else if (weekDaysCount === weeklyTarget - 1 && weeklyTarget > 1) {
    headline = '¡Estás a 1 entrenamiento de completar tu semana al 100%!';
    subline = 'Entrena hoy y desbloquea el bono semanal de +150 XP.';
  } else if (daysSinceLast !== null && daysSinceLast >= profile.inactivityThresholdDays) {
    headline = 'Hoy es un gran día para volver sin presión';
    subline =
      'Incluso una sesión corta de 25 minutos reactiva tu racha y tu energía.';
  } else if (currentStreak > 0) {
    headline = `Mantén viva tu racha de ${currentStreak} ${currentStreak === 1 ? 'día' : 'días'}`;
    subline = 'Entrena hoy para sumar +25 XP extra de racha y acercarte al siguiente rango.';
  }

  return {
    level,
    missions,
    completedMissionsCount,
    headline,
    subline,
    nextAchievementTitle: nextAch ? nextAch.title : null,
    nextAchievementProgressPct,
    nextAchievementRemainingText,
    currentStreak,
    attendedToday,
  };
}
