import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CalendarCheck2,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  AttendanceLog,
  PostWorkoutFeeling,
  SCHEMA_BOUNDS,
  UserProfile,
  WeightLog,
  WorkoutRoutine,
} from '../types';
import {
  calculateCurrentStreak,
  calculateDaysSinceLastVisit,
  calculateLongestStreak,
  FEELING_LABELS,
  formatReadableDateEs,
  getCurrentWeekDates,
  getMonthCalendarCells,
  getTodayKey,
  MONTH_NAMES_ES,
  type StreakCalculationOptions,
  toDateKey,
  WEEKDAYS_SHORT_ES,
} from '../utils/fitnessUtils';
import { buildAttendanceSharePayload, SharePayload } from '../utils/shareUtils';
import { MotivationHubCard } from './MotivationHubCard';
import { ShareActionMenu } from './ShareActionMenu';
import { Card } from './ui';
import athleticBannerClub from '../assets/images/athletic_banner_club_1795470156237.jpg';

const FEELING_OPTIONS: { id: PostWorkoutFeeling; label: string }[] = [
  { id: 'ligero', label: 'Ligero' },
  { id: 'optimo', label: 'Óptimo' },
  { id: 'exigente', label: 'Exigente' },
  { id: 'fatigado', label: 'Fatigado' },
];

interface AttendanceCalendarViewProps {
  profile: UserProfile;
  logs: AttendanceLog[];
  weights: WeightLog[];
  routines: WorkoutRoutine[];
  onSaveAttendance: (
    dateKey: string,
    payload: {
      routineId?: string;
      routineName: string;
      durationMinutes: number;
      notes?: string;
      feeling?: PostWorkoutFeeling | '';
    }
  ) => Promise<void>;
  onDeleteAttendance: (dateKey: string) => Promise<void>;
  onGoToRoutines: () => void;
  onGoToNotifications: () => void;
  streakOptions?: StreakCalculationOptions;
  onShareToCommunity?: (prefillText: string) => void;
  onShareToChat?: (prefillText: string) => void;
}

export const AttendanceCalendarView: React.FC<AttendanceCalendarViewProps> = ({
  profile,
  logs,
  weights,
  routines,
  onSaveAttendance,
  onDeleteAttendance,
  onGoToRoutines,
  onGoToNotifications,
  streakOptions,
  onShareToCommunity,
  onShareToChat,
}) => {
  const today = new Date();
  const todayKey = getTodayKey();
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);
  const [celebrationMsg, setCelebrationMsg] = useState('');
  const [celebrationSharePayload, setCelebrationSharePayload] = useState<SharePayload | null>(null);

  // Modal form state
  const [routineId, setRoutineId] = useState('');
  const [routineName, setRoutineName] = useState('');
  const [durationInput, setDurationInput] = useState('45');
  const [notes, setNotes] = useState('');
  const [feeling, setFeeling] = useState<PostWorkoutFeeling | ''>('');
  const [saving, setSaving] = useState(false);
  const [repeatingLast, setRepeatingLast] = useState(false);
  const [repeatError, setRepeatError] = useState('');
  const [modalError, setModalError] = useState('');
  const celebrationTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (celebrationTimeoutRef.current !== null) {
        window.clearTimeout(celebrationTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!selectedDateKey) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) {
        setModalError('');
        setSelectedDateKey(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedDateKey, saving]);

  const showCelebration = (msg: string, sharePayload?: SharePayload) => {
    if (celebrationTimeoutRef.current !== null) {
      window.clearTimeout(celebrationTimeoutRef.current);
    }
    setCelebrationMsg(msg);
    setCelebrationSharePayload(sharePayload || null);
    celebrationTimeoutRef.current = window.setTimeout(() => {
      setCelebrationMsg('');
      setCelebrationSharePayload(null);
      celebrationTimeoutRef.current = null;
    }, 9000);
  };

  const logsByDate = useMemo(() => {
    const map = new Map<string, AttendanceLog>();
    logs.forEach((log) => map.set(log.dateKey, log));
    return map;
  }, [logs]);

  const latestLog = useMemo(() => {
    if (logs.length === 0) return null;
    return logs.reduce((latest, item) =>
      item.dateKey.localeCompare(latest.dateKey) > 0 ? item : latest
    );
  }, [logs]);

  const currentStreak = useMemo(
    () => calculateCurrentStreak(logs, streakOptions),
    [logs, streakOptions]
  );
  const longestStreak = useMemo(
    () => calculateLongestStreak(logs, streakOptions),
    [logs, streakOptions]
  );
  const daysSinceLastVisit = useMemo(
    () => calculateDaysSinceLastVisit(logs, profile.lastAttendanceDate),
    [logs, profile.lastAttendanceDate]
  );

  const weekDates = useMemo(() => getCurrentWeekDates(), []);
  const weekLogs = useMemo(
    () =>
      weekDates
        .map((d) => logsByDate.get(toDateKey(d)))
        .filter((l): l is AttendanceLog => Boolean(l)),
    [weekDates, logsByDate]
  );
  const weekAttendedCount = weekLogs.length;
  const weekTotalMinutes = useMemo(
    () => weekLogs.reduce((acc, l) => acc + (Number(l.durationMinutes) || 0), 0),
    [weekLogs]
  );

  const monthPrefix = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}`;
  const monthLogs = useMemo(
    () => logs.filter((l) => l.dateKey.startsWith(monthPrefix)),
    [logs, monthPrefix]
  );
  const monthAttendedCount = monthLogs.length;
  const monthTotalMinutes = useMemo(
    () => monthLogs.reduce((acc, l) => acc + (Number(l.durationMinutes) || 0), 0),
    [monthLogs]
  );

  const calendarCells = useMemo(
    () => getMonthCalendarCells(viewYear, viewMonth),
    [viewYear, viewMonth]
  );

  const attendedToday = logsByDate.has(todayKey);
  const isInactiveAlert =
    daysSinceLastVisit !== null && daysSinceLastVisit >= profile.inactivityThresholdDays;

  const weeklyProgressPct = Math.min(
    100,
    Math.round((weekAttendedCount / Math.max(1, profile.weeklyTargetDays)) * 100)
  );
  const ringRadius = 34;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference - (weeklyProgressPct / 100) * ringCircumference;

  const openDateModal = (dateKey: string) => {
    setModalError('');
    const existing = logsByDate.get(dateKey);
    if (existing) {
      setRoutineId(existing.routineId || '');
      setRoutineName(existing.routineName);
      setDurationInput(String(existing.durationMinutes));
      setNotes(existing.notes || '');
      setFeeling(existing.feeling || '');
    } else {
      const defaultRoutine = routines[0];
      setRoutineId(defaultRoutine?.id || '');
      setRoutineName(defaultRoutine?.title || 'Sesión de gimnasio');
      setDurationInput(String(defaultRoutine?.estimatedMinutes || 50));
      setNotes('');
      setFeeling('');
    }
    setSelectedDateKey(dateKey);
  };

  const handleRoutineSelect = (selectedId: string) => {
    setRoutineId(selectedId);
    if (selectedId === '') {
      setRoutineName('Entrenamiento libre');
      return;
    }
    const found = routines.find((r) => r.id === selectedId);
    if (found) {
      setRoutineName(found.title);
      setDurationInput(String(found.estimatedMinutes));
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDateKey) return;
    setModalError('');
    const parsedDuration = Number(durationInput);
    if (
      !Number.isFinite(parsedDuration) ||
      parsedDuration < SCHEMA_BOUNDS.MIN_DURATION_MIN ||
      parsedDuration > SCHEMA_BOUNDS.MAX_DURATION_MIN
    ) {
      setModalError(
        `Ingresa una duración válida entre ${SCHEMA_BOUNDS.MIN_DURATION_MIN} y ${SCHEMA_BOUNDS.MAX_DURATION_MIN} minutos.`
      );
      return;
    }
    const clampedDuration = Math.round(parsedDuration);
    const finalName = routineName || 'Sesión de gimnasio';
    const isNewEntry = !logsByDate.has(selectedDateKey);
    setSaving(true);
    try {
      await onSaveAttendance(selectedDateKey, {
        routineId,
        routineName: finalName,
        durationMinutes: clampedDuration,
        notes,
        feeling,
      });
      setSelectedDateKey(null);
      if (isNewEntry) {
        const earnedXp = 100 + clampedDuration;
        showCelebration(
          `¡Gran entrenamiento! Sumaste +${earnedXp} XP a tu progreso en Alba Fitness.`,
          buildAttendanceSharePayload(
            {
              routineName: finalName,
              durationMinutes: clampedDuration,
              dateKey: selectedDateKey,
              feeling,
            },
            Math.max(1, currentStreak)
          )
        );
      }
    } catch (err) {
      setModalError(
        err instanceof Error
          ? err.message
          : 'No pudimos guardar tu asistencia. Verifica tu conexión.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleRepeatLastSessionToday = async () => {
    if (!latestLog || attendedToday || repeatingLast) return;
    setRepeatError('');
    setRepeatingLast(true);
    const clampedDuration = Math.min(
      SCHEMA_BOUNDS.MAX_DURATION_MIN,
      Math.max(SCHEMA_BOUNDS.MIN_DURATION_MIN, Math.round(latestLog.durationMinutes || 45))
    );
    const finalName = latestLog.routineName || 'Sesión de gimnasio';
    try {
      await onSaveAttendance(todayKey, {
        routineId: latestLog.routineId || '',
        routineName: finalName,
        durationMinutes: clampedDuration,
        notes: latestLog.notes || '',
        feeling: latestLog.feeling || '',
      });
      const earnedXp = 100 + clampedDuration;
      showCelebration(
        `¡Sesión repetida (${finalName})! Sumaste +${earnedXp} XP hoy.`,
        buildAttendanceSharePayload(
          {
            routineName: finalName,
            durationMinutes: clampedDuration,
            dateKey: todayKey,
            feeling: latestLog.feeling || '',
          },
          Math.max(1, currentStreak)
        )
      );
    } catch (err) {
      setRepeatError(
        err instanceof Error
          ? err.message
          : 'No pudimos repetir la última sesión. Verifica tu conexión.'
      );
    } finally {
      setRepeatingLast(false);
    }
  };

  const handleDelete = async () => {
    if (!selectedDateKey) return;
    setModalError('');
    setSaving(true);
    try {
      await onDeleteAttendance(selectedDateKey);
      setSelectedDateKey(null);
    } catch {
      setModalError('No se pudo eliminar la asistencia. Intenta nuevamente.');
    } finally {
      setSaving(false);
    }
  };

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  return (
    <div className="space-y-6">
      {/* Instant Workout Celebration Banner */}
      {celebrationMsg && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-500/30 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5 text-emerald-900 dark:text-emerald-200 min-w-0 flex-1">
            <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <p className="text-xs sm:text-sm font-semibold">{celebrationMsg}</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {celebrationSharePayload && (
              <ShareActionMenu
                payload={celebrationSharePayload}
                label="Compartir sesión"
                onShareToCommunity={onShareToCommunity}
                onShareToChat={onShareToChat}
              />
            )}
            <button
              type="button"
              onClick={() => {
                setCelebrationMsg('');
                setCelebrationSharePayload(null);
              }}
              aria-label="Cerrar mensaje"
              className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/10"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {repeatError && (
        <div
          role="alert"
          aria-live="polite"
          className="rounded-2xl bg-red-500/10 border border-red-500/30 px-4 py-3 flex items-center justify-between gap-3 text-xs font-semibold text-red-600 dark:text-red-400"
        >
          <span>{repeatError}</span>
          <button type="button" onClick={() => setRepeatError('')} className="underline shrink-0">
            Cerrar
          </button>
        </div>
      )}

      {/* Inactivity Alert */}
      {isInactiveAlert && (
        <Card padding="md" className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-sm font-bold text-[var(--alba-ink)]">
                Llevas {daysSinceLastVisit} {daysSinceLastVisit === 1 ? 'día' : 'días'} sin asistir al gimnasio
              </h2>
              <p className="mt-0.5 text-xs text-zinc-600 dark:text-zinc-400">
                Tu recordatorio está configurado a los {profile.inactivityThresholdDays} días. Retoma hoy con una rutina rápida.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => openDateModal(todayKey)}
              className="min-h-[44px] rounded-xl bg-[#F04E23] px-4 py-2 text-xs font-semibold text-white hover:bg-[#D94017] transition-colors whitespace-nowrap"
            >
              Registrar hoy
            </button>
            <button
              type="button"
              onClick={onGoToNotifications}
              className="min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] px-3.5 py-2 text-xs font-semibold text-zinc-800 dark:text-zinc-200 hover:bg-black/[0.04] dark:hover:bg-white/[0.04] transition-colors whitespace-nowrap"
            >
              Ajustar alertas
            </button>
          </div>
        </Card>
      )}

      {/* Dominant Focal Anchor: Performance Telemetry Command Strip */}
      <section className="relative overflow-hidden rounded-3xl bg-[var(--alba-surface)] text-[var(--alba-ink)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)]">
        <img
          loading="lazy"
          src={athleticBannerClub}
          alt=""
          aria-hidden="true"
          decoding="async"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-[0.06] dark:opacity-15"
        />
        <div className="relative z-10 p-5 sm:p-7 lg:p-8 bg-gradient-to-r from-[var(--alba-surface)]/95 via-[var(--alba-surface)]/90 to-[var(--alba-surface)]/80">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center">
            {/* Weekly Ring & Hero Goal Figure */}
            <div className="lg:col-span-5 flex items-center gap-5">
              <div className="relative w-[84px] h-[84px] shrink-0 flex items-center justify-center">
                <svg className="w-[84px] h-[84px] -rotate-90" viewBox="0 0 84 84">
                  <circle
                    cx="42"
                    cy="42"
                    r={ringRadius}
                    fill="none"
                    stroke="var(--alba-ring-track)"
                    strokeWidth="6.5"
                  />
                  <circle
                    cx="42"
                    cy="42"
                    r={ringRadius}
                    fill="none"
                    stroke={weekAttendedCount >= profile.weeklyTargetDays ? '#10B981' : '#F04E23'}
                    strokeWidth="6.5"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringOffset}
                    className="transition-all duration-300"
                  />
                </svg>
                <span className="absolute font-mono-num text-base font-bold text-[var(--alba-ink)]">
                  {weeklyProgressPct}%
                </span>
              </div>

              <div>
                <p className="text-xs font-medium text-[var(--alba-ink-muted)]">
                  Meta semanal · {profile.displayName}
                </p>
                <h1 className="mt-0.5 font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[var(--alba-ink)] font-mono-num">
                  {weekAttendedCount} / {profile.weeklyTargetDays} días
                </h1>
                <p className="mt-1 text-xs text-[var(--alba-ink-secondary)]">
                  {weekAttendedCount >= profile.weeklyTargetDays
                    ? 'Objetivo semanal cumplido'
                    : `Faltan ${profile.weeklyTargetDays - weekAttendedCount} ${
                        profile.weeklyTargetDays - weekAttendedCount === 1 ? 'sesión' : 'sesiones'
                      } esta semana`}
                  {' · '}
                  <span className="font-mono-num text-[var(--alba-ink)]">{weekTotalMinutes} min</span>
                </p>
              </div>
            </div>

            {/* Key Performance Telemetry (Hairline-divided, zero nested boxes) */}
            <div className="lg:col-span-4 grid grid-cols-2 gap-6 pt-4 lg:pt-0 border-t lg:border-t-0 lg:border-l border-[var(--alba-hairline)] lg:pl-8">
              <div>
                <p className="text-xs text-[var(--alba-ink-muted)] inline-flex items-center gap-1.5">
                  <Flame className="w-3.5 h-3.5 text-[#F04E23]" />
                  Racha actual
                </p>
                <p className="mt-1 font-display text-2xl sm:text-3xl font-bold font-mono-num text-[var(--alba-ink)]">
                  {currentStreak}
                  <span className="ml-1 text-xs font-sans font-medium text-[var(--alba-ink-muted)]">
                    {currentStreak === 1 ? 'día' : 'días'}
                  </span>
                </p>
                <p className="mt-0.5 text-xs font-mono-num text-[var(--alba-ink-muted)]">
                  Récord personal: {longestStreak} d
                </p>
              </div>

              <div>
                <p className="text-xs text-[var(--alba-ink-muted)] inline-flex items-center gap-1.5">
                  <CalendarCheck2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  Este mes
                </p>
                <p className="mt-1 font-display text-2xl sm:text-3xl font-bold font-mono-num text-[var(--alba-ink)]">
                  {monthAttendedCount}
                  <span className="ml-1 text-xs font-sans font-medium text-[var(--alba-ink-muted)]">
                    {monthAttendedCount === 1 ? 'visita' : 'visitas'}
                  </span>
                </p>
                <p className="mt-0.5 text-xs font-mono-num text-[var(--alba-ink-muted)] truncate">
                  {MONTH_NAMES_ES[viewMonth]} · {monthTotalMinutes} min
                </p>
              </div>
            </div>

            {/* Primary Action */}
            <div className="lg:col-span-3 flex flex-col sm:flex-row lg:flex-col items-stretch lg:items-end gap-2">
              <button
                type="button"
                onClick={() => openDateModal(todayKey)}
                className={`w-full lg:w-auto min-h-[48px] rounded-xl px-5 py-3 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 active:scale-[0.98] transition-all whitespace-nowrap ${
                  attendedToday
                    ? 'bg-emerald-500 text-zinc-950 hover:bg-emerald-400'
                    : 'bg-[#F04E23] text-white hover:bg-[#D94017]'
                }`}
              >
                {attendedToday ? (
                  <>
                    <Check className="w-4 h-4" />
                    Sesión de hoy registrada
                  </>
                ) : (
                  <>
                    <Plus className="w-4 h-4" />
                    Registrar asistencia hoy
                  </>
                )}
              </button>
              {!attendedToday && latestLog && (
                <button
                  type="button"
                  disabled={repeatingLast}
                  onClick={() => void handleRepeatLastSessionToday()}
                  title={`Repetir: ${latestLog.routineName} (${latestLog.durationMinutes} min)`}
                  className="w-full lg:w-auto min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-4 py-2 text-xs font-semibold text-[var(--alba-ink)] inline-flex items-center justify-center gap-1.5 hover:border-[#F04E23]/50 transition-colors disabled:opacity-50 whitespace-nowrap"
                >
                  <RotateCcw className={`w-3.5 h-3.5 ${repeatingLast ? 'animate-spin' : ''}`} />
                  {repeatingLast ? 'Repitiendo...' : 'Repetir última sesión'}
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Motivation, XP Rank & Weekly Missions Hub */}
      <MotivationHubCard
        profile={profile}
        logs={logs}
        weights={weights}
        onQuickCheckInToday={() => openDateModal(todayKey)}
        onGoToRoutines={onGoToRoutines}
      />

      {/* Horizontal 7-Day Week Selector */}
      <Card padding="lg">
        <div className="flex items-center justify-between gap-4 mb-4">
          <h2 className="font-display text-base sm:text-lg font-bold text-[var(--alba-ink)]">
            Semana en curso
          </h2>
          <span className="text-xs text-zinc-500 dark:text-zinc-400">
            Toca cualquier día para registrar
          </span>
        </div>

        <div className="grid grid-cols-7 gap-1.5 sm:gap-3">
          {weekDates.map((d, idx) => {
            const key = toDateKey(d);
            const hasLog = logsByDate.has(key);
            const isToday = key === todayKey;
            return (
              <button
                key={key}
                type="button"
                onClick={() => openDateModal(key)}
                className={`min-h-[68px] rounded-2xl flex flex-col items-center justify-center gap-1 transition-all active:scale-[0.97] border ${
                  hasLog
                    ? 'bg-emerald-600 border-emerald-600 text-white'
                    : isToday
                    ? 'bg-[#F04E23]/12 border-[#F04E23] text-[#F04E23]'
                    : 'bg-[#F4F4F2] dark:bg-[#1A1E25] border-transparent text-zinc-700 dark:text-zinc-300 hover:border-black/[0.12] dark:hover:border-white/[0.12]'
                }`}
              >
                <span className="text-xs font-medium opacity-85">
                  {WEEKDAYS_SHORT_ES[idx]}
                </span>
                <span className="font-mono-num text-sm sm:text-base font-bold">{d.getDate()}</span>
                {hasLog ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <span className="text-xs opacity-40">·</span>
                )}
              </button>
            );
          })}
        </div>
      </Card>

      {/* Main Split: Monthly Calendar + Recent Sessions Ledger */}
      <div className="perf-section grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <Card padding="lg" className="lg:col-span-7">
          <div className="flex items-center justify-between gap-4 mb-6">
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-[var(--alba-ink)]">
                {MONTH_NAMES_ES[viewMonth]} {viewYear}
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Historial mensual · Toca una fecha para editar o agregar
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={prevMonth}
                aria-label="Mes anterior"
                className="min-h-[44px] min-w-[44px] rounded-xl border border-[var(--alba-hairline-strong)] flex items-center justify-center hover:bg-black/[0.04] dark:hover:bg-white/[0.04] transition-colors"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={nextMonth}
                aria-label="Mes siguiente"
                className="min-h-[44px] min-w-[44px] rounded-xl border border-[var(--alba-hairline-strong)] flex items-center justify-center hover:bg-black/[0.04] dark:hover:bg-white/[0.04] transition-colors"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1.5 sm:gap-2 mb-2">
            {WEEKDAYS_SHORT_ES.map((dayName) => (
              <div
                key={dayName}
                className="text-center text-xs font-semibold text-zinc-500 dark:text-zinc-400 py-1"
              >
                {dayName}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
            {calendarCells.map((cellDate, i) => {
              if (!cellDate) {
                return <div key={`empty-${i}`} className="min-h-[48px] sm:min-h-[56px]" />;
              }
              const key = toDateKey(cellDate);
              const log = logsByDate.get(key);
              const isToday = key === todayKey;
              const isFuture = key > todayKey;

              return (
                <button
                  key={key}
                  type="button"
                  disabled={isFuture}
                  onClick={() => openDateModal(key)}
                  aria-label={`${formatReadableDateEs(key)} ${log ? 'Asistido' : 'Sin registro'}`}
                  className={`min-h-[48px] sm:min-h-[56px] rounded-xl flex flex-col items-center justify-center relative transition-all active:scale-[0.96] border ${
                    log
                      ? 'bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700'
                      : isToday
                      ? 'bg-[#F04E23]/12 text-[#F04E23] border-[#F04E23] font-bold hover:bg-[#F04E23]/20'
                      : isFuture
                      ? 'bg-transparent border-transparent text-zinc-300 dark:text-zinc-700 cursor-not-allowed'
                      : 'bg-[#F4F4F2] dark:bg-[#1A1E25] border-transparent text-zinc-800 dark:text-zinc-200 hover:border-black/[0.12] dark:hover:border-white/[0.12]'
                  }`}
                >
                  <span className="font-mono-num text-sm font-semibold">
                    {cellDate.getDate()}
                  </span>
                  {log && <Check className="w-3 h-3 mt-0.5" />}
                </button>
              );
            })}
          </div>

          <div className="mt-6 pt-4 border-t border-[var(--alba-hairline)] flex flex-wrap items-center gap-5 text-xs text-zinc-600 dark:text-zinc-400">
            <span className="inline-flex items-center gap-2">
              <span className="w-3 h-3 rounded bg-emerald-600 inline-block" />
              Día asistido
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="w-3 h-3 rounded border-2 border-[#F04E23] inline-block" />
              Hoy
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="w-3 h-3 rounded bg-[#E6E6E2] dark:bg-[#1A1E25] inline-block" />
              Disponible
            </span>
          </div>
        </Card>

        {/* Recent Workouts Ledger */}
        <Card padding="lg" className="lg:col-span-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-lg sm:text-xl font-bold text-[var(--alba-ink)]">
              Últimas sesiones
            </h2>
            <button
              type="button"
              onClick={onGoToRoutines}
              className="min-h-[44px] px-2 text-xs font-semibold text-[#F04E23] hover:underline whitespace-nowrap"
            >
              Ver rutinas
            </button>
          </div>

          {logs.length === 0 ? (
            <div className="py-10 text-center">
              <CalendarCheck2 className="w-9 h-9 mx-auto text-zinc-300 dark:text-zinc-700" />
              <p className="mt-3 text-sm font-semibold text-[#111315] dark:text-zinc-200">
                Aún no registras asistencias
              </p>
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                Registra tu sesión de hoy o selecciona cualquier fecha del calendario.
              </p>
              <button
                type="button"
                onClick={() => openDateModal(todayKey)}
                className="mt-5 min-h-[44px] rounded-xl bg-[#111315] dark:bg-white text-white dark:text-[#111315] px-5 py-2 text-xs font-semibold"
              >
                Registrar primera sesión
              </button>
            </div>
          ) : (
            <div className="divide-y divide-black/[0.06] dark:divide-white/[0.06]">
              {logs.slice(0, 7).map((log) => (
                <button
                  key={log.dateKey}
                  type="button"
                  onClick={() => openDateModal(log.dateKey)}
                  className="w-full min-h-[62px] py-3.5 flex items-center justify-between gap-3 text-left hover:bg-black/[0.025] dark:hover:bg-white/[0.025] rounded-xl px-2 -mx-2 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#111315] dark:text-zinc-100 truncate">
                      {log.routineName}
                    </p>
                    <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400 truncate">
                      {formatReadableDateEs(log.dateKey)}
                      {log.feeling && log.feeling in FEELING_LABELS
                        ? ` · ${FEELING_LABELS[log.feeling]}`
                        : ''}
                      {log.notes ? ` · ${log.notes}` : ''}
                    </p>
                  </div>
                  <div className="shrink-0 flex items-center gap-1.5 text-xs font-mono-num font-semibold text-zinc-700 dark:text-zinc-300">
                    <Clock className="w-3.5 h-3.5 text-zinc-400" />
                    {log.durationMinutes} min
                  </div>
                </button>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Bottom Sheet / Modal for Logging or Editing a Date */}
      {selectedDateKey && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="attendance-modal-title"
          className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/70 md:backdrop-blur-sm p-0 md:p-4"
        >
          <div className="w-full max-w-lg rounded-t-3xl md:rounded-3xl bg-[var(--alba-surface)] border border-[var(--alba-hairline)] p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="w-10 h-1.5 bg-zinc-300 dark:bg-zinc-700 rounded-full mx-auto mb-4 md:hidden" />
            <div className="flex items-center justify-between">
              <div>
                <h3
                  id="attendance-modal-title"
                  className="font-display text-lg font-bold text-[var(--alba-ink)]"
                >
                  {logsByDate.has(selectedDateKey) ? 'Editar asistencia' : 'Registrar asistencia'}
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  {formatReadableDateEs(selectedDateKey)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setModalError('');
                  setSelectedDateKey(null);
                }}
                aria-label="Cerrar"
                className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-zinc-500 hover:bg-black/[0.04] dark:hover:bg-white/[0.04]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-5 space-y-4">
              {routines.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Rutina realizada
                  </label>
                  <select
                    value={routineId}
                    onChange={(e) => handleRoutineSelect(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 py-2 text-sm text-[var(--alba-ink)]"
                  >
                    {routines.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.title}
                      </option>
                    ))}
                    <option value="">Otra / Entrenamiento libre</option>
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Nombre de la sesión
                </label>
                <input
                  type="text"
                  required
                  maxLength={SCHEMA_BOUNDS.MAX_ROUTINE_NAME_LOG}
                  value={routineName}
                  onChange={(e) => setRoutineName(e.target.value)}
                  placeholder="Ej. Empuje — Pecho y Hombro"
                  className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 py-2 text-sm text-[var(--alba-ink)]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Duración (minutos)
                </label>
                <input
                  type="number"
                  required
                  min={SCHEMA_BOUNDS.MIN_DURATION_MIN}
                  max={SCHEMA_BOUNDS.MAX_DURATION_MIN}
                  value={durationInput}
                  onChange={(e) => setDurationInput(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 py-2 text-sm font-mono-num text-[var(--alba-ink)]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Sensación post-entreno (opcional)
                </label>
                <div className="grid grid-cols-4 gap-1.5">
                  {FEELING_OPTIONS.map((opt) => {
                    const active = feeling === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setFeeling((prev) => (prev === opt.id ? '' : opt.id))}
                        className={`min-h-[38px] px-2 rounded-xl text-xs font-semibold border transition-colors ${
                          active
                            ? 'bg-[#F04E23] border-[#F04E23] text-white'
                            : 'bg-[var(--alba-surface-subtle)] border-[var(--alba-hairline)] text-zinc-700 dark:text-zinc-300'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Notas opcionales
                </label>
                <textarea
                  rows={2}
                  maxLength={SCHEMA_BOUNDS.MAX_NOTES}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Sensaciones, nuevo récord de peso..."
                  className="w-full rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 py-2 text-sm text-[var(--alba-ink)]"
                />
              </div>

              {modalError && (
                <p role="alert" aria-live="polite" className="text-xs font-semibold text-red-600 dark:text-red-400">
                  {modalError}
                </p>
              )}

              <div className="pt-2 flex flex-wrap items-center gap-2.5">
                {logsByDate.has(selectedDateKey) && (
                  <>
                    <ShareActionMenu
                      payload={buildAttendanceSharePayload(
                        {
                          routineName: routineName || 'Sesión de gimnasio',
                          durationMinutes: Number(durationInput) || 45,
                          dateKey: selectedDateKey,
                          feeling,
                        },
                        Math.max(1, currentStreak)
                      )}
                      compact
                      label="Compartir sesión"
                      onShareToCommunity={(txt) => {
                        setSelectedDateKey(null);
                        onShareToCommunity?.(txt);
                      }}
                      onShareToChat={(txt) => {
                        setSelectedDateKey(null);
                        onShareToChat?.(txt);
                      }}
                    />
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleDelete}
                      className="min-h-[48px] px-4 rounded-xl border border-red-500/30 text-red-600 dark:text-red-400 text-sm font-semibold flex items-center justify-center gap-1.5 hover:bg-red-500/10 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                      Eliminar
                    </button>
                  </>
                )}
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 min-h-[48px] rounded-xl bg-[#F04E23] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#D94017] transition-colors disabled:opacity-60"
                >
                  {saving ? 'Guardando...' : 'Guardar asistencia'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
