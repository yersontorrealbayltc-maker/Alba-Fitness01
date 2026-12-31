import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  Award,
  Bot,
  CalendarCheck2,
  CalendarDays,
  CreditCard,
  Droplets,
  Dumbbell,
  FolderKanban,
  Minus,
  Play,
  Plus,
  QrCode,
  ScanLine,
  TrendingUp,
  Users,
  Utensils,
} from 'lucide-react';
import type { ProgressTabId } from './progress/progressTypes';
import { ALBA_CLASSES, ALBA_TOKENS } from '../design/tokens';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useReducedMotionPreference } from '../hooks/useReducedMotionPreference';
import {
  AlbaCoachMemory,
  AppLanguageCode,
  AttendanceLog,
  LiftLog,
  MembershipTier,
  NutritionLog,
  SCHEMA_BOUNDS,
  TrainingProgramRecord,
  UserProfile,
  WeightLog,
  WeightUnit,
  WorkoutRoutine,
} from '../types';
import { computeVerifiedChallenges } from '../utils/challengeEngine';
import {
  calculateCurrentStreak,
  DAY_CODES,
  getCurrentWeekDates,
  getTodayKey,
  GOAL_LABELS,
  type StreakCalculationOptions,
  toDateKey,
} from '../utils/fitnessUtils';
import { formatWeightUnit, tAlba } from '../utils/i18n';
import { computeWeeklyCompliance } from '../utils/trainingPlanner';
import { AlbaIntelligenceCard } from './AlbaIntelligenceCard';
import { StreakRevealButton } from './StreakRevealButton';
import { Button, Card, ListItem, OfflineBanner, ProgressRing, ScreenHeader } from './ui';

const HYDRATION_SYNC_EVENT = 'alba:hydration-updated';
const WEEKDAY_INITIALS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'] as const;
const SHORT_MONTHS_ES = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
] as const;

function getWaterStorageKey(userId: string, dateKey: string): string {
  return `alba_water_${userId || 'local'}_${dateKey}`;
}

function readStoredWaterMl(userId: string, dateKey: string): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = window.localStorage.getItem(getWaterStorageKey(userId, dateKey));
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed >= 0 ? Math.min(12000, Math.round(parsed)) : 0;
  } catch {
    return 0;
  }
}

function formatShortDayMonth(date: Date): string {
  return `${date.getDate()} ${SHORT_MONTHS_ES[date.getMonth()] || ''}`;
}

function formatCompactDuration(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  if (safe < 60) return `${safe} min`;
  const hours = Math.floor(safe / 60);
  const mins = safe % 60;
  return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
}

interface HomeDashboardViewProps {
  profile: UserProfile;
  effectiveTier: MembershipTier;
  proPriceUsd: number;
  logs: AttendanceLog[];
  routines: WorkoutRoutine[];
  trainingPrograms?: TrainingProgramRecord[];
  liftLogs: LiftLog[];
  nutritionLogs: NutritionLog[];
  weights: WeightLog[];
  coachMemory?: AlbaCoachMemory | null;
  language?: AppLanguageCode;
  weightUnit?: WeightUnit;
  streakOptions?: StreakCalculationOptions;
  quickCheckInBusy: boolean;
  onQuickCheckIn: () => Promise<void>;
  onGoToTraining: () => void;
  onGoToPrograms?: () => void;
  onGoToProgress: () => void;
  onGoToProgressSection?: (tab: ProgressTabId) => void;
  onOpenAiCoach?: () => void;
  onOpenNutritionScanner: () => void;
  onGoToCommunity: () => void;
  onOpenMembership: (tab: 'qr' | 'pro') => void;
}

export const HomeDashboardView: React.FC<HomeDashboardViewProps> = ({
  profile,
  effectiveTier,
  proPriceUsd,
  logs,
  routines,
  trainingPrograms = [],
  liftLogs,
  nutritionLogs,
  weights,
  coachMemory = null,
  language = 'es',
  weightUnit = 'kg',
  streakOptions,
  quickCheckInBusy,
  onQuickCheckIn,
  onGoToTraining,
  onGoToPrograms,
  onGoToProgress,
  onGoToProgressSection,
  onOpenAiCoach,
  onOpenNutritionScanner,
  onGoToCommunity,
  onOpenMembership,
}) => {
  const todayKey = getTodayKey();
  const userId = profile.uid || '';
  const isOnline = useOnlineStatus();
  const reducedMotion = useReducedMotionPreference();

  const staggerSectionVariants = useMemo(
    () => ({
      hidden: { opacity: 0, y: 10 },
      visible: {
        opacity: 1,
        y: 0,
        transition: {
          duration: ALBA_TOKENS.motion.normalSec,
          ease: [0.22, 1, 0.36, 1] as const,
          staggerChildren: 0.04,
          delayChildren: 0.02,
        },
      },
    }),
    []
  );

  const staggerItemVariants = useMemo(
    () => ({
      hidden: { opacity: 0, y: 8 },
      visible: {
        opacity: 1,
        y: 0,
        transition: {
          duration: ALBA_TOKENS.motion.fastSec,
          ease: [0.22, 1, 0.36, 1] as const,
        },
      },
    }),
    []
  );

  const canScrollReveal =
    !reducedMotion && typeof IntersectionObserver !== 'undefined';

  const sectionMotionProps = canScrollReveal
    ? {
        variants: staggerSectionVariants,
        initial: 'hidden' as const,
        whileInView: 'visible' as const,
        viewport: { once: true, amount: 0.12 },
      }
    : {};

  const itemMotionProps = canScrollReveal ? { variants: staggerItemVariants } : {};

  const streak = useMemo(
    () => calculateCurrentStreak(logs, streakOptions),
    [logs, streakOptions]
  );
  const loggedDateSet = useMemo(() => new Set(logs.map((l) => l.dateKey)), [logs]);
  const loggedToday = loggedDateSet.has(todayKey);

  const [loggedWaterMl, setLoggedWaterMl] = useState<number>(() =>
    readStoredWaterMl(userId, todayKey)
  );

  useEffect(() => {
    setLoggedWaterMl(readStoredWaterMl(userId, todayKey));
    if (typeof window === 'undefined') return;
    const expectedKey = getWaterStorageKey(userId, todayKey);
    const handleSync = (event: Event) => {
      const detail = (event as CustomEvent<{ userId?: string; dateKey?: string; ml?: number }>)
        .detail;
      if (detail && detail.dateKey === todayKey && typeof detail.ml === 'number') {
        if (!detail.userId || detail.userId === (userId || 'local') || detail.userId === userId) {
          setLoggedWaterMl(Math.max(0, Math.min(12000, Math.round(detail.ml))));
          return;
        }
      }
      setLoggedWaterMl(readStoredWaterMl(userId, todayKey));
    };
    const handleStorage = (event: StorageEvent) => {
      if (event.key === expectedKey) {
        setLoggedWaterMl(readStoredWaterMl(userId, todayKey));
      }
    };
    window.addEventListener(HYDRATION_SYNC_EVENT, handleSync);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(HYDRATION_SYNC_EVENT, handleSync);
      window.removeEventListener('storage', handleStorage);
    };
  }, [userId, todayKey]);

  const weekDaysStrip = useMemo(() => {
    const weekDateObjs = getCurrentWeekDates();
    const durationByDate = new Map<string, number>();
    for (const log of logs) {
      const prev = durationByDate.get(log.dateKey) || 0;
      durationByDate.set(log.dateKey, prev + Math.max(0, log.durationMinutes || 45));
    }
    const maxMinutes = Math.max(60, ...Array.from(durationByDate.values()));

    return weekDateObjs.map((dateObj, idx) => {
      const key = toDateKey(dateObj);
      const done = loggedDateSet.has(key);
      const mins = durationByDate.get(key) || 0;
      const barPct = done
        ? Math.max(48, Math.min(96, Math.round((mins / maxMinutes) * 96)))
        : key === todayKey
        ? 44
        : 16;
      return {
        label: WEEKDAY_INITIALS[idx] || '·',
        dayNumber: dateObj.getDate(),
        dateKey: key,
        done,
        isToday: key === todayKey,
        minutes: mins,
        barPct,
      };
    });
  }, [loggedDateSet, logs, todayKey]);

  const normalizedWeeklyTarget = useMemo<number | null>(() => {
    const raw = profile.weeklyTargetDays;
    if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < 1) return null;
    return Math.min(7, Math.round(raw));
  }, [profile.weeklyTargetDays]);

  const weekSummary = useMemo(() => {
    const weekDateObjs = getCurrentWeekDates();
    const weekDates = new Set(weekDateObjs.map((d) => toDateKey(d)));
    const weekLogs = logs.filter((l) => weekDates.has(l.dateKey));
    const doneThisWeek = weekLogs.length;
    const weekMinutes = weekLogs.reduce((acc, l) => acc + Math.max(0, l.durationMinutes || 0), 0);
    const compliance = computeWeeklyCompliance(routines, logs, weekDateObjs);
    const target = normalizedWeeklyTarget;
    const goalPct =
      target !== null ? Math.min(100, Math.round((doneThisWeek / target) * 100)) : 0;
    const remaining = target !== null ? Math.max(0, target - doneThisWeek) : null;
    return {
      doneThisWeek,
      weekMinutes,
      target,
      remaining,
      compliancePct: compliance.compliancePct,
      goalPct,
    };
  }, [logs, routines, normalizedWeeklyTarget]);

  const attendanceMetrics = useMemo(() => {
    const sortedUnique = Array.from(loggedDateSet).sort();
    let best = sortedUnique.length > 0 ? 1 : 0;
    let running = sortedUnique.length > 0 ? 1 : 0;
    for (let i = 1; i < sortedUnique.length; i++) {
      const prev = new Date(`${sortedUnique[i - 1]}T12:00:00`);
      const cur = new Date(`${sortedUnique[i]}T12:00:00`);
      const diffDays = Math.round((cur.getTime() - prev.getTime()) / 86_400_000);
      if (diffDays === 1) {
        running += 1;
        if (running > best) best = running;
      } else {
        running = 1;
      }
    }
    const currentMonthPrefix = todayKey.slice(0, 7);
    const visitsThisMonth = logs.filter((l) => l.dateKey.startsWith(currentMonthPrefix)).length;
    const totalMinutes = logs.reduce((acc, l) => acc + Math.max(0, l.durationMinutes || 0), 0);
    return {
      bestStreak: Math.max(best, streak),
      visitsThisMonth,
      totalMinutes,
    };
  }, [loggedDateSet, logs, streak, todayKey]);

  const recentWeeks = useMemo(() => {
    const currentWeekDates = getCurrentWeekDates();
    const currentMonday = currentWeekDates[0];
    const target = normalizedWeeklyTarget;

    return [0, 1, 2, 3].map((weeksAgo) => {
      const start = new Date(currentMonday);
      start.setDate(currentMonday.getDate() - weeksAgo * 7);
      const end = new Date(start);
      end.setDate(start.getDate() + 6);

      const dateKeys = new Set<string>();
      for (let i = 0; i < 7; i++) {
        const d = new Date(start);
        d.setDate(start.getDate() + i);
        dateKeys.add(toDateKey(d));
      }

      const completedDays = Array.from(dateKeys).filter((key) => loggedDateSet.has(key)).length;
      const pct = target !== null ? Math.min(100, Math.round((completedDays / target) * 100)) : null;
      const label =
        weeksAgo === 0
          ? 'Esta semana'
          : weeksAgo === 1
          ? 'Semana pasada'
          : `Hace ${weeksAgo} semanas`;

      return {
        id: `week-${weeksAgo}`,
        label,
        shortAxis: weeksAgo === 0 ? 'Actual' : formatShortDayMonth(start),
        rangeLabel: `${formatShortDayMonth(start)} – ${formatShortDayMonth(end)}`,
        completedDays,
        target,
        pct,
        goalMet: target !== null ? completedDays >= target : false,
        isCurrent: weeksAgo === 0,
      };
    });
  }, [loggedDateSet, normalizedWeeklyTarget]);

  const recentWeeksChrono = useMemo(() => [...recentWeeks].reverse(), [recentWeeks]);
  const chartMaxDays = Math.max(7, (weekSummary.target ?? 0) + 1);

  const todayWeekday = useMemo(() => {
    const dayIndex = new Date().getDay();
    return DAY_CODES[dayIndex === 0 ? 6 : dayIndex - 1];
  }, []);

  const todaysRoutines = useMemo(
    () => routines.filter((r) => r.scheduledDays.includes(todayWeekday)),
    [routines, todayWeekday]
  );

  const todayNutrition = useMemo(() => {
    const meals = nutritionLogs.filter((n) => n.dateKey === todayKey);
    return {
      mealsCount: meals.length,
      calories: Math.round(meals.reduce((s, m) => s + (m.totalCalories || 0), 0)),
      proteinG: Math.round(meals.reduce((s, m) => s + (m.totalProteinG || 0), 0)),
    };
  }, [nutritionLogs, todayKey]);

  const latestWeightKg = useMemo(() => {
    if (weights.length === 0) return null;
    const latest = weights.reduce((best, cur) =>
      cur.dateKey.localeCompare(best.dateKey) > 0 ? cur : best
    );
    return latest.weightKg;
  }, [weights]);

  const hydrationTargetMl = latestWeightKg
    ? Math.max(1500, Math.round(latestWeightKg * 33))
    : 2400;
  const hydrationPct = Math.min(100, Math.round((loggedWaterMl / hydrationTargetMl) * 100));

  const handleQuickAddWater = (deltaMl: number) => {
    const nextMl = Math.max(0, Math.min(12000, loggedWaterMl + deltaMl));
    setLoggedWaterMl(nextMl);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(getWaterStorageKey(userId, todayKey), String(nextMl));
      } catch {
        // Ignore storage write quota errors
      }
      window.dispatchEvent(
        new CustomEvent(HYDRATION_SYNC_EVENT, {
          detail: { userId: userId || 'local', dateKey: todayKey, ml: nextMl },
        })
      );
    }
  };

  const topChallenges = useMemo(
    () =>
      computeVerifiedChallenges({
        attendanceLogs: logs,
        liftLogs,
        nutritionLogs,
      }).slice(0, 3),
    [logs, liftLogs, nutritionLogs]
  );

  const activeProgramsCount = trainingPrograms.filter((p) => p.status !== 'archived').length;
  const firstName = profile.displayName.split(' ')[0] || 'Atleta';

  const tierBadgeLabel =
    effectiveTier === 'elite' ? 'ELITE' : effectiveTier === 'pro' ? 'PRO' : 'PROMEDIO';

  const intelligenceSummary = loggedToday
    ? todayNutrition.mealsCount > 0
      ? `Sesión completada hoy. Llevas ${todayNutrition.calories} kcal y ${todayNutrition.proteinG} g de proteína registrados.`
      : 'Entrenamiento de hoy registrado. Enfócate en recuperación, proteína e hidratación.'
    : todaysRoutines.length > 0
    ? `Hoy toca ${todaysRoutines[0].title}${
        todayNutrition.proteinG > 0
          ? ` · ${todayNutrition.proteinG} g de proteína registrados hoy.`
          : '. Activa tu sesión cuando estés listo.'
      }`
    : 'Día libre o de recuperación activa según tu programación semanal.';

  return (
    <div className="space-y-5 min-w-0" data-testid="home-dashboard-stagger-root">
      {/* 1. Cabecera limpia + Racha desplegable + Tarjeta destacada Alba Intelligence Hub */}
      <motion.div
        {...sectionMotionProps}
        data-testid="home-stagger-block-hero"
        className="space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <ScreenHeader
              testId="home-screen-header"
              eyebrow={
                <>
                  <span className={ALBA_CLASSES.textAccent}>{tAlba(language, 'mode.fitness')}</span>
                  <span aria-hidden="true">·</span>
                  <span>{GOAL_LABELS[profile.goal]}</span>
                </>
              }
              title={tAlba(language, 'home.hello', { name: firstName })}
              subtitle={
                loggedToday
                  ? 'Sesión de hoy completada · Mantén tu recuperación y constancia.'
                  : todaysRoutines.length > 0
                  ? `Hoy toca: ${todaysRoutines.map((r) => r.title).join(' · ')}`
                  : 'Listo para avanzar hacia tu meta semanal.'
              }
            />
          </div>

          <div className="shrink-0 sm:pt-1" data-testid="home-stagger-block-attendance">
            <StreakRevealButton
              streak={streak}
              bestStreak={attendanceMetrics.bestStreak}
              visitsThisMonth={attendanceMetrics.visitsThisMonth}
              totalMinutes={attendanceMetrics.totalMinutes}
              loggedToday={loggedToday}
            />
          </div>
        </div>

        <OfflineBanner
          isOnline={isOnline}
          testId="home-offline-banner"
          message="Estás sin conexión. Puedes consultar tu resumen y rutinas; registrar asistencia o sincronizar cambios requiere internet."
        />

        {/* Alba Intelligence Hub Spotlight Card (dark orange-glow hero from prototype) */}
        <motion.section
          {...itemMotionProps}
          aria-label="Alba Intelligence Hub"
          data-testid="home-intelligence-spotlight"
          className="relative overflow-hidden rounded-[var(--alba-radius-lg)] p-5 sm:p-6 alba-intelligence-hero text-white"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-10 -top-10 w-36 h-36 rounded-full bg-[var(--alba-accent)]/25 blur-3xl"
          />
          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5 min-w-0 flex-1">
              <div className="w-11 h-11 rounded-2xl bg-[var(--alba-accent)]/20 border border-[var(--alba-accent)]/40 flex items-center justify-center shrink-0">
                <Bot className={`w-5 h-5 ${ALBA_CLASSES.textAccent}`} aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`text-xs font-bold uppercase tracking-wider ${ALBA_CLASSES.textAccent}`}>
                    Alba Intelligence Hub
                  </span>
                  <span className="text-xs font-semibold px-2 py-0.5 rounded-lg bg-[var(--alba-status-ok-bg)] text-[var(--alba-status-ok)] border border-[var(--alba-status-ok)]/30">
                    {loggedToday ? 'Completado' : 'Óptimo'}
                  </span>
                </div>
                <p className="text-sm text-white/85 leading-relaxed max-w-2xl">
                  {intelligenceSummary}
                </p>
                <button
                  type="button"
                  data-testid="home-ask-ai-coach-btn"
                  onClick={onOpenAiCoach ?? onGoToTraining}
                  className={`inline-flex items-center gap-1.5 pt-0.5 text-xs font-semibold ${ALBA_CLASSES.textAccent} hover:opacity-85 transition-opacity duration-150 min-h-[44px]`}
                >
                  <span>Preguntar al Coach IA</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5 shrink-0">
              {!loggedToday ? (
                <>
                  <Button
                    variant="primary"
                    size="md"
                    disabled={quickCheckInBusy || !isOnline}
                    onClick={() => void onQuickCheckIn()}
                    leftIcon={<CalendarCheck2 className="w-4 h-4" />}
                    className="w-full sm:w-auto"
                  >
                    {quickCheckInBusy
                      ? tAlba(language, 'nav.saving')
                      : tAlba(language, 'home.registerAttendance')}
                  </Button>
                  <Button
                    variant="secondary"
                    size="md"
                    onClick={onGoToTraining}
                    leftIcon={<Play className={`w-4 h-4 fill-current ${ALBA_CLASSES.textAccent}`} />}
                    className="w-full sm:w-auto bg-white/10 text-white border-white/15 hover:bg-white/15 hover:border-[var(--alba-accent)]/60"
                  >
                    Entrenar
                  </Button>
                </>
              ) : (
                <Button
                  variant="primary"
                  size="md"
                  onClick={onGoToTraining}
                  leftIcon={<Play className="w-4 h-4 fill-current" />}
                  className="w-full sm:w-auto"
                >
                  Ir a Entrenamiento
                </Button>
              )}

              {onGoToPrograms && activeProgramsCount > 0 && (
                <Button
                  variant="secondary"
                  size="md"
                  onClick={onGoToPrograms}
                  leftIcon={<FolderKanban className={`w-4 h-4 ${ALBA_CLASSES.textAccent}`} />}
                  className="w-full sm:w-auto bg-white/10 text-white border-white/15 hover:bg-white/15"
                >
                  Mis programas ({activeProgramsCount})
                </Button>
              )}
            </div>
          </div>
        </motion.section>
      </motion.div>

      {/* 2. Meta Semanal (Ring naranja degradado estilo prototipo) + 2x2 Accesos Rápidos */}
      <motion.div
        {...sectionMotionProps}
        data-testid="home-stagger-block-indicators"
        className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch"
      >
        {/* Meta semanal card */}
        <motion.div {...itemMotionProps} className="lg:col-span-5 flex">
          <Card
            as="section"
            padding="md"
            className="w-full flex flex-col justify-between gap-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className={`font-display text-base font-bold ${ALBA_CLASSES.textPrimary}`}>
                Meta semanal
              </h2>
              <span className={`font-mono-num text-xs font-semibold ${ALBA_CLASSES.textAccent}`}>
                {weekSummary.compliancePct}% del plan
              </span>
            </div>

            <div className="flex items-center gap-4 sm:gap-5">
              <ProgressRing
                value={weekSummary.goalPct}
                size={116}
                strokeWidth={10}
                tone="accent"
                sublabel={
                  weekSummary.target !== null
                    ? `${weekSummary.doneThisWeek} / ${weekSummary.target} días`
                    : `${weekSummary.doneThisWeek} ${weekSummary.doneThisWeek === 1 ? 'día' : 'días'}`
                }
                ariaLabel={
                  weekSummary.target !== null
                    ? `Meta semanal ${weekSummary.goalPct}%`
                    : 'Sin meta semanal configurada'
                }
              />

              <div className="min-w-0 flex-1 space-y-2.5">
                <p className={`text-sm font-semibold ${ALBA_CLASSES.textPrimary} leading-snug`}>
                  {weekSummary.remaining === null
                    ? 'Aún no defines una meta semanal. Configúrala en tu perfil para medir cumplimiento.'
                    : weekSummary.remaining === 0
                    ? '¡Meta semanal cumplida!'
                    : weekSummary.remaining === 1
                    ? 'Solo 1 sesión más para cumplir tu meta semanal.'
                    : `Te faltan ${weekSummary.remaining} sesiones para completar tu objetivo.`}
                </p>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-1 rounded-lg bg-[var(--alba-surface-subtle)] border border-[var(--alba-hairline)] font-mono-num text-xs font-semibold text-[var(--alba-ink)]">
                    {attendanceMetrics.visitsThisMonth} sesiones/mes
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-[var(--alba-surface-subtle)] border border-[var(--alba-hairline)] font-mono-num text-xs font-semibold text-[var(--alba-ink)]">
                    Activo:{' '}
                    {formatCompactDuration(
                      weekSummary.weekMinutes > 0
                        ? weekSummary.weekMinutes
                        : attendanceMetrics.totalMinutes
                    )}
                  </span>
                </div>
              </div>
            </div>
          </Card>
        </motion.div>

        {/* 2x2 Quick Access Grid (matching prototype) */}
        <motion.section
          {...itemMotionProps}
          aria-label="Accesos directos"
          data-testid="home-quick-grid"
          className="lg:col-span-7 grid grid-cols-2 gap-3 sm:gap-4"
        >
          {/* Rutina de Hoy */}
          <button
            type="button"
            onClick={onGoToTraining}
            className="text-left min-h-[116px] p-4 rounded-[var(--alba-radius-lg)] surface-panel hover:border-[var(--alba-accent)]/60 transition-all duration-200 active:scale-[0.985] group flex flex-col justify-between gap-2.5"
          >
            <div className="w-10 h-10 rounded-xl bg-[var(--alba-accent-soft)] text-[var(--alba-accent)] flex items-center justify-center group-hover:bg-[var(--alba-accent)] group-hover:text-white transition-colors duration-150 shrink-0">
              <Dumbbell className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className={`text-sm font-bold ${ALBA_CLASSES.textPrimary} truncate`}>
                Rutina de Hoy
              </p>
              <p className={`text-xs ${ALBA_CLASSES.textMuted} truncate mt-0.5`}>
                {todaysRoutines.length > 0
                  ? todaysRoutines[0].title
                  : routines.length > 0
                  ? 'Descanso activo'
                  : 'Crear mi rutina'}
              </p>
            </div>
          </button>

          {/* Escáner IA */}
          <button
            type="button"
            onClick={onOpenNutritionScanner}
            className="text-left min-h-[116px] p-4 rounded-[var(--alba-radius-lg)] surface-panel hover:border-emerald-500/60 transition-all active:scale-[0.985] group flex flex-col justify-between gap-2.5"
          >
            <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center group-hover:bg-emerald-500 group-hover:text-white transition-colors shrink-0">
              <ScanLine className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className={`text-sm font-bold ${ALBA_CLASSES.textPrimary} truncate`}>
                Escáner IA
              </p>
              <p className={`text-xs ${ALBA_CLASSES.textMuted} truncate mt-0.5 font-mono-num`}>
                {todayNutrition.mealsCount > 0
                  ? `${todayNutrition.calories} kcal · ${todayNutrition.proteinG}g P`
                  : 'Foto a macros'}
              </p>
            </div>
          </button>

          {/* Control de Peso */}
          <button
            type="button"
            data-testid="home-weight-tile"
            onClick={() =>
              onGoToProgressSection ? onGoToProgressSection('cuerpo') : onGoToProgress()
            }
            className="text-left min-h-[116px] p-4 rounded-[var(--alba-radius-lg)] surface-panel hover:border-sky-500/60 transition-all active:scale-[0.985] group flex flex-col justify-between gap-2.5"
          >
            <div className="w-10 h-10 rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center group-hover:bg-sky-500 group-hover:text-white transition-colors shrink-0">
              <TrendingUp className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className={`text-sm font-bold ${ALBA_CLASSES.textPrimary} truncate`}>
                Control de Peso
              </p>
              <p className={`text-xs ${ALBA_CLASSES.textMuted} truncate mt-0.5 font-mono-num`}>
                {latestWeightKg
                  ? formatWeightUnit(latestWeightKg, weightUnit)
                  : `${logs.length} sesiones`}
              </p>
            </div>
          </button>

          {/* Pase Miembro / Membresía */}
          <button
            type="button"
            data-testid="home-member-pass-tile"
            onClick={() => onOpenMembership(effectiveTier === 'elite' ? 'qr' : 'pro')}
            className="text-left min-h-[116px] p-4 rounded-[var(--alba-radius-lg)] bg-[var(--alba-surface-elevated)] border border-[var(--alba-status-warn)]/35 hover:border-[var(--alba-status-warn)]/70 transition-all duration-200 active:scale-[0.985] text-white flex flex-col justify-between gap-2.5 shadow-sm"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="w-10 h-10 rounded-xl bg-[var(--alba-status-warn-bg)] text-[var(--alba-status-warn)] flex items-center justify-center shrink-0">
                <CreditCard className="w-5 h-5" />
              </div>
              <span className="text-xs font-bold px-2 py-0.5 rounded-lg bg-[var(--alba-status-warn-bg)] text-[var(--alba-status-warn)] border border-[var(--alba-status-warn)]/30">
                {tierBadgeLabel}
              </span>
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-white truncate">Pase Miembro</p>
              <p className="text-xs text-white/70 truncate mt-0.5">
                {effectiveTier === 'elite'
                  ? 'Acceso QR Club'
                  : effectiveTier === 'pro'
                  ? 'Plan Pro activo'
                  : `Pro $${proPriceUsd.toFixed(2)}/mes`}
              </p>
            </div>
          </button>
        </motion.section>
      </motion.div>

      {/* 3. Asistencia Semanal (L–D barras verticales degradadas) + Hidratación en vivo */}
      <motion.div
        {...sectionMotionProps}
        className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch"
      >
        {/* Weekly Attendance Bar Chart (Lunes – Domingo) */}
        <motion.div {...itemMotionProps} className="lg:col-span-7 flex">
          <Card
            as="section"
            padding="md"
            aria-label="Asistencia semanal"
            className="w-full flex flex-col justify-between gap-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className={`font-display text-base font-bold ${ALBA_CLASSES.textPrimary}`}>
                Asistencia Semanal
              </h2>
              <span className={`text-xs font-semibold ${ALBA_CLASSES.textAccent}`}>Lunes – Domingo</span>
            </div>

            <div className="grid grid-cols-7 gap-2 sm:gap-3 items-end h-28 pt-2">
              {weekDaysStrip.map((day) => (
                <div
                  key={day.dateKey}
                  title={`${day.label} ${day.dayNumber}${day.done ? ' · Completado' : ''}`}
                  className="flex flex-col items-center gap-2 h-full justify-end min-w-0"
                >
                  <div className="w-full max-w-[38px] flex-1 flex items-end">
                    <div
                      className={`w-full rounded-t-lg transition-all duration-200 ${
                        day.done
                          ? 'bg-[var(--alba-accent)] shadow-xs'
                          : day.isToday
                          ? 'bg-[var(--alba-accent-soft)] border border-dashed border-[var(--alba-accent)]'
                          : 'bg-[var(--alba-surface-subtle)] border border-[var(--alba-hairline)]'
                      }`}
                      style={{ height: `${day.barPct}%` }}
                    />
                  </div>
                  <span
                    className={`text-xs font-semibold leading-none ${
                      day.isToday
                        ? `${ALBA_CLASSES.textAccent} font-bold`
                        : day.done
                        ? ALBA_CLASSES.textPrimary
                        : ALBA_CLASSES.textMuted
                    }`}
                  >
                    {day.label}
                  </span>
                </div>
              ))}
            </div>
          </Card>
        </motion.div>

        {/* Live Hydration Card (+250 ml sync) */}
        <motion.div {...itemMotionProps} className="lg:col-span-5 flex">
          <Card
            as="section"
            padding="md"
            aria-label={tAlba(language, 'home.dailyHydration')}
            className="w-full flex flex-col justify-between gap-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-8 h-8 rounded-xl bg-sky-500/15 text-sky-500 flex items-center justify-center shrink-0">
                  <Droplets className="w-4 h-4" />
                </span>
                <h2 className={`font-display text-base font-bold truncate ${ALBA_CLASSES.textPrimary}`}>
                  {tAlba(language, 'home.dailyHydration')}
                </h2>
              </div>
              <span className="font-mono-num text-sm font-extrabold text-sky-600 dark:text-sky-400">
                {hydrationPct}%
              </span>
            </div>

            <div className="space-y-2">
              <p className={`font-mono-num text-sm font-semibold ${ALBA_CLASSES.textPrimary}`}>
                {loggedWaterMl.toLocaleString()} / {hydrationTargetMl.toLocaleString()} ml
              </p>
              <div className="h-2.5 w-full rounded-full bg-[var(--alba-surface-subtle)] overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-sky-500 to-cyan-400 transition-all duration-200"
                  style={{ width: `${hydrationPct}%` }}
                />
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="md"
                disabled={loggedWaterMl <= 0}
                onClick={() => handleQuickAddWater(-250)}
                aria-label="Restar 250 ml de agua"
                leftIcon={<Minus className="w-4 h-4 text-[var(--alba-ink-muted)]" />}
                className="text-xs font-mono-num shrink-0 px-3"
              >
                -250
              </Button>
              <Button
                variant="secondary"
                size="md"
                fullWidth
                onClick={() => handleQuickAddWater(250)}
                aria-label="Sumar 250 ml de agua"
                leftIcon={<Plus className="w-4 h-4 text-sky-500" />}
                className="text-xs font-mono-num"
              >
                {tAlba(language, 'home.addWater250')}
              </Button>
            </div>
          </Card>
        </motion.div>
      </motion.div>

      {/* 4. Semanas recientes (gráfica de barras naranja + línea punteada de meta + detalle 4 semanas) */}
      <motion.div {...sectionMotionProps} data-testid="home-stagger-block-weeks">
        <Card as="section" padding="none" aria-label="Semanas recientes">
          <div className="px-5 sm:px-6 pt-5 sm:pt-6 pb-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <CalendarDays className="w-4 h-4 text-[var(--alba-accent)] shrink-0" />
              <h2 className={`font-display text-lg font-bold ${ALBA_CLASSES.textPrimary}`}>
                Semanas recientes
              </h2>
            </div>
            <div className="flex items-center gap-3">
              <span className={`font-mono-num text-xs font-semibold ${ALBA_CLASSES.textMuted}`}>
                {weekSummary.target !== null ? `Meta: ${weekSummary.target} d/sem` : 'Sin meta semanal'}
              </span>
              <Button
                variant="ghost"
                size="md"
                onClick={onGoToProgress}
                rightIcon={<ArrowRight className="w-4 h-4" />}
                className="px-3 text-xs text-[var(--alba-accent)]"
              >
                Ver historial
              </Button>
            </div>
          </div>

          {/* Orange Bar Chart with Dashed Target Reference Line */}
          <div className="px-5 sm:px-6 pb-5">
            <div className="relative pt-4 pb-2 pl-7">
              {weekSummary.target !== null && (
                <div
                  aria-hidden="true"
                  className="absolute left-7 right-0 border-t border-dashed border-[var(--alba-ink-muted)]/45 pointer-events-none"
                  style={{
                    bottom: `${28 + Math.min(100, (weekSummary.target / chartMaxDays) * 100) * 1.04}px`,
                  }}
                />
              )}
              <div
                aria-hidden="true"
                className={`absolute left-0 top-4 bottom-7 flex flex-col justify-between text-xs font-mono-num ${ALBA_CLASSES.textMuted}`}
              >
                <span>{chartMaxDays}</span>
                <span>{weekSummary.target !== null ? weekSummary.target : ''}</span>
                <span>0</span>
              </div>

              <div className="grid grid-cols-4 gap-3 sm:gap-5 items-end h-[112px]">
                {recentWeeksChrono.map((week) => {
                  const heightPct = Math.max(
                    week.completedDays > 0 ? 14 : 6,
                    Math.min(100, Math.round((week.completedDays / chartMaxDays) * 100))
                  );
                  return (
                    <div
                      key={`bar-${week.id}`}
                      className="flex flex-col items-center justify-end h-full gap-1.5 min-w-0"
                    >
                      <span
                        className={`font-mono-num text-xs font-bold leading-none ${
                          week.isCurrent ? ALBA_CLASSES.textAccent : ALBA_CLASSES.textMuted
                        }`}
                      >
                        {week.completedDays}
                      </span>
                      <div className="w-full max-w-[44px] flex-1 flex items-end">
                        <div
                          className={`w-full rounded-t-lg transition-all duration-200 ${
                            week.completedDays === 0
                              ? 'bg-[var(--alba-surface-subtle)]'
                              : week.goalMet
                              ? 'bg-[var(--alba-accent)]'
                              : 'bg-[var(--alba-accent)]/75'
                          }`}
                          style={{ height: `${heightPct}%` }}
                          title={
                            week.target !== null
                              ? `${week.label}: ${week.completedDays}/${week.target} días`
                              : `${week.label}: ${week.completedDays} días (sin meta)`
                          }
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="mt-2 grid grid-cols-4 gap-3 sm:gap-5">
                {recentWeeksChrono.map((week) => (
                  <span
                    key={`axis-${week.id}`}
                    className={`text-center text-xs font-medium truncate ${
                      week.isCurrent ? `${ALBA_CLASSES.textAccent} font-semibold` : ALBA_CLASSES.textMuted
                    }`}
                  >
                    {week.shortAxis}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className={`border-t border-[var(--alba-hairline)] ${ALBA_CLASSES.hairlineDivider}`}>
            {recentWeeks.map((week) => (
              <div
                key={week.id}
                className="px-5 sm:px-6 py-3.5 flex items-center justify-between gap-3 min-w-0"
              >
                <div className="min-w-0">
                  <p className={`text-sm font-semibold ${ALBA_CLASSES.textPrimary} truncate`}>
                    {week.label}
                  </p>
                  <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>{week.rangeLabel}</p>
                </div>
                <div className="text-right shrink-0">
                  <span
                    className={`font-mono-num text-sm font-extrabold ${
                      week.goalMet
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : week.isCurrent && week.completedDays > 0
                        ? 'text-[var(--alba-accent)]'
                        : ALBA_CLASSES.textPrimary
                    }`}
                  >
                    {week.target !== null
                      ? `${week.completedDays}/${week.target} días`
                      : `${week.completedDays} ${week.completedDays === 1 ? 'día' : 'días'}`}
                  </span>
                  <span
                    className={`ml-2 font-mono-num text-xs font-semibold ${ALBA_CLASSES.textMuted}`}
                  >
                    {week.pct !== null ? `${week.pct}%` : 'Sin meta'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </motion.div>

      {/* Franja sutil de membresía (solo Promedio) */}
      {effectiveTier === 'promedio' && (
        <motion.div {...sectionMotionProps} data-testid="home-stagger-block-membership">
          <Card
            padding="md"
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <p className={`text-sm ${ALBA_CLASSES.textMuted} leading-relaxed`}>
              <span className={`font-semibold ${ALBA_CLASSES.textPrimary}`}>Cuenta Promedio</span>
              <span className="mx-1.5" aria-hidden="true">
                ·
              </span>
              Desbloquea Alba Pro (${proPriceUsd.toFixed(2)}/mes) o activa tu QR Elite presencial
              (${SCHEMA_BOUNDS.DEFAULT_ELITE_PRICE_USD}/mes).
            </p>
            <Button
              variant="dark"
              size="md"
              onClick={() => onOpenMembership('pro')}
              leftIcon={<QrCode className="w-4 h-4" />}
              className="w-full sm:w-auto shrink-0"
            >
              Ver membresías
            </Button>
          </Card>
        </motion.div>
      )}

      {/* 5. Espacio secundario: Alba Intelligence completo + Retos + Accesos rápidos */}
      <motion.div
        {...sectionMotionProps}
        data-testid="home-stagger-block-secondary"
        className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
      >
        <motion.div {...itemMotionProps} className="lg:col-span-7 min-w-0">
          <AlbaIntelligenceCard
            profile={profile}
            logs={logs}
            routines={routines}
            trainingPrograms={trainingPrograms}
            liftLogs={liftLogs}
            weights={weights}
            nutritionLogs={nutritionLogs}
            coachMemory={coachMemory}
            onOpenAiCoach={onOpenAiCoach}
            onGoToTraining={onGoToTraining}
            onGoToProgress={onGoToProgress}
            onOpenNutritionScanner={onOpenNutritionScanner}
          />
        </motion.div>

        <motion.div {...itemMotionProps} className="lg:col-span-5 space-y-6 min-w-0">
          {/* Retos activos */}
          <Card padding="md" className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Award className={`w-4 h-4 ${ALBA_CLASSES.textAccent} shrink-0`} />
                <h2
                  className={`font-display text-base font-bold truncate ${ALBA_CLASSES.textPrimary}`}
                >
                  {tAlba(language, 'home.activeChallenges')}
                </h2>
              </div>
              <Button
                variant="ghost"
                size="md"
                onClick={() =>
                  onGoToProgressSection ? onGoToProgressSection('logros') : onGoToProgress()
                }
                rightIcon={<ArrowRight className="w-4 h-4" />}
                className={`px-3 text-xs ${ALBA_CLASSES.textAccent} shrink-0`}
              >
                {tAlba(language, 'home.viewAll')}
              </Button>
            </div>

            <div className={ALBA_CLASSES.hairlineDivider}>
              {topChallenges.map((c) => {
                const pct = Math.min(
                  100,
                  Math.round((c.currentValue / Math.max(1, c.targetValue)) * 100)
                );
                return (
                  <div key={c.id} className="py-3.5 first:pt-0 last:pb-0 space-y-2">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className={`text-sm font-semibold truncate ${ALBA_CLASSES.textPrimary}`}>
                        {c.title}
                      </p>
                      <span
                        className={`text-xs font-mono-num font-semibold shrink-0 ${ALBA_CLASSES.textMuted}`}
                      >
                        {c.currentValue}/{c.targetValue} {c.unit}
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-[var(--alba-surface-subtle)] overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-200 ${
                          c.completed ? 'bg-[var(--alba-status-ok)]' : 'bg-[var(--alba-accent)]'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>

          {/* Accesos rápidos con ListItem reutilizable */}
          <Card padding="none">
            <div className="px-5 sm:px-6 pt-5 pb-3">
              <h2 className={`font-display text-base font-bold ${ALBA_CLASSES.textPrimary}`}>
                {tAlba(language, 'home.quickAccess')}
              </h2>
            </div>

            <div className={ALBA_CLASSES.hairlineDivider}>
              <ListItem
                onClick={onGoToTraining}
                leading={<Dumbbell className={`w-4 h-4 ${ALBA_CLASSES.textAccent}`} />}
                title="Entrenamiento, Rutinas y Alba Form"
                subtitle="Ejercicios técnicos, biomecánica y deportes"
                showChevron
              />
              <ListItem
                onClick={onOpenNutritionScanner}
                leading={<Utensils className="w-4 h-4 text-emerald-500" />}
                title="Nutrición y Alba Food Scanner"
                subtitle="Escáner de platos, código de barras y macros"
                showChevron
              />
              <ListItem
                onClick={onGoToProgress}
                leading={<CalendarCheck2 className="w-4 h-4 text-sky-500" />}
                title="Calendario, Marcas y Composición"
                subtitle="Analítica real multi-dominio y rangos de fuerza"
                showChevron
              />
              <ListItem
                onClick={onGoToCommunity}
                leading={<Users className="w-4 h-4 text-[var(--alba-ink-muted)]" />}
                title="Alba Social y Ciencia"
                subtitle="Feed de atletas, videos y evidencia científica"
                showChevron
              />
            </div>
          </Card>
        </motion.div>
      </motion.div>
    </div>
  );
};
