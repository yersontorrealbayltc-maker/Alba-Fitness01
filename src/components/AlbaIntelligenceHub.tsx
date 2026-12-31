import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  BookmarkCheck,
  BookOpen,
  Brain,
  CheckCircle2,
  Compass,
  Database,
  Edit3,
  History,
  Loader2,
  MessageSquarePlus,
  Mic,
  MicOff,
  Pause,
  Pin,
  PinOff,
  Play,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import { FEATURES } from '../config/features';
import { AiCoachAvatar3D, type AvatarState } from './AiCoachAvatar3D';
import {
  buildAthleteContextPayload,
  requestHybridCoachChatStream,
  requestHybridCoachPlan,
  type HybridCoachChatResponse,
  type HybridCoachPlanResponse,
} from '../services/albaIntelligenceService';
import {
  filterAutoPersistableMessages,
  generateCoachThreadTitle,
  parseThreadMessages,
  searchCoachLibrary,
  searchCoachThreads,
} from '../services/coachHistoryService';
import {
  applyConfirmedProgramAdaptation,
  ENGINE_DISCIPLINES,
  EQUIPMENT_LABELS,
  LIMITATION_LABELS,
  serializeProgramToRecord,
  type EquipmentCategoryId,
  type JointLimitationFlag,
  type ProgramGenerationRequest,
} from '../trainingEngine';
import type {
  AlbaCoachChatMessage,
  AlbaCoachMemory,
  AlbaCoachSuggestedAction,
  AlbaCoachThread,
  AlbaLibraryItem,
  AlbaLibraryItemKind,
  AlbaTopicId,
  AlbaTopicShiftInfo,
  AttendanceLog,
  LiftLog,
  NutritionLog,
  TrainingProgramRecord,
  UserProfile,
  WeightLog,
  WorkoutRoutine,
} from '../types';
import { getTopicLabel } from '../utils/albaTopicEngine';
import {
  detectBrowserVoiceSupport,
  getCoachSpeechSnapshot,
  pauseCoachSpeech,
  requestServerCoachTts,
  resumeCoachSpeech,
  retryCoachAutoplay,
  speakCoachText,
  startCoachVoiceDictation,
  stopCoachSpeech,
  subscribeCoachSpeechState,
  type CoachSpeechSnapshot,
  type CoachVoiceMode,
} from '../utils/coachVoiceAdapter';
import { detectExhaustionOrDiscouragement } from '../utils/sessionIntegrity';
import { getTodayKey } from '../utils/fitnessUtils';
import {
  buildFreeFormAttendancePayload,
  FREE_FORM_FORMAT_LABELS,
  type FreeFormWorkoutDraft,
  type FreeFormWorkoutRecord,
} from '../trainingEngine/freeFormWorkoutParser';
import {
  deleteAthletePerformanceMark,
  readAthletePerformanceMarks,
  saveAthletePerformanceMarks,
  updateAthletePerformanceMark,
  type AthletePerformanceMark,
} from '../trainingEngine/athletePerformanceProfile';
import {
  interpretUniversalWorkout,
  isUniversalWorkoutMessage,
  type UniversalWorkoutInterpretation,
} from '../trainingEngine/universalWorkoutInterpreter';
import {
  readLocalFreeFormWorkouts,
  saveLocalFreeFormWorkout,
} from '../utils/freeFormWorkoutStorage';
import { FreeFormWorkoutReviewCard } from './routines/FreeFormWorkoutReviewCard';
import { AthletePerformanceMarksPanel } from './routines/AthletePerformanceMarksPanel';
import { TrainingProgramHub } from './TrainingProgramHub';

interface AlbaIntelligenceHubProps {
  profile: UserProfile;
  routines: WorkoutRoutine[];
  trainingPrograms: TrainingProgramRecord[];
  logs: AttendanceLog[];
  liftLogs: LiftLog[];
  weights?: WeightLog[];
  nutritionLogs?: NutritionLog[];
  coachMemory: AlbaCoachMemory | null;
  coachThreads?: AlbaCoachThread[];
  coachLibrary?: AlbaLibraryItem[];
  onOpenWizard: () => void;
  onOpenAlbaForm: () => void;
  onGoToProgress?: () => void;
  onOpenNutritionScanner?: () => void;
  onGoToTraining?: () => void;
  onStartActiveRoutine?: (routineId?: string) => void;
  onUpdateRoutine: (routine: Omit<WorkoutRoutine, 'createdAt' | 'updatedAt'>) => Promise<void>;
  onSaveFreeFormAttendance?: (
    dateKey: string,
    payload: {
      routineId?: string;
      routineName: string;
      durationMinutes: number;
      notes?: string;
      feeling?: '';
    }
  ) => Promise<void>;
  onSaveTrainingProgram: (
    programRecord: Omit<TrainingProgramRecord, 'createdAt' | 'updatedAt'>,
    routinesToSave: Array<Omit<WorkoutRoutine, 'createdAt' | 'updatedAt'>>
  ) => Promise<void>;
  onApplyAdaptation: (
    programId: string,
    updates: {
      status: TrainingProgramRecord['status'];
      currentVersion: number;
      versionsJson: string;
      periodizationJson?: string;
    },
    updatedRoutines: Array<Omit<WorkoutRoutine, 'createdAt' | 'updatedAt'>>
  ) => Promise<void>;
  onDeleteProgram: (programId: string) => Promise<void>;
  onSaveCoachMemory: (
    updates: Partial<Omit<AlbaCoachMemory, 'userId' | 'createdAt' | 'updatedAt'>>
  ) => Promise<void>;
  onClearCoachMemory: () => Promise<void>;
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
}

const CHAT_STARTERS = [
  '¿Cómo voy realmente en las últimas 8 semanas y en qué fase estoy?',
  'Compara sentadilla barra alta vs barra baja y sus músculos estabilizadores',
  'Calcula mi 1RM con 85 kg x 6 reps a RPE 8 y mis cargas al 80%',
  '¿Qué músculos y tendones exige el Front Lever y estoy listo para avanzar?',
];

const PLAN_STARTERS = [
  'Programa de hipertrofia 4 días en gimnasio enfocado en espalda y pierna',
  'Calistenia skills desde mi nivel actual hacia Front Lever y Handstand',
  'Calistenia con lastre 3 días para subir dominadas y fondos con cinturón',
];

function formatRelativeThreadTime(ms?: number): string {
  if (!ms) return 'Reciente';
  const diffMin = Math.max(0, Math.round((Date.now() - ms) / 60000));
  if (diffMin < 1) return 'Ahora';
  if (diffMin < 60) return `Hace ${diffMin} min`;
  const diffH = Math.round(diffMin / 60);
  if (diffH < 24) return `Hace ${diffH} h`;
  return new Date(ms).toLocaleDateString('es-ES', { day: '2-digit', month: 'short' });
}

export const AlbaIntelligenceHub: React.FC<AlbaIntelligenceHubProps> = ({
  profile,
  routines,
  trainingPrograms,
  logs,
  liftLogs,
  weights = [],
  nutritionLogs = [],
  coachMemory,
  coachThreads = [],
  coachLibrary = [],
  onOpenWizard,
  onOpenAlbaForm,
  onGoToProgress,
  onOpenNutritionScanner,
  onGoToTraining,
  onStartActiveRoutine,
  onUpdateRoutine,
  onSaveFreeFormAttendance,
  onSaveTrainingProgram,
  onApplyAdaptation,
  onDeleteProgram,
  onSaveCoachMemory,
  onClearCoachMemory,
  onSaveCoachThread,
  onRenameCoachThread,
  onDeleteCoachThread,
  onSaveLibraryItem,
  onTogglePinLibraryItem,
  onDeleteLibraryItem,
}) => {
  const [hubTab, setHubTab] = useState<'coach' | 'history' | 'library' | 'programs' | 'memory'>('coach');
  const [coachMode, setCoachMode] = useState<'chat' | 'plan'>('chat');

  const [inputText, setInputText] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [actionFeedback, setActionFeedback] = useState('');
  const [busyAction, setBusyAction] = useState(false);

  const [messages, setMessages] = useState<AlbaCoachChatMessage[]>([]);
  const [streamingMessageId, setStreamingMessageId] = useState<string | null>(null);
  const [latestChatRes, setLatestChatRes] = useState<HybridCoachChatResponse | null>(null);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [activeTopicId, setActiveTopicId] = useState<AlbaTopicId | null>(null);
  const [pausedTopicIds, setPausedTopicIds] = useState<AlbaTopicId[]>([]);
  const [pendingTopicShift, setPendingTopicShift] = useState<AlbaTopicShiftInfo | null>(null);
  const [savedMessageIds, setSavedMessageIds] = useState<Record<string, boolean>>({});
  const [savingMessageId, setSavingMessageId] = useState<string | null>(null);

  // History, Library & Quick Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [libraryKindFilter, setLibraryKindFilter] = useState<'all' | AlbaLibraryItemKind>('all');
  const [renamingThreadId, setRenamingThreadId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [expandedLibraryId, setExpandedLibraryId] = useState<string | null>(null);

  const [planHistory, setPlanHistory] = useState<Array<{ role: 'user' | 'assistant'; content: string }>>([]);
  const [latestPlanRes, setLatestPlanRes] = useState<HybridCoachPlanResponse | null>(null);
  const [questionSelections, setQuestionSelections] = useState<Record<string, string>>({});
  const [rememberPlanContext, setRememberPlanContext] = useState(true);

  // Memory editor local state
  const [memDiscipline, setMemDiscipline] = useState(coachMemory?.preferredDiscipline || '');
  const [memEquipment, setMemEquipment] = useState<string[]>(coachMemory?.preferredEquipment || []);
  const [memLimitations, setMemLimitations] = useState<string[]>(coachMemory?.jointLimitations || []);
  const [memAvoided, setMemAvoided] = useState((coachMemory?.avoidedExercises || []).join(', '));
  const [memNotes, setMemNotes] = useState(coachMemory?.coachingNotes || '');
  const [savingMemory, setSavingMemory] = useState(false);
  const [isListeningVoice, setIsListeningVoice] = useState(false);
  const [voiceMode, setVoiceMode] = useState<CoachVoiceMode>(() => {
    try {
      const saved = localStorage.getItem('alba_coach_voice_mode');
      return saved === 'acompanamiento' ? 'acompanamiento' : 'silencioso';
    } catch {
      return 'silencioso';
    }
  });
  const [voiceNotice, setVoiceNotice] = useState('');
  const [speechState, setSpeechState] = useState<CoachSpeechSnapshot>(() =>
    getCoachSpeechSnapshot()
  );
  const [activeAudioMessageId, setActiveAudioMessageId] = useState<string | null>(null);
  const [freeWorkoutDraft, setFreeWorkoutDraft] = useState<FreeFormWorkoutDraft | null>(null);
  const [universalInterpretation, setUniversalInterpretation] =
    useState<UniversalWorkoutInterpretation | null>(null);
  const [athleteMarks, setAthleteMarks] = useState<AthletePerformanceMark[]>(() =>
    readAthletePerformanceMarks(profile.uid)
  );
  const [savingFreeWorkout, setSavingFreeWorkout] = useState(false);
  const [freeWorkoutSaved, setFreeWorkoutSaved] = useState(false);
  const [freeWorkoutError, setFreeWorkoutError] = useState('');

  const todayPlannedRoutine = useMemo<WorkoutRoutine | null>(() => {
    const dayCodes = ['dom', 'lun', 'mar', 'mie', 'jue', 'vie', 'sab'];
    const todayCode = dayCodes[new Date().getDay()];
    return (
      routines.find(
        (r) => !r.archived && Array.isArray(r.scheduledDays) && r.scheduledDays.includes(todayCode)
      ) ||
      routines.find((r) => !r.archived) ||
      null
    );
  }, [routines]);

  const handleSaveFreeWorkout = async () => {
    if (!freeWorkoutDraft || savingFreeWorkout || freeWorkoutSaved) return;
    setSavingFreeWorkout(true);
    setFreeWorkoutError('');
    try {
      const record: FreeFormWorkoutRecord = {
        id: `ff-${Date.now()}`,
        userId: profile.uid,
        dateKey: freeWorkoutDraft.dateKey,
        createdAtIso: new Date().toISOString(),
        fingerprint: freeWorkoutDraft.fingerprint,
        format: freeWorkoutDraft.format,
        formatLabel: FREE_FORM_FORMAT_LABELS[freeWorkoutDraft.format],
        durationMinutes: Math.max(1, Math.round(freeWorkoutDraft.durationMinutes || 25)),
        completedRounds: freeWorkoutDraft.completedRounds,
        hasIncompleteRound: freeWorkoutDraft.hasIncompleteRound,
        ...(freeWorkoutDraft.incompleteRoundNote
          ? { incompleteRoundNote: freeWorkoutDraft.incompleteRoundNote }
          : {}),
        exercises: freeWorkoutDraft.exercises,
        totals: freeWorkoutDraft.totals,
        rpe1To10: freeWorkoutDraft.rpe1To10,
        painScore0To10: freeWorkoutDraft.painScore0To10,
        ...(freeWorkoutDraft.painZone ? { painZone: freeWorkoutDraft.painZone } : {}),
        replacesTodayPlannedRoutine: true,
        allow1RmOrPrDeduction: false,
        loadEstimate: freeWorkoutDraft.loadEstimate,
        planComparison: freeWorkoutDraft.planComparison,
        rawMessage: freeWorkoutDraft.rawMessage,
      };

      const savedLocal = saveLocalFreeFormWorkout(profile.uid, record);
      if (savedLocal.duplicate) {
        setFreeWorkoutDraft((prev) =>
          prev
            ? {
                ...prev,
                isDuplicateOfToday: true,
                duplicateReason:
                  'Este mismo entrenamiento libre ya estaba guardado hoy. No se creó un duplicado.',
              }
            : null
        );
        return;
      }

      if (universalInterpretation && universalInterpretation.proposedMarks.length > 0) {
        const marksRes = saveAthletePerformanceMarks(
          profile.uid,
          universalInterpretation.proposedMarks
        );
        setAthleteMarks(marksRes.allMarks);
      }

      if (onSaveFreeFormAttendance) {
        await onSaveFreeFormAttendance(
          freeWorkoutDraft.dateKey,
          buildFreeFormAttendancePayload(freeWorkoutDraft)
        );
      }
      setFreeWorkoutSaved(true);
    } catch (err) {
      setFreeWorkoutError(
        err instanceof Error
          ? err.message
          : 'No se pudo guardar en la nube. Quedó respaldado localmente en tu historial.'
      );
    } finally {
      setSavingFreeWorkout(false);
    }
  };

  const abortRef = useRef<AbortController | null>(null);
  const voiceStopRef = useRef<(() => void) | null>(null);
  const voiceModeRef = useRef<CoachVoiceMode>(voiceMode);

  useEffect(() => {
    voiceModeRef.current = voiceMode;
  }, [voiceMode]);

  useEffect(() => {
    const unsubscribe = subscribeCoachSpeechState((snap) => {
      setSpeechState(snap);
      if (snap.status === 'idle') {
        setActiveAudioMessageId(null);
      } else if (snap.messageId) {
        setActiveAudioMessageId(snap.messageId);
      }
    });
    return unsubscribe;
  }, []);

  const handleSpeakMessage = (messageId: string, text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    if (activeAudioMessageId === messageId && speechState.status === 'playing') {
      pauseCoachSpeech();
      return;
    }
    if (activeAudioMessageId === messageId && speechState.status === 'paused') {
      resumeCoachSpeech();
      return;
    }
    if (activeAudioMessageId === messageId && speechState.status === 'autoplay_blocked') {
      retryCoachAutoplay();
      return;
    }
    setActiveAudioMessageId(messageId);
    const started = speakCoachText(trimmed, {
      messageId,
      isAutoSpeak: false,
      allowServerFallback: true,
      requestServerTts: requestServerCoachTts,
    });
    if (!started) {
      setSpeechState(getCoachSpeechSnapshot());
    }
  };

  const handleToggleVoiceMode = () => {
    const nextMode: CoachVoiceMode =
      voiceMode === 'silencioso' ? 'acompanamiento' : 'silencioso';
    voiceModeRef.current = nextMode;
    setVoiceMode(nextMode);
    if (nextMode === 'silencioso') {
      stopCoachSpeech();
      setActiveAudioMessageId(null);
    }
    try {
      localStorage.setItem('alba_coach_voice_mode', nextMode);
    } catch {
      // Ignore storage errors
    }
  };

  useEffect(() => {
    return () => {
      voiceStopRef.current?.();
      voiceStopRef.current = null;
      stopCoachSpeech();
    };
  }, []);

  const handleToggleVoiceDictation = () => {
    if (isListeningVoice) {
      voiceStopRef.current?.();
      voiceStopRef.current = null;
      setIsListeningVoice(false);
      return;
    }
    const caps = detectBrowserVoiceSupport();
    if (caps.status !== 'ready') {
      setVoiceNotice(caps.honestNotice);
      return;
    }
    setVoiceNotice('');
    setIsListeningVoice(true);
    const stopFn = startCoachVoiceDictation({
      onTranscript: (text) => {
        setInputText(text);
        const cue = detectExhaustionOrDiscouragement(text);
        if (cue.detected) {
          setVoiceNotice(
            cue.category === 'pain_alert'
              ? 'Alerta detectada en tu voz: si sientes dolor agudo, prioriza parar el ejercicio o pedir variante segura.'
              : 'Señal de fatiga detectada en tu voz: Alba puede adaptar volumen o intensidad si la envías.'
          );
        }
      },
      onError: (_reason, msg) => {
        setIsListeningVoice(false);
        voiceStopRef.current = null;
        setVoiceNotice(msg);
      },
      onEnd: () => {
        setIsListeningVoice(false);
        voiceStopRef.current = null;
      },
    });
    if (!stopFn) {
      setIsListeningVoice(false);
    } else {
      voiceStopRef.current = stopFn;
    }
  };

  const contextBundle = useMemo(
    () =>
      buildAthleteContextPayload({
        profile,
        logs,
        routines,
        trainingPrograms,
        liftLogs,
        weights,
        nutritionLogs,
        coachMemory,
      }),
    [profile, logs, routines, trainingPrograms, liftLogs, weights, nutritionLogs, coachMemory]
  );

  const syncMemoryEditorFromProp = (mem: AlbaCoachMemory | null) => {
    setMemDiscipline(mem?.preferredDiscipline || '');
    setMemEquipment(mem?.preferredEquipment || []);
    setMemLimitations(mem?.jointLimitations || []);
    setMemAvoided((mem?.avoidedExercises || []).join(', '));
    setMemNotes(mem?.coachingNotes || '');
  };

  const handleOpenMemoryTab = () => {
    syncMemoryEditorFromProp(coachMemory);
    setHubTab('memory');
  };

  const handleCancelRequest = () => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
      setLoading(false);
      setStreamingMessageId(null);
    }
  };

  const filteredThreads = useMemo(
    () => searchCoachThreads(coachThreads, searchQuery),
    [coachThreads, searchQuery]
  );

  const filteredLibrary = useMemo(
    () => searchCoachLibrary(coachLibrary, searchQuery, libraryKindFilter),
    [coachLibrary, searchQuery, libraryKindFilter]
  );

  const startNewConversation = () => {
    abortRef.current?.abort();
    stopCoachSpeech();
    setActiveAudioMessageId(null);
    setMessages([]);
    setLatestChatRes(null);
    setActiveThreadId(null);
    setActiveTopicId(null);
    setPausedTopicIds([]);
    setPendingTopicShift(null);
    setErrorMsg('');
    setActionFeedback('');
    setCoachMode('chat');
    setHubTab('coach');
  };

  const handleResumeThread = (thread: AlbaCoachThread) => {
    stopCoachSpeech();
    setActiveAudioMessageId(null);
    const parsed = parseThreadMessages(thread.messagesJson);
    setMessages(parsed);
    setActiveThreadId(thread.id);
    setActiveTopicId(thread.activeTopicId);
    setPausedTopicIds(thread.pausedTopicIds || []);
    setPendingTopicShift(null);
    setLatestChatRes(null);
    setCoachMode('chat');
    setHubTab('coach');
    setActionFeedback(`Conversación "${thread.title}" abierta.`);
  };

  const persistCurrentThread = async (
    threadMessages: AlbaCoachChatMessage[],
    nextTopicId: AlbaTopicId,
    nextPaused: AlbaTopicId[]
  ) => {
    const safeMessages = filterAutoPersistableMessages(threadMessages);
    if (!onSaveCoachThread || safeMessages.length === 0) return;
    const threadId = activeThreadId || `thr-${Date.now().toString(36)}`;
    if (!activeThreadId) setActiveThreadId(threadId);
    const existing = coachThreads.find((t) => t.id === threadId);
    const firstUser = safeMessages.find((m) => m.role === 'user')?.content || '';
    const lastSafeTopic = [...safeMessages]
      .reverse()
      .find((m) => m.role === 'assistant' && m.topicId)?.topicId;
    const effectiveTopicId = lastSafeTopic || nextTopicId;
    try {
      await onSaveCoachThread({
        id: threadId,
        title: existing?.title || generateCoachThreadTitle(firstUser, getTopicLabel(effectiveTopicId)),
        activeTopicId: effectiveTopicId,
        pausedTopicIds: nextPaused,
        messages: safeMessages,
      });
    } catch {
      // Non-blocking history sync; localStorage fallback already saves inside service
    }
  };

  const handleSaveMessageToLibrary = async (
    assistantMsg: AlbaCoachChatMessage,
    precedingUserPrompt: string
  ) => {
    if (!onSaveLibraryItem || savingMessageId) return;
    setSavingMessageId(assistantMsg.id);
    try {
      await onSaveLibraryItem({
        id: `qa-${assistantMsg.id}`,
        kind: 'coach_qa',
        title: precedingUserPrompt.slice(0, 100) || 'Consulta con Alba Intelligence',
        topicId: assistantMsg.topicId || activeTopicId || 'general_planning',
        topicLabel:
          assistantMsg.topicLabel ||
          getTopicLabel(assistantMsg.topicId || activeTopicId || 'general_planning'),
        summary: assistantMsg.content.replace(/\s+/g, ' ').trim().slice(0, 220),
        content: `Pregunta: ${precedingUserPrompt}\n\nRespuesta Alba Intelligence:\n${assistantMsg.content}`,
        evidenceIds: assistantMsg.evidenceIds,
      });
      setSavedMessageIds((prev) => ({ ...prev, [assistantMsg.id]: true }));
      setActionFeedback('Respuesta guardada en tu Biblioteca de Alba.');
    } catch {
      setErrorMsg('No pudimos guardar este recurso en la Biblioteca.');
    } finally {
      setSavingMessageId(null);
    }
  };

  const handleSendChat = async (overrideText?: string) => {
    const query = (overrideText ?? inputText).trim();
    if (query.length < 3 || loading) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setErrorMsg('');
    setActionFeedback('');

    const userMsg: AlbaCoachChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: query,
      createdAtIso: new Date().toISOString(),
    };
    const streamAssistantId = `a-${Date.now() + 1}`;
    const streamingPlaceholder: AlbaCoachChatMessage = {
      id: streamAssistantId,
      role: 'assistant',
      content: '',
      createdAtIso: new Date().toISOString(),
      sourceMode: 'gemini_hybrid',
    };

    const nextMessages = [...messages, userMsg].slice(-20);

    // Detect any free-form workout (weights, circuits, calisthenics, running, cycling, swimming, sports, matches, mobility)
    if (isUniversalWorkoutMessage(query)) {
      const todayKey = getTodayKey();
      const interpreted = interpretUniversalWorkout({
        message: query,
        userId: profile.uid,
        dateKey: todayKey,
        todayPlannedRoutine,
        existingAttendanceLogs: logs,
        existingFreeWorkouts: readLocalFreeFormWorkouts(profile.uid),
        existingMarks: readAthletePerformanceMarks(profile.uid),
      });
      const draft = interpreted.freeFormDraft;
      setUniversalInterpretation(interpreted);
      setFreeWorkoutDraft(draft);
      setFreeWorkoutSaved(false);
      setFreeWorkoutError('');

      const clarificationSummary =
        draft.clarifications.length > 0
          ? ` Antes de guardar, confírmame ${draft.clarifications.length} punto(s) en la tarjeta editable.`
          : interpreted.hasPendingOutlierConfirmation
            ? ' Detecté una cifra muy superior a tu historial: confírmala en la tarjeta antes de guardar.'
            : ' Revisa la tarjeta editable, indica tu esfuerzo (RPE 1–10) y dolor si hubo, y guárdalo cuando quieras.';

      const assistantReply: AlbaCoachChatMessage = {
        id: streamAssistantId,
        role: 'assistant',
        content: draft.isDuplicateOfToday
          ? 'Detecté que este mismo entrenamiento libre ya se registró hoy. Revisa la tarjeta si fue una sesión distinta para evitar duplicarlo.'
          : `Interpreté tu entrenamiento (${interpreted.modalityLabel} · ${interpreted.activityTitle}).${clarificationSummary}`,
        createdAtIso: new Date().toISOString(),
        sourceMode: 'local_deterministic',
      };
      setMessages([...nextMessages, assistantReply].slice(-20));
      if (!overrideText) setInputText('');
      setLoading(false);
      return;
    }

    setMessages([...nextMessages, streamingPlaceholder].slice(-20));
    setStreamingMessageId(streamAssistantId);
    if (!overrideText) setInputText('');

    try {
      // Stop any previous message playback before generating the new answer
      stopCoachSpeech();
      const res = await requestHybridCoachChatStream({
        message: query,
        conversationHistory: nextMessages
          .filter((m) => !(m.role === 'assistant' && m.sourceMode === 'local_deterministic'))
          .map((m) => ({ role: m.role, content: m.content })),
        chatContext: contextBundle.chatContext,
        canonicalSourceData: contextBundle.canonicalSourceData,
        adaptationsByProgramId: contextBundle.adaptationsByProgramId,
        routines,
        previousTopicId: activeTopicId,
        pausedTopicIds,
        signal: controller.signal,
        onMeta: (meta) => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === streamAssistantId
                ? {
                    ...m,
                    topicId: meta.detectedTopicId,
                    topicLabel: meta.detectedTopicLabel,
                    guidanceMode: meta.guidanceMode,
                    isSportsRelated: meta.isSportsRelated,
                    safetyLevel: meta.safetyLevel,
                    evidenceTierSummary: meta.evidenceTierSummary,
                    memoryConsentRequired: meta.memoryConsentRequired,
                    topicShift: meta.topicShift,
                    externalSources: meta.externalSources,
                  }
                : m
            )
          );
        },
        onDelta: (_delta, accumulated) => {
          setMessages((prev) =>
            prev.map((m) => (m.id === streamAssistantId ? { ...m, content: accumulated } : m))
          );
        },
      });

      const assistantMsg: AlbaCoachChatMessage = {
        id: streamAssistantId,
        role: 'assistant',
        content: res.answer,
        createdAtIso: new Date().toISOString(),
        topicId: res.detectedTopicId,
        topicLabel: res.detectedTopicLabel,
        guidanceMode: res.guidanceMode,
        isSportsRelated: res.isSportsRelated,
        safetyLevel: res.safetyLevel,
        evidenceTierSummary: res.evidenceTierSummary,
        memoryConsentRequired: res.memoryConsentRequired,
        topicShift: res.topicShift,
        suggestedActions: res.suggestedActions,
        groundedFactsUsed: res.groundedFactsUsed,
        missingDataNotices: res.missingDataNotices,
        evidenceIds: res.evidenceIds,
        externalSources: res.externalSources,
        sourceMode: res.sourceMode,
      };

      const fullConversation = [...nextMessages, assistantMsg].slice(-20);
      const nextPaused = res.topicShift
        ? pausedTopicIds.filter((id) => id !== res.detectedTopicId)
        : pausedTopicIds;

      setMessages(fullConversation);
      setLatestChatRes(res);
      setActiveTopicId(res.detectedTopicId);
      setPausedTopicIds(nextPaused);
      setPendingTopicShift(res.topicShift);
      if (
        voiceModeRef.current === 'acompanamiento' &&
        !controller.signal.aborted &&
        res.answer.trim().length > 0
      ) {
        setActiveAudioMessageId(streamAssistantId);
        const started = speakCoachText(res.answer, {
          messageId: streamAssistantId,
          isAutoSpeak: true,
          allowServerFallback: true,
          requestServerTts: requestServerCoachTts,
        });
        if (!started) {
          setSpeechState(getCoachSpeechSnapshot());
        }
      }

      void persistCurrentThread(fullConversation, res.detectedTopicId, nextPaused);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setMessages((prev) =>
          prev.filter((m) => !(m.id === streamAssistantId && !m.content.trim()))
        );
        setErrorMsg('Consulta cancelada.');
      } else {
        setMessages((prev) =>
          prev.filter((m) => !(m.id === streamAssistantId && !m.content.trim()))
        );
        setErrorMsg(
          err instanceof Error ? err.message : 'No se pudo consultar a Alba Intelligence.'
        );
      }
    } finally {
      setLoading(false);
      setStreamingMessageId(null);
      abortRef.current = null;
    }
  };

  const handleRunCoachPlan = async (overrideGoalText?: string, resetHistory = false) => {
    const goalText = (overrideGoalText ?? inputText).trim();
    if (goalText.length < 4 || loading) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setErrorMsg('');
    setActionFeedback('');

    const baseHistory = resetHistory ? [] : planHistory;
    const nextHistory = [...baseHistory, { role: 'user' as const, content: goalText }].slice(-8);
    if (!overrideGoalText) setInputText('');

    try {
      const res = await requestHybridCoachPlan({
        userId: profile.uid,
        goalText,
        conversationHistory: baseHistory,
        knownContext: contextBundle.knownContext,
        signal: controller.signal,
      });

      setPlanHistory([
        ...nextHistory,
        { role: 'assistant', content: res.assistantMessage },
      ]);
      setLatestPlanRes(res);
      setQuestionSelections({});
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setErrorMsg('Generación cancelada.');
      } else {
        setErrorMsg(
          err instanceof Error ? err.message : 'No se pudo diseñar el programa ahora.'
        );
      }
    } finally {
      setLoading(false);
      abortRef.current = null;
    }
  };

  const handleSubmitClarifications = async () => {
    if (!latestPlanRes || latestPlanRes.missingQuestions.length === 0) return;
    const answersText = latestPlanRes.missingQuestions
      .map((q) => {
        const picked = questionSelections[q.id] || q.options[0] || '';
        return `${q.prompt} -> ${picked}`;
      })
      .join(' | ');
    await handleRunCoachPlan(answersText, false);
  };

  const handleSaveProposedProgram = async () => {
    const proposal = latestPlanRes?.validatedProposal;
    if (!proposal || proposal.blocked || proposal.program.sessions.length === 0 || busyAction) {
      return;
    }

    setBusyAction(true);
    setErrorMsg('');
    try {
      const generated = proposal.program;
      const req: ProgramGenerationRequest = {
        userId: profile.uid,
        programTitle: generated.title,
        disciplineId: generated.disciplineId,
        subTrack: generated.subTrack,
        objectiveId: generated.objectiveId,
        methodologyId: generated.methodologyId,
        periodizationModel: generated.periodization.model,
        daysPerWeek: generated.sessions.length,
        sessionDurationMin: generated.sessions[0]?.routine.estimatedMinutes || 60,
        equipment: (latestPlanRes?.memorySuggestions?.preferredEquipment?.length
          ? latestPlanRes.memorySuggestions.preferredEquipment
          : coachMemory?.preferredEquipment?.length
          ? coachMemory.preferredEquipment
          : ['gym', 'bodyweight', 'suelo']) as EquipmentCategoryId[],
        assessment: {
          selfReportedLevel: generated.capacityEvaluation.evaluatedLevel,
          maxStrictPullUps: 6,
          maxStrictPushUps: 15,
          maxStrictDips: 8,
          lSitHoldSeconds: 10,
          hollowBodySeconds: 25,
          plancheLeanSeconds: 15,
          tuckPlancheSeconds: 0,
          advTuckPlancheSeconds: 0,
          straddlePlancheSeconds: 0,
          tuckFrontLeverSeconds: 0,
          advTuckFrontLeverSeconds: 0,
          straddleFrontLeverSeconds: 0,
          wallHandstandSeconds: 15,
          freestandingHandstandSeconds: 0,
          ringSupportHoldSeconds: 15,
          weightedPullUpMaxAddedKg: 0,
          weightedDipMaxAddedKg: 0,
          wristComfortScore: 4,
          shoulderFlexionScore: 4,
          pikeCompressionScore: 3,
          limitations: (coachMemory?.jointLimitations || []) as JointLimitationFlag[],
          fatigueStatus: 'normal',
        },
      };

      const record = serializeProgramToRecord(
        profile.uid,
        req,
        generated,
        latestPlanRes?.assistantMessage
      );
      const routinesToSave = generated.sessions.map((s) => s.routine);
      await onSaveTrainingProgram(record, routinesToSave);

      if (rememberPlanContext && latestPlanRes?.memorySuggestions) {
        const memSug = latestPlanRes.memorySuggestions;
        await onSaveCoachMemory({
          preferredDiscipline: memSug.preferredDiscipline || generated.disciplineId,
          preferredEquipment:
            memSug.preferredEquipment && memSug.preferredEquipment.length > 0
              ? memSug.preferredEquipment
              : coachMemory?.preferredEquipment || [],
          jointLimitations:
            memSug.jointLimitations && memSug.jointLimitations.length > 0
              ? memSug.jointLimitations
              : coachMemory?.jointLimitations || [],
          avoidedExercises:
            memSug.avoidedExercises && memSug.avoidedExercises.length > 0
              ? memSug.avoidedExercises
              : coachMemory?.avoidedExercises || [],
          weeklyDaysPreference: generated.sessions.length,
          lastSummary: `Programa activo: ${generated.title} (${generated.disciplineId})`,
        });
      }

      setActionFeedback(
        `Programa "${generated.title}" guardado con ${routinesToSave.length} sesiones diferenciadas.`
      );
      setLatestPlanRes(null);
      setPlanHistory([]);
      setHubTab('programs');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No pudimos guardar el programa propuesto.'
      );
    } finally {
      setBusyAction(false);
    }
  };

  const handleExecuteSuggestedAction = async (action: AlbaCoachSuggestedAction) => {
    if (busyAction) return;
    setErrorMsg('');
    setActionFeedback('');

    if (action.type === 'create_program') {
      const prompt =
        typeof action.payload?.goalPrompt === 'string' && action.payload.goalPrompt
          ? action.payload.goalPrompt
          : 'Quiero crear un programa adaptado a mi nivel y equipo';
      setCoachMode('plan');
      setHubTab('coach');
      await handleRunCoachPlan(prompt, true);
      return;
    }

    if (action.type === 'open_alba_form') {
      onOpenAlbaForm();
      return;
    }

    if (action.type === 'open_scanner') {
      if (onOpenNutritionScanner) {
        onOpenNutritionScanner();
      } else {
        onGoToProgress?.();
      }
      return;
    }

    if (action.type === 'open_stats' || action.type === 'log_weight') {
      onGoToProgress?.();
      return;
    }

    if (action.type === 'open_routines') {
      const rId = typeof action.payload?.routineId === 'string' ? action.payload.routineId : '';
      if (onStartActiveRoutine && rId) {
        onStartActiveRoutine(rId);
      } else if (onGoToTraining) {
        onGoToTraining();
      } else {
        setHubTab('programs');
      }
      return;
    }

    if (action.type === 'remember_preference') {
      if (latestChatRes?.memoryConsentRequired) {
        setActionFeedback(
          'Por privacidad, los temas íntimos o médicos no se guardan en Memoria sin tu edición manual explícita.'
        );
        return;
      }
      if (latestChatRes?.memoryUpdates) {
        setBusyAction(true);
        try {
          await onSaveCoachMemory(latestChatRes.memoryUpdates);
          setActionFeedback('Preferencias deportivas guardadas en la Memoria de Alba.');
        } catch {
          setErrorMsg('No se pudo actualizar la memoria.');
        } finally {
          setBusyAction(false);
        }
      }
      return;
    }

    if (action.type === 'swap_exercise') {
      const rId = typeof action.payload?.routineId === 'string' ? action.payload.routineId : '';
      const targetName =
        typeof action.payload?.targetExerciseName === 'string'
          ? action.payload.targetExerciseName
          : '';
      const repName =
        typeof action.payload?.replacementName === 'string'
          ? action.payload.replacementName
          : '';
      if (!rId || !repName) {
        setErrorMsg('Datos insuficientes para sustituir el ejercicio.');
        return;
      }
      const routine = routines.find((r) => r.id === rId);
      if (!routine) {
        setErrorMsg('No encontramos esa rutina activa.');
        return;
      }

      setBusyAction(true);
      try {
        let swapped = false;
        const updatedExercises = routine.exercises.map((ex, idx) => {
          const matchesName =
            targetName && ex.name.toLowerCase() === targetName.toLowerCase();
          if (!swapped && (matchesName || (!targetName && idx === 0))) {
            swapped = true;
            return {
              ...ex,
              name: repName,
              restSeconds:
                typeof action.payload?.replacementRestSeconds === 'number'
                  ? action.payload.replacementRestSeconds
                  : ex.restSeconds,
              targetCapability:
                typeof action.payload?.replacementCapability === 'string'
                  ? action.payload.replacementCapability.slice(0, 60)
                  : ex.targetCapability,
              selectionReason: `Sustitución aplicada con Alba Intelligence (antes: ${ex.name})`.slice(
                0,
                140
              ),
            };
          }
          return ex;
        });

        await onUpdateRoutine({
          ...routine,
          exercises: updatedExercises,
        });
        setActionFeedback(`Ejercicio actualizado a "${repName}" en "${routine.title}".`);
      } catch {
        setErrorMsg('No se pudo guardar la sustitución en la rutina.');
      } finally {
        setBusyAction(false);
      }
      return;
    }

    if (action.type === 'apply_adaptation') {
      const progId =
        typeof action.payload?.programId === 'string'
          ? action.payload.programId
          : trainingPrograms[0]?.id || '';
      const prog = trainingPrograms.find((p) => p.id === progId);
      const adaptation = prog ? contextBundle.adaptationsByProgramId[prog.id] : undefined;
      if (!prog || !adaptation?.proposal) {
        setHubTab('programs');
        return;
      }

      setBusyAction(true);
      try {
        const applied = applyConfirmedProgramAdaptation({
          program: prog,
          routines,
          proposal: adaptation.proposal,
        });
        let existingVersions: unknown[] = [];
        try {
          existingVersions = JSON.parse(prog.versionsJson);
        } catch {
          existingVersions = [];
        }
        const nextVersions = [...(Array.isArray(existingVersions) ? existingVersions : []), applied.nextVersion];
        let nextPeriodization: string | undefined;
        try {
          const p = JSON.parse(prog.periodizationJson);
          nextPeriodization = JSON.stringify({ ...p, mesocyclePhase: applied.nextVersion.phase });
        } catch {
          nextPeriodization = undefined;
        }

        await onApplyAdaptation(
          prog.id,
          {
            status: applied.nextStatus,
            currentVersion: applied.nextVersion.version,
            versionsJson: JSON.stringify(nextVersions),
            ...(nextPeriodization ? { periodizationJson: nextPeriodization } : {}),
          },
          applied.updatedRoutines
        );
        setActionFeedback(
          `Versión v${applied.nextVersion.version} aplicada y guardada en "${prog.title}".`
        );
      } catch {
        setErrorMsg('No se pudo aplicar la adaptación del programa.');
      } finally {
        setBusyAction(false);
      }
    }
  };

  const handleSaveManualMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingMemory) return;
    setSavingMemory(true);
    setErrorMsg('');
    setActionFeedback('');
    try {
      await onSaveCoachMemory({
        preferredDiscipline: memDiscipline,
        preferredEquipment: memEquipment,
        jointLimitations: memLimitations,
        avoidedExercises: memAvoided
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 12),
        coachingNotes: memNotes.trim().slice(0, 400),
      });
      setActionFeedback('Memoria de Alba actualizada correctamente.');
    } catch {
      setErrorMsg('No se pudo guardar la Memoria de Alba.');
    } finally {
      setSavingMemory(false);
    }
  };

  const scrollOnFocus = (e: React.FocusEvent<HTMLElement>) => {
    e.currentTarget.scrollIntoView({ block: 'center', behavior: 'smooth' });
  };

  const aiAvatarState: AvatarState =
    loading || busyAction
      ? 'thinking'
      : streamingMessageId
        ? 'talking'
        : actionFeedback
          ? 'celebrating'
          : 'idle';

  return (
    <section className="bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-lg)] p-4 sm:p-6 space-y-5">
      {/* Unified Brain Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-3.5 min-w-0">
          {FEATURES.ENABLE_AI_3D_AVATAR && (
            <AiCoachAvatar3D
              state={aiAvatarState}
              className="w-20 h-20 sm:w-24 sm:h-24 shrink-0"
            />
          )}
          <div className="space-y-1 min-w-0">
            <p className="text-xs font-semibold text-[#F04E23] inline-flex items-center gap-1.5">
              <Brain className="w-4 h-4 shrink-0" />
              Alba Intelligence · Conocimiento Abierto y Ciencia del Deporte
            </p>
            <h2 className="font-display text-lg sm:text-2xl font-extrabold text-[var(--alba-ink)] tracking-tight">
              Deporte, fisiología, salud, mitos, ciencia y planificación
            </h2>
            <p className="text-xs font-mono-num text-[var(--alba-ink-muted)]">
              {logs.length} sesiones · {liftLogs.length} marcas · {nutritionLogs.length} comidas ·{' '}
              {trainingPrograms.length} programas · {coachMemory ? 'Memoria activa' : 'Sin memoria'}
            </p>
          </div>
        </div>

        {/* Unified Hub Tabs */}
        <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--alba-surface-subtle)] overflow-x-auto no-scrollbar shrink-0">
          <button
            type="button"
            onClick={() => setHubTab('coach')}
            className={`min-h-[42px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors inline-flex items-center gap-1.5 ${
              hubTab === 'coach'
                ? 'bg-white dark:bg-[#1F242C] text-[var(--alba-ink)] shadow-sm'
                : 'text-[var(--alba-ink-muted)]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-[#F04E23]" />
            Coach IA
          </button>
          <button
            type="button"
            onClick={() => setHubTab('history')}
            className={`min-h-[42px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors inline-flex items-center gap-1.5 ${
              hubTab === 'history'
                ? 'bg-white dark:bg-[#1F242C] text-[var(--alba-ink)] shadow-sm'
                : 'text-[var(--alba-ink-muted)]'
            }`}
          >
            <History className="w-3.5 h-3.5 text-[#F04E23]" />
            Historial ({coachThreads.length})
          </button>
          <button
            type="button"
            onClick={() => setHubTab('library')}
            className={`min-h-[42px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors inline-flex items-center gap-1.5 ${
              hubTab === 'library'
                ? 'bg-white dark:bg-[#1F242C] text-[var(--alba-ink)] shadow-sm'
                : 'text-[var(--alba-ink-muted)]'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5 text-[#F04E23]" />
            Biblioteca ({coachLibrary.length})
          </button>
          <button
            type="button"
            onClick={() => setHubTab('programs')}
            className={`min-h-[42px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors inline-flex items-center gap-1.5 ${
              hubTab === 'programs'
                ? 'bg-white dark:bg-[#1F242C] text-[var(--alba-ink)] shadow-sm'
                : 'text-[var(--alba-ink-muted)]'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#F04E23]" />
            Mi Programa ({trainingPrograms.length})
          </button>
          <button
            type="button"
            onClick={handleOpenMemoryTab}
            className={`min-h-[42px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors inline-flex items-center gap-1.5 ${
              hubTab === 'memory'
                ? 'bg-white dark:bg-[#1F242C] text-[var(--alba-ink)] shadow-sm'
                : 'text-[var(--alba-ink-muted)]'
            }`}
          >
            <Database className="w-3.5 h-3.5 text-[#F04E23]" />
            Memoria
          </button>
        </div>
      </div>

      {actionFeedback && (
        <div
          role="status"
          className="rounded-2xl bg-emerald-500/10 border border-emerald-500/30 px-4 py-2.5 flex items-center justify-between gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300"
        >
          <span>{actionFeedback}</span>
          <button type="button" onClick={() => setActionFeedback('')} className="underline shrink-0">
            Cerrar
          </button>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="rounded-2xl bg-red-500/10 border border-red-500/30 px-4 py-2.5 flex items-center justify-between gap-2 text-xs font-semibold text-red-600 dark:text-red-400"
        >
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg('')} className="underline shrink-0">
            Cerrar
          </button>
        </div>
      )}

      {/* TAB 1: COACH & CONVERSATIONAL PROGRAM BUILDER */}
      {hubTab === 'coach' && (
        <div className="space-y-4">
          {/* Sub-mode switcher: Consultar vs Diseñar Programa */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-xl border border-[var(--alba-hairline-strong)] p-1 bg-[var(--alba-surface-subtle)]/70">
              <button
                type="button"
                onClick={() => setCoachMode('chat')}
                className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold transition-colors ${
                  coachMode === 'chat'
                    ? 'bg-[var(--alba-ink)] text-[var(--alba-surface)]'
                    : 'text-[var(--alba-ink-muted)]'
                }`}
              >
                Consultar y ajustar
              </button>
              <button
                type="button"
                onClick={() => setCoachMode('plan')}
                className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold transition-colors ${
                  coachMode === 'plan'
                    ? 'bg-[#F04E23] text-white'
                    : 'text-[var(--alba-ink-muted)]'
                }`}
              >
                Crear programa por conversación
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {coachMode === 'chat' && messages.length > 0 && (
                <button
                  type="button"
                  onClick={startNewConversation}
                  className="min-h-[38px] px-3 rounded-xl border border-[#F04E23]/40 text-xs font-semibold text-[#F04E23] inline-flex items-center gap-1.5 hover:bg-[#F04E23]/10"
                >
                  <MessageSquarePlus className="w-3.5 h-3.5" />
                  Nueva conversación
                </button>
              )}
              <button
                type="button"
                onClick={onOpenWizard}
                className="min-h-[38px] px-3 rounded-xl border border-[var(--alba-hairline-strong)] text-xs font-semibold text-[var(--alba-ink-secondary)] hover:border-[#F04E23]/50"
              >
                Configuración manual paso a paso
              </button>
            </div>
          </div>

          {coachMode === 'chat' && (activeTopicId || pausedTopicIds.length > 0) && (
            <div className="flex flex-wrap items-center gap-2 text-xs rounded-xl bg-[var(--alba-surface-subtle)]/70 px-3 py-2 border border-[var(--alba-hairline)]">
              {activeTopicId && (
                <span className="inline-flex items-center gap-1 font-semibold text-[var(--alba-ink)]">
                  <Compass className="w-3.5 h-3.5 text-[#F04E23]" />
                  Tema activo: {getTopicLabel(activeTopicId)}
                </span>
              )}
              {pausedTopicIds.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[var(--alba-ink-muted)]">· En pausa:</span>
                  {pausedTopicIds.map((pid) => (
                    <button
                      key={pid}
                      type="button"
                      disabled={loading}
                      onClick={() => {
                        setPendingTopicShift(null);
                        void handleSendChat(`Retomemos el tema anterior de ${getTopicLabel(pid)}.`);
                      }}
                      className="px-2 py-0.5 rounded-lg border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] text-[#F04E23] font-semibold inline-flex items-center gap-1 hover:border-[#F04E23]"
                    >
                      <RotateCcw className="w-3 h-3" />
                      {getTopicLabel(pid)}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Contextual Starter Chips */}
          <div className="flex flex-wrap gap-2">
            {(coachMode === 'plan' ? PLAN_STARTERS : CHAT_STARTERS).map((starter) => (
              <button
                key={starter}
                type="button"
                disabled={loading}
                onClick={() => {
                  if (coachMode === 'plan') {
                    void handleRunCoachPlan(starter, true);
                  } else {
                    void handleSendChat(starter);
                  }
                }}
                className="text-left text-xs font-medium px-3 py-2 rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)]/70 text-[var(--alba-ink-secondary)] hover:border-[#F04E23]/50 transition-colors disabled:opacity-50 min-h-[38px]"
              >
                {starter}
              </button>
            ))}
          </div>

          {/* Prompt Bar + Abort Button */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (coachMode === 'plan') {
                void handleRunCoachPlan(undefined, planHistory.length === 0);
              } else {
                void handleSendChat();
              }
            }}
            className="flex flex-col sm:flex-row gap-2"
          >
            <input
              type="text"
              maxLength={700}
              value={inputText}
              onFocus={scrollOnFocus}
              onChange={(e) => setInputText(e.target.value)}
              placeholder={
                coachMode === 'plan'
                  ? 'Describe disciplina, objetivo, días y equipo (ej. Calistenia 4 días en parque)...'
                  : 'Pregunta sin tabúes: entrenamiento, fisiología, sexualidad, enfermedades, mitos, ciencia o hábitos...'
              }
              className="flex-1 min-h-[46px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3.5 text-xs sm:text-sm text-[var(--alba-ink)]"
            />
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleToggleVoiceMode}
                aria-pressed={voiceMode === 'acompanamiento'}
                data-testid="coach-voice-mode-toggle"
                aria-label={
                  voiceMode === 'acompanamiento'
                    ? 'Leer mis respuestas en voz alta: activado'
                    : 'Leer mis respuestas en voz alta: desactivado'
                }
                title={
                  voiceMode === 'acompanamiento'
                    ? 'Leer mis respuestas en voz alta (activado)'
                    : 'Leer mis respuestas en voz alta (desactivado)'
                }
                className={`min-h-[46px] px-2.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 transition-colors ${
                  voiceMode === 'acompanamiento'
                    ? 'border-[#F04E23]/50 bg-[#F04E23]/10 text-[#F04E23]'
                    : 'border-[var(--alba-hairline-strong)] text-[var(--alba-ink-secondary)]'
                }`}
              >
                {voiceMode === 'acompanamiento' ? (
                  <>
                    <Volume2 className="w-3.5 h-3.5" />
                    <span className="hidden md:inline">Voz activa</span>
                  </>
                ) : (
                  <>
                    <VolumeX className="w-3.5 h-3.5" />
                    <span className="hidden md:inline">Silencio</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleToggleVoiceDictation}
                aria-pressed={isListeningVoice}
                aria-label={isListeningVoice ? 'Detener dictado por voz' : 'Dictar consulta por voz (opcional)'}
                title={isListeningVoice ? 'Detener micrófono' : 'Dictado por voz opcional'}
                className={`min-h-[46px] min-w-[46px] rounded-xl border flex items-center justify-center transition-colors ${
                  isListeningVoice
                    ? 'border-[#F04E23] bg-[#F04E23]/15 text-[#F04E23]'
                    : 'border-[var(--alba-hairline-strong)] text-[var(--alba-ink-secondary)] hover:bg-[var(--alba-surface-subtle)]'
                }`}
              >
                {isListeningVoice ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>
              {loading && (
                <button
                  type="button"
                  onClick={handleCancelRequest}
                  className="min-h-[46px] px-3.5 rounded-xl border border-red-500/40 text-red-600 dark:text-red-400 text-xs font-semibold inline-flex items-center gap-1"
                >
                  <XCircle className="w-4 h-4" />
                  Cancelar
                </button>
              )}
              <button
                type="submit"
                disabled={loading || inputText.trim().length < (coachMode === 'plan' ? 4 : 3)}
                className="min-h-[46px] px-4 rounded-xl bg-[#F04E23] text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#D94017] disabled:opacity-50"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                {loading
                  ? 'Analizando...'
                  : coachMode === 'plan'
                  ? 'Diseñar plan'
                  : 'Consultar'}
              </button>
            </div>
          </form>
          {voiceNotice && (
            <p className="text-xs text-[var(--alba-ink-muted)]">
              {voiceNotice}
            </p>
          )}

          {speechState.status !== 'idle' && (
            <div
              role="region"
              aria-label="Controles de lectura de voz de Alba"
              data-testid="coach-audio-control-bar"
              data-speech-status={speechState.status}
              className={`rounded-2xl border px-3.5 py-2.5 space-y-2 ${
                speechState.status === 'error' ||
                speechState.status === 'unsupported' ||
                speechState.status === 'interrupted'
                  ? 'border-amber-500/40 bg-amber-500/10'
                  : 'border-[#F04E23]/35 bg-[#F04E23]/[0.06]'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  {speechState.status === 'preparing' || speechState.status === 'resuming' ? (
                    <Loader2 className="w-4 h-4 text-[#F04E23] animate-spin shrink-0" />
                  ) : speechState.status === 'completed' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                  ) : speechState.status === 'error' ||
                    speechState.status === 'unsupported' ||
                    speechState.status === 'interrupted' ? (
                    <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  ) : (
                    <Volume2 className="w-4 h-4 text-[#F04E23] shrink-0" />
                  )}
                  <span className="text-xs font-semibold text-[var(--alba-ink)] truncate">
                    {speechState.status === 'preparing'
                      ? 'Preparando audio...'
                      : speechState.status === 'playing'
                        ? 'Reproduciendo respuesta completa'
                        : speechState.status === 'paused'
                          ? 'Lectura en pausa'
                          : speechState.status === 'resuming'
                            ? 'Reanudando lectura...'
                            : speechState.status === 'completed'
                              ? 'Lectura completada'
                              : speechState.status === 'autoplay_blocked'
                                ? 'Reproducción automática bloqueada'
                                : speechState.status === 'interrupted'
                                  ? 'Lectura interrumpida'
                                  : speechState.status === 'unsupported'
                                    ? 'Voz no compatible en este navegador'
                                    : 'Error de reproducción de audio'}
                  </span>
                  {speechState.totalSegments > 0 && speechState.audioSource === 'speech_synthesis' && (
                    <span className="text-xs font-mono-num tabular-nums text-[var(--alba-ink-muted)]">
                      Fragmento {Math.min(speechState.currentSegmentIndex + 1, speechState.totalSegments)}/
                      {speechState.totalSegments}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {speechState.status === 'autoplay_blocked' && (
                    <button
                      type="button"
                      data-testid="coach-audio-autoplay-cta"
                      onClick={() => retryCoachAutoplay()}
                      className="min-h-[40px] px-3.5 rounded-xl bg-[#F04E23] text-white text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#D94017]"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      Tocar para reproducir
                    </button>
                  )}
                  {speechState.status === 'playing' && (
                    <button
                      type="button"
                      onClick={() => pauseCoachSpeech()}
                      aria-label="Pausar lectura"
                      className="min-h-[40px] px-3 rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] text-xs font-semibold text-[var(--alba-ink)] inline-flex items-center gap-1.5 hover:border-[#F04E23]"
                    >
                      <Pause className="w-3.5 h-3.5" />
                      Pausar
                    </button>
                  )}
                  {(speechState.status === 'paused' ||
                    speechState.status === 'interrupted' ||
                    speechState.status === 'error') && (
                    <button
                      type="button"
                      onClick={() => resumeCoachSpeech()}
                      aria-label="Reanudar lectura"
                      className="min-h-[40px] px-3 rounded-xl bg-[#F04E23] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#D94017]"
                    >
                      <Play className="w-3.5 h-3.5" />
                      Reanudar
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      stopCoachSpeech();
                      setActiveAudioMessageId(null);
                    }}
                    aria-label={
                      speechState.status === 'unsupported' || speechState.status === 'completed'
                        ? 'Cerrar aviso de audio'
                        : 'Detener lectura'
                    }
                    className="min-h-[40px] px-3 rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] text-xs font-semibold text-[var(--alba-ink-secondary)] inline-flex items-center gap-1.5 hover:text-red-500"
                  >
                    <Square className="w-3 h-3" />
                    {speechState.status === 'unsupported' || speechState.status === 'completed'
                      ? 'Cerrar'
                      : 'Detener'}
                  </button>
                </div>
              </div>
              {speechState.status !== 'unsupported' && (
                <div className="h-1.5 w-full rounded-full bg-[var(--alba-hairline)] overflow-hidden">
                  <div
                    className="h-full bg-[#F04E23] transition-all duration-300"
                    style={{ width: `${Math.max(4, Math.min(100, speechState.progressPct))}%` }}
                  />
                </div>
              )}
              {(speechState.errorMessage || speechState.platformNotice) && (
                <p className="text-xs text-[var(--alba-ink-muted)]">
                  {speechState.errorMessage || speechState.platformNotice}
                </p>
              )}
            </div>
          )}

          {/* CHAT MODE OUTPUT */}
          {coachMode === 'chat' && (messages.length > 0 || latestChatRes) && (
            <div className="space-y-3">
              {latestChatRes && (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--alba-ink-muted)]">
                    <span className="font-semibold">
                      Modo activo:{' '}
                      <strong className="text-[#111315] dark:text-zinc-200">
                        {latestChatRes.sourceMode === 'gemini_hybrid'
                          ? 'Gemini Híbrido + Validación Determinística'
                          : 'Motor Determinístico Local'}
                      </strong>
                      {' · '}
                      <span className="text-[#F04E23]">
                        {!latestChatRes.isSportsRelated
                          ? `Conocimiento abierto · ${latestChatRes.evidenceTierSummary.replace(/_/g, ' ')}`
                          : latestChatRes.guidanceMode === 'exploratory'
                          ? 'Guía exploratoria / informativa'
                          : 'Seguimiento personalizado'}
                      </span>
                    </span>
                    {typeof latestChatRes.usage?.remainingToday === 'number' && (
                      <span className="font-mono-num">
                        Consultas hoy restantes: {latestChatRes.usage.remainingToday}
                      </span>
                    )}
                  </div>
                  {latestChatRes.sourceMode === 'local_deterministic' && (
                    <div className="rounded-xl border border-amber-500/35 bg-amber-500/[0.08] px-3 py-2 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                      <span>{latestChatRes.honestNotice}</span>
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
                {messages.map((m, idx) => {
                  const prevUserPrompt =
                    messages
                      .slice(0, idx)
                      .reverse()
                      .find((x) => x.role === 'user')?.content || 'Consulta con Alba Intelligence';
                  const isSaved = Boolean(savedMessageIds[m.id]);

                  return (
                    <div
                      key={m.id}
                      className={`rounded-2xl p-3.5 text-xs sm:text-sm leading-relaxed ${
                        m.role === 'user'
                          ? 'bg-[var(--alba-ink)] text-[var(--alba-surface)] ml-6 sm:ml-12'
                          : 'bg-[var(--alba-surface-subtle)]/80 border border-[var(--alba-hairline)] text-[#111315] dark:text-zinc-100 mr-2 sm:mr-8'
                      }`}
                    >
                      {m.role === 'assistant' && (
                        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--alba-ink-muted)]">
                          <span className="font-semibold text-[#F04E23] inline-flex items-center gap-1">
                            <Compass className="w-3.5 h-3.5" />
                            {m.topicLabel || 'Alba Intelligence'}
                            {m.guidanceMode === 'exploratory' ? ' · Orientación informativa' : ''}
                          </span>
                          <div className="flex items-center gap-3">
                            {m.content && m.id !== streamingMessageId && (
                              <button
                                type="button"
                                onClick={() => handleSpeakMessage(m.id, m.content)}
                                className="inline-flex items-center gap-1 font-semibold text-[var(--alba-ink-secondary)] hover:text-[#F04E23] transition-colors"
                              >
                                {activeAudioMessageId === m.id && speechState.status === 'playing' ? (
                                  <>
                                    <Pause className="w-3.5 h-3.5 text-[#F04E23]" />
                                    Pausar audio
                                  </>
                                ) : activeAudioMessageId === m.id && speechState.status === 'paused' ? (
                                  <>
                                    <Play className="w-3.5 h-3.5 text-[#F04E23]" />
                                    Reanudar audio
                                  </>
                                ) : (
                                  <>
                                    <Volume2 className="w-3.5 h-3.5" />
                                    Escuchar
                                  </>
                                )}
                              </button>
                            )}
                            {onSaveLibraryItem && (
                              <button
                                type="button"
                                disabled={savingMessageId === m.id}
                                onClick={() => void handleSaveMessageToLibrary(m, prevUserPrompt)}
                                className={`inline-flex items-center gap-1 font-semibold transition-colors ${
                                  isSaved
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-[var(--alba-ink-secondary)] hover:text-[#F04E23]'
                                }`}
                              >
                                {isSaved ? (
                                  <>
                                    <BookmarkCheck className="w-3.5 h-3.5" />
                                    En Biblioteca
                                  </>
                                ) : (
                                  <>
                                    <Bookmark className="w-3.5 h-3.5" />
                                    Guardar en Biblioteca
                                  </>
                                )}
                              </button>
                            )}
                          </div>
                        </div>
                      )}

                      <p className="whitespace-pre-line">
                        {m.content ||
                          (m.id === streamingMessageId
                            ? 'Buscando fuentes verificadas y redactando respuesta...'
                            : '')}
                      </p>
                      {m.role === 'assistant' && m.memoryConsentRequired && (
                        <p className="mt-2 pt-2 border-t border-[var(--alba-hairline)] text-xs text-[var(--alba-ink-muted)]">
                          Privacidad activa: esta consulta no se guarda en tu historial automático ni en tu Memoria permanente.
                        </p>
                      )}
                      {m.groundedFactsUsed && m.groundedFactsUsed.length > 0 && (
                        <div className="mt-2 pt-2 border-t border-[var(--alba-hairline)] flex flex-wrap gap-1.5">
                          {m.groundedFactsUsed.map((fact) => (
                            <span
                              key={fact}
                              className="text-xs font-mono-num px-2 py-0.5 rounded-lg bg-[var(--alba-surface)] border border-[var(--alba-hairline)] text-[var(--alba-ink-secondary)]"
                            >
                              {fact}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {pendingTopicShift && (
                <div className="rounded-2xl border border-amber-500/40 bg-amber-500/[0.08] p-3.5 space-y-2.5 text-xs">
                  <p className="font-semibold text-amber-900 dark:text-amber-200">
                    {pendingTopicShift.confirmationPrompt}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => {
                        const resumePrompt = pendingTopicShift.suggestedResumePrompt;
                        setPendingTopicShift(null);
                        void handleSendChat(resumePrompt);
                      }}
                      className="min-h-[40px] px-3.5 rounded-xl bg-[#F04E23] text-white font-semibold inline-flex items-center gap-1.5 hover:bg-[#D94017]"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Retomar {pendingTopicShift.previousTopicLabel}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const nextPaused = pausedTopicIds.includes(pendingTopicShift.previousTopicId)
                          ? pausedTopicIds
                          : [...pausedTopicIds, pendingTopicShift.previousTopicId];
                        setPausedTopicIds(nextPaused);
                        setPendingTopicShift(null);
                        if (activeTopicId) {
                          void persistCurrentThread(messages, activeTopicId, nextPaused);
                        }
                        setActionFeedback(
                          `Tema "${pendingTopicShift.previousTopicLabel}" dejado en pausa. Tu rutina actual no se ha modificado.`
                        );
                      }}
                      className="min-h-[40px] px-3.5 rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] font-semibold text-[var(--alba-ink-secondary)]"
                    >
                      Dejar en pausa
                    </button>
                  </div>
                </div>
              )}

              {latestChatRes &&
                latestChatRes.isSportsRelated &&
                latestChatRes.missingDataNotices.length > 0 && (
                <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3 space-y-1 text-xs">
                  <p className="font-bold text-amber-800 dark:text-amber-300 inline-flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    Contexto actual en tu historial
                  </p>
                  <p className="text-amber-800 dark:text-amber-200">
                    {latestChatRes.missingDataNotices.join(' ')}
                  </p>
                </div>
              )}

              {latestChatRes && latestChatRes.suggestedActions.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-bold text-[var(--alba-ink)]">
                    Acciones verificadas disponibles (confirmación 1 toque)
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {latestChatRes.suggestedActions.map((act, idx) => {
                      const isMutation =
                        act.type === 'swap_exercise' ||
                        act.type === 'apply_adaptation' ||
                        act.type === 'remember_preference';
                      return (
                        <button
                          key={`${act.type}-${idx}`}
                          type="button"
                          disabled={busyAction}
                          onClick={() => void handleExecuteSuggestedAction(act)}
                          className="text-left min-h-[44px] p-3 rounded-xl border border-[#F04E23]/40 bg-[#F04E23]/[0.06] hover:bg-[#F04E23]/[0.12] transition-colors space-y-0.5 disabled:opacity-50"
                        >
                          <p className="text-xs font-bold text-[#F04E23]">
                            {isMutation ? `Confirmar: ${act.label}` : act.label}
                          </p>
                          {act.description && (
                            <p className="text-xs text-[var(--alba-ink-muted)]">
                              {act.description}
                            </p>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {latestChatRes &&
                (latestChatRes.evidenceDetails.length > 0 ||
                  latestChatRes.externalSources.length > 0) && (
                <div className="rounded-2xl border border-[var(--alba-hairline)] p-3.5 space-y-2">
                  <p className="text-xs font-bold text-[var(--alba-ink)] inline-flex items-center gap-1.5">
                    <BookOpen className="w-3.5 h-3.5 text-[#F04E23]" />
                    Evidencia científica y fuentes verificadas ({latestChatRes.evidenceTierSummary.replace(/_/g, ' ')})
                  </p>
                  <div className="space-y-2">
                    {latestChatRes.evidenceDetails.map((ev) => (
                      <div key={ev.id} className="text-xs space-y-0.5">
                        <p className="font-semibold text-[#111315] dark:text-zinc-200">
                          {ev.title} · {ev.authors} ({ev.year}) · [{ev.confidenceLevel.replace(/_/g, ' ')}]
                        </p>
                        <p className="text-[var(--alba-ink-muted)]">
                          Población: {ev.studiedPopulation}. Limitaciones: {ev.limitations}
                        </p>
                      </div>
                    ))}
                    {latestChatRes.externalSources
                      .filter((s) => /^https:\/\//i.test(s.url))
                      .map((src) => (
                        <div key={src.url} className="text-xs space-y-0.5">
                          <a
                            href={src.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-semibold text-[#F04E23] underline hover:opacity-80"
                          >
                            {src.title}
                          </a>
                          <p className="text-[var(--alba-ink-muted)]">
                            {src.publisher}
                            {src.year ? ` (${src.year})` : ''}
                          </p>
                        </div>
                      ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* FREE-FORM WORKOUT EDITABLE REVIEW CARD */}
          {freeWorkoutDraft && (
            <FreeFormWorkoutReviewCard
              draft={freeWorkoutDraft}
              modalityLabel={universalInterpretation?.modalityLabel}
              proposedMarks={universalInterpretation?.proposedMarks || []}
              engineGuidance={universalInterpretation?.engineGuidance}
              todayPlannedRoutine={todayPlannedRoutine}
              saving={savingFreeWorkout}
              savedSuccess={freeWorkoutSaved}
              saveError={freeWorkoutError}
              onChangeDraft={(next) => {
                setFreeWorkoutDraft(next);
                setFreeWorkoutSaved(false);
              }}
              onConfirmOutlierMark={(markId) => {
                setUniversalInterpretation((prev) =>
                  prev
                    ? {
                        ...prev,
                        proposedMarks: prev.proposedMarks.map((m) =>
                          m.id === markId ? { ...m, confirmedByUser: true } : m
                        ),
                      }
                    : null
                );
              }}
              onSave={() => void handleSaveFreeWorkout()}
              onDismiss={() => {
                setFreeWorkoutDraft(null);
                setUniversalInterpretation(null);
                setFreeWorkoutSaved(false);
                setFreeWorkoutError('');
              }}
            />
          )}

          {/* 3-TIER ATHLETE PERFORMANCE MARKS PANEL (EDITABLE / DELETABLE) */}
          {athleteMarks.length > 0 && (
            <AthletePerformanceMarksPanel
              marks={athleteMarks}
              onUpdateMark={(markId, patch) => {
                setAthleteMarks(updateAthletePerformanceMark(profile.uid, markId, patch));
              }}
              onDeleteMark={(markId) => {
                setAthleteMarks(deleteAthletePerformanceMark(profile.uid, markId));
              }}
            />
          )}

          {/* CONVERSATIONAL PLANNER MODE OUTPUT */}
          {coachMode === 'plan' && latestPlanRes && (
            <div className="rounded-2xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)]/60 p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#F04E23]">
                  {latestPlanRes.sourceMode === 'gemini_hybrid'
                    ? 'Propuesta Gemini + Validación Determinística'
                    : 'Motor Determinístico Local'}
                </span>
                <span className="text-xs text-[var(--alba-ink-muted)]">
                  {latestPlanRes.honestNotice}
                </span>
              </div>

              <p className="text-xs sm:text-sm text-[#111315] dark:text-zinc-100 leading-relaxed">
                {latestPlanRes.assistantMessage}
              </p>

              {/* Conditional Clarifying Questions */}
              {latestPlanRes.status === 'needs_info' && latestPlanRes.missingQuestions.length > 0 && (
                <div className="space-y-3 pt-2 border-t border-[var(--alba-hairline)]">
                  {latestPlanRes.missingQuestions.map((q) => (
                    <div key={q.id} className="space-y-2">
                      <p className="text-xs font-semibold text-[var(--alba-ink)]">
                        {q.prompt}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {q.options.map((opt) => {
                          const selected = questionSelections[q.id] === opt;
                          return (
                            <button
                              key={opt}
                              type="button"
                              onClick={() =>
                                setQuestionSelections((prev) => ({ ...prev, [q.id]: opt }))
                              }
                              className={`min-h-[42px] px-3.5 rounded-xl border text-xs font-semibold transition-colors ${
                                selected
                                  ? 'border-[#F04E23] bg-[#F04E23]/12 text-[#F04E23]'
                                  : 'border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] text-[var(--alba-ink-secondary)]'
                              }`}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => void handleSubmitClarifications()}
                    className="min-h-[44px] px-5 rounded-xl bg-[#F04E23] text-white text-xs font-semibold hover:bg-[#D94017] disabled:opacity-50"
                  >
                    {loading ? 'Validando propuesta...' : 'Confirmar datos y generar programa'}
                  </button>
                </div>
              )}

              {/* Ready Validated Hybrid Program Preview */}
              {latestPlanRes.status === 'ready' && latestPlanRes.validatedProposal && (
                <div className="space-y-4 pt-2 border-t border-[var(--alba-hairline)]">
                  <div className="space-y-1">
                    <h3 className="font-display text-base sm:text-lg font-extrabold text-[var(--alba-ink)]">
                      {latestPlanRes.validatedProposal.program.title}
                    </h3>
                    <p className="text-xs text-[var(--alba-ink-muted)]">
                      Nivel evaluado:{' '}
                      <strong className="uppercase text-[var(--alba-ink)]">
                        {latestPlanRes.validatedProposal.program.capacityEvaluation.evaluatedLevel}
                      </strong>{' '}
                      · {latestPlanRes.validatedProposal.program.methodologyLabel} ·{' '}
                      {latestPlanRes.validatedProposal.program.periodization.modelLabel}
                    </p>
                  </div>

                  {latestPlanRes.validatedProposal.repairsApplied.length > 0 && (
                    <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs space-y-1">
                      <p className="font-bold text-amber-800 dark:text-amber-300">
                        Ajustes de seguridad del validador determinístico:
                      </p>
                      <ul className="list-disc pl-4 text-amber-800 dark:text-amber-200 space-y-0.5">
                        {latestPlanRes.validatedProposal.repairsApplied.slice(0, 4).map((r, i) => (
                          <li key={i}>{r}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {latestPlanRes.validatedProposal.program.prerequisiteCheck.missingPrerequisites
                    .length > 0 && (
                    <div className="rounded-xl border border-[#F04E23]/30 bg-[#F04E23]/[0.07] p-3 text-xs space-y-1">
                      <p className="font-bold text-[#F04E23]">
                        {latestPlanRes.validatedProposal.program.prerequisiteCheck.assignedPhaseLabel}
                      </p>
                      <p className="text-[var(--alba-ink-secondary)]">
                        Pendiente:{' '}
                        {latestPlanRes.validatedProposal.program.prerequisiteCheck.missingPrerequisites.join(
                          ' · '
                        )}
                      </p>
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {latestPlanRes.validatedProposal.program.sessions.map((s) => (
                      <div
                        key={s.routine.id}
                        className="rounded-xl border border-[var(--alba-hairline)] bg-[var(--alba-surface)] p-3 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-bold text-[var(--alba-ink)]">
                            {s.routine.title}
                          </p>
                          <span className="text-xs font-mono-num text-zinc-500">
                            {s.routine.scheduledDays.join(',').toUpperCase()} ·{' '}
                            {s.routine.estimatedMinutes}m
                          </span>
                        </div>
                        <ul className="text-xs text-[var(--alba-ink-secondary)] space-y-1">
                          {s.routine.exercises.map((ex) => (
                            <li key={ex.id} className="flex justify-between gap-2">
                              <span>{ex.name}</span>
                              <span className="font-mono-num text-zinc-500 shrink-0">
                                {ex.sets}×{ex.reps}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>

                  {latestPlanRes.memorySuggestions && (
                    <label className="inline-flex items-center gap-2 text-xs text-[var(--alba-ink-secondary)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={rememberPlanContext}
                        onChange={(e) => setRememberPlanContext(e.target.checked)}
                        className="w-4 h-4 accent-[#F04E23]"
                      />
                      <span>
                        Guardar disciplina, equipamiento o molestias detectadas en la Memoria de Alba
                      </span>
                    </label>
                  )}

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      disabled={busyAction || latestPlanRes.validatedProposal.blocked}
                      onClick={() => void handleSaveProposedProgram()}
                      className="min-h-[46px] px-5 rounded-xl bg-[#F04E23] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 hover:bg-[#D94017] disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      {busyAction ? 'Guardando programa...' : 'Guardar programa y crear rutinas'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setLatestPlanRes(null);
                        setPlanHistory([]);
                      }}
                      className="min-h-[46px] px-4 rounded-xl border border-[var(--alba-hairline-strong)] text-xs font-semibold"
                    >
                      Descartar borrador
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          <p className="text-xs text-[var(--alba-ink-muted)] inline-flex items-start gap-1.5">
            <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5 text-zinc-400" />
            Orientación deportiva multidisciplinaria basada en tus registros y catálogo científico verificado. No sustituye valoración médica ni fisioterapia clínica.
          </p>
        </div>
      )}

      {/* TAB: CONVERSATION HISTORY + QUICK SEARCH */}
      {hubTab === 'history' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar en conversaciones guardadas, temas o palabras clave..."
                className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] pl-10 pr-3.5 text-xs sm:text-sm text-[var(--alba-ink)]"
              />
            </div>
            <button
              type="button"
              onClick={startNewConversation}
              className="min-h-[44px] px-4 rounded-xl bg-[#F04E23] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#D94017] shrink-0"
            >
              <MessageSquarePlus className="w-4 h-4" />
              Nueva conversación
            </button>
          </div>

          {filteredThreads.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--alba-hairline-strong)] p-6 text-center space-y-2">
              <p className="text-sm font-semibold text-[var(--alba-ink)]">
                {searchQuery
                  ? 'Sin resultados para tu búsqueda en el historial'
                  : 'Aún no tienes conversaciones guardadas'}
              </p>
              <p className="text-xs text-[var(--alba-ink-muted)]">
                Cada consulta en Alba Intelligence se guarda automáticamente aquí para que puedas retomarla cuando quieras.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredThreads.map((thread) => {
                const isEditing = renamingThreadId === thread.id;
                return (
                  <div
                    key={thread.id}
                    className="rounded-2xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)]/60 p-3.5 space-y-2"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1 space-y-1">
                        {isEditing ? (
                          <form
                            onSubmit={async (e) => {
                              e.preventDefault();
                              if (onRenameCoachThread && renameDraft.trim()) {
                                await onRenameCoachThread(thread.id, renameDraft.trim());
                                setActionFeedback('Conversación renombrada.');
                              }
                              setRenamingThreadId(null);
                            }}
                            className="flex items-center gap-2"
                          >
                            <input
                              type="text"
                              maxLength={100}
                              value={renameDraft}
                              onChange={(e) => setRenameDraft(e.target.value)}
                              className="flex-1 min-h-[38px] rounded-lg border border-[#F04E23] bg-[var(--alba-surface)] px-2.5 text-xs font-semibold"
                            />
                            <button
                              type="submit"
                              className="min-h-[38px] px-3 rounded-lg bg-[#F04E23] text-white text-xs font-semibold"
                            >
                              Guardar
                            </button>
                            <button
                              type="button"
                              onClick={() => setRenamingThreadId(null)}
                              className="min-h-[38px] px-2.5 rounded-lg border border-[var(--alba-hairline-strong)] text-xs"
                            >
                              Cancelar
                            </button>
                          </form>
                        ) : (
                          <h4 className="font-display text-sm font-bold text-[var(--alba-ink)] truncate">
                            {thread.title}
                          </h4>
                        )}

                        <p className="text-xs font-semibold text-[#F04E23]">
                          {thread.activeTopicLabel} · {thread.messagesCount} mensajes ·{' '}
                          <span className="text-[var(--alba-ink-muted)] font-normal">
                            {formatRelativeThreadTime(thread.updatedAtMs)}
                          </span>
                        </p>
                        {thread.lastMessagePreview && (
                          <p className="text-xs text-[var(--alba-ink-secondary)] line-clamp-2">
                            {thread.lastMessagePreview}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleResumeThread(thread)}
                          className="min-h-[38px] px-3 rounded-xl bg-[var(--alba-ink)] text-[var(--alba-surface)] text-xs font-semibold hover:opacity-90"
                        >
                          Retomar
                        </button>
                        {onRenameCoachThread && (
                          <button
                            type="button"
                            aria-label="Renombrar conversación"
                            onClick={() => {
                              setRenamingThreadId(thread.id);
                              setRenameDraft(thread.title);
                            }}
                            className="min-h-[38px] min-w-[38px] rounded-xl border border-[var(--alba-hairline-strong)] flex items-center justify-center text-[var(--alba-ink-secondary)] hover:border-[#F04E23]"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {onDeleteCoachThread && (
                          <button
                            type="button"
                            aria-label="Eliminar conversación"
                            onClick={async () => {
                              await onDeleteCoachThread(thread.id);
                              if (activeThreadId === thread.id) {
                                setActiveThreadId(null);
                              }
                              setActionFeedback('Conversación eliminada del historial.');
                            }}
                            className="min-h-[38px] min-w-[38px] rounded-xl border border-red-500/25 flex items-center justify-center text-red-600 dark:text-red-400 hover:bg-red-500/10"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB: LIBRARY OF RESOURCES + QUICK SEARCH */}
      {hubTab === 'library' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar guías guardadas, fichas técnicas de ejercicios o respuestas..."
                className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] pl-10 pr-3.5 text-xs sm:text-sm text-[var(--alba-ink)]"
              />
            </div>

            <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--alba-surface-subtle)] overflow-x-auto no-scrollbar shrink-0">
              {(
                [
                  { id: 'all', label: 'Todo' },
                  { id: 'coach_qa', label: 'Respuestas IA' },
                  { id: 'exercise_guide', label: 'Fichas técnicas' },
                  { id: 'topic_note', label: 'Notas' },
                ] as const
              ).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setLibraryKindFilter(cat.id)}
                  className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                    libraryKindFilter === cat.id
                      ? 'bg-white dark:bg-[#1F242C] text-[var(--alba-ink)] shadow-sm'
                      : 'text-[var(--alba-ink-muted)]'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          {filteredLibrary.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--alba-hairline-strong)] p-6 text-center space-y-2">
              <p className="text-sm font-semibold text-[var(--alba-ink)]">
                {searchQuery
                  ? 'No encontramos recursos que coincidan con tu búsqueda'
                  : 'Tu Biblioteca está lista para guardar recursos'}
              </p>
              <p className="text-xs text-[var(--alba-ink-muted)]">
                Usa el botón «Guardar en Biblioteca» en cualquier respuesta de Alba o en las Fichas Técnicas Biomecánicas de tus ejercicios.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredLibrary.map((item) => {
                const isExpanded = expandedLibraryId === item.id;
                return (
                  <div
                    key={item.id}
                    className="rounded-2xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)]/60 p-3.5 space-y-2"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                          <span className="text-[#F04E23]">
                            {item.kind === 'exercise_guide'
                              ? 'Ficha técnica'
                              : item.kind === 'topic_note'
                              ? 'Nota de tema'
                              : 'Respuesta Alba'}
                          </span>
                          <span className="text-[var(--alba-ink-muted)]">
                            · {item.topicLabel}
                          </span>
                          {item.pinned && (
                            <span className="text-amber-600 dark:text-amber-400">· Fijado</span>
                          )}
                        </div>
                        <h4 className="font-display text-sm font-bold text-[var(--alba-ink)]">
                          {item.title}
                        </h4>
                        <p className="text-xs text-[var(--alba-ink-secondary)]">
                          {item.summary}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setExpandedLibraryId(isExpanded ? null : item.id)}
                          className="min-h-[38px] px-3 rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] text-xs font-semibold"
                        >
                          {isExpanded ? 'Ocultar' : 'Leer'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setCoachMode('chat');
                            setHubTab('coach');
                            void handleSendChat(
                              item.exerciseName
                                ? `Profundicemos en la técnica y progresión de ${item.exerciseName}.`
                                : `Retomemos este recurso sobre ${item.topicLabel}: ${item.title}`
                            );
                          }}
                          className="min-h-[38px] px-3 rounded-xl bg-[#F04E23] text-white text-xs font-semibold hover:bg-[#D94017]"
                        >
                          Consultar
                        </button>
                        {onTogglePinLibraryItem && (
                          <button
                            type="button"
                            aria-label={item.pinned ? 'Desfijar recurso' : 'Fijar recurso'}
                            onClick={() => void onTogglePinLibraryItem(item.id, !item.pinned)}
                            className="min-h-[38px] min-w-[38px] rounded-xl border border-[var(--alba-hairline-strong)] flex items-center justify-center text-[var(--alba-ink-secondary)] hover:border-[#F04E23]"
                          >
                            {item.pinned ? (
                              <PinOff className="w-3.5 h-3.5 text-[#F04E23]" />
                            ) : (
                              <Pin className="w-3.5 h-3.5" />
                            )}
                          </button>
                        )}
                        {onDeleteLibraryItem && (
                          <button
                            type="button"
                            aria-label="Eliminar de Biblioteca"
                            onClick={async () => {
                              await onDeleteLibraryItem(item.id);
                              setActionFeedback('Recurso eliminado de tu Biblioteca.');
                            }}
                            className="min-h-[38px] min-w-[38px] rounded-xl border border-red-500/25 flex items-center justify-center text-red-600 dark:text-red-400 hover:bg-red-500/10"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="pt-2 border-t border-[var(--alba-hairline)] text-xs text-[var(--alba-ink-secondary)] whitespace-pre-line leading-relaxed">
                        {item.content}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: ACTIVE PROGRAMS & ADAPTATION */}
      {hubTab === 'programs' && (
        <TrainingProgramHub
          programs={trainingPrograms}
          routines={routines}
          liftLogs={liftLogs}
          attendanceLogs={logs}
          onOpenWizard={onOpenWizard}
          onUpdateRoutine={onUpdateRoutine}
          onApplyAdaptation={onApplyAdaptation}
          onDeleteProgram={onDeleteProgram}
        />
      )}

      {/* TAB 3: INSPECTABLE & EDITABLE COACH MEMORY */}
      {hubTab === 'memory' && (
        <form onSubmit={handleSaveManualMemory} className="space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm sm:text-base font-bold text-[var(--alba-ink)]">
                Memoria persistente de Alba
              </h3>
              <p className="text-[var(--alba-ink-muted)]">
                Alba recuerda aquí tus preferencias de disciplina, equipo y molestias articulares para no preguntártelo desde cero. Puedes editarlo o limpiarlo cuando quieras.
              </p>
            </div>
            {coachMemory && (
              <button
                type="button"
                onClick={async () => {
                  setSavingMemory(true);
                  try {
                    await onClearCoachMemory();
                    syncMemoryEditorFromProp(null);
                    setActionFeedback('Memoria de Alba borrada.');
                  } finally {
                    setSavingMemory(false);
                  }
                }}
                className="min-h-[40px] px-3 rounded-xl border border-red-500/30 text-red-600 dark:text-red-400 font-semibold inline-flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Limpiar memoria
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1.5">Disciplina principal preferida</label>
              <select
                value={memDiscipline}
                onChange={(e) => setMemDiscipline(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3"
              >
                <option value="">Sin preferencia fija</option>
                {ENGINE_DISCIPLINES.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold mb-1.5">
                Ejercicios que prefieres evitar (separados por coma)
              </label>
              <input
                type="text"
                value={memAvoided}
                onFocus={scrollOnFocus}
                onChange={(e) => setMemAvoided(e.target.value)}
                placeholder="Ej. Fondos profundos, Press tras nuca"
                className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="font-semibold">Equipamiento habitual</p>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(EQUIPMENT_LABELS) as EquipmentCategoryId[]).map((eq) => {
                const active = memEquipment.includes(eq);
                return (
                  <button
                    key={eq}
                    type="button"
                    onClick={() =>
                      setMemEquipment((prev) =>
                        prev.includes(eq) ? prev.filter((x) => x !== eq) : [...prev, eq]
                      )
                    }
                    className={`min-h-[38px] px-3 rounded-xl border text-xs font-semibold transition-colors ${
                      active
                        ? 'border-[#F04E23] bg-[#F04E23]/12 text-[#F04E23]'
                        : 'border-[var(--alba-hairline-strong)] text-[var(--alba-ink-secondary)]'
                    }`}
                  >
                    {EQUIPMENT_LABELS[eq]}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="font-semibold">Sensibilidad o molestias articulares</p>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(LIMITATION_LABELS) as JointLimitationFlag[]).map((lim) => {
                const active = memLimitations.includes(lim);
                return (
                  <button
                    key={lim}
                    type="button"
                    onClick={() =>
                      setMemLimitations((prev) =>
                        prev.includes(lim) ? prev.filter((x) => x !== lim) : [...prev, lim]
                      )
                    }
                    className={`min-h-[38px] px-3 rounded-xl border text-xs font-semibold transition-colors ${
                      active
                        ? 'border-amber-500 bg-amber-500/15 text-amber-800 dark:text-amber-300'
                        : 'border-[var(--alba-hairline-strong)] text-[var(--alba-ink-secondary)]'
                    }`}
                  >
                    {LIMITATION_LABELS[lim]}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block font-semibold mb-1.5">Notas de contexto para Alba</label>
            <textarea
              rows={2}
              maxLength={400}
              value={memNotes}
              onFocus={scrollOnFocus}
              onChange={(e) => setMemNotes(e.target.value)}
              placeholder="Ej. Entreno por la mañana, prefiero sesiones de 50 minutos."
              className="w-full rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] p-3"
            />
          </div>

          <button
            type="submit"
            disabled={savingMemory}
            className="min-h-[44px] px-5 rounded-xl bg-[#F04E23] text-white font-semibold hover:bg-[#D94017] disabled:opacity-50"
          >
            {savingMemory ? 'Guardando memoria...' : 'Guardar memoria'}
          </button>
        </form>
      )}
    </section>
  );
};
