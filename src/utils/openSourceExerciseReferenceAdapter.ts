import type {
  BiomechanicalExerciseSpec,
  BiomechanicalFamily,
  EquipmentImplementType,
  EquipmentSceneType,
} from './biomechanicalBrain.js';
import type { BiomechanicalPosture } from './biomechanicalTechniqueInterpreter.js';
import { normalizeExerciseKey } from './fitnessUtils.js';

export type OpenSourceSourceId =
  | 'free-exercise-db'
  | 'opengym3d'
  | 'pose-three'
  | 'wger'
  | 'movement-lab';

export type OpenSourceAdoptionStatus =
  | 'adopted_reference'
  | 'adopted_structural_convention'
  | 'excluded_copyleft'
  | 'excluded_unverified_license';

export interface OpenSourceLicenseAuditEntry {
  id: OpenSourceSourceId;
  name: string;
  repository: string;
  verifiedLicense: string;
  status: OpenSourceAdoptionStatus;
  roleInAlba: string;
  bundleImpact: string;
  complianceNote: string;
}

/**
 * Auditable registry of open-source exercise databases and 3D pose/rig projects evaluated
 * for Alba Fitness. Only license-compatible permissive sources are adopted as auxiliary
 * reference/structural conventions; copyleft or unverified-license repos are strictly excluded
 * from code/data bundling.
 */
export const OPEN_SOURCE_SOURCES_REGISTRY: readonly OpenSourceLicenseAuditEntry[] = [
  {
    id: 'free-exercise-db',
    name: 'free-exercise-db',
    repository: 'yuhonas/free-exercise-db',
    verifiedLicense: 'The Unlicense (Public Domain)',
    status: 'adopted_reference',
    roleInAlba:
      'Referencia auxiliar de taxonomía (fuerza push/pull/static, mecánica compound/isolation, equipamiento, músculos primarios/secundarios y nombres canónicos) para validación cruzada del Cerebro Biomecánico.',
    bundleImpact: 'Tabla compacta curada en TypeScript (< 14 KB sin imágenes ni JSON masivo).',
    complianceNote: 'Dominio público (The Unlicense); 100 % compatible sin copyleft ni restricciones.',
  },
  {
    id: 'opengym3d',
    name: 'OpenGym3D',
    repository: 'AssiamahS/opengym3d',
    verifiedLicense: 'MIT License (código/visor; los assets individuales siguen su manifiesto)',
    status: 'adopted_structural_convention',
    roleInAlba:
      'Referencia estructural de etiquetas de grupos musculares activos en 3D, vistas de cámara y alias de clips para modelos GLB; no se empaquetan binarios ni mocap de terceros.',
    bundleImpact: 'Cero binarios externos; solo convenciones de metadatos y alias.',
    complianceNote: 'Código bajo MIT; se evita cualquier asset externo con licencia share-alike o MPFB2.',
  },
  {
    id: 'pose-three',
    name: 'pose-three',
    repository: 'jtydhr88/pose-three',
    verifiedLicense: 'MIT License',
    status: 'adopted_structural_convention',
    roleInAlba:
      'Referencia estructural de cadena ósea humanoide FK/IK en Three.js (Hips -> Spine -> Chest -> Neck -> Head, brazos y piernas) para retargeting directo desde KinematicCore hacia esqueletos GLB.',
    bundleImpact: 'Cero dependencias NPM extra; mapa de huesos puro sobre Three.js ya instalado.',
    complianceNote: 'Licencia MIT permisiva; implementación clean-room integrada en albaGlbRigAdapter.ts.',
  },
  {
    id: 'wger',
    name: 'wger Workout Manager',
    repository: 'wger-project/wger',
    verifiedLicense: 'AGPL-3.0-or-later (código) / CC-BY-SA-3.0 (datos de ejercicios)',
    status: 'excluded_copyleft',
    roleInAlba: 'Excluido de empaquetado de código y datos para evitar contaminación copyleft AGPL/CC-BY-SA.',
    bundleImpact: '0 bytes (no integrado ni empaquetado).',
    complianceNote: 'Descartado por incompatibilidad de copyleft fuerte (AGPL-3.0) y ShareAlike (CC-BY-SA-3.0).',
  },
  {
    id: 'movement-lab',
    name: 'Movement Lab',
    repository: 'alex-chan/movement-lab',
    verifiedLicense: 'Licencia OSI permisiva no verificada públicamente',
    status: 'excluded_unverified_license',
    roleInAlba: 'Excluido hasta disponer de archivo LICENSE OSI permisivo verificable.',
    bundleImpact: '0 bytes (no integrado ni empaquetado).',
    complianceNote: 'Política estricta: no se incorpora código ni assets sin licencia explícita verificada.',
  },
] as const;

export type ReferenceForceType = 'push' | 'pull' | 'static' | 'dynamic_mobility';
export type ReferenceMechanicType = 'compound' | 'isolation' | 'isometric';

export interface OpenExerciseReferenceRecord {
  /** Canonical ID aligned with free-exercise-db naming when available */
  referenceId: string;
  sourceId: 'free-exercise-db' | 'opengym3d';
  license: 'The Unlicense (Public Domain)' | 'MIT License (structural convention)';
  canonicalEnName: string;
  albaArchetypes: readonly string[];
  matchKeywords: readonly string[];
  force: ReferenceForceType;
  mechanic: ReferenceMechanicType;
  expectedEquipments: readonly (EquipmentSceneType | EquipmentImplementType)[];
  expectedPostures: readonly BiomechanicalPosture[];
  /** Range [minDeg, maxDeg] if bench/angled sled required, or null when flat/no bench */
  expectedBenchAngleRange: readonly [number, number] | null;
  primaryMusclesEs: readonly string[];
  secondaryMusclesEs: readonly string[];
  /** Standard OpenGym3D / Mixamo / GLB clip aliases for external 3D rig sync */
  glbClipAliases: readonly string[];
}

/**
 * Compact curated open-reference cross-check table grounded in free-exercise-db (The Unlicense)
 * and OpenGym3D (MIT structural naming). Kept compact so initial bundle stays lean while covering
 * every major strength, hypertrophy, calisthenics, gymnastics, olympic, and conditioning family.
 */
export const OPEN_EXERCISE_REFERENCE_TABLE: readonly OpenExerciseReferenceRecord[] = [
  // ── HORIZONTAL PUSH (Bench 0°, Incline 30–45°, Decline -15°, Dips, Push-ups, Fly) ──
  {
    referenceId: 'Barbell_Bench_Press_-_Medium_Grip',
    sourceId: 'free-exercise-db',
    license: 'The Unlicense (Public Domain)',
    canonicalEnName: 'Barbell Bench Press - Medium Grip',
    albaArchetypes: ['bench_press'],
    matchKeywords: ['press de banca plano', 'bench press', 'press de banca con mancuernas', 'press de banca'],
    force: 'push',
    mechanic: 'compound',
    expectedEquipments: ['flat_bench_0', 'barbell', 'dumbbells'],
    expectedPostures: ['supine_bench'],
    expectedBenchAngleRange: [0, 0],
    primaryMusclesEs: ['Pectoral mayor'],
    secondaryMusclesEs: ['Deltoides anterior', 'Tríceps'],
    glbClipAliases: ['BenchPress', 'BarbellBenchPress', 'FlatBenchPress'],
  },
  {
    referenceId: 'Barbell_Incline_Bench_Press_-_Medium_Grip',
    sourceId: 'free-exercise-db',
    license: 'The Unlicense (Public Domain)',
    canonicalEnName: 'Barbell Incline Bench Press - Medium Grip',
    albaArchetypes: ['bench_press_incline'],
    matchKeywords: ['press inclinado con barra', 'incline barbell bench', 'incline bench press'],
    force: 'push',
    mechanic: 'compound',
    expectedEquipments: ['incline_bench_30', 'incline_bench_45', 'barbell'],
    expectedPostures: ['reclined_bench'],
    expectedBenchAngleRange: [25, 45],
    primaryMusclesEs: ['Pectoral clavicular'],
    secondaryMusclesEs: ['Deltoides anterior', 'Tríceps'],
    glbClipAliases: ['InclineBenchPress', 'BarbellInclineBenchPress', 'InclinePress'],
  },
  {
    referenceId: 'Incline_Dumbbell_Press',
    sourceId: 'free-exercise-db',
    license: 'The Unlicense (Public Domain)',
    canonicalEnName: 'Incline Dumbbell Press',
    albaArchetypes: ['bench_press_incline'],
    matchKeywords: ['press inclinado con mancuernas', 'incline dumbbell press', 'incline db press'],
    force: 'push',
    mechanic: 'compound',
    expectedEquipments: ['incline_bench_30', 'incline_bench_45', 'dumbbells'],
    expectedPostures: ['reclined_bench'],
    expectedBenchAngleRange: [25, 45],
    primaryMusclesEs: ['Pectoral clavicular'],
    secondaryMusclesEs: ['Deltoides anterior', 'Tríceps'],
    glbClipAliases: ['InclineDumbbellPress', 'InclineBenchPress', 'InclinePress'],
  },
  {
    referenceId: 'Decline_Barbell_Bench_Press',
    sourceId: 'free-exercise-db',
    license: 'The Unlicense (Public Domain)',
    canonicalEnName: 'Decline Barbell Bench Press',
    albaArchetypes: ['bench_press_decline'],
    matchKeywords: ['press declinado', 'press de banca declinado', 'decline bench', 'decline press'],
    force: 'push',
    mechanic: 'compound',
    expectedEquipments: ['decline_bench_15', 'barbell', 'dumbbells'],
    expectedPostures: ['supine_bench', 'reclined_bench'],
    expectedBenchAngleRange: [-20, -10],
    primaryMusclesEs: ['Pectoral inferior'],
    secondaryMusclesEs: ['Tríceps', 'Deltoides anterior'],
    glbClipAliases: ['DeclineBenchPress', 'DeclinePress'],
  },
  {
    referenceId: 'Machine_Bench_Press',
    sourceId: 'free-exercise-db',
    license: 'The Unlicense (Public Domain)',
    canonicalEnName: 'Machine Bench Press',
    albaArchetypes: ['chest_press_machine'],
    matchKeywords: ['press convergente', 'press en maquina', 'chest press'],
    force: 'push',
    mechanic: 'compound',
    expectedEquipments: ['seated_machine', 'flat_bench_0'],
    expectedPostures: ['seated', 'supine_bench'],
    expectedBenchAngleRange: null,
    primaryMusclesEs: ['Pectoral mayor'],
    secondaryMusclesEs: ['Tríceps', 'Deltoides anterior'],
    glbClipAliases: ['ChestPressMachine', 'MachineChestPress'],
  },
  {
    referenceId: 'Cable_Crossover',
    sourceId: 'free-exercise-db',
    license: 'The Unlicense (Public Domain)',
    canonicalEnName: 'Cable Crossover',
    albaArchetypes: ['cable_fly'],
    matchKeywords: ['cruces de pecho', 'cable fly', 'crossover', 'aperturas en polea'],
    force: 'push',
    mechanic: 'isolation',
    expectedEquipments: ['cable_mid', 'cable_high', 'cable_low', 'cable_handle'],
    expectedPostures: ['upright', 'hinged'],
    expectedBenchAngleRange: null,
    primaryMusclesEs: ['Pectoral mayor'],
    secondaryMusclesEs: ['Deltoides anterior'],
    glbClipAliases: ['CableCrossover', 'CableFly'],
  },
  {
    referenceId: 'Dumbbell_Flyes',
    sourceId: 'free-exercise-db',
    license: 'The Unlicense (Public Domain)',
    canonicalEnName: 'Dumbbell Flyes',
    albaArchetypes: ['dumbbell_fly'],
    matchKeywords: ['aperturas con mancuernas', 'dumbbell fly'],
    force: 'push',
    mechanic: 'isolation',
    expectedEquipments: ['flat_bench_0', 'incline_bench_30', 'incline_bench_45', 'dumbbells'],
    expectedPostures: ['supine_bench', 'reclined_bench'],
    expectedBenchAngleRange: [0, 45],
    primaryMusclesEs: ['Pectoral mayor'],
    secondaryMusclesEs: ['Deltoides anterior'],
    glbClipAliases: ['DumbbellFly', 'ChestFly'],
  },
  {
    referenceId: 'Pushups',
    sourceId: 'free-exercise-db',
    license: 'The Unlicense (Public Domain)',
    canonicalEnName: 'Pushups',
    albaArchetypes: ['pushup', 'pushup_incline', 'pushup_decline', 'pushup_diamond', 'pushup_archer', 'plyo_pushup'],
    matchKeywords: ['flexiones', 'push-up', 'pushup', 'lagartijas'],
    force: 'push',
    mechanic: 'compound',
    expectedEquipments: ['floor_mat', 'flat_bench_0', 'box_platform', 'parallettes'],
    expectedPostures: ['prone_floor'],
    expectedBenchAngleRange: null,
    primaryMusclesEs: ['Pectoral mayor'],
    secondaryMusclesEs: ['Tríceps', 'Core'],
    glbClipAliases: ['PushUp', 'PushUps'],
  },
  {
    referenceId: 'Dips_-_Chest_Version',
    sourceId: 'free-exercise-db',
    license: 'The Unlicense (Public Domain)',
    canonicalEnName: 'Dips - Parallel Bars / Rings',
    albaArchetypes: ['dip_bars', 'dip_rings'],
    matchKeywords: ['fondos en paralelas', 'fondos en anillas', 'fondos bulgaros', 'parallel dips', 'weighted dip'],
    force: 'push',
    mechanic: 'compound',
    expectedEquipments: ['parallettes', 'rings'],
    expectedPostures: ['support_suspended'],
    expectedBenchAngleRange: null,
    primaryMusclesEs: ['Pectoral inferior', 'Tríceps'],
    secondaryMusclesEs: ['Deltoides anterior'],
    glbClipAliases: ['Dip', 'ParallelBarDips', 'RingDips'],
  },
  {
    referenceId: 'Bench_Dips',
    sourceId: 'free-exercise-db',
    license: 'The Unlicense (Public Domain)',
    canonicalEnName: 'Bench Dips',
    albaArchetypes: ['bench_dips'],
    matchKeywords: ['fondos en banco', 'bench dip'],
    force: 'push',
    mechanic: 'compound',
    expectedEquipments: ['flat_bench_0'],
    expectedPostures: ['seated', 'support_suspended'],
    expectedBenchAngleRange: [0, 0],
    primaryMusclesEs: ['Tríceps'],
    secondaryMusclesEs: ['Deltoides anterior', 'Pectoral'],
    glbClipAliases: ['BenchDips', 'TricepsBenchDip'],
  },

  // ── VERTICAL PUSH ──
  {
    referenceId: 'Standing_Military_Press',
    sourceId: 'free-exercise-db',
    license: 'The Unlicense (Public Domain)',
    canonicalEnName: 'Standing Military Press',
    albaArchetypes: ['overhead_press', 'overhead_press_seated', 'log_press'],
    matchKeywords: ['press militar', 'press de hombros', 'overhead press', 'press vertical'],
    force: 'push',
    mechanic: 'compound',
    expectedEquipments: ['floor_mat', 'seated_machine', 'flat_bench_0', 'barbell', 'dumbbells', 'kettlebell'],
    expectedPostures: ['upright', 'seated'],
    expectedBenchAngleRange: null,
    primaryMusclesEs: ['Deltoides anterior y medio'],
    secondaryMusclesEs: ['Tríceps', 'Trapecio superior'],
    glbClipAliases: ['OverheadPress', 'MilitaryPress', 'ShoulderPress'],
  },
  {
    referenceId: 'Landmine_Linear_Jammer',
    sourceId: 'free-exercise-db',
    license: 'The Unlicense (Public Domain)',
    canonicalEnName: 'Landmine Press',
    albaArchetypes: ['landmine_press'],
    matchKeywords: ['press landmine', 'landmine press'],
    force: 'push',
    mechanic: 'compound',
    expectedEquipments: ['floor_mat', 'landmine_bar', 'barbell'],
    expectedPostures: ['upright'],
    expectedBenchAngleRange: null,
    primaryMusclesEs: ['Deltoides anterior', 'Pectoral superior'],
    secondaryMusclesEs: ['Tríceps', 'Core'],
    glbClipAliases: ['LandminePress'],
  },
  {
    referenceId: 'Side_Lateral_Raise',
    sourceId: 'free-exercise-db',
    license: 'The Unlicense (Public Domain)',
    canonicalEnName: 'Side Lateral Raise',
    albaArchetypes: ['lateral_raise'],
    matchKeywords: ['elevaciones laterales', 'lateral raise'],
    force: 'push',
    mechanic: 'isolation',
    expectedEquipments: ['floor_mat', 'cable_low', 'dumbbells', 'cable_handle'],
    expectedPostures: ['upright', 'seated'],
    expectedBenchAngleRange: null,
    primaryMusclesEs: ['Deltoides lateral'],
    secondaryMusclesEs: ['Trapecio superior'],
    glbClipAliases: ['LateralRaise', 'SideLateralRaise'],
  },
  {
    referenceId: 'Pike_Push_Up',
    sourceId: 'opengym3d',
    license: 'MIT License (structural convention)',
    canonicalEnName: 'Pike Push-Up',
    albaArchetypes: ['pike_pushup', 'hspu_wall'],
    matchKeywords: ['pike push', 'flexiones en pica', 'flexiones en pino', 'hspu'],
    force: 'push',
    mechanic: 'compound',
    expectedEquipments: ['floor_mat', 'box_platform', 'parallettes', 'wall'],
    expectedPostures: ['prone_floor', 'inverted'],
    expectedBenchAngleRange: null,
    primaryMusclesEs: ['Deltoides anterior y medio'],
    secondaryMusclesEs: ['Tríceps', 'Trapecio'],
    glbClipAliases: ['PikePushUp'],
  },

  // ── HORIZONTAL PULL (Strict differentiation: Barbell Row != Seated Cable Row != DB Row != Inverted Row != Face Pull) ──
  {
    referenceId: 'Bent_Over_Barbell_Row',
    sourceId: 'free-exercise-db',
    license: 'The Unlicense (Public Domain)',
    canonicalEnName: 'Bent Over Barbell Row',
    albaArchetypes: ['barbell_row'],
    matchKeywords: ['remo con barra', 'barbell row', 'remo pendlay'],
    force: 'pull',
    mechanic: 'compound',
    expectedEquipments: ['floor_mat', 'barbell'],
    expectedPostures: ['hinged'],
    expectedBenchAngleRange: null,
    primaryMusclesEs: ['Dorsal ancho', 'Romboides'],
    secondaryMusclesEs: ['Bíceps', 'Erectores espinales'],
    glbClipAliases: ['BarbellRow', 'BentOverBarbellRow'],
  },
  {
    referenceId: 'Seated_Cable_Rows',
    sourceId: 'free-exercise-db',
    license: 'The Unlicense (Public Domain)',
    canonicalEnName: 'Seated Cable Rows',
    albaArchetypes: ['seated_cable_row'],
    matchKeywords: ['remo sentado en polea', 'remo en polea sentado', 'seated cable row', 'remo en polea baja'],
    force: 'pull',
    mechanic: 'compound',
    expectedEquipments: ['cable_low', 'cable_handle', 'cable_bar'],
    expectedPostures: ['seated'],
    expectedBenchAngleRange: null,
    primaryMusclesEs: ['Espalda media', 'Dorsal ancho'],
    secondaryMusclesEs: ['Bíceps', 'Deltoides posterior'],
    glbClipAliases: ['SeatedCableRow', 'CableRow'],
  },
  {
    referenceId: 'One-Arm_Dumbbell_Row',
    sourceId: 'free-exercise-db',
    license: 'The Unlicense (Public Domain)',
    canonicalEnName: 'One-Arm Dumbbell Row',
    albaArchetypes: ['one_arm_db_row'],
    matchKeywords: ['remo unilateral con mancuerna', 'remo con mancuerna', 'one arm dumbbell row', 'dumbbell row'],
    force: 'pull',
    mechanic: 'compound',
    expectedEquipments: ['flat_bench_0', 'floor_mat', 'dumbbells'],
    expectedPostures: ['hinged', 'quadruped'],
    expectedBenchAngleRange: [0, 0],
    primaryMusclesEs: ['Dorsal ancho'],
    secondaryMusclesEs: ['Romboides', 'Bíceps'],
    glbClipAliases: ['OneArmDumbbellRow', 'DumbbellRow'],
  },
  {
    referenceId: 'Inverted_Row',
    sourceId: 'free-exercise-db',
    license: 'The Unlicense (Public Domain)',
    canonicalEnName: 'Inverted Row',
    albaArchetypes: ['inverted_row', 'inverted_row_rings'],
    matchKeywords: ['remo australiano', 'remo invertido', 'inverted row', 'australian row'],
    force: 'pull',
    mechanic: 'compound',
    expectedEquipments: ['low_bar', 'rings'],
    expectedPostures: ['hanging', 'supine_floor', 'supine_bench'],
    expectedBenchAngleRange: null,
    primaryMusclesEs: ['Espalda media', 'Dorsal ancho'],
    secondaryMusclesEs: ['Bíceps', 'Core'],
    glbClipAliases: ['InvertedRow', 'AustralianRow', 'RingRow'],
  },
  {
    referenceId: 'Face_Pull',
    sourceId: 'free-exercise-db',
    license: 'The Unlicense (Public Domain)',
    canonicalEnName: 'Face Pull',
    albaArchetypes: ['face_pull'],
    matchKeywords: ['face pull', 'tiron a la cara'],
    force: 'pull',
    mechanic: 'compound',
    expectedEquipments: ['cable_high', 'cable_mid', 'cable_rope'],
    expectedPostures: ['upright'],
    expectedBenchAngleRange: null,
    primaryMusclesEs: ['Deltoides posterior', 'Trapecio medio'],
    secondaryMusclesEs: ['Manguito rotador'],
    glbClipAliases: ['FacePull'],
  },

  // ── VERTICAL PULL ──
  {
    referenceId: 'Pullups',
    sourceId: 'free-exercise-db',
    license: 'The Unlicense (Public Domain)',
    canonicalEnName: 'Pullups / Chin-Ups',
    albaArchetypes: ['pullup_bar'],
    matchKeywords: ['dominada prona', 'dominada supina', 'dominada con agarre', 'pull-up', 'pullup', 'chin-up'],
    force: 'pull',
    mechanic: 'compound',
    expectedEquipments: ['high_bar', 'rings'],
    expectedPostures: ['hanging'],
    expectedBenchAngleRange: null,
    primaryMusclesEs: ['Dorsal ancho'],
    secondaryMusclesEs: ['Bíceps', 'Trapecio inferior'],
    glbClipAliases: ['PullUp', 'ChinUp'],
  },
  {
    referenceId: 'Active_Hang_Scapular_Pull',
    sourceId: 'opengym3d',
    license: 'MIT License (structural convention)',
    canonicalEnName: 'Active / Passive Hang & Scapular Pulls',
    albaArchetypes: ['active_hang'],
    matchKeywords: ['cuelgue activo', 'active hang', 'colgado pasivo', 'dominadas escapulares'],
    force: 'static',
    mechanic: 'isometric',
    expectedEquipments: ['high_bar', 'rings'],
    expectedPostures: ['hanging'],
    expectedBenchAngleRange: null,
    primaryMusclesEs: ['Depresores escapulares', 'Antebrazos'],
    secondaryMusclesEs: ['Dorsal ancho'],
    glbClipAliases: ['ActiveHang', 'DeadHang'],
  },
  {
    referenceId: 'Wide-Grip_Lat_Pulldown',
    sourceId: 'free-exercise-db',
    license: 'The Unlicense (Public Domain)',
    canonicalEnName: 'Wide-Grip Lat Pulldown',
    albaArchetypes: ['lat_pulldown', 'straight_arm_pulldown'],
    matchKeywords: ['jalon al pecho', 'lat pulldown', 'pullover con brazos rectos', 'pulldown'],
    force: 'pull',
    mechanic: 'compound',
    expectedEquipments: ['cable_high', 'cable_bar', 'cable_rope'],
    expectedPostures: ['seated', 'upright', 'hinged'],
    expectedBenchAngleRange: null,
    primaryMusclesEs: ['Dorsal ancho'],
    secondaryMusclesEs: ['Bíceps', 'Romboides'],
    glbClipAliases: ['LatPulldown', 'StraightArmPulldown'],
  },
  {
    referenceId: 'Muscle_Up',
    sourceId: 'free-exercise-db',
    license: 'The Unlicense (Public Domain)',
    canonicalEnName: 'Muscle Up',
    albaArchetypes: ['muscle_up'],
    matchKeywords: ['muscle up', 'muscle-up'],
    force: 'pull',
    mechanic: 'compound',
    expectedEquipments: ['high_bar', 'rings'],
    expectedPostures: ['hanging', 'support_suspended'],
    expectedBenchAngleRange: null,
    primaryMusclesEs: ['Dorsal ancho', 'Pectoral', 'Tríceps'],
    secondaryMusclesEs: ['Core', 'Antebrazos'],
    glbClipAliases: ['MuscleUp'],
  },

  // ── KNEE DOMINANT (Squats, Leg Press 45°, Hack Squat, Lunges, Leg Extension, Calves) ──
  {
    referenceId: 'Barbell_Full_Squat',
    sourceId: 'free-exercise-db',
    license: 'The Unlicense (Public Domain)',
    canonicalEnName: 'Barbell Full Squat',
    albaArchetypes: ['squat'],
    matchKeywords: ['sentadilla trasera', 'sentadilla libre', 'back squat', 'sentadilla con peso corporal'],
    force: 'push',
    mechanic: 'compound',
    expectedEquipments: ['floor_mat', 'barbell', 'none'],
    expectedPostures: ['upright'],
    expectedBenchAngleRange: null,
    primaryMusclesEs: ['Cuádriceps', 'Glúteo mayor'],
    secondaryMusclesEs: ['Aductores', 'Core'],
    glbClipAliases: ['Squat', 'BarbellSquat', 'BodyweightSquat'],
  },
  {
    referenceId: 'Front_Barbell_Squat',
    sourceId: 'free-exercise-db',
    license: 'The Unlicense (Public Domain)',
    canonicalEnName: 'Front Barbell Squat',
    albaArchetypes: ['front_squat'],
    matchKeywords: ['sentadilla frontal', 'front squat'],
    force: 'push',
    mechanic: 'compound',
    expectedEquipments: ['floor_mat', 'barbell', 'kettlebell'],
    expectedPostures: ['upright'],
    expectedBenchAngleRange: null,
    primaryMusclesEs: ['Cuádriceps'],
    secondaryMusclesEs: ['Glúteos', 'Core torácico'],
    glbClipAliases: ['FrontSquat'],
  },
  {
    referenceId: 'Goblet_Squat',
    sourceId: 'free-exercise-db',
    license: 'The Unlicense (Public Domain)',
    canonicalEnName: 'Goblet Squat',
    albaArchetypes: ['goblet_squat'],
    matchKeywords: ['sentadilla goblet', 'goblet squat'],
    force: 'push',
    mechanic: 'compound',
    expectedEquipments: ['floor_mat', 'dumbbells', 'kettlebell'],
    expectedPostures: ['upright'],
    expectedBenchAngleRange: null,
    primaryMusclesEs: ['Cuádriceps', 'Glúteos'],
    secondaryMusclesEs: ['Core'],
    glbClipAliases: ['GobletSquat'],
  },
  {
    referenceId: 'Overhead_Squat',
    sourceId: 'free-exercise-db',
    license: 'The Unlicense (Public Domain)',
    canonicalEnName: 'Overhead Squat',
    albaArchetypes: ['overhead_squat'],
    matchKeywords: ['sentadilla overhead', 'overhead squat', 'sentadilla de arranque'],
    force: 'push',
    mechanic: 'compound',
    expectedEquipments: ['floor_mat', 'barbell'],
    expectedPostures: ['upright'],
    expectedBenchAngleRange: null,
    primaryMusclesEs: ['Cuádriceps', 'Glúteos'],
    secondaryMusclesEs: ['Hombros', 'Core'],
    glbClipAliases: ['OverheadSquat'],
  },
  {
    referenceId: 'Single_Leg_Squat',
    sourceId: 'free-exercise-db',
    license: 'The Unlicense (Public Domain)',
    canonicalEnName: 'Pistol Squat',
    albaArchetypes: ['pistol_squat'],
    matchKeywords: ['sentadilla pistol', 'pistol squat'],
    force: 'push',
    mechanic: 'compound',
    expectedEquipments: ['floor_mat', 'none'],
    expectedPostures: ['upright'],
    expectedBenchAngleRange: null,
    primaryMusclesEs: ['Cuádriceps', 'Glúteo mayor y medio'],
    secondaryMusclesEs: ['Core', 'Tobillo'],
    glbClipAliases: ['PistolSquat', 'SingleLegSquat'],
  },
  {
    referenceId: 'Leg_Press',
    sourceId: 'free-exercise-db',
    license: 'The Unlicense (Public Domain)',
    canonicalEnName: 'Leg Press (45°)',
    albaArchetypes: ['leg_press_45'],
    matchKeywords: ['prensa de piernas', 'leg press'],
    force: 'push',
    mechanic: 'compound',
    expectedEquipments: ['leg_press_45'],
    expectedPostures: ['reclined_bench', 'seated'],
    expectedBenchAngleRange: [35, 50],
    primaryMusclesEs: ['Cuádriceps'],
    secondaryMusclesEs: ['Glúteos', 'Isquiotibiales'],
    glbClipAliases: ['LegPress', 'LegPress45'],
  },
  {
    referenceId: 'Hack_Squat',
    sourceId: 'free-exercise-db',
    license: 'The Unlicense (Public Domain)',
    canonicalEnName: 'Hack Squat',
    albaArchetypes: ['hack_squat'],
    matchKeywords: ['hack squat', 'sentadilla hack'],
    force: 'push',
    mechanic: 'compound',
    expectedEquipments: ['hack_squat_sled'],
    expectedPostures: ['reclined_bench', 'upright'],
    expectedBenchAngleRange: [35, 55],
    primaryMusclesEs: ['Cuádriceps'],
    secondaryMusclesEs: ['Glúteos'],
    glbClipAliases: ['HackSquat'],
  },
  {
    referenceId: 'Single_Leg_Split_Squat',
    sourceId: 'free-exercise-db',
    license: 'The Unlicense (Public Domain)',
    canonicalEnName: 'Bulgarian Split Squat / Lunge',
    albaArchetypes: ['bulgarian_split_squat', 'lunge', 'step_up', 'overhead_lunge'],
    matchKeywords: ['sentadilla bulgara', 'zancada', 'lunge', 'split squat', 'step-up', 'subida al cajon'],
    force: 'push',
    mechanic: 'compound',
    expectedEquipments: ['floor_mat', 'flat_bench_0', 'box_platform', 'dumbbells', 'barbell', 'none'],
    expectedPostures: ['upright'],
    expectedBenchAngleRange: null,
    primaryMusclesEs: ['Cuádriceps', 'Glúteo mayor'],
    secondaryMusclesEs: ['Glúteo medio', 'Isquiotibiales'],
    glbClipAliases: ['Lunge', 'BulgarianSplitSquat'],
  },
  {
    referenceId: 'Leg_Extensions',
    sourceId: 'free-exercise-db',
    license: 'The Unlicense (Public Domain)',
    canonicalEnName: 'Leg Extensions',
    albaArchetypes: ['leg_extension'],
    matchKeywords: ['extension de cuadriceps', 'leg extension'],
    force: 'push',
    mechanic: 'isolation',
    expectedEquipments: ['seated_machine'],
    expectedPostures: ['seated'],
    expectedBenchAngleRange: null,
    primaryMusclesEs: ['Cuádriceps'],
    secondaryMusclesEs: [],
    glbClipAliases: ['LegExtension'],
  },

  // ── HIP DOMINANT (Deadlifts, RDL, Sumo, Hex-Bar, Hip Thrust, Leg Curls, Swing) ──
  {
    referenceId: 'Barbell_Deadlift',
    sourceId: 'free-exercise-db',
    license: 'The Unlicense (Public Domain)',
    canonicalEnName: 'Barbell Deadlift',
    albaArchetypes: ['deadlift_hinge'],
    matchKeywords: ['peso muerto convencional', 'barbell deadlift', 'deadlift'],
    force: 'pull',
    mechanic: 'compound',
    expectedEquipments: ['floor_mat', 'barbell'],
    expectedPostures: ['hinged'],
    expectedBenchAngleRange: null,
    primaryMusclesEs: ['Isquiotibiales', 'Glúteos', 'Erectores espinales'],
    secondaryMusclesEs: ['Cuádriceps', 'Trapecio'],
    glbClipAliases: ['Deadlift', 'BarbellDeadlift'],
  },
  {
    referenceId: 'Romanian_Deadlift',
    sourceId: 'free-exercise-db',
    license: 'The Unlicense (Public Domain)',
    canonicalEnName: 'Romanian Deadlift',
    albaArchetypes: ['rdl_hinge'],
    matchKeywords: ['peso muerto rumano', 'romanian deadlift', 'rdl'],
    force: 'pull',
    mechanic: 'compound',
    expectedEquipments: ['floor_mat', 'barbell', 'dumbbells', 'kettlebell'],
    expectedPostures: ['hinged'],
    expectedBenchAngleRange: null,
    primaryMusclesEs: ['Isquiotibiales', 'Glúteos'],
    secondaryMusclesEs: ['Erectores espinales'],
    glbClipAliases: ['RomanianDeadlift', 'RDL'],
  },
  {
    referenceId: 'Sumo_Deadlift',
    sourceId: 'free-exercise-db',
    license: 'The Unlicense (Public Domain)',
    canonicalEnName: 'Sumo Deadlift',
    albaArchetypes: ['sumo_deadlift'],
    matchKeywords: ['peso muerto sumo', 'sumo deadlift'],
    force: 'pull',
    mechanic: 'compound',
    expectedEquipments: ['floor_mat', 'barbell'],
    expectedPostures: ['hinged'],
    expectedBenchAngleRange: null,
    primaryMusclesEs: ['Aductores', 'Glúteos', 'Cuádriceps'],
    secondaryMusclesEs: ['Isquiotibiales', 'Espalda baja'],
    glbClipAliases: ['SumoDeadlift'],
  },
  {
    referenceId: 'Trap_Bar_Deadlift',
    sourceId: 'free-exercise-db',
    license: 'The Unlicense (Public Domain)',
    canonicalEnName: 'Trap Bar Deadlift',
    albaArchetypes: ['hex_bar_deadlift'],
    matchKeywords: ['barra hexagonal', 'trap bar', 'hex bar'],
    force: 'pull',
    mechanic: 'compound',
    expectedEquipments: ['floor_mat', 'hex_bar'],
    expectedPostures: ['hinged', 'upright'],
    expectedBenchAngleRange: null,
    primaryMusclesEs: ['Cuádriceps', 'Glúteos', 'Isquiotibiales'],
    secondaryMusclesEs: ['Trapecio', 'Core'],
    glbClipAliases: ['TrapBarDeadlift', 'HexBarDeadlift'],
  },
  {
    referenceId: 'Barbell_Hip_Thrust',
    sourceId: 'free-exercise-db',
    license: 'The Unlicense (Public Domain)',
    canonicalEnName: 'Barbell Hip Thrust / Glute Bridge',
    albaArchetypes: ['hip_thrust', 'glute_bridge'],
    matchKeywords: ['hip thrust', 'puente de gluteo', 'glute bridge'],
    force: 'push',
    mechanic: 'compound',
    expectedEquipments: ['flat_bench_0', 'floor_mat', 'barbell', 'none'],
    expectedPostures: ['bridge_supine', 'supine_floor', 'supine_bench'],
    expectedBenchAngleRange: null,
    primaryMusclesEs: ['Glúteo mayor'],
    secondaryMusclesEs: ['Isquiotibiales', 'Core'],
    glbClipAliases: ['HipThrust', 'GluteBridge'],
  },
  {
    referenceId: 'Seated_Leg_Curl',
    sourceId: 'free-exercise-db',
    license: 'The Unlicense (Public Domain)',
    canonicalEnName: 'Seated Leg Curl',
    albaArchetypes: ['seated_leg_curl'],
    matchKeywords: ['curl femoral sentado', 'seated leg curl'],
    force: 'pull',
    mechanic: 'isolation',
    expectedEquipments: ['seated_machine'],
    expectedPostures: ['seated'],
    expectedBenchAngleRange: null,
    primaryMusclesEs: ['Isquiotibiales'],
    secondaryMusclesEs: ['Gemelos'],
    glbClipAliases: ['SeatedLegCurl'],
  },
  {
    referenceId: 'Lying_Leg_Curls',
    sourceId: 'free-exercise-db',
    license: 'The Unlicense (Public Domain)',
    canonicalEnName: 'Lying Leg Curls',
    albaArchetypes: ['leg_curl'],
    matchKeywords: ['curl femoral tumbado', 'lying leg curl', 'curl femoral prono'],
    force: 'pull',
    mechanic: 'isolation',
    expectedEquipments: ['prone_machine', 'floor_mat'],
    expectedPostures: ['prone_floor'],
    expectedBenchAngleRange: null,
    primaryMusclesEs: ['Isquiotibiales'],
    secondaryMusclesEs: ['Gemelos'],
    glbClipAliases: ['LyingLegCurl', 'ProneLegCurl'],
  },
  {
    referenceId: 'Nordic_Hamstring_Curl',
    sourceId: 'opengym3d',
    license: 'MIT License (structural convention)',
    canonicalEnName: 'Nordic Hamstring Curl',
    albaArchetypes: ['nordic_curl'],
    matchKeywords: ['curl nordico', 'nordic curl'],
    force: 'pull',
    mechanic: 'isolation',
    expectedEquipments: ['floor_mat'],
    expectedPostures: ['quadruped', 'prone_floor', 'upright'],
    expectedBenchAngleRange: null,
    primaryMusclesEs: ['Isquiotibiales'],
    secondaryMusclesEs: ['Glúteos', 'Core'],
    glbClipAliases: ['NordicCurl'],
  },
  {
    referenceId: 'One-Arm_Kettlebell_Swings',
    sourceId: 'free-exercise-db',
    license: 'The Unlicense (Public Domain)',
    canonicalEnName: 'Kettlebell Swing',
    albaArchetypes: ['kettlebell_swing'],
    matchKeywords: ['kettlebell swing', 'swing con pesa rusa'],
    force: 'pull',
    mechanic: 'compound',
    expectedEquipments: ['floor_mat', 'kettlebell'],
    expectedPostures: ['hinged'],
    expectedBenchAngleRange: null,
    primaryMusclesEs: ['Glúteos', 'Isquiotibiales'],
    secondaryMusclesEs: ['Core', 'Hombros'],
    glbClipAliases: ['KettlebellSwing'],
  },

  // ── ARMS ISOLATION (Bicep Curl, Hammer, Preacher, French Press, Overhead Triceps, Pushdown) ──
  {
    referenceId: 'Dumbbell_Bicep_Curl',
    sourceId: 'free-exercise-db',
    license: 'The Unlicense (Public Domain)',
    canonicalEnName: 'Dumbbell / Barbell Bicep Curl',
    albaArchetypes: ['bicep_curl'],
    matchKeywords: ['curl de biceps', 'curl inclinado', 'bicep curl', 'curl con barra'],
    force: 'pull',
    mechanic: 'isolation',
    expectedEquipments: ['floor_mat', 'incline_bench_30', 'incline_bench_45', 'dumbbells', 'barbell', 'ez_bar', 'cable_low'],
    expectedPostures: ['upright', 'reclined_bench', 'seated'],
    expectedBenchAngleRange: null,
    primaryMusclesEs: ['Bíceps braquial'],
    secondaryMusclesEs: ['Braquial', 'Antebrazos'],
    glbClipAliases: ['BicepCurl', 'InclineCurl'],
  },
  {
    referenceId: 'Hammer_Curls',
    sourceId: 'free-exercise-db',
    license: 'The Unlicense (Public Domain)',
    canonicalEnName: 'Hammer Curls',
    albaArchetypes: ['hammer_curl'],
    matchKeywords: ['curl martillo', 'hammer curl'],
    force: 'pull',
    mechanic: 'isolation',
    expectedEquipments: ['floor_mat', 'dumbbells', 'cable_rope'],
    expectedPostures: ['upright', 'seated'],
    expectedBenchAngleRange: null,
    primaryMusclesEs: ['Braquiorradial', 'Braquial'],
    secondaryMusclesEs: ['Bíceps'],
    glbClipAliases: ['HammerCurl'],
  },
  {
    referenceId: 'Preacher_Curl',
    sourceId: 'free-exercise-db',
    license: 'The Unlicense (Public Domain)',
    canonicalEnName: 'Preacher Curl',
    albaArchetypes: ['preacher_curl'],
    matchKeywords: ['curl predicador', 'banco predicador', 'preacher curl', 'scott'],
    force: 'pull',
    mechanic: 'isolation',
    expectedEquipments: ['preacher_bench', 'ez_bar', 'barbell', 'dumbbells'],
    expectedPostures: ['seated'],
    expectedBenchAngleRange: [35, 50],
    primaryMusclesEs: ['Bíceps braquial'],
    secondaryMusclesEs: ['Braquial'],
    glbClipAliases: ['PreacherCurl'],
  },
  {
    referenceId: 'EZ-Bar_Skullcrusher',
    sourceId: 'free-exercise-db',
    license: 'The Unlicense (Public Domain)',
    canonicalEnName: 'EZ-Bar Skullcrusher / French Press',
    albaArchetypes: ['french_press'],
    matchKeywords: ['press frances', 'rompecraneos', 'skullcrusher', 'skull crusher'],
    force: 'push',
    mechanic: 'isolation',
    expectedEquipments: ['flat_bench_0', 'ez_bar', 'barbell', 'dumbbells'],
    expectedPostures: ['supine_bench'],
    expectedBenchAngleRange: [0, 0],
    primaryMusclesEs: ['Tríceps (cabeza larga)'],
    secondaryMusclesEs: ['Ancóneo'],
    glbClipAliases: ['FrenchPress', 'SkullCrusher'],
  },
  {
    referenceId: 'Standing_Dumbbell_Triceps_Extension',
    sourceId: 'free-exercise-db',
    license: 'The Unlicense (Public Domain)',
    canonicalEnName: 'Overhead Triceps Extension',
    albaArchetypes: ['triceps_overhead'],
    matchKeywords: ['extension de triceps sobre cabeza', 'triceps sobre la cabeza', 'overhead triceps', 'copa triceps'],
    force: 'push',
    mechanic: 'isolation',
    expectedEquipments: ['floor_mat', 'cable_high', 'cable_low', 'dumbbells', 'cable_rope'],
    expectedPostures: ['upright', 'seated'],
    expectedBenchAngleRange: null,
    primaryMusclesEs: ['Tríceps (cabeza larga)'],
    secondaryMusclesEs: [],
    glbClipAliases: ['OverheadTricepsExtension'],
  },
  {
    referenceId: 'Triceps_Pushdown',
    sourceId: 'free-exercise-db',
    license: 'The Unlicense (Public Domain)',
    canonicalEnName: 'Triceps Pushdown',
    albaArchetypes: ['triceps_extension'],
    matchKeywords: ['triceps en polea', 'extension de triceps', 'pushdown'],
    force: 'push',
    mechanic: 'isolation',
    expectedEquipments: ['cable_high', 'cable_rope', 'cable_bar'],
    expectedPostures: ['upright'],
    expectedBenchAngleRange: null,
    primaryMusclesEs: ['Tríceps'],
    secondaryMusclesEs: [],
    glbClipAliases: ['TricepsPushdown'],
  },

  // ── CORE, CALISTHENICS & GYMNASTICS SKILLS ──
  {
    referenceId: 'Plank',
    sourceId: 'free-exercise-db',
    license: 'The Unlicense (Public Domain)',
    canonicalEnName: 'Front Plank',
    albaArchetypes: ['plank_core'],
    matchKeywords: ['plancha frontal', 'plank'],
    force: 'static',
    mechanic: 'isometric',
    expectedEquipments: ['floor_mat'],
    expectedPostures: ['prone_floor'],
    expectedBenchAngleRange: null,
    primaryMusclesEs: ['Core / Transverso abdominal'],
    secondaryMusclesEs: ['Glúteos', 'Hombros'],
    glbClipAliases: ['Plank', 'FrontPlank'],
  },
  {
    referenceId: 'Side_Bridge',
    sourceId: 'free-exercise-db',
    license: 'The Unlicense (Public Domain)',
    canonicalEnName: 'Side Plank',
    albaArchetypes: ['side_plank'],
    matchKeywords: ['plancha lateral', 'side plank', 'copenhagen plank'],
    force: 'static',
    mechanic: 'isometric',
    expectedEquipments: ['floor_mat', 'flat_bench_0'],
    expectedPostures: ['side_lying'],
    expectedBenchAngleRange: null,
    primaryMusclesEs: ['Oblicuos', 'Cuadrado lumbar'],
    secondaryMusclesEs: ['Glúteo medio'],
    glbClipAliases: ['SidePlank'],
  },
  {
    referenceId: 'Hollow_Body_Hold',
    sourceId: 'opengym3d',
    license: 'MIT License (structural convention)',
    canonicalEnName: 'Hollow Body Hold / Rocks',
    albaArchetypes: ['hollow_hold', 'tuck_hollow_hold', 'one_leg_hollow_hold', 'hollow_hold_arms_side', 'hollow_rocks'],
    matchKeywords: ['hollow body', 'hollow hold', 'hollow rocks', 'posicion hueca'],
    force: 'static',
    mechanic: 'isometric',
    expectedEquipments: ['floor_mat'],
    expectedPostures: ['supine_floor'],
    expectedBenchAngleRange: null,
    primaryMusclesEs: ['Recto abdominal', 'Flexores de cadera'],
    secondaryMusclesEs: ['Transverso'],
    glbClipAliases: ['HollowHold', 'HollowBodyHold'],
  },
  {
    referenceId: 'Dragon_Flag',
    sourceId: 'opengym3d',
    license: 'MIT License (structural convention)',
    canonicalEnName: 'Dragon Flag',
    albaArchetypes: ['dragon_flag'],
    matchKeywords: ['dragon flag'],
    force: 'pull',
    mechanic: 'compound',
    expectedEquipments: ['flat_bench_0', 'floor_mat'],
    expectedPostures: ['supine_bench', 'supine_floor'],
    expectedBenchAngleRange: [0, 0],
    primaryMusclesEs: ['Recto abdominal', 'Dorsal ancho'],
    secondaryMusclesEs: ['Glúteos', 'Core profundo'],
    glbClipAliases: ['DragonFlag'],
  },
  {
    referenceId: 'L_Sit_Hold',
    sourceId: 'opengym3d',
    license: 'MIT License (structural convention)',
    canonicalEnName: 'L-Sit / V-Sit / Manna Progression',
    albaArchetypes: ['l_sit', 'l_sit_floor', 'tuck_l_sit', 'one_leg_l_sit', 'v_sit', 'manna', 'seated_compression'],
    matchKeywords: ['l-sit', 'l sit', 'v-sit', 'v sit', 'manna', 'compresion'],
    force: 'static',
    mechanic: 'isometric',
    expectedEquipments: ['parallettes', 'floor_mat', 'rings'],
    expectedPostures: ['support_suspended', 'seated'],
    expectedBenchAngleRange: null,
    primaryMusclesEs: ['Core', 'Flexores de cadera', 'Depresores escapulares'],
    secondaryMusclesEs: ['Tríceps', 'Cuádriceps'],
    glbClipAliases: ['L_Sit', 'LSit', 'VSit'],
  },
  {
    referenceId: 'Planche_Progression',
    sourceId: 'opengym3d',
    license: 'MIT License (structural convention)',
    canonicalEnName: 'Planche Progression (Lean / Tuck / Straddle / Full)',
    albaArchetypes: [
      'planche_lean',
      'planche_scap_shrugs',
      'pseudo_planche_pushup',
      'tuck_planche',
      'tuck_planche_pushup',
      'planche_negatives',
      'planche',
    ],
    matchKeywords: ['planche', 'plancha straddle', 'tuck planche', 'planche lean', 'pseudo planche'],
    force: 'static',
    mechanic: 'isometric',
    expectedEquipments: ['parallettes', 'floor_mat', 'rings'],
    expectedPostures: ['prone_floor', 'support_suspended'],
    expectedBenchAngleRange: null,
    primaryMusclesEs: ['Deltoides anterior', 'Serrato anterior', 'Pectoral'],
    secondaryMusclesEs: ['Core', 'Bíceps distal'],
    glbClipAliases: ['Planche', 'TuckPlanche', 'PlancheLean', 'PseudoPlanchePushUp'],
  },
  {
    referenceId: 'Front_Lever_Progression',
    sourceId: 'opengym3d',
    license: 'MIT License (structural convention)',
    canonicalEnName: 'Front Lever Progression',
    albaArchetypes: [
      'front_lever',
      'tuck_front_lever',
      'front_lever_negatives',
      'front_lever_raises',
      'front_lever_rows',
    ],
    matchKeywords: ['front lever'],
    force: 'static',
    mechanic: 'isometric',
    expectedEquipments: ['high_bar', 'rings'],
    expectedPostures: ['hanging'],
    expectedBenchAngleRange: null,
    primaryMusclesEs: ['Dorsal ancho', 'Core'],
    secondaryMusclesEs: ['Deltoides posterior', 'Tríceps cabeza larga'],
    glbClipAliases: ['FrontLever', 'TuckFrontLever', 'FrontLeverRaises', 'FrontLeverRows'],
  },
  {
    referenceId: 'Back_Lever_Progression',
    sourceId: 'opengym3d',
    license: 'MIT License (structural convention)',
    canonicalEnName: 'Back Lever / Skin the Cat',
    albaArchetypes: ['back_lever', 'skin_the_cat'],
    matchKeywords: ['back lever', 'skin the cat', 'german hang'],
    force: 'static',
    mechanic: 'isometric',
    expectedEquipments: ['high_bar', 'rings'],
    expectedPostures: ['hanging'],
    expectedBenchAngleRange: null,
    primaryMusclesEs: ['Pectoral', 'Deltoides anterior', 'Core'],
    secondaryMusclesEs: ['Bíceps distal', 'Dorsal'],
    glbClipAliases: ['BackLever', 'SkinTheCat'],
  },
  {
    referenceId: 'Handstand_Hold',
    sourceId: 'opengym3d',
    license: 'MIT License (structural convention)',
    canonicalEnName: 'Handstand (Wall / Freestanding)',
    albaArchetypes: ['handstand'],
    matchKeywords: ['handstand', 'pino'],
    force: 'static',
    mechanic: 'isometric',
    expectedEquipments: ['wall', 'floor_mat', 'parallettes'],
    expectedPostures: ['inverted'],
    expectedBenchAngleRange: null,
    primaryMusclesEs: ['Deltoides', 'Trapecio superior', 'Core'],
    secondaryMusclesEs: ['Tríceps', 'Antebrazos'],
    glbClipAliases: ['Handstand'],
  },
  {
    referenceId: 'Hanging_Leg_Raise',
    sourceId: 'free-exercise-db',
    license: 'The Unlicense (Public Domain)',
    canonicalEnName: 'Hanging Leg Raise / Toes to Bar',
    albaArchetypes: ['hanging_leg_raise'],
    matchKeywords: ['toes-to-bar', 'toes to bar', 'elevacion de piernas colgado', 'hanging leg raise'],
    force: 'pull',
    mechanic: 'compound',
    expectedEquipments: ['high_bar', 'rings'],
    expectedPostures: ['hanging'],
    expectedBenchAngleRange: null,
    primaryMusclesEs: ['Recto abdominal', 'Flexores de cadera'],
    secondaryMusclesEs: ['Dorsal', 'Antebrazos'],
    glbClipAliases: ['HangingLegRaise', 'ToesToBar'],
  },
  {
    referenceId: 'Ab_Roller',
    sourceId: 'free-exercise-db',
    license: 'The Unlicense (Public Domain)',
    canonicalEnName: 'Ab Wheel Rollout',
    albaArchetypes: ['ab_wheel'],
    matchKeywords: ['rueda abdominal', 'ab wheel', 'ab roller'],
    force: 'static',
    mechanic: 'compound',
    expectedEquipments: ['floor_mat', 'ab_wheel'],
    expectedPostures: ['quadruped', 'prone_floor'],
    expectedBenchAngleRange: null,
    primaryMusclesEs: ['Recto abdominal', 'Transverso'],
    secondaryMusclesEs: ['Dorsal', 'Hombros'],
    glbClipAliases: ['AbWheelRollout'],
  },
  {
    referenceId: 'Pallof_Press',
    sourceId: 'free-exercise-db',
    license: 'The Unlicense (Public Domain)',
    canonicalEnName: 'Pallof Press',
    albaArchetypes: ['pallof_press'],
    matchKeywords: ['pallof press', 'pallof'],
    force: 'static',
    mechanic: 'isometric',
    expectedEquipments: ['cable_mid', 'cable_handle'],
    expectedPostures: ['upright'],
    expectedBenchAngleRange: null,
    primaryMusclesEs: ['Oblicuos', 'Core antirotación'],
    secondaryMusclesEs: ['Glúteos', 'Hombros'],
    glbClipAliases: ['PallofPress'],
  },
  {
    referenceId: 'Ring_Support_And_Cross',
    sourceId: 'opengym3d',
    license: 'MIT License (structural convention)',
    canonicalEnName: 'Gymnastic Rings Support / Iron Cross',
    albaArchetypes: ['ring_support', 'iron_cross'],
    matchKeywords: ['soporte en anillas', 'ring support', 'anillas rto', 'cruz de hierro', 'iron cross'],
    force: 'static',
    mechanic: 'isometric',
    expectedEquipments: ['rings'],
    expectedPostures: ['support_suspended'],
    expectedBenchAngleRange: null,
    primaryMusclesEs: ['Pectoral', 'Dorsal ancho', 'Estabilizadores escapulares'],
    secondaryMusclesEs: ['Tríceps', 'Tendón bicipital'],
    glbClipAliases: ['RingSupport', 'IronCross'],
  },
  {
    referenceId: 'Human_Flag',
    sourceId: 'opengym3d',
    license: 'MIT License (structural convention)',
    canonicalEnName: 'Human Flag',
    albaArchetypes: ['human_flag'],
    matchKeywords: ['bandera humana', 'human flag'],
    force: 'static',
    mechanic: 'isometric',
    expectedEquipments: ['vertical_pole'],
    expectedPostures: ['side_flag', 'side_lying', 'support_suspended'],
    expectedBenchAngleRange: null,
    primaryMusclesEs: ['Oblicuos', 'Dorsal ancho', 'Deltoides'],
    secondaryMusclesEs: ['Core', 'Tríceps'],
    glbClipAliases: ['HumanFlag'],
  },
  {
    referenceId: 'Zanetti_Straight_Arm_Press',
    sourceId: 'opengym3d',
    license: 'MIT License (structural convention)',
    canonicalEnName: 'Supine Straight-Arm Zanetti Lift',
    albaArchetypes: ['zanetti_lift'],
    matchKeywords: ['zanetti', 'elevaciones zanetti'],
    force: 'push',
    mechanic: 'isolation',
    expectedEquipments: ['flat_bench_0', 'dumbbells'],
    expectedPostures: ['supine_bench'],
    expectedBenchAngleRange: [0, 0],
    primaryMusclesEs: ['Deltoides anterior', 'Bíceps distal'],
    secondaryMusclesEs: ['Pectoral'],
    glbClipAliases: ['ZanettiLift'],
  },
  {
    referenceId: 'Standing_Calf_Raises',
    sourceId: 'free-exercise-db',
    license: 'The Unlicense (Public Domain)',
    canonicalEnName: 'Standing / Seated Calf Raises',
    albaArchetypes: ['calf_raise', 'seated_calf_raise'],
    matchKeywords: ['elevacion de talones', 'gemelos', 'calf raise', 'soleo'],
    force: 'push',
    mechanic: 'isolation',
    expectedEquipments: ['floor_mat', 'seated_machine', 'box_platform'],
    expectedPostures: ['upright', 'seated'],
    expectedBenchAngleRange: null,
    primaryMusclesEs: ['Gastrocnemio', 'Sóleo'],
    secondaryMusclesEs: [],
    glbClipAliases: ['CalfRaise', 'SeatedCalfRaise'],
  },
];

export type OpenReferenceAgreement =
  | 'aligned'
  | 'partial_variant'
  | 'conflict_detected'
  | 'alba_native_only'
  | 'pending_technical_validation';

export interface OpenReferenceValidationReport {
  matched: boolean;
  referenceId: string | null;
  canonicalEnName: string | null;
  sourceId: 'free-exercise-db' | 'opengym3d' | 'alba-kinematic-core' | null;
  sourceLabel: string;
  license: string;
  agreement: OpenReferenceAgreement;
  /** Alba's Kinematic Core always remains final authority for t in [0, 1] angles and trajectory */
  authoritativeEngine: 'alba-kinematic-core';
  checks: {
    forceAligned: boolean;
    equipmentAligned: boolean;
    benchAngleAligned: boolean;
    postureAligned: boolean;
  };
  conflicts: string[];
  glbClipAliases: string[];
}

function familyToForce(family: BiomechanicalFamily, isIsometric: boolean): ReferenceForceType {
  if (isIsometric) return 'static';
  switch (family) {
    case 'horizontal_push':
    case 'vertical_push':
    case 'knee_dominant':
      return 'push';
    case 'horizontal_pull':
    case 'vertical_pull':
    case 'hip_dominant':
      return 'pull';
    case 'core_calisthenics':
      return 'static';
    case 'conditioning_mobility':
      return 'dynamic_mobility';
    default:
      return 'pull';
  }
}

/**
 * Resolves the closest open-source reference record (free-exercise-db / OpenGym3D)
 * for a given Alba exercise specification without overriding Alba's biomechanical authority.
 */
export function resolveOpenSourceExerciseReference(
  spec: Pick<BiomechanicalExerciseSpec, 'archetype' | 'exerciseName'> &
    Partial<Pick<BiomechanicalExerciseSpec, 'equipment'>>
): OpenExerciseReferenceRecord | null {
  // 1. Exact archetype match (highest precision — prevents cross-family false positives).
  //    When multiple open-source records share an archetype (e.g., barbell vs. dumbbell incline press),
  //    select the candidate aligned with Alba's implement/scene without ever mutating Alba's spec.
  const archetypeMatches = OPEN_EXERCISE_REFERENCE_TABLE.filter((rec) =>
    rec.albaArchetypes.includes(spec.archetype)
  );
  if (archetypeMatches.length === 1) return archetypeMatches[0];
  if (archetypeMatches.length > 1) {
    const impl = spec.equipment?.implement;
    const scene = spec.equipment?.sceneType;
    const exactImpl = impl
      ? archetypeMatches.find((rec) => rec.expectedEquipments.includes(impl))
      : undefined;
    if (exactImpl) return exactImpl;
    const exactScene = scene
      ? archetypeMatches.find((rec) => rec.expectedEquipments.includes(scene))
      : undefined;
    return exactScene ?? archetypeMatches[0];
  }

  // 2. If Alba already classified a specialized native archetype (e.g. burpee, agility_drill,
  //    med_ball_throw, cardio_run, dead_bug, jump_plyo), do NOT force-match another exercise by keyword.
  if (
    spec.archetype &&
    spec.archetype !== 'unknown' &&
    spec.archetype !== 'pending_validation' &&
    !spec.archetype.startsWith('custom_')
  ) {
    return null;
  }

  // 3. Whole-word boundary keyword match for generic/custom specs only
  const norm = normalizeExerciseKey(spec.exerciseName);
  if (!norm) return null;
  for (const rec of OPEN_EXERCISE_REFERENCE_TABLE) {
    if (
      rec.matchKeywords.some((kw) => {
        const kwNorm = normalizeExerciseKey(kw);
        if (!kwNorm) return false;
        const escaped = kwNorm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        return new RegExp(`(?:^|\\s)${escaped}(?:$|\\s)`).test(norm);
      })
    ) {
      return rec;
    }
  }
  return null;
}

/**
 * Cross-validates Alba's BiomechanicalExerciseSpec against open-source taxonomy/pose references.
 * Never fabricates a fallback: if Alba's brain marks the exercise unverified AND no open reference
 * validates it, explicitly returns `pending_technical_validation`.
 */
export function crossValidateBrainWithOpenReference(
  spec: BiomechanicalExerciseSpec
): OpenReferenceValidationReport {
  if (spec.validationStatus !== 'validated' || spec.family === 'unverified') {
    return {
      matched: false,
      referenceId: null,
      canonicalEnName: null,
      sourceId: null,
      sourceLabel: 'Pendiente de validación técnica',
      license: 'Sin referencia validada',
      agreement: 'pending_technical_validation',
      authoritativeEngine: 'alba-kinematic-core',
      checks: {
        forceAligned: false,
        equipmentAligned: false,
        benchAngleAligned: false,
        postureAligned: false,
      },
      conflicts: ['Ejercicio sin especificación biomecánica completa ni referencia abierta verificada.'],
      glbClipAliases: [],
    };
  }

  const ref = resolveOpenSourceExerciseReference(spec);
  if (!ref) {
    return {
      matched: false,
      referenceId: null,
      canonicalEnName: null,
      sourceId: 'alba-kinematic-core',
      sourceLabel: 'Validación biomecánica propia · Alba Core',
      license: 'Especificación propia Alba Fitness',
      agreement: 'alba_native_only',
      authoritativeEngine: 'alba-kinematic-core',
      checks: {
        forceAligned: true,
        equipmentAligned: true,
        benchAngleAligned: true,
        postureAligned: true,
      },
      conflicts: [],
      glbClipAliases: [spec.archetype],
    };
  }

  const conflicts: string[] = [];

  // 1. Force vector check (arm_isolation allows both push/pull depending on triceps vs biceps)
  const specForce = familyToForce(spec.family, spec.isIsometric);
  const forceAligned =
    spec.family === 'arm_isolation' ||
    spec.family === 'core_calisthenics' ||
    spec.family === 'hip_dominant' ||
    specForce === ref.force ||
    (ref.force === 'static' && spec.isIsometric) ||
    (spec.archetype === 'active_hang' && (specForce === 'pull' || specForce === 'static'));
  if (!forceAligned) {
    conflicts.push(`Vector de fuerza distinto: Alba=${specForce} vs Ref=${ref.force}`);
  }

  // 2. Equipment scene / implement alignment
  const equipmentAligned =
    ref.expectedEquipments.includes(spec.equipment.sceneType) ||
    ref.expectedEquipments.includes(spec.equipment.implement);
  if (!equipmentAligned) {
    conflicts.push(
      `Equipamiento discordante: Alba=(${spec.equipment.sceneType}/${spec.equipment.implement}) vs Ref=${ref.expectedEquipments.join(',')}`
    );
  }

  // 3. Bench angle alignment
  let benchAngleAligned = true;
  if (ref.expectedBenchAngleRange !== null) {
    const [minDeg, maxDeg] = ref.expectedBenchAngleRange;
    const deg = spec.equipment.benchAngleDeg;
    benchAngleAligned = deg !== null && deg >= minDeg && deg <= maxDeg;
    if (!benchAngleAligned) {
      conflicts.push(`Ángulo de banco fuera de rango: Alba=${deg}° vs Ref=[${minDeg}°..${maxDeg}°]`);
    }
  } else if (
    spec.equipment.benchAngleDeg !== null &&
    !spec.equipment.sceneType.includes('bench') &&
    spec.equipment.sceneType !== 'leg_press_45' &&
    spec.equipment.sceneType !== 'hack_squat_sled'
  ) {
    benchAngleAligned = false;
    conflicts.push(`Ángulo de banco (${spec.equipment.benchAngleDeg}°) asignado a ejercicio sin banco`);
  }

  // 4. Posture alignment
  const postureAligned = ref.expectedPostures.includes(spec.posture);
  if (!postureAligned) {
    conflicts.push(`Postura discordante: Alba=${spec.posture} vs Ref=${ref.expectedPostures.join(',')}`);
  }

  const agreement: OpenReferenceAgreement =
    conflicts.length === 0
      ? 'aligned'
      : equipmentAligned && benchAngleAligned
        ? 'partial_variant'
        : 'conflict_detected';

  return {
    matched: true,
    referenceId: ref.referenceId,
    canonicalEnName: ref.canonicalEnName,
    sourceId: ref.sourceId,
    sourceLabel:
      ref.sourceId === 'free-exercise-db'
        ? 'Contraste abierto · free-exercise-db (Dominio Público)'
        : 'Convención 3D · OpenGym3D / pose-three (MIT)',
    license: ref.license,
    agreement,
    authoritativeEngine: 'alba-kinematic-core',
    checks: {
      forceAligned,
      equipmentAligned,
      benchAngleAligned,
      postureAligned,
    },
    conflicts,
    glbClipAliases: [...ref.glbClipAliases],
  };
}

/**
 * Clean-room humanoid bone alias table following pose-three (MIT) & Mixamo/Rigify/VRM conventions.
 * Enables Alba's Kinematic Core (`UnifiedJointPose3D`) to directly drive rigged `.glb` skeletons
 * when pre-baked clips are unavailable, keeping Alba's Kinematic Core as final joint authority.
 */
export const OPEN_HUMANOID_BONE_ALIASES = {
  hips: ['hips', 'mixamorig:hips', 'pelvis', 'root'],
  spine: ['spine', 'mixamorig:spine', 'spine1', 'mixamorig:spine1', 'chest', 'torso'],
  neck: ['neck', 'mixamorig:neck'],
  head: ['head', 'mixamorig:head'],
  leftUpperArm: ['leftarm', 'mixamorig:leftarm', 'upper_arm.l', 'leftupperarm'],
  leftForeArm: ['leftforearm', 'mixamorig:leftforearm', 'forearm.l', 'leftlowerarm'],
  leftHand: ['lefthand', 'mixamorig:lefthand', 'hand.l'],
  rightUpperArm: ['rightarm', 'mixamorig:rightarm', 'upper_arm.r', 'rightupperarm'],
  rightForeArm: ['rightforearm', 'mixamorig:rightforearm', 'forearm.r', 'rightlowerarm'],
  rightHand: ['righthand', 'mixamorig:righthand', 'hand.r'],
  leftUpperLeg: ['leftupleg', 'mixamorig:leftupleg', 'thigh.l', 'leftupperleg'],
  leftLowerLeg: ['leftleg', 'mixamorig:leftleg', 'shin.l', 'leftlowerleg'],
  leftFoot: ['leftfoot', 'mixamorig:leftfoot', 'foot.l'],
  rightUpperLeg: ['rightupleg', 'mixamorig:rightupleg', 'thigh.r', 'rightupperleg'],
  rightLowerLeg: ['rightleg', 'mixamorig:rightleg', 'shin.r', 'rightlowerleg'],
  rightFoot: ['rightfoot', 'mixamorig:rightfoot', 'foot.r'],
} as const;

export type OpenHumanoidBoneKey = keyof typeof OPEN_HUMANOID_BONE_ALIASES;
