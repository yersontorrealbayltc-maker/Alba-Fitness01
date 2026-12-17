import type {
  ExerciseSchematicPattern,
  Visual2DCameraView,
  Visual2DModality,
} from '../trainingEngine/types';
import { normalizeExerciseKey } from './fitnessUtils';

export type BiomechanicalPosture =
  | 'upright'
  | 'hinged'
  | 'seated'
  | 'reclined_bench'
  | 'supine_floor'
  | 'supine_bench'
  | 'prone_floor'
  | 'quadruped'
  | 'side_lying'
  | 'hanging'
  | 'support_suspended'
  | 'inverted'
  | 'bridge_supine'
  | 'side_flag';

export type BiomechanicalGripOrientation =
  | 'pronated'
  | 'supinated'
  | 'neutral'
  | 'mixed'
  | 'unspecified';

export type BiomechanicalStanceWidth =
  | 'together'
  | 'hip_width'
  | 'wide_straddle'
  | 'split_staggered'
  | 'unilateral';

export type BiomechanicalElevationState =
  | 'ground'
  | 'elevated_surface'
  | 'suspended_hanging'
  | 'levitating_free';

export type AnatomicalMovementType =
  | 'flexion'
  | 'extension'
  | 'hyperextension'
  | 'dorsiflexion'
  | 'plantarflexion'
  | 'abduction'
  | 'adduction'
  | 'medial_rotation'
  | 'lateral_rotation'
  | 'circumduction'
  | 'pronation'
  | 'supination'
  | 'inversion'
  | 'eversion'
  | 'elevation'
  | 'depression'
  | 'protraction'
  | 'retraction'
  | 'opposition'
  | 'reposition'
  | 'radial_deviation'
  | 'ulnar_deviation';

export type FunctionalPatternType =
  | 'locomotion'
  | 'squat'
  | 'hip_hinge'
  | 'push_horizontal'
  | 'push_vertical'
  | 'pull_horizontal'
  | 'pull_vertical'
  | 'carry'
  | 'rotation'
  | 'anti_rotation';

export type BiomechanicalApparatus =
  | 'floor_mat'
  | 'parallettes'
  | 'high_bar'
  | 'rings'
  | 'bench'
  | 'wall'
  | 'barbell'
  | 'dumbbells'
  | 'kettlebell'
  | 'cable'
  | 'machine'
  | 'box'
  | 'vertical_pole'
  | 'ergometer';

export type BiomechanicalArmState =
  | 'straight_locked'
  | 'overhead_extended'
  | 'by_sides'
  | 'bent_push'
  | 'bent_pull'
  | 'elbow_curl'
  | 'elbow_extend'
  | 'lateral_abduct'
  | 'cross_iron'
  | 'forward_press'
  | 'front_support'
  | 'overhead_press'
  | 'alternating_swing'
  | 'chest_fly'
  | 'straight_arm_raise';

export type BiomechanicalLegState =
  | 'straight_extended'
  | 'l_angle_90'
  | 'v_angle_high'
  | 'tucked'
  | 'one_leg_extended'
  | 'straddle'
  | 'squat_bend'
  | 'split_lunge'
  | 'knee_curl'
  | 'knee_extend'
  | 'calf_plantar'
  | 'hip_thrust_bridge'
  | 'alternating_drive'
  | 'dead_bug_contra'
  | 'hanging_leg_raise';

export type BiomechanicalSpineState =
  | 'hollow_posterior_tilt'
  | 'neutral'
  | 'protracted'
  | 'arched_extended'
  | 'flexed_pike';

export type BiomechanicalMotionKind =
  | 'isometric'
  | 'cyclic_rep'
  | 'oscillation'
  | 'two_phase_transition'
  | 'explosive_plyo'
  | 'alternating_limb';

export interface WrittenTechniqueInput {
  exerciseId?: string;
  exerciseName: string;
  muscleGroup?: string;
  patternName?: string;
  equipmentLabel?: string;
  setup?: string;
  gripPlacement?: string;
  phases?: {
    preparacion?: string;
    excentrica?: string;
    tensionMaxima?: string;
    concentrica?: string;
  };
  steps?: string[];
  technicalCues?: string[];
  breathing?: string;
}

export interface InterpretedBiomechanics {
  canonicalKey: string;
  exerciseName: string;
  posture: BiomechanicalPosture;
  apparatus: BiomechanicalApparatus;
  modality: Visual2DModality;
  motionKind: BiomechanicalMotionKind;
  cameraView: Visual2DCameraView;
  spineState: BiomechanicalSpineState;
  armState: BiomechanicalArmState;
  legState: BiomechanicalLegState;
  requiresStraightArms: boolean;
  requiresLumbarFloorContact: boolean;
  isUnilateral: boolean;
  isInverted: boolean;
  isSuspended: boolean;
  /** Micro-detalles posturales, espaciales, de agarre y base de apoyo */
  elevationState: BiomechanicalElevationState;
  benchAngleDeg?: number;
  gripOrientation: BiomechanicalGripOrientation;
  stanceWidth: BiomechanicalStanceWidth;
  /** Movimientos anatómicos reales y patrones funcionales detectados */
  anatomicalMovements: AnatomicalMovementType[];
  functionalPatterns: FunctionalPatternType[];
  biomechanicalDetailsSummary: string;
  confidence: number;
  extractedSignals: string[];
  summaryLine: string;
  recommendedPattern?: ExerciseSchematicPattern;
  synthesizedArchetype: string;
}

export interface BiomechanicalCoherenceReport {
  coherent: boolean;
  score: number;
  contradictions: string[];
  verifiedChecks: string[];
}

interface PatternBiomechanicalProfile {
  postures: BiomechanicalPosture[];
  requiresStraightArms?: boolean;
  allowsBentArms?: boolean;
  isSupine?: boolean;
  isProne?: boolean;
  isHanging?: boolean;
  isInverted?: boolean;
  isIsometricOnly?: boolean;
  cameraView: Visual2DCameraView;
  legFamily?: 'l_sit' | 'tuck' | 'v_sit' | 'straight' | 'squat' | 'lunge' | 'curl' | 'any';
}

export const PATTERN_BIOMECHANICAL_PROFILES: Record<
  ExerciseSchematicPattern,
  PatternBiomechanicalProfile
> = {
  l_sit: { postures: ['support_suspended'], requiresStraightArms: true, isIsometricOnly: true, cameraView: 'side', legFamily: 'l_sit' },
  l_sit_floor: { postures: ['support_suspended'], requiresStraightArms: true, isIsometricOnly: true, cameraView: 'side', legFamily: 'l_sit' },
  tuck_l_sit: { postures: ['support_suspended'], requiresStraightArms: true, isIsometricOnly: true, cameraView: 'side', legFamily: 'tuck' },
  one_leg_l_sit: { postures: ['support_suspended'], requiresStraightArms: true, isIsometricOnly: true, cameraView: 'side', legFamily: 'l_sit' },
  v_sit: { postures: ['support_suspended'], requiresStraightArms: true, isIsometricOnly: true, cameraView: 'side', legFamily: 'v_sit' },
  seated_compression: { postures: ['seated'], requiresStraightArms: true, cameraView: 'side', legFamily: 'l_sit' },

  hollow_hold: { postures: ['supine_floor'], isSupine: true, requiresStraightArms: true, isIsometricOnly: true, cameraView: 'side', legFamily: 'straight' },
  hollow_hold_arms_side: { postures: ['supine_floor'], isSupine: true, requiresStraightArms: true, isIsometricOnly: true, cameraView: 'side', legFamily: 'straight' },
  tuck_hollow_hold: { postures: ['supine_floor'], isSupine: true, isIsometricOnly: true, cameraView: 'side', legFamily: 'tuck' },
  one_leg_hollow_hold: { postures: ['supine_floor'], isSupine: true, isIsometricOnly: true, cameraView: 'side', legFamily: 'straight' },
  hollow_rocks: { postures: ['supine_floor'], isSupine: true, requiresStraightArms: true, cameraView: 'side', legFamily: 'straight' },
  dragon_flag: { postures: ['supine_bench', 'supine_floor'], isSupine: true, cameraView: 'side', legFamily: 'straight' },

  planche_lean: { postures: ['prone_floor', 'support_suspended'], isProne: true, requiresStraightArms: true, cameraView: 'side', legFamily: 'straight' },
  tuck_planche: { postures: ['support_suspended', 'prone_floor'], isProne: true, requiresStraightArms: true, cameraView: 'side', legFamily: 'tuck' },
  planche: { postures: ['support_suspended', 'prone_floor'], isProne: true, requiresStraightArms: true, cameraView: 'side', legFamily: 'straight' },
  tuck_front_lever: { postures: ['hanging'], isHanging: true, requiresStraightArms: true, cameraView: 'side', legFamily: 'tuck' },
  front_lever: { postures: ['hanging'], isHanging: true, requiresStraightArms: true, cameraView: 'side', legFamily: 'straight' },
  back_lever: { postures: ['hanging'], isHanging: true, requiresStraightArms: true, cameraView: 'side', legFamily: 'straight' },
  muscle_up: { postures: ['hanging', 'support_suspended'], isHanging: true, allowsBentArms: true, cameraView: 'side', legFamily: 'any' },
  ring_support: { postures: ['support_suspended'], requiresStraightArms: true, isIsometricOnly: true, cameraView: 'front', legFamily: 'straight' },
  pike_pushup: { postures: ['inverted', 'prone_floor'], allowsBentArms: true, cameraView: 'side', legFamily: 'straight' },
  handstand: { postures: ['inverted'], isInverted: true, requiresStraightArms: true, cameraView: 'side', legFamily: 'straight' },
  active_hang: { postures: ['hanging'], isHanging: true, requiresStraightArms: true, cameraView: 'side', legFamily: 'straight' },
  tap_swing: { postures: ['hanging'], isHanging: true, requiresStraightArms: true, cameraView: 'side', legFamily: 'straight' },
  pommel_support: { postures: ['support_suspended', 'prone_floor'], requiresStraightArms: true, cameraView: 'front', legFamily: 'straight' },
  wrist_prep: { postures: ['quadruped'], requiresStraightArms: true, cameraView: 'side', legFamily: 'tuck' },
  shoulder_flexion: { postures: ['upright', 'seated'], cameraView: 'side', legFamily: 'any' },
  splits_pancake: { postures: ['seated'], cameraView: 'side', legFamily: 'any' },

  squat: { postures: ['upright'], allowsBentArms: true, cameraView: 'side', legFamily: 'squat' },
  lunge: { postures: ['upright'], allowsBentArms: true, cameraView: 'side', legFamily: 'lunge' },
  bench_press: { postures: ['supine_bench', 'reclined_bench', 'seated'], isSupine: false, allowsBentArms: true, cameraView: 'side', legFamily: 'any' },
  pushup: { postures: ['prone_floor'], isProne: true, allowsBentArms: true, cameraView: 'side', legFamily: 'straight' },
  dip_bars: { postures: ['support_suspended'], allowsBentArms: true, cameraView: 'side', legFamily: 'any' },
  deadlift_hinge: { postures: ['hinged', 'upright'], requiresStraightArms: true, cameraView: 'side', legFamily: 'any' },
  row_pull: { postures: ['hinged', 'seated', 'reclined_bench', 'prone_floor'], allowsBentArms: true, cameraView: 'side', legFamily: 'any' },
  pullup_bar: { postures: ['hanging'], isHanging: true, allowsBentArms: true, cameraView: 'side', legFamily: 'any' },
  lat_pulldown: { postures: ['seated'], allowsBentArms: true, cameraView: 'side', legFamily: 'any' },
  overhead_press: { postures: ['upright', 'seated', 'reclined_bench'], allowsBentArms: true, cameraView: 'side', legFamily: 'any' },
  bicep_curl: { postures: ['upright', 'seated', 'reclined_bench'], allowsBentArms: true, cameraView: 'side', legFamily: 'any' },
  triceps_extension: { postures: ['upright', 'supine_bench', 'reclined_bench', 'seated'], allowsBentArms: true, cameraView: 'side', legFamily: 'any' },
  lateral_raise: { postures: ['upright', 'seated', 'reclined_bench'], cameraView: 'front', legFamily: 'any' },
  leg_curl: { postures: ['prone_floor', 'seated', 'quadruped'], cameraView: 'side', legFamily: 'curl' },
  pallof_press: { postures: ['upright'], allowsBentArms: true, cameraView: 'front', legFamily: 'any' },
  kettlebell_swing: { postures: ['hinged', 'upright'], requiresStraightArms: true, cameraView: 'side', legFamily: 'any' },
  plank_core: { postures: ['prone_floor'], isProne: true, isIsometricOnly: true, cameraView: 'side', legFamily: 'straight' },

  cardio_run: { postures: ['upright'], allowsBentArms: true, cameraView: 'side', legFamily: 'any' },
  jump_plyo: { postures: ['upright'], allowsBentArms: true, cameraView: 'side', legFamily: 'squat' },
  olympic_lift: { postures: ['hinged', 'upright'], allowsBentArms: true, cameraView: 'side', legFamily: 'squat' },
  mobility: { postures: ['quadruped', 'seated', 'upright', 'supine_floor', 'reclined_bench'], cameraView: 'side', legFamily: 'any' },
};

const POSTURE_LABELS: Record<BiomechanicalPosture, string> = {
  upright: 'De pie',
  hinged: 'Bisagra de cadera',
  seated: 'Sentado',
  reclined_bench: 'Reclinado en banco',
  supine_floor: 'Acostado boca arriba',
  supine_bench: 'Acostado boca arriba en banco',
  prone_floor: 'Boca abajo en apoyo',
  quadruped: 'Cuadrupedia',
  side_lying: 'De lado / Apoyo lateral',
  hanging: 'Colgado en suspensión',
  support_suspended: 'En soporte / Levitando',
  inverted: 'Invertido / Pino',
  bridge_supine: 'Puente boca arriba',
  side_flag: 'Suspensión lateral (Flag)',
};

const GRIP_LABELS: Record<BiomechanicalGripOrientation, string> = {
  pronated: 'Agarre pronado',
  supinated: 'Agarre supinado',
  neutral: 'Agarre neutro',
  mixed: 'Agarre mixto',
  unspecified: '',
};

const STANCE_LABELS: Record<BiomechanicalStanceWidth, string> = {
  together: 'Piernas juntas',
  hip_width: 'Ancho de cadera',
  wide_straddle: 'Piernas separadas',
  split_staggered: 'Base en tijera',
  unilateral: 'Unilateral',
};

const ELEVATION_LABELS: Record<BiomechanicalElevationState, string> = {
  ground: '',
  elevated_surface: 'Elevado',
  suspended_hanging: 'Colgado',
  levitating_free: 'Levitando / En el aire',
};

const ANATOMICAL_MOVEMENT_LABELS: Record<AnatomicalMovementType, string> = {
  flexion: 'Flexión',
  extension: 'Extensión',
  hyperextension: 'Hiperextensión',
  dorsiflexion: 'Dorsiflexión',
  plantarflexion: 'Flexión plantar',
  abduction: 'Abducción',
  adduction: 'Aducción',
  medial_rotation: 'Rotación medial',
  lateral_rotation: 'Rotación lateral',
  circumduction: 'Circunducción',
  pronation: 'Pronación',
  supination: 'Supinación',
  inversion: 'Inversión',
  eversion: 'Eversión',
  elevation: 'Elevación escapular',
  depression: 'Depresión escapular',
  protraction: 'Protracción / Antepulsión',
  retraction: 'Retracción / Retropulsión',
  opposition: 'Oposición del pulgar',
  reposition: 'Reposición del pulgar',
  radial_deviation: 'Desviación radial',
  ulnar_deviation: 'Desviación cubital',
};

const FUNCTIONAL_PATTERN_LABELS: Record<FunctionalPatternType, string> = {
  locomotion: 'Locomoción',
  squat: 'Sentadilla',
  hip_hinge: 'Bisagra de cadera',
  push_horizontal: 'Empuje horizontal',
  push_vertical: 'Empuje vertical',
  pull_horizontal: 'Tracción horizontal',
  pull_vertical: 'Tracción vertical',
  carry: 'Porteo / Acarreo',
  rotation: 'Rotación',
  anti_rotation: 'Antirrotación',
};

const APPARATUS_LABELS: Record<BiomechanicalApparatus, string> = {
  floor_mat: 'Suelo / Colchoneta',
  parallettes: 'Paralelas',
  high_bar: 'Barra fija',
  rings: 'Anillas',
  bench: 'Banco',
  wall: 'Pared',
  barbell: 'Barra olímpica',
  dumbbells: 'Mancuernas',
  kettlebell: 'Kettlebell',
  cable: 'Polea / Banda',
  machine: 'Máquina guiada',
  box: 'Cajón',
  vertical_pole: 'Poste vertical',
  ergometer: 'Ergómetro / Ciclo',
};

const MODALITY_LABELS: Record<Visual2DModality, string> = {
  isometric: 'Isometría',
  dynamic: 'Repetición dinámica',
  transition: 'Transición en 2 fases',
};

function hasAny(text: string, patterns: RegExp[]): boolean {
  return patterns.some((re) => re.test(text));
}

function buildTechniqueCorpus(input: WrittenTechniqueInput): {
  nameNorm: string;
  equipNorm: string;
  bodyNorm: string;
  fullNorm: string;
  isGenericCustomFallback: boolean;
} {
  const nameNorm = normalizeExerciseKey(input.exerciseName || '');
  const equipNorm = normalizeExerciseKey(input.equipmentLabel || '');
  const phaseTexts = input.phases
    ? [
        input.phases.preparacion,
        input.phases.excentrica,
        input.phases.tensionMaxima,
        input.phases.concentrica,
      ]
    : [];
  const rawBody = [
    input.patternName,
    input.setup,
    input.gripPlacement,
    ...phaseTexts,
    ...(input.steps || []),
    ...(input.technicalCues || []),
    input.breathing,
  ]
    .filter(Boolean)
    .join(' ');
  const bodyNorm = normalizeExerciseKey(rawBody);
  const fullNorm = `${nameNorm} ${equipNorm} ${bodyNorm}`.trim();

  const isGenericCustomFallback =
    normalizeExerciseKey(input.patternName || '') === 'ficha tecnica personalizada' &&
    bodyNorm.includes('ficha tecnica personalizada') &&
    bodyNorm.includes('rango seguro');

  return { nameNorm, equipNorm, bodyNorm, fullNorm, isGenericCustomFallback };
}

function detectApparatusFromText(text: string): BiomechanicalApparatus | null {
  if (!text) return null;
  if (hasAny(text, [/\bposte vertical\b/, /\bhuman flag\b/, /\bbandera humana\b/])) {
    return 'vertical_pole';
  }
  if (hasAny(text, [/\banillas\b/, /\brings\b/, /\brto\b/, /\bcruz de hierro\b/, /\biron cross\b/])) {
    return 'rings';
  }
  if (hasAny(text, [/\bparalelas\b/, /\bparallettes\b/, /\bfondos en paralelas\b/])) {
    return 'parallettes';
  }
  if (
    hasAny(text, [
      /\bbarra fija\b/,
      /\bdominada/,
      /\bpull[\s-]?up\b/,
      /\bchin[\s-]?up\b/,
      /\bfront lever\b/,
      /\bback lever\b/,
      /\bmuscle[\s-]?up\b/,
      /\bcolgado\b/,
      /\bdead hang\b/,
      /\bactive hang\b/,
      /\bcuelgue\b/,
      /\btap swing/,
      /\bkip\b/,
      /\bgiro gigante\b/,
      /\btoes to bar\b/,
    ])
  ) {
    return 'high_bar';
  }
  if (hasAny(text, [/\bkettlebell\b/, /\bpesa rusa\b/])) {
    return 'kettlebell';
  }
  if (hasAny(text, [/\bpolea\b/, /\bcable\b/, /\bbanda\b/, /\bpallof\b/, /\bjalon\b/, /\bface pull\b/])) {
    return 'cable';
  }
  if (hasAny(text, [/\bergometro\b/, /\bbicicleta\b/, /\bciclismo\b/, /\bski erg\b/, /\beliptica\b/, /\bescaladora\b/, /\bremo ergometro\b/])) {
    return 'ergometer';
  }
  if (hasAny(text, [/\bbanco\b/, /\bbench\b/, /\bdragon flag\b/, /\bhip thrust\b/, /\bpress de banca\b/, /\bpress inclinado\b/, /\bpress declinado\b/, /\bzanetti\b/, /\bfondos en banco\b/, /\bpress frances\b/])) {
    return 'bench';
  }
  if (hasAny(text, [/\bmaquina\b/, /\bprensa\b/, /\bhack\b/, /\bextension de cuadriceps\b/, /\bcurl femoral\b/, /\babduccion\b/])) {
    return 'machine';
  }
  if (hasAny(text, [/\bcajon\b/, /\bbox jump\b/, /\bstep[\s-]?up\b/])) {
    return 'box';
  }
  if (hasAny(text, [/\bbarra\b/, /\bbarbell\b/, /\bsnatch\b/, /\barrancada\b/, /\bclean\b/, /\bcargada\b/, /\benvion\b/, /\bpeso muerto\b/, /\bsentadilla trasera\b/, /\bsentadilla frontal\b/])) {
    return 'barbell';
  }
  if (hasAny(text, [/\bmancuerna/, /\bdumbbell/, /\bcurl martillo\b/, /\belevaciones laterales\b/, /\baperturas\b/, /\bpajaros\b/, /\bpaseo del granjero\b/, /\bencogimientos\b/])) {
    return 'dumbbells';
  }
  if (hasAny(text, [/\bpared\b/, /\bwall\b/])) {
    return 'wall';
  }
  if (hasAny(text, [/\bsuelo\b/, /\bcolchoneta\b/, /\bfloor\b/, /\bmat\b/])) {
    return 'floor_mat';
  }
  return null;
}

interface ArchetypeClassification {
  posture: BiomechanicalPosture;
  apparatus: BiomechanicalApparatus;
  modality: Visual2DModality;
  motionKind: BiomechanicalMotionKind;
  cameraView: Visual2DCameraView;
  spineState: BiomechanicalSpineState;
  armState: BiomechanicalArmState;
  legState: BiomechanicalLegState;
  requiresStraightArms: boolean;
  requiresLumbarFloorContact: boolean;
  isUnilateral: boolean;
  isInverted: boolean;
  isSuspended: boolean;
  recommendedPattern?: ExerciseSchematicPattern;
  synthesizedArchetype: string;
  signalBonus: number;
}

function classifyCanonicalArchetype(
  primaryText: string,
  contextText: string,
  allowSupineLumbarFallback: boolean
): ArchetypeClassification | null {
  if (!primaryText) return null;

  const base = (
    overrides: Partial<ArchetypeClassification> & { synthesizedArchetype: string }
  ): ArchetypeClassification => ({
    posture: 'upright',
    apparatus: 'floor_mat',
    modality: 'dynamic',
    motionKind: 'cyclic_rep',
    cameraView: 'side',
    spineState: 'neutral',
    armState: 'straight_locked',
    legState: 'straight_extended',
    requiresStraightArms: false,
    requiresLumbarFloorContact: false,
    isUnilateral: false,
    isInverted: false,
    isSuspended: false,
    signalBonus: 4,
    ...overrides,
  });

  // A. Human Flag
  if (hasAny(primaryText, [/\bhuman flag\b/, /\bbandera humana\b/])) {
    return base({
      posture: 'side_flag',
      apparatus: 'vertical_pole',
      modality: 'isometric',
      motionKind: 'isometric',
      cameraView: 'front',
      armState: 'straight_locked',
      legState: hasAny(primaryText, [/\btuck\b/]) ? 'tucked' : 'straight_extended',
      requiresStraightArms: true,
      isSuspended: true,
      synthesizedArchetype: 'human_flag',
    });
  }
  // B. Iron Cross / Cruz de Hierro
  if (hasAny(primaryText, [/\bcruz de hierro\b/, /\biron cross\b/])) {
    return base({
      posture: 'support_suspended',
      apparatus: 'rings',
      modality: 'isometric',
      motionKind: 'isometric',
      cameraView: 'front',
      armState: 'cross_iron',
      legState: 'straight_extended',
      requiresStraightArms: true,
      isSuspended: true,
      synthesizedArchetype: 'iron_cross',
    });
  }
  // C. Manna
  if (hasAny(primaryText, [/\bmanna\b/])) {
    return base({
      posture: 'support_suspended',
      apparatus: hasAny(contextText, [/\bparalelas\b/]) ? 'parallettes' : 'floor_mat',
      modality: 'isometric',
      motionKind: 'isometric',
      cameraView: 'side',
      spineState: 'flexed_pike',
      armState: 'straight_locked',
      legState: 'v_angle_high',
      requiresStraightArms: true,
      isSuspended: true,
      synthesizedArchetype: 'manna',
    });
  }
  // D. Dragon Flag
  if (hasAny(primaryText, [/\bdragon\s*flag\b/])) {
    return base({
      posture: 'supine_bench',
      apparatus: 'bench',
      modality: 'dynamic',
      motionKind: 'cyclic_rep',
      cameraView: 'side',
      spineState: 'hollow_posterior_tilt',
      armState: 'overhead_extended',
      legState: hasAny(primaryText, [/\btuck\b/, /\bencogid/]) ? 'tucked' : 'straight_extended',
      recommendedPattern: 'dragon_flag',
      synthesizedArchetype: 'dragon_flag',
    });
  }
  // E. Zanetti Press
  if (hasAny(primaryText, [/\bzanetti\b/])) {
    return base({
      posture: 'supine_bench',
      apparatus: 'bench',
      modality: 'dynamic',
      motionKind: 'cyclic_rep',
      cameraView: 'side',
      armState: 'straight_arm_raise',
      legState: 'squat_bend',
      requiresStraightArms: true,
      synthesizedArchetype: 'zanetti_lift',
    });
  }
  // F. Hip Thrust & Glute Bridge
  if (hasAny(primaryText, [/\bhip thrust\b/, /\bempuje de cadera\b/, /\bpuente de gluteo\b/, /\bglute bridge\b/])) {
    const isBench = hasAny(primaryText, [/\bhip thrust\b/, /\bbanco\b/]) || hasAny(contextText, [/\bespalda alta apoyada\b/]);
    return base({
      posture: isBench ? 'supine_bench' : 'bridge_supine',
      apparatus: isBench ? 'bench' : 'floor_mat',
      modality: 'dynamic',
      motionKind: 'cyclic_rep',
      cameraView: 'side',
      armState: 'by_sides',
      legState: 'hip_thrust_bridge',
      synthesizedArchetype: isBench ? 'hip_thrust' : 'glute_bridge',
    });
  }
  // G. Gymnastic Bridge
  if (hasAny(primaryText, [/\bpuente\b.*\bbridge\b/, /\bpuente gimnastico\b/, /\bwheel pose\b/])) {
    return base({
      posture: 'bridge_supine',
      apparatus: 'floor_mat',
      modality: 'isometric',
      motionKind: 'isometric',
      cameraView: 'side',
      spineState: 'arched_extended',
      armState: 'overhead_extended',
      legState: 'hip_thrust_bridge',
      synthesizedArchetype: 'gym_bridge',
    });
  }
  // H. Dead Bug
  if (hasAny(primaryText, [/\bdead\s*bug\b/, /\bbicho muerto\b/])) {
    return base({
      posture: 'supine_floor',
      apparatus: 'floor_mat',
      modality: 'dynamic',
      motionKind: 'alternating_limb',
      cameraView: 'side',
      spineState: 'hollow_posterior_tilt',
      armState: 'overhead_extended',
      legState: 'dead_bug_contra',
      requiresLumbarFloorContact: true,
      synthesizedArchetype: 'dead_bug',
    });
  }
  // I. Bird Dog
  if (hasAny(primaryText, [/\bbird[\s-]?dog\b/, /\bperro pajaro\b/, /\bcuadrupedia contralateral\b/])) {
    return base({
      posture: 'quadruped',
      apparatus: 'floor_mat',
      modality: 'dynamic',
      motionKind: 'alternating_limb',
      cameraView: 'side',
      spineState: 'neutral',
      armState: 'forward_press',
      legState: 'alternating_drive',
      synthesizedArchetype: 'bird_dog',
    });
  }
  // J. Side Plank / Copenhagen Plank
  if (hasAny(primaryText, [/\bplancha lateral\b/, /\bside plank\b/, /\bcopenhagen\b/])) {
    return base({
      posture: 'side_lying',
      apparatus: hasAny(contextText, [/\bcopenhagen\b/, /\bbanco\b/]) ? 'bench' : 'floor_mat',
      modality: 'isometric',
      motionKind: 'isometric',
      cameraView: 'front',
      spineState: 'neutral',
      armState: 'front_support',
      legState: 'straight_extended',
      synthesizedArchetype: 'side_plank',
    });
  }
  // K. Ab Wheel / Rueda abdominal
  if (hasAny(primaryText, [/\brueda abdominal\b/, /\bab wheel\b/, /\brollout\b/])) {
    return base({
      posture: 'quadruped',
      apparatus: 'floor_mat',
      modality: 'dynamic',
      motionKind: 'cyclic_rep',
      cameraView: 'side',
      spineState: 'hollow_posterior_tilt',
      armState: 'overhead_extended',
      legState: 'tucked',
      requiresStraightArms: true,
      synthesizedArchetype: 'ab_wheel',
    });
  }
  // L. Hanging Leg Raises / Toes to Bar / L-Sit Pull-Up
  if (hasAny(primaryText, [/\belevacion de piernas colgado\b/, /\bhanging leg raise\b/, /\btoes[\s-]?to[\s-]?bar\b/, /\bpies a la barra\b/])) {
    return base({
      posture: 'hanging',
      apparatus: 'high_bar',
      modality: 'dynamic',
      motionKind: 'cyclic_rep',
      cameraView: 'side',
      spineState: 'hollow_posterior_tilt',
      armState: 'overhead_extended',
      legState: 'hanging_leg_raise',
      requiresStraightArms: true,
      isSuspended: true,
      synthesizedArchetype: 'hanging_leg_raise',
    });
  }
  if (hasAny(primaryText, [/\bpull[\s-]?up con l[\s-]?sit\b/, /\bdominada.*l[\s-]?sit\b/])) {
    return base({
      posture: 'hanging',
      apparatus: 'high_bar',
      modality: 'dynamic',
      motionKind: 'cyclic_rep',
      cameraView: 'side',
      armState: 'bent_pull',
      legState: 'l_angle_90',
      isSuspended: true,
      synthesizedArchetype: 'l_sit_pullup',
    });
  }
  // M. Seated Pike Compression
  if (hasAny(primaryText, [/\bcompresion\b.*\bpica\b/, /\bseated pike compression\b/, /\bcompresion activa sentada\b/])) {
    return base({
      posture: 'seated',
      apparatus: 'floor_mat',
      modality: 'dynamic',
      motionKind: 'cyclic_rep',
      cameraView: 'side',
      spineState: 'flexed_pike',
      armState: 'straight_locked',
      legState: 'l_angle_90',
      requiresStraightArms: true,
      recommendedPattern: 'seated_compression',
      synthesizedArchetype: 'seated_compression',
    });
  }
  // N. V-Sit (elevated legs > 90°)
  if (hasAny(primaryText, [/\bv[\s-]?sit\b/]) && !hasAny(primaryText, [/\bl[\s-]?sit\b/])) {
    return base({
      posture: 'support_suspended',
      apparatus: hasAny(contextText, [/\bparalelas\b/]) ? 'parallettes' : 'floor_mat',
      modality: 'isometric',
      motionKind: 'isometric',
      cameraView: 'side',
      spineState: 'flexed_pike',
      armState: 'straight_locked',
      legState: 'v_angle_high',
      requiresStraightArms: true,
      isSuspended: true,
      recommendedPattern: 'v_sit',
      synthesizedArchetype: 'v_sit',
    });
  }
  // O. L-Sit Family (variant flags strictly checked on primaryText — never hijacked by regression cues!)
  if (hasAny(primaryText, [/\bl[\s-]?sit\b/])) {
    const isFloorOnly = hasAny(primaryText, [/\bsuelo\b/, /\bfloor\b/]) && !hasAny(primaryText, [/\bparalela/]);
    const apparatus: BiomechanicalApparatus = isFloorOnly ? 'floor_mat' : 'parallettes';
    if (hasAny(primaryText, [/\btuck\b/, /\bagrupad/, /\brodillas al pecho\b/, /\brodillas recogidas\b/])) {
      return base({
        posture: 'support_suspended',
        apparatus,
        modality: 'isometric',
        motionKind: 'isometric',
        armState: 'straight_locked',
        legState: 'tucked',
        requiresStraightArms: true,
        isSuspended: true,
        recommendedPattern: 'tuck_l_sit',
        synthesizedArchetype: 'tuck_l_sit',
      });
    }
    if (hasAny(primaryText, [/\buna pierna\b/, /\bone[\s-]?leg\b/])) {
      return base({
        posture: 'support_suspended',
        apparatus,
        modality: 'isometric',
        motionKind: 'isometric',
        armState: 'straight_locked',
        legState: 'one_leg_extended',
        requiresStraightArms: true,
        isUnilateral: true,
        isSuspended: true,
        recommendedPattern: 'one_leg_l_sit',
        synthesizedArchetype: 'one_leg_l_sit',
      });
    }
    if (isFloorOnly) {
      return base({
        posture: 'support_suspended',
        apparatus: 'floor_mat',
        modality: 'isometric',
        motionKind: 'isometric',
        armState: 'straight_locked',
        legState: 'l_angle_90',
        requiresStraightArms: true,
        isSuspended: true,
        recommendedPattern: 'l_sit_floor',
        synthesizedArchetype: 'l_sit_floor',
      });
    }
    return base({
      posture: 'support_suspended',
      apparatus: 'parallettes',
      modality: 'isometric',
      motionKind: 'isometric',
      armState: 'straight_locked',
      legState: 'l_angle_90',
      requiresStraightArms: true,
      isSuspended: true,
      recommendedPattern: 'l_sit',
      synthesizedArchetype: 'l_sit',
    });
  }
  // P. Planche Family (before Hollow so Planche cues mentioning "hollow" never hijack Planche!)
  if (hasAny(primaryText, [/\bplanche\b/])) {
    const isScapShrug = hasAny(primaryText, [/\bprotraccion escapular\b/, /\bscapular\b/, /\bshrugs?\b/]);
    const isNegative = !isScapShrug && hasAny(primaryText, [/\bnegativa/, /\bbajada\b/]);
    const isPushup = !isScapShrug && !isNegative && hasAny(primaryText, [/\bpush[\s-]?ups?\b/, /\bflexion/]);
    const isFull = hasAny(primaryText, [/\bfull\b/, /\bstraddle\b/]);
    const isLean = !isFull && !isNegative && hasAny(primaryText, [/\blean\b/, /\bpseudo\b/, /\bprotraccion escapular\b/]);
    const isTuck = !isFull && hasAny(primaryText, [/\btuck\b/]);

    const posture: BiomechanicalPosture =
      isLean || isScapShrug || (isPushup && !isTuck) ? 'prone_floor' : 'support_suspended';
    const apparatus: BiomechanicalApparatus =
      hasAny(primaryText, [/\bparalelas\b/]) || hasAny(contextText, [/\bparalelas\b/])
        ? 'parallettes'
        : 'floor_mat';
    const isDynamic = isPushup || isScapShrug || isNegative;
    const modality: Visual2DModality = isDynamic ? 'dynamic' : 'isometric';
    const motionKind: BiomechanicalMotionKind = isDynamic ? 'cyclic_rep' : 'isometric';
    const armState: BiomechanicalArmState = isPushup ? 'bent_push' : 'straight_locked';
    const requiresStraightArms = !isPushup;
    const isSuspended = !isLean && !isScapShrug && (!isPushup || isTuck);

    if (isScapShrug) {
      return base({
        posture: 'prone_floor',
        apparatus,
        modality: 'dynamic',
        motionKind: 'cyclic_rep',
        spineState: 'protracted',
        armState: 'straight_locked',
        legState: 'straight_extended',
        requiresStraightArms: true,
        isSuspended: false,
        recommendedPattern: 'planche_lean',
        synthesizedArchetype: 'planche_scap_shrugs',
      });
    }
    if (isNegative) {
      return base({
        posture: 'support_suspended',
        apparatus,
        modality: 'dynamic',
        motionKind: 'cyclic_rep',
        spineState: 'protracted',
        armState: 'straight_locked',
        legState: isTuck ? 'tucked' : 'straight_extended',
        requiresStraightArms: true,
        isSuspended: true,
        recommendedPattern: isTuck ? 'tuck_planche' : 'planche',
        synthesizedArchetype: 'planche_negatives',
      });
    }
    if (isLean) {
      return base({
        posture,
        apparatus,
        modality,
        motionKind,
        spineState: 'protracted',
        armState,
        legState: 'straight_extended',
        requiresStraightArms,
        isSuspended,
        recommendedPattern: 'planche_lean',
        synthesizedArchetype: isPushup ? 'pseudo_planche_pushup' : 'planche_lean',
      });
    }
    if (isTuck) {
      return base({
        posture,
        apparatus,
        modality,
        motionKind,
        spineState: 'protracted',
        armState,
        legState: 'tucked',
        requiresStraightArms,
        isSuspended,
        recommendedPattern: 'tuck_planche',
        synthesizedArchetype: isPushup ? 'tuck_planche_pushup' : 'tuck_planche',
      });
    }
    return base({
      posture,
      apparatus,
      modality,
      motionKind,
      spineState: 'protracted',
      armState,
      legState: hasAny(primaryText, [/\bstraddle\b/]) ? 'straddle' : 'straight_extended',
      requiresStraightArms,
      isSuspended,
      recommendedPattern: 'planche',
      synthesizedArchetype: 'planche',
    });
  }
  // Q. Front Lever Family
  if (hasAny(primaryText, [/\bfront lever\b/])) {
    if (hasAny(primaryText, [/\bpullover\b/, /\bpolea\b/, /\bbanda\b/])) {
      return base({
        posture: 'hinged',
        apparatus: 'cable',
        modality: 'dynamic',
        motionKind: 'cyclic_rep',
        armState: 'straight_arm_raise',
        legState: 'straight_extended',
        requiresStraightArms: true,
        synthesizedArchetype: 'straight_arm_pulldown',
      });
    }
    const isTuck = !hasAny(primaryText, [/\bfull\b/]) && hasAny(primaryText, [/\btuck\b/]);
    const isNegative = hasAny(primaryText, [/\bnegativa/, /\bbajada\b/]);
    const isRaise = hasAny(primaryText, [/\braises?\b/, /\belevacion/]) && !hasAny(primaryText, [/\bprogresivo\b/]);
    const isRow = hasAny(primaryText, [/\brows?\b/, /\bremo/]);
    const isDynamic = isNegative || isRaise || isRow;
    const ringsOnly = hasAny(primaryText, [/\banillas\b/, /\brings\b/]) && !hasAny(primaryText, [/\bbarra\b/]);
    const synthesizedArchetype = isRow
      ? 'front_lever_rows'
      : isNegative
        ? 'front_lever_negatives'
        : isRaise
          ? 'front_lever_raises'
          : isTuck
            ? 'tuck_front_lever'
            : 'front_lever';
    return base({
      posture: 'hanging',
      apparatus: ringsOnly ? 'rings' : 'high_bar',
      modality: isDynamic ? 'dynamic' : 'isometric',
      motionKind: isDynamic ? 'cyclic_rep' : 'isometric',
      armState: isRow ? 'bent_pull' : 'straight_locked',
      legState: isTuck ? 'tucked' : 'straight_extended',
      requiresStraightArms: !isRow,
      isSuspended: true,
      recommendedPattern: isTuck ? 'tuck_front_lever' : 'front_lever',
      synthesizedArchetype,
    });
  }
  // R. Back Lever / Skin the Cat / German Hang
  if (hasAny(primaryText, [/\bback lever\b/, /\bskin the cat\b/, /\bgerman hang\b/])) {
    const isSkinTheCat = hasAny(primaryText, [/\bskin the cat\b/]);
    const ringsPreferred =
      hasAny(primaryText, [/\banillas\b/, /\brings\b/]) ||
      (isSkinTheCat && !hasAny(primaryText, [/\bbarra\b/]) && hasAny(contextText, [/\banillas\b/]));
    return base({
      posture: 'hanging',
      apparatus: ringsPreferred ? 'rings' : 'high_bar',
      modality: isSkinTheCat ? 'dynamic' : 'isometric',
      motionKind: isSkinTheCat ? 'cyclic_rep' : 'isometric',
      armState: 'straight_locked',
      legState: isSkinTheCat ? 'tucked' : 'straight_extended',
      requiresStraightArms: true,
      isSuspended: true,
      recommendedPattern: 'back_lever',
      synthesizedArchetype: isSkinTheCat ? 'skin_the_cat' : 'back_lever',
    });
  }
  // S. Muscle-Up
  if (hasAny(primaryText, [/\bmuscle[\s-]?up\b/])) {
    const ringsOnly = hasAny(primaryText, [/\banillas\b/, /\brings\b/]) && !hasAny(primaryText, [/\bbarra\b/]);
    return base({
      posture: 'hanging',
      apparatus: ringsOnly ? 'rings' : 'high_bar',
      modality: 'transition',
      motionKind: 'two_phase_transition',
      armState: 'bent_pull',
      legState: 'straight_extended',
      isSuspended: true,
      recommendedPattern: 'muscle_up',
      synthesizedArchetype: 'muscle_up',
    });
  }
  // T. Ring Support / RTO Support (frontal view)
  if (hasAny(primaryText, [/\bsoporte en anillas\b/, /\bring support\b/, /\brto\b/])) {
    return base({
      posture: 'support_suspended',
      apparatus: 'rings',
      modality: 'isometric',
      motionKind: 'isometric',
      cameraView: 'front',
      armState: 'straight_locked',
      legState: 'straight_extended',
      requiresStraightArms: true,
      isSuspended: true,
      recommendedPattern: 'ring_support',
      synthesizedArchetype: 'ring_support',
    });
  }
  // U. Pike Push-Up / HSPU
  if (hasAny(primaryText, [/\bpike push/, /\bflexiones en pica\b/, /\bhspu\b/, /\bflexiones en pino\b/])) {
    const isHspu = hasAny(primaryText, [/\bhspu\b/, /\bflexiones en pino\b/]);
    return base({
      posture: 'inverted',
      apparatus: isHspu
        ? 'wall'
        : hasAny(primaryText, [/\bparalelas\b/])
          ? 'parallettes'
          : 'floor_mat',
      modality: 'dynamic',
      motionKind: 'cyclic_rep',
      spineState: isHspu ? 'hollow_posterior_tilt' : 'flexed_pike',
      armState: 'bent_push',
      legState: 'straight_extended',
      isInverted: true,
      recommendedPattern: 'pike_pushup',
      synthesizedArchetype: isHspu ? 'hspu_wall' : 'pike_pushup',
    });
  }
  // V. Handstand / Pino
  if (hasAny(primaryText, [/\bhandstand\b/, /\bpino\b/, /\bvertical de manos\b/, /\bparada de manos\b/])) {
    return base({
      posture: 'inverted',
      apparatus: hasAny(contextText, [/\bpared\b/, /\bwall\b/]) ? 'wall' : 'floor_mat',
      modality: 'isometric',
      motionKind: 'isometric',
      spineState: 'hollow_posterior_tilt',
      armState: 'overhead_extended',
      legState: 'straight_extended',
      requiresStraightArms: true,
      isInverted: true,
      recommendedPattern: 'handstand',
      synthesizedArchetype: 'handstand',
    });
  }
  // W. Hollow Body Family (Full, Arms Side, Tuck, One-Leg, Rocks)
  const isSupineLumbarMatch =
    allowSupineLumbarFallback &&
    hasAny(primaryText, [/\bboca arriba\b/, /\bsupino\b/]) &&
    hasAny(primaryText, [/\blumbar pegada al suelo\b/, /\bzona lumbar pegada\b/, /\bespalda baja pegada\b/, /\bpegada al suelo\b/, /\bcurva hueca\b/]);
  if (hasAny(primaryText, [/\bhollow\b/, /\bposicion hueca\b/, /\bplancha hueca\b/]) || isSupineLumbarMatch) {
    const isRocks = hasAny(primaryText, [/\brock/, /\bbalanceo\b/, /\bmecerse\b/]);
    const isTuck = hasAny(primaryText, [/\btuck\b/, /\brodillas\b/, /\bagrupad/]);
    const isOneLeg = hasAny(primaryText, [/\buna pierna\b/, /\bone[\s-]?leg\b/]);
    const isArmsSide = hasAny(primaryText, [/\bcostado\b/, /\bjunto al cuerpo\b/, /\barms side\b/, /\bbrazos abajo\b/]);

    if (isRocks) {
      return base({
        posture: 'supine_floor',
        apparatus: 'floor_mat',
        modality: 'dynamic',
        motionKind: 'oscillation',
        spineState: 'hollow_posterior_tilt',
        armState: 'overhead_extended',
        legState: 'straight_extended',
        requiresStraightArms: true,
        requiresLumbarFloorContact: true,
        recommendedPattern: 'hollow_rocks',
        synthesizedArchetype: 'hollow_rocks',
      });
    }
    if (isTuck) {
      return base({
        posture: 'supine_floor',
        apparatus: 'floor_mat',
        modality: 'isometric',
        motionKind: 'isometric',
        spineState: 'hollow_posterior_tilt',
        armState: isArmsSide ? 'by_sides' : 'overhead_extended',
        legState: 'tucked',
        requiresLumbarFloorContact: true,
        recommendedPattern: 'tuck_hollow_hold',
        synthesizedArchetype: 'tuck_hollow_hold',
      });
    }
    if (isOneLeg) {
      return base({
        posture: 'supine_floor',
        apparatus: 'floor_mat',
        modality: 'isometric',
        motionKind: 'isometric',
        spineState: 'hollow_posterior_tilt',
        armState: isArmsSide ? 'by_sides' : 'overhead_extended',
        legState: 'one_leg_extended',
        isUnilateral: true,
        requiresLumbarFloorContact: true,
        recommendedPattern: 'one_leg_hollow_hold',
        synthesizedArchetype: 'one_leg_hollow_hold',
      });
    }
    if (isArmsSide) {
      return base({
        posture: 'supine_floor',
        apparatus: 'floor_mat',
        modality: 'isometric',
        motionKind: 'isometric',
        spineState: 'hollow_posterior_tilt',
        armState: 'by_sides',
        legState: 'straight_extended',
        requiresStraightArms: true,
        requiresLumbarFloorContact: true,
        recommendedPattern: 'hollow_hold_arms_side',
        synthesizedArchetype: 'hollow_hold_arms_side',
      });
    }
    return base({
      posture: 'supine_floor',
      apparatus: 'floor_mat',
      modality: 'isometric',
      motionKind: 'isometric',
      spineState: 'hollow_posterior_tilt',
      armState: 'overhead_extended',
      legState: 'straight_extended',
      requiresStraightArms: true,
      requiresLumbarFloorContact: true,
      recommendedPattern: 'hollow_hold',
      synthesizedArchetype: 'hollow_hold',
    });
  }
  // X. Tap Swing / Kip / Giro gigante
  if (hasAny(primaryText, [/\btap swing/, /\bkip\b/, /\bgiro gigante\b/])) {
    return base({
      posture: 'hanging',
      apparatus: 'high_bar',
      modality: 'dynamic',
      motionKind: 'oscillation',
      armState: 'overhead_extended',
      legState: 'straight_extended',
      requiresStraightArms: true,
      isSuspended: true,
      recommendedPattern: 'tap_swing',
      synthesizedArchetype: 'tap_swing',
    });
  }
  // Y. Active Hang / Dead Hang / Colgado pasivo / Scapular Pull-Up
  if (
    hasAny(primaryText, [
      /\bactive hang\b/,
      /\bdead hang\b/,
      /\bcuelgue activo\b/,
      /\bcuelgue pasivo\b/,
      /\bcolgado pasivo\b/,
      /\bcolgado activo\b/,
      /\bcolgarse\b/,
      /\bdominadas escapulares\b/,
      /\btraccion escapular\b/,
    ])
  ) {
    const isDynamicScap = hasAny(primaryText, [/\bdominadas escapulares\b/, /\btraccion escapular\b/]);
    return base({
      posture: 'hanging',
      apparatus: 'high_bar',
      modality: isDynamicScap ? 'dynamic' : 'isometric',
      motionKind: isDynamicScap ? 'cyclic_rep' : 'isometric',
      armState: 'overhead_extended',
      legState: 'straight_extended',
      requiresStraightArms: true,
      isSuspended: true,
      recommendedPattern: 'active_hang',
      synthesizedArchetype: 'active_hang',
    });
  }
  // Z. Pommel Support & Additional Artistic Gymnastics Elements
  if (hasAny(primaryText, [/\bcaballo con arcos\b/, /\bpommel\b/, /\bcirculos en hongo\b/, /\bpotro\b/])) {
    return base({
      posture: 'support_suspended',
      apparatus: 'parallettes',
      modality: 'dynamic',
      motionKind: 'oscillation',
      cameraView: 'front',
      armState: 'straight_locked',
      legState: 'straight_extended',
      requiresStraightArms: true,
      recommendedPattern: 'pommel_support',
      synthesizedArchetype: 'pommel_support',
    });
  }
  if (hasAny(primaryText, [/\brueda lateral\b/, /\bcartwheel\b/])) {
    return base({
      posture: 'inverted',
      apparatus: 'floor_mat',
      modality: 'transition',
      motionKind: 'two_phase_transition',
      cameraView: 'front',
      armState: 'overhead_extended',
      legState: 'straddle',
      requiresStraightArms: true,
      isInverted: true,
      synthesizedArchetype: 'cartwheel',
    });
  }
  if (hasAny(primaryText, [/\brodada adelante\b/, /\bforward roll\b/, /\bvoltereta\b/])) {
    return base({
      posture: 'quadruped',
      apparatus: 'floor_mat',
      modality: 'transition',
      motionKind: 'two_phase_transition',
      spineState: 'flexed_pike',
      armState: 'bent_push',
      legState: 'tucked',
      synthesizedArchetype: 'forward_roll',
    });
  }
  if (hasAny(primaryText, [/\brondada\b/, /\bflic[\s-]?flac\b/, /\bback handspring\b/])) {
    return base({
      posture: 'inverted',
      apparatus: 'floor_mat',
      modality: 'transition',
      motionKind: 'explosive_plyo',
      spineState: 'arched_extended',
      armState: 'overhead_extended',
      legState: 'straight_extended',
      isInverted: true,
      synthesizedArchetype: 'back_handspring',
    });
  }
  if (hasAny(primaryText, [/\bequilibrio en la viga\b/, /\bviga\b/, /\bbalance beam\b/])) {
    return base({
      posture: 'upright',
      apparatus: 'box',
      modality: 'isometric',
      motionKind: 'isometric',
      cameraView: 'front',
      armState: 'lateral_abduct',
      legState: 'calf_plantar',
      synthesizedArchetype: 'balance_beam',
    });
  }

  // AA. Conditioning, HIIT, Endurance, Cardio & CrossFit Specifics
  if (hasAny(primaryText, [/\bburpees?\b/, /\bdevil press\b/])) {
    return base({
      posture: 'prone_floor',
      apparatus: 'floor_mat',
      modality: 'transition',
      motionKind: 'two_phase_transition',
      armState: 'bent_push',
      legState: 'squat_bend',
      synthesizedArchetype: 'burpee',
    });
  }
  if (hasAny(primaryText, [/\bmountain climber/, /\bescaladores\b/])) {
    return base({
      posture: 'prone_floor',
      apparatus: 'floor_mat',
      modality: 'dynamic',
      motionKind: 'alternating_limb',
      armState: 'front_support',
      legState: 'alternating_drive',
      requiresStraightArms: true,
      synthesizedArchetype: 'mountain_climbers',
    });
  }
  if (hasAny(primaryText, [/\bjumping jack/, /\bsaltos de tijera\b/])) {
    return base({
      posture: 'upright',
      apparatus: 'floor_mat',
      modality: 'dynamic',
      motionKind: 'explosive_plyo',
      cameraView: 'front',
      armState: 'lateral_abduct',
      legState: 'straddle',
      synthesizedArchetype: 'jumping_jacks',
    });
  }
  if (hasAny(primaryText, [/\bcuerdas? de batalla\b/, /\bbattle rope/])) {
    return base({
      posture: 'upright',
      apparatus: 'cable',
      modality: 'dynamic',
      motionKind: 'alternating_limb',
      armState: 'alternating_swing',
      legState: 'squat_bend',
      synthesizedArchetype: 'battle_ropes',
    });
  }
  if (hasAny(primaryText, [/\bski erg\b/, /\bergometro de esqui\b/])) {
    return base({
      posture: 'upright',
      apparatus: 'ergometer',
      modality: 'dynamic',
      motionKind: 'cyclic_rep',
      armState: 'overhead_extended',
      legState: 'squat_bend',
      synthesizedArchetype: 'ski_erg',
    });
  }
  if (hasAny(primaryText, [/\bescaladora\b/, /\bescaleras\b/, /\bstair\b/])) {
    return base({
      posture: 'upright',
      apparatus: 'ergometer',
      modality: 'dynamic',
      motionKind: 'alternating_limb',
      armState: 'front_support',
      legState: 'alternating_drive',
      synthesizedArchetype: 'stair_climber',
    });
  }
  if (hasAny(primaryText, [/\beliptica\b/, /\belliptical\b/])) {
    return base({
      posture: 'upright',
      apparatus: 'ergometer',
      modality: 'dynamic',
      motionKind: 'alternating_limb',
      armState: 'alternating_swing',
      legState: 'alternating_drive',
      synthesizedArchetype: 'elliptical',
    });
  }
  if (hasAny(primaryText, [/\bremo ergometro\b/, /\bconcept2\b/, /\browing erg\b/, /\bpasadas de remo\b/, /\bremo\b.*\b\d+\s*m\b/])) {
    return base({
      posture: 'seated',
      apparatus: 'ergometer',
      modality: 'dynamic',
      motionKind: 'cyclic_rep',
      armState: 'bent_pull',
      legState: 'squat_bend',
      synthesizedArchetype: 'rowing_erg',
    });
  }
  if (hasAny(primaryText, [/\bciclismo\b/, /\bbicicleta\b/, /\bspinning\b/, /\bsprints en bicicleta\b/])) {
    return base({
      posture: 'seated',
      apparatus: 'ergometer',
      modality: 'dynamic',
      motionKind: 'alternating_limb',
      armState: 'front_support',
      legState: 'alternating_drive',
      synthesizedArchetype: 'cycling',
    });
  }
  if (hasAny(primaryText, [/\bnatacion\b/, /\bcrol\b/, /\bswim/])) {
    return base({
      posture: 'prone_floor',
      apparatus: 'floor_mat',
      modality: 'dynamic',
      motionKind: 'alternating_limb',
      armState: 'alternating_swing',
      legState: 'alternating_drive',
      synthesizedArchetype: 'swimming',
    });
  }
  if (hasAny(primaryText, [/\bsubida de cuerda\b/, /\brope climb\b/])) {
    return base({
      posture: 'hanging',
      apparatus: 'vertical_pole',
      modality: 'dynamic',
      motionKind: 'alternating_limb',
      armState: 'bent_pull',
      legState: 'tucked',
      isSuspended: true,
      synthesizedArchetype: 'rope_climb',
    });
  }
  if (hasAny(primaryText, [/\bturkish get[\s-]?up\b/, /\blevantamiento turco\b/])) {
    return base({
      posture: 'supine_floor',
      apparatus: 'kettlebell',
      modality: 'transition',
      motionKind: 'two_phase_transition',
      armState: 'overhead_press',
      legState: 'split_lunge',
      isUnilateral: true,
      synthesizedArchetype: 'turkish_getup',
    });
  }
  if (hasAny(primaryText, [/\bwall ball\b/])) {
    return base({
      posture: 'upright',
      apparatus: 'wall',
      modality: 'transition',
      motionKind: 'two_phase_transition',
      armState: 'overhead_press',
      legState: 'squat_bend',
      synthesizedArchetype: 'wall_ball',
    });
  }
  if (hasAny(primaryText, [/\bthruster\b/])) {
    return base({
      posture: 'upright',
      apparatus: hasAny(contextText, [/\bmancuerna/]) ? 'dumbbells' : 'barbell',
      modality: 'transition',
      motionKind: 'two_phase_transition',
      armState: 'overhead_press',
      legState: 'squat_bend',
      synthesizedArchetype: 'thruster',
    });
  }
  if (hasAny(primaryText, [/\btabata\b/, /\bcircuito de estaciones\b/])) {
    return base({
      posture: 'upright',
      apparatus: 'floor_mat',
      modality: 'dynamic',
      motionKind: 'explosive_plyo',
      armState: 'alternating_swing',
      legState: 'alternating_drive',
      synthesizedArchetype: 'hiit_interval_drill',
    });
  }
  if (hasAny(primaryText, [/\ba[\s-]?skip\b/, /\bb[\s-]?skip\b/, /\bskipping\b/])) {
    return base({
      posture: 'upright',
      apparatus: 'floor_mat',
      modality: 'dynamic',
      motionKind: 'alternating_limb',
      armState: 'alternating_swing',
      legState: 'alternating_drive',
      recommendedPattern: 'cardio_run',
      synthesizedArchetype: 'running_drill',
    });
  }
  if (hasAny(primaryText, [/\bcomba\b/, /\bcuerda de saltar\b/, /\bdouble under\b/, /\bdoble salto de cuerda\b/])) {
    return base({
      posture: 'upright',
      apparatus: 'floor_mat',
      modality: 'dynamic',
      motionKind: 'explosive_plyo',
      armState: 'by_sides',
      legState: 'calf_plantar',
      recommendedPattern: 'jump_plyo',
      synthesizedArchetype: 'jump_rope',
    });
  }

  // AB. Sports Performance, Mobility, Rehab & Plyometrics Specifics
  if (hasAny(primaryText, [/\bflexion(es)? pliometrica/, /\bclap push[\s-]?up\b/])) {
    return base({
      posture: 'prone_floor',
      apparatus: 'floor_mat',
      modality: 'dynamic',
      motionKind: 'explosive_plyo',
      armState: 'bent_push',
      legState: 'straight_extended',
      synthesizedArchetype: 'plyo_pushup',
    });
  }
  if (hasAny(primaryText, [/\bbalon medicinal\b/, /\bmed[\s-]?ball\b/])) {
    const isRotational = hasAny(primaryText, [/\brotacional\b/, /\brotational\b/]);
    return base({
      posture: 'upright',
      apparatus: 'floor_mat',
      modality: 'dynamic',
      motionKind: 'explosive_plyo',
      cameraView: isRotational ? 'front' : 'side',
      armState: isRotational ? 'forward_press' : 'overhead_press',
      legState: 'squat_bend',
      synthesizedArchetype: 'med_ball_throw',
    });
  }
  if (hasAny(primaryText, [/\bskater\b/, /\bsaltos laterales\b/])) {
    return base({
      posture: 'upright',
      apparatus: 'floor_mat',
      modality: 'dynamic',
      motionKind: 'explosive_plyo',
      cameraView: 'front',
      armState: 'alternating_swing',
      legState: 'split_lunge',
      isUnilateral: true,
      synthesizedArchetype: 'skater_jump',
    });
  }
  if (hasAny(primaryText, [/\bshot put\b/, /\blanzamiento de peso\b/])) {
    return base({
      posture: 'upright',
      apparatus: 'floor_mat',
      modality: 'dynamic',
      motionKind: 'explosive_plyo',
      armState: 'overhead_press',
      legState: 'split_lunge',
      isUnilateral: true,
      synthesizedArchetype: 'shot_put',
    });
  }
  if (hasAny(primaryText, [/\bcambios de direccion\b/, /\bescalera de coordinacion\b/, /\bshuttle\b/, /\bagility\b/])) {
    return base({
      posture: 'upright',
      apparatus: 'floor_mat',
      modality: 'dynamic',
      motionKind: 'alternating_limb',
      cameraView: 'front',
      armState: 'alternating_swing',
      legState: 'alternating_drive',
      recommendedPattern: 'cardio_run',
      synthesizedArchetype: 'agility_drill',
    });
  }
  if (hasAny(primaryText, [/\brotacion con landmine\b/, /\blandmine rotation\b/, /\blandmine twist\b/])) {
    return base({
      posture: 'upright',
      apparatus: 'barbell',
      modality: 'dynamic',
      motionKind: 'cyclic_rep',
      cameraView: 'front',
      armState: 'forward_press',
      legState: 'squat_bend',
      synthesizedArchetype: 'landmine_rotation',
    });
  }
  if (hasAny(primaryText, [/\btibial/])) {
    return base({
      posture: 'upright',
      apparatus: 'wall',
      modality: 'dynamic',
      motionKind: 'cyclic_rep',
      armState: 'by_sides',
      legState: 'calf_plantar',
      synthesizedArchetype: 'tibialis_raise',
    });
  }
  if (hasAny(primaryText, [/\bytw\b/])) {
    return base({
      posture: 'prone_floor',
      apparatus: 'dumbbells',
      modality: 'dynamic',
      motionKind: 'cyclic_rep',
      cameraView: 'front',
      armState: 'lateral_abduct',
      legState: 'straight_extended',
      synthesizedArchetype: 'ytw_shoulders',
    });
  }
  if (hasAny(primaryText, [/\brotacion externa\b/])) {
    return base({
      posture: 'upright',
      apparatus: 'cable',
      modality: 'dynamic',
      motionKind: 'cyclic_rep',
      cameraView: 'front',
      armState: 'elbow_curl',
      legState: 'straight_extended',
      isUnilateral: true,
      synthesizedArchetype: 'external_rotation',
    });
  }
  if (hasAny(primaryText, [/\bhip airplane\b/])) {
    return base({
      posture: 'hinged',
      apparatus: 'floor_mat',
      modality: 'dynamic',
      motionKind: 'cyclic_rep',
      armState: 'lateral_abduct',
      legState: 'one_leg_extended',
      isUnilateral: true,
      synthesizedArchetype: 'hip_airplane',
    });
  }
  if (
    hasAny(primaryText, [/\bmovilidad de tobillo\b/, /\brodilla a la pared\b/]) ||
    (hasAny(primaryText, [/\bdorsiflexion\b/]) &&
      !hasAny(contextText, [/\bde pie\b/, /\bsentado\b/, /\bcajon\b/, /\bplataforma\b/]))
  ) {
    return base({
      posture: 'quadruped',
      apparatus: 'wall',
      modality: 'dynamic',
      motionKind: 'cyclic_rep',
      armState: 'forward_press',
      legState: 'split_lunge',
      synthesizedArchetype: 'ankle_mobility_wall',
    });
  }
  if (hasAny(primaryText, [/\brotacion toracica\b/])) {
    return base({
      posture: 'quadruped',
      apparatus: 'floor_mat',
      modality: 'dynamic',
      motionKind: 'cyclic_rep',
      armState: 'lateral_abduct',
      legState: 'tucked',
      synthesizedArchetype: 'thoracic_rotation',
    });
  }
  if (hasAny(primaryText, [/\bbebe feliz\b/, /\bhappy baby\b/])) {
    return base({
      posture: 'supine_floor',
      apparatus: 'floor_mat',
      modality: 'isometric',
      motionKind: 'isometric',
      spineState: 'hollow_posterior_tilt',
      armState: 'overhead_extended',
      legState: 'tucked',
      requiresLumbarFloorContact: true,
      synthesizedArchetype: 'happy_baby_stretch',
    });
  }
  if (hasAny(primaryText, [/\bentrenamiento de cuello\b/, /\bcuello\b/, /\bneck\b/])) {
    return base({
      posture: 'seated',
      apparatus: 'cable',
      modality: 'dynamic',
      motionKind: 'cyclic_rep',
      armState: 'by_sides',
      legState: 'squat_bend',
      synthesizedArchetype: 'neck_training',
    });
  }

  // AC. Strongman & Olympic Weightlifting Specifics
  if (hasAny(primaryText, [/\bacarreo con yugo\b/, /\byugo\b/, /\byoke\b/])) {
    return base({
      posture: 'upright',
      apparatus: 'barbell',
      modality: 'dynamic',
      motionKind: 'alternating_limb',
      armState: 'front_support',
      legState: 'alternating_drive',
      synthesizedArchetype: 'yoke_carry',
    });
  }
  if (hasAny(primaryText, [/\bpress de tronco\b/, /\blog press\b/])) {
    return base({
      posture: 'upright',
      apparatus: 'barbell',
      modality: 'dynamic',
      motionKind: 'cyclic_rep',
      armState: 'overhead_press',
      legState: 'straight_extended',
      recommendedPattern: 'overhead_press',
      synthesizedArchetype: 'log_press',
    });
  }
  if (hasAny(primaryText, [/\barrastre de neumatico\b/, /\bneumatico\b/, /\btire drag\b/, /\bsled drag\b/])) {
    return base({
      posture: 'upright',
      apparatus: 'box',
      modality: 'dynamic',
      motionKind: 'alternating_limb',
      armState: 'bent_pull',
      legState: 'alternating_drive',
      synthesizedArchetype: 'sled_drag',
    });
  }
  if (hasAny(primaryText, [/\bbolsa de arena\b/, /\bsandbag\b/])) {
    return base({
      posture: 'hinged',
      apparatus: 'floor_mat',
      modality: 'transition',
      motionKind: 'two_phase_transition',
      armState: 'bent_pull',
      legState: 'squat_bend',
      synthesizedArchetype: 'sandbag_shoulder',
    });
  }
  if (hasAny(primaryText, [/\batlas stone\b/, /\blevantamiento de piedra\b/])) {
    return base({
      posture: 'hinged',
      apparatus: 'box',
      modality: 'transition',
      motionKind: 'two_phase_transition',
      armState: 'bent_pull',
      legState: 'squat_bend',
      synthesizedArchetype: 'atlas_stone',
    });
  }
  if (hasAny(primaryText, [/\btrineo\b/, /\bsled\b/])) {
    return base({
      posture: 'upright',
      apparatus: 'box',
      modality: 'dynamic',
      motionKind: 'alternating_limb',
      armState: 'forward_press',
      legState: 'alternating_drive',
      synthesizedArchetype: 'sled_push',
    });
  }
  if (hasAny(primaryText, [/\barrancada\b/, /\bsnatch\b/])) {
    return base({
      posture: 'hinged',
      apparatus: 'barbell',
      modality: 'transition',
      motionKind: 'two_phase_transition',
      armState: 'overhead_press',
      legState: 'squat_bend',
      recommendedPattern: 'olympic_lift',
      synthesizedArchetype: 'snatch',
    });
  }
  if (hasAny(primaryText, [/\bcargada\b/, /\bclean\b/])) {
    return base({
      posture: 'hinged',
      apparatus: 'barbell',
      modality: 'transition',
      motionKind: 'two_phase_transition',
      armState: 'front_support',
      legState: 'squat_bend',
      recommendedPattern: 'olympic_lift',
      synthesizedArchetype: 'clean_lift',
    });
  }
  if (hasAny(primaryText, [/\benvion\b/, /\bjerk\b/])) {
    return base({
      posture: 'upright',
      apparatus: 'barbell',
      modality: 'transition',
      motionKind: 'two_phase_transition',
      armState: 'overhead_press',
      legState: 'split_lunge',
      recommendedPattern: 'olympic_lift',
      synthesizedArchetype: 'split_jerk',
    });
  }

  // AD. Strength & Hypertrophy Specifics
  if (hasAny(primaryText, [/\bpress convergente\b/, /\bpress de pecho en maquina\b/, /\bchest press\b/])) {
    return base({
      posture: 'seated',
      apparatus: 'machine',
      modality: 'dynamic',
      motionKind: 'cyclic_rep',
      armState: 'forward_press',
      legState: 'squat_bend',
      recommendedPattern: 'bench_press',
      synthesizedArchetype: 'chest_press_machine',
    });
  }
  if (hasAny(primaryText, [/\babduccion de cadera\b/, /\baduccion de cadera\b/, /\bhip abduction\b/])) {
    return base({
      posture: 'seated',
      apparatus: 'machine',
      modality: 'dynamic',
      motionKind: 'cyclic_rep',
      cameraView: 'front',
      armState: 'by_sides',
      legState: 'straddle',
      synthesizedArchetype: 'hip_abduction',
    });
  }
  if (hasAny(primaryText, [/\bpullover\b/])) {
    const isCable = hasAny(contextText, [/\bpolea\b/, /\bcable\b/, /\bbanda\b/]);
    return base({
      posture: isCable ? 'hinged' : 'supine_bench',
      apparatus: isCable ? 'cable' : 'bench',
      modality: 'dynamic',
      motionKind: 'cyclic_rep',
      armState: 'overhead_extended',
      legState: 'squat_bend',
      requiresStraightArms: isCable,
      synthesizedArchetype: isCable ? 'straight_arm_pulldown' : 'dumbbell_pullover',
    });
  }
  if (hasAny(primaryText, [/\bcurl femoral\b/, /\bcurl nordico\b/, /\bnordic\b/, /\bleg curl\b/])) {
    const isNordic = hasAny(primaryText, [/\bnordic/]);
    const isSeated = hasAny(primaryText, [/\bsentado\b/, /\bseated\b/]) && !hasAny(primaryText, [/\btumbado\b/]);
    return base({
      posture: isNordic ? 'quadruped' : isSeated ? 'seated' : 'prone_floor',
      apparatus: isNordic ? 'floor_mat' : 'machine',
      modality: 'dynamic',
      motionKind: 'cyclic_rep',
      armState: isSeated ? 'by_sides' : 'front_support',
      legState: 'knee_curl',
      recommendedPattern: 'leg_curl',
      synthesizedArchetype: isNordic ? 'nordic_curl' : isSeated ? 'seated_leg_curl' : 'leg_curl',
    });
  }
  if (hasAny(primaryText, [/\bextension de cuadriceps\b/, /\bleg extension\b/])) {
    return base({
      posture: 'seated',
      apparatus: 'machine',
      modality: 'dynamic',
      motionKind: 'cyclic_rep',
      armState: 'by_sides',
      legState: 'knee_extend',
      synthesizedArchetype: 'leg_extension',
    });
  }
  if (hasAny(primaryText, [/\belevacion de talones\b/, /\bcalf raise\b/, /\bgemelo/, /\bsoleo\b/])) {
    const isSeated = hasAny(primaryText, [/\bsentado\b/, /\bseated\b/]);
    return base({
      posture: isSeated ? 'seated' : 'upright',
      apparatus: isSeated ? 'machine' : 'floor_mat',
      modality: 'dynamic',
      motionKind: 'cyclic_rep',
      armState: 'by_sides',
      legState: 'calf_plantar',
      synthesizedArchetype: isSeated ? 'seated_calf_raise' : 'calf_raise',
    });
  }
  if (hasAny(primaryText, [/\baperturas con mancuernas\b/, /\bcruces? de poleas\b/, /\bcruces? de pecho\b/, /\bcable fly\b/, /\bchest fly\b/])) {
    const isCable = hasAny(primaryText, [/\bpolea\b/, /\bcable\b/, /\bcruces?\b/]);
    return base({
      posture: isCable ? 'upright' : 'supine_bench',
      apparatus: isCable ? 'cable' : 'bench',
      modality: 'dynamic',
      motionKind: 'cyclic_rep',
      cameraView: 'front',
      armState: 'chest_fly',
      legState: 'straight_extended',
      synthesizedArchetype: isCable ? 'cable_fly' : 'dumbbell_fly',
    });
  }
  if (hasAny(primaryText, [/\bpajaros\b/, /\baperturas inversas\b/, /\breverse fly\b/])) {
    return base({
      posture: 'hinged',
      apparatus: 'dumbbells',
      modality: 'dynamic',
      motionKind: 'cyclic_rep',
      cameraView: 'front',
      armState: 'lateral_abduct',
      legState: 'squat_bend',
      synthesizedArchetype: 'reverse_fly',
    });
  }
  if (hasAny(primaryText, [/\bpaseo del granjero\b/, /\bfarmer/, /\bcarry\b/])) {
    return base({
      posture: 'upright',
      apparatus: 'dumbbells',
      modality: 'dynamic',
      motionKind: 'alternating_limb',
      armState: 'by_sides',
      legState: 'alternating_drive',
      synthesizedArchetype: 'farmers_walk',
    });
  }
  if (hasAny(primaryText, [/\bencogimientos de trapecio\b/, /\bshrugs\b/])) {
    return base({
      posture: 'upright',
      apparatus: 'dumbbells',
      modality: 'dynamic',
      motionKind: 'cyclic_rep',
      cameraView: 'front',
      armState: 'by_sides',
      legState: 'straight_extended',
      requiresStraightArms: true,
      synthesizedArchetype: 'shrugs',
    });
  }
  if (hasAny(primaryText, [/\bpallof\b/, /\bantirotacion\b/])) {
    return base({
      posture: 'upright',
      apparatus: 'cable',
      modality: 'dynamic',
      motionKind: 'cyclic_rep',
      cameraView: 'front',
      armState: 'forward_press',
      legState: 'squat_bend',
      recommendedPattern: 'pallof_press',
      synthesizedArchetype: 'pallof_press',
    });
  }
  if (hasAny(primaryText, [/\bswing con kettlebell\b/, /\bkettlebell swing\b/])) {
    return base({
      posture: 'hinged',
      apparatus: 'kettlebell',
      modality: 'dynamic',
      motionKind: 'cyclic_rep',
      armState: 'straight_arm_raise',
      legState: 'straight_extended',
      requiresStraightArms: true,
      recommendedPattern: 'kettlebell_swing',
      synthesizedArchetype: 'kettlebell_swing',
    });
  }
  if (hasAny(primaryText, [/\belevaciones laterales\b/, /\blateral raise\b/])) {
    return base({
      posture: 'upright',
      apparatus: 'dumbbells',
      modality: 'dynamic',
      motionKind: 'cyclic_rep',
      cameraView: 'front',
      armState: 'lateral_abduct',
      legState: 'straight_extended',
      recommendedPattern: 'lateral_raise',
      synthesizedArchetype: 'lateral_raise',
    });
  }
  if (hasAny(primaryText, [/\bjalon al pecho\b/, /\blat pulldown\b/, /\bjalon en polea\b/])) {
    return base({
      posture: 'seated',
      apparatus: 'cable',
      modality: 'dynamic',
      motionKind: 'cyclic_rep',
      armState: 'bent_pull',
      legState: 'squat_bend',
      recommendedPattern: 'lat_pulldown',
      synthesizedArchetype: 'lat_pulldown',
    });
  }
  if (hasAny(primaryText, [/\bdominada/, /\bpull[\s-]?up\b/, /\bchin[\s-]?up\b/])) {
    return base({
      posture: 'hanging',
      apparatus: 'high_bar',
      modality: 'dynamic',
      motionKind: 'cyclic_rep',
      armState: 'bent_pull',
      legState: 'straight_extended',
      isSuspended: true,
      recommendedPattern: 'pullup_bar',
      synthesizedArchetype: 'pullup_bar',
    });
  }
  if (hasAny(primaryText, [/\bcurl\b/, /\bbiceps\b/]) && !hasAny(primaryText, [/\bfemoral\b/, /\bnordic/])) {
    const isPreacher = hasAny(primaryText, [/\bpredicador\b/, /\bscott\b/, /\bpreacher\b/]);
    const isHammer = hasAny(primaryText, [/\bmartillo\b/, /\bhammer\b/]);
    const isInclineCurl = hasAny(primaryText, [/\binclinado\b/, /\bincline\b/]);
    const isCableCurl = hasAny(primaryText, [/\bpolea\b/, /\bcable\b/]);
    const isBarbellCurl =
      hasAny(primaryText, [/\bbarra\b/, /\bpredicador\b/, /\bscott\b/, /\bbarbell\b/, /\bez\b/]) ||
      (!hasAny(primaryText, [/\bmancuerna/, /\bpolea\b/, /\bcable\b/, /\bmartillo\b/]) &&
        hasAny(contextText, [/\bbarra\b/]));
    return base({
      posture: isPreacher ? 'seated' : isInclineCurl ? 'reclined_bench' : 'upright',
      apparatus: isPreacher
        ? 'bench'
        : isCableCurl
          ? 'cable'
          : isBarbellCurl
            ? 'barbell'
            : 'dumbbells',
      modality: 'dynamic',
      motionKind: 'cyclic_rep',
      armState: 'elbow_curl',
      legState: isPreacher || isInclineCurl ? 'squat_bend' : 'straight_extended',
      recommendedPattern: 'bicep_curl',
      synthesizedArchetype: isPreacher
        ? 'preacher_curl'
        : isHammer
          ? 'hammer_curl'
          : 'bicep_curl',
    });
  }
  if (
    !hasAny(primaryText, [/\bfondos\b/, /\bdip\b/, /\bdips\b/, /\bflexiones\b/, /\bpush[\s-]?up/, /\bpress de banca\b/]) &&
    hasAny(primaryText, [/\bextension de triceps\b/, /\bpress frances\b/, /\brompecraneos\b/, /\bskull[\s-]?crusher\b/, /\btriceps en polea\b/, /\btriceps\b/])
  ) {
    const isFrench = hasAny(primaryText, [/\bfrances\b/, /\brompecraneos\b/, /\bskull[\s-]?crusher\b/, /\btumbado\b/]);
    const isOverheadTriceps = hasAny(primaryText, [/\bsobre cabeza\b/, /\bsobre la cabeza\b/, /\boverhead\b/, /\bcopa\b/, /\btras nuca\b/]);
    const isDumbbellTriceps = hasAny(primaryText, [/\bmancuerna/, /\bcopa\b/]);
    return base({
      posture: isFrench ? 'supine_bench' : 'upright',
      apparatus: isFrench ? 'bench' : isDumbbellTriceps ? 'dumbbells' : 'cable',
      modality: 'dynamic',
      motionKind: 'cyclic_rep',
      armState: isOverheadTriceps ? 'overhead_extended' : 'elbow_extend',
      legState: isFrench ? 'squat_bend' : 'straight_extended',
      recommendedPattern: 'triceps_extension',
      synthesizedArchetype: isFrench
        ? 'french_press'
        : isOverheadTriceps
          ? 'triceps_overhead'
          : 'triceps_extension',
    });
  }
  if (hasAny(primaryText, [/\bpress de banca\b/, /\bpress inclinado\b/, /\bpress declinado\b/, /\bbench press\b/, /\bincline press\b/, /\bdecline press\b/])) {
    const isIncline = hasAny(primaryText, [/\binclinado\b/, /\bincline\b/]);
    const isDecline = hasAny(primaryText, [/\bdeclinado\b/, /\bdecline\b/]);
    return base({
      posture: isIncline ? 'reclined_bench' : 'supine_bench',
      apparatus: 'bench',
      modality: 'dynamic',
      motionKind: 'cyclic_rep',
      armState: 'bent_push',
      legState: 'squat_bend',
      recommendedPattern: 'bench_press',
      synthesizedArchetype: isIncline
        ? 'bench_press_incline'
        : isDecline
          ? 'bench_press_decline'
          : 'bench_press',
    });
  }
  if (hasAny(primaryText, [/\bfondos\b/, /\bdip\b/, /\bdips\b/])) {
    const isBenchDip = hasAny(primaryText, [/\bbanco\b/, /\bbench\b/]) ||
      (!hasAny(primaryText, [/\bparalelas\b/, /\banillas\b/, /\bbarras\b/, /\bbulgar/]) && hasAny(contextText, [/\bbanco\b/]));
    const isRings =
      !isBenchDip &&
      !hasAny(primaryText, [/\bparalelas\b/]) &&
      (hasAny(primaryText, [/\banillas\b/, /\brings\b/, /\bbulgar/]) ||
        (!hasAny(contextText, [/\bparalelas\b/]) && hasAny(contextText, [/\banillas\b/])));
    const apparatus: BiomechanicalApparatus = isBenchDip ? 'bench' : isRings ? 'rings' : 'parallettes';
    return base({
      posture: isBenchDip ? 'seated' : 'support_suspended',
      apparatus,
      modality: 'dynamic',
      motionKind: 'cyclic_rep',
      cameraView: isRings ? 'front' : 'side',
      armState: 'bent_push',
      legState: 'straight_extended',
      isSuspended: !isBenchDip,
      recommendedPattern: 'dip_bars',
      synthesizedArchetype: isBenchDip ? 'bench_dips' : isRings ? 'dip_rings' : 'dip_bars',
    });
  }
  if (hasAny(primaryText, [/\bflexiones\b/, /\bpush[\s-]?up/, /\blagartija/])) {
    const isInclinePushup = hasAny(primaryText, [/\binclinada/, /\bincline\b/]);
    const isDeclinePushup = hasAny(primaryText, [/\bdeclinada/, /\bdecline\b/]);
    const isDiamondPushup = hasAny(primaryText, [/\bdiamante\b/, /\bdiamond\b/]);
    const isArcherPushup = hasAny(primaryText, [/\barquera/, /\barcher\b/]);
    return base({
      posture: 'prone_floor',
      apparatus: isInclinePushup || isDeclinePushup ? 'bench' : 'floor_mat',
      modality: 'dynamic',
      motionKind: 'cyclic_rep',
      cameraView: isArcherPushup ? 'front' : 'side',
      armState: 'bent_push',
      legState: 'straight_extended',
      isUnilateral: isArcherPushup,
      recommendedPattern: 'pushup',
      synthesizedArchetype: isInclinePushup
        ? 'pushup_incline'
        : isDeclinePushup
          ? 'pushup_decline'
          : isDiamondPushup
            ? 'pushup_diamond'
            : isArcherPushup
              ? 'pushup_archer'
              : 'pushup',
    });
  }
  if (hasAny(primaryText, [/\bpress militar\b/, /\bpress de hombros\b/, /\boverhead press\b/, /\bpush press\b/, /\bpress landmine\b/, /\bpress arnold\b/])) {
    const isLandmine = hasAny(primaryText, [/\blandmine\b/]);
    const isSeatedPress = hasAny(primaryText, [/\bsentado\b/, /\bseated\b/]);
    const isDumbbellPress =
      hasAny(primaryText, [/\bmancuerna/, /\barnold\b/]) ||
      (!hasAny(primaryText, [/\bbarra\b/, /\blandmine\b/, /\bmilitar\b/]) && hasAny(contextText, [/\bmancuerna/]));
    return base({
      posture: isSeatedPress ? 'seated' : 'upright',
      apparatus: isLandmine ? 'barbell' : isDumbbellPress ? 'dumbbells' : 'barbell',
      modality: 'dynamic',
      motionKind: 'cyclic_rep',
      armState: isLandmine ? 'forward_press' : 'overhead_press',
      legState: isSeatedPress ? 'squat_bend' : 'straight_extended',
      isUnilateral: isLandmine,
      recommendedPattern: 'overhead_press',
      synthesizedArchetype: isLandmine
        ? 'landmine_press'
        : isSeatedPress
          ? 'overhead_press_seated'
          : 'overhead_press',
    });
  }
  if (hasAny(primaryText, [/\bface pull\b/])) {
    return base({
      posture: 'upright',
      apparatus: 'cable',
      modality: 'dynamic',
      motionKind: 'cyclic_rep',
      armState: 'bent_pull',
      legState: 'straight_extended',
      recommendedPattern: 'row_pull',
      synthesizedArchetype: 'face_pull',
    });
  }
  if (hasAny(primaryText, [/\bremo australiano\b/, /\bremo invertido\b/, /\binverted row\b/, /\baustralian\b/])) {
    const isRings = hasAny(primaryText, [/\banillas\b/, /\brings\b/]) || hasAny(contextText, [/\banillas\b/]);
    return base({
      posture: 'supine_bench',
      apparatus: isRings ? 'rings' : 'high_bar',
      modality: 'dynamic',
      motionKind: 'cyclic_rep',
      armState: 'bent_pull',
      legState: 'straight_extended',
      isSuspended: true,
      recommendedPattern: 'row_pull',
      synthesizedArchetype: isRings ? 'inverted_row_rings' : 'inverted_row',
    });
  }
  if (hasAny(primaryText, [/\bremo\b/, /\brow\b/])) {
    const isSeatedCable = hasAny(primaryText, [/\bpolea\b/, /\bcable\b/, /\bsentado\b/, /\bseated\b/]);
    const isOneArmDb =
      hasAny(primaryText, [/\bunilateral\b/, /\buna mano\b/, /\bmancuerna/, /\bapoyado\b/]) &&
      !isSeatedCable;
    const isBarbellPrimary = hasAny(primaryText, [/\bbarra\b/, /\bpendlay\b/, /\byates\b/, /\bt[\s-]?bar\b/, /\bbarbell\b/]);
    const apparatus: BiomechanicalApparatus = isSeatedCable
      ? 'cable'
      : isOneArmDb
        ? 'dumbbells'
        : isBarbellPrimary
          ? 'barbell'
          : hasAny(contextText, [/\bbarra\b/])
            ? 'barbell'
            : hasAny(contextText, [/\bmancuerna/])
              ? 'dumbbells'
              : 'cable';
    return base({
      posture: isSeatedCable ? 'seated' : 'hinged',
      apparatus,
      modality: 'dynamic',
      motionKind: 'cyclic_rep',
      armState: 'bent_pull',
      legState: 'squat_bend',
      isUnilateral: isOneArmDb,
      recommendedPattern: 'row_pull',
      synthesizedArchetype: isSeatedCable
        ? 'seated_cable_row'
        : isOneArmDb
          ? 'one_arm_db_row'
          : 'barbell_row',
    });
  }
  if (hasAny(primaryText, [/\bpeso muerto\b/, /\bdeadlift\b/, /\brdl\b/, /\bbisagra de cadera\b/, /\bbuenos dias\b/])) {
    const isHexBar = hasAny(primaryText, [/\bhexagonal\b/, /\btrap bar\b/, /\bhex bar\b/]);
    const isSumo = hasAny(primaryText, [/\bsumo\b/]);
    const isRdl = hasAny(primaryText, [/\brumano\b/, /\brdl\b/, /\bpiernas rigidas\b/, /\bstiff\b/]);
    const isDumbbellPrimary = hasAny(primaryText, [/\bmancuerna/, /\bkettlebell\b/]);
    const isBarbellPrimary = hasAny(primaryText, [/\bbarra\b/, /\bconvencional\b/, /\bsumo\b/, /\bhexagonal\b/, /\btrap bar\b/, /\bbarbell\b/]);
    const apparatus: BiomechanicalApparatus = isHexBar || isBarbellPrimary
      ? 'barbell'
      : isDumbbellPrimary
        ? 'dumbbells'
        : 'barbell';
    return base({
      posture: 'hinged',
      apparatus,
      modality: 'dynamic',
      motionKind: 'cyclic_rep',
      cameraView: isSumo ? 'front' : 'side',
      armState: 'straight_locked',
      legState: isSumo ? 'straddle' : 'straight_extended',
      requiresStraightArms: true,
      recommendedPattern: 'deadlift_hinge',
      synthesizedArchetype: isHexBar
        ? 'hex_bar_deadlift'
        : isSumo
          ? 'sumo_deadlift'
          : isRdl
            ? 'rdl_hinge'
            : 'deadlift_hinge',
    });
  }
  if (hasAny(primaryText, [/\bzancada/, /\blunge\b/, /\bsentadilla bulgara\b/, /\bbulgarian\b/, /\bstep[\s-]?up\b/, /\bsubida al cajon\b/, /\bsplit squat\b/])) {
    const isBulgarian = hasAny(primaryText, [/\bbulgara\b/, /\bbulgarian\b/]);
    const isOverheadLunge = hasAny(primaryText, [/\bsobre la cabeza\b/, /\boverhead\b/]);
    const isStepUp = hasAny(primaryText, [/\bcajon\b/, /\bstep[\s-]?up\b/]);
    return base({
      posture: 'upright',
      apparatus: isBulgarian
        ? 'bench'
        : isOverheadLunge
          ? 'barbell'
          : isStepUp
            ? 'box'
            : hasAny(primaryText, [/\bmancuerna/])
              ? 'dumbbells'
              : hasAny(primaryText, [/\bbarra\b/])
                ? 'barbell'
                : 'floor_mat',
      modality: 'dynamic',
      motionKind: 'cyclic_rep',
      armState: isOverheadLunge ? 'overhead_extended' : 'by_sides',
      legState: 'split_lunge',
      isUnilateral: true,
      recommendedPattern: 'lunge',
      synthesizedArchetype: isBulgarian
        ? 'bulgarian_split_squat'
        : isOverheadLunge
          ? 'overhead_lunge'
          : isStepUp
            ? 'step_up'
            : 'lunge',
    });
  }
  if (hasAny(primaryText, [/\bsalto/, /\bjump\b/, /\bpliometr/, /\bbounds\b/])) {
    return base({
      posture: 'upright',
      apparatus: hasAny(contextText, [/\bcajon\b/, /\bbox\b/]) ? 'box' : 'floor_mat',
      modality: 'dynamic',
      motionKind: 'explosive_plyo',
      armState: 'alternating_swing',
      legState: 'squat_bend',
      recommendedPattern: 'jump_plyo',
      synthesizedArchetype: 'jump_plyo',
    });
  }
  if (hasAny(primaryText, [/\bprensa de piernas\b/, /\bleg press\b/])) {
    return base({
      posture: 'reclined_bench',
      apparatus: 'machine',
      modality: 'dynamic',
      motionKind: 'cyclic_rep',
      armState: 'by_sides',
      legState: 'squat_bend',
      recommendedPattern: 'squat',
      synthesizedArchetype: 'leg_press_45',
    });
  }
  if (hasAny(primaryText, [/\bhack squat\b/, /\bsentadilla hack\b/, /\bhack\b/])) {
    return base({
      posture: 'reclined_bench',
      apparatus: 'machine',
      modality: 'dynamic',
      motionKind: 'cyclic_rep',
      armState: 'front_support',
      legState: 'squat_bend',
      recommendedPattern: 'squat',
      synthesizedArchetype: 'hack_squat',
    });
  }
  if (hasAny(primaryText, [/\bsentadilla\b/, /\bsquat\b/])) {
    const isPistol = hasAny(primaryText, [/\bpistol\b/, /\ba una pierna\b/, /\bone[\s-]?leg\b/]);
    const isGoblet = hasAny(primaryText, [/\bgoblet\b/, /\bcopa\b/]);
    const isFront = hasAny(primaryText, [/\bfrontal\b/, /\bfront\b/]);
    const isOverhead = hasAny(primaryText, [/\boverhead\b/, /\bsobre la cabeza\b/, /\barrancada\b/]);
    const isBodyweight = hasAny(primaryText, [/\bcorporal\b/, /\bbodyweight\b/, /\bsin carga\b/, /\btempo\b/, /\baire\b/, /\bair squat\b/]);
    const isBarbellPrimary =
      !isPistol &&
      !isGoblet &&
      !isBodyweight &&
      (isFront ||
        isOverhead ||
        hasAny(primaryText, [/\bbarra\b/, /\btrasera\b/, /\bback squat\b/, /\bbarbell\b/, /\bzercher\b/]) ||
        (!hasAny(primaryText, [/\bmancuerna/, /\bkettlebell\b/]) && hasAny(contextText, [/\bbarra\b/])));
    const apparatus: BiomechanicalApparatus = isPistol || isBodyweight
      ? 'floor_mat'
      : isGoblet
        ? hasAny(primaryText, [/\bkettlebell\b/])
          ? 'kettlebell'
          : 'dumbbells'
        : isBarbellPrimary
          ? 'barbell'
          : 'floor_mat';
    return base({
      posture: 'upright',
      apparatus,
      modality: 'dynamic',
      motionKind: 'cyclic_rep',
      armState: isOverhead ? 'overhead_extended' : isPistol ? 'forward_press' : 'front_support',
      legState: isPistol ? 'one_leg_extended' : 'squat_bend',
      isUnilateral: isPistol,
      recommendedPattern: 'squat',
      synthesizedArchetype: isPistol
        ? 'pistol_squat'
        : isGoblet
          ? 'goblet_squat'
          : isFront
            ? 'front_squat'
            : isOverhead
              ? 'overhead_squat'
              : 'squat',
    });
  }
  if (hasAny(primaryText, [/\bplancha frontal\b/, /\bplancha abdominal\b/, /\bplank\b/, /\bplancha en antebrazos\b/, /\bplancha con\b/])) {
    const isDynamicPlank = hasAny(primaryText, [/\belevacion\b/, /\balterna\b/, /\bdinamica\b/]);
    return base({
      posture: 'prone_floor',
      apparatus: 'floor_mat',
      modality: isDynamicPlank ? 'dynamic' : 'isometric',
      motionKind: isDynamicPlank ? 'alternating_limb' : 'isometric',
      spineState: 'hollow_posterior_tilt',
      armState: 'front_support',
      legState: isDynamicPlank ? 'alternating_drive' : 'straight_extended',
      recommendedPattern: 'plank_core',
      synthesizedArchetype: 'plank_core',
    });
  }
  if (hasAny(primaryText, [/\bmuneca/, /\bwrist\b/])) {
    if (hasAny(contextText, [/\bsentado\b/, /\bsentada\b/, /\bde pie\b/, /\bdesviacion radial\b/, /\bdesviacion cubital\b/])) {
      return base({
        posture: hasAny(contextText, [/\bde pie\b/]) ? 'upright' : 'seated',
        apparatus: 'floor_mat',
        modality: 'dynamic',
        motionKind: 'cyclic_rep',
        armState: 'forward_press',
        legState: 'straight_extended',
        synthesizedArchetype: 'custom_seated_wrist',
      });
    }
    return base({
      posture: 'quadruped',
      apparatus: 'floor_mat',
      modality: 'dynamic',
      motionKind: 'oscillation',
      armState: 'straight_locked',
      legState: 'tucked',
      requiresStraightArms: true,
      recommendedPattern: 'wrist_prep',
      synthesizedArchetype: 'wrist_prep',
    });
  }
  if (hasAny(primaryText, [/\bmovilidad de hombro/, /\bflexion overhead\b/, /\bwall slides\b/, /\bdislocaciones\b/])) {
    return base({
      posture: 'upright',
      apparatus: hasAny(contextText, [/\bpared\b/, /\bwall\b/]) ? 'wall' : 'floor_mat',
      modality: 'dynamic',
      motionKind: 'cyclic_rep',
      armState: 'overhead_extended',
      legState: 'straight_extended',
      recommendedPattern: 'shoulder_flexion',
      synthesizedArchetype: 'shoulder_flexion',
    });
  }
  if (hasAny(primaryText, [/\bpancake\b/, /\bsplit/, /\bapertura de cadera\b/, /\bestiramiento\b/, /\bmovilidad\b/])) {
    return base({
      posture: 'seated',
      apparatus: 'floor_mat',
      modality: 'dynamic',
      motionKind: 'cyclic_rep',
      spineState: 'flexed_pike',
      armState: 'forward_press',
      legState: 'straddle',
      recommendedPattern: 'splits_pancake',
      synthesizedArchetype: 'splits_pancake',
    });
  }
  if (hasAny(primaryText, [/\bcarrera\b/, /\bsprint/, /\bfartlek\b/, /\bcaminata\b/, /\bintervalos\b/, /\bmaraton\b/, /\bzona 2\b/])) {
    return base({
      posture: 'upright',
      apparatus: 'floor_mat',
      modality: 'dynamic',
      motionKind: 'alternating_limb',
      armState: 'alternating_swing',
      legState: 'alternating_drive',
      recommendedPattern: 'cardio_run',
      synthesizedArchetype: 'cardio_run',
    });
  }
  if (hasAny(primaryText, [/\bcrunch\b/, /\babdominales\b/, /\bsit[\s-]?up\b/])) {
    return base({
      posture: hasAny(primaryText, [/\bpolea\b/, /\brodillas\b/]) ? 'quadruped' : 'supine_floor',
      apparatus: hasAny(contextText, [/\bpolea\b/]) ? 'cable' : 'floor_mat',
      modality: 'dynamic',
      motionKind: 'cyclic_rep',
      spineState: 'flexed_pike',
      armState: 'overhead_extended',
      legState: 'tucked',
      synthesizedArchetype: 'crunch_core',
      signalBonus: 3,
    });
  }

  return null;
}

/**
 * Interprets written exercise technique (Spanish/English) into a structured biomechanical model
 * that serves as the SINGLE source of truth for both 2D and 3D animations.
 *
 * Uses strict Two-Pass Precedence:
 *  - Pass 1: Classify canonical archetype from `nameNorm` (with `equipNorm` for apparatus) so
 *    secondary coaching cues ("cuerpo en hollow", "tuck l-sit" regressions, "no sobrecargar gemelos")
 *    inside `bodyNorm` can NEVER hijack the primary exercise identity.
 *  - Pass 2: For custom/unrecognized exercise names with real written technique (`!isGenericCustomFallback`),
 *    parse `bodyNorm` via canonical archetypes and generic NLP posture/limb synthesis.
 */
export function interpretWrittenTechnique(
  input: WrittenTechniqueInput
): InterpretedBiomechanics {
  const { nameNorm, equipNorm, bodyNorm, fullNorm, isGenericCustomFallback } =
    buildTechniqueCorpus(input);
  const signals: string[] = [];

  const nameEquipCorpus = `${nameNorm} ${equipNorm}`.trim();
  const effectiveBody = isGenericCustomFallback ? '' : bodyNorm;
  const searchCorpus = isGenericCustomFallback ? nameEquipCorpus : fullNorm;

  // 1. Detect Apparatus (name + equipment first, body fallback only if unspecified)
  const detectedFromNameEquip = detectApparatusFromText(nameEquipCorpus);
  const detectedFromBody = detectedFromNameEquip ? null : detectApparatusFromText(effectiveBody);
  let apparatus: BiomechanicalApparatus = detectedFromNameEquip ?? detectedFromBody ?? 'floor_mat';
  const apparatusMatched = Boolean(detectedFromNameEquip || detectedFromBody);

  // 2. Semantic Biomechanical Archetype & Posture Classification
  let posture: BiomechanicalPosture = 'upright';
  let modality: Visual2DModality = 'dynamic';
  let motionKind: BiomechanicalMotionKind = 'cyclic_rep';
  let cameraView: Visual2DCameraView = 'side';
  let spineState: BiomechanicalSpineState = 'neutral';
  let armState: BiomechanicalArmState = 'straight_locked';
  let legState: BiomechanicalLegState = 'straight_extended';
  let requiresStraightArms = false;
  let requiresLumbarFloorContact = false;
  let isUnilateral = false;
  let isInverted = false;
  let isSuspended = false;
  let recommendedPattern: ExerciseSchematicPattern | undefined;
  let synthesizedArchetype = 'unknown';
  let signalHits = apparatusMatched ? 1 : 0;

  const textSaysStraightArms = hasAny(searchCorpus, [
    /\bcodos bloqueados\b/,
    /\bcodos rectos\b/,
    /\bcodos completamente extendidos\b/,
    /\bbrazos rectos\b/,
    /\bstraight arm/,
    /\bsin doblar codos\b/,
  ]);
  const textSaysLumbarFloor = hasAny(searchCorpus, [
    /\blumbar pegada al suelo\b/,
    /\bzona lumbar pegada\b/,
    /\bespalda baja pegada\b/,
    /\bpegada al suelo\b/,
  ]);
  const textSaysIsometric = hasAny(searchCorpus, [
    /\bisometria\b/,
    /\bisometrico\b/,
    /\bhold\b/,
    /\bmantener la postura\b/,
    /\bmanten la posicion\b/,
    /\bestatico\b/,
    /\bsostener\b/,
  ]);
  const textSaysUnilateral = hasAny(nameNorm, [
    /\buna pierna\b/,
    /\bone[\s-]?leg\b/,
    /\bunilateral\b/,
    /\buna mano\b/,
    /\ba una pierna\b/,
    /\bmonopodal\b/,
    /\bpistol\b/,
  ]);
  if (textSaysUnilateral) {
    isUnilateral = true;
    signals.push('Ejecución unilateral');
  }

  // Pass 1: Canonical archetype strictly from exercise name (+ equipment context)
  // Pass 2: Fallback to written body ONLY if name didn't identify a canonical archetype
  const classified =
    classifyCanonicalArchetype(nameNorm, nameEquipCorpus, false) ??
    (effectiveBody.length > 0 ? classifyCanonicalArchetype(effectiveBody, fullNorm, true) : null);

  if (classified) {
    posture = classified.posture;
    apparatus = classified.apparatus;
    modality = classified.modality;
    motionKind = classified.motionKind;
    cameraView = classified.cameraView;
    spineState = classified.spineState;
    armState = classified.armState;
    legState = classified.legState;
    requiresStraightArms = classified.requiresStraightArms;
    requiresLumbarFloorContact = classified.requiresLumbarFloorContact;
    isUnilateral = isUnilateral || classified.isUnilateral;
    isInverted = classified.isInverted;
    isSuspended = classified.isSuspended;
    recommendedPattern = classified.recommendedPattern;
    synthesizedArchetype = classified.synthesizedArchetype;
    signalHits += classified.signalBonus;

    if (
      synthesizedArchetype === 'wrist_prep' &&
      hasAny(effectiveBody, [/\bsentado\b/, /\bsentada\b/, /\bde pie\b/]) &&
      hasAny(effectiveBody, [/\bdesviacion radial\b/, /\bdesviacion cubital\b/, /\boposicion\b/])
    ) {
      posture = hasAny(effectiveBody, [/\bde pie\b/]) ? 'upright' : 'seated';
      recommendedPattern = undefined;
      synthesizedArchetype = `custom_${posture}_wrist`;
    }
  }
  // Pass 3 (AC): Generic Written-Technique NLP Synthesis for custom exercises
  // Understands ALL real postures (standing, lying, reclined bench, seated, elevated, levitating, hanging,
  // prone, supine, side-lying), grips (pronated/supinated/neutral), stance (legs apart), and real anatomical movements!
  else if (!isGenericCustomFallback && (effectiveBody.length > 18 || nameNorm.length > 12)) {
    const nlpCorpus = `${nameNorm} ${equipNorm} ${effectiveBody}`.trim();
    let customHits = 0;

    if (
      hasAny(nlpCorpus, [
        /\breclinado\b/,
        /\breclinada\b/,
        /\bbanco inclinado\b/,
        /\binclinado en banco\b/,
        /\brespaldo inclinado\b/,
        /\brespaldo reclinado\b/,
        /\bincline bench\b/,
      ])
    ) {
      posture = 'reclined_bench';
      apparatus = 'bench';
      customHits += 2;
    } else if (
      hasAny(nlpCorpus, [
        /\btumbado boca arriba\b/,
        /\bacostado boca arriba\b/,
        /\bboca arriba\b/,
        /\bdecubito supino\b/,
        /\btumbado supino\b/,
        /\bacostado supino\b/,
      ])
    ) {
      posture = hasAny(nlpCorpus, [/\bbanco\b/]) ? 'supine_bench' : 'supine_floor';
      customHits += 2;
    } else if (
      hasAny(nlpCorpus, [
        /\btumbado boca abajo\b/,
        /\bacostado boca abajo\b/,
        /\bboca abajo\b/,
        /\bdecubito prono\b/,
        /\bplancha\b/,
      ])
    ) {
      posture = 'prone_floor';
      customHits += 2;
    } else if (
      hasAny(nlpCorpus, [
        /\bacostado de lado\b/,
        /\btumbado de lado\b/,
        /\bde lado\b/,
        /\bapoyo lateral\b/,
        /\bdecubito lateral\b/,
        /\bantebrazo lateral\b/,
      ])
    ) {
      posture = 'side_lying';
      cameraView = 'front';
      customHits += 2;
    } else if (
      hasAny(nlpCorpus, [
        /\bacostado\b/,
        /\btumbado\b/,
      ])
    ) {
      posture = hasAny(nlpCorpus, [/\bbanco\b/]) ? 'supine_bench' : 'supine_floor';
      customHits += 2;
    } else if (
      hasAny(nlpCorpus, [
        /\bcolgado\b/,
        /\bcolgada\b/,
        /\bsuspendido de barra\b/,
        /\bsuspension en barra\b/,
        /\bcolgando\b/,
      ])
    ) {
      posture = 'hanging';
      apparatus = hasAny(nlpCorpus, [/\banillas\b/]) ? 'rings' : 'high_bar';
      isSuspended = true;
      customHits += 2;
    } else if (
      hasAny(nlpCorpus, [
        /\blevitando\b/,
        /\bsuspendido en el aire\b/,
        /\ben el aire sin tocar\b/,
        /\bsoporte elevado\b/,
        /\ben soporte\b/,
      ])
    ) {
      posture = 'support_suspended';
      isSuspended = true;
      customHits += 2;
    } else if (hasAny(nlpCorpus, [/\binvertido\b/, /\bcabeza abajo\b/, /\ben pino\b/])) {
      posture = 'inverted';
      isInverted = true;
      customHits += 2;
    } else if (hasAny(nlpCorpus, [/\bsentado\b/, /\bsentada\b/, /\ben asiento\b/])) {
      posture = 'seated';
      customHits += 2;
    } else if (hasAny(nlpCorpus, [/\bcuadrupedia\b/, /\bcuatro apoyos\b/, /\bde rodillas\b/])) {
      posture = 'quadruped';
      customHits += 2;
    } else if (hasAny(nlpCorpus, [/\bbisagra\b/, /\binclina el tronco\b/, /\bcadera atras\b/])) {
      posture = 'hinged';
      customHits += 2;
    } else if (hasAny(nlpCorpus, [/\bde pie\b/, /\bbipedestacion\b/, /\bparado\b/])) {
      posture = 'upright';
      customHits += 2;
    }

    if (hasAny(nlpCorpus, [/\belevado\b/, /\belevada\b/, /\bsobre cajon\b/, /\ben plataforma\b/, /\ben bloque\b/])) {
      customHits += 1;
    }

    if (hasAny(nlpCorpus, [/\brodillas al pecho\b/, /\brodillas flexionadas\b/, /\bagrupado\b/, /\btuck\b/])) {
      legState = 'tucked';
      customHits += 1;
    } else if (hasAny(nlpCorpus, [/\bpiernas separadas\b/, /\bpies separados\b/, /\bpiernas abiertas\b/, /\bstraddle\b/, /\bsumo\b/])) {
      legState = 'straddle';
      cameraView = 'front';
      customHits += 1;
    } else if (hasAny(nlpCorpus, [/\bpiernas a 90\b/, /\bpiernas horizontales\b/, /\ben l\b/])) {
      legState = 'l_angle_90';
      customHits += 1;
    } else if (hasAny(nlpCorpus, [/\bflexiona rodillas\b/, /\bbaja la cadera\b/, /\bsentadilla\b/])) {
      legState = 'squat_bend';
      customHits += 1;
    } else if (hasAny(nlpCorpus, [/\bflexion plantar\b/, /\bpuntillas\b/, /\bdorsiflexion\b/])) {
      legState = 'calf_plantar';
      customHits += 1;
    }

    if (hasAny(nlpCorpus, [/\bcircunduccion\b/, /\bcirculos de hombro\b/, /\bcirculos de brazo\b/, /\bcirculos con los brazos\b/])) {
      armState = 'lateral_abduct';
      cameraView = 'front';
      customHits += 2;
    } else if (hasAny(nlpCorpus, [/\bbrazos por encima de la cabeza\b/, /\bbrazos arriba\b/, /\boverhead\b/])) {
      armState = 'overhead_extended';
      customHits += 1;
    } else if (hasAny(nlpCorpus, [/\bflexiona codos\b/, /\bflexion de codo\b/, /\bcurl\b/])) {
      armState = 'elbow_curl';
      customHits += 1;
    } else if (hasAny(nlpCorpus, [/\bextension de codo\b/, /\bextiende codos\b/])) {
      armState = 'elbow_extend';
      customHits += 1;
    } else if (hasAny(nlpCorpus, [/\bempuja\b/, /\bempuje\b/])) {
      armState = 'bent_push';
      customHits += 1;
    } else if (hasAny(nlpCorpus, [/\btracciona\b/, /\btraccion\b/, /\btira hacia el pecho\b/, /\bjala\b/])) {
      armState = 'bent_pull';
      customHits += 1;
    } else if (hasAny(nlpCorpus, [/\beleva lateralmente\b/, /\babduccion\b/, /\baduccion\b/, /\badiccion\b/])) {
      armState = 'lateral_abduct';
      cameraView = 'front';
      customHits += 2;
    }

    // Real anatomical kinesis terms boost custom technique recognition directly
    const anatomicalKeywordMatches = [
      /\bflexion\b/,
      /\bextension\b/,
      /\bhiper[\s-]?extension\b/,
      /\bdorsiflexion\b/,
      /\bflexion plantar\b/,
      /\babduccion\b/,
      /\baduccion\b/,
      /\brotacion medial\b|\brotacion interna\b/,
      /\brotacion lateral\b|\brotacion externa\b/,
      /\bcircunduccion\b/,
      /\bpronacion\b|\bpronado\b/,
      /\bsupinacion\b|\bsupinado\b/,
      /\binversion\b|\beversion\b/,
      /\belevacion escapular\b|\bdepresion escapular\b|\belevacion de hombros\b/,
      /\bprotraccion\b|\bprotrusion\b|\bantepulsion\b|\bretraccion\b|\bretrusion\b|\bretropulsion\b/,
      /\boposicion\b|\breposicion\b/,
      /\bdesviacion radial\b|\bdesviacion cubital\b/,
      /\bporteo\b|\bacarreo\b|\bantirrotacion\b|\blocomocion\b/,
    ].filter((re) => re.test(nlpCorpus)).length;

    if (anatomicalKeywordMatches > 0) {
      customHits += Math.min(3, anatomicalKeywordMatches);
    }

    if (customHits >= 3) {
      synthesizedArchetype = `custom_${posture}_${armState}`;
      signalHits += customHits;
    }
  }

  // === MICRO-DETAILS: BENCH ANGLE / RECLINED / ELEVATION / LEVITATING ===
  const mentionsBenchContext = hasAny(searchCorpus, [/\bbanco\b/, /\bbench\b/, /\brespaldo\b/]);
  const mentionsReclined =
    !hasAny(searchCorpus, [/\bsin reclin/, /\bno te reclin/, /\bevitar reclin/]) &&
    (hasAny(searchCorpus, [
      /\breclinado en\b/,
      /\breclinada en\b/,
      /\bbanco inclinado\b/,
      /\bpress inclinado\b/,
      /\bcurl inclinado\b/,
      /\baperturas inclinadas\b/,
      /\binclinado en banco\b/,
      /\brespaldo inclinado\b/,
      /\brespaldo reclinado\b/,
      /\bincline bench\b/,
      /\bincline press\b/,
    ]) ||
      (mentionsBenchContext && hasAny(searchCorpus, [/\breclinado\b/, /\breclinada\b/, /\bincline\b/])));
  const mentionsDeclined = hasAny(searchCorpus, [/\bbanco declinado\b/, /\bpress declinado\b/, /\bdeclinado en banco\b/, /\bdecline press\b/]);

  const isBenchOrAngledExercise =
    mentionsReclined ||
    mentionsDeclined ||
    synthesizedArchetype === 'bench_press' ||
    synthesizedArchetype === 'bench_press_incline' ||
    synthesizedArchetype === 'bench_press_decline' ||
    synthesizedArchetype === 'leg_press_45' ||
    synthesizedArchetype === 'hack_squat' ||
    synthesizedArchetype === 'preacher_curl' ||
    synthesizedArchetype === 'french_press' ||
    synthesizedArchetype === 'dumbbell_pullover' ||
    synthesizedArchetype === 'dumbbell_fly' ||
    synthesizedArchetype === 'zanetti_lift' ||
    synthesizedArchetype === 'dragon_flag' ||
    synthesizedArchetype === 'one_arm_db_row' ||
    synthesizedArchetype === 'bench_dips';

  let benchAngleDeg: number | undefined;
  if (isBenchOrAngledExercise) {
    const rawAngleSource = [input.exerciseName, input.patternName, input.setup, input.equipmentLabel]
      .filter(Boolean)
      .join(' ');
    const explicitAngleMatch =
      rawAngleSource.match(/\b(15|20|30|35|45|60|75)\s*(?:°|grados?\b|deg\b)/i) ??
      searchCorpus.match(/\b(?:inclinad[oa]|prensa|banco)\s+(?:a\s+)?(15|20|30|35|45|60|75)\b/);
    if (explicitAngleMatch) {
      benchAngleDeg = Number(explicitAngleMatch[1]);
    }
  }

  if (synthesizedArchetype === 'leg_press_45' || synthesizedArchetype === 'hack_squat' || synthesizedArchetype === 'preacher_curl') {
    benchAngleDeg = benchAngleDeg ?? 45;
  } else if (mentionsDeclined || synthesizedArchetype === 'bench_press_decline') {
    benchAngleDeg = -15;
    if (apparatus === 'floor_mat') apparatus = 'bench';
  } else if (mentionsReclined || synthesizedArchetype === 'bench_press_incline') {
    benchAngleDeg = benchAngleDeg ?? 35;
    if (posture === 'supine_bench' || (posture === 'seated' && mentionsBenchContext)) {
      posture = 'reclined_bench';
    }
    if (apparatus === 'floor_mat') apparatus = 'bench';
  } else if (
    synthesizedArchetype === 'bench_press' ||
    synthesizedArchetype === 'french_press' ||
    synthesizedArchetype === 'dumbbell_pullover' ||
    synthesizedArchetype === 'dumbbell_fly' ||
    synthesizedArchetype === 'zanetti_lift' ||
    synthesizedArchetype === 'dragon_flag' ||
    synthesizedArchetype === 'one_arm_db_row' ||
    synthesizedArchetype === 'bench_dips'
  ) {
    benchAngleDeg = benchAngleDeg ?? 0;
  }

  let elevationState: BiomechanicalElevationState = 'ground';
  const mentionsLevitating = hasAny(searchCorpus, [
    /\blevitando\b/,
    /\bsin tocar el suelo\b/,
    /\bpies en el aire\b/,
    /\bcuerpo en el aire\b/,
    /\ben el aire\b/,
    /\bsuspendido en el aire\b/,
    /\blevitation\b/,
  ]);
  const mentionsElevated = hasAny(searchCorpus, [
    /\belevado\b/,
    /\belevada\b/,
    /\belevados\b/,
    /\belevadas\b/,
    /\bsobre cajon\b/,
    /\ben cajon\b/,
    /\bsobre banco\b/,
    /\ben plataforma\b/,
    /\ben bloque\b/,
    /\bdeficit\b/,
    /\ben viga\b/,
  ]);
  if (
    posture === 'hanging' ||
    posture === 'side_flag' ||
    hasAny(searchCorpus, [/\bcolgado\b/, /\bcolgada\b/, /\bcolgando\b/])
  ) {
    elevationState = 'suspended_hanging';
  } else if (
    mentionsLevitating ||
    posture === 'support_suspended' ||
    ['planche', 'tuck_planche', 'l_sit', 'l_sit_floor', 'tuck_l_sit', 'one_leg_l_sit', 'v_sit', 'manna', 'iron_cross'].includes(
      synthesizedArchetype
    )
  ) {
    elevationState = 'levitating_free';
  } else if (mentionsElevated || apparatus === 'box') {
    elevationState = 'elevated_surface';
  }

  // === MICRO-DETAILS: GRIP / FOREARM ORIENTATION (PRONADO / SUPINADO / NEUTRO / MIXTO) ===
  let gripOrientation: BiomechanicalGripOrientation = 'unspecified';
  if (hasAny(searchCorpus, [/\bagarre mixto\b/, /\bmixed grip\b/, /\buna mano prona y otra supina\b/])) {
    gripOrientation = 'mixed';
  } else if (
    hasAny(searchCorpus, [
      /\bagarre neutro\b/,
      /\bneutro\b(?=.*\b(agarre|mano|manos|palma|palmas|antebrazo|paralelas|martillo)\b)/,
      /\b(agarre|mano|manos|palma|palmas|antebrazo)\b.*\bneutr[oa]\b/,
      /\bmartillo\b/,
      /\bhammer\b/,
      /\bpalmas enfrentadas\b/,
      /\bpalmas entre si\b/,
      /\bparalelas\b/,
    ])
  ) {
    gripOrientation = 'neutral';
  } else if (
    hasAny(searchCorpus, [
      /\bagarre supino\b/,
      /\bagarre supinado\b/,
      /\bsupinado\b/,
      /\bsupinacion\b/,
      /\bpalmas hacia arriba\b/,
      /\bpalmas arriba\b/,
      /\bpalmas hacia ti\b/,
      /\bchin[\s-]?up\b/,
      /\bdominada supina\b/,
      /\bcurl de biceps\b/,
      /\bcurl con barra\b/,
      /\bcurl inclinado\b/,
    ])
  ) {
    gripOrientation = 'supinated';
  } else if (
    hasAny(searchCorpus, [
      /\bagarre prono\b/,
      /\bagarre pronado\b/,
      /\bpronado\b/,
      /\bpronacion\b/,
      /\bpalmas hacia abajo\b/,
      /\bpalmas abajo\b/,
      /\bpalmas hacia atras\b/,
      /\boverhand\b/,
      /\bdominada prona\b/,
      /\bpress de banca\b/,
      /\bpress militar\b/,
      /\bpeso muerto\b/,
      /\b(agarre|mano|manos|palma|palmas|antebrazo)\b.*\bprobado\b/,
    ])
  ) {
    gripOrientation = 'pronated';
  }

  // === MICRO-DETAILS: STANCE / LEG SPACING (PIERNAS SEPARADAS / JUNTAS / TIJERA / UNILATERAL) ===
  let stanceWidth: BiomechanicalStanceWidth = 'hip_width';
  if (
    legState === 'straddle' ||
    hasAny(searchCorpus, [
      /\bpiernas separadas\b/,
      /\bpies separados\b/,
      /\bpiernas abiertas\b/,
      /\bstraddle\b/,
      /\bsumo\b/,
      /\bapertura amplia\b/,
      /\bbase ancha\b/,
      /\bmas ancho que los hombros\b/,
      /\bpancake\b/,
      /\bspagat\b/,
      /\babduccion de cadera\b/,
      /\bpostura del bebe feliz\b/,
    ])
  ) {
    stanceWidth = 'wide_straddle';
    if (legState === 'straight_extended') {
      legState = 'straddle';
    }
  } else if (isUnilateral || legState === 'one_leg_extended') {
    stanceWidth = 'unilateral';
  } else if (
    legState === 'split_lunge' ||
    hasAny(searchCorpus, [/\bzancada\b/, /\bsplit\b/, /\btijera\b/, /\bbulgara\b/, /\bestocada\b/, /\bun pie adelante\b/])
  ) {
    stanceWidth = 'split_staggered';
  } else if (
    hasAny(searchCorpus, [/\bpies juntos\b/, /\bpiernas juntas\b/, /\bpies unidos\b/, /\bhollow\b/, /\bl[\s-]?sit\b/, /\bv[\s-]?sit\b/])
  ) {
    stanceWidth = 'together';
  }

  // === REAL ANATOMICAL MOVEMENTS (22 KINESIOLOGY ACTIONS) ===
  const anatomicalSet = new Set<AnatomicalMovementType>();
  const addAnat = (m: AnatomicalMovementType) => anatomicalSet.add(m);

  // Explicit anatomical terms from written technique (Spanish & English)
  if (hasAny(searchCorpus, [/\bflexion\b(?!\s+plantar)/, /\bflexiona\b/, /\bdobla\b/, /\bcurl\b/, /\bcrunch\b/, /\bcompresion\b/])) {
    addAnat('flexion');
  }
  if (hasAny(searchCorpus, [/\bextension\b/, /\bextiende\b/, /\bestira\b/, /\bbloqueo\b/, /\bbloquea\b/])) {
    addAnat('extension');
  }
  if (hasAny(searchCorpus, [/\bhiper[\s-]?extension\b/, /\bhiperextiende\b/, /\barqueo dorsal\b/, /\bpuente gimnastico\b/, /\bsuperman\b/])) {
    addAnat('hyperextension');
    spineState = 'arched_extended';
  }
  if (hasAny(searchCorpus, [/\bdorsiflexion\b/, /\bpunta del pie hacia la espinilla\b/, /\btibial\b/, /\btibialis\b/, /\bmovilidad de tobillo\b/])) {
    addAnat('dorsiflexion');
  }
  if (hasAny(searchCorpus, [/\bflexion plantar\b/, /\bpuntillas\b/, /\btalones\b.*\belev/, /\bgemelo/, /\bsoleo\b/, /\bcalf\b/, /\breleve\b/])) {
    addAnat('plantarflexion');
  }
  if (
    hasAny(searchCorpus, [
      /\babduccion\b/,
      /\babductor\b/,
      /\belevaciones laterales\b/,
      /\bseparar piernas\b/,
      /\bpiernas separadas\b/,
      /\bjumping jack/,
      /\bstraddle\b/,
    ]) ||
    armState === 'lateral_abduct' ||
    synthesizedArchetype === 'hip_abduction' ||
    synthesizedArchetype === 'lateral_raise'
  ) {
    addAnat('abduction');
  }
  if (
    hasAny(searchCorpus, [
      /\baduccion\b/,
      /\baductor\b/,
      /\badiccion\b(?=.*\b(cadera|pierna|hombro|brazo|pecho|linea media)\b)/,
      /\bacercar.*linea media\b/,
      /\bcruces? de pecho\b/,
      /\bcruces? en polea\b/,
      /\baperturas\b/,
      /\bcopenhague\b/,
      /\biron cross\b/,
      /\bcruz de hierro\b/,
    ]) ||
    synthesizedArchetype === 'cable_fly' ||
    synthesizedArchetype === 'dumbbell_fly' ||
    synthesizedArchetype === 'iron_cross'
  ) {
    addAnat('adduction');
  }
  if (hasAny(searchCorpus, [/\brotacion medial\b/, /\brotacion interna\b/, /\bgira hacia adentro\b/, /\binternal rotation\b/])) {
    addAnat('medial_rotation');
  }
  if (
    hasAny(searchCorpus, [
      /\brotacion lateral\b/,
      /\brotacion externa\b/,
      /\bgira hacia afuera\b/,
      /\bexternal rotation\b/,
      /\bface pull\b/,
      /\brto\b/,
      /\bhip airplane\b/,
    ]) ||
    synthesizedArchetype === 'external_rotation'
  ) {
    addAnat('lateral_rotation');
  }
  if (
    hasAny(searchCorpus, [
      /\bcircunduccion\b/,
      /\bmovimiento circular\b/,
      /\bcirculos de hombro\b/,
      /\bcirculos de cadera\b/,
      /\bcirculos de muneca\b/,
      /\bcirculos con los brazos\b/,
      /\barm circles\b/,
      /\bshoulder circles\b/,
    ])
  ) {
    addAnat('circumduction');
    addAnat('flexion');
    addAnat('abduction');
    addAnat('extension');
    addAnat('adduction');
  }
  if (gripOrientation === 'pronated' || hasAny(searchCorpus, [/\bpronacion\b/, /\bpronar\b/])) {
    addAnat('pronation');
  }
  if (gripOrientation === 'supinated' || hasAny(searchCorpus, [/\bsupinacion\b/, /\bsupinar\b/])) {
    addAnat('supination');
  }
  if (hasAny(searchCorpus, [/\binversion\b/, /\bplanta hacia adentro\b/])) {
    addAnat('inversion');
  }
  if (hasAny(searchCorpus, [/\beversion\b/, /\bplanta hacia afuera\b/])) {
    addAnat('eversion');
  }
  if (
    hasAny(searchCorpus, [/\belevacion escapular\b/, /\belevacion de hombros\b/, /\bencogimientos\b/, /\bshrug/, /\bsubir hombros\b/]) ||
    synthesizedArchetype === 'shrugs'
  ) {
    addAnat('elevation');
  }
  if (
    hasAny(searchCorpus, [
      /\bdepresion escapular\b/,
      /\bdepresion de hombros\b/,
      /\bhombros lejos de las orejas\b/,
      /\bhombros abajo\b/,
      /\bactive hang\b/,
      /\bl[\s-]?sit\b/,
      /\bsoporte en anillas\b/,
    ]) ||
    posture === 'support_suspended'
  ) {
    addAnat('depression');
  }
  if (
    hasAny(searchCorpus, [
      /\bprotraccion\b/,
      /\bprotrusion\b/,
      /\bantepulsion\b/,
      /\bescapulas hacia adelante\b/,
      /\bempujar el suelo separando escapulas\b/,
      /\bplanche\b/,
      /\bserratus\b/,
    ]) ||
    spineState === 'protracted'
  ) {
    addAnat('protraction');
  }
  if (
    hasAny(searchCorpus, [
      /\bretraccion\b/,
      /\bretrusion\b/,
      /\bretropulsion\b/,
      /\bjuntar escapulas\b/,
      /\bescapulas atras\b/,
      /\bremo\b/,
      /\bface pull\b/,
      /\bytw\b/,
      /\bpajaros\b/,
    ])
  ) {
    addAnat('retraction');
  }
  if (hasAny(searchCorpus, [/\boposicion\b/, /\bpinza\b/, /\bpulgar.*dedos\b/])) {
    addAnat('opposition');
  }
  if (hasAny(searchCorpus, [/\breposicion\b/, /\bdevolver el pulgar\b/])) {
    addAnat('reposition');
  }
  if (hasAny(searchCorpus, [/\bdesviacion radial\b/, /\blado del pulgar\b/])) {
    addAnat('radial_deviation');
  }
  if (hasAny(searchCorpus, [/\bdesviacion cubital\b/, /\bdesviacion ulnar\b/, /\blado del menique\b/])) {
    addAnat('ulnar_deviation');
  }

  // Infer core flexion/extension when canonical dynamic exercise didn't explicitly write the word
  if (anatomicalSet.size === 0 && synthesizedArchetype !== 'unknown') {
    if (armState === 'elbow_curl' || legState === 'knee_curl' || legState === 'tucked' || legState === 'l_angle_90') {
      addAnat('flexion');
    } else if (armState === 'elbow_extend' || legState === 'knee_extend' || armState === 'overhead_press' || armState === 'bent_push') {
      addAnat('flexion');
      addAnat('extension');
    } else if (armState === 'bent_pull' || legState === 'squat_bend' || legState === 'split_lunge') {
      addAnat('flexion');
      addAnat('extension');
    } else if (posture === 'hinged' || legState === 'hip_thrust_bridge') {
      addAnat('extension');
    } else {
      addAnat('extension');
    }
  }
  const anatomicalMovements = Array.from(anatomicalSet);

  // === FUNCTIONAL PATTERNS & LOCOMOTION ===
  const functionalSet = new Set<FunctionalPatternType>();
  if (
    hasAny(searchCorpus, [
      /\blocomocion\b/,
      /\bcaminar\b/,
      /\btrotar\b/,
      /\bcorrer\b/,
      /\bsprint\b/,
      /\bsaltar\b/,
      /\bsalto\b/,
      /\btrepar\b/,
      /\bcuerda\b/,
      /\bskip\b/,
      /\bescaladora\b/,
      /\beliptica\b/,
      /\bskater\b/,
      /\bagilidad\b/,
    ]) ||
    ['cardio_run', 'running_drill', 'jump_plyo', 'skater_jump', 'agility_drill', 'rope_climb', 'stair_climber', 'elliptical', 'jump_rope', 'mountain_climbers'].includes(
      synthesizedArchetype
    )
  ) {
    functionalSet.add('locomotion');
  }
  if (
    legState === 'squat_bend' ||
    legState === 'split_lunge' ||
    hasAny(searchCorpus, [/\bsentadilla\b/, /\bsquat\b/, /\bzancada\b/, /\bthruster\b/, /\bwall ball\b/, /\bprensa\b/])
  ) {
    functionalSet.add('squat');
  }
  if (
    posture === 'hinged' ||
    legState === 'hip_thrust_bridge' ||
    hasAny(searchCorpus, [/\bbisagra\b/, /\bpeso muerto\b/, /\bdeadlift\b/, /\bswing\b/, /\bhip thrust\b/, /\bpuente de gluteo\b/, /\bhiperextension\b/])
  ) {
    functionalSet.add('hip_hinge');
  }
  if (
    ['bench_press', 'chest_press_machine', 'pushup', 'plyo_pushup', 'pseudo_planche_pushup', 'cable_fly', 'dumbbell_fly', 'planche', 'planche_lean', 'tuck_planche'].includes(
      synthesizedArchetype
    ) ||
    hasAny(searchCorpus, [/\bempuje horizontal\b/, /\bpress de banca\b/, /\bflexiones\b/])
  ) {
    functionalSet.add('push_horizontal');
  }
  if (
    ['overhead_press', 'pike_pushup', 'handstand', 'dip_bars', 'log_press', 'split_jerk', 'thruster', 'wall_ball', 'triceps_extension'].includes(
      synthesizedArchetype
    ) ||
    hasAny(searchCorpus, [/\bempuje vertical\b/, /\bpress militar\b/, /\bfondos\b/])
  ) {
    functionalSet.add('push_vertical');
  }
  if (
    ['row_pull', 'rowing_erg', 'reverse_fly', 'front_lever', 'tuck_front_lever', 'sled_drag', 'ytw_shoulders'].includes(
      synthesizedArchetype
    ) ||
    hasAny(searchCorpus, [/\btraccion horizontal\b/, /\bremo\b/])
  ) {
    functionalSet.add('pull_horizontal');
  }
  if (
    ['pullup_bar', 'lat_pulldown', 'muscle_up', 'l_sit_pullup', 'straight_arm_pulldown', 'ski_erg', 'rope_climb', 'active_hang', 'shrugs'].includes(
      synthesizedArchetype
    ) ||
    hasAny(searchCorpus, [/\btraccion vertical\b/, /\bdominada/, /\bjalon\b/])
  ) {
    functionalSet.add('pull_vertical');
  }
  if (
    ['farmers_walk', 'yoke_carry', 'sled_push', 'sled_drag', 'sandbag_shoulder', 'atlas_stone'].includes(
      synthesizedArchetype
    ) ||
    hasAny(searchCorpus, [/\bporteo\b/, /\bacarreo\b/, /\bpaseo del granjero\b/, /\btransporte\b/, /\byugo\b/, /\btrineo\b/])
  ) {
    functionalSet.add('carry');
  }
  if (
    ['landmine_rotation', 'shot_put', 'thoracic_rotation', 'med_ball_throw'].includes(synthesizedArchetype) ||
    hasAny(searchCorpus, [/\brotacion de tronco\b/, /\brotacion toracica\b/, /\bwoodchop/, /\bgirar el tronco\b/, /\blandmine\b/])
  ) {
    functionalSet.add('rotation');
  }
  if (
    ['pallof_press', 'side_plank', 'bird_dog', 'dead_bug', 'plank_core', 'hollow_hold', 'dragon_flag', 'human_flag'].includes(
      synthesizedArchetype
    ) ||
    hasAny(searchCorpus, [/\bantirrotacion\b/, /\bpallof\b/, /\bestabilizar el tronco\b/, /\bsin rotar la pelvis\b/])
  ) {
    functionalSet.add('anti_rotation');
  }
  const functionalPatterns = Array.from(functionalSet);

  // Refine flags from explicit written cues without overriding bent-arm mechanics or non-supine postures
  const isExplicitBentArmExercise =
    armState === 'bent_push' ||
    armState === 'bent_pull' ||
    armState === 'elbow_curl' ||
    armState === 'elbow_extend' ||
    armState === 'overhead_press';

  if (
    textSaysStraightArms &&
    !isExplicitBentArmExercise &&
    !hasAny(searchCorpus, [/\bflexiona codos\b/, /\bdobla codos\b/])
  ) {
    requiresStraightArms = true;
    signals.push('Brazos: rectos / codos bloqueados');
  }
  if (textSaysLumbarFloor && (posture === 'supine_floor' || posture === 'supine_bench')) {
    requiresLumbarFloorContact = true;
    spineState = 'hollow_posterior_tilt';
    signals.push('Columna: lumbar pegada al suelo');
  }
  if (textSaysIsometric && motionKind === 'cyclic_rep' && synthesizedArchetype.startsWith('custom_')) {
    modality = 'isometric';
    motionKind = 'isometric';
  }

  if (apparatusMatched || classified) {
    signals.push(`Apoyo/Equipo: ${APPARATUS_LABELS[apparatus]}`);
  }
  signals.unshift(
    `Postura: ${POSTURE_LABELS[posture]}${benchAngleDeg ? ` (${benchAngleDeg}°)` : ''}`
  );
  if (ELEVATION_LABELS[elevationState]) {
    signals.push(`Plano espacial: ${ELEVATION_LABELS[elevationState]}`);
  }
  if (GRIP_LABELS[gripOrientation]) {
    signals.push(GRIP_LABELS[gripOrientation]);
  }
  if (stanceWidth === 'wide_straddle' || stanceWidth === 'split_staggered' || stanceWidth === 'together') {
    signals.push(`Base: ${STANCE_LABELS[stanceWidth]}`);
  }
  if (anatomicalMovements.length > 0) {
    signals.push(
      `Kinesis: ${anatomicalMovements
        .slice(0, 3)
        .map((m) => ANATOMICAL_MOVEMENT_LABELS[m])
        .join(' + ')}`
    );
  }
  if (functionalPatterns.length > 0) {
    signals.push(
      `Patrón: ${functionalPatterns
        .slice(0, 2)
        .map((f) => FUNCTIONAL_PATTERN_LABELS[f])
        .join(' / ')}`
    );
  }
  signals.push(`Modalidad: ${MODALITY_LABELS[modality]}`);

  const confidence =
    synthesizedArchetype === 'unknown'
      ? Math.min(0.35, signalHits * 0.12)
      : Math.min(0.98, 0.58 + signalHits * 0.08);

  const detailParts: string[] = [
    `${POSTURE_LABELS[posture]}${benchAngleDeg ? ` (${benchAngleDeg}°)` : ''}`,
  ];
  if (ELEVATION_LABELS[elevationState] && elevationState !== 'suspended_hanging') {
    detailParts.push(ELEVATION_LABELS[elevationState]);
  }
  if (GRIP_LABELS[gripOrientation]) {
    detailParts.push(GRIP_LABELS[gripOrientation]);
  }
  if (stanceWidth === 'wide_straddle' || stanceWidth === 'split_staggered') {
    detailParts.push(STANCE_LABELS[stanceWidth]);
  }
  if (anatomicalMovements.length > 0) {
    detailParts.push(
      anatomicalMovements
        .slice(0, 3)
        .map((m) => ANATOMICAL_MOVEMENT_LABELS[m])
        .join(' + ')
    );
  }
  const biomechanicalDetailsSummary = detailParts.join(' · ');

  const summaryLine = `${POSTURE_LABELS[posture]}${benchAngleDeg ? ` (${benchAngleDeg}°)` : ''} · ${APPARATUS_LABELS[apparatus]} · ${MODALITY_LABELS[modality]}`;

  return {
    canonicalKey: nameNorm,
    exerciseName: input.exerciseName,
    posture,
    apparatus,
    modality,
    motionKind,
    cameraView,
    spineState,
    armState,
    legState,
    requiresStraightArms,
    requiresLumbarFloorContact,
    isUnilateral,
    isInverted,
    isSuspended,
    elevationState,
    benchAngleDeg,
    gripOrientation,
    stanceWidth,
    anatomicalMovements,
    functionalPatterns,
    biomechanicalDetailsSummary,
    confidence,
    extractedSignals: signals,
    summaryLine,
    recommendedPattern,
    synthesizedArchetype,
  };
}

/**
 * Anti-Contradiction Guard: compares a candidate 2D pattern against the interpreted
 * written technique and blocks any biomechanical mismatch (posture, gravity, elbow lock,
 * leg shape, modality).
 */
export function validatePatternCoherence(
  interpreted: InterpretedBiomechanics,
  candidatePattern?: ExerciseSchematicPattern
): BiomechanicalCoherenceReport {
  if (!candidatePattern) {
    return {
      coherent: false,
      score: 0,
      contradictions: ['Sin patrón 2D candidato asignado.'],
      verifiedChecks: [],
    };
  }

  const profile = PATTERN_BIOMECHANICAL_PROFILES[candidatePattern];
  if (!profile) {
    return {
      coherent: false,
      score: 0,
      contradictions: [`Patrón desconocido: ${candidatePattern}`],
      verifiedChecks: [],
    };
  }

  const contradictions: string[] = [];
  const verifiedChecks: string[] = [];

  // 1. Posture & Gravity orientation check
  if (!profile.postures.includes(interpreted.posture)) {
    contradictions.push(
      `Contradicción postural: técnica indica "${POSTURE_LABELS[interpreted.posture]}" pero el patrón "${candidatePattern}" corresponde a otra orientación.`
    );
  } else {
    verifiedChecks.push(`Orientación corporal coherente (${POSTURE_LABELS[interpreted.posture]})`);
  }

  // 2. Supine vs Prone hard guard (prevents Hollow <-> Plank bugs forever!)
  const techIsSupine =
    interpreted.posture === 'supine_floor' ||
    interpreted.posture === 'supine_bench' ||
    interpreted.posture === 'bridge_supine';
  const techIsProne = interpreted.posture === 'prone_floor';

  if (techIsSupine && profile.isProne) {
    contradictions.push('Contradicción de gravedad: técnica es boca arriba (supino) y el patrón es boca abajo (prono).');
  } else if (techIsProne && profile.isSupine) {
    contradictions.push('Contradicción de gravedad: técnica es boca abajo (prono) y el patrón es boca arriba (supino).');
  } else {
    verifiedChecks.push('Plano de gravedad verificado');
  }

  // 3. Hanging vs Support/Floor hard guard
  if (interpreted.posture === 'hanging' && !profile.isHanging) {
    contradictions.push('Contradicción de suspensión: técnica es colgado en barra/anillas y el patrón no es en suspensión.');
  }
  if (interpreted.posture !== 'hanging' && profile.isHanging) {
    contradictions.push('Contradicción de apoyo: el patrón es colgado pero la técnica no describe suspensión.');
  }

  // 4. Straight-arm lock hard guard (prevents Planche -> Pushup or Front Lever -> Pullup!)
  if (
    interpreted.requiresStraightArms &&
    profile.allowsBentArms &&
    !profile.requiresStraightArms &&
    candidatePattern !== 'muscle_up'
  ) {
    contradictions.push(
      `Contradicción articular: la técnica exige codos bloqueados/brazos rectos pero "${candidatePattern}" flexiona los codos.`
    );
  } else {
    verifiedChecks.push('Cinemática de codo/hombro coherente');
  }

  // 5. Leg configuration check for specialized progressions (Tuck vs Full vs V-Sit)
  if (interpreted.legState === 'tucked' && profile.legFamily === 'l_sit') {
    contradictions.push('Contradicción de progresión: técnica indica rodillas recogidas (Tuck) y el patrón muestra piernas extendidas.');
  }
  if (interpreted.legState === 'v_angle_high' && profile.legFamily === 'l_sit') {
    contradictions.push('Contradicción de ángulo de cadera: técnica supera los 90° (V-Sit/Manna) y el patrón es L-Sit a 90°.');
  }

  // 6. Modality check (isometric vs oscillating/dynamic)
  if (interpreted.motionKind === 'oscillation' && profile.isIsometricOnly) {
    contradictions.push('Contradicción de modalidad: técnica describe balanceo dinámico y el patrón es estático.');
  }

  const score = Math.max(0, 100 - contradictions.length * 34);
  return {
    coherent: contradictions.length === 0,
    score,
    contradictions,
    verifiedChecks,
  };
}
