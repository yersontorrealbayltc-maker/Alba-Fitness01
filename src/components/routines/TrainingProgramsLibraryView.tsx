import React, { useMemo, useState } from 'react';
import {
  Archive,
  Calendar,
  ChevronRight,
  Copy,
  FolderKanban,
  Layers,
  RotateCcw,
  Search,
  Sparkles,
  WifiOff,
} from 'lucide-react';
import type { TrainingProgramRecord, WorkoutRoutine } from '../../types';
import { LEVEL_LABELS } from '../../utils/fitnessUtils';

export interface TrainingProgramsLibraryViewProps {
  programs: TrainingProgramRecord[];
  routines: WorkoutRoutine[];
  isOnline?: boolean;
  onOpenProgram: (programId: string) => void;
  onDuplicateProgram: (program: TrainingProgramRecord, linkedRoutines: WorkoutRoutine[]) => Promise<void>;
  onArchiveProgram: (program: TrainingProgramRecord) => Promise<void>;
  onRestoreProgram: (program: TrainingProgramRecord) => Promise<void>;
  onOpenAiGenerator: () => void;
  onOpenPresetsLibrary: () => void;
}

const STATUS_LABELS: Record<TrainingProgramRecord['status'], string> = {
  active: 'Activo',
  deload: 'Descarga',
  archived: 'Archivado',
};

const STATUS_TONE: Record<TrainingProgramRecord['status'], string> = {
  active: 'text-emerald-700 dark:text-emerald-400',
  deload: 'text-amber-700 dark:text-amber-300',
  archived: 'text-zinc-500 dark:text-zinc-400',
};

function parseDurationWeeks(program: TrainingProgramRecord): number | null {
  try {
    const parsed = JSON.parse(program.periodizationJson || '{}') as { durationWeeks?: number };
    if (typeof parsed.durationWeeks === 'number' && Number.isFinite(parsed.durationWeeks) && parsed.durationWeeks > 0) {
      return Math.round(parsed.durationWeeks);
    }
  } catch {
    // Ignore malformed JSON
  }
  return null;
}

function formatCreatedDate(raw: unknown): string | null {
  if (!raw) return null;
  let ms: number | null = null;
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    ms = raw > 1e12 ? raw : raw * 1000;
  } else if (typeof raw === 'string') {
    const parsed = Date.parse(raw);
    if (Number.isFinite(parsed)) ms = parsed;
  } else if (typeof raw === 'object' && raw !== null) {
    const obj = raw as { toMillis?: () => number; seconds?: number };
    if (typeof obj.toMillis === 'function') {
      ms = obj.toMillis();
    } else if (typeof obj.seconds === 'number') {
      ms = obj.seconds * 1000;
    }
  }
  if (!ms) return null;
  try {
    return new Date(ms).toLocaleDateString('es-ES', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return null;
  }
}

export const TrainingProgramsLibraryView: React.FC<TrainingProgramsLibraryViewProps> = ({
  programs,
  routines,
  isOnline = true,
  onOpenProgram,
  onDuplicateProgram,
  onArchiveProgram,
  onRestoreProgram,
  onOpenAiGenerator,
  onOpenPresetsLibrary,
}) => {
  const [statusFilter, setStatusFilter] = useState<'active' | 'archived' | 'all'>('active');
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmArchiveId, setConfirmArchiveId] = useState<string | null>(null);
  const [busyProgramId, setBusyProgramId] = useState<string | null>(null);
  const [localError, setLocalError] = useState('');

  const routinesByProgram = useMemo(() => {
    const map = new Map<string, WorkoutRoutine[]>();
    for (const r of routines) {
      if (!r.programId) continue;
      const list = map.get(r.programId) || [];
      list.push(r);
      map.set(r.programId, list);
    }
    return map;
  }, [routines]);

  const counts = useMemo(() => {
    let active = 0;
    let archived = 0;
    for (const p of programs) {
      if (p.status === 'archived') archived += 1;
      else active += 1;
    }
    return { active, archived, all: programs.length };
  }, [programs]);

  const filteredPrograms = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return programs.filter((prog) => {
      if (statusFilter === 'active' && prog.status === 'archived') return false;
      if (statusFilter === 'archived' && prog.status !== 'archived') return false;
      if (!q) return true;
      const haystack = `${prog.title} ${prog.objectiveLabel} ${prog.methodologyLabel} ${prog.disciplineId}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [programs, statusFilter, searchQuery]);

  const handleDuplicate = async (prog: TrainingProgramRecord) => {
    if (busyProgramId) return;
    setBusyProgramId(prog.id);
    setLocalError('');
    try {
      await onDuplicateProgram(prog, routinesByProgram.get(prog.id) || []);
    } catch {
      setLocalError(`No pudimos duplicar «${prog.title}». Revisa tu conexión e intenta de nuevo.`);
    } finally {
      setBusyProgramId(null);
    }
  };

  const handleArchive = async (prog: TrainingProgramRecord) => {
    if (busyProgramId) return;
    setBusyProgramId(prog.id);
    setLocalError('');
    try {
      await onArchiveProgram(prog);
      setConfirmArchiveId(null);
    } catch {
      setLocalError(`No pudimos archivar «${prog.title}». Verifica permisos o conexión.`);
    } finally {
      setBusyProgramId(null);
    }
  };

  const handleRestore = async (prog: TrainingProgramRecord) => {
    if (busyProgramId) return;
    setBusyProgramId(prog.id);
    setLocalError('');
    try {
      await onRestoreProgram(prog);
    } catch {
      setLocalError(`No pudimos restaurar «${prog.title}». Intenta de nuevo.`);
    } finally {
      setBusyProgramId(null);
    }
  };

  return (
    <section aria-label="Biblioteca Mis programas" className="space-y-5">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1">
          <p className="text-xs font-semibold text-[var(--alba-accent)]">
            Entrenamiento · Programas completos
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--alba-ink)]">
            Mis programas
          </h2>
          <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 max-w-2xl">
            Aquí se guardan tus programas completos generados con IA con todas sus semanas, días y sesiones vinculadas. Las rutinas sueltas siguen disponibles en Mis rutinas.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenAiGenerator}
            className="min-h-[44px] px-4 rounded-xl bg-[var(--alba-accent)] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 hover:bg-[var(--alba-accent-hover)] transition-colors whitespace-nowrap"
          >
            <Sparkles className="w-4 h-4 shrink-0" />
            <span>Crear programa con IA</span>
          </button>
          <button
            type="button"
            onClick={onOpenPresetsLibrary}
            className="min-h-[44px] px-4 rounded-xl border border-[var(--alba-hairline-strong)] text-xs sm:text-sm font-semibold text-[var(--alba-ink)] hover:bg-black/[0.03] dark:hover:bg-white/[0.04] transition-colors whitespace-nowrap"
          >
            Ver predefinidos
          </button>
        </div>
      </header>

      {!isOnline && (
        <div
          role="status"
          className="rounded-2xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 flex items-center gap-2.5 text-xs font-medium text-amber-800 dark:text-amber-200"
        >
          <WifiOff className="w-4 h-4 shrink-0" />
          <span>Sin conexión: mostrando los programas sincronizados en caché. Las ediciones se guardarán al reconectar.</span>
        </div>
      )}

      {localError && (
        <div
          role="alert"
          className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 flex items-center justify-between gap-3 text-xs font-semibold text-red-700 dark:text-red-300"
        >
          <span>{localError}</span>
          <button type="button" onClick={() => setLocalError('')} className="underline shrink-0">
            Cerrar
          </button>
        </div>
      )}

      {/* Filter & Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Filtrar programas por estado"
          className="inline-flex items-center gap-1 p-1 rounded-xl bg-black/[0.04] dark:bg-white/[0.05] self-start"
        >
          {(
            [
              ['active', `Activos (${counts.active})`],
              ['archived', `Archivados (${counts.archived})`],
              ['all', `Todos (${counts.all})`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={statusFilter === id}
              onClick={() => setStatusFilter(id)}
              className={`min-h-[44px] px-3.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                statusFilter === id
                  ? 'bg-[var(--alba-surface)] text-[var(--alba-ink)] shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-[var(--alba-ink)] dark:hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {programs.length > 0 && (
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Buscar programa"
              placeholder="Buscar por nombre u objetivo..."
              className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] text-xs sm:text-sm text-[var(--alba-ink)] placeholder:text-zinc-400 focus:outline-none focus:border-[var(--alba-accent)]"
            />
          </div>
        )}
      </div>

      {/* Empty State */}
      {filteredPrograms.length === 0 ? (
        <div className="bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-md)] p-6 sm:p-8 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-[var(--alba-accent)]/10 text-[var(--alba-accent)] flex items-center justify-center mx-auto">
            <FolderKanban className="w-6 h-6" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h3 className="font-display text-lg font-bold text-[var(--alba-ink)]">
              {programs.length === 0
                ? 'Todavía no tienes programas completos guardados'
                : statusFilter === 'archived'
                ? 'No tienes programas archivados'
                : 'Ningún programa coincide con tu filtro'}
            </h3>
            <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400">
              {programs.length === 0
                ? 'Genera un programa completo con Alba IA: se guardará aquí con su estructura semanal y sus sesiones vinculadas listas para entrenar.'
                : 'Prueba cambiando el filtro de estado o limpiando la búsqueda.'}
            </p>
          </div>
          {programs.length === 0 && (
            <div className="pt-1 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={onOpenAiGenerator}
                className="min-h-[44px] px-4 rounded-xl bg-[var(--alba-accent)] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 hover:bg-[var(--alba-accent-hover)]"
              >
                <Sparkles className="w-4 h-4" />
                Generar mi primer programa con IA
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredPrograms.map((prog) => {
            const linked = routinesByProgram.get(prog.id) || [];
            const weeks = parseDurationWeeks(prog);
            const createdLabel = formatCreatedDate(prog.createdAt);
            const isArchived = prog.status === 'archived';
            const isBusy = busyProgramId === prog.id;

            return (
              <article
                key={prog.id}
                data-testid={`program-card-${prog.id}`}
                className="bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-md)] p-5 flex flex-col justify-between gap-4 transition-colors hover:border-[var(--alba-accent)]/40"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                        <span className={`font-semibold ${STATUS_TONE[prog.status]}`}>
                          {STATUS_LABELS[prog.status]}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{LEVEL_LABELS[prog.evaluatedLevel] || prog.evaluatedLevel}</span>
                        {createdLabel && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{createdLabel}</span>
                          </>
                        )}
                      </p>
                      <h3 className="font-display text-lg font-extrabold text-[var(--alba-ink)] leading-snug">
                        {prog.title}
                      </h3>
                    </div>
                    <span className="font-mono-num text-xs font-bold text-[var(--alba-accent)] shrink-0">
                      v{prog.currentVersion || 1}
                    </span>
                  </div>

                  <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">
                    {prog.objectiveLabel}
                  </p>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400 font-mono-num pt-1 border-t border-[var(--alba-hairline)]">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-zinc-400" />
                      {prog.daysPerWeek} días/sem
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>~{prog.sessionDurationMin} min</span>
                    {weeks && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{weeks} semanas</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1">
                      <Layers className="w-3.5 h-3.5 text-zinc-400" />
                      {linked.length} {linked.length === 1 ? 'sesión vinculada' : 'sesiones vinculadas'}
                    </span>
                  </div>

                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Estructura: <span className="font-semibold text-[var(--alba-ink)] dark:text-zinc-200">{prog.methodologyLabel}</span>
                  </p>
                </div>

                {confirmArchiveId === prog.id ? (
                  <div
                    role="alertdialog"
                    aria-label={`Confirmar archivo de ${prog.title}`}
                    className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3.5 space-y-2.5 text-xs"
                  >
                    <p className="font-semibold text-amber-900 dark:text-amber-100">
                      ¿Archivar «{prog.title}»? Sus {linked.length} sesiones vinculadas seguirán disponibles en Mis rutinas y podrás restaurar el programa cuando quieras.
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleArchive(prog)}
                        className="min-h-[44px] px-3.5 rounded-xl bg-[var(--alba-ink)] text-[var(--alba-canvas)] font-semibold disabled:opacity-50"
                      >
                        {isBusy ? 'Archivando...' : 'Sí, archivar programa'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmArchiveId(null)}
                        className="min-h-[44px] px-3.5 rounded-xl border border-[var(--alba-hairline-strong)] font-semibold text-zinc-700 dark:text-zinc-200"
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onOpenProgram(prog.id)}
                      className="flex-1 min-h-[44px] px-4 rounded-xl bg-[var(--alba-ink)] text-[var(--alba-canvas)] text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 hover:opacity-90 transition-opacity whitespace-nowrap"
                    >
                      <span>Abrir programa</span>
                      <ChevronRight className="w-4 h-4 shrink-0" />
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleDuplicate(prog)}
                      aria-label={`Duplicar programa ${prog.title}`}
                      className="min-h-[44px] px-3 rounded-xl border border-[var(--alba-hairline-strong)] text-xs font-semibold text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1.5 hover:bg-black/[0.03] dark:hover:bg-white/[0.04] disabled:opacity-50"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Duplicar</span>
                    </button>
                    {isArchived ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleRestore(prog)}
                        aria-label={`Restaurar programa ${prog.title}`}
                        className="min-h-[44px] px-3 rounded-xl border border-emerald-500/35 text-xs font-semibold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1.5 hover:bg-emerald-500/10 disabled:opacity-50"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Restaurar</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setConfirmArchiveId(prog.id)}
                        aria-label={`Archivar programa ${prog.title}`}
                        className="min-h-[44px] px-3 rounded-xl border border-[var(--alba-hairline-strong)] text-xs font-semibold text-zinc-600 dark:text-zinc-300 inline-flex items-center gap-1.5 hover:border-amber-500/45 hover:text-amber-700 dark:hover:text-amber-300 disabled:opacity-50"
                      >
                        <Archive className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Archivar</span>
                      </button>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};
