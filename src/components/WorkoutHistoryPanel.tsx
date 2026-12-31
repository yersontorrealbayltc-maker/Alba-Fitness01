import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Clock,
  Dumbbell,
  History,
  Play,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import {
  AttendanceLog,
  LiftLog,
  RoutineDiscipline,
  WorkoutRoutine,
} from '../types';
import { DISCIPLINE_SPECS } from '../utils/disciplineEngine';
import {
  FEELING_LABELS,
  formatLiftMetricLabel,
} from '../utils/fitnessUtils';
import {
  buildWorkoutHistoryEntries,
  filterWorkoutHistoryEntries,
  formatHistoryDuration,
  type QuickTestSessionRecord,
  type WorkoutHistoryDateRange,
  type WorkoutHistoryEntry,
  type WorkoutHistoryStatus,
} from '../utils/workoutHistory';
import { readLocalFreeFormWorkouts } from '../utils/freeFormWorkoutStorage';

interface WorkoutHistoryPanelProps {
  logs: AttendanceLog[];
  liftLogs: LiftLog[];
  routines: WorkoutRoutine[];
  quickTestSessions: QuickTestSessionRecord[];
  onRepeatRoutine: (routine: WorkoutRoutine) => void;
  onGoToRoutines?: () => void;
  searchInputRef?: React.RefObject<HTMLInputElement | null>;
}

const DATE_FORMATTER = new Intl.DateTimeFormat('es-ES', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

function formatDisplayDateKey(dateKey: string): string {
  const parts = dateKey.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return dateKey;
  const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  return DATE_FORMATTER.format(dt);
}

export const WorkoutHistoryPanel: React.FC<WorkoutHistoryPanelProps> = ({
  logs,
  liftLogs,
  routines,
  quickTestSessions,
  onRepeatRoutine,
  onGoToRoutines,
  searchInputRef,
}) => {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<WorkoutHistoryStatus | 'all'>('all');
  const [disciplineFilter, setDisciplineFilter] = useState<RoutineDiscipline | 'all'>('all');
  const [dateRange, setDateRange] = useState<WorkoutHistoryDateRange>('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [visibleLimit, setVisibleLimit] = useState(20);
  const [selectedEntry, setSelectedEntry] = useState<WorkoutHistoryEntry | null>(null);

  const resolvedUid = logs[0]?.userId || routines[0]?.userId || liftLogs[0]?.userId || '';
  const allEntries = useMemo(
    () =>
      buildWorkoutHistoryEntries({
        logs,
        liftLogs,
        routines,
        quickTestSessions,
        freeFormWorkouts: readLocalFreeFormWorkouts(resolvedUid),
      }),
    [logs, liftLogs, routines, quickTestSessions, resolvedUid]
  );

  const availableDisciplines = useMemo(() => {
    const presentIds = new Set(allEntries.map((entry) => entry.discipline));
    return DISCIPLINE_SPECS.filter((spec) => presentIds.has(spec.id));
  }, [allEntries]);

  const filteredEntries = useMemo(
    () =>
      filterWorkoutHistoryEntries(allEntries, {
        query,
        discipline: disciplineFilter,
        status: statusFilter,
        dateRange,
        fromDate,
        toDate,
      }),
    [allEntries, query, disciplineFilter, statusFilter, dateRange, fromDate, toDate]
  );

  const verifiedCount = useMemo(
    () => allEntries.filter((entry) => entry.status === 'verified').length,
    [allEntries]
  );
  const incompleteCount = useMemo(
    () => allEntries.filter((entry) => entry.status === 'incomplete').length,
    [allEntries]
  );
  const reviewCount = useMemo(
    () => allEntries.filter((entry) => entry.status === 'review').length,
    [allEntries]
  );
  const quickTestCount = useMemo(
    () => allEntries.filter((entry) => entry.status === 'exploratory_test').length,
    [allEntries]
  );

  const hasActiveFilters =
    query.trim().length > 0 ||
    statusFilter !== 'all' ||
    disciplineFilter !== 'all' ||
    dateRange !== 'all' ||
    fromDate.length > 0 ||
    toDate.length > 0;

  const resetFilters = () => {
    setQuery('');
    setStatusFilter('all');
    setDisciplineFilter('all');
    setDateRange('all');
    setFromDate('');
    setToDate('');
    setVisibleLimit(20);
  };

  const visibleEntries = filteredEntries.slice(0, visibleLimit);

  return (
    <section className="bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-[var(--alba-shadow-card)] rounded-[var(--alba-radius-lg)] p-4 sm:p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-base sm:text-lg font-bold text-[var(--alba-ink)] flex items-center gap-2">
            <History className="w-4 h-4 text-[#F04E23]" />
            Historial de entrenamientos
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 font-mono-num">
            {verifiedCount} verificada{verifiedCount === 1 ? '' : 's'}
            {incompleteCount > 0 ? ` · ${incompleteCount} incompleta${incompleteCount === 1 ? '' : 's'}` : ''}
            {reviewCount > 0 ? ` · ${reviewCount} en revisión` : ''}
            {quickTestCount > 0 ? ` · ${quickTestCount} prueba${quickTestCount === 1 ? '' : 's'} rápida${quickTestCount === 1 ? '' : 's'}` : ''}
          </p>
        </div>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={resetFilters}
            className="min-h-[38px] px-3 rounded-xl border border-[var(--alba-hairline-strong)] text-xs font-semibold text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1.5 self-start sm:self-auto hover:bg-black/[0.04] dark:hover:bg-white/[0.04]"
          >
            <RotateCcw className="w-3.5 h-3.5 text-[#F04E23]" />
            Limpiar filtros
          </button>
        )}
      </div>

      {/* Fast Search & Filter Toolbar */}
      <div className="space-y-2.5">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          <div className="md:col-span-2 relative">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setVisibleLimit(20);
              }}
              placeholder="Buscar por rutina, ejercicio o nota..."
              aria-label="Buscar entrenamientos pasados"
              className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] pl-10 pr-9 py-2 text-sm text-[var(--alba-ink)] placeholder:text-zinc-500"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Borrar búsqueda"
                className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[34px] min-w-[34px] flex items-center justify-center text-zinc-500 hover:text-[#111315] dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <select
            value={disciplineFilter}
            onChange={(e) => {
              setDisciplineFilter(e.target.value as RoutineDiscipline | 'all');
              setVisibleLimit(20);
            }}
            aria-label="Filtrar por disciplina"
            className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 py-2 text-xs font-semibold text-[var(--alba-ink)]"
          >
            <option value="all">Todas las disciplinas</option>
            {availableDisciplines.map((spec) => (
              <option key={spec.id} value={spec.id}>
                {spec.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2">
          {/* Status Filter */}
          <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--alba-surface-subtle)] border border-[var(--alba-hairline)] overflow-x-auto no-scrollbar">
            {(
              [
                ['all', 'Todas'],
                ['verified', 'Verificadas'],
                ['incomplete', 'Incompletas'],
                ['review', 'En revisión'],
                ['exploratory_test', 'Pruebas rápidas'],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => {
                  setStatusFilter(value);
                  setVisibleLimit(20);
                }}
                className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  statusFilter === value
                    ? 'bg-white dark:bg-[#1F242C] text-[var(--alba-ink)] shadow-sm'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-[#111315] dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Date Range Filter */}
          <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--alba-surface-subtle)] border border-[var(--alba-hairline)] overflow-x-auto no-scrollbar">
            {(
              [
                ['all', 'Todo'],
                ['7d', '7 días'],
                ['30d', '30 días'],
                ['90d', '90 días'],
                ['custom', 'Rango'],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => {
                  setDateRange(value);
                  setVisibleLimit(20);
                }}
                className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  dateRange === value
                    ? 'bg-white dark:bg-[#1F242C] text-[var(--alba-ink)] shadow-sm'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-[#111315] dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {dateRange === 'custom' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
            <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              Desde
              <input
                type="date"
                value={fromDate}
                max={toDate || undefined}
                onChange={(e) => {
                  setFromDate(e.target.value);
                  setVisibleLimit(20);
                }}
                className="mt-1 w-full min-h-[42px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 py-1.5 text-xs font-mono-num text-[var(--alba-ink)]"
              />
            </label>
            <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              Hasta
              <input
                type="date"
                value={toDate}
                min={fromDate || undefined}
                onChange={(e) => {
                  setToDate(e.target.value);
                  setVisibleLimit(20);
                }}
                className="mt-1 w-full min-h-[42px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 py-1.5 text-xs font-mono-num text-[var(--alba-ink)]"
              />
            </label>
          </div>
        )}
      </div>

      {/* Results Count */}
      {allEntries.length > 0 && (
        <p className="text-xs text-zinc-500 dark:text-zinc-400 font-mono-num">
          Mostrando {visibleEntries.length} de {filteredEntries.length} resultado
          {filteredEntries.length === 1 ? '' : 's'}
        </p>
      )}

      {/* Chronological Session List */}
      {allEntries.length === 0 ? (
        <div className="rounded-2xl border border-[var(--alba-hairline)] bg-[#F4F4F2]/50 dark:bg-[#0A0C0F]/50 p-8 text-center space-y-2.5">
          <Calendar className="w-8 h-8 mx-auto text-zinc-400" />
          <h3 className="font-display text-sm font-bold text-[var(--alba-ink)]">
            Aún no hay entrenamientos registrados
          </h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-md mx-auto">
            Completa una rutina hoy para ver aquí tu historial cronológico con cargas, duración y sensaciones.
          </p>
          {onGoToRoutines && (
            <button
              type="button"
              onClick={onGoToRoutines}
              className="min-h-[42px] px-4 rounded-xl bg-[#F04E23] text-white text-xs font-semibold hover:bg-[#D94017]"
            >
              Ir a mis rutinas
            </button>
          )}
        </div>
      ) : filteredEntries.length === 0 ? (
        <div className="rounded-2xl border border-[var(--alba-hairline)] bg-[#F4F4F2]/50 dark:bg-[#0A0C0F]/50 p-7 text-center space-y-2">
          <Search className="w-7 h-7 mx-auto text-zinc-400" />
          <p className="text-sm font-bold text-[var(--alba-ink)]">
            Sin coincidencias para estos filtros
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Prueba otro nombre de ejercicio, disciplina o rango de fechas.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="min-h-[40px] px-4 rounded-xl border border-[var(--alba-hairline-strong)] text-xs font-semibold text-[#F04E23]"
          >
            Restablecer filtros
          </button>
        </div>
      ) : (
        <div className="rounded-2xl border border-[var(--alba-hairline)] divide-y divide-black/[0.06] dark:divide-white/[0.06] overflow-hidden">
          {visibleEntries.map((entry) => {
            const statusMeta =
              entry.status === 'exploratory_test'
                ? {
                    label: 'Prueba rápida',
                    cls: 'font-semibold text-zinc-500 dark:text-zinc-400',
                  }
                : entry.status === 'review'
                ? {
                    label: 'En revisión',
                    cls: 'font-semibold text-amber-600 dark:text-amber-400',
                  }
                : entry.status === 'incomplete'
                ? {
                    label: `Incompleta (${entry.completedSetsCount}/${entry.totalSetsCount})`,
                    cls: 'font-semibold text-sky-600 dark:text-sky-400',
                  }
                : {
                    label: 'Verificada',
                    cls: 'font-semibold text-emerald-600 dark:text-emerald-400',
                  };
            const durationText = formatHistoryDuration(entry.durationSeconds, entry.durationMinutes);
            const exercisePreview = entry.exerciseNames.slice(0, 3).join(', ');
            const extraExercises = Math.max(0, entry.exerciseNames.length - 3);

            return (
              <button
                key={entry.id}
                type="button"
                onClick={() => setSelectedEntry(entry)}
                className="w-full text-left px-4 py-3.5 hover:bg-black/[0.03] dark:hover:bg-white/[0.04] transition-colors flex items-center justify-between gap-3 min-h-[60px]"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-display text-sm font-bold text-[var(--alba-ink)] truncate">
                      {entry.routineName}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                    <span className="font-mono-num font-semibold text-zinc-700 dark:text-zinc-300">
                      {formatDisplayDateKey(entry.dateKey)}
                    </span>
                    <span>·</span>
                    <span className="font-mono-num">{durationText}</span>
                    <span>·</span>
                    <span>{entry.disciplineLabel}</span>
                    <span>·</span>
                    <span className={statusMeta.cls}>{statusMeta.label}</span>
                    {entry.feeling && (
                      <>
                        <span>·</span>
                        <span>{FEELING_LABELS[entry.feeling]}</span>
                      </>
                    )}
                  </p>
                  {exercisePreview && (
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                      {exercisePreview}
                      {extraExercises > 0 ? ` (+${extraExercises} más)` : ''}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0 text-xs font-semibold text-[#F04E23]">
                  <span className="hidden sm:inline">Resumen</span>
                  <ChevronRight className="w-4 h-4" />
                </div>
              </button>
            );
          })}
        </div>
      )}

      {filteredEntries.length > visibleLimit && (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => setVisibleLimit((prev) => prev + 20)}
            className="min-h-[44px] px-5 rounded-xl border border-[var(--alba-hairline-strong)] text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-black/[0.04] dark:hover:bg-white/[0.04]"
          >
            Mostrar más sesiones ({filteredEntries.length - visibleLimit} restantes)
          </button>
        </div>
      )}

      {/* 1-Tap Session Detail Modal */}
      {selectedEntry && (
        <div
          className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/70 md:backdrop-blur-sm p-0 md:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedEntry(null);
          }}
        >
          <div className="w-full max-w-xl rounded-t-3xl md:rounded-3xl bg-[var(--alba-surface)] border border-[var(--alba-hairline)] p-5 sm:p-6 shadow-2xl max-h-[90vh] flex flex-col">
            <div className="w-10 h-1.5 bg-zinc-300 dark:bg-zinc-700 rounded-full mx-auto mb-3 md:hidden" />
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[var(--alba-hairline)]">
              <div className="min-w-0">
                <p
                  className={`text-xs font-bold inline-flex items-center gap-1 ${
                    selectedEntry.status === 'exploratory_test'
                      ? 'text-zinc-600 dark:text-zinc-300'
                      : selectedEntry.status === 'review'
                      ? 'text-amber-600 dark:text-amber-400'
                      : selectedEntry.status === 'incomplete'
                      ? 'text-sky-600 dark:text-sky-400'
                      : 'text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  {selectedEntry.status === 'exploratory_test' ||
                  selectedEntry.status === 'review' ? (
                    <AlertTriangle className="w-3.5 h-3.5" />
                  ) : selectedEntry.status === 'incomplete' ? (
                    <Clock className="w-3.5 h-3.5" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  )}
                  {selectedEntry.status === 'exploratory_test'
                    ? 'Prueba rápida / exploración (sin impacto en estadísticas, PRs ni rachas)'
                    : selectedEntry.status === 'review'
                    ? 'Sesión en revisión (señales mixtas o ritmo acelerado; no suma a racha)'
                    : selectedEntry.status === 'incomplete'
                    ? `Sesión incompleta (${selectedEntry.completedSetsCount}/${selectedEntry.totalSetsCount} series guardadas)`
                    : 'Sesión verificada registrada en historial'}
                </p>
                <h3 className="mt-0.5 font-display text-lg font-extrabold text-[var(--alba-ink)] truncate">
                  {selectedEntry.routineName}
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 font-mono-num">
                  {formatDisplayDateKey(selectedEntry.dateKey)} ·{' '}
                  {formatHistoryDuration(selectedEntry.durationSeconds, selectedEntry.durationMinutes)}{' '}
                  · {selectedEntry.disciplineLabel}
                  {selectedEntry.feeling ? ` · ${FEELING_LABELS[selectedEntry.feeling]}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedEntry(null)}
                aria-label="Cerrar resumen de sesión"
                className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-zinc-500 hover:bg-black/[0.04] dark:hover:bg-white/[0.04]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-4 flex-1 overflow-y-auto space-y-4 pr-1">
              {selectedEntry.integrityExplanation && (
                <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200 leading-relaxed">
                  {selectedEntry.integrityExplanation}
                </div>
              )}

              {selectedEntry.notes && !selectedEntry.integrityExplanation && (
                <div className="rounded-2xl bg-[var(--alba-surface-subtle)] p-3 text-xs text-zinc-700 dark:text-zinc-300">
                  <span className="font-semibold text-[var(--alba-ink)]">Notas: </span>
                  {selectedEntry.notes}
                </div>
              )}

              {selectedEntry.matchedLiftLogs.length > 0 ? (
                <div className="space-y-2">
                  <p className="text-xs font-bold text-[var(--alba-ink)] flex items-center gap-1.5">
                    <Dumbbell className="w-3.5 h-3.5 text-[#F04E23]" />
                    Ejercicios y marcas ejecutadas ({selectedEntry.matchedLiftLogs.length})
                  </p>
                  <div className="rounded-2xl border border-[var(--alba-hairline)] divide-y divide-black/[0.06] dark:divide-white/[0.06]">
                    {selectedEntry.matchedLiftLogs.map((lift) => (
                      <div key={lift.id} className="p-3 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[var(--alba-ink)]">
                            {lift.exerciseName}
                          </span>
                          <span className="font-mono-num text-xs font-bold text-[#F04E23]">
                            {formatLiftMetricLabel(lift)}
                          </span>
                        </div>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 font-mono-num">
                          {lift.muscleGroup}
                          {lift.rpe !== undefined ? ` · RPE ${lift.rpe}` : ''}
                          {lift.rir !== undefined ? ` · RIR ${lift.rir}` : ''}
                        </p>
                        {lift.setLogs && lift.setLogs.length > 0 && (
                          <p className="text-xs text-zinc-600 dark:text-zinc-300 font-mono-num">
                            Series:{' '}
                            {lift.setLogs
                              .map((s) =>
                                s.durationSeconds
                                  ? `S${s.setIndex} ${s.durationSeconds}s`
                                  : `S${s.setIndex} ${
                                      s.addedLoadKg
                                        ? `+${s.addedLoadKg}kg`
                                        : s.assistanceKg
                                        ? `-${s.assistanceKg}kg`
                                        : s.weightKg > 0
                                        ? `${s.weightKg}kg`
                                        : 'PC'
                                    }×${s.reps}`
                              )
                              .join(' · ')}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ) : selectedEntry.quickTestExercises && selectedEntry.quickTestExercises.length > 0 ? (
                <div className="space-y-2">
                  <p className="text-xs font-bold text-[var(--alba-ink)] flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-[#F04E23]" />
                    Progreso parcial durante la prueba ({selectedEntry.completedSetsCount}/
                    {selectedEntry.totalSetsCount} series)
                  </p>
                  <div className="rounded-2xl border border-[var(--alba-hairline)] divide-y divide-black/[0.06] dark:divide-white/[0.06]">
                    {selectedEntry.quickTestExercises.map((item, idx) => (
                      <div key={`${item.name}:${idx}`} className="p-3 flex items-center justify-between gap-2 text-xs">
                        <div>
                          <p className="font-semibold text-[var(--alba-ink)]">{item.name}</p>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400">
                            {item.muscleGroup} · {item.reps}
                          </p>
                        </div>
                        <span className="font-mono-num text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                          {item.completedSets}/{item.plannedSets} series
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : selectedEntry.matchedRoutine && selectedEntry.matchedRoutine.exercises.length > 0 ? (
                <div className="space-y-2">
                  <p className="text-xs font-bold text-[var(--alba-ink)] flex items-center gap-1.5">
                    <Dumbbell className="w-3.5 h-3.5 text-[#F04E23]" />
                    Estructura de la rutina ({selectedEntry.matchedRoutine.exercises.length} ejercicios)
                  </p>
                  <div className="rounded-2xl border border-[var(--alba-hairline)] divide-y divide-black/[0.06] dark:divide-white/[0.06]">
                    {selectedEntry.matchedRoutine.exercises.map((ex, idx) => (
                      <div key={`${ex.id}:${idx}`} className="p-3 flex items-center justify-between gap-2 text-xs">
                        <div>
                          <p className="font-semibold text-[var(--alba-ink)]">{ex.name}</p>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400">{ex.muscleGroup}</p>
                        </div>
                        <span className="font-mono-num font-semibold text-zinc-700 dark:text-zinc-300">
                          {ex.sets}×{ex.reps}
                          {ex.weightKg > 0 ? ` · ${ex.weightKg} kg` : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  No se registraron marcas individuales en la bitácora para esta sesión.
                </p>
              )}
            </div>

            <div className="pt-4 mt-4 border-t border-[var(--alba-hairline)] flex flex-wrap items-center justify-end gap-2">
              {selectedEntry.matchedRoutine && (
                <button
                  type="button"
                  onClick={() => {
                    const target = selectedEntry.matchedRoutine;
                    setSelectedEntry(null);
                    if (target) onRepeatRoutine(target);
                  }}
                  className="min-h-[44px] px-4 rounded-xl bg-[#F04E23] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#D94017]"
                >
                  <Play className="w-3.5 h-3.5" />
                  Repetir rutina
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedEntry(null)}
                className="min-h-[44px] px-4 rounded-xl border border-[var(--alba-hairline-strong)] text-xs font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-black/[0.04] dark:hover:bg-white/[0.04]"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
