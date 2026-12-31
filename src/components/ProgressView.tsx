import React, { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, Award, Download } from 'lucide-react';
import { ALBA_CLASSES } from '../design/tokens';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useReducedMotionPreference } from '../hooks/useReducedMotionPreference';
import { BottomSheet, Button, Card, OfflineBanner, ScreenHeader, SectionSkeleton, StatCard } from './ui';
import {
  AttendanceLog,
  BiologicalSex,
  DailyCheckInLog,
  ExecutedSetEntry,
  ExerciseLoadType,
  HydrationLog,
  LiftLog,
  LiftMuscleGroup,
  MonetizationSettings,
  NutritionLog,
  PostWorkoutFeeling,
  TrainingProgramRecord,
  UserAppPreferences,
  UserProfile,
  WeightLog,
  WorkoutRoutine,
} from '../types';
import { exportAccountProgressOnServer } from '../services/gymService';
import {
  saveDailyCheckIn,
  saveHydrationLog,
  subscribeDailyCheckIns,
  subscribeHydrationLogs,
  type SaveDailyCheckInInput,
} from '../services/progressTelemetryService';
import {
  calculateCurrentStreak,
  getTodayKey,
  isCountableAttendanceLog,
  isDateInVacationRange,
} from '../utils/fitnessUtils';
import { formatWeightUnit } from '../utils/i18n';
import { computeDailyNutritionTotals } from '../utils/nutritionPlanner';
import { triggerTextFileDownload } from '../utils/progressExport';
import {
  computeContextTrainingStats,
  TrainingStatsDomain,
} from '../utils/trainingContextStats';
import {
  getStoredProgressTab,
  GLOBAL_PERIOD_OPTIONS,
  PROGRESS_TABS,
  saveStoredProgressTab,
  type ProgressGlobalPeriod,
  type ProgressSheetRequest,
  type ProgressTabId,
} from './progress/progressTypes';

// Lazy-loaded tab panels (only the active tab mounts)
const ProgressSummaryTab = lazy(() =>
  import('./progress/tabs/ProgressSummaryTab').then((m) => ({
    default: m.ProgressSummaryTab,
  }))
);
const ProgressStrengthTab = lazy(() =>
  import('./progress/tabs/ProgressStrengthTab').then((m) => ({
    default: m.ProgressStrengthTab,
  }))
);
const ProgressBodyTab = lazy(() =>
  import('./progress/tabs/ProgressBodyTab').then((m) => ({
    default: m.ProgressBodyTab,
  }))
);
const ProgressHabitsTab = lazy(() =>
  import('./progress/tabs/ProgressHabitsTab').then((m) => ({
    default: m.ProgressHabitsTab,
  }))
);
const ProgressAchievementsTab = lazy(() =>
  import('./progress/tabs/ProgressAchievementsTab').then((m) => ({
    default: m.ProgressAchievementsTab,
  }))
);

// Lazy-loaded full detail components (mounted only inside BottomSheet when tapped)
const ExerciseStrengthCurveCard = lazy(() =>
  import('./progress/ExerciseStrengthCurveCard').then((m) => ({
    default: m.ExerciseStrengthCurveCard,
  }))
);
const ProgressMuscleVolumeMapCard = lazy(() =>
  import('./progress/ProgressMuscleVolumeMapCard').then((m) => ({
    default: m.ProgressMuscleVolumeMapCard,
  }))
);
const WeeklyTrainingLoadBarCard = lazy(() =>
  import('./progress/WeeklyTrainingLoadBarCard').then((m) => ({
    default: m.WeeklyTrainingLoadBarCard,
  }))
);
const AlbaStrengthLevelsCard = lazy(() =>
  import('./progress/AlbaStrengthLevelsCard').then((m) => ({
    default: m.AlbaStrengthLevelsCard,
  }))
);
const CalisthenicsSkillsProgressCard = lazy(() =>
  import('./progress/CalisthenicsSkillsProgressCard').then((m) => ({
    default: m.CalisthenicsSkillsProgressCard,
  }))
);
const DailyCheckInAndSleepCard = lazy(() =>
  import('./progress/DailyCheckInAndSleepCard').then((m) => ({
    default: m.DailyCheckInAndSleepCard,
  }))
);
const CloudHydrationProgressCard = lazy(() =>
  import('./progress/CloudHydrationProgressCard').then((m) => ({
    default: m.CloudHydrationProgressCard,
  }))
);
const BodyWeightTracker = lazy(() =>
  import('./BodyWeightTracker').then((m) => ({ default: m.BodyWeightTracker }))
);
const BodyMeasurementsSection = lazy(() =>
  import('./progress/BodyMeasurementsSection').then((m) => ({
    default: m.BodyMeasurementsSection,
  }))
);
const BMICard = lazy(() =>
  import('./BMICard').then((m) => ({ default: m.BMICard }))
);
const NutritionMacrosCard = lazy(() =>
  import('./NutritionMacrosCard').then((m) => ({ default: m.NutritionMacrosCard }))
);
const AttendanceCalendarView = lazy(() =>
  import('./AttendanceCalendarView').then((m) => ({
    default: m.AttendanceCalendarView,
  }))
);
const WeeklyAttendanceChart = lazy(() =>
  import('./WeeklyAttendanceChart').then((m) => ({
    default: m.WeeklyAttendanceChart,
  }))
);
const ProfileAnalyticsChart = lazy(() =>
  import('./ProfileAnalyticsChart').then((m) => ({
    default: m.ProfileAnalyticsChart,
  }))
);
const LiftLogbookCard = lazy(() =>
  import('./LiftLogbookCard').then((m) => ({ default: m.LiftLogbookCard }))
);
const TrainingDistributionDonutCard = lazy(() =>
  import('./progress/TrainingDistributionDonutCard').then((m) => ({
    default: m.TrainingDistributionDonutCard,
  }))
);
const ChallengesSection = lazy(() =>
  import('./ChallengesSection').then((m) => ({ default: m.ChallengesSection }))
);
const AchievementsSection = lazy(() =>
  import('./AchievementsSection').then((m) => ({ default: m.AchievementsSection }))
);
const MonthlyReportCard = lazy(() =>
  import('./MonthlyReportCard').then((m) => ({ default: m.MonthlyReportCard }))
);
const ExerciseProgressAndRanksModal = lazy(() =>
  import('./routines/ExerciseProgressAndRanksModal').then((m) => ({
    default: m.ExerciseProgressAndRanksModal,
  }))
);

const PanelFallback: React.FC = () => (
  <SectionSkeleton variant="card" label="Cargando sección de progreso" />
);

const DOMAIN_FILTERS: Array<{ id: TrainingStatsDomain | 'auto'; label: string }> = [
  { id: 'auto', label: 'Automático' },
  { id: 'hypertrophy', label: 'Hipertrofia' },
  { id: 'strength_weighted', label: 'Fuerza' },
  { id: 'calisthenics_basic', label: 'Calistenia' },
  { id: 'weighted_calisthenics', label: 'Lastrada' },
  { id: 'calisthenics_skills', label: 'Skills' },
  { id: 'cardio_intervals', label: 'Resistencia' },
  { id: 'mobility_general', label: 'Movilidad' },
];

interface ProgressViewProps {
  userEmail: string;
  profile: UserProfile;
  logs: AttendanceLog[];
  weights: WeightLog[];
  liftLogs: LiftLog[];
  nutritionLogs: NutritionLog[];
  routines: WorkoutRoutine[];
  trainingPrograms?: TrainingProgramRecord[];
  monetizationSettings: MonetizationSettings;
  userAppPrefs?: UserAppPreferences;
  requestedTab?: { tab: ProgressTabId; token: number } | null;
  onUpdateRestDays?: (codes: string[]) => Promise<unknown> | void;
  onActivateStreakProtector?: (dateKey?: string) => Promise<{ ok: boolean; reason?: string }>;
  onUpdateVacationMode?: (payload: {
    enabled: boolean;
    startDateKey: string;
    endDateKey: string;
  }) => Promise<unknown> | void;
  onUpdateTargetWeight?: (targetWeightKg: number) => Promise<unknown> | void;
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
  onSaveWeight: (dateKey: string, weightKg: number, notes?: string) => Promise<void>;
  onDeleteWeight: (dateKey: string) => Promise<void>;
  onSaveLift: (payload: {
    id?: string;
    exerciseName: string;
    muscleGroup: LiftMuscleGroup;
    loadType?: ExerciseLoadType;
    weightKg: number;
    addedLoadKg?: number;
    assistanceKg?: number;
    sets: number;
    reps: number;
    durationSeconds?: number;
    rpe?: number;
    rir?: number;
    setLogs?: ExecutedSetEntry[];
    notes?: string;
    dateKey: string;
  }) => Promise<void>;
  onDeleteLift: (logId: string) => Promise<void>;
  onSaveHeight: (heightCm: number) => Promise<void>;
  onSaveNutritionParams: (updates: { age?: number; sex?: BiologicalSex }) => Promise<void>;
  onOpenMembership: (tab: 'qr' | 'pro') => void;
  onGoToTraining: () => void;
  onGoToNotifications: () => void;
  onShareToCommunity: (prefillText: string) => void;
  onShareToChat: (prefillText: string) => void;
}

export const ProgressView: React.FC<ProgressViewProps> = ({
  userEmail,
  profile,
  logs,
  weights,
  liftLogs,
  nutritionLogs,
  routines,
  trainingPrograms = [],
  monetizationSettings,
  userAppPrefs,
  requestedTab = null,
  onUpdateRestDays,
  onActivateStreakProtector,
  onUpdateVacationMode,
  onUpdateTargetWeight,
  onSaveAttendance,
  onDeleteAttendance,
  onSaveWeight,
  onDeleteWeight,
  onSaveLift,
  onDeleteLift,
  onSaveHeight,
  onSaveNutritionParams,
  onOpenMembership,
  onGoToTraining,
  onGoToNotifications,
  onShareToCommunity,
  onShareToChat,
}) => {
  const isOnline = useOnlineStatus();
  const reducedMotion = useReducedMotionPreference();
  const [activeTab, setActiveTab] = useState<ProgressTabId>(() =>
    getStoredProgressTab(profile.uid)
  );
  const [globalPeriod, setGlobalPeriod] = useState<ProgressGlobalPeriod>('30d');
  const [activeSheet, setActiveSheet] = useState<ProgressSheetRequest | null>(null);
  const [exportStatusMsg, setExportStatusMsg] = useState('');
  const [exportErrorMsg, setExportErrorMsg] = useState('');
  const [exportBusy, setExportBusy] = useState(false);
  const [selectedStatsDomain, setSelectedStatsDomain] = useState<TrainingStatsDomain | 'auto'>(
    'auto'
  );
  const [ranksModalTab, setRanksModalTab] = useState<'progress' | 'ranks' | null>(null);

  const [dailyCheckIns, setDailyCheckIns] = useState<DailyCheckInLog[]>([]);
  const [hydrationLogs, setHydrationLogs] = useState<HydrationLog[]>([]);
  const [telemetryError, setTelemetryError] = useState<string | null>(null);

  // Sync persisted tab whenever active user changes
  useEffect(() => {
    setActiveTab(getStoredProgressTab(profile.uid));
  }, [profile.uid]);

  // Honor external deep-link requests (e.g. Home -> Control de Peso -> cuerpo)
  useEffect(() => {
    if (!requestedTab) return;
    setActiveTab(requestedTab.tab);
    saveStoredProgressTab(profile.uid, requestedTab.tab);
  }, [requestedTab, profile.uid]);

  const handleSelectTab = useCallback(
    (tab: ProgressTabId) => {
      setActiveTab(tab);
      saveStoredProgressTab(profile.uid, tab);
    },
    [profile.uid]
  );

  const handleOpenSheet = useCallback((req: ProgressSheetRequest) => {
    setActiveSheet(req);
  }, []);

  const handleCloseSheet = useCallback(() => {
    setActiveSheet(null);
  }, []);

  useEffect(() => {
    if (!profile.uid) return;
    setTelemetryError(null);
    const unsubCheckIns = subscribeDailyCheckIns(
      profile.uid,
      (items) => setDailyCheckIns(items),
      () => setTelemetryError('No pudimos sincronizar tus chequeos diarios en este momento.')
    );
    const unsubHydration = subscribeHydrationLogs(
      profile.uid,
      (items) => setHydrationLogs(items),
      () => setTelemetryError('No pudimos sincronizar tu historial de hidratación en la nube.')
    );
    return () => {
      unsubCheckIns();
      unsubHydration();
    };
  }, [profile.uid]);

  const todayKey = getTodayKey();
  const validAttendanceLogs = useMemo(() => logs.filter(isCountableAttendanceLog), [logs]);

  const vacationRange = useMemo(
    () => ({
      enabled: Boolean(userAppPrefs?.vacationModeEnabled),
      startDateKey: userAppPrefs?.vacationStartDateKey || '',
      endDateKey: userAppPrefs?.vacationEndDateKey || '',
    }),
    [
      userAppPrefs?.vacationModeEnabled,
      userAppPrefs?.vacationStartDateKey,
      userAppPrefs?.vacationEndDateKey,
    ]
  );

  const streakOptions = useMemo(
    () => ({
      protectedDateKeys: userAppPrefs?.streakProtectedDateKeys,
      restDayCodes: userAppPrefs?.restDayCodes,
      vacationRange,
    }),
    [userAppPrefs?.streakProtectedDateKeys, userAppPrefs?.restDayCodes, vacationRange]
  );

  const currentStreak = useMemo(
    () => calculateCurrentStreak(validAttendanceLogs, streakOptions),
    [validAttendanceLogs, streakOptions]
  );

  const latestWeight = useMemo(() => {
    if (weights.length === 0) return null;
    return weights.reduce((latest, item) =>
      item.dateKey.localeCompare(latest.dateKey) >= 0 ? item : latest
    );
  }, [weights]);

  const todayNutritionLogs = useMemo(
    () => nutritionLogs.filter((entry) => entry.dateKey === todayKey),
    [nutritionLogs, todayKey]
  );

  const todayNutritionTotals = useMemo(
    () => computeDailyNutritionTotals(todayNutritionLogs),
    [todayNutritionLogs]
  );

  const contextStats = useMemo(
    () =>
      computeContextTrainingStats({
        routines,
        logs,
        liftLogs,
        todayKey,
        overrideDomain: selectedStatsDomain,
      }),
    [routines, logs, liftLogs, todayKey, selectedStatsDomain]
  );

  const handleSaveDailyCheckIn = useCallback(
    async (input: SaveDailyCheckInInput) => {
      const saved = await saveDailyCheckIn(profile.uid, input);
      setDailyCheckIns((prev) => {
        const next = prev.filter((item) => item.dateKey !== saved.dateKey);
        return [saved, ...next].sort((a, b) => b.dateKey.localeCompare(a.dateKey));
      });
    },
    [profile.uid]
  );

  const handleUpdateTodayWater = useCallback(
    async (waterMl: number, targetMl: number) => {
      const saved = await saveHydrationLog(profile.uid, {
        dateKey: todayKey,
        waterMl,
        targetMl,
      });
      setHydrationLogs((prev) => {
        const next = prev.filter((item) => item.dateKey !== saved.dateKey);
        return [saved, ...next].sort((a, b) => b.dateKey.localeCompare(a.dateKey));
      });
    },
    [profile.uid, todayKey]
  );

  const handleExportProgress = async (format: 'csv' | 'json') => {
    if (exportBusy) return;
    setExportBusy(true);
    setExportStatusMsg('');
    setExportErrorMsg('');
    try {
      const exported = await exportAccountProgressOnServer(format);
      triggerTextFileDownload(exported.content, exported.filename, exported.mimeType);
      setExportStatusMsg(
        format === 'csv'
          ? 'Respaldo CSV descargado correctamente.'
          : 'Respaldo JSON descargado correctamente.'
      );
    } catch (err) {
      setExportErrorMsg(
        err instanceof Error ? err.message : 'No se pudo exportar los datos de la cuenta.'
      );
    } finally {
      setExportBusy(false);
    }
  };

  // Suppress unused warning while keeping helper available
  void isDateInVacationRange;

  const renderActiveSheetContent = () => {
    if (!activeSheet) return null;

    switch (activeSheet.id) {
      case 'exercise-1rm':
        return (
          <ExerciseStrengthCurveCard
            liftLogs={liftLogs}
            routines={routines}
            latestWeightKg={latestWeight?.weightKg}
            reducedMotion={reducedMotion}
            globalPeriod={globalPeriod}
            onGoToTraining={() => {
              handleCloseSheet();
              onGoToTraining();
            }}
          />
        );

      case 'muscle-map':
        return (
          <ProgressMuscleVolumeMapCard
            liftLogs={liftLogs}
            reducedMotion={reducedMotion}
            globalPeriod={globalPeriod}
            onGoToTraining={() => {
              handleCloseSheet();
              onGoToTraining();
            }}
          />
        );

      case 'weekly-load':
        return (
          <WeeklyTrainingLoadBarCard
            attendanceLogs={logs}
            liftLogs={liftLogs}
            reducedMotion={reducedMotion}
            globalPeriod={globalPeriod}
          />
        );

      case 'strength-levels':
        return (
          <AlbaStrengthLevelsCard
            liftLogs={liftLogs}
            latestWeightKg={latestWeight?.weightKg}
            sex={profile.sex}
            onOpenDetailedRanks={() => {
              handleCloseSheet();
              setRanksModalTab('ranks');
            }}
          />
        );

      case 'calisthenics-skills':
        return (
          <CalisthenicsSkillsProgressCard
            liftLogs={liftLogs}
            reducedMotion={reducedMotion}
            onGoToTraining={() => {
              handleCloseSheet();
              onGoToTraining();
            }}
          />
        );

      case 'lift-logbook-analytics':
        return (
          <div className="space-y-5">
            <Card padding="md" className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <p
                    className={`text-xs font-semibold ${ALBA_CLASSES.textMuted} inline-flex items-center gap-1.5`}
                  >
                    <Activity className="w-4 h-4 text-[#F04E23] shrink-0" />
                    <span>Analítica real multi-dominio</span>
                  </p>
                  <h3
                    className={`font-display text-lg font-extrabold ${ALBA_CLASSES.textPrimary} tracking-tight`}
                  >
                    {contextStats.domainLabel}
                  </h3>
                  <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>{contextStats.subtitle}</p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <Button
                    variant="primary"
                    leftIcon={<Activity className="w-4 h-4" />}
                    onClick={() => {
                      handleCloseSheet();
                      setRanksModalTab('progress');
                    }}
                  >
                    Progreso por ejercicio
                  </Button>
                  <Button
                    variant="secondary"
                    leftIcon={<Award className="w-4 h-4 text-[#F04E23]" />}
                    onClick={() => {
                      handleCloseSheet();
                      setRanksModalTab('ranks');
                    }}
                  >
                    Rangos Alba
                  </Button>
                </div>
              </div>

              <div className="flex items-center gap-1 p-1 rounded-[var(--alba-radius-md)] bg-[var(--alba-surface-subtle)] border border-[var(--alba-hairline)] overflow-x-auto no-scrollbar">
                {DOMAIN_FILTERS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSelectedStatsDomain(opt.id)}
                    className={`min-h-[44px] px-3.5 rounded-[var(--alba-radius-sm)] text-xs font-semibold whitespace-nowrap shrink-0 transition-all ${
                      selectedStatsDomain === opt.id
                        ? 'bg-[var(--alba-surface)] text-[var(--alba-ink)] shadow-xs'
                        : `${ALBA_CLASSES.textMuted} hover:text-[var(--alba-ink)]`
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {contextStats.cards.map((card, idx) => (
                  <StatCard
                    key={card.id}
                    label={card.label}
                    value={card.value}
                    helper={card.detail}
                    highlightValue={idx === 0}
                  />
                ))}
              </div>

              <div
                className={`pt-3 border-t border-[var(--alba-hairline)] flex flex-col gap-2 text-xs ${ALBA_CLASSES.textMuted}`}
              >
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span>
                    Peso:{' '}
                    <strong className={`font-mono-num ${ALBA_CLASSES.textPrimary}`}>
                      {latestWeight
                        ? formatWeightUnit(latestWeight.weightKg, userAppPrefs?.weightUnit || 'kg')
                        : 'Sin pesajes'}
                    </strong>
                  </span>
                  <span>
                    Nutrición hoy:{' '}
                    <strong className={`font-mono-num ${ALBA_CLASSES.textPrimary}`}>
                      {todayNutritionLogs.length > 0
                        ? `${todayNutritionTotals.caloriesKcal} kcal · P${todayNutritionTotals.proteinG}g`
                        : 'Sin comidas hoy'}
                    </strong>
                  </span>
                  <span>
                    Racha:{' '}
                    <strong className={`font-mono-num ${ALBA_CLASSES.textPrimary}`}>
                      {validAttendanceLogs.length > 0
                        ? `${currentStreak}d · ${validAttendanceLogs.length} ses.`
                        : 'Sin asistencias'}
                    </strong>
                  </span>
                </div>
                <p>{contextStats.honestNotice}</p>
              </div>
            </Card>

            <TrainingDistributionDonutCard logs={logs} liftLogs={liftLogs} />

            <LiftLogbookCard
              liftLogs={liftLogs}
              weightUnit={userAppPrefs?.weightUnit}
              onSaveLift={onSaveLift}
              onDeleteLift={onDeleteLift}
              onShareToCommunity={onShareToCommunity}
              onShareToChat={onShareToChat}
            />
          </div>
        );

      case 'body-weight':
        return (
          <BodyWeightTracker
            weights={weights}
            weightUnit={userAppPrefs?.weightUnit}
            language={userAppPrefs?.language}
            targetWeightKg={userAppPrefs?.targetWeightKg}
            profile={profile}
            nutritionLogs={nutritionLogs}
            attendanceLogs={logs}
            onSaveTargetWeight={onUpdateTargetWeight}
            onSaveWeight={onSaveWeight}
            onDeleteWeight={onDeleteWeight}
          />
        );

      case 'body-measurements':
        return (
          <BodyMeasurementsSection
            profile={profile}
            weights={weights}
            nutritionLogs={nutritionLogs}
            attendanceLogs={logs}
            lengthUnit={userAppPrefs?.lengthUnit}
          />
        );

      case 'bmi-height':
        return (
          <BMICard
            profile={profile}
            weights={weights}
            weightUnit={userAppPrefs?.weightUnit}
            lengthUnit={userAppPrefs?.lengthUnit}
            language={userAppPrefs?.language}
            onSaveHeight={onSaveHeight}
          />
        );

      case 'nutrition-macros':
        return (
          <NutritionMacrosCard
            userEmail={userEmail}
            profile={profile}
            weights={weights}
            routines={routines}
            attendanceLogs={logs}
            monetizationSettings={monetizationSettings}
            scannerReturnLabel="Progreso"
            onOpenMembership={onOpenMembership}
            onSaveNutritionParams={onSaveNutritionParams}
          />
        );

      case 'daily-checkin-sleep':
        return (
          <DailyCheckInAndSleepCard
            checkIns={dailyCheckIns}
            attendanceLogs={logs}
            liftLogs={liftLogs}
            onSaveCheckIn={handleSaveDailyCheckIn}
            reducedMotion={reducedMotion}
            globalPeriod={globalPeriod}
          />
        );

      case 'cloud-hydration':
        return (
          <CloudHydrationProgressCard
            hydrationLogs={hydrationLogs}
            latestWeightKg={latestWeight?.weightKg}
            onUpdateTodayWater={handleUpdateTodayWater}
            reducedMotion={reducedMotion}
          />
        );

      case 'attendance-calendar':
        return (
          <AttendanceCalendarView
            profile={profile}
            logs={logs}
            weights={weights}
            routines={routines}
            streakOptions={streakOptions}
            onSaveAttendance={onSaveAttendance}
            onDeleteAttendance={onDeleteAttendance}
            onGoToRoutines={() => {
              handleCloseSheet();
              onGoToTraining();
            }}
            onGoToNotifications={() => {
              handleCloseSheet();
              onGoToNotifications();
            }}
            onShareToCommunity={onShareToCommunity}
            onShareToChat={onShareToChat}
          />
        );

      case 'weekly-attendance':
        return (
          <WeeklyAttendanceChart logs={logs} weeklyTargetDays={profile.weeklyTargetDays} />
        );

      case 'profile-analytics':
        return (
          <ProfileAnalyticsChart
            displayName={profile.displayName}
            logs={logs}
            weights={weights}
            weeklyTargetDays={profile.weeklyTargetDays}
            onShareToCommunity={onShareToCommunity}
            onShareToChat={onShareToChat}
          />
        );

      case 'challenges':
        return <ChallengesSection logs={logs} liftLogs={liftLogs} nutritionLogs={nutritionLogs} />;

      case 'achievements':
        return (
          <AchievementsSection
            logs={logs}
            profile={profile}
            streakOptions={streakOptions}
            onShareToCommunity={onShareToCommunity}
            onShareToChat={onShareToChat}
          />
        );

      case 'monthly-report':
        return (
          <MonthlyReportCard
            userEmail={userEmail}
            profile={profile}
            logs={logs}
            weights={weights}
            routines={routines}
            hydrationLogs={hydrationLogs}
            checkIns={dailyCheckIns}
            monetizationSettings={monetizationSettings}
            onOpenMembership={onOpenMembership}
          />
        );

      case 'data-portability':
        return (
          <Card padding="md" className="space-y-4">
            <div className="space-y-1 min-w-0">
              <p className={`text-xs font-semibold ${ALBA_CLASSES.textAccent}`}>
                Portabilidad de datos
              </p>
              <h3 className={`font-display text-lg font-bold ${ALBA_CLASSES.textPrimary}`}>
                Respaldo y exportación de progreso
              </h3>
              <p className={`text-xs sm:text-sm ${ALBA_CLASSES.textMuted} leading-relaxed`}>
                Descarga tu historial ({logs.length} asistencias, {weights.length} pesajes,{' '}
                {liftLogs.length} marcas, {nutritionLogs.length} comidas y {routines.length}{' '}
                rutinas) en CSV o respaldo JSON completo.
              </p>
              {exportStatusMsg && (
                <p
                  role="status"
                  aria-live="polite"
                  className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 pt-1"
                >
                  {exportStatusMsg}
                </p>
              )}
              {exportErrorMsg && (
                <p role="alert" className="text-xs font-semibold text-red-500 pt-1">
                  {exportErrorMsg}
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <Button
                variant="dark"
                disabled={exportBusy}
                leftIcon={<Download className="w-4 h-4" />}
                onClick={() => void handleExportProgress('csv')}
              >
                Descargar CSV
              </Button>
              <Button
                variant="secondary"
                disabled={exportBusy}
                leftIcon={<Download className="w-4 h-4" />}
                onClick={() => void handleExportProgress('json')}
              >
                Descargar JSON
              </Button>
            </div>
          </Card>
        );
    }
  };

  return (
    <div className="alba-view-enter space-y-4">
      <ScreenHeader
        testId="progress-screen-header"
        title="Progreso"
        subtitle="Tu constancia, fuerza, cuerpo y hábitos en un solo lugar."
      />

      <OfflineBanner
        isOnline={isOnline}
        testId="progress-offline-banner"
        message="Estás sin conexión. Puedes consultar tu historial y gráficas guardadas; guardar nuevos chequeos o medidas requiere internet."
      />

      {/* Sticky Top Bar: 5 Horizontally Scrollable Tabs + Global Period Selector */}
      <div
        data-testid="progress-sticky-bar"
        className="sticky top-0 z-20 -mx-1 px-1 py-2 bg-[var(--alba-canvas)]/95 dark:bg-[#0A0C0F]/95 backdrop-blur-md border-b border-[var(--alba-hairline)]"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div
            role="tablist"
            aria-label="Secciones de Progreso"
            data-testid="progress-tablist"
            className="flex items-center gap-1 p-1 rounded-[var(--alba-radius-md)] bg-[var(--alba-surface)] border border-[var(--alba-hairline)] overflow-x-auto no-scrollbar min-w-0"
          >
            {PROGRESS_TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  id={`progress-tab-${tab.id}`}
                  aria-selected={active}
                  aria-controls={`progress-panel-${tab.id}`}
                  onClick={() => handleSelectTab(tab.id)}
                  className={`min-h-[44px] px-3.5 rounded-[var(--alba-radius-sm)] text-xs font-bold whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F04E23] ${
                    active
                      ? 'bg-[#F04E23] text-white'
                      : 'text-[var(--alba-ink-muted)] hover:text-[var(--alba-ink)] hover:bg-[var(--alba-surface-subtle)] dark:hover:bg-[#0A0C0F]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div
            role="group"
            aria-label="Periodo global de análisis"
            data-testid="progress-global-period"
            className="flex items-center gap-1 p-1 rounded-[var(--alba-radius-md)] bg-[var(--alba-surface)] border border-[var(--alba-hairline)] self-start sm:self-auto shrink-0"
          >
            {GLOBAL_PERIOD_OPTIONS.map((opt) => {
              const active = globalPeriod === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setGlobalPeriod(opt.id)}
                  aria-pressed={active}
                  className={`min-h-[44px] min-w-[44px] px-3 rounded-[var(--alba-radius-sm)] text-xs font-mono-num font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F04E23] ${
                    active
                      ? 'bg-[var(--alba-ink)] text-[var(--alba-surface)]'
                      : 'text-[var(--alba-ink-muted)] hover:text-[var(--alba-ink)]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {telemetryError && (
        <div
          role="alert"
          className="rounded-[var(--alba-radius-md)] border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs font-medium text-amber-700 dark:text-amber-300"
        >
          {telemetryError}
        </div>
      )}

      {/* Lazy-mounted Active Tab Panel Only */}
      <div
        role="tabpanel"
        id={`progress-panel-${activeTab}`}
        aria-labelledby={`progress-tab-${activeTab}`}
      >
        <Suspense fallback={<PanelFallback />}>
          {activeTab === 'resumen' && (
            <ProgressSummaryTab
              profile={profile}
              logs={logs}
              weights={weights}
              liftLogs={liftLogs}
              routines={routines}
              trainingPrograms={trainingPrograms}
              dailyCheckIns={dailyCheckIns}
              hydrationLogs={hydrationLogs}
              userAppPrefs={userAppPrefs}
              globalPeriod={globalPeriod}
              onUpdateRestDays={onUpdateRestDays}
              onActivateStreakProtector={onActivateStreakProtector}
              onUpdateVacationMode={onUpdateVacationMode}
              onSaveCheckIn={handleSaveDailyCheckIn}
              onOpenSheet={handleOpenSheet}
              onSelectTab={handleSelectTab}
            />
          )}

          {activeTab === 'fuerza' && (
            <ProgressStrengthTab
              logs={logs}
              liftLogs={liftLogs}
              routines={routines}
              latestWeightKg={latestWeight?.weightKg}
              sex={profile.sex}
              globalPeriod={globalPeriod}
              onOpenSheet={handleOpenSheet}
            />
          )}

          {activeTab === 'cuerpo' && (
            <ProgressBodyTab
              profile={profile}
              weights={weights}
              nutritionLogs={nutritionLogs}
              userAppPrefs={userAppPrefs}
              globalPeriod={globalPeriod}
              onOpenSheet={handleOpenSheet}
            />
          )}

          {activeTab === 'habitos' && (
            <ProgressHabitsTab
              profile={profile}
              logs={logs}
              liftLogs={liftLogs}
              dailyCheckIns={dailyCheckIns}
              hydrationLogs={hydrationLogs}
              latestWeightKg={latestWeight?.weightKg}
              userAppPrefs={userAppPrefs}
              globalPeriod={globalPeriod}
              onOpenSheet={handleOpenSheet}
            />
          )}

          {activeTab === 'logros' && (
            <ProgressAchievementsTab
              profile={profile}
              logs={logs}
              weights={weights}
              liftLogs={liftLogs}
              nutritionLogs={nutritionLogs}
              routines={routines}
              globalPeriod={globalPeriod}
              onOpenSheet={handleOpenSheet}
            />
          )}
        </Suspense>
      </div>

      {/* Accessible Bottom Sheet for Full Detail Views */}
      <BottomSheet
        open={activeSheet !== null}
        onClose={handleCloseSheet}
        title={activeSheet?.title || ''}
        subtitle={activeSheet?.subtitle}
        testId="progress-detail-bottom-sheet"
      >
        <Suspense fallback={<PanelFallback />}>{renderActiveSheetContent()}</Suspense>
      </BottomSheet>

      {ranksModalTab && (
        <Suspense fallback={null}>
          <ExerciseProgressAndRanksModal
            profile={profile}
            liftLogs={liftLogs}
            routines={routines}
            latestWeightKg={latestWeight?.weightKg}
            weightUnit={userAppPrefs?.weightUnit}
            initialTab={ranksModalTab}
            onClose={() => setRanksModalTab(null)}
          />
        </Suspense>
      )}
    </div>
  );
};
