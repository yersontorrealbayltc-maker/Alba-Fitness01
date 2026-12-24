import React, { useMemo } from 'react';
import { Calendar, Droplets, Flame, LineChart, Moon } from 'lucide-react';
import type {
  AttendanceLog,
  DailyCheckInLog,
  HydrationLog,
  LiftLog,
  UserAppPreferences,
  UserProfile,
} from '../../../types';
import {
  calculateCurrentStreak,
  getCurrentWeekDates,
  getTodayKey,
  isCountableAttendanceLog,
  parseDateKey,
  toDateKey,
} from '../../../utils/fitnessUtils';
import { computeWellnessPerformanceSeries } from '../../../utils/progressAnalyticsEngine';
import {
  CompactMetricCard,
  MiniBarsSvg,
  MiniDotsStrip,
  MiniProgressBar,
  MiniSparklineSvg,
} from '../CompactMetricCard';
import {
  isDateKeyWithinPeriod,
  type ProgressGlobalPeriod,
  type ProgressSheetRequest,
} from '../progressTypes';

export interface ProgressHabitsTabProps {
  profile: UserProfile;
  logs: AttendanceLog[];
  liftLogs: LiftLog[];
  dailyCheckIns: DailyCheckInLog[];
  hydrationLogs: HydrationLog[];
  latestWeightKg?: number;
  userAppPrefs?: UserAppPreferences;
  globalPeriod: ProgressGlobalPeriod;
  onOpenSheet: (req: ProgressSheetRequest) => void;
}

function formatMlCompact(ml: number): string {
  if (ml >= 1000) {
    return `${(ml / 1000).toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1')} L`;
  }
  return `${ml} ml`;
}

export const ProgressHabitsTab: React.FC<ProgressHabitsTabProps> = React.memo(
  ({
    profile,
    logs,
    liftLogs,
    dailyCheckIns,
    hydrationLogs,
    latestWeightKg,
    userAppPrefs,
    globalPeriod,
    onOpenSheet,
  }) => {
    const todayKey = getTodayKey();
    const validLogs = useMemo(() => logs.filter(isCountableAttendanceLog), [logs]);

    // 1. Wellness & Sleep
    const wellnessWindow: 14 | 28 = globalPeriod === '7d' ? 14 : 28;
    const wellness = useMemo(
      () => computeWellnessPerformanceSeries(dailyCheckIns, logs, liftLogs, wellnessWindow),
      [dailyCheckIns, logs, liftLogs, wellnessWindow]
    );

    // 2. Cloud Hydration
    const defaultTargetMl = useMemo(() => {
      const bw =
        typeof latestWeightKg === 'number' && latestWeightKg >= 35 && latestWeightKg <= 200
          ? latestWeightKg
          : 70;
      return Math.round((bw * 35) / 50) * 50;
    }, [latestWeightKg]);

    const todayHydration = useMemo(
      () => hydrationLogs.find((h) => h.dateKey === todayKey) || null,
      [hydrationLogs, todayKey]
    );
    const todayWaterMl = todayHydration?.waterMl ?? 0;
    const todayTargetMl = todayHydration?.targetMl ?? defaultTargetMl;
    const hydrationPct = Math.min(
      100,
      Math.round((todayWaterMl / Math.max(500, todayTargetMl)) * 100)
    );

    // 3. Attendance Calendar & Streak
    const periodLogs = useMemo(
      () => validLogs.filter((l) => isDateKeyWithinPeriod(l.dateKey, globalPeriod, todayKey)),
      [validLogs, globalPeriod, todayKey]
    );

    const currentStreak = useMemo(
      () =>
        calculateCurrentStreak(validLogs, {
          protectedDateKeys: userAppPrefs?.streakProtectedDateKeys,
          restDayCodes: userAppPrefs?.restDayCodes,
          vacationRange: {
            enabled: Boolean(userAppPrefs?.vacationModeEnabled),
            startDateKey: userAppPrefs?.vacationStartDateKey || '',
            endDateKey: userAppPrefs?.vacationEndDateKey || '',
          },
        }),
      [
        validLogs,
        userAppPrefs?.streakProtectedDateKeys,
        userAppPrefs?.restDayCodes,
        userAppPrefs?.vacationModeEnabled,
        userAppPrefs?.vacationStartDateKey,
        userAppPrefs?.vacationEndDateKey,
      ]
    );

    const last7AttendanceFlags = useMemo(() => {
      const dateSet = new Set(validLogs.map((l) => l.dateKey));
      const todayDate = parseDateKey(todayKey);
      const flags: boolean[] = [];
      for (let i = 6; i >= 0; i -= 1) {
        const d = new Date(
          todayDate.getFullYear(),
          todayDate.getMonth(),
          todayDate.getDate() - i,
          12,
          0,
          0
        );
        flags.push(dateSet.has(toDateKey(d)));
      }
      return flags;
    }, [validLogs, todayKey]);

    // 4. Weekly Attendance vs Target (never invent a default weekly target)
    const weeklyTarget =
      typeof profile.weeklyTargetDays === 'number' &&
      Number.isFinite(profile.weeklyTargetDays) &&
      profile.weeklyTargetDays >= 1
        ? Math.min(7, Math.round(profile.weeklyTargetDays))
        : null;
    const weekDates = useMemo(() => getCurrentWeekDates(), []);
    const weekBars = useMemo(() => {
      const dateSet = new Set(validLogs.map((l) => l.dateKey));
      return weekDates.map((d) => ({
        value: dateSet.has(toDateKey(d)) ? 1 : 0,
        color: '#F04E23',
      }));
    }, [validLogs, weekDates]);
    const thisWeekCount = weekBars.filter((b) => b.value > 0).length;

    // 5. Profile Analytics avg duration
    const avgDurationMin = useMemo(() => {
      if (periodLogs.length === 0) return null;
      const total = periodLogs.reduce((acc, item) => acc + (item.durationMinutes || 0), 0);
      return Math.round(total / periodLogs.length);
    }, [periodLogs]);

    return (
      <div
        data-testid="progress-tab-panel-habitos"
        className="grid grid-cols-1 md:grid-cols-2 gap-3.5"
      >
        <CompactMetricCard
          testId="compact-card-daily-checkin"
          kicker={`Recuperación · ${wellnessWindow}d`}
          icon={<Moon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
          title="Chequeo diario y sueño"
          value={
            wellness.avgSleepHours !== null
              ? `${wellness.avgSleepHours} h`
              : wellness.avgEnergy !== null
              ? `Energía ${wellness.avgEnergy}/5`
              : 'Sin chequeos'
          }
          helper={
            wellness.pairedTrainingDays > 0
              ? `${wellness.pairedTrainingDays} días cruzados con entreno`
              : 'Cruza tu energía y sueño con tu rendimiento'
          }
          miniVisual={
            <MiniSparklineSvg
              values={wellness.series
                .map((pt) => pt.energy ?? pt.sleepQuality ?? 0)
                .filter((v) => v > 0)}
              stroke="#38BDF8"
            />
          }
          onOpenDetail={() =>
            onOpenSheet({
              id: 'daily-checkin-sleep',
              title: 'Chequeo diario y sueño vs rendimiento',
              subtitle: 'Formulario de 30 segundos y curva comparativa',
            })
          }
        />

        <CompactMetricCard
          testId="compact-card-cloud-hydration"
          kicker="Hidratación sincronizada"
          icon={<Droplets className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
          title="Hidratación diaria en la nube"
          value={todayWaterMl > 0 ? formatMlCompact(todayWaterMl) : 'Sin registro'}
          helper={`Meta hoy: ${formatMlCompact(todayTargetMl)} · Sumar vasos`}
          miniVisual={<MiniProgressBar percent={hydrationPct} color="#14B88A" />}
          onOpenDetail={() =>
            onOpenSheet({
              id: 'cloud-hydration',
              title: 'Hidratación diaria en la nube',
              subtitle: 'Registro rápido (+250 ml) e historial de 7 días',
            })
          }
        />

        <CompactMetricCard
          testId="compact-card-attendance-calendar"
          kicker={`Constancia (${globalPeriod})`}
          icon={<Calendar className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
          title="Calendario de asistencias"
          accentValue={periodLogs.length > 0}
          value={
            periodLogs.length > 0
              ? `${periodLogs.length} ${periodLogs.length === 1 ? 'sesión' : 'sesiones'}`
              : 'Sin asistencias'
          }
          helper={
            currentStreak > 0
              ? `Racha actual: ${currentStreak} ${currentStreak === 1 ? 'día' : 'días'}`
              : 'Registra o edita cualquier día en el calendario'
          }
          miniVisual={<MiniDotsStrip activeFlags={last7AttendanceFlags} activeColor="#F04E23" />}
          onOpenDetail={() =>
            onOpenSheet({
              id: 'attendance-calendar',
              title: 'Calendario de asistencias',
              subtitle: 'Registro por fecha, notas y sensación post-entreno',
            })
          }
        />

        <CompactMetricCard
          testId="compact-card-weekly-attendance"
          kicker="Meta semanal"
          icon={<Flame className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
          title="Asistencia semanal vs. meta"
          value={
            weeklyTarget !== null
              ? `${thisWeekCount} / ${weeklyTarget} días`
              : `${thisWeekCount} ${thisWeekCount === 1 ? 'día' : 'días'}`
          }
          helper={
            weeklyTarget === null
              ? 'Sin meta semanal configurada en tu perfil'
              : thisWeekCount >= weeklyTarget
              ? 'Meta semanal cumplida'
              : `Faltan ${weeklyTarget - thisWeekCount} sesiones esta semana`
          }
          miniVisual={<MiniBarsSvg values={weekBars} defaultColor="#F04E23" />}
          onOpenDetail={() =>
            onOpenSheet({
              id: 'weekly-attendance',
              title: 'Asistencia semanal',
              subtitle: 'Evolución semanal frente a tu objetivo de días',
            })
          }
        />

        <CompactMetricCard
          testId="compact-card-profile-analytics"
          kicker={`Ritmo (${globalPeriod})`}
          icon={<LineChart className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
          title="Analítica de constancia"
          value={avgDurationMin !== null ? `${avgDurationMin} min/ses` : 'Sin datos'}
          helper={`${validLogs.length} sesiones totales acumuladas`}
          miniVisual={
            <MiniSparklineSvg
              values={periodLogs.slice(-10).map((l) => l.durationMinutes || 0)}
              stroke="#10B981"
            />
          }
          onOpenDetail={() =>
            onOpenSheet({
              id: 'profile-analytics',
              title: 'Analítica de constancia',
              subtitle: 'Resumen histórico de frecuencia, duración y evolución',
            })
          }
        />
      </div>
    );
  }
);
