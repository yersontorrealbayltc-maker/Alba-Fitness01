import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  Droplets,
  Dumbbell,
  Eye,
  Info,
  Lock,
  Minimize2,
  Minus,
  MoreVertical,
  Pause,
  Play,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Timer,
  Trash2,
  Trophy,
  Unlock,
  X,
} from 'lucide-react';
import {
  AlbaCoachChatMessage,
  AlbaCoachMemory,
  AlbaCoachThread,
  AlbaLibraryItem,
  AlbaLibraryItemKind,
  AlbaTopicId,
  AttendanceLog,
  CustomExerciseRecord,
  ExecutedSetEntry,
  ExerciseItem,
  ExerciseLoadType,
  IntervalConfig,
  LIFT_MUSCLE_GROUPS,
  LiftLog,
  LiftMuscleGroup,
  MembershipTier,
  NutritionLog,
  PostWorkoutFeeling,
  RoutineDiscipline,
  RoutineFocus,
  RoutineFolder,
  SCHEMA_BOUNDS,
  TrainingProgramRecord,
  UserAppPreferences,
  UserProfile,
  WeightLog,
  WorkoutRoutine,
} from '../types';
import { ExerciseCatalogEntry, inferExerciseLoadType } from '../data/exerciseCatalog';
import {
  buildDisciplineStarterRoutine,
  buildRoutinesFromPresetProgram,
  DISCIPLINE_SPECS,
  filterPresetPrograms,
  getDisciplineSpec,
  getDisciplineUnlockStatus,
  PRESET_TRAINING_PROGRAMS,
} from '../utils/disciplineEngine';
import {
  computeDropSetLoads,
  parseExerciseMethodologyMeta,
  resolveDynamicRestPlan,
} from '../utils/routineMethodologyEngine';
import {
  calculateCurrentStreak,
  computeExecutedWeeklyMuscleVolume,
  computeExerciseLiftStats,
  computeWeeklyMuscleVolume,
  DAY_CODES,
  DAY_LABELS,
  FEELING_LABELS,
  FOCUS_LABELS,
  getCurrentWeekDates,
  getTodayDayCode,
  getTodayKey,
  GOAL_LABELS,
  isCountableAttendanceLog,
  LEVEL_LABELS,
  normalizeExerciseKey,
} from '../utils/fitnessUtils';
import {
  computeWeeklyCompliance,
  detectScheduleDayConflicts,
  getRestDaysFromRoutines,
} from '../utils/trainingPlanner';
import {
  deleteCustomExercise,
  deleteRoutineFolder,
  getEffectiveTier,
  saveCustomExercise,
  saveRoutineFolder,
  subscribeCustomExercises,
  subscribeRoutineFolders,
} from '../services/gymService';
import { ALBA_CLASSES } from '../design/tokens';
import { HydrationGuideCard } from './HydrationGuideCard';
import { Button, Card, ProgressRing } from './ui';
import { generateRoutinesPdf, triggerBlobDownload } from '../utils/routinesPdfExport';
import {
  evaluateWorkoutSessionIntegrity,
  isDuplicateLiftLogForSession,
} from '../utils/sessionIntegrity';
import {
  computeContextTrainingStats,
  type TrainingStatsDomain,
} from '../utils/trainingContextStats';
import { AutonomousTrainingCommandPanel } from './routines/AutonomousTrainingCommandPanel';
import { AnatomyBiomechanicsLibraryPanel } from './routines/AnatomyBiomechanicsLibraryPanel';
import {
  deduplicateRoutineCatalog,
} from '../utils/routineCatalog';
import {
  computeRoutineMuscleHighlights,
  readLocalCustomExercises,
  readLocalFolders,
  writeLocalCustomExercises,
  writeLocalFolders,
} from '../utils/routineBuilderUtils';
import {
  readLocalQuickTestSessions,
  saveLocalQuickTestSession,
  type QuickTestSessionRecord,
} from '../utils/workoutHistory';
import { WorkoutHistoryPanel } from './WorkoutHistoryPanel';
import { ExerciseHeroVisual } from './routines/ExerciseHeroVisual';
import { MuscleMapSvg } from './routines/MuscleMapSvg';
import { MyRoutinesSection } from './routines/MyRoutinesSection';
import { TrainingProgramsLibraryView } from './routines/TrainingProgramsLibraryView';
import { TrainingProgramDetailView } from './routines/TrainingProgramDetailView';
import { isOwnerPilotGymActive } from '../trainingEngine/unifiedEngine';
import { SmartWodTimersPanel } from './routines/SmartWodTimersPanel';
import { TimedCountdownProgressRing } from './routines/TimedCountdownProgressRing';
import { TrainingStatusBanners } from './routines/TrainingStatusBanners';
import {
  buildTrainingExplorerItems,
  TrainingExclusiveArea,
  TrainingExplorerPillNav,
  type TrainingExplorerPillId,
} from './routines/TrainingExplorerPillNav';
import type { MiniCoachExternalSignal } from './MiniAlbaCoach3D';
import type { SessionAchievedPr } from './routines/WorkoutSummaryModal';
import type { MyTrainingSubTabId, TrainingSectionId } from '../utils/appHashRouter';
import {
  adjustRestOnTimer,
  computeEffectiveElapsedSeconds,
  createInitialWorkoutTimer,
  hasRecordedSessionProgress,
  hydrateWorkoutTimer,
  pauseWorkoutTimer,
  resumeWorkoutTimer,
  startRestOnTimer,
  syncWorkoutTimerFromClock,
  type WorkoutTimerSnapshot,
} from '../utils/workoutSessionTimerEngine';
import {
  computeDomainProgressionAdvice,
  computeDoubleProgressionSuggestions,
  describeRpeHuman,
  detectInstantSetPr,
  DoubleProgressionSuggestion,
  getPreviousExercisePerformance,
  RPE_HUMAN_SCALE,
} from '../utils/progressiveOverloadEngine';
import {
  convertDisplayToKg,
  convertKgToDisplay,
  formatWeightUnit,
} from '../utils/i18n';
import {
  afterNextPaint,
  finishPerfMark,
  markPerfStart,
  measurePerfSync,
  recordPerfSample,
  startPerfTimer,
} from '../utils/perf';
import {
  ACTIVE_WORKOUT_SESSION_SCHEMA_VERSION,
  clearPersistedActiveWorkoutSession,
  getCurrentWorkoutTabId,
  isWorkoutSessionExpired,
  readPersistedActiveWorkoutSession,
  subscribeActiveWorkoutStorageSync,
  tryVibrateIfVisible,
  writePersistedActiveWorkoutSession,
  type ActiveWorkoutBackgroundSummary,
  type ExpiredActiveWorkoutSnapshot,
} from '../utils/activeWorkoutSessionStorage';

const ExerciseGuideModal = lazy(() =>
  import('./ExerciseGuideModal').then((m) => ({ default: m.ExerciseGuideModal }))
);
const ExerciseExplorerModal = lazy(() =>
  import('./ExerciseExplorerModal').then((m) => ({ default: m.ExerciseExplorerModal }))
);
const AlbaFormModal = lazy(() =>
  import('./AlbaFormModal').then((m) => ({ default: m.AlbaFormModal }))
);
const AlbaTrainingWizardModal = lazy(() =>
  import('./AlbaTrainingWizardModal').then((m) => ({ default: m.AlbaTrainingWizardModal }))
);
const AlbaIntelligenceHub = lazy(() =>
  import('./AlbaIntelligenceHub').then((m) => ({ default: m.AlbaIntelligenceHub }))
);
const MiniAlbaCoach3D = lazy(() =>
  import('./MiniAlbaCoach3D').then((m) => ({ default: m.MiniAlbaCoach3D }))
);
const RoutineEditorModal = lazy(() =>
  import('./routines/RoutineEditorModal').then((m) => ({ default: m.RoutineEditorModal }))
);
const AiRoutineWizardModal = lazy(() =>
  import('./routines/AiRoutineWizardModal').then((m) => ({ default: m.AiRoutineWizardModal }))
);
const WorkoutSummaryModal = lazy(() =>
  import('./routines/WorkoutSummaryModal').then((m) => ({ default: m.WorkoutSummaryModal }))
);
const ExerciseProgressAndRanksModal = lazy(() =>
  import('./routines/ExerciseProgressAndRanksModal').then((m) => ({
    default: m.ExerciseProgressAndRanksModal,
  }))
);

interface RoutinesViewProps {
  profile: UserProfile;
  routines: WorkoutRoutine[];
  trainingPrograms?: TrainingProgramRecord[];
  logs: AttendanceLog[];
  liftLogs: LiftLog[];
  weights?: WeightLog[];
  nutritionLogs?: NutritionLog[];
  coachMemory?: AlbaCoachMemory | null;
  coachThreads?: AlbaCoachThread[];
  coachLibrary?: AlbaLibraryItem[];
  latestWeightKg?: number;
  userAppPrefs?: UserAppPreferences;
  effectiveTier?: MembershipTier;
  isAdmin?: boolean;
  isActiveTab?: boolean;
  onSaveCoachMemory?: (
    updates: Partial<Omit<AlbaCoachMemory, 'userId' | 'createdAt' | 'updatedAt'>>
  ) => Promise<void>;
  onClearCoachMemory?: () => Promise<void>;
  onSaveCoachThread?: (payload: {
    id?: string;
    title?: string;
    activeTopicId: AlbaTopicId;
    pausedTopicIds: AlbaTopicId[];
    messages: AlbaCoachChatMessage[];
  }) => Promise<AlbaCoachThread>;
  onRenameCoachThread?: (threadId: string, newTitle: string) => Promise<void>;
  onDeleteCoachThread?: (threadId: string) => Promise<void>;
  onSaveLibraryItem?: (payload: {
    id?: string;
    kind: AlbaLibraryItemKind;
    title: string;
    topicId?: AlbaTopicId;
    topicLabel?: string;
    summary: string;
    content: string;
    exerciseName?: string;
    muscleGroup?: string;
    evidenceIds?: string[];
    pinned?: boolean;
  }) => Promise<AlbaLibraryItem>;
  onTogglePinLibraryItem?: (itemId: string, pinned: boolean) => Promise<void>;
  onDeleteLibraryItem?: (itemId: string) => Promise<void>;
  onGoToProgress?: () => void;
  onOpenNutritionScanner?: () => void;
  onSaveRoutine: (
    routine: Omit<WorkoutRoutine, 'createdAt' | 'updatedAt'>,
    isNew: boolean
  ) => Promise<void>;
  onDeleteRoutine: (routineId: string) => Promise<void>;
  onSaveTrainingProgram?: (
    programRecord: Omit<TrainingProgramRecord, 'createdAt' | 'updatedAt'>,
    routinesToSave: Array<Omit<WorkoutRoutine, 'createdAt' | 'updatedAt'>>
  ) => Promise<void>;
  onApplyProgramAdaptation?: (
    programId: string,
    updates: {
      status: TrainingProgramRecord['status'];
      currentVersion: number;
      versionsJson: string;
      periodizationJson?: string;
    },
    updatedRoutines: Array<Omit<WorkoutRoutine, 'createdAt' | 'updatedAt'>>
  ) => Promise<void>;
  onDeleteTrainingProgram?: (programId: string) => Promise<void>;
  onRegenerateRoutines: () => Promise<void>;
  onCompleteWorkoutAttendance: (
    routine: WorkoutRoutine,
    elapsedMinutes: number,
    feeling?: PostWorkoutFeeling | '',
    customNotes?: string
  ) => Promise<void>;
  onSaveLift: (payload: {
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
  onShareToCommunity?: (prefillText: string) => void;
  onShareToChat?: (prefillText: string) => void;
  onActiveWorkoutChange?: (active: boolean) => void;
  isOnline?: boolean;
  controlledTrainingSection?: TrainingSectionId;
  onChangeTrainingSection?: (section: TrainingSectionId) => void;
  selectedProgramId?: string | null;
  onSelectProgramId?: (programId: string | null) => void;
  controlledMyTrainingSubTab?: MyTrainingSubTabId;
  onChangeMyTrainingSubTab?: (subTab: MyTrainingSubTabId) => void;
  onActiveWorkoutSummaryChange?: (summary: ActiveWorkoutBackgroundSummary | null) => void;
  onWorkoutSessionExpired?: (snapshot: ExpiredActiveWorkoutSnapshot | null) => void;
  resumeActiveWorkoutTrigger?: number;
  explorerResetSignal?: number;
  initialExplorerHubOpen?: boolean;
  onExplorerHubOpenChange?: (open: boolean) => void;
  savedScrollY?: number;
}

export type { ActiveWorkoutBackgroundSummary };

interface ExecutedExerciseLog {
  weightInput: string;
  repsInput: string;
  rpeInput: string;
}

interface ExecutedSetDraft {
  weightKg: number;
  addedLoadKg: number;
  assistanceKg: number;
  reps: number;
  durationSeconds: number;
  rpe: string;
  rir: string;
  completed: boolean;
}

function playLightweightBeep(frequency = 760, durationMs = 120): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = frequency;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + durationMs / 1000);
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, durationMs + 60);
  } catch {
    // Ignore autoplay/device audio restriction
  }
}

function parseFirstPositiveInt(rawReps: string, fallback = 10): number {
  const match = (rawReps || '').match(/\d+/);
  if (!match) return fallback;
  const parsed = Number(match[0]);
  if (!Number.isFinite(parsed) || parsed < 1) return fallback;
  return Math.min(SCHEMA_BOUNDS.MAX_LIFT_REPS, Math.round(parsed));
}

function mapToLiftMuscleGroup(rawGroup: string): LiftMuscleGroup {
  const lower = (rawGroup || '').toLowerCase();
  if (lower.includes('pecho') || lower.includes('pectoral')) return 'Pecho';
  if (
    lower.includes('espalda') ||
    lower.includes('dorsal') ||
    lower.includes('posterior') ||
    lower.includes('trapecio')
  ) {
    return 'Espalda';
  }
  if (
    lower.includes('pierna') ||
    lower.includes('cuádricep') ||
    lower.includes('cuadricep') ||
    lower.includes('glúteo') ||
    lower.includes('gluteo') ||
    lower.includes('isquio') ||
    lower.includes('pantorrilla')
  ) {
    return 'Piernas';
  }
  if (lower.includes('hombro') || lower.includes('deltoide')) return 'Hombros';
  if (
    lower.includes('brazo') ||
    lower.includes('bícep') ||
    lower.includes('bicep') ||
    lower.includes('trícep') ||
    lower.includes('tricep')
  ) {
    return 'Brazos';
  }
  if (lower.includes('core') || lower.includes('abdom') || lower.includes('plancha')) {
    return 'Core';
  }
  const exact = LIFT_MUSCLE_GROUPS.find((g) => g.toLowerCase() === lower.trim());
  return exact || 'Full Body';
}

export const RoutinesView: React.FC<RoutinesViewProps> = ({
  profile,
  routines,
  trainingPrograms = [],
  logs,
  liftLogs,
  weights = [],
  nutritionLogs = [],
  coachMemory = null,
  coachThreads = [],
  coachLibrary = [],
  latestWeightKg,
  userAppPrefs,
  effectiveTier,
  isAdmin = false,
  isActiveTab = true,
  onSaveCoachMemory,
  onClearCoachMemory,
  onSaveCoachThread,
  onRenameCoachThread,
  onDeleteCoachThread,
  onSaveLibraryItem,
  onTogglePinLibraryItem,
  onDeleteLibraryItem,
  onGoToProgress,
  onOpenNutritionScanner,
  onSaveRoutine,
  onDeleteRoutine,
  onSaveTrainingProgram,
  onApplyProgramAdaptation,
  onDeleteTrainingProgram,
  onRegenerateRoutines,
  onCompleteWorkoutAttendance,
  onSaveLift,
  onShareToCommunity,
  onShareToChat,
  onActiveWorkoutChange,
  isOnline = true,
  controlledTrainingSection,
  onChangeTrainingSection,
  selectedProgramId: controlledSelectedProgramId,
  onSelectProgramId,
  controlledMyTrainingSubTab,
  onChangeMyTrainingSubTab,
  onActiveWorkoutSummaryChange,
  onWorkoutSessionExpired,
  resumeActiveWorkoutTrigger = 0,
  explorerResetSignal = 0,
  initialExplorerHubOpen,
  onExplorerHubOpenChange,
  savedScrollY = 0,
}) => {
  const historySearchInputRef = useRef<HTMLInputElement | null>(null);
  const trainingMountStartRef = useRef<number>(
    typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? performance.now()
      : Date.now()
  );
  const initialTrainingOpenRecordedRef = useRef(false);
  const initialScrollRestoredRef = useRef(false);
  const routinesCountRef = useRef(routines.length);
  routinesCountRef.current = routines.length;
  const onActiveWorkoutSummaryChangeRef = useRef(onActiveWorkoutSummaryChange);
  onActiveWorkoutSummaryChangeRef.current = onActiveWorkoutSummaryChange;
  const onWorkoutSessionExpiredRef = useRef(onWorkoutSessionExpired);
  onWorkoutSessionExpiredRef.current = onWorkoutSessionExpired;
  const onExplorerHubOpenChangeRef = useRef(onExplorerHubOpenChange);
  onExplorerHubOpenChangeRef.current = onExplorerHubOpenChange;
  const lastEmittedSummarySigRef = useRef<string>('null');
  const writeLockedByOtherTabRef = useRef<boolean>(false);

  useEffect(() => {
    if (!isActiveTab) return;
    return afterNextPaint(() => {
      if (!initialScrollRestoredRef.current && savedScrollY > 0 && typeof window !== 'undefined') {
        initialScrollRestoredRef.current = true;
        try {
          window.scrollTo({ top: savedScrollY, behavior: 'auto' });
        } catch {
          // Ignorar en entornos sin scrollTo
        }
      }
      const closed = finishPerfMark('training_open', 'training_open', {
        label: 'Abrir Entrenamiento',
        meta: { routinesCount: routinesCountRef.current },
      });
      if (!closed && !initialTrainingOpenRecordedRef.current) {
        const now =
          typeof performance !== 'undefined' && typeof performance.now === 'function'
            ? performance.now()
            : Date.now();
        recordPerfSample('training_open', Math.max(0, now - trainingMountStartRef.current), {
          label: 'Abrir Entrenamiento',
          meta: { routinesCount: routinesCountRef.current, directMount: true },
        });
      }
      initialTrainingOpenRecordedRef.current = true;
    });
  }, [isActiveTab, savedScrollY]);

  const [activeDrawer, setActiveDrawer] = useState<
    'routines' | 'history' | 'stats' | 'planner' | 'hydration_settings' | 'hub' | null
  >(null);
  const [cleaningDuplicates, setCleaningDuplicates] = useState(false);
  const [quickTestSessions, setQuickTestSessions] = useState<QuickTestSessionRecord[]>(() =>
    readLocalQuickTestSessions(profile.uid)
  );
  const [folders, setFolders] = useState<RoutineFolder[]>(() => readLocalFolders(profile.uid));
  const [customExercises, setCustomExercises] = useState<CustomExerciseRecord[]>(() =>
    readLocalCustomExercises(profile.uid)
  );
  const [disciplineTab, setDisciplineTab] = useState<'base' | 'specialized'>('specialized');
  const [activatingDiscipline, setActivatingDiscipline] = useState<RoutineDiscipline | null>(null);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');
  const [actionNotice, setActionNotice] = useState('');
  const [lastSavedProgramNotice, setLastSavedProgramNotice] = useState<{
    id: string;
    title: string;
    sessionsCount: number;
  } | null>(null);
  const [showVolumeBreakdown, setShowVolumeBreakdown] = useState(true);
  const [showStatsMethodExplanation, setShowStatsMethodExplanation] = useState(false);

  useEffect(() => {
    setQuickTestSessions(readLocalQuickTestSessions(profile.uid));
    setFolders(readLocalFolders(profile.uid));
    setCustomExercises(readLocalCustomExercises(profile.uid));
  }, [profile.uid]);

  useEffect(() => {
    let active = true;
    const unsubFolders = subscribeRoutineFolders(profile.uid, (list) => {
      if (!active) return;
      setFolders(list);
      writeLocalFolders(profile.uid, list);
    });
    const unsubCustom = subscribeCustomExercises(profile.uid, (list) => {
      if (!active) return;
      setCustomExercises(list);
      writeLocalCustomExercises(profile.uid, list);
    });
    return () => {
      active = false;
      unsubFolders();
      unsubCustom();
    };
  }, [profile.uid]);

  // Organized 6-section Training Navigation (Hoy | Mis rutinas | Mis programas | Crear rutina | Biblioteca | Mi entrenamiento)
  const [localTrainingSection, setLocalTrainingSection] = useState<TrainingSectionId>('routines');
  const trainingSection: TrainingSectionId = controlledTrainingSection ?? localTrainingSection;
  const [isExplorerHubOpen, setIsExplorerHubOpenState] = useState<boolean>(
    () => (initialExplorerHubOpen !== undefined ? initialExplorerHubOpen : !controlledSelectedProgramId)
  );
  const setIsExplorerHubOpen = (next: boolean) => {
    setIsExplorerHubOpenState(next);
    onExplorerHubOpenChangeRef.current?.(next);
  };

  useEffect(() => {
    if (explorerResetSignal > 0) {
      setLocalSelectedProgramId(null);
      onSelectProgramId?.(null);
      setIsExplorerHubOpenState(true);
      onExplorerHubOpenChangeRef.current?.(true);
    }
  }, [explorerResetSignal, onSelectProgramId]);

  const setTrainingSection = (sec: TrainingSectionId) => {
    setLocalTrainingSection(sec);
    onChangeTrainingSection?.(sec);
    setIsExplorerHubOpen(false);
  };

  const [localSelectedProgramId, setLocalSelectedProgramId] = useState<string | null>(null);
  const selectedProgramId =
    controlledSelectedProgramId !== undefined ? controlledSelectedProgramId : localSelectedProgramId;
  const setSelectedProgramId = (programId: string | null) => {
    setLocalSelectedProgramId(programId);
    onSelectProgramId?.(programId);
  };

  const [localMyTrainingSubTab, setLocalMyTrainingSubTab] =
    useState<MyTrainingSubTabId>('history');
  const myTrainingSubTab: MyTrainingSubTabId = controlledMyTrainingSubTab ?? localMyTrainingSubTab;
  const setMyTrainingSubTab = (tab: MyTrainingSubTabId) => {
    setLocalMyTrainingSubTab(tab);
    onChangeMyTrainingSubTab?.(tab);
  };

  const openWorkoutHistoryDrawer = () => {
    setMyTrainingSubTab('history');
    setTrainingSection('my_training');
    setTimeout(() => {
      historySearchInputRef.current?.focus();
    }, 80);
  };

  // Builder Modal state (powered by RoutineEditorModal)
  const [editingRoutine, setEditingRoutine] = useState<WorkoutRoutine | null>(null);
  const [draftNewRoutine, setDraftNewRoutine] = useState<WorkoutRoutine | null>(null);
  const [isNewModal, setIsNewModal] = useState(false);
  const [aiRoutineWizardOpen, setAiRoutineWizardOpen] = useState(false);

  // Alba Movement, Alba Form, and Alba Training modals
  const [explorerOpen, setExplorerOpenState] = useState(false);
  const setExplorerOpen = (next: boolean) => {
    if (next && !explorerOpen) {
      markPerfStart('library_open');
    }
    setExplorerOpenState(next);
  };
  const [formCheckOpen, setFormCheckOpen] = useState(false);
  const [generatorOpen, setGeneratorOpen] = useState(false);

  // Active Workout Mode & Movement Example Guide state
  const [activeRoutine, setActiveRoutine] = useState<WorkoutRoutine | null>(null);
  const pendingWorkoutOpenTimerRef = useRef<ReturnType<typeof startPerfTimer> | null>(null);

  useEffect(() => {
    if (!activeRoutine || !pendingWorkoutOpenTimerRef.current) return;
    const timer = pendingWorkoutOpenTimerRef.current;
    pendingWorkoutOpenTimerRef.current = null;
    return afterNextPaint(() => {
      timer.stop({
        label: `Abrir sesión: ${activeRoutine.title}`,
        meta: { exercises: activeRoutine.exercises.length },
      });
    });
  }, [activeRoutine]);
  const [activeExerciseIndex, setActiveExerciseIndex] = useState(0);
  const [showAllActiveExercises, setShowAllActiveExercises] = useState(false);
  const [executedSetRows, setExecutedSetRows] = useState<Record<string, ExecutedSetDraft[]>>({});
  const [exercisePainScores, setExercisePainScores] = useState<Record<string, number>>({});
  const isPilotLiveSession = Boolean(
    activeRoutine &&
      isOwnerPilotGymActive(isAdmin) &&
      (activeRoutine.methodologyId === 'pilot_gym_general' ||
        activeRoutine.title.includes('[Piloto'))
  );
  const [completedSets, setCompletedSets] = useState<Record<string, boolean>>({});
  const [executedStats, setExecutedStats] = useState<Record<string, ExecutedExerciseLog>>({});
  const [syncExecutedLifts, setSyncExecutedLifts] = useState(true);
  const [workoutFeeling, setWorkoutFeeling] = useState<PostWorkoutFeeling | ''>('');
  const [workoutSeconds, setWorkoutSeconds] = useState(0);
  const [restSecondsLeft, setRestSecondsLeft] = useState(0);
  const [restDurationTotal, setRestDurationTotal] = useState(0);
  const [restLabel, setRestLabel] = useState('Descanso entre series');
  const [finishingWorkout, setFinishingWorkout] = useState(false);
  const [workoutError, setWorkoutError] = useState('');
  const [guideExercise, setGuideExercise] = useState<ExerciseItem | null>(null);
  const [progressRanksTab, setProgressRanksTab] = useState<'progress' | 'ranks' | null>(null);
  const [progressRanksExercise, setProgressRanksExercise] = useState<string | undefined>(undefined);
  const [expandedSetKey, setExpandedSetKey] = useState<string | null>(null);
  const openExerciseProgress = (tab: 'progress' | 'ranks' = 'progress', exerciseName?: string) => {
    setProgressRanksExercise(exerciseName);
    setProgressRanksTab(tab);
  };
  const [wakeLockEnabled, setWakeLockEnabled] = useState(false);
  const [activeExerciseMenuId, setActiveExerciseMenuId] = useState<string | null>(null);
  const [editingNoteExerciseId, setEditingNoteExerciseId] = useState<string | null>(null);
  const [quickNoteDraft, setQuickNoteDraft] = useState('');
  const [quickNoteError, setQuickNoteError] = useState('');
  const [activeSessionCheckIn, setActiveSessionCheckIn] = useState<
    'normal' | 'fatigued' | 'discomfort'
  >('normal');
  const [presetLevelFilter, setPresetLevelFilter] = useState<
    'all' | 'beginner' | 'intermediate' | 'advanced'
  >('all');
  const [presetDisciplineFilter, setPresetDisciplineFilter] = useState<string>('all');
  const [addingPresetId, setAddingPresetId] = useState<string | null>(null);
  const [presetAddedMessage, setPresetAddedMessage] = useState<string>('');
  const [explorerInsertTarget, setExplorerInsertTarget] = useState<
    | { mode: 'editor' }
    | { mode: 'append_active' }
    | { mode: 'replace_active'; exerciseId: string }
  >({ mode: 'editor' });
  const [workoutSummaryState, setWorkoutSummaryState] = useState<{
    routine: WorkoutRoutine;
    elapsedMinutes: number;
    completedSetsCount: number;
    totalSetsCount: number;
    totalVolumeKg: number;
    achievedPrs: SessionAchievedPr[];
    suggestions: DoubleProgressionSuggestion[];
  } | null>(null);

  const wakeLockSentinelRef = useRef<{ release: () => Promise<void> } | null>(null);
  const offlineQueueStorageKey = `alba_offline_workout_queue_${profile.uid}`;

  useEffect(() => {
    if (!activeDrawer) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === 'Escape' &&
        !isNewModal &&
        !editingRoutine &&
        !guideExercise &&
        !explorerOpen &&
        !formCheckOpen &&
        !generatorOpen &&
        !aiRoutineWizardOpen
      ) {
        setActiveDrawer(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeDrawer,
    isNewModal,
    editingRoutine,
    guideExercise,
    explorerOpen,
    formCheckOpen,
    generatorOpen,
    aiRoutineWizardOpen,
  ]);

  // Adaptive Interval & Isometric Timers in Active Workout
  const [intervalState, setIntervalState] = useState<{
    running: boolean;
    phase: 'work' | 'rest';
    round: number;
    secondsLeft: number;
  }>({
    running: false,
    phase: 'work',
    round: 1,
    secondsLeft: 0,
  });
  const [activeHoldTimer, setActiveHoldTimer] = useState<{
    exId: string;
    secondsLeft: number;
    totalSeconds: number;
  } | null>(null);
  const [activeTimedExerciseRing, setActiveTimedExerciseRing] = useState<{
    exId: string;
    title: string;
    durationSeconds: number;
  } | null>(null);
  const [pausedRecoveryDraft, setPausedRecoveryDraft] = useState<{
    routineId: string;
    routineTitle: string;
    completedSets: Record<string, boolean>;
    executedStats: Record<string, ExecutedExerciseLog>;
    executedSetRows?: Record<string, ExecutedSetDraft[]>;
    activeExerciseIndex?: number;
    exercisesOverride?: ExerciseItem[];
    workoutSeconds: number;
    workoutFeeling: PostWorkoutFeeling | '';
    timerSnapshot?: WorkoutTimerSnapshot;
  } | null>(null);
  const [workoutTimer, setWorkoutTimer] = useState<WorkoutTimerSnapshot | null>(null);
  const workoutTimerRef = useRef<WorkoutTimerSnapshot | null>(null);
  const [workoutMinimized, setWorkoutMinimized] = useState(false);
  const [confirmDiscardWorkout, setConfirmDiscardWorkout] = useState(false);
  const [testSessionNotice, setTestSessionNotice] = useState<{
    title: string;
    explanation: string;
  } | null>(null);
  const [reviewPendingNotice, setReviewPendingNotice] = useState<{
    title: string;
    explanation: string;
  } | null>(null);
  const [statsDomainFilter, setStatsDomainFilter] = useState<TrainingStatsDomain | 'auto'>('auto');
  const [showContextStatsCockpit, setShowContextStatsCockpit] = useState(false);
  const [miniCoachSignal, setMiniCoachSignal] = useState<MiniCoachExternalSignal | null>(null);
  const setCheckTimestampsRef = useRef<number[]>([]);
  const usedActiveTimerRef = useRef<boolean>(false);
  const intervalConfigRef = useRef<IntervalConfig | null>(null);
  const attendanceSavedRef = useRef<string>('');
  const finishingLockRef = useRef<boolean>(false);
  const syncedExerciseIdsRef = useRef<Set<string>>(new Set());
  const prevIntervalSignalRef = useRef<string>('');
  const [restFinishedAtMs, setRestFinishedAtMs] = useState<number | null>(null);
  const lastActivityAtMsRef = useRef<number>(Date.now());

  const commitWorkoutTimer = (next: WorkoutTimerSnapshot | null) => {
    workoutTimerRef.current = next;
    setWorkoutTimer(next);
    if (!next) {
      setRestSecondsLeft(0);
      setRestFinishedAtMs(null);
      setActiveHoldTimer(null);
      return;
    }
    lastActivityAtMsRef.current = Date.now();
    setWorkoutSeconds(computeEffectiveElapsedSeconds(next));
    setRestSecondsLeft(next.restRemainingSeconds);
    if (next.restRemainingSeconds > 0) {
      setRestFinishedAtMs(null);
    }
    if (next.holdTimer && next.holdTimer.remainingSeconds > 0) {
      setActiveHoldTimer({
        exId: next.holdTimer.exId,
        secondsLeft: next.holdTimer.remainingSeconds,
        totalSeconds: next.holdTimer.totalSeconds,
      });
    } else {
      setActiveHoldTimer(null);
    }
    if (next.intervalTimer) {
      setIntervalState({
        running: next.intervalTimer.running,
        phase: next.intervalTimer.phase,
        round: next.intervalTimer.round,
        secondsLeft: next.intervalTimer.remainingSeconds,
      });
    }
  };

  const isWorkoutPaused = Boolean(workoutTimer?.isPaused);

  useEffect(() => {
    if (isActiveTab && restFinishedAtMs !== null) {
      setRestFinishedAtMs(null);
    }
  }, [isActiveTab, restFinishedAtMs]);

  useEffect(() => {
    if (resumeActiveWorkoutTrigger <= 0) return;
    if (activeRoutine) {
      setWorkoutMinimized(false);
      return;
    }
    if (pausedRecoveryDraft) {
      const match = routines.find((r) => r.id === pausedRecoveryDraft.routineId);
      if (match) {
        startWorkout(match, pausedRecoveryDraft);
      }
    }
  }, [resumeActiveWorkoutTrigger, activeRoutine, pausedRecoveryDraft, routines]);

  const resolvedTier = effectiveTier ?? getEffectiveTier(profile);
  const preferredWeightUnit = userAppPrefs?.weightUnit || 'kg';
  const validLogs = useMemo(() => logs.filter(isCountableAttendanceLog), [logs]);
  const currentStreak = useMemo(
    () =>
      calculateCurrentStreak(validLogs, {
        protectedDateKeys: userAppPrefs?.streakProtectedDateKeys,
        restDayCodes: userAppPrefs?.restDayCodes,
      }),
    [validLogs, userAppPrefs?.streakProtectedDateKeys, userAppPrefs?.restDayCodes]
  );

  const disciplineUnlockMap = useMemo(() => {
    const map = new Map<RoutineDiscipline, ReturnType<typeof getDisciplineUnlockStatus>>();
    for (const spec of DISCIPLINE_SPECS) {
      map.set(
        spec.id,
        getDisciplineUnlockStatus(spec.id, {
          sessionsCount: validLogs.length,
          streakDays: currentStreak,
          level: profile.level,
          effectiveTier: resolvedTier,
          isAdmin,
        })
      );
    }
    return map;
  }, [validLogs.length, currentStreak, profile.level, resolvedTier, isAdmin]);

  const activeRoutineDisciplineSpec = useMemo(
    () =>
      activeRoutine
        ? getDisciplineSpec(activeRoutine.discipline, activeRoutine.focus)
        : null,
    [activeRoutine]
  );

  useEffect(() => {
    onActiveWorkoutChange?.(Boolean(activeRoutine));
    return () => {
      onActiveWorkoutChange?.(false);
    };
  }, [activeRoutine, onActiveWorkoutChange]);

  useEffect(() => {
    if (!activeRoutine || !wakeLockEnabled) {
      if (wakeLockSentinelRef.current) {
        void wakeLockSentinelRef.current.release().catch(() => {});
        wakeLockSentinelRef.current = null;
      }
      return;
    }
    let cancelled = false;
    const navWithWakeLock = navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
    };
    if (navWithWakeLock.wakeLock?.request) {
      navWithWakeLock.wakeLock
        .request('screen')
        .then((sentinel) => {
          if (cancelled) {
            void sentinel.release().catch(() => {});
            return;
          }
          wakeLockSentinelRef.current = sentinel;
        })
        .catch(() => {});
    }
    return () => {
      cancelled = true;
      if (wakeLockSentinelRef.current) {
        void wakeLockSentinelRef.current.release().catch(() => {});
        wakeLockSentinelRef.current = null;
      }
    };
  }, [activeRoutine, wakeLockEnabled]);

  useEffect(() => {
    let flushing = false;
    const flushOfflineQueue = async () => {
      if (flushing || typeof navigator === 'undefined' || !navigator.onLine) return;
      try {
        const raw = localStorage.getItem(offlineQueueStorageKey);
        if (!raw) return;
        const queue = JSON.parse(raw) as Array<{
          routine: WorkoutRoutine;
          elapsedMinutes: number;
          feeling: PostWorkoutFeeling | '';
          attendanceNote: string;
          pendingLifts: Array<Parameters<typeof onSaveLift>[0]>;
        }>;
        if (!Array.isArray(queue) || queue.length === 0) return;
        flushing = true;
        const remaining: typeof queue = [];
        let flushedCount = 0;
        for (const item of queue) {
          try {
            await onCompleteWorkoutAttendance(
              item.routine,
              item.elapsedMinutes,
              item.feeling,
              item.attendanceNote
            );
            for (const liftPayload of item.pendingLifts) {
              await onSaveLift(liftPayload);
            }
            flushedCount += 1;
          } catch {
            remaining.push(item);
          }
        }
        if (remaining.length === 0) {
          localStorage.removeItem(offlineQueueStorageKey);
        } else {
          localStorage.setItem(offlineQueueStorageKey, JSON.stringify(remaining));
        }
        if (flushedCount > 0) {
          setActionNotice(
            `Conexión restablecida: se sincronizaron ${flushedCount} sesión${
              flushedCount === 1 ? '' : 'es'
            } guardada${flushedCount === 1 ? '' : 's'} sin conexión.`
          );
        }
      } catch {
        // Ignore corrupt offline queue
      } finally {
        flushing = false;
      }
    };
    void flushOfflineQueue();
    window.addEventListener('online', flushOfflineQueue);
    return () => {
      window.removeEventListener('online', flushOfflineQueue);
    };
  }, [offlineQueueStorageKey, onCompleteWorkoutAttendance, onSaveLift]);

  useEffect(() => {
    if (activeRoutine || routines.length === 0) return;
    const { session, expired, expiredSnapshot } = readPersistedActiveWorkoutSession(profile.uid);
    if (expired || !session) {
      if (expired) {
        lastEmittedSummarySigRef.current = 'null';
        onActiveWorkoutSummaryChangeRef.current?.(null);
        if (expiredSnapshot) {
          onWorkoutSessionExpiredRef.current?.(expiredSnapshot);
        }
      }
      setPausedRecoveryDraft(null);
      return;
    }
    const match = routines.find((r) => r.id === session.routineId);
    if (!match) return;
    lastActivityAtMsRef.current = session.lastActivityAtMs;
    setPausedRecoveryDraft({
      routineId: match.id,
      routineTitle: match.title,
      completedSets: session.completedSets,
      executedStats: session.executedStats,
      ...(session.executedSetRows ? { executedSetRows: session.executedSetRows } : {}),
      activeExerciseIndex: session.activeExerciseIndex,
      ...(session.exercisesOverride && session.exercisesOverride.length > 0
        ? { exercisesOverride: session.exercisesOverride }
        : {}),
      workoutSeconds: session.workoutSeconds,
      workoutFeeling: session.workoutFeeling,
      ...(session.timerSnapshot ? { timerSnapshot: session.timerSnapshot } : {}),
    });
  }, [activeRoutine, routines, profile.uid]);

  // Coordinación multi-pestaña: si otra pestaña toma el control o limpia la sesión, esta pestaña cede escritura
  useEffect(() => {
    const currentTabId = getCurrentWorkoutTabId();
    return subscribeActiveWorkoutStorageSync(
      profile.uid,
      ({ session, expired, expiredSnapshot }) => {
        if (!session) {
          writeLockedByOtherTabRef.current = false;
          if (expired && expiredSnapshot) {
            onWorkoutSessionExpiredRef.current?.(expiredSnapshot);
          }
          setPausedRecoveryDraft(null);
          return;
        }
        if (session.ownerTabId && session.ownerTabId !== currentTabId) {
          writeLockedByOtherTabRef.current = true;
        } else {
          writeLockedByOtherTabRef.current = false;
        }
      }
    );
  }, [profile.uid]);

  useEffect(() => {
    if (!activeRoutine) return;
    lastActivityAtMsRef.current = Date.now();
  }, [activeRoutine, completedSets, executedStats, executedSetRows, activeExerciseIndex, workoutFeeling]);

  useEffect(() => {
    if (!activeRoutine) return;
    const now = Date.now();
    const currentTimer = workoutTimerRef.current;
    const currentExerciseName =
      activeRoutine.exercises[activeExerciseIndex]?.name ||
      activeRoutine.exercises[0]?.name ||
      activeRoutine.title;
    let totalSets = 0;
    let doneSets = 0;
    for (const ex of activeRoutine.exercises) {
      const rows = executedSetRows[ex.id];
      const setCount = rows ? rows.length : ex.sets;
      for (let i = 0; i < setCount; i += 1) {
        totalSets += 1;
        if (completedSets[`${ex.id}:${i}`] || rows?.[i]?.completed) doneSets += 1;
      }
    }
    const summary: ActiveWorkoutBackgroundSummary = {
      routineId: activeRoutine.id,
      routineTitle: activeRoutine.title,
      currentExerciseName,
      effectiveSeconds: workoutSeconds,
      isPaused: Boolean(currentTimer?.isPaused),
      doneSets,
      totalSets,
      minimized: workoutMinimized,
      restSecondsLeft,
      restDurationTotal,
      restEndAtMs: currentTimer?.restEndAtMs ?? null,
      restFinishedAtMs,
      lastActivityAtMs: lastActivityAtMsRef.current,
    };
    if (writeLockedByOtherTabRef.current) return;
    const writeOutcome = writePersistedActiveWorkoutSession(profile.uid, {
      schemaVersion: ACTIVE_WORKOUT_SESSION_SCHEMA_VERSION,
      routineId: activeRoutine.id,
      routineTitle: activeRoutine.title,
      savedAtMs: now,
      lastActivityAtMs: lastActivityAtMsRef.current,
      completedSets,
      executedStats,
      executedSetRows,
      activeExerciseIndex,
      exercisesOverride: activeRoutine.exercises,
      workoutSeconds,
      workoutFeeling,
      ...(currentTimer ? { timerSnapshot: currentTimer } : {}),
      restDurationTotal,
      restFinishedAtMs,
      activeSessionSummary: summary,
    });
    if (writeOutcome.lockedByOtherTab) {
      writeLockedByOtherTabRef.current = true;
    }
  }, [
    activeRoutine,
    completedSets,
    executedStats,
    executedSetRows,
    activeExerciseIndex,
    workoutSeconds,
    workoutFeeling,
    workoutTimer,
    workoutMinimized,
    restSecondsLeft,
    restDurationTotal,
    restFinishedAtMs,
    profile.uid,
  ]);

  // Unified Wall-Clock Timer Engine: freezes general elapsed, rest, isometric hold, and intervals together when paused
  useEffect(() => {
    if (!activeRoutine) return;
    if (!workoutTimerRef.current) {
      commitWorkoutTimer(
        createInitialWorkoutTimer({
          routineId: activeRoutine.id,
          baseEffectiveSeconds: workoutSeconds,
          intervalConfig: intervalConfigRef.current,
        })
      );
    }

    const syncAllFromClock = () => {
      const now = Date.now();
      if (isWorkoutSessionExpired(lastActivityAtMsRef.current, now)) {
        const { expiredSnapshot } = readPersistedActiveWorkoutSession(profile.uid, now);
        clearPersistedActiveWorkoutSession(profile.uid);
        commitWorkoutTimer(null);
        setWorkoutMinimized(false);
        setConfirmDiscardWorkout(false);
        setActiveRoutine(null);
        setPausedRecoveryDraft(null);
        lastEmittedSummarySigRef.current = 'null';
        onActiveWorkoutSummaryChangeRef.current?.(null);
        if (expiredSnapshot) {
          onWorkoutSessionExpiredRef.current?.(expiredSnapshot);
        }
        return;
      }

      const cur = workoutTimerRef.current;
      if (!cur) return;
      if (cur.isPaused) {
        const frozenSec = computeEffectiveElapsedSeconds(cur);
        setWorkoutSeconds((prev) => (prev === frozenSec ? prev : frozenSec));
        return;
      }
      const outcome = syncWorkoutTimerFromClock(cur, now, intervalConfigRef.current);
      if (outcome.timer !== cur) {
        workoutTimerRef.current = outcome.timer;
        setWorkoutTimer(outcome.timer);
      }
      setWorkoutSeconds((prev) =>
        prev === outcome.effectiveSeconds ? prev : outcome.effectiveSeconds
      );
      setRestSecondsLeft((prev) =>
        prev === outcome.timer.restRemainingSeconds ? prev : outcome.timer.restRemainingSeconds
      );
      if (outcome.restFinished) {
        setRestFinishedAtMs(cur.restEndAtMs ?? now);
        const isVisible =
          typeof document === 'undefined' || document.visibilityState === 'visible';
        if (isVisible) {
          playLightweightBeep(820, 160);
          tryVibrateIfVisible(180);
        }
      }
      if (outcome.holdFinished) {
        playLightweightBeep(880, 180);
        setActiveHoldTimer(null);
      } else if (outcome.timer.holdTimer) {
        const ht = outcome.timer.holdTimer;
        setActiveHoldTimer((prev) =>
          prev && prev.exId === ht.exId && prev.secondsLeft === ht.remainingSeconds
            ? prev
            : { exId: ht.exId, secondsLeft: ht.remainingSeconds, totalSeconds: ht.totalSeconds }
        );
      } else {
        setActiveHoldTimer((prev) => (prev === null ? prev : null));
      }
      if (outcome.timer.intervalTimer) {
        const it = outcome.timer.intervalTimer;
        setIntervalState((prev) =>
          prev.running === it.running &&
          prev.phase === it.phase &&
          prev.round === it.round &&
          prev.secondsLeft === it.remainingSeconds
            ? prev
            : {
                running: it.running,
                phase: it.phase,
                round: it.round,
                secondsLeft: it.remainingSeconds,
              }
        );
      }
    };

    syncAllFromClock();
    const interval = setInterval(syncAllFromClock, 500);
    const onVisChange = () => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        syncAllFromClock();
      }
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisChange);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('focus', syncAllFromClock);
      window.addEventListener('pageshow', syncAllFromClock);
    }
    return () => {
      clearInterval(interval);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisChange);
      }
      if (typeof window !== 'undefined') {
        window.removeEventListener('focus', syncAllFromClock);
        window.removeEventListener('pageshow', syncAllFromClock);
      }
    };
  }, [activeRoutine]);

  useEffect(() => {
    if (!activeRoutine || !intervalConfigRef.current || isWorkoutPaused) return;
    const key = `${intervalState.running}:${intervalState.phase}:${intervalState.round}`;
    if (prevIntervalSignalRef.current && prevIntervalSignalRef.current !== key) {
      if (!intervalState.running && intervalState.secondsLeft === 0) {
        playLightweightBeep(980, 220);
      } else if (intervalState.phase === 'rest') {
        playLightweightBeep(520, 140);
      } else {
        playLightweightBeep(780, 140);
      }
    }
    prevIntervalSignalRef.current = key;
  }, [
    activeRoutine,
    isWorkoutPaused,
    intervalState.running,
    intervalState.phase,
    intervalState.round,
    intervalState.secondsLeft,
  ]);

  useEffect(() => {
    if (!isNewModal && !editingRoutine) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsNewModal(false);
        setEditingRoutine(null);
        setDraftNewRoutine(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isNewModal, editingRoutine]);

  useEffect(() => {
    if (!activeRoutine || workoutMinimized) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !finishingWorkout) {
        setWorkoutMinimized(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeRoutine, workoutMinimized, finishingWorkout]);

  const todayDayCode = getTodayDayCode();

  const deduplicatedRoutines = useMemo(
    () => deduplicateRoutineCatalog(routines),
    [routines]
  );

  const uniquePrimaryRoutines = useMemo(
    () => deduplicatedRoutines.map((entry) => entry.primary),
    [deduplicatedRoutines]
  );

  const totalDuplicateCopiesCount = useMemo(
    () => deduplicatedRoutines.reduce((acc, entry) => acc + entry.duplicateIds.length, 0),
    [deduplicatedRoutines]
  );

  const liftStatsMap = useMemo(() => computeExerciseLiftStats(liftLogs), [liftLogs]);

  const weeklyMuscleVolume = useMemo(
    () => computeWeeklyMuscleVolume(uniquePrimaryRoutines),
    [uniquePrimaryRoutines]
  );

  const executedMuscleVolume = useMemo(
    () => computeExecutedWeeklyMuscleVolume(liftLogs),
    [liftLogs]
  );

  const scheduleConflicts = useMemo(
    () => detectScheduleDayConflicts(uniquePrimaryRoutines),
    [uniquePrimaryRoutines]
  );

  const weeklyCompliance = useMemo(
    () => computeWeeklyCompliance(uniquePrimaryRoutines, logs, getCurrentWeekDates()),
    [uniquePrimaryRoutines, logs]
  );

  const restDaysList = useMemo(
    () => getRestDaysFromRoutines(uniquePrimaryRoutines),
    [uniquePrimaryRoutines]
  );

  const totalWeeklySets = useMemo(
    () => weeklyMuscleVolume.reduce((acc, item) => acc + item.weeklySets, 0),
    [weeklyMuscleVolume]
  );

  const routinesByDay = useMemo(() => {
    const map = new Map<string, WorkoutRoutine[]>();
    DAY_CODES.forEach((d) => map.set(d, []));
    for (const r of uniquePrimaryRoutines) {
      for (const day of r.scheduledDays || []) {
        const list = map.get(day);
        if (list) list.push(r);
      }
    }
    return map;
  }, [uniquePrimaryRoutines]);

  const todayRoutines = routinesByDay.get(todayDayCode) || [];

  const contextStats = useMemo(
    () =>
      computeContextTrainingStats({
        activeRoutine,
        activeProgram: trainingPrograms[0] || null,
        routines: uniquePrimaryRoutines,
        logs,
        liftLogs,
        overrideDomain: activeRoutine ? 'auto' : statsDomainFilter,
      }),
    [activeRoutine, trainingPrograms, uniquePrimaryRoutines, logs, liftLogs, statsDomainFilter]
  );

  const openCreateModal = () => {
    setDraftNewRoutine(null);
    setEditingRoutine(null);
    setIsNewModal(true);
  };

  const openEditModal = (routine: WorkoutRoutine) => {
    setDraftNewRoutine(null);
    setIsNewModal(false);
    setEditingRoutine(routine);
  };

  const closeEditor = () => {
    setIsNewModal(false);
    setEditingRoutine(null);
    setDraftNewRoutine(null);
  };

  const handleSaveFolder = async (payload: {
    id?: string;
    name: string;
    color?: string;
  }): Promise<RoutineFolder> => {
    const isNewFolder = !payload.id;
    const id = payload.id || `folder-${Date.now().toString(36)}`;
    const existing = folders.find((f) => f.id === id);
    const order = existing?.order ?? folders.length;
    const record: RoutineFolder = {
      id,
      userId: profile.uid,
      name: payload.name,
      order,
      ...(payload.color ? { color: payload.color } : {}),
    };
    const nextLocal = payload.id
      ? folders.map((f) => (f.id === id ? { ...f, ...record } : f))
      : [...folders, record];
    setFolders(nextLocal);
    writeLocalFolders(profile.uid, nextLocal);
    try {
      const savedId = await saveRoutineFolder(
        profile.uid,
        { id, name: payload.name, color: payload.color, order },
        isNewFolder
      );
      return { ...record, id: savedId };
    } catch {
      return record;
    }
  };

  const handleDeleteFolder = async (folderId: string): Promise<void> => {
    const nextLocal = folders.filter((f) => f.id !== folderId);
    setFolders(nextLocal);
    writeLocalFolders(profile.uid, nextLocal);
    try {
      await deleteRoutineFolder(profile.uid, folderId);
    } catch {
      // Keep optimistic local removal
    }
  };

  const handleSaveCustomExercise = async (
    payload: Omit<CustomExerciseRecord, 'id' | 'userId' | 'createdAt' | 'updatedAt'> & {
      id?: string;
    }
  ): Promise<CustomExerciseRecord> => {
    const isNewCustom = !payload.id;
    const id = payload.id || `cex-${Date.now().toString(36)}`;
    const record: CustomExerciseRecord = {
      ...payload,
      id,
      userId: profile.uid,
    };
    const nextLocal = [record, ...customExercises.filter((c) => c.id !== id)];
    setCustomExercises(nextLocal);
    writeLocalCustomExercises(profile.uid, nextLocal);
    try {
      const savedId = await saveCustomExercise(profile.uid, { ...payload, id }, isNewCustom);
      return { ...record, id: savedId };
    } catch {
      return record;
    }
  };

  const handleDeleteCustomExercise = async (exerciseId: string): Promise<void> => {
    const nextLocal = customExercises.filter((c) => c.id !== exerciseId);
    setCustomExercises(nextLocal);
    writeLocalCustomExercises(profile.uid, nextLocal);
    try {
      await deleteCustomExercise(profile.uid, exerciseId);
    } catch {
      // Keep optimistic local removal
    }
  };

  const handleMoveRoutineDay = async (
    routine: WorkoutRoutine,
    fromDay: string,
    toDay: string
  ) => {
    if (fromDay === toDay) return;
    setActionError('');
    setActionNotice('');
    const nextDays = Array.from(
      new Set((routine.scheduledDays || []).map((d) => (d === fromDay ? toDay : d)))
    );
    try {
      await onSaveRoutine(
        {
          ...routine,
          scheduledDays: nextDays,
        },
        false
      );
      setActionNotice(
        `"${routine.title}" movida de ${DAY_LABELS[fromDay] || fromDay} a ${
          DAY_LABELS[toDay] || toDay
        }.`
      );
    } catch {
      setActionError('No pudimos reordenar el día de esta rutina.');
    }
  };

  const handleInsertCatalogExercise = (entry: ExerciseCatalogEntry) => {
    const newExercise: ExerciseItem = {
      id: `ex-${Date.now().toString(36)}-${Math.floor(Math.random() * 1000)}`,
      name: entry.canonicalName,
      muscleGroup: entry.muscleGroup,
      loadType: entry.defaultLoadType,
      sets: 3,
      reps: entry.defaultLoadType === 'isometric' ? '30 s' : '10',
      weightKg: entry.defaultLoadType === 'external_load' ? 20 : 0,
      restSeconds: 90,
      targetRpe: 8,
      targetRir: 2,
      tempoOrNotes: entry.technicalCues[0] || '',
      ...(entry.defaultLoadType === 'isometric' ? { holdSeconds: 30 } : {}),
    };
    const buildInitialRows = (exItem: ExerciseItem): ExecutedSetDraft[] => {
      const prevStat = liftStatsMap.get(normalizeExerciseKey(exItem.name));
      const baseWeight =
        exItem.weightKg > 0
          ? exItem.weightKg
          : prevStat?.last.weightKg !== undefined
          ? prevStat.last.weightKg
          : 0;
      const defaultReps = parseFirstPositiveInt(exItem.reps, 10);
      return Array.from({ length: Math.max(1, exItem.sets) }, () => ({
        weightKg: baseWeight,
        addedLoadKg: exItem.addedLoadKg ?? 0,
        assistanceKg: exItem.assistanceKg ?? 0,
        reps: defaultReps,
        durationSeconds: exItem.holdSeconds ?? 30,
        rpe: exItem.targetRpe !== undefined ? String(exItem.targetRpe) : '',
        rir: exItem.targetRir !== undefined ? String(exItem.targetRir) : '',
        completed: false,
      }));
    };

    const insertTarget = explorerInsertTarget;
    setExplorerInsertTarget({ mode: 'editor' });
    setExplorerOpen(false);

    if (activeRoutine && insertTarget.mode === 'append_active') {
      const nextExercises = [...activeRoutine.exercises, newExercise].slice(
        0,
        SCHEMA_BOUNDS.MAX_EXERCISES
      );
      setActiveRoutine({ ...activeRoutine, exercises: nextExercises });
      setExecutedSetRows((prev) => ({
        ...prev,
        [newExercise.id]: buildInitialRows(newExercise),
      }));
      setActiveExerciseIndex(Math.max(0, nextExercises.length - 1));
      return;
    }

    if (activeRoutine && insertTarget.mode === 'replace_active') {
      const targetId = insertTarget.exerciseId;
      const replacement: ExerciseItem = { ...newExercise, id: `ex-${Date.now().toString(36)}` };
      const nextExercises = activeRoutine.exercises.map((ex) =>
        ex.id === targetId ? replacement : ex
      );
      setActiveRoutine({ ...activeRoutine, exercises: nextExercises });
      setExecutedSetRows((prev) => {
        const next = { ...prev };
        delete next[targetId];
        next[replacement.id] = buildInitialRows(replacement);
        return next;
      });
      setActiveExerciseMenuId(null);
      return;
    }

    if (editingRoutine) {
      setEditingRoutine({
        ...editingRoutine,
        exercises: [...editingRoutine.exercises, newExercise].slice(0, SCHEMA_BOUNDS.MAX_EXERCISES),
      });
      return;
    }
    setIsNewModal(true);
    setDraftNewRoutine({
      id: `rutina-${Date.now().toString(36)}`,
      userId: profile.uid,
      title: `Rutina ${entry.muscleGroup}`,
      focus: 'hypertrophy',
      discipline: 'hypertrophy',
      level: profile.level,
      phaseLabel: '',
      scheduledDays: ['lun', 'jue'],
      estimatedMinutes: 45,
      exercises: [newExercise],
      assignedByCoach: false,
    });
  };

  const handleActivateDisciplineStarter = async (discId: RoutineDiscipline) => {
    const unlock = disciplineUnlockMap.get(discId);
    if (!unlock?.unlocked || activatingDiscipline) return;
    setActionError('');
    setActionNotice('');
    setActivatingDiscipline(discId);
    try {
      const starter = buildDisciplineStarterRoutine(profile.uid, discId, profile.level);
      await onSaveRoutine(starter, true);
      setActionNotice(`Rutina "${starter.title}" añadida a tu plan semanal.`);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'No se pudo activar la rutina de esta disciplina.'
      );
    } finally {
      setActivatingDiscipline(null);
    }
  };

  const handleDuplicateRoutine = async (routine: WorkoutRoutine) => {
    if (duplicatingId) return;
    setActionError('');
    setActionNotice('');
    setDuplicatingId(routine.id);
    try {
      const copyTitle = `${routine.title} (Copia)`.slice(0, SCHEMA_BOUNDS.MAX_ROUTINE_TITLE);
      await onSaveRoutine(
        {
          id: `rutina-${Date.now().toString(36)}`,
          userId: profile.uid,
          title: copyTitle,
          focus: routine.focus,
          ...(routine.discipline ? { discipline: routine.discipline } : {}),
          ...(routine.level ? { level: routine.level } : {}),
          ...(routine.folderId ? { folderId: routine.folderId } : {}),
          ...(routine.methodologyId ? { methodologyId: routine.methodologyId } : {}),
          ...(routine.notes ? { notes: routine.notes } : {}),
          ...(routine.intervals ? { intervals: routine.intervals } : {}),
          phaseLabel: routine.phaseLabel || '',
          scheduledDays: [...routine.scheduledDays],
          estimatedMinutes: routine.estimatedMinutes,
          exercises: routine.exercises.map((ex, idx) => ({
            ...ex,
            id: `ex-${Date.now().toString(36)}-${idx + 1}`,
          })),
          assignedByCoach: false,
        },
        true
      );
      setActionNotice(`Rutina "${copyTitle}" duplicada correctamente.`);
    } catch {
      setActionError('No pudimos duplicar esta rutina. Verifica tu conexión.');
    } finally {
      setDuplicatingId(null);
    }
  };

  const handleRegenerate = async () => {
    setActionError('');
    setActionNotice('');
    try {
      await onRegenerateRoutines();
    } catch {
      setActionError('No pudimos generar sugerencias en este momento. Verifica tu conexión.');
    }
  };

  const handleExportRoutinesPdf = async (targetList = uniquePrimaryRoutines) => {
    if (targetList.length === 0 || exportingPdf) return;
    setActionError('');
    setExportingPdf(true);
    try {
      const { blob, filename } = await generateRoutinesPdf({
        profile,
        routines: targetList,
      });
      triggerBlobDownload(blob, filename);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'No pudimos generar el PDF de tus rutinas.'
      );
    } finally {
      setExportingPdf(false);
    }
  };

  const handleCleanDuplicateRoutines = async () => {
    if (cleaningDuplicates || totalDuplicateCopiesCount === 0) return;
    setCleaningDuplicates(true);
    setActionError('');
    setActionNotice('');
    try {
      let removed = 0;
      for (const entry of deduplicatedRoutines) {
        for (const dupId of entry.duplicateIds) {
          await onDeleteRoutine(dupId);
          removed++;
        }
      }
      setActionNotice(
        `Limpieza completada: ${removed} copia${removed === 1 ? '' : 's'} duplicada${
          removed === 1 ? '' : 's'
        } eliminada${removed === 1 ? '' : 's'}.`
      );
    } catch {
      setActionError('No pudimos eliminar todas las copias duplicadas. Intenta nuevamente.');
    } finally {
      setCleaningDuplicates(false);
    }
  };

  const startWorkout = (routine: WorkoutRoutine, resumeDraft?: typeof pausedRecoveryDraft) => {
    pendingWorkoutOpenTimerRef.current = startPerfTimer(
      'workout_session_open',
      `Abrir sesión: ${routine.title}`
    );
    const effectiveRoutine: WorkoutRoutine =
      resumeDraft?.exercisesOverride && resumeDraft.exercisesOverride.length > 0
        ? { ...routine, exercises: resumeDraft.exercisesOverride }
        : routine;

    setActiveDrawer(null);
    setWorkoutError('');
    setActionNotice('');
    setTestSessionNotice(null);
    setReviewPendingNotice(null);
    setShowContextStatsCockpit(false);
    setMiniCoachSignal(null);
    setCheckTimestampsRef.current = [];
    usedActiveTimerRef.current = false;
    setPausedRecoveryDraft(null);
    attendanceSavedRef.current = '';
    finishingLockRef.current = false;
    syncedExerciseIdsRef.current = new Set();
    setActiveRoutine(effectiveRoutine);
    setCompletedSets(resumeDraft?.completedSets || {});
    setWorkoutFeeling(resumeDraft?.workoutFeeling || '');
    setSyncExecutedLifts(true);
    setActiveHoldTimer(null);

    const spec = getDisciplineSpec(effectiveRoutine.discipline, effectiveRoutine.focus);
    const iv = effectiveRoutine.intervals || spec.defaultIntervals || null;
    intervalConfigRef.current =
      spec.adaptiveMode === 'intervals' || effectiveRoutine.intervals ? iv : null;
    prevIntervalSignalRef.current = '';
    setIntervalState({
      running: false,
      phase: 'work',
      round: 1,
      secondsLeft: iv?.workSeconds || 0,
    });

    const initialStats: Record<string, ExecutedExerciseLog> = {};
    const initialSetRows: Record<string, ExecutedSetDraft[]> = {};
    for (const ex of effectiveRoutine.exercises) {
      const prevStat = liftStatsMap.get(normalizeExerciseKey(ex.name));
      const suggestedWeight =
        ex.weightKg > 0
          ? ex.weightKg
          : prevStat?.last.weightKg !== undefined
          ? prevStat.last.weightKg
          : 0;
      const defaultReps = parseFirstPositiveInt(ex.reps, 10);
      const defaultRpe = ex.targetRpe !== undefined ? String(ex.targetRpe) : '';
      const defaultRir = ex.targetRir !== undefined ? String(ex.targetRir) : '';
      const exMeta = parseExerciseMethodologyMeta(ex.tempoOrNotes);
      const setCount = Math.max(1, ex.sets);
      const dropLoads =
        exMeta.technique === 'drop_set' && suggestedWeight > 0
          ? computeDropSetLoads(suggestedWeight, setCount)
          : null;

      initialStats[ex.id] = resumeDraft?.executedStats?.[ex.id] || {
        weightInput: String(suggestedWeight),
        repsInput: String(defaultReps),
        rpeInput: defaultRpe,
      };
      const savedRows = resumeDraft?.executedSetRows?.[ex.id];
      if (savedRows && savedRows.length > 0) {
        initialSetRows[ex.id] = savedRows.map((row, idx) => ({
          ...row,
          completed: Boolean(resumeDraft?.completedSets?.[`${ex.id}:${idx}`] || row.completed),
        }));
      } else {
        initialSetRows[ex.id] = Array.from({ length: setCount }, (_, idx) => ({
          weightKg: dropLoads ? dropLoads[idx] ?? suggestedWeight : suggestedWeight,
          addedLoadKg: ex.addedLoadKg ?? 0,
          assistanceKg: ex.assistanceKg ?? 0,
          reps: defaultReps,
          durationSeconds: ex.holdSeconds ?? 30,
          rpe: defaultRpe,
          rir: defaultRir,
          completed: Boolean(resumeDraft?.completedSets?.[`${ex.id}:${idx}`]),
        }));
      }
    }
    setExecutedStats(initialStats);
    setExecutedSetRows(initialSetRows);
    setExercisePainScores({});
    const restoredIndex =
      typeof resumeDraft?.activeExerciseIndex === 'number'
        ? Math.max(
            0,
            Math.min(
              Math.max(0, effectiveRoutine.exercises.length - 1),
              resumeDraft.activeExerciseIndex
            )
          )
        : 0;
    setActiveExerciseIndex(restoredIndex);
    setShowAllActiveExercises(false);
    setWorkoutMinimized(false);
    setConfirmDiscardWorkout(false);

    const baseWorkoutSeconds = resumeDraft?.workoutSeconds || 0;
    const initialTimer = hydrateWorkoutTimer(
      resumeDraft?.timerSnapshot,
      effectiveRoutine.id,
      baseWorkoutSeconds,
      Date.now(),
      intervalConfigRef.current
    );
    commitWorkoutTimer(initialTimer);
    setRestDurationTotal(initialTimer.restRemainingSeconds);
    setRestLabel('Descanso entre series');
  };

  const handlePauseActiveWorkout = () => {
    const cur = workoutTimerRef.current;
    if (!cur || cur.isPaused) return;
    const paused = pauseWorkoutTimer(cur, Date.now());
    commitWorkoutTimer(paused);
  };

  const handleResumeActiveWorkout = () => {
    const cur = workoutTimerRef.current;
    if (!cur || !cur.isPaused) return;
    const resumed = resumeWorkoutTimer(cur, Date.now());
    commitWorkoutTimer(resumed);
  };

  const handleDiscardActiveWorkout = () => {
    clearPersistedActiveWorkoutSession(profile.uid);
    setConfirmDiscardWorkout(false);
    setWorkoutMinimized(false);
    setRestFinishedAtMs(null);
    commitWorkoutTimer(null);
    setActiveRoutine(null);
    setPausedRecoveryDraft(null);
    lastEmittedSummarySigRef.current = 'null';
    onActiveWorkoutSummaryChangeRef.current?.(null);
    setActionNotice('Sesión cancelada sin modificar tu historial ni estadísticas.');
  };

  const handleRequestCancelWorkout = () => {
    if (hasRecordedSessionProgress(activeWorkoutProgress.done, workoutSeconds)) {
      setConfirmDiscardWorkout(true);
      return;
    }
    handleDiscardActiveWorkout();
  };

  const handleDuplicateTrainingProgram = async (
    prog: TrainingProgramRecord,
    linkedRoutines: WorkoutRoutine[]
  ) => {
    setActionError('');
    const newProgramId = `prog-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const duplicatedTitle = `${prog.title} (Copia)`.slice(0, 90);
    const clonedRoutines: Array<Omit<WorkoutRoutine, 'createdAt' | 'updatedAt'>> = linkedRoutines.map(
      (r, idx) => ({
        id: `${newProgramId}-s${idx + 1}`,
        userId: profile.uid,
        title: r.title,
        focus: r.focus,
        discipline: r.discipline,
        phaseLabel: r.phaseLabel,
        level: r.level,
        folderId: r.folderId,
        notes: r.notes,
        archived: false,
        methodologyId: r.methodologyId,
        scheduledDays: [...r.scheduledDays],
        estimatedMinutes: r.estimatedMinutes,
        intervals: r.intervals,
        exercises: r.exercises.map((ex, eIdx) => ({
          ...ex,
          id: `${newProgramId}-s${idx + 1}-e${eIdx + 1}`,
        })),
        assignedByCoach: r.assignedByCoach,
        programId: newProgramId,
        sessionRole: r.sessionRole,
        sessionPurpose: r.sessionPurpose,
      })
    );
    const clonedProgram: Omit<TrainingProgramRecord, 'createdAt' | 'updatedAt'> = {
      id: newProgramId,
      userId: profile.uid,
      title: duplicatedTitle,
      disciplineId: prog.disciplineId,
      ...(prog.subTrack ? { subTrack: prog.subTrack } : {}),
      objectiveId: prog.objectiveId,
      objectiveLabel: prog.objectiveLabel,
      methodologyId: prog.methodologyId,
      methodologyLabel: prog.methodologyLabel,
      evaluatedLevel: prog.evaluatedLevel,
      daysPerWeek: prog.daysPerWeek,
      sessionDurationMin: prog.sessionDurationMin,
      status: 'active',
      currentVersion: 1,
      equipmentProfileJson: prog.equipmentProfileJson || '{}',
      assessmentJson: prog.assessmentJson || '{}',
      periodizationJson: prog.periodizationJson || '{}',
      sessionsSummaryJson: JSON.stringify(
        clonedRoutines.map((r) => ({
          routineId: r.id,
          title: r.title,
          scheduledDays: r.scheduledDays,
        }))
      ),
      versionsJson: JSON.stringify([
        {
          version: 1,
          createdAtIso: new Date().toISOString(),
          reason: `Duplicado de "${prog.title}"`,
        },
      ]),
      ...(prog.aiExplanation ? { aiExplanation: prog.aiExplanation } : {}),
    };

    if (onSaveTrainingProgram) {
      await onSaveTrainingProgram(clonedProgram, clonedRoutines);
    } else {
      for (const r of clonedRoutines) {
        await onSaveRoutine(r, true);
      }
    }
    setLastSavedProgramNotice({
      id: newProgramId,
      title: duplicatedTitle,
      sessionsCount: clonedRoutines.length,
    });
    setActionNotice(`Programa "${duplicatedTitle}" duplicado con ${clonedRoutines.length} sesiones.`);
  };

  const handleArchiveTrainingProgram = async (prog: TrainingProgramRecord) => {
    setActionError('');
    if (!onApplyProgramAdaptation) {
      setActionError('No está disponible la actualización de estado de programas en este momento.');
      return;
    }
    await onApplyProgramAdaptation(
      prog.id,
      {
        status: 'archived',
        currentVersion: Math.max(1, prog.currentVersion || 1),
        versionsJson: prog.versionsJson || '[]',
        periodizationJson: prog.periodizationJson,
      },
      []
    );
    setActionNotice(
      `Programa "${prog.title}" archivado. Sus sesiones vinculadas permanecen intactas en Mis rutinas.`
    );
  };

  const handleRestoreTrainingProgram = async (prog: TrainingProgramRecord) => {
    setActionError('');
    if (!onApplyProgramAdaptation) {
      setActionError('No está disponible la restauración de programas en este momento.');
      return;
    }
    await onApplyProgramAdaptation(
      prog.id,
      {
        status: 'active',
        currentVersion: Math.max(1, prog.currentVersion || 1),
        versionsJson: prog.versionsJson || '[]',
        periodizationJson: prog.periodizationJson,
      },
      []
    );
    setActionNotice(`Programa "${prog.title}" restaurado a tus programas activos.`);
  };

  const toggleSet = (
    exerciseId: string,
    setIndex: number,
    fallbackRestSec: number,
    exerciseIndex = activeExerciseIndex
  ) => {
    const key = `${exerciseId}:${setIndex}`;
    const currentlyDone = Boolean(completedSets[key]);
    const nextDone = !currentlyDone;
    const executeToggle = () => {
      if (nextDone) {
        setCheckTimestampsRef.current = [...setCheckTimestampsRef.current, Date.now()];
      }
      if (nextDone) {
        const plan = activeRoutine
          ? resolveDynamicRestPlan({
              exercises: activeRoutine.exercises,
              exerciseIndex,
              setIndex,
              totalSetsForExercise: (executedSetRows[exerciseId] || []).length,
            })
          : {
              restSeconds: fallbackRestSec,
              isMicroRest: false,
              label: 'Descanso entre series',
            };
        const effectiveRest = Math.max(0, plan.restSeconds);
        if (effectiveRest > 0) {
          const curTimer =
            workoutTimerRef.current ||
            createInitialWorkoutTimer({
              routineId: activeRoutine?.id || 'active',
              baseEffectiveSeconds: workoutSeconds,
              intervalConfig: intervalConfigRef.current,
            });
          commitWorkoutTimer(startRestOnTimer(curTimer, effectiveRest, Date.now()));
          setRestDurationTotal(effectiveRest);
          setRestLabel(plan.label);
        }
      }
      setCompletedSets((prev) => ({ ...prev, [key]: nextDone }));
      setExecutedSetRows((prev) => {
        const list = prev[exerciseId] || [];
        return {
          ...prev,
          [exerciseId]: list.map((row, idx) =>
            idx === setIndex ? { ...row, completed: nextDone } : row
          ),
        };
      });
    };

    if (nextDone) {
      measurePerfSync('workout_set_log', 'Registrar serie', executeToggle, {
        exerciseIndex,
        setIndex: setIndex + 1,
      });
    } else {
      executeToggle();
    }
  };

  const updateSetRowField = (
    exerciseId: string,
    setIndex: number,
    patch: Partial<ExecutedSetDraft>
  ) => {
    setExecutedSetRows((prev) => {
      const list = prev[exerciseId] || [];
      return {
        ...prev,
        [exerciseId]: list.map((row, idx) => (idx === setIndex ? { ...row, ...patch } : row)),
      };
    });
  };

  const copyPreviousSetRow = (exerciseId: string, setIndex: number) => {
    if (setIndex <= 0) return;
    setExecutedSetRows((prev) => {
      const list = prev[exerciseId] || [];
      const prevRow = list[setIndex - 1];
      if (!prevRow) return prev;
      return {
        ...prev,
        [exerciseId]: list.map((row, idx) =>
          idx === setIndex
            ? {
                ...row,
                weightKg: prevRow.weightKg,
                addedLoadKg: prevRow.addedLoadKg,
                assistanceKg: prevRow.assistanceKg,
                reps: prevRow.reps,
                durationSeconds: prevRow.durationSeconds,
                rpe: prevRow.rpe,
                rir: prevRow.rir,
              }
            : row
        ),
      };
    });
  };

  const addSetRow = (exerciseId: string) => {
    setExecutedSetRows((prev) => {
      const list = prev[exerciseId] || [];
      if (list.length >= 20) return prev;
      const last = list[list.length - 1] || {
        weightKg: 0,
        addedLoadKg: 0,
        assistanceKg: 0,
        reps: 10,
        durationSeconds: 30,
        rpe: '',
        rir: '',
        completed: false,
      };
      return {
        ...prev,
        [exerciseId]: [...list, { ...last, completed: false }],
      };
    });
  };

  const removeLastSetRow = (exerciseId: string) => {
    setExecutedSetRows((prev) => {
      const list = prev[exerciseId] || [];
      if (list.length <= 1) return prev;
      const removedIndex = list.length - 1;
      setCompletedSets((cPrev) => {
        const next = { ...cPrev };
        delete next[`${exerciseId}:${removedIndex}`];
        return next;
      });
      return {
        ...prev,
        [exerciseId]: list.slice(0, -1),
      };
    });
  };

  const updateExecutedStat = (
    exerciseId: string,
    field: keyof ExecutedExerciseLog,
    value: string
  ) => {
    setExecutedStats((prev) => ({
      ...prev,
      [exerciseId]: {
        ...(prev[exerciseId] || { weightInput: '0', repsInput: '10', rpeInput: '' }),
        [field]: value,
      },
    }));
  };

  const saveQuickTestSnapshot = (reasonTitle: string, explanation: string) => {
    if (!activeRoutine) return;
    const exercisesSummary = activeRoutine.exercises.map((ex) => {
      const rows = executedSetRows[ex.id] || [];
      const doneForEx = rows.filter(
        (r, idx) => Boolean(completedSets[`${ex.id}:${idx}`] || r.completed)
      ).length;
      return {
        name: ex.name,
        muscleGroup: ex.muscleGroup,
        plannedSets: Math.max(1, rows.length || ex.sets || 1),
        completedSets: doneForEx,
        reps: ex.reps,
        weightKg: ex.weightKg,
      };
    });
    const record: QuickTestSessionRecord = {
      id: `qt-${Date.now().toString(36)}`,
      userId: profile.uid,
      dateKey: getTodayKey(),
      createdAtMs: Date.now(),
      routineId: activeRoutine.id,
      routineName: activeRoutine.title,
      discipline: activeRoutine.discipline,
      focus: activeRoutine.focus,
      status: 'exploratory_test',
      durationSeconds: workoutSeconds,
      completedSetsCount: activeWorkoutProgress.done,
      totalPlannedSets: activeWorkoutProgress.total,
      reasonTitle,
      explanation,
      exercisesSummary,
    };
    const updatedTests = saveLocalQuickTestSession(profile.uid, record);
    setQuickTestSessions(updatedTests);
  };

  const finishWorkout = async (allowReviewSave = false) => {
    if (!activeRoutine || finishingWorkout || finishingLockRef.current) return;
    setWorkoutError('');
    setTestSessionNotice(null);
    setReviewPendingNotice(null);

    const exercisesDescriptors = activeRoutine.exercises.map((ex) => ({
      sets: Math.max(1, (executedSetRows[ex.id] || []).length || ex.sets || 1),
      restSeconds: ex.restSeconds,
      holdSeconds: ex.holdSeconds,
      reps: ex.reps,
    }));

    const integrity = evaluateWorkoutSessionIntegrity({
      elapsedSeconds: workoutSeconds,
      completedSetsCount: activeWorkoutProgress.done,
      totalPlannedSets: activeWorkoutProgress.total,
      exerciseCount: activeRoutine.exercises.length,
      setCheckTimestampsMs: setCheckTimestampsRef.current,
      usedTimerOrHold: usedActiveTimerRef.current,
      hasIntervalConfig: Boolean(intervalConfigRef.current),
      intervalConfig: intervalConfigRef.current,
      exercises: exercisesDescriptors,
      isShortMobilityOrRecovery:
        activeRoutine.focus === 'mobility' || activeRoutine.discipline === 'mobility',
    });

    if (!integrity.shouldPersist) {
      saveQuickTestSnapshot(integrity.title, integrity.explanation);
      setTestSessionNotice({
        title: integrity.title,
        explanation: integrity.explanation,
      });
      return;
    }

    if (integrity.status === 'review' && integrity.requiresReviewConfirmation && !allowReviewSave) {
      setReviewPendingNotice({
        title: integrity.title,
        explanation: integrity.explanation,
      });
      return;
    }

    finishingLockRef.current = true;
    setFinishingWorkout(true);
    const routineSnapshot = activeRoutine;
    try {
      const rawMinutes = Math.max(
        SCHEMA_BOUNDS.MIN_DURATION_MIN,
        Math.round(workoutSeconds / 60)
      );
      const elapsedMinutes = Math.min(
        SCHEMA_BOUNDS.MAX_DURATION_MIN,
        Math.max(SCHEMA_BOUNDS.MIN_DURATION_MIN, rawMinutes)
      );

      const attendanceNote =
        integrity.status === 'incomplete'
          ? `[Estado: Incompleta · ${activeWorkoutProgress.done}/${activeWorkoutProgress.total} series] Completada parcialmente desde modo entrenamiento`
          : integrity.status === 'review'
          ? '[Estado: En revisión] Confirmada desde modo entrenamiento'
          : 'Completada desde modo entrenamiento';

      const buildLiftPayloads = (): Array<{
        exerciseId: string;
        exercise: (typeof routineSnapshot.exercises)[number];
        payload: Parameters<typeof onSaveLift>[0];
      }> => {
        const todayKey = getTodayKey();
        const result: Array<{
          exerciseId: string;
          exercise: (typeof routineSnapshot.exercises)[number];
          payload: Parameters<typeof onSaveLift>[0];
        }> = [];
        for (const ex of routineSnapshot.exercises) {
          const rows = executedSetRows[ex.id] || [];
          const completedRows = rows
            .map((r, idx) => ({ ...r, idx }))
            .filter((r, idx) => Boolean(completedSets[`${ex.id}:${idx}`] || r.completed));
          if (completedRows.length === 0) continue;

          const effectiveLoadType =
            ex.loadType ||
            inferExerciseLoadType(ex.name, ex.weightKg, ex.holdSeconds, ex.distanceMeters);

          const setLogsPayload: ExecutedSetEntry[] = completedRows.map((row, seq) => {
            const entry: ExecutedSetEntry = {
              setIndex: seq + 1,
              weightKg:
                effectiveLoadType === 'external_load'
                  ? Math.max(0, Math.min(500, Number(row.weightKg) || 0))
                  : effectiveLoadType === 'weighted_bodyweight'
                  ? Math.max(0, Math.min(250, Number(row.addedLoadKg) || 0))
                  : 0,
              reps: Math.max(1, Math.min(200, Math.round(row.reps || 1))),
              completed: true,
            };
            if (effectiveLoadType === 'weighted_bodyweight') {
              entry.addedLoadKg = Math.max(0, Math.min(250, Number(row.addedLoadKg) || 0));
            }
            if (effectiveLoadType === 'assisted_bodyweight') {
              entry.assistanceKg = Math.max(0, Math.min(200, Number(row.assistanceKg) || 0));
            }
            if (effectiveLoadType === 'isometric') {
              entry.durationSeconds = Math.max(
                1,
                Math.min(3600, Math.round(row.durationSeconds || 30))
              );
            }
            const parsedRowRpe = row.rpe.trim() ? Number(row.rpe) : undefined;
            if (
              parsedRowRpe !== undefined &&
              Number.isFinite(parsedRowRpe) &&
              parsedRowRpe >= 1 &&
              parsedRowRpe <= 10
            ) {
              entry.rpe = Math.round(parsedRowRpe * 2) / 2;
            }
            const parsedRowRir = row.rir.trim() ? Number(row.rir) : undefined;
            if (
              parsedRowRir !== undefined &&
              Number.isFinite(parsedRowRir) &&
              parsedRowRir >= 0 &&
              parsedRowRir <= 5
            ) {
              entry.rir = Math.round(parsedRowRir);
            }
            return entry;
          });

          const lastCompleted = setLogsPayload[setLogsPayload.length - 1];
          const maxWeight = Math.max(...setLogsPayload.map((s) => s.weightKg));
          const stat = executedStats[ex.id];
          const fallbackWeight = Number(stat?.weightInput ?? ex.weightKg);
          const resolvedWeight = Number.isFinite(maxWeight)
            ? Math.round(maxWeight * 10) / 10
            : Math.round((fallbackWeight || 0) * 10) / 10;

          result.push({
            exerciseId: ex.id,
            exercise: ex,
            payload: {
              exerciseName: ex.name,
              muscleGroup: mapToLiftMuscleGroup(ex.muscleGroup),
              loadType: effectiveLoadType,
              weightKg: resolvedWeight,
              ...(effectiveLoadType === 'weighted_bodyweight'
                ? {
                    addedLoadKg: Math.max(...setLogsPayload.map((s) => s.addedLoadKg ?? 0)),
                  }
                : {}),
              ...(effectiveLoadType === 'assisted_bodyweight'
                ? {
                    assistanceKg: lastCompleted.assistanceKg ?? 0,
                  }
                : {}),
              sets: setLogsPayload.length,
              reps: lastCompleted.reps,
              ...(lastCompleted.durationSeconds
                ? { durationSeconds: lastCompleted.durationSeconds }
                : {}),
              ...(lastCompleted.rpe !== undefined ? { rpe: lastCompleted.rpe } : {}),
              ...(lastCompleted.rir !== undefined ? { rir: lastCompleted.rir } : {}),
              setLogs: setLogsPayload,
              notes: (() => {
                const baseNote =
                  integrity.status === 'review'
                    ? `[Estado: En revisión] Desde rutina "${routineSnapshot.title}"`
                    : `Desde rutina "${routineSnapshot.title}"`;
                const recordedPain = isPilotLiveSession ? exercisePainScores[ex.id] : undefined;
                if (typeof recordedPain === 'number') {
                  return recordedPain > 3
                    ? `${baseNote} · Dolor: ${recordedPain}/10 (detener y consultar profesional)`
                    : `${baseNote} · Dolor: ${recordedPain}/10`;
                }
                return baseNote;
              })(),
              dateKey: todayKey,
            },
          });
        }
        return result;
      };

      const preparedLifts = buildLiftPayloads();
      const executedByExercise: Record<string, ExecutedSetEntry[]> = {};
      const achievedPrs: SessionAchievedPr[] = [];
      let totalVolumeKg = 0;

      for (const item of preparedLifts) {
        const sets = item.payload.setLogs || [];
        executedByExercise[item.exerciseId] = sets;
        for (const s of sets) {
          totalVolumeKg += Math.max(0, Number(s.weightKg) || 0) * Math.max(0, Number(s.reps) || 0);
        }
        const bestSet = sets.reduce<ExecutedSetEntry | null>(
          (best, cur) =>
            !best || cur.weightKg * cur.reps > best.weightKg * best.reps ? cur : best,
          null
        );
        if (bestSet) {
          const pr = detectInstantSetPr(
            item.exercise.name,
            bestSet.weightKg,
            bestSet.reps,
            liftLogs,
            item.payload.loadType
          );
          if (pr.isPr) {
            achievedPrs.push({ exerciseName: item.exercise.name, pr });
          }
        }
      }

      const progressionSuggestions = computeDoubleProgressionSuggestions(
        routineSnapshot,
        executedByExercise,
        liftLogs
      );

      if (attendanceSavedRef.current !== routineSnapshot.id) {
        try {
          if (!isOnline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
            throw new Error('offline');
          }
          await onCompleteWorkoutAttendance(
            routineSnapshot,
            elapsedMinutes,
            workoutFeeling,
            attendanceNote
          );
          attendanceSavedRef.current = routineSnapshot.id;
        } catch {
          try {
            const rawExisting = localStorage.getItem(offlineQueueStorageKey);
            const existingQueue = rawExisting ? JSON.parse(rawExisting) : [];
            const nextQueue = [
              ...(Array.isArray(existingQueue) ? existingQueue : []),
              {
                routine: routineSnapshot,
                elapsedMinutes,
                feeling: workoutFeeling,
                attendanceNote,
                pendingLifts: syncExecutedLifts ? preparedLifts.map((p) => p.payload) : [],
                queuedAtMs: Date.now(),
              },
            ];
            localStorage.setItem(offlineQueueStorageKey, JSON.stringify(nextQueue));
            clearPersistedActiveWorkoutSession(profile.uid);
            setActionNotice(
              `Sesión "${routineSnapshot.title}" guardada en cola offline local. Se sincronizará automáticamente al volver la conexión.`
            );
            setWorkoutSummaryState({
              routine: routineSnapshot,
              elapsedMinutes,
              completedSetsCount: activeWorkoutProgress.done,
              totalSetsCount: activeWorkoutProgress.total,
              totalVolumeKg: Math.round(totalVolumeKg),
              achievedPrs,
              suggestions: progressionSuggestions,
            });
            commitWorkoutTimer(null);
            setWorkoutMinimized(false);
            setConfirmDiscardWorkout(false);
            setActiveRoutine(null);
            lastEmittedSummarySigRef.current = 'null';
            onActiveWorkoutSummaryChangeRef.current?.(null);
            return;
          } catch {
            setWorkoutError('No se pudo registrar tu asistencia al finalizar. Intenta nuevamente.');
            return;
          }
        }
      }

      let syncedCount = 0;
      let liftSyncFailed = false;
      if (syncExecutedLifts) {
        const todayKey = getTodayKey();
        for (const item of preparedLifts) {
          if (syncedExerciseIdsRef.current.has(item.exerciseId)) continue;
          if (
            isDuplicateLiftLogForSession(
              {
                exerciseName: item.exercise.name,
                dateKey: todayKey,
                sets: item.payload.sets,
                reps: item.payload.reps,
                weightKg: item.payload.weightKg,
                routineTitle: routineSnapshot.title,
              },
              liftLogs
            )
          ) {
            syncedExerciseIdsRef.current.add(item.exerciseId);
            continue;
          }

          try {
            await onSaveLift(item.payload);
            syncedExerciseIdsRef.current.add(item.exerciseId);
            syncedCount++;
          } catch {
            liftSyncFailed = true;
          }
        }
      }

      clearPersistedActiveWorkoutSession(profile.uid);
      lastEmittedSummarySigRef.current = 'null';
      onActiveWorkoutSummaryChangeRef.current?.(null);

      const statusText =
        integrity.status === 'incomplete'
          ? ' (marcada como incompleta)'
          : integrity.status === 'review'
          ? ' (marcada en revisión)'
          : '';

      if (liftSyncFailed) {
        setActionNotice(
          `Asistencia de "${routineSnapshot.title}" guardada en tu calendario${statusText}.`
        );
        setActionError(
          'Tu asistencia se guardó, pero algunas cargas no se pudieron sincronizar con la bitácora.'
        );
      } else {
        setActionNotice(
          syncedCount > 0
            ? `Sesión "${routineSnapshot.title}" registrada${statusText} y ${syncedCount} marca${
                syncedCount === 1 ? '' : 's'
              } guardadas en tu bitácora.`
            : `Sesión "${routineSnapshot.title}" registrada en tu calendario${statusText}.`
        );
      }
      setWorkoutSummaryState({
        routine: routineSnapshot,
        elapsedMinutes,
        completedSetsCount: activeWorkoutProgress.done,
        totalSetsCount: activeWorkoutProgress.total,
        totalVolumeKg: Math.round(totalVolumeKg),
        achievedPrs,
        suggestions: progressionSuggestions,
      });
      commitWorkoutTimer(null);
      setWorkoutMinimized(false);
      setConfirmDiscardWorkout(false);
      setActiveRoutine(null);
    } finally {
      finishingLockRef.current = false;
      setFinishingWorkout(false);
    }
  };

  const formatTimer = (totalSec: number) => {
    const m = String(Math.floor(totalSec / 60)).padStart(2, '0');
    const s = String(totalSec % 60).padStart(2, '0');
    return `${m}:${s}`;
  };

  const activeWorkoutProgress = useMemo(() => {
    if (!activeRoutine) return { done: 0, total: 0, pct: 0 };
    let total = 0;
    let done = 0;
    for (const ex of activeRoutine.exercises) {
      const rows = executedSetRows[ex.id];
      const setCount = rows ? rows.length : ex.sets;
      for (let i = 0; i < setCount; i++) {
        total++;
        if (completedSets[`${ex.id}:${i}`] || rows?.[i]?.completed) done++;
      }
    }
    return { done, total, pct: total > 0 ? Math.round((done / total) * 100) : 0 };
  }, [activeRoutine, completedSets, executedSetRows]);

  useEffect(() => {
    const emit = onActiveWorkoutSummaryChangeRef.current;
    if (!emit) return;
    if (!activeRoutine) {
      if (!pausedRecoveryDraft && lastEmittedSummarySigRef.current !== 'null') {
        lastEmittedSummarySigRef.current = 'null';
        emit(null);
      }
      return;
    }
    const currentExerciseName =
      activeRoutine.exercises[activeExerciseIndex]?.name ||
      activeRoutine.exercises[0]?.name ||
      activeRoutine.title;
    const nextSummary: ActiveWorkoutBackgroundSummary = {
      routineId: activeRoutine.id,
      routineTitle: activeRoutine.title,
      currentExerciseName,
      effectiveSeconds: workoutSeconds,
      isPaused: isWorkoutPaused,
      doneSets: activeWorkoutProgress.done,
      totalSets: activeWorkoutProgress.total,
      minimized: workoutMinimized,
      restSecondsLeft,
      restDurationTotal,
      restEndAtMs: workoutTimer?.restEndAtMs ?? null,
      restFinishedAtMs,
      lastActivityAtMs: lastActivityAtMsRef.current,
    };
    const sig = JSON.stringify(nextSummary);
    if (sig === lastEmittedSummarySigRef.current) return;
    lastEmittedSummarySigRef.current = sig;
    emit(nextSummary);
  }, [
    activeRoutine,
    pausedRecoveryDraft,
    activeExerciseIndex,
    workoutSeconds,
    isWorkoutPaused,
    activeWorkoutProgress.done,
    activeWorkoutProgress.total,
    workoutMinimized,
    restSecondsLeft,
    restDurationTotal,
    workoutTimer?.restEndAtMs,
    restFinishedAtMs,
  ]);

  const activeProgramsCount = useMemo(
    () => trainingPrograms.filter((p) => p.status !== 'archived').length,
    [trainingPrograms]
  );

  const selectedProgramRecord = useMemo(
    () =>
      selectedProgramId
        ? trainingPrograms.find((p) => p.id === selectedProgramId) || null
        : null,
    [selectedProgramId, trainingPrograms]
  );

  const activeExplorerId: TrainingExplorerPillId =
    trainingSection === 'my_training'
      ? myTrainingSubTab === 'timers'
        ? 'timers'
        : myTrainingSubTab === 'history'
        ? 'history'
        : 'my_training'
      : trainingSection;

  const explorerTodaySummary =
    todayRoutines.length > 0
      ? `${DAY_LABELS[todayDayCode]}: ${todayRoutines.map((r) => r.title).join(' · ')}`
      : uniquePrimaryRoutines.length > 0
      ? `${DAY_LABELS[todayDayCode]}: día de descanso activo y recuperación`
      : 'Configura tu primera rutina o elige un programa para entrenar hoy.';

  const explorerItems = useMemo(
    () =>
      buildTrainingExplorerItems({
        routinesCount: deduplicatedRoutines.length,
        programsCount: activeProgramsCount,
        sessionsCount: validLogs.length,
        streakDays: currentStreak,
        todaySummary: explorerTodaySummary,
      }),
    [
      deduplicatedRoutines.length,
      activeProgramsCount,
      validLogs.length,
      currentStreak,
      explorerTodaySummary,
    ]
  );

  const activeExplorerMeta =
    explorerItems.find((item) => item.id === activeExplorerId) || explorerItems[0];

  const explorerHubSummaryText = [
    `${deduplicatedRoutines.length} ${deduplicatedRoutines.length === 1 ? 'rutina' : 'rutinas'}`,
    `${activeProgramsCount} ${activeProgramsCount === 1 ? 'programa' : 'programas'}`,
    currentStreak > 0 ? `Racha ${currentStreak}d` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const handleReturnToExplorerHub = () => {
    setSelectedProgramId(null);
    setIsExplorerHubOpen(true);
  };

  const handleSelectExplorerPill = (pillId: TrainingExplorerPillId) => {
    if (pillId === 'programs') {
      setSelectedProgramId(null);
      setTrainingSection('programs');
      return;
    }
    if (pillId === 'timers') {
      setMyTrainingSubTab('timers');
      setTrainingSection('my_training');
      return;
    }
    if (pillId === 'history') {
      setMyTrainingSubTab('history');
      setTrainingSection('my_training');
      return;
    }
    if (pillId === 'my_training') {
      if (myTrainingSubTab === 'timers' || myTrainingSubTab === 'history') {
        setMyTrainingSubTab('stats');
      }
      setTrainingSection('my_training');
      return;
    }
    setTrainingSection(pillId);
  };

  return (
    <div className="space-y-6">
      {activeRoutine && workoutMinimized && (
        <div
          role="region"
          aria-label="Sesión activa minimizada"
          className="rounded-2xl border border-[var(--alba-accent)]/45 bg-[var(--alba-surface)] text-[var(--alba-ink)] p-4 flex flex-wrap items-center justify-between gap-3 shadow-sm"
        >
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--alba-accent)] inline-flex items-center gap-1.5">
              {isWorkoutPaused ? 'Sesión en pausa' : 'Sesión activa en curso'} ·{' '}
              <span className="font-mono-num">{formatTimer(workoutSeconds)}</span>
            </p>
            <p className="text-sm font-bold truncate">
              {activeRoutine.title} · {activeWorkoutProgress.done}/{activeWorkoutProgress.total} series
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={isWorkoutPaused ? handleResumeActiveWorkout : handlePauseActiveWorkout}
              className="min-h-[44px] px-3 rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] hover:border-[var(--alba-accent)]/50 text-[var(--alba-ink)] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              {isWorkoutPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
              {isWorkoutPaused ? 'Reanudar' : 'Pausar'}
            </button>
            <button
              type="button"
              onClick={() => setWorkoutMinimized(false)}
              className="min-h-[44px] px-3.5 rounded-xl bg-[var(--alba-accent)] hover:bg-[var(--alba-accent-hover)] text-white text-xs font-semibold"
            >
              Volver a sesión
            </button>
          </div>
        </div>
      )}
      {pausedRecoveryDraft && !activeRoutine && (
        <div
          data-testid="routines-recovered-session-banner"
          className="rounded-2xl border border-[var(--alba-accent)]/35 bg-[var(--alba-accent)]/[0.08] p-4 flex flex-wrap items-center justify-between gap-3"
        >
          <div>
            <p className="text-xs font-bold text-[var(--alba-accent)] uppercase tracking-wide">
              Sesión en curso recuperada · Sesión en progreso detectada
            </p>
            <p className="text-sm font-semibold text-[var(--alba-ink)]">
              {pausedRecoveryDraft.routineTitle} · {formatTimer(pausedRecoveryDraft.workoutSeconds)} transcurridos
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const match = routines.find((r) => r.id === pausedRecoveryDraft.routineId);
                if (match) startWorkout(match, pausedRecoveryDraft);
              }}
              className="min-h-[44px] px-3.5 rounded-xl bg-[var(--alba-accent)] text-white text-xs font-semibold hover:bg-[var(--alba-accent-hover)]"
            >
              Reanudar sesión
            </button>
            <button
              type="button"
              onClick={() => {
                clearPersistedActiveWorkoutSession(profile.uid);
                setPausedRecoveryDraft(null);
                lastEmittedSummarySigRef.current = 'null';
                onActiveWorkoutSummaryChangeRef.current?.(null);
              }}
              className="min-h-[44px] px-3 rounded-xl border border-[var(--alba-hairline-strong)] text-xs font-semibold text-zinc-600 dark:text-zinc-300"
            >
              Descartar
            </button>
          </div>
        </div>
      )}
      <TrainingStatusBanners
        isOnline={isOnline}
        actionNotice={actionNotice}
        actionError={actionError}
        onDismissNotice={() => setActionNotice('')}
        onDismissError={() => setActionError('')}
      />

      {lastSavedProgramNotice && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-2xl bg-[var(--alba-accent)]/[0.08] border border-[var(--alba-accent)]/35 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
        >
          <div className="space-y-0.5">
            <p className="font-bold text-[var(--alba-ink)]">
              Programa guardado en Mis programas: «{lastSavedProgramNotice.title}»
            </p>
            <p className="text-zinc-600 dark:text-zinc-300">
              {lastSavedProgramNotice.sessionsCount}{' '}
              {lastSavedProgramNotice.sessionsCount === 1
                ? 'sesión vinculada lista'
                : 'sesiones vinculadas listas'}{' '}
              para iniciar o editar cuando quieras.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setSelectedProgramId(lastSavedProgramNotice.id);
                setTrainingSection('programs');
                setLastSavedProgramNotice(null);
              }}
              className="min-h-[44px] px-3.5 rounded-xl bg-[var(--alba-accent)] text-white font-semibold hover:bg-[var(--alba-accent-hover)] transition-colors"
            >
              Abrir en Mis programas
            </button>
            <button
              type="button"
              onClick={() => setLastSavedProgramNotice(null)}
              className="min-h-[44px] px-2.5 text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 underline"
            >
              Cerrar
            </button>
          </div>
        </div>
      )}

      {/* EXPLORER PILL A PANTALLA COMPLETA O PANTALLA ÚNICA INDIVIDUAL */}
      {isExplorerHubOpen ? (
        <TrainingExplorerPillNav
          items={explorerItems}
          summaryText={explorerHubSummaryText}
          onSelect={handleSelectExplorerPill}
        />
      ) : (
      <TrainingExclusiveArea
        activeMeta={activeExplorerMeta}
        onBack={handleReturnToExplorerHub}
      >
      {/* SECCIÓN 1: HOY (Sesión del día + Alba Coach focalizado) */}
      {activeExplorerId === 'today' && (
        <div className="space-y-6">
          {isActiveTab && (
            <Suspense fallback={null}>
              <MiniAlbaCoach3D
                heroMode
                heroGreeting={`Hola, ${profile.displayName.split(' ')[0] || 'Atleta'}`}
                heroPhaseText={`${
                  trainingPrograms[0]?.title || GOAL_LABELS[profile.goal]
                } · ${LEVEL_LABELS[profile.level]} · Racha ${currentStreak}d`}
                heroTodayText={`Hoy (${DAY_LABELS[todayDayCode]}): ${
                  todayRoutines.length > 0
                    ? todayRoutines.map((r) => r.title).join(' · ')
                    : uniquePrimaryRoutines.length > 0
                    ? 'Día de descanso activo'
                    : 'Sin rutinas asignadas'
                }`}
                primaryActionLabel={
                  pausedRecoveryDraft
                    ? 'Reanudar sesión'
                    : todayRoutines.length > 0
                    ? 'Iniciar sesión de hoy'
                    : uniquePrimaryRoutines.length > 0
                    ? 'Elegir rutina'
                    : 'Crear rutina con IA'
                }
                onPrimaryAction={() => {
                  if (pausedRecoveryDraft) {
                    const match = routines.find((r) => r.id === pausedRecoveryDraft.routineId);
                    if (match) {
                      startWorkout(match, pausedRecoveryDraft);
                      return;
                    }
                  }
                  if (todayRoutines.length > 0) {
                    startWorkout(todayRoutines[0]);
                    return;
                  }
                  if (uniquePrimaryRoutines.length > 0) {
                    setTrainingSection('routines');
                    return;
                  }
                  setAiRoutineWizardOpen(true);
                }}
                profile={profile}
                routines={uniquePrimaryRoutines}
                trainingPrograms={trainingPrograms}
                logs={logs}
                liftLogs={liftLogs}
                weights={weights}
                nutritionLogs={nutritionLogs}
                coachMemory={coachMemory}
                onOpenWizard={() => setAiRoutineWizardOpen(true)}
                onOpenAlbaForm={() => setFormCheckOpen(true)}
                onGoToProgress={onGoToProgress}
                onOpenNutritionScanner={onOpenNutritionScanner}
                onGoToTraining={() => setTrainingSection('routines')}
                onStartActiveRoutine={(routineId) => {
                  const target =
                    uniquePrimaryRoutines.find((r) => r.id === routineId) ||
                    routines.find((r) => r.id === routineId) ||
                    uniquePrimaryRoutines[0];
                  if (target) startWorkout(target);
                }}
                onSaveCoachMemory={onSaveCoachMemory}
                onSaveLibraryItem={onSaveLibraryItem}
                onOpenIntelligenceHub={() => setActiveDrawer('hub')}
                onUpdateRoutine={async (updated) => {
                  await onSaveRoutine(updated, false);
                }}
                onApplyAdaptation={onApplyProgramAdaptation}
              />
            </Suspense>
          )}

          <AutonomousTrainingCommandPanel
            profile={profile}
            trainingPrograms={trainingPrograms}
            routines={uniquePrimaryRoutines}
            logs={logs}
            liftLogs={liftLogs}
            weights={weights}
            restDayCodes={userAppPrefs?.restDayCodes}
            coachMemory={coachMemory}
            onStartRoutine={(r) => startWorkout(r)}
            onAskAlba={() => setActiveDrawer('hub')}
            onOpenPrograms={() => setTrainingSection('programs')}
          />
        </div>
      )}

      {/* Aviso opcional de copias duplicadas */}
      {trainingSection === 'routines' && totalDuplicateCopiesCount > 0 && (
        <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-amber-900 dark:text-amber-200 font-medium">
            Agrupamos automáticamente <strong className="font-mono-num">{totalDuplicateCopiesCount}</strong>{' '}
            copia{totalDuplicateCopiesCount === 1 ? '' : 's'} repetida{totalDuplicateCopiesCount === 1 ? '' : 's'}.
          </span>
          <button
            type="button"
            disabled={cleaningDuplicates}
            onClick={() => void handleCleanDuplicateRoutines()}
            className="min-h-[44px] px-3 rounded-xl bg-[var(--alba-ink)] text-[var(--alba-canvas)] font-semibold text-xs disabled:opacity-50"
          >
            {cleaningDuplicates ? 'Limpiando...' : 'Eliminar copias repetidas'}
          </button>
        </div>
      )}

      {/* SECCIÓN 2: MIS RUTINAS */}
      {trainingSection === 'routines' && (
        <div className="space-y-4">
          <div
            data-testid="routines-template-role-banner"
            className="rounded-2xl border border-[var(--alba-hairline)] bg-[var(--alba-surface)] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
          >
            <p className="text-[var(--alba-ink-secondary)]">
              <strong className="text-[var(--alba-ink)]">Biblioteca de plantillas de rutina:</strong>{' '}
              reutiliza o edita sesiones sueltas. La planificación semanal y replanificación viven en{' '}
              <strong className="text-[var(--alba-ink)]">Hoy</strong> y{' '}
              <strong className="text-[var(--alba-ink)]">Mis programas</strong>.
            </p>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setTrainingSection('today')}
                className="min-h-[44px] px-3 rounded-xl border border-[var(--alba-hairline-strong)] font-semibold text-[var(--alba-ink)] hover:border-[var(--alba-accent)]"
              >
                Ir a Hoy
              </button>
              <button
                type="button"
                onClick={() => setTrainingSection('programs')}
                className="min-h-[44px] px-3 rounded-xl bg-[var(--alba-accent)] text-white font-semibold hover:bg-[var(--alba-accent-hover)]"
              >
                Ver programas ({activeProgramsCount})
              </button>
            </div>
          </div>
          <MyRoutinesSection
          profile={profile}
          routines={routines}
          deduplicatedRoutines={deduplicatedRoutines}
          folders={folders}
          customExercises={customExercises}
          liftLogs={liftLogs}
          logs={logs}
          restDayCodes={userAppPrefs?.restDayCodes}
          duplicatingId={duplicatingId}
          exportingPdf={exportingPdf}
          onStartRoutine={(r) => startWorkout(r)}
          onOpenNewRoutine={openCreateModal}
          onEditRoutine={openEditModal}
          onOpenAiWizard={() => setAiRoutineWizardOpen(true)}
          onOpenLibrary={() => setTrainingSection('library')}
          onOpenSettings={() => setActiveDrawer('hydration_settings')}
          onOpenProgressAndRanks={(tab = 'progress', exName) => openExerciseProgress(tab, exName)}
          onDuplicateRoutine={handleDuplicateRoutine}
          onSaveRoutine={onSaveRoutine}
          onDeleteRoutine={onDeleteRoutine}
          onSaveFolder={handleSaveFolder}
          onDeleteFolder={handleDeleteFolder}
          onExportPdf={handleExportRoutinesPdf}
          onShareToCommunity={onShareToCommunity}
          onShareToChat={onShareToChat}
        />
        </div>
      )}

      {/* SECCIÓN 2B: MIS PROGRAMAS (Biblioteca dedicada + Detalle completo independiente) */}
      {trainingSection === 'programs' &&
        (selectedProgramRecord ? (
          <TrainingProgramDetailView
            program={selectedProgramRecord}
            linkedRoutines={routines.filter((r) => r.programId === selectedProgramRecord.id)}
            isOwner={Boolean(isAdmin)}
            onBack={() => setSelectedProgramId(null)}
            onStartSession={(routine) => startWorkout(routine)}
            onEditSession={(routine) => openEditModal(routine)}
            onDuplicateProgram={handleDuplicateTrainingProgram}
            onArchiveProgram={handleArchiveTrainingProgram}
            onRestoreProgram={handleRestoreTrainingProgram}
          />
        ) : (
          <TrainingProgramsLibraryView
            programs={trainingPrograms}
            routines={routines}
            isOnline={isOnline}
            onOpenProgram={(programId) => setSelectedProgramId(programId)}
            onDuplicateProgram={handleDuplicateTrainingProgram}
            onArchiveProgram={handleArchiveTrainingProgram}
            onRestoreProgram={handleRestoreTrainingProgram}
            onOpenAiGenerator={() => setAiRoutineWizardOpen(true)}
            onOpenPresetsLibrary={() => setTrainingSection('library')}
          />
        ))}

      {/* SECCIÓN 3: CREAR RUTINA (Dual Mode: Alba Intelligence vs Constructor Manual Asistido) */}
      {trainingSection === 'create' && (
        <section className="space-y-5">
          <div className="space-y-1">
            <h2 className="font-display text-2xl font-extrabold tracking-tight text-[var(--alba-ink)]">
              ¿Cómo quieres crear tu rutina?
            </h2>
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              Elige diseñar tu programa guiado por Alba Intelligence con tus datos reales o construirlo manualmente con análisis de metodología, volumen y fatiga en vivo.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <button
              type="button"
              onClick={() => setAiRoutineWizardOpen(true)}
              className="alba-hero-surface rounded-3xl p-6 text-left text-white flex flex-col justify-between gap-5 hover:opacity-95 transition-opacity group"
            >
              <div className="space-y-2.5">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--alba-accent)]">
                  <Sparkles className="w-4 h-4" />
                  Recomendado · Datos reales
                </span>
                <h3 className="font-display text-xl font-extrabold text-white">
                  Con ayuda de Alba Intelligence
                </h3>
                <p className="text-sm text-zinc-300 leading-relaxed">
                  Recomienda ejercicios, metodología, volumen, periodización y criterios de avance según tu objetivo (hipertrofia, fuerza, calistenia, skills o deporte LA28), tu equipo y tu historial real.
                </p>
              </div>
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--alba-accent)] group-hover:translate-x-0.5 transition-transform">
                Iniciar asistente guiado
                <ChevronRight className="w-4 h-4" />
              </span>
            </button>

            <button
              type="button"
              onClick={openCreateModal}
              className="bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] alba-card-hover rounded-[var(--alba-radius-lg)] p-6 text-left flex flex-col justify-between gap-5 group"
            >
              <div className="space-y-2.5">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                  <SlidersHorizontal className="w-4 h-4 text-[var(--alba-accent)]" />
                  Control total + Análisis IA
                </span>
                <h3 className="font-display text-xl font-extrabold text-[var(--alba-ink)]">
                  Quiero crearla manualmente
                </h3>
                <p className="text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">
                  Elige tus ejercicios, orden, series, RIR, RPE, tempo y técnicas de intensificación. Alba analiza el equilibrio empuje/tracción, sugiere la metodología ideal y alerta sobre exceso de carga.
                </p>
              </div>
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--alba-ink)] group-hover:text-[var(--alba-accent)] transition-colors">
                Abrir constructor asistido
                <ChevronRight className="w-4 h-4" />
              </span>
            </button>
          </div>
        </section>
      )}

      {/* SECCIÓN 4: BIBLIOTECA (Ejercicios, Atlas Anatómico-Biomecánico, Alba Form y Programas) */}
      {trainingSection === 'library' && (
        <div className="space-y-5">
          <AnatomyBiomechanicsLibraryPanel />
          <section className="bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-lg)] overflow-hidden divide-y divide-black/[0.06] dark:divide-white/[0.06]">
          <div className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="font-display text-xl font-bold text-[var(--alba-ink)]">
                Biblioteca de ejercicios y fichas técnicas
              </h2>
              <p className="text-sm text-zinc-500 dark:text-zinc-400">
                Catálogo verificado con músculos principales, equipamiento, patrón de movimiento, errores frecuentes y sustituciones.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setExplorerInsertTarget({ mode: 'editor' });
                setExplorerOpen(true);
              }}
              className="min-h-[44px] px-5 rounded-xl bg-[var(--alba-accent)] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[var(--alba-accent-hover)] transition-colors shrink-0"
            >
              <Compass className="w-4 h-4" />
              Explorar ejercicios
            </button>
          </div>

          <div className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h3 className="font-display text-base font-bold text-[var(--alba-ink)]">
                Alba Form · Análisis biomecánico de técnica
              </h3>
              <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
                Evalúa tu ejecución en tiempo real y corrige rangos de movimiento y postura.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setFormCheckOpen(true)}
              className="min-h-[44px] px-4 rounded-xl border border-[var(--alba-hairline-strong)] text-xs sm:text-sm font-semibold text-[var(--alba-ink)] hover:bg-black/[0.03] dark:hover:bg-white/[0.04] transition-colors inline-flex items-center gap-2 shrink-0"
            >
              <Eye className="w-4 h-4 text-[var(--alba-accent)]" />
              Abrir Alba Form
            </button>
          </div>

          {/* Programas profesionales predefinidos (100% editables) */}
          <div className="p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <h3 className="font-display text-base font-bold text-[var(--alba-ink)]">
                  Programas profesionales predefinidos ({PRESET_TRAINING_PROGRAMS.length})
                </h3>
                <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
                  Estructuras reales con división semanal, metodología, periodización y descarga. Se añaden como rutinas 100% editables.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filtrar programas por nivel"
                  value={presetLevelFilter}
                  onChange={(e) =>
                    setPresetLevelFilter(
                      e.target.value as 'all' | 'beginner' | 'intermediate' | 'advanced'
                    )
                  }
                  className="min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs font-semibold"
                >
                  <option value="all">Todos los niveles</option>
                  <option value="beginner">Principiante</option>
                  <option value="intermediate">Intermedio</option>
                  <option value="advanced">Avanzado</option>
                </select>
                <select
                  aria-label="Filtrar programas por disciplina"
                  value={presetDisciplineFilter}
                  onChange={(e) => setPresetDisciplineFilter(e.target.value)}
                  className="min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs font-semibold"
                >
                  <option value="all">Todas las disciplinas</option>
                  <option value="hypertrophy">Hipertrofia</option>
                  <option value="strength">Fuerza</option>
                  <option value="calisthenics">Calistenia</option>
                  <option value="gymnastics">Gimnasia</option>
                  <option value="endurance">Resistencia y movilidad</option>
                </select>
              </div>
            </div>

            {presetAddedMessage && (
              <div
                role="status"
                className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300"
              >
                {presetAddedMessage}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {filterPresetPrograms({
                level: presetLevelFilter === 'all' ? undefined : presetLevelFilter,
                discipline:
                  presetDisciplineFilter === 'all'
                    ? undefined
                    : (presetDisciplineFilter as RoutineDiscipline),
              }).map((prog) => (
                <article
                  key={prog.id}
                  className="rounded-2xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="font-display text-sm sm:text-base font-bold text-[var(--alba-ink)] leading-snug">
                        {prog.title}
                      </h4>
                      <span className="font-mono-num text-xs font-bold text-[var(--alba-accent)] shrink-0">
                        {prog.daysPerWeek}d/sem · {prog.level === 'beginner' ? 'Principiante' : prog.level === 'advanced' ? 'Avanzado' : 'Intermedio'}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                      {prog.description}
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      <strong className="text-[var(--alba-ink)]">División:</strong>{' '}
                      {prog.splitLabel} ·{' '}
                      <strong className="text-[var(--alba-ink)]">Periodización:</strong>{' '}
                      {prog.periodizationLabel}
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      <strong className="text-[var(--alba-ink)]">Descarga:</strong>{' '}
                      {prog.deloadCriteria}
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 font-mono-num">
                      {prog.sessions.length} sesiones · ~{prog.estimatedMinutes} min · Equipo: {prog.equipmentLabel}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={addingPresetId === prog.id}
                    onClick={async () => {
                      setAddingPresetId(prog.id);
                      setPresetAddedMessage('');
                      try {
                        const generatedRoutines = buildRoutinesFromPresetProgram(
                          profile.uid,
                          prog
                        );
                        for (const r of generatedRoutines) {
                          await onSaveRoutine(r, true);
                        }
                        setPresetAddedMessage(
                          `Programa «${prog.title}» añadido (${generatedRoutines.length} sesiones editables en Mis rutinas).`
                        );
                        setTrainingSection('routines');
                      } catch {
                        setPresetAddedMessage(
                          'No pudimos añadir el programa en este momento. Intenta de nuevo.'
                        );
                      } finally {
                        setAddingPresetId(null);
                      }
                    }}
                    className="min-h-[44px] w-full rounded-xl bg-[var(--alba-ink)] text-[var(--alba-canvas)] text-xs font-bold hover:opacity-90 disabled:opacity-50 transition-opacity"
                  >
                    {addingPresetId === prog.id
                      ? 'Añadiendo sesiones...'
                      : `Añadir programa (${prog.sessions.length} sesiones)`}
                  </button>
                </article>
              ))}
            </div>
          </div>

          <div className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h3 className="font-display text-base font-bold text-[var(--alba-ink)]">
                Centro completo Alba Intelligence y Biblioteca guardada
              </h3>
              <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
                Consulta hilos de entrenamiento, análisis guardados y programas científicos periodizados.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveDrawer('hub')}
              className="min-h-[44px] px-4 rounded-xl border border-[var(--alba-hairline-strong)] text-xs sm:text-sm font-semibold text-[var(--alba-ink)] hover:bg-black/[0.03] dark:hover:bg-white/[0.04] transition-colors inline-flex items-center gap-2 shrink-0"
            >
              <Sparkles className="w-4 h-4 text-[var(--alba-accent)]" />
              Abrir Alba Hub
            </button>
          </div>
        </section>
        </div>
      )}

      {/* SECCIÓN EXCLUSIVA: TEMPORIZADORES */}
      {activeExplorerId === 'timers' && <SmartWodTimersPanel />}

      {/* SECCIÓN EXCLUSIVA: HISTORIAL */}
      {activeExplorerId === 'history' && (
        <WorkoutHistoryPanel
          logs={logs}
          liftLogs={liftLogs}
          quickTestSessions={quickTestSessions}
          routines={routines}
          onRepeatRoutine={(routine) => startWorkout(routine)}
          onGoToRoutines={() => setTrainingSection('routines')}
          searchInputRef={historySearchInputRef}
        />
      )}

      {/* SECCIÓN EXCLUSIVA: MI ENTRENAMIENTO (Estadísticas | Planificador | Hidratación) */}
      {activeExplorerId === 'my_training' && (
        <section className="space-y-5">
          <div className="bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-lg)] overflow-hidden grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-black/[0.06] dark:divide-white/[0.06]">
            <button
              type="button"
              onClick={() => setMyTrainingSubTab('stats')}
              className={`min-h-[60px] p-4 sm:p-5 text-left transition-colors space-y-1 group ${
                myTrainingSubTab === 'stats'
                  ? 'bg-[var(--alba-accent)]/[0.08]'
                  : 'hover:bg-black/[0.02] dark:hover:bg-white/[0.03]'
              }`}
            >
              <p className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 inline-flex items-center gap-1.5">
                <BarChart3 className="w-4 h-4 text-[var(--alba-accent)]" />
                Estadísticas
              </p>
              <p className="font-display text-lg font-bold font-mono-num text-[var(--alba-ink)] group-hover:text-[var(--alba-accent)] transition-colors">
                {currentStreak > 0 ? `Racha ${currentStreak}d` : 'Sin racha'}
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Fuerza, volumen y método
              </p>
            </button>

            <button
              type="button"
              onClick={() => setMyTrainingSubTab('planner')}
              className={`min-h-[60px] p-4 sm:p-5 text-left transition-colors space-y-1 group ${
                myTrainingSubTab === 'planner'
                  ? 'bg-[var(--alba-accent)]/[0.08]'
                  : 'hover:bg-black/[0.02] dark:hover:bg-white/[0.03]'
              }`}
            >
              <p className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 inline-flex items-center gap-1.5">
                <CalendarDays className="w-4 h-4 text-[var(--alba-accent)]" />
                Planificador
              </p>
              <p className="font-display text-lg font-bold font-mono-num text-[var(--alba-ink)] group-hover:text-[var(--alba-accent)] transition-colors">
                {weeklyCompliance.plannedDaysCount > 0
                  ? `${weeklyCompliance.compliancePct}% semana`
                  : 'Sin plan'}
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Distribución semanal
              </p>
            </button>

            <button
              type="button"
              onClick={() => setActiveDrawer('hydration_settings')}
              className="min-h-[60px] p-4 sm:p-5 text-left hover:bg-black/[0.02] dark:hover:bg-white/[0.03] transition-colors space-y-1 group"
            >
              <p className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 inline-flex items-center gap-1.5">
                <Droplets className="w-4 h-4 text-[var(--alba-accent)]" />
                Hidratación
              </p>
              <p className="font-display text-lg font-bold text-[var(--alba-ink)] group-hover:text-[var(--alba-accent)] transition-colors">
                Ajustes
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Agua y volumen objetivo
              </p>
            </button>
          </div>

          {myTrainingSubTab === 'stats' && (
            <div className="space-y-5">
              <section className="bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-lg)] p-5 sm:p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wide text-[var(--alba-accent)]">
                      Estadísticas · {contextStats.domainLabel}
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      {contextStats.subtitle}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowStatsMethodExplanation((v) => !v)}
                      aria-expanded={showStatsMethodExplanation}
                      className="min-h-[44px] px-3 rounded-xl border border-[var(--alba-hairline-strong)] text-xs font-semibold text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1.5 hover:border-[var(--alba-accent)]/50"
                    >
                      <Info className="w-3.5 h-3.5 text-[var(--alba-accent)]" />
                      ¿Cómo se calcula?
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveDrawer('stats')}
                      className="min-h-[44px] px-3 rounded-xl bg-[var(--alba-ink)] text-[var(--alba-canvas)] text-xs font-semibold"
                    >
                      Ver disciplinas y desbloqueos
                    </button>
                  </div>
                </div>

                {showStatsMethodExplanation && (
                  <div className="rounded-2xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] p-4 space-y-2 text-xs text-zinc-600 dark:text-zinc-300">
                    <p className="font-bold text-[var(--alba-ink)]">
                      Transparencia de métricas Alba Fitness
                    </p>
                    <ul className="space-y-1 list-disc pl-4">
                      <li>
                        <strong>e1RM estimado:</strong> calculado con fórmula Epley{' '}
                        <span className="font-mono-num">peso × (1 + reps / 30)</span> únicamente a partir de series registradas en tu bitácora.
                      </li>
                      <li>
                        <strong>Volumen y series semanales:</strong> suma estricta de series ejecutadas durante los últimos 7 días calendario.
                      </li>
                      <li>
                        <strong>Sin datos registrados vs 0:</strong> si aún no registras sesiones o marcas en una categoría, mostramos «Sin datos» y nunca inventamos PRs, calorías ni puntuaciones artificiales.
                      </li>
                    </ul>
                  </div>
                )}

                <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--alba-surface-subtle)] overflow-x-auto no-scrollbar">
                  {(
                    [
                      ['auto', 'Contexto activo'],
                      ['hypertrophy', 'Hipertrofia'],
                      ['calisthenics_basic', 'Cal. Básica'],
                      ['weighted_calisthenics', 'Cal. Lastrada'],
                      ['calisthenics_skills', 'Skills'],
                      ['gymnastics_skills', 'Gimnasia'],
                      ['strength_weighted', 'Fuerza'],
                      ['cardio_intervals', 'Cardio'],
                    ] as const
                  ).map(([domKey, domLabel]) => (
                    <button
                      key={domKey}
                      type="button"
                      onClick={() => setStatsDomainFilter(domKey)}
                      className={`min-h-[44px] px-2.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                        statsDomainFilter === domKey
                          ? 'bg-[var(--alba-surface)] text-[var(--alba-ink)] shadow-sm'
                          : 'text-zinc-600 dark:text-zinc-400 hover:text-[var(--alba-ink)] dark:hover:text-white'
                      }`}
                    >
                      {domLabel}
                    </button>
                  ))}
                </div>

                {validLogs.length === 0 && liftLogs.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[var(--alba-hairline-strong)] p-6 text-center space-y-2">
                    <p className="font-display text-base font-bold text-[var(--alba-ink)]">
                      Aún sin datos registrados
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-md mx-auto">
                      Completa tu primera sesión o guarda un registro de carga para calcular tu racha real, volumen efectivo y marcas personales.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
                    {contextStats.cards.map((card) => (
                      <div
                        key={card.id}
                        className="rounded-2xl bg-[var(--alba-surface-subtle)] border border-[var(--alba-hairline)] p-3.5"
                      >
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">{card.label}</p>
                        <p className="mt-0.5 font-mono-num text-base font-extrabold text-[var(--alba-ink)]">
                          {card.value}
                        </p>
                        <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400 truncate">
                          {card.detail}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  {contextStats.honestNotice}
                </p>
              </section>
            </div>
          )}

          {myTrainingSubTab === 'planner' && (
            <section className="bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-lg)] p-5 sm:p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="font-mono-num text-xs font-bold text-[var(--alba-accent)]">
                    Planificador semanal · Cumplimiento {weeklyCompliance.executedWeekdaysCount}/
                    {weeklyCompliance.plannedDaysCount} ({weeklyCompliance.compliancePct}%)
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Hoy ({DAY_LABELS[todayDayCode]}):{' '}
                    {todayRoutines.length > 0
                      ? todayRoutines.map((r) => r.title).join(' · ')
                      : 'Día de descanso activo'}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {todayRoutines.length > 0 && (
                    <button
                      type="button"
                      onClick={() => startWorkout(todayRoutines[0])}
                      className="min-h-[44px] px-4 rounded-xl bg-[var(--alba-accent)] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[var(--alba-accent-hover)]"
                    >
                      <Play className="w-3.5 h-3.5" />
                      Iniciar hoy
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setActiveDrawer('planner')}
                    className="min-h-[44px] px-3.5 rounded-xl border border-[var(--alba-hairline-strong)] text-xs font-semibold text-zinc-700 dark:text-zinc-200"
                  >
                    Reorganizar días
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
                {DAY_CODES.map((code) => {
                  const dayList = routinesByDay.get(code) || [];
                  const isToday = code === todayDayCode;
                  return (
                    <div
                      key={code}
                      className={`rounded-2xl p-3 border space-y-2 ${
                        isToday
                          ? 'border-[var(--alba-accent)] bg-[var(--alba-accent)]/[0.06]'
                          : 'border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)]'
                      }`}
                    >
                      <p className="text-xs font-bold text-[var(--alba-ink)] flex items-center justify-between">
                        <span>{DAY_LABELS[code]}</span>
                        {isToday && (
                          <span className="text-xs font-bold uppercase text-[var(--alba-accent)]">Hoy</span>
                        )}
                      </p>
                      {dayList.length === 0 ? (
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">Descanso</p>
                      ) : (
                        <div className="space-y-1.5">
                          {dayList.map((rt) => (
                            <button
                              key={rt.id}
                              type="button"
                              onClick={() => startWorkout(rt)}
                              className="w-full text-left rounded-xl bg-[var(--alba-surface)] border border-[var(--alba-hairline)] p-2 hover:border-[var(--alba-accent)]/50 transition-colors"
                            >
                              <p className="text-xs font-bold text-[var(--alba-ink)] truncate">
                                {rt.title}
                              </p>
                              <p className="text-xs text-zinc-500 font-mono-num">
                                {rt.exercises.length} ej · ~{rt.estimatedMinutes}m
                              </p>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </section>
      )}
      </TrainingExclusiveArea>
      )}

      {/* DRAWER FOCALIZADO BAJO DEMANDA */}
      {activeDrawer && (
        <div
          className="fixed inset-0 z-40 flex items-end md:items-center justify-center bg-black/70 md:backdrop-blur-sm p-0 md:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setActiveDrawer(null);
          }}
        >
          <div className="w-full max-w-5xl rounded-t-3xl md:rounded-3xl bg-[var(--alba-surface-subtle)] border border-[var(--alba-hairline)] shadow-2xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[var(--alba-hairline)] bg-[var(--alba-surface)] flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <div className="w-10 h-1 bg-zinc-300 dark:bg-zinc-700 rounded-full mx-auto mb-2 md:hidden" />
                <h2 className="font-display text-base sm:text-lg font-extrabold text-[var(--alba-ink)] truncate">
                  {activeDrawer === 'routines'
                    ? `Mis Rutinas · Catálogo (${deduplicatedRoutines.length})`
                    : activeDrawer === 'history'
                    ? 'Historial de entrenamientos'
                    : activeDrawer === 'stats'
                    ? 'Estadísticas y Disciplinas'
                    : activeDrawer === 'planner'
                    ? 'Planificador Semanal'
                    : activeDrawer === 'hydration_settings'
                    ? 'Hidratación, Volumen y Ajustes'
                    : 'Alba Intelligence · Centro Completo'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setActiveDrawer(null)}
                aria-label="Cerrar ventana"
                className="min-h-[44px] min-w-[44px] px-3 rounded-xl border border-[var(--alba-hairline-strong)] text-xs font-semibold text-zinc-700 dark:text-zinc-200 inline-flex items-center justify-center gap-1 hover:bg-black/[0.04] dark:hover:bg-white/[0.04]"
              >
                <X className="w-4 h-4" />
                <span className="hidden sm:inline">Cerrar</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
              {/* DRAWER 1: MIS RUTINAS (si se abre desde Alba Intelligence) */}
              {activeDrawer === 'routines' && (
                <MyRoutinesSection
                  profile={profile}
                  routines={routines}
                  deduplicatedRoutines={deduplicatedRoutines}
                  folders={folders}
                  customExercises={customExercises}
                  duplicatingId={duplicatingId}
                  exportingPdf={exportingPdf}
                  onStartRoutine={(r) => startWorkout(r)}
                  onOpenNewRoutine={openCreateModal}
                  onEditRoutine={openEditModal}
                  onOpenAiWizard={() => {
                    setActiveDrawer(null);
                    setAiRoutineWizardOpen(true);
                  }}
                  onOpenLibrary={() => setExplorerOpen(true)}
                  onOpenSettings={() => setActiveDrawer('hydration_settings')}
                  onOpenProgressAndRanks={(tab = 'progress', exName) => openExerciseProgress(tab, exName)}
                  onDuplicateRoutine={handleDuplicateRoutine}
                  onSaveRoutine={onSaveRoutine}
                  onDeleteRoutine={onDeleteRoutine}
                  onSaveFolder={handleSaveFolder}
                  onDeleteFolder={handleDeleteFolder}
                  onExportPdf={handleExportRoutinesPdf}
                  onShareToCommunity={onShareToCommunity}
                  onShareToChat={onShareToChat}
                />
              )}

              {/* DRAWER 2: HISTORIAL DE ENTRENAMIENTOS */}
              {activeDrawer === 'history' && (
                <WorkoutHistoryPanel
                  logs={logs}
                  liftLogs={liftLogs}
                  routines={routines}
                  quickTestSessions={quickTestSessions}
                  onRepeatRoutine={(routine) => startWorkout(routine)}
                  onGoToRoutines={() => setActiveDrawer('routines')}
                  searchInputRef={historySearchInputRef}
                />
              )}

              {/* DRAWER 3: ESTADÍSTICAS + DISCIPLINAS */}
              {activeDrawer === 'stats' && (
                <div className="space-y-5">
                  <section className="bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-lg)] p-4 sm:p-5 space-y-3.5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wide text-[var(--alba-accent)]">
                          Estadísticas · {contextStats.domainLabel}
                        </p>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">{contextStats.subtitle}</p>
                      </div>
                      <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--alba-surface-subtle)] overflow-x-auto no-scrollbar shrink-0">
                        {(
                          [
                            ['auto', 'Contexto activo'],
                            ['hypertrophy', 'Hipertrofia'],
                            ['calisthenics_basic', 'Cal. Básica'],
                            ['weighted_calisthenics', 'Cal. Lastrada'],
                            ['calisthenics_skills', 'Skills'],
                            ['gymnastics_skills', 'Gimnasia'],
                            ['strength_weighted', 'Fuerza'],
                            ['cardio_intervals', 'Cardio'],
                          ] as const
                        ).map(([domKey, domLabel]) => (
                          <button
                            key={domKey}
                            type="button"
                            onClick={() => setStatsDomainFilter(domKey)}
                            className={`min-h-[44px] px-2.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                              statsDomainFilter === domKey
                                ? 'bg-[var(--alba-surface)] text-[var(--alba-ink)] shadow-sm'
                                : 'text-zinc-600 dark:text-zinc-400 hover:text-[var(--alba-ink)] dark:hover:text-white'
                            }`}
                          >
                            {domLabel}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
                      {contextStats.cards.map((card) => (
                        <div
                          key={card.id}
                          className="rounded-2xl bg-[var(--alba-surface-subtle)] border border-[var(--alba-hairline)] p-3"
                        >
                          <p className="text-xs text-zinc-500 dark:text-zinc-400">{card.label}</p>
                          <p className="mt-0.5 font-mono-num text-base font-extrabold text-[var(--alba-ink)]">
                            {card.value}
                          </p>
                          <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400 truncate">
                            {card.detail}
                          </p>
                        </div>
                      ))}
                    </div>

                    {contextStats.skillMetrics && contextStats.skillMetrics.length > 0 && (
                      <div className="pt-2 border-t border-[var(--alba-hairline)] space-y-2">
                        <p className="text-xs font-bold uppercase tracking-wide text-zinc-600 dark:text-zinc-300">
                          Habilidades específicas (datos reales registrados)
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                          {contextStats.skillMetrics.map((sk) => (
                            <div
                              key={sk.skillId}
                              className="rounded-2xl border border-[var(--alba-hairline)] bg-[var(--alba-surface)] p-3 space-y-1"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-bold text-[var(--alba-ink)]">
                                  {sk.label}
                                </span>
                                <span className="font-mono-num text-xs font-extrabold text-[var(--alba-accent)]">
                                  {sk.bestHoldSeconds > 0
                                    ? `${sk.bestHoldSeconds}s`
                                    : sk.bestReps > 0
                                    ? `${sk.bestReps} reps`
                                    : 'Sin marca'}
                                </span>
                              </div>
                              <p className="text-xs text-zinc-600 dark:text-zinc-300 truncate">
                                {sk.bestProgression || 'Aún sin progresiones guardadas'}
                              </p>
                              <p className="text-xs font-mono-num text-zinc-500 dark:text-zinc-400">
                                {sk.totalSessions} ses. totales · {sk.weeklySessions} esta sem.
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <p className="text-xs text-zinc-500 dark:text-zinc-400">{contextStats.honestNotice}</p>
                  </section>

                  <section className="bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-lg)] p-4 sm:p-6 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-semibold text-[var(--alba-accent)] inline-flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5" />
                          Motor inteligente de modalidades
                        </p>
                        <h3 className="font-display text-base sm:text-lg font-bold text-[var(--alba-ink)]">
                          Disciplinas y progresión ({validLogs.length} sesiones válidas · racha {currentStreak}d)
                        </h3>
                      </div>

                      <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[var(--alba-surface-subtle)] shrink-0">
                        {(
                          [
                            ['specialized', 'Especializadas (7)'],
                            ['base', 'Base (5)'],
                          ] as const
                        ).map(([tabKey, tabLabel]) => (
                          <button
                            key={tabKey}
                            type="button"
                            onClick={() => setDisciplineTab(tabKey)}
                            className={`min-h-[44px] px-3 rounded-lg text-xs font-semibold transition-colors ${
                              disciplineTab === tabKey
                                ? 'bg-[var(--alba-surface)] text-[var(--alba-ink)] shadow-sm'
                                : 'text-zinc-600 dark:text-zinc-400 hover:text-[var(--alba-ink)] dark:hover:text-white'
                            }`}
                          >
                            {tabLabel}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {DISCIPLINE_SPECS.filter((d) => d.tier === disciplineTab).map((spec) => {
                        const unlock = disciplineUnlockMap.get(spec.id) || {
                          unlocked: true,
                          progressPct: 100,
                          progressText: '',
                          unlockedByMembership: false,
                        };
                        const isBusy = activatingDiscipline === spec.id;
                        return (
                          <div
                            key={spec.id}
                            className={`rounded-2xl p-4 border flex flex-col justify-between gap-3 ${
                              unlock.unlocked
                                ? 'border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)]'
                                : 'border-dashed border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)]/50'
                            }`}
                          >
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <h4 className="font-display text-sm font-bold text-[var(--alba-ink)]">
                                  {spec.label}
                                </h4>
                                {unlock.unlocked ? (
                                  <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1">
                                    <Unlock className="w-3 h-3" />
                                    Activa
                                  </span>
                                ) : (
                                  <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 inline-flex items-center gap-1">
                                    <Lock className="w-3 h-3" />
                                    Bloqueada
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                                {spec.shortDescription}
                              </p>
                            </div>

                            {unlock.unlocked ? (
                              <button
                                type="button"
                                disabled={Boolean(activatingDiscipline)}
                                onClick={() => void handleActivateDisciplineStarter(spec.id)}
                                className="min-h-[44px] w-full rounded-xl bg-[var(--alba-ink)] text-[var(--alba-canvas)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:opacity-90 disabled:opacity-50"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                {isBusy ? 'Creando rutina...' : `Activar rutina ${spec.label}`}
                              </button>
                            ) : (
                              <div className="space-y-1.5">
                                <div className="h-1.5 w-full rounded-full bg-black/[0.08] dark:bg-white/[0.08] overflow-hidden">
                                  <div
                                    className="h-full rounded-full bg-[var(--alba-accent)] transition-all"
                                    style={{ width: `${unlock.progressPct}%` }}
                                  />
                                </div>
                                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                                  Requisito: {spec.unlockRequirementLabel} ({unlock.progressText})
                                </p>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </section>
                </div>
              )}

              {/* DRAWER 4: PLANIFICADOR SEMANAL */}
              {activeDrawer === 'planner' && (
                uniquePrimaryRoutines.length > 0 ? (
                  <section className="bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-lg)] p-4 sm:p-6 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <p className="font-mono-num text-xs font-bold text-[var(--alba-accent)]">
                          Cumplimiento {weeklyCompliance.executedWeekdaysCount}/{weeklyCompliance.plannedDaysCount} ({weeklyCompliance.compliancePct}%)
                        </p>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                          Hoy ({DAY_LABELS[todayDayCode]}):{' '}
                          {todayRoutines.length > 0
                            ? todayRoutines.map((r) => r.title).join(' · ')
                            : 'Día de descanso activo'}
                          {restDaysList.length > 0 && (
                            <>
                              {' '}
                              · Descanso: {restDaysList.map((d) => DAY_LABELS[d] || d).join(', ')}
                            </>
                          )}
                        </p>
                      </div>
                      {todayRoutines.length > 0 && (
                        <button
                          type="button"
                          onClick={() => startWorkout(todayRoutines[0])}
                          className="min-h-[44px] px-4 rounded-xl bg-[var(--alba-accent)] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[var(--alba-accent-hover)] shrink-0"
                        >
                          <Play className="w-3.5 h-3.5" />
                          Iniciar rutina de hoy
                        </button>
                      )}
                    </div>

                    {scheduleConflicts.length > 0 && (
                      <div className="rounded-2xl border border-amber-500/35 bg-amber-500/[0.08] p-3 flex items-start gap-2 text-xs text-amber-800 dark:text-amber-200">
                        <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                        <div className="space-y-0.5">
                          <p className="font-bold">Solapamiento detectado en tu calendario:</p>
                          <p>
                            {scheduleConflicts
                              .map((c) => `${c.dayLabel} (${c.routines.map((r) => r.title).join(' + ')})`)
                              .join(' · ')}
                            . Usa el selector de cada día para mover una rutina sin editar todo.
                          </p>
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
                      {DAY_CODES.map((code) => {
                        const dayList = routinesByDay.get(code) || [];
                        const isToday = code === todayDayCode;
                        const hasConflict = dayList.length > 1;
                        return (
                          <div
                            key={code}
                            className={`rounded-2xl p-3 border flex flex-col justify-between min-h-[92px] ${
                              hasConflict
                                ? 'border-amber-500/50 bg-amber-500/[0.06]'
                                : isToday
                                ? 'border-[var(--alba-accent)] bg-[var(--alba-accent)]/[0.07]'
                                : 'border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span
                                className={`text-xs font-bold uppercase tracking-wider ${
                                  isToday ? 'text-[var(--alba-accent)]' : 'text-zinc-500 dark:text-zinc-400'
                                }`}
                              >
                                {DAY_LABELS[code]}
                              </span>
                              {isToday ? (
                                <span className="text-xs font-bold text-[var(--alba-accent)]">Hoy</span>
                              ) : hasConflict ? (
                                <span className="text-xs font-bold text-amber-600 dark:text-amber-400">
                                  2+
                                </span>
                              ) : null}
                            </div>

                            {dayList.length === 0 ? (
                              <span className="text-xs text-emerald-700/80 dark:text-emerald-400/80 font-medium mt-2">
                                Descanso
                              </span>
                            ) : (
                              <div className="mt-2 space-y-1.5">
                                {dayList.slice(0, 2).map((rt) => (
                                  <div key={rt.id} className="space-y-1">
                                    <button
                                      type="button"
                                      onClick={() => startWorkout(rt)}
                                      title={`Iniciar ${rt.title}`}
                                      className="w-full text-left text-xs font-semibold text-[var(--alba-ink)] dark:text-zinc-100 hover:text-[var(--alba-accent)] truncate block"
                                    >
                                      · {rt.title}
                                    </button>
                                    <select
                                      aria-label={`Mover ${rt.title} a otro día`}
                                      value={code}
                                      onChange={(e) => void handleMoveRoutineDay(rt, code, e.target.value)}
                                      className="w-full rounded-lg border border-[var(--alba-hairline)] bg-[var(--alba-surface)] px-1.5 py-0.5 text-xs text-zinc-600 dark:text-zinc-300"
                                    >
                                      {DAY_CODES.map((d) => (
                                        <option key={d} value={d}>
                                          {d === code ? `En ${DAY_LABELS[d]}` : `Mover a ${DAY_LABELS[d]}`}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                ))}
                                {dayList.length > 2 && (
                                  <span className="text-xs text-zinc-500">
                                    +{dayList.length - 2} más
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </section>
                ) : (
                  <section className="bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-lg)] p-8 text-center space-y-3">
                    <CalendarDays className="w-9 h-9 mx-auto text-zinc-400" />
                    <h3 className="font-display text-base font-bold text-[var(--alba-ink)]">
                      Tu planificador semanal está vacío
                    </h3>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-md mx-auto">
                      Crea una rutina o genera un programa con Alba Training para distribuir tus días de entrenamiento y descanso.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveDrawer(null);
                        setGeneratorOpen(true);
                      }}
                      className="min-h-[44px] px-4 rounded-xl bg-[var(--alba-accent)] text-white text-xs font-semibold hover:bg-[var(--alba-accent-hover)]"
                    >
                      Generar programa con Alba
                    </button>
                  </section>
                )
              )}

              {/* DRAWER 5: HIDRATACIÓN, VOLUMEN Y AJUSTES */}
              {activeDrawer === 'hydration_settings' && (
                <div className="space-y-4">
                  <HydrationGuideCard
                    logs={logs}
                    routines={uniquePrimaryRoutines}
                    latestWeightKg={latestWeightKg}
                    userId={profile.uid}
                  />

                  {(weeklyMuscleVolume.length > 0 || executedMuscleVolume.length > 0) && (
                    <section className="bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-lg)] p-4 sm:p-5 space-y-3">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                          <BarChart3 className="w-4 h-4 text-[var(--alba-accent)] shrink-0" />
                          <h3 className="font-display text-sm sm:text-base font-bold text-[var(--alba-ink)]">
                            Volumen semanal por grupo muscular
                          </h3>
                          <span className="font-mono-num text-xs font-bold text-[var(--alba-accent)]">
                            · {totalWeeklySets} s planificadas
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowVolumeBreakdown((prev) => !prev)}
                          className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 hover:text-[var(--alba-ink)] dark:hover:text-white"
                        >
                          {showVolumeBreakdown ? 'Ocultar' : 'Mostrar'}
                        </button>
                      </div>

                      {showVolumeBreakdown && (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                          <div className="space-y-2">
                            <p className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                              Planificado semanal (rutinas activas):
                            </p>
                            <div className="flex flex-wrap gap-2">
                              {weeklyMuscleVolume.slice(0, 8).map((item) => (
                                <div
                                  key={item.muscleGroup}
                                  className="px-3 py-1.5 rounded-xl bg-[var(--alba-surface-subtle)] border border-[var(--alba-hairline)] text-xs flex items-center gap-2"
                                >
                                  <span className="font-medium text-zinc-700 dark:text-zinc-300">
                                    {item.muscleGroup}
                                  </span>
                                  <span className="font-mono-num font-bold text-[var(--alba-ink)]">
                                    {item.weeklySets} s
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>

                          <div className="space-y-2">
                            <p className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                              Ejecutado esta semana (primario 1.0 + secundario 0.5):
                            </p>
                            {executedMuscleVolume.length === 0 ? (
                              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                                Registra series en tu bitácora o sesión activa esta semana para ver volumen real ejecutado.
                              </p>
                            ) : (
                              <div className="flex flex-wrap gap-2">
                                {executedMuscleVolume.slice(0, 8).map((item) => (
                                  <div
                                    key={item.muscleGroup}
                                    className="px-3 py-1.5 rounded-xl bg-emerald-500/[0.08] border border-emerald-500/25 text-xs flex items-center gap-2"
                                  >
                                    <span className="font-medium text-emerald-800 dark:text-emerald-200">
                                      {item.muscleGroup}
                                    </span>
                                    <span className="font-mono-num font-bold text-emerald-700 dark:text-emerald-300">
                                      {item.effectiveSets} s
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </section>
                  )}

                  <section className="bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-lg)] p-4 sm:p-5 space-y-3">
                    <h3 className="font-display text-sm sm:text-base font-bold text-[var(--alba-ink)] flex items-center gap-2">
                      <SlidersHorizontal className="w-4 h-4 text-[var(--alba-accent)]" />
                      Acciones y ajustes de entrenamiento
                    </h3>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={openCreateModal}
                        className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-[var(--alba-accent)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--alba-accent-hover)]"
                      >
                        <Plus className="w-4 h-4" />
                        Nueva rutina
                      </button>
                      <button
                        type="button"
                        onClick={() => setExplorerOpen(true)}
                        className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-[var(--alba-hairline-strong)] px-3.5 py-2 text-xs font-semibold text-zinc-800 dark:text-zinc-200"
                      >
                        <Compass className="w-4 h-4 text-[var(--alba-accent)]" />
                        Explorar movimientos
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveDrawer(null);
                          setGeneratorOpen(true);
                        }}
                        className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-[var(--alba-hairline-strong)] px-3.5 py-2 text-xs font-semibold text-zinc-800 dark:text-zinc-200"
                      >
                        <Sparkles className="w-4 h-4 text-[var(--alba-accent)]" />
                        Generador Alba Training
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveDrawer('hub')}
                        className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-[var(--alba-hairline-strong)] px-3.5 py-2 text-xs font-semibold text-zinc-800 dark:text-zinc-200"
                      >
                        <Sparkles className="w-4 h-4 text-[var(--alba-accent)]" />
                        Memoria y Programas IA
                      </button>
                    </div>
                  </section>
                </div>
              )}

              {/* DRAWER 6: ALBA INTELLIGENCE HUB COMPLETO */}
              {activeDrawer === 'hub' && (
                <Suspense fallback={null}>
                  <AlbaIntelligenceHub
                    profile={profile}
                    routines={uniquePrimaryRoutines}
                    trainingPrograms={trainingPrograms}
                    logs={logs}
                    liftLogs={liftLogs}
                    weights={weights}
                    nutritionLogs={nutritionLogs}
                    coachMemory={coachMemory}
                    coachThreads={coachThreads}
                    coachLibrary={coachLibrary}
                    onOpenWizard={() => {
                      setActiveDrawer(null);
                      setGeneratorOpen(true);
                    }}
                    onOpenAlbaForm={() => {
                      setActiveDrawer(null);
                      setFormCheckOpen(true);
                    }}
                    onGoToProgress={() => {
                      setActiveDrawer(null);
                      onGoToProgress?.();
                    }}
                    onOpenNutritionScanner={() => {
                      setActiveDrawer(null);
                      onOpenNutritionScanner?.();
                    }}
                    onGoToTraining={() => setActiveDrawer('routines')}
                    onStartActiveRoutine={(routineId) => {
                      const target =
                        uniquePrimaryRoutines.find((r) => r.id === routineId) ||
                        routines.find((r) => r.id === routineId) ||
                        uniquePrimaryRoutines[0];
                      if (target) startWorkout(target);
                    }}
                    onUpdateRoutine={async (updated) => {
                      await onSaveRoutine(updated, false);
                    }}
                    onSaveFreeFormAttendance={async (_dateKey, payload) => {
                      await onCompleteWorkoutAttendance(
                        {
                          id: payload.routineId || `free-workout-${Date.now()}`,
                          userId: profile.uid,
                          title: payload.routineName,
                          focus: 'fullbody',
                          discipline: 'fullbody',
                          scheduledDays: [],
                          estimatedMinutes: payload.durationMinutes,
                          exercises: [],
                          assignedByCoach: false,
                        },
                        payload.durationMinutes,
                        '',
                        payload.notes
                      );
                    }}
                    onSaveTrainingProgram={async (programRecord, routinesToSave) => {
                      if (onSaveTrainingProgram) {
                        await onSaveTrainingProgram(programRecord, routinesToSave);
                      } else {
                        for (const r of routinesToSave) {
                          await onSaveRoutine(r, true);
                        }
                      }
                      setLastSavedProgramNotice({
                        id: programRecord.id,
                        title: programRecord.title,
                        sessionsCount: routinesToSave.length,
                      });
                    }}
                    onApplyAdaptation={async (programId, updates, updatedRoutines) => {
                      if (onApplyProgramAdaptation) {
                        await onApplyProgramAdaptation(programId, updates, updatedRoutines);
                      } else {
                        for (const rt of updatedRoutines) {
                          await onSaveRoutine(rt, false);
                        }
                      }
                    }}
                    onDeleteProgram={async (programId) => {
                      if (onDeleteTrainingProgram) {
                        await onDeleteTrainingProgram(programId);
                      }
                    }}
                    onSaveCoachMemory={async (updates) => {
                      if (onSaveCoachMemory) {
                        await onSaveCoachMemory(updates);
                      }
                    }}
                    onClearCoachMemory={async () => {
                      if (onClearCoachMemory) {
                        await onClearCoachMemory();
                      }
                    }}
                    onSaveCoachThread={onSaveCoachThread}
                    onRenameCoachThread={onRenameCoachThread}
                    onDeleteCoachThread={onDeleteCoachThread}
                    onSaveLibraryItem={onSaveLibraryItem}
                    onTogglePinLibraryItem={onTogglePinLibraryItem}
                    onDeleteLibraryItem={onDeleteLibraryItem}
                  />
                </Suspense>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Complete Routine Builder / Editor Modal */}
      {(isNewModal || editingRoutine) && (
        <Suspense fallback={null}>
          <RoutineEditorModal
            uid={profile.uid}
            initialRoutine={editingRoutine || draftNewRoutine}
            isNew={isNewModal}
            defaultLevel={profile.level}
            folders={folders}
            customExercises={customExercises}
            onSaveCustomExercise={handleSaveCustomExercise}
            onDeleteCustomExercise={handleDeleteCustomExercise}
            onSave={onSaveRoutine}
            onDelete={onDeleteRoutine}
            onClose={closeEditor}
          />
        </Suspense>
      )}

      {/* Step-by-Step AI Routine Wizard Modal */}
      {aiRoutineWizardOpen && (
        <Suspense fallback={null}>
          <AiRoutineWizardModal
            profile={profile}
            isOwner={Boolean(isAdmin)}
            latestWeightKg={latestWeightKg}
            logs={logs}
            routines={routines}
            trainingPrograms={trainingPrograms}
            liftLogs={liftLogs}
            weights={weights}
            nutritionLogs={nutritionLogs}
            coachMemory={coachMemory}
            folders={folders}
            customExercises={customExercises}
            onSaveCustomExercise={handleSaveCustomExercise}
            onSaveRoutine={onSaveRoutine}
            onSaveTrainingProgram={async (programRecord, routinesToSave) => {
              if (onSaveTrainingProgram) {
                await onSaveTrainingProgram(programRecord, routinesToSave);
              } else {
                for (const r of routinesToSave) {
                  await onSaveRoutine(r, true);
                }
              }
              setLastSavedProgramNotice({
                id: programRecord.id,
                title: programRecord.title,
                sessionsCount: routinesToSave.length,
              });
              setActionNotice(
                `Programa "${programRecord.title}" guardado con ${routinesToSave.length} sesiones diferenciadas.`
              );
            }}
            onClose={() => setAiRoutineWizardOpen(false)}
          />
        </Suspense>
      )}

      {/* Full-Screen Active Guided Workout Cockpit */}
      {activeRoutine && !workoutMinimized && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Sesión activa: ${activeRoutine.title}`}
          data-testid="active-workout-fullscreen"
          className="fixed inset-0 z-50 w-full h-[100dvh] bg-[var(--alba-canvas)] text-[var(--alba-ink)] flex flex-col overflow-hidden"
        >
          <div className="w-full h-full max-w-5xl mx-auto px-3 sm:px-6 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] flex flex-col min-h-0 overflow-hidden gap-3">
            {/* Minimalist Top Bar: Minimize + Timer/Pause + Terminar */}
            <header className="shrink-0 flex items-center justify-between gap-2 pb-2.5 border-b border-[var(--alba-hairline)]">
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setWorkoutMinimized(true)}
                  aria-label="Minimizar sesión y seguir navegando"
                  title="Minimizar sesión"
                  className="min-h-[44px] min-w-[44px] rounded-[var(--alba-radius-sm)] flex items-center justify-center text-[var(--alba-ink-muted)] hover:text-[var(--alba-ink)] hover:bg-[var(--alba-surface-subtle)] transition-colors"
                >
                  <ChevronDown className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  data-testid="workout-cancel-btn"
                  onClick={handleRequestCancelWorkout}
                  aria-label="Cancelar sesión"
                  title="Cancelar o descartar sesión"
                  className="min-h-[44px] min-w-[44px] rounded-[var(--alba-radius-sm)] flex items-center justify-center text-[var(--alba-ink-muted)] hover:text-red-600 hover:bg-red-500/10 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="min-w-0 flex-1 flex flex-col items-center text-center">
                <div className="flex items-center justify-center gap-2">
                  <span
                    data-testid="workout-elapsed-timer"
                    className={`font-mono-num text-base sm:text-lg font-extrabold leading-none ${
                      isWorkoutPaused
                        ? 'text-amber-600 dark:text-amber-300'
                        : ALBA_CLASSES.textPrimary
                    }`}
                  >
                    {formatTimer(workoutSeconds)}
                  </span>
                  <button
                    type="button"
                    data-testid="workout-pause-resume-btn"
                    onClick={isWorkoutPaused ? handleResumeActiveWorkout : handlePauseActiveWorkout}
                    aria-label={isWorkoutPaused ? 'Reanudar sesión' : 'Pausar sesión'}
                    className={`min-h-[44px] px-2.5 rounded-[var(--alba-radius-sm)] text-xs font-bold inline-flex items-center gap-1 border transition-colors ${
                      isWorkoutPaused
                        ? 'bg-[var(--alba-accent)] border-[var(--alba-accent)] text-white'
                        : 'border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] text-[var(--alba-ink-muted)] hover:text-[var(--alba-ink)]'
                    }`}
                  >
                    {isWorkoutPaused ? (
                      <>
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Reanudar</span>
                      </>
                    ) : (
                      <>
                        <Pause className="w-3.5 h-3.5 text-amber-600 dark:text-amber-300" />
                        <span>Pausar</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="flex items-center justify-center gap-1.5 mt-0.5 text-xs">
                  <span className={`font-mono-num font-semibold ${ALBA_CLASSES.textMuted}`}>
                    {activeWorkoutProgress.done}/{activeWorkoutProgress.total} series
                  </span>
                  {isWorkoutPaused ? (
                    <span
                      data-testid="workout-paused-badge"
                      className="text-amber-600 dark:text-amber-300 font-bold"
                    >
                      · En pausa
                    </span>
                  ) : (
                    <span className={`${ALBA_CLASSES.textMuted} truncate`}>
                      · Guardado automático activo
                    </span>
                  )}
                </div>
              </div>

              <button
                type="button"
                disabled={finishingWorkout}
                onClick={() => void finishWorkout(false)}
                className="min-h-[44px] px-3 sm:px-4 rounded-[var(--alba-radius-sm)] text-sm font-extrabold text-[var(--alba-accent)] hover:bg-[var(--alba-accent)]/10 transition-colors shrink-0 disabled:opacity-50"
              >
                {finishingWorkout ? 'Guardando...' : 'Terminar'}
              </button>
            </header>

            {isWorkoutPaused && (
              <Card
                as="div"
                tone="warning"
                padding="sm"
                role="status"
                aria-live="polite"
                className="shrink-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs sm:text-sm"
              >
                <span className="leading-relaxed">
                  Sesión en pausa. El cronómetro general, descansos, intervalos e isométricos están congelados sin sumar tiempo.
                </span>
                <Button
                  variant="primary"
                  size="md"
                  onClick={handleResumeActiveWorkout}
                  className="w-full sm:w-auto shrink-0"
                >
                  Reanudar ahora
                </Button>
              </Card>
            )}

            {confirmDiscardWorkout && (
              <Card
                as="div"
                tone="danger"
                padding="sm"
                role="alertdialog"
                aria-label="Confirmar cancelación de sesión"
                className="shrink-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs sm:text-sm"
              >
                <div className="space-y-1">
                  <p className="font-bold">¿Descartar esta sesión en progreso?</p>
                  <p className="leading-relaxed">
                    Tienes {activeWorkoutProgress.done} serie(s) y {formatTimer(workoutSeconds)} registrados. Si descartas, no se guardarán en tu historial.
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                  <Button
                    variant="danger"
                    size="md"
                    onClick={handleDiscardActiveWorkout}
                    leftIcon={<Trash2 className="w-4 h-4" />}
                  >
                    Sí, descartar sesión
                  </Button>
                  <Button
                    variant="secondary"
                    size="md"
                    onClick={() => setConfirmDiscardWorkout(false)}
                  >
                    Seguir entrenando
                  </Button>
                </div>
              </Card>
            )}

            {activeTimedExerciseRing && (
              <div className="shrink-0">
                <TimedCountdownProgressRing
                  title={activeTimedExerciseRing.title}
                  subtitle={`Ejercicio por tiempo · ${activeTimedExerciseRing.durationSeconds}s con preparación de 5s`}
                  durationSeconds={activeTimedExerciseRing.durationSeconds}
                  compact
                  onComplete={() => {
                    usedActiveTimerRef.current = true;
                  }}
                  onClose={() => setActiveTimedExerciseRing(null)}
                />
              </div>
            )}

            {intervalConfigRef.current && (
              <Card as="div" padding="sm" className="shrink-0 border-[var(--alba-accent)]/35 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[var(--alba-accent)] uppercase tracking-wide">
                      {activeRoutineDisciplineSpec?.label || 'Intervalos'} · Ronda {intervalState.round}/
                      {intervalConfigRef.current.rounds} ·{' '}
                      {intervalState.phase === 'work' ? 'TRABAJO' : 'DESCANSO'}
                    </p>
                    <p className={`font-mono-num text-2xl font-extrabold leading-tight ${ALBA_CLASSES.textPrimary}`}>
                      {intervalState.secondsLeft}s
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      variant="primary"
                      size="md"
                      disabled={isWorkoutPaused}
                      onClick={() => {
                        const cur =
                          workoutTimerRef.current ||
                          createInitialWorkoutTimer({
                            routineId: activeRoutine.id,
                            baseEffectiveSeconds: workoutSeconds,
                            intervalConfig: intervalConfigRef.current,
                          });
                        const nextRunning = !intervalState.running;
                        const secs =
                          intervalState.secondsLeft > 0
                            ? intervalState.secondsLeft
                            : intervalConfigRef.current?.workSeconds || 0;
                        if (nextRunning) {
                          usedActiveTimerRef.current = true;
                          playLightweightBeep(760, 120);
                        }
                        const now = Date.now();
                        commitWorkoutTimer({
                          ...cur,
                          intervalTimer: {
                            running: nextRunning,
                            wasRunningBeforePause: false,
                            phase: intervalState.phase,
                            round: intervalState.round,
                            remainingSeconds: secs,
                            phaseEndAtMs: nextRunning ? now + secs * 1000 : null,
                          },
                        });
                      }}
                      leftIcon={
                        intervalState.running ? (
                          <Pause className="w-4 h-4" />
                        ) : (
                          <Play className="w-4 h-4" />
                        )
                      }
                    >
                      {intervalState.running ? 'Pausar' : 'Iniciar'}
                    </Button>
                    <Button
                      variant="secondary"
                      size="icon"
                      onClick={() => {
                        const cur = workoutTimerRef.current;
                        const workSecs = intervalConfigRef.current?.workSeconds || 0;
                        if (cur) {
                          commitWorkoutTimer({
                            ...cur,
                            intervalTimer: {
                              running: false,
                              wasRunningBeforePause: false,
                              phase: 'work',
                              round: 1,
                              remainingSeconds: workSecs,
                              phaseEndAtMs: null,
                            },
                          });
                        } else {
                          setIntervalState({
                            running: false,
                            phase: 'work',
                            round: 1,
                            secondsLeft: workSecs,
                          });
                        }
                      }}
                      aria-label="Reiniciar intervalos"
                    >
                      <RotateCcw className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              </Card>
            )}

            {restSecondsLeft > 0 && (
              <div className="shrink-0 rounded-[var(--alba-radius-lg)] bg-[var(--alba-accent-soft)] dark:bg-[var(--alba-accent-soft)] border border-[var(--alba-accent)]/25 px-4 py-3.5 space-y-2.5 shadow-[var(--alba-shadow-card)]">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-xs font-bold text-[var(--alba-ink)] inline-flex items-center gap-1.5">
                      <Timer className="w-4 h-4 text-[var(--alba-accent)] shrink-0" />
                      <span className="truncate">
                        {restLabel} {isWorkoutPaused ? '· En pausa' : ''}
                      </span>
                    </p>
                    <p className="font-display font-mono-num text-3xl font-extrabold text-[var(--alba-ink)] leading-none tracking-tight">
                      {`${String(Math.floor(restSecondsLeft / 60)).padStart(2, '0')}:${String(
                        restSecondsLeft % 60
                      ).padStart(2, '0')}`}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        const cur = workoutTimerRef.current;
                        if (!cur) return;
                        commitWorkoutTimer(adjustRestOnTimer(cur, -15, Date.now()));
                      }}
                      className="min-h-[44px] px-3 rounded-full bg-black/[0.06] dark:bg-white/[0.10] text-[var(--alba-ink)] text-xs font-mono-num font-bold hover:bg-black/[0.12] dark:hover:bg-white/[0.18] transition-colors"
                    >
                      -15s
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const cur = workoutTimerRef.current;
                        if (!cur) return;
                        const updated = adjustRestOnTimer(cur, 15, Date.now());
                        commitWorkoutTimer(updated);
                        setRestDurationTotal((prev) => Math.max(prev, updated.restRemainingSeconds));
                      }}
                      className="min-h-[44px] px-3 rounded-full bg-black/[0.06] dark:bg-white/[0.10] text-[var(--alba-ink)] text-xs font-mono-num font-bold hover:bg-black/[0.12] dark:hover:bg-white/[0.18] transition-colors"
                    >
                      +15s
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const cur = workoutTimerRef.current;
                        if (!cur) {
                          setRestSecondsLeft(0);
                          return;
                        }
                        commitWorkoutTimer(startRestOnTimer(cur, 0, Date.now()));
                      }}
                      className="min-h-[44px] px-4 rounded-full bg-[var(--alba-accent)] text-white text-xs font-bold hover:bg-[var(--alba-accent-hover)] transition-colors shadow-[0_6px_16px_-6px_rgba(240,78,35,0.65)]"
                    >
                      Omitir
                    </button>
                  </div>
                </div>
                <div className="h-2 w-full rounded-full bg-[var(--alba-accent)]/15 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[var(--alba-accent)] transition-all duration-300"
                    style={{
                      width: `${
                        restDurationTotal > 0
                          ? Math.round((restSecondsLeft / restDurationTotal) * 100)
                          : 100
                      }%`,
                    }}
                  />
                </div>
              </div>
            )}

            {/* Main Scrollable Workout Workspace (Single-column mobile, 2-column desktop) */}
            <div className="flex-1 min-h-0 overflow-y-auto pr-0.5 space-y-4">
              {showContextStatsCockpit && (
                <Card as="div" padding="sm" className="space-y-2.5">
                  <p className="text-xs font-bold text-[var(--alba-accent)]">
                    {contextStats.domainLabel} · {contextStats.subtitle}
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {contextStats.cards.map((card) => (
                      <div
                        key={card.id}
                        className="rounded-[var(--alba-radius-sm)] bg-[var(--alba-surface-subtle)] p-3 min-w-0"
                      >
                        <p className={`text-xs ${ALBA_CLASSES.textMuted} truncate`}>{card.label}</p>
                        <p className={`font-mono-num text-sm font-extrabold mt-0.5 ${ALBA_CLASSES.textPrimary}`}>
                          {card.value}
                        </p>
                      </div>
                    ))}
                  </div>
                </Card>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                {/* Left Column (lg:col-span-5): Hero Visual + Circular Exercise Selector Strip + Navigation */}
                <div className="lg:col-span-5 space-y-3">
                  {activeRoutine.exercises[activeExerciseIndex] && (
                    <ExerciseHeroVisual
                      exerciseId={activeRoutine.exercises[activeExerciseIndex].id}
                      exerciseName={activeRoutine.exercises[activeExerciseIndex].name}
                      muscleGroup={activeRoutine.exercises[activeExerciseIndex].muscleGroup}
                      customExercises={customExercises}
                      onOpenTechnique={() =>
                        setGuideExercise(activeRoutine.exercises[activeExerciseIndex])
                      }
                      techniqueButtonLabel="Ver técnica"
                    />
                  )}

                  {/* Horizontal Circular Exercise Selector Strip */}
                  <div
                    data-testid="exercise-selector-strip"
                    className="flex items-center gap-2.5 overflow-x-auto no-scrollbar py-1.5 px-0.5"
                  >
                    {activeRoutine.exercises.map((item, exIdx) => {
                      const itemRows = executedSetRows[item.id] || [];
                      const itemDoneCount = itemRows.filter(
                        (r, rIdx) => Boolean(completedSets[`${item.id}:${rIdx}`] || r.completed)
                      ).length;
                      const allDone = itemRows.length > 0 && itemDoneCount >= itemRows.length;
                      const isCurrent = !showAllActiveExercises && exIdx === activeExerciseIndex;
                      const exHighlights = computeRoutineMuscleHighlights([item], customExercises);

                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setShowAllActiveExercises(false);
                            setActiveExerciseIndex(exIdx);
                          }}
                          aria-label={`Seleccionar ejercicio ${exIdx + 1}: ${item.name}`}
                          aria-current={isCurrent ? 'true' : undefined}
                          title={item.name}
                          className={`relative w-14 h-14 rounded-full shrink-0 flex items-center justify-center border transition-all ${
                            isCurrent
                              ? 'border-[var(--alba-accent)] ring-2 ring-[var(--alba-accent)]/80 bg-[var(--alba-surface)] scale-[1.03]'
                              : allDone
                              ? 'border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] opacity-85'
                              : 'border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] hover:border-[var(--alba-accent)]/50'
                          }`}
                        >
                          <MuscleMapSvg
                            viewMode="auto"
                            size="xs"
                            primaryMuscles={exHighlights.primary}
                            secondaryMuscles={exHighlights.secondary}
                          />

                          {isCurrent ? (
                            <span
                              aria-hidden="true"
                              className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-[var(--alba-accent)] text-white flex items-center justify-center ring-2 ring-[var(--alba-canvas)]"
                            >
                              <Clock className="w-3 h-3" />
                            </span>
                          ) : allDone ? (
                            <span
                              aria-hidden="true"
                              className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center ring-2 ring-[var(--alba-canvas)]"
                            >
                              <Check className="w-3 h-3 stroke-[3]" />
                            </span>
                          ) : null}
                        </button>
                      );
                    })}

                    <button
                      type="button"
                      onClick={() => {
                        setExplorerInsertTarget({ mode: 'append_active' });
                        setExplorerOpen(true);
                      }}
                      aria-label="Añadir ejercicio a la sesión"
                      title="Añadir ejercicio a esta sesión"
                      className="w-14 h-14 rounded-full shrink-0 border-2 border-dashed border-[var(--alba-hairline-strong)] hover:border-[var(--alba-accent)] text-[var(--alba-ink-muted)] hover:text-[var(--alba-accent)] flex items-center justify-center transition-colors"
                    >
                      <Plus className="w-5 h-5" />
                    </button>
                  </div>

                  {/* Compact Exercise Stepper + Quick Utility Controls */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {activeRoutine.exercises.length > 1 ? (
                      <div className="flex items-center gap-1.5">
                        <Button
                          variant="secondary"
                          size="icon"
                          disabled={activeExerciseIndex === 0}
                          onClick={() => {
                            setShowAllActiveExercises(false);
                            setActiveExerciseIndex((i) => Math.max(0, i - 1));
                          }}
                          aria-label="Ejercicio anterior"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </Button>
                        <span className={`text-xs font-mono-num font-bold px-1.5 ${ALBA_CLASSES.textPrimary}`}>
                          Ejercicio {activeExerciseIndex + 1} / {activeRoutine.exercises.length}
                        </span>
                        <Button
                          variant="secondary"
                          size="icon"
                          disabled={activeExerciseIndex >= activeRoutine.exercises.length - 1}
                          onClick={() => {
                            setShowAllActiveExercises(false);
                            setActiveExerciseIndex((i) =>
                              Math.min(activeRoutine.exercises.length - 1, i + 1)
                            );
                          }}
                          aria-label="Siguiente ejercicio"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </Button>
                      </div>
                    ) : (
                      <span className={`text-xs font-semibold ${ALBA_CLASSES.textMuted} truncate`}>
                        {activeRoutine.title}
                      </span>
                    )}

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setWakeLockEnabled((v) => !v)}
                        aria-pressed={wakeLockEnabled}
                        aria-label="Mantener pantalla encendida durante la sesión"
                        title="Mantener pantalla encendida"
                        className={`min-h-[44px] min-w-[44px] rounded-[var(--alba-radius-sm)] border flex items-center justify-center transition-colors ${
                          wakeLockEnabled
                            ? 'border-[var(--alba-accent)] bg-[var(--alba-accent)]/10 text-[var(--alba-accent)]'
                            : 'border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] text-[var(--alba-ink-muted)]'
                        }`}
                      >
                        <Sun className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowContextStatsCockpit((v) => !v)}
                        aria-label="Ver estadísticas de la sesión"
                        aria-expanded={showContextStatsCockpit}
                        title="Estadísticas de la sesión"
                        className={`min-h-[44px] min-w-[44px] rounded-[var(--alba-radius-sm)] border flex items-center justify-center transition-colors ${
                          showContextStatsCockpit
                            ? 'border-[var(--alba-accent)] bg-[var(--alba-accent)]/10 text-[var(--alba-accent)]'
                            : 'border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] text-[var(--alba-ink-muted)]'
                        }`}
                      >
                        <BarChart3 className="w-4 h-4" />
                      </button>
                      {activeRoutine.exercises.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setShowAllActiveExercises((v) => !v)}
                          className="min-h-[44px] px-3 rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] text-xs font-semibold text-[var(--alba-ink-muted)] hover:text-[var(--alba-ink)]"
                        >
                          {showAllActiveExercises ? 'Enfocado' : 'Ver todos'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Right Column (lg:col-span-7): Active Exercise Header + 5-Column Tabular Set Logger */}
                <div className="lg:col-span-7 space-y-4">
                  {(showAllActiveExercises
                    ? activeRoutine.exercises.map((ex, idx) => ({ ex, idx }))
                    : activeRoutine.exercises[activeExerciseIndex]
                    ? [{ ex: activeRoutine.exercises[activeExerciseIndex], idx: activeExerciseIndex }]
                    : []
                  ).map(({ ex, idx }) => {
                    const liftStat = liftStatsMap.get(normalizeExerciseKey(ex.name));
                    const prevPerf = getPreviousExercisePerformance(ex.name, liftLogs);
                    const isHoldingThis = activeHoldTimer?.exId === ex.id;
                    const effectiveLoadType =
                      ex.loadType ||
                      inferExerciseLoadType(
                        ex.name,
                        ex.weightKg,
                        ex.holdSeconds,
                        ex.distanceMeters
                      );
                    const setRows = executedSetRows[ex.id] || [];
                    const menuOpen = activeExerciseMenuId === ex.id;
                    const editingNote = editingNoteExerciseId === ex.id;
                    const progressionAdvice = computeDomainProgressionAdvice({
                      exerciseName: ex.name,
                      muscleGroup: ex.muscleGroup,
                      repRange: ex.repRange || ex.reps,
                      loadType: effectiveLoadType,
                      holdSeconds: ex.holdSeconds,
                      liftLogs,
                      reportedDiscomfort: activeSessionCheckIn === 'discomfort',
                      fatigueStatus:
                        activeSessionCheckIn === 'fatigued' ? 'fatigued' : 'normal',
                    });

                    const loadColLabel =
                      effectiveLoadType === 'weighted_bodyweight'
                        ? `+${preferredWeightUnit.toUpperCase()}`
                        : effectiveLoadType === 'assisted_bodyweight'
                        ? `-${preferredWeightUnit.toUpperCase()}`
                        : effectiveLoadType === 'bodyweight'
                        ? 'CARGA'
                        : preferredWeightUnit.toUpperCase();
                    const repsColLabel = effectiveLoadType === 'isometric' ? 'SEG' : 'REPES';

                    return (
                      <Card key={ex.id} as="article" padding="md" className="space-y-4">
                        {/* Exercise Header: Title + Rest Timer + ⋮ Menu */}
                        <div className="flex items-start justify-between gap-2.5">
                          <div className="min-w-0 flex-1 space-y-1">
                            <h4 className={`font-display text-xl sm:text-2xl font-extrabold break-words leading-tight ${ALBA_CLASSES.textPrimary}`}>
                              {ex.name}
                            </h4>
                            {ex.targetCapability && (
                              <p className="text-xs font-semibold text-[var(--alba-accent)] break-words">
                                Sirve para: {ex.targetCapability}
                              </p>
                            )}
                            <p className={`text-xs font-mono-num ${ALBA_CLASSES.textMuted} flex flex-wrap items-center gap-x-2 gap-y-0.5`}>
                              <span>
                                {setRows.length} series · {ex.reps}
                                {ex.holdSeconds ? ` · ${ex.holdSeconds}s` : ''}
                              </span>
                              {ex.tempoOrNotes && <span>· {ex.tempoOrNotes}</span>}
                              {liftStat && (
                                <span className="text-[var(--alba-accent)] font-bold">
                                  · PR {liftStat.formattedPrMetric}
                                </span>
                              )}
                            </p>
                          </div>

                          <div className="flex items-center gap-1 shrink-0 relative">
                            {ex.holdSeconds && ex.holdSeconds > 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  usedActiveTimerRef.current = true;
                                  setActiveTimedExerciseRing((prev) =>
                                    prev && prev.exId === ex.id
                                      ? null
                                      : {
                                          exId: ex.id,
                                          title: ex.name,
                                          durationSeconds: Math.max(5, ex.holdSeconds!),
                                        }
                                  );
                                }}
                                aria-label="Temporizador isométrico"
                                className={`min-h-[44px] px-2.5 rounded-[var(--alba-radius-sm)] border text-xs font-mono-num font-bold inline-flex items-center gap-1 ${
                                  isHoldingThis || activeTimedExerciseRing?.exId === ex.id
                                    ? 'bg-[var(--alba-accent)] border-[var(--alba-accent)] text-white'
                                    : 'border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] text-[var(--alba-ink)]'
                                }`}
                              >
                                <Clock className="w-3.5 h-3.5" />
                                {isHoldingThis ? `${activeHoldTimer!.secondsLeft}s` : `${ex.holdSeconds}s`}
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => {
                                const restTarget = Math.max(15, ex.restSeconds || 90);
                                const cur =
                                  workoutTimerRef.current ||
                                  createInitialWorkoutTimer({
                                    routineId: activeRoutine.id,
                                    baseEffectiveSeconds: workoutSeconds,
                                    intervalConfig: intervalConfigRef.current,
                                  });
                                setRestLabel(`Descanso · ${ex.name}`);
                                setRestDurationTotal(restTarget);
                                commitWorkoutTimer(startRestOnTimer(cur, restTarget, Date.now()));
                              }}
                              aria-label={`Iniciar descanso de ${ex.restSeconds || 90} segundos`}
                              title={`Descanso ${ex.restSeconds || 90}s`}
                              className={`min-h-[44px] min-w-[44px] rounded-[var(--alba-radius-sm)] flex items-center justify-center transition-colors ${
                                restSecondsLeft > 0
                                  ? 'bg-[var(--alba-accent)]/12 text-[var(--alba-accent)]'
                                  : 'text-[var(--alba-ink-muted)] hover:text-[var(--alba-accent)] hover:bg-[var(--alba-surface-subtle)]'
                              }`}
                            >
                              <Timer className="w-5 h-5" />
                            </button>

                            <button
                              type="button"
                              onClick={() => setActiveExerciseMenuId(menuOpen ? null : ex.id)}
                              aria-label={`Opciones de ${ex.name}`}
                              aria-expanded={menuOpen}
                              className="min-h-[44px] min-w-[44px] rounded-[var(--alba-radius-sm)] flex items-center justify-center text-[var(--alba-ink-muted)] hover:text-[var(--alba-ink)] hover:bg-[var(--alba-surface-subtle)] transition-colors"
                            >
                              <MoreVertical className="w-5 h-5" />
                            </button>

                            {menuOpen && (
                              <div className="absolute right-0 top-12 z-30 w-60 rounded-[var(--alba-radius-md)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] shadow-2xl p-1.5 space-y-0.5 text-xs">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setActiveExerciseMenuId(null);
                                    openExerciseProgress('progress', ex.name);
                                  }}
                                  className={`w-full min-h-[48px] text-left px-3.5 rounded-[var(--alba-radius-sm)] font-semibold ${ALBA_CLASSES.textPrimary} hover:bg-[var(--alba-surface-subtle)] flex items-center gap-2.5`}
                                >
                                  <BarChart3 className="w-4 h-4 text-[var(--alba-accent)] shrink-0" />
                                  Ver progreso del ejercicio
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setActiveExerciseMenuId(null);
                                    setGuideExercise(ex);
                                  }}
                                  className={`w-full min-h-[48px] text-left px-3.5 rounded-[var(--alba-radius-sm)] font-semibold ${ALBA_CLASSES.textPrimary} hover:bg-[var(--alba-surface-subtle)] flex items-center gap-2.5`}
                                >
                                  <BookOpen className="w-4 h-4 text-[var(--alba-accent)] shrink-0" />
                                  Ver técnica y guía 3D
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setActiveExerciseMenuId(null);
                                    setQuickNoteDraft(ex.tempoOrNotes || '');
                                    setEditingNoteExerciseId(ex.id);
                                  }}
                                  className={`w-full min-h-[48px] text-left px-3.5 rounded-[var(--alba-radius-sm)] font-semibold ${ALBA_CLASSES.textPrimary} hover:bg-[var(--alba-surface-subtle)] flex items-center gap-2.5`}
                                >
                                  <Info className="w-4 h-4 text-[var(--alba-ink-muted)] shrink-0" />
                                  Nota rápida
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setActiveExerciseMenuId(null);
                                    setExplorerInsertTarget({ mode: 'replace_active', exerciseId: ex.id });
                                    setExplorerOpen(true);
                                  }}
                                  className={`w-full min-h-[48px] text-left px-3.5 rounded-[var(--alba-radius-sm)] font-semibold ${ALBA_CLASSES.textPrimary} hover:bg-[var(--alba-surface-subtle)] flex items-center gap-2.5`}
                                >
                                  <RotateCcw className="w-4 h-4 text-[var(--alba-ink-muted)] shrink-0" />
                                  Reemplazar ejercicio
                                </button>
                                {activeRoutine.exercises.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setActiveExerciseMenuId(null);
                                      setActiveExerciseIndex((curr) =>
                                        curr < activeRoutine.exercises.length - 1 ? curr + 1 : 0
                                      );
                                    }}
                                    className={`w-full min-h-[48px] text-left px-3.5 rounded-[var(--alba-radius-sm)] font-semibold ${ALBA_CLASSES.textMuted} hover:bg-[var(--alba-surface-subtle)]`}
                                  >
                                    Saltar ejercicio
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        </div>

                        {editingNote && (
                          <div className="flex flex-wrap items-center gap-2 rounded-[var(--alba-radius-md)] bg-[var(--alba-surface-subtle)] p-3">
                            <input
                              type="text"
                              value={quickNoteDraft}
                              onChange={(e) => setQuickNoteDraft(e.target.value)}
                              placeholder="Nota técnica o ajuste para hoy..."
                              className="flex-1 min-w-[180px] min-h-[48px] rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-3.5 text-sm text-[var(--alba-ink)]"
                            />
                            <Button
                              variant="primary"
                              size="md"
                              onClick={() => {
                                const updatedRoutine: WorkoutRoutine = {
                                  ...activeRoutine,
                                  exercises: activeRoutine.exercises.map((item) =>
                                    item.id === ex.id
                                      ? { ...item, tempoOrNotes: quickNoteDraft.trim() }
                                      : item
                                  ),
                                };
                                setQuickNoteError('');
                                setActiveRoutine(updatedRoutine);
                                setEditingNoteExerciseId(null);
                                void onSaveRoutine(updatedRoutine, false).catch((err) => {
                                  setQuickNoteError(
                                    err instanceof Error && err.message
                                      ? `No se pudo guardar la nota en la nube: ${err.message}`
                                      : 'No se pudo guardar la nota en la nube. Se mantiene en esta sesión; verifica tu conexión.'
                                  );
                                });
                              }}
                            >
                              Guardar
                            </Button>
                            <Button
                              variant="secondary"
                              size="md"
                              onClick={() => setEditingNoteExerciseId(null)}
                            >
                              Cerrar
                            </Button>
                          </div>
                        )}
                        {quickNoteError && (
                          <div
                            role="alert"
                            className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-800 dark:text-amber-300 flex items-center justify-between gap-2"
                          >
                            <span>{quickNoteError}</span>
                            <button
                              type="button"
                              onClick={() => setQuickNoteError('')}
                              className="shrink-0 underline font-bold"
                            >
                              Entendido
                            </button>
                          </div>
                        )}

                        {/* 5-Column Tabular Set Logger (SERIE | PREVIA | KG | REPES | ✓) */}
                        <div className="space-y-1.5" data-testid="active-set-table">
                          <div
                            className={`grid grid-cols-[32px_minmax(0,1fr)_70px_58px_44px] sm:grid-cols-[44px_minmax(0,1fr)_96px_80px_48px] gap-1.5 sm:gap-2.5 items-center px-2 pb-1 text-xs font-bold tracking-wider uppercase ${ALBA_CLASSES.textMuted}`}
                          >
                            <span className="text-center">SERIE</span>
                            <span>PREVIA</span>
                            <span className="text-center">{loadColLabel}</span>
                            <span className="text-center">{repsColLabel}</span>
                            <span className="sr-only">Completada</span>
                          </div>

                          {setRows.map((row, sIdx) => {
                            const rowKey = `${ex.id}:${sIdx}`;
                            const done = Boolean(completedSets[rowKey] || row.completed);
                            const isExpanded = expandedSetKey === rowKey;
                            const prevSetBench = prevPerf.bySetIndex[sIdx];
                            const setPr = done
                              ? detectInstantSetPr(
                                  ex.name,
                                  effectiveLoadType === 'weighted_bodyweight'
                                    ? row.addedLoadKg
                                    : row.weightKg,
                                  row.reps,
                                  liftLogs,
                                  effectiveLoadType
                                )
                              : null;
                            const parsedRpeVal = row.rpe.trim() ? Number(row.rpe) : undefined;
                            const rpeSummary = describeRpeHuman(parsedRpeVal);
                            const prevText = prevSetBench
                              ? prevSetBench.weightKg > 0
                                ? `${formatWeightUnit(prevSetBench.weightKg, preferredWeightUnit)} × ${prevSetBench.reps}`
                                : `${prevSetBench.reps} reps`
                              : '—';

                            return (
                              <div
                                key={`${ex.id}:row:${sIdx}`}
                                className={`rounded-[var(--alba-radius-sm)] border transition-colors ${
                                  done
                                    ? 'bg-[var(--alba-accent)]/[0.11] border-[var(--alba-accent)]/30'
                                    : 'bg-transparent border-transparent hover:bg-[var(--alba-surface-subtle)]/60'
                                }`}
                              >
                                <div className="grid grid-cols-[32px_minmax(0,1fr)_70px_58px_44px] sm:grid-cols-[44px_minmax(0,1fr)_96px_80px_48px] gap-1.5 sm:gap-2.5 items-center px-2 py-1.5">
                                  {/* Column 1: Set number (tap to toggle optional RIR/copy tools) */}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedSetKey((prev) => (prev === rowKey ? null : rowKey))
                                    }
                                    title="Ajustar esfuerzo (RIR/RPE) o copiar serie anterior"
                                    className={`min-h-[44px] w-full rounded-[var(--alba-radius-sm)] font-mono-num text-sm font-extrabold flex flex-col items-center justify-center transition-colors ${
                                      done ? 'text-[var(--alba-accent)]' : ALBA_CLASSES.textPrimary
                                    }`}
                                  >
                                    <span>{sIdx + 1}</span>
                                    {row.rir && (
                                      <span className="text-[12px] font-semibold text-[var(--alba-accent)] leading-none">
                                        R{row.rir}
                                      </span>
                                    )}
                                  </button>

                                  {/* Column 2: Previous performance */}
                                  <span
                                    className={`font-mono-num text-xs font-medium truncate ${
                                      done ? ALBA_CLASSES.textPrimary : ALBA_CLASSES.textMuted
                                    }`}
                                    title={prevText}
                                  >
                                    {prevText}
                                  </span>

                                  {/* Column 3: Load input */}
                                  {effectiveLoadType === 'external_load' && (
                                    <input
                                      type="number"
                                      step="0.5"
                                      min={0}
                                      max={convertKgToDisplay(500, preferredWeightUnit)}
                                      aria-label={`Peso serie ${sIdx + 1} (${preferredWeightUnit})`}
                                      value={convertKgToDisplay(row.weightKg, preferredWeightUnit)}
                                      onChange={(e) =>
                                        updateSetRowField(ex.id, sIdx, {
                                          weightKg: Math.max(
                                            0,
                                            convertDisplayToKg(
                                              Number(e.target.value) || 0,
                                              preferredWeightUnit
                                            )
                                          ),
                                        })
                                      }
                                      className={`w-full min-w-0 min-h-[44px] rounded-[var(--alba-radius-sm)] border text-center text-sm sm:text-base font-mono-num font-extrabold text-[var(--alba-ink)] transition-colors ${
                                        done
                                          ? 'border-[var(--alba-accent)]/25 bg-[var(--alba-surface)]/80'
                                          : 'border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)]'
                                      }`}
                                    />
                                  )}

                                  {effectiveLoadType === 'weighted_bodyweight' && (
                                    <input
                                      type="number"
                                      step="0.5"
                                      min={0}
                                      max={convertKgToDisplay(250, preferredWeightUnit)}
                                      aria-label={`Lastre serie ${sIdx + 1} (${preferredWeightUnit})`}
                                      value={convertKgToDisplay(row.addedLoadKg, preferredWeightUnit)}
                                      onChange={(e) =>
                                        updateSetRowField(ex.id, sIdx, {
                                          addedLoadKg: Math.max(
                                            0,
                                            convertDisplayToKg(
                                              Number(e.target.value) || 0,
                                              preferredWeightUnit
                                            )
                                          ),
                                        })
                                      }
                                      className="w-full min-w-0 min-h-[44px] rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] text-center text-sm sm:text-base font-mono-num font-extrabold text-[var(--alba-ink)]"
                                    />
                                  )}

                                  {effectiveLoadType === 'assisted_bodyweight' && (
                                    <input
                                      type="number"
                                      step="0.5"
                                      min={0}
                                      max={convertKgToDisplay(200, preferredWeightUnit)}
                                      aria-label={`Asistencia serie ${sIdx + 1} (${preferredWeightUnit})`}
                                      value={convertKgToDisplay(row.assistanceKg, preferredWeightUnit)}
                                      onChange={(e) =>
                                        updateSetRowField(ex.id, sIdx, {
                                          assistanceKg: Math.max(
                                            0,
                                            convertDisplayToKg(
                                              Number(e.target.value) || 0,
                                              preferredWeightUnit
                                            )
                                          ),
                                        })
                                      }
                                      className="w-full min-w-0 min-h-[44px] rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] text-center text-sm sm:text-base font-mono-num font-extrabold text-[var(--alba-ink)]"
                                    />
                                  )}

                                  {(effectiveLoadType === 'bodyweight' ||
                                    effectiveLoadType === 'isometric') && (
                                    <span
                                      className={`min-h-[44px] rounded-[var(--alba-radius-sm)] bg-[var(--alba-surface-subtle)]/70 flex items-center justify-center text-xs font-semibold ${ALBA_CLASSES.textMuted}`}
                                    >
                                      PC
                                    </span>
                                  )}

                                  {/* Column 4: Reps or Hold seconds input */}
                                  {effectiveLoadType === 'isometric' ? (
                                    <input
                                      type="number"
                                      min={1}
                                      max={3600}
                                      aria-label={`Segundos serie ${sIdx + 1}`}
                                      value={row.durationSeconds}
                                      onChange={(e) =>
                                        updateSetRowField(ex.id, sIdx, {
                                          durationSeconds: Math.max(1, Number(e.target.value) || 1),
                                        })
                                      }
                                      className={`w-full min-w-0 min-h-[44px] rounded-[var(--alba-radius-sm)] border text-center text-sm sm:text-base font-mono-num font-extrabold text-[var(--alba-ink)] ${
                                        done
                                          ? 'border-[var(--alba-accent)]/25 bg-[var(--alba-surface)]/80'
                                          : 'border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)]'
                                      }`}
                                    />
                                  ) : (
                                    <input
                                      type="number"
                                      min={1}
                                      max={200}
                                      aria-label={`Repeticiones serie ${sIdx + 1}`}
                                      value={row.reps}
                                      onChange={(e) =>
                                        updateSetRowField(ex.id, sIdx, {
                                          reps: Math.max(1, Number(e.target.value) || 1),
                                        })
                                      }
                                      className={`w-full min-w-0 min-h-[44px] rounded-[var(--alba-radius-sm)] border text-center text-sm sm:text-base font-mono-num font-extrabold text-[var(--alba-ink)] ${
                                        done
                                          ? 'border-[var(--alba-accent)]/25 bg-[var(--alba-surface)]/80'
                                          : 'border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)]'
                                      }`}
                                    />
                                  )}

                                  {/* Column 5: Circular Check Action */}
                                  <button
                                    type="button"
                                    onClick={() => toggleSet(ex.id, sIdx, ex.restSeconds, idx)}
                                    aria-label={`Completar serie ${sIdx + 1}`}
                                    aria-pressed={done}
                                    className={`w-11 h-11 rounded-full flex items-center justify-center transition-all active:scale-95 mx-auto ${
                                      done
                                        ? 'bg-[var(--alba-accent)] text-white shadow-sm'
                                        : 'bg-[var(--alba-surface-subtle)] border border-[var(--alba-hairline-strong)] text-[var(--alba-ink-muted)] hover:border-[var(--alba-accent)]/60 hover:text-[var(--alba-accent)]'
                                    }`}
                                  >
                                    <Check className="w-5 h-5 stroke-[2.5]" />
                                  </button>
                                </div>

                                {setPr?.isPr && (
                                  <div className="px-3 pb-2 flex items-center gap-1.5 text-xs font-extrabold text-[var(--alba-accent)]">
                                    <Trophy className="w-3.5 h-3.5" />
                                    <span>Nuevo récord personal ({setPr.deltaLabel})</span>
                                  </div>
                                )}

                                {/* Expandable quick effort/copy micro-drawer when user taps set number */}
                                {isExpanded && (
                                  <div className="px-2.5 pb-2.5 pt-2 border-t border-[var(--alba-hairline)] space-y-2">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <span className={`text-xs font-semibold ${ALBA_CLASSES.textMuted}`}>
                                        Esfuerzo (RIR / RPE)
                                        {parsedRpeVal !== undefined ? ` · ${rpeSummary.rirLabel}` : ''}
                                      </span>
                                      {sIdx > 0 && !done && (
                                        <button
                                          type="button"
                                          onClick={() => copyPreviousSetRow(ex.id, sIdx)}
                                          className="min-h-[44px] px-2.5 rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] text-xs font-semibold text-[var(--alba-accent)]"
                                        >
                                          Copiar S{sIdx}
                                        </button>
                                      )}
                                    </div>
                                    <div className="grid grid-cols-4 gap-1.5">
                                      {[
                                        { rpe: '7', rir: '3', label: '3 RIR' },
                                        { rpe: '8', rir: '2', label: '2 RIR' },
                                        { rpe: '9', rir: '1', label: '1 RIR' },
                                        { rpe: '10', rir: '0', label: '0 RIR' },
                                      ].map((chip) => (
                                        <button
                                          key={chip.rpe}
                                          type="button"
                                          onClick={() =>
                                            updateSetRowField(ex.id, sIdx, {
                                              rpe: chip.rpe,
                                              rir: chip.rir,
                                            })
                                          }
                                          className={`min-h-[44px] rounded-[var(--alba-radius-sm)] text-xs font-mono-num font-bold border transition-colors ${
                                            row.rpe === chip.rpe
                                              ? 'border-[var(--alba-accent)] bg-[var(--alba-accent)] text-white'
                                              : 'border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] text-[var(--alba-ink-muted)]'
                                          }`}
                                        >
                                          {chip.label}
                                        </button>
                                      ))}
                                    </div>
                                  </div>
                                )}
                              </div>
                            );
                          })}

                          {isPilotLiveSession && (
                            <div
                              data-testid={`pilot-pain-logger-${ex.id}`}
                              className="mt-2 rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] p-2.5 space-y-2"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <label
                                  htmlFor={`pilot-pain-select-${ex.id}`}
                                  className="text-xs font-bold text-[var(--alba-ink)]"
                                >
                                  Piloto · Dolor durante el ejercicio (0–10)
                                </label>
                                <span className="text-xs font-semibold text-[var(--alba-ink-secondary)]">
                                  {exercisePainScores[ex.id] !== undefined
                                    ? `${exercisePainScores[ex.id]}/10`
                                    : '0/10 (sin dolor)'}
                                </span>
                              </div>
                              <select
                                id={`pilot-pain-select-${ex.id}`}
                                aria-label={`Dolor en ${ex.name} (0 a 10)`}
                                value={String(exercisePainScores[ex.id] ?? 0)}
                                onChange={(e) =>
                                  setExercisePainScores((prev) => ({
                                    ...prev,
                                    [ex.id]: Number(e.target.value),
                                  }))
                                }
                                className="w-full min-h-[44px] rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-3 text-xs font-semibold text-[var(--alba-ink)]"
                              >
                                {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((val) => (
                                  <option key={val} value={String(val)}>
                                    {val === 0
                                      ? '0/10 · Sin dolor'
                                      : val <= 3
                                        ? `${val}/10 · Molestia leve`
                                        : `${val}/10 · Dolor alto (detener)`}
                                  </option>
                                ))}
                              </select>
                              {(exercisePainScores[ex.id] ?? 0) > 3 && (
                                <p
                                  role="alert"
                                  className="text-xs font-semibold text-[var(--alba-warning)]"
                                >
                                  Dolor &gt;3/10: detén el ejercicio y consulta con un profesional de salud.
                                </p>
                              )}
                            </div>
                          )}

                          {/* Full-width + Añadir serie button (Screenshot 1) */}
                          <div className="flex items-center gap-2 pt-2">
                            <button
                              type="button"
                              onClick={() => addSetRow(ex.id)}
                              className="flex-1 min-h-[48px] rounded-[var(--alba-radius-sm)] bg-[var(--alba-surface-subtle)] hover:bg-[var(--alba-surface-subtle)]/80 border border-[var(--alba-hairline-strong)] text-sm font-bold text-[var(--alba-ink)] inline-flex items-center justify-center gap-1.5 transition-colors"
                            >
                              <Plus className="w-4 h-4 text-[var(--alba-accent)]" />
                              <span>Añadir serie</span>
                            </button>
                            {setRows.length > 1 && (
                              <button
                                type="button"
                                onClick={() => removeLastSetRow(ex.id)}
                                aria-label="Quitar última serie"
                                title="Quitar última serie"
                                className="min-h-[48px] min-w-[48px] rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] text-[var(--alba-ink-muted)] hover:text-red-500 flex items-center justify-center transition-colors"
                              >
                                <Minus className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Compact Progression Advice Footer */}
                        <div
                          className={`rounded-[var(--alba-radius-sm)] border px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2 ${
                            progressionAdvice.status === 'deload_or_protect'
                              ? 'border-amber-500/35 bg-amber-500/10 text-amber-900 dark:text-amber-200'
                              : progressionAdvice.status === 'progress'
                              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200'
                              : 'border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] text-[var(--alba-ink-muted)]'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <span className="font-bold text-[var(--alba-ink)]">
                              {progressionAdvice.headline}
                            </span>{' '}
                            <span>{progressionAdvice.detail}</span>
                          </div>
                          {typeof progressionAdvice.suggestedWeightKg === 'number' &&
                            progressionAdvice.suggestedWeightKg > 0 &&
                            effectiveLoadType === 'external_load' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setRows.forEach((_, rIdx) => {
                                    if (!completedSets[`${ex.id}:${rIdx}`]) {
                                      updateSetRowField(ex.id, rIdx, {
                                        weightKg: progressionAdvice.suggestedWeightKg!,
                                      });
                                    }
                                  });
                                }}
                                className="min-h-[44px] px-3 rounded-[var(--alba-radius-sm)] bg-[var(--alba-accent)] text-white font-bold text-xs shrink-0"
                              >
                                Aplicar {formatWeightUnit(progressionAdvice.suggestedWeightKg, preferredWeightUnit)}
                              </button>
                            )}
                        </div>
                      </Card>
                    );
                  })}

                  {/* Compact Readiness, Feeling & Sync Footer Card */}
                  <Card as="div" padding="sm" className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className={`text-xs font-semibold ${ALBA_CLASSES.textMuted}`}>
                        Estado de hoy:
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {(
                          [
                            ['normal', 'Normal'],
                            ['fatigued', 'Fatigado'],
                            ['discomfort', 'Molestia'],
                          ] as const
                        ).map(([stateKey, label]) => (
                          <button
                            key={stateKey}
                            type="button"
                            onClick={() => setActiveSessionCheckIn(stateKey)}
                            className={`min-h-[44px] px-3 rounded-[var(--alba-radius-sm)] text-xs font-semibold border transition-colors ${
                              activeSessionCheckIn === stateKey
                                ? stateKey === 'discomfort'
                                  ? 'border-red-500 bg-red-500/15 text-red-700 dark:text-red-300'
                                  : stateKey === 'fatigued'
                                  ? 'border-amber-500 bg-amber-500/15 text-amber-800 dark:text-amber-200'
                                  : 'border-[var(--alba-accent)] bg-[var(--alba-accent)]/12 text-[var(--alba-accent)]'
                                : 'border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] text-[var(--alba-ink-muted)]'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--alba-hairline)]">
                      <span className={`text-xs font-semibold ${ALBA_CLASSES.textMuted}`}>
                        Sensación:
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {(Object.entries(FEELING_LABELS) as [PostWorkoutFeeling, string][]).map(
                          ([fKey, fLabel]) => (
                            <button
                              key={fKey}
                              type="button"
                              onClick={() =>
                                setWorkoutFeeling((prev) => {
                                  const next = prev === fKey ? '' : fKey;
                                  if (next === 'fatigado') {
                                    setMiniCoachSignal({
                                      id: Date.now(),
                                      kind: 'exhaustion',
                                      text: 'Me siento fatigado',
                                    });
                                  }
                                  return next;
                                })
                              }
                              className={`min-h-[44px] px-3 rounded-[var(--alba-radius-sm)] text-xs font-semibold border transition-colors ${
                                workoutFeeling === fKey
                                  ? 'bg-[var(--alba-accent)] border-[var(--alba-accent)] text-white'
                                  : 'bg-[var(--alba-surface-subtle)] border-[var(--alba-hairline)] text-[var(--alba-ink-muted)]'
                              }`}
                            >
                              {fLabel}
                            </button>
                          )
                        )}
                      </div>
                    </div>

                    <label className={`flex items-center gap-3 min-h-[44px] text-xs ${ALBA_CLASSES.textMuted} cursor-pointer select-none pt-1`}>
                      <input
                        type="checkbox"
                        checked={syncExecutedLifts}
                        onChange={(e) => setSyncExecutedLifts(e.target.checked)}
                        className="w-5 h-5 accent-[var(--alba-accent)] shrink-0"
                      />
                      <span className="leading-snug">
                        Sincronizar marcas ejecutadas ({activeWorkoutProgress.done > 0 ? 'ejercicios con series marcadas' : 'marca al menos 1 serie'}) en mi bitácora
                      </span>
                    </label>
                  </Card>

                  {isActiveTab && (
                    <Suspense fallback={null}>
                      <MiniAlbaCoach3D
                        profile={profile}
                        routines={routines}
                        trainingPrograms={trainingPrograms}
                        logs={logs}
                        liftLogs={liftLogs}
                        weights={weights}
                        nutritionLogs={nutritionLogs}
                        coachMemory={coachMemory}
                        activeRoutine={activeRoutine}
                        workoutSeconds={workoutSeconds}
                        restSecondsLeft={restSecondsLeft}
                        activeWorkoutProgress={activeWorkoutProgress}
                        externalSignal={miniCoachSignal}
                        compactInCockpit
                        onOpenWizard={() => {
                          setActiveRoutine(null);
                          setGeneratorOpen(true);
                        }}
                        onOpenAlbaForm={() => setFormCheckOpen(true)}
                        onGoToProgress={onGoToProgress}
                        onOpenNutritionScanner={onOpenNutritionScanner}
                        onGoToTraining={() => setActiveRoutine(null)}
                        onStartActiveRoutine={(routineId) => {
                          const target = routines.find((r) => r.id === routineId) || routines[0];
                          if (target) startWorkout(target);
                        }}
                        onSaveCoachMemory={onSaveCoachMemory}
                        onSaveLibraryItem={onSaveLibraryItem}
                        onOpenIntelligenceHub={() => {
                          setActiveRoutine(null);
                          setActiveDrawer('hub');
                        }}
                        onRequestCloseCockpit={() => setActiveRoutine(null)}
                        onUpdateRoutine={async (updated) => {
                          await onSaveRoutine(updated, false);
                          if (updated.id === activeRoutine.id) {
                            setActiveRoutine((prev) =>
                              prev ? { ...prev, exercises: updated.exercises } : prev
                            );
                          }
                        }}
                        onApplyAdaptation={onApplyProgramAdaptation}
                      />
                    </Suspense>
                  )}
                </div>
              </div>
            </div>

            {/* Bottom Finish Action Bar */}
            <div className="pt-3 border-t border-[var(--alba-hairline)] space-y-2.5 shrink-0">
              {reviewPendingNotice && (
                <Card as="div" tone="warning" padding="sm" role="alert" className="space-y-3 text-xs">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <p className="font-bold text-sm">{reviewPendingNotice.title}</p>
                      <p className="leading-relaxed">{reviewPendingNotice.explanation}</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="primary"
                      size="md"
                      onClick={() => setReviewPendingNotice(null)}
                    >
                      Seguir entrenando
                    </Button>
                    <Button
                      variant="dark"
                      size="md"
                      disabled={finishingWorkout}
                      onClick={() => void finishWorkout(true)}
                    >
                      Confirmar «En revisión»
                    </Button>
                    <Button
                      variant="secondary"
                      size="md"
                      onClick={() => {
                        saveQuickTestSnapshot(
                          reviewPendingNotice.title,
                          reviewPendingNotice.explanation
                        );
                        clearPersistedActiveWorkoutSession(profile.uid);
                        setReviewPendingNotice(null);
                        setActionNotice(
                          'Sesión guardada como prueba rápida en historial local sin alterar estadísticas.'
                        );
                        commitWorkoutTimer(null);
                        setActiveRoutine(null);
                        lastEmittedSummarySigRef.current = 'null';
                        onActiveWorkoutSummaryChangeRef.current?.(null);
                      }}
                    >
                      Solo como prueba
                    </Button>
                  </div>
                </Card>
              )}

              {testSessionNotice && (
                <Card as="div" tone="warning" padding="sm" role="alert" className="space-y-3 text-xs">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <p className="font-bold text-sm">{testSessionNotice.title}</p>
                      <p className="leading-relaxed">{testSessionNotice.explanation}</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="primary"
                      size="md"
                      onClick={() => setTestSessionNotice(null)}
                    >
                      Seguir entrenando
                    </Button>
                    <Button
                      variant="secondary"
                      size="md"
                      onClick={() => {
                        clearPersistedActiveWorkoutSession(profile.uid);
                        setTestSessionNotice(null);
                        setActionNotice(
                          'Sesión cerrada en modo prueba/exploración sin alterar tu historial ni rachas.'
                        );
                        commitWorkoutTimer(null);
                        setActiveRoutine(null);
                        lastEmittedSummarySigRef.current = 'null';
                        onActiveWorkoutSummaryChangeRef.current?.(null);
                      }}
                    >
                      Salir sin guardar
                    </Button>
                  </div>
                </Card>
              )}

              {workoutError && (
                <p role="alert" aria-live="polite" className="text-xs font-semibold text-red-600 dark:text-red-400">
                  {workoutError}
                </p>
              )}

              <Button
                variant="primary"
                size="lg"
                fullWidth
                disabled={finishingWorkout}
                onClick={() => void finishWorkout(false)}
              >
                {finishingWorkout
                  ? 'Guardando sesión y marcas...'
                  : 'Finalizar y registrar asistencia hoy'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {guideExercise && (
        <Suspense fallback={null}>
          <ExerciseGuideModal
            exercise={guideExercise}
            initialVisualMode="svg"
            onClose={() => setGuideExercise(null)}
            onSaveToLibrary={onSaveLibraryItem}
          />
        </Suspense>
      )}

      {explorerOpen && (
        <Suspense fallback={null}>
          <ExerciseExplorerModal
            onClose={() => {
              setExplorerOpen(false);
              setExplorerInsertTarget({ mode: 'editor' });
            }}
            onSelectForGuide={(ex) => setGuideExercise(ex)}
            onAddExerciseToRoutine={handleInsertCatalogExercise}
          />
        </Suspense>
      )}

      {formCheckOpen && (
        <Suspense fallback={null}>
          <AlbaFormModal onClose={() => setFormCheckOpen(false)} />
        </Suspense>
      )}

      {/* Alba Intelligence Training Wizard Modal */}
      {generatorOpen && (
        <Suspense fallback={null}>
          <AlbaTrainingWizardModal
            profile={profile}
            isOwner={Boolean(isAdmin)}
            latestWeightKg={latestWeightKg}
            onClose={() => setGeneratorOpen(false)}
            onSwitchToConversational={() => {
              setGeneratorOpen(false);
              setActiveDrawer('hub');
            }}
            onSaveProgram={async (programRecord, routinesToSave) => {
              if (onSaveTrainingProgram) {
                await onSaveTrainingProgram(programRecord, routinesToSave);
              } else {
                for (const r of routinesToSave) {
                  await onSaveRoutine(r, true);
                }
              }
              setLastSavedProgramNotice({
                id: programRecord.id,
                title: programRecord.title,
                sessionsCount: routinesToSave.length,
              });
              setActionNotice(
                `Programa "${programRecord.title}" guardado con ${routinesToSave.length} sesiones diferenciadas.`
              );
            }}
          />
        </Suspense>
      )}

      {progressRanksTab && (
        <Suspense fallback={null}>
          <ExerciseProgressAndRanksModal
            profile={profile}
            liftLogs={liftLogs}
            routines={uniquePrimaryRoutines}
            latestWeightKg={latestWeightKg}
            weightUnit={userAppPrefs?.weightUnit}
            initialTab={progressRanksTab}
            initialExercise={progressRanksExercise}
            onClose={() => {
              setProgressRanksTab(null);
              setProgressRanksExercise(undefined);
            }}
          />
        </Suspense>
      )}

      {workoutSummaryState && (
        <Suspense fallback={null}>
          <WorkoutSummaryModal
            routine={workoutSummaryState.routine}
            elapsedMinutes={workoutSummaryState.elapsedMinutes}
            completedSetsCount={workoutSummaryState.completedSetsCount}
            totalSetsCount={workoutSummaryState.totalSetsCount}
            totalVolumeKg={workoutSummaryState.totalVolumeKg}
            achievedPrs={workoutSummaryState.achievedPrs}
            suggestions={workoutSummaryState.suggestions}
            weightUnit={userAppPrefs?.weightUnit}
            onUpdateRoutineTitle={async (newTitle) => {
              await onSaveRoutine(
                { ...workoutSummaryState.routine, title: newTitle },
                false
              );
              setWorkoutSummaryState((prev) =>
                prev ? { ...prev, routine: { ...prev.routine, title: newTitle } } : prev
              );
            }}
            onApplyProgression={async (accepted) => {
              const acceptedMap = new Map(accepted.map((a) => [a.exerciseId, a]));
              const updatedRoutine: WorkoutRoutine = {
                ...workoutSummaryState.routine,
                exercises: workoutSummaryState.routine.exercises.map((ex) => {
                  const hit = acceptedMap.get(ex.id);
                  return hit
                    ? { ...ex, weightKg: hit.weightKg, reps: hit.reps }
                    : ex;
                }),
              };
              await onSaveRoutine(updatedRoutine, false);
              setActionNotice(
                `Cargas progresivas aplicadas en "${updatedRoutine.title}".`
              );
            }}
            onShareToCommunity={(txt) => {
              setWorkoutSummaryState(null);
              onShareToCommunity?.(txt);
            }}
            onShareToChat={(txt) => {
              setWorkoutSummaryState(null);
              onShareToChat?.(txt);
            }}
            onClose={() => setWorkoutSummaryState(null)}
          />
        </Suspense>
      )}
    </div>
  );
};
