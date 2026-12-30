import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  CheckCircle2,
  Clock,
  Copy,
  History,
  Layers,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import {
  CustomExerciseRecord,
  ExerciseItem,
  ExerciseLoadType,
  FitnessLevel,
  RoutineDiscipline,
  RoutineFocus,
  RoutineFolder,
  RoutineSetRow,
  SCHEMA_BOUNDS,
  WorkoutRoutine,
} from '../../types';
import {
  buildSetPrescription,
  INTENSIFICATION_TECHNIQUES,
  INTENSIFICATION_TECHNIQUES_LIST,
  isTechniqueAllowedForLevel,
  normalizeTechniqueId,
  suggestTechniquesForMethodology,
  validateSessionTechniques,
} from '../../trainingEngine/intensificationTechniques';
import { DAY_CODES, DAY_LABELS, FOCUS_LABELS } from '../../utils/fitnessUtils';
import {
  buildUnifiedExercisePickerList,
  clearRoutineDraft,
  computeMuscleBalanceSummary,
  countRoutineTotalSets,
  estimateRoutineDurationMinutes,
  METHODOLOGY_OPTIONS,
  readRoutineDraft,
  resolveRoutineLevel,
  UnifiedPickerExercise,
  writeRoutineDraft,
} from '../../utils/routineBuilderUtils';
import { ALBA_CLASSES } from '../../design/tokens';
import { analyzeRoutineWithAlbaIntelligence } from '../../utils/routineIntelligenceAdvisor';
import { Button, Card } from '../ui';
import { ExercisePickerSheet } from './ExercisePickerSheet';

export interface RoutineEditorExerciseDraft {
  id: string;
  name: string;
  muscleGroup: string;
  loadType: ExerciseLoadType;
  weightKg: number;
  restSeconds: number;
  techniqueId: string;
  supersetGroupId: string;
  tempo: string;
  notes: string;
  holdSeconds?: number;
  distanceMeters?: number;
  paceOrTarget?: string;
  videoUrl?: string;
  customExerciseId?: string;
  targetCapability?: string;
  selectionReason?: string;
  setRows: RoutineSetRow[];
}

export interface RoutineEditorModalProps {
  uid: string;
  initialRoutine: WorkoutRoutine | null;
  isNew: boolean;
  defaultLevel: FitnessLevel;
  folders: RoutineFolder[];
  customExercises: CustomExerciseRecord[];
  embedded?: boolean;
  saveLabel?: string;
  onSaveCustomExercise: (
    payload: Omit<CustomExerciseRecord, 'id' | 'userId' | 'createdAt' | 'updatedAt'> & {
      id?: string;
    }
  ) => Promise<CustomExerciseRecord>;
  onDeleteCustomExercise?: (exerciseId: string) => Promise<void>;
  onSave: (
    routine: Omit<WorkoutRoutine, 'createdAt' | 'updatedAt'>,
    isNew: boolean
  ) => Promise<void>;
  onDelete?: (routineId: string) => Promise<void>;
  onClose: () => void;
}

function buildInitialSetRows(ex?: Partial<ExerciseItem>): RoutineSetRow[] {
  if (ex?.setRows && ex.setRows.length > 0) {
    return ex.setRows.map((row, idx) => ({
      setNumber: idx + 1,
      setType: row.setType || ex.techniqueId || 'straight',
      repRange: row.repRange || ex.reps || '8-12',
      targetLoadKg: row.targetLoadKg ?? ex.weightKg ?? 0,
      ...(row.targetRpe !== undefined ? { targetRpe: row.targetRpe } : {}),
      ...(row.targetRir !== undefined ? { targetRir: row.targetRir } : {}),
      restSeconds: row.restSeconds ?? ex.restSeconds ?? 90,
      ...(row.tempo ? { tempo: row.tempo } : {}),
      ...(row.notes ? { notes: row.notes } : {}),
    }));
  }

  const count = Math.max(1, Math.min(12, Number(ex?.sets) || 3));
  const techId = normalizeTechniqueId(ex?.techniqueId || ex?.setType || 'straight');
  return Array.from({ length: count }, (_, idx) => ({
    setNumber: idx + 1,
    setType: techId,
    repRange: ex?.repRange || ex?.reps || '8-12',
    targetLoadKg: ex?.weightKg ?? 20,
    ...(ex?.targetRpe !== undefined ? { targetRpe: ex.targetRpe } : { targetRpe: 8 }),
    ...(ex?.targetRir !== undefined ? { targetRir: ex.targetRir } : { targetRir: 2 }),
    restSeconds: ex?.restSeconds ?? 90,
    ...(ex?.tempo ? { tempo: ex.tempo } : {}),
  }));
}

function toEditorExerciseDraft(ex: ExerciseItem): RoutineEditorExerciseDraft {
  return {
    id: ex.id,
    name: ex.name,
    muscleGroup: ex.muscleGroup || 'General',
    loadType: ex.loadType || 'external_load',
    weightKg: ex.weightKg ?? 0,
    restSeconds: ex.restSeconds ?? 90,
    techniqueId: normalizeTechniqueId(ex.techniqueId || ex.setType || 'straight'),
    supersetGroupId: ex.supersetGroupId || '',
    tempo: ex.tempo || '',
    notes: ex.tempoOrNotes || '',
    holdSeconds: ex.holdSeconds,
    distanceMeters: ex.distanceMeters,
    paceOrTarget: ex.paceOrTarget || '',
    videoUrl: ex.videoUrl || '',
    customExerciseId: ex.customExerciseId,
    targetCapability: ex.targetCapability || '',
    selectionReason: ex.selectionReason || '',
    setRows: buildInitialSetRows(ex),
  };
}

function fromEditorDraftToExerciseItem(draft: RoutineEditorExerciseDraft): ExerciseItem {
  const firstRow = draft.setRows[0];
  const avgRest =
    draft.setRows.length > 0
      ? Math.round(
          draft.setRows.reduce((s, r) => s + (Number(r.restSeconds) || 0), 0) /
            draft.setRows.length
        )
      : draft.restSeconds;
  const maxLoad = draft.setRows.reduce(
    (m, r) => Math.max(m, Number(r.targetLoadKg) || 0),
    draft.weightKg || 0
  );
  const cleanCapability = (draft.targetCapability || '').trim().slice(0, 60);
  const cleanSelectionReason = (draft.selectionReason || '').trim().slice(0, 140);

  return {
    id: draft.id,
    name: draft.name.trim(),
    muscleGroup: draft.muscleGroup.trim() || 'General',
    sets: Math.max(1, draft.setRows.length),
    reps: firstRow?.repRange || '8-12',
    weightKg: Math.round(maxLoad * 10) / 10,
    loadType: draft.loadType,
    restSeconds: Math.max(0, Math.min(600, avgRest)),
    ...(firstRow?.targetRpe !== undefined ? { targetRpe: firstRow.targetRpe } : {}),
    ...(firstRow?.targetRir !== undefined ? { targetRir: firstRow.targetRir } : {}),
    ...(draft.notes.trim() ? { tempoOrNotes: draft.notes.trim().slice(0, SCHEMA_BOUNDS.MAX_TEMPO_NOTES) } : {}),
    ...(draft.holdSeconds !== undefined ? { holdSeconds: draft.holdSeconds } : {}),
    ...(draft.distanceMeters !== undefined ? { distanceMeters: draft.distanceMeters } : {}),
    ...(draft.paceOrTarget?.trim() ? { paceOrTarget: draft.paceOrTarget.trim() } : {}),
    ...(draft.videoUrl?.trim() ? { videoUrl: draft.videoUrl.trim() } : {}),
    techniqueId: draft.techniqueId,
    setType: firstRow?.setType || draft.techniqueId,
    repRange: firstRow?.repRange || '8-12',
    ...(draft.supersetGroupId ? { supersetGroupId: draft.supersetGroupId } : {}),
    ...(draft.tempo.trim() ? { tempo: draft.tempo.trim() } : {}),
    ...(draft.customExerciseId ? { customExerciseId: draft.customExerciseId } : {}),
    ...(cleanCapability ? { targetCapability: cleanCapability } : {}),
    ...(cleanSelectionReason ? { selectionReason: cleanSelectionReason } : {}),
    setRows: draft.setRows.map((row, idx) => ({
      ...row,
      setNumber: idx + 1,
    })),
  };
}

interface PersistedEditorDraft {
  title: string;
  level: FitnessLevel;
  focus: RoutineFocus;
  discipline: RoutineDiscipline;
  methodologyId: string;
  folderId: string;
  scheduledDays: string[];
  notes: string;
  exercises: RoutineEditorExerciseDraft[];
}

interface RoutineVersionSnapshot {
  id: string;
  label: string;
  savedAtIso: string;
  draft: PersistedEditorDraft;
}

function readRoutineSnapshots(uid: string, draftKey: string): RoutineVersionSnapshot[] {
  try {
    const raw = window.localStorage.getItem(`alba_routine_snapshots_${uid}_${draftKey}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 8) : [];
  } catch {
    return [];
  }
}

function writeRoutineSnapshots(
  uid: string,
  draftKey: string,
  snapshots: RoutineVersionSnapshot[]
): void {
  try {
    window.localStorage.setItem(
      `alba_routine_snapshots_${uid}_${draftKey}`,
      JSON.stringify(snapshots.slice(0, 8))
    );
  } catch {
    // Ignore storage quota errors
  }
}

export const RoutineEditorModal: React.FC<RoutineEditorModalProps> = ({
  uid,
  initialRoutine,
  isNew,
  defaultLevel,
  folders,
  customExercises,
  embedded = false,
  saveLabel,
  onSaveCustomExercise,
  onDeleteCustomExercise,
  onSave,
  onDelete,
  onClose,
}) => {
  const draftKey = initialRoutine?.id || 'new';

  const [title, setTitle] = useState(initialRoutine?.title || '');
  const [level, setLevel] = useState<FitnessLevel>(
    resolveRoutineLevel(initialRoutine, defaultLevel)
  );
  const [focus, setFocus] = useState<RoutineFocus>(initialRoutine?.focus || 'hypertrophy');
  const [discipline, setDiscipline] = useState<RoutineDiscipline>(
    initialRoutine?.discipline || initialRoutine?.focus || 'hypertrophy'
  );
  const [methodologyId, setMethodologyId] = useState<string>(
    initialRoutine?.methodologyId || 'ppl'
  );
  const [folderId, setFolderId] = useState<string>(initialRoutine?.folderId || '');
  const [scheduledDays, setScheduledDays] = useState<string[]>(
    initialRoutine?.scheduledDays || ['lun', 'jue']
  );
  const [notes, setNotes] = useState<string>(initialRoutine?.notes || '');
  const [exercises, setExercises] = useState<RoutineEditorExerciseDraft[]>(() =>
    initialRoutine && initialRoutine.exercises.length > 0
      ? initialRoutine.exercises.map(toEditorExerciseDraft)
      : [
          toEditorExerciseDraft({
            id: `ex-${Date.now().toString(36)}-1`,
            name: 'Press de banca plano con barra',
            muscleGroup: 'Pecho',
            sets: 3,
            reps: '8-12',
            weightKg: 40,
            restSeconds: 120,
            loadType: 'external_load',
          }),
        ]
  );

  const [pickerOpen, setPickerOpen] = useState(false);
  const [substituteIdx, setSubstituteIdx] = useState<number | null>(null);
  const [snapshots, setSnapshots] = useState<RoutineVersionSnapshot[]>(() =>
    readRoutineSnapshots(uid, draftKey)
  );
  const [showSnapshotsPanel, setShowSnapshotsPanel] = useState(false);
  const [dismissedAdviceIds, setDismissedAdviceIds] = useState<string[]>([]);
  const [undoExercisesBackup, setUndoExercisesBackup] = useState<RoutineEditorExerciseDraft[] | null>(
    null
  );
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [draftRestoredNotice, setDraftRestoredNotice] = useState(false);
  const [manualDurationMin, setManualDurationMin] = useState<number | null>(
    initialRoutine && initialRoutine.estimatedMinutes > 0
      ? null
      : null
  );
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const unifiedLibrary = useMemo(
    () => buildUnifiedExercisePickerList(customExercises),
    [customExercises]
  );

  // Check if there's an autosaved draft when opening modal
  useEffect(() => {
    if (embedded) return;
    const savedDraft = readRoutineDraft<PersistedEditorDraft>(uid, draftKey);
    if (savedDraft && isNew && savedDraft.exercises?.length > 0 && savedDraft.title?.trim()) {
      setTitle(savedDraft.title);
      setLevel(savedDraft.level || defaultLevel);
      setFocus(savedDraft.focus || 'hypertrophy');
      setDiscipline(savedDraft.discipline || 'hypertrophy');
      setMethodologyId(savedDraft.methodologyId || 'ppl');
      setFolderId(savedDraft.folderId || '');
      setScheduledDays(savedDraft.scheduledDays || ['lun', 'jue']);
      setNotes(savedDraft.notes || '');
      setExercises(savedDraft.exercises);
      setDraftRestoredNotice(true);
    }
  }, [uid, draftKey, isNew, defaultLevel, embedded]);

  // Autosave draft in localStorage
  useEffect(() => {
    if (embedded) return;
    const timer = window.setTimeout(() => {
      writeRoutineDraft(uid, draftKey, {
        title,
        level,
        focus,
        discipline,
        methodologyId,
        folderId,
        scheduledDays,
        notes,
        exercises,
      } satisfies PersistedEditorDraft);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [
    uid,
    draftKey,
    embedded,
    title,
    level,
    focus,
    discipline,
    methodologyId,
    folderId,
    scheduledDays,
    notes,
    exercises,
  ]);

  const builtExercises = useMemo(
    () => exercises.filter((d) => d.name.trim().length > 0).map(fromEditorDraftToExerciseItem),
    [exercises]
  );

  const totalSets = useMemo(() => countRoutineTotalSets(builtExercises), [builtExercises]);
  const estimatedDurationMin = useMemo(
    () =>
      manualDurationMin ??
      estimateRoutineDurationMinutes(builtExercises, initialRoutine?.intervals),
    [manualDurationMin, builtExercises, initialRoutine?.intervals]
  );
  const balanceSummary = useMemo(
    () => computeMuscleBalanceSummary(builtExercises),
    [builtExercises]
  );

  const suggestedTechniques = useMemo(
    () => suggestTechniquesForMethodology(methodologyId, level),
    [methodologyId, level]
  );

  const sessionValidation = useMemo(
    () => validateSessionTechniques(builtExercises, level),
    [builtExercises, level]
  );

  const handleDiscardDraft = () => {
    clearRoutineDraft(uid, draftKey);
    setDraftRestoredNotice(false);
    setTitle(initialRoutine?.title || '');
    setExercises(
      initialRoutine && initialRoutine.exercises.length > 0
        ? initialRoutine.exercises.map(toEditorExerciseDraft)
        : [
            toEditorExerciseDraft({
              id: `ex-${Date.now().toString(36)}-1`,
              name: 'Sentadilla con barra',
              muscleGroup: 'Piernas',
              sets: 3,
              reps: '8-10',
              weightKg: 40,
              restSeconds: 120,
              loadType: 'external_load',
            }),
          ]
    );
  };

  const handleAddFromPicker = (picked: UnifiedPickerExercise) => {
    const newDraft: RoutineEditorExerciseDraft = {
      id: `ex-${Date.now().toString(36)}-${exercises.length + 1}`,
      name: picked.name,
      muscleGroup: picked.muscleGroup,
      loadType: picked.loadType,
      weightKg: picked.loadType === 'external_load' ? 20 : 0,
      restSeconds: picked.defaultRestSeconds,
      techniqueId: 'straight',
      supersetGroupId: '',
      tempo: '',
      notes: picked.notesHint || '',
      holdSeconds: picked.loadType === 'isometric' ? 30 : undefined,
      videoUrl: picked.videoUrl,
      customExerciseId: picked.customExerciseId,
      targetCapability: picked.muscleGroup ? `${picked.muscleGroup} · ${picked.movementPattern}`.slice(0, 60) : '',
      setRows: Array.from({ length: 3 }, (_, i) => ({
        setNumber: i + 1,
        setType: 'straight',
        repRange: picked.defaultReps || '8-12',
        targetLoadKg: picked.loadType === 'external_load' ? 20 : 0,
        targetRpe: 8,
        targetRir: 2,
        restSeconds: picked.defaultRestSeconds,
      })),
    };
    setExercises((prev) => [...prev, newDraft].slice(0, SCHEMA_BOUNDS.MAX_EXERCISES));
    setPickerOpen(false);
  };

  const duplicateExerciseInList = (idx: number) => {
    const source = exercises[idx];
    if (!source || exercises.length >= SCHEMA_BOUNDS.MAX_EXERCISES) return;
    const copy: RoutineEditorExerciseDraft = {
      ...source,
      id: `ex-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      setRows: source.setRows.map((row, rIdx) => ({ ...row, setNumber: rIdx + 1 })),
    };
    setExercises((prev) => {
      const next = [...prev];
      next.splice(idx + 1, 0, copy);
      return next.slice(0, SCHEMA_BOUNDS.MAX_EXERCISES);
    });
  };

  const moveExercise = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= exercises.length || fromIdx === toIdx) return;
    setExercises((prev) => {
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
  };

  const updateExercise = (
    idx: number,
    patch: Partial<RoutineEditorExerciseDraft>
  ) => {
    setExercises((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, ...patch } : item))
    );
  };

  const handleTechniqueChange = (idx: number, nextTechId: string) => {
    const target = exercises[idx];
    if (!target) return;
    const spec = INTENSIFICATION_TECHNIQUES[normalizeTechniqueId(nextTechId)];
    const prescription = buildSetPrescription({
      techniqueId: spec.id,
      baseSets: Math.max(1, target.setRows.length),
      repRange: target.setRows[0]?.repRange || '8-12',
      targetLoadKg: target.setRows[0]?.targetLoadKg ?? target.weightKg,
      restSeconds: target.restSeconds || 90,
      targetRpe: target.setRows[0]?.targetRpe,
    });
    const mappedRows: RoutineSetRow[] = prescription.rows.map((r) => ({
      setNumber: r.setNumber,
      setType: r.setType,
      repRange: r.targetReps,
      targetLoadKg: r.targetLoadKg,
      targetRpe: r.targetRpe,
      restSeconds: r.restSeconds,
      notes: r.note,
    }));
    updateExercise(idx, {
      techniqueId: spec.id,
      supersetGroupId: spec.usesGroup ? target.supersetGroupId || 'A' : '',
      setRows: mappedRows,
    });
  };

  const addSetRow = (exIdx: number) => {
    const target = exercises[exIdx];
    if (!target || target.setRows.length >= 20) return;
    const last = target.setRows[target.setRows.length - 1] || {
      setNumber: 1,
      setType: target.techniqueId,
      repRange: '8-12',
      targetLoadKg: target.weightKg,
      targetRpe: 8,
      targetRir: 2,
      restSeconds: target.restSeconds || 90,
    };
    updateExercise(exIdx, {
      setRows: [
        ...target.setRows,
        {
          ...last,
          setNumber: target.setRows.length + 1,
        },
      ],
    });
  };

  const copyPreviousSetRow = (exIdx: number, rowIdx: number) => {
    const target = exercises[exIdx];
    if (!target || rowIdx <= 0) return;
    const prevRow = target.setRows[rowIdx - 1];
    if (!prevRow) return;
    updateExercise(exIdx, {
      setRows: target.setRows.map((row, idx) =>
        idx === rowIdx ? { ...prevRow, setNumber: rowIdx + 1 } : row
      ),
    });
  };

  const updateSetRow = (
    exIdx: number,
    rowIdx: number,
    patch: Partial<RoutineSetRow>
  ) => {
    const target = exercises[exIdx];
    if (!target) return;
    updateExercise(exIdx, {
      setRows: target.setRows.map((row, idx) =>
        idx === rowIdx ? { ...row, ...patch } : row
      ),
    });
  };

  const removeSetRow = (exIdx: number, rowIdx: number) => {
    const target = exercises[exIdx];
    if (!target || target.setRows.length <= 1) return;
    updateExercise(exIdx, {
      setRows: target.setRows
        .filter((_, idx) => idx !== rowIdx)
        .map((row, idx) => ({ ...row, setNumber: idx + 1 })),
    });
  };

  const toggleScheduledDay = (dayCode: string) => {
    setScheduledDays((prev) =>
      prev.includes(dayCode) ? prev.filter((d) => d !== dayCode) : [...prev, dayCode]
    );
  };

  const intelligenceReport = useMemo(
    () =>
      analyzeRoutineWithAlbaIntelligence({
        exercises: exercises.map((ex) => ({
          id: ex.id,
          name: ex.name,
          muscleGroup: ex.muscleGroup,
          sets: ex.setRows.length,
          repRange: ex.setRows[0]?.repRange || '8-12',
          restSeconds: ex.setRows[0]?.restSeconds ?? ex.restSeconds ?? 90,
          techniqueId: ex.techniqueId,
          tempo: ex.tempo,
          loadType: ex.loadType,
        })),
        level,
        focus,
        discipline,
        daysPerWeek: Math.max(1, scheduledDays.length || 3),
        targetMinutes: manualDurationMin ?? 60,
        currentMethodologyId: methodologyId,
      }),
    [exercises, level, focus, discipline, scheduledDays.length, manualDurationMin, methodologyId]
  );

  const handleApplySmartPrescription = () => {
    if (exercises.length === 0) return;
    setUndoExercisesBackup(exercises.map((e) => ({ ...e, setRows: e.setRows.map((r) => ({ ...r })) })));
    const byId = new Map(intelligenceReport.prescriptions.map((p) => [p.exerciseId, p]));
    setExercises((prev) =>
      prev.map((ex) => {
        const rx = byId.get(ex.id);
        if (!rx) return ex;
        const baseLoad = ex.setRows[0]?.targetLoadKg ?? ex.weightKg ?? 0;
        const nextRows: RoutineSetRow[] = Array.from({ length: rx.recommendedSets }, (_, idx) => ({
          setNumber: idx + 1,
          setType: ex.techniqueId || rx.recommendedTechniqueId,
          repRange: rx.recommendedRepRange,
          targetLoadKg: ex.setRows[idx]?.targetLoadKg ?? baseLoad,
          targetRpe: rx.recommendedRpe,
          targetRir: rx.recommendedRir,
          restSeconds: rx.recommendedRestSeconds,
          tempo: rx.recommendedTempo,
        }));
        return {
          ...ex,
          restSeconds: rx.recommendedRestSeconds,
          tempo: rx.recommendedTempo,
          setRows: nextRows,
        };
      })
    );
  };

  const handleSaveSnapshot = () => {
    const snap: RoutineVersionSnapshot = {
      id: `snap-${Date.now().toString(36)}`,
      label: `v${snapshots.length + 1} · ${title.trim() || 'Borrador'} (${exercises.length} ej.)`,
      savedAtIso: new Date().toISOString(),
      draft: {
        title,
        level,
        focus,
        discipline,
        methodologyId,
        folderId,
        scheduledDays,
        notes,
        exercises: exercises.map((e) => ({ ...e, setRows: e.setRows.map((r) => ({ ...r })) })),
      },
    };
    const next = [snap, ...snapshots].slice(0, 8);
    setSnapshots(next);
    writeRoutineSnapshots(uid, draftKey, next);
    setShowSnapshotsPanel(true);
  };

  const handleRestoreSnapshot = (snap: RoutineVersionSnapshot) => {
    setTitle(snap.draft.title);
    setLevel(snap.draft.level);
    setFocus(snap.draft.focus);
    setDiscipline(snap.draft.discipline);
    setMethodologyId(snap.draft.methodologyId);
    setFolderId(snap.draft.folderId);
    setScheduledDays(snap.draft.scheduledDays);
    setNotes(snap.draft.notes);
    setExercises(snap.draft.exercises);
    setShowSnapshotsPanel(false);
  };

  const getSubstituteCandidates = (ex: RoutineEditorExerciseDraft): UnifiedPickerExercise[] => {
    const targetMuscle = (ex.muscleGroup || '').toLowerCase();
    const currentName = ex.name.trim().toLowerCase();
    const exactEntry = unifiedLibrary.find((u) => u.name.toLowerCase() === currentName);
    const preferredSubs = new Set((exactEntry?.substitutions || []).map((s) => s.toLowerCase()));

    return unifiedLibrary
      .filter((u) => u.name.toLowerCase() !== currentName)
      .sort((a, b) => {
        const aPref = preferredSubs.has(a.name.toLowerCase()) ? 3 : 0;
        const bPref = preferredSubs.has(b.name.toLowerCase()) ? 3 : 0;
        const aMuscle = a.muscleGroup.toLowerCase() === targetMuscle ? 2 : 0;
        const bMuscle = b.muscleGroup.toLowerCase() === targetMuscle ? 2 : 0;
        const aPat =
          exactEntry && a.movementPattern === exactEntry.movementPattern ? 1 : 0;
        const bPat =
          exactEntry && b.movementPattern === exactEntry.movementPattern ? 1 : 0;
        return bPref + bMuscle + bPat - (aPref + aMuscle + aPat);
      })
      .slice(0, 6);
  };

  const handleSubstituteExercise = (idx: number, replacement: UnifiedPickerExercise) => {
    updateExercise(idx, {
      name: replacement.name,
      muscleGroup: replacement.muscleGroup,
      loadType: replacement.loadType,
      customExerciseId: replacement.customExerciseId,
      videoUrl: replacement.videoUrl,
      notes: replacement.notesHint || exercises[idx]?.notes || '',
    });
    setSubstituteIdx(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setErrorMsg('Escribe un nombre para la rutina.');
      return;
    }
    if (builtExercises.length === 0) {
      setErrorMsg('Añade al menos un ejercicio a la rutina.');
      return;
    }
    if (!sessionValidation.valid) {
      setErrorMsg(sessionValidation.errors[0].message);
      return;
    }

    setSaving(true);
    try {
      const id = initialRoutine?.id || `rutina-${Date.now().toString(36)}`;
      await onSave(
        {
          id,
          userId: uid,
          title: cleanTitle.slice(0, SCHEMA_BOUNDS.MAX_ROUTINE_TITLE),
          focus,
          discipline,
          level,
          methodologyId,
          folderId: folderId || undefined,
          notes: notes.trim() ? notes.trim().slice(0, SCHEMA_BOUNDS.MAX_ROUTINE_NOTES) : undefined,
          archived: initialRoutine?.archived ?? false,
          phaseLabel: initialRoutine?.phaseLabel || '',
          scheduledDays,
          estimatedMinutes: estimatedDurationMin,
          ...(initialRoutine?.intervals ? { intervals: initialRoutine.intervals } : {}),
          exercises: builtExercises,
          assignedByCoach: initialRoutine?.assignedByCoach || false,
          ...(initialRoutine?.programId ? { programId: initialRoutine.programId } : {}),
        },
        isNew
      );
      clearRoutineDraft(uid, draftKey);
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'No pudimos guardar la rutina. Verifica tu conexión.'
      );
    } finally {
      setSaving(false);
    }
  };

  const scrollToEditorStep = (stepId: string) => {
    if (typeof document === 'undefined') return;
    const el = document.getElementById(stepId);
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const content = (
    <form onSubmit={handleSubmit} className="flex flex-col h-full max-h-[92vh]">
      {/* Header */}
      {!embedded && (
        <div className="px-4 sm:px-5 py-4 border-b border-[var(--alba-hairline)] flex items-center justify-between gap-3 shrink-0 bg-[var(--alba-surface)]">
          <div className="min-w-0">
            <h3 className={`font-display text-lg sm:text-xl font-extrabold truncate ${ALBA_CLASSES.textPrimary}`}>
              {isNew ? 'Nueva rutina personalizada' : `Editar · ${initialRoutine?.title || 'Rutina'}`}
            </h3>
            <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>
              Sigue los 3 pasos para configurar datos, horario y ejercicios
            </p>
          </div>
          <Button
            variant="secondary"
            size="icon"
            onClick={onClose}
            aria-label="Cerrar editor de rutina"
          >
            <X className="w-5 h-5" />
          </Button>
        </div>
      )}

      {/* Clear 3-Step Navigator Bar */}
      <nav
        aria-label="Pasos del creador de rutinas"
        className="px-4 sm:px-5 py-2.5 border-b border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] grid grid-cols-3 gap-2 shrink-0"
      >
        {(
          [
            ['editor-paso-1', '1', 'Datos'],
            ['editor-paso-2', '2', 'Horario'],
            ['editor-paso-3', '3', `Ejercicios (${exercises.length})`],
          ] as const
        ).map(([stepId, num, label]) => (
          <button
            key={stepId}
            type="button"
            onClick={() => scrollToEditorStep(stepId)}
            className={`min-h-[48px] px-2.5 rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:border-[var(--alba-accent)]/55 transition-colors min-w-0 ${ALBA_CLASSES.textPrimary}`}
          >
            <span className="w-5 h-5 rounded-full bg-[var(--alba-accent)] text-white text-xs font-mono-num font-extrabold inline-flex items-center justify-center shrink-0">
              {num}
            </span>
            <span className="truncate">{label}</span>
          </button>
        ))}
      </nav>

      {/* Scrollable Editor Body */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5 bg-[var(--alba-canvas)]">
        {draftRestoredNotice && (
          <div className="rounded-[var(--alba-radius-md)] border border-[var(--alba-accent)]/35 bg-[var(--alba-accent)]/10 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className={`font-semibold ${ALBA_CLASSES.textPrimary}`}>
              Borrador automático recuperado.
            </span>
            <button
              type="button"
              onClick={handleDiscardDraft}
              className="min-h-[48px] px-2 font-bold text-[var(--alba-accent)] underline"
            >
              Descartar borrador
            </button>
          </div>
        )}

        {/* PASO 1: Datos básicos de la rutina */}
        <Card as="section" id="editor-paso-1" padding="md" className="space-y-4">
          <div className="flex items-center gap-3">
            <span className="w-7 h-7 rounded-full bg-[var(--alba-accent)] text-white text-xs font-mono-num font-extrabold flex items-center justify-center shrink-0">
              1
            </span>
            <div className="min-w-0">
              <h4 className={`font-display text-base font-extrabold ${ALBA_CLASSES.textPrimary}`}>
                Paso 1 · Datos de la rutina
              </h4>
              <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>
                Nombre, nivel, enfoque y organización en carpetas
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="sm:col-span-2">
              <label className={`block text-xs font-semibold mb-1.5 ${ALBA_CLASSES.textMuted}`}>
                Nombre de la rutina
              </label>
              <input
                type="text"
                required
                maxLength={SCHEMA_BOUNDS.MAX_ROUTINE_TITLE}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ej. Empuje Hipertrofia — Semana A"
                className="w-full min-h-[48px] rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3.5 text-sm font-semibold text-[var(--alba-ink)]"
              />
            </div>

            <div>
              <label className={`block text-xs font-semibold mb-1.5 ${ALBA_CLASSES.textMuted}`}>
                Nivel
              </label>
              <select
                aria-label="Nivel de la rutina"
                value={level}
                onChange={(e) => setLevel(e.target.value as FitnessLevel)}
                className="w-full min-h-[48px] rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-sm text-[var(--alba-ink)]"
              >
                <option value="beginner">Principiante</option>
                <option value="intermediate">Intermedio</option>
                <option value="advanced">Avanzado</option>
              </select>
            </div>

            <div>
              <label className={`block text-xs font-semibold mb-1.5 ${ALBA_CLASSES.textMuted}`}>
                Enfoque
              </label>
              <select
                aria-label="Enfoque de la rutina"
                value={focus}
                onChange={(e) => setFocus(e.target.value as RoutineFocus)}
                className="w-full min-h-[48px] rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-sm text-[var(--alba-ink)]"
              >
                {Object.entries(FOCUS_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className={`block text-xs font-semibold mb-1.5 ${ALBA_CLASSES.textMuted}`}>
                Capa 1 · División semanal (Split)
              </label>
              <select
                aria-label="Metodología de entrenamiento"
                value={methodologyId}
                onChange={(e) => setMethodologyId(e.target.value)}
                className="w-full min-h-[48px] rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-sm text-[var(--alba-ink)]"
              >
                {METHODOLOGY_OPTIONS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
              <p className={`mt-1.5 text-xs ${ALBA_CLASSES.textMuted}`}>
                Separa el reparto semanal de la ejecución por ejercicio (series/bloques) y la periodización.
              </p>
            </div>

            <div>
              <label className={`block text-xs font-semibold mb-1.5 ${ALBA_CLASSES.textMuted}`}>
                Carpeta
              </label>
              <select
                aria-label="Carpeta de la rutina"
                value={folderId}
                onChange={(e) => setFolderId(e.target.value)}
                className="w-full min-h-[48px] rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-sm text-[var(--alba-ink)]"
              >
                <option value="">Sin carpeta</option>
                {folders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className={`block text-xs font-semibold mb-1.5 ${ALBA_CLASSES.textMuted}`}>
                Duración estimada (min)
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={SCHEMA_BOUNDS.MIN_ROUTINE_MIN}
                  max={SCHEMA_BOUNDS.MAX_ROUTINE_MIN}
                  value={estimatedDurationMin}
                  onChange={(e) => setManualDurationMin(Number(e.target.value) || null)}
                  className="w-full min-h-[48px] rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-sm font-mono-num text-[var(--alba-ink)]"
                />
                {manualDurationMin !== null && (
                  <Button
                    variant="secondary"
                    size="icon"
                    onClick={() => setManualDurationMin(null)}
                    title="Recalcular automáticamente"
                    aria-label="Recalcular duración automáticamente"
                  >
                    <RefreshCw className="w-4 h-4" />
                  </Button>
                )}
              </div>
            </div>
          </div>
        </Card>

        {/* PASO 2: Horario, notas y sugerencias */}
        <Card as="section" id="editor-paso-2" padding="md" className="space-y-4">
          <div className="flex items-center gap-3">
            <span className="w-7 h-7 rounded-full bg-[var(--alba-accent)] text-white text-xs font-mono-num font-extrabold flex items-center justify-center shrink-0">
              2
            </span>
            <div className="min-w-0">
              <h4 className={`font-display text-base font-extrabold ${ALBA_CLASSES.textPrimary}`}>
                Paso 2 · Horario y notas
              </h4>
              <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>
                Elige los días de la semana y añade notas clave para tu sesión
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <span className={`block text-xs font-semibold mb-1.5 ${ALBA_CLASSES.textMuted}`}>
                Días asignados
              </span>
              <div className="grid grid-cols-7 gap-1">
                {DAY_CODES.map((code) => {
                  const active = scheduledDays.includes(code);
                  return (
                    <button
                      key={code}
                      type="button"
                      onClick={() => toggleScheduledDay(code)}
                      className={`min-h-[48px] rounded-[var(--alba-radius-sm)] text-xs font-bold transition-colors ${
                        active
                          ? 'bg-[var(--alba-accent)] text-white'
                          : 'bg-[var(--alba-surface-subtle)] text-[var(--alba-ink-muted)] border border-[var(--alba-hairline-strong)]'
                      }`}
                    >
                      {DAY_LABELS[code]}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className={`block text-xs font-semibold mb-1.5 ${ALBA_CLASSES.textMuted}`}>
                Notas de la sesión (opcional)
              </label>
              <textarea
                rows={2}
                maxLength={SCHEMA_BOUNDS.MAX_ROUTINE_NOTES}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ej. Priorizar técnica limpia en primeros 2 compuestos, 2 RIR."
                className="w-full min-h-[76px] rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3.5 py-2.5 text-xs text-[var(--alba-ink)]"
              />
            </div>
          </div>

          {/* Alba Intelligence Live Methodology, Prescription & Audit Advisor */}
          <section
            aria-label="Análisis de Alba Intelligence"
            className="rounded-[var(--alba-radius-md)] border border-[var(--alba-accent)]/25 bg-[var(--alba-surface-subtle)] p-4 space-y-3"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1 space-y-1">
                <p className="text-xs font-semibold text-[var(--alba-accent)] inline-flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4" />
                  Análisis de Alba Intelligence · {intelligenceReport.overallScoreLabel}
                </p>
                <p className={`text-sm font-bold ${ALBA_CLASSES.textPrimary}`}>
                  Metodología sugerida: {intelligenceReport.methodology.label}{' '}
                  <span className={`text-xs font-normal ${ALBA_CLASSES.textMuted}`}>
                    ({intelligenceReport.methodology.idealDaysRange})
                  </span>
                </p>
                <p className={`text-xs leading-relaxed ${ALBA_CLASSES.textMuted}`}>
                  {intelligenceReport.methodology.reason}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {methodologyId !== intelligenceReport.methodology.methodologyId && (
                  <Button
                    variant="dark"
                    size="md"
                    onClick={() => setMethodologyId(intelligenceReport.methodology.methodologyId)}
                    className="text-xs px-3.5"
                  >
                    Aplicar {intelligenceReport.methodology.label.split(' ')[0]}
                  </Button>
                )}
                {exercises.length > 0 && (
                  <Button
                    variant="primary"
                    size="md"
                    onClick={handleApplySmartPrescription}
                    className="text-xs px-3.5"
                  >
                    Prescripción inteligente
                  </Button>
                )}
                {undoExercisesBackup && (
                  <Button
                    variant="secondary"
                    size="md"
                    onClick={() => {
                      setExercises(undoExercisesBackup);
                      setUndoExercisesBackup(null);
                    }}
                    leftIcon={<Undo2 className="w-4 h-4" />}
                    className="text-xs px-3"
                  >
                    Deshacer
                  </Button>
                )}
              </div>
            </div>

            <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>
              Alba Intelligence solo sugiere: nunca modifica tus ejercicios ni series sin tu confirmación explícita.
            </p>

            <div className={`flex flex-wrap items-center gap-x-3 gap-y-1 pt-2 border-t border-[var(--alba-hairline)] text-xs font-mono-num ${ALBA_CLASSES.textMuted}`}>
              <span>Empuje: {intelligenceReport.patternBalance.pushSets}s</span>
              <span aria-hidden="true">·</span>
              <span>Tracción: {intelligenceReport.patternBalance.pullSets}s</span>
              <span aria-hidden="true">·</span>
              <span>Pierna: {intelligenceReport.patternBalance.lowerSets}s</span>
              <span aria-hidden="true">·</span>
              <span>Core: {intelligenceReport.patternBalance.coreSets}s</span>
              <span aria-hidden="true">·</span>
              <span>~{intelligenceReport.estimatedMinutes} min</span>
            </div>

            {intelligenceReport.warnings.filter((w) => !dismissedAdviceIds.includes(w.id)).length > 0 && (
              <div className="space-y-2 pt-2 border-t border-[var(--alba-hairline)]">
                {intelligenceReport.warnings
                  .filter((w) => !dismissedAdviceIds.includes(w.id))
                  .map((w) => (
                    <div
                      key={w.id}
                      className={`flex items-start justify-between gap-2 text-xs leading-relaxed ${
                        w.severity === 'warning'
                          ? 'text-amber-700 dark:text-amber-300'
                          : ALBA_CLASSES.textMuted
                      }`}
                    >
                      <div className="flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>
                          <strong className="font-semibold">{w.title}:</strong> {w.detail}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setDismissedAdviceIds((prev) => [...prev, w.id])}
                        className="min-h-[44px] px-2 text-xs font-semibold opacity-75 hover:opacity-100 shrink-0"
                      >
                        Descartar
                      </button>
                    </div>
                  ))}
              </div>
            )}
          </section>
        </Card>

        {/* PASO 3: Ejercicios y series */}
        <Card as="section" id="editor-paso-3" padding="md" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-7 h-7 rounded-full bg-[var(--alba-accent)] text-white text-xs font-mono-num font-extrabold flex items-center justify-center shrink-0">
                3
              </span>
              <div className="min-w-0">
                <h4 className={`font-display text-base font-extrabold ${ALBA_CLASSES.textPrimary}`}>
                  Paso 3 · Ejercicios ({exercises.length}/{SCHEMA_BOUNDS.MAX_EXERCISES})
                </h4>
                <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>
                  Ordena, sustituye o agrupa tus ejercicios y define sus series
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                size="md"
                onClick={handleSaveSnapshot}
                leftIcon={<History className="w-4 h-4 text-[var(--alba-accent)]" />}
                className="text-xs px-3.5"
              >
                Guardar versión
              </Button>
              {snapshots.length > 0 && (
                <Button
                  variant="secondary"
                  size="md"
                  onClick={() => setShowSnapshotsPanel((v) => !v)}
                  className="text-xs px-3.5"
                >
                  Versiones ({snapshots.length})
                </Button>
              )}
              <Button
                variant="primary"
                size="md"
                onClick={() => setPickerOpen(true)}
                leftIcon={<Search className="w-4 h-4" />}
                className="text-xs px-4"
              >
                Añadir ejercicio
              </Button>
            </div>
          </div>

          {showSnapshotsPanel && snapshots.length > 0 && (
            <div className="rounded-[var(--alba-radius-md)] border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <p className={`text-xs font-bold ${ALBA_CLASSES.textPrimary}`}>
                  Historial de versiones guardadas
                </p>
                <button
                  type="button"
                  onClick={() => setShowSnapshotsPanel(false)}
                  className={`min-h-[44px] px-2 text-xs font-semibold ${ALBA_CLASSES.textMuted}`}
                >
                  Ocultar
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {snapshots.map((snap) => (
                  <div
                    key={snap.id}
                    className="rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline)] bg-[var(--alba-surface)] px-3 py-2 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className={`text-xs font-bold truncate ${ALBA_CLASSES.textPrimary}`}>
                        {snap.label}
                      </p>
                      <p className={`text-xs font-mono-num ${ALBA_CLASSES.textMuted}`}>
                        {new Date(snap.savedAtIso).toLocaleString()}
                      </p>
                    </div>
                    <Button
                      variant="secondary"
                      size="md"
                      onClick={() => handleRestoreSnapshot(snap)}
                      className="text-xs text-[var(--alba-accent)] px-3 shrink-0"
                    >
                      Restaurar
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          )}

        {/* Exercise Cards */}
        <div className="space-y-4">
          {exercises.map((ex, idx) => {
            const techSpec = INTENSIFICATION_TECHNIQUES[normalizeTechniqueId(ex.techniqueId)];
            const techAllowed = isTechniqueAllowedForLevel(techSpec.id, level);
            const prescription = buildSetPrescription({
              techniqueId: techSpec.id,
              baseSets: Math.max(1, ex.setRows.length),
              repRange: ex.setRows[0]?.repRange || '8-12',
              targetLoadKg: ex.setRows[0]?.targetLoadKg ?? ex.weightKg,
              restSeconds: ex.restSeconds || 90,
            });
            const hasPrevSameGroup =
              Boolean(ex.supersetGroupId) &&
              idx > 0 &&
              exercises[idx - 1].supersetGroupId === ex.supersetGroupId;

            return (
              <div
                key={ex.id}
                draggable
                onDragStart={() => setDragIndex(idx)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragIndex !== null && dragIndex !== idx) {
                    moveExercise(dragIndex, idx);
                  }
                  setDragIndex(null);
                }}
                className={`rounded-2xl border p-4 space-y-3.5 transition-colors ${
                  ex.supersetGroupId
                    ? 'border-[var(--alba-accent)]/40 bg-[var(--alba-accent)]/[0.03]'
                    : 'border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)]/50'
                }`}
              >
                {ex.supersetGroupId && !hasPrevSameGroup && (
                  <div className="flex items-center gap-2 text-xs font-bold text-[var(--alba-accent)]">
                    <Layers className="w-3.5 h-3.5" />
                    <span>
                      Bloque {ex.supersetGroupId} · {techSpec.label} (ejercicios encadenados)
                    </span>
                  </div>
                )}

                {/* Top row: Name + Group + Move/Remove */}
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono-num text-xs font-extrabold text-zinc-500 w-6">
                    #{idx + 1}
                  </span>
                  <input
                    type="text"
                    required
                    maxLength={SCHEMA_BOUNDS.MAX_EXERCISE_NAME}
                    value={ex.name}
                    onChange={(e) => updateExercise(idx, { name: e.target.value })}
                    placeholder="Nombre del ejercicio"
                    className="flex-1 min-w-[180px] min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-3 text-sm font-bold"
                  />
                  <input
                    type="text"
                    maxLength={36}
                    value={ex.muscleGroup}
                    onChange={(e) => updateExercise(idx, { muscleGroup: e.target.value })}
                    placeholder="Músculo"
                    className="w-32 min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-3 text-xs font-semibold"
                  />
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveExercise(idx, idx - 1)}
                      aria-label={`Subir ${ex.name}`}
                      className="min-h-[44px] min-w-[40px] rounded-xl border border-[var(--alba-hairline-strong)] flex items-center justify-center text-[var(--alba-ink-secondary)] disabled:opacity-35"
                    >
                      <ArrowUp className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === exercises.length - 1}
                      onClick={() => moveExercise(idx, idx + 1)}
                      aria-label={`Bajar ${ex.name}`}
                      className="min-h-[44px] min-w-[40px] rounded-xl border border-[var(--alba-hairline-strong)] flex items-center justify-center text-[var(--alba-ink-secondary)] disabled:opacity-35"
                    >
                      <ArrowDown className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setSubstituteIdx((curr) => (curr === idx ? null : idx))
                      }
                      title="Sustituir por alternativa compatible"
                      aria-label={`Sustituir ${ex.name}`}
                      className={`min-h-[44px] min-w-[40px] rounded-xl border flex items-center justify-center transition-colors ${
                        substituteIdx === idx
                          ? 'border-[var(--alba-accent)] bg-[var(--alba-accent)]/12 text-[var(--alba-accent)]'
                          : 'border-[var(--alba-hairline-strong)] text-[var(--alba-ink-secondary)] hover:text-[var(--alba-accent)]'
                      }`}
                    >
                      <ArrowLeftRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={exercises.length >= SCHEMA_BOUNDS.MAX_EXERCISES}
                      onClick={() => duplicateExerciseInList(idx)}
                      title="Duplicar ejercicio"
                      aria-label={`Duplicar ${ex.name}`}
                      className="min-h-[44px] min-w-[40px] rounded-xl border border-[var(--alba-hairline-strong)] flex items-center justify-center text-[var(--alba-ink-secondary)] hover:text-[var(--alba-accent)] disabled:opacity-35"
                    >
                      <Copy className="w-4 h-4" />
                    </button>
                    {exercises.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setExercises((prev) => prev.filter((_, i) => i !== idx))
                        }
                        aria-label={`Eliminar ${ex.name}`}
                        className="min-h-[44px] min-w-[40px] rounded-xl border border-red-500/25 flex items-center justify-center text-red-500 hover:bg-red-500/10"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                {substituteIdx === idx && (
                  <div className="rounded-xl border border-[var(--alba-accent)]/30 bg-[var(--alba-surface)] p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-[var(--alba-ink)]">
                        Sustituir «{ex.name}» conservando tus series
                      </p>
                      <button
                        type="button"
                        onClick={() => setSubstituteIdx(null)}
                        className="text-xs text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
                      >
                        Cerrar
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {getSubstituteCandidates(ex).map((cand) => (
                        <button
                          key={cand.id}
                          type="button"
                          onClick={() => handleSubstituteExercise(idx, cand)}
                          className="min-h-[44px] rounded-lg border border-[var(--alba-hairline)] px-3 py-1.5 text-left hover:border-[var(--alba-accent)] transition-colors"
                        >
                          <p className="text-xs font-bold text-[var(--alba-ink)] truncate">
                            {cand.name}
                          </p>
                          <p className="text-xs text-[var(--alba-ink-muted)] truncate">
                            {cand.muscleGroup} · {cand.equipmentLabel}
                          </p>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Objetivo al que sirve */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--alba-ink-muted)] mb-1">
                      Objetivo al que sirve (opcional)
                    </label>
                    <input
                      type="text"
                      maxLength={60}
                      aria-label={`Objetivo al que sirve para ${ex.name}`}
                      value={ex.targetCapability || ''}
                      onChange={(e) => updateExercise(idx, { targetCapability: e.target.value })}
                      placeholder="Ej. Planche · Isométrico / Fuerza espalda"
                      className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-3 text-xs font-medium text-[var(--alba-ink)]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[var(--alba-ink-muted)] mb-1">
                      Notas o criterio de progresión
                    </label>
                    <input
                      type="text"
                      maxLength={SCHEMA_BOUNDS.MAX_TEMPO_NOTES}
                      aria-label={`Notas para ${ex.name}`}
                      value={ex.notes}
                      onChange={(e) => updateExercise(idx, { notes: e.target.value })}
                      placeholder="Ej. Pausa 2s en protracción o subir +2s antes de avanzar"
                      className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-3 text-xs"
                    />
                  </div>
                </div>

                {/* Technique, Superset Grouping & Prescription Preview */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--alba-ink-muted)] mb-1">
                      Técnica de intensificación
                    </label>
                    <select
                      aria-label={`Técnica para ${ex.name}`}
                      value={ex.techniqueId}
                      onChange={(e) => handleTechniqueChange(idx, e.target.value)}
                      className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-2.5 text-xs font-semibold"
                    >
                      {suggestedTechniques.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.label}
                        </option>
                      ))}
                      {!suggestedTechniques.some((t) => t.id === ex.techniqueId) && (
                        <option value={techSpec.id}>
                          {techSpec.label} (no recomendada para {level})
                        </option>
                      )}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--alba-ink-muted)] mb-1">
                      Agrupación (Biserie / Superserie)
                    </label>
                    <select
                      aria-label={`Agrupación para ${ex.name}`}
                      value={ex.supersetGroupId}
                      onChange={(e) =>
                        updateExercise(idx, { supersetGroupId: e.target.value })
                      }
                      className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-2.5 text-xs font-semibold"
                    >
                      <option value="">Sin agrupar (serie recta)</option>
                      <option value="A">Bloque A · Superserie</option>
                      <option value="B">Bloque B · Superserie</option>
                      <option value="C">Bloque C · Circuito</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--alba-ink-muted)] mb-1">
                      Tempo base (Ej. 3-1-1-0)
                    </label>
                    <input
                      type="text"
                      maxLength={12}
                      value={ex.tempo}
                      onChange={(e) => updateExercise(idx, { tempo: e.target.value })}
                      placeholder="3-1-1-0"
                      className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] px-2.5 text-xs font-mono-num"
                    />
                  </div>
                </div>

                <p className={`text-xs ${techAllowed ? 'text-[var(--alba-ink-muted)]' : 'text-red-600 dark:text-red-400 font-semibold'}`}>
                  {techSpec.objective} · Estímulo efectivo: {prescription.effectiveSetsEstimate} series ·{' '}
                  {prescription.fatigueNote}
                </p>

                {/* Editable Set Rows */}
                <div className="space-y-2">
                  <div className="hidden sm:grid grid-cols-12 gap-2 px-1 text-xs font-semibold text-[var(--alba-ink-muted)]">
                    <span className="col-span-1">Serie</span>
                    <span className="col-span-3">Tipo</span>
                    <span className="col-span-2">Reps</span>
                    <span className="col-span-2">Carga (kg)</span>
                    <span className="col-span-1">RPE</span>
                    <span className="col-span-2">Desc (s)</span>
                    <span className="col-span-1 text-right">Acc.</span>
                  </div>

                  {ex.setRows.map((row, rowIdx) => (
                    <div
                      key={`${ex.id}-row-${rowIdx}`}
                      className="grid grid-cols-2 sm:grid-cols-12 gap-2 items-center rounded-xl bg-[var(--alba-surface)] border border-[var(--alba-hairline)] p-2"
                    >
                      <span className="sm:col-span-1 font-mono-num text-xs font-bold text-zinc-500 pl-1">
                        S{rowIdx + 1}
                      </span>

                      <select
                        aria-label={`Tipo serie ${rowIdx + 1} de ${ex.name}`}
                        value={row.setType}
                        onChange={(e) =>
                          updateSetRow(idx, rowIdx, { setType: e.target.value })
                        }
                        className="sm:col-span-3 min-h-[44px] rounded-lg border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-2 text-xs font-semibold"
                      >
                        {INTENSIFICATION_TECHNIQUES_LIST.filter(
                          (t) =>
                            isTechniqueAllowedForLevel(t.id, level) ||
                            t.id === row.setType
                        ).map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.label}
                          </option>
                        ))}
                      </select>

                      <input
                        type="text"
                        aria-label={`Repeticiones serie ${rowIdx + 1} de ${ex.name}`}
                        maxLength={20}
                        value={row.repRange}
                        onChange={(e) =>
                          updateSetRow(idx, rowIdx, { repRange: e.target.value })
                        }
                        placeholder="8-12"
                        className="sm:col-span-2 min-h-[44px] rounded-lg border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-2 text-xs font-mono-num"
                      />

                      <input
                        type="number"
                        aria-label={`Carga kg serie ${rowIdx + 1} de ${ex.name}`}
                        min={0}
                        max={500}
                        step="0.5"
                        value={row.targetLoadKg ?? 0}
                        onChange={(e) =>
                          updateSetRow(idx, rowIdx, {
                            targetLoadKg: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="sm:col-span-2 min-h-[44px] rounded-lg border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-2 text-xs font-mono-num"
                      />

                      <input
                        type="number"
                        aria-label={`RPE serie ${rowIdx + 1} de ${ex.name}`}
                        min={5}
                        max={10}
                        step="0.5"
                        value={row.targetRpe ?? ''}
                        onChange={(e) =>
                          updateSetRow(idx, rowIdx, {
                            targetRpe:
                              e.target.value === ''
                                ? undefined
                                : Math.max(5, Math.min(10, Number(e.target.value))),
                          })
                        }
                        placeholder="RPE"
                        className="sm:col-span-1 min-h-[44px] rounded-lg border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-2 text-xs font-mono-num"
                      />

                      <input
                        type="number"
                        aria-label={`Descanso segundos serie ${rowIdx + 1} de ${ex.name}`}
                        min={0}
                        max={600}
                        value={row.restSeconds}
                        onChange={(e) =>
                          updateSetRow(idx, rowIdx, {
                            restSeconds: Math.max(0, Math.min(600, Number(e.target.value) || 0)),
                          })
                        }
                        className="sm:col-span-2 min-h-[44px] rounded-lg border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-2 text-xs font-mono-num"
                      />

                      <div className="sm:col-span-1 flex items-center justify-end gap-1">
                        {rowIdx > 0 && (
                          <button
                            type="button"
                            onClick={() => copyPreviousSetRow(idx, rowIdx)}
                            title="Copiar serie anterior"
                            aria-label={`Copiar serie anterior en serie ${rowIdx + 1}`}
                            className="min-h-[44px] min-w-[32px] rounded-lg border border-[var(--alba-hairline-strong)] flex items-center justify-center text-zinc-500 hover:text-[var(--alba-accent)]"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {ex.setRows.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeSetRow(idx, rowIdx)}
                            aria-label={`Quitar serie ${rowIdx + 1}`}
                            className="min-h-[44px] min-w-[32px] rounded-lg flex items-center justify-center text-red-500 hover:bg-red-500/10"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <Button
                      variant="secondary"
                      size="md"
                      onClick={() => addSetRow(idx)}
                      leftIcon={<Plus className="w-4 h-4 text-[var(--alba-accent)]" />}
                      className="text-xs text-[var(--alba-accent)] px-3.5"
                    >
                      Añadir serie
                    </Button>
                    {ex.setRows.length > 1 && (
                      <Button
                        variant="secondary"
                        size="md"
                        onClick={() => copyPreviousSetRow(idx, ex.setRows.length - 1)}
                        leftIcon={<Copy className="w-4 h-4" />}
                        className="text-xs px-3.5"
                      >
                        Copiar serie anterior
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        </Card>

        {/* Validation Feedback */}
        {sessionValidation.errors.length > 0 && (
          <div
            role="alert"
            className="rounded-[var(--alba-radius-md)] border border-red-500/40 bg-red-500/10 p-4 space-y-1 text-xs text-red-700 dark:text-red-300"
          >
            {sessionValidation.errors.map((err, i) => (
              <p key={err.code + i} className="font-bold flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{err.message}</span>
              </p>
            ))}
          </div>
        )}

        {sessionValidation.warnings.length > 0 && (
          <div className="rounded-[var(--alba-radius-md)] border border-amber-500/35 bg-amber-500/10 p-4 space-y-1 text-xs text-amber-800 dark:text-amber-200">
            {sessionValidation.warnings.map((warn, i) => (
              <p key={warn.code + i} className="font-semibold">
                {warn.message}
              </p>
            ))}
          </div>
        )}

        {/* Live Muscle Balance Bars */}
        <Card
          as="section"
          padding="md"
          aria-label="Balance muscular en vivo"
          className="space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className={`text-xs font-extrabold uppercase tracking-wide ${ALBA_CLASSES.textPrimary}`}>
              Balance de series por grupo muscular
            </span>
            <span className="font-mono-num text-xs font-bold text-[var(--alba-accent)]">
              {totalSets} series totales · ~{estimatedDurationMin} min
            </span>
          </div>

          {balanceSummary.bars.length === 0 ? (
            <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>Añade ejercicios para calcular el balance.</p>
          ) : (
            <div className="space-y-2.5">
              {balanceSummary.bars.map((bar) => (
                <div key={bar.id} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className={`font-semibold ${ALBA_CLASSES.textPrimary}`}>
                      {bar.label}
                    </span>
                    <span className={`font-mono-num font-bold ${ALBA_CLASSES.textPrimary}`}>
                      {bar.sets} s
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-[var(--alba-surface-subtle)] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[var(--alba-accent)] transition-all"
                      style={{ width: `${bar.pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          {balanceSummary.advisories.length > 0 && (
            <div className="pt-1 space-y-1">
              {balanceSummary.advisories.map((adv, idx) => (
                <p
                  key={idx}
                  className="text-xs font-semibold text-amber-700 dark:text-amber-300 flex items-start gap-1.5"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{adv}</span>
                </p>
              ))}
            </div>
          )}
        </Card>

        {errorMsg && (
          <p role="alert" className="text-xs font-bold text-red-600 dark:text-red-400">
            {errorMsg}
          </p>
        )}
      </div>

      {/* Live Sticky Footer */}
      <div className="px-4 sm:px-5 py-3.5 border-t border-[var(--alba-hairline)] bg-[var(--alba-surface)] flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className={`flex items-center gap-3 font-mono-num text-xs font-bold ${ALBA_CLASSES.textMuted}`}>
          <span className="inline-flex items-center gap-1">
            <Clock className="w-4 h-4 text-[var(--alba-accent)]" />
            ~{estimatedDurationMin} min
          </span>
          <span aria-hidden="true">·</span>
          <span>{totalSets} series</span>
        </div>

        <div className="flex flex-wrap items-center gap-2 ml-auto">
          {!isNew && initialRoutine && onDelete && (
            <Button
              variant="danger"
              size="md"
              disabled={saving || deleting}
              onClick={async () => {
                setDeleting(true);
                try {
                  await onDelete(initialRoutine.id);
                  clearRoutineDraft(uid, draftKey);
                  onClose();
                } catch {
                  setErrorMsg('No se pudo eliminar la rutina.');
                } finally {
                  setDeleting(false);
                }
              }}
              className="text-xs"
            >
              {deleting ? 'Eliminando...' : 'Eliminar'}
            </Button>
          )}
          <Button
            type="submit"
            variant="primary"
            size="md"
            disabled={saving || !sessionValidation.valid}
            leftIcon={<CheckCircle2 className="w-4 h-4" />}
            className="text-xs sm:text-sm px-5"
          >
            {saving ? 'Guardando...' : saveLabel || 'Guardar rutina'}
          </Button>
        </div>
      </div>

      {pickerOpen && (
        <ExercisePickerSheet
          uid={uid}
          customExercises={customExercises}
          onSelectExercise={handleAddFromPicker}
          onSaveCustomExercise={onSaveCustomExercise}
          onDeleteCustomExercise={onDeleteCustomExercise}
          onClose={() => setPickerOpen(false)}
        />
      )}
    </form>
  );

  if (embedded) {
    return content;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isNew ? 'Editor de nueva rutina' : 'Editor de rutina'}
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/75 p-0 md:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div className="w-full max-w-4xl rounded-t-3xl md:rounded-3xl bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-2xl max-h-[94vh] flex flex-col overflow-hidden">
        {content}
      </div>
    </div>
  );
};
