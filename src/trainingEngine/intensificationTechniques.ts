import type { ExerciseLoadType, FitnessLevel } from '../types.js';

export type IntensificationTechniqueId =
  | 'warmup'
  | 'straight'
  | 'failure'
  | 'drop_set'
  | 'mechanical_drop_set'
  | 'rest_pause'
  | 'myo_reps'
  | 'cluster'
  | 'superset'
  | 'triset'
  | 'giant_set'
  | 'pyramid_asc'
  | 'pyramid_desc'
  | 'back_off'
  | 'top_set'
  | 'amrap'
  | 'isometric'
  | 'slow_eccentric'
  | 'controlled_tempo'
  | 'stretch_pause'
  | 'density';

export type TechniqueCategory =
  | 'basica'
  | 'carga_neural'
  | 'densidad_metabolica'
  | 'agrupada'
  | 'tut_tecnica';

export type FatigueDemandLevel = 'low' | 'moderate' | 'high' | 'very_high';

export interface IntensificationTechniqueSpec {
  id: IntensificationTechniqueId;
  label: string;
  shortTag: string;
  category: TechniqueCategory;
  minLevel: FitnessLevel;
  fatigueDemand: FatigueDemandLevel;
  compatiblePatterns: string[];
  compatibleLoadTypes: ExerciseLoadType[];
  objective: string;
  effectiveSetsRule: string;
  effectiveSetsMultiplier: number;
  whenToAvoid: string;
  volumeAdjustment: string;
  summary: string;
  usesGroup: boolean;
  defaultMicroRestSeconds?: number;
}

export interface GeneratedSetPrescriptionRow {
  setNumber: number;
  setType: IntensificationTechniqueId;
  setTypeLabel: string;
  targetReps: string;
  targetLoadKg: number;
  targetRpe: number;
  restSeconds: number;
  note: string;
}

export interface SetPrescriptionPreview {
  technique: IntensificationTechniqueSpec;
  rows: GeneratedSetPrescriptionRow[];
  effectiveSetsEstimate: number;
  fatigueNote: string;
}

export interface TechniqueValidationIssue {
  code: string;
  severity: 'error' | 'warning';
  exerciseId?: string;
  exerciseName?: string;
  message: string;
}

export interface SessionTechniqueValidationResult {
  valid: boolean;
  errors: TechniqueValidationIssue[];
  warnings: TechniqueValidationIssue[];
}

const LEVEL_RANK: Record<FitnessLevel, number> = {
  beginner: 0,
  intermediate: 1,
  advanced: 2,
};

const ALL_PATTERNS = [
  'empuje_horizontal',
  'empuje_vertical',
  'traccion_horizontal',
  'traccion_vertical',
  'dominante_rodilla',
  'bisagra_cadera',
  'aislamiento',
  'core',
  'calistenia',
  'cardio',
];

const ALL_STRENGTH_LOADS: ExerciseLoadType[] = [
  'external_load',
  'bodyweight',
  'weighted_bodyweight',
  'assisted_bodyweight',
];

export const INTENSIFICATION_TECHNIQUES: Record<
  IntensificationTechniqueId,
  IntensificationTechniqueSpec
> = {
  warmup: {
    id: 'warmup',
    label: 'Calentamiento progresivo',
    shortTag: 'CAL',
    category: 'basica',
    minLevel: 'beginner',
    fatigueDemand: 'low',
    compatiblePatterns: ALL_PATTERNS,
    compatibleLoadTypes: [...ALL_STRENGTH_LOADS, 'isometric', 'cardio_distance'],
    objective: 'Elevar temperatura articular, lubricación sinovial y reclutamiento sin fatiga.',
    effectiveSetsRule: 'No cuentan como series efectivas de hipertrofia (0×).',
    effectiveSetsMultiplier: 0,
    whenToAvoid: 'Nunca llevar al fallo; evitar exceso de repeticiones que resten energía.',
    volumeAdjustment: 'Usa 40–70% de la carga objetivo sin acercarte al RIR 3.',
    summary: 'Series ligeras de aproximación técnica antes de las series efectivas.',
    usesGroup: false,
  },
  straight: {
    id: 'straight',
    label: 'Serie tradicional',
    shortTag: 'NORM',
    category: 'basica',
    minLevel: 'beginner',
    fatigueDemand: 'moderate',
    compatiblePatterns: ALL_PATTERNS,
    compatibleLoadTypes: [...ALL_STRENGTH_LOADS, 'isometric', 'cardio_distance'],
    objective: 'Estándar oro para progresión medible de fuerza e hipertrofia.',
    effectiveSetsRule: '1 serie cercana al fallo (RIR 1–3) = 1.0 serie efectiva.',
    effectiveSetsMultiplier: 1,
    whenToAvoid: 'Solo si necesitas ahorrar tiempo en aislamiento (usa biserie/superserie).',
    volumeAdjustment: 'Base de referencia para el volumen semanal por grupo muscular.',
    summary: 'Descanso completo entre cada serie dentro del rango objetivo.',
    usesGroup: false,
  },
  controlled_tempo: {
    id: 'controlled_tempo',
    label: 'Tempo controlado',
    shortTag: 'TEMPO',
    category: 'tut_tecnica',
    minLevel: 'beginner',
    fatigueDemand: 'moderate',
    compatiblePatterns: [
      'empuje_horizontal',
      'empuje_vertical',
      'traccion_horizontal',
      'traccion_vertical',
      'dominante_rodilla',
      'bisagra_cadera',
      'aislamiento',
      'calistenia',
    ],
    compatibleLoadTypes: ALL_STRENGTH_LOADS,
    objective: 'Estandarizar cadencia excéntrica/concéntrica para mejorar técnica y TUT.',
    effectiveSetsRule: '1 serie = 1.0 serie efectiva con mayor control mecánico.',
    effectiveSetsMultiplier: 1,
    whenToAvoid: 'En trabajo de potencia explosiva o sprints donde prima la velocidad.',
    volumeAdjustment: 'Reduce 5–10% la carga habitual al introducir excéntrica de 3 s.',
    summary: 'Cadencia fija (ej. 3-1-1-0) eliminando rebotes e inercia.',
    usesGroup: false,
  },
  isometric: {
    id: 'isometric',
    label: 'Isometría / Pausa activa',
    shortTag: 'ISO',
    category: 'tut_tecnica',
    minLevel: 'beginner',
    fatigueDemand: 'moderate',
    compatiblePatterns: ['core', 'calistenia', 'dominante_rodilla', 'traccion_vertical', 'aislamiento'],
    compatibleLoadTypes: ['isometric', 'bodyweight', 'weighted_bodyweight', 'external_load'],
    objective: 'Estabilidad articular, control postural y fuerza en ángulo específico.',
    effectiveSetsRule: 'Cada serie sostenida en zona de esfuerzo cuenta como 0.9–1.0 serie.',
    effectiveSetsMultiplier: 0.95,
    whenToAvoid: 'Personas con hipertensión no controlada si realizan maniobra de Valsalva prolongada.',
    volumeAdjustment: 'Prescribe por segundos (15–45 s) y mantén respiración controlada.',
    summary: 'Retención estática en punto de máxima demanda o posición técnica.',
    usesGroup: false,
  },
  slow_eccentric: {
    id: 'slow_eccentric',
    label: 'Excéntrica lenta (3-5 s)',
    shortTag: 'ECC',
    category: 'tut_tecnica',
    minLevel: 'beginner',
    fatigueDemand: 'moderate',
    compatiblePatterns: [
      'empuje_horizontal',
      'traccion_horizontal',
      'traccion_vertical',
      'dominante_rodilla',
      'aislamiento',
      'calistenia',
    ],
    compatibleLoadTypes: ALL_STRENGTH_LOADS,
    objective: 'Maximizar control en fase de descenso y estabilidad tendinosa.',
    effectiveSetsRule: '1 serie = 1.1 series efectivas (mayor daño muscular si es muy lenta).',
    effectiveSetsMultiplier: 1.1,
    whenToAvoid: 'En sesiones con alta frecuencia al día siguiente por agujetas elevadas.',
    volumeAdjustment: 'Baja la carga 10–15% respecto a tu serie normal.',
    summary: 'Descenso deliberado de 3–5 segundos y subida firme controlada.',
    usesGroup: false,
  },
  superset: {
    id: 'superset',
    label: 'Superserie / Biserie',
    shortTag: 'SS',
    category: 'agrupada',
    minLevel: 'beginner',
    fatigueDemand: 'moderate',
    compatiblePatterns: ALL_PATTERNS,
    compatibleLoadTypes: [...ALL_STRENGTH_LOADS, 'isometric'],
    objective: 'Ahorrar 30–40% de tiempo emparejando músculos antagonistas o no competidores.',
    effectiveSetsRule: 'Cuenta 1.0 serie por ejercicio si se respeta el descanso entre pares.',
    effectiveSetsMultiplier: 1,
    whenToAvoid: 'Emparejar dos básicos pesados axiales (ej. sentadilla + peso muerto).',
    volumeAdjustment: 'Transición rápida (10–20 s) al ejercicio B y descanso completo al cerrar.',
    summary: 'Dos ejercicios consecutivos agrupados (Bloque A/B/C) antes del descanso largo.',
    usesGroup: true,
    defaultMicroRestSeconds: 10,
  },
  pyramid_asc: {
    id: 'pyramid_asc',
    label: 'Pirámide ascendente',
    shortTag: 'PIR+',
    category: 'carga_neural',
    minLevel: 'beginner',
    fatigueDemand: 'moderate',
    compatiblePatterns: [
      'empuje_horizontal',
      'empuje_vertical',
      'traccion_horizontal',
      'dominante_rodilla',
      'bisagra_cadera',
    ],
    compatibleLoadTypes: ['external_load', 'weighted_bodyweight'],
    objective: 'Subir carga progresivamente mientras bajan repeticiones (ej. 12-10-8-6).',
    effectiveSetsRule: 'Cuenta 1.0 serie efectiva por bloque de trabajo real (excluyendo primera ligera).',
    effectiveSetsMultiplier: 0.95,
    whenToAvoid: 'Si la primera serie ya fatiga demasiado antes de alcanzar las cargas clave.',
    volumeAdjustment: 'Aumenta +5% a +10% la carga en cada escalón descendente de reps.',
    summary: 'Sube peso y reduce repeticiones progresivamente en cada serie.',
    usesGroup: false,
  },
  pyramid_desc: {
    id: 'pyramid_desc',
    label: 'Pirámide descendente (invertida)',
    shortTag: 'PIR-',
    category: 'carga_neural',
    minLevel: 'intermediate',
    fatigueDemand: 'high',
    compatiblePatterns: [
      'empuje_horizontal',
      'empuje_vertical',
      'traccion_horizontal',
      'dominante_rodilla',
      'bisagra_cadera',
    ],
    compatibleLoadTypes: ['external_load', 'weighted_bodyweight'],
    objective: 'Rendimiento máximo fresco en la 1ª serie efectiva y luego bajar carga para volumen.',
    effectiveSetsRule: '1 serie = 1.05 series efectivas por alta calidad mecánica inicial.',
    effectiveSetsMultiplier: 1.05,
    whenToAvoid: 'Sin calentamiento previo adecuado antes de la primera serie pesada.',
    volumeAdjustment: 'Requiere 2–3 series de calentamiento previo; luego reduce ~10–15% por serie.',
    summary: 'Serie más pesada primero (post-calentamiento) y descenso progresivo de carga.',
    usesGroup: false,
  },
  top_set: {
    id: 'top_set',
    label: 'Top Set (serie principal)',
    shortTag: 'TOP',
    category: 'carga_neural',
    minLevel: 'intermediate',
    fatigueDemand: 'high',
    compatiblePatterns: [
      'empuje_horizontal',
      'empuje_vertical',
      'traccion_horizontal',
      'traccion_vertical',
      'dominante_rodilla',
      'bisagra_cadera',
      'calistenia',
    ],
    compatibleLoadTypes: ['external_load', 'weighted_bodyweight'],
    objective: 'Alcanzar pico de tensión mecánica con RPE 8–9 en 1–2 series clave.',
    effectiveSetsRule: '1 Top Set intenso equivale a ~1.2 series de estímulo neural.',
    effectiveSetsMultiplier: 1.2,
    whenToAvoid: 'En fase de descarga o en principiantes sin técnica consolidada.',
    volumeAdjustment: 'Limita a 1–2 Top Sets y completa el volumen con Back-Off Sets.',
    summary: 'Serie principal pesada (RPE 8.5–9) tras aproximación progresiva.',
    usesGroup: false,
  },
  back_off: {
    id: 'back_off',
    label: 'Back-Off Sets (descarga)',
    shortTag: 'BACK',
    category: 'carga_neural',
    minLevel: 'intermediate',
    fatigueDemand: 'moderate',
    compatiblePatterns: [
      'empuje_horizontal',
      'empuje_vertical',
      'traccion_horizontal',
      'traccion_vertical',
      'dominante_rodilla',
      'bisagra_cadera',
    ],
    compatibleLoadTypes: ['external_load', 'weighted_bodyweight'],
    objective: 'Acumular volumen de calidad tras el Top Set con -12% a -20% de carga.',
    effectiveSetsRule: '1 Back-Off Set = 1.0 serie efectiva con menor fatiga articular.',
    effectiveSetsMultiplier: 1,
    whenToAvoid: 'Si no hubo Top Set previo o si ya superaste 4 series previas del patrón.',
    volumeAdjustment: 'Reduce 15% la carga del Top Set y sube +2–4 repeticiones.',
    summary: 'Series posteriores al Top Set con carga reducida para sumar volumen limpio.',
    usesGroup: false,
  },
  stretch_pause: {
    id: 'stretch_pause',
    label: 'Pausa en estiramiento',
    shortTag: 'STRETCH',
    category: 'tut_tecnica',
    minLevel: 'intermediate',
    fatigueDemand: 'moderate',
    compatiblePatterns: ['empuje_horizontal', 'traccion_horizontal', 'dominante_rodilla', 'aislamiento'],
    compatibleLoadTypes: ALL_STRENGTH_LOADS,
    objective: 'Enfatizar tensión en máxima longitud muscular (hipertrofia mediada por estiramiento).',
    effectiveSetsRule: '1 serie = 1.1 series efectivas por alta tensión en rango elongado.',
    effectiveSetsMultiplier: 1.1,
    whenToAvoid: 'Dolor agudo de hombro/rodilla en rango final o falta de control.',
    volumeAdjustment: 'Pausa de 1–2 s abajo sin relajar tensión; reduce carga ~10%.',
    summary: 'Detención breve (1–2 s) en máximo estiramiento antes de iniciar la subida.',
    usesGroup: false,
  },
  drop_set: {
    id: 'drop_set',
    label: 'Drop Set (descendente)',
    shortTag: 'DROP',
    category: 'densidad_metabolica',
    minLevel: 'intermediate',
    fatigueDemand: 'high',
    compatiblePatterns: ['aislamiento', 'empuje_horizontal', 'empuje_vertical', 'traccion_horizontal'],
    compatibleLoadTypes: ['external_load'],
    objective: 'Prolongar tiempo bajo tensión y reclutamiento de fibras en fatiga rápida.',
    effectiveSetsRule: 'Cada serie con 1–2 bajadas equivale a ~1.5 series efectivas.',
    effectiveSetsMultiplier: 1.5,
    whenToAvoid: 'Sentadilla pesada, peso muerto convencional o principiantes.',
    volumeAdjustment: 'Usa máquinas/mancuernas o poleas; reduce ~20% entre bajadas con 10 s pausa.',
    summary: 'Al llegar cerca del fallo, reduce carga ~20% y continúa sin descanso largo.',
    usesGroup: false,
    defaultMicroRestSeconds: 10,
  },
  mechanical_drop_set: {
    id: 'mechanical_drop_set',
    label: 'Drop Set mecánico',
    shortTag: 'MDROP',
    category: 'densidad_metabolica',
    minLevel: 'intermediate',
    fatigueDemand: 'high',
    compatiblePatterns: ['empuje_horizontal', 'traccion_vertical', 'aislamiento', 'calistenia'],
    compatibleLoadTypes: ALL_STRENGTH_LOADS,
    objective: 'Pasar de una palanca más difícil a una más favorable sin cambiar el peso.',
    effectiveSetsRule: '1 serie = 1.45 series efectivas de estímulo localizado.',
    effectiveSetsMultiplier: 1.45,
    whenToAvoid: 'Ejercicios donde la fatiga lumbar limite cambiar de ángulo con seguridad.',
    volumeAdjustment: 'Máximo 1–2 series finales en el ejercicio.',
    summary: 'Misma carga cambiando agarre o ángulo hacia una variante más fuerte.',
    usesGroup: false,
    defaultMicroRestSeconds: 10,
  },
  triset: {
    id: 'triset',
    label: 'Triserie',
    shortTag: 'TRI',
    category: 'agrupada',
    minLevel: 'intermediate',
    fatigueDemand: 'high',
    compatiblePatterns: ['aislamiento', 'empuje_horizontal', 'traccion_horizontal', 'core', 'calistenia'],
    compatibleLoadTypes: [...ALL_STRENGTH_LOADS, 'isometric'],
    objective: 'Alta densidad metabólica uniendo 3 ejercicios seguidos antes del descanso.',
    effectiveSetsRule: '1.0 serie por estación si no limita la fatiga cardiovascular.',
    effectiveSetsMultiplier: 1,
    whenToAvoid: 'Horarios pico de gimnasio con máquinas ocupadas o básicos de fuerza máxima.',
    volumeAdjustment: 'Micro-transición de 10–15 s entre estaciones; 90–120 s al terminar.',
    summary: 'Tres ejercicios encadenados en bloque (A/B/C) para máxima densidad.',
    usesGroup: true,
    defaultMicroRestSeconds: 12,
  },
  amrap: {
    id: 'amrap',
    label: 'AMRAP (máximas reps técnicas)',
    shortTag: 'AMRAP',
    category: 'carga_neural',
    minLevel: 'intermediate',
    fatigueDemand: 'high',
    compatiblePatterns: ALL_PATTERNS,
    compatibleLoadTypes: ALL_STRENGTH_LOADS,
    objective: 'Testar progreso real y autorregular carga en la última serie del bloque.',
    effectiveSetsRule: '1 AMRAP = 1.3 series efectivas de alto estímulo.',
    effectiveSetsMultiplier: 1.3,
    whenToAvoid: 'Peso muerto pesado frecuente o si compromete la técnica lumbar.',
    volumeAdjustment: 'Úsalo solo en la última serie del ejercicio principal.',
    summary: 'Máximas repeticiones limpias posibles conservando la forma técnica.',
    usesGroup: false,
  },
  failure: {
    id: 'failure',
    label: 'Al fallo técnico',
    shortTag: 'FALLO',
    category: 'densidad_metabolica',
    minLevel: 'advanced',
    fatigueDemand: 'very_high',
    compatiblePatterns: ['aislamiento', 'traccion_horizontal', 'empuje_horizontal'],
    compatibleLoadTypes: ['external_load', 'bodyweight'],
    objective: 'Reclutamiento completo de unidades motoras en ejercicios seguros.',
    effectiveSetsRule: '1 serie al fallo = 1.35 series efectivas, con alta fatiga del SNC.',
    effectiveSetsMultiplier: 1.35,
    whenToAvoid: 'Principiantes, ejercicios sin seguros (sentadilla libre, press sin spotter).',
    volumeAdjustment: 'Reserva solo para la última serie de aislamiento o máquinas guiadas.',
    summary: 'Serie llevada hasta RIR 0 manteniendo rango y ejecución segura.',
    usesGroup: false,
  },
  rest_pause: {
    id: 'rest_pause',
    label: 'Rest-Pause',
    shortTag: 'RP',
    category: 'densidad_metabolica',
    minLevel: 'advanced',
    fatigueDemand: 'very_high',
    compatiblePatterns: ['aislamiento', 'empuje_horizontal', 'empuje_vertical', 'traccion_horizontal'],
    compatibleLoadTypes: ['external_load', 'weighted_bodyweight'],
    objective: 'Acumular repeticiones altamente efectivas cerca del fallo con micro-pausas.',
    effectiveSetsRule: '1 serie Rest-Pause (1 + 2 mini-series) equivale a ~1.7 series.',
    effectiveSetsMultiplier: 1.7,
    whenToAvoid: 'Principiantes, ejercicios multiarticulares pesados de barra o fatiga alta.',
    volumeAdjustment: 'Serie principal RIR 0–1 + 15 s pausa + mini-series de 3–5 reps.',
    summary: 'Serie intensa seguida de 1–2 mini-bloques con 15 s de pausa.',
    usesGroup: false,
    defaultMicroRestSeconds: 15,
  },
  myo_reps: {
    id: 'myo_reps',
    label: 'Myo-Reps',
    shortTag: 'MYO',
    category: 'densidad_metabolica',
    minLevel: 'advanced',
    fatigueDemand: 'very_high',
    compatiblePatterns: ['aislamiento', 'traccion_horizontal', 'empuje_vertical'],
    compatibleLoadTypes: ['external_load', 'bodyweight'],
    objective: 'Mantener fibras activadas tras una serie de activación con mini-series rápidas.',
    effectiveSetsRule: '1 bloque Myo-Reps equivale a ~1.8 series tradicionales de aislamiento.',
    effectiveSetsMultiplier: 1.8,
    whenToAvoid: 'Ejercicios axiales pesados, principiantes o rangos de fuerza (< 8 reps).',
    volumeAdjustment: '1 serie de activación (12–18 reps) + 3–4 mini-series de 3–5 reps c/15 s.',
    summary: 'Activación inicial + mini-bloques de 3–5 reps con 10–15 s de descanso.',
    usesGroup: false,
    defaultMicroRestSeconds: 15,
  },
  cluster: {
    id: 'cluster',
    label: 'Cluster Sets',
    shortTag: 'CLUS',
    category: 'carga_neural',
    minLevel: 'advanced',
    fatigueDemand: 'high',
    compatiblePatterns: [
      'empuje_horizontal',
      'empuje_vertical',
      'traccion_vertical',
      'dominante_rodilla',
      'bisagra_cadera',
    ],
    compatibleLoadTypes: ['external_load', 'weighted_bodyweight'],
    objective: 'Sostener alta velocidad, técnica y potencia con cargas del 82–90% 1RM.',
    effectiveSetsRule: '1 Cluster = 1.25 series efectivas con mejor calidad neural por rep.',
    effectiveSetsMultiplier: 1.25,
    whenToAvoid: 'Principiantes o hipertrofia metabólica ligera en aislamiento.',
    volumeAdjustment: 'Bloques de 2+2+2 reps con 15–25 s de micro-pausa intra-serie.',
    summary: 'Divide una serie pesada en mini-bloques con 20 s de recuperación intra-serie.',
    usesGroup: false,
    defaultMicroRestSeconds: 20,
  },
  giant_set: {
    id: 'giant_set',
    label: 'Serie gigante (4+)',
    shortTag: 'GIG',
    category: 'agrupada',
    minLevel: 'advanced',
    fatigueDemand: 'very_high',
    compatiblePatterns: ['aislamiento', 'core', 'calistenia', 'cardio'],
    compatibleLoadTypes: [...ALL_STRENGTH_LOADS, 'isometric'],
    objective: 'Máxima densidad local o circuito acondicionante en mínimo tiempo.',
    effectiveSetsRule: '0.85–1.0 series efectivas por estación debido al componente cardiorrespiratorio.',
    effectiveSetsMultiplier: 0.9,
    whenToAvoid: 'Principiantes o cuando se busca fuerza máxima.',
    volumeAdjustment: 'Agrupa 4+ ejercicios en mismo bloque; descansa 2–3 min al completar la ronda.',
    summary: 'Cuatro o más ejercicios encadenados en el mismo bloque sin pausa larga.',
    usesGroup: true,
    defaultMicroRestSeconds: 15,
  },
  density: {
    id: 'density',
    label: 'Bloque de densidad (EDT)',
    shortTag: 'DENS',
    category: 'densidad_metabolica',
    minLevel: 'advanced',
    fatigueDemand: 'high',
    compatiblePatterns: ['calistenia', 'core', 'aislamiento', 'cardio'],
    compatibleLoadTypes: [...ALL_STRENGTH_LOADS, 'cardio_distance'],
    objective: 'Completar el mayor trabajo técnico posible en un bloque fijo de tiempo.',
    effectiveSetsRule: 'Estímulo equivalente a 1.3× por alta densidad metabólica.',
    effectiveSetsMultiplier: 1.3,
    whenToAvoid: 'Principiantes o levantamientos olímpicos/pesados con deterioro técnico.',
    volumeAdjustment: 'Fija un bloque de 6–10 min alternando 2 ejercicios sin llegar al fallo.',
    summary: 'Acumula repeticiones limpias dentro de un bloque cronometrado.',
    usesGroup: false,
    defaultMicroRestSeconds: 20,
  },
};

export const INTENSIFICATION_TECHNIQUES_LIST: IntensificationTechniqueSpec[] = Object.values(
  INTENSIFICATION_TECHNIQUES
);

export function normalizeTechniqueId(raw?: string): IntensificationTechniqueId {
  const lower = (raw || '').trim().toLowerCase();
  if (!lower || lower === 'normal' || lower === 'tradicional' || lower === 'straight') {
    return 'straight';
  }
  if (lower === 'calentamiento' || lower === 'calentamiento_progresivo' || lower === 'warmup') {
    return 'warmup';
  }
  if (lower === 'fallo' || lower === 'failure' || lower === 'al_fallo') {
    return 'failure';
  }
  if (lower === 'pyramid' || lower === 'piramide' || lower === 'pyramid_asc') {
    return 'pyramid_asc';
  }
  if (lower === 'pyramid_desc' || lower === 'reverse_pyramid') {
    return 'pyramid_desc';
  }
  if (lower === 'circuit' || lower === 'circuito') {
    return 'triset';
  }
  if (lower in INTENSIFICATION_TECHNIQUES) {
    return lower as IntensificationTechniqueId;
  }
  return 'straight';
}

export function isTechniqueAllowedForLevel(
  techniqueId: IntensificationTechniqueId,
  level: FitnessLevel
): boolean {
  const spec = INTENSIFICATION_TECHNIQUES[techniqueId] || INTENSIFICATION_TECHNIQUES.straight;
  return LEVEL_RANK[level] >= LEVEL_RANK[spec.minLevel];
}

export function suggestTechniquesForMethodology(
  methodologyId: string,
  level: FitnessLevel
): IntensificationTechniqueSpec[] {
  const normMeth = (methodologyId || '').toLowerCase();
  const allowed = INTENSIFICATION_TECHNIQUES_LIST.filter((spec) =>
    isTechniqueAllowedForLevel(spec.id, level)
  );

  const priorityOrder: IntensificationTechniqueId[] =
    normMeth.includes('strength') ||
    normMeth.includes('fuerza') ||
    normMeth.includes('power') ||
    normMeth.includes('phul')
      ? [
          'straight',
          'warmup',
          'top_set',
          'back_off',
          'cluster',
          'pyramid_asc',
          'pyramid_desc',
          'controlled_tempo',
          'amrap',
          'superset',
        ]
      : normMeth.includes('calisthenics') || normMeth.includes('gymnastics') || normMeth.includes('skill')
        ? [
            'straight',
            'warmup',
            'isometric',
            'controlled_tempo',
            'slow_eccentric',
            'superset',
            'cluster',
            'density',
            'amrap',
            'mechanical_drop_set',
          ]
        : normMeth.includes('conditioning') ||
            normMeth.includes('hiit') ||
            normMeth.includes('circuit') ||
            normMeth.includes('endurance')
          ? [
              'straight',
              'superset',
              'triset',
              'giant_set',
              'density',
              'amrap',
              'warmup',
              'isometric',
            ]
          : [
              // Hypertrophy / PPL / Arnold / Upper-Lower / Full Body / DUP / Bro Split
              'straight',
              'warmup',
              'controlled_tempo',
              'stretch_pause',
              'superset',
              'drop_set',
              'mechanical_drop_set',
              'top_set',
              'back_off',
              'pyramid_asc',
              'pyramid_desc',
              'rest_pause',
              'myo_reps',
              'triset',
              'failure',
              'slow_eccentric',
              'cluster',
              'amrap',
            ];

  const rankMap = new Map<IntensificationTechniqueId, number>();
  priorityOrder.forEach((id, idx) => rankMap.set(id, idx));

  return [...allowed].sort((a, b) => {
    const rA = rankMap.get(a.id) ?? 99;
    const rB = rankMap.get(b.id) ?? 99;
    if (rA !== rB) return rA - rB;
    return LEVEL_RANK[a.minLevel] - LEVEL_RANK[b.minLevel];
  });
}

function parseFirstRepNumber(repRange: string, fallback = 10): number {
  const m = (repRange || '').match(/\d+/);
  if (!m) return fallback;
  const parsed = Number(m[0]);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function buildSetPrescription(
  techniqueInput:
    | IntensificationTechniqueId
    | string
    | {
        techniqueId: IntensificationTechniqueId | string;
        baseSets: number;
        repRange: string;
        targetLoadKg?: number;
        restSeconds?: number;
        targetRpe?: number;
      },
  baseSetsArg = 3,
  repRangeArg = '8-12',
  targetLoadArg = 0,
  restSecondsArg = 90
): SetPrescriptionPreview {
  const params =
    typeof techniqueInput === 'object'
      ? techniqueInput
      : {
          techniqueId: techniqueInput,
          baseSets: baseSetsArg,
          repRange: repRangeArg,
          targetLoadKg: targetLoadArg,
          restSeconds: restSecondsArg,
        };

  const techId = normalizeTechniqueId(params.techniqueId);
  const spec = INTENSIFICATION_TECHNIQUES[techId];
  const setsCount = Math.max(1, Math.min(12, Math.round(params.baseSets || 3)));
  const cleanReps = (params.repRange || '8-12').trim() || '8-12';
  const baseLoad = Math.max(0, Number(params.targetLoadKg) || 0);
  const baseRest = Math.max(0, Math.min(600, Math.round(params.restSeconds ?? 90)));
  const baseRpe = Math.max(5, Math.min(10, Number(params.targetRpe) || 8));
  const roundLoad = (val: number) => Math.max(0, Math.round(val * 2) / 2);

  const rows: GeneratedSetPrescriptionRow[] = [];

  for (let i = 0; i < setsCount; i++) {
    const setNumber = i + 1;
    let setType: IntensificationTechniqueId = techId;
    let targetReps = cleanReps;
    let targetLoadKg = roundLoad(baseLoad);
    let targetRpe = baseRpe;
    let restSeconds = baseRest;
    let note = spec.summary;

    if (techId === 'warmup') {
      const pct = setsCount === 1 ? 0.6 : 0.45 + (i / Math.max(1, setsCount - 1)) * 0.25;
      targetLoadKg = roundLoad(baseLoad * pct);
      targetRpe = 5.5;
      restSeconds = Math.min(baseRest, 60);
      note = `Aproximación ${Math.round(pct * 100)}% sin fatiga`;
    } else if (techId === 'drop_set') {
      const isDrop = i > 0;
      const dropFactor = Math.max(0.5, 1 - i * 0.2);
      targetLoadKg = roundLoad(baseLoad * dropFactor);
      targetRpe = isDrop ? 9.5 : 9;
      restSeconds = i < setsCount - 1 ? spec.defaultMicroRestSeconds ?? 10 : baseRest;
      note = isDrop ? `Bajada -${i * 20}% · micro-pausa ${restSeconds}s` : 'Serie base cerca del fallo';
    } else if (techId === 'rest_pause') {
      targetRpe = 9.5;
      if (i === 0) {
        note = 'Bloque inicial (RIR 1) · pausa 15s';
        restSeconds = spec.defaultMicroRestSeconds ?? 15;
      } else {
        targetReps = '3-5';
        restSeconds = i < setsCount - 1 ? spec.defaultMicroRestSeconds ?? 15 : baseRest;
        note = `Mini-serie Rest-Pause #${i}`;
      }
    } else if (techId === 'myo_reps') {
      targetRpe = 9;
      if (i === 0) {
        const minR = Math.max(12, parseFirstRepNumber(cleanReps, 12));
        targetReps = `${minR}-${minR + 4}`;
        restSeconds = spec.defaultMicroRestSeconds ?? 15;
        note = 'Serie de activación (RIR 1-2)';
      } else {
        targetReps = '3-5';
        restSeconds = i < setsCount - 1 ? spec.defaultMicroRestSeconds ?? 15 : baseRest;
        note = `Mini-bloque Myo-Rep #${i}`;
      }
    } else if (techId === 'cluster') {
      targetReps = '2-3';
      restSeconds = i < setsCount - 1 ? spec.defaultMicroRestSeconds ?? 20 : baseRest;
      targetRpe = 8.5;
      note = `Cluster intra-serie (${restSeconds}s pausa)`;
    } else if (techId === 'top_set') {
      if (i === 0) {
        setType = 'top_set';
        targetRpe = 9;
        note = 'Top Set principal';
      } else {
        setType = 'back_off';
        targetLoadKg = roundLoad(baseLoad * 0.85);
        targetRpe = 8;
        note = 'Back-off -15% carga';
      }
    } else if (techId === 'back_off') {
      targetLoadKg = roundLoad(baseLoad * 0.85);
      targetRpe = 7.5;
      note = 'Back-off control técnico (-15%)';
    } else if (techId === 'pyramid_asc') {
      const firstRep = parseFirstRepNumber(cleanReps, 10);
      const repsVal = Math.max(4, firstRep + (setsCount - 1 - i) * 2 - (setsCount - 1));
      const factor = 0.8 + (i / Math.max(1, setsCount - 1)) * 0.2;
      targetReps = String(repsVal);
      targetLoadKg = roundLoad(baseLoad * factor);
      targetRpe = Math.min(9.5, 7 + i * 0.7);
      note = `Escalón ascendente (${Math.round(factor * 100)}%)`;
    } else if (techId === 'pyramid_desc') {
      const firstRep = parseFirstRepNumber(cleanReps, 8);
      const repsVal = Math.min(18, firstRep + i * 2);
      const factor = Math.max(0.7, 1 - i * 0.1);
      targetReps = String(repsVal);
      targetLoadKg = roundLoad(baseLoad * factor);
      targetRpe = Math.max(7.5, 9 - i * 0.5);
      note = `Descenso carga (${Math.round(factor * 100)}%)`;
    } else if (techId === 'amrap' && i === setsCount - 1) {
      targetReps = `${parseFirstRepNumber(cleanReps, 8)}+`;
      targetRpe = 9.5;
      note = 'Última serie AMRAP (técnica limpia)';
    } else if (techId === 'failure' && i === setsCount - 1) {
      targetRpe = 10;
      note = 'Última serie al fallo técnico (RIR 0)';
    } else if (techId === 'superset' || techId === 'triset' || techId === 'giant_set') {
      note = `${spec.label} · transición ${spec.defaultMicroRestSeconds ?? 12}s al par`;
    }

    rows.push({
      setNumber,
      setType,
      setTypeLabel: INTENSIFICATION_TECHNIQUES[setType].label,
      targetReps,
      targetLoadKg,
      targetRpe: Number(targetRpe.toFixed(1)),
      restSeconds,
      note,
    });
  }

  const effectiveSetsEstimate = Number((setsCount * spec.effectiveSetsMultiplier).toFixed(1));
  const fatigueNote =
    spec.fatigueDemand === 'very_high'
      ? 'Demanda neural y metabólica muy alta: limita a 1–2 ejercicios por sesión.'
      : spec.fatigueDemand === 'high'
        ? 'Demanda elevada: monitoriza RIR y recuperación entre sesiones.'
        : spec.fatigueDemand === 'moderate'
          ? 'Estímulo sostenible dentro del volumen semanal objetivo.'
          : 'Sin fatiga acumulativa significativa.';

  return {
    technique: spec,
    rows,
    effectiveSetsEstimate,
    fatigueNote,
  };
}

export interface SessionExerciseForTechniqueCheck {
  id?: string;
  name: string;
  muscleGroup?: string;
  sets: number;
  techniqueId?: string;
  setType?: string;
  supersetGroupId?: string;
  tempoOrNotes?: string;
  setRows?: Array<{ setType?: string }>;
}

export function validateSessionTechniques(
  exercises: SessionExerciseForTechniqueCheck[],
  userLevel: FitnessLevel
): SessionTechniqueValidationResult {
  const errors: TechniqueValidationIssue[] = [];
  const warnings: TechniqueValidationIssue[] = [];

  let highFatigueExercises = 0;
  const highFatigueByMuscle = new Map<string, number>();
  const groupCounts = new Map<string, number>();

  for (const ex of exercises) {
    const rowTypes = (ex.setRows || []).map((r) => normalizeTechniqueId(r.setType));
    const primaryTech = normalizeTechniqueId(ex.techniqueId || ex.setType || rowTypes[0]);
    const uniqueTechs = Array.from(
      new Set<IntensificationTechniqueId>([primaryTech, ...rowTypes])
    );

    for (const techId of uniqueTechs) {
      const spec = INTENSIFICATION_TECHNIQUES[techId];
      if (!isTechniqueAllowedForLevel(techId, userLevel)) {
        errors.push({
          code: 'LEVEL_TECHNIQUE_BLOCKED',
          severity: 'error',
          exerciseId: ex.id,
          exerciseName: ex.name,
          message: `"${ex.name}": la técnica "${spec.label}" requiere nivel ${
            spec.minLevel === 'advanced' ? 'Avanzado' : 'Intermedio'
          } (tu nivel actual es ${
            userLevel === 'beginner' ? 'Principiante' : 'Intermedio'
          }).`,
        });
      }
    }

    const spec = INTENSIFICATION_TECHNIQUES[primaryTech];
    if (spec.usesGroup) {
      const grp = (ex.supersetGroupId || 'A').trim() || 'A';
      groupCounts.set(grp, (groupCounts.get(grp) || 0) + 1);
    }

    if (spec.fatigueDemand === 'high' || spec.fatigueDemand === 'very_high') {
      highFatigueExercises += 1;
      const muscleKey = (ex.muscleGroup || 'General').trim().toLowerCase();
      highFatigueByMuscle.set(muscleKey, (highFatigueByMuscle.get(muscleKey) || 0) + 1);

      if (spec.fatigueDemand === 'very_high' && ex.sets > 4) {
        warnings.push({
          code: 'HIGH_VOLUME_INTENSIFIER',
          severity: 'warning',
          exerciseId: ex.id,
          exerciseName: ex.name,
          message: `"${ex.name}" combina ${ex.sets} series con ${spec.label}. Reduce a 2–4 series para evitar fatiga excesiva.`,
        });
      }
    }
  }

  for (const [grp, count] of groupCounts.entries()) {
    if (count === 1) {
      warnings.push({
        code: 'SINGLETON_GROUP',
        severity: 'warning',
        message: `El bloque "${grp}" solo tiene 1 ejercicio. Asigna otro ejercicio al bloque ${grp} para completar la biserie/superserie.`,
      });
    }
  }

  if (highFatigueExercises >= 4) {
    errors.push({
      code: 'EXCESSIVE_SESSION_FATIGUE',
      severity: 'error',
      message: `La sesión incluye ${highFatigueExercises} ejercicios con técnicas de alta fatiga. Máximo recomendado: 3 por sesión.`,
    });
  } else if (highFatigueExercises >= 2) {
    warnings.push({
      code: 'MODERATE_INTENSIFIER_STACK',
      severity: 'warning',
      message: `Tienes ${highFatigueExercises} ejercicios con técnicas de alta intensidad; prioriza buena hidratación y descanso entre series.`,
    });
  }

  for (const [muscle, count] of highFatigueByMuscle.entries()) {
    if (count >= 3) {
      errors.push({
        code: 'MUSCLE_INTENSIFIER_OVERLOAD',
        severity: 'error',
        message: `Demasiadas técnicas de alta fatiga (${count}) sobre "${muscle}" en una sola sesión.`,
      });
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}
