import {
  AttendanceLog,
  ChallengeItem,
  LiftLog,
  NutritionLog,
} from '../types';
import { getTodayKey, parseDateKey, toDateKey } from './fitnessUtils';

function isValidVerifiedAttendance(log: AttendanceLog, todayKey: string): boolean {
  if (!log.dateKey || !/^\d{4}-\d{2}-\d{2}$/.test(log.dateKey)) return false;
  if (log.dateKey > todayKey) return false;
  const dur = Number(log.durationMinutes || 0);
  return dur >= 5 && dur <= 240;
}

function isValidVerifiedLift(log: LiftLog, todayKey: string): boolean {
  if (!log.dateKey || log.dateKey > todayKey) return false;
  const sets = Number(log.sets || 0);
  const reps = Number(log.reps || 0);
  const weightKg = Number(log.weightKg || 0);
  return sets >= 1 && sets <= 30 && reps >= 1 && reps <= 200 && weightKg >= 0 && weightKg <= 500;
}

export function computeVerifiedChallenges(params: {
  attendanceLogs: AttendanceLog[];
  liftLogs: LiftLog[];
  nutritionLogs: NutritionLog[];
  todayKey?: string;
}): ChallengeItem[] {
  const todayKey = params.todayKey || getTodayKey();
  const todayDate = parseDateKey(todayKey);

  // Deduplicate attendance to max 1 verified session per dateKey (anti-cheat against spam taps)
  const verifiedDaysSet = new Set<string>();
  for (const log of params.attendanceLogs) {
    if (isValidVerifiedAttendance(log, todayKey)) {
      verifiedDaysSet.add(log.dateKey);
    }
  }

  // Week window (Mon..Sun containing todayKey)
  const mondayOffset = (todayDate.getDay() + 6) % 7;
  const monday = new Date(
    todayDate.getFullYear(),
    todayDate.getMonth(),
    todayDate.getDate() - mondayOffset,
    12,
    0,
    0
  );
  const weekKeys = new Set<string>();
  for (let i = 0; i < 7; i++) {
    const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i, 12, 0, 0);
    weekKeys.add(toDateKey(d));
  }

  const monthPrefix = todayKey.slice(0, 7); // YYYY-MM
  const seasonPrefix = `${todayKey.slice(0, 4)}-`;

  const todaySessionCount = verifiedDaysSet.has(todayKey) ? 1 : 0;
  const weeklyVerifiedSessions = Array.from(verifiedDaysSet).filter((d) =>
    weekKeys.has(d)
  ).length;
  const monthlyVerifiedSessions = Array.from(verifiedDaysSet).filter((d) =>
    d.startsWith(monthPrefix)
  ).length;

  const validLiftsThisWeek = params.liftLogs.filter(
    (l) => weekKeys.has(l.dateKey) && isValidVerifiedLift(l, todayKey)
  );
  const weeklySetsCompleted = validLiftsThisWeek.reduce(
    (sum, l) => sum + Math.min(12, l.sets),
    0
  );

  const todayNutritionEntries = params.nutritionLogs.filter(
    (n) => n.dateKey === todayKey && n.totalCalories >= 80 && n.totalCalories <= 4500
  ).length;

  const seasonDistinctDays = Array.from(verifiedDaysSet).filter((d) =>
    d.startsWith(seasonPrefix)
  ).length;

  return [
    {
      id: 'chg-daily-session',
      cadence: 'daily',
      title: 'Reto Diario · Sesión verificada',
      description: 'Completa hoy 1 entrenamiento real (mínimo 5 min) o registra 1 comida verificada.',
      targetValue: 1,
      currentValue: Math.max(todaySessionCount, todayNutritionEntries > 0 ? 1 : 0),
      unit: 'hito hoy',
      completed: todaySessionCount >= 1 || todayNutritionEntries >= 1,
      verificationRule: 'Máx. 1 sesión diaria válida (5–240 min) sin fechas futuras.',
    },
    {
      id: 'chg-weekly-consistency',
      cadence: 'weekly',
      title: 'Reto Semanal · Constancia x3',
      description: 'Acumula 3 días distintos de entrenamiento verificados entre lunes y domingo.',
      targetValue: 3,
      currentValue: Math.min(3, weeklyVerifiedSessions),
      unit: 'días',
      completed: weeklyVerifiedSessions >= 3,
      verificationRule: 'Solo cuenta 1 sesión válida por fecha calendario.',
    },
    {
      id: 'chg-weekly-sets',
      cadence: 'weekly',
      title: 'Reto Semanal · 24 Series Técnicas',
      description: 'Registra al menos 24 series efectivas verificadas en tu bitácora semanal.',
      targetValue: 24,
      currentValue: Math.min(24, weeklySetsCompleted),
      unit: 'series',
      completed: weeklySetsCompleted >= 24,
      verificationRule: 'Límite de validación: máx. 12 series por registro y cargas <= 500 kg.',
    },
    {
      id: 'chg-monthly-club12',
      cadence: 'monthly',
      title: 'Reto Mensual · Club 12 Días',
      description: 'Alcanza 12 días distintos entrenados durante el mes en curso.',
      targetValue: 12,
      currentValue: Math.min(12, monthlyVerifiedSessions),
      unit: 'días',
      completed: monthlyVerifiedSessions >= 12,
      verificationRule: 'Basado en asistencias reales dentro del mes actual.',
    },
    {
      id: 'chg-seasonal-40',
      cadence: 'seasonal',
      title: 'Reto Temporada · Disciplina 40 Días',
      description: 'Consolida 40 días únicos de entrenamiento verificado en la temporada anual.',
      targetValue: 40,
      currentValue: Math.min(40, seasonDistinctDays),
      unit: 'días',
      completed: seasonDistinctDays >= 40,
      verificationRule: 'Validado contra duplicados y marcas de tiempo manipuladas.',
    },
  ];
}
