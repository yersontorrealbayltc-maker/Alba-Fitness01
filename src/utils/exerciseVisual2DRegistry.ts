import type {
  ExerciseSchematicPattern,
  ExerciseVisual2DMetadata,
  Visual2DCameraView,
  Visual2DModality,
  Visual2DStatus,
} from '../trainingEngine/types';
import { normalizeExerciseKey } from './fitnessUtils';
import { ALL_STATIC_SKILL_STAGES } from '../trainingEngine/staticSkillProgressions';

export interface PatternVisualSpec {
  modality: Visual2DModality;
  cameraView: Visual2DCameraView;
  phasesCount: 1 | 2;
  variantLabel: string;
  equipmentCue: string;
}

export const PATTERN_VISUAL_SPECS: Record<ExerciseSchematicPattern, PatternVisualSpec> = {
  // L-Sit & Compression family (Fase 2)
  l_sit: {
    modality: 'isometric',
    cameraView: 'side',
    phasesCount: 1,
    variantLabel: 'L-Sit completo en paralelas',
    equipmentCue: 'Paralelas bajas · Brazos bloqueados y piernas a 90°',
  },
  l_sit_floor: {
    modality: 'isometric',
    cameraView: 'side',
    phasesCount: 1,
    variantLabel: 'L-Sit completo en suelo',
    equipmentCue: 'Suelo · Palmas firmes, cadera y talones elevados',
  },
  tuck_l_sit: {
    modality: 'isometric',
    cameraView: 'side',
    phasesCount: 1,
    variantLabel: 'Tuck L-Sit (rodillas al pecho)',
    equipmentCue: 'Paralelas o suelo · Rodillas recogidas y hombros deprimidos',
  },
  one_leg_l_sit: {
    modality: 'isometric',
    cameraView: 'side',
    phasesCount: 1,
    variantLabel: 'L-Sit a una pierna',
    equipmentCue: 'Paralelas · Una pierna extendida y otra recogida',
  },
  v_sit: {
    modality: 'isometric',
    cameraView: 'side',
    phasesCount: 1,
    variantLabel: 'V-Sit (compresión alta > 90°)',
    equipmentCue: 'Paralelas o suelo · Piernas elevadas en V por encima de la horizontal',
  },
  seated_compression: {
    modality: 'dynamic',
    cameraView: 'side',
    phasesCount: 2,
    variantLabel: 'Compresión activa sentada en pica',
    equipmentCue: 'Suelo · Glúteos apoyados y manos adelantadas empujando',
  },

  // Hollow Body & Supine Core family (Fase 3)
  hollow_hold: {
    modality: 'isometric',
    cameraView: 'side',
    phasesCount: 1,
    variantLabel: 'Hollow Body Hold completo (brazos arriba)',
    equipmentCue: 'Colchoneta · Lumbar pegada al suelo en curva hueca',
  },
  hollow_hold_arms_side: {
    modality: 'isometric',
    cameraView: 'side',
    phasesCount: 1,
    variantLabel: 'Hollow Body Hold (brazos junto al cuerpo)',
    equipmentCue: 'Colchoneta · Lumbar pegada al suelo, palanca intermedia',
  },
  tuck_hollow_hold: {
    modality: 'isometric',
    cameraView: 'side',
    phasesCount: 1,
    variantLabel: 'Tuck Hollow Hold (rodillas recogidas)',
    equipmentCue: 'Colchoneta · Lumbar pegada, rodillas flexionadas a 90°',
  },
  one_leg_hollow_hold: {
    modality: 'isometric',
    cameraView: 'side',
    phasesCount: 1,
    variantLabel: 'Hollow Hold a una pierna',
    equipmentCue: 'Colchoneta · Una rodilla recogida y una pierna extendida',
  },
  hollow_rocks: {
    modality: 'dynamic',
    cameraView: 'side',
    phasesCount: 2,
    variantLabel: 'Hollow Body Rocks (balanceo hueco)',
    equipmentCue: 'Colchoneta · Balanceo continuo manteniendo curva hueca',
  },
  dragon_flag: {
    modality: 'dynamic',
    cameraView: 'side',
    phasesCount: 2,
    variantLabel: 'Dragon Flag (apoyo escapular en banco)',
    equipmentCue: 'Banco · Agarre detrás de la cabeza y cuerpo rígido desde hombros',
  },

  // Calisthenics & Gymnastics family (Fase 4)
  planche_lean: {
    modality: 'isometric',
    cameraView: 'side',
    phasesCount: 1,
    variantLabel: 'Planche Lean (inclinación adelantada)',
    equipmentCue: 'Suelo o paralelas · Hombros por delante de muñecas, codos rectos',
  },
  tuck_planche: {
    modality: 'isometric',
    cameraView: 'side',
    phasesCount: 1,
    variantLabel: 'Tuck Planche (suspensión agrupada)',
    equipmentCue: 'Paralelas o suelo · Rodillas recogidas, cadera a altura de hombros',
  },
  planche: {
    modality: 'isometric',
    cameraView: 'side',
    phasesCount: 1,
    variantLabel: 'Straddle / Full Planche horizontal',
    equipmentCue: 'Paralelas o suelo · Cuerpo horizontal en apoyo de brazos rectos',
  },
  tuck_front_lever: {
    modality: 'isometric',
    cameraView: 'side',
    phasesCount: 1,
    variantLabel: 'Tuck Front Lever en barra',
    equipmentCue: 'Barra fija · Espalda horizontal y brazos 100% extendidos',
  },
  front_lever: {
    modality: 'isometric',
    cameraView: 'side',
    phasesCount: 1,
    variantLabel: 'Front Lever horizontal (supino)',
    equipmentCue: 'Barra fija o anillas · Cuerpo horizontal boca arriba, brazos rectos',
  },
  back_lever: {
    modality: 'isometric',
    cameraView: 'side',
    phasesCount: 1,
    variantLabel: 'Back Lever / German Hang (prono)',
    equipmentCue: 'Barra fija o anillas · Cuerpo boca abajo en extensión posterior',
  },
  muscle_up: {
    modality: 'transition',
    cameraView: 'side',
    phasesCount: 2,
    variantLabel: 'Muscle Up (tirón explosivo + transición)',
    equipmentCue: 'Barra fija · Tirón en C al pecho y bloqueo sobre la barra',
  },
  ring_support: {
    modality: 'isometric',
    cameraView: 'front',
    phasesCount: 1,
    variantLabel: 'Soporte en Anillas (Support Hold / RTO)',
    equipmentCue: 'Anillas · Brazos bloqueados junto al tronco, hombros deprimidos',
  },
  pike_pushup: {
    modality: 'dynamic',
    cameraView: 'side',
    phasesCount: 2,
    variantLabel: 'Pike Push-Up (empuje en V invertida)',
    equipmentCue: 'Suelo · Cadera alta en pica y cabeza hacia trípode frontal',
  },
  active_hang: {
    modality: 'dynamic',
    cameraView: 'side',
    phasesCount: 2,
    variantLabel: 'Cuelgue activo / Dominada escapular',
    equipmentCue: 'Barra fija · Codos 100% rectos, depresión escapular controlada',
  },
  tap_swing: {
    modality: 'dynamic',
    cameraView: 'side',
    phasesCount: 2,
    variantLabel: 'Tap Swing (oscilación arch-hollow)',
    equipmentCue: 'Barra fija · Arco controlado atrás y cierre hollow al frente',
  },
  pommel_support: {
    modality: 'dynamic',
    cameraView: 'front',
    phasesCount: 2,
    variantLabel: 'Soporte y traslado lateral en potro',
    equipmentCue: 'Potro / paralelas · Transferencia lateral con codos bloqueados',
  },
  wrist_prep: {
    modality: 'dynamic',
    cameraView: 'side',
    phasesCount: 2,
    variantLabel: 'Preparación articular de muñecas',
    equipmentCue: 'Suelo · Cuadrupedia con inclinación progresiva y codos rectos',
  },
  shoulder_flexion: {
    modality: 'isometric',
    cameraView: 'side',
    phasesCount: 1,
    variantLabel: 'Flexión overhead de hombro (Butcher’s Block)',
    equipmentCue: 'Banco y pica · Extensión torácica con costillas cerradas',
  },
  splits_pancake: {
    modality: 'isometric',
    cameraView: 'side',
    phasesCount: 1,
    variantLabel: 'Apertura de cadera (Pancake / Splits)',
    equipmentCue: 'Suelo · Plegado desde cadera con columna larga',
  },
  handstand: {
    modality: 'isometric',
    cameraView: 'side',
    phasesCount: 1,
    variantLabel: 'Pino / Handstand vertical',
    equipmentCue: 'Suelo / pared · Alineación vertical muñeca-hombro-cadera-tobillo',
  },
  pushup: {
    modality: 'dynamic',
    cameraView: 'side',
    phasesCount: 2,
    variantLabel: 'Flexión estricta en bloque',
    equipmentCue: 'Suelo · Cuerpo alineado y codos a 45°',
  },
  pullup_bar: {
    modality: 'dynamic',
    cameraView: 'side',
    phasesCount: 2,
    variantLabel: 'Dominada estricta en barra',
    equipmentCue: 'Barra fija · Cuelgue activo a pecho cerca de la barra',
  },
  dip_bars: {
    modality: 'dynamic',
    cameraView: 'side',
    phasesCount: 2,
    variantLabel: 'Fondos en paralelas',
    equipmentCue: 'Paralelas · Soporte firme a flexión de 90° en codos',
  },
  plank_core: {
    modality: 'isometric',
    cameraView: 'side',
    phasesCount: 1,
    variantLabel: 'Plancha frontal en antebrazos',
    equipmentCue: 'Colchoneta · Línea neutra cabeza-hombro-cadera-tobillo',
  },

  // Strength & Hypertrophy family (Fase 4)
  squat: {
    modality: 'dynamic',
    cameraView: 'side',
    phasesCount: 2,
    variantLabel: 'Sentadilla biomecánica',
    equipmentCue: 'Barra / peso corporal · Rodillas y cadera en sincronía',
  },
  deadlift_hinge: {
    modality: 'dynamic',
    cameraView: 'side',
    phasesCount: 2,
    variantLabel: 'Bisagra de cadera (Peso muerto / RDL)',
    equipmentCue: 'Barra · Cadera atrás y carga pegada a piernas',
  },
  bench_press: {
    modality: 'dynamic',
    cameraView: 'side',
    phasesCount: 2,
    variantLabel: 'Press de banca horizontal',
    equipmentCue: 'Banco · Trayectoria controlada al esternón y bloqueo',
  },
  overhead_press: {
    modality: 'dynamic',
    cameraView: 'side',
    phasesCount: 2,
    variantLabel: 'Press militar vertical de pie',
    equipmentCue: 'Barra / mancuernas · Empuje vertical sobre la cabeza',
  },
  row_pull: {
    modality: 'dynamic',
    cameraView: 'side',
    phasesCount: 2,
    variantLabel: 'Remo horizontal con torso estable',
    equipmentCue: 'Barra / mancuerna / polea · Tracción de codos a cadera',
  },
  lunge: {
    modality: 'dynamic',
    cameraView: 'side',
    phasesCount: 2,
    variantLabel: 'Zancada / Empuje unilateral',
    equipmentCue: 'Mancuernas / peso corporal · Descenso vertical 90°/90°',
  },
  lat_pulldown: {
    modality: 'dynamic',
    cameraView: 'side',
    phasesCount: 2,
    variantLabel: 'Jalón vertical al pecho en polea',
    equipmentCue: 'Polea alta · Sentado bajo rodillos, barra a clavícula',
  },
  bicep_curl: {
    modality: 'dynamic',
    cameraView: 'side',
    phasesCount: 2,
    variantLabel: 'Curl de bíceps estricto',
    equipmentCue: 'Barra Z / mancuernas · Codos pegados al torso',
  },
  triceps_extension: {
    modality: 'dynamic',
    cameraView: 'side',
    phasesCount: 2,
    variantLabel: 'Extensión de tríceps',
    equipmentCue: 'Polea / mancuerna · Codos fijos y extensión completa',
  },
  lateral_raise: {
    modality: 'dynamic',
    cameraView: 'front',
    phasesCount: 2,
    variantLabel: 'Elevaciones laterales (vista frontal)',
    equipmentCue: 'Mancuernas · Abducción al plano escapular hasta 90°',
  },
  leg_curl: {
    modality: 'dynamic',
    cameraView: 'side',
    phasesCount: 2,
    variantLabel: 'Curl femoral (flexión de rodilla)',
    equipmentCue: 'Máquina / banco · Cadera fija y talones hacia glúteos',
  },
  pallof_press: {
    modality: 'dynamic',
    cameraView: 'front',
    phasesCount: 2,
    variantLabel: 'Pallof Press antirotación',
    equipmentCue: 'Polea / banda lateral · Empuje frontal sin rotar el torso',
  },
  kettlebell_swing: {
    modality: 'dynamic',
    cameraView: 'side',
    phasesCount: 2,
    variantLabel: 'Kettlebell Swing (bisagra balística)',
    equipmentCue: 'Kettlebell · Impulso de cadera hasta altura del pecho',
  },
  olympic_lift: {
    modality: 'transition',
    cameraView: 'side',
    phasesCount: 2,
    variantLabel: 'Levantamiento olímpico (tirón + recepción)',
    equipmentCue: 'Barra olímpica · Triple extensión y recepción estable',
  },

  // Conditioning & Plyometrics family (Fase 4)
  cardio_run: {
    modality: 'dynamic',
    cameraView: 'side',
    phasesCount: 2,
    variantLabel: 'Carrera / Sprint / Técnica cíclica',
    equipmentCue: 'Pista / cinta · Postura erguida, braceo y pisada activa',
  },
  jump_plyo: {
    modality: 'dynamic',
    cameraView: 'side',
    phasesCount: 2,
    variantLabel: 'Salto pliométrico y aterrizaje',
    equipmentCue: 'Cajón / suelo · Carga de cadera y extensión vertical',
  },
  mobility: {
    modality: 'isometric',
    cameraView: 'side',
    phasesCount: 1,
    variantLabel: 'Movilidad articular controlada',
    equipmentCue: 'Suelo · Rango controlado con respiración fluida',
  },
};

function prov(
  pattern: ExerciseSchematicPattern,
  overrides?: Partial<Pick<ExerciseVisual2DMetadata, 'variantLabel' | 'equipmentCue' | 'status'>>
): ExerciseVisual2DMetadata {
  const spec = PATTERN_VISUAL_SPECS[pattern];
  return {
    pattern,
    status: overrides?.status ?? 'provisional',
    modality: spec.modality,
    cameraView: spec.cameraView,
    phasesCount: spec.phasesCount,
    variantLabel: overrides?.variantLabel ?? spec.variantLabel,
    equipmentCue: overrides?.equipmentCue ?? spec.equipmentCue,
  };
}

export function makeUnavailableVisual2D(
  reason = 'Demostración 2D específica pendiente para este movimiento. Sigue las claves técnicas escritas o usa la vista 3D si está disponible.',
  modality: Visual2DModality = 'dynamic'
): ExerciseVisual2DMetadata {
  return {
    pattern: undefined,
    status: 'unavailable',
    modality,
    cameraView: 'side',
    phasesCount: 0,
    unavailableReason: reason,
  };
}

/**
 * Explicit 2D visualization policy for EVERY canonical ID in:
 * - EXERCISE_CATALOG (cat-*)
 * - ENGINE_EXERCISES (ex-* and lib-*)
 *
 * Honesty rules (Fase 5 & 10):
 * - Specialized movements MUST use their own biomechanically faithful pattern or be explicitly marked `unavailable`.
 * - Newly created / corrected 2D SVGs are marked `provisional` (pending expert visual review), never falsely `verified`.
 */
export const CANONICAL_VISUAL_2D_BY_ID: Readonly<Record<string, ExerciseVisual2DMetadata>> = {
  // === EXERCISE_CATALOG (cat-*) ===
  'cat-pullup-prona': prov('pullup_bar'),
  'cat-pulldown-polea': prov('lat_pulldown'),
  'cat-bench-press': prov('bench_press'),
  'cat-pushups': prov('pushup'),
  'cat-dips': prov('dip_bars'),
  'cat-squat': prov('squat'),
  'cat-lunge': prov('lunge'),
  'cat-rdl': prov('deadlift_hinge'),
  'cat-row': prov('row_pull'),
  'cat-overhead-press': prov('overhead_press'),
  'cat-lateral-raise': prov('lateral_raise'),
  'cat-bicep-curl': prov('bicep_curl'),
  'cat-triceps-pushdown': prov('triceps_extension'),
  'cat-kettlebell-swing': prov('kettlebell_swing'),
  'cat-plank-core': prov('plank_core'),
  'cat-cardio-erg': prov('cardio_run'),
  'cat-leg-curl': prov('leg_curl'),
  'cat-face-pull': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para Face Pull con rotación externa en polea alta. Sigue los pasos escritos o la demo 3D.'
  ),
  'cat-scap-pullup': prov('active_hang'),
  'cat-pike-pushup': prov('pike_pushup'),
  'cat-hollow-hold': prov('hollow_hold'),
  'cat-hollow-rocks': prov('hollow_rocks'),
  'cat-dragon-flag': prov('dragon_flag'),
  'cat-muscle-up': prov('muscle_up'),
  'cat-planche': prov('planche'),
  'cat-front-lever': prov('front_lever'),
  'cat-handstand': prov('handstand'),
  'cat-lsit': prov('l_sit'),
  'cat-vsit': prov('v_sit'),
  'cat-seated-compression': prov('seated_compression'),
  'cat-back-lever': prov('back_lever'),
  'cat-ring-support': prov('ring_support'),
  'cat-wrist-prep': prov('wrist_prep'),
  'cat-shoulder-flexion': prov('shoulder_flexion'),
  'cat-splits-pancake': prov('splits_pancake'),
  'cat-pommel-support': prov('pommel_support'),
  'cat-highbar-swing': prov('tap_swing'),
  'cat-zanetti-weights': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para Elevaciones Zanetti en banco con agarre supino. Consulta las claves técnicas o la vista 3D.'
  ),
  'cat-pallof-agility': prov('pallof_press'),

  // === BASE ENGINE_EXERCISES (ex-*, 1..68) ===
  'ex-bench-barbell': prov('bench_press', { variantLabel: 'Press de banca plano con barra' }),
  'ex-incline-db-press': prov('bench_press', { variantLabel: 'Press inclinado con mancuernas' }),
  'ex-machine-chest-press': prov('bench_press', { variantLabel: 'Press convergente en máquina' }),
  'ex-cable-chest-fly': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para cruces/aducción en polea (distinto al press de banca).'
  ),
  'ex-seated-cable-row': prov('row_pull', { variantLabel: 'Remo sentado en polea baja' }),
  'ex-barbell-row': prov('row_pull', { variantLabel: 'Remo con barra pendiente' }),
  'ex-db-row': prov('row_pull', { variantLabel: 'Remo unilateral con mancuerna' }),
  'ex-lat-pulldown': prov('lat_pulldown'),
  'ex-back-squat': prov('squat', { variantLabel: 'Sentadilla trasera libre con barra' }),
  'ex-goblet-squat': prov('squat', { variantLabel: 'Sentadilla Goblet profunda' }),
  'ex-leg-press': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para prensa de piernas inclinada 45° (máquina sentada).'
  ),
  'ex-hack-squat': prov('squat', { variantLabel: 'Hack Squat guiado' }),
  'ex-front-squat-barbell': prov('squat', { variantLabel: 'Sentadilla frontal libre con barra' }),
  'ex-rdl-barbell': prov('deadlift_hinge', { variantLabel: 'Peso muerto rumano (RDL)' }),
  'ex-leg-curl': prov('leg_curl', { variantLabel: 'Curl femoral tumbado' }),
  'ex-seated-leg-curl': prov('leg_curl', { variantLabel: 'Curl femoral sentado' }),
  'ex-bulgarian-split': prov('lunge', { variantLabel: 'Sentadilla búlgara unilateral' }),
  'ex-ohp-barbell': prov('overhead_press', { variantLabel: 'Press militar de pie' }),
  'ex-lateral-raise': prov('lateral_raise'),
  'ex-face-pull': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para Face Pull con rotación externa en polea.'
  ),
  'ex-biceps-curl': prov('bicep_curl', { variantLabel: 'Curl de bíceps (barra Z / mancuernas)' }),
  'ex-triceps-overhead': prov('triceps_extension', {
    variantLabel: 'Extensión de tríceps sobre cabeza',
    equipmentCue: 'Polea o mancuerna · Codos estables y extensión completa',
  }),
  'ex-aust-row': prov('row_pull', { variantLabel: 'Remo australiano en barra baja' }),
  'ex-ring-inverted-row': prov('row_pull', { variantLabel: 'Remo invertido en anillas' }),
  'ex-ring-bulgarian-dip': prov('dip_bars', { variantLabel: 'Fondos búlgaros en anillas' }),
  'ex-scap-pullup': prov('active_hang'),
  'ex-neg-pullup': prov('pullup_bar', { variantLabel: 'Dominada excéntrica / asistida' }),
  'ex-strict-pullup': prov('pullup_bar', { variantLabel: 'Dominadas pronas estrictas' }),
  'ex-incline-pushup': prov('pushup', { variantLabel: 'Flexiones inclinadas / controladas' }),
  'ex-strict-pushup': prov('pushup', { variantLabel: 'Flexiones estrictas (Push-ups)' }),
  'ex-parallel-dips': prov('dip_bars', { variantLabel: 'Fondos en paralelas profundos' }),
  'ex-pike-pushup': prov('pike_pushup'),
  'ex-hollow-hold': prov('hollow_hold'),
  'ex-bodyweight-squat-tempo': prov('squat', { variantLabel: 'Sentadilla corporal con tempo' }),
  'ex-weighted-pullup': prov('pullup_bar', { variantLabel: 'Dominadas pronas lastradas' }),
  'ex-weighted-dip': prov('dip_bars', { variantLabel: 'Fondos en paralelas lastrados' }),
  'ex-explosive-high-pullup': prov('pullup_bar', { variantLabel: 'Dominada explosiva al pecho (High Pull)' }),
  'ex-weighted-muscleup': prov('muscle_up', { variantLabel: 'Muscle Up estricto / lastrado ligero' }),
  ...Object.fromEntries(
    ALL_STATIC_SKILL_STAGES.flatMap((stage) => {
      const meta = stage.dedicatedVisual2DPattern
        ? prov(stage.dedicatedVisual2DPattern, { variantLabel: stage.name })
        : makeUnavailableVisual2D(
            `Dibujo 2D específico pendiente para ${stage.name} (no se reutiliza el dibujo de otra etapa).`
          );
      return [
        [stage.exerciseId, meta],
        [stage.catalogId, meta],
      ];
    })
  ),
  'ex-planche-negatives': prov('planche', { variantLabel: 'Negativas controladas de Planche' }),
  'ex-pseudo-planche-pushup': prov('planche_lean', {
    variantLabel: 'Pseudo Planche Push-Ups (hombros adelantados)',
  }),
  'ex-tuck-planche-pushup': prov('tuck_planche', { variantLabel: 'Tuck Planche Push-Ups / Press' }),
  'ex-planche-scap-shrugs': prov('planche_lean', { variantLabel: 'Protracción escapular en Planche Lean' }),
  'ex-planche-zanetti-press': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para Elevaciones Zanetti en banco (brazos rectos supinos).'
  ),
  'ex-front-lever-negatives': prov('front_lever', { variantLabel: 'Negativas lentas de Front Lever' }),
  'ex-front-lever-raises': prov('front_lever', { variantLabel: 'Front Lever Raises (brazos rectos)' }),
  'ex-front-lever-rows': prov('tuck_front_lever', { variantLabel: 'Tuck / Adv Tuck Front Lever Rows' }),
  'ex-straight-arm-lat-pull': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para pullover en polea/banda a brazos rectos.'
  ),
  'ex-dragon-flag-prep': prov('dragon_flag', { variantLabel: 'Dragon Flag progresivo / Negativas' }),
  'ex-wall-handstand': prov('handstand', { variantLabel: 'Pino pecho a la pared + Heel/Toe Pulls' }),
  'ex-lsit-parallettes': prov('l_sit', { variantLabel: 'L-Sit completo en paralelas o suelo' }),
  'ex-skin-cat-back-lever': prov('back_lever', { variantLabel: 'Skin the Cat / German Hang y Back Lever' }),
  'ex-gym-wrist-prep': prov('wrist_prep'),
  'ex-gym-pike-compression': prov('seated_compression'),
  'ex-gym-shoulder-flexion': prov('shoulder_flexion'),
  'ex-gym-splits-pancake': prov('splits_pancake'),
  'ex-gym-ring-support': prov('ring_support'),
  'ex-gym-pommel-circles': prov('pommel_support'),
  'ex-gym-highbar-swing': prov('tap_swing'),
  'ex-gym-zanetti-weights': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para Elevaciones Zanetti y rotación externa con mancuerna.'
  ),
  'ex-hiit-kb-swing': prov('kettlebell_swing'),
  'ex-end-zone2': prov('cardio_run', { variantLabel: 'Carrera continua Zona 2' }),
  'ex-pwr-box-jump': prov('jump_plyo', { variantLabel: 'Salto pliométrico al cajón' }),
  'ex-pwr-sprint': prov('cardio_run', { variantLabel: 'Sprints cortos de aceleración' }),
  'ex-spt-pallof-agility': prov('pallof_press', { variantLabel: 'Pallof Press antirotación' }),

  // === LIBRARY EXERCISES (lib-*, 69..201) ===
  'lib-sentadilla-frontal': prov('squat', { variantLabel: 'Sentadilla frontal' }),
  'lib-sentadilla-con-peso-corporal': prov('squat', { variantLabel: 'Sentadilla con peso corporal' }),
  'lib-peso-muerto-convencional': prov('deadlift_hinge', { variantLabel: 'Peso muerto convencional' }),
  'lib-peso-muerto-sumo': prov('deadlift_hinge', { variantLabel: 'Peso muerto sumo' }),
  'lib-peso-muerto-con-barra-hexagonal': prov('deadlift_hinge', { variantLabel: 'Peso muerto con barra hexagonal' }),
  'lib-hip-thrust': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para Hip Thrust con espalda apoyada en banco (distinto a bisagra de pie).'
  ),
  'lib-puente-de-gluteo': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para puente de glúteo supino en suelo.'
  ),
  'lib-zancada-caminando': prov('lunge', { variantLabel: 'Zancada caminando' }),
  'lib-subida-al-cajon-step-up': prov('lunge', { variantLabel: 'Subida al cajón (step-up)' }),
  'lib-curl-nordico': prov('leg_curl', {
    variantLabel: 'Curl nórdico (excéntrica de isquios)',
    equipmentCue: 'Tobillos fijados · Control excéntrico de rodilla',
  }),
  'lib-elevacion-de-talones-de-pie': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para elevación de talones de pie (flexión plantar).'
  ),
  'lib-sentadilla-pistol': prov('squat', { variantLabel: 'Sentadilla pistol unilateral' }),
  'lib-press-de-hombros-con-mancuernas': prov('overhead_press', { variantLabel: 'Press de hombros con mancuernas' }),
  'lib-press-landmine': prov('overhead_press', { variantLabel: 'Press landmine diagonal' }),
  'lib-press-de-banca-con-mancuernas': prov('bench_press', { variantLabel: 'Press de banca con mancuernas' }),
  'lib-dominada-supina-chin-up': prov('pullup_bar', { variantLabel: 'Dominada supina (chin-up)' }),
  'lib-remo-en-polea-sentado': prov('row_pull', { variantLabel: 'Remo en polea sentado' }),
  'lib-dominada-con-agarre-neutro': prov('pullup_bar', { variantLabel: 'Dominada con agarre neutro' }),
  'lib-plancha-frontal': prov('plank_core'),
  'lib-plancha-lateral': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para plancha lateral (apoyo lateral sobre un antebrazo).',
    'isometric'
  ),
  'lib-rueda-abdominal': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para rueda abdominal (rollout dinámico).'
  ),
  'lib-pallof-press': prov('pallof_press'),
  'lib-paseo-del-granjero': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para paseo del granjero con carga bilateral.'
  ),
  'lib-elevacion-de-piernas-colgado': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para elevación de piernas colgado en barra.'
  ),
  'lib-bicho-muerto-dead-bug': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para Dead Bug (bicho muerto supino contralateral).'
  ),
  'lib-bird-dog': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para Bird Dog en cuadrupedia contralateral.'
  ),
  'lib-curl-martillo': prov('bicep_curl', { variantLabel: 'Curl martillo agarre neutro' }),
  'lib-curl-predicador': prov('bicep_curl', { variantLabel: 'Curl predicador en banco' }),
  'lib-extension-de-triceps-en-polea': prov('triceps_extension', { variantLabel: 'Extensión de tríceps en polea' }),
  'lib-press-frances': prov('triceps_extension', { variantLabel: 'Press francés (extensión de codo)' }),
  'lib-pajaros-aperturas-inversas': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para pájaros / aperturas inversas inclinadas.'
  ),
  'lib-aperturas-con-mancuernas': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para aperturas con mancuernas en banco.'
  ),
  'lib-cruce-de-poleas': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para cruce de poleas para pectoral.'
  ),
  'lib-extension-de-cuadriceps': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para extensión de cuádriceps sentado en máquina.'
  ),
  'lib-elevacion-de-talones-sentado': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para elevación de talones sentado (sóleo).'
  ),
  'lib-encogimientos-de-trapecio': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para encogimientos de trapecio de pie.'
  ),
  'lib-abduccion-de-cadera-en-maquina': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para abducción de cadera sentado en máquina.'
  ),
  'lib-crunch-en-polea': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para crunch abdominal de rodillas en polea alta.'
  ),
  'lib-pullover-con-mancuerna': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para pullover con mancuerna en banco.'
  ),
  'lib-flexiones-en-diamante': prov('pushup', { variantLabel: 'Flexiones en diamante' }),
  'lib-flexiones-arqueras': prov('pushup', { variantLabel: 'Flexiones arqueras' }),
  'lib-flexiones-declinadas': prov('pushup', { variantLabel: 'Flexiones declinadas' }),
  'lib-flexiones-en-pino-contra-la-pared-hspu': prov('pike_pushup', {
    variantLabel: 'Flexiones en pino contra la pared (HSPU)',
    equipmentCue: 'Pared · Empuje vertical invertido con cabeza adelantada',
  }),
  'lib-fondos-en-banco': prov('dip_bars', { variantLabel: 'Fondos en banco' }),
  'lib-muscle-up-en-barra': prov('muscle_up', { variantLabel: 'Muscle-up en barra' }),
  'lib-pull-up-con-l-sit': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para Pull-Up combinado con L-Sit en suspensión.'
  ),
  'lib-v-sit': prov('v_sit'),
  'lib-dragon-flag': prov('dragon_flag'),
  'lib-human-flag-progresion': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para Human Flag en poste vertical (suspensión lateral).',
    'isometric'
  ),
  'lib-handstand-libre': prov('handstand', { variantLabel: 'Handstand libre' }),
  'lib-skin-the-cat': prov('back_lever', { variantLabel: 'Skin the Cat en barra / anillas' }),
  'lib-sentadilla-con-salto': prov('jump_plyo', { variantLabel: 'Sentadilla con salto' }),
  'lib-puente-bridge-en-el-suelo': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para puente gimnástico (bridge) de extensión torácica.',
    'isometric'
  ),
  'lib-dominada-a-una-mano-progresion': prov('pullup_bar', { variantLabel: 'Dominada a una mano (progresión)' }),
  'lib-rueda-lateral': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para rueda lateral acrobática (cartwheel).'
  ),
  'lib-rodada-adelante': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para rodada adelante gimnástica en colchoneta.'
  ),
  'lib-kip-en-barra': prov('tap_swing', { variantLabel: 'Kip y oscilación en barra fija' }),
  'lib-cruz-de-hierro-progresion-con-banda': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para Cruz de Hierro (Iron Cross) en anillas.',
    'isometric'
  ),
  'lib-giro-gigante-en-barra-fija': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para giro gigante en barra fija (requiere supervisión directa).'
  ),
  'lib-salto-mortal-hacia-atras-progresion': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para progresión de salto mortal atrás (elemento acrobático con supervisión).'
  ),
  'lib-rondada-y-flic-flac-progresion': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para rondada y flic-flac (elemento acrobático con supervisión).'
  ),
  'lib-equilibrio-en-la-viga-postura': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para postura y equilibrio sobre viga de gimnasia.',
    'isometric'
  ),
  'lib-intervalos-largos-de-carrera': prov('cardio_run', { variantLabel: 'Intervalos largos de carrera' }),
  'lib-fartlek': prov('cardio_run', { variantLabel: 'Fartlek (cambios de ritmo en carrera)' }),
  'lib-carrera-en-cuesta': prov('cardio_run', { variantLabel: 'Carrera en cuesta' }),
  'lib-ciclismo-en-bicicleta': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para ciclismo en bicicleta (no se sustituye por carrera).'
  ),
  'lib-remo-ergometro': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para remo ergómetro cíclico (distinto al remo con barra).'
  ),
  'lib-natacion-crol': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para natación estilo crol en piscina.'
  ),
  'lib-comba-cuerda-de-saltar': prov('jump_plyo', { variantLabel: 'Comba (saltos reactivos)' }),
  'lib-caminata-inclinada-en-cinta': prov('cardio_run', { variantLabel: 'Caminata inclinada en cinta' }),
  'lib-ergometro-de-esqui-ski-erg': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para ergómetro de esquí (SkiErg).'
  ),
  'lib-escaladora-escaleras': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para escaladora / subida de escaleras.'
  ),
  'lib-eliptica': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para bicicleta elíptica.'
  ),
  'lib-natacion-de-aguas-abiertas': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para natación en aguas abiertas.'
  ),
  'lib-burpee': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para Burpee completo (secuencia multifase suelo + salto).'
  ),
  'lib-mountain-climbers': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para Mountain Climbers dinámicos en plancha alta.'
  ),
  'lib-jumping-jacks': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para Jumping Jacks en vista frontal.'
  ),
  'lib-sprints-en-bicicleta': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para sprints en bicicleta estática / assault bike.'
  ),
  'lib-cuerdas-de-batalla': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para cuerdas de batalla (battle ropes).'
  ),
  'lib-thruster-con-mancuernas': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para Thruster con mancuernas (compuesto sentadilla + press).'
  ),
  'lib-sprint-en-trineo': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para sprint empujando trineo.'
  ),
  'lib-tabata-protocolo-20-10': makeUnavailableVisual2D(
    'Protocolo metabólico de intervalos 20/10 sin postura fija única: consulta las instrucciones técnicas.'
  ),
  'lib-circuito-de-estaciones': makeUnavailableVisual2D(
    'Formato de circuito multiestación sin postura única: consulta las indicaciones de cada estación.'
  ),
  'lib-pasadas-de-remo-500-m': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para pasadas en ergómetro de remo 500 m.'
  ),
  'lib-arrancada-snatch': prov('olympic_lift', { variantLabel: 'Arrancada (Snatch)' }),
  'lib-cargada-clean': prov('olympic_lift', { variantLabel: 'Cargada (Clean)' }),
  'lib-cargada-de-potencia-power-clean': prov('olympic_lift', { variantLabel: 'Cargada de potencia (Power Clean)' }),
  'lib-envion-jerk': prov('olympic_lift', { variantLabel: 'Envión (Jerk)' }),
  'lib-sentadilla-overhead': prov('squat', { variantLabel: 'Sentadilla overhead' }),
  'lib-thruster-con-barra': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para Thruster con barra (compuesto sentadilla frontal + press).'
  ),
  'lib-wall-ball': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para Wall Ball (sentadilla + lanzamiento a diana).'
  ),
  'lib-doble-salto-de-cuerda-double-under': prov('jump_plyo', { variantLabel: 'Doble salto de cuerda (Double Under)' }),
  'lib-toes-to-bar': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para Toes-to-Bar en barra fija.'
  ),
  'lib-subida-de-cuerda': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para subida de cuerda vertical.'
  ),
  'lib-burpee-sobre-la-barra': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para Burpee sobre la barra (multifase).'
  ),
  'lib-devil-press': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para Devil Press con mancuernas (burpee + arrancada).'
  ),
  'lib-turkish-get-up': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para Turkish Get-Up (secuencia completa de 7 fases).'
  ),
  'lib-ghd-sit-up': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para GHD Sit-Up en banco glute-ham.'
  ),
  'lib-zancada-con-barra-sobre-la-cabeza-overhead-lunge': prov('lunge', { variantLabel: 'Zancada overhead con barra' }),
  'lib-salto-en-profundidad-drop-jump': prov('jump_plyo', { variantLabel: 'Salto en profundidad (Drop Jump)' }),
  'lib-salto-en-largo-sin-carrera': prov('jump_plyo', { variantLabel: 'Salto en largo sin carrera' }),
  'lib-saltos-de-vallas-hurdle-hops': prov('jump_plyo', { variantLabel: 'Saltos de vallas (Hurdle Hops)' }),
  'lib-bounds-zancadas-saltadas': prov('lunge', { variantLabel: 'Bounds (zancadas saltadas)' }),
  'lib-saltos-laterales-skater': prov('jump_plyo', { variantLabel: 'Saltos laterales (Skater)' }),
  'lib-split-squat-jump': prov('lunge', { variantLabel: 'Split Squat Jump' }),
  'lib-flexion-pliometrica': prov('pushup', { variantLabel: 'Flexión pliométrica' }),
  'lib-lanzamiento-de-balon-medicinal-sobre-la-cabeza': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para lanzamiento de balón medicinal sobre la cabeza.'
  ),
  'lib-lanzamiento-de-balon-medicinal-rotacional': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para lanzamiento rotacional de balón medicinal.'
  ),
  'lib-saltos-a-una-pierna': prov('jump_plyo', { variantLabel: 'Saltos a una pierna' }),
  'lib-salto-con-sentadilla-jump-squat-con-carga-ligera': prov('jump_plyo', { variantLabel: 'Jump Squat con carga ligera' }),
  'lib-a-skip-y-b-skip': prov('cardio_run', { variantLabel: 'A-Skip y B-Skip (técnica de carrera)' }),
  'lib-sprint-lanzado-30-60-m': prov('cardio_run', { variantLabel: 'Sprint lanzado 30-60 m' }),
  'lib-shuttle-run-5-10-5': prov('cardio_run', { variantLabel: 'Shuttle run 5-10-5 (agilidad)' }),
  'lib-cambios-de-direccion-en-v': prov('cardio_run', { variantLabel: 'Cambios de dirección en V' }),
  'lib-escalera-de-coordinacion': prov('cardio_run', { variantLabel: 'Escalera de coordinación' }),
  'lib-copenhagen-plank': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para Copenhagen Plank (plancha lateral aductora en banco).',
    'isometric'
  ),
  'lib-rotacion-con-landmine': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para rotación de core con landmine.'
  ),
  'lib-elevacion-tibial-tibialis-raise': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para elevación tibial (dorsiflexión de pie contra pared).'
  ),
  'lib-entrenamiento-de-agarre-colgado-pasivo': prov('active_hang', {
    variantLabel: 'Cuelgue pasivo / agarre en barra',
    equipmentCue: 'Barra fija · Cuelgue vertical controlando agarre y hombros',
  }),
  'lib-ytw-hombros': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para secuencia escapular Y-T-W.'
  ),
  'lib-rotacion-externa-con-banda': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para rotación externa de hombro con banda elástica.'
  ),
  'lib-hip-airplane': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para Hip Airplane (rotación pélvica monopodal).'
  ),
  'lib-movilidad-de-tobillo-en-pared': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para dorsiflexión de tobillo rodilla a pared.'
  ),
  'lib-rotacion-toracica-en-cuadrupedia': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para rotación torácica en cuadrupedia.'
  ),
  'lib-postura-del-bebe-feliz-apertura-de-cadera': prov('splits_pancake', {
    variantLabel: 'Apertura de cadera (movilidad)',
  }),
  'lib-lanzamiento-de-peso-shot-put-tecnica-basica': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para técnica básica de lanzamiento de peso (shot put).'
  ),
  'lib-entrenamiento-de-cuello-arnes-o-bandas': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para fortalecimiento cervical con arnés o banda.'
  ),
  'lib-empuje-de-trineo-pesado': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para empuje de trineo pesado (sled push).'
  ),
  'lib-acarreo-con-yugo': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para acarreo con yugo (yoke carry).'
  ),
  'lib-levantamiento-de-piedra-atlas-stone': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para levantamiento de piedra Atlas.'
  ),
  'lib-press-de-tronco-log-press': prov('overhead_press', { variantLabel: 'Press de tronco (Log Press)' }),
  'lib-arrastre-de-neumatico': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para arrastre de neumático con arnés.'
  ),
  'lib-bolsa-de-arena-al-hombro': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para carga de bolsa de arena al hombro (sandbag).'
  ),
};

/**
 * Exact normalized names & unambiguous progression variants for direct lookup
 * (especially all L-Sit, Hollow Body, Dragon Flag, Planche, Lever & Calisthenics variants).
 */
const EXACT_VARIANT_VISUAL_2D: Readonly<Record<string, ExerciseVisual2DMetadata>> = {
  // L-Sit variants (Fase 2)
  'l-sit': prov('l_sit'),
  'l sit': prov('l_sit'),
  'l-sit completo': prov('l_sit'),
  'full l-sit': prov('l_sit'),
  'l-sit en paralelas': prov('l_sit'),
  'l sit en paralelas': prov('l_sit'),
  'l-sit en suelo': prov('l_sit_floor'),
  'l sit en suelo': prov('l_sit_floor'),
  'floor l-sit': prov('l_sit_floor'),
  'tuck l-sit': prov('tuck_l_sit'),
  'tuck l sit': prov('tuck_l_sit'),
  'l-sit agrupado': prov('tuck_l_sit'),
  'one leg l-sit': prov('one_leg_l_sit'),
  'one-leg l-sit': prov('one_leg_l_sit'),
  'l-sit a una pierna': prov('one_leg_l_sit'),
  'l-sit una pierna': prov('one_leg_l_sit'),
  'v-sit': prov('v_sit'),
  'v sit': prov('v_sit'),
  'v-sit progresivo': prov('v_sit'),
  'compresion activa de pica': prov('seated_compression'),
  'compresion activa sentada': prov('seated_compression'),
  'compresion en pica sentada': prov('seated_compression'),
  'seated pike compression': prov('seated_compression'),
  'manna': makeUnavailableVisual2D(
    'Demostración 2D específica pendiente para Manna (requiere validación biomecánica propia; no se sustituye por L-Sit ni V-Sit).',
    'isometric'
  ),

  // Hollow Body variants (Fase 3)
  'hollow body hold': prov('hollow_hold'),
  'hollow body': prov('hollow_hold'),
  'hollow hold': prov('hollow_hold'),
  'posicion hueca': prov('hollow_hold'),
  'posicion hueca gimnastica': prov('hollow_hold'),
  'hollow hold brazos al costado': prov('hollow_hold_arms_side'),
  'hollow body brazos junto al cuerpo': prov('hollow_hold_arms_side'),
  'tuck hollow hold': prov('tuck_hollow_hold'),
  'tuck hollow': prov('tuck_hollow_hold'),
  'tuck hollow body': prov('tuck_hollow_hold'),
  'hollow hold una pierna': prov('one_leg_hollow_hold'),
  'hollow body una pierna': prov('one_leg_hollow_hold'),
  'one leg hollow hold': prov('one_leg_hollow_hold'),
  'hollow body rocks': prov('hollow_rocks'),
  'hollow rocks': prov('hollow_rocks'),

  // Dragon Flag (strictly separated from Hollow Body Hold)
  'dragon flag': prov('dragon_flag'),
  'dragon flag progresivo': prov('dragon_flag'),
  'dragon flag negativos': prov('dragon_flag'),
  'negativas de dragon flag': prov('dragon_flag'),

  // Planche variants (never reuse another stage's drawing when a stage drawing is missing)
  'planche lean': prov('planche_lean'),
  'tuck planche': prov('tuck_planche'),
  'tuck planche hold': prov('tuck_planche'),
  'advanced tuck planche': makeUnavailableVisual2D(
    'Dibujo 2D específico pendiente para Advanced Tuck Planche (no se reutiliza el dibujo de otra etapa).'
  ),
  'adv tuck planche': makeUnavailableVisual2D(
    'Dibujo 2D específico pendiente para Advanced Tuck Planche (no se reutiliza el dibujo de otra etapa).'
  ),
  'one-leg planche': makeUnavailableVisual2D(
    'Dibujo 2D específico pendiente para One-Leg Planche (no se reutiliza el dibujo de otra etapa).'
  ),
  'one leg planche': makeUnavailableVisual2D(
    'Dibujo 2D específico pendiente para One-Leg Planche (no se reutiliza el dibujo de otra etapa).'
  ),
  'straddle planche': makeUnavailableVisual2D(
    'Dibujo 2D específico pendiente para Straddle Planche (no se reutiliza el dibujo de otra etapa).'
  ),
  'half-lay planche': makeUnavailableVisual2D(
    'Dibujo 2D específico pendiente para Half-Lay Planche (no se reutiliza el dibujo de otra etapa).'
  ),
  'half lay planche': makeUnavailableVisual2D(
    'Dibujo 2D específico pendiente para Half-Lay Planche (no se reutiliza el dibujo de otra etapa).'
  ),
  'full planche': prov('planche', { variantLabel: 'Full Planche' }),
  'planche': prov('planche'),
  'pseudo planche push-ups': prov('planche_lean', { variantLabel: 'Pseudo Planche Push-Ups' }),
  'pseudo planche push ups': prov('planche_lean', { variantLabel: 'Pseudo Planche Push-Ups' }),

  // Lever, Muscle-Up, Ring Support, Pike Push-Up
  'tuck front lever': prov('tuck_front_lever'),
  'tuck front lever hold': prov('tuck_front_lever'),
  'advanced tuck front lever': makeUnavailableVisual2D(
    'Dibujo 2D específico pendiente para Advanced Tuck Front Lever (no se reutiliza el dibujo de otra etapa).'
  ),
  'adv tuck front lever': makeUnavailableVisual2D(
    'Dibujo 2D específico pendiente para Advanced Tuck Front Lever (no se reutiliza el dibujo de otra etapa).'
  ),
  'one-leg front lever': makeUnavailableVisual2D(
    'Dibujo 2D específico pendiente para One-Leg Front Lever (no se reutiliza el dibujo de otra etapa).'
  ),
  'one leg front lever': makeUnavailableVisual2D(
    'Dibujo 2D específico pendiente para One-Leg Front Lever (no se reutiliza el dibujo de otra etapa).'
  ),
  'half-lay front lever': makeUnavailableVisual2D(
    'Dibujo 2D específico pendiente para Half-Lay Front Lever (no se reutiliza el dibujo de otra etapa).'
  ),
  'half lay front lever': makeUnavailableVisual2D(
    'Dibujo 2D específico pendiente para Half-Lay Front Lever (no se reutiliza el dibujo de otra etapa).'
  ),
  'straddle front lever': makeUnavailableVisual2D(
    'Dibujo 2D específico pendiente para Straddle Front Lever (no se reutiliza el dibujo de otra etapa).'
  ),
  'front lever': prov('front_lever'),
  'front lever hold': prov('front_lever'),
  'full front lever': prov('front_lever', { variantLabel: 'Full Front Lever' }),
  'back lever': prov('back_lever'),
  'back lever en anillas': prov('back_lever'),
  'german hang': prov('back_lever', { variantLabel: 'German Hang controlado' }),
  'skin the cat': prov('back_lever', { variantLabel: 'Skin the Cat' }),
  'muscle up': prov('muscle_up'),
  'muscle-up': prov('muscle_up'),
  'muscle-up estricto': prov('muscle_up'),
  'muscle up estricto': prov('muscle_up'),
  'ring support': prov('ring_support'),
  'rto support': prov('ring_support', { variantLabel: 'RTO Support Hold en anillas' }),
  'soporte en anillas': prov('ring_support'),
  'pike push-up': prov('pike_pushup'),
  'pike push-ups': prov('pike_pushup'),
  'pike push ups': prov('pike_pushup'),
  'pike pushup': prov('pike_pushup'),
  'flexiones en pica': prov('pike_pushup'),
  'active hang': prov('active_hang'),
  'cuelgue activo': prov('active_hang'),
  'dominadas escapulares': prov('active_hang'),
  'tap swings': prov('tap_swing'),
  'tap swing': prov('tap_swing'),
  'plancha abdominal': prov('plank_core'),
  'plancha frontal': prov('plank_core'),
};

/**
 * Resolves the canonical 2D visualization policy for an exercise.
 * Priority:
 *  1. Exact normalized variant name (so "Tuck L-Sit", "V-Sit", "Hollow Rocks", "L-Sit en suelo", "Manna", "Dragon Flag" resolve to their exact variant even if paired with a parent catalog ID).
 *  2. Exact canonical ID in CANONICAL_VISUAL_2D_BY_ID.
 *  3. Safe, specialized variant phrases (never falls back to generic plank_core/pushup/pullup_bar/overhead_press!).
 *  4. Honest `unavailable` fallback.
 */
export function resolveExerciseVisual2D(
  exerciseName: string,
  canonicalId?: string
): ExerciseVisual2DMetadata {
  const norm = normalizeExerciseKey(exerciseName);

  // 1. Exact variant name takes precedence for specific progression queries (e.g. "Tuck L-Sit", "Manna", "Hollow Body Rocks")
  if (norm && EXACT_VARIANT_VISUAL_2D[norm]) {
    return EXACT_VARIANT_VISUAL_2D[norm];
  }

  // 2. Specific exercise ID lookup (ex-* / lib-* from ENGINE_EXERCISES)
  if (canonicalId && !canonicalId.startsWith('cat-') && CANONICAL_VISUAL_2D_BY_ID[canonicalId]) {
    return CANONICAL_VISUAL_2D_BY_ID[canonicalId];
  }

  // 3. Explicit unambiguous specialized variant detection (refines generic cat-* family matches and user-typed routine names)
  if (norm) {
    if (/\bmanna\b/.test(norm)) {
      return EXACT_VARIANT_VISUAL_2D['manna'];
    }
    if (/\bdragon\s*flag\b/.test(norm)) {
      return prov('dragon_flag');
    }
    if (/\bv[\s-]?sit\b/.test(norm) && !/\bl[\s-]?sit\b/.test(norm)) {
      return prov('v_sit');
    }
    if (/\bl[\s-]?sit\b/.test(norm)) {
      if (/\bpull[\s-]?up\b|\bdominada/.test(norm)) {
        return CANONICAL_VISUAL_2D_BY_ID['lib-pull-up-con-l-sit'];
      }
      if (/\btuck\b|\bagrupad/.test(norm)) return prov('tuck_l_sit');
      if (/\buna pierna\b|\bone[\s-]?leg\b/.test(norm)) return prov('one_leg_l_sit');
      if (/\bsuelo\b|\bfloor\b/.test(norm) && !/\bparalela/.test(norm)) return prov('l_sit_floor');
      return prov('l_sit');
    }
    if (/\bcompresion\b.*\bpica\b|\bseated pike compression\b/.test(norm)) {
      return prov('seated_compression');
    }
    if (/\bhollow\b|\bposicion hueca\b/.test(norm)) {
      if (/\brock/.test(norm) || /\bbalanceo/.test(norm)) return prov('hollow_rocks');
      if (/\btuck\b|\brodillas/.test(norm)) return prov('tuck_hollow_hold');
      if (/\buna pierna\b|\bone[\s-]?leg\b/.test(norm)) return prov('one_leg_hollow_hold');
      if (/\bcostado\b|\bjunto al cuerpo\b|\barms side\b/.test(norm)) {
        return prov('hollow_hold_arms_side');
      }
      return prov('hollow_hold');
    }
    if (/\bplanche\b/.test(norm)) {
      if (/\bzanetti\b/.test(norm)) return CANONICAL_VISUAL_2D_BY_ID['ex-planche-zanetti-press'];
      if (!/\bfull\b/.test(norm)) {
        if (/\badv(?:anced)?\s*tuck\b|\bone[\s-]?leg\b|\buna pierna\b|\bstraddle\b|\bhalf[\s-]?lay\b/.test(norm)) {
          return makeUnavailableVisual2D(
            'Dibujo 2D específico pendiente para esta etapa de Planche (no se reutiliza el dibujo de otra etapa).'
          );
        }
        if (/\blean\b|\bpseudo\b/.test(norm)) return prov('planche_lean');
        if (/\btuck\b/.test(norm)) return prov('tuck_planche');
      }
      return prov('planche');
    }
    if (/\bfront lever\b/.test(norm)) {
      if (/\bpullover\b/.test(norm)) return CANONICAL_VISUAL_2D_BY_ID['ex-straight-arm-lat-pull'];
      if (!/\bfull\b/.test(norm)) {
        if (/\badv(?:anced)?\s*tuck\b|\bone[\s-]?leg\b|\buna pierna\b|\bstraddle\b|\bhalf[\s-]?lay\b/.test(norm)) {
          return makeUnavailableVisual2D(
            'Dibujo 2D específico pendiente para esta etapa de Front Lever (no se reutiliza el dibujo de otra etapa).'
          );
        }
        if (/\btuck\b/.test(norm)) return prov('tuck_front_lever');
      }
      return prov('front_lever');
    }
    if (/\bback lever\b|\bgerman hang\b|\bskin the cat\b/.test(norm)) {
      return prov('back_lever');
    }
    if (/\bmuscle[\s-]?up\b/.test(norm)) {
      return prov('muscle_up');
    }
    if (/\bsoporte en anillas\b|\bring support\b|\brto support\b/.test(norm)) {
      return prov('ring_support');
    }
    if (/\bpike push/.test(norm) || /\bflexiones en pica\b/.test(norm)) {
      return prov('pike_pushup');
    }
  }

  // 4. Generic catalog family ID lookup (cat-* entries from EXERCISE_CATALOG)
  if (canonicalId && CANONICAL_VISUAL_2D_BY_ID[canonicalId]) {
    return CANONICAL_VISUAL_2D_BY_ID[canonicalId];
  }

  // 5. Honest fallback — NEVER default silently to plank_core or a wrong generic pattern
  return makeUnavailableVisual2D();
}

export function getVisual2DStatusLabel(status: Visual2DStatus): string {
  switch (status) {
    case 'verified':
      return 'Esquema 2D validado';
    case 'reviewed':
      return 'Esquema 2D revisado';
    case 'provisional':
      return 'Esquema 2D provisional (pendiente de revisión visual)';
    case 'unavailable':
    default:
      return 'Demostración 2D específica pendiente';
  }
}
