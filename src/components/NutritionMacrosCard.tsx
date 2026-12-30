import React, { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  Camera,
  Droplets,
  Dumbbell,
  Flame,
  HeartPulse,
  Lock,
  QrCode,
  Sparkles,
  TrendingUp,
  Utensils,
} from 'lucide-react';
import { ALBA_CLASSES } from '../design/tokens';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { Button, Card, ListItem, OfflineBanner, SectionSkeleton } from './ui';
import { canAccessCommunity } from '../services/gymService';
import {
  AttendanceLog,
  BiologicalSex,
  MonetizationSettings,
  NutritionLog,
  SCHEMA_BOUNDS,
  UserProfile,
  WeightLog,
  WorkoutRoutine,
} from '../types';
import { GOAL_LABELS } from '../utils/fitnessUtils';
import {
  buildDietProposals,
  calculateNutritionPlan,
  calibrateNutritionTargetsFromWeightTrend,
  DietStyle,
} from '../utils/nutritionPlanner';
import {
  adjustNutritionPlanForTrainingDay,
  classifyTrainingDayForNutrition,
  getTrainingNutritionEnabled,
  getTrainingNutritionStorageKey,
  TRAINING_NUTRITION_PREF_EVENT,
} from '../utils/trainingNutritionEngine';
import { TrainingFuelingCard } from './nutrition/TrainingFuelingCard';
import { GentleDailyScoreCard } from './nutrition/GentleDailyScoreCard';
import { WeeklyNutritionSummaryCard } from './nutrition/WeeklyNutritionSummaryCard';
import { WeeklyMealPlannerView } from './nutrition/WeeklyMealPlannerView';
import { NutritionExtrasSection } from './nutrition/NutritionExtrasSection';
import { NutritionChevronSection } from './nutrition/NutritionChevronSection';
import { AlbaFoodScannerWindow } from './nutrition/AlbaFoodScannerWindow';
import {
  AnimatedMacroRings,
  AnimatedWaterVessel,
  LightConfettiBadge,
  NutritionMascotCompanion,
} from './nutrition/NutritionMotionWidgets';
import {
  computeWeeklyNutritionSummary,
  formatLocalDateKey,
  getLastSevenDateKeys,
  readStoredWaterMapForDates,
} from '../utils/weeklyNutritionEngine';
import {
  markMilestoneBadgeEarned,
  resolveNewlyEarnedNutritionBadge,
  type NutritionMilestoneBadge,
} from '../utils/nutritionMotionEngine';
import {
  plannedMealToNutritionLogPayload,
  type PlannedMeal,
} from '../utils/weeklyMealPlannerEngine';
import {
  saveNutritionLogEntry,
  subscribeNutritionLogs,
} from '../services/nutritionService';

const AlbaFoodScanner = lazy(() =>
  import('./AlbaFoodScanner').then((m) => ({ default: m.AlbaFoodScanner }))
);

export type NutritionChevronKey =
  | 'score'
  | 'training'
  | 'hydration'
  | 'extras'
  | 'menu'
  | 'week'
  | 'planner';

interface NutritionMacrosCardProps {
  userEmail: string;
  profile: UserProfile;
  weights: WeightLog[];
  routines?: WorkoutRoutine[];
  attendanceLogs?: AttendanceLog[];
  nutritionLogs?: NutritionLog[];
  waterByDateMl?: Record<string, number>;
  referenceDate?: Date;
  monetizationSettings: MonetizationSettings;
  openScannerSignal?: number;
  scannerReturnLabel?: string;
  onReturnFromScanner?: () => void;
  onOpenMembership: (initialTab: 'qr' | 'pro') => void;
  onOpenNutritionSettings?: () => void;
  onSaveNutritionParams: (updates: {
    age?: number;
    sex?: BiologicalSex;
  }) => Promise<void>;
}

const DIET_STYLE_LABELS: Record<DietStyle, string> = {
  omnivora: 'Omnívora Fitness',
  saciedad: 'Alta Saciedad',
  vegetariana: 'Vegetariana',
};

const INITIAL_OPEN_CHEVRONS: Record<NutritionChevronKey, boolean> = {
  score: true,
  training: true,
  hydration: false,
  extras: false,
  menu: true,
  week: false,
  planner: false,
};

export const NutritionMacrosCard: React.FC<NutritionMacrosCardProps> = ({
  userEmail,
  profile,
  weights,
  routines = [],
  attendanceLogs = [],
  nutritionLogs,
  waterByDateMl,
  referenceDate,
  monetizationSettings,
  openScannerSignal = 0,
  scannerReturnLabel = 'Nutrición',
  onReturnFromScanner,
  onOpenMembership,
  onOpenNutritionSettings,
  onSaveNutritionParams,
}) => {
  const isOnline = useOnlineStatus();
  const hasAccess = canAccessCommunity(profile, userEmail);
  const priceLabel = (
    monetizationSettings.proPriceUsd || SCHEMA_BOUNDS.DEFAULT_PRO_PRICE_USD
  ).toFixed(2);

  // Pick chronologically latest weight safely regardless of input order
  const latestWeight = useMemo(() => {
    if (weights.length === 0) return null;
    return weights.reduce((latest, item) =>
      item.dateKey.localeCompare(latest.dateKey) > 0 ? item : latest
    );
  }, [weights]);

  const [editingParams, setEditingParams] = useState(false);
  const [ageInput, setAgeInput] = useState<string>(
    profile.age ? String(profile.age) : '26'
  );
  const [sexInput, setSexInput] = useState<BiologicalSex | ''>(profile.sex || '');
  const [savingParams, setSavingParams] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [dietStyle, setDietStyle] = useState<DietStyle>('omnivora');
  const [openChevrons, setOpenChevrons] = useState<Record<NutritionChevronKey, boolean>>(
    INITIAL_OPEN_CHEVRONS
  );
  const [scannerModalOpen, setScannerModalOpen] = useState(false);
  const [scannerOpenedExternally, setScannerOpenedExternally] = useState(false);
  const [localReturnLabel, setLocalReturnLabel] = useState<string | null>(null);
  const [subscribedLogs, setSubscribedLogs] = useState<NutritionLog[]>([]);
  const [waterSyncTick, setWaterSyncTick] = useState(0);
  const [localWaterOverrideMl, setLocalWaterOverrideMl] = useState<number | null>(null);
  const [activeMilestoneBadge, setActiveMilestoneBadge] =
    useState<NutritionMilestoneBadge | null>(null);
  const [trainingNutritionEnabled, setTrainingNutritionEnabledState] = useState<boolean>(
    () => getTrainingNutritionEnabled(profile.uid)
  );

  const openScannerWindow = useCallback((originLabel?: string) => {
    setScannerOpenedExternally(false);
    setLocalReturnLabel(originLabel ?? null);
    setScannerModalOpen(true);
  }, []);

  const closeScannerWindow = useCallback(() => {
    const shouldReturnExternally = scannerOpenedExternally;
    setScannerModalOpen(false);
    setScannerOpenedExternally(false);
    setLocalReturnLabel(null);
    if (shouldReturnExternally && onReturnFromScanner) {
      onReturnFromScanner();
    }
  }, [scannerOpenedExternally, onReturnFromScanner]);

  const toggleChevron = useCallback((key: NutritionChevronKey) => {
    setOpenChevrons((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  }, []);

  useEffect(() => {
    setTrainingNutritionEnabledState(getTrainingNutritionEnabled(profile.uid));
    const storageKey = getTrainingNutritionStorageKey(profile.uid);

    const onPrefUpdated = (event: Event) => {
      const detail = (event as CustomEvent<{ userId?: string; enabled?: boolean }>).detail;
      if (!detail || !detail.userId || detail.userId === profile.uid) {
        setTrainingNutritionEnabledState(
          typeof detail?.enabled === 'boolean'
            ? detail.enabled
            : getTrainingNutritionEnabled(profile.uid)
        );
      }
    };

    const onStorage = (event: StorageEvent) => {
      if (event.key === storageKey) {
        setTrainingNutritionEnabledState(getTrainingNutritionEnabled(profile.uid));
      }
    };

    window.addEventListener(TRAINING_NUTRITION_PREF_EVENT, onPrefUpdated);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(TRAINING_NUTRITION_PREF_EVENT, onPrefUpdated);
      window.removeEventListener('storage', onStorage);
    };
  }, [profile.uid]);

  useEffect(() => {
    if (!editingParams) {
      setAgeInput(profile.age ? String(profile.age) : '26');
      setSexInput(profile.sex || '');
    }
  }, [profile.age, profile.sex, editingParams]);

  useEffect(() => {
    if (openScannerSignal > 0) {
      setScannerOpenedExternally(true);
      setLocalReturnLabel(null);
      setScannerModalOpen(true);
    }
  }, [openScannerSignal]);

  useEffect(() => {
    if (!hasAccess || nutritionLogs !== undefined || !profile.uid) return;
    try {
      return subscribeNutritionLogs(profile.uid, (nextLogs) => {
        setSubscribedLogs(nextLogs);
      });
    } catch {
      return undefined;
    }
  }, [hasAccess, nutritionLogs, profile.uid]);

  useEffect(() => {
    if (waterByDateMl !== undefined) return;
    const bump = () => setWaterSyncTick((v) => v + 1);
    window.addEventListener('alba:hydration-updated', bump);
    window.addEventListener('storage', bump);
    return () => {
      window.removeEventListener('alba:hydration-updated', bump);
      window.removeEventListener('storage', bump);
    };
  }, [waterByDateMl]);

  const basePlan = useMemo(() => {
    if (!hasAccess || !latestWeight || !profile.age) return null;
    return calculateNutritionPlan({
      weightKg: latestWeight.weightKg,
      age: profile.age,
      goal: profile.goal,
      weeklyTargetDays: profile.weeklyTargetDays,
      heightCm: profile.heightCm,
      sex: profile.sex,
    });
  }, [
    hasAccess,
    latestWeight,
    profile.age,
    profile.goal,
    profile.weeklyTargetDays,
    profile.heightCm,
    profile.sex,
  ]);

  const trainingClassification = useMemo(
    () =>
      classifyTrainingDayForNutrition({
        routines,
        attendanceLogs,
        referenceDate,
      }),
    [routines, attendanceLogs, referenceDate]
  );

  const trainingAdjustment = useMemo(() => {
    if (!basePlan) return null;
    return adjustNutritionPlanForTrainingDay(basePlan, trainingClassification, {
      enabled: trainingNutritionEnabled,
    });
  }, [basePlan, trainingClassification, trainingNutritionEnabled]);

  const plan = trainingAdjustment ? trainingAdjustment.adjustedPlan : basePlan;

  const dietProposals = useMemo(() => {
    if (!plan) return null;
    return buildDietProposals(plan, profile.goal);
  }, [plan, profile.goal]);

  const activeProposal = dietProposals ? dietProposals[dietStyle] : null;
  const adaptiveCalibration = useMemo(() => {
    if (!basePlan) return null;
    return calibrateNutritionTargetsFromWeightTrend(basePlan, weights, profile.goal);
  }, [basePlan, weights, profile.goal]);

  const todayDateKey = useMemo(
    () => formatLocalDateKey(referenceDate ?? new Date()),
    [referenceDate]
  );

  const effectiveNutritionLogs = nutritionLogs ?? subscribedLogs;
  const effectiveWaterByDate = useMemo(() => {
    const baseMap =
      waterByDateMl !== undefined
        ? { ...waterByDateMl }
        : readStoredWaterMapForDates(profile.uid, getLastSevenDateKeys(referenceDate));
    if (localWaterOverrideMl !== null) {
      baseMap[todayDateKey] = localWaterOverrideMl;
    }
    return baseMap;
  }, [waterByDateMl, profile.uid, referenceDate, waterSyncTick, localWaterOverrideMl, todayDateKey]);

  const weeklySummary = useMemo(
    () =>
      computeWeeklyNutritionSummary({
        logs: effectiveNutritionLogs,
        weights,
        plan,
        waterByDateMl: effectiveWaterByDate,
        referenceDate,
      }),
    [effectiveNutritionLogs, weights, plan, effectiveWaterByDate, referenceDate]
  );

  const todayConsumed = useMemo(() => {
    const todayEntries = effectiveNutritionLogs.filter((l) => l.dateKey === todayDateKey);
    return todayEntries.reduce(
      (acc, entry) => ({
        caloriesKcal: acc.caloriesKcal + (entry.totalCalories || 0),
        proteinG: acc.proteinG + (entry.totalProteinG || 0),
        carbsG: acc.carbsG + (entry.totalCarbsG || 0),
        fatG: acc.fatG + (entry.totalFatG || 0),
        fiberG: acc.fiberG + (entry.totalFiberG || 0),
        mealsCount: acc.mealsCount + 1,
      }),
      { caloriesKcal: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0, mealsCount: 0 }
    );
  }, [effectiveNutritionLogs, todayDateKey]);

  const todayFoodItems = useMemo(
    () =>
      effectiveNutritionLogs
        .filter((l) => l.dateKey === todayDateKey)
        .flatMap((l) => (Array.isArray(l.items) ? l.items : [])),
    [effectiveNutritionLogs, todayDateKey]
  );

  const todayWaterMl = effectiveWaterByDate[todayDateKey] ?? 0;
  const waterTargetMl = plan ? Math.round(plan.waterLiters * 1000) : 2500;

  useEffect(() => {
    if (!hasAccess || !profile.uid) return;
    const newlyUnlocked = resolveNewlyEarnedNutritionBadge(
      profile.uid,
      effectiveNutritionLogs,
      referenceDate
    );
    if (newlyUnlocked) {
      markMilestoneBadgeEarned(profile.uid, newlyUnlocked.key);
      setActiveMilestoneBadge(newlyUnlocked);
    }
  }, [hasAccess, profile.uid, effectiveNutritionLogs, referenceDate]);

  const handleUpdateTodayWater = (deltaMl: number) => {
    const nextMl = Math.max(0, Math.min(12000, todayWaterMl + deltaMl));
    setLocalWaterOverrideMl(nextMl);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(
          `alba_water_${profile.uid || 'local'}_${todayDateKey}`,
          String(nextMl)
        );
        window.dispatchEvent(
          new CustomEvent('alba:hydration-updated', {
            detail: { userId: profile.uid, dateKey: todayDateKey, ml: nextMl },
          })
        );
      } catch {
        // Ignore storage quota errors
      }
    }
    setWaterSyncTick((v) => v + 1);
  };

  const handleSaveParams = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const numericAge = Number(ageInput);
    if (
      !Number.isFinite(numericAge) ||
      numericAge < SCHEMA_BOUNDS.MIN_AGE ||
      numericAge > SCHEMA_BOUNDS.MAX_AGE
    ) {
      setErrorMsg(
        `Ingresa una edad válida entre ${SCHEMA_BOUNDS.MIN_AGE} y ${SCHEMA_BOUNDS.MAX_AGE} años.`
      );
      return;
    }
    setSavingParams(true);
    try {
      await onSaveNutritionParams({
        age: Math.round(numericAge),
        sex: sexInput === 'male' || sexInput === 'female' ? sexInput : undefined,
      });
      setEditingParams(false);
    } catch {
      setErrorMsg('No se pudieron guardar tus parámetros. Verifica tu conexión.');
    } finally {
      setSavingParams(false);
    }
  };

  const handleLogPlannedMeal = async (meal: PlannedMeal) => {
    const targetDateKey = formatLocalDateKey(referenceDate ?? new Date());
    const payload = plannedMealToNutritionLogPayload(meal, profile.uid, targetDateKey);
    await saveNutritionLogEntry(payload);
  };

  const activeChevronKeys = useMemo(() => {
    const keys: NutritionChevronKey[] = ['score'];
    if (trainingAdjustment && trainingAdjustment.enabled) keys.push('training');
    if (plan) keys.push('hydration');
    keys.push('extras');
    if (activeProposal) keys.push('menu');
    keys.push('week', 'planner');
    return keys;
  }, [trainingAdjustment, plan, activeProposal]);

  const anyChevronOpen = activeChevronKeys.some((k) => openChevrons[k]);

  const handleToggleAllChevrons = () => {
    const nextState = !anyChevronOpen;
    setOpenChevrons((prev) => {
      const updated = { ...prev };
      for (const k of activeChevronKeys) {
        updated[k] = nextState;
      }
      return updated;
    });
  };

  const resolvedReturnLabel = localReturnLabel || scannerReturnLabel || 'Nutrición';

  const todayGentleScore = weeklySummary.todayPoint.gentleScore;

  return (
    <div className="space-y-5" data-testid="nutrition-workspace">
      <OfflineBanner
        isOnline={isOnline}
        testId="nutrition-offline-banner"
        message="Estás sin conexión. Puedes ver tu plan y registros guardados; escanear o sincronizar nuevas comidas requiere internet."
      />
      {/* 1. RESUMEN DEL DÍA — Siempre en primer lugar (estilo Cal AI + identidad Alba Fitness) */}
      <Card
        padding="lg"
        data-testid="nutrition-daily-summary-hero"
        className="space-y-5 bg-[var(--alba-surface)] dark:bg-[#13161B]"
      >
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <p className={`text-xs font-semibold ${ALBA_CLASSES.textMuted} inline-flex items-center gap-1.5`}>
              {hasAccess ? (
                <>
                  <Flame className="w-4 h-4 text-[#F04E23] shrink-0" />
                  <span>Resumen del día · {GOAL_LABELS[profile.goal]}</span>
                </>
              ) : (
                <>
                  <Lock className="w-4 h-4 text-[#F04E23] shrink-0" />
                  <span>Beneficio Pro y Elite</span>
                </>
              )}
            </p>

            {hasAccess && plan ? (
              <div className="flex items-baseline gap-2.5 flex-wrap pt-0.5">
                <span className="font-display font-mono-num text-4xl font-extrabold tracking-tight leading-none text-[#F04E23]">
                  {plan.targetCalories}
                </span>
                <span className={`text-sm font-semibold ${ALBA_CLASSES.textMuted}`}>
                  kcal objetivo
                </span>
                <span className={ALBA_CLASSES.textMuted} aria-hidden="true">
                  ·
                </span>
                <span className={`text-xs sm:text-sm font-mono-num font-semibold ${ALBA_CLASSES.textPrimary}`}>
                  {Math.round(todayConsumed.caloriesKcal)} kcal hoy
                </span>
              </div>
            ) : (
              <h3 className={`font-display text-xl font-extrabold ${ALBA_CLASSES.textPrimary}`}>
                Requerimientos nutricionales y menú diario
              </h3>
            )}

            <p className={`text-xs sm:text-sm ${ALBA_CLASSES.textMuted}`}>
              {hasAccess && plan
                ? `${todayConsumed.mealsCount} ${
                    todayConsumed.mealsCount === 1 ? 'comida registrada' : 'comidas registradas'
                  } · TMB ${plan.bmr} kcal · Gasto ${plan.tdee} kcal · Agua ${(
                    todayWaterMl / 1000
                  ).toFixed(1)}/${plan.waterLiters} L`
                : `Calorías, proteínas, carbohidratos, grasas y menú diario calibrado según tu peso actual, edad y objetivo (${GOAL_LABELS[profile.goal]}).`}
            </p>

            {hasAccess && trainingAdjustment && trainingAdjustment.enabled && (
              <div
                data-testid="training-day-nutrition-label"
                className="pt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs"
              >
                <span className="font-bold text-[#F04E23]">
                  {trainingAdjustment.dayLabel}
                </span>
                <span className={ALBA_CLASSES.textMuted} aria-hidden="true">
                  ·
                </span>
                <span className={`font-mono-num font-semibold ${ALBA_CLASSES.textPrimary}`}>
                  {trainingAdjustment.carbDeltaG > 0
                    ? `+${trainingAdjustment.carbDeltaG} g carbos (${trainingAdjustment.carbDeltaPct > 0 ? '+' : ''}${trainingAdjustment.carbDeltaPct}%)`
                    : trainingAdjustment.carbDeltaG < 0
                    ? `${trainingAdjustment.carbDeltaG} g carbos (${trainingAdjustment.carbDeltaPct}%)`
                    : 'Base protegida'}
                </span>
                <span className={ALBA_CLASSES.textMuted} aria-hidden="true">
                  ·
                </span>
                <span className={ALBA_CLASSES.textMuted}>
                  Proteína constante ({trainingAdjustment.adjustedPlan.proteinG} g)
                </span>
              </div>
            )}
          </div>

          {hasAccess && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button
                variant="primary"
                data-testid="open-food-scanner-btn"
                leftIcon={<Camera className="w-4 h-4" />}
                onClick={() => openScannerWindow(scannerReturnLabel || 'Nutrición')}
              >
                Alba Food Scanner
              </Button>
              <Button
                variant="secondary"
                onClick={() => {
                  setErrorMsg('');
                  setAgeInput(profile.age ? String(profile.age) : '26');
                  setSexInput(profile.sex || '');
                  setEditingParams((v) => !v);
                }}
              >
                {profile.age ? `${profile.age} años · Editar` : 'Configurar edad'}
              </Button>
            </div>
          )}
        </div>

        {!hasAccess ? (
          <div className="pt-5 border-t border-[var(--alba-hairline)] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className={`text-xs sm:text-sm ${ALBA_CLASSES.textMuted} space-y-1 max-w-xl leading-relaxed`}>
              <p className={`font-semibold ${ALBA_CLASSES.textPrimary}`}>
                Disponible para miembros Pro y Elite
              </p>
              <p>
                Activa Pro por ${priceLabel}/mes o escanea gratis el QR oficial de Alba Fitness en recepción para desbloquear tu calculadora de macros, Alba Food Scanner y planes de alimentación personalizados.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <Button
                variant="dark"
                leftIcon={<QrCode className="w-4 h-4" />}
                onClick={() => onOpenMembership('qr')}
              >
                Escanear QR Elite
              </Button>
              <Button
                variant="primary"
                leftIcon={<Sparkles className="w-4 h-4" />}
                onClick={() => onOpenMembership('pro')}
              >
                Activar Pro ${priceLabel}/mes
              </Button>
            </div>
          </div>
        ) : (
          <>
            {(editingParams || !profile.age) && (
              <form
                onSubmit={handleSaveParams}
                className="pt-4 border-t border-[var(--alba-hairline)] grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
              >
                <div className="sm:col-span-4">
                  <label className={`block text-xs font-semibold ${ALBA_CLASSES.textMuted} mb-1.5`}>
                    Tu edad (años)
                  </label>
                  <input
                    type="number"
                    required
                    min={SCHEMA_BOUNDS.MIN_AGE}
                    max={SCHEMA_BOUNDS.MAX_AGE}
                    value={ageInput}
                    onChange={(e) => setAgeInput(e.target.value)}
                    className="w-full min-h-[48px] rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-sm font-mono-num text-[var(--alba-ink)]"
                  />
                </div>
                <div className="sm:col-span-5">
                  <label className={`block text-xs font-semibold ${ALBA_CLASSES.textMuted} mb-1.5`}>
                    Referencia metabólica (opcional)
                  </label>
                  <select
                    value={sexInput}
                    onChange={(e) => setSexInput(e.target.value as BiologicalSex | '')}
                    className="w-full min-h-[48px] rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-sm text-[var(--alba-ink)]"
                  >
                    <option value="">Promedio general</option>
                    <option value="male">Masculino</option>
                    <option value="female">Femenino</option>
                  </select>
                </div>
                <div className="sm:col-span-3">
                  <Button type="submit" fullWidth disabled={savingParams}>
                    {savingParams ? 'Guardando...' : 'Calcular macros'}
                  </Button>
                </div>
                {errorMsg && (
                  <p className="sm:col-span-12 text-xs font-semibold text-red-600 dark:text-red-400">
                    {errorMsg}
                  </p>
                )}
              </form>
            )}

            {!latestWeight || !plan ? (
              <div className={`pt-4 border-t border-dashed border-[var(--alba-hairline-strong)] text-xs sm:text-sm ${ALBA_CLASSES.textMuted} leading-relaxed`}>
                {!latestWeight && !profile.age
                  ? 'Registra tu peso corporal en Progreso y guarda tu edad para calcular tus objetivos de calorías y macros diarios (puedes abrir Alba Food Scanner arriba desde ahora).'
                  : !latestWeight
                  ? 'Registra al menos un pesaje corporal en Progreso para calcular tus gramos diarios de proteína, carbohidratos y grasas.'
                  : 'Configura tu edad arriba para activar tu cálculo personalizado de macros y dietas.'}
              </div>
            ) : (
              <div className="space-y-5 pt-4 border-t border-[var(--alba-hairline)]">
                {/* Cal AI–Style Animated Calorie & 3 Macro Rings right inside the Daily Summary */}
                <AnimatedMacroRings
                  userId={profile.uid}
                  dateKey={todayDateKey}
                  consumedCalories={todayConsumed.caloriesKcal}
                  targetCalories={plan.targetCalories}
                  consumedProteinG={todayConsumed.proteinG}
                  targetProteinG={plan.proteinG}
                  consumedCarbsG={todayConsumed.carbsG}
                  targetCarbsG={plan.carbsG}
                  consumedFatG={todayConsumed.fatG}
                  targetFatG={plan.fatG}
                  consumedFiberG={todayConsumed.fiberG}
                  targetFiberG={plan.fiberG}
                />

                {/* 3-Column Macro Targets + Ratio Distribution */}
                <div className="grid grid-cols-3 gap-3 sm:gap-5">
                  <div className="min-w-0">
                    <p className={`text-xs font-semibold ${ALBA_CLASSES.textMuted}`}>Proteínas</p>
                    <p className={`mt-1 font-display text-lg sm:text-2xl font-extrabold font-mono-num ${ALBA_CLASSES.textPrimary}`}>
                      {plan.proteinG} g
                    </p>
                    <p className="mt-0.5 text-xs font-mono-num text-emerald-600 dark:text-emerald-400">
                      {plan.proteinPct}% · {plan.proteinPerKg} g/kg
                    </p>
                  </div>

                  <div className="min-w-0">
                    <p className={`text-xs font-semibold ${ALBA_CLASSES.textMuted}`}>Carbos</p>
                    <p className={`mt-1 font-display text-lg sm:text-2xl font-extrabold font-mono-num ${ALBA_CLASSES.textPrimary}`}>
                      {plan.carbsG} g
                    </p>
                    <p className="mt-0.5 text-xs font-mono-num text-[#F04E23]">
                      {plan.carbsPct}% · Energía
                    </p>
                  </div>

                  <div className="min-w-0">
                    <p className={`text-xs font-semibold ${ALBA_CLASSES.textMuted}`}>Grasas</p>
                    <p className={`mt-1 font-display text-lg sm:text-2xl font-extrabold font-mono-num ${ALBA_CLASSES.textPrimary}`}>
                      {plan.fatG} g
                    </p>
                    <p className="mt-0.5 text-xs font-mono-num text-sky-600 dark:text-sky-400">
                      {plan.fatPct}% · Hormonal
                    </p>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div className="h-2 w-full rounded-full overflow-hidden flex">
                    <div
                      className="h-full bg-emerald-500"
                      style={{ width: `${plan.proteinPct}%` }}
                    />
                    <div
                      className="h-full bg-[#F04E23]"
                      style={{ width: `${plan.carbsPct}%` }}
                    />
                    <div
                      className="h-full bg-sky-500"
                      style={{ width: `${plan.fatPct}%` }}
                    />
                  </div>
                  <p className={`text-xs sm:text-sm ${ALBA_CLASSES.textMuted} leading-relaxed`}>
                    <strong className={ALBA_CLASSES.textPrimary}>
                      {plan.goalStrategyTitle}:
                    </strong>{' '}
                    {plan.goalStrategyNote}
                  </p>
                  {(plan.usedFallbackHeight || plan.usedNeutralSex) && (
                    <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>
                      Parámetros: {latestWeight.weightKg.toFixed(1)} kg · {profile.age} años
                      {plan.usedFallbackHeight
                        ? ' · Estatura ref. 170 cm (añade tu estatura en IMC para mayor precisión)'
                        : ` · ${profile.heightCm} cm`}
                      {plan.usedNeutralSex ? ' · Referencia metabólica promedio' : ''}
                    </p>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </Card>

      {/* Lightweight Confetti Milestone Badge (1st meal, 3-day, 7-day streaks) */}
      {hasAccess && activeMilestoneBadge && (
        <LightConfettiBadge
          badge={activeMilestoneBadge}
          onDismiss={() => setActiveMilestoneBadge(null)}
        />
      )}

      {/* 2. PESTAÑAS TIPO CHEVRON — Accesos rápidos de 1 toque + acordeones accesibles */}
      {hasAccess && (
        <div className="space-y-3" data-testid="nutrition-chevron-tabs">
          <div
            data-testid="nutrition-quick-shortcuts"
            className="grid grid-cols-2 sm:grid-cols-4 gap-2"
          >
            <button
              type="button"
              onClick={() => openScannerWindow(scannerReturnLabel || 'Nutrición')}
              className="min-h-[46px] px-3 py-2 rounded-[var(--alba-radius-md)] border border-[#F04E23]/40 bg-[#F04E23]/10 text-xs font-bold text-[#F04E23] hover:bg-[#F04E23] hover:text-white transition-colors inline-flex items-center justify-center gap-1.5"
            >
              <Camera className="w-4 h-4 shrink-0" />
              <span>Escáner / OCR</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setOpenChevrons((prev) => ({ ...prev, planner: true }));
                document
                  .querySelector('[data-testid="nutrition-tab-planner"]')
                  ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
              }}
              className="min-h-[46px] px-3 py-2 rounded-[var(--alba-radius-md)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] text-xs font-semibold text-[var(--alba-ink)] hover:border-[#F04E23]/50 hover:text-[#F04E23] transition-colors inline-flex items-center justify-center gap-1.5"
            >
              <CalendarDays className="w-4 h-4 shrink-0 text-[#F04E23]" />
              <span>Plan semanal</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setOpenChevrons((prev) => ({ ...prev, week: true }));
                document
                  .querySelector('[data-testid="nutrition-tab-week"]')
                  ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
              }}
              className="min-h-[46px] px-3 py-2 rounded-[var(--alba-radius-md)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] text-xs font-semibold text-[var(--alba-ink)] hover:border-[#F04E23]/50 hover:text-[#F04E23] transition-colors inline-flex items-center justify-center gap-1.5"
            >
              <TrendingUp className="w-4 h-4 shrink-0 text-emerald-500" />
              <span>Resumen 7 días</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setOpenChevrons((prev) => ({ ...prev, hydration: true }));
              }}
              className="min-h-[46px] px-3 py-2 rounded-[var(--alba-radius-md)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] text-xs font-semibold text-[var(--alba-ink)] hover:border-sky-500/60 hover:text-sky-500 transition-colors inline-flex items-center justify-center gap-1.5"
            >
              <Droplets className="w-4 h-4 shrink-0 text-sky-500" />
              <span>Hidratación</span>
            </button>
          </div>

          <div className="flex items-center justify-between gap-3 px-1">
            <h2 className={`font-display text-sm sm:text-base font-bold ${ALBA_CLASSES.textPrimary}`}>
              Secciones de nutrición
            </h2>
            <button
              type="button"
              data-testid="nutrition-toggle-all-chevrons"
              onClick={handleToggleAllChevrons}
              className={`min-h-[44px] px-3 rounded-[var(--alba-radius-sm)] text-xs font-semibold ${ALBA_CLASSES.textMuted} hover:text-[#F04E23] transition-colors cursor-pointer`}
            >
              {anyChevronOpen ? 'Contraer todo' : 'Expandir todo'}
            </button>
          </div>

          {/* Chevron 1: Puntuación amable de hoy */}
          <NutritionChevronSection
            id="score"
            title="Balance y puntuación del día"
            summary={
              todayGentleScore.hasData
                ? `${todayGentleScore.score}/100 · ${todayGentleScore.statusLabel}`
                : 'Sin registros hoy'
            }
            subtitle="Seguimiento diario sin penalizaciones"
            icon={<HeartPulse className="w-5 h-5" />}
            isOpen={openChevrons.score}
            onToggle={() => toggleChevron('score')}
          >
            <GentleDailyScoreCard
              compact
              score={todayGentleScore}
              title="Puntuación amable de hoy"
            />
          </NutritionChevronSection>

          {/* Chevron 2: Nutrición para tu entrenamiento (cuando el ajuste de entrenamiento está activo) */}
          {trainingAdjustment && trainingAdjustment.enabled && (
            <NutritionChevronSection
              id="training"
              title="Nutrición para tu entrenamiento"
              summary={trainingAdjustment.dayLabel}
              subtitle="Energía y recuperación según tu sesión"
              icon={<Dumbbell className="w-5 h-5" />}
              isOpen={openChevrons.training}
              onToggle={() => toggleChevron('training')}
            >
              <TrainingFuelingCard
                adjustment={trainingAdjustment}
                onOpenSettings={onOpenNutritionSettings}
              />
            </NutritionChevronSection>
          )}

          {/* Chevron 3: Hidratación diaria, compañero Alba y calibración por tendencia */}
          {plan && (
            <NutritionChevronSection
              id="hydration"
              title="Hidratación diaria y balance"
              summary={`${(todayWaterMl / 1000).toFixed(1)} / ${plan.waterLiters} L`}
              subtitle={
                adaptiveCalibration?.hasEnoughData
                  ? adaptiveCalibration.statusLabel
                  : 'Agua y seguimiento'
              }
              icon={<Droplets className="w-5 h-5" />}
              isOpen={openChevrons.hydration}
              onToggle={() => toggleChevron('hydration')}
            >
              <div className="space-y-4">
                <AnimatedWaterVessel
                  userId={profile.uid}
                  dateKey={todayDateKey}
                  loggedMl={todayWaterMl}
                  targetMl={waterTargetMl}
                  onUpdateWaterMl={handleUpdateTodayWater}
                />

                <NutritionMascotCompanion
                  ownerId="nutrition-home"
                  allow3D={!scannerModalOpen}
                  reachedProtein={plan.proteinG > 0 && todayConsumed.proteinG >= plan.proteinG}
                  reachedFiber={plan.fiberG > 0 && todayConsumed.fiberG >= plan.fiberG}
                  reachedWater={todayWaterMl >= waterTargetMl}
                  hasLoggedToday={todayConsumed.mealsCount > 0 || todayWaterMl > 0}
                  gentleScore={todayGentleScore.score}
                />

                {adaptiveCalibration && (
                  <div
                    className={`rounded-[var(--alba-radius-md)] border px-4 py-3 text-xs ${
                      adaptiveCalibration.status === 'adjust_down' ||
                      adaptiveCalibration.status === 'adjust_up'
                        ? 'border-[#F04E23]/35 bg-[#F04E23]/[0.07] text-[var(--alba-ink)]'
                        : 'border-[var(--alba-hairline)] bg-[var(--alba-surface)] text-[var(--alba-ink-muted)]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className={`font-semibold ${ALBA_CLASSES.textPrimary}`}>
                        Calibración por tendencia de peso · {adaptiveCalibration.statusLabel}
                      </span>
                      {adaptiveCalibration.hasEnoughData &&
                        adaptiveCalibration.suggestedDeltaKcal !== 0 && (
                          <span className="font-mono-num font-bold text-[#F04E23]">
                            Objetivo ajustado: {adaptiveCalibration.adjustedTargetCalories} kcal
                          </span>
                        )}
                    </div>
                    <p className="mt-1 leading-relaxed">{adaptiveCalibration.rationale}</p>
                  </div>
                )}
              </div>
            </NutritionChevronSection>
          )}

          {/* Chevron 4: Micronutrientes, suplementos y ayuno */}
          <NutritionChevronSection
            id="extras"
            title="Micronutrientes, suplementos y ayuno"
            summary={`${todayFoodItems.length} ${
              todayFoodItems.length === 1 ? 'alimento hoy' : 'alimentos hoy'
            }`}
            subtitle="Hierro, Vit. D, Mg · Herramientas opcionales"
            icon={<Sparkles className="w-5 h-5" />}
            isOpen={openChevrons.extras}
            onToggle={() => toggleChevron('extras')}
          >
            <NutritionExtrasSection
              userId={profile.uid}
              dateKey={todayDateKey}
              todayFoodItems={todayFoodItems}
              sex={profile.sex}
              referenceDate={referenceDate}
            />
          </NutritionChevronSection>

          {/* Chevron 5: Menú diario sugerido */}
          {activeProposal && (
            <NutritionChevronSection
              id="menu"
              title="Menú diario sugerido"
              summary={`${DIET_STYLE_LABELS[dietStyle]} · ${activeProposal.meals.length} comidas`}
              subtitle={activeProposal.title}
              icon={<Utensils className="w-5 h-5" />}
              isOpen={openChevrons.menu}
              onToggle={() => toggleChevron('menu')}
            >
              <Card padding="none" className="overflow-hidden">
                <div className="p-4 sm:p-5 space-y-4 border-b border-[var(--alba-hairline)]">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <h4 className={`font-display text-base sm:text-lg font-bold ${ALBA_CLASSES.textPrimary}`}>
                        {activeProposal.title}
                      </h4>
                      <p className={`text-xs sm:text-sm ${ALBA_CLASSES.textMuted}`}>
                        {activeProposal.subtitle}
                      </p>
                    </div>

                    <div className="flex items-center gap-1 p-1 rounded-[var(--alba-radius-md)] bg-[var(--alba-surface-subtle)] border border-[var(--alba-hairline)] overflow-x-auto no-scrollbar shrink-0">
                      {(['omnivora', 'saciedad', 'vegetariana'] as const).map((style) => (
                        <button
                          key={style}
                          type="button"
                          onClick={() => setDietStyle(style)}
                          className={`min-h-[48px] px-3.5 rounded-[var(--alba-radius-sm)] text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                            dietStyle === style
                              ? 'bg-[var(--alba-surface)] text-[var(--alba-ink)] shadow-xs'
                              : `${ALBA_CLASSES.textMuted} hover:text-[var(--alba-ink)]`
                          }`}
                        >
                          {DIET_STYLE_LABELS[style]}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="divide-y divide-[var(--alba-hairline)]">
                  {activeProposal.meals.map((meal) => (
                    <ListItem
                      key={meal.slot}
                      wrapSubtitle
                      leading={<Utensils className="w-4 h-4 text-[#F04E23]" />}
                      title={
                        <>
                          <span className="text-[#F04E23]">{meal.timing}</span> · {meal.title}
                        </>
                      }
                      subtitle={meal.portions}
                      trailing={
                        <div className="text-right font-mono-num shrink-0">
                          <p className={`text-sm font-bold ${ALBA_CLASSES.textPrimary}`}>
                            ~{meal.kcal} kcal
                          </p>
                          <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>
                            P{meal.proteinG} · C{meal.carbsG} · G{meal.fatG}
                          </p>
                        </div>
                      }
                    />
                  ))}
                </div>

                <div className={`px-4 sm:px-5 py-3.5 border-t border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)]/50 text-xs ${ALBA_CLASSES.textMuted} leading-relaxed`}>
                  {activeProposal.swapTip} Valores orientativos para entrenamiento fitness; consulta a un nutricionista clínico si tienes condiciones médicas específicas.
                </div>
              </Card>
            </NutritionChevronSection>
          )}

          {/* Chevron 6: Resumen semanal (7 días) */}
          <NutritionChevronSection
            id="week"
            title="Resumen semanal (7 días)"
            summary={`${weeklySummary.loggedDaysCount}/7 días`}
            subtitle={
              weeklySummary.loggedDaysCount > 0
                ? `Prom. ${weeklySummary.avgCaloriesKcal} kcal/día`
                : 'Sin registros esta semana'
            }
            icon={<TrendingUp className="w-5 h-5" />}
            isOpen={openChevrons.week}
            onToggle={() => toggleChevron('week')}
            triggerTestId="nutrition-tab-week"
          >
            <WeeklyNutritionSummaryCard
              summary={weeklySummary}
              onOpenScanner={() => openScannerWindow('Resumen semanal')}
            />
          </NutritionChevronSection>

          {/* Chevron 7: Planificador semanal y lista de compras */}
          <NutritionChevronSection
            id="planner"
            title="Planificador semanal y lista de compras"
            summary="7 días"
            subtitle="Menú editable y compras del supermercado"
            icon={<CalendarDays className="w-5 h-5" />}
            isOpen={openChevrons.planner}
            onToggle={() => toggleChevron('planner')}
            triggerTestId="nutrition-tab-planner"
          >
            <WeeklyMealPlannerView
              userId={profile.uid}
              basePlan={basePlan}
              routines={routines}
              attendanceLogs={attendanceLogs}
              trainingNutritionEnabled={trainingNutritionEnabled}
              referenceDate={referenceDate}
              onLogPlannedMeal={handleLogPlannedMeal}
            />
          </NutritionChevronSection>
        </div>
      )}

      {/* 3. ALBA FOOD SCANNER EN VENTANA APARTE CON RETORNO AL CONTEXTO PREVIO */}
      <AlbaFoodScannerWindow
        open={scannerModalOpen}
        hasAccess={hasAccess}
        returnLabel={resolvedReturnLabel}
        onReturn={closeScannerWindow}
      >
        {hasAccess ? (
          <Suspense
            fallback={<SectionSkeleton variant="card" label="Cargando Alba Food Scanner" />}
          >
            <AlbaFoodScanner
              userId={profile.uid}
              plan={plan}
              goal={profile.goal}
              weightKg={latestWeight?.weightKg ?? null}
              trainingAdjustment={trainingAdjustment}
            />
          </Suspense>
        ) : (
          <div className="space-y-4 py-2">
            <p className={`text-xs sm:text-sm ${ALBA_CLASSES.textMuted} leading-relaxed`}>
              Activa Pro (${priceLabel}/mes) o escanea el QR Elite en recepción para usar el escáner nutricional de fotos, códigos de barras y registro diario.
            </p>
            <div className="flex flex-wrap gap-2.5">
              <Button
                variant="dark"
                className="flex-1"
                onClick={() => {
                  closeScannerWindow();
                  onOpenMembership('qr');
                }}
              >
                Escanear QR Elite
              </Button>
              <Button
                variant="primary"
                className="flex-1"
                onClick={() => {
                  closeScannerWindow();
                  onOpenMembership('pro');
                }}
              >
                Activar Pro
              </Button>
            </div>
          </div>
        )}
      </AlbaFoodScannerWindow>
    </div>
  );
};

