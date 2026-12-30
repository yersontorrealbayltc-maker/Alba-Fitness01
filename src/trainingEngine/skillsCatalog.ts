import type { SkillDefinition, SkillModality } from './types.js';
import { buildStaticSkillDefinition } from './staticSkillProgressions.js';

export const SKILL_MODALITY_LABELS: Record<SkillModality, string> = {
  isometric: 'Isométrico',
  negative: 'Negativas',
  dynamic: 'Dinámico',
  accessory: 'Fuerza accesoria',
};

export function getSkillStepModalityLabel(modality?: SkillModality): string {
  return modality ? SKILL_MODALITY_LABELS[modality] : 'Progresión';
}

export const SKILLS_CATALOG: readonly SkillDefinition[] = [
  buildStaticSkillDefinition('skill_full_planche'),
  buildStaticSkillDefinition('skill_front_lever'),
  {
    id: 'skill_handstand',
    name: 'Handstand (Pared -> Libre -> Equilibrios -> Entradas -> Press -> HSPU)',
    category: 'vertical_equilibrio',
    discipline: 'calisthenics',
    difficultyTier: 'intermedio',
    surfacesAndEquipment: ['suelo', 'paralelas', 'barras_paralelas'],
    apparatusTags: ['suelo', 'barras_paralelas'],
    prerequisiteSkillIds: [],
    prerequisiteThresholds: {
      minPushUps: 15,
      minHollowSec: 30,
      minWallHsSec: 35,
      minFreestandingHsSec: 15,
      minWristScore: 3,
      minShoulderScore: 3,
    },
    jointDemands: [
      'Flexión completa de hombro (~180 grados sin compensación lumbar)',
      'Tolerancia de muñeca en carga axial vertical',
      'Elevación escapular activa en bloqueo superior',
    ],
    anatomicalNotes:
      'Si la flexión de hombro está limitada (<170 grados), la espalda tiende a arquearse ("banana handstand"). La flexibilidad torácica y de dorsal es prioritaria.',
    evidenceLevel: 'criterio_tecnico',
    progressionSteps: [
      {
        id: 'hs_wall',
        name: 'Pino pecho a la pared + apertura de hombro',
        order: 1,
        modality: 'isometric',
        holdSecondsTarget: '30-45s',
        technicalCues: ['Empujar el suelo alejando orejas', 'Alinear pelvis y costillas'],
        advancementCriteria: ['Mantener 3x40s pecho a la pared sin arquear zona lumbar.'],
        equipmentSurfaces: ['suelo'],
      },
      {
        id: 'hs_rebalance',
        name: 'Heel pulls / Toe pulls y equilibrios libres',
        order: 2,
        modality: 'isometric',
        holdSecondsTarget: '10-20s',
        technicalCues: ['Corregir caída desde dedos y palma, nunca doblando codos'],
        advancementCriteria: ['Acumular 15–20s de equilibrio libre estable usando presión de dedos.'],
        equipmentSurfaces: ['suelo', 'paralelas'],
      },
      {
        id: 'hs_entries_press',
        name: 'Entradas controladas y Press to Handstand',
        order: 3,
        modality: 'dynamic',
        repsTarget: '3-5 entradas',
        technicalCues: ['Subir apilando cadera sobre hombros antes de elevar piernas'],
        advancementCriteria: ['Realizar 3–5 entradas limpias sin pateo fuerte y negativas lentas de Press.'],
        equipmentSurfaces: ['suelo', 'paralelas'],
      },
      {
        id: 'hs_hspu',
        name: 'Handstand Push Ups (HSPU) en pared o paralelas',
        order: 4,
        modality: 'dynamic',
        repsTarget: '4-8 reps',
        technicalCues: ['Descenso en trípode adelantado', 'Empuje vertical estable'],
        advancementCriteria: ['Completar 3x6 HSPU estrictas con control excéntrico de 3s.'],
        equipmentSurfaces: ['suelo', 'paralelas', 'barras_paralelas'],
      },
    ],
  },
  {
    id: 'skill_lsit_manna',
    name: 'L-Sit -> V-Sit -> Manna',
    category: 'compresion',
    discipline: 'calisthenics',
    difficultyTier: 'avanzado',
    surfacesAndEquipment: ['suelo', 'paralelas', 'anillas', 'barras_paralelas'],
    apparatusTags: ['suelo', 'barras_paralelas', 'anillas'],
    prerequisiteSkillIds: [],
    prerequisiteThresholds: {
      minDips: 10,
      minLSitSec: 15,
      minHollowSec: 30,
      minShoulderScore: 4,
    },
    jointDemands: [
      'Depresión escapular máxima y cabeza larga del tríceps',
      'Compresión activa de flexores de cadera e isquiosurales flexibles',
      'Extensión posterior de hombro (en V-Sit avanzado y Manna)',
    ],
    anatomicalNotes:
      'La relación torso/brazo influye en la altura necesaria para despegar el L-sit en suelo; paralelas facilitan las primeras fases.',
    evidenceLevel: 'criterio_tecnico',
    progressionSteps: [
      {
        id: 'lsit_tuck',
        name: 'Tuck L-Sit + compresión en pica sentada',
        order: 1,
        modality: 'isometric',
        holdSecondsTarget: '15-20s',
        technicalCues: ['Empujar hombros hacia abajo', 'Elevar muslos al pecho'],
        advancementCriteria: [
          'Sostener 4x15s de Tuck L-Sit sin encoger hombros hacia orejas.',
          'Completar 3x10 elevaciones activas de pica sentada sin calambres.',
        ],
        equipmentSurfaces: ['paralelas', 'suelo'],
      },
      {
        id: 'lsit_full',
        name: 'Full L-Sit en suelo / paralelas',
        order: 2,
        modality: 'isometric',
        holdSecondsTarget: '15-25s',
        technicalCues: ['Rodillas bloqueadas y puntas extendidas', 'Codos rectos'],
        advancementCriteria: [
          'Mantener 3x20s continuos de L-Sit completo con piernas horizontales y rodillas rectas.',
        ],
        equipmentSurfaces: ['suelo', 'paralelas', 'anillas'],
      },
      {
        id: 'lsit_dynamic_raises',
        name: 'Dinámicos: Leg Raises en soporte / Negativas de V-Sit',
        order: 3,
        modality: 'dynamic',
        repsTarget: '6-8 reps',
        technicalCues: ['Subir piernas extendidas por encima de horizontal sin arquear', 'Frenar el descenso en 3s'],
        advancementCriteria: [
          'Realizar 3x8 elevaciones controladas desde L-Sit hacia ángulo V-Sit sin flexionar rodillas.',
        ],
        equipmentSurfaces: ['paralelas', 'suelo'],
      },
      {
        id: 'vsit_manna',
        name: 'V-Sit progresivo y preparación de extensión posterior (Manna prep)',
        order: 4,
        modality: 'isometric',
        holdSecondsTarget: '6-12s',
        technicalCues: ['Empujar caderas hacia adelante mientras el pecho abre arriba'],
        advancementCriteria: [
          'Sostener 3x10s de V-Sit (>45°) y acumular 3x20s de extensión posterior asistida.',
        ],
        equipmentSurfaces: ['suelo', 'paralelas'],
      },
    ],
  },
  {
    id: 'skill_back_lever',
    name: 'Back Lever (Skin the Cat -> German Hang -> Tuck -> Adv Tuck -> Straddle -> Full)',
    category: 'traccion_estatica',
    discipline: 'calisthenics',
    difficultyTier: 'intermedio',
    surfacesAndEquipment: ['anillas', 'barra_fija', 'bandas_elasticas'],
    apparatusTags: ['anillas', 'barra_fija'],
    prerequisiteSkillIds: [],
    prerequisiteThresholds: {
      minPullUps: 8,
      minRingSupportSec: 25,
      minHollowSec: 30,
    },
    jointDemands: [
      'Tendón distal del bíceps y cápsula anterior del hombro en extensión',
      'Control escapular en protracción/depresión invertida',
    ],
    anatomicalNotes:
      'Aunque muscularmente se siente antes que el Front Lever, exige acondicionamiento progresivo del tendón del bíceps (evitar prisa con agarre supino).',
    evidenceLevel: 'criterio_tecnico',
    progressionSteps: [
      {
        id: 'bl_german_hang',
        name: 'Accesorio y tejido: Skin the Cat y German Hang controlado',
        order: 1,
        modality: 'accessory',
        holdSecondsTarget: '15-25s',
        technicalCues: ['Entrar y salir lento sin rebotar', 'Hombros activos'],
        advancementCriteria: [
          'Acumular 3x20s cómodos en German Hang con agarre prono sin molestia en bíceps o codo.',
          'Completar 3x5 Skin the Cat lentos de ida y vuelta con control total.',
        ],
        equipmentSurfaces: ['anillas', 'barra_fija'],
      },
      {
        id: 'bl_negatives',
        name: 'Negativas controladas de Back Lever desde invertido (4s)',
        order: 2,
        modality: 'negative',
        repsTarget: '3-5 reps (4s exc.)',
        technicalCues: ['Frenar en línea horizontal pasando por Tuck/One Leg', 'No soltar la retroversión lumbar'],
        advancementCriteria: [
          'Controlar 4 bajadas lentas de 4 segundos frenando 2s en la horizontal antes de entrar a isométricos largos.',
        ],
        equipmentSurfaces: ['anillas', 'barra_fija'],
      },
      {
        id: 'bl_tuck_straddle',
        name: 'Isométrico: Tuck / Adv Tuck / Straddle Back Lever',
        order: 3,
        modality: 'isometric',
        holdSecondsTarget: '8-15s',
        technicalCues: ['Cuerpo horizontal', 'Retroversión pélvica suave para no comprimir lumbar'],
        advancementCriteria: [
          'Sostener 4x12s en Tuck y luego 4x10s en Straddle Back Lever con brazos bloqueados.',
        ],
        equipmentSurfaces: ['anillas', 'barra_fija'],
      },
      {
        id: 'bl_full',
        name: 'Full Back Lever y tirones a invertido (Pulls)',
        order: 4,
        modality: 'isometric',
        holdSecondsTarget: '6-10s',
        technicalCues: ['Línea horizontal firme de hombros a tobillos'],
        advancementCriteria: [
          'Consolidar 3x8s continuos en Full Back Lever con agarre prono antes de probar agarre supino.',
        ],
        equipmentSurfaces: ['anillas', 'barra_fija'],
      },
    ],
  },
  {
    id: 'skill_human_flag',
    name: 'Human Flag (Bandera vertical -> Tuck/Negativas -> Straddle -> Full)',
    category: 'dinamico',
    discipline: 'calisthenics',
    difficultyTier: 'avanzado',
    surfacesAndEquipment: ['barra_fija', 'bandas_elasticas'],
    prerequisiteSkillIds: [],
    prerequisiteThresholds: {
      minPullUps: 12,
      minDips: 15,
      minWallHsSec: 30,
      minHollowSec: 35,
    },
    jointDemands: [
      'Empuje overhead del brazo inferior + tracción lateral del brazo superior',
      'Oblicuos, cuadrado lumbar y abductores de cadera',
    ],
    anatomicalNotes:
      'Requiere poste vertical o espaldera firme; trabajar simétricamente ambos lados evita desbalances laterales.',
    evidenceLevel: 'criterio_tecnico',
    progressionSteps: [
      {
        id: 'hf_accessory',
        name: 'Fuerza accesoria: Side Plank elevada, press overhead y apoyo vertical en poste',
        order: 1,
        modality: 'accessory',
        holdSecondsTarget: '20-30s',
        technicalCues: ['Brazo inferior empuja firme con codo bloqueado', 'Activar dorsal superior sin encoger cuello'],
        advancementCriteria: [
          'Sostener 3x30s de plancha lateral por lado + bloqueo sólido de pino contra pared (35s).',
        ],
        equipmentSurfaces: ['barra_fija', 'suelo'],
      },
      {
        id: 'hf_vertical',
        name: 'Negativas e isométrico: Bandera vertical y Tuck Flag',
        order: 2,
        modality: 'negative',
        holdSecondsTarget: '8-12s',
        technicalCues: ['Brazo de abajo bloqueado empujando el poste', 'Brazo de arriba tirando recto'],
        advancementCriteria: [
          'Controlar 4 bajadas de 4 segundos por lado desde bandera vertical hasta la horizontal en Tuck.',
        ],
        equipmentSurfaces: ['barra_fija'],
      },
      {
        id: 'hf_straddle',
        name: 'Isométrico: Straddle Human Flag (bandera piernas abiertas)',
        order: 3,
        modality: 'isometric',
        holdSecondsTarget: '6-10s',
        technicalCues: ['Piernas abiertas reduciendo palanca', 'Pecho al frente sin rotar cadera'],
        advancementCriteria: [
          'Sostener 3x8s limpios por lado en Straddle Human Flag con brazos completamente extendidos.',
        ],
        equipmentSurfaces: ['barra_fija', 'bandas_elasticas'],
      },
      {
        id: 'hf_full',
        name: 'Full Human Flag (línea horizontal completa)',
        order: 4,
        modality: 'isometric',
        holdSecondsTarget: '5-8s',
        technicalCues: ['Pies juntos, glúteos apretados, línea lateral paralela al suelo'],
        advancementCriteria: [
          'Mantener 3x6s continuos de Full Human Flag en ambos lados manteniendo alineación limpia.',
        ],
        equipmentSurfaces: ['barra_fija', 'bandas_elasticas'],
      },
    ],
  },
  {
    id: 'skill_muscle_up',
    name: 'Muscle Up Estricto / Dinámico y Transiciones',
    category: 'dinamico',
    discipline: 'calisthenics',
    difficultyTier: 'intermedio',
    surfacesAndEquipment: ['barra_fija', 'anillas', 'bandas_elasticas'],
    apparatusTags: ['barra_fija', 'anillas'],
    prerequisiteSkillIds: [],
    prerequisiteThresholds: {
      minPullUps: 10,
      minDips: 12,
    },
    jointDemands: [
      'Agarre falso (false grip) en muñeca para transición estricta',
      'Transición de rotación interna de hombro bajo carga (cuidado con epitróclea)',
    ],
    anatomicalNotes:
      'Hefesto implica extensión extrema de hombro en agarre supino; solo se aborda tras dominar skin the cat, back lever y fondos profundos sin molestias de codo.',
    evidenceLevel: 'criterio_tecnico',
    progressionSteps: [
      {
        id: 'mu_accessory_grip',
        name: 'Fuerza accesoria: False Grip Hang y Fondos profundos sobre barra/anillas',
        order: 1,
        modality: 'accessory',
        holdSecondsTarget: '20s / 8-10 reps',
        technicalCues: ['Muñeca sobre barra en false grip sin dolor en epitróclea', 'Bajada profunda en fondo'],
        advancementCriteria: [
          'Alcanzar >= 10 dominadas estrictas al pecho y 12 fondos profundos en barra/paralelas.',
        ],
        equipmentSurfaces: ['barra_fija', 'anillas'],
      },
      {
        id: 'mu_explosive_pull',
        name: 'Dinámico: Dominada explosiva al pecho/esternón (High Pull)',
        order: 2,
        modality: 'dynamic',
        repsTarget: '4-6 reps',
        technicalCues: ['Tirón en trayectoria de C rodeando la barra', 'Máxima velocidad concéntrica'],
        advancementCriteria: [
          'Completar 4x5 High Pulls llevando el esternón limpio a la altura de la barra sin kipping.',
        ],
        equipmentSurfaces: ['barra_fija', 'anillas'],
      },
      {
        id: 'mu_negative_transition',
        name: 'Negativas lentas de transición en Muscle Up (3–5s)',
        order: 3,
        modality: 'negative',
        repsTarget: '3-4 reps (4s exc.)',
        technicalCues: ['Pasar pecho pegado a barra y bajar rotando muñecas sin soltarse de golpe'],
        advancementCriteria: [
          'Controlar 4 bajadas lentas de transición (4 segundos) pasando desde fondo en barra hasta cuelgue activo.',
        ],
        equipmentSurfaces: ['barra_fija', 'anillas'],
      },
      {
        id: 'mu_strict',
        name: 'Muscle Up estricto (barra o anillas con false grip)',
        order: 4,
        modality: 'dynamic',
        repsTarget: '2-5 reps',
        technicalCues: ['Subida limpia sin balanceo de rodillas', 'Fondo final completo'],
        advancementCriteria: [
          'Encadenar 3–5 Muscle Ups estrictos con descenso controlado antes de añadir lastre ligero.',
        ],
        equipmentSurfaces: ['barra_fija', 'anillas'],
      },
    ],
  },
  {
    id: 'skill_iron_cross',
    name: 'Anillas Élite (Iron Cross / Maltese / Victorian / Inverted Cross)',
    category: 'anillas_fuerza',
    discipline: 'gymnastics',
    difficultyTier: 'elite',
    surfacesAndEquipment: ['anillas', 'bandas_elasticas'],
    apparatusTags: ['anillas'],
    prerequisiteSkillIds: ['skill_back_lever', 'skill_front_lever', 'skill_handstand'],
    prerequisiteThresholds: {
      minPullUps: 16,
      minDips: 20,
      minRingSupportSec: 45,
      minWeightedPullUpKg: 25,
      minWeightedDipKg: 35,
      minStraddlePlancheSec: 5,
      minAdvTuckFlSec: 12,
    },
    jointDemands: [
      'Estrés tendinoso extremo en codo medial (epitróclea), tendón distal del bíceps y cápsula glenohumeral',
      'Estabilidad escapular completa en anillas inestables con brazos rectos',
    ],
    anatomicalNotes:
      'Elementos de fuerza máxima gimnástica sin ensayos clínicos aleatorizados directos: su progresión se basa en criterio técnico y adaptación tendinosa lenta (semanas/meses en poleas/bandas/dream machine).',
    evidenceLevel: 'criterio_tecnico',
    progressionSteps: [
      {
        id: 'rings_support_rto',
        name: 'Ring Support RTO (90°) + Zanetti / Cross Pulls asistidos',
        order: 1,
        holdSecondsTarget: '30-45s / 5 reps',
        technicalCues: ['Rotación externa continua de anillas', 'Hombros bajos lejos de orejas'],
        equipmentSurfaces: ['anillas'],
      },
      {
        id: 'rings_cross_prep',
        name: 'Progresiones asistidas de Iron Cross / Maltese con bandas o apoyo',
        order: 2,
        holdSecondsTarget: '4-8s',
        technicalCues: ['Brazos completamente rectos', 'No descender por debajo de 90° sin control'],
        equipmentSurfaces: ['anillas', 'bandas_elasticas'],
      },
    ],
  },
  {
    id: 'skill_carusso_rings',
    name: 'Carusso (Transición en anillas de Front Lever a Victorian Cross)',
    category: 'anillas_fuerza',
    discipline: 'gymnastics',
    difficultyTier: 'elite',
    surfacesAndEquipment: ['anillas'],
    apparatusTags: ['anillas'],
    prerequisiteSkillIds: ['skill_front_lever', 'skill_iron_cross'],
    prerequisiteThresholds: {
      minPullUps: 18,
      minDips: 22,
      minRingSupportSec: 45,
      minAdvTuckFlSec: 15,
      minWeightedPullUpKg: 30,
    },
    jointDemands: [
      'Extensión de hombro a brazos rectos desde posición invertida/horizontal hasta Victorian',
      'Carga máxima sobre dorsal, deltoides posterior, porción larga del tríceps y tendones de codo',
    ],
    anatomicalNotes:
      'Elemento popularizado por el atleta de élite Manuel Caruso. No existe evidencia controlada en estudios clínicos; requiere dominio previo de Full Front Lever y fuerza extrema en anillas.',
    isRegionalOrTechnicalVariant: true,
    variantDocumentation:
      'Término técnico verificado en street workout/anillas ("The Caruso"): tirón a brazos rectos en anillas desde Front Lever hasta Victorian Cross.',
    evidenceLevel: 'criterio_tecnico',
    progressionSteps: [
      {
        id: 'carusso_prep_pulls',
        name: 'Victorian pulls asistidos y Front Lever a soporte inverso en anillas',
        order: 1,
        repsTarget: '3-4 reps asistidas',
        technicalCues: ['Empujar las anillas hacia las caderas sin doblar codos', 'Requiere asistencia graduada previa'],
        equipmentSurfaces: ['anillas', 'bandas_elasticas'],
      },
    ],
  },
  {
    id: 'skill_carmona_rings',
    name: 'Carmona (Elemento FIG en anillas: Back Lever a Inverted Cross)',
    category: 'anillas_fuerza',
    discipline: 'gymnastics',
    difficultyTier: 'elite',
    surfacesAndEquipment: ['anillas'],
    apparatusTags: ['anillas'],
    prerequisiteSkillIds: ['skill_back_lever', 'skill_handstand', 'skill_iron_cross'],
    prerequisiteThresholds: {
      minPullUps: 16,
      minDips: 20,
      minRingSupportSec: 45,
      minFreestandingHsSec: 20,
      minWeightedDipKg: 35,
    },
    jointDemands: [
      'Transición explosiva-elástica desde Back Lever directo a Cruz Invertida',
      'Altísima exigencia en cápsula anterior del hombro, bíceps distal y control invertido',
    ],
    anatomicalNotes:
      'Elemento clasificado en el Código de Puntuación de la Federación Internacional de Gimnasia (FIG). Solo accesible tras dominio consolidado de Back Lever, Handstand en anillas y progresiones de Inverted Cross.',
    isRegionalOrTechnicalVariant: true,
    variantDocumentation:
      'Elemento oficial FIG de gimnasia artística masculina (MAG) en anillas: balanceo/rebote desde Back Lever hacia Inverted Cross.',
    evidenceLevel: 'criterio_tecnico',
    progressionSteps: [
      {
        id: 'carmona_prep',
        name: 'Handstand en anillas + Back Lever sólido + negativas controladas de Inverted Cross',
        order: 1,
        holdSecondsTarget: '5-8s',
        technicalCues: ['Solo tras años de preparación tendinosa específica en anillas bajo supervisión técnica'],
        equipmentSurfaces: ['anillas'],
      },
    ],
  },
];

const SKILL_MAP = new Map<string, SkillDefinition>(SKILLS_CATALOG.map((s) => [s.id, s]));

export function getSkillById(skillId?: string): SkillDefinition | undefined {
  if (!skillId) return undefined;
  return SKILL_MAP.get(skillId);
}
