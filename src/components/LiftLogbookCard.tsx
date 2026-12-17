import React, { useMemo, useState } from 'react';
import { Dumbbell, Edit3, Plus, Search, Trash2, Trophy, X } from 'lucide-react';
import { inferExerciseLoadType } from '../data/exerciseCatalog';
import {
  ExerciseLoadType,
  LIFT_MUSCLE_GROUPS,
  LiftLog,
  LiftMuscleGroup,
  SCHEMA_BOUNDS,
  WeightUnit,
} from '../types';
import {
  comparePeriodAttendanceAndVolume,
  formatLiftMetricLabel,
  formatReadableDateEs,
  getTodayKey,
} from '../utils/fitnessUtils';
import {
  convertDisplayToKg,
  convertKgToDisplay,
  formatWeightUnit,
} from '../utils/i18n';
import { buildLiftSharePayload } from '../utils/shareUtils';
import { ShareActionMenu } from './ShareActionMenu';
import { ALBA_CLASSES } from '../design/tokens';
import { Card } from './ui';

interface LiftLogbookCardProps {
  liftLogs: LiftLog[];
  weightUnit?: WeightUnit;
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
    notes?: string;
    dateKey: string;
  }) => Promise<void>;
  onDeleteLift: (logId: string) => Promise<void>;
  onShareToCommunity?: (prefillText: string) => void;
  onShareToChat?: (prefillText: string) => void;
}

const LOAD_TYPE_LABELS: Record<ExerciseLoadType, string> = {
  external_load: 'Carga externa',
  bodyweight: 'Peso corporal',
  weighted_bodyweight: 'Peso corporal lastrado',
  assisted_bodyweight: 'Peso corporal asistido',
  isometric: 'Isométrico (seg.)',
  cardio_distance: 'Cardio / distancia',
};

const QUICK_EXERCISES: { name: string; group: LiftMuscleGroup; loadType: ExerciseLoadType }[] = [
  { name: 'Press de banca plano', group: 'Pecho', loadType: 'external_load' },
  { name: 'Sentadilla libre', group: 'Piernas', loadType: 'external_load' },
  { name: 'Peso muerto', group: 'Espalda', loadType: 'external_load' },
  { name: 'Dominadas pronas estrictas', group: 'Espalda', loadType: 'bodyweight' },
  { name: 'Flexiones de brazos', group: 'Pecho', loadType: 'bodyweight' },
  { name: 'Plancha frontal', group: 'Core', loadType: 'isometric' },
];

export const LiftLogbookCard: React.FC<LiftLogbookCardProps> = ({
  liftLogs,
  weightUnit = 'kg',
  onSaveLift,
  onDeleteLift,
  onShareToCommunity,
  onShareToChat,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [exerciseName, setExerciseName] = useState('');
  const [muscleGroup, setMuscleGroup] = useState<LiftMuscleGroup>('Pecho');
  const [loadType, setLoadType] = useState<ExerciseLoadType>('external_load');
  const [manualLoadType, setManualLoadType] = useState(false);
  const [weightInput, setWeightInput] = useState(() => String(convertKgToDisplay(60, weightUnit)));
  const [addedLoadInput, setAddedLoadInput] = useState(() => String(convertKgToDisplay(10, weightUnit)));
  const [assistanceInput, setAssistanceInput] = useState(() => String(convertKgToDisplay(15, weightUnit)));
  const [durationSecondsInput, setDurationSecondsInput] = useState('40');
  const [setsInput, setSetsInput] = useState('4');
  const [repsInput, setRepsInput] = useState('8');
  const [rpeInput, setRpeInput] = useState('');
  const [notesInput, setNotesInput] = useState('');
  const [dateKey, setDateKey] = useState(getTodayKey());
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [filterGroup, setFilterGroup] = useState<'Todos' | LiftMuscleGroup>('Todos');
  const [searchTerm, setSearchTerm] = useState('');

  // Personal records: loaded weight PR and bodyweight/isometric rep or hold PR
  const prMap = useMemo(() => {
    const map = new Map<string, { maxWeight: number; maxReps: number; maxHold: number }>();
    for (const log of liftLogs) {
      const key = log.exerciseName.trim().toLowerCase();
      const cur = map.get(key) || { maxWeight: 0, maxReps: 0, maxHold: 0 };
      const effectiveW = (log.addedLoadKg ?? 0) > 0 ? log.addedLoadKg! : log.weightKg;
      map.set(key, {
        maxWeight: Math.max(cur.maxWeight, effectiveW),
        maxReps: Math.max(cur.maxReps, log.reps),
        maxHold: Math.max(cur.maxHold, log.durationSeconds || 0),
      });
    }
    return map;
  }, [liftLogs]);

  const filteredLogs = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return liftLogs.filter((l) => {
      if (filterGroup !== 'Todos' && l.muscleGroup !== filterGroup) return false;
      if (!q) return true;
      return (
        l.exerciseName.toLowerCase().includes(q) ||
        l.muscleGroup.toLowerCase().includes(q) ||
        (l.notes || '').toLowerCase().includes(q)
      );
    });
  }, [liftLogs, filterGroup, searchTerm]);

  const summary = useMemo(() => {
    let totalExternalVolume = 0;
    for (const l of liftLogs) {
      const effectiveType =
        l.loadType || inferExerciseLoadType(l.exerciseName, l.weightKg, l.durationSeconds);
      if (effectiveType === 'external_load') {
        totalExternalVolume += l.weightKg * l.sets * l.reps;
      } else if (effectiveType === 'weighted_bodyweight') {
        totalExternalVolume += (l.addedLoadKg ?? l.weightKg) * l.sets * l.reps;
      }
    }
    const totalSets = liftLogs.reduce((acc, l) => acc + l.sets, 0);
    return {
      totalVolume: Math.round(totalExternalVolume),
      totalSets,
      uniqueExercises: prMap.size,
    };
  }, [liftLogs, prMap.size]);

  const periodDelta = useMemo(
    () => comparePeriodAttendanceAndVolume([], liftLogs, 14),
    [liftLogs]
  );

  const resetForm = () => {
    setEditingId(null);
    setExerciseName('');
    setMuscleGroup('Pecho');
    setLoadType('external_load');
    setManualLoadType(false);
    setWeightInput(String(convertKgToDisplay(60, weightUnit)));
    setAddedLoadInput(String(convertKgToDisplay(10, weightUnit)));
    setAssistanceInput(String(convertKgToDisplay(15, weightUnit)));
    setDurationSecondsInput('40');
    setSetsInput('4');
    setRepsInput('8');
    setRpeInput('');
    setNotesInput('');
    setDateKey(getTodayKey());
    setErrorMsg('');
  };

  const handleEdit = (log: LiftLog) => {
    const inferred =
      log.loadType || inferExerciseLoadType(log.exerciseName, log.weightKg, log.durationSeconds);
    setEditingId(log.id);
    setExerciseName(log.exerciseName);
    setMuscleGroup(log.muscleGroup);
    setLoadType(inferred);
    setManualLoadType(true);
    setWeightInput(String(convertKgToDisplay(log.weightKg, weightUnit)));
    setAddedLoadInput(String(convertKgToDisplay(log.addedLoadKg ?? log.weightKg ?? 0, weightUnit)));
    setAssistanceInput(String(convertKgToDisplay(log.assistanceKg ?? 0, weightUnit)));
    setDurationSecondsInput(String(log.durationSeconds ?? 30));
    setSetsInput(String(log.sets));
    setRepsInput(String(log.reps));
    setRpeInput(log.rpe !== undefined ? String(log.rpe) : '');
    setNotesInput(log.notes || '');
    setDateKey(log.dateKey);
    setErrorMsg('');
  };

  const handleNameChange = (val: string) => {
    setExerciseName(val);
    if (!manualLoadType && val.trim().length >= 3) {
      setLoadType(inferExerciseLoadType(val));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const displayWeight =
      loadType === 'external_load'
        ? Number(weightInput)
        : loadType === 'weighted_bodyweight'
        ? Number(addedLoadInput)
        : 0;
    const rawWeight = convertDisplayToKg(displayWeight, weightUnit);
    const addedLoadKg =
      loadType === 'weighted_bodyweight'
        ? Math.max(0, convertDisplayToKg(Number(addedLoadInput) || 0, weightUnit))
        : undefined;
    const assistanceKg =
      loadType === 'assisted_bodyweight'
        ? Math.max(0, convertDisplayToKg(Number(assistanceInput) || 0, weightUnit))
        : undefined;
    const durationSeconds =
      loadType === 'isometric' ? Math.max(1, Math.round(Number(durationSecondsInput) || 30)) : undefined;

    const sets = Number(setsInput);
    const reps = loadType === 'isometric' ? 1 : Number(repsInput);
    const rpe = rpeInput.trim() ? Number(rpeInput) : undefined;

    if (!exerciseName.trim()) {
      setErrorMsg('Escribe el nombre del ejercicio.');
      return;
    }
    if (
      !Number.isFinite(displayWeight) ||
      rawWeight < SCHEMA_BOUNDS.MIN_LIFT_WEIGHT_KG ||
      rawWeight > SCHEMA_BOUNDS.MAX_LIFT_WEIGHT_KG
    ) {
      setErrorMsg(
        `El peso debe estar entre ${convertKgToDisplay(SCHEMA_BOUNDS.MIN_LIFT_WEIGHT_KG, weightUnit)} y ${convertKgToDisplay(SCHEMA_BOUNDS.MAX_LIFT_WEIGHT_KG, weightUnit)} ${weightUnit}.`
      );
      return;
    }
    if (
      !Number.isFinite(sets) ||
      sets < SCHEMA_BOUNDS.MIN_LIFT_SETS ||
      sets > SCHEMA_BOUNDS.MAX_LIFT_SETS
    ) {
      setErrorMsg(
        `Las series deben estar entre ${SCHEMA_BOUNDS.MIN_LIFT_SETS} y ${SCHEMA_BOUNDS.MAX_LIFT_SETS}.`
      );
      return;
    }
    if (
      !Number.isFinite(reps) ||
      reps < SCHEMA_BOUNDS.MIN_LIFT_REPS ||
      reps > SCHEMA_BOUNDS.MAX_LIFT_REPS
    ) {
      setErrorMsg(
        `Las repeticiones deben estar entre ${SCHEMA_BOUNDS.MIN_LIFT_REPS} y ${SCHEMA_BOUNDS.MAX_LIFT_REPS}.`
      );
      return;
    }
    if (rpe !== undefined && (!Number.isFinite(rpe) || rpe < 1 || rpe > 10)) {
      setErrorMsg('El RPE opcional debe estar entre 1 y 10.');
      return;
    }

    setSaving(true);
    try {
      await onSaveLift({
        id: editingId || undefined,
        exerciseName: exerciseName.trim(),
        muscleGroup,
        loadType,
        weightKg: rawWeight,
        addedLoadKg,
        assistanceKg,
        sets,
        reps,
        durationSeconds,
        rpe,
        notes: notesInput.trim(),
        dateKey,
      });
      resetForm();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No pudimos guardar la anotación.'
      );
    } finally {
      setSaving(false);
    }
  };

  const previewWeight =
    loadType === 'external_load'
      ? Number(weightInput) || 0
      : loadType === 'weighted_bodyweight'
      ? Number(addedLoadInput) || 0
      : 0;
  const previewSets = Number(setsInput) || 0;
  const previewReps = loadType === 'isometric' ? 1 : Number(repsInput) || 0;
  const previewVolume = Math.round(previewWeight * previewSets * previewReps);
  const preview1Rm =
    previewWeight > 0
      ? previewReps > 1
        ? Math.round(previewWeight * (1 + previewReps / 30))
        : Math.round(previewWeight)
      : 0;

  return (
    <Card padding="lg" className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[var(--alba-hairline)]">
        <div>
          <p className="text-xs font-semibold text-[#F04E23] inline-flex items-center gap-1.5">
            <Dumbbell className="w-3.5 h-3.5" />
            Cuaderno de Entrenamiento
          </p>
          <h3 className="mt-0.5 font-display text-lg font-bold text-[var(--alba-ink)]">
            Anotaciones de carga, peso corporal, series y PRs
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs font-mono-num text-zinc-600 dark:text-zinc-300">
          <span>
            <strong className="text-[var(--alba-ink)]">{liftLogs.length}</strong> registros
          </span>
          <span>
            · <strong className="text-[var(--alba-ink)]">{summary.totalSets}</strong> series
          </span>
          <span>
            ·{' '}
            <strong className="text-[#F04E23]">
              {formatWeightUnit(summary.totalVolume, weightUnit, 0)}
            </strong>{' '}
            vol. cargado
          </span>
          {periodDelta.hasEnoughData && periodDelta.previousExecutedSets > 0 && (() => {
            const pct = Math.round(
              ((periodDelta.currentExecutedSets - periodDelta.previousExecutedSets) /
                periodDelta.previousExecutedSets) *
                100
            );
            return (
              <span className="px-2 py-0.5 rounded-lg bg-[var(--alba-surface-subtle)] font-semibold">
                14d: {pct >= 0 ? '+' : ''}
                {pct}%
              </span>
            );
          })()}
        </div>
      </div>

      {/* Quick exercise suggestions */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className={`text-xs font-medium ${ALBA_CLASSES.textMuted} mr-1`}>
          Atajos:
        </span>
        {QUICK_EXERCISES.map((ex) => (
          <button
            key={ex.name}
            type="button"
            onClick={() => {
              setExerciseName(ex.name);
              setMuscleGroup(ex.group);
              setLoadType(ex.loadType);
              setManualLoadType(false);
            }}
            className="min-h-[36px] px-3 rounded-xl bg-[var(--alba-surface-subtle)] border border-[var(--alba-hairline)] text-xs font-medium text-[var(--alba-ink-secondary)] hover:border-[#F04E23] transition-colors"
          >
            {ex.name}
          </button>
        ))}
      </div>

      {/* Lift Entry Form */}
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-4">
            <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
              Ejercicio
            </label>
            <input
              type="text"
              required
              maxLength={SCHEMA_BOUNDS.MAX_EXERCISE_NAME}
              value={exerciseName}
              onChange={(e) => handleNameChange(e.target.value)}
              placeholder="Ej. Dominadas pronas o Press banca"
              className="w-full min-h-[42px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-sm"
            />
          </div>
          <div className="sm:col-span-3">
            <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
              Modalidad
            </label>
            <select
              value={loadType}
              onChange={(e) => {
                setLoadType(e.target.value as ExerciseLoadType);
                setManualLoadType(true);
              }}
              className="w-full min-h-[42px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-2.5 text-xs"
            >
              {Object.entries(LOAD_TYPE_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
              Grupo
            </label>
            <select
              value={muscleGroup}
              onChange={(e) => setMuscleGroup(e.target.value as LiftMuscleGroup)}
              className="w-full min-h-[42px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-2 text-xs"
            >
              {LIFT_MUSCLE_GROUPS.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-3">
            <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
              Fecha
            </label>
            <input
              type="date"
              required
              value={dateKey}
              onChange={(e) => setDateKey(e.target.value)}
              className="w-full min-h-[42px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs font-mono-num"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {loadType === 'external_load' && (
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                Carga ({weightUnit})
              </label>
              <input
                type="number"
                required
                min={convertKgToDisplay(SCHEMA_BOUNDS.MIN_LIFT_WEIGHT_KG, weightUnit)}
                max={convertKgToDisplay(SCHEMA_BOUNDS.MAX_LIFT_WEIGHT_KG, weightUnit)}
                step="0.5"
                value={weightInput}
                onChange={(e) => setWeightInput(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-sm font-mono-num"
              />
            </div>
          )}
          {loadType === 'weighted_bodyweight' && (
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                Lastre añadido (+{weightUnit})
              </label>
              <input
                type="number"
                required
                min={0}
                max={convertKgToDisplay(250, weightUnit)}
                step="0.5"
                value={addedLoadInput}
                onChange={(e) => setAddedLoadInput(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-sm font-mono-num"
              />
            </div>
          )}
          {loadType === 'assisted_bodyweight' && (
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                Asistencia (-{weightUnit})
              </label>
              <input
                type="number"
                required
                min={0}
                max={convertKgToDisplay(200, weightUnit)}
                step="0.5"
                value={assistanceInput}
                onChange={(e) => setAssistanceInput(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-sm font-mono-num"
              />
            </div>
          )}
          {loadType === 'isometric' && (
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                Retención (seg)
              </label>
              <input
                type="number"
                required
                min={1}
                max={3600}
                value={durationSecondsInput}
                onChange={(e) => setDurationSecondsInput(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-sm font-mono-num"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
              Series
            </label>
            <input
              type="number"
              required
              min={SCHEMA_BOUNDS.MIN_LIFT_SETS}
              max={SCHEMA_BOUNDS.MAX_LIFT_SETS}
              value={setsInput}
              onChange={(e) => setSetsInput(e.target.value)}
              className="w-full min-h-[42px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-sm font-mono-num"
            />
          </div>

          {loadType !== 'isometric' && (
            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                Repeticiones
              </label>
              <input
                type="number"
                required
                min={SCHEMA_BOUNDS.MIN_LIFT_REPS}
                max={SCHEMA_BOUNDS.MAX_LIFT_REPS}
                value={repsInput}
                onChange={(e) => setRepsInput(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-sm font-mono-num"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
              RPE (1-10, opc.)
            </label>
            <input
              type="number"
              min={1}
              max={10}
              step="0.5"
              value={rpeInput}
              onChange={(e) => setRpeInput(e.target.value)}
              placeholder="Ej. 8.5"
              className="w-full min-h-[42px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-sm font-mono-num"
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <input
            type="text"
            maxLength={SCHEMA_BOUNDS.MAX_LIFT_NOTES}
            value={notesInput}
            onChange={(e) => setNotesInput(e.target.value)}
            placeholder="Anotación técnica opcional (ej. pausa 2s abajo, agarre prono)"
            className="flex-1 min-h-[42px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs sm:text-sm"
          />

          <div className="flex items-center gap-2 shrink-0">
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="min-h-[42px] px-3.5 rounded-xl border border-[var(--alba-hairline-strong)] text-xs font-semibold inline-flex items-center gap-1"
              >
                <X className="w-3.5 h-3.5" />
                Cancelar
              </button>
            )}
            <button
              type="submit"
              disabled={saving}
              className="min-h-[42px] px-5 rounded-xl bg-[#F04E23] text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#D94017] disabled:opacity-50 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              {saving ? 'Guardando...' : editingId ? 'Actualizar marca' : 'Anotar serie'}
            </button>
          </div>
        </div>

        <p className={`text-xs font-mono-num ${ALBA_CLASSES.textMuted}`}>
          {loadType === 'external_load' || loadType === 'weighted_bodyweight' ? (
            <>
              Volumen carga:{' '}
              <strong className="text-[var(--alba-ink)]">
                {previewVolume} {weightUnit}
              </strong>{' '}
              · 1RM estimado (Epley: carga × (1 + reps/30)):{' '}
              <strong className="text-[var(--alba-ink)]">
                {preview1Rm} {weightUnit}
              </strong>
            </>
          ) : loadType === 'isometric' ? (
            <>
              Trabajo isométrico total:{' '}
              <strong className="text-[var(--alba-ink)]">
                {previewSets * Math.max(1, Number(durationSecondsInput) || 0)} s
              </strong>{' '}
              ({previewSets} series)
            </>
          ) : (
            <>
              Repeticiones totales:{' '}
              <strong className="text-[var(--alba-ink)]">
                {previewSets * previewReps} reps
              </strong>{' '}
              ({LOAD_TYPE_LABELS[loadType]})
            </>
          )}
        </p>

        {errorMsg && <p className="text-xs font-semibold text-red-500">{errorMsg}</p>}
      </form>

      {/* Filter & Search Bar */}
      {liftLogs.length > 0 && (
        <div className="pt-4 border-t border-[var(--alba-hairline)] flex flex-col md:flex-row md:items-center gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              maxLength={60}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar ejercicio o anotación..."
              className="w-full min-h-[40px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] pl-9 pr-3 text-xs"
            />
          </div>

          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
            {(['Todos', ...LIFT_MUSCLE_GROUPS] as const).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setFilterGroup(g)}
                className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  filterGroup === g
                    ? 'bg-[#111315] dark:bg-white text-white dark:text-[#111315]'
                    : 'text-zinc-500 dark:text-zinc-400 hover:bg-black/[0.04] dark:hover:bg-white/[0.04]'
                }`}
              >
                {g}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Records List */}
      {filteredLogs.length === 0 ? (
        <p className="py-6 text-center text-xs text-zinc-500 dark:text-zinc-400">
          {liftLogs.length === 0
            ? 'Aún no tienes anotaciones registradas. Añade tu primer ejercicio arriba.'
            : 'Ninguna anotación coincide con ese filtro.'}
        </p>
      ) : (
        <div className="divide-y divide-black/[0.06] dark:divide-white/[0.06]">
          {filteredLogs.map((log) => {
            const prEntry = prMap.get(log.exerciseName.trim().toLowerCase());
            const effectiveType =
              log.loadType ||
              inferExerciseLoadType(log.exerciseName, log.weightKg, log.durationSeconds);
            const effectiveW = (log.addedLoadKg ?? 0) > 0 ? log.addedLoadKg! : log.weightKg;
            const isPr =
              effectiveType === 'external_load' || effectiveType === 'weighted_bodyweight'
                ? effectiveW > 0 && prEntry?.maxWeight === effectiveW
                : effectiveType === 'isometric'
                ? (log.durationSeconds || 0) > 0 && prEntry?.maxHold === (log.durationSeconds || 0)
                : prEntry?.maxReps === log.reps;
            const sharePayload = buildLiftSharePayload(log);
            const metricLabel =
              weightUnit === 'lb' &&
              (effectiveType === 'external_load' ||
                effectiveType === 'weighted_bodyweight' ||
                effectiveType === 'assisted_bodyweight')
                ? effectiveType === 'external_load'
                  ? `${formatWeightUnit(log.weightKg, 'lb')} × ${log.sets}×${log.reps}`
                  : effectiveType === 'weighted_bodyweight'
                  ? `PC +${formatWeightUnit(log.addedLoadKg ?? log.weightKg, 'lb')} · ${log.sets}×${log.reps}`
                  : `Asist. -${formatWeightUnit(log.assistanceKg ?? 0, 'lb')} · ${log.sets}×${log.reps}`
                : formatLiftMetricLabel(log);

            return (
              <div
                key={log.id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-[var(--alba-ink)]">
                      {log.exerciseName}
                    </span>
                    <span className="text-xs font-semibold text-[#F04E23]">
                      · {log.muscleGroup}
                    </span>
                    {isPr && (
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-600 dark:text-amber-400">
                        <Trophy className="w-3.5 h-3.5" />
                        PR
                      </span>
                    )}
                  </div>

                  <p className="text-xs font-mono-num text-zinc-600 dark:text-zinc-300">
                    <strong className="text-[var(--alba-ink)]">{metricLabel}</strong>
                    {log.rpe !== undefined ? ` · RPE ${log.rpe}` : ''} ·{' '}
                    <span className="text-zinc-500">{formatReadableDateEs(log.dateKey)}</span>
                  </p>

                  {log.notes && (
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">{log.notes}</p>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <ShareActionMenu
                    payload={sharePayload}
                    compact
                    label={`Compartir ${log.exerciseName}`}
                    onShareToCommunity={onShareToCommunity}
                    onShareToChat={onShareToChat}
                  />
                  <button
                    type="button"
                    onClick={() => handleEdit(log)}
                    aria-label={`Editar ${log.exerciseName}`}
                    className="min-h-[44px] min-w-[44px] rounded-xl border border-[var(--alba-hairline-strong)] flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.04] dark:hover:bg-white/[0.04]"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void onDeleteLift(log.id)}
                    aria-label={`Eliminar ${log.exerciseName}`}
                    className="min-h-[44px] min-w-[44px] rounded-xl border border-[var(--alba-hairline-strong)] flex items-center justify-center text-zinc-400 hover:text-red-500 hover:border-red-500/40"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
};
