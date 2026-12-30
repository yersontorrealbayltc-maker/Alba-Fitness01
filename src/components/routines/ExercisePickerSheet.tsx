import React, { useMemo, useState } from 'react';
import { SectionSkeleton } from '../ui';
import {
  AlertTriangle,
  ArrowLeftRight,
  Clock,
  Dumbbell,
  Info,
  Plus,
  Search,
  Sparkles,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  CustomExerciseRecord,
  ExerciseLoadType,
  FitnessLevel,
  LIFT_MUSCLE_GROUPS,
  SCHEMA_BOUNDS,
} from '../../types';
import {
  buildUnifiedExercisePickerList,
  readFavoriteExerciseIds,
  readRecentExerciseIds,
  recordRecentExerciseId,
  toggleFavoriteExerciseId,
  UnifiedPickerExercise,
} from '../../utils/routineBuilderUtils';
import { uploadMediaWithFallback } from '../../utils/storageUpload';

export interface ExercisePickerSheetProps {
  uid: string;
  customExercises: CustomExerciseRecord[];
  loadingCustom?: boolean;
  onSelectExercise: (exercise: UnifiedPickerExercise) => void;
  onSaveCustomExercise: (
    payload: Omit<CustomExerciseRecord, 'id' | 'userId' | 'createdAt' | 'updatedAt'> & {
      id?: string;
    }
  ) => Promise<CustomExerciseRecord>;
  onDeleteCustomExercise?: (exerciseId: string) => Promise<void>;
  onClose: () => void;
}

const MUSCLE_FILTER_OPTIONS = [
  'all',
  ...LIFT_MUSCLE_GROUPS,
] as const;

const EQUIPMENT_FILTER_OPTIONS = [
  { id: 'all', label: 'Todo equipo' },
  { id: 'barra', label: 'Barra' },
  { id: 'mancuernas', label: 'Mancuernas' },
  { id: 'polea', label: 'Polea' },
  { id: 'maquina', label: 'Máquina' },
  { id: 'peso_corporal', label: 'Peso corporal' },
  { id: 'barra_fija_paralelas', label: 'Barra fija / paralelas' },
  { id: 'gym', label: 'Gimnasio completo' },
  { id: 'custom', label: 'Personalizado' },
];

const PATTERN_FILTER_OPTIONS = [
  { id: 'all', label: 'Todos los patrones' },
  { id: 'empuje', label: 'Empuje' },
  { id: 'traccion', label: 'Tracción / Tirón' },
  { id: 'sentadilla', label: 'Sentadilla / Pierna' },
  { id: 'bisagra', label: 'Bisagra / Cadera' },
  { id: 'core', label: 'Core / Estabilidad' },
];

const LOAD_TYPE_OPTIONS: Array<{ id: ExerciseLoadType; label: string }> = [
  { id: 'external_load', label: 'Peso externo (kg)' },
  { id: 'bodyweight', label: 'Peso corporal' },
  { id: 'isometric', label: 'Isométrico (segundos)' },
  { id: 'cardio_distance', label: 'Tiempo / Distancia' },
];

const LEVEL_LABELS_ES: Record<FitnessLevel, string> = {
  beginner: 'Principiante',
  intermediate: 'Intermedio',
  advanced: 'Avanzado',
};

const DISCIPLINE_FILTER_OPTIONS = [
  { id: 'all', label: 'Todas las disciplinas' },
  { id: 'hypertrophy', label: 'Hipertrofia / Gimnasio' },
  { id: 'strength', label: 'Fuerza' },
  { id: 'calisthenics', label: 'Calistenia' },
  { id: 'gymnastics', label: 'Gimnasia' },
  { id: 'mobility', label: 'Movilidad' },
  { id: 'cardio', label: 'Resistencia / Potencia' },
  { id: 'sports', label: 'Preparación deportiva' },
];

export const ExercisePickerSheet: React.FC<ExercisePickerSheetProps> = ({
  uid,
  customExercises,
  loadingCustom = false,
  onSelectExercise,
  onSaveCustomExercise,
  onDeleteCustomExercise,
  onClose,
}) => {
  const [queryText, setQueryText] = useState('');
  const [muscleFilter, setMuscleFilter] = useState<string>('all');
  const [equipmentFilter, setEquipmentFilter] = useState<string>('all');
  const [disciplineFilter, setDisciplineFilter] = useState<string>('all');
  const [patternFilter, setPatternFilter] = useState<string>('all');
  const [levelFilter, setLevelFilter] = useState<'all' | FitnessLevel>('all');
  const [pickerScope, setPickerScope] = useState<'all' | 'favorites' | 'recent' | 'custom'>('all');
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => readFavoriteExerciseIds(uid));
  const [recentIds, setRecentIds] = useState<string[]>(() => readRecentExerciseIds(uid));
  const [inspectedExerciseId, setInspectedExerciseId] = useState<string | null>(null);
  const [compareIds, setCompareIds] = useState<string[]>([]);

  // Custom exercise builder state
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customMuscle, setCustomMuscle] = useState<string>('Pecho');
  const [customSecondary, setCustomSecondary] = useState<string[]>([]);
  const [customEquipment, setCustomEquipment] = useState('Mancuernas');
  const [customLoadType, setCustomLoadType] = useState<ExerciseLoadType>('external_load');
  const [customDifficulty, setCustomDifficulty] = useState<FitnessLevel>('intermediate');
  const [customPattern, setCustomPattern] = useState('Personalizado');
  const [customNotes, setCustomNotes] = useState('');
  const [customPhotoUrl, setCustomPhotoUrl] = useState('');
  const [customVideoUrl, setCustomVideoUrl] = useState('');
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [savingCustom, setSavingCustom] = useState(false);
  const [customError, setCustomError] = useState('');

  const unifiedExercises = useMemo(
    () => buildUnifiedExercisePickerList(customExercises),
    [customExercises]
  );

  const filteredExercises = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    const list = unifiedExercises.filter((ex) => {
      if (pickerScope === 'custom' && !ex.isCustom) return false;
      if (pickerScope === 'favorites' && !favoriteIds.includes(ex.id)) return false;
      if (pickerScope === 'recent' && !recentIds.includes(ex.id)) return false;

      if (disciplineFilter !== 'all') {
        const discHaystack = ex.disciplines.join(' ').toLowerCase();
        if (disciplineFilter === 'hypertrophy' && !/hypertrophy|hipertrofia/.test(discHaystack))
          return false;
        if (disciplineFilter === 'strength' && !/strength|fuerza|weighted/.test(discHaystack))
          return false;
        if (disciplineFilter === 'calisthenics' && !/calisthenics|calistenia/.test(discHaystack))
          return false;
        if (disciplineFilter === 'gymnastics' && !/gymnastics|gimnasia/.test(discHaystack))
          return false;
        if (disciplineFilter === 'mobility' && !/mobility|movilidad/.test(discHaystack))
          return false;
        if (
          disciplineFilter === 'cardio' &&
          !/cardio|endurance|conditioning|speed_power|hiit|resistencia|potencia/.test(discHaystack)
        )
          return false;
        if (disciplineFilter === 'sports' && !/sports|deport/.test(discHaystack)) return false;
      }

      if (muscleFilter !== 'all') {
        const groupMatch = ex.muscleGroup.toLowerCase().includes(muscleFilter.toLowerCase());
        const secMatch = ex.secondaryMuscles.some((s) =>
          s.toLowerCase().includes(muscleFilter.toLowerCase())
        );
        if (!groupMatch && !secMatch) return false;
      }
      if (equipmentFilter !== 'all') {
        if (equipmentFilter === 'custom') {
          if (!ex.isCustom) return false;
        } else {
          const eqStr = `${ex.equipment} ${ex.equipmentLabel}`.toLowerCase();
          if (equipmentFilter === 'mancuernas' && !eqStr.includes('mancuerna') && !eqStr.includes('dumbbell'))
            return false;
          else if (equipmentFilter === 'barra' && !eqStr.includes('barra')) return false;
          else if (equipmentFilter === 'polea' && !eqStr.includes('polea')) return false;
          else if (equipmentFilter === 'maquina' && !eqStr.includes('maquina') && !eqStr.includes('máquina'))
            return false;
          else if (
            equipmentFilter === 'peso_corporal' &&
            !eqStr.includes('peso_corporal') &&
            !eqStr.includes('corporal') &&
            !eqStr.includes('bodyweight')
          )
            return false;
          else if (
            equipmentFilter === 'barra_fija_paralelas' &&
            !eqStr.includes('paralela') &&
            !eqStr.includes('barra_fija') &&
            !eqStr.includes('barra fija')
          )
            return false;
          else if (equipmentFilter === 'gym' && ex.equipment !== 'gym') return false;
        }
      }
      if (patternFilter !== 'all') {
        const pat = `${ex.movementPattern} ${ex.name}`.toLowerCase();
        if (patternFilter === 'empuje' && !/empuje|press|flexion|fondo/.test(pat)) return false;
        if (
          patternFilter === 'traccion' &&
          !/tracc|tiron|tirón|remo|dominada|jalon|jalón|curl/.test(pat)
        )
          return false;
        if (
          patternFilter === 'sentadilla' &&
          !/sentadilla|squat|prensa|zancada|cuadricep|pierna/.test(pat)
        )
          return false;
        if (
          patternFilter === 'bisagra' &&
          !/bisagra|cadera|peso muerto|hip thrust|puente|rumano|isquio/.test(pat)
        )
          return false;
        if (
          patternFilter === 'core' &&
          !/core|plancha|abdom|hollow|l-sit|estabil|isom/.test(pat)
        )
          return false;
      }
      if (levelFilter !== 'all' && ex.difficulty !== levelFilter) return false;
      if (q) {
        const haystack = `${ex.name} ${ex.description} ${ex.muscleGroup} ${ex.secondaryMuscles.join(' ')} ${ex.movementPattern} ${ex.equipmentLabel}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    if (pickerScope === 'recent') {
      return [...list].sort((a, b) => recentIds.indexOf(a.id) - recentIds.indexOf(b.id));
    }
    return list;
  }, [
    unifiedExercises,
    pickerScope,
    favoriteIds,
    recentIds,
    disciplineFilter,
    muscleFilter,
    equipmentFilter,
    patternFilter,
    levelFilter,
    queryText,
  ]);

  const inspectedExercise = useMemo(
    () => unifiedExercises.find((e) => e.id === inspectedExerciseId) || null,
    [unifiedExercises, inspectedExerciseId]
  );

  const comparedExercises = useMemo(
    () =>
      compareIds
        .map((id) => unifiedExercises.find((e) => e.id === id))
        .filter((item): item is UnifiedPickerExercise => Boolean(item)),
    [compareIds, unifiedExercises]
  );

  const handlePickExercise = (ex: UnifiedPickerExercise) => {
    setRecentIds(recordRecentExerciseId(uid, ex.id));
    onSelectExercise(ex);
  };

  const handleToggleFavorite = (exerciseId: string) => {
    setFavoriteIds(toggleFavoriteExerciseId(uid, exerciseId));
  };

  const handleToggleCompare = (exerciseId: string) => {
    setCompareIds((prev) =>
      prev.includes(exerciseId)
        ? prev.filter((id) => id !== exerciseId)
        : [...prev.slice(-1), exerciseId]
    );
  };

  const toggleSecondaryMuscle = (m: string) => {
    setCustomSecondary((prev) =>
      prev.includes(m) ? prev.filter((item) => item !== m) : [...prev, m].slice(0, 4)
    );
  };

  const handleMediaFileUpload = async (
    file: File | undefined,
    kind: 'photo' | 'video'
  ) => {
    if (!file) return;
    setCustomError('');
    setUploadingMedia(true);
    try {
      const url = await uploadMediaWithFallback({
        uid,
        category: kind === 'photo' ? 'private_photo' : 'private_video',
        mediaSource: file,
      });
      if (kind === 'photo') {
        setCustomPhotoUrl(url);
      } else {
        setCustomVideoUrl(url);
      }
    } catch (err) {
      setCustomError(
        err instanceof Error
          ? err.message
          : 'No pudimos subir el archivo multimedia.'
      );
    } finally {
      setUploadingMedia(false);
    }
  };

  const handleCreateCustomExercise = async (e: React.FormEvent) => {
    e.preventDefault();
    setCustomError('');
    const trimmed = customName.trim();
    if (!trimmed) {
      setCustomError('Escribe un nombre para tu ejercicio personalizado.');
      return;
    }
    if (customPhotoUrl.trim()) {
      try {
        const u = new URL(customPhotoUrl.trim());
        if (u.protocol !== 'https:') {
          setCustomError('La URL de la foto debe usar protocolo https://.');
          return;
        }
      } catch {
        setCustomError('La URL de la foto no es válida.');
        return;
      }
    }
    if (customVideoUrl.trim()) {
      try {
        const u = new URL(customVideoUrl.trim());
        if (u.protocol !== 'https:') {
          setCustomError('La URL del video debe usar protocolo https://.');
          return;
        }
      } catch {
        setCustomError('La URL del video no es válida.');
        return;
      }
    }

    setSavingCustom(true);
    try {
      const cleanVideo = customVideoUrl.trim();
      const cleanPhoto = customPhotoUrl.trim();
      const mediaUrl = cleanVideo || cleanPhoto || '';
      const mediaType: 'image' | 'video' | 'none' = cleanVideo
        ? 'video'
        : cleanPhoto
        ? 'image'
        : 'none';

      const saved = await onSaveCustomExercise({
        name: trimmed.slice(0, SCHEMA_BOUNDS.MAX_EXERCISE_NAME),
        muscleGroup: customMuscle,
        secondaryMuscles: customSecondary,
        equipment: customEquipment.trim() || 'Personalizado',
        loadType: customLoadType,
        difficulty: customDifficulty,
        notes: customNotes.trim().slice(0, SCHEMA_BOUNDS.MAX_TEMPO_NOTES),
        ...(mediaUrl ? { mediaUrl, mediaType } : { mediaType: 'none' }),
      });

      const createdItem: UnifiedPickerExercise = {
        id: `custom-${saved.id}`,
        name: saved.name,
        description:
          saved.notes ||
          `Ejercicio personalizado enfocado en ${saved.muscleGroup} con ${saved.equipment}.`,
        muscleGroup: saved.muscleGroup,
        secondaryMuscles: saved.secondaryMuscles || [],
        equipment: saved.equipment,
        equipmentLabel: saved.equipment,
        disciplines: ['custom', saved.loadType === 'isometric' ? 'calisthenics' : 'hypertrophy'],
        movementPattern: customPattern.trim() || 'Personalizado',
        contractionType: saved.loadType === 'isometric' ? 'isométrica' : 'concéntrica-excéntrica',
        difficulty: saved.difficulty || 'intermediate',
        complexity: saved.difficulty === 'advanced' ? 'alta' : 'media',
        loadType: saved.loadType,
        defaultReps: saved.loadType === 'isometric' ? '30 s' : '10',
        defaultRestSeconds: 90,
        notesHint: saved.notes || undefined,
        techniqueCues: saved.notes ? [saved.notes] : ['Control técnico completo en cada serie.'],
        commonMistakes: ['Perder postura bajo fatiga.'],
        rangeOfMotion: 'Rango completo controlado sin molestia articular.',
        progressions: [],
        regressions: [],
        substitutions: [],
        precautions: ['Suspende si aparece dolor articular agudo.'],
        compatibleTechniques: ['Series tradicionales', 'Tempo controlado'],
        demoStatus: saved.mediaType && saved.mediaType !== 'none' ? 'user_media' : 'not_available',
        demoNotice:
          saved.mediaType && saved.mediaType !== 'none'
            ? 'Demostración multimedia añadida por el usuario.'
            : 'Demostración visual aún no disponible para este ejercicio.',
        photoUrl: saved.mediaType === 'image' && saved.mediaUrl ? saved.mediaUrl : undefined,
        videoUrl: saved.mediaType === 'video' && saved.mediaUrl ? saved.mediaUrl : undefined,
        isCustom: true,
        customExerciseId: saved.id,
      };

      setShowCustomForm(false);
      setCustomName('');
      setCustomNotes('');
      setCustomPhotoUrl('');
      setCustomVideoUrl('');
      setCustomSecondary([]);
      handlePickExercise(createdItem);
    } catch (err) {
      setCustomError(
        err instanceof Error
          ? err.message
          : 'No pudimos guardar el ejercicio personalizado.'
      );
    } finally {
      setSavingCustom(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Buscador y catálogo de ejercicios"
      className="fixed inset-0 z-[60] flex items-end md:items-center justify-center bg-black/75 p-0 md:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-4xl rounded-t-3xl md:rounded-3xl bg-[var(--alba-surface)] border border-[var(--alba-hairline)] shadow-2xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="w-10 h-1.5 bg-zinc-300 dark:bg-zinc-700 rounded-full mx-auto mt-3 md:hidden" />

        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--alba-hairline)] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h3 className="font-display text-lg font-extrabold text-[var(--alba-ink)]">
              Seleccionar ejercicio ({unifiedExercises.length})
            </h3>
            <p className="text-xs text-[var(--alba-ink-muted)]">
              Catálogo Alba unificado y tus ejercicios personalizados ilimitados
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowCustomForm((prev) => !prev)}
              className="min-h-[44px] px-3.5 rounded-xl bg-[var(--alba-accent)] text-white text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[var(--alba-accent-hover)] whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              {showCustomForm ? 'Volver al catálogo' : 'Crear ejercicio personalizado'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar selector de ejercicios"
              className="min-h-[44px] min-w-[44px] rounded-xl border border-[var(--alba-hairline-strong)] flex items-center justify-center text-[var(--alba-ink-secondary)] hover:bg-[var(--alba-surface-subtle)]"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {showCustomForm ? (
            <form onSubmit={handleCreateCustomExercise} className="space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="font-display text-base font-bold text-[var(--alba-ink)] flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[var(--alba-accent)]" />
                  Nuevo ejercicio personalizado
                </h4>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-[var(--alba-ink-secondary)] mb-1">
                    Nombre del ejercicio
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={SCHEMA_BOUNDS.MAX_EXERCISE_NAME}
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    placeholder="Ej. Remo Pendlay en cajón"
                    className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--alba-ink-secondary)] mb-1">
                    Músculo principal
                  </label>
                  <select
                    value={customMuscle}
                    onChange={(e) => setCustomMuscle(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-sm"
                  >
                    {LIFT_MUSCLE_GROUPS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--alba-ink-secondary)] mb-1">
                    Equipamiento
                  </label>
                  <input
                    type="text"
                    maxLength={50}
                    value={customEquipment}
                    onChange={(e) => setCustomEquipment(e.target.value)}
                    placeholder="Ej. Barra, Mancuernas, Anillas"
                    className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--alba-ink-secondary)] mb-1">
                    Tipo de carga
                  </label>
                  <select
                    value={customLoadType}
                    onChange={(e) => setCustomLoadType(e.target.value as ExerciseLoadType)}
                    className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-sm"
                  >
                    {LOAD_TYPE_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--alba-ink-secondary)] mb-1">
                    Dificultad
                  </label>
                  <select
                    value={customDifficulty}
                    onChange={(e) => setCustomDifficulty(e.target.value as FitnessLevel)}
                    className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-sm"
                  >
                    <option value="beginner">Principiante</option>
                    <option value="intermediate">Intermedio</option>
                    <option value="advanced">Avanzado</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--alba-ink-secondary)] mb-1">
                    Patrón de movimiento
                  </label>
                  <input
                    type="text"
                    maxLength={60}
                    value={customPattern}
                    onChange={(e) => setCustomPattern(e.target.value)}
                    placeholder="Empuje, Tracción, Bisagra..."
                    className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-sm"
                  />
                </div>
              </div>

              <div>
                <span className="block text-xs font-semibold text-[var(--alba-ink-secondary)] mb-1.5">
                  Músculos secundarios (opcional, máx. 4)
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {LIFT_MUSCLE_GROUPS.filter((m) => m !== customMuscle).map((m) => {
                    const active = customSecondary.includes(m);
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() => toggleSecondaryMuscle(m)}
                        className={`min-h-[44px] px-3 rounded-xl border text-xs font-semibold transition-colors ${
                          active
                            ? 'bg-[var(--alba-accent)] border-[var(--alba-accent)] text-white'
                            : 'border-[var(--alba-hairline-strong)] text-[var(--alba-ink-secondary)]'
                        }`}
                      >
                        {m}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[var(--alba-ink-secondary)]">
                    Foto opcional (URL https:// o subir archivo)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="url"
                      value={customPhotoUrl}
                      onChange={(e) => setCustomPhotoUrl(e.target.value)}
                      placeholder="https://..."
                      className="flex-1 min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs"
                    />
                    <label className="min-h-[44px] px-3 rounded-xl border border-[var(--alba-hairline-strong)] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--alba-surface-subtle)]">
                      <Upload className="w-3.5 h-3.5 text-[var(--alba-accent)]" />
                      <span>Subir</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="sr-only"
                        disabled={uploadingMedia}
                        onChange={(e) =>
                          void handleMediaFileUpload(e.target.files?.[0], 'photo')
                        }
                      />
                    </label>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[var(--alba-ink-secondary)]">
                    Video opcional (URL https:// o subir MP4/WebM)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="url"
                      value={customVideoUrl}
                      onChange={(e) => setCustomVideoUrl(e.target.value)}
                      placeholder="https://..."
                      className="flex-1 min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-xs"
                    />
                    <label className="min-h-[44px] px-3 rounded-xl border border-[var(--alba-hairline-strong)] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--alba-surface-subtle)]">
                      <Upload className="w-3.5 h-3.5 text-[var(--alba-accent)]" />
                      <span>Subir</span>
                      <input
                        type="file"
                        accept="video/mp4,video/webm"
                        className="sr-only"
                        disabled={uploadingMedia}
                        onChange={(e) =>
                          void handleMediaFileUpload(e.target.files?.[0], 'video')
                        }
                      />
                    </label>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--alba-ink-secondary)] mb-1">
                  Notas técnicas (opcional)
                </label>
                <input
                  type="text"
                  maxLength={SCHEMA_BOUNDS.MAX_TEMPO_NOTES}
                  value={customNotes}
                  onChange={(e) => setCustomNotes(e.target.value)}
                  placeholder="Ej. Mantener escápulas deprimidas y pausa 1s abajo"
                  className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-3 text-sm"
                />
              </div>

              {customError && (
                <p role="alert" className="text-xs font-semibold text-red-600 dark:text-red-400">
                  {customError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCustomForm(false)}
                  className="min-h-[44px] px-4 rounded-xl border border-[var(--alba-hairline-strong)] text-xs font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingCustom || uploadingMedia}
                  className="min-h-[44px] px-5 rounded-xl bg-[var(--alba-accent)] text-white text-xs font-bold hover:bg-[var(--alba-accent-hover)] disabled:opacity-60"
                >
                  {uploadingMedia
                    ? 'Subiendo archivo...'
                    : savingCustom
                    ? 'Guardando...'
                    : 'Guardar y añadir a rutina'}
                </button>
              </div>
            </form>
          ) : (
            <>
              {/* Search & Filters */}
              <div className="space-y-3">
                <div className="relative">
                  <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    aria-label="Buscar ejercicio"
                    value={queryText}
                    onChange={(e) => setQueryText(e.target.value)}
                    placeholder="Buscar por nombre, músculo o patrón..."
                    className="w-full min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] pl-10 pr-4 text-sm"
                  />
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  <select
                    aria-label="Filtrar por disciplina"
                    value={disciplineFilter}
                    onChange={(e) => setDisciplineFilter(e.target.value)}
                    className="min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-2.5 text-xs font-semibold"
                  >
                    {DISCIPLINE_FILTER_OPTIONS.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.label}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Filtrar por músculo principal"
                    value={muscleFilter}
                    onChange={(e) => setMuscleFilter(e.target.value)}
                    className="min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-2.5 text-xs font-semibold"
                  >
                    <option value="all">Todos los músculos</option>
                    {MUSCLE_FILTER_OPTIONS.filter((m) => m !== 'all').map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Filtrar por equipamiento"
                    value={equipmentFilter}
                    onChange={(e) => setEquipmentFilter(e.target.value)}
                    className="min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-2.5 text-xs font-semibold"
                  >
                    {EQUIPMENT_FILTER_OPTIONS.map((eq) => (
                      <option key={eq.id} value={eq.id}>
                        {eq.label}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Filtrar por patrón de movimiento"
                    value={patternFilter}
                    onChange={(e) => setPatternFilter(e.target.value)}
                    className="min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-2.5 text-xs font-semibold"
                  >
                    {PATTERN_FILTER_OPTIONS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Filtrar por nivel"
                    value={levelFilter}
                    onChange={(e) => setLevelFilter(e.target.value as 'all' | FitnessLevel)}
                    className="min-h-[44px] rounded-xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface-subtle)] px-2.5 text-xs font-semibold"
                  >
                    <option value="all">Todos los niveles</option>
                    <option value="beginner">Principiante</option>
                    <option value="intermediate">Intermedio</option>
                    <option value="advanced">Avanzado</option>
                  </select>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[var(--alba-surface-subtle)]">
                    {(
                      [
                        ['all', 'Todos'],
                        ['favorites', `Favoritos (${favoriteIds.length})`],
                        ['recent', `Recientes (${recentIds.length})`],
                        ['custom', `Solo mis ejercicios (${customExercises.length})`],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setPickerScope(id)}
                        className={`min-h-[44px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                          pickerScope === id
                            ? 'bg-[var(--alba-accent)] text-white'
                            : 'text-[var(--alba-ink-secondary)] hover:text-[var(--alba-ink)] dark:hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <span className="font-mono-num text-xs text-[var(--alba-ink-muted)]">
                    {filteredExercises.length} resultado{filteredExercises.length === 1 ? '' : 's'}
                  </span>
                </div>
              </div>

              {/* Side-by-side comparison panel */}
              {comparedExercises.length > 0 && (
                <div className="rounded-2xl border border-[var(--alba-accent)]/30 bg-[var(--alba-accent)]/[0.04] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-[var(--alba-ink)] inline-flex items-center gap-1.5">
                      <ArrowLeftRight className="w-4 h-4 text-[var(--alba-accent)]" />
                      Comparativa de alternativas ({comparedExercises.length}/2)
                    </p>
                    <button
                      type="button"
                      onClick={() => setCompareIds([])}
                      className="text-xs font-semibold text-zinc-500 hover:text-[var(--alba-ink)] dark:hover:text-white"
                    >
                      Limpiar
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {comparedExercises.map((c) => (
                      <div
                        key={c.id}
                        className="rounded-xl bg-[var(--alba-surface)] border border-[var(--alba-hairline)] p-3 space-y-1.5 text-xs"
                      >
                        <p className="font-display font-bold text-[var(--alba-ink)]">
                          {c.name}
                        </p>
                        <p className="text-[var(--alba-ink-muted)]">
                          {c.muscleGroup} · {c.contractionType} · {LEVEL_LABELS_ES[c.difficulty]}
                        </p>
                        <p className="text-[var(--alba-ink-secondary)]">
                          Equipo: {c.equipmentLabel} · Descanso: {c.defaultRestSeconds}s
                        </p>
                        <p className="text-[var(--alba-ink-muted)]">{c.demoNotice}</p>
                        <button
                          type="button"
                          onClick={() => handlePickExercise(c)}
                          className="min-h-[44px] mt-1 px-3 rounded-lg bg-[var(--alba-accent)] text-white font-semibold"
                        >
                          Elegir esta opción
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Inline technical sheet drawer */}
              {inspectedExercise && (
                <div className="rounded-2xl border border-[var(--alba-hairline-strong)] bg-[var(--alba-surface)] p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs text-[var(--alba-ink-muted)]">
                        {inspectedExercise.muscleGroup}
                        {inspectedExercise.secondaryMuscles.length > 0
                          ? ` · Secundarios: ${inspectedExercise.secondaryMuscles.join(', ')}`
                          : ''}
                        {' · '}
                        {inspectedExercise.contractionType} · Complejidad {inspectedExercise.complexity}
                      </p>
                      <h4 className="font-display text-base font-bold text-[var(--alba-ink)] mt-0.5">
                        {inspectedExercise.name}
                      </h4>
                    </div>
                    <button
                      type="button"
                      onClick={() => setInspectedExerciseId(null)}
                      aria-label="Cerrar ficha técnica"
                      className="min-h-[44px] min-w-[36px] rounded-lg flex items-center justify-center text-zinc-500 hover:bg-[var(--alba-surface-subtle)]"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="text-xs text-[var(--alba-ink-secondary)] leading-relaxed">
                    {inspectedExercise.description}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="space-y-1">
                      <p className="font-semibold text-[var(--alba-ink)]">Técnica y rango</p>
                      <p className="text-[var(--alba-ink-secondary)]">{inspectedExercise.rangeOfMotion}</p>
                      <ul className="list-disc pl-4 text-[var(--alba-ink-secondary)] space-y-0.5">
                        {inspectedExercise.techniqueCues.slice(0, 3).map((cue) => (
                          <li key={cue}>{cue}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="space-y-1">
                      <p className="font-semibold text-[var(--alba-ink)]">
                        Errores frecuentes y precauciones
                      </p>
                      <ul className="list-disc pl-4 text-[var(--alba-ink-secondary)] space-y-0.5">
                        {inspectedExercise.commonMistakes.slice(0, 2).map((m) => (
                          <li key={m}>{m}</li>
                        ))}
                        {inspectedExercise.precautions.slice(0, 2).map((p) => (
                          <li key={p}>{p}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--alba-hairline)] text-xs">
                    <span className="text-[var(--alba-ink-muted)]">
                      {inspectedExercise.demoNotice}
                      {inspectedExercise.substitutions.length > 0
                        ? ` · Sustituciones: ${inspectedExercise.substitutions.slice(0, 2).join(', ')}`
                        : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() => handlePickExercise(inspectedExercise)}
                      className="min-h-[44px] px-4 rounded-xl bg-[var(--alba-accent)] text-white font-semibold"
                    >
                      Añadir a la rutina
                    </button>
                  </div>
                </div>
              )}

              {loadingCustom && customExercises.length === 0 ? (
                <SectionSkeleton variant="list" count={3} label="Cargando ejercicios personalizados" />
              ) : filteredExercises.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[var(--alba-hairline-strong)] p-8 text-center space-y-3">
                  <AlertTriangle className="w-8 h-8 mx-auto text-zinc-400" />
                  <p className="text-sm font-bold text-[var(--alba-ink)]">
                    No encontramos ejercicios con esos filtros
                  </p>
                  <p className="text-xs text-[var(--alba-ink-muted)]">
                    Limpia los filtros o crea tu propio ejercicio personalizado al instante.
                  </p>
                  <div className="flex flex-wrap justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setQueryText('');
                        setDisciplineFilter('all');
                        setMuscleFilter('all');
                        setEquipmentFilter('all');
                        setPatternFilter('all');
                        setLevelFilter('all');
                        setPickerScope('all');
                      }}
                      className="min-h-[44px] px-4 rounded-xl border border-[var(--alba-hairline-strong)] text-xs font-semibold"
                    >
                      Limpiar filtros
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowCustomForm(true)}
                      className="min-h-[44px] px-4 rounded-xl bg-[var(--alba-accent)] text-white text-xs font-bold"
                    >
                      Crear ejercicio
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {filteredExercises.slice(0, 60).map((ex) => {
                    const isFav = favoriteIds.includes(ex.id);
                    const isComparing = compareIds.includes(ex.id);
                    return (
                      <div
                        key={ex.id}
                        className="rounded-2xl border border-[var(--alba-hairline)] bg-[var(--alba-surface-subtle)]/60 p-3.5 flex items-center justify-between gap-2.5 hover:border-[var(--alba-accent)]/45 transition-colors"
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--alba-ink-muted)]">
                            <span className="text-[var(--alba-accent)]">{ex.muscleGroup}</span>
                            <span aria-hidden="true">·</span>
                            <span>{LEVEL_LABELS_ES[ex.difficulty]}</span>
                            <span aria-hidden="true">·</span>
                            <span>{ex.contractionType}</span>
                            {ex.isCustom && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-emerald-600 dark:text-emerald-400">
                                  Tuyo
                                </span>
                              </>
                            )}
                          </div>
                          <p className="font-display text-sm font-bold text-[var(--alba-ink)] truncate">
                            {ex.name}
                          </p>
                          <p className="text-xs text-[var(--alba-ink-muted)] truncate">
                            {ex.equipmentLabel} · {ex.movementPattern}
                          </p>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleToggleFavorite(ex.id)}
                            aria-label={isFav ? `Quitar ${ex.name} de favoritos` : `Guardar ${ex.name} en favoritos`}
                            className={`min-h-[44px] min-w-[36px] rounded-xl flex items-center justify-center transition-colors ${
                              isFav
                                ? 'text-[var(--alba-accent)]'
                                : 'text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200'
                            }`}
                          >
                            <Star className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setInspectedExerciseId(ex.id)}
                            aria-label={`Ver ficha técnica de ${ex.name}`}
                            className="min-h-[44px] min-w-[36px] rounded-xl flex items-center justify-center text-zinc-500 hover:text-[var(--alba-ink)] dark:hover:text-white"
                          >
                            <Info className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleCompare(ex.id)}
                            aria-label={`Comparar ${ex.name}`}
                            className={`min-h-[44px] min-w-[36px] rounded-xl flex items-center justify-center transition-colors ${
                              isComparing
                                ? 'text-[var(--alba-accent)] bg-[var(--alba-accent)]/10'
                                : 'text-zinc-500 hover:text-[var(--alba-ink)] dark:hover:text-white'
                            }`}
                          >
                            <ArrowLeftRight className="w-4 h-4" />
                          </button>
                          {ex.isCustom && ex.customExerciseId && onDeleteCustomExercise && (
                            <button
                              type="button"
                              onClick={() => void onDeleteCustomExercise(ex.customExerciseId!)}
                              aria-label={`Eliminar ${ex.name}`}
                              className="min-h-[44px] min-w-[36px] rounded-xl flex items-center justify-center text-red-500 hover:bg-red-500/10"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handlePickExercise(ex)}
                            className="min-h-[44px] px-3 rounded-xl bg-[var(--alba-ink)] text-[var(--alba-canvas)] text-xs font-bold inline-flex items-center gap-1 hover:opacity-90 whitespace-nowrap"
                          >
                            <Dumbbell className="w-3.5 h-3.5" />
                            Añadir
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
              {pickerScope === 'recent' && recentIds.length === 0 && (
                <p className="text-xs text-[var(--alba-ink-muted)] inline-flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" />
                  Los ejercicios que añadas aparecerán aquí para acceso rápido.
                </p>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
