import { ENGINE_EXERCISES } from '../trainingEngine/exercisesCatalog';
import { EXERCISE_CATALOG, inferExerciseLoadType } from '../data/exerciseCatalog';
import { normalizeExerciseKey } from './fitnessUtils';
import { getOfficialAppShareUrl } from './shareUtils';
import {
  CustomExerciseRecord,
  ExerciseItem,
  ExerciseLoadType,
  FitnessLevel,
  IntervalConfig,
  RoutineDiscipline,
  RoutineFocus,
  RoutineFolder,
  RoutineSetRow,
  SCHEMA_BOUNDS,
  WorkoutRoutine,
} from '../types';

export const MUSCLE_REGION_IDS = [
  'pecho',
  'hombros',
  'biceps',
  'triceps',
  'antebrazo',
  'abdomen',
  'oblicuos',
  'dorsal',
  'trapecio',
  'lumbar',
  'gluteo',
  'cuadriceps',
  'isquios',
  'aductores',
  'gemelos',
] as const;

export type MuscleRegionId = (typeof MUSCLE_REGION_IDS)[number];

export const MUSCLE_REGION_LABELS: Record<MuscleRegionId, string> = {
  pecho: 'Pecho',
  hombros: 'Hombros',
  biceps: 'Bíceps',
  triceps: 'Tríceps',
  antebrazo: 'Antebrazo',
  abdomen: 'Abdomen',
  oblicuos: 'Oblicuos',
  dorsal: 'Dorsal',
  trapecio: 'Trapecio',
  lumbar: 'Lumbar',
  gluteo: 'Glúteo',
  cuadriceps: 'Cuádriceps',
  isquios: 'Isquios',
  aductores: 'Aductores',
  gemelos: 'Gemelos',
};

export interface MethodologyOption {
  id: string;
  label: string;
  shortLabel: string;
}

export const METHODOLOGY_OPTIONS: readonly MethodologyOption[] = [
  { id: 'ppl', label: 'Empuje / Tirón / Pierna (PPL)', shortLabel: 'PPL' },
  { id: 'upper_lower', label: 'Torso / Pierna', shortLabel: 'Torso / Pierna' },
  { id: 'full_body', label: 'Cuerpo Completo (Full Body)', shortLabel: 'Full Body' },
  { id: 'arnold_split', label: 'Arnold Split (Pecho-Espalda / Hombro-Brazo / Pierna)', shortLabel: 'Arnold Split' },
  { id: 'bro_split', label: 'División Clásica por Grupo Muscular', shortLabel: 'Por músculo' },
  { id: 'phul', label: 'PHUL (Fuerza e Hipertrofia Torso/Pierna)', shortLabel: 'PHUL' },
  { id: 'phat', label: 'PHAT (Fuerza + Volumen Ondulante)', shortLabel: 'PHAT' },
  { id: 'dup', label: 'Periodización Ondulante Diaria (DUP)', shortLabel: 'DUP' },
  { id: 'linear_strength', label: 'Fuerza Lineal Progresiva', shortLabel: 'Fuerza Lineal' },
  { id: 'calisthenics', label: 'Calistenia Progresiva / Streetlifting', shortLabel: 'Calistenia' },
  { id: 'concurrent', label: 'Concurrente / Rendimiento Híbrido', shortLabel: 'Concurrente' },
];

export function getMethodologyLabel(methodologyId?: string): string {
  if (!methodologyId) return 'Personalizada';
  const match = METHODOLOGY_OPTIONS.find((m) => m.id === methodologyId);
  return match ? match.label : methodologyId;
}

export function resolveRoutineLevel(
  routine?: Pick<WorkoutRoutine, 'level'> | null,
  fallbackLevel: FitnessLevel = 'intermediate'
): FitnessLevel {
  if (
    routine?.level === 'beginner' ||
    routine?.level === 'intermediate' ||
    routine?.level === 'advanced'
  ) {
    return routine.level;
  }
  return fallbackLevel;
}

export function getRoutineLevelBadgeLabel(level: FitnessLevel): string {
  switch (level) {
    case 'beginner':
      return 'PRINCIPIANTE';
    case 'advanced':
      return 'AVANZADO';
    case 'intermediate':
    default:
      return 'INTERMEDIO';
  }
}

export type ExerciseContractionType =
  | 'concéntrica-excéntrica'
  | 'isométrica'
  | 'explosiva'
  | 'cíclica';

export type ExerciseDemoStatus = 'verified_schematic' | 'user_media' | 'not_available';

export interface UnifiedPickerExercise {
  id: string;
  name: string;
  description: string;
  muscleGroup: string;
  secondaryMuscles: string[];
  equipment: string;
  equipmentLabel: string;
  disciplines: string[];
  movementPattern: string;
  contractionType: ExerciseContractionType;
  difficulty: FitnessLevel;
  complexity: 'baja' | 'media' | 'alta';
  loadType: ExerciseLoadType;
  defaultReps: string;
  defaultRestSeconds: number;
  notesHint?: string;
  techniqueCues: string[];
  commonMistakes: string[];
  rangeOfMotion: string;
  progressions: string[];
  regressions: string[];
  substitutions: string[];
  precautions: string[];
  compatibleTechniques: string[];
  demoStatus: ExerciseDemoStatus;
  demoNotice: string;
  photoUrl?: string;
  videoUrl?: string;
  isCustom: boolean;
  customExerciseId?: string;
}

function mapDifficultyPtToEn(raw?: string): FitnessLevel {
  const lower = (raw || '').toLowerCase();
  if (lower === 'beginner' || lower === 'principiante') return 'beginner';
  if (lower === 'advanced' || lower === 'avanzado') return 'advanced';
  return 'intermediate';
}

function inferContractionType(loadType: ExerciseLoadType, pattern: string): ExerciseContractionType {
  const p = pattern.toLowerCase();
  if (loadType === 'isometric' || /isom|planche|lever|handstand|pino|l-sit|hollow|plancha/.test(p)) {
    return 'isométrica';
  }
  if (/explos|potencia|pliometr|salto|sprint|olimp/.test(p)) {
    return 'explosiva';
  }
  if (loadType === 'cardio_distance' || /cardio|carrera|erg|cicl|remadora/.test(p)) {
    return 'cíclica';
  }
  return 'concéntrica-excéntrica';
}

function inferComplexity(difficulty: FitnessLevel, pattern: string): 'baja' | 'media' | 'alta' {
  const p = pattern.toLowerCase();
  if (difficulty === 'advanced' || /planche|lever|maltese|iron cross|muscle.?up|arrancada|cargada/.test(p)) {
    return 'alta';
  }
  if (difficulty === 'beginner' && /maquina|máquina|polea|aislamiento|guiado/.test(p)) {
    return 'baja';
  }
  return difficulty === 'beginner' ? 'baja' : 'media';
}

function inferCompatibleTechniques(loadType: ExerciseLoadType, difficulty: FitnessLevel): string[] {
  if (loadType === 'isometric') {
    return ['Series tradicionales', 'Pausas técnicas', 'Clúster isométrico'];
  }
  if (loadType === 'cardio_distance') {
    return ['Intervalos', 'Densidad / EMOM', 'Zona aeróbica'];
  }
  if (difficulty === 'beginner') {
    return ['Series tradicionales', 'Tempo controlado', 'Pausas'];
  }
  return ['Series tradicionales', 'Superseries', 'Drop Sets', 'Rest-Pause', 'Myo-Reps', 'Tempo controlado'];
}

const ENGINE_EQUIPMENT_LABELS: Record<string, string> = {
  gym: 'Gimnasio (barra/polea/máquina)',
  home_dumbbells: 'Mancuernas',
  bodyweight: 'Peso corporal',
  suelo: 'Suelo',
  paralelas: 'Paralelas',
  barra_fija: 'Barra fija',
  anillas: 'Anillas',
  barras_paralelas: 'Barras paralelas',
  bandas_elasticas: 'Bandas elásticas',
  potro: 'Potro',
  cinturon_lastre: 'Lastre',
  piscina: 'Piscina / Aguas abiertas',
};

const CATALOG_BY_NAME = new Map(
  EXERCISE_CATALOG.map((c) => [normalizeExerciseKey(c.canonicalName), c])
);
const ENGINE_BY_NAME = new Map(
  ENGINE_EXERCISES.map((e) => [normalizeExerciseKey(e.name), e])
);

const ENGINE_FAMILY_NAMES = new Map<string, string[]>();
for (const eng of ENGINE_EXERCISES) {
  if (!eng.substituteFamily) continue;
  const list = ENGINE_FAMILY_NAMES.get(eng.substituteFamily) || [];
  list.push(eng.name);
  ENGINE_FAMILY_NAMES.set(eng.substituteFamily, list);
}

export function buildUnifiedExercisePickerList(
  customExercises: CustomExerciseRecord[] = []
): UnifiedPickerExercise[] {
  const byKey = new Map<string, UnifiedPickerExercise>();

  for (const ce of customExercises) {
    const key = normalizeExerciseKey(ce.name);
    if (!key) continue;
    const loadType = ce.loadType || 'external_load';
    const diff = ce.difficulty || 'intermediate';
    const hasMedia = Boolean(ce.mediaUrl && ce.mediaType && ce.mediaType !== 'none');
    byKey.set(key, {
      id: `custom-${ce.id}`,
      name: ce.name,
      description:
        ce.notes ||
        `Ejercicio personalizado enfocado en ${ce.muscleGroup || 'trabajo general'} con ${ce.equipment || 'equipamiento propio'}.`,
      muscleGroup: ce.muscleGroup || 'General',
      secondaryMuscles: ce.secondaryMuscles || [],
      equipment: ce.equipment || 'Personalizado',
      equipmentLabel: ce.equipment || 'Personalizado',
      disciplines: ['custom', loadType === 'isometric' ? 'calisthenics' : 'hypertrophy'],
      movementPattern: 'Personalizado',
      contractionType: inferContractionType(loadType, ce.name),
      difficulty: diff,
      complexity: inferComplexity(diff, ce.name),
      loadType,
      defaultReps: loadType === 'isometric' ? '30 s' : '10',
      defaultRestSeconds: 90,
      notesHint: ce.notes || undefined,
      techniqueCues: ce.notes ? [ce.notes] : ['Mantén control excéntrico y rango completo sin dolor articular.'],
      commonMistakes: ['Perder estabilidad postural al aumentar la fatiga.'],
      rangeOfMotion: 'Rango completo controlado adaptado a tu movilidad actual.',
      progressions: [],
      regressions: [],
      substitutions: [],
      precautions: ['Detén la serie si aparece dolor articular agudo.'],
      compatibleTechniques: inferCompatibleTechniques(loadType, diff),
      demoStatus: hasMedia ? 'user_media' : 'not_available',
      demoNotice: hasMedia
        ? 'Demostración multimedia añadida por el usuario.'
        : 'Demostración visual aún no disponible para este ejercicio personalizado.',
      photoUrl: ce.mediaType === 'image' && ce.mediaUrl ? ce.mediaUrl : undefined,
      videoUrl: ce.mediaType === 'video' && ce.mediaUrl ? ce.mediaUrl : undefined,
      isCustom: true,
      customExerciseId: ce.id,
    });
  }

  // Merge catalog entries + engine entries under one canonical record per normalized exercise name
  for (const cat of EXERCISE_CATALOG) {
    const key = normalizeExerciseKey(cat.canonicalName);
    if (!key || byKey.has(key)) continue;
    const eng = ENGINE_BY_NAME.get(key);
    const difficulty = eng?.difficulty || mapDifficultyPtToEn(cat.difficulty);
    const loadType = eng?.loadType || cat.defaultLoadType;
    const subs = eng?.substituteFamily
      ? (ENGINE_FAMILY_NAMES.get(eng.substituteFamily) || []).filter((n) => n !== cat.canonicalName).slice(0, 4)
      : [];
    const hasSchematic = cat.verified && cat.diagramType !== 'unverified';

    byKey.set(key, {
      id: eng?.id || cat.id,
      name: cat.canonicalName,
      description: eng?.targetCapability || cat.setup,
      muscleGroup: cat.muscleGroup,
      secondaryMuscles: Array.from(
        new Set([...cat.secondaryMusclesList, ...(eng?.secondaryMuscles || [])])
      ),
      equipment: cat.equipment,
      equipmentLabel: cat.equipmentLabel,
      disciplines: Array.from(new Set([...(eng?.disciplines || []), ...cat.goalTags])),
      movementPattern: cat.patternName,
      contractionType: inferContractionType(loadType, cat.patternName),
      difficulty,
      complexity: inferComplexity(difficulty, cat.patternName),
      loadType,
      defaultReps: eng?.defaultReps || (loadType === 'isometric' ? '30 s' : '8-12'),
      defaultRestSeconds: eng?.defaultRestSeconds || (loadType === 'isometric' ? 90 : 120),
      notesHint: cat.technicalCues[0] || eng?.cues[0] || undefined,
      techniqueCues: Array.from(new Set([...cat.technicalCues, ...(eng?.cues || [])])).slice(0, 5),
      commonMistakes: [...cat.mistakes].slice(0, 4),
      rangeOfMotion: `${cat.phases.excentrica} ${cat.phases.concentrica}`.trim(),
      progressions: [...cat.progressions].slice(0, 4),
      regressions: [...cat.regressions].slice(0, 4),
      substitutions: subs,
      precautions: [...cat.jointSafetyCues].slice(0, 4),
      compatibleTechniques: inferCompatibleTechniques(loadType, difficulty),
      demoStatus: hasSchematic ? 'verified_schematic' : 'not_available',
      demoNotice: hasSchematic
        ? 'Esquema biomecánico Alba disponible (sin vídeo animado aún).'
        : 'Demostración en vídeo aún no disponible; sigue la ficha técnica paso a paso.',
      isCustom: false,
    });
  }

  for (const eng of ENGINE_EXERCISES) {
    const key = normalizeExerciseKey(eng.name);
    if (!key || byKey.has(key)) continue;
    const eqId = eng.equipmentRequired[0] || 'gym';
    const subs = eng.substituteFamily
      ? (ENGINE_FAMILY_NAMES.get(eng.substituteFamily) || []).filter((n) => n !== eng.name).slice(0, 4)
      : [];
    const hasSchematic = Boolean(eng.schematicPattern);

    byKey.set(key, {
      id: eng.id,
      name: eng.name,
      description: eng.targetCapability || eng.movementIntent || `${eng.movementPattern} enfocado en ${eng.muscleGroup}.`,
      muscleGroup: eng.muscleGroup,
      secondaryMuscles: [...eng.secondaryMuscles],
      equipment: eqId,
      equipmentLabel: ENGINE_EQUIPMENT_LABELS[eqId] || eqId,
      disciplines: [...eng.disciplines],
      movementPattern: eng.movementPattern,
      contractionType: inferContractionType(eng.loadType, eng.movementPattern),
      difficulty: eng.difficulty,
      complexity: inferComplexity(eng.difficulty, eng.movementPattern),
      loadType: eng.loadType,
      defaultReps: eng.defaultReps || '8-12',
      defaultRestSeconds: eng.defaultRestSeconds || 90,
      notesHint: eng.cues[0] || undefined,
      techniqueCues: [...eng.cues],
      commonMistakes: ['Compensar con impulso o acortar el recorrido bajo fatiga.'],
      rangeOfMotion: eng.movementIntent || 'Rango completo estable con control excéntrico.',
      progressions: [],
      regressions: [],
      substitutions: subs,
      precautions:
        eng.jointStress.length > 0
          ? [`Vigilar tolerancia articular en: ${eng.jointStress.join(', ')}.`]
          : ['Prioriza técnica limpia antes de incrementar la carga.'],
      compatibleTechniques: inferCompatibleTechniques(eng.loadType, eng.difficulty),
      demoStatus: hasSchematic ? 'verified_schematic' : 'not_available',
      demoNotice: hasSchematic
        ? 'Esquema biomecánico Alba disponible (vídeo demostrativo pendiente).'
        : 'Demostración visual en vídeo todavía no disponible; usa los puntos técnicos de esta ficha.',
      isCustom: false,
    });
  }

  return Array.from(byKey.values());
}

/**
 * Adapts a user-created custom exercise into a training-engine compatible record
 * so Alba Intelligence can include compatible user exercises in recommendations.
 */
export function convertCustomExerciseToEngineEntry(ce: CustomExerciseRecord) {
  const eqLower = (ce.equipment || '').toLowerCase();
  const equipmentRequired: Array<'gym' | 'home_dumbbells' | 'bodyweight' | 'barra_fija' | 'paralelas' | 'anillas'> =
    /anilla/.test(eqLower)
      ? ['anillas']
      : /paralela/.test(eqLower)
      ? ['paralelas']
      : /barra fija|dominada/.test(eqLower)
      ? ['barra_fija']
      : /corporal|suelo|bodyweight/.test(eqLower)
      ? ['bodyweight']
      : /mancuerna/.test(eqLower)
      ? ['home_dumbbells']
      : ['gym'];

  return {
    id: `custom-${ce.id}`,
    name: ce.name,
    muscleGroup: ce.muscleGroup || 'General',
    secondaryMuscles: ce.secondaryMuscles || [],
    disciplines: (ce.loadType === 'isometric'
      ? ['calisthenics', 'gymnastics']
      : ['hypertrophy', 'strength']) as Array<'hypertrophy' | 'strength' | 'calisthenics' | 'gymnastics'>,
    equipmentRequired,
    loadType: ce.loadType || 'external_load',
    difficulty: ce.difficulty || 'intermediate',
    jointStress: [] as string[],
    movementPattern: 'Ejercicio personalizado',
    targetCapability: ce.notes || `Estímulo personalizado para ${ce.muscleGroup}`,
    movementIntent: ce.notes || 'Ejecución controlada en rango completo',
    defaultReps: ce.loadType === 'isometric' ? '25-35s' : '8-12',
    defaultRestSeconds: 90,
    cues: ce.notes ? [ce.notes] : ['Control técnico en toda la serie'],
    substituteFamily: `custom_${normalizeExerciseKey(ce.muscleGroup)}`,
  };
}

const FAVORITE_EXERCISES_PREFIX = 'alba_fav_exercises_';
const RECENT_EXERCISES_PREFIX = 'alba_recent_exercises_';

export function readFavoriteExerciseIds(uid: string): string[] {
  if (typeof window === 'undefined' || !uid) return [];
  try {
    const raw = window.localStorage.getItem(`${FAVORITE_EXERCISES_PREFIX}${uid}`);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function toggleFavoriteExerciseId(uid: string, exerciseId: string): string[] {
  const current = readFavoriteExerciseIds(uid);
  const next = current.includes(exerciseId)
    ? current.filter((id) => id !== exerciseId)
    : [exerciseId, ...current].slice(0, 60);
  if (typeof window !== 'undefined' && uid) {
    try {
      window.localStorage.setItem(`${FAVORITE_EXERCISES_PREFIX}${uid}`, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  }
  return next;
}

export function readRecentExerciseIds(uid: string): string[] {
  if (typeof window === 'undefined' || !uid) return [];
  try {
    const raw = window.localStorage.getItem(`${RECENT_EXERCISES_PREFIX}${uid}`);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function recordRecentExerciseId(uid: string, exerciseId: string): string[] {
  const current = readRecentExerciseIds(uid);
  const next = [exerciseId, ...current.filter((id) => id !== exerciseId)].slice(0, 20);
  if (typeof window !== 'undefined' && uid) {
    try {
      window.localStorage.setItem(`${RECENT_EXERCISES_PREFIX}${uid}`, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  }
  return next;
}

export function mapTextTokensToMuscleRegions(rawText: string): MuscleRegionId[] {
  const t = normalizeExerciseKey(rawText);
  if (!t) return [];
  const hits = new Set<MuscleRegionId>();

  if (/pecho|pectoral|banca|flexion|apertura|cruce|pec/.test(t)) hits.add('pecho');
  if (/hombro|deltoid|militar|elevacion lateral|pajaro|face pull|handstand|pino/.test(t))
    hits.add('hombros');
  if (/bicep|braquial|curl|martillo|predicador|chin up|supina/.test(t)) hits.add('biceps');
  if (/tricep|frances|copa|fondos|dip|extension.*polea|patada/.test(t)) hits.add('triceps');
  if (/antebrazo|muneca|agarre|paseo del granjero|wrist/.test(t)) hits.add('antebrazo');
  if (/oblicuo|russian|pallof|bandera|human flag|rotacion/.test(t)) hits.add('oblicuos');
  if (/abdom|core|plancha|plank|hollow|crunch|l-sit|v-up|rueda|elevacion de piernas/.test(t))
    hits.add('abdomen');
  if (/trapecio|encogimiento|shrug|remo al menton/.test(t)) hits.add('trapecio');
  if (/lumbar|espalda baja|hiperextension|buenos dias|superman|peso muerto/.test(t))
    hits.add('lumbar');
  if (/espalda|dorsal|dominada|pull.?up|jalon|remo|pulldown|front lever/.test(t))
    hits.add('dorsal');
  if (/gluteo|hip thrust|puente|patada gluteo|abduccion|bulgara/.test(t)) hits.add('gluteo');
  if (/cuadricep|sentadilla|squat|prensa|zancada|lunge|extension de pierna|sissy|pistol/.test(t))
    hits.add('cuadriceps');
  if (/isquio|femoral|peso muerto rumano|curl femoral|nordic|nordico/.test(t)) hits.add('isquios');
  if (/aductor|copenhagen/.test(t)) hits.add('aductores');
  if (/gemelo|pantorrilla|soleo|talon|calf/.test(t)) hits.add('gemelos');

  if (hits.size === 0) {
    if (t.includes('pierna')) {
      hits.add('cuadriceps');
      hits.add('isquios');
      hits.add('gluteo');
    } else if (t.includes('brazo')) {
      hits.add('biceps');
      hits.add('triceps');
    } else if (t.includes('full body') || t.includes('general')) {
      hits.add('pecho');
      hits.add('dorsal');
      hits.add('cuadriceps');
      hits.add('abdomen');
    }
  }

  return Array.from(hits);
}

export function computeRoutineMuscleHighlights(
  exercises: ExerciseItem[],
  customExercises: CustomExerciseRecord[] = []
): { primary: MuscleRegionId[]; secondary: MuscleRegionId[] } {
  const primarySet = new Set<MuscleRegionId>();
  const secondarySet = new Set<MuscleRegionId>();
  const customById = new Map(customExercises.map((c) => [c.id, c]));

  for (const ex of exercises) {
    const key = normalizeExerciseKey(ex.name);
    const customMatch = ex.customExerciseId ? customById.get(ex.customExerciseId) : undefined;
    const catMatch = CATALOG_BY_NAME.get(key);
    const engMatch = ENGINE_BY_NAME.get(key);

    const exPrimary = new Set<MuscleRegionId>();
    const exSecondary = new Set<MuscleRegionId>();

    if (customMatch) {
      mapTextTokensToMuscleRegions(customMatch.muscleGroup).forEach((m) => exPrimary.add(m));
      (customMatch.secondaryMuscles || []).forEach((s) =>
        mapTextTokensToMuscleRegions(s).forEach((m) => exSecondary.add(m))
      );
    }

    if (catMatch) {
      catMatch.primaryMusclesList.forEach((p) =>
        mapTextTokensToMuscleRegions(p).forEach((m) => exPrimary.add(m))
      );
      catMatch.secondaryMusclesList.forEach((s) =>
        mapTextTokensToMuscleRegions(s).forEach((m) => exSecondary.add(m))
      );
    }

    if (engMatch) {
      mapTextTokensToMuscleRegions(engMatch.muscleGroup).forEach((m) => exPrimary.add(m));
      engMatch.secondaryMuscles.forEach((s) =>
        mapTextTokensToMuscleRegions(s).forEach((m) => exSecondary.add(m))
      );
    }

    // Fallback or supplement from exercise name + muscleGroup directly
    const groupRegions = mapTextTokensToMuscleRegions(ex.muscleGroup);
    const nameRegions = mapTextTokensToMuscleRegions(ex.name);
    if (exPrimary.size === 0) {
      if (nameRegions.length > 0) {
        nameRegions.forEach((m) => exPrimary.add(m));
      } else {
        groupRegions.forEach((m) => exPrimary.add(m));
      }
    }
    if (exPrimary.size === 0 && groupRegions.length === 0) {
      // Unrecognized exercise with generic group: leave empty rather than guessing
    } else if (groupRegions.length > 0) {
      groupRegions.forEach((m) => {
        if (!exPrimary.has(m)) exSecondary.add(m);
      });
    }

    exPrimary.forEach((m) => primarySet.add(m));
    exSecondary.forEach((m) => secondarySet.add(m));
  }

  for (const p of primarySet) {
    secondarySet.delete(p);
  }

  return {
    primary: Array.from(primarySet),
    secondary: Array.from(secondarySet),
  };
}

export function getExerciseEffectiveSetCount(ex: ExerciseItem): number {
  if (ex.setRows && ex.setRows.length > 0) return ex.setRows.length;
  return Math.max(1, Number(ex.sets) || 1);
}

export function countRoutineTotalSets(exercises: ExerciseItem[]): number {
  return exercises.reduce((acc, ex) => acc + getExerciseEffectiveSetCount(ex), 0);
}

export function estimateRoutineDurationMinutes(
  exercises: ExerciseItem[],
  intervals?: IntervalConfig
): number {
  if (exercises.length === 0) return SCHEMA_BOUNDS.MIN_ROUTINE_MIN;

  let totalSec = 180; // warm-up / setup buffer (3 min)

  if (intervals && intervals.rounds > 0) {
    totalSec += intervals.rounds * (intervals.workSeconds + intervals.restSeconds);
  }

  for (const ex of exercises) {
    const rows: RoutineSetRow[] | undefined = ex.setRows && ex.setRows.length > 0 ? ex.setRows : undefined;
    if (rows) {
      for (const row of rows) {
        const workSec = ex.holdSeconds ? Math.max(20, ex.holdSeconds) : 40;
        const restSec = Math.max(0, Number(row.restSeconds) || 0);
        totalSec += workSec + restSec;
      }
    } else {
      const sets = Math.max(1, Number(ex.sets) || 1);
      const workSec = ex.holdSeconds ? Math.max(20, ex.holdSeconds) : 40;
      const restSec = Math.max(0, Number(ex.restSeconds) || 60);
      totalSec += sets * workSec + Math.max(0, sets - 1) * restSec + 45;
    }
    totalSec += 35; // transition between exercises
  }

  const minutes = Math.round(totalSec / 60);
  return Math.max(SCHEMA_BOUNDS.MIN_ROUTINE_MIN, Math.min(SCHEMA_BOUNDS.MAX_ROUTINE_MIN, minutes));
}

export interface MuscleBarStat {
  id: string;
  label: string;
  sets: number;
  pct: number;
}

export interface MuscleBalanceSummary {
  totalSets: number;
  bars: MuscleBarStat[];
  advisories: string[];
}

export function computeMuscleBalanceSummary(exercises: ExerciseItem[]): MuscleBalanceSummary {
  const bucketCounts = new Map<string, number>([
    ['Pecho', 0],
    ['Espalda', 0],
    ['Hombros', 0],
    ['Brazos', 0],
    ['Cuádriceps / Pierna', 0],
    ['Isquios / Glúteo', 0],
    ['Core / Abdomen', 0],
  ]);

  let totalSets = 0;

  for (const ex of exercises) {
    const sets = getExerciseEffectiveSetCount(ex);
    totalSets += sets;
    const regions = mapTextTokensToMuscleRegions(`${ex.muscleGroup} ${ex.name}`);
    const primaryRegion = regions[0];

    if (primaryRegion === 'pecho') {
      bucketCounts.set('Pecho', (bucketCounts.get('Pecho') || 0) + sets);
    } else if (
      primaryRegion === 'dorsal' ||
      primaryRegion === 'trapecio' ||
      primaryRegion === 'lumbar'
    ) {
      bucketCounts.set('Espalda', (bucketCounts.get('Espalda') || 0) + sets);
    } else if (primaryRegion === 'hombros') {
      bucketCounts.set('Hombros', (bucketCounts.get('Hombros') || 0) + sets);
    } else if (
      primaryRegion === 'biceps' ||
      primaryRegion === 'triceps' ||
      primaryRegion === 'antebrazo'
    ) {
      bucketCounts.set('Brazos', (bucketCounts.get('Brazos') || 0) + sets);
    } else if (
      primaryRegion === 'cuadriceps' ||
      primaryRegion === 'gemelos' ||
      primaryRegion === 'aductores'
    ) {
      bucketCounts.set('Cuádriceps / Pierna', (bucketCounts.get('Cuádriceps / Pierna') || 0) + sets);
    } else if (primaryRegion === 'isquios' || primaryRegion === 'gluteo') {
      bucketCounts.set('Isquios / Glúteo', (bucketCounts.get('Isquios / Glúteo') || 0) + sets);
    } else if (primaryRegion === 'abdomen' || primaryRegion === 'oblicuos') {
      bucketCounts.set('Core / Abdomen', (bucketCounts.get('Core / Abdomen') || 0) + sets);
    }
  }

  const maxBucket = Math.max(1, ...Array.from(bucketCounts.values()));
  const bars: MuscleBarStat[] = Array.from(bucketCounts.entries())
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([label, sets]) => ({
      id: label.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      label,
      sets,
      pct: Math.round((sets / maxBucket) * 100),
    }));

  const chest = bucketCounts.get('Pecho') || 0;
  const back = bucketCounts.get('Espalda') || 0;
  const quads = bucketCounts.get('Cuádriceps / Pierna') || 0;
  const hamsGlutes = bucketCounts.get('Isquios / Glúteo') || 0;

  const advisories: string[] = [];
  if (totalSets >= 6 && chest >= 4 && back === 0) {
    advisories.push(
      'Desbalance empuje/tracción: hay alto volumen de pecho sin trabajo compensatorio de espalda en la sesión.'
    );
  } else if (totalSets >= 8 && chest > back * 1.8 && chest >= 6) {
    advisories.push(
      `Predominio de empuje (${chest} series pecho vs ${back} espalda). Considera añadir un remo o jalón en la semana.`
    );
  }
  if (totalSets >= 6 && quads >= 5 && hamsGlutes === 0) {
    advisories.push(
      'Desbalance rodilla/cadera: volumen de cuádriceps sin trabajo de cadena posterior (isquios/glúteo).'
    );
  }

  return { totalSets, bars, advisories };
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  const b64 =
    typeof btoa === 'function'
      ? btoa(binary)
      : Buffer.from(bytes).toString('base64');
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(token: string): Uint8Array {
  const padded = token.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((token.length + 3) % 4);
  if (typeof atob === 'function') {
    const binary = atob(padded);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      out[i] = binary.charCodeAt(i);
    }
    return out;
  }
  return new Uint8Array(Buffer.from(padded, 'base64'));
}

export interface SharedRoutineSnapshot {
  title: string;
  focus: RoutineFocus;
  discipline?: RoutineDiscipline;
  level: FitnessLevel;
  estimatedMinutes: number;
  notes?: string;
  exercises: Array<{
    name: string;
    muscleGroup: string;
    sets: number;
    reps: string;
    weightKg: number;
    restSeconds: number;
    techniqueId?: string;
    supersetGroupId?: string;
  }>;
}

export function encodeRoutineShareToken(routine: WorkoutRoutine): string {
  const snapshot: SharedRoutineSnapshot = {
    title: routine.title.slice(0, SCHEMA_BOUNDS.MAX_ROUTINE_TITLE),
    focus: routine.focus,
    ...(routine.discipline ? { discipline: routine.discipline } : {}),
    level: resolveRoutineLevel(routine),
    estimatedMinutes: routine.estimatedMinutes,
    ...(routine.notes ? { notes: routine.notes.slice(0, 240) } : {}),
    exercises: routine.exercises.slice(0, 12).map((ex) => ({
      name: ex.name.slice(0, SCHEMA_BOUNDS.MAX_EXERCISE_NAME),
      muscleGroup: ex.muscleGroup.slice(0, 30),
      sets: getExerciseEffectiveSetCount(ex),
      reps: ex.reps.slice(0, 20),
      weightKg: ex.weightKg,
      restSeconds: ex.restSeconds,
      ...(ex.techniqueId ? { techniqueId: ex.techniqueId } : {}),
      ...(ex.supersetGroupId ? { supersetGroupId: ex.supersetGroupId } : {}),
    })),
  };
  const json = JSON.stringify(snapshot);
  const bytes = new TextEncoder().encode(json);
  return bytesToBase64Url(bytes);
}

export function decodeRoutineShareToken(token: string): SharedRoutineSnapshot | null {
  try {
    if (!token || token.length > 6000) return null;
    const bytes = base64UrlToBytes(token.trim());
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json) as Partial<SharedRoutineSnapshot>;
    if (!parsed || typeof parsed.title !== 'string' || !Array.isArray(parsed.exercises)) {
      return null;
    }
    return {
      title: parsed.title.slice(0, SCHEMA_BOUNDS.MAX_ROUTINE_TITLE) || 'Rutina compartida',
      focus: parsed.focus || 'hypertrophy',
      discipline: parsed.discipline,
      level:
        parsed.level === 'beginner' || parsed.level === 'advanced' ? parsed.level : 'intermediate',
      estimatedMinutes: Math.max(
        SCHEMA_BOUNDS.MIN_ROUTINE_MIN,
        Math.min(SCHEMA_BOUNDS.MAX_ROUTINE_MIN, Number(parsed.estimatedMinutes) || 45)
      ),
      ...(typeof parsed.notes === 'string' && parsed.notes.trim()
        ? { notes: parsed.notes.slice(0, 240) }
        : {}),
      exercises: parsed.exercises
        .filter((ex) => ex && typeof ex.name === 'string' && ex.name.trim().length > 0)
        .slice(0, 12)
        .map((ex) => ({
          name: ex.name.slice(0, SCHEMA_BOUNDS.MAX_EXERCISE_NAME),
          muscleGroup: (ex.muscleGroup || 'General').slice(0, 30),
          sets: Math.max(1, Math.min(20, Number(ex.sets) || 3)),
          reps: (ex.reps || '10').slice(0, 20),
          weightKg: Math.max(0, Math.min(500, Number(ex.weightKg) || 0)),
          restSeconds: Math.max(0, Math.min(600, Number(ex.restSeconds) || 90)),
          ...(ex.techniqueId ? { techniqueId: ex.techniqueId } : {}),
          ...(ex.supersetGroupId ? { supersetGroupId: ex.supersetGroupId } : {}),
        })),
    };
  } catch {
    return null;
  }
}

export function buildRoutineShareUrl(routine: WorkoutRoutine): string {
  const token = encodeRoutineShareToken(routine);
  const configured = getOfficialAppShareUrl();
  const base =
    configured ||
    (typeof window !== 'undefined' && window.location?.origin ? window.location.origin : '');
  if (!base) return `?rutina=${encodeURIComponent(token)}`;
  return `${base}/?rutina=${encodeURIComponent(token)}`;
}

// Local storage caches for folders, custom exercises & editor drafts
const FOLDERS_STORAGE_PREFIX = 'alba_routine_folders_';
const CUSTOM_EX_STORAGE_PREFIX = 'alba_custom_exercises_';
const DRAFT_STORAGE_PREFIX = 'alba_routine_editor_draft_';

export function readLocalFolders(uid: string): RoutineFolder[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(`${FOLDERS_STORAGE_PREFIX}${uid}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function writeLocalFolders(uid: string, folders: RoutineFolder[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${FOLDERS_STORAGE_PREFIX}${uid}`, JSON.stringify(folders));
  } catch {
    // Ignore storage quota errors
  }
}

export function readLocalCustomExercises(uid: string): CustomExerciseRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(`${CUSTOM_EX_STORAGE_PREFIX}${uid}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function writeLocalCustomExercises(uid: string, list: CustomExerciseRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${CUSTOM_EX_STORAGE_PREFIX}${uid}`, JSON.stringify(list));
  } catch {
    // Ignore storage quota errors
  }
}

export function readRoutineDraft<T>(uid: string, draftKey: string): T | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(`${DRAFT_STORAGE_PREFIX}${uid}_${draftKey}`);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function writeRoutineDraft(uid: string, draftKey: string, payload: unknown): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      `${DRAFT_STORAGE_PREFIX}${uid}_${draftKey}`,
      JSON.stringify(payload)
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function clearRoutineDraft(uid: string, draftKey: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(`${DRAFT_STORAGE_PREFIX}${uid}_${draftKey}`);
  } catch {
    // Ignore storage errors
  }
}

export function normalizeLegacyExerciseItem(ex: ExerciseItem): ExerciseItem {
  const loadType =
    ex.loadType ||
    inferExerciseLoadType(ex.name, ex.weightKg, ex.holdSeconds, ex.distanceMeters);
  return {
    ...ex,
    loadType,
  };
}
