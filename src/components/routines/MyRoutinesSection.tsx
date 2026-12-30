import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  BookOpen,
  Check,
  Copy,
  Dumbbell,
  FileDown,
  Folder,
  FolderPlus,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import {
  AttendanceLog,
  CustomExerciseRecord,
  LiftLog,
  RoutineFocus,
  RoutineFolder,
  SCHEMA_BOUNDS,
  UserProfile,
  WorkoutRoutine,
} from '../../types';
import { FOCUS_LABELS } from '../../utils/fitnessUtils';
import { recommendDailyRoutineByRecovery } from '../../utils/progressiveOverloadEngine';
import {
  buildRoutineShareUrl,
  decodeRoutineShareToken,
  getRoutineLevelBadgeLabel as resolveLevelLabel,
  resolveRoutineLevel,
  SharedRoutineSnapshot,
} from '../../utils/routineBuilderUtils';
import { buildRoutineSharePayload } from '../../utils/shareUtils';
import { ALBA_CLASSES } from '../../design/tokens';
import { DeduplicatedRoutineEntry } from '../../utils/routineCatalog';
import { Button, Card, ListItem } from '../ui';
import { ShareActionMenu } from '../ShareActionMenu';
import { RoutineCard } from './RoutineCard';

export interface MyRoutinesSectionProps {
  profile: UserProfile;
  routines: WorkoutRoutine[];
  deduplicatedRoutines: DeduplicatedRoutineEntry[];
  folders: RoutineFolder[];
  customExercises: CustomExerciseRecord[];
  liftLogs?: LiftLog[];
  logs?: AttendanceLog[];
  restDayCodes?: string[];
  loadingFolders?: boolean;
  duplicatingId: string | null;
  exportingPdf: boolean;
  onStartRoutine: (routine: WorkoutRoutine) => void;
  onOpenNewRoutine: () => void;
  onEditRoutine: (routine: WorkoutRoutine) => void;
  onOpenAiWizard: () => void;
  onOpenLibrary: () => void;
  onOpenSettings: () => void;
  onOpenProgressAndRanks?: (tab?: 'progress' | 'ranks', exerciseName?: string) => void;
  onDuplicateRoutine: (routine: WorkoutRoutine) => Promise<void>;
  onSaveRoutine: (
    routine: Omit<WorkoutRoutine, 'createdAt' | 'updatedAt'>,
    isNew: boolean
  ) => Promise<void>;
  onDeleteRoutine: (routineId: string) => Promise<void>;
  onSaveFolder: (payload: { id?: string; name: string; color?: string }) => Promise<RoutineFolder>;
  onDeleteFolder: (folderId: string) => Promise<void>;
  onExportPdf: (targetRoutines: WorkoutRoutine[]) => Promise<void>;
  onShareToCommunity?: (prefillText: string) => void;
  onShareToChat?: (prefillText: string) => void;
}

export const MyRoutinesSection: React.FC<MyRoutinesSectionProps> = ({
  profile,
  deduplicatedRoutines,
  folders,
  customExercises,
  liftLogs = [],
  logs = [],
  restDayCodes = [],
  duplicatingId,
  exportingPdf,
  onStartRoutine,
  onOpenNewRoutine,
  onEditRoutine,
  onOpenAiWizard,
  onOpenLibrary,
  onOpenSettings,
  onOpenProgressAndRanks,
  onDuplicateRoutine,
  onSaveRoutine,
  onDeleteRoutine,
  onSaveFolder,
  onDeleteFolder,
  onExportPdf,
  onShareToCommunity,
  onShareToChat,
}) => {
  const [selectedFolderId, setSelectedFolderId] = useState<'all' | 'none' | string>('all');
  const [showArchived, setShowArchived] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [focusFilter, setFocusFilter] = useState<'all' | RoutineFocus>('all');

  const dailyRecoveryRec = useMemo(
    () =>
      recommendDailyRoutineByRecovery(
        deduplicatedRoutines.map((e) => e.primary),
        logs,
        liftLogs,
        restDayCodes
      ),
    [deduplicatedRoutines, logs, liftLogs, restDayCodes]
  );

  // Folder creation / rename state
  const [folderModalOpen, setFolderModalOpen] = useState(false);
  const [editingFolder, setEditingFolder] = useState<RoutineFolder | null>(null);
  const [folderNameInput, setFolderNameInput] = useState('');
  const [folderBusy, setFolderBusy] = useState(false);
  const [folderError, setFolderError] = useState('');
  const [dragOverFolderId, setDragOverFolderId] = useState<string | null>(null);

  // Delete confirmation + Undo toast state
  const [pendingDeleteRoutine, setPendingDeleteRoutine] = useState<WorkoutRoutine | null>(null);
  const [deletingRoutine, setDeletingRoutine] = useState(false);
  const [undoToast, setUndoToast] = useState<{
    message: string;
    undoAction: () => Promise<void>;
  } | null>(null);
  const [undoBusy, setUndoBusy] = useState(false);
  const [sectionError, setSectionError] = useState('');

  // Share Modal + ?rutina=... Read-only Viewer
  const [shareModalRoutine, setShareModalRoutine] = useState<WorkoutRoutine | null>(null);
  const [copiedShareUrl, setCopiedShareUrl] = useState(false);
  const [sharedPreview, setSharedPreview] = useState<SharedRoutineSnapshot | null>(null);
  const [savingSharedCopy, setSavingSharedCopy] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const params = new URLSearchParams(window.location.search);
      const token = params.get('rutina');
      if (token) {
        const decoded = decodeRoutineShareToken(token);
        if (decoded) {
          setSharedPreview(decoded);
        }
      }
    } catch {
      // Ignore invalid URL query params
    }
  }, []);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return deduplicatedRoutines.filter((entry) => {
      const r = entry.primary;
      const isArchived = Boolean(r.archived);
      if (showArchived !== isArchived) return false;

      if (!showArchived) {
        if (selectedFolderId === 'none' && r.folderId) return false;
        if (
          selectedFolderId !== 'all' &&
          selectedFolderId !== 'none' &&
          r.folderId !== selectedFolderId
        ) {
          return false;
        }
      }

      if (focusFilter !== 'all' && r.focus !== focusFilter) return false;

      if (q) {
        const haystack = `${r.title} ${r.notes || ''} ${r.exercises
          .map((ex) => `${ex.name} ${ex.muscleGroup}`)
          .join(' ')}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [deduplicatedRoutines, showArchived, selectedFolderId, focusFilter, searchQuery]);

  const archivedCount = useMemo(
    () => deduplicatedRoutines.filter((e) => Boolean(e.primary.archived)).length,
    [deduplicatedRoutines]
  );

  const activeCount = useMemo(
    () => deduplicatedRoutines.filter((e) => !e.primary.archived).length,
    [deduplicatedRoutines]
  );

  const openCreateFolder = () => {
    setEditingFolder(null);
    setFolderNameInput('');
    setFolderError('');
    setFolderModalOpen(true);
  };

  const openRenameFolder = (folder: RoutineFolder) => {
    setEditingFolder(folder);
    setFolderNameInput(folder.name);
    setFolderError('');
    setFolderModalOpen(true);
  };

  const handleSaveFolderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = folderNameInput.trim();
    if (!cleanName) {
      setFolderError('Escribe un nombre para la carpeta.');
      return;
    }
    setFolderBusy(true);
    setFolderError('');
    try {
      const saved = await onSaveFolder({
        ...(editingFolder ? { id: editingFolder.id } : {}),
        name: cleanName.slice(0, SCHEMA_BOUNDS.MAX_FOLDER_NAME),
      });
      setFolderModalOpen(false);
      setSelectedFolderId(saved.id);
      setShowArchived(false);
    } catch (err) {
      setFolderError(
        err instanceof Error ? err.message : 'No pudimos guardar la carpeta.'
      );
    } finally {
      setFolderBusy(false);
    }
  };

  const handleDeleteSelectedFolder = async (folder: RoutineFolder) => {
    setSectionError('');
    try {
      await onDeleteFolder(folder.id);
      if (selectedFolderId === folder.id) {
        setSelectedFolderId('all');
      }
    } catch {
      setSectionError('No pudimos eliminar esa carpeta.');
    }
  };

  const handleMoveRoutineToFolder = async (routine: WorkoutRoutine, folderId: string) => {
    setSectionError('');
    try {
      await onSaveRoutine(
        {
          ...routine,
          folderId: folderId || undefined,
        },
        false
      );
    } catch {
      setSectionError('No pudimos mover la rutina de carpeta.');
    }
  };

  const handleToggleArchive = async (routine: WorkoutRoutine) => {
    setSectionError('');
    const nextArchived = !routine.archived;
    try {
      await onSaveRoutine(
        {
          ...routine,
          archived: nextArchived,
        },
        false
      );
      setUndoToast({
        message: nextArchived
          ? `"${routine.title}" archivada.`
          : `"${routine.title}" restaurada.`,
        undoAction: async () => {
          await onSaveRoutine(
            {
              ...routine,
              archived: !nextArchived,
            },
            false
          );
        },
      });
    } catch {
      setSectionError('No pudimos actualizar el estado de archivo.');
    }
  };

  const handleConfirmDeleteRoutine = async () => {
    if (!pendingDeleteRoutine || deletingRoutine) return;
    const target = pendingDeleteRoutine;
    setDeletingRoutine(true);
    setSectionError('');
    try {
      await onDeleteRoutine(target.id);
      setPendingDeleteRoutine(null);
      setUndoToast({
        message: `Rutina "${target.title}" eliminada.`,
        undoAction: async () => {
          await onSaveRoutine(target, true);
        },
      });
    } catch {
      setSectionError('No pudimos eliminar la rutina. Intenta nuevamente.');
    } finally {
      setDeletingRoutine(false);
    }
  };

  const handleCopyShareUrl = async (routine: WorkoutRoutine) => {
    const shareUrl = buildRoutineShareUrl(routine);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        setCopiedShareUrl(true);
        window.setTimeout(() => setCopiedShareUrl(false), 1800);
      }
    } catch {
      // Clipboard blocked
    }
  };

  const handleCloseSharedPreview = () => {
    setSharedPreview(null);
    if (typeof window !== 'undefined') {
      try {
        const url = new URL(window.location.href);
        if (url.searchParams.has('rutina')) {
          url.searchParams.delete('rutina');
          window.history.replaceState({}, '', url.toString());
        }
      } catch {
        // Ignore history update issues
      }
    }
  };

  const handleSaveSharedCopy = async () => {
    if (!sharedPreview || savingSharedCopy) return;
    setSavingSharedCopy(true);
    try {
      await onSaveRoutine(
        {
          id: `rutina-${Date.now().toString(36)}`,
          userId: profile.uid,
          title: `${sharedPreview.title} (Copia)`.slice(0, SCHEMA_BOUNDS.MAX_ROUTINE_TITLE),
          focus: sharedPreview.focus,
          ...(sharedPreview.discipline ? { discipline: sharedPreview.discipline } : {}),
          level: sharedPreview.level,
          notes: sharedPreview.notes,
          phaseLabel: '',
          scheduledDays: ['lun', 'jue'],
          estimatedMinutes: sharedPreview.estimatedMinutes,
          exercises: sharedPreview.exercises.map((ex, idx) => ({
            id: `ex-${Date.now().toString(36)}-${idx + 1}`,
            name: ex.name,
            muscleGroup: ex.muscleGroup,
            sets: ex.sets,
            reps: ex.reps,
            weightKg: ex.weightKg,
            restSeconds: ex.restSeconds,
            ...(ex.techniqueId ? { techniqueId: ex.techniqueId } : {}),
            ...(ex.supersetGroupId ? { supersetGroupId: ex.supersetGroupId } : {}),
          })),
          assignedByCoach: false,
        },
        true
      );
      handleCloseSharedPreview();
    } catch {
      setSectionError('No pudimos guardar una copia de la rutina compartida.');
    } finally {
      setSavingSharedCopy(false);
    }
  };

  const selectedFolderObj = folders.find((f) => f.id === selectedFolderId) || null;

  return (
    <section id="mis-rutinas" aria-label="Mis Rutinas" className="space-y-5">
      {/* Header Row: Rutinas + inline Folder/New + quick utility icons */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex items-center gap-2 min-w-0">
          <div className="min-w-0">
            <h2 className={`font-display text-2xl sm:text-[28px] font-extrabold tracking-tight leading-none ${ALBA_CLASSES.textPrimary}`}>
              Rutinas
            </h2>
            <p className={`text-xs font-mono-num mt-1 ${ALBA_CLASSES.textMuted}`}>
              {activeCount} activa{activeCount === 1 ? '' : 's'}
              {folders.length > 0 ? ` · ${folders.length} carpetas` : ''}
              {archivedCount > 0 ? ` · ${archivedCount} archivada${archivedCount === 1 ? '' : 's'}` : ''}
            </p>
          </div>

          <Button
            variant="secondary"
            size="icon"
            onClick={openCreateFolder}
            aria-label="Nueva carpeta"
            title="Nueva carpeta"
            className="sm:w-auto sm:px-3.5"
          >
            <FolderPlus className="w-4 h-4 text-[var(--alba-accent)] shrink-0" />
            <span className="hidden sm:inline text-xs font-semibold">Carpeta</span>
          </Button>

          <Button
            variant="secondary"
            size="icon"
            onClick={onOpenNewRoutine}
            aria-label="Nueva rutina"
            title="Nueva rutina"
            className="sm:w-auto sm:px-3.5"
          >
            <Plus className="w-5 h-5 text-[var(--alba-accent)] shrink-0" />
            <span className="hidden sm:inline text-xs font-semibold">Nueva</span>
          </Button>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <Button
            variant="secondary"
            size="icon"
            onClick={onOpenLibrary}
            aria-label="Biblioteca de ejercicios"
            title="Biblioteca"
            className="md:w-auto md:px-3.5"
          >
            <BookOpen className="w-4 h-4 text-[var(--alba-accent)] shrink-0" />
            <span className="hidden md:inline text-xs font-semibold">Biblioteca</span>
          </Button>

          {onOpenProgressAndRanks && (
            <Button
              variant="secondary"
              size="icon"
              onClick={() => onOpenProgressAndRanks('progress')}
              aria-label="Progreso por ejercicio y Rangos Alba"
              title="Progreso y Rangos"
              className="md:w-auto md:px-3.5"
            >
              <Trophy className="w-4 h-4 text-[var(--alba-accent)] shrink-0" />
              <span className="hidden md:inline text-xs font-semibold">Progreso</span>
            </Button>
          )}

          <Button
            variant="secondary"
            size="icon"
            onClick={onOpenSettings}
            aria-label="Ajustes de entrenamiento"
            title="Ajustes"
          >
            <SlidersHorizontal className="w-4 h-4 text-[var(--alba-ink-muted)] shrink-0" />
          </Button>
        </div>
      </div>

      {/* Flagship Full-Width CTA: Rutina personalizada con IA (Alba Orange) */}
      <button
        type="button"
        onClick={onOpenAiWizard}
        className="w-full min-h-[56px] rounded-[var(--alba-radius-md)] bg-[var(--alba-accent)] hover:bg-[var(--alba-accent-hover)] active:scale-[0.995] text-white px-4 py-3 shadow-[var(--alba-shadow-card)] flex items-center justify-between gap-3 transition-all group text-left"
      >
        <span className="inline-flex items-center gap-3 min-w-0 flex-1">
          <span className="w-10 h-10 rounded-[var(--alba-radius-sm)] bg-white/15 flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5 text-white" />
          </span>
          <span className="min-w-0">
            <span className="block font-display text-sm sm:text-base font-extrabold leading-tight">
              Rutina personalizada con IA
            </span>
            <span className="block text-xs text-white/85 mt-0.5 leading-snug truncate">
              Adaptada a tu objetivo, nivel, equipo y prioridades musculares
            </span>
          </span>
        </span>
        <span className="text-xs font-extrabold tracking-wide text-white/95 group-hover:translate-x-0.5 transition-transform shrink-0 whitespace-nowrap">
          Crear →
        </span>
      </button>

      {/* Entrenar según mi día (Recuperación muscular & fatiga) */}
      {(dailyRecoveryRec.routine || activeCount > 0) && (
        <Card as="div" padding="sm" className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
              <span className="inline-flex items-center gap-1.5 font-bold text-[var(--alba-accent)]">
                <Zap className="w-4 h-4" />
                Entrenar según mi día
              </span>
              <span className={ALBA_CLASSES.textMuted} aria-hidden="true">·</span>
              <span className={`font-semibold ${ALBA_CLASSES.textPrimary}`}>
                {dailyRecoveryRec.readinessLabel}
              </span>
            </div>
            <p className={`text-xs leading-relaxed ${ALBA_CLASSES.textMuted}`}>
              {dailyRecoveryRec.reason}
            </p>
          </div>
          {dailyRecoveryRec.routine && (
            <Button
              variant="secondary"
              size="md"
              onClick={() => onStartRoutine(dailyRecoveryRec.routine!)}
              className="text-xs text-[var(--alba-accent)] border-[var(--alba-accent)]/35 hover:bg-[var(--alba-accent)] hover:text-white shrink-0"
            >
              Iniciar recomendada
            </Button>
          )}
        </Card>
      )}

      {/* Undo Toast */}
      {undoToast && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-[var(--alba-radius-md)] border border-[var(--alba-accent)]/35 bg-[var(--alba-accent)]/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
        >
          <span className={`font-semibold ${ALBA_CLASSES.textPrimary}`}>
            {undoToast.message}
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="primary"
              size="md"
              disabled={undoBusy}
              onClick={async () => {
                setUndoBusy(true);
                try {
                  await undoToast.undoAction();
                  setUndoToast(null);
                } finally {
                  setUndoBusy(false);
                }
              }}
              leftIcon={<RotateCcw className="w-4 h-4" />}
              className="text-xs px-3.5"
            >
              {undoBusy ? 'Restaurando...' : 'Deshacer'}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setUndoToast(null)}
              aria-label="Cerrar aviso"
            >
              <X className="w-4 h-4" />
            </Button>
          </div>
        </div>
      )}

      {sectionError && (
        <div
          role="alert"
          className="rounded-[var(--alba-radius-md)] border border-red-500/35 bg-red-500/10 px-4 py-3 flex items-center justify-between gap-2 text-xs font-semibold text-red-600 dark:text-red-400"
        >
          <span>{sectionError}</span>
          <button type="button" onClick={() => setSectionError('')} className="underline min-h-[48px] px-2">
            Cerrar
          </button>
        </div>
      )}

      {/* Simple Search & Filter Card */}
      <Card as="div" padding="sm" className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div className="sm:col-span-2 relative">
            <Search className="w-4 h-4 text-[var(--alba-ink-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              aria-label="Buscar en Mis Rutinas"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar rutina por nombre o ejercicio..."
              className="w-full min-h-[48px] rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] pl-10 pr-10 text-sm text-[var(--alba-ink)] placeholder:text-[var(--alba-ink-muted)]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Limpiar búsqueda"
                className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] flex items-center justify-center text-[var(--alba-ink-muted)] hover:text-[var(--alba-ink)]"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <select
              aria-label="Filtrar rutinas por enfoque"
              value={focusFilter}
              onChange={(e) => setFocusFilter(e.target.value as 'all' | RoutineFocus)}
              className="flex-1 min-w-0 min-h-[48px] rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs font-bold text-[var(--alba-ink)]"
            >
              <option value="all">Todos los enfoques</option>
              {Object.entries(FOCUS_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>

            {filteredEntries.length > 0 && (
              <Button
                variant="secondary"
                size="md"
                disabled={exportingPdf}
                onClick={() => void onExportPdf(filteredEntries.map((e) => e.primary))}
                title="Exportar rutinas visibles a PDF"
                aria-label="Exportar rutinas visibles a PDF"
                leftIcon={<FileDown className="w-4 h-4 text-[var(--alba-accent)]" />}
                className="text-xs px-3.5 shrink-0"
              >
                <span className="hidden md:inline">PDF</span>
              </Button>
            )}
          </div>
        </div>

        {/* Folders Strip (with drag-to-move dropzones) + Archive Switch */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pt-1">
          <button
            type="button"
            onClick={() => {
              setShowArchived(false);
              setSelectedFolderId('all');
            }}
            className={`min-h-[48px] px-3.5 rounded-[var(--alba-radius-sm)] border text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
              !showArchived && selectedFolderId === 'all'
                ? 'bg-[var(--alba-accent)] border-[var(--alba-accent)] text-white'
                : 'border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] text-[var(--alba-ink)]'
            }`}
          >
            Todas ({activeCount})
          </button>

          <button
            type="button"
            onDragOver={(e) => {
              e.preventDefault();
              setDragOverFolderId('none');
            }}
            onDragLeave={() => setDragOverFolderId(null)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOverFolderId(null);
              const routineId = e.dataTransfer.getData('text/plain');
              const found = deduplicatedRoutines.find((r) => r.primary.id === routineId)?.primary;
              if (found) void handleMoveRoutineToFolder(found, '');
            }}
            onClick={() => {
              setShowArchived(false);
              setSelectedFolderId('none');
            }}
            className={`min-h-[48px] px-3.5 rounded-[var(--alba-radius-sm)] border text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
              dragOverFolderId === 'none'
                ? 'border-[var(--alba-accent)] ring-2 ring-[var(--alba-accent)]/40'
                : !showArchived && selectedFolderId === 'none'
                ? 'bg-[var(--alba-accent)] border-[var(--alba-accent)] text-white'
                : 'border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] text-[var(--alba-ink)]'
            }`}
          >
            Sin carpeta
          </button>

          {folders.map((folder) => {
            const isSelected = !showArchived && selectedFolderId === folder.id;
            return (
              <button
                key={folder.id}
                type="button"
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverFolderId(folder.id);
                }}
                onDragLeave={() => setDragOverFolderId(null)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOverFolderId(null);
                  const routineId = e.dataTransfer.getData('text/plain');
                  const found = deduplicatedRoutines.find(
                    (r) => r.primary.id === routineId
                  )?.primary;
                  if (found) void handleMoveRoutineToFolder(found, folder.id);
                }}
                onClick={() => {
                  setShowArchived(false);
                  setSelectedFolderId(folder.id);
                }}
                className={`min-h-[48px] px-3.5 rounded-[var(--alba-radius-sm)] border text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                  dragOverFolderId === folder.id
                    ? 'border-[var(--alba-accent)] ring-2 ring-[var(--alba-accent)]/40'
                    : isSelected
                    ? 'bg-[var(--alba-accent)] border-[var(--alba-accent)] text-white'
                    : 'border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] text-[var(--alba-ink)]'
                }`}
              >
                <Folder className="w-4 h-4" />
                <span>{folder.name}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setShowArchived((prev) => !prev)}
            className={`min-h-[48px] px-3.5 rounded-[var(--alba-radius-sm)] border text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ml-auto transition-colors ${
              showArchived
                ? 'bg-[var(--alba-ink)] text-[var(--alba-canvas)] border-transparent'
                : 'border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] text-[var(--alba-ink-muted)]'
            }`}
          >
            <Archive className="w-4 h-4" />
            <span>Archivadas ({archivedCount})</span>
          </button>
        </div>

        {/* Selected Folder Management Strip */}
        {!showArchived && selectedFolderObj && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)] px-3.5 py-2.5 text-xs">
            <span className={`font-semibold ${ALBA_CLASSES.textMuted}`}>
              Carpeta activa: <strong className={ALBA_CLASSES.textPrimary}>{selectedFolderObj.name}</strong> · Arrastra cualquier tarjeta aquí para moverla.
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                size="md"
                onClick={() => openRenameFolder(selectedFolderObj)}
                leftIcon={<Pencil className="w-3.5 h-3.5" />}
                className="text-xs px-3"
              >
                Renombrar
              </Button>
              <Button
                variant="danger"
                size="md"
                onClick={() => void handleDeleteSelectedFolder(selectedFolderObj)}
                leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                className="text-xs px-3"
              >
                Eliminar carpeta
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* Routines Grid or Empty State */}
      {filteredEntries.length === 0 ? (
        <Card as="div" padding="lg" className="border-dashed text-center space-y-4">
          <Dumbbell className={`w-10 h-10 mx-auto ${ALBA_CLASSES.textMuted}`} />
          <h3 className={`font-display text-lg font-bold ${ALBA_CLASSES.textPrimary}`}>
            {showArchived
              ? 'No tienes rutinas archivadas'
              : searchQuery || focusFilter !== 'all' || selectedFolderId !== 'all'
              ? 'Ninguna rutina coincide con tu filtro'
              : 'Aún no tienes rutinas creadas'}
          </h3>
          <p className={`text-xs max-w-md mx-auto leading-relaxed ${ALBA_CLASSES.textMuted}`}>
            {showArchived
              ? 'Cuando archives una rutina desde su menú de opciones aparecerá aquí para restaurarla cuando quieras.'
              : 'Crea tu primera rutina personalizada manualmente o deja que Alba IA la diseñe según tu objetivo.'}
          </p>
          <div className="flex flex-wrap justify-center gap-2 pt-2">
            {(searchQuery || focusFilter !== 'all' || selectedFolderId !== 'all' || showArchived) && (
              <Button
                variant="secondary"
                size="md"
                onClick={() => {
                  setSearchQuery('');
                  setFocusFilter('all');
                  setSelectedFolderId('all');
                  setShowArchived(false);
                }}
                className="text-xs"
              >
                Ver todas las rutinas
              </Button>
            )}
            <Button
              variant="primary"
              size="md"
              onClick={onOpenNewRoutine}
              className="text-xs"
            >
              Nueva rutina
            </Button>
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredEntries.map((entry) => (
            <RoutineCard
              key={entry.primary.id}
              routine={entry.primary}
              fallbackLevel={profile.level}
              folders={folders}
              customExercises={customExercises}
              exactCopyCount={entry.exactCopyCount}
              variantCount={entry.variantRoutines.length}
              duplicating={duplicatingId === entry.primary.id}
              onStart={onStartRoutine}
              onEdit={onEditRoutine}
              onDuplicate={(r) => void onDuplicateRoutine(r)}
              onMoveToFolder={(r, fId) => void handleMoveRoutineToFolder(r, fId)}
              onShare={(r) => {
                setCopiedShareUrl(false);
                setShareModalRoutine(r);
              }}
              onExportPdf={(r) => void onExportPdf([r])}
              onToggleArchive={(r) => void handleToggleArchive(r)}
              onRequestDelete={(r) => setPendingDeleteRoutine(r)}
              onViewExerciseProgress={
                onOpenProgressAndRanks
                  ? (exerciseName) => onOpenProgressAndRanks('progress', exerciseName)
                  : undefined
              }
            />
          ))}
        </div>
      )}

      {/* Folder Create / Rename Modal */}
      {folderModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editingFolder ? 'Renombrar carpeta' : 'Nueva carpeta'}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget && !folderBusy) setFolderModalOpen(false);
          }}
        >
          <Card as="div" padding="md" className="w-full max-w-md shadow-2xl">
            <form onSubmit={handleSaveFolderSubmit} className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className={`font-display text-lg font-extrabold ${ALBA_CLASSES.textPrimary}`}>
                  {editingFolder ? 'Renombrar carpeta' : 'Nueva carpeta'}
                </h3>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setFolderModalOpen(false)}
                  aria-label="Cerrar modal de carpeta"
                >
                  <X className="w-5 h-5" />
                </Button>
              </div>

              <div>
                <label className={`block text-xs font-semibold mb-1.5 ${ALBA_CLASSES.textMuted}`}>
                  Nombre de la carpeta
                </label>
                <input
                  type="text"
                  required
                  maxLength={SCHEMA_BOUNDS.MAX_FOLDER_NAME}
                  value={folderNameInput}
                  onChange={(e) => setFolderNameInput(e.target.value)}
                  placeholder="Ej. Mesociclo Hipertrofia, Casa, Pierna..."
                  className="w-full min-h-[48px] rounded-[var(--alba-radius-sm)] border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3.5 text-sm text-[var(--alba-ink)]"
                />
              </div>

              {folderError && (
                <p role="alert" className="text-xs font-semibold text-red-600 dark:text-red-400">
                  {folderError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2">
                <Button
                  variant="secondary"
                  size="md"
                  onClick={() => setFolderModalOpen(false)}
                  className="text-xs"
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  disabled={folderBusy}
                  className="text-xs"
                >
                  {folderBusy ? 'Guardando...' : editingFolder ? 'Actualizar' : 'Crear carpeta'}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {pendingDeleteRoutine && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirmar eliminación de rutina"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
        >
          <Card as="div" padding="md" className="w-full max-w-md space-y-4 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-[var(--alba-radius-sm)] bg-red-500/15 text-red-500 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className={`font-display text-lg font-extrabold ${ALBA_CLASSES.textPrimary}`}>
                  ¿Eliminar rutina?
                </h3>
                <p className={`text-xs leading-relaxed ${ALBA_CLASSES.textMuted}`}>
                  Vas a eliminar <strong className={ALBA_CLASSES.textPrimary}>{pendingDeleteRoutine.title}</strong>. Podrás deshacer esta acción inmediatamente si cambias de opinión.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2">
              <Button
                variant="secondary"
                size="md"
                disabled={deletingRoutine}
                onClick={() => setPendingDeleteRoutine(null)}
                className="text-xs"
              >
                Cancelar
              </Button>
              <Button
                variant="danger"
                size="md"
                disabled={deletingRoutine}
                onClick={() => void handleConfirmDeleteRoutine()}
                className="text-xs"
              >
                {deletingRoutine ? 'Eliminando...' : 'Eliminar'}
              </Button>
            </div>
          </Card>
        </div>
      )}

      {/* Share Routine Modal */}
      {shareModalRoutine && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Compartir ${shareModalRoutine.title}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShareModalRoutine(null);
          }}
        >
          <Card as="div" padding="md" className="w-full max-w-md space-y-4 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <h3 className={`font-display text-lg font-extrabold truncate ${ALBA_CLASSES.textPrimary}`}>
                Compartir rutina
              </h3>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setShareModalRoutine(null)}
                aria-label="Cerrar ventana compartir"
              >
                <X className="w-5 h-5" />
              </Button>
            </div>

            <p className={`text-xs leading-relaxed ${ALBA_CLASSES.textMuted}`}>
              Comparte una vista de solo lectura de <strong className={ALBA_CLASSES.textPrimary}>{shareModalRoutine.title}</strong> o publícala directamente en Alba.
            </p>

            <div className="space-y-2.5">
              <Button
                variant="primary"
                size="md"
                fullWidth
                onClick={() => void handleCopyShareUrl(shareModalRoutine)}
                leftIcon={copiedShareUrl ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                className="text-xs"
              >
                {copiedShareUrl
                  ? 'Enlace de solo lectura copiado'
                  : 'Copiar enlace de solo lectura'}
              </Button>

              <ShareActionMenu
                payload={{
                  ...buildRoutineSharePayload(shareModalRoutine),
                  url: buildRoutineShareUrl(shareModalRoutine),
                }}
                label="Más opciones (Comunidad, Chat, WhatsApp)"
                onShareToCommunity={(txt) => {
                  setShareModalRoutine(null);
                  onShareToCommunity?.(txt);
                }}
                onShareToChat={(txt) => {
                  setShareModalRoutine(null);
                  onShareToChat?.(txt);
                }}
                className="w-full"
              />
            </div>
          </Card>
        </div>
      )}

      {/* Read-only ?rutina=... Shared Routine Preview Modal */}
      {sharedPreview && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Vista de solo lectura de rutina compartida"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
        >
          <Card as="div" padding="md" className="w-full max-w-lg space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-bold text-[var(--alba-accent)]">
                  Vista de solo lectura · {resolveLevelLabel(sharedPreview.level)}
                </p>
                <h3 className={`font-display text-xl font-extrabold uppercase ${ALBA_CLASSES.textPrimary}`}>
                  {sharedPreview.title}
                </h3>
                <p className={`text-xs font-mono-num ${ALBA_CLASSES.textMuted}`}>
                  {sharedPreview.exercises.length} ejercicios · ~{sharedPreview.estimatedMinutes} min
                </p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={handleCloseSharedPreview}
                aria-label="Cerrar rutina compartida"
              >
                <X className="w-5 h-5" />
              </Button>
            </div>

            {sharedPreview.notes && (
              <p className={`text-xs rounded-[var(--alba-radius-sm)] bg-[var(--alba-surface-subtle)] p-3.5 ${ALBA_CLASSES.textMuted}`}>
                {sharedPreview.notes}
              </p>
            )}

            <ul className="space-y-2">
              {sharedPreview.exercises.map((ex, idx) => (
                <li key={`${ex.name}-${idx}`}>
                  <ListItem
                    title={`${idx + 1}. ${ex.name}`}
                    subtitle={ex.muscleGroup}
                    trailing={
                      <span className={`font-mono-num text-xs font-bold ${ALBA_CLASSES.textPrimary}`}>
                        {ex.sets}×{ex.reps}
                        {ex.weightKg > 0 ? ` · ${ex.weightKg}kg` : ''}
                      </span>
                    }
                  />
                </li>
              ))}
            </ul>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
              <Button
                variant="secondary"
                size="md"
                onClick={handleCloseSharedPreview}
                className="text-xs"
              >
                Cerrar
              </Button>
              <Button
                variant="primary"
                size="md"
                disabled={savingSharedCopy}
                onClick={() => void handleSaveSharedCopy()}
                className="text-xs"
              >
                {savingSharedCopy ? 'Guardando...' : 'Guardar copia en Mis Rutinas'}
              </Button>
            </div>
          </Card>
        </div>
      )}
    </section>
  );
};
