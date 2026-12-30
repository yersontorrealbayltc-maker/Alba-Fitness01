import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  BarChart3,
  Clock,
  Copy,
  Edit3,
  FileDown,
  FolderInput,
  MoreVertical,
  Play,
  Share2,
  Trash2,
} from 'lucide-react';
import { ALBA_CLASSES } from '../../design/tokens';
import {
  CustomExerciseRecord,
  FitnessLevel,
  RoutineFolder,
  WorkoutRoutine,
} from '../../types';
import { DAY_LABELS, FOCUS_LABELS } from '../../utils/fitnessUtils';
import {
  computeRoutineMuscleHighlights,
  countRoutineTotalSets,
  estimateRoutineDurationMinutes,
  getMethodologyLabel,
  getRoutineLevelBadgeLabel,
  resolveRoutineLevel,
} from '../../utils/routineBuilderUtils';
import { Button, Card } from '../ui';
import { MuscleMapSvg } from './MuscleMapSvg';

export interface RoutineCardProps {
  routine: WorkoutRoutine;
  fallbackLevel: FitnessLevel;
  folders: RoutineFolder[];
  customExercises?: CustomExerciseRecord[];
  exactCopyCount?: number;
  variantCount?: number;
  duplicating?: boolean;
  onStart: (routine: WorkoutRoutine) => void;
  onEdit: (routine: WorkoutRoutine) => void;
  onDuplicate: (routine: WorkoutRoutine) => void;
  onMoveToFolder: (routine: WorkoutRoutine, folderId: string) => void;
  onShare: (routine: WorkoutRoutine) => void;
  onExportPdf: (routine: WorkoutRoutine) => void;
  onToggleArchive: (routine: WorkoutRoutine) => void;
  onRequestDelete: (routine: WorkoutRoutine) => void;
  onViewExerciseProgress?: (exerciseName: string) => void;
}

export const RoutineCard: React.FC<RoutineCardProps> = ({
  routine,
  fallbackLevel,
  folders,
  customExercises = [],
  exactCopyCount = 1,
  variantCount = 0,
  duplicating = false,
  onStart,
  onEdit,
  onDuplicate,
  onMoveToFolder,
  onShare,
  onExportPdf,
  onToggleArchive,
  onRequestDelete,
  onViewExerciseProgress,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [folderSubmenuOpen, setFolderSubmenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
        setFolderSubmenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        setFolderSubmenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [menuOpen]);

  const resolvedLevel = resolveRoutineLevel(routine, fallbackLevel);
  const levelLabel = getRoutineLevelBadgeLabel(resolvedLevel);
  const totalSets = useMemo(() => countRoutineTotalSets(routine.exercises), [routine.exercises]);
  const computedMinutes = useMemo(
    () =>
      routine.estimatedMinutes > 0
        ? routine.estimatedMinutes
        : estimateRoutineDurationMinutes(routine.exercises, routine.intervals),
    [routine.estimatedMinutes, routine.exercises, routine.intervals]
  );

  const highlights = useMemo(
    () => computeRoutineMuscleHighlights(routine.exercises, customExercises),
    [routine.exercises, customExercises]
  );

  const currentFolder = useMemo(
    () => folders.find((f) => f.id === routine.folderId),
    [folders, routine.folderId]
  );

  const previewExercises = routine.exercises.slice(0, 3);
  const extraCount = Math.max(0, routine.exercises.length - 3);
  const daySummary =
    routine.scheduledDays.length > 0
      ? routine.scheduledDays.map((d) => DAY_LABELS[d] || d).join(', ')
      : 'Flexible';

  return (
    <Card
      as="article"
      padding="md"
      interactive
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData('text/plain', routine.id);
        e.dataTransfer.effectAllowed = 'move';
      }}
      className={`relative overflow-visible flex flex-col justify-between gap-4 ${
        routine.archived ? 'border-dashed opacity-85' : ''
      }`}
    >
      {/* Top 2-column content: Left info + exercises, Right focused anatomical silhouette & menu */}
      <div className="grid grid-cols-[minmax(0,1fr)_96px] sm:grid-cols-[minmax(0,1fr)_112px] gap-3 items-stretch">
        {/* Left Column */}
        <div className="min-w-0 flex flex-col justify-between gap-3">
          <div className="space-y-1.5 min-w-0">
            {/* Compact Kicker: X ejercicios | Y series */}
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
              <span className="font-mono-num font-bold text-[var(--alba-accent)]">
                {routine.exercises.length} ejercicios | {totalSets} series
              </span>
              {currentFolder && (
                <>
                  <span className={ALBA_CLASSES.textMuted} aria-hidden="true">
                    ·
                  </span>
                  <span className={`truncate max-w-[115px] font-semibold ${ALBA_CLASSES.textPrimary}`}>
                    {currentFolder.name}
                  </span>
                </>
              )}
              {routine.archived && (
                <>
                  <span className={ALBA_CLASSES.textMuted} aria-hidden="true">
                    ·
                  </span>
                  <span className="text-amber-600 dark:text-amber-400 font-semibold">
                    Archivada
                  </span>
                </>
              )}
            </div>

            {/* Routine Title + Clean Level Text */}
            <div className="space-y-0.5 min-w-0">
              <h3
                className={`font-display text-lg sm:text-xl font-extrabold tracking-tight leading-snug break-words ${ALBA_CLASSES.textPrimary}`}
              >
                {routine.title}
              </h3>
              <p className={`text-xs font-medium ${ALBA_CLASSES.textMuted} flex flex-wrap items-center gap-x-1.5 gap-y-0.5`}>
                <span className="font-bold tracking-wide text-[var(--alba-accent)]">{levelLabel}</span>
                <span aria-hidden="true">·</span>
                <span>{FOCUS_LABELS[routine.focus] || routine.focus}</span>
                {routine.methodologyId && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="truncate max-w-[120px]">
                      {getMethodologyLabel(routine.methodologyId)}
                    </span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span>{daySummary}</span>
                {exactCopyCount > 1 && <span>· {exactCopyCount} copias</span>}
                {variantCount > 0 && <span>· +{variantCount} var.</span>}
              </p>
            </div>
          </div>

          {/* Exercise Preview Lines (3 items max, clickable for progress if handler provided) */}
          <div className="min-w-0 space-y-1">
            {previewExercises.length === 0 ? (
              <p className={`text-xs ${ALBA_CLASSES.textMuted}`}>
                Sin ejercicios configurados todavía.
              </p>
            ) : (
              <ul className="space-y-1">
                {previewExercises.map((ex, idx) => (
                  <li
                    key={ex.id || `${routine.id}-ex-${idx}`}
                    className="flex items-baseline justify-between gap-2 min-w-0"
                  >
                    {onViewExerciseProgress ? (
                      <button
                        type="button"
                        onClick={() => onViewExerciseProgress(ex.name)}
                        title={`Ver progreso de ${ex.name}`}
                        className={`text-left text-xs sm:text-[13px] font-medium ${ALBA_CLASSES.textMuted} hover:text-[var(--alba-accent)] transition-colors truncate min-w-0 flex-1`}
                      >
                        {idx + 1}. {ex.name}
                      </button>
                    ) : (
                      <span
                        className={`text-xs sm:text-[13px] font-medium ${ALBA_CLASSES.textMuted} truncate min-w-0 flex-1`}
                      >
                        {idx + 1}. {ex.name}
                      </span>
                    )}
                    <span
                      className={`font-mono-num text-xs font-semibold ${ALBA_CLASSES.textMuted} shrink-0`}
                    >
                      {ex.setRows?.length || ex.sets}×{ex.reps}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {extraCount > 0 && (
              <p className={`text-xs font-semibold ${ALBA_CLASSES.textMuted}`}>
                +{extraCount} ejercicio{extraCount === 1 ? '' : 's'} más
              </p>
            )}
          </div>
        </div>

        {/* Right Column: Contextual Menu + Focused Single-View Anatomical Silhouette */}
        <div className="flex flex-col items-end justify-between gap-1.5">
          <div ref={menuRef} className="relative z-20">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-expanded={menuOpen}
              aria-label={`Opciones de ${routine.title}`}
              className="-mt-1 -mr-1"
            >
              <MoreVertical className="w-4 h-4" />
            </Button>

            {menuOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-1 w-56 rounded-[var(--alba-radius-md)] bg-[var(--alba-surface)] border border-[var(--alba-hairline-strong)] shadow-2xl p-1.5 z-40 space-y-0.5"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onEdit(routine);
                  }}
                  className={`w-full min-h-[48px] px-3 rounded-[var(--alba-radius-sm)] text-left text-xs font-semibold ${ALBA_CLASSES.textPrimary} hover:bg-[var(--alba-surface-subtle)] flex items-center gap-2.5`}
                >
                  <Edit3 className="w-4 h-4 text-[var(--alba-accent)] shrink-0" />
                  Editar
                </button>

                {onViewExerciseProgress && routine.exercises[0] && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onViewExerciseProgress(routine.exercises[0].name);
                    }}
                    className={`w-full min-h-[48px] px-3 rounded-[var(--alba-radius-sm)] text-left text-xs font-semibold ${ALBA_CLASSES.textPrimary} hover:bg-[var(--alba-surface-subtle)] flex items-center gap-2.5`}
                  >
                    <BarChart3 className="w-4 h-4 text-[var(--alba-accent)] shrink-0" />
                    Progreso de ejercicios
                  </button>
                )}

                <button
                  type="button"
                  role="menuitem"
                  disabled={duplicating}
                  onClick={() => {
                    setMenuOpen(false);
                    onDuplicate(routine);
                  }}
                  className={`w-full min-h-[48px] px-3 rounded-[var(--alba-radius-sm)] text-left text-xs font-semibold ${ALBA_CLASSES.textPrimary} hover:bg-[var(--alba-surface-subtle)] flex items-center gap-2.5 disabled:opacity-50`}
                >
                  <Copy className="w-4 h-4 text-[var(--alba-ink-muted)] shrink-0" />
                  {duplicating ? 'Duplicando...' : 'Duplicar'}
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => setFolderSubmenuOpen((prev) => !prev)}
                  className={`w-full min-h-[48px] px-3 rounded-[var(--alba-radius-sm)] text-left text-xs font-semibold ${ALBA_CLASSES.textPrimary} hover:bg-[var(--alba-surface-subtle)] flex items-center justify-between gap-2`}
                >
                  <span className="inline-flex items-center gap-2.5">
                    <FolderInput className="w-4 h-4 text-[var(--alba-ink-muted)] shrink-0" />
                    Mover a carpeta
                  </span>
                  <span className={`text-xs font-bold ${ALBA_CLASSES.textMuted}`}>
                    {folderSubmenuOpen ? '−' : '+'}
                  </span>
                </button>

                {folderSubmenuOpen && (
                  <div className="pl-3 pr-1 py-1 space-y-1 border-y border-[var(--alba-hairline)]">
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        setFolderSubmenuOpen(false);
                        onMoveToFolder(routine, '');
                      }}
                      className={`w-full min-h-[48px] px-3 rounded-[var(--alba-radius-sm)] text-left text-xs font-semibold ${
                        !routine.folderId
                          ? 'text-[var(--alba-accent)] bg-[var(--alba-accent)]/10'
                          : `${ALBA_CLASSES.textMuted} hover:bg-[var(--alba-surface-subtle)]`
                      }`}
                    >
                      Sin carpeta
                    </button>
                    {folders.length === 0 ? (
                      <p className={`px-3 py-2 text-xs ${ALBA_CLASSES.textMuted}`}>
                        Crea una carpeta primero
                      </p>
                    ) : (
                      folders.map((folder) => (
                        <button
                          key={folder.id}
                          type="button"
                          onClick={() => {
                            setMenuOpen(false);
                            setFolderSubmenuOpen(false);
                            onMoveToFolder(routine, folder.id);
                          }}
                          className={`w-full min-h-[48px] px-3 rounded-[var(--alba-radius-sm)] text-left text-xs font-semibold truncate ${
                            routine.folderId === folder.id
                              ? 'text-[var(--alba-accent)] bg-[var(--alba-accent)]/10'
                              : `${ALBA_CLASSES.textPrimary} hover:bg-[var(--alba-surface-subtle)]`
                          }`}
                        >
                          {folder.name}
                        </button>
                      ))
                    )}
                  </div>
                )}

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onShare(routine);
                  }}
                  className={`w-full min-h-[48px] px-3 rounded-[var(--alba-radius-sm)] text-left text-xs font-semibold ${ALBA_CLASSES.textPrimary} hover:bg-[var(--alba-surface-subtle)] flex items-center gap-2.5`}
                >
                  <Share2 className="w-4 h-4 text-[var(--alba-accent)] shrink-0" />
                  Compartir
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onExportPdf(routine);
                  }}
                  className={`w-full min-h-[48px] px-3 rounded-[var(--alba-radius-sm)] text-left text-xs font-semibold ${ALBA_CLASSES.textPrimary} hover:bg-[var(--alba-surface-subtle)] flex items-center gap-2.5`}
                >
                  <FileDown className="w-4 h-4 text-[var(--alba-ink-muted)] shrink-0" />
                  Exportar PDF
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onToggleArchive(routine);
                  }}
                  className={`w-full min-h-[48px] px-3 rounded-[var(--alba-radius-sm)] text-left text-xs font-semibold ${ALBA_CLASSES.textPrimary} hover:bg-[var(--alba-surface-subtle)] flex items-center gap-2.5`}
                >
                  {routine.archived ? (
                    <>
                      <ArchiveRestore className="w-4 h-4 text-emerald-500 shrink-0" />
                      Restaurar
                    </>
                  ) : (
                    <>
                      <Archive className="w-4 h-4 text-[var(--alba-ink-muted)] shrink-0" />
                      Archivar
                    </>
                  )}
                </button>

                <div className="pt-1 mt-1 border-t border-[var(--alba-hairline)]">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onRequestDelete(routine);
                    }}
                    className="w-full min-h-[48px] px-3 rounded-[var(--alba-radius-sm)] text-left text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-500/10 flex items-center gap-2.5"
                  >
                    <Trash2 className="w-4 h-4 shrink-0" />
                    Eliminar
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="w-full flex items-center justify-center rounded-[var(--alba-radius-md)] bg-[var(--alba-surface-subtle)]/75 py-1.5 px-1">
            <MuscleMapSvg
              viewMode="auto"
              size="sm"
              compact
              primaryMuscles={highlights.primary}
              secondaryMuscles={highlights.secondary}
            />
          </div>
        </div>
      </div>

      {/* Footer: Primary ▶ INICIAR Button + Clock Duration */}
      <div className="pt-3 border-t border-[var(--alba-hairline)] flex items-center justify-between gap-3">
        <Button
          variant="primary"
          size="md"
          onClick={() => onStart(routine)}
          leftIcon={<Play className="w-4 h-4 fill-current" />}
          className="px-6 text-xs font-extrabold tracking-wide shrink-0"
        >
          INICIAR
        </Button>

        <span
          className={`inline-flex items-center gap-1.5 font-mono-num text-xs font-semibold ${ALBA_CLASSES.textMuted}`}
        >
          <Clock className="w-4 h-4 text-[var(--alba-accent)]" />
          ~{computedMinutes} min
        </span>
      </div>
    </Card>
  );
};
