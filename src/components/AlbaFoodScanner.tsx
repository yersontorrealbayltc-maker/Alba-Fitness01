import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Barcode,
  Bookmark,
  BookmarkPlus,
  Camera,
  Check,
  Database,
  Droplets,
  History,
  ImagePlus,
  Loader2,
  Minus,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react';
import { ALBA_CLASSES } from '../design/tokens';
import { useLightModeSettings } from '../utils/lightModePreference';
import { Button, Card } from './ui';
import {
  FoodBreakdownChevronList,
  MealChevronBreakdownCard,
  type StagedFoodRow,
} from './nutrition/FoodBreakdownChevronList';
import { QuickFoodEntryBar } from './nutrition/QuickFoodEntryBar';
import { CopyMealModal } from './nutrition/CopyMealModal';
import { PhotoHiddenIngredientsBar } from './nutrition/PhotoHiddenIngredientsBar';
import { NutritionLabelScannerPanel } from './nutrition/NutritionLabelScannerPanel';
import { MealSportsGoalAnalysisCard } from './nutrition/MealSportsGoalAnalysisCard';
import {
  CalzScannedPhotoHeader,
  CalzStyleFoodScanOverlay,
} from './nutrition/CalzStyleFoodScanOverlay';
import { GuidedCaptureReferenceBar } from './nutrition/GuidedCaptureReferenceBar';
import {
  AnimatedWaterVessel,
  LightConfettiBadge,
} from './nutrition/NutritionMotionWidgets';
import { useReducedMotionPreference } from '../hooks/useReducedMotionPreference';
import {
  markMilestoneBadgeEarned,
  resolveNewlyEarnedNutritionBadge,
  triggerLightHaptic,
  type NutritionMilestoneBadge,
} from '../utils/nutritionMotionEngine';
import {
  buildClonedNutritionLogPayload,
  buildHiddenIngredientStagedRow,
  catalogEntryToStagedFoodRow,
  foodItemsToStagedRows,
  getPreviousLoggedDaySummary,
  parseNaturalFoodPhrase,
  type PhotoHiddenIngredientKey,
  type PreviousDayCopySummary,
  type RecentSlotMealItem,
} from '../utils/quickFoodLogger';
import { computeDailyGentleNutritionScore } from '../utils/weeklyNutritionEngine';
import type {
  FitnessGoal,
  FoodNutritionItem,
  FoodSourceType,
  MealSlotType,
  NutritionLog,
} from '../types';
import type { TrainingAdjustedNutritionResult } from '../utils/trainingNutritionEngine';
import {
  evaluateMealAgainstGoalAndSport,
  type MealTimingContext,
} from '../../shared/foodScannerBrain';
import { buildClientSportContext } from '../foodScanner/foodScannerCoreClient';
import {
  compressFoodPhotoForMobile,
  createObjectUrlRegistry,
} from '../foodScanner/foodScannerEngineClient';
import { getTodayKey } from '../utils/fitnessUtils';
import {
  enqueueOfflinePhoto,
  getLearnedCorrectionCandidate,
  getUserFrequentFoods,
  readOfflinePhotoQueue,
  readPersonalLearningConsent,
  readSavedPersonalCalibration,
  recordUserMealLearning,
  removeOfflinePhoto,
  savePersonalCalibration,
  setPersonalLearningConsent,
  type OfflineQueuedPhoto,
} from '../utils/foodScannerLocalState';
import {
  validateFoodPhotoQuality,
  type FoodPhotoQualityReport,
} from '../utils/imageQualityValidator';
import {
  computeDailyNutritionTotals,
  computeHydrationProgress,
  NutritionPlan,
  scaleNutritionByGrams,
} from '../utils/nutritionPlanner';
import { uploadMediaWithFallback } from '../utils/storageUpload';
import {
  analyzeFoodPhoto,
  deleteNutritionLogEntry,
  fetchFoodScannerStatus,
  lookupNutritionBarcode,
  OfflineAnalysisError,
  saveNutritionLogEntry,
  searchNutritionFood,
  type FoodAnalysisDegradedReason,
  type ServerAiStatus,
  type ServerFoodCandidate,
  subscribeNutritionLogs,
  updateNutritionLogEntry,
} from '../services/nutritionService';
import {
  ALBA_FOOD_CATALOG,
  ALBA_FOOD_CATALOG_COOKING_NOTE,
  ALBA_FOOD_CATALOG_DISCLAIMER,
  ALBA_FOOD_CATALOG_SPICES_NOTE,
  ALBA_FOOD_CATEGORY_SUMMARY,
  type FoodCatalogCategory,
  findPreparationVariantsForFood,
  normalizeFoodKey,
  searchAlbaCatalogFoods,
} from '../../shared/foodCatalog';
import {
  COOKING_METHOD_LABELS,
  PREPARATION_CONTEXT_LABELS,
} from '../../shared/nutritionShared';
import {
  convertGramsToVolumeMl,
  cookingMethodToPreparationState,
  preparationStateToCookingMethod,
  sumDeterministicMealNutrition,
  type FoodPreparationState,
  type PortionUnit,
  type ValueOrigin,
  type VisualCalibrationReference,
} from '../../shared/portionEstimationEngine';

interface AlbaFoodScannerProps {
  userId: string;
  plan?: NutritionPlan | null;
  goal?: FitnessGoal;
  weightKg?: number | null;
  trainingAdjustment?: TrainingAdjustedNutritionResult | null;
}

type ScannerMode = 'photo' | 'barcode' | 'search' | 'saved' | 'history';

interface SavedMealTemplate {
  id: string;
  title: string;
  defaultSlot: MealSlotType;
  items: FoodNutritionItem[];
  totalCalories: number;
  totalProteinG: number;
  totalCarbsG: number;
  totalFatG: number;
  createdAtIso: string;
}

const HYDRATION_SYNC_EVENT = 'alba:hydration-updated';

function getWaterStorageKey(userId: string, dateKey: string): string {
  return `alba_water_${userId || 'local'}_${dateKey}`;
}

function getSavedMealsStorageKey(userId: string): string {
  return `alba_saved_meals_${userId || 'local'}`;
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

function readSavedMealTemplates(userId: string): SavedMealTemplate[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(getSavedMealsStorageKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (entry): entry is SavedMealTemplate =>
        Boolean(entry && typeof entry.id === 'string' && typeof entry.title === 'string' && Array.isArray(entry.items))
    );
  } catch {
    return [];
  }
}

type AnalysisStage = 'idle' | 'preparing' | 'analyzing' | 'calculating';

interface DegradedPhotoState {
  reason: FoodAnalysisDegradedReason;
  message: string;
  quotaExhaustedKind?: 'daily' | 'minute';
  remainingToday?: number;
  dailyLimit?: number;
  resetsAtIso?: string;
}

const ANALYSIS_STAGE_LABELS: Record<Exclude<AnalysisStage, 'idle'>, string> = {
  preparing: 'Preparando foto',
  analyzing: 'Analizando alimentos',
  calculating: 'Calculando nutrientes',
};

const MEAL_SLOT_LABELS: Record<MealSlotType, string> = {
  desayuno: 'Desayuno',
  almuerzo: 'Almuerzo',
  cena: 'Cena',
  snack: 'Snack / Post-entreno',
};

function sourceBadgeLabel(source: FoodSourceType): {
  label: string;
  className: string;
} {
  switch (source) {
    case 'usda_fdc':
      return {
        label: 'Base verificada · USDA FDC',
        className: 'bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/20',
      };
    case 'open_food_facts':
      return {
        label: 'Base verificada · Open Food Facts',
        className: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20',
      };
    case 'alba_catalog':
      return {
        label: 'Base orientativa · Alba Fitness',
        className: 'bg-[#F04E23]/10 text-[#F04E23] border-[#F04E23]/25',
      };
    case 'gemini_visual_estimate':
      return {
        label: 'Estimación visual (IA)',
        className: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20',
      };
    case 'user_adjusted':
    default:
      return {
        label: 'Ajuste manual del usuario',
        className: 'bg-zinc-500/10 text-zinc-700 dark:text-zinc-300 border-zinc-500/20',
      };
  }
}

export const AlbaFoodScanner: React.FC<AlbaFoodScannerProps> = ({
  userId,
  plan,
  goal,
  weightKg,
  trainingAdjustment,
}) => {
  const [mode, setMode] = useState<ScannerMode>('photo');
  const [status, setStatus] = useState<ServerAiStatus | null>(null);
  const [selectedMealTiming, setSelectedMealTiming] = useState<MealTimingContext | undefined>(
    undefined
  );

  // Photo AI analysis state
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const secondaryPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const stagedPanelRef = useRef<HTMLDivElement | null>(null);
  const analysisAbortRef = useRef<AbortController | null>(null);
  const objectUrlRegistryRef = useRef(createObjectUrlRegistry());
  const [photoPreviewDataUrl, setPhotoPreviewDataUrl] = useState('');
  const [secondaryPhotoPreview, setSecondaryPhotoPreview] = useState<string | null>(null);
  const [calibration, setCalibration] = useState<VisualCalibrationReference>(
    () => readSavedPersonalCalibration(userId) || { kind: 'none' }
  );
  const [imageQuality, setImageQuality] = useState<FoodPhotoQualityReport | null>(null);
  const [personalLearningAuthorized, setPersonalLearningAuthorized] = useState<boolean>(() =>
    readPersonalLearningConsent(userId)
  );
  const [photoHint, setPhotoHint] = useState('');
  const [analyzingPhoto, setAnalyzingPhoto] = useState(false);
  const [analysisStage, setAnalysisStage] = useState<AnalysisStage>('idle');
  const [compressionError, setCompressionError] = useState('');
  const [degradedState, setDegradedState] = useState<DegradedPhotoState | null>(null);
  const [offlineQueue, setOfflineQueue] = useState<OfflineQueuedPhoto[]>(() =>
    readOfflinePhotoQueue(userId)
  );
  const [offlineNotice, setOfflineNotice] = useState('');
  const [frequentFoods, setFrequentFoods] = useState(() => getUserFrequentFoods(userId, 8));

  // Barcode scanner state
  const [barcodeInput, setBarcodeInput] = useState('');
  const [lookingUpBarcode, setLookingUpBarcode] = useState(false);
  const [cameraBarcodeOpen, setCameraBarcodeOpen] = useState(false);
  const barcodeScannerRef = useRef<{ stop: () => Promise<void> } | null>(null);

  // Text search & built-in 286-food catalog state
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<FoodCatalogCategory | 'ALL'>('ALL');
  const { listPageSize } = useLightModeSettings();
  const [showAllCatalogItems, setShowAllCatalogItems] = useState(false);
  const [searchingFood, setSearchingFood] = useState(false);
  const [searchResults, setSearchResults] = useState<ServerFoodCandidate[]>([]);
  const [searchWarnings, setSearchWarnings] = useState<string[]>([]);

  // Staged confirmation state (explicit review before saving — supports 50+ ingredients)
  const [stagedTitle, setStagedTitle] = useState('');
  const [stagedMethod, setStagedMethod] = useState<'photo_ai' | 'barcode' | 'text_search' | 'manual'>('photo_ai');
  const [stagedSlot, setStagedSlot] = useState<MealSlotType>('almuerzo');
  const [stagedNotes, setStagedNotes] = useState('');
  const [stagedItems, setStagedItems] = useState<StagedFoodRow[]>([]);
  const [expandedStagedIds, setExpandedStagedIds] = useState<Record<string, boolean>>({});
  const [expandedMealIds, setExpandedMealIds] = useState<Record<string, boolean>>({});
  const [stagedNotice, setStagedNotice] = useState('');
  const [stagedFilterQuery, setStagedFilterQuery] = useState('');
  const [copyModalMode, setCopyModalMode] = useState<'meal' | 'previous_day' | null>(null);
  const [copyingMeal, setCopyingMeal] = useState(false);
  const [photoHiddenPromptDismissed, setPhotoHiddenPromptDismissed] = useState(false);
  const [addedPhotoHiddenKeys, setAddedPhotoHiddenKeys] = useState<PhotoHiddenIngredientKey[]>([]);
  const [inlineCatalogOpen, setInlineCatalogOpen] = useState(false);
  const [inlineCatalogQuery, setInlineCatalogQuery] = useState('');

  // Saving, Water & Saved Meal Templates
  const reducedMotion = useReducedMotionPreference();
  const [editingLogId, setEditingLogId] = useState<string | null>(null);
  const [editingLogDateKey, setEditingLogDateKey] = useState<string | null>(null);
  const [savingLog, setSavingLog] = useState(false);
  const [deletingLogId, setDeletingLogId] = useState<string | null>(null);
  const [logs, setLogs] = useState<NutritionLog[]>([]);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [recentlySavedMeal, setRecentlySavedMeal] = useState<{
    title: string;
    slot: MealSlotType;
    calories: number;
  } | null>(null);
  const [activeMilestoneBadge, setActiveMilestoneBadge] =
    useState<NutritionMilestoneBadge | null>(null);

  const todayKey = getTodayKey();
  const [waterMl, setWaterMl] = useState<number>(() => readStoredWaterMl(userId, todayKey));
  const [savedMeals, setSavedMeals] = useState<SavedMealTemplate[]>(() =>
    readSavedMealTemplates(userId)
  );

  useEffect(() => {
    setWaterMl(readStoredWaterMl(userId, todayKey));
    setSavedMeals(readSavedMealTemplates(userId));
    setOfflineQueue(readOfflinePhotoQueue(userId));
    setFrequentFoods(getUserFrequentFoods(userId, 8));
    setPersonalLearningAuthorized(readPersonalLearningConsent(userId));
    setCalibration(readSavedPersonalCalibration(userId) || { kind: 'none' });
  }, [userId, todayKey]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleHydrationSync = (event: Event) => {
      const detail = (event as CustomEvent<{ userId?: string; dateKey?: string; ml?: number }>).detail;
      if (detail && detail.dateKey === todayKey && (!detail.userId || detail.userId === userId)) {
        if (typeof detail.ml === 'number') {
          setWaterMl(Math.max(0, Math.min(12000, Math.round(detail.ml))));
          return;
        }
      }
      setWaterMl(readStoredWaterMl(userId, todayKey));
    };
    const handleStorage = (event: StorageEvent) => {
      if (event.key === getWaterStorageKey(userId, todayKey)) {
        setWaterMl(readStoredWaterMl(userId, todayKey));
      } else if (event.key === getSavedMealsStorageKey(userId)) {
        setSavedMeals(readSavedMealTemplates(userId));
      }
    };
    window.addEventListener(HYDRATION_SYNC_EVENT, handleHydrationSync);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(HYDRATION_SYNC_EVENT, handleHydrationSync);
      window.removeEventListener('storage', handleStorage);
    };
  }, [userId, todayKey]);

  useEffect(() => {
    let active = true;
    fetchFoodScannerStatus()
      .then((res) => {
        if (active) setStatus(res);
      })
      .catch(() => {
        if (active) setStatus(null);
      });
    return () => {
      active = false;
    };
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    return subscribeNutritionLogs(userId, setLogs);
  }, [userId]);

  // MOTOR (Cliente): abort in-flight Vision requests and release managed ObjectURLs on unmount
  useEffect(() => {
    const registry = objectUrlRegistryRef.current;
    return () => {
      if (analysisAbortRef.current) {
        analysisAbortRef.current.abort();
        analysisAbortRef.current = null;
      }
      registry.revokeAll();
    };
  }, []);

  // Clean up camera barcode scanner on unmount or toggle off
  useEffect(() => {
    if (!cameraBarcodeOpen) return;
    let cancelled = false;
    let scannerInstance: import('html5-qrcode').Html5Qrcode | null = null;

    (async () => {
      try {
        const { Html5Qrcode } = await import('html5-qrcode');
        if (cancelled) return;
        const instance = new Html5Qrcode('alba-food-barcode-reader');
        scannerInstance = instance;
        barcodeScannerRef.current = instance;
        await instance.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 240, height: 140 } },
          (decodedText: string) => {
            if (cancelled) return;
            setCameraBarcodeOpen(false);
            setBarcodeInput(decodedText);
            void handleBarcodeLookup(decodedText);
          },
          () => {}
        );
      } catch {
        if (!cancelled) {
          setCameraBarcodeOpen(false);
          setErrorMsg(
            'No pudimos abrir la cámara para el código de barras. Ingresa el número manualmente.'
          );
        }
      }
    })();

    return () => {
      cancelled = true;
      if (scannerInstance) {
        void scannerInstance.stop().catch(() => {});
      }
    };
  }, [cameraBarcodeOpen]);

  const todayLogs = useMemo(
    () => logs.filter((l) => l.dateKey === todayKey),
    [logs, todayKey]
  );

  const todayTotals = useMemo(
    () => computeDailyNutritionTotals(todayLogs),
    [todayLogs]
  );

  const catalogResults = useMemo(
    () =>
      searchAlbaCatalogFoods(searchQuery, {
        category: selectedCategory,
        limit: ALBA_FOOD_CATALOG.length,
      }),
    [searchQuery, selectedCategory]
  );

  const inlineCatalogResults = useMemo(
    () =>
      searchAlbaCatalogFoods(inlineCatalogQuery, {
        limit: 12,
      }),
    [inlineCatalogQuery]
  );

  const visibleStagedItems = useMemo(() => {
    const cleanFilter = stagedFilterQuery.trim().toLowerCase();
    if (!cleanFilter) return stagedItems;
    return stagedItems.filter(
      (item) =>
        item.name.toLowerCase().includes(cleanFilter) ||
        (item.category && item.category.toLowerCase().includes(cleanFilter))
    );
  }, [stagedItems, stagedFilterQuery]);

  const externalSearchResults = useMemo(
    () => searchResults.filter((cand) => cand.source !== 'alba_catalog'),
    [searchResults]
  );

  const stagedTotals = useMemo(() => {
    const det = sumDeterministicMealNutrition(
      stagedItems.map((item) => ({
        grams: item.grams,
        per100gReference:
          item.per100gDb &&
          item.source !== 'gemini_visual_estimate' &&
          item.source !== 'user_adjusted'
            ? item.per100gDb
            : null,
        fallbackValues: {
          caloriesKcal: item.caloriesKcal,
          proteinG: item.proteinG,
          carbsG: item.carbsG,
          fatG: item.fatG,
          saturatedFatG: item.saturatedFatG ?? null,
          fiberG: item.fiberG,
          sodiumMg: item.sodiumMg,
          sugarsG: item.sugarsG,
          micronutrients: item.micronutrients,
        },
      }))
    );
    return {
      caloriesKcal: det.caloriesKcal,
      proteinG: det.proteinG,
      carbsG: det.carbsG,
      fatG: det.fatG,
      saturatedFatG: det.saturatedFatG,
      fiberG: det.fiberG ?? 0,
      unavailableFiberCount: det.unavailableFiberCount,
      sodiumMg: det.sodiumMg,
      sugarsG: det.sugarsG,
      micronutrients: det.micronutrients,
    };
  }, [stagedItems]);

  const liveProjectedDaily = useMemo(() => {
    const editedLog =
      editingLogId && (!editingLogDateKey || editingLogDateKey === todayKey)
        ? todayLogs.find((l) => l.id === editingLogId) || null
        : null;
    const baseCalories = Math.max(0, todayTotals.caloriesKcal - (editedLog?.totalCalories || 0));
    const baseProtein = Math.max(0, todayTotals.proteinG - (editedLog?.totalProteinG || 0));
    const baseCarbs = Math.max(0, todayTotals.carbsG - (editedLog?.totalCarbsG || 0));
    const baseFat = Math.max(0, todayTotals.fatG - (editedLog?.totalFatG || 0));

    const caloriesKcal = Math.round(baseCalories + stagedTotals.caloriesKcal);
    const proteinG = Math.round((baseProtein + stagedTotals.proteinG) * 10) / 10;
    const carbsG = Math.round((baseCarbs + stagedTotals.carbsG) * 10) / 10;
    const fatG = Math.round((baseFat + stagedTotals.fatG) * 10) / 10;
    return {
      caloriesKcal,
      proteinG,
      carbsG,
      fatG,
      caloriesPct: plan?.targetCalories
        ? Math.round((caloriesKcal / Math.max(1, plan.targetCalories)) * 100)
        : null,
      proteinPct: plan?.proteinG
        ? Math.round((proteinG / Math.max(1, plan.proteinG)) * 100)
        : null,
    };
  }, [editingLogId, editingLogDateKey, todayKey, todayLogs, todayTotals, stagedTotals, plan]);

  const clientSportContext = useMemo(
    () =>
      buildClientSportContext({
        goal,
        weightKg,
        trainingAdjustment,
        mealSlot: stagedSlot,
        selectedTiming: selectedMealTiming,
      }),
    [goal, weightKg, trainingAdjustment, stagedSlot, selectedMealTiming]
  );

  const mealSportsEvaluation = useMemo(
    () =>
      stagedItems.length > 0
        ? evaluateMealAgainstGoalAndSport({
            items: stagedItems,
            plan: plan ?? null,
            todayConsumed: todayTotals,
            sportContext: clientSportContext,
          })
        : null,
    [stagedItems, plan, todayTotals, clientSportContext]
  );

  const stageCandidate = (
    candidate: ServerFoodCandidate,
    grams: number,
    method: 'barcode' | 'text_search',
    append = true
  ) => {
    const safeGrams = Math.max(1, Math.min(5000, Math.round(grams || candidate.defaultServingGrams || 100)));
    const scaled = scaleNutritionByGrams(candidate.per100g, safeGrams);
    const preparationAlternatives = findPreparationVariantsForFood(
      {
        id: candidate.id,
        name: candidate.name,
        variantGroup: candidate.variantGroup,
        cookingMethod: candidate.cookingMethod,
        preparationContext: candidate.preparationContext,
      },
      5
    );
    const row: StagedFoodRow = {
      id: `${candidate.id}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      name: candidate.name,
      brand: candidate.brand,
      barcode: candidate.barcode,
      category: candidate.category,
      grams: safeGrams,
      source: candidate.source,
      cookingMethod: candidate.cookingMethod ?? null,
      preparationContext: candidate.preparationContext ?? null,
      preparationAmbiguous: false,
      preparationAlternatives,
      variantGroup: candidate.variantGroup,
      ...(candidate.smallPortionNote ? { smallPortionNote: candidate.smallPortionNote } : {}),
      caloriesKcal: scaled.caloriesKcal,
      proteinG: scaled.proteinG,
      carbsG: scaled.carbsG,
      fatG: scaled.fatG,
      fiberG: scaled.fiberG,
      sodiumMg: scaled.sodiumMg,
      sugarsG: scaled.sugarsG,
      ...(scaled.micronutrients ? { micronutrients: scaled.micronutrients } : {}),
      per100gDb: {
        source: candidate.source,
        ...candidate.per100g,
      },
    };
    setStagedMethod((prev) => (stagedItems.length === 0 ? method : prev));
    if (!stagedTitle.trim() || !append) {
      setStagedTitle(candidate.name);
    }
    const shouldOpenNewRow = !append || stagedItems.length === 0;
    setStagedItems((prev) => (append ? [...prev, row] : [row]));
    if (shouldOpenNewRow) {
      setExpandedStagedIds({ [row.id]: true });
    }
    setSuccessMsg('');
  };

  const handleAddScannedLabelItem = (row: StagedFoodRow) => {
    setStagedMethod((prev) => (stagedItems.length === 0 ? 'manual' : prev));
    if (!stagedTitle.trim()) {
      setStagedTitle(row.name);
    }
    setStagedItems((prev) => [...prev, row]);
    setExpandedStagedIds((prev) => ({ ...prev, [row.id]: true }));
    setErrorMsg('');
    setSuccessMsg('');
  };

  const stageCandidateRef = useRef(stageCandidate);
  stageCandidateRef.current = stageCandidate;

  const quickRegisterCandidateRef = useRef<
    (candidate: ServerFoodCandidate, grams: number) => Promise<void>
  >(async () => {});

  const renderedCatalogRows = useMemo(
    () =>
      (showAllCatalogItems ? catalogResults : catalogResults.slice(0, listPageSize)).map((cand) => {
        const badge = sourceBadgeLabel(cand.source);
        const defaultGrams = cand.defaultServingGrams ?? 100;
        const isSpice = cand.category === 'ESPECIAS Y HIERBAS';
        return (
          <div
            key={cand.id}
            className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
          >
            <div className="min-w-0 space-y-1">
              <p className={`text-sm font-bold ${ALBA_CLASSES.textPrimary}`}>
                {cand.name}
                {cand.category ? (
                  <span className={`font-normal text-xs ${ALBA_CLASSES.textMuted}`}>
                    {' '}
                    · {cand.category}
                  </span>
                ) : null}
              </p>
              <p className={`text-xs font-mono-num ${ALBA_CLASSES.textMuted}`}>
                Por 100g: {cand.per100g.caloriesKcal} kcal · P {cand.per100g.proteinG}g · C{' '}
                {cand.per100g.carbsG}g · G {cand.per100g.fatG}g · Fibra{' '}
                {cand.per100g.fiberG === null ? 'n/d' : `${cand.per100g.fiberG}g`} · Azúcares{' '}
                {cand.per100g.sugarsG}g · Na {cand.per100g.sodiumMg}mg
              </p>
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`inline-block text-xs font-semibold px-2 py-0.5 rounded border ${badge.className}`}
                >
                  {badge.label}
                </span>
                {cand.cookingMethod && (
                  <span className="inline-block text-xs font-semibold px-2 py-0.5 rounded border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] text-[var(--alba-ink-secondary)]">
                    {COOKING_METHOD_LABELS[cand.cookingMethod]}
                  </span>
                )}
                {cand.preparationContext && (
                  <span className="inline-block text-xs font-semibold px-2 py-0.5 rounded border border-[#F04E23]/25 bg-[#F04E23]/10 text-[#F04E23]">
                    {PREPARATION_CONTEXT_LABELS[cand.preparationContext]}
                  </span>
                )}
                {isSpice && (
                  <span className="inline-block text-xs font-semibold px-2 py-0.5 rounded border border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-300">
                    Porción habitual: 1–5 g
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <Button
                variant="dark"
                onClick={() =>
                  stageCandidateRef.current(cand, defaultGrams, 'text_search', true)
                }
                leftIcon={<Plus className="w-4 h-4" />}
                className="shrink-0"
              >
                {`Añadir ${defaultGrams}g`}
              </Button>
              <button
                type="button"
                disabled={savingLog}
                aria-label={`Registrar ${cand.name}`}
                onClick={() => void quickRegisterCandidateRef.current(cand, defaultGrams)}
                className="min-h-[44px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1 disabled:opacity-60 transition-colors shrink-0"
              >
                <Check className="w-3.5 h-3.5" />
                Registrar
              </button>
              {isSpice && (
                <Button
                  variant="secondary"
                  onClick={() => stageCandidateRef.current(cand, 100, 'text_search', true)}
                  className="shrink-0"
                >
                  100g
                </Button>
              )}
            </div>
          </div>
        );
      }),
    [catalogResults, showAllCatalogItems, savingLog, listPageSize]
  );

  const recentAndFavoriteFoods = useMemo(() => {
    const combined: ServerFoodCandidate[] = [];
    const seen = new Set<string>();
    for (const freq of frequentFoods) {
      const key = normalizeFoodKey(freq.name);
      if (seen.has(key)) continue;
      seen.add(key);
      combined.push(freq);
    }
    for (const log of logs.slice(0, 10)) {
      for (const item of log.items || []) {
        const key = normalizeFoodKey(item.name);
        if (!key || seen.has(key)) continue;
        seen.add(key);
        const grams = Math.max(1, item.grams || 100);
        const scale = 100 / grams;
        combined.push({
          id: `recent_${key}`,
          name: item.name,
          category: item.category,
          brand: item.brand,
          source:
            item.source === 'usda_fdc' ||
            item.source === 'open_food_facts' ||
            item.source === 'alba_catalog'
              ? item.source
              : 'alba_catalog',
          defaultServingGrams: grams,
          per100g: {
            caloriesKcal: Math.round((item.caloriesKcal || 0) * scale),
            proteinG: Math.round((item.proteinG || 0) * scale * 10) / 10,
            carbsG: Math.round((item.carbsG || 0) * scale * 10) / 10,
            fatG: Math.round((item.fatG || 0) * scale * 10) / 10,
            fiberG:
              item.fiberG === null || item.fiberG === undefined
                ? null
                : Math.round(item.fiberG * scale * 10) / 10,
            sodiumMg: Math.round((item.sodiumMg || 0) * scale),
            sugarsG: Math.round((item.sugarsG || 0) * scale * 10) / 10,
          },
        });
        if (combined.length >= 6) break;
      }
      if (combined.length >= 6) break;
    }
    return combined.slice(0, 6);
  }, [frequentFoods, logs]);

  const fallbackCatalogSuggestions = useMemo(
    () => searchAlbaCatalogFoods(photoHint.trim(), { limit: 4 }),
    [photoHint]
  );

  const handleCancelPhotoAnalysis = () => {
    if (analysisAbortRef.current) {
      analysisAbortRef.current.abort();
      analysisAbortRef.current = null;
    }
    setAnalyzingPhoto(false);
    setAnalysisStage('idle');
  };

  const handleChangeCalibration = (next: VisualCalibrationReference) => {
    setCalibration(next);
    if (personalLearningAuthorized) {
      savePersonalCalibration(userId, next);
    }
  };

  const handleTogglePersonalLearning = (authorized: boolean) => {
    setPersonalLearningAuthorized(authorized);
    setPersonalLearningConsent(userId, authorized);
    if (authorized) {
      savePersonalCalibration(userId, calibration);
    }
  };

  const handleSecondaryPhotoSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressFoodPhotoForMobile(file);
      setSecondaryPhotoPreview(compressed);
      setCalibration((prev) => ({ ...prev, hasSecondaryPhoto: true }));
    } catch (err) {
      setCompressionError(
        err instanceof Error ? err.message : 'No pudimos preparar la segunda foto.'
      );
    }
  };

  const handleRemoveSecondaryPhoto = () => {
    setSecondaryPhotoPreview(null);
    setCalibration((prev) => ({ ...prev, hasSecondaryPhoto: false }));
  };

  const handlePhotoFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || analyzingPhoto) return;

    setErrorMsg('');
    setSuccessMsg('');
    setCompressionError('');
    setDegradedState(null);
    setOfflineNotice('');
    setImageQuality(null);
    setAnalyzingPhoto(true);
    setAnalysisStage('preparing');
    triggerLightHaptic(reducedMotion);

    // Show instant viewfinder preview before compression finishes (revoked cleanly after compression or error)
    let tempPreviewUrl = '';
    if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      try {
        tempPreviewUrl = objectUrlRegistryRef.current.create(file);
        setPhotoPreviewDataUrl(tempPreviewUrl);
      } catch {
        tempPreviewUrl = '';
      }
    }

    let compressedDataUrl = '';
    try {
      compressedDataUrl = await compressFoodPhotoForMobile(file);
    } catch (err) {
      if (tempPreviewUrl) {
        objectUrlRegistryRef.current.revoke(tempPreviewUrl);
        setPhotoPreviewDataUrl('');
      }
      setAnalyzingPhoto(false);
      setAnalysisStage('idle');
      setCompressionError(
        err instanceof Error
          ? err.message
          : 'No pudimos preparar esa foto. Elige otra imagen en formato JPG, PNG o WebP.'
      );
      return;
    }

    setPhotoPreviewDataUrl(compressedDataUrl);
    if (tempPreviewUrl) {
      objectUrlRegistryRef.current.revoke(tempPreviewUrl);
    }

    const qualityReport = await validateFoodPhotoQuality(compressedDataUrl);
    setImageQuality(qualityReport);

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      const nextQueue = enqueueOfflinePhoto(userId, {
        imageDataUrl: compressedDataUrl,
        hintText: photoHint,
      });
      setOfflineQueue(nextQueue);
      setOfflineNotice('Se analizará cuando vuelvas a tener conexión');
      setAnalyzingPhoto(false);
      setAnalysisStage('idle');
      return;
    }

    await runGeminiAnalysis(compressedDataUrl, photoHint, qualityReport.ok);
  };

  const runGeminiAnalysis = async (
    dataUrl: string,
    hintOverride?: string,
    qualityOkOverride?: boolean
  ) => {
    if (!dataUrl) return;
    const effectiveHint = hintOverride !== undefined ? hintOverride : photoHint;

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      const nextQueue = enqueueOfflinePhoto(userId, {
        imageDataUrl: dataUrl,
        hintText: effectiveHint,
      });
      setOfflineQueue(nextQueue);
      setOfflineNotice('Se analizará cuando vuelvas a tener conexión');
      setAnalyzingPhoto(false);
      setAnalysisStage('idle');
      return;
    }

    if (analysisAbortRef.current) {
      analysisAbortRef.current.abort();
    }
    const controller = new AbortController();
    analysisAbortRef.current = controller;

    setAnalyzingPhoto(true);
    setAnalysisStage('analyzing');
    setErrorMsg('');
    setCompressionError('');
    setDegradedState(null);
    setStagedNotice('');

    const effectiveCalibration: VisualCalibrationReference = {
      ...calibration,
      hasSecondaryPhoto: Boolean(secondaryPhotoPreview),
    };

    try {
      const result = await analyzeFoodPhoto({
        imageDataUrl: dataUrl,
        secondaryImageDataUrl: secondaryPhotoPreview,
        calibration: effectiveCalibration,
        imageQualityOk: qualityOkOverride ?? imageQuality?.ok ?? true,
        hintText: effectiveHint,
        sportContext: clientSportContext,
        signal: controller.signal,
        onStageChange: (stage) => {
          if (!controller.signal.aborted) {
            setAnalysisStage(stage);
          }
        },
      });

      if (controller.signal.aborted) return;

      if (result.usage) {
        setStatus((prev) =>
          prev
            ? {
                ...prev,
                geminiConfigured: result.degradedReason !== 'configuracion',
                usdaConfigured: result.usdaConfigured,
                quota: result.usage,
              }
            : {
                geminiConfigured: result.degradedReason !== 'configuracion',
                usdaConfigured: result.usdaConfigured,
                openFoodFactsAvailable: true,
                quota: result.usage,
              }
        );
      }

      if (result.degraded || result.items.length === 0) {
        const reason = result.degradedReason || 'vacio';
        setDegradedState({
          reason,
          message:
            result.userMessage ||
            'No pudimos identificar los alimentos automáticamente. Puedes reintentar o registrar tu comida con las opciones de abajo.',
          quotaExhaustedKind: result.quotaExhaustedKind,
          remainingToday: result.usage?.remainingToday,
          dailyLimit: result.usage?.dailyLimit,
          resetsAtIso: result.usage?.resetsAtIso,
        });
        return;
      }

      setAnalysisStage('calculating');

      const rows: StagedFoodRow[] = result.items.map((item, idx) => {
        const grams = Math.max(1, Math.round(item.estimatedGrams || 100));
        const learnedCorrection = getLearnedCorrectionCandidate(userId, item.name);

        // Build 2-3 alternatives for low-confidence confirmation
        const altSeen = new Set<string>();
        const alternatives: ServerFoodCandidate[] = [];
        const pushAlt = (cand: ServerFoodCandidate | null | undefined) => {
          if (!cand) return;
          const k = normalizeFoodKey(cand.name);
          if (!k || altSeen.has(k)) return;
          if (item.verifiedMatch && normalizeFoodKey(item.verifiedMatch.name) === k) return;
          altSeen.add(k);
          alternatives.push(cand);
        };
        pushAlt(learnedCorrection);
        for (const alt of item.alternatives || []) {
          pushAlt(alt);
          if (alternatives.length >= 3) break;
        }
        if (alternatives.length < 3) {
          for (const localCand of searchAlbaCatalogFoods(item.name, { limit: 4 })) {
            pushAlt(localCand);
            if (alternatives.length >= 3) break;
          }
        }

        const preparationAlternatives =
          item.preparationAlternatives && item.preparationAlternatives.length > 0
            ? item.preparationAlternatives
            : findPreparationVariantsForFood(
                {
                  id: item.verifiedMatch?.id,
                  name: item.verifiedMatch?.name || item.name,
                  variantGroup: item.verifiedMatch?.variantGroup,
                  cookingMethod: item.cookingMethod ?? item.verifiedMatch?.cookingMethod,
                  preparationContext:
                    item.preparationContext ?? item.verifiedMatch?.preparationContext,
                },
                5
              );
        const resolvedCookingMethod =
          item.cookingMethod ?? item.verifiedMatch?.cookingMethod ?? null;
        const resolvedPreparationContext =
          item.preparationContext ?? item.verifiedMatch?.preparationContext ?? null;
        const preparationAmbiguous =
          Boolean(item.preparationAmbiguous) && preparationAlternatives.length > 0;

        const resolvedPreparationState =
          item.preparationState ??
          item.verifiedMatch?.preparationState ??
          cookingMethodToPreparationState(resolvedCookingMethod) ??
          null;
        const resolvedVolumeMl =
          item.volumeMl ??
          convertGramsToVolumeMl(
            grams,
            item.name,
            resolvedPreparationState,
            item.densityGPerMl ?? item.verifiedMatch?.densityGPerMl ?? null
          );

        if (item.verifiedMatch) {
          const scaled = scaleNutritionByGrams(item.verifiedMatch.per100g, grams);
          return {
            id: `ai_${idx}_${Date.now().toString(36)}`,
            name: item.name,
            originalAiName: item.name,
            originalEstimatedGrams: grams,
            valueOrigin: 'ia',
            referenceNutritionId: item.verifiedMatch.id,
            unit: item.unit || 'g',
            quantity: grams,
            ...(resolvedVolumeMl !== null ? { volumeMl: resolvedVolumeMl } : {}),
            ...(resolvedPreparationState ? { preparationState: resolvedPreparationState } : {}),
            ...(item.estimationMethod ? { estimationMethod: item.estimationMethod } : {}),
            ...(item.plausibleRangeG ? { plausibleRangeG: item.plausibleRangeG } : {}),
            ...(item.uncertaintyReason ? { uncertaintyReason: item.uncertaintyReason } : {}),
            ...(item.confidenceMissingCriteria
              ? { confidenceMissingCriteria: item.confidenceMissingCriteria }
              : {}),
            ...(item.densityGPerMl !== undefined
              ? { densityGPerMl: item.densityGPerMl }
              : item.verifiedMatch.densityGPerMl !== undefined
              ? { densityGPerMl: item.verifiedMatch.densityGPerMl }
              : {}),
            ...(item.isMixedDish ? { isMixedDish: true } : {}),
            ...(item.occluded ? { occluded: true } : {}),
            confirmedByUser: item.confidence !== 'baja',
            alternatives,
            cookingMethod: resolvedCookingMethod,
            preparationContext: resolvedPreparationContext,
            preparationAmbiguous,
            preparationAlternatives,
            variantGroup: item.verifiedMatch.variantGroup,
            brand: item.verifiedMatch.brand,
            barcode: item.verifiedMatch.barcode,
            category: item.verifiedMatch.category,
            grams,
            source: item.verifiedMatch.source,
            confidence: item.confidence,
            ...(item.plausibilityWarning ? { plausibilityWarning: item.plausibilityWarning } : {}),
            ...(item.selectionReason ? { selectionReason: item.selectionReason } : {}),
            ...(item.verifiedMatch.smallPortionNote
              ? { smallPortionNote: item.verifiedMatch.smallPortionNote }
              : {}),
            caloriesKcal: scaled.caloriesKcal,
            proteinG: scaled.proteinG,
            carbsG: scaled.carbsG,
            fatG: scaled.fatG,
            ...(scaled.saturatedFatG !== undefined ? { saturatedFatG: scaled.saturatedFatG } : {}),
            fiberG: scaled.fiberG,
            sodiumMg: scaled.sodiumMg,
            sugarsG: scaled.sugarsG,
            ...(scaled.micronutrients ? { micronutrients: scaled.micronutrients } : {}),
            per100gDb: {
              source: item.verifiedMatch.source,
              ...item.verifiedMatch.per100g,
            },
            aiBaseGrams: grams,
            aiVisualBase: item.hasVisualEstimate ? item.visualEstimate : undefined,
            originalAiSnapshot: {
              name: item.name,
              grams,
              volumeMl: resolvedVolumeMl,
              unit: item.unit || 'g',
              quantity: grams,
              caloriesKcal: scaled.caloriesKcal,
              proteinG: scaled.proteinG,
              carbsG: scaled.carbsG,
              fatG: scaled.fatG,
              saturatedFatG: scaled.saturatedFatG ?? null,
              fiberG: scaled.fiberG,
              sodiumMg: scaled.sodiumMg,
              sugarsG: scaled.sugarsG,
              source: item.verifiedMatch.source,
              confidence: item.confidence,
              preparationState: resolvedPreparationState,
              cookingMethod: resolvedCookingMethod,
            },
          };
        }

        return {
          id: `ai_${idx}_${Date.now().toString(36)}`,
          name: item.name,
          originalAiName: item.name,
          originalEstimatedGrams: grams,
          valueOrigin: 'ia',
          unit: item.unit || 'g',
          quantity: grams,
          ...(resolvedVolumeMl !== null ? { volumeMl: resolvedVolumeMl } : {}),
          ...(resolvedPreparationState ? { preparationState: resolvedPreparationState } : {}),
          ...(item.estimationMethod ? { estimationMethod: item.estimationMethod } : {}),
          ...(item.plausibleRangeG ? { plausibleRangeG: item.plausibleRangeG } : {}),
          ...(item.uncertaintyReason ? { uncertaintyReason: item.uncertaintyReason } : {}),
          ...(item.confidenceMissingCriteria
            ? { confidenceMissingCriteria: item.confidenceMissingCriteria }
            : {}),
          ...(item.densityGPerMl !== undefined ? { densityGPerMl: item.densityGPerMl } : {}),
          ...(item.isMixedDish ? { isMixedDish: true } : {}),
          ...(item.occluded ? { occluded: true } : {}),
          confirmedByUser: false,
          alternatives,
          cookingMethod: resolvedCookingMethod,
          preparationContext: resolvedPreparationContext,
          preparationAmbiguous,
          preparationAlternatives,
          grams,
          source: 'gemini_visual_estimate',
          confidence: 'baja',
          ...(item.plausibilityWarning ? { plausibilityWarning: item.plausibilityWarning } : {}),
          ...(item.selectionReason ? { selectionReason: item.selectionReason } : {}),
          caloriesKcal: item.visualEstimate.caloriesKcal,
          proteinG: item.visualEstimate.proteinG,
          carbsG: item.visualEstimate.carbsG,
          fatG: item.visualEstimate.fatG,
          fiberG: item.visualEstimate.fiberG,
          sodiumMg: item.visualEstimate.sodiumMg,
          sugarsG: item.visualEstimate.sugarsG,
          aiBaseGrams: grams,
          aiVisualBase: item.visualEstimate,
          originalAiSnapshot: {
            name: item.name,
            grams,
            volumeMl: resolvedVolumeMl,
            unit: item.unit || 'g',
            quantity: grams,
            caloriesKcal: item.visualEstimate.caloriesKcal,
            proteinG: item.visualEstimate.proteinG,
            carbsG: item.visualEstimate.carbsG,
            fatG: item.visualEstimate.fatG,
            saturatedFatG: null,
            fiberG: item.visualEstimate.fiberG,
            sodiumMg: item.visualEstimate.sodiumMg,
            sugarsG: item.visualEstimate.sugarsG,
            source: 'gemini_visual_estimate',
            confidence: 'baja',
            preparationState: resolvedPreparationState,
            cookingMethod: resolvedCookingMethod,
          },
        };
      });

      setEditingLogId(null);
      setEditingLogDateKey(null);
      setStagedMethod('photo_ai');
      setStagedTitle(result.dishTitle);
      setStagedItems(rows);
      setPhotoHiddenPromptDismissed(false);
      setAddedPhotoHiddenKeys([]);
      const initialExpanded: Record<string, boolean> = {};
      if (rows.length === 1) {
        initialExpanded[rows[0].id] = true;
      } else {
        for (const r of rows) {
          if (
            (r.confidence === 'baja' && !r.confirmedByUser) ||
            Boolean(r.preparationAmbiguous && r.preparationAlternatives?.length)
          ) {
            initialExpanded[r.id] = true;
          }
        }
      }
      setExpandedStagedIds(initialExpanded);
      setStagedNotice(
        result.cached
          ? 'Resultado instantáneo desde caché (misma foto).'
          : result.notes
      );
      setOfflineNotice('');
      triggerLightHaptic(reducedMotion);
      if (typeof window !== 'undefined') {
        window.requestAnimationFrame(() => {
          const el = stagedPanelRef.current;
          if (el && typeof el.scrollIntoView === 'function') {
            el.scrollIntoView({
              behavior: reducedMotion ? 'auto' : 'smooth',
              block: 'nearest',
            });
          }
        });
      }
    } catch (err) {
      if (
        controller.signal.aborted ||
        (err instanceof Error && err.name === 'AbortError')
      ) {
        return;
      }
      if (err instanceof OfflineAnalysisError) {
        const nextQueue = enqueueOfflinePhoto(userId, {
          imageDataUrl: dataUrl,
          hintText: effectiveHint,
        });
        setOfflineQueue(nextQueue);
        setOfflineNotice('Se analizará cuando vuelvas a tener conexión');
        return;
      }
      setDegradedState({
        reason: 'red',
        message:
          'No logramos completar el análisis ahora mismo. Puedes reintentar con un toque o elegir tus alimentos abajo.',
      });
    } finally {
      if (analysisAbortRef.current === controller) {
        analysisAbortRef.current = null;
      }
      setAnalyzingPhoto(false);
      setAnalysisStage('idle');
    }
  };

  // Auto-process queued offline photos when connectivity is restored
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleOnline = () => {
      const queued = readOfflinePhotoQueue(userId);
      if (queued.length === 0 || analyzingPhoto) return;
      const [first] = queued;
      const remaining = removeOfflinePhoto(userId, first.id);
      setOfflineQueue(remaining);
      setPhotoPreviewDataUrl(first.imageDataUrl);
      if (first.hintText) setPhotoHint(first.hintText);
      setOfflineNotice('Conexión recuperada. Analizando tu foto pendiente...');
      void runGeminiAnalysis(first.imageDataUrl, first.hintText);
    };
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('online', handleOnline);
    };
  }, [userId, analyzingPhoto]);

  const applyAlternativeToStagedRow = (rowId: string, candidate: ServerFoodCandidate) => {
    setStagedItems((prev) =>
      prev.map((item) => {
        if (item.id !== rowId) return item;
        const grams = Math.max(1, item.grams || candidate.defaultServingGrams || 100);
        const scaled = scaleNutritionByGrams(candidate.per100g, grams);
        const nextPreparationAlternatives = findPreparationVariantsForFood(
          {
            id: candidate.id,
            name: candidate.name,
            variantGroup: candidate.variantGroup || item.variantGroup,
            cookingMethod: candidate.cookingMethod,
            preparationContext: candidate.preparationContext,
          },
          5
        );
        return {
          ...item,
          name: candidate.name,
          brand: candidate.brand,
          barcode: candidate.barcode,
          category: candidate.category,
          source: candidate.source,
          cookingMethod: candidate.cookingMethod ?? null,
          preparationContext: candidate.preparationContext ?? null,
          variantGroup: candidate.variantGroup || item.variantGroup,
          preparationAmbiguous: false,
          preparationAlternatives: nextPreparationAlternatives,
          confidence: 'alta',
          confirmedByUser: true,
          plausibilityWarning: undefined,
          selectionReason: 'Variante confirmada por el usuario desde catálogo nutricional.',
          caloriesKcal: scaled.caloriesKcal,
          proteinG: scaled.proteinG,
          carbsG: scaled.carbsG,
          fatG: scaled.fatG,
          fiberG: scaled.fiberG,
          sodiumMg: scaled.sodiumMg,
          sugarsG: scaled.sugarsG,
          micronutrients: scaled.micronutrients,
          per100gDb: {
            source: candidate.source,
            ...candidate.per100g,
          },
        };
      })
    );
    setExpandedStagedIds((prev) => ({ ...prev, [rowId]: true }));
  };

  const confirmStagedRowAsIs = (rowId: string) => {
    setStagedItems((prev) =>
      prev.map((item) =>
        item.id === rowId
          ? {
              ...item,
              confirmedByUser: true,
              confidence: item.confidence === 'baja' ? 'media' : item.confidence,
            }
          : item
      )
    );
    setExpandedStagedIds((prev) => ({ ...prev, [rowId]: true }));
  };

  const handleOpenSearchFromFallback = () => {
    const initialQuery = photoHint.trim();
    if (initialQuery) {
      setSearchQuery(initialQuery);
    }
    setMode('search');
    setErrorMsg('');
  };

  const handleKeepPhotoForLaterDraft = () => {
    if (stagedItems.length === 0) {
      const draftRow: StagedFoodRow = {
        id: `draft_${Date.now().toString(36)}`,
        name: photoHint.trim() || 'Comida con foto (pendiente de detallar)',
        grams: 100,
        source: 'user_adjusted',
        caloriesKcal: 0,
        proteinG: 0,
        carbsG: 0,
        fatG: 0,
        fiberG: null,
        sodiumMg: 0,
        sugarsG: 0,
      };
      setStagedMethod('manual');
      setStagedTitle(photoHint.trim() || 'Comida con foto');
      setStagedItems([draftRow]);
      setExpandedStagedIds({ [draftRow.id]: true });
      setStagedNotice(
        'Foto guardada en esta comida. Completa los alimentos cuando quieras o añade desde el catálogo.'
      );
    }
    setDegradedState(null);
  };

  const handleBarcodeLookup = async (rawCode?: string) => {
    const code = (rawCode ?? barcodeInput).replace(/\D/g, '');
    if (code.length < 6) {
      setErrorMsg('Ingresa un código de barras válido de al menos 6 dígitos.');
      return;
    }
    setLookingUpBarcode(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const product = await lookupNutritionBarcode(code);
      if (!product) {
        setErrorMsg(
          `No encontramos el código ${code} en Open Food Facts. Prueba buscar el producto por nombre.`
        );
        return;
      }
      stageCandidate(product, 100, 'barcode', true);
      setStagedNotice(
        `Producto verificado desde Open Food Facts${product.servingLabel ? ` (porción ref. ${product.servingLabel})` : ''}. Ajusta los gramos y confirma antes de guardar.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Error consultando el código de barras.'
      );
    } finally {
      setLookingUpBarcode(false);
    }
  };

  const handleSearchFoods = async (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim().length < 2) {
      setErrorMsg('Escribe al menos 2 caracteres para buscar en bases externas (el catálogo Alba filtra al instante).');
      return;
    }
    setSearchingFood(true);
    setErrorMsg('');
    try {
      const res = await searchNutritionFood(
        searchQuery,
        selectedCategory === 'ALL' ? undefined : selectedCategory
      );
      setSearchResults(res.results);
      setSearchWarnings(res.warnings);
      if (res.results.length === 0 && catalogResults.length === 0) {
        setErrorMsg('No se encontraron coincidencias en el catálogo Alba ni en bases externas.');
      }
    } catch (err) {
      if (catalogResults.length === 0) {
        setErrorMsg(
          err instanceof Error ? err.message : 'No se pudo realizar la búsqueda nutricional.'
        );
      } else {
        setSearchWarnings([
          'Bases externas no disponibles en este momento; mostrando el catálogo orientativo de Alba Fitness.',
        ]);
      }
    } finally {
      setSearchingFood(false);
    }
  };

  const updateStagedGrams = (
    rowId: string,
    nextGramsRaw: number,
    meta?: { unit?: PortionUnit; quantity?: number; valueOrigin?: ValueOrigin }
  ) => {
    const nextGrams = Math.max(1, Math.min(5000, Math.round(nextGramsRaw || 1)));
    setStagedItems((prev) =>
      prev.map((item) => {
        if (item.id !== rowId) return item;
        const nextOrigin: ValueOrigin = meta?.valueOrigin ?? 'corregido';
        const nextVolumeMl = convertGramsToVolumeMl(
          nextGrams,
          item.name,
          item.preparationState ?? null,
          item.densityGPerMl
        );
        const commonMeta: Partial<StagedFoodRow> = {
          grams: nextGrams,
          unit: meta?.unit ?? item.unit ?? 'g',
          quantity: meta?.quantity ?? nextGrams,
          volumeMl: nextVolumeMl,
          valueOrigin: nextOrigin,
          ...(nextOrigin === 'medido' ? { confidence: 'alta', confirmedByUser: true } : {}),
        };
        if (item.per100gDb && item.source !== 'gemini_visual_estimate') {
          const scaled = scaleNutritionByGrams(item.per100gDb, nextGrams);
          return {
            ...item,
            ...commonMeta,
            source: item.per100gDb.source,
            ...scaled,
          };
        }
        if (item.aiVisualBase && item.aiBaseGrams && item.aiBaseGrams > 0) {
          const factor = nextGrams / item.aiBaseGrams;
          return {
            ...item,
            ...commonMeta,
            caloriesKcal: Math.round(item.aiVisualBase.caloriesKcal * factor),
            proteinG: Math.round(item.aiVisualBase.proteinG * factor * 10) / 10,
            carbsG: Math.round(item.aiVisualBase.carbsG * factor * 10) / 10,
            fatG: Math.round(item.aiVisualBase.fatG * factor * 10) / 10,
            fiberG:
              item.aiVisualBase.fiberG === null
                ? null
                : Math.round(item.aiVisualBase.fiberG * factor * 10) / 10,
            sodiumMg: Math.round(item.aiVisualBase.sodiumMg * factor),
            sugarsG: Math.round(item.aiVisualBase.sugarsG * factor * 10) / 10,
          };
        }
        const ratio = item.grams > 0 ? nextGrams / item.grams : 1;
        return {
          ...item,
          ...commonMeta,
          caloriesKcal: Math.round(item.caloriesKcal * ratio),
          proteinG: Math.round(item.proteinG * ratio * 10) / 10,
          carbsG: Math.round(item.carbsG * ratio * 10) / 10,
          fatG: Math.round(item.fatG * ratio * 10) / 10,
          fiberG:
            item.fiberG === null ? null : Math.round(item.fiberG * ratio * 10) / 10,
          sodiumMg: Math.round(item.sodiumMg * ratio),
          sugarsG: Math.round(item.sugarsG * ratio * 10) / 10,
        };
      })
    );
  };

  const updateStagedPreparationState = (rowId: string, nextState: FoodPreparationState) => {
    setStagedItems((prev) =>
      prev.map((item) => {
        if (item.id !== rowId) return item;
        const mappedCooking = preparationStateToCookingMethod(nextState);
        // Check if a verified preparation variant exists in the catalog for this state
        const pool = [
          ...(item.preparationAlternatives || []),
          ...findPreparationVariantsForFood(
            {
              name: item.name,
              variantGroup: item.variantGroup,
              cookingMethod: mappedCooking,
              preparationContext: item.preparationContext,
            },
            6
          ),
        ];
        const matchingVariant = pool.find(
          (cand) =>
            cand.preparationState === nextState ||
            (mappedCooking && cand.cookingMethod === mappedCooking)
        );
        const nextVolumeMl = convertGramsToVolumeMl(
          item.grams,
          matchingVariant?.name || item.name,
          nextState,
          matchingVariant?.densityGPerMl ?? null
        );
        if (matchingVariant) {
          const scaled = scaleNutritionByGrams(matchingVariant.per100g, item.grams);
          return {
            ...item,
            name: matchingVariant.name,
            source: matchingVariant.source,
            referenceNutritionId: matchingVariant.id,
            preparationState: nextState,
            cookingMethod: matchingVariant.cookingMethod ?? mappedCooking,
            preparationAmbiguous: false,
            valueOrigin: 'corregido',
            volumeMl: nextVolumeMl,
            densityGPerMl: matchingVariant.densityGPerMl ?? item.densityGPerMl,
            ...scaled,
            per100gDb: {
              source: matchingVariant.source,
              ...matchingVariant.per100g,
            },
          };
        }
        return {
          ...item,
          preparationState: nextState,
          cookingMethod: mappedCooking ?? item.cookingMethod,
          preparationAmbiguous: false,
          valueOrigin: 'corregido',
          volumeMl: nextVolumeMl,
        };
      })
    );
  };

  const restoreOriginalEstimateForRow = (rowId: string) => {
    setStagedItems((prev) =>
      prev.map((item) => {
        if (item.id !== rowId || !item.originalAiSnapshot) return item;
        const snap = item.originalAiSnapshot;
        return {
          ...item,
          name: snap.name,
          grams: snap.grams,
          volumeMl: snap.volumeMl ?? null,
          unit: snap.unit || 'g',
          quantity: snap.quantity ?? snap.grams,
          caloriesKcal: snap.caloriesKcal,
          proteinG: snap.proteinG,
          carbsG: snap.carbsG,
          fatG: snap.fatG,
          saturatedFatG: snap.saturatedFatG ?? null,
          fiberG: snap.fiberG,
          sodiumMg: snap.sodiumMg,
          sugarsG: snap.sugarsG,
          source: snap.source,
          confidence: snap.confidence,
          preparationState: snap.preparationState ?? null,
          cookingMethod: snap.cookingMethod ?? null,
          valueOrigin: 'ia',
        };
      })
    );
  };

  const handleEditSavedLog = (entry: NutritionLog) => {
    const rows: StagedFoodRow[] = (entry.items || []).map((item, idx) => ({
      ...item,
      id: item.id || `edit_${entry.id}_${idx}`,
      originalEstimatedGrams: item.originalEstimatedGrams ?? item.grams,
      originalAiSnapshot: {
        name: item.name,
        grams: item.originalEstimatedGrams ?? item.grams,
        volumeMl: item.volumeMl ?? null,
        unit: item.unit || 'g',
        quantity: item.quantity ?? item.grams,
        caloriesKcal: item.caloriesKcal,
        proteinG: item.proteinG,
        carbsG: item.carbsG,
        fatG: item.fatG,
        saturatedFatG: item.saturatedFatG ?? null,
        fiberG: item.fiberG,
        sodiumMg: item.sodiumMg,
        sugarsG: item.sugarsG,
        source: item.source,
        confidence: item.confidence,
        preparationState: item.preparationState ?? null,
      },
      valueOrigin: item.valueOrigin || 'corregido',
      confirmedByUser: true,
    }));
    setEditingLogId(entry.id);
    setEditingLogDateKey(entry.dateKey);
    setStagedMethod(entry.entryMethod);
    setStagedSlot(entry.mealSlot);
    setStagedTitle(entry.dishTitle);
    setStagedNotes(entry.notes || '');
    setStagedItems(rows);
    setExpandedStagedIds(rows.length === 1 ? { [rows[0].id]: true } : {});
    setStagedNotice(
      `Editando comida guardada del ${entry.dateKey}. Los cambios actualizarán este registro sin crear duplicados.`
    );
    setErrorMsg('');
    setSuccessMsg('');
    if (typeof window !== 'undefined') {
      window.requestAnimationFrame(() => {
        stagedPanelRef.current?.scrollIntoView?.({
          behavior: reducedMotion ? 'auto' : 'smooth',
          block: 'nearest',
        });
      });
    }
  };

  const toggleItemSource = (rowId: string) => {
    setStagedItems((prev) =>
      prev.map((item) => {
        if (item.id !== rowId || !item.per100gDb || !item.aiVisualBase || !item.aiBaseGrams) {
          return item;
        }
        const switchToAi = item.source !== 'gemini_visual_estimate';
        if (switchToAi) {
          const factor = item.grams / item.aiBaseGrams;
          return {
            ...item,
            source: 'gemini_visual_estimate',
            caloriesKcal: Math.round(item.aiVisualBase.caloriesKcal * factor),
            proteinG: Math.round(item.aiVisualBase.proteinG * factor * 10) / 10,
            carbsG: Math.round(item.aiVisualBase.carbsG * factor * 10) / 10,
            fatG: Math.round(item.aiVisualBase.fatG * factor * 10) / 10,
            fiberG:
              item.aiVisualBase.fiberG === null
                ? null
                : Math.round(item.aiVisualBase.fiberG * factor * 10) / 10,
            sodiumMg: Math.round(item.aiVisualBase.sodiumMg * factor),
            sugarsG: Math.round(item.aiVisualBase.sugarsG * factor * 10) / 10,
          };
        }
        const scaled = scaleNutritionByGrams(item.per100gDb, item.grams);
        return {
          ...item,
          source: item.per100gDb.source,
          ...scaled,
        };
      })
    );
  };

  const handleConfirmAndSave = async () => {
    if (savingLog || stagedItems.length === 0) return;
    setSavingLog(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      let uploadedPhotoUrl = '';
      if (photoPreviewDataUrl) {
        try {
          const maybeUrl = await uploadMediaWithFallback({
            uid: userId,
            category: 'food_scan',
            mediaSource: photoPreviewDataUrl,
            fallbackMaxLen: 1,
          });
          if (maybeUrl.startsWith('https://')) {
            uploadedPhotoUrl = maybeUrl;
          }
        } catch {
          uploadedPhotoUrl = '';
        }
      }

      const persistedItems: FoodNutritionItem[] = stagedItems.map(
        ({
          per100gDb: _p,
          aiBaseGrams: _g,
          aiVisualBase: _v,
          originalAiName: _o,
          originalAiSnapshot: _snap,
          confirmedByUser: _c,
          alternatives: _a,
          cookingMethod: _cm,
          preparationContext: _pc,
          preparationAmbiguous: _pa,
          preparationAlternatives: _palts,
          variantGroup: _vg,
          densityGPerMl: _d,
          ...rest
        }) => rest
      );

      const wasEditing = Boolean(editingLogId);
      if (editingLogId) {
        await updateNutritionLogEntry({
          userId,
          logId: editingLogId,
          mealSlot: stagedSlot,
          dishTitle: stagedTitle.trim() || 'Comida registrada',
          items: persistedItems,
          notes: stagedNotes,
        });
      } else {
        await saveNutritionLogEntry({
          userId,
          dateKey: todayKey,
          mealSlot: stagedSlot,
          dishTitle: stagedTitle.trim() || 'Comida registrada',
          entryMethod: stagedMethod,
          photoUrl: uploadedPhotoUrl || undefined,
          items: persistedItems,
          notes: stagedNotes,
        });
      }

      // Phase 10: Remember personal corrections locally ONLY when user consent is enabled (never mutates global catalog)
      if (personalLearningAuthorized) {
        recordUserMealLearning(userId, stagedItems);
        setFrequentFoods(getUserFrequentFoods(userId, 8));
      }

      const savedTitle = stagedTitle.trim() || 'Comida registrada';
      const savedSlot = stagedSlot;
      const savedKcal = Math.round(stagedTotals.caloriesKcal);

      setRecentlySavedMeal({ title: savedTitle, slot: savedSlot, calories: savedKcal });
      triggerLightHaptic(reducedMotion);
      window.setTimeout(() => {
        setRecentlySavedMeal((cur) => (cur && cur.title === savedTitle ? null : cur));
      }, 2600);

      const newlyUnlocked = resolveNewlyEarnedNutritionBadge(userId, [
        ...logs,
        {
          id: `temp_${Date.now()}`,
          userId,
          dateKey: todayKey,
          mealSlot: savedSlot,
          dishTitle: savedTitle,
          entryMethod: stagedMethod,
          items: [],
          totalCalories: savedKcal,
          totalProteinG: stagedTotals.proteinG,
          totalCarbsG: stagedTotals.carbsG,
          totalFatG: stagedTotals.fatG,
          totalFiberG: stagedTotals.fiberG,
          totalSodiumMg: stagedTotals.sodiumMg,
          totalSugarsG: stagedTotals.sugarsG,
        },
      ]);
      if (newlyUnlocked) {
        markMilestoneBadgeEarned(userId, newlyUnlocked.key);
        setActiveMilestoneBadge(newlyUnlocked);
      }

      setEditingLogId(null);
      setEditingLogDateKey(null);
      setStagedItems([]);
      setExpandedStagedIds({});
      setStagedTitle('');
      setStagedNotes('');
      setStagedNotice('');
      setDegradedState(null);
      setPhotoPreviewDataUrl('');
      setSecondaryPhotoPreview(null);
      setImageQuality(null);
      setSuccessMsg(
        wasEditing
          ? 'Comida actualizada en tu historial nutricional sin duplicados.'
          : 'Comida confirmada y guardada en tu historial nutricional.'
      );
    } catch (err) {
      // Preserve unsaved edits in stagedItems if persistence fails
      setErrorMsg(
        err instanceof Error
          ? `${err.message} Tus cambios siguen abiertos abajo para reintentar.`
          : 'No se pudo guardar el registro nutricional. Tus cambios siguen abiertos abajo.'
      );
    } finally {
      setSavingLog(false);
    }
  };

  const handleAddManualItem = () => {
    const newRow: StagedFoodRow = {
      id: `manual_${Date.now().toString(36)}`,
      name: 'Alimento personalizado',
      grams: 100,
      source: 'user_adjusted',
      caloriesKcal: 150,
      proteinG: 12,
      carbsG: 15,
      fatG: 4,
      fiberG: 2,
      sodiumMg: 120,
      sugarsG: 2,
    };
    setStagedMethod((prev) => (stagedItems.length === 0 ? 'manual' : prev));
    if (!stagedTitle.trim()) setStagedTitle('Registro manual');
    setStagedItems((prev) => [...prev, newRow]);
    setExpandedStagedIds((prev) => ({ ...prev, [newRow.id]: true }));
  };

  const handleDeleteLog = async (logId: string) => {
    if (deletingLogId === logId) return;
    setDeletingLogId(logId);
    setErrorMsg('');
    try {
      await deleteNutritionLogEntry(userId, logId);
      triggerLightHaptic(reducedMotion);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo eliminar el registro.'
      );
    } finally {
      setDeletingLogId((cur) => (cur === logId ? null : cur));
    }
  };

  const updateWaterMl = (deltaMl: number) => {
    setWaterMl((prev) => {
      const next = Math.max(0, Math.min(12000, prev + deltaMl));
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(getWaterStorageKey(userId, todayKey), String(next));
          window.dispatchEvent(
            new CustomEvent(HYDRATION_SYNC_EVENT, {
              detail: { userId, dateKey: todayKey, ml: next },
            })
          );
        } catch {
          // ignore storage quota errors
        }
      }
      return next;
    });
  };

  const handleSaveAsMealTemplate = () => {
    if (stagedItems.length === 0) return;
    const cleanItems: FoodNutritionItem[] = stagedItems.map(
      ({
        per100gDb: _p,
        aiBaseGrams: _g,
        aiVisualBase: _v,
        originalAiName: _o,
        confirmedByUser: _c,
        alternatives: _a,
        cookingMethod: _cm,
        preparationContext: _pc,
        preparationAmbiguous: _pa,
        preparationAlternatives: _palts,
        variantGroup: _vg,
        ...rest
      }) => rest
    );
    const nextTemplate: SavedMealTemplate = {
      id: `meal_${Date.now().toString(36)}`,
      title: stagedTitle.trim() || 'Comida guardada',
      defaultSlot: stagedSlot,
      items: cleanItems,
      totalCalories: stagedTotals.caloriesKcal,
      totalProteinG: stagedTotals.proteinG,
      totalCarbsG: stagedTotals.carbsG,
      totalFatG: stagedTotals.fatG,
      createdAtIso: new Date().toISOString(),
    };
    setSavedMeals((prev) => {
      const next = [nextTemplate, ...prev.filter((m) => m.title.toLowerCase() !== nextTemplate.title.toLowerCase())].slice(0, 25);
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(getSavedMealsStorageKey(userId), JSON.stringify(next));
        } catch {
          // ignore storage quota errors
        }
      }
      return next;
    });
    setSuccessMsg(`Plantilla "${nextTemplate.title}" guardada en "Mis comidas" para reutilizarla con un toque.`);
  };

  const handleLoadSavedMeal = (tpl: SavedMealTemplate, multiplier = 1) => {
    const safeMult = Math.max(0.25, Math.min(4, multiplier));
    const loadedRows: StagedFoodRow[] = tpl.items.map((item, idx) => ({
      ...item,
      id: `tpl_${tpl.id}_${idx}_${Date.now().toString(36)}`,
      grams: Math.max(1, Math.round(item.grams * safeMult)),
      caloriesKcal: Math.round(item.caloriesKcal * safeMult),
      proteinG: Math.round(item.proteinG * safeMult * 10) / 10,
      carbsG: Math.round(item.carbsG * safeMult * 10) / 10,
      fatG: Math.round(item.fatG * safeMult * 10) / 10,
      fiberG:
        item.fiberG === null || item.fiberG === undefined
          ? null
          : Math.round(item.fiberG * safeMult * 10) / 10,
      sodiumMg: Math.round(item.sodiumMg * safeMult),
      sugarsG: Math.round(item.sugarsG * safeMult * 10) / 10,
    }));
    setStagedMethod('manual');
    setStagedSlot(tpl.defaultSlot);
    setStagedTitle(safeMult === 1 ? tpl.title : `${tpl.title} (${safeMult}×)`);
    setStagedItems(loadedRows);
    setExpandedStagedIds(
      loadedRows.length === 1 ? { [loadedRows[0].id]: true } : {}
    );
    setStagedNotice(`Plantilla "${tpl.title}" cargada (${safeMult}×). Ajusta porciones o guarda en tu historial.`);
    setErrorMsg('');
    setSuccessMsg('');
  };

  const handleQuickRegisterCandidate = async (candidate: ServerFoodCandidate, grams: number) => {
    if (savingLog) return;
    setSavingLog(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const safeGrams = Math.max(1, Math.min(5000, Math.round(grams)));
      const scaled = scaleNutritionByGrams(candidate.per100g, safeGrams);
      const item: FoodNutritionItem = {
        id: `${candidate.id}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        name: candidate.name,
        brand: candidate.brand,
        barcode: candidate.barcode,
        category: candidate.category,
        grams: safeGrams,
        source: candidate.source,
        ...(candidate.smallPortionNote ? { smallPortionNote: candidate.smallPortionNote } : {}),
        caloriesKcal: scaled.caloriesKcal,
        proteinG: scaled.proteinG,
        carbsG: scaled.carbsG,
        fatG: scaled.fatG,
        fiberG: scaled.fiberG,
        sodiumMg: scaled.sodiumMg,
        sugarsG: scaled.sugarsG,
        ...(scaled.micronutrients ? { micronutrients: scaled.micronutrients } : {}),
      };
      await saveNutritionLogEntry({
        userId,
        dateKey: todayKey,
        mealSlot: stagedSlot,
        dishTitle: candidate.name,
        entryMethod: 'text_search',
        items: [item],
        notes: `Registro directo (${safeGrams}g)`,
      });
      setRecentlySavedMeal({
        title: candidate.name,
        slot: stagedSlot,
        calories: Math.round(item.caloriesKcal),
      });
      triggerLightHaptic(reducedMotion);
      window.setTimeout(() => {
        setRecentlySavedMeal((cur) => (cur && cur.title === candidate.name ? null : cur));
      }, 2600);
      setSuccessMsg(
        `«${candidate.name}» (${safeGrams}g · ${item.caloriesKcal} kcal) registrado en ${MEAL_SLOT_LABELS[stagedSlot]}.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'No se pudo registrar el alimento en tu historial.'
      );
    } finally {
      setSavingLog(false);
    }
  };
  quickRegisterCandidateRef.current = handleQuickRegisterCandidate;

  const handleQuickRegisterSavedMeal = async (tpl: SavedMealTemplate, multiplier = 1) => {
    if (savingLog || tpl.items.length === 0) return;
    setSavingLog(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const safeMult = Math.max(0.25, Math.min(4, multiplier));
      const clonedItems: FoodNutritionItem[] = tpl.items.map((item, idx) => ({
        ...item,
        id: `tpl_reg_${tpl.id}_${idx}_${Date.now().toString(36)}`,
        grams: Math.max(1, Math.round(item.grams * safeMult)),
        caloriesKcal: Math.round(item.caloriesKcal * safeMult),
        proteinG: Math.round(item.proteinG * safeMult * 10) / 10,
        carbsG: Math.round(item.carbsG * safeMult * 10) / 10,
        fatG: Math.round(item.fatG * safeMult * 10) / 10,
        fiberG:
          item.fiberG === null || item.fiberG === undefined
            ? null
            : Math.round(item.fiberG * safeMult * 10) / 10,
        sodiumMg: Math.round(item.sodiumMg * safeMult),
        sugarsG: Math.round(item.sugarsG * safeMult * 10) / 10,
      }));
      const title = safeMult === 1 ? tpl.title : `${tpl.title} (${safeMult}×)`;
      await saveNutritionLogEntry({
        userId,
        dateKey: todayKey,
        mealSlot: tpl.defaultSlot,
        dishTitle: title,
        entryMethod: 'manual',
        items: clonedItems,
        notes: 'Registrado desde Mis comidas',
      });
      const totalKcal = Math.round(
        clonedItems.reduce((acc, it) => acc + (Number(it.caloriesKcal) || 0), 0)
      );
      setRecentlySavedMeal({ title, slot: tpl.defaultSlot, calories: totalKcal });
      triggerLightHaptic(reducedMotion);
      window.setTimeout(() => {
        setRecentlySavedMeal((cur) => (cur && cur.title === title ? null : cur));
      }, 2600);
      setSuccessMsg(
        `«${title}» (${totalKcal} kcal) registrada en ${MEAL_SLOT_LABELS[tpl.defaultSlot]}.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'No se pudo registrar la comida guardada.'
      );
    } finally {
      setSavingLog(false);
    }
  };

  const previousDaySummary = useMemo(
    () => getPreviousLoggedDaySummary(logs, getTodayKey()),
    [logs]
  );

  const handleSubmitNaturalText = (rawText: string) => {
    const parsed = parseNaturalFoodPhrase(rawText);
    setErrorMsg('');
    setSuccessMsg('');

    if (parsed.fallbackToSearch) {
      setSearchQuery(parsed.originalQuery);
      setMode('search');
      setStagedNotice(
        `No se identificaron alimentos automáticamente en «${parsed.originalQuery}». Cambiamos a búsqueda manual.`
      );
      return;
    }

    const rows = parsed.items.map((match) =>
      catalogEntryToStagedFoodRow(match.entry, match.grams, {
        selectionReason: `${match.portionLabel} · registro rápido`,
      })
    );

    setStagedMethod('text_search');
    setStagedTitle(parsed.originalQuery.slice(0, 100));
    setStagedItems(rows);
    const expanded: Record<string, boolean> = {};
    if (rows.length <= 3) {
      for (const r of rows) {
        expanded[r.id] = true;
      }
    }
    setExpandedStagedIds(expanded);
    setStagedNotice(
      parsed.unmatchedSegments.length > 0
        ? `Detectados ${rows.length} alimentos (valores aprox.). No pudimos reconocer: ${parsed.unmatchedSegments.join(', ')}. Puedes editar o añadir lo que falte.`
        : `Detectados ${rows.length} alimentos desde tu frase (porciones caseras aprox.). Edita gramos o guarda en un toque.`
    );
  };

  const handleSelectPhotoHiddenIngredient = (key: PhotoHiddenIngredientKey) => {
    if (key === 'ninguno') {
      setPhotoHiddenPromptDismissed(true);
      return;
    }
    const row = buildHiddenIngredientStagedRow(key);
    if (!row) return;
    setStagedItems((prev) => [...prev, row]);
    setExpandedStagedIds((prev) => ({ ...prev, [row.id]: true }));
    setAddedPhotoHiddenKeys((prev) => (prev.includes(key) ? prev : [...prev, key]));
    setStagedNotice(`Añadido «${row.name}» (${row.grams} g aprox.). Puedes ajustar la cantidad directamente abajo.`);
  };

  const handleRepeatRecentMeal = (recent: RecentSlotMealItem) => {
    const rows = foodItemsToStagedRows(recent.items);
    setStagedMethod('manual');
    setStagedSlot(recent.slot);
    setStagedTitle(recent.title);
    setStagedItems(rows);
    setExpandedStagedIds(rows.length === 1 ? { [rows[0].id]: true } : {});
    setStagedNotice(`Comida «${recent.title}» lista para repetir en ${MEAL_SLOT_LABELS[recent.slot]}. Confirma o ajusta porciones.`);
    setErrorMsg('');
    setSuccessMsg('');
  };

  const handleStageCopyMeal = (sourceLog: NutritionLog, targetSlot: MealSlotType) => {
    const rows = foodItemsToStagedRows(sourceLog.items);
    setStagedMethod('manual');
    setStagedSlot(targetSlot);
    setStagedTitle(sourceLog.dishTitle);
    setStagedItems(rows);
    setExpandedStagedIds(rows.length === 1 ? { [rows[0].id]: true } : {});
    setCopyModalMode(null);
    setStagedNotice(`Comida «${sourceLog.dishTitle}» copiada para editar antes de guardar en ${MEAL_SLOT_LABELS[targetSlot]}.`);
    setErrorMsg('');
    setSuccessMsg('');
  };

  const handleConfirmCopyMeal = async (sourceLog: NutritionLog, targetSlot: MealSlotType) => {
    setCopyingMeal(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const payload = buildClonedNutritionLogPayload(
        sourceLog,
        targetSlot,
        getTodayKey(),
        userId
      );
      await saveNutritionLogEntry({
        userId: payload.userId,
        dateKey: payload.dateKey,
        mealSlot: payload.mealSlot,
        dishTitle: payload.dishTitle,
        entryMethod: payload.entryMethod,
        items: payload.items,
        notes: `Copiado de ${sourceLog.dateKey}`,
      });
      setCopyModalMode(null);
      setSuccessMsg(
        `Comida «${payload.dishTitle}» copiada a hoy (${MEAL_SLOT_LABELS[targetSlot]}).`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo copiar la comida seleccionada.'
      );
    } finally {
      setCopyingMeal(false);
    }
  };

  const handleConfirmCopyPreviousDay = async (summary: PreviousDayCopySummary) => {
    setCopyingMeal(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      const todayKey = getTodayKey();
      for (const entry of summary.entries) {
        const payload = buildClonedNutritionLogPayload(
          entry,
          entry.mealSlot,
          todayKey,
          userId
        );
        await saveNutritionLogEntry({
          userId: payload.userId,
          dateKey: payload.dateKey,
          mealSlot: payload.mealSlot,
          dishTitle: payload.dishTitle,
          entryMethod: payload.entryMethod,
          items: payload.items,
          notes: `Copiado del ${summary.sourceDateKey}`,
        });
      }
      setCopyModalMode(null);
      setSuccessMsg(
        `Se copiaron ${summary.entries.length} ${summary.entries.length === 1 ? 'comida' : 'comidas'} del ${summary.sourceDateKey} a hoy.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo copiar el día anterior.'
      );
    } finally {
      setCopyingMeal(false);
    }
  };

  const handleDeleteSavedMeal = (templateId: string) => {
    setSavedMeals((prev) => {
      const next = prev.filter((m) => m.id !== templateId);
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(getSavedMealsStorageKey(userId), JSON.stringify(next));
        } catch {
          // ignore
        }
      }
      return next;
    });
  };

  const updateStagedNutrient = (
    rowId: string,
    field: 'caloriesKcal' | 'proteinG' | 'carbsG' | 'fatG' | 'fiberG' | 'sugarsG' | 'sodiumMg',
    rawValue: number | null
  ) => {
    if (field === 'fiberG' && rawValue === null) {
      setStagedItems((prev) =>
        prev.map((p) =>
          p.id === rowId
            ? {
                ...p,
                source: 'user_adjusted',
                fiberG: null,
              }
            : p
        )
      );
      return;
    }
    const numericVal = rawValue ?? 0;
    const safeVal =
      field === 'caloriesKcal' || field === 'sodiumMg'
        ? Math.max(0, Math.round(numericVal || 0))
        : Math.max(0, Math.round((numericVal || 0) * 10) / 10);
    setStagedItems((prev) =>
      prev.map((p) =>
        p.id === rowId
          ? {
              ...p,
              source: 'user_adjusted',
              [field]: safeVal,
            }
          : p
      )
    );
  };

  const restoreDbValuesForRow = (rowId: string) => {
    setStagedItems((prev) =>
      prev.map((item) => {
        if (item.id !== rowId || !item.per100gDb) return item;
        const scaled = scaleNutritionByGrams(item.per100gDb, item.grams);
        return {
          ...item,
          source: item.per100gDb.source,
          ...scaled,
        };
      })
    );
  };

  const calorieProgressPct = plan
    ? Math.min(
        100,
        Math.round((todayTotals.caloriesKcal / Math.max(1, plan.targetCalories)) * 100)
      )
    : 0;

  const hydrationSummary = computeHydrationProgress(waterMl, plan?.waterLiters ?? 2.2);
  const fiberPct = plan ? Math.min(100, Math.round((todayTotals.fiberG / Math.max(1, plan.fiberG)) * 100)) : 0;
  const sugarPct = plan
    ? Math.min(100, Math.round((todayTotals.sugarsG / Math.max(1, plan.addedSugarMaxG)) * 100))
    : 0;
  const sodiumPct = plan
    ? Math.min(100, Math.round((todayTotals.sodiumMg / Math.max(1, plan.sodiumMaxMg)) * 100))
    : 0;
  const hasAiVisualEstimate = stagedItems.some((item) => item.source === 'gemini_visual_estimate');
  const hasAlbaCatalogItems = stagedItems.some((item) => item.source === 'alba_catalog');
  const hasSpicesInStaged = stagedItems.some(
    (item) => item.category === 'ESPECIAS Y HIERBAS' || Boolean(item.smallPortionNote)
  );
  const hasCookingVariantCategoriesInStaged = stagedItems.some(
    (item) =>
      item.category === 'CARNES Y AVES' ||
      item.category === 'PESCADOS Y MARISCOS' ||
      item.category === 'COMIDAS RÁPIDAS Y CALLEJERAS' ||
      Boolean(item.cookingMethod) ||
      Boolean(item.preparationContext)
  );

  const todayGentleScore = useMemo(() => {
    const todayKey = getTodayKey();
    const todayItems = logs
      .filter((l) => l.dateKey === todayKey)
      .flatMap((l) => l.items || []);
    return computeDailyGentleNutritionScore({
      caloriesKcal: todayTotals.caloriesKcal,
      proteinG: todayTotals.proteinG,
      fiberG: todayTotals.fiberG,
      waterMl,
      items: todayItems,
      targets: plan
        ? {
            caloriesKcal: plan.targetCalories,
            proteinG: plan.proteinG,
            fiberG: plan.fiberG,
            waterMl: Math.round(plan.waterLiters * 1000),
          }
        : undefined,
    });
  }, [logs, todayTotals, waterMl, plan]);

  const caloriesExceeded = Boolean(plan && todayTotals.caloriesKcal > plan.targetCalories);
  const remainingCalories = plan ? Math.round(plan.targetCalories - todayTotals.caloriesKcal) : 0;

  const slotCaloriesToday = useMemo(() => {
    const totals: Record<MealSlotType, number> = {
      desayuno: 0,
      almuerzo: 0,
      cena: 0,
      snack: 0,
    };
    for (const log of todayLogs) {
      if (totals[log.mealSlot] !== undefined) {
        totals[log.mealSlot] += log.totalCalories || 0;
      }
    }
    return totals;
  }, [todayLogs]);

  return (
    <div className="space-y-5">
      {/* Lightweight confetti badge inside scanner when logging unlocks a milestone */}
      {activeMilestoneBadge && (
        <LightConfettiBadge
          badge={activeMilestoneBadge}
          onDismiss={() => setActiveMilestoneBadge(null)}
        />
      )}

      {/* Slide-to-journal visual confirmation on meal save (Fase N5) */}
      {recentlySavedMeal && (
        <div
          role="status"
          aria-live="polite"
          data-testid="meal-slide-to-journal"
          className={`rounded-[var(--alba-radius-md)] border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 flex items-center justify-between gap-3 ${
            reducedMotion ? '' : 'alba-meal-slide-journal'
          }`}
        >
          <div className="min-w-0">
            <p className="text-xs font-extrabold text-emerald-700 dark:text-emerald-300">
              Guardada en {MEAL_SLOT_LABELS[recentlySavedMeal.slot]}
            </p>
            <p className={`text-xs truncate ${ALBA_CLASSES.textPrimary}`}>
              {recentlySavedMeal.title} · {recentlySavedMeal.calories} kcal sumadas al diario
            </p>
          </div>
          <Check className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
        </div>
      )}

      {/* Unified Daily Intake Summary Card */}
      <Card tone="subtle" padding="md" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <p className={`text-xs font-semibold ${ALBA_CLASSES.textMuted} inline-flex items-center gap-1.5`}>
              <Sparkles className="w-3.5 h-3.5 text-[#F04E23]" />
              <span>
                Consumo registrado hoy
                {todayGentleScore.hasData
                  ? ` · Puntuación amable ${todayGentleScore.score}/100`
                  : ''}
              </span>
            </p>
            <div className="flex items-baseline gap-2 flex-wrap">
              <span
                className={`font-display font-mono-num text-3xl sm:text-4xl font-extrabold leading-none ${
                  caloriesExceeded
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-[#F04E23]'
                }`}
              >
                {todayTotals.caloriesKcal}
              </span>
              <span className={`text-sm font-semibold ${ALBA_CLASSES.textMuted}`}>
                {plan ? `/ ${plan.targetCalories} kcal (${calorieProgressPct}%)` : 'kcal hoy'}
              </span>
            </div>
            {plan && (
              <p
                data-testid="scanner-remaining-calories"
                className={`text-xs font-mono-num font-semibold ${
                  caloriesExceeded
                    ? 'text-amber-600 dark:text-amber-400'
                    : ALBA_CLASSES.textSecondary
                }`}
              >
                {caloriesExceeded
                  ? `+${Math.abs(remainingCalories)} kcal sobre tu meta diaria`
                  : `${remainingCalories} kcal restantes hoy`}
              </p>
            )}
          </div>

          <p className={`font-mono-num text-xs font-semibold ${ALBA_CLASSES.textPrimary}`}>
            {plan
              ? `P ${todayTotals.proteinG}/${plan.proteinG}g · C ${todayTotals.carbsG}/${plan.carbsG}g · G ${todayTotals.fatG}/${plan.fatG}g`
              : `P ${todayTotals.proteinG}g · C ${todayTotals.carbsG}g · G ${todayTotals.fatG}g`}
          </p>
        </div>

        {plan && (
          <div className="space-y-2.5">
            <div className="h-2 w-full rounded-full bg-black/[0.08] dark:bg-white/[0.08] overflow-hidden">
              <div
                className={`h-full w-full origin-left ${
                  reducedMotion ? '' : 'transition-transform duration-500 ease-out'
                } ${caloriesExceeded ? 'bg-amber-500' : 'bg-[#F04E23]'}`}
                style={{ transform: `scaleX(${Math.min(1, calorieProgressPct / 100)})` }}
              />
            </div>

            {/* Per-slot progress bars updated smoothly on save (Fase N5) */}
            <div className="grid grid-cols-4 gap-2 text-xs">
              {(
                [
                  ['desayuno', 'Desayuno', 0.25],
                  ['almuerzo', 'Almuerzo', 0.35],
                  ['cena', 'Cena', 0.25],
                  ['snack', 'Snack', 0.15],
                ] as const
              ).map(([slotKey, slotLabel, share]) => {
                const slotGoal = Math.max(150, Math.round(plan.targetCalories * share));
                const slotVal = Math.round(slotCaloriesToday[slotKey]);
                const slotRatio = Math.min(1, slotVal / slotGoal);
                const isJustSaved = recentlySavedMeal?.slot === slotKey;
                return (
                  <div
                    key={slotKey}
                    data-testid={`slot-bar-${slotKey}`}
                    data-just-saved={isJustSaved ? 'true' : 'false'}
                    className="space-y-1 min-w-0"
                  >
                    <div className="flex items-center justify-between gap-1 font-mono-num">
                      <span
                        className={`truncate ${
                          isJustSaved ? 'font-bold text-emerald-600 dark:text-emerald-400' : ALBA_CLASSES.textMuted
                        }`}
                      >
                        {slotLabel}
                      </span>
                      <span className={`font-semibold ${ALBA_CLASSES.textPrimary}`}>{slotVal}</span>
                    </div>
                    <div className="relative h-1.5 rounded-full bg-black/[0.08] dark:bg-white/[0.08] overflow-hidden">
                      <div
                        className={`h-full w-full origin-left rounded-full ${
                          reducedMotion ? '' : 'transition-transform duration-500 ease-out'
                        } ${
                          slotVal > slotGoal
                            ? 'bg-amber-500'
                            : isJustSaved
                            ? 'bg-emerald-500'
                            : 'bg-[#F04E23]'
                        }`}
                        style={{ transform: `scaleX(${slotRatio})` }}
                      />
                      {isJustSaved && !reducedMotion && (
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-white/80 to-transparent alba-goal-flash"
                        />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {caloriesExceeded && todayGentleScore.calorieStatusMessage && (
              <p
                data-testid="scanner-calorie-excess-amber"
                className="text-xs font-medium text-amber-700 dark:text-amber-300"
              >
                {todayGentleScore.calorieStatusMessage}
              </p>
            )}
          </div>
        )}

        {/* Daily Micronutrients + Animated Water Vessel Row */}
        <div className="space-y-3 pt-3 border-t border-[var(--alba-hairline)]">
          <div className="grid grid-cols-3 gap-3 text-xs">
            <div className="min-w-0">
              <p className={ALBA_CLASSES.textMuted}>Fibra</p>
              <p className={`mt-0.5 font-mono-num font-bold ${ALBA_CLASSES.textPrimary}`}>
                {plan ? `${todayTotals.fiberG}/${plan.fiberG}g` : `${todayTotals.fiberG}g`}
              </p>
              {plan && (
                <div className="mt-1.5 h-1.5 rounded-full bg-black/[0.08] dark:bg-white/[0.08] overflow-hidden">
                  <div
                    className={`h-full w-full origin-left bg-emerald-500 ${
                      reducedMotion ? '' : 'transition-transform duration-500 ease-out'
                    }`}
                    style={{ transform: `scaleX(${Math.min(1, fiberPct / 100)})` }}
                  />
                </div>
              )}
            </div>
            <div className="min-w-0">
              <p className={ALBA_CLASSES.textMuted}>Azúcares</p>
              <p
                className={`mt-0.5 font-mono-num font-bold ${
                  plan && todayTotals.sugarsG > plan.addedSugarMaxG
                    ? 'text-amber-600 dark:text-amber-400'
                    : ALBA_CLASSES.textPrimary
                }`}
              >
                {plan ? `${todayTotals.sugarsG}/${plan.addedSugarMaxG}g` : `${todayTotals.sugarsG}g`}
              </p>
              {plan && (
                <div className="mt-1.5 h-1.5 rounded-full bg-black/[0.08] dark:bg-white/[0.08] overflow-hidden">
                  <div
                    className={`h-full w-full origin-left ${
                      reducedMotion ? '' : 'transition-transform duration-500 ease-out'
                    } ${todayTotals.sugarsG > plan.addedSugarMaxG ? 'bg-amber-500' : 'bg-sky-500'}`}
                    style={{ transform: `scaleX(${Math.min(1, sugarPct / 100)})` }}
                  />
                </div>
              )}
            </div>
            <div className="min-w-0">
              <p className={ALBA_CLASSES.textMuted}>Sodio</p>
              <p
                className={`mt-0.5 font-mono-num font-bold ${
                  plan && todayTotals.sodiumMg > plan.sodiumMaxMg
                    ? 'text-amber-600 dark:text-amber-400'
                    : ALBA_CLASSES.textPrimary
                }`}
              >
                {plan ? `${todayTotals.sodiumMg}/${plan.sodiumMaxMg}mg` : `${todayTotals.sodiumMg}mg`}
              </p>
              {plan && (
                <div className="mt-1.5 h-1.5 rounded-full bg-black/[0.08] dark:bg-white/[0.08] overflow-hidden">
                  <div
                    className={`h-full w-full origin-left ${
                      reducedMotion ? '' : 'transition-transform duration-500 ease-out'
                    } ${todayTotals.sodiumMg > plan.sodiumMaxMg ? 'bg-amber-500' : 'bg-zinc-500'}`}
                    style={{ transform: `scaleX(${Math.min(1, sodiumPct / 100)})` }}
                  />
                </div>
              )}
            </div>
          </div>

          <AnimatedWaterVessel
            userId={userId}
            dateKey={todayKey}
            loggedMl={hydrationSummary.loggedMl}
            targetMl={hydrationSummary.targetMl}
            onUpdateWaterMl={updateWaterMl}
          />
        </div>

        <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>
          Combina el catálogo orientativo de Alba Fitness ({ALBA_FOOD_CATALOG.length} alimentos), Open Food Facts{status?.usdaConfigured ? ', USDA FoodData Central' : ''} y estimaciones visuales de IA claramente etiquetadas.
        </p>
      </Card>

      {/* Fast Registration: Free text / Voice + Copy Meal / Previous Day + Per-slot Repeat */}
      <QuickFoodEntryBar
        logs={logs}
        savedMeals={savedMeals}
        activeSlot={stagedSlot}
        hasPreviousDayLogs={Boolean(previousDaySummary)}
        hasCopyableMeals={logs.length > 0}
        onSelectSlot={setStagedSlot}
        onSubmitNaturalText={handleSubmitNaturalText}
        onOpenCopyMeal={() => setCopyModalMode('meal')}
        onOpenCopyPreviousDay={() => setCopyModalMode('previous_day')}
        onRepeatRecent={handleRepeatRecentMeal}
        onRepeatFavorite={(fav) => handleLoadSavedMeal(fav, 1)}
      />

      {copyModalMode && (
        <CopyMealModal
          mode={copyModalMode}
          logs={logs}
          previousDaySummary={previousDaySummary}
          defaultTargetSlot={stagedSlot}
          todayDateKey={getTodayKey()}
          copying={copyingMeal}
          onClose={() => setCopyModalMode(null)}
          onConfirmCopyMeal={handleConfirmCopyMeal}
          onStageCopyMeal={handleStageCopyMeal}
          onConfirmCopyPreviousDay={handleConfirmCopyPreviousDay}
        />
      )}

      {/* Mode Switcher */}
      <div className="flex items-center gap-1 p-1 rounded-[var(--alba-radius-md)] bg-[var(--alba-surface-subtle)] border border-[var(--alba-hairline)] overflow-x-auto no-scrollbar">
        {[
          { id: 'photo', label: 'Foto con IA', icon: Camera },
          { id: 'barcode', label: 'Código / Etiqueta', icon: Barcode },
          { id: 'search', label: 'Buscar / Manual', icon: Search },
          { id: 'saved', label: `Mis comidas (${savedMeals.length})`, icon: Bookmark },
          { id: 'history', label: `Historial (${logs.length})`, icon: History },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = mode === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setMode(tab.id as ScannerMode);
                setErrorMsg('');
              }}
              className={`min-h-[48px] px-3.5 rounded-[var(--alba-radius-sm)] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'bg-[var(--alba-surface)] text-[var(--alba-ink)] shadow-xs'
                  : `${ALBA_CLASSES.textMuted} hover:text-[var(--alba-ink)]`
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Mode 1: Photo AI */}
      {mode === 'photo' && (
        <div className="rounded-2xl border border-[var(--alba-hairline)] p-4 space-y-3">
          {status && !status.geminiConfigured && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="space-y-2">
                <p className="font-semibold">El análisis por foto no está disponible en este momento</p>
                <p className="opacity-90">
                  Puedes registrar tu comida al instante buscando por nombre en el catálogo de Alba, escaneando un código de barras o añadiendo manualmente.
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button variant="secondary" onClick={handleOpenSearchFromFallback}>
                    Buscar por nombre
                  </Button>
                  <Button variant="secondary" onClick={() => setMode('barcode')}>
                    Escanear código de barras
                  </Button>
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-6">
              <label className={`block text-xs font-semibold ${ALBA_CLASSES.textSecondary} mb-1`}>
                Contexto opcional (ej. "pechuga al horno", "hamburguesa casera" o "arepa frita de calle")
              </label>
              <input
                type="text"
                maxLength={140}
                value={photoHint}
                onChange={(e) => setPhotoHint(e.target.value)}
                placeholder="Indica cocción (plancha, horno, frito) o si es casera/calle para mayor precisión"
                className="w-full min-h-[48px] rounded-2xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3.5 text-sm text-[var(--alba-ink)]"
              />
            </div>

            <div className="md:col-span-6 flex flex-wrap gap-2">
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                capture="environment"
                onChange={handlePhotoFileSelected}
                className="hidden"
                data-testid="food-camera-input"
              />
              <input
                ref={photoInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handlePhotoFileSelected}
                className="hidden"
                data-testid="food-file-input"
              />
              <input
                ref={secondaryPhotoInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleSecondaryPhotoSelected}
                className="hidden"
                data-testid="food-secondary-file-input"
              />
              <Button
                variant="primary"
                disabled={analyzingPhoto}
                onClick={() => cameraInputRef.current?.click()}
                leftIcon={analyzingPhoto ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}
                className="flex-1"
              >
                {analyzingPhoto ? 'Analizando...' : 'Tomar foto'}
              </Button>
              <Button
                variant="secondary"
                disabled={analyzingPhoto}
                onClick={() => photoInputRef.current?.click()}
                leftIcon={<ImagePlus className="w-4 h-4" />}
                className="flex-1"
              >
                Subir imagen
              </Button>
            </div>
          </div>

          <GuidedCaptureReferenceBar
            calibration={calibration}
            onChangeCalibration={handleChangeCalibration}
            secondaryPhotoPreview={secondaryPhotoPreview}
            onPickSecondaryPhoto={() => secondaryPhotoInputRef.current?.click()}
            onRemoveSecondaryPhoto={handleRemoveSecondaryPhoto}
            imageQuality={imageQuality}
            onRetakePrimaryPhoto={() => photoInputRef.current?.click()}
            personalLearningAuthorized={personalLearningAuthorized}
            onTogglePersonalLearning={handleTogglePersonalLearning}
            disabled={analyzingPhoto}
          />

          {/* Calz-style Alba Optical Viewfinder & real-time scan progress */}
          {analyzingPhoto && analysisStage !== 'idle' && (
            <CalzStyleFoodScanOverlay
              photoPreviewDataUrl={photoPreviewDataUrl}
              stage={analysisStage}
              reducedMotion={reducedMotion}
              onCancel={handleCancelPhotoAnalysis}
            />
          )}

          {/* Compression error recovery card */}
          {compressionError && (
            <div
              data-testid="food-compression-error"
              className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-3.5 space-y-2.5 text-xs text-amber-900 dark:text-amber-200"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <p className="font-semibold">{compressionError}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="primary"
                  onClick={() => photoInputRef.current?.click()}
                  leftIcon={<ImagePlus className="w-4 h-4" />}
                  className="min-h-[48px]"
                >
                  Elegir otra foto
                </Button>
                <Button
                  variant="secondary"
                  onClick={handleOpenSearchFromFallback}
                  leftIcon={<Search className="w-4 h-4" />}
                  className="min-h-[48px]"
                >
                  Buscar por nombre
                </Button>
              </div>
            </div>
          )}

          {/* Offline queue notice */}
          {(offlineNotice || offlineQueue.length > 0) && (
            <div
              data-testid="food-offline-queue-banner"
              className="rounded-2xl border border-sky-500/30 bg-sky-500/10 p-3.5 text-xs text-sky-900 dark:text-sky-200 space-y-2"
            >
              <div className="flex items-start gap-2">
                <WifiOff className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <p className="font-semibold">
                    {offlineNotice || 'Se analizará cuando vuelvas a tener conexión'}
                  </p>
                  {offlineQueue.length > 0 && (
                    <p className="opacity-90">
                      {offlineQueue.length}{' '}
                      {offlineQueue.length === 1 ? 'foto guardada en cola local' : 'fotos guardadas en cola local'}. También puedes registrar tu comida ahora con el catálogo offline.
                    </p>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" onClick={handleOpenSearchFromFallback} className="min-h-[44px]">
                  Buscar en catálogo local
                </Button>
                <Button variant="secondary" onClick={handleAddManualItem} className="min-h-[44px]">
                  Añadir manualmente
                </Button>
              </div>
            </div>
          )}

          {/* PART 3: Controlled Degradation Screen (NEVER a dead end) */}
          {degradedState && !analyzingPhoto && (
            <div
              data-testid="food-scanner-degraded-panel"
              className="rounded-2xl border-2 border-[#F04E23]/35 bg-[var(--alba-surface-subtle)] p-4 space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <p className={`text-sm font-bold ${ALBA_CLASSES.textPrimary}`}>
                    {degradedState.reason === 'cuota'
                      ? 'El análisis por foto no está disponible ahora'
                      : 'Completa tu comida sin perder el progreso'}
                  </p>
                  <p className={`text-xs ${ALBA_CLASSES.textSecondary}`}>
                    {degradedState.message}
                  </p>
                </div>
                {photoPreviewDataUrl && (
                  <span className="shrink-0 inline-flex items-center gap-1 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                    <Check className="w-3.5 h-3.5" />
                    Foto guardada
                  </span>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                {photoPreviewDataUrl && (
                  <Button
                    variant="primary"
                    disabled={analyzingPhoto}
                    onClick={() => void runGeminiAnalysis(photoPreviewDataUrl)}
                    leftIcon={<RotateCcw className="w-4 h-4" />}
                    className="min-h-[48px]"
                  >
                    Reintentar
                  </Button>
                )}
                <Button
                  variant="secondary"
                  onClick={handleOpenSearchFromFallback}
                  leftIcon={<Search className="w-4 h-4 text-[#F04E23]" />}
                  className="min-h-[48px]"
                >
                  Buscar por nombre
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => {
                    setMode('barcode');
                    setErrorMsg('');
                  }}
                  leftIcon={<Barcode className="w-4 h-4 text-[#F04E23]" />}
                  className="min-h-[48px]"
                >
                  Escanear código de barras
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => {
                    handleAddManualItem();
                    setDegradedState(null);
                  }}
                  leftIcon={<Plus className="w-4 h-4 text-[#F04E23]" />}
                  className="min-h-[48px]"
                >
                  Añadir manualmente
                </Button>
                {photoPreviewDataUrl && (
                  <Button
                    variant="ghost"
                    onClick={handleKeepPhotoForLaterDraft}
                    className="min-h-[48px]"
                  >
                    Completar después con la foto
                  </Button>
                )}
              </div>

              {/* Instant catalog suggestions pre-seeded with user's context field */}
              {fallbackCatalogSuggestions.length > 0 && (
                <div className="space-y-1.5 border-t border-[var(--alba-hairline)] pt-3">
                  <p className={`text-xs font-semibold ${ALBA_CLASSES.textSecondary}`}>
                    {photoHint.trim()
                      ? `Sugerencias del catálogo para "${photoHint.trim()}":`
                      : 'Sugerencias rápidas del catálogo local:'}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {fallbackCatalogSuggestions.map((cand) => {
                      const defaultGrams = cand.defaultServingGrams ?? 100;
                      const scaled = scaleNutritionByGrams(cand.per100g, defaultGrams);
                      return (
                        <button
                          key={cand.id}
                          type="button"
                          onClick={() => {
                            stageCandidate(cand, defaultGrams, 'text_search', true);
                            setDegradedState(null);
                          }}
                          className="min-h-[44px] px-3 py-1.5 rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] text-left text-xs text-[var(--alba-ink)] hover:border-[#F04E23]"
                        >
                          <span className="font-semibold block">
                            + {cand.name} ({defaultGrams}g)
                          </span>
                          <span className={`font-mono-num text-[11px] ${ALBA_CLASSES.textMuted}`}>
                            {scaled.caloriesKcal} kcal · P {scaled.proteinG}g · C {scaled.carbsG}g · G {scaled.fatG}g
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Recent & favorite foods for 1-tap manual fallback */}
              {recentAndFavoriteFoods.length > 0 && (
                <div className="space-y-1.5 border-t border-[var(--alba-hairline)] pt-3">
                  <p className={`text-xs font-semibold ${ALBA_CLASSES.textSecondary}`}>
                    Tus alimentos recientes y favoritos:
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {recentAndFavoriteFoods.map((cand) => {
                      const defaultGrams = cand.defaultServingGrams ?? 100;
                      const scaled = scaleNutritionByGrams(cand.per100g, defaultGrams);
                      return (
                        <button
                          key={cand.id}
                          type="button"
                          onClick={() => {
                            stageCandidate(cand, defaultGrams, 'text_search', true);
                            setDegradedState(null);
                          }}
                          className="min-h-[44px] px-3 py-1.5 rounded-xl border border-[#F04E23]/30 bg-[#F04E23]/10 text-left text-xs text-[var(--alba-ink)] hover:bg-[#F04E23]/20"
                        >
                          <span className="font-semibold block">
                            + {cand.name} ({defaultGrams}g)
                          </span>
                          <span className={`font-mono-num text-[11px] ${ALBA_CLASSES.textMuted}`}>
                            {scaled.caloriesKcal} kcal · P {scaled.proteinG}g · C {scaled.carbsG}g · G {scaled.fatG}g
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {photoPreviewDataUrl && (
            <div className="flex items-center gap-3 pt-2">
              <img
                decoding="async"
                loading="lazy"
                src={photoPreviewDataUrl}
                alt="Vista previa de comida escaneada"
                className="w-20 h-20 rounded-xl object-cover border border-[var(--alba-hairline)]"
              />
              <div className={`text-xs ${ALBA_CLASSES.textMuted}`}>
                <p className={`font-semibold ${ALBA_CLASSES.textPrimary}`}>
                  Foto adjunta a esta comida
                </p>
                <p className="text-xs">
                  Análisis por foto ilimitados · sin límite diario
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Mode 2: Barcode Scanner + Nutrition Label Scanner (Fase N6) */}
      {mode === 'barcode' && (
        <div className="space-y-4">
          <Card padding="md" className="space-y-3">
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                inputMode="numeric"
                value={barcodeInput}
                onChange={(e) => setBarcodeInput(e.target.value)}
                placeholder="Ej. 7501055363803 (EAN / UPC)"
                className="flex-1 min-h-[48px] rounded-2xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3.5 text-sm font-mono-num text-[var(--alba-ink)]"
              />
              <Button
                variant="primary"
                disabled={lookingUpBarcode}
                onClick={() => void handleBarcodeLookup()}
                leftIcon={lookingUpBarcode ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                className="whitespace-nowrap"
              >
                Consultar código
              </Button>
              <Button
                variant="dark"
                onClick={() => setCameraBarcodeOpen((v) => !v)}
                leftIcon={<Barcode className="w-4 h-4" />}
                className="whitespace-nowrap"
              >
                {cameraBarcodeOpen ? 'Cerrar cámara' : 'Escanear con cámara'}
              </Button>
            </div>

            {cameraBarcodeOpen && (
              <div className="rounded-xl overflow-hidden border border-[var(--alba-hairline-strong)] bg-black max-w-sm mx-auto">
                <div id="alba-food-barcode-reader" className="w-full" />
              </div>
            )}

            <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>
              Consultado en tiempo real contra Open Food Facts (sin claves ni datos inventados).
            </p>
          </Card>

          <NutritionLabelScannerPanel
            onAddScannedLabelItem={handleAddScannedLabelItem}
          />
        </div>
      )}

      {/* Mode 3: Text Search, 286-Food Alba Catalog & Manual */}
      {mode === 'search' && (
        <Card padding="md" className="space-y-4">
          <form onSubmit={handleSearchFoods} className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              aria-label="Buscar alimento en catálogo Alba o bases externas"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setShowAllCatalogItems(false);
              }}
              placeholder={`Busca en ${ALBA_FOOD_CATALOG.length} alimentos (ej. solomillo plancha, pechuga frita, hamburguesa casera, arepa, tempeh...)`}
              className="flex-1 min-h-[48px] rounded-2xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3.5 text-sm text-[var(--alba-ink)]"
            />
            <Button
              type="submit"
              variant="primary"
              disabled={searchingFood}
              leftIcon={searchingFood ? <Loader2 className="w-4 h-4 animate-spin" /> : <Database className="w-4 h-4" />}
              className="whitespace-nowrap"
            >
              Buscar en bases
            </Button>
            <Button
              variant="secondary"
              onClick={handleAddManualItem}
              leftIcon={<Plus className="w-4 h-4" />}
              className="whitespace-nowrap"
            >
              Agregar manual
            </Button>
          </form>

          {/* 11-Category Filter Bar for the 286-Food Catalog */}
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1" role="tablist" aria-label="Categorías del catálogo de alimentos">
              <button
                type="button"
                role="tab"
                aria-selected={selectedCategory === 'ALL'}
                onClick={() => {
                  setSelectedCategory('ALL');
                  setShowAllCatalogItems(false);
                }}
                className={`min-h-[40px] px-3 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors ${
                  selectedCategory === 'ALL'
                    ? 'bg-[#F04E23] text-white border-[#F04E23]'
                    : 'bg-[var(--alba-surface-subtle)] text-[var(--alba-ink-muted)] border-[var(--alba-hairline)] hover:text-[var(--alba-ink)]'
                }`}
              >
                Todas ({ALBA_FOOD_CATALOG.length})
              </button>
              {ALBA_FOOD_CATEGORY_SUMMARY.map((cat) => {
                const active = selectedCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setSelectedCategory(cat.id);
                      setShowAllCatalogItems(false);
                    }}
                    className={`min-h-[40px] px-3 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors ${
                      active
                        ? 'bg-[#F04E23] text-white border-[#F04E23]'
                        : 'bg-[var(--alba-surface-subtle)] text-[var(--alba-ink-muted)] border-[var(--alba-hairline)] hover:text-[var(--alba-ink)]'
                    }`}
                  >
                    {cat.shortLabel} ({cat.count})
                  </button>
                );
              })}
            </div>

            <div className="rounded-xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] px-3 py-2 text-xs text-[var(--alba-ink-muted)] space-y-1">
              <p>{ALBA_FOOD_CATALOG_DISCLAIMER}</p>
              {(selectedCategory === 'CARNES Y AVES' ||
                selectedCategory === 'PESCADOS Y MARISCOS' ||
                selectedCategory === 'COMIDAS RÁPIDAS Y CALLEJERAS') && (
                <p className="font-semibold text-[var(--alba-ink-secondary)]">
                  {ALBA_FOOD_CATALOG_COOKING_NOTE}
                </p>
              )}
              {selectedCategory === 'ESPECIAS Y HIERBAS' && (
                <p className="font-semibold text-amber-700 dark:text-amber-300">
                  {ALBA_FOOD_CATALOG_SPICES_NOTE}
                </p>
              )}
            </div>
          </div>

          {searchWarnings.length > 0 && (
            <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>
              {searchWarnings.join(' ')} Para incluir USDA FoodData Central, define <code className="font-mono-num">USDA_FDC_API_KEY</code> en el servidor.
            </p>
          )}

          {/* External Search Results (USDA FDC / Open Food Facts) */}
          {externalSearchResults.length > 0 && (
            <div className="space-y-2 border-t border-[var(--alba-hairline)] pt-3">
              <p className={`text-xs font-bold ${ALBA_CLASSES.textPrimary}`}>
                Resultados en bases externas ({externalSearchResults.length})
              </p>
              <div className="divide-y divide-[var(--alba-hairline)]">
                {externalSearchResults.map((cand) => {
                  const badge = sourceBadgeLabel(cand.source);
                  return (
                    <div
                      key={cand.id}
                      className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                      <div className="min-w-0 space-y-1">
                        <p className={`text-sm font-bold ${ALBA_CLASSES.textPrimary} truncate`}>
                          {cand.name}
                          {cand.brand ? (
                            <span className={`font-normal ${ALBA_CLASSES.textMuted}`}> · {cand.brand}</span>
                          ) : null}
                        </p>
                        <p className={`text-xs font-mono-num ${ALBA_CLASSES.textMuted}`}>
                          Por 100g: {cand.per100g.caloriesKcal} kcal · P {cand.per100g.proteinG}g · C{' '}
                          {cand.per100g.carbsG}g · G {cand.per100g.fatG}g · Fibra{' '}
                          {cand.per100g.fiberG === null ? 'n/d' : `${cand.per100g.fiberG}g`} · Azúcares {cand.per100g.sugarsG}g · Na {cand.per100g.sodiumMg}mg
                        </p>
                        <span
                          className={`inline-block text-xs font-semibold px-2 py-0.5 rounded border ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <Button
                          variant="dark"
                          onClick={() => stageCandidate(cand, 100, 'text_search', true)}
                          leftIcon={<Plus className="w-4 h-4" />}
                          className="shrink-0"
                        >
                          Añadir 100g
                        </Button>
                        <button
                          type="button"
                          disabled={savingLog}
                          aria-label={`Registrar ${cand.name}`}
                          onClick={() => void handleQuickRegisterCandidate(cand, 100)}
                          className="min-h-[44px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1 disabled:opacity-60 transition-colors shrink-0"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Registrar
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Built-In 286-Food Alba Catalog Results */}
          <div className="space-y-2 border-t border-[var(--alba-hairline)] pt-3" data-testid="alba-catalog-results">
            <div className="flex items-center justify-between gap-2">
              <p className={`text-xs font-bold ${ALBA_CLASSES.textPrimary}`}>
                Catálogo orientativo Alba Fitness ({catalogResults.length} de {ALBA_FOOD_CATALOG.length})
              </p>
            </div>

            {catalogResults.length === 0 ? (
              <p className={`text-xs ${ALBA_CLASSES.textMuted} py-4 text-center`}>
                No hay coincidencias en el catálogo para esa búsqueda. Prueba otra palabra clave o pulsa «Buscar en bases».
              </p>
            ) : (
              <>
                <div className="divide-y divide-[var(--alba-hairline)]">
                  {renderedCatalogRows}
                </div>

                {!showAllCatalogItems && catalogResults.length > listPageSize && (
                  <div className="pt-2 text-center">
                    <Button
                      variant="secondary"
                      onClick={() => setShowAllCatalogItems(true)}
                    >
                      Mostrar los {catalogResults.length} alimentos
                    </Button>
                  </div>
                )}
              </>
            )}
          </div>
        </Card>
      )}

      {/* Mode 4: Saved Reusable Meals / Recipes */}
      {mode === 'saved' && (
        <Card padding="none" className="overflow-hidden">
          <div className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--alba-hairline)]">
            <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>
              Guarda recetas o comidas frecuentes y cárgalas en 0.5×, 1× o 1.5×.
            </p>
            <Button
              variant="dark"
              leftIcon={<Plus className="w-4 h-4" />}
              onClick={() => {
                if (!stagedTitle.trim()) setStagedTitle('Mi receta personalizada');
                handleAddManualItem();
              }}
            >
              Nueva receta
            </Button>
          </div>
          {savedMeals.length === 0 ? (
            <p className={`text-xs ${ALBA_CLASSES.textMuted} py-8 px-4 text-center`}>
              Aún no tienes comidas guardadas como plantilla. Arma o escanea una comida y pulsa «Guardar plantilla» en el panel de revisión para reutilizarla en un toque.
            </p>
          ) : (
            <div className="divide-y divide-[var(--alba-hairline)]">
              {savedMeals.map((tpl) => {
                const mealKey = `tpl_${tpl.id}`;
                return (
                  <div key={tpl.id} className="pb-3">
                    <MealChevronBreakdownCard
                      id={mealKey}
                      accentPrefix={MEAL_SLOT_LABELS[tpl.defaultSlot]}
                      title={tpl.title}
                      totalCalories={tpl.totalCalories}
                      totalProteinG={tpl.totalProteinG}
                      totalCarbsG={tpl.totalCarbsG}
                      totalFatG={tpl.totalFatG}
                      items={tpl.items}
                      isExpanded={Boolean(expandedMealIds[mealKey])}
                      onToggle={() =>
                        setExpandedMealIds((prev) => ({
                          ...prev,
                          [mealKey]: !prev[mealKey],
                        }))
                      }
                    />
                    <div className="px-4 sm:px-5 pt-1 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={savingLog}
                        onClick={() => void handleQuickRegisterSavedMeal(tpl, 1)}
                        className="min-h-[44px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-60 transition-colors"
                      >
                        {savingLog ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Check className="w-3.5 h-3.5" />
                        )}
                        Registrar 1×
                      </button>
                      <Button variant="secondary" onClick={() => handleLoadSavedMeal(tpl, 0.5)}>
                        0.5×
                      </Button>
                      <Button variant="primary" onClick={() => handleLoadSavedMeal(tpl, 1)}>
                        Cargar 1×
                      </Button>
                      <Button variant="secondary" onClick={() => handleLoadSavedMeal(tpl, 1.5)}>
                        1.5×
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleDeleteSavedMeal(tpl.id)}
                        aria-label="Eliminar plantilla de comida"
                        className="text-red-500"
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      )}

      {/* Mode 5: Nutrition History */}
      {mode === 'history' && (
        <Card padding="none" className="overflow-hidden">
          {logs.length === 0 ? (
            <p className={`text-xs ${ALBA_CLASSES.textMuted} py-8 px-4 text-center`}>
              Aún no has guardado comidas en tu historial nutricional. Analiza un plato o escanea un código de barras para registrarlo.
            </p>
          ) : (
            <div className="divide-y divide-[var(--alba-hairline)]">
              {logs.map((entry) => {
                const mealKey = `log_${entry.id}`;
                return (
                  <MealChevronBreakdownCard
                    key={entry.id}
                    id={mealKey}
                    accentPrefix={`${entry.dateKey} · ${MEAL_SLOT_LABELS[entry.mealSlot]}`}
                    title={entry.dishTitle}
                    totalCalories={entry.totalCalories}
                    totalProteinG={entry.totalProteinG}
                    totalCarbsG={entry.totalCarbsG}
                    totalFatG={entry.totalFatG}
                    totalFiberG={
                      entry.items.length > 0 &&
                      entry.items.every((it) => it.fiberG === null || it.fiberG === undefined)
                        ? null
                        : entry.totalFiberG
                    }
                    totalSugarsG={entry.totalSugarsG}
                    totalSodiumMg={entry.totalSodiumMg}
                    items={entry.items}
                    isExpanded={Boolean(expandedMealIds[mealKey])}
                    onToggle={() =>
                      setExpandedMealIds((prev) => ({
                        ...prev,
                        [mealKey]: !prev[mealKey],
                      }))
                    }
                    actions={
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleEditSavedLog(entry)}
                          aria-label={`Editar comida ${entry.dishTitle}`}
                          className="min-h-[48px] px-3 rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] text-xs font-semibold text-[var(--alba-ink)] hover:border-[#F04E23] hover:text-[#F04E23] transition-colors inline-flex items-center gap-1"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          Editar
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleRepeatRecentMeal({
                              id: entry.id,
                              title: entry.dishTitle,
                              slot: entry.mealSlot,
                              lastDateKey: entry.dateKey,
                              items: entry.items,
                              totals: {
                                caloriesKcal: entry.totalCalories,
                                proteinG: entry.totalProteinG,
                                carbsG: entry.totalCarbsG,
                                fatG: entry.totalFatG,
                                fiberG: entry.totalFiberG,
                                sodiumMg: entry.totalSodiumMg,
                                sugarsG: entry.totalSugarsG,
                              },
                            })
                          }
                          aria-label={`Repetir comida ${entry.dishTitle}`}
                          className="min-h-[48px] px-3 rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] text-xs font-semibold text-[var(--alba-ink)] hover:border-[#F04E23] hover:text-[#F04E23] transition-colors"
                        >
                          Repetir
                        </button>
                        <Button
                          variant="ghost"
                          size="icon"
                          disabled={deletingLogId === entry.id}
                          onClick={() => void handleDeleteLog(entry.id)}
                          aria-label="Eliminar registro nutricional"
                          className="text-[var(--alba-ink-muted)] hover:text-red-600 shrink-0"
                        >
                          {deletingLogId === entry.id ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Trash2 className="w-4 h-4" />
                          )}
                        </Button>
                      </div>
                    }
                  />
                );
              })}
            </div>
          )}
        </Card>
      )}

      {/* Explicit Confirmation Staging Panel */}
      {stagedItems.length > 0 && (
        <div
          ref={stagedPanelRef}
          className="rounded-3xl border-2 border-[#F04E23]/40 bg-[var(--alba-surface-subtle)] p-4 sm:p-5 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-[#F04E23]">
                Paso previo obligatorio · Revisa y confirma antes de guardar ({stagedItems.length}{' '}
                {stagedItems.length === 1 ? 'ingrediente' : 'ingredientes'})
              </p>
              <p className={`text-xs ${ALBA_CLASSES.textSecondary}`}>
                Edita libremente gramos, calorías o macros antes de confirmar. Soporta platos complejos con decenas de ingredientes individuales.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 self-start">
              <Button
                variant="secondary"
                onClick={() => setInlineCatalogOpen((v) => !v)}
                leftIcon={<Search className="w-4 h-4 text-[#F04E23]" />}
              >
                {inlineCatalogOpen ? 'Cerrar catálogo' : `Del catálogo (${ALBA_FOOD_CATALOG.length})`}
              </Button>
              <Button
                variant="secondary"
                onClick={handleAddManualItem}
                leftIcon={<Plus className="w-4 h-4 text-[#F04E23]" />}
              >
                Añadir manual
              </Button>
              <Button
                variant="ghost"
                onClick={() => {
                  setEditingLogId(null);
                  setEditingLogDateKey(null);
                  setStagedItems([]);
                  setExpandedStagedIds({});
                  setStagedNotice('');
                  setStagedFilterQuery('');
                  setInlineCatalogOpen(false);
                }}
                leftIcon={<X className="w-4 h-4" />}
              >
                {editingLogId ? 'Cancelar edición' : 'Descartar'}
              </Button>
            </div>
          </div>

          {/* Top Nutrition Summary + Immediate Register CTA (always visible without scrolling) */}
          <div
            data-testid="staged-nutrition-summary-top"
            className="rounded-2xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] p-3.5 sm:p-4 space-y-3"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div>
                <p className={`text-xs font-bold ${ALBA_CLASSES.textPrimary}`}>
                  Datos nutricionales de esta comida
                </p>
                <p className={`text-[11px] font-mono-num ${ALBA_CLASSES.textMuted}`}>
                  Fibra{' '}
                  {stagedTotals.unavailableFiberCount === stagedItems.length
                    ? 'n/d'
                    : stagedTotals.unavailableFiberCount > 0
                    ? `${stagedTotals.fiberG}g · parcial`
                    : `${stagedTotals.fiberG}g`}{' '}
                  · Azúcares {stagedTotals.sugarsG}g · Na {stagedTotals.sodiumMg}mg
                  {stagedTotals.saturatedFatG !== null
                    ? ` · Grasas sat. ${stagedTotals.saturatedFatG}g`
                    : ''}
                </p>
              </div>
              <button
                type="button"
                data-testid="register-meal-top-btn"
                disabled={savingLog}
                onClick={() => void handleConfirmAndSave()}
                className="min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-60 transition-colors shrink-0"
              >
                {savingLog ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Check className="w-4 h-4" />
                )}
                {savingLog
                  ? 'Guardando...'
                  : editingLogId
                  ? 'Guardar cambios'
                  : 'Registrar comida'}
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div className="rounded-xl border border-[#F04E23]/25 bg-[#F04E23]/[0.07] px-3 py-2">
                <p className={`text-[11px] font-medium ${ALBA_CLASSES.textMuted}`}>Calorías</p>
                <p className="font-mono-num text-base font-extrabold text-[#F04E23]">
                  {stagedTotals.caloriesKcal}{' '}
                  <span className="text-[11px] font-semibold">kcal</span>
                </p>
              </div>
              <div className="rounded-xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] px-3 py-2">
                <p className={`text-[11px] font-medium ${ALBA_CLASSES.textMuted}`}>Proteínas</p>
                <p className={`font-mono-num text-base font-extrabold ${ALBA_CLASSES.textPrimary}`}>
                  {stagedTotals.proteinG} <span className="text-[11px] font-semibold">g</span>
                </p>
              </div>
              <div className="rounded-xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] px-3 py-2">
                <p className={`text-[11px] font-medium ${ALBA_CLASSES.textMuted}`}>Carbohidratos</p>
                <p className={`font-mono-num text-base font-extrabold ${ALBA_CLASSES.textPrimary}`}>
                  {stagedTotals.carbsG} <span className="text-[11px] font-semibold">g</span>
                </p>
              </div>
              <div className="rounded-xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] px-3 py-2">
                <p className={`text-[11px] font-medium ${ALBA_CLASSES.textMuted}`}>Grasas</p>
                <p className={`font-mono-num text-base font-extrabold ${ALBA_CLASSES.textPrimary}`}>
                  {stagedTotals.fatG} <span className="text-[11px] font-semibold">g</span>
                </p>
              </div>
            </div>
          </div>

          {inlineCatalogOpen && (
            <div
              data-testid="inline-catalog-picker"
              className="rounded-2xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] p-3 space-y-2.5"
            >
              {!inlineCatalogQuery.trim() && recentAndFavoriteFoods.length > 0 && (
                <div className="space-y-1.5 pb-2 border-b border-[var(--alba-hairline)]">
                  <p className={`text-xs font-semibold ${ALBA_CLASSES.textSecondary}`}>
                    Tus frecuentes:
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {recentAndFavoriteFoods.slice(0, 5).map((cand) => {
                      const defaultGrams = cand.defaultServingGrams ?? 100;
                      const scaled = scaleNutritionByGrams(cand.per100g, defaultGrams);
                      return (
                        <button
                          key={cand.id}
                          type="button"
                          onClick={() =>
                            stageCandidate(cand, defaultGrams, 'text_search', true)
                          }
                          className="min-h-[44px] px-3 py-1.5 rounded-xl border border-[#F04E23]/30 bg-[#F04E23]/10 text-left text-xs text-[var(--alba-ink)]"
                        >
                          <span className="font-semibold block">
                            + {cand.name} ({defaultGrams}g)
                          </span>
                          <span className={`font-mono-num text-[11px] ${ALBA_CLASSES.textMuted}`}>
                            {scaled.caloriesKcal} kcal · P {scaled.proteinG}g · C {scaled.carbsG}g · G {scaled.fatG}g
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              <input
                type="text"
                aria-label="Buscar ingrediente del catálogo Alba para añadir al plato"
                value={inlineCatalogQuery}
                onChange={(e) => setInlineCatalogQuery(e.target.value)}
                placeholder={`Añade ingredientes al plato desde los ${ALBA_FOOD_CATALOG.length} alimentos (ej. pechuga al horno, hamburguesa casera, cilantro...)`}
                className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs text-[var(--alba-ink)]"
              />
              <div className="max-h-56 overflow-y-auto divide-y divide-[var(--alba-hairline)]">
                {inlineCatalogResults.map((cand) => {
                  const defaultGrams = cand.defaultServingGrams ?? 100;
                  return (
                    <div
                      key={cand.id}
                      className="py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className={`font-semibold ${ALBA_CLASSES.textPrimary} truncate`}>
                          {cand.name}
                        </p>
                        <p className={`font-mono-num ${ALBA_CLASSES.textMuted}`}>
                          100g: {cand.per100g.caloriesKcal} kcal · P {cand.per100g.proteinG}g · C {cand.per100g.carbsG}g · G {cand.per100g.fatG}g · Fibra {cand.per100g.fiberG === null ? 'n/d' : `${cand.per100g.fiberG}g`}
                        </p>
                      </div>
                      <Button
                        variant="dark"
                        onClick={() => stageCandidate(cand, defaultGrams, 'text_search', true)}
                        className="shrink-0"
                      >
                        +{defaultGrams}g
                      </Button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {hasAiVisualEstimate && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Estimación visual por IA: los gramos, aceites de cocción y porciones desde fotografía son aproximados. Puedes editar cualquier valor directamente abajo antes de guardar.
              </span>
            </div>
          )}

          {hasAlbaCatalogItems && (
            <div className="rounded-xl border border-[#F04E23]/25 bg-[#F04E23]/[0.06] px-3 py-2 text-xs text-[var(--alba-ink-secondary)] space-y-0.5">
              <p>{ALBA_FOOD_CATALOG_DISCLAIMER}</p>
              {hasCookingVariantCategoriesInStaged && (
                <p>{ALBA_FOOD_CATALOG_COOKING_NOTE}</p>
              )}
              {hasSpicesInStaged && (
                <p className="font-semibold text-amber-700 dark:text-amber-300">
                  {ALBA_FOOD_CATALOG_SPICES_NOTE}
                </p>
              )}
            </div>
          )}

          {stagedNotice && (
            <p className={`text-xs ${ALBA_CLASSES.textSecondary} bg-[var(--alba-surface)] rounded-xl px-3 py-2 border border-[var(--alba-hairline)]`}>
              {stagedNotice}
            </p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-7">
              <label className={`block text-xs font-semibold ${ALBA_CLASSES.textSecondary} mb-1`}>
                Nombre de la comida
              </label>
              <input
                type="text"
                maxLength={120}
                value={stagedTitle}
                onChange={(e) => setStagedTitle(e.target.value)}
                className="w-full min-h-[48px] rounded-2xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-3.5 text-sm text-[var(--alba-ink)]"
              />
            </div>
            <div className="sm:col-span-5">
              <label className={`block text-xs font-semibold ${ALBA_CLASSES.textSecondary} mb-1`}>
                Tiempo de comida
              </label>
              <select
                value={stagedSlot}
                onChange={(e) => setStagedSlot(e.target.value as MealSlotType)}
                className="w-full min-h-[48px] rounded-2xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-3.5 text-sm text-[var(--alba-ink)]"
              >
                {Object.entries(MEAL_SLOT_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {stagedItems.length >= 8 && (
            <input
              type="text"
              aria-label="Filtrar ingredientes en este plato"
              value={stagedFilterQuery}
              onChange={(e) => setStagedFilterQuery(e.target.value)}
              placeholder={`Filtrar entre ${stagedItems.length} ingredientes de este plato...`}
              className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-3 text-xs text-[var(--alba-ink)]"
            />
          )}

          {stagedMethod === 'photo_ai' && photoPreviewDataUrl && (
            <CalzScannedPhotoHeader
              photoPreviewDataUrl={photoPreviewDataUrl}
              dishTitle={stagedTitle}
              totalCalories={stagedTotals.caloriesKcal}
              totalProteinG={stagedTotals.proteinG}
              totalCarbsG={stagedTotals.carbsG}
              totalFatG={stagedTotals.fatG}
              items={stagedItems}
              reducedMotion={reducedMotion}
              onSelectIngredient={(rowId) =>
                setExpandedStagedIds((prev) => ({
                  ...prev,
                  [rowId]: true,
                }))
              }
              onRegisterMeal={() => void handleConfirmAndSave()}
              savingLog={savingLog}
              registerLabel={editingLogId ? 'Guardar cambios' : 'Registrar comida'}
            />
          )}

          {stagedMethod === 'photo_ai' && !photoHiddenPromptDismissed && (
            <PhotoHiddenIngredientsBar
              addedKeys={addedPhotoHiddenKeys}
              onSelectChip={handleSelectPhotoHiddenIngredient}
            />
          )}

          {mealSportsEvaluation && (
            <MealSportsGoalAnalysisCard
              evaluation={mealSportsEvaluation}
              selectedTiming={mealSportsEvaluation.timing}
              onSelectTiming={setSelectedMealTiming}
            />
          )}

          <FoodBreakdownChevronList
            items={visibleStagedItems}
            expandedMap={expandedStagedIds}
            isFilteredSingleMatch={
              stagedFilterQuery.trim().length > 0 && visibleStagedItems.length === 1
            }
            getSourceBadge={sourceBadgeLabel}
            onToggleItem={(rowId, currentlyExpanded) =>
              setExpandedStagedIds((prev) => ({
                ...prev,
                [rowId]: !currentlyExpanded,
              }))
            }
            onExpandAll={() =>
              setExpandedStagedIds((prev) => {
                const next = { ...prev };
                for (const it of visibleStagedItems) {
                  next[it.id] = true;
                }
                return next;
              })
            }
            onCollapseAll={() =>
              setExpandedStagedIds((prev) => {
                const next = { ...prev };
                for (const it of visibleStagedItems) {
                  next[it.id] = false;
                }
                return next;
              })
            }
            onRenameItem={(rowId, name) =>
              setStagedItems((prev) =>
                prev.map((p) => (p.id === rowId ? { ...p, name } : p))
              )
            }
            onUpdateGrams={updateStagedGrams}
            onUpdatePreparationState={updateStagedPreparationState}
            onRestoreOriginalEstimate={restoreOriginalEstimateForRow}
            onUpdateNutrient={updateStagedNutrient}
            onRemoveItem={(rowId) => {
              setStagedItems((prev) => prev.filter((p) => p.id !== rowId));
              setExpandedStagedIds((prev) => {
                if (!Object.prototype.hasOwnProperty.call(prev, rowId)) return prev;
                const next = { ...prev };
                delete next[rowId];
                return next;
              });
            }}
            onConfirmAsIs={confirmStagedRowAsIs}
            onApplyAlternative={applyAlternativeToStagedRow}
            onToggleSource={toggleItemSource}
            onRestoreDbValues={restoreDbValuesForRow}
          />

          {/* PART 4.2: "¿Falta algo?" quick add bar */}
          <div
            data-testid="staged-missing-anything-bar"
            className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--alba-hairline)] bg-[var(--alba-surface)] px-3.5 py-2.5"
          >
            <p className={`text-xs font-semibold ${ALBA_CLASSES.textPrimary}`}>
              ¿Falta algo? Añade salsas, aceite, bebidas o acompañamientos en un toque.
            </p>
            <Button
              variant="secondary"
              onClick={() => setInlineCatalogOpen((v) => !v)}
              leftIcon={<Plus className="w-4 h-4 text-[#F04E23]" />}
              className="min-h-[44px]"
            >
              Añadir alimento rápido
            </Button>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1 text-xs font-mono-num text-[var(--alba-ink)]">
              <div>
                <strong>Total comida:</strong> {stagedTotals.caloriesKcal} kcal · P {stagedTotals.proteinG}g · C{' '}
                {stagedTotals.carbsG}g · G {stagedTotals.fatG}g
                {stagedTotals.saturatedFatG !== null && ` (Sat. ${stagedTotals.saturatedFatG}g)`} · Fibra{' '}
                {stagedTotals.unavailableFiberCount === stagedItems.length
                  ? 'n/d'
                  : stagedTotals.unavailableFiberCount > 0
                  ? `${stagedTotals.fiberG}g (parcial)`
                  : `${stagedTotals.fiberG}g`}{' '}
                · Azúcares {stagedTotals.sugarsG}g · Na {stagedTotals.sodiumMg}mg
              </div>
              <div
                data-testid="live-projected-daily-totals"
                className={`text-[11px] ${ALBA_CLASSES.textMuted}`}
              >
                Proyección diaria al guardar: <strong className="text-[var(--alba-ink)]">{liveProjectedDaily.caloriesKcal} kcal</strong>
                {liveProjectedDaily.caloriesPct !== null ? ` (${liveProjectedDaily.caloriesPct}% objetivo)` : ''}
                {' · '}P {liveProjectedDaily.proteinG}g
                {liveProjectedDaily.proteinPct !== null ? ` (${liveProjectedDaily.proteinPct}%)` : ''}
                {' · '}C {liveProjectedDaily.carbsG}g · G {liveProjectedDaily.fatG}g
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleSaveAsMealTemplate}
                className="min-h-[44px] px-4 rounded-xl border border-[var(--alba-hairline-strong)] bg-white dark:bg-[#14171C] text-xs font-semibold text-[var(--alba-ink)] inline-flex items-center justify-center gap-1.5 hover:bg-black/[0.04] dark:hover:bg-white/[0.04]"
              >
                <BookmarkPlus className="w-4 h-4 text-[#F04E23]" />
                Guardar plantilla
              </button>
              <button
                type="button"
                disabled={savingLog}
                onClick={() => void handleConfirmAndSave()}
                className="min-h-[44px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
              >
                {savingLog ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Check className="w-4 h-4" />
                )}
                {savingLog
                  ? 'Guardando...'
                  : editingLogId
                  ? 'Guardar cambios en historial'
                  : 'Confirmar y guardar en historial'}
              </button>
            </div>
          </div>
        </div>
      )}

      {errorMsg && (
        <p className="text-xs font-semibold text-red-600 dark:text-red-400">{errorMsg}</p>
      )}
      {successMsg && (
        <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">{successMsg}</p>
      )}
    </div>
  );
};
