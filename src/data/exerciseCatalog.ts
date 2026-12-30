import { ExerciseLoadType, LiftMuscleGroup } from '../types';
import { normalizeExerciseKey } from '../utils/fitnessUtils';
import {
  getStaticSkillStageById,
  STATIC_SKILL_PROGRESSIONS,
} from '../trainingEngine/staticSkillProgressions';

export type MovementDiagramType =
  | 'squat'
  | 'lunge'
  | 'bench_press'
  | 'pushup'
  | 'dip_bars'
  | 'deadlift_hinge'
  | 'leg_curl'
  | 'row_pull'
  | 'pullup_bar'
  | 'pulldown_machine'
  | 'overhead_press'
  | 'pike_pushup'
  | 'bicep_curl'
  | 'triceps_pushdown'
  | 'lateral_raise'
  | 'plank_core'
  | 'hollow_hold'
  | 'kettlebell_swing'
  | 'cardio_erg'
  | 'muscle_up'
  | 'ring_support'
  | 'planche'
  | 'front_lever'
  | 'back_lever'
  | 'handstand'
  | 'l_sit'
  | 'wrist_prep'
  | 'shoulder_flexion'
  | 'splits_pancake'
  | 'pommel_support'
  | 'tap_swing'
  | 'zanetti_lift'
  | 'pallof_press'
  | 'unverified';

export type ExerciseDifficulty = 'principiante' | 'intermedio' | 'avanzado';

export type ExerciseEquipmentType =
  | 'barra'
  | 'mancuernas'
  | 'polea'
  | 'maquina'
  | 'peso_corporal'
  | 'barra_fija_paralelas'
  | 'kettlebell'
  | 'cardio_pista';

export interface MovementPhases {
  preparacion: string;
  excentrica: string;
  tensionMaxima: string;
  concentrica: string;
}

export interface ExerciseCatalogEntry {
  id: string;
  canonicalName: string;
  aliases: string[];
  verified: boolean;
  patternName: string;
  diagramType: MovementDiagramType;
  muscleGroup: LiftMuscleGroup;
  equipment: ExerciseEquipmentType;
  equipmentLabel: string;
  difficulty: ExerciseDifficulty;
  defaultLoadType: ExerciseLoadType;
  primaryMusclesList: string[];
  secondaryMusclesList: string[];
  targetMuscles: string;
  primaryMuscles: string;
  stabilizerMuscles: string;
  goalTags: string[];
  setup: string;
  gripPlacement: string;
  phases: MovementPhases;
  steps: string[];
  breathing: string;
  mistakes: string[];
  jointSafetyCues: string[];
  technicalCues: string[];
  progressions: string[];
  regressions: string[];
  sourceAttribution: string;
}

export const EXERCISE_CATALOG: readonly ExerciseCatalogEntry[] = [
  {
    id: 'cat-pullup-prona',
    canonicalName: 'Dominadas pronas estrictas',
    aliases: ['dominadas pronas', 'dominada explosiva', 'dominadas', 'dominada', 'pull-up', 'pull up', 'dominadas o jalon al pecho'],
    verified: true,
    patternName: 'Tracción vertical en suspensión (Barra fija)',
    diagramType: 'pullup_bar',
    muscleGroup: 'Espalda',
    equipment: 'barra_fija_paralelas',
    equipmentLabel: 'Barra fija de suspensión',
    difficulty: 'intermedio',
    defaultLoadType: 'bodyweight',
    primaryMusclesList: ['Espalda'],
    secondaryMusclesList: ['Brazos', 'Core'],
    targetMuscles: 'Dorsal ancho, redondo mayor, romboides y flexores del codo',
    primaryMuscles: 'Dorsal ancho, redondo mayor y trapecio inferior',
    stabilizerMuscles: 'Core en antiextensión (hollow), romboides, braquiorradial y antebrazos',
    goalTags: ['fuerza', 'hipertrofia', 'calistenia'],
    setup: 'Cuelga de la barra fija con agarre prono algo más ancho que los hombros, piernas juntas en ligera posición hollow y abdomen firme.',
    gripPlacement: 'Agarre prono (palmas al frente), manos a 1.1–1.25× el ancho biacromial; pulgares rodeando la barra con muñecas alineadas al antebrazo.',
    phases: {
      preparacion: 'Desde extensión completa de codos, deprime las escápulas bajando los hombros lejos de las orejas.',
      excentrica: 'Desciende de forma controlada en 2–3s hasta estirar por completo los brazos sin soltar la cintura escapular.',
      tensionMaxima: 'Sostén 0.5–1s con el pecho alto cerca de la barra y los codos apuntando hacia abajo.',
      concentrica: 'Tira conduciendo los codos hacia tus bolsillos traseros sin balancear las piernas.',
    },
    steps: [
      'Inicia la repetición activando las escápulas hacia abajo antes de flexionar los codos.',
      'Eleva el pecho hacia la barra manteniendo las costillas cerradas y los glúteos activos.',
      'Evita adelantar la barbilla forzando el cuello al pasar el plano de la barra.',
      'Controla la bajada hasta extensión casi completa manteniendo hombros estables.',
    ],
    breathing: 'Exhala durante la tracción ascendente; inhala al controlar el descenso.',
    mistakes: [
      'Balancear piernas o cadera (kipping) en series estrictas.',
      'Dejar subir los hombros hacia las orejas al final de la bajada.',
      'Acortar el recorrido dejando los codos flexionados arriba o abajo sin control escapular.',
    ],
    jointSafetyCues: [
      'Controla el tramo final inferior para proteger tendón distal de bíceps y epitróclea.',
      'Mantén el cuello neutro sin hiperextender cervicales para pasar la barbilla.',
    ],
    technicalCues: ['Hombros lejos de orejas', 'Pecho a la barra', 'Cuerpo en línea'],
    progressions: ['Dominada con pausa arriba', 'Dominada lastrada con cinturón'],
    regressions: ['Dominada excéntrica lenta (4-5s)', 'Dominada asistida con banda o máquina'],
    sourceAttribution: 'Guía biomecánica Alba Movement · Patrón tracción vertical en barra',
  },
  {
    id: 'cat-pulldown-polea',
    canonicalName: 'Jalón al pecho en polea',
    aliases: ['jalon al pecho', 'jalón al pecho', 'jalon dorsal', 'lat pulldown', 'pulldown'],
    verified: true,
    patternName: 'Tracción vertical guiada (Polea alta)',
    diagramType: 'pulldown_machine',
    muscleGroup: 'Espalda',
    equipment: 'polea',
    equipmentLabel: 'Estación de polea alta',
    difficulty: 'principiante',
    defaultLoadType: 'external_load',
    primaryMusclesList: ['Espalda'],
    secondaryMusclesList: ['Brazos'],
    targetMuscles: 'Dorsal ancho, redondo mayor y bíceps',
    primaryMuscles: 'Dorsal ancho, trapecio inferior y redondo mayor',
    stabilizerMuscles: 'Romboides, braquial y deltoides posterior',
    goalTags: ['hipertrofia', 'fuerza', 'principiantes'],
    setup: 'Fija los rodillos sobre los muslos, sujeta el maneral algo más ancho que los hombros e inclina el torso 10–15° atrás.',
    gripPlacement: 'Agarre prono o neutro en maneral recto/curvo ligeramente más ancho que los hombros; manos como ganchos firmes sin flexionar muñecas.',
    phases: {
      preparacion: 'Deprime las escápulas suavemente y fija la zona lumbar neutra.',
      excentrica: 'Permite que los brazos suban en 2–3s estirando el dorsal sin encorvar el cuello.',
      tensionMaxima: 'Sostén 1s con la barra a la altura de la clavícula superior.',
      concentrica: 'Tira con los codos hacia abajo y ligeramente hacia delante en el plano escapular.',
    },
    steps: [
      'Ajusta el soporte de muslos para no despegar la cadera del asiento.',
      'Inicia bajando escápulas y guía la barra hacia la parte superior del pecho.',
      'Evita echar el tronco muy atrás usando impulso lumbar.',
      'Devuelve la carga arriba de forma fluida hasta extensión completa.',
    ],
    breathing: 'Exhala al traccionar la barra hacia la clavícula; inhala al subir.',
    mistakes: [
      'Jalar detrás de la nuca forzando la cápsula anterior del hombro.',
      'Convertir el jalón en un remo inclinando demasiado el torso.',
      'Soltar de golpe el maneral en la subida perdiendo tensión dorsal.',
    ],
    jointSafetyCues: [
      'Siempre lleva la barra por delante hacia la clavícula, nunca tras nuca.',
      'Mantén las muñecas neutras como ganchos sin flexionarlas hacia adentro.',
    ],
    technicalCues: ['Pecho alto', 'Codos a las caderas', 'Retorno controlado'],
    progressions: ['Jalón unilateral en polea', 'Dominadas pronas estrictas'],
    regressions: ['Jalón agarre neutro cerrado', 'Jalón con pausa de control'],
    sourceAttribution: 'Guía biomecánica Alba Movement · Patrón tracción vertical en polea',
  },
  {
    id: 'cat-bench-press',
    canonicalName: 'Press de banca plano',
    aliases: ['press de banca', 'press banca', 'press de banca con barra', 'press inclinado con mancuernas', 'press convergente', 'cruces en polea', 'press pecho', 'bench press'],
    verified: true,
    patternName: 'Empuje horizontal en banco',
    diagramType: 'bench_press',
    muscleGroup: 'Pecho',
    equipment: 'barra',
    equipmentLabel: 'Banco + Barra o Mancuernas',
    difficulty: 'principiante',
    defaultLoadType: 'external_load',
    primaryMusclesList: ['Pecho'],
    secondaryMusclesList: ['Hombros', 'Brazos'],
    targetMuscles: 'Pectoral mayor, deltoides anterior y tríceps braquial',
    primaryMuscles: 'Pectoral mayor (esternocostal / clavicular) y tríceps',
    stabilizerMuscles: 'Serrato anterior, manguito rotador, dorsal ancho y glúteos',
    goalTags: ['fuerza', 'hipertrofia'],
    setup: 'Pies firmes en el suelo, glúteos apoyados en el banco, escápulas retraídas y deprimidas. Agarre algo más ancho que los hombros.',
    gripPlacement: 'Barra apoyada sobre el talón de la palma (en línea con el radio/cúbito), agarre completo con pulgar rodeando a 1.3–1.5× ancho de hombros.',
    phases: {
      preparacion: 'Bloquea escápulas contra el banco creando una base estable y muñecas rectas sobre los codos.',
      excentrica: 'Desciende en 2–3s hacia el esternón medio-bajo con los codos a ~45° del torso.',
      tensionMaxima: 'Pausa breve (0.5–1s) rozando el pecho sin rebotar ni perder tensión escapular.',
      concentrica: 'Empuja hacia arriba y ligeramente atrás extendiendo los codos.',
    },
    steps: [
      'Desencaja la carga manteniendo los hombros atrás y abajo.',
      'Baja de forma controlada hasta la línea media del pecho con antebrazos verticales.',
      'Evita abrir los codos a 90° en T para cuidar el hombro.',
      'Empuja con pies firmes en el suelo hasta bloquear sin protruir hombros.',
    ],
    breathing: 'Inhala antes de bajar sosteniendo presión abdominal; exhala al superar el punto crítico de subida.',
    mistakes: [
      'Rebotar la barra en el esternón o despegar los glúteos del banco.',
      'Abrir los codos a 90° aumentando compresión subacromial.',
      'Doblar las muñecas hacia atrás perdiendo la verticalidad del antebrazo bajo la barra.',
    ],
    jointSafetyCues: [
      'Mantén los codos entre 40° y 55° respecto al torso.',
      'Alinea la barra sobre la base de la palma, evitando doblar la muñeca atrás.',
    ],
    technicalCues: ['Escápulas fijas', 'Codos a 45°', 'Antebrazos verticales'],
    progressions: ['Press de banca con pausa 2s', 'Press inclinado pesado'],
    regressions: ['Press con mancuernas en suelo (Floor Press)', 'Flexiones inclinadas'],
    sourceAttribution: 'Guía biomecánica Alba Movement · Empuje horizontal',
  },
  {
    id: 'cat-pushups',
    canonicalName: 'Flexiones estrictas (Push-ups)',
    aliases: ['flexiones estrictas', 'flexiones inclinadas', 'flexiones declinadas', 'flexiones en diamante', 'flexiones arqueras', 'flexion pliometrica', 'flexiones', 'push-up', 'push-ups', 'push ups', 'flexiones o press inclinado'],
    verified: true,
    patternName: 'Empuje horizontal corporal (Suelo)',
    diagramType: 'pushup',
    muscleGroup: 'Pecho',
    equipment: 'peso_corporal',
    equipmentLabel: 'Peso corporal en suelo',
    difficulty: 'principiante',
    defaultLoadType: 'bodyweight',
    primaryMusclesList: ['Pecho'],
    secondaryMusclesList: ['Brazos', 'Hombros', 'Core'],
    targetMuscles: 'Pectoral mayor, tríceps, deltoides anterior y core en plancha',
    primaryMuscles: 'Pectoral mayor y tríceps braquial',
    stabilizerMuscles: 'Serrato anterior, transverso abdominal y glúteos',
    goalTags: ['calistenia', 'fuerza', 'hipertrofia', 'hiit'],
    setup: 'Manos debajo o ligeramente más anchas que los hombros, dedos abiertos, glúteos y abdomen firmes formando una línea recta.',
    gripPlacement: 'Palmas firmes en el suelo ligeramente más anchas que los hombros, dedos orientados al frente o 10° hacia afuera creando torque externo en hombros.',
    phases: {
      preparacion: 'Activa abdomen y glúteos en ligera retroversión pélvica antes de flexionar codos.',
      excentrica: 'Desciende en bloque durante 2–3s llevando el pecho entre las manos con codos a ~45°.',
      tensionMaxima: 'Pausa a 2 cm del suelo sin hundir la cadera ni adelantar la cabeza.',
      concentrica: 'Empuja el suelo con fuerza hasta extender los codos y protraer ligeramente escápulas arriba.',
    },
    steps: [
      'Coloca muñecas debajo de hombros y fija una plancha corporal sólida.',
      'Baja el torso y la cadera al mismo tiempo manteniendo el cuello neutro.',
      'Mantén los codos apuntando hacia atrás en diagonal (~45°), no abiertos.',
      'Empuja hasta completar la extensión manteniendo el core compacto.',
    ],
    breathing: 'Inhala al descender; exhala al empujar hacia arriba.',
    mistakes: [
      'Hundir la zona lumbar (cadera caída) antes de que baje el pecho.',
      'Abrir los codos en T o acortar el rango sin llegar cerca del suelo.',
      'Adelantar la cabeza buscando el suelo antes que el pecho (cervicales caídas).',
    ],
    jointSafetyCues: [
      'Si sientes carga en muñecas, apoya sobre barras paralelas bajas o mancuernas.',
      'Mantén la línea oreja-hombro-cadera-tobillo sin dejar caer el abdomen.',
    ],
    technicalCues: ['Cuerpo en bloque', 'Codos 45°', 'Empuje completo'],
    progressions: ['Flexiones con déficit en paralelas', 'Flexiones declinadas / con lastre'],
    regressions: ['Flexiones inclinadas manos en banco', 'Flexiones excéntricas controladas'],
    sourceAttribution: 'Guía biomecánica Alba Movement · Empuje horizontal corporal',
  },
  {
    id: 'cat-dips',
    canonicalName: 'Fondos en paralelas profundos',
    aliases: ['fondos en paralelas', 'fondos', 'dips'],
    verified: true,
    patternName: 'Empuje vertical descendente (Paralelas)',
    diagramType: 'dip_bars',
    muscleGroup: 'Pecho',
    equipment: 'barra_fija_paralelas',
    equipmentLabel: 'Barras paralelas o Anillas',
    difficulty: 'intermedio',
    defaultLoadType: 'bodyweight',
    primaryMusclesList: ['Pecho', 'Brazos'],
    secondaryMusclesList: ['Hombros', 'Core'],
    targetMuscles: 'Pectoral inferior, tríceps braquial y deltoides anterior',
    primaryMuscles: 'Pectoral mayor (porción inferior) y tríceps braquial',
    stabilizerMuscles: 'Trapecio inferior, serrato anterior, manguito rotador y core',
    goalTags: ['calistenia', 'fuerza', 'hipertrofia'],
    setup: 'Sujeta las paralelas con muñecas neutras, bloquea codos y deprime los hombros lejos de las orejas.',
    gripPlacement: 'Agarre neutro firme apoyando la base de la palma directamente sobre los rieles paralelos (ancho aproximado de hombros o +3 cm).',
    phases: {
      preparacion: 'Estabiliza los hombros hacia abajo y cruza o alinea las piernas con abdomen firme.',
      excentrica: 'Flexiona codos en 2–3s inclinándote suavemente al frente hasta alcanzar ~90° en codos.',
      tensionMaxima: 'Sostén 0.5s abajo sin dejar que los hombros rueden hacia adelante.',
      concentrica: 'Empuja fuerte las barras hacia abajo hasta extender codos sin encoger trapecios.',
    },
    steps: [
      'Inicia en soporte firme con hombros deprimidos y pecho orgulloso.',
      'Desciende controlado manteniendo antebrazos casi verticales.',
      'Detente cuando el hombro alcance la línea del codo o ligeramente debajo según movilidad.',
      'Sube con potencia hasta bloquear arriba con control escapular.',
    ],
    breathing: 'Inhala en el descenso; exhala al empujar hacia la extensión.',
    mistakes: [
      'Encoger los hombros hacia las orejas al fondo del recorrido.',
      'Bajar más allá de la movilidad real adelantando la cabeza humeral.',
      'Balancear las piernas hacia atrás y adelante para impulsar la subida.',
    ],
    jointSafetyCues: [
      'Limita la profundidad a 90° de flexión si percibes tirón anterior en el hombro.',
      'Mantén las muñecas alineadas directamente sobre los antebrazos.',
    ],
    technicalCues: ['Hombros abajo', 'Antebrazo vertical', '90° seguros'],
    progressions: ['Fondos lastrados con cinturón', 'Fondos en anillas con giro supino'],
    regressions: ['Soporte isométrico en paralelas', 'Fondos asistidos con banda o pies'],
    sourceAttribution: 'Guía biomecánica Alba Movement · Fondos en paralelas',
  },
  {
    id: 'cat-squat',
    canonicalName: 'Sentadilla libre con barra',
    aliases: [
      'sentadilla libre',
      'sentadilla trasera',
      'sentadilla trasera libre con barra',
      'sentadilla frontal',
      'sentadilla goblet',
      'sentadilla corporal',
      'sentadilla con peso corporal',
      'sentadilla pistol',
      'sentadilla overhead',
      'prensa de piernas',
      'prensa inclinada',
      'hack squat',
      'back squat',
      'front squat',
      'goblet squat',
      'squat',
    ],
    verified: true,
    patternName: 'Patrón dominante de rodilla (Sentadilla)',
    diagramType: 'squat',
    muscleGroup: 'Piernas',
    equipment: 'barra',
    equipmentLabel: 'Barra / Mancuerna / Prensa',
    difficulty: 'principiante',
    defaultLoadType: 'external_load',
    primaryMusclesList: ['Piernas'],
    secondaryMusclesList: ['Core'],
    targetMuscles: 'Cuádriceps, glúteo mayor y estabilizadores del tronco',
    primaryMuscles: 'Cuádriceps (vasto lateral, medial, recto femoral) y glúteo mayor',
    stabilizerMuscles: 'Transverso abdominal, erectores espinales, glúteo medio y sóleo',
    goalTags: ['fuerza', 'hipertrofia', 'potencia'],
    setup: 'Pies al ancho de los hombros con puntas abiertas 10–20°. Reparte presión en el trípode del pie.',
    gripPlacement: 'Barra colocada sobre trapecio superior (barra alta) o espina escapular/deltoides posterior (barra baja); manos lo más cerca posible que permita movilidad sin doblar muñecas.',
    phases: {
      preparacion: 'Inhala 360° al abdomen (bracing), apoya firme la planta y alinea torso.',
      excentrica: 'Flexiona rodillas y cadera al unísono en 2–3s manteniendo el pecho estable.',
      tensionMaxima: 'En paralelo o mayor profundidad con lumbar neutra, pausa breve sin rebotar.',
      concentrica: 'Empuja el suelo manteniendo rodillas alineadas con el segundo dedo del pie.',
    },
    steps: [
      'Desbloquea cadera y rodillas de forma simultánea.',
      'Desciende hasta que la cadera iguale o baje de la línea de las rodillas sin redondear lumbar.',
      'Evita que las rodillas colapsen hacia adentro durante la subida.',
      'Extiende rodillas y cadera al mismo tiempo arriba.',
    ],
    breathing: 'Inhala antes de descender manteniendo presión abdominal; exhala al completar la subida.',
    mistakes: [
      'Colapso medial de rodillas (valgo dinámico) al empujar.',
      'Levantar talones o perder neutralidad lumbar abajo.',
      'Subir la cadera mucho más rápido que los hombros inclinándose en exceso ("good morning squat").',
    ],
    jointSafetyCues: [
      'Mantén las rodillas siguiendo la dirección de las puntas de los pies.',
      'Detén la profundidad justo antes de que la pelvis rote hacia atrás.',
    ],
    technicalCues: ['Trípode del pie firme', 'Rodillas hacia puntas', 'Bracing 360°'],
    progressions: ['Sentadilla con pausa 2s abajo', 'Sentadilla trasera pesada'],
    regressions: ['Sentadilla Goblet con mancuerna', 'Sentadilla al cajón (Box Squat)'],
    sourceAttribution: 'Guía biomecánica Alba Movement · Patrón dominante de rodilla',
  },
  {
    id: 'cat-lunge',
    canonicalName: 'Zancadas con mancuernas',
    aliases: ['zancada', 'zancadas', 'lunge', 'sentadilla bulgara', 'sentadilla búlgara', 'bulgara', 'búlgara', 'zancada lateral', 'zancadas alternas', 'zancada caminando', 'split squat jump', 'zancada overhead'],
    verified: true,
    patternName: 'Empuje unilateral de pierna (Zancada)',
    diagramType: 'lunge',
    muscleGroup: 'Piernas',
    equipment: 'mancuernas',
    equipmentLabel: 'Mancuernas o peso corporal',
    difficulty: 'principiante',
    defaultLoadType: 'external_load',
    primaryMusclesList: ['Piernas'],
    secondaryMusclesList: ['Core'],
    targetMuscles: 'Cuádriceps, glúteo mayor y glúteo medio',
    primaryMuscles: 'Cuádriceps de la pierna adelantada y glúteo mayor',
    stabilizerMuscles: 'Glúteo medio, aductores y core lateral',
    goalTags: ['hipertrofia', 'deportes', 'estabilidad'],
    setup: 'Pies separados al ancho de cadera (sobre rieles paralelos, nunca en línea recta) y torso estable.',
    gripPlacement: 'Mancuernas sostenidas en agarre neutro a los costados con hombros deprimidos y escápulas estables (sin balancear los brazos).',
    phases: {
      preparacion: 'Carga el 75–80% del peso sobre el trípode del pie delantero.',
      excentrica: 'Desciende en vertical 2–3s frenando hasta que la rodilla trasera quede a 2–3 cm del piso.',
      tensionMaxima: 'Pausa breve abajo sin apoyar ni golpear la rodilla trasera.',
      concentrica: 'Empuja el suelo con toda la planta delantera para extender cadera y rodilla.',
    },
    steps: [
      'Mantén ancho de cadera lateral para conservar equilibrio.',
      'Baja verticalmente flexionando ambas rodillas cerca de 90°.',
      'Mantén la rodilla delantera alineada con el pie.',
      'Impulsa desde toda la planta delantera para volver arriba.',
    ],
    breathing: 'Inhala durante el descenso; exhala al empujar hacia arriba.',
    mistakes: [
      'Paso demasiado corto que despega el talón delantero.',
      'Colocar un pie exactamente detrás del otro perdiendo equilibrio.',
      'Dejar que la rodilla delantera colapse hacia adentro en el empuje.',
    ],
    jointSafetyCues: [
      'No golpees la rótula trasera contra el suelo en cada repetición.',
      'Evita que la rodilla delantera se meta hacia adentro.',
    ],
    technicalCues: ['Pies sobre rieles', 'Descenso vertical', 'Talón delantero firme'],
    progressions: ['Sentadilla búlgara elevada', 'Zancada con déficit frontal'],
    regressions: ['Zancada estática con apoyo ligero', 'Zancada sin carga'],
    sourceAttribution: 'Guía biomecánica Alba Movement · Empuje unilateral',
  },
  {
    id: 'cat-rdl',
    canonicalName: 'Peso muerto rumano',
    aliases: ['peso muerto', 'peso muerto rumano', 'peso muerto convencional', 'peso muerto sumo', 'peso muerto con barra hexagonal', 'deadlift', 'rdl'],
    verified: true,
    patternName: 'Bisagra de cadera (Cadena posterior)',
    diagramType: 'deadlift_hinge',
    muscleGroup: 'Piernas',
    equipment: 'barra',
    equipmentLabel: 'Barra o Mancuernas',
    difficulty: 'intermedio',
    defaultLoadType: 'external_load',
    primaryMusclesList: ['Piernas'],
    secondaryMusclesList: ['Espalda', 'Core'],
    targetMuscles: 'Isquiosurales, glúteo mayor y erectores espinales',
    primaryMuscles: 'Isquiosurales (bíceps femoral, semitendinoso) y glúteo mayor',
    stabilizerMuscles: 'Erectores espinales, dorsal ancho, trapecio medio y abdomen',
    goalTags: ['hipertrofia', 'fuerza'],
    setup: 'Pies al ancho de cadera, flexión fija suave de rodillas (10–15°), barra pegada a los muslos y dorsales activos.',
    gripPlacement: 'Agarre prono simétrico justo por fuera de los muslos, barra o mancuernas rozando cuádriceps/tibias con dorsales apretados ("exprimir naranjas en las axilas").',
    phases: {
      preparacion: 'Deprime hombros activando dorsales para pegar la barra al cuerpo y bloquea columna neutra.',
      excentrica: 'Empuja la cadera horizontalmente atrás manteniendo tibias casi verticales y carga pegada.',
      tensionMaxima: 'Detente debajo de rodillas al alcanzar tu máximo estiramiento de isquios sin curvar lumbar.',
      concentrica: 'Contrae fuerte los glúteos trayendo la cadera hacia adelante sin hiperextender.',
    },
    steps: [
      'Inicia deslizando la cadera hacia atrás como si cerraras una puerta con los glúteos.',
      'Mantén la barra o mancuernas rozando piernas todo el recorrido.',
      'Detén el descenso cuando la cadera deje de ir hacia atrás.',
      'Extiende la cadera con fuerza de glúteos hasta posición neutra vertical.',
    ],
    breathing: 'Inhala arriba llenando el abdomen; exhala completando la extensión de cadera.',
    mistakes: [
      'Alejar la barra del cuerpo multiplicando la carga lumbar.',
      'Seguir bajando flexionando la espalda cuando la cadera ya llegó a su tope.',
      'Hiperextender la zona lumbar arriba echando los hombros atrás al bloquear.',
    ],
    jointSafetyCues: [
      'Carga a menos de 2 cm de los muslos/tibias para cuidar discos L4-L5.',
      'Cuello alineado con la columna dorsal sin mirar arriba.',
    ],
    technicalCues: ['Cadera atrás', 'Barra pegada', 'Columna neutra'],
    progressions: ['Peso muerto rumano con déficit', 'Peso muerto convencional'],
    regressions: ['Peso muerto rumano con mancuernas', 'Buenos días sin carga'],
    sourceAttribution: 'Guía biomecánica Alba Movement · Bisagra de cadera',
  },
  {
    id: 'cat-row',
    canonicalName: 'Remo con barra',
    aliases: ['remo con barra', 'remo con barra pendiente', 'remo con mancuerna', 'remo unilateral con mancuerna', 'remo sentado en polea', 'remo en polea sentado', 'remo australiano', 'remo invertido en anillas', 'barbell row', 'dumbbell row'],
    verified: true,
    patternName: 'Tracción horizontal (Remo)',
    diagramType: 'row_pull',
    muscleGroup: 'Espalda',
    equipment: 'barra',
    equipmentLabel: 'Barra / Mancuerna / Polea baja',
    difficulty: 'intermedio',
    defaultLoadType: 'external_load',
    primaryMusclesList: ['Espalda'],
    secondaryMusclesList: ['Brazos', 'Core'],
    targetMuscles: 'Dorsal ancho, romboides, trapecio medio y bíceps',
    primaryMuscles: 'Dorsal ancho, romboides y trapecio medio',
    stabilizerMuscles: 'Deltoides posterior, erectores espinales y bíceps',
    goalTags: ['fuerza', 'hipertrofia'],
    setup: 'Bisagra de cadera estable (~30–45°), espalda plana, abdomen firme y brazos colgando en vertical.',
    gripPlacement: 'Agarre prono o supino algo más ancho que los muslos; muñecas neutras tirando de la barra hacia el ombligo/abdomen bajo.',
    phases: {
      preparacion: 'Fija la postura de cadera y abdomen antes de despegar la carga.',
      excentrica: 'Devuelve el peso al frente en 2–3s dejando protraer las escápulas sin doblar lumbar.',
      tensionMaxima: 'Pausa 1s juntando escápulas atrás con codos junto a las costillas.',
      concentrica: 'Lleva los codos hacia atrás dirigiendo la barra hacia el ombligo/abdomen bajo.',
    },
    steps: [
      'Mantén el ángulo del torso estable sin balancear la espalda.',
      'Tira conduciendo los codos hacia la cadera.',
      'Aprieta escápulas arriba manteniendo los hombros lejos de las orejas.',
      'Extiende por completo los brazos al bajar.',
    ],
    breathing: 'Exhala al llevar codos atrás; inhala en la bajada controlada.',
    mistakes: [
      'Elevar el torso con cada repetición para usar impulso.',
      'Encoger los trapecios superiores tirando hacia el cuello.',
      'Acortar la fase excéntrica dejando caer la barra sin estiramiento escapular.',
    ],
    jointSafetyCues: [
      'Evita redondear la zona lumbar manteniendo isométrico de cadera.',
      'Muñecas neutras en prolongación del antebrazo.',
    ],
    technicalCues: ['Torso fijo', 'Codos al ombligo', 'Juntar escápulas'],
    progressions: ['Remo Pendlay desde el suelo', 'Remo con barra pesada'],
    regressions: ['Remo apoyado en pecho (Chest-supported)', 'Remo con mancuerna a una mano'],
    sourceAttribution: 'Guía biomecánica Alba Movement · Tracción horizontal',
  },
  {
    id: 'cat-overhead-press',
    canonicalName: 'Press militar de pie',
    aliases: ['press militar', 'press hombro', 'overhead press', 'thrusters'],
    verified: true,
    patternName: 'Empuje vertical por encima de la cabeza',
    diagramType: 'overhead_press',
    muscleGroup: 'Hombros',
    equipment: 'barra',
    equipmentLabel: 'Barra / Mancuernas / Pared',
    difficulty: 'intermedio',
    defaultLoadType: 'external_load',
    primaryMusclesList: ['Hombros'],
    secondaryMusclesList: ['Brazos', 'Core'],
    targetMuscles: 'Deltoides anterior y medio, tríceps y trapecio superior',
    primaryMuscles: 'Deltoides anterior/medio y tríceps braquial',
    stabilizerMuscles: 'Serrato anterior, manguito rotador, glúteos y abdomen',
    goalTags: ['fuerza', 'hipertrofia', 'gimnasia'],
    setup: 'Pies al ancho de hombros, glúteos y abdomen contraídos, costillas abajo y antebrazos verticales.',
    gripPlacement: 'Agarre prono apenas por fuera de los hombros; barra descansando sobre el talón de la palma y antebrazos completamente verticales bajo ella.',
    phases: {
      preparacion: 'Contrae glúteos y cierra costillas para proteger la zona lumbar.',
      excentrica: 'Desciende en 2–3s hasta la parte alta del pecho manteniendo codos levemente adelantados.',
      tensionMaxima: 'Arriba con codos extendidos, empuja ligeramente hacia el techo alineando muñeca-hombro-cadera.',
      concentrica: 'Empuja en vertical metiendo suavemente el mentón hacia atrás para dar paso a la barra.',
    },
    steps: [
      'Alinea muñecas justo sobre codos antes de despegar.',
      'Empuja verticalmente cerca de la cara sin inclinar la espalda baja.',
      'Mete la cabeza al superar la frente para apilar la carga sobre los hombros.',
      'Desciende con control hasta el punto inicial.',
    ],
    breathing: 'Inhala y bloquea abdomen antes de empujar; exhala arriba o al bajar.',
    mistakes: [
      'Hiperextender la espalda baja por falta de contracción glútea.',
      'Empujar la barra hacia adelante en lugar de trayectoria vertical.',
      'Abrir los codos muy hacia los lados perdiendo el plano escapular.',
    ],
    jointSafetyCues: [
      'Glúteos apretados al 100% para evitar compresión lumbar.',
      'Codos levemente al frente (plano escapular) para dar espacio al hombro.',
    ],
    technicalCues: ['Glúteos firmes', 'Trayectoria vertical', 'Apilar arriba'],
    progressions: ['Push Press con impulso controlado', 'Pino asistido / Handstand Push-up'],
    regressions: ['Press militar sentado con respaldo', 'Landmine Press unilateral'],
    sourceAttribution: 'Guía biomecánica Alba Movement · Empuje vertical',
  },
  {
    id: 'cat-lateral-raise',
    canonicalName: 'Elevaciones laterales',
    aliases: ['elevaciones laterales', 'deltoides lateral', 'lateral raise'],
    verified: true,
    patternName: 'Abducción / Rotación escapular de hombro',
    diagramType: 'lateral_raise',
    muscleGroup: 'Hombros',
    equipment: 'mancuernas',
    equipmentLabel: 'Mancuernas o Polea',
    difficulty: 'principiante',
    defaultLoadType: 'external_load',
    primaryMusclesList: ['Hombros'],
    secondaryMusclesList: ['Espalda'],
    targetMuscles: 'Deltoides lateral y posterior + manguito rotador',
    primaryMuscles: 'Deltoides lateral (acromial) y posterior en Face Pull',
    stabilizerMuscles: 'Infraespinoso, redondo menor, trapecio medio y serrato',
    goalTags: ['hipertrofia', 'salud articular'],
    setup: 'De pie con ligera inclinación adelante (5–10°), hombros bajos y codos suavemente desbloqueados.',
    gripPlacement: 'Agarre neutro firme de las mancuernas a los costados o delante de los muslos, muñecas alineadas sin girar los pulgares hacia abajo.',
    phases: {
      preparacion: 'Deprime los hombros lejos de las orejas y fija el torso.',
      excentrica: 'Baja en 2–3s frenando la carga sin golpear los muslos.',
      tensionMaxima: 'Sostén 1s a la altura del hombro en plano escapular (~30° adelantado).',
      concentrica: 'Eleva liderando con los codos hasta alinear brazos paralelos al piso.',
    },
    steps: [
      'Eleva los brazos hacia los costados levemente adelantados (plano escapular).',
      'Dirige el movimiento desde el codo, manteniendo muñecas y nudillos neutros.',
      'Detente a la altura de los hombros sin encoger el cuello.',
      'Controla la bajada resistiendo la gravedad.',
    ],
    breathing: 'Exhala al elevar; inhala al descender.',
    mistakes: [
      'Subir los trapecios hacia las orejas por usar demasiado peso.',
      'Rotar el pulgar hacia abajo ("vaciar jarras") irritando el supraespinoso.',
      'Balancear la espalda baja para lanzar las mancuernas arriba.',
    ],
    jointSafetyCues: [
      'Trabaja 30° por delante del plano lateral para cuidar el espacio subacromial.',
      'Usa cargas manejables sin balanceo lumbar.',
    ],
    technicalCues: ['Plano escapular 30°', 'Liderar con codos', 'Hombros relajados'],
    progressions: ['Elevación lateral en polea baja', 'Serie mecánica con pausa'],
    regressions: ['Elevación lateral con codos más flexionados', 'Elevación sentado'],
    sourceAttribution: 'Guía biomecánica Alba Movement · Abducción de hombro',
  },
  {
    id: 'cat-bicep-curl',
    canonicalName: 'Curl de bíceps con barra Z',
    aliases: ['curl de biceps', 'curl de bíceps', 'curl inclinado', 'curl con mancuernas', 'curl con barra', 'curl martillo', 'curl predicador', 'bicep curl'],
    verified: true,
    patternName: 'Flexión aislada de codo (Curl)',
    diagramType: 'bicep_curl',
    muscleGroup: 'Brazos',
    equipment: 'barra',
    equipmentLabel: 'Barra Z o Mancuernas',
    difficulty: 'principiante',
    defaultLoadType: 'external_load',
    primaryMusclesList: ['Brazos'],
    secondaryMusclesList: [],
    targetMuscles: 'Bíceps braquial, braquial anterior y braquiorradial',
    primaryMuscles: 'Bíceps braquial (cabeza larga y corta)',
    stabilizerMuscles: 'Braquiorradial, deltoides anterior y flexores de muñeca',
    goalTags: ['hipertrofia'],
    setup: 'De pie con glúteos y abdomen firmes, codos pegados a los costados del torso y muñecas alineadas.',
    gripPlacement: 'Agarre supino (o semi-supino en barra Z) al ancho de hombros, manteniendo las muñecas rectas y firmes durante todo el recorrido.',
    phases: {
      preparacion: 'Fija los codos al lado de las costillas sin dejar que se vayan atrás o muy adelante.',
      excentrica: 'Desciende en 3s hasta estirar casi por completo el codo.',
      tensionMaxima: 'Aprieta 1s arriba manteniendo las muñecas rectas.',
      concentrica: 'Flexiona los codos llevando la barra hacia los hombros sin impulso lumbar.',
    },
    steps: [
      'Bloquea la posición del torso con pies al ancho de cadera.',
      'Sube únicamente flexionando la articulación del codo.',
      'Mantén una breve contracción arriba sin doblar las muñecas.',
      'Controla la bajada completa para aprovechar el estiramiento.',
    ],
    breathing: 'Exhala al flexionar arriba; inhala en la bajada controlada.',
    mistakes: [
      'Impulsarse con la espalda baja o adelantar mucho los codos.',
      'Acortar la parte baja del recorrido.',
      'Flexionar las muñecas hacia adentro quitando tensión al bíceps.',
    ],
    jointSafetyCues: [
      'La barra Z reduce tensión en muñecas y antebrazos frente a la barra recta.',
      'No sueltes de golpe la extensión final del codo.',
    ],
    technicalCues: ['Codos fijos', 'Muñeca recta', 'Bajada 3s'],
    progressions: ['Curl inclinado en banco 45°', 'Curl estricto contra la pared'],
    regressions: ['Curl alterno con mancuernas', 'Curl martillo neutro'],
    sourceAttribution: 'Guía biomecánica Alba Movement · Flexión de codo',
  },
  {
    id: 'cat-triceps-pushdown',
    canonicalName: 'Extensión de tríceps en polea',
    aliases: ['extension de triceps sobre cabeza', 'extensión de tríceps sobre cabeza', 'extension de triceps', 'extensión de tríceps', 'triceps en polea', 'press frances', 'press francés', 'triceps pushdown'],
    verified: true,
    patternName: 'Extensión de codo en polea',
    diagramType: 'triceps_pushdown',
    muscleGroup: 'Brazos',
    equipment: 'polea',
    equipmentLabel: 'Polea alta con cuerda o barra',
    difficulty: 'principiante',
    defaultLoadType: 'external_load',
    primaryMusclesList: ['Brazos'],
    secondaryMusclesList: [],
    targetMuscles: 'Tríceps braquial (cabeza lateral, medial y larga)',
    primaryMuscles: 'Tríceps braquial y ancóneo',
    stabilizerMuscles: 'Dorsal ancho (fijación de brazo), core y antebrazos',
    goalTags: ['hipertrofia'],
    setup: 'De pie frente a la polea, ligera inclinación del torso, hombros abajo y codos pegados a las costillas.',
    gripPlacement: 'Agarre prono en barra recta/V o agarre neutro en cuerda; sujeta cerca de los extremos manteniendo las muñecas firmes en línea con el antebrazo.',
    phases: {
      preparacion: 'Ancla los codos junto al torso y deprime los hombros.',
      excentrica: 'Permite subir las manos en 2–3s superando los 90° de flexión sin despegar codos.',
      tensionMaxima: 'Sostén 0.5–1s con extensión completa de codos abajo.',
      concentrica: 'Empuja el maneral hacia abajo rotando únicamente sobre el eje del codo.',
    },
    steps: [
      'Fija la posición de tus brazos pegados a los costados.',
      'Extiende los codos por completo hacia el suelo.',
      'Mantén las muñecas firmes en línea con el antebrazo.',
      'Sube despacio hasta estirar el tríceps sin levantar los hombros.',
    ],
    breathing: 'Exhala al extender hacia abajo; inhala al subir.',
    mistakes: [
      'Mover los codos adelante y atrás convirtiéndolo en un pull-over.',
      'Cargar demasiado peso doblando la espalda sobre la cuerda.',
      'No extender el codo por completo abajo o dejar que las muñecas se quiebren atrás.',
    ],
    jointSafetyCues: [
      'Alinea muñeca y antebrazo para proteger el tendón del tríceps.',
      'No dejes subir el peso con tirones al final de la serie.',
    ],
    technicalCues: ['Codos pegados', 'Extensión total', 'Hombros quietos'],
    progressions: ['Extensión tras nuca en polea', 'Press francés controlado'],
    regressions: ['Extensión con cuerda ligera', 'Extensión unilateral'],
    sourceAttribution: 'Guía biomecánica Alba Movement · Extensión de codo',
  },
  {
    id: 'cat-kettlebell-swing',
    canonicalName: 'Kettlebell Swing',
    aliases: ['kettlebell swing', 'swing con kettlebell', 'pesa rusa'],
    verified: true,
    patternName: 'Impulso balístico de cadera (Kettlebell)',
    diagramType: 'kettlebell_swing',
    muscleGroup: 'Full Body',
    equipment: 'kettlebell',
    equipmentLabel: 'Kettlebell / Pesa rusa',
    difficulty: 'intermedio',
    defaultLoadType: 'external_load',
    primaryMusclesList: ['Piernas'],
    secondaryMusclesList: ['Core', 'Espalda'],
    targetMuscles: 'Glúteos, isquiosurales, core y acondicionamiento metabólico',
    primaryMuscles: 'Glúteo mayor, isquiosurales y extensores de cadera',
    stabilizerMuscles: 'Dorsal ancho, erectores espinales y transverso abdominal',
    goalTags: ['potencia', 'perdida de grasa', 'hiit'],
    setup: 'Pies más anchos que hombros, kettlebell un paso al frente, espalda plana y dorsales activos.',
    gripPlacement: 'Ambas manos en agarre prono sobre el asa de la kettlebell, dedos relajados en gancho sin tensar trapecios ni flexionar codos.',
    phases: {
      preparacion: 'Inclina la pesa hacia ti y jálala alto entre los muslos como pase hacia atrás.',
      excentrica: 'Espera hasta que los antebrazos toquen la cadera antes de plegar la bisagra.',
      tensionMaxima: 'Arriba en posición vertical, contrae glúteos y abdomen al 100% (plancha de pie).',
      concentrica: 'Extiende la cadera de forma explosiva proyectando la pesa hacia adelante.',
    },
    steps: [
      'Realiza una bisagra de cadera (no una sentadilla) llevando glúteos atrás.',
      'Empuja la cadera al frente con potencia para impulsar la pesa hasta altura del pecho.',
      'Mantén los brazos como cuerdas tensas sin levantar con los hombros.',
      'Absorbe el descenso manteniendo la pesa por encima de las rodillas.',
    ],
    breathing: 'Exhalación corta y potente arriba; inhala al cargar la cadera atrás.',
    mistakes: [
      'Hacer sentadilla doblando demasiado las rodillas.',
      'Hiperextender la zona lumbar arriba en lugar de bloquear con glúteos.',
      'Levantar la kettlebell tirando con los brazos y deltoides en lugar de la cadera.',
    ],
    jointSafetyCues: [
      'Mantén la kettlebell alta (por encima de rodillas) en el péndulo.',
      'Detén la cadera exactamente en vertical arriba.',
    ],
    technicalCues: ['Bisagra no sentadilla', 'Brazos como cuerdas', 'Plancha arriba'],
    progressions: ['Swing a una mano', 'Kettlebell Snatch'],
    regressions: ['Peso muerto con kettlebell', 'Swing con carga moderada'],
    sourceAttribution: 'Guía biomecánica Alba Movement · Impulso balístico de cadera',
  },
  {
    id: 'cat-plank-core',
    canonicalName: 'Plancha abdominal',
    aliases: ['plancha frontal', 'plancha abdominal', 'forearm plank', 'front plank'],
    verified: true,
    patternName: 'Estabilidad del Core e Isometría',
    diagramType: 'plank_core',
    muscleGroup: 'Core',
    equipment: 'peso_corporal',
    equipmentLabel: 'Colchoneta o Paralelas bajas',
    difficulty: 'principiante',
    defaultLoadType: 'isometric',
    primaryMusclesList: ['Core'],
    secondaryMusclesList: ['Hombros'],
    targetMuscles: 'Transverso abdominal, recto abdominal, oblicuos y glúteos',
    primaryMuscles: 'Transverso abdominal, recto abdominal y oblicuos',
    stabilizerMuscles: 'Serrato anterior, glúteo mayor y flexores profundos de cadera',
    goalTags: ['estabilidad', 'calistenia', 'movilidad'],
    setup: 'Codos o manos debajo de los hombros, ligera retroversión pélvica cerrando costillas hacia la pelvis.',
    gripPlacement: 'Antebrazos paralelos al frente o manos abiertas directamente bajo la vertical de los hombros repartiendo peso entre codos/palmas y antepiés.',
    phases: {
      preparacion: 'Activa glúteos y abdomen antes de despegar rodillas o pies.',
      excentrica: 'Al terminar el tiempo objetivo, desciende con control sin soltar la columna.',
      tensionMaxima: 'Sostén la línea sólida durante los segundos prescritos respirando de forma nasal.',
      concentrica: 'Empuja el suelo con antebrazos o manos generando irradiación al abdomen.',
    },
    steps: [
      'Alinea cabeza, hombros, cadera y tobillos (o espalda baja pegada en Hollow/Dead Bug).',
      'Aprieta glúteos y mete suavemente la pelvis evitando arco lumbar.',
      'Empuja el piso alejando los hombros de las orejas.',
      'Mantén respiración fluida sin contener el aire.',
    ],
    breathing: 'Respiración nasal corta y constante manteniendo el corsé abdominal tenso.',
    mistakes: [
      'Hundir la cadera cargando la zona lumbar.',
      'Elevar demasiado los glúteos rompiendo la línea.',
      'Dejar caer el pecho entre los omóplatos (escápulas aladas sin empuje activo).',
    ],
    jointSafetyCues: [
      'Si sientes molestia lumbar, acorta la palanca (apoya rodillas o flexiona en Tuck) inmediatamente.',
      'Mantén el cuello alineado mirando entre las manos.',
    ],
    technicalCues: ['Costillas cerradas', 'Glúteos activos', 'Empuja el suelo'],
    progressions: ['Plancha RKC alta tensión', 'L-Sit en paralelas / Hollow extendido'],
    regressions: ['Plancha con rodillas apoyadas', 'Dead Bug alterno lento'],
    sourceAttribution: 'Guía biomecánica Alba Movement · Anti-extensión del core',
  },
  {
    id: 'cat-cardio-erg',
    canonicalName: 'Caminata inclinada en cinta',
    aliases: ['cinta', 'caminata inclinada', 'sprint', 'sprints cortos', 'cambios de direccion', 'carrera continua', 'bici ergometrica', 'cambios de ritmo', 'intervalos largos de carrera'],
    verified: true,
    patternName: 'Acondicionamiento cíclico y Agilidad',
    diagramType: 'cardio_erg',
    muscleGroup: 'Full Body',
    equipment: 'cardio_pista',
    equipmentLabel: 'Cinta / Ergómetro / Pista',
    difficulty: 'principiante',
    defaultLoadType: 'cardio_distance',
    primaryMusclesList: ['Piernas'],
    secondaryMusclesList: ['Core'],
    targetMuscles: 'Sistema cardiorrespiratorio, cadena extensora y tobillo reactivo',
    primaryMuscles: 'Sistema cardiovascular, cuádriceps, glúteos y pantorrillas',
    stabilizerMuscles: 'Estabilizadores de tobillo/rodilla y core postural',
    goalTags: ['resistencia', 'perdida de grasa', 'velocidad', 'movilidad'],
    setup: 'Ajusta postura erguida, mirada al horizonte y braceo fluido con 3–5 min de entrada progresiva.',
    gripPlacement: 'Manos libres en braceo natural (cinta/pista) o agarre suave sin tensión en manerales de ergómetro/remo; evita colgarte de barandillas.',
    phases: {
      preparacion: 'Activa postura atlética sin tensión en trapecios ni cuello.',
      excentrica: 'En sprints o cambios de dirección, absorbe suavemente con tobillo, rodilla y cadera.',
      tensionMaxima: 'Mantén cadencia estable en Zona 2 o rigidez reactiva en contactos cortos.',
      concentrica: 'Impulsa con extensión completa de cadera y empuje del metatarso.',
    },
    steps: [
      'Comienza con ritmo progresivo hasta estabilizar respiración y postura.',
      'En cinta inclinada evita colgarte de las barandas con los brazos.',
      'En sprints o agilidad, frena gradualmente cuidando rodillas y tendón de Aquiles.',
    ],
    breathing: 'Respiración rítmica nasal/bucal acorde a la zona cardíaca objetivo.',
    mistakes: [
      'Agarrarse fuerte de los pasamanos reduciendo el trabajo real.',
      'Talonear bruscamente con rodilla extendida al frenar.',
      'Encorvar los hombros hacia adelante cuando aparece fatiga respiratoria.',
    ],
    jointSafetyCues: [
      'Aterriza bajo tu centro de masa para reducir impacto articular.',
      'Respeta descansos completos en series de velocidad máxima.',
    ],
    technicalCues: ['Postura erguida', 'Braceo relajado', 'Pisada bajo cadera'],
    progressions: ['Intervalos progresivos en pendiente', 'Sprints lanzados 30m'],
    regressions: ['Zona 2 continua baja inclinación', 'Bici estática sin impacto'],
    sourceAttribution: 'Guía biomecánica Alba Movement · Acondicionamiento cíclico',
  },
  {
    id: 'cat-leg-curl',
    canonicalName: 'Curl femoral tumbado o sentado',
    aliases: ['curl femoral', 'curl femoral tumbado', 'curl femoral sentado', 'leg curl', 'isquiosurales en maquina'],
    verified: true,
    patternName: 'Flexión de rodilla aislada (Cadena posterior)',
    diagramType: 'leg_curl',
    muscleGroup: 'Piernas',
    equipment: 'maquina',
    equipmentLabel: 'Máquina de curl femoral',
    difficulty: 'principiante',
    defaultLoadType: 'external_load',
    primaryMusclesList: ['Piernas'],
    secondaryMusclesList: [],
    targetMuscles: 'Isquiosurales (bíceps femoral, semitendinoso, semimembranoso) y gastrocnemio',
    primaryMuscles: 'Isquiosurales en flexión de rodilla aislada',
    stabilizerMuscles: 'Glúteo mayor y flexores plantares',
    goalTags: ['hipertrofia', 'salud articular'],
    setup: 'Alinea el eje articular de la rodilla con la leva de la máquina y fija la cadera firmemente contra el banco o respaldo.',
    gripPlacement: 'Sujeta los agarres laterales sin tirar con los hombros; rodillo ajustado justo sobre los talones/tendón de Aquiles sin comprimir gemelos.',
    phases: {
      preparacion: 'Contrae suavemente glúteos y abdomen para fijar la pelvis al banco antes de iniciar la flexión.',
      excentrica: 'Controla el retorno en 3 segundos resistiendo la extensión hasta casi estirar la rodilla sin golpear las placas.',
      tensionMaxima: 'Aprieta 1 segundo al final de la flexión llevando talones hacia glúteos.',
      concentrica: 'Flexiona las rodillas de forma fluida sin despegar la cadera del banco.',
    },
    steps: [
      'Alinea exactamente la articulación de la rodilla con el eje de rotación de la máquina.',
      'Mantén los tobillos en dorsiflexión neutra (puntas recogidas ligeramente) para mayor estabilidad.',
      'Flexiona hasta el máximo rango útil sin levantar la pelvis del tapizado.',
      'Controla la bajada completa en 2–3s aprovechando el estiramiento del isquio.',
    ],
    breathing: 'Exhala durante la flexión de rodillas; inhala en la fase excéntrica de retorno.',
    mistakes: [
      'Despegar la cadera del banco arqueando la zona lumbar para impulsar más peso.',
      'Colocar el rodillo demasiado arriba sobre las pantorrillas reduciendo la palanca.',
      'Soltar el peso en el descenso dejando chocar la pila de placas.',
    ],
    jointSafetyCues: [
      'Mantén la cadera pegada al tapizado para proteger la zona lumbar.',
      'Evita hiperextender bruscamente la rodilla al final de la excéntrica.',
    ],
    technicalCues: ['Cadera fija al banco', 'Eje en rodilla', 'Excéntrica 3s'],
    progressions: ['Curl femoral unilateral', 'Curl nórdico asistido'],
    regressions: ['Curl femoral sentado con carga ligera', 'Puente de glúteo deslizante'],
    sourceAttribution: 'Guía biomecánica Alba Movement · Flexión aislada de rodilla',
  },
  {
    id: 'cat-face-pull',
    canonicalName: 'Face pull en polea o banda elástica',
    aliases: ['face pull', 'facepull', 'rotacion externa en polea', 'tiron a la cara'],
    verified: true,
    patternName: 'Rotación externa y retracción escapular',
    diagramType: 'row_pull',
    muscleGroup: 'Hombros',
    equipment: 'polea',
    equipmentLabel: 'Polea alta con cuerda o banda elástica',
    difficulty: 'principiante',
    defaultLoadType: 'external_load',
    primaryMusclesList: ['Hombros'],
    secondaryMusclesList: ['Espalda'],
    targetMuscles: 'Deltoides posterior, infraespinoso, redondo menor y trapecio medio',
    primaryMuscles: 'Deltoides posterior y manguito rotador externo',
    stabilizerMuscles: 'Trapecio medio/inferior, romboides y core antirotación',
    goalTags: ['salud articular', 'hipertrofia', 'movilidad'],
    setup: 'Polea a la altura de la frente, paso firme atrás en postura escalonada y abdomen compacto.',
    gripPlacement: 'Agarre neutro con pulgares apuntando atrás hacia las orejas al final del recorrido sobre cuerda doble o banda elástica.',
    phases: {
      preparacion: 'Extiende los brazos frente a ti manteniendo hombros bajos y costillas cerradas.',
      excentrica: 'Devuelve la cuerda adelante en 2–3s dejando protraer escápulas sin perder postura.',
      tensionMaxima: 'Pausa 1s junto a la frente formando una "W" con los antebrazos verticales.',
      concentrica: 'Tira separando la cuerda hacia los lados y rotando externamente los hombros.',
    },
    steps: [
      'Coloca la polea ligeramente por encima de la cabeza o a la altura del rostro.',
      'Jala abriendo la cuerda de modo que los pulgares apunten hacia atrás.',
      'Mantén los codos altos (casi a altura de hombro) sin encoger los trapecios.',
      'Controla el retorno sin dejarte arrastrar hacia la columna de placas.',
    ],
    breathing: 'Exhala al llevar la cuerda hacia la frente; inhala al extender brazos adelante.',
    mistakes: [
      'Cargar demasiado peso arqueando la zona lumbar para compensar.',
      'Tirar solo con los bíceps dejando que los codos adelanten a las muñecas.',
      'Encoger los hombros hacia las orejas.',
    ],
    jointSafetyCues: [
      'Prioriza la rotación externa limpia sobre los kilos en la polea.',
      'Mantén costillas cerradas para evitar hiperextensión lumbar.',
    ],
    technicalCues: ['Pulgares atrás', 'Codos altos', 'Pausa 1s'],
    progressions: ['Face pull en medio arrodillado', 'Rotación externa 90/90 en polea'],
    regressions: ['Band pull-aparts horizontales', 'Face pull sentado con apoyo'],
    sourceAttribution: 'Guía biomecánica Alba Movement · Salud escapular y deltoides posterior',
  },
  {
    id: 'cat-scap-pullup',
    canonicalName: 'Dominadas escapulares y cuelgue activo (Active Hang)',
    aliases: ['dominadas escapulares', 'cuelgue activo', 'active hang', 'scapular pulls'],
    verified: true,
    patternName: 'Depresión escapular en suspensión (Brazos rectos)',
    diagramType: 'pullup_bar',
    muscleGroup: 'Espalda',
    equipment: 'barra_fija_paralelas',
    equipmentLabel: 'Barra fija o Anillas',
    difficulty: 'principiante',
    defaultLoadType: 'bodyweight',
    primaryMusclesList: ['Espalda'],
    secondaryMusclesList: ['Core'],
    targetMuscles: 'Trapecio inferior, dorsal ancho y serrato anterior',
    primaryMuscles: 'Trapecio inferior y depresión escapular',
    stabilizerMuscles: 'Antebrazos, manguito rotador y core en hollow',
    goalTags: ['calistenia', 'salud articular', 'principiantes'],
    setup: 'Cuelga con codos 100% rectos en agarre prono al ancho de hombros y piernas juntas ligeramente al frente.',
    gripPlacement: 'Agarre prono completo con pulgares rodeando la barra; codos totalmente bloqueados durante todo el recorrido.',
    phases: {
      preparacion: 'Permite una elevación pasiva controlada de los hombros sin perder agarre.',
      excentrica: 'Vuelve despacio al cuelgue relajado manteniendo el abdomen estable.',
      tensionMaxima: 'Sostén 2s arriba con los hombros completamente alejados de las orejas.',
      concentrica: 'Deprime las escápulas hacia abajo y atrás sin flexionar los codos.',
    },
    steps: [
      'Cuelga con brazos completamente extendidos.',
      'Sin doblar codos ni 1 grado, baja los hombros separando el cuello de ellos.',
      'Mantén 2 segundos la posición de pecho alto y abdomen firme.',
      'Desciende controlado repitiendo sin balanceos.',
    ],
    breathing: 'Exhala durante la depresión escapular; inhala en la relajación inferior.',
    mistakes: [
      'Doblar los codos convirtiendo el ejercicio en media dominada.',
      'Arquear la lumbar sacando las costillas al subir.',
      'Balancear las piernas adelante o atrás en lugar de mantener línea hueca.',
    ],
    jointSafetyCues: [
      'Acondicionamiento ideal de hombro y base segura antes de dominadas estrictas.',
    ],
    technicalCues: ['Codos 100% rectos', 'Hombros lejos de orejas', 'Sostén 2s'],
    progressions: ['Dominadas excéntricas lentas', 'Tuck Front Lever'],
    regressions: ['Cuelgue activo isométrico con pies rozando apoyo'],
    sourceAttribution: 'Guía biomecánica Alba Movement · Control escapular en suspensión',
  },
  {
    id: 'cat-pike-pushup',
    canonicalName: 'Pike Push-Ups (Flexiones en pica para hombro)',
    aliases: ['pike push-ups', 'pike push ups', 'pike pushup', 'flexiones en pica'],
    verified: true,
    patternName: 'Empuje vertical corporal en pica (Hombros)',
    diagramType: 'pike_pushup',
    muscleGroup: 'Hombros',
    equipment: 'peso_corporal',
    equipmentLabel: 'Suelo o Paralelas bajas',
    difficulty: 'intermedio',
    defaultLoadType: 'bodyweight',
    primaryMusclesList: ['Hombros'],
    secondaryMusclesList: ['Brazos', 'Core'],
    targetMuscles: 'Deltoides anterior y medio, tríceps braquial y trapecio superior',
    primaryMuscles: 'Deltoides anterior/medio y tríceps en empuje vertical',
    stabilizerMuscles: 'Serrato anterior, core y extensores de cadera',
    goalTags: ['calistenia', 'fuerza', 'gimnasia'],
    setup: 'Forma una "V" invertida elevando la cadera lo más alto posible sobre las manos con piernas casi rectas.',
    gripPlacement: 'Manos abiertas al ancho de hombros mirando ligeramente afuera, codos apuntando hacia atrás (nunca abiertos en T) formando un trípode delante de las manos.',
    phases: {
      preparacion: 'Eleva talones y traslada hombros ligeramente delante de la línea de las manos.',
      excentrica: 'Baja la coronilla hacia adelante (frente a las manos) en 2–3s manteniendo antebrazos verticales.',
      tensionMaxima: 'Roza el suelo formando un triángulo equilátero entre cabeza y ambas manos.',
      concentrica: 'Empuja en diagonal arriba-atrás hasta apilar hombros, brazos y torso en línea.',
    },
    steps: [
      'Adopta posición de V invertida con caderas altas sobre tus manos.',
      'Al flexionar codos, lleva la cabeza hacia adelante en dirección al suelo (trípode).',
      'Mantén los codos cerrados apuntando hacia las piernas.',
      'Empuja fuerte alejando el suelo hasta bloquear completamente arriba.',
    ],
    breathing: 'Inhala al descender hacia el trípode; exhala al empujar arriba.',
    mistakes: [
      'Bajar la cabeza directamente entre las manos con antebrazos inclinados y codos abiertos.',
      'Dejar caer la cadera convirtiendo el movimiento en flexión horizontal.',
      'No trasladar el peso al frente perdiendo el patrón de empuje vertical.',
    ],
    jointSafetyCues: [
      'Mantén antebrazos perpendiculares al piso en la parte baja para proteger muñecas y manguito.',
    ],
    technicalCues: ['Trípode delante de manos', 'Codos cerrados', 'Empuje vertical'],
    progressions: ['Pike Push-Up pies elevados en cajón', 'Handstand Push-Up en pared'],
    regressions: ['Pike Push-Up con rodillas semiflexionadas', 'Flexiones inclinadas'],
    sourceAttribution: 'Guía biomecánica Alba Movement · Empuje vertical en calistenia',
  },
  {
    id: 'cat-hollow-hold',
    canonicalName: 'Hollow Body Hold (Posición hueca gimnástica)',
    aliases: ['hollow body hold', 'hollow body', 'hollow hold', 'posicion hueca', 'tuck hollow hold', 'hollow hold una pierna', 'hollow hold brazos al costado'],
    verified: true,
    patternName: 'Antiextensión pélvica gimnástica (Supino)',
    diagramType: 'hollow_hold',
    muscleGroup: 'Core',
    equipment: 'peso_corporal',
    equipmentLabel: 'Colchoneta en suelo',
    difficulty: 'principiante',
    defaultLoadType: 'isometric',
    primaryMusclesList: ['Core'],
    secondaryMusclesList: [],
    targetMuscles: 'Recto abdominal, transverso abdominal, oblicuos y flexores de cadera',
    primaryMuscles: 'Faja abdominal en retroversión pélvica sostenida',
    stabilizerMuscles: 'Serrato anterior, cuádriceps y flexores cervicales profundos',
    goalTags: ['calistenia', 'gimnasia', 'estabilidad'],
    setup: 'Acostado boca arriba, presiona toda la zona lumbar contra el suelo metiendo la pelvis (retroversión) y eleva escápulas.',
    gripPlacement: 'Brazos extendidos junto a las orejas o al frente según nivel; piernas juntas con rodillas rectas y puntas de pies estiradas.',
    phases: {
      preparacion: 'Pega por completo la espalda baja al suelo antes de bajar las piernas.',
      excentrica: 'Al finalizar el tiempo, recoge rodillas al pecho antes de apoyar la cabeza.',
      tensionMaxima: 'Sostén el bloque hueco con costillas cerradas y cero hueco bajo la zona lumbar.',
      concentrica: 'Mantén presión abdominal continua y respiración nasal corta.',
    },
    steps: [
      'Tumbado boca arriba, elimina cualquier espacio entre tu zona lumbar y el suelo.',
      'Despega hombros y escápulas mirando hacia la punta de tus pies.',
      'Baja piernas y brazos únicamente hasta el ángulo donde la lumbar siga pegada al piso.',
      'Si la espalda se despega, eleva más las piernas o recoge una rodilla.',
    ],
    breathing: 'Respiración corta y controlada manteniendo las costillas deprimidas.',
    mistakes: [
      'Bajar demasiado las piernas arqueando la espalda baja (despega lumbar del piso).',
      'Tirar del cuello con la barbilla pegada al pecho en exceso sin elevar escápulas.',
      'Doblar las rodillas o abrir las costillas perdiendo la tensión abdominal continua.',
    ],
    jointSafetyCues: [
      'La lumbar NUNCA debe despegarse del suelo: acorta la palanca en cuanto notes arco.',
    ],
    technicalCues: ['Lumbar pegada al suelo', 'Costillas cerradas', 'Puntas estiradas'],
    progressions: ['Hollow Body Rocks (balanceos)', 'Hollow Hold brazos sobre cabeza'],
    regressions: ['Tuck Hollow Hold (rodillas flexionadas)', 'Hollow Hold a una pierna'],
    sourceAttribution: 'Guía biomecánica Alba Movement · Línea corporal gimnástica',
  },
  {
    id: 'cat-hollow-rocks',
    canonicalName: 'Hollow Body Rocks (Balanceos en posición hueca)',
    aliases: ['hollow body rocks', 'hollow rocks', 'balanceos hollow'],
    verified: true,
    patternName: 'Oscilación dinámica en curva hueca (Supino)',
    diagramType: 'hollow_hold',
    muscleGroup: 'Core',
    equipment: 'peso_corporal',
    equipmentLabel: 'Colchoneta en suelo',
    difficulty: 'intermedio',
    defaultLoadType: 'bodyweight',
    primaryMusclesList: ['Core'],
    secondaryMusclesList: [],
    targetMuscles: 'Recto abdominal, transverso abdominal, oblicuos y flexores de cadera',
    primaryMuscles: 'Faja abdominal manteniendo rigidez dinámica en balanceo',
    stabilizerMuscles: 'Serrato anterior, cuádriceps y flexores cervicales profundos',
    goalTags: ['calistenia', 'gimnasia', 'estabilidad'],
    setup: 'Parte de un Hollow Body Hold limpio con lumbar pegada al suelo, brazos extendidos atrás y piernas juntas elevadas.',
    gripPlacement: 'Brazos rectos pegados junto a las orejas (o al frente en regresión) y puntas de los pies extendidas.',
    phases: {
      preparacion: 'Consolida primero la forma de curva hueca sin quiebre en cadera ni lumbar.',
      excentrica: 'Balancea suavemente hacia escápulas manteniendo el ángulo fijo entre torso y piernas.',
      tensionMaxima: 'Conserva la curva rígida como una mecedora en ambos extremos del balanceo.',
      concentrica: 'Retorna suavemente hacia el sacro sin flexionar caderas ni golpear el suelo.',
    },
    steps: [
      'Establece tu Hollow Body Hold sólido antes de iniciar el primer balanceo.',
      'Mécete con amplitud corta y fluida usando la forma curva del cuerpo, sin patear piernas.',
      'Mantén brazos, torso y piernas moviéndose como una sola pieza rígida.',
      'Detén la serie si notas impacto plano o golpe en la zona lumbar.',
    ],
    breathing: 'Respiración rítmica corta sin soltar la presión abdominal.',
    mistakes: [
      'Patear las piernas arriba y abajo rompiendo la curva fija del cuerpo.',
      'Golpear la zona lumbar contra el suelo por perder la retroversión pélvica.',
      'Flexionar las rodillas o soltar la posición de los brazos al fatigarse.',
    ],
    jointSafetyCues: [
      'Trabaja sobre colchoneta y regresa a Hollow Body Hold estático si la lumbar golpea el suelo.',
    ],
    technicalCues: ['Curva fija sin golpes', 'Movimiento en bloque', 'Puntas estiradas'],
    progressions: ['Hollow Body Rocks con brazos largos extendidos', 'Hollow Rocks con pausa'],
    regressions: ['Hollow Body Hold isométrico', 'Tuck Hollow Rocks'],
    sourceAttribution: 'Guía biomecánica Alba Movement · Balanceo dinámico en posición hueca',
  },
  {
    id: 'cat-dragon-flag',
    canonicalName: 'Dragon Flag progresivo',
    aliases: ['dragon flag', 'dragon flag progresivo', 'negativas de antiextension lumbar', 'dragon flag negativos'],
    verified: true,
    patternName: 'Antiextensión corporal en palanca larga sobre banco (Dragon Flag)',
    diagramType: 'hollow_hold',
    muscleGroup: 'Core',
    equipment: 'barra_fija_paralelas',
    equipmentLabel: 'Banco rígido o espaldera',
    difficulty: 'avanzado',
    defaultLoadType: 'bodyweight',
    primaryMusclesList: ['Core'],
    secondaryMusclesList: ['Espalda', 'Hombros'],
    targetMuscles: 'Recto abdominal, transverso, dorsal ancho, serrato y glúteos',
    primaryMuscles: 'Cadena anterior completa en palanca larga desde apoyo escapular',
    stabilizerMuscles: 'Dorsal ancho, tríceps largo, glúteos y flexores de cadera',
    goalTags: ['calistenia', 'fuerza', 'gimnasia'],
    setup: 'Tumbado boca arriba en banco, sujeta con firmeza los bordes detrás de la cabeza y apoya únicamente la parte alta de la espalda y hombros (nunca el cuello).',
    gripPlacement: 'Agarre firme con ambas manos en el banco o poste detrás de la cabeza, activando dorsales para anclar las escápulas.',
    phases: {
      preparacion: 'Eleva la cadera arriba formando una línea recta desde hombros hasta tobillos sin apoyarte en cervicales.',
      excentrica: 'Desciende todo el cuerpo en bloque rígido durante 3–5s sin doblar la cadera ni arquear la lumbar.',
      tensionMaxima: 'Sostén 1s cerca de la horizontal manteniendo glúteos apretados y abdomen bloqueado.',
      concentrica: 'Sube nuevamente en bloque (o recoge rodillas en negativas) manteniendo el peso sobre los omóplatos.',
    },
    steps: [
      'Ancla manos detrás de la cabeza y carga el peso estrictamente sobre la parte alta escapular, nunca sobre el cuello.',
      'Aprieta glúteos y abdomen para alinear hombros, cadera y pies en una sola línea rígida.',
      'Baja lentamente controlando la palanca sin que la cadera se doble hacia el banco.',
      'Si la zona lumbar se arquea, trabaja en Tuck, One-Leg o Straddle Dragon Flag.',
    ],
    breathing: 'Inhala arriba bloqueando la faja abdominal; exhala al controlar el tramo más bajo o al subir.',
    mistakes: [
      'Cargar el peso sobre la columna cervical en lugar de los omóplatos y hombros.',
      'Doblar la cadera (pica) convirtiendo el ejercicio en elevación de piernas.',
      'Arquear la zona lumbar al bajar demasiado rápido perdiendo alineación corporal.',
    ],
    jointSafetyCues: [
      'El cuello debe permanecer libre de compresión; todo el pivote ocurre sobre la parte alta de la espalda.',
      'Consolida Hollow Body Hold (45s) antes de abordar Dragon Flag completo.',
    ],
    technicalCues: ['Apoyo en omóplatos', 'Cuerpo en tabla rígida', 'Sin doblar cadera'],
    progressions: ['Straddle Dragon Flag', 'Full Dragon Flag concéntrico'],
    regressions: ['Tuck Dragon Flag negativo', 'One-Leg Dragon Flag negativo'],
    sourceAttribution: 'Guía biomecánica Alba Movement · Antiextensión avanzada en banco',
  },
  {
    id: 'cat-muscle-up',
    canonicalName: 'Muscle Up estricto / lastrado ligero',
    aliases: ['muscle up', 'muscle-up', 'muscleup'],
    verified: true,
    patternName: 'Transición tirón explosivo-empuje sobre barra o anillas',
    diagramType: 'muscle_up',
    muscleGroup: 'Espalda',
    equipment: 'barra_fija_paralelas',
    equipmentLabel: 'Barra fija o Anillas',
    difficulty: 'avanzado',
    defaultLoadType: 'bodyweight',
    primaryMusclesList: ['Espalda'],
    secondaryMusclesList: ['Pecho', 'Hombros', 'Brazos'],
    targetMuscles: 'Dorsal ancho, bíceps/braquial, pectoral, tríceps y antebrazos',
    primaryMuscles: 'Dorsal ancho en tirón explosivo y tríceps/pectoral en transición y fondo',
    stabilizerMuscles: 'Core en hollow, flexores de muñeca (false grip) y manguito rotador',
    goalTags: ['calistenia', 'fuerza', 'potencia'],
    setup: 'Barra fija estable (o anillas), agarre prono cerrado-medio o agarre falso (false grip), cuerpo compacto desde el cuelgue.',
    gripPlacement: 'Agarre prono firme rodeando la barra (o false grip apoyando talón de palma arriba) al ancho exacto de hombros para acelerar el giro de muñecas.',
    phases: {
      preparacion: 'Activa escápulas desde el cuelgue sin balanceo descontrolado de rodillas.',
      excentrica: 'Desciende controlando la transición inversa (fondo -> pecho -> cuelgue) sin caer en picado.',
      tensionMaxima: 'Justo sobre la barra al girar muñecas y codos sobre las manos.',
      concentrica: 'Tirón explosivo en trayectoria en "C" hacia esternón/cadera seguido de giro rápido de muñecas y fondo completo.',
    },
    steps: [
      'Asegura calentamiento previo específico de codos, muñecas y rotadores.',
      'Tira explosivamente rodeando la barra hacia la parte baja del pecho.',
      'Lleva pecho y hombros rápidamente sobre la barra rotando los nudillos al frente.',
      'Completa el fondo vertical hasta extender los codos arriba.',
    ],
    breathing: 'Inhala al preparar el tirón; exhala en la transición y bloqueo superior.',
    mistakes: [
      'Subir primero un codo antes que el otro ("chicken wing") sobrecargando hombro y codo.',
      'Abusar de flexión de rodillas o impulso lumbar sin fuerza base de dominada alta.',
      'Dejarse caer de golpe en la bajada sin controlar la transición sobre la barra.',
    ],
    jointSafetyCues: [
      'Prohibido forzar "chicken wing": construye primero dominadas explosivas al pecho.',
      'Evita si tienes epitróclea o tendinitis activa de codo.',
    ],
    technicalCues: ['Tirón en C', 'Simetría bilateral', 'Giro rápido de muñecas'],
    progressions: ['Muscle Up estricto sin impulso', 'Muscle Up con lastre ligero'],
    regressions: ['Dominada explosiva al esternón', 'Transiciones negativas en barra baja'],
    sourceAttribution: 'Guía biomecánica Alba Movement · Transición tirón-empuje',
  },
  ...(['skill_full_planche', 'skill_front_lever'] as const).flatMap((skillId): ExerciseCatalogEntry[] => {
    const spec = STATIC_SKILL_PROGRESSIONS[skillId];
    const isPlanche = skillId === 'skill_full_planche';
    const stageEntries: ExerciseCatalogEntry[] = spec.stages.map((stage) => {
      const nextStage = spec.stages.find((s) => s.exerciseId === stage.progressionOf);
      const prevStage = spec.stages.find((s) => s.exerciseId === stage.regressionOf);
      const altNames = (stage.alternativeStageIds || [])
        .map((id) => getStaticSkillStageById(id)?.name)
        .filter((n): n is string => Boolean(n));
      return {
        id: stage.catalogId,
        canonicalName: stage.name,
        aliases: [...stage.aliases],
        verified: true,
        patternName: stage.movementPattern,
        diagramType: isPlanche ? 'planche' : 'front_lever',
        muscleGroup: spec.muscleGroup,
        equipment: 'barra_fija_paralelas',
        equipmentLabel: stage.equipmentLabel,
        difficulty:
          stage.difficulty === 'beginner'
            ? 'principiante'
            : stage.difficulty === 'intermediate'
              ? 'intermedio'
              : 'avanzado',
        defaultLoadType: 'isometric',
        primaryMusclesList: [spec.muscleGroup],
        secondaryMusclesList: [...spec.secondaryMuscles],
        targetMuscles: isPlanche
          ? 'Deltoides anterior, pectoral clavicular, serrato anterior y bíceps braquial (isométrico)'
          : 'Dorsal ancho, redondo mayor, cabeza larga del tríceps y core en antiextensión',
        primaryMuscles: isPlanche
          ? 'Deltoides anterior y cintura escapular en protracción máxima'
          : 'Dorsal ancho y cintura escapular en depresión/retracción neutra',
        stabilizerMuscles: isPlanche
          ? 'Tendón distal del bíceps, serrato, core en retroversión y glúteos'
          : 'Romboides, tríceps largo, recto abdominal y glúteos',
        goalTags: ['calistenia', 'gimnasia', 'fuerza'],
        setup: stage.technicalCues.join('. '),
        gripPlacement: isPlanche
          ? 'En suelo gira dedos 30–45° hacia afuera; en paralelas agarre neutro firme empujando verticalmente.'
          : 'Agarre prono completo al ancho de hombros (o neutro en anillas) con brazos 100% rectos.',
        phases: {
          preparacion: stage.prerequisites.join(' '),
          excentrica: `Regresión segura: ${stage.regression}`,
          tensionMaxima: stage.movementIntent,
          concentrica: stage.advancementCriteria[0] || stage.holdSecondsTarget,
        },
        steps: [...stage.technicalCues, ...stage.advancementCriteria],
        breathing: 'Respiración corta controlada manteniendo presión intraabdominal estable.',
        mistakes: [...stage.commonMistakes],
        jointSafetyCues: [stage.jointPainWarning],
        technicalCues: [...stage.technicalCues],
        progressions: [
          ...(nextStage ? [nextStage.name] : []),
          ...(altNames.length > 0 ? [`Caminos alternativos: ${altNames.join(' / ')}`] : []),
        ],
        regressions: [prevStage ? prevStage.name : stage.regression],
        sourceAttribution: `Fuente única Alba Fitness · ${spec.shortName} (${stage.id})`,
      };
    });
    const firstStage = spec.stages[0];
    const legacyEntry: ExerciseCatalogEntry = {
      id: spec.legacyCatalogId,
      canonicalName: isPlanche
        ? 'Planche progresiva (Lean / Tuck / Adv. Tuck / One-Leg / Straddle / Half-Lay / Full)'
        : 'Front Lever progresivo (Tuck / Adv. Tuck / One-Leg / Half-Lay / Straddle / Full)',
      aliases: isPlanche
        ? ['planche', 'pseudo planche push-ups', 'pseudo planche push ups', 'pseudo planche']
        : ['front lever', 'front lever progression', 'front lever raises'],
      verified: true,
      patternName: isPlanche
        ? 'Empuje horizontal en protracción con brazos rectos (Planche)'
        : 'Tracción horizontal invertida con brazos rectos (Front Lever)',
      diagramType: isPlanche ? 'planche' : 'front_lever',
      muscleGroup: spec.muscleGroup,
      equipment: 'barra_fija_paralelas',
      equipmentLabel: firstStage.equipmentLabel,
      difficulty: 'avanzado',
      defaultLoadType: 'isometric',
      primaryMusclesList: [spec.muscleGroup],
      secondaryMusclesList: [...spec.secondaryMuscles],
      targetMuscles: isPlanche
        ? 'Deltoides anterior, pectoral clavicular, serrato anterior y bíceps braquial (isométrico)'
        : 'Dorsal ancho, redondo mayor, cabeza larga del tríceps y core en antiextensión',
      primaryMuscles: isPlanche
        ? 'Deltoides anterior y cintura escapular en protracción máxima'
        : 'Dorsal ancho y cintura escapular en depresión/retracción neutra',
      stabilizerMuscles: isPlanche
        ? 'Tendón distal del bíceps, serrato, core en retroversión y glúteos'
        : 'Romboides, tríceps largo, recto abdominal y glúteos',
      goalTags: ['calistenia', 'gimnasia', 'fuerza'],
      setup: firstStage.technicalCues.join('. '),
      gripPlacement: isPlanche
        ? 'En suelo gira dedos 30–45° afuera; en paralelas agarre neutro firme.'
        : 'Agarre prono al ancho de hombros con brazos completamente rectos.',
      phases: {
        preparacion: firstStage.prerequisites.join(' '),
        excentrica: firstStage.regression,
        tensionMaxima: firstStage.movementIntent,
        concentrica: firstStage.advancementCriteria[0] || firstStage.holdSecondsTarget,
      },
      steps: [...firstStage.technicalCues],
      breathing: 'Respiración corta controlada manteniendo presión intraabdominal estable.',
      mistakes: [...firstStage.commonMistakes],
      jointSafetyCues: [firstStage.jointPainWarning],
      technicalCues: [...firstStage.technicalCues],
      progressions: spec.stages.slice(1).map((s) => s.name),
      regressions: [firstStage.regression],
      sourceAttribution: `Fuente única Alba Fitness · Familia ${spec.shortName} (compatibilidad legacy)`,
    };
    return [...stageEntries, legacyEntry];
  }),
  {
    id: 'cat-handstand',
    canonicalName: 'Pino pecho a la pared / Handstand',
    aliases: ['pino pecho a la pared', 'pino libre', 'pino asistido', 'handstand push-ups', 'flexiones en pino contra la pared', 'flexiones en pino contra la pared (hspu)', 'hspu', 'handstand', 'pino'],
    verified: true,
    patternName: 'Alineación vertical invertida (Handstand)',
    diagramType: 'handstand',
    muscleGroup: 'Hombros',
    equipment: 'peso_corporal',
    equipmentLabel: 'Suelo o Paralelas + Pared',
    difficulty: 'intermedio',
    defaultLoadType: 'isometric',
    primaryMusclesList: ['Hombros'],
    secondaryMusclesList: ['Core', 'Brazos'],
    targetMuscles: 'Deltoides, trapecio superior, serrato anterior, tríceps y estabilizadores de muñeca',
    primaryMuscles: 'Deltoides y trapecio superior en elevación escapular completa',
    stabilizerMuscles: 'Flexores de dedos/muñeca, recto abdominal, oblicuos y glúteos',
    goalTags: ['calistenia', 'gimnasia', 'equilibrio'],
    setup: 'Sube caminando de pecho hacia la pared (o patea controlado), manos al ancho exacto de hombros y dedos bien abiertos.',
    gripPlacement: 'Palmas firmes con nudillos base presionando el suelo, dedos flexionados ligeramente ("garra de equilibrio") para frenar caídas al frente o atrás.',
    phases: {
      preparacion: 'Fija muñecas y abre por completo los hombros cerrando costillas hacia la pelvis.',
      excentrica: 'Al terminar la serie, desciende caminando o bajando una pierna controlada (nunca desplomarte).',
      tensionMaxima: 'Apila muñeca, codo, hombro, cadera y tobillo en una sola línea vertical empujando el techo.',
      concentrica: 'Empuja fuerte el suelo alejando hombros de las costillas (elevación escapular).',
    },
    steps: [
      'Alinea manos al ancho exacto de tus hombros con dedos índice al frente.',
      'Empuja el suelo hacia arriba alargando el cuerpo al máximo.',
      'Aprieta abdomen y glúteos cerrando costillas para evitar el "pino banana".',
      'Reequilibra únicamente presionando con las yemas de los dedos o el talón de la palma.',
    ],
    breathing: 'Respiración nasal fluida sin bloquear el diafragma.',
    mistakes: [
      'Arquear la zona lumbar por falta de movilidad en hombros o abdomen relajado.',
      'Doblar los codos para intentar salvar el equilibrio.',
      'Mirar demasiado hacia la pared comprimiendo cervicales.',
    ],
    jointSafetyCues: [
      'Prepara muñecas y flexión de hombro antes de acumular tiempo invertido.',
    ],
    technicalCues: ['Empuja el suelo alto', 'Costillas cerradas', 'Equilibrio con dedos'],
    progressions: ['Heel/Toe Pulls libres', 'Press to Handstand / HSPU'],
    regressions: ['Pino en L con pies en cajón', 'Pino pecho a la pared a mayor distancia'],
    sourceAttribution: 'Guía biomecánica Alba Movement · Equilibrio vertical invertido',
  },
  {
    id: 'cat-lsit',
    canonicalName: 'L-Sit en paralelas o suelo',
    aliases: ['l-sit', 'l sit', 'l-sit completo', 'full l-sit', 'tuck l-sit', 'l-sit en paralelas', 'l-sit en suelo', 'l-sit a una pierna'],
    verified: true,
    patternName: 'Depresión escapular y compresión de cadera (L-Sit)',
    diagramType: 'l_sit',
    muscleGroup: 'Core',
    equipment: 'barra_fija_paralelas',
    equipmentLabel: 'Paralelas bajas, Anillas o Suelo',
    difficulty: 'intermedio',
    defaultLoadType: 'isometric',
    primaryMusclesList: ['Core'],
    secondaryMusclesList: ['Hombros', 'Brazos'],
    targetMuscles: 'Recto abdominal, iliopsoas, recto femoral y cintura escapular en depresión',
    primaryMuscles: 'Flexores de cadera, abdomen en compresión y tríceps/dorsal en depresión',
    stabilizerMuscles: 'Trapecio inferior, pectoral menor, cuádriceps y flexores de muñeca',
    goalTags: ['calistenia', 'gimnasia', 'estabilidad'],
    setup: 'Coloca manos a los lados de las caderas (en paralelas o suelo), bloquea codos al 100% y empuja hombros abajo.',
    gripPlacement: 'Agarre neutro firme en paralelas o palmas en el suelo rotadas ligeramente afuera con dedos abiertos.',
    phases: {
      preparacion: 'Deprime al máximo los hombros lejos de las orejas despegando los glúteos.',
      excentrica: 'Desciende suave apoyando pies primero antes de soltar la depresión escapular.',
      tensionMaxima: 'Sostén las piernas paralelas al suelo (90° respecto al torso) con rodillas totalmente rectas y talones en el aire.',
      concentrica: 'Empuja fuerte hacia abajo mientras comprimes muslos hacia el pecho.',
    },
    steps: [
      'Bloquea codos y baja los hombros todo lo posible lejos de las orejas.',
      'Mantén el pecho ligeramente alto evitando hundirte entre los hombros.',
      'Eleva piernas rectas y puntas extendidas hasta formar una L limpia de 90° sin tocar el suelo.',
      'Si pierdes extensión de rodillas o depresión, pasa a Tuck L-Sit o L-Sit a una pierna.',
    ],
    breathing: 'Respiración corta alta evitando relajar la compresión abdominal.',
    mistakes: [
      'Hundir el cuello entre los hombros perdiendo depresión escapular.',
      'Doblar las rodillas o echar demasiado el torso atrás por falta de flexibilidad isquiosural.',
      'Flexionar los codos en la sujeción acortando el brazo de palanca.',
    ],
    jointSafetyCues: [
      'Usa paralelas bajas al principio si sientes calambres intensos en flexores de cadera o tensión de muñeca.',
    ],
    technicalCues: ['Hombros abajo', 'Codos bloqueados', 'Rodillas y puntas rectas'],
    progressions: ['L-Sit en suelo / anillas', 'V-Sit progresivo'],
    regressions: ['Tuck L-Sit', 'L-Sit alternando extensión de una pierna'],
    sourceAttribution: 'Guía biomecánica Alba Movement · Compresión y depresión escapular',
  },
  {
    id: 'cat-vsit',
    canonicalName: 'V-Sit progresivo',
    aliases: ['v-sit', 'v sit', 'v-sit progresivo'],
    verified: true,
    patternName: 'Compresión extrema y extensión posterior de hombro (V-Sit)',
    diagramType: 'l_sit',
    muscleGroup: 'Core',
    equipment: 'barra_fija_paralelas',
    equipmentLabel: 'Paralelas bajas o Suelo',
    difficulty: 'avanzado',
    defaultLoadType: 'isometric',
    primaryMusclesList: ['Core'],
    secondaryMusclesList: ['Hombros', 'Brazos'],
    targetMuscles: 'Recto abdominal, flexores de cadera, cabeza larga del tríceps y deltoides posterior',
    primaryMuscles: 'Compresión activa > 90° y empuje de cadera al frente en soporte',
    stabilizerMuscles: 'Cuádriceps (extensión total de rodilla), trapecio inferior y muñecas',
    goalTags: ['calistenia', 'gimnasia', 'fuerza'],
    setup: 'Desde un L-Sit sólido con codos bloqueados, empuja caderas hacia adelante mientras inclinas ligeramente el torso atrás y elevas piernas por encima de la horizontal.',
    gripPlacement: 'Agarre neutro en paralelas o palmas en el suelo rotadas ligeramente hacia atrás según movilidad de muñeca.',
    phases: {
      preparacion: 'Deprime hombros y proyecta las caderas ligeramente por delante de las manos.',
      excentrica: 'Desciende con control volviendo a L-Sit antes de apoyar los pies.',
      tensionMaxima: 'Sostén las piernas rectas formando una "V" clara por encima de 45° con puntas estiradas.',
      concentrica: 'Empuja fuerte hacia abajo con tríceps y dorsal mientras acercas muslos al pecho.',
    },
    steps: [
      'Consolida primero un L-Sit completo limpio de 20s antes de intentar V-Sit.',
      'Empuja las caderas hacia adelante para equilibrar el centro de masa al elevar piernas.',
      'Mantén rodillas 100% bloqueadas y hombros deprimidos en extensión activa.',
      'Si las rodillas se flexionan, reduce el ángulo y trabaja compresión sentada en pica.',
    ],
    breathing: 'Respiración corta controlada manteniendo compresión abdominal máxima.',
    mistakes: [
      'Flexionar rodillas para simular mayor altura de piernas.',
      'Doblar los codos o dejar que los hombros suban hacia las orejas.',
      'Intentar elevar piernas sin proyectar antes la cadera hacia adelante.',
    ],
    jointSafetyCues: [
      'Prepara movilidad de extensión de hombro y flexibilidad isquiosural antes de forzar ángulos cerrados.',
    ],
    technicalCues: ['Cadera adelante', 'Ángulo V > 45°', 'Codos y rodillas rectos'],
    progressions: ['V-Sit 60°–75° en suelo', 'Preparación de extensión posterior (Manna prep)'],
    regressions: ['L-Sit completo en paralelas', 'Elevaciones dinámicas desde L-Sit'],
    sourceAttribution: 'Guía biomecánica Alba Movement · Compresión gimnástica avanzada',
  },
  {
    id: 'cat-seated-compression',
    canonicalName: 'Compresión activa de pica sentada',
    aliases: ['compresion activa de pica', 'compresión activa de pica', 'compresion pica', 'compresion activa sentada', 'seated pike compression'],
    verified: true,
    patternName: 'Compresión activa de cadera sentado (Preparación L-Sit/V-Sit)',
    diagramType: 'splits_pancake',
    muscleGroup: 'Core',
    equipment: 'peso_corporal',
    equipmentLabel: 'Suelo / Colchoneta',
    difficulty: 'principiante',
    defaultLoadType: 'bodyweight',
    primaryMusclesList: ['Core'],
    secondaryMusclesList: ['Piernas'],
    targetMuscles: 'Iliopsoas, recto femoral, cuádriceps y abdomen en compresión',
    primaryMuscles: 'Flexores de cadera y cuádriceps en rango terminal de compresión',
    stabilizerMuscles: 'Erectores espinales y cintura escapular en apoyo frontal',
    goalTags: ['calistenia', 'gimnasia', 'movilidad'],
    setup: 'Siéntate en el suelo con glúteos apoyados, piernas juntas totalmente extendidas y manos apoyadas en el suelo por delante de las caderas (cerca de rodillas según nivel).',
    gripPlacement: 'Yemas o palmas apoyadas en el suelo a los lados de los muslos/rodillas para impedir que el torso se incline atrás.',
    phases: {
      preparacion: 'Alarga la columna y aprieta cuádriceps bloqueando ambas rodillas al 100%.',
      excentrica: 'Desciende los talones con control sin desplomarte hacia atrás.',
      tensionMaxima: 'Sostén 1–2s las piernas rectas elevadas del suelo manteniendo los glúteos apoyados.',
      concentrica: 'Eleva ambas piernas estiradas comprimiendo muslos hacia el torso sin flexionar rodillas.',
    },
    steps: [
      'Mantén los glúteos apoyados en el suelo (no es un L-Sit en soporte de manos).',
      'Apoya las manos tan adelante como permita tu nivel para bloquear la compensación atrás.',
      'Eleva las piernas rectas y puntas estiradas buscando despegar talones con máxima compresión.',
      'Realiza repeticiones controladas con pausa arriba o isometrías de 10s.',
    ],
    breathing: 'Exhala al elevar las piernas comprimiendo el abdomen; inhala al bajar.',
    mistakes: [
      'Confundir el ejercicio con un L-Sit despegando la cadera del suelo.',
      'Echar el torso hacia atrás alejando las manos para facilitar el levantamiento.',
      'Doblar las rodillas perdiendo el trabajo real de compresión activa.',
    ],
    jointSafetyCues: [
      'Es normal notar fatiga o calambre intenso en cuádriceps/flexores: realiza series cortas y estira entre series.',
    ],
    technicalCues: ['Glúteos en el suelo', 'Manos adelantadas', 'Rodillas bloqueadas'],
    progressions: ['Compresión con manos más cerca de tobillos', 'L-Sit en paralelas'],
    regressions: ['Compresión alternando una pierna', 'Compresión con manos junto a caderas'],
    sourceAttribution: 'Guía biomecánica Alba Movement · Compresión activa sentada',
  },
  {
    id: 'cat-back-lever',
    canonicalName: 'Skin the Cat / German Hang y Back Lever',
    aliases: ['skin the cat', 'german hang', 'back lever'],
    verified: true,
    patternName: 'Extensión posterior invertida bajo suspensión (Back Lever)',
    diagramType: 'back_lever',
    muscleGroup: 'Espalda',
    equipment: 'barra_fija_paralelas',
    equipmentLabel: 'Anillas o Barra fija',
    difficulty: 'intermedio',
    defaultLoadType: 'isometric',
    primaryMusclesList: ['Espalda'],
    secondaryMusclesList: ['Hombros', 'Brazos'],
    targetMuscles: 'Deltoides anterior, pectoral, dorsal ancho, bíceps distal y extensores de tronco',
    primaryMuscles: 'Cintura escapular y cápsula anterior en extensión posterior controlada',
    stabilizerMuscles: 'Tendón distal del bíceps, core en retroversión y glúteos',
    goalTags: ['calistenia', 'gimnasia', 'movilidad'],
    setup: 'Inicia desde barra fija o anillas con agarre prono; pasa piernas recogidas entre los brazos hacia atrás con total lentitud.',
    gripPlacement: 'Agarre prono al ancho de hombros (el agarre supino exige adaptación tendinosa avanzada del bíceps).',
    phases: {
      preparacion: 'Activa escápulas y eleva rodillas al pecho antes de rotar detrás de la barra.',
      excentrica: 'Baja milimétricamente hacia German Hang o posición horizontal de Back Lever sin rebotar.',
      tensionMaxima: 'Sostén la horizontalidad (o extensión segura en German Hang) con glúteos y abdomen firmes.',
      concentrica: 'Invierte la rotación o sube suavemente al tuck de salida sin tirones bruscos.',
    },
    steps: [
      'Comienza siempre con agarre prono y progresiones recogidas (Tuck).',
      'Controla cada grado de descenso al German Hang sin dejarte caer por gravedad.',
      'En Back Lever, alinea hombros-cadera-piernas manteniendo ligera retroversión pélvica.',
      'Sal de la posición lentamente o baja pies al suelo si trabajas en anillas bajas.',
    ],
    breathing: 'Respiración controlada y pausada durante toda la isometría.',
    mistakes: [
      'Dejarse caer de golpe al fondo del German Hang forzando hombro y bíceps.',
      'Hiperextender la zona lumbar dejando caer las piernas.',
      'Usar agarre supino prematuro sin semanas de adaptación tendinosa en agarre prono.',
    ],
    jointSafetyCues: [
      'No uses agarre supino hasta dominar semanas de German Hang y Tuck Back Lever en agarre prono.',
      'Detén de inmediato ante pinchazo en codo medial o bíceps distal.',
    ],
    technicalCues: ['Entrada/salida lenta', 'Agarre prono inicial', 'Pelvis estable'],
    progressions: ['Adv Tuck / Straddle Back Lever', 'Full Back Lever'],
    regressions: ['German Hang con pies asistidos en suelo/cajón', 'Tuck Skin the Cat corto'],
    sourceAttribution: 'Guía biomecánica Alba Movement · Extensión invertida en aparato',
  },
  {
    id: 'cat-ring-support',
    canonicalName: 'Soporte en Anillas (Support Hold -> RTO)',
    aliases: ['soporte en anillas', 'support hold', 'rto support', 'soporte en anillas o paralelas'],
    verified: true,
    patternName: 'Estabilización estática en anillas (Brazos rectos)',
    diagramType: 'ring_support',
    muscleGroup: 'Pecho',
    equipment: 'barra_fija_paralelas',
    equipmentLabel: 'Anillas de gimnasia (o paralelas)',
    difficulty: 'principiante',
    defaultLoadType: 'isometric',
    primaryMusclesList: ['Pecho', 'Hombros'],
    secondaryMusclesList: ['Brazos', 'Core'],
    targetMuscles: 'Pectoral mayor, deltoides anterior, trapecio inferior, tríceps y antebrazos',
    primaryMuscles: 'Cintura escapular y estabilizadores profundos en aparato inestable',
    stabilizerMuscles: 'Manguito rotador, tendón del bíceps y core en hollow',
    goalTags: ['gimnasia', 'calistenia', 'estabilidad'],
    setup: 'Ajusta las anillas a altura de cadera/pecho, impúlsate arriba con brazos rectos y pega las correas cerca de los antebrazos al inicio.',
    gripPlacement: 'Agarre neutro firme rodeando la anilla; muñecas rectas y estables sobre las anillas antes de rotar pulgares afuera (RTO).',
    phases: {
      preparacion: 'Bloquea codos y deprime los hombros lejos de las orejas desde el primer instante.',
      excentrica: 'Desciende controlado flexionando piernas suavemente hasta apoyar pies.',
      tensionMaxima: 'Sostén la estabilidad sin temblor excesivo con anillas quietas junto a la cadera.',
      concentrica: 'Empuja hacia abajo manteniendo el cuerpo ligeramente en hollow.',
    },
    steps: [
      'Sube a soporte con codos 100% extendidos.',
      'Empuja los hombros hacia abajo alejando el cuello de las anillas.',
      'Mantén las anillas pegadas al costado del cuerpo sin que se separen.',
      'Solo cuando domines 30s sin temblor, rota gradualmente pulgares hacia afuera (RTO).',
    ],
    breathing: 'Respiración tranquila manteniendo abdomen y glúteos firmes.',
    mistakes: [
      'Encoger los hombros hacia las orejas.',
      'Forzar rotación externa (RTO) antes de dominar el soporte neutro sólido.',
      'Desbloquear los codos o separar las anillas hacia los lados por falta de control.',
    ],
    jointSafetyCues: [
      'Domina 30s limpios de soporte neutro antes de intentar fondos o RTO completo en anillas.',
    ],
    technicalCues: ['Codos bloqueados', 'Hombros deprimidos', 'Anillas estables'],
    progressions: ['RTO Support Hold 45°–90°', 'Fondos en anillas'],
    regressions: ['Soporte en anillas con puntas de pies asistidas', 'Soporte en paralelas fijas'],
    sourceAttribution: 'Guía biomecánica Alba Movement · Estabilización en anillas',
  },
  {
    id: 'cat-wrist-prep',
    canonicalName: 'Protocolo progresivo de muñecas',
    aliases: ['protocolo progresivo de munecas', 'protocolo progresivo de muñecas', 'preparacion de munecas', 'finger pulses'],
    verified: true,
    patternName: 'Acondicionamiento articular y tendinoso de muñeca',
    diagramType: 'wrist_prep',
    muscleGroup: 'Brazos',
    equipment: 'peso_corporal',
    equipmentLabel: 'Suelo / Colchoneta',
    difficulty: 'principiante',
    defaultLoadType: 'bodyweight',
    primaryMusclesList: ['Brazos'],
    secondaryMusclesList: [],
    targetMuscles: 'Flexores y extensores de antebrazo, cápsula radiocarpiana y flexores de dedos',
    primaryMuscles: 'Antebrazo anterior/posterior y estabilidad distal de muñeca',
    stabilizerMuscles: 'Musculatura intrínseca de la mano y codo',
    goalTags: ['salud articular', 'calistenia', 'gimnasia', 'movilidad'],
    setup: 'En cuadrupedia con rodillas apoyadas para dosificar con precisión la carga sobre las manos.',
    gripPlacement: 'Palmas completas en el suelo con dedos abiertos; alterna dedos adelante, laterales y dorsos suaves según progresión.',
    phases: {
      preparacion: 'Coloca muñecas exactamente debajo de los hombros con codos bloqueados.',
      excentrica: 'Retorna atrás quitando carga lenta y progresivamente.',
      tensionMaxima: 'Sostén 2s la inclinación suave sin superar molestia 2/10.',
      concentrica: 'En finger pulses, empuja con la yema de los dedos elevando el talón de la palma.',
    },
    steps: [
      'Realiza balanceos suaves adelante-atrás en cuadrupedia con codos rectos.',
      'Añade elevaciones de palma empujando solo con dedos y yemas.',
      'Trabaja apoyo de dorso con carga muy ligera (rodillas cerca de manos).',
    ],
    breathing: 'Respiración nasal relajada durante todo el protocolo.',
    mistakes: [
      'Cargar todo el peso corporal de golpe generando dolor agudo.',
      'Doblar los codos reduciendo el estímulo real controlado en la muñeca.',
      'Despegar la base de los nudillos del suelo perdiendo alineación.',
    ],
    jointSafetyCues: [
      'Nunca superes una sensación de tirantez leve (<= 2/10); la consistencia diaria supera a la intensidad.',
    ],
    technicalCues: ['Codos rectos', 'Carga gradual', 'Cero dolor agudo'],
    progressions: ['First Knuckle Push-ups en rodillas', 'Inclinación más adelantada'],
    regressions: ['Cuadrupedia con rodillas cerca de las manos'],
    sourceAttribution: 'Guía biomecánica Alba Movement · Preparación articular distal',
  },
  {
    id: 'cat-shoulder-flexion',
    canonicalName: 'Flexión completa de hombro con pica (Butcher’s Block / Wall Slides)',
    aliases: ['flexion completa de hombro', 'flexión completa de hombro', 'butcher', 'wall slides'],
    verified: true,
    patternName: 'Movilidad activa overhead torácica y glenohumeral',
    diagramType: 'shoulder_flexion',
    muscleGroup: 'Hombros',
    equipment: 'peso_corporal',
    equipmentLabel: 'Pica, banco o pared',
    difficulty: 'principiante',
    defaultLoadType: 'isometric',
    primaryMusclesList: ['Hombros'],
    secondaryMusclesList: ['Espalda'],
    targetMuscles: 'Dorsal ancho (elongación), pectoral menor, trapecio inferior y serrato anterior',
    primaryMuscles: 'Movilidad torácica y flexión glenohumeral a 180°',
    stabilizerMuscles: 'Manguito rotador, serrato anterior y core en antiextensión',
    goalTags: ['movilidad', 'gimnasia', 'salud articular'],
    setup: 'De rodillas frente a banco (Butcher’s Block) o espalda/lumbar pegadas a la pared (Wall Slides).',
    gripPlacement: 'Sujeta la pica con agarre supino al ancho de hombros apoyando los codos en el banco, o desliza dorsos de manos por la pared.',
    phases: {
      preparacion: 'Cierra las costillas hacia la pelvis evitando compensar con arqueo lumbar.',
      excentrica: 'Desciende pecho suavemente hacia el suelo (Butcher’s Block) exhalando lento.',
      tensionMaxima: 'Sostén el rango final 20–30s manteniendo columna neutra.',
      concentrica: 'Activa dorsales presionando suavemente los codos al banco 5s antes de relajar.',
    },
    steps: [
      'Fija abdomen suave para que la extensión venga del hombro y torso superior, no de la lumbar.',
      'Mantén hombros alineados sin pinzar el trapecio.',
      'Alterna relajación respiratoria con activaciones isométricas cortas.',
    ],
    breathing: 'Exhalación lenta de 4–5s en el tramo de estiramiento.',
    mistakes: [
      'Arquear la espalda baja simulando una movilidad de hombro inexistente.',
      'Forzar dolor punzante en la cara superior del hombro.',
      'Separar los codos por falta de rotación externa al flexionar por encima de la cabeza.',
    ],
    jointSafetyCues: [
      'Si notas pinzamiento superior, abre ligeramente el agarre o rota externamente más los brazos.',
    ],
    technicalCues: ['Costillas cerradas', 'Extensión torácica', 'Respiración lenta'],
    progressions: ['Dislocaciones activas con pica', 'Pino abierto en pared'],
    regressions: ['Wall Slides en suelo acostado'],
    sourceAttribution: 'Guía biomecánica Alba Movement · Movilidad overhead gimnástica',
  },
  {
    id: 'cat-splits-pancake',
    canonicalName: 'Trabajo activo/pasivo de Splits y Pancake',
    aliases: ['splits y pancake', 'splits', 'pancake', 'apertura de cadera'],
    verified: true,
    patternName: 'Amplitud activa/pasiva de cadera (Sagital y Frontal)',
    diagramType: 'splits_pancake',
    muscleGroup: 'Piernas',
    equipment: 'peso_corporal',
    equipmentLabel: 'Suelo / Bloques de apoyo',
    difficulty: 'principiante',
    defaultLoadType: 'isometric',
    primaryMusclesList: ['Piernas'],
    secondaryMusclesList: ['Core'],
    targetMuscles: 'Isquiosurales, aductores, psoas ilíaco y rotadores profundos de cadera',
    primaryMuscles: 'Aductores e isquiosurales en rango terminal controlado',
    stabilizerMuscles: 'Cuádriceps (antagonista activo), glúteos y erectores espinales',
    goalTags: ['movilidad', 'gimnasia'],
    setup: 'Usa bloques o manos apoyadas para graduar la carga sobre caderas; espalda larga en Pancake y caderas cuadradas en Front Split.',
    gripPlacement: 'Manos firmes sobre bloques o suelo repartiendo el peso corporal para evitar colapso pasivo brusco.',
    phases: {
      preparacion: 'Alarga la columna desde la pelvis antes de inclinar o deslizar.',
      excentrica: 'Avanza milímetros en cada exhalación profunda.',
      tensionMaxima: 'Contrae isométricamente 5s los músculos estirados contra el piso y luego relaja 20s.',
      concentrica: 'Sal del rango final usando apoyo de manos sin movimientos bruscos.',
    },
    steps: [
      'Calienta previamente con movilidad dinámica o sentadillas profundas.',
      'En Pancake, inclina desde la cadera con espalda recta antes que redondear lumbar.',
      'Aplica contracciones suaves PNF (5s empuje / 20s relajación).',
    ],
    breathing: 'Exhala profundamente al ganar cada centímetro de amplitud.',
    mistakes: [
      'Redondear por completo la zona lumbar en Pancake sin mover la pelvis.',
      'Hacer rebotes balísticos en frío.',
      'Girar la cadera trasera hacia afuera en Front Split perdiendo alineación sagital.',
    ],
    jointSafetyCues: [
      'Evita dolor agudo en inserción medial de rodilla o isquión: usa flexión suave si hay tensión ciática.',
    ],
    technicalCues: ['Espalda larga', 'Caderas cuadradas', 'PNF sin rebotes'],
    progressions: ['Pancake con peso ligero controlado', 'Splits activos sin apoyo'],
    regressions: ['Pancake sentado sobre bloque elevado', 'Estiramiento en corredor'],
    sourceAttribution: 'Guía biomecánica Alba Movement · Flexibilidad gimnástica',
  },
  {
    id: 'cat-pommel-support',
    canonicalName: 'Preparación de Potro / Soportes de hombros y desplazamientos',
    aliases: ['preparacion de potro', 'preparación de potro', 'potro / suelo', 'soportes de hombros y desplazamientos'],
    verified: true,
    patternName: 'Transferencia lateral de peso en apoyo sobre manos',
    diagramType: 'pommel_support',
    muscleGroup: 'Hombros',
    equipment: 'barra_fija_paralelas',
    equipmentLabel: 'Potro, Suelo o Paralelas bajas',
    difficulty: 'intermedio',
    defaultLoadType: 'bodyweight',
    primaryMusclesList: ['Hombros'],
    secondaryMusclesList: ['Core', 'Brazos'],
    targetMuscles: 'Deltoides, serrato anterior, cintura escapular y oblicuos',
    primaryMuscles: 'Estabilidad lateral sobre manos con codos bloqueados',
    stabilizerMuscles: 'Antebrazos, trapecio inferior y transverso abdominal',
    goalTags: ['gimnasia', 'estabilidad'],
    setup: 'Posición de plancha alta compacta (o sobre setas/paralelas), cuerpo rígido y codos totalmente bloqueados.',
    gripPlacement: 'Palmas firmes abiertas o agarre simétrico sobre paralelas/setas con muñecas alineadas.',
    phases: {
      preparacion: 'Activa protracción escapular y retroversión pélvica.',
      excentrica: 'Traslada suavemente el centro de masa hacia un brazo antes de despegar la mano contraria.',
      tensionMaxima: 'Sostén 1s el apoyo unilateral limpio sin girar la cadera.',
      concentrica: 'Empuja continuo contra el apoyo alternando traslados laterales controlados.',
    },
    steps: [
      'Mantén cuerpo completamente compacto sin hundir cadera.',
      'Desplaza hombro sobre la mano de apoyo antes de tocar/mover la mano contraria.',
      'Evita doblar codos durante los traslados.',
    ],
    breathing: 'Respiración rítmica sin perder tensión central.',
    mistakes: [
      'Dejar caer la cadera o rotar el torso al cambiar el peso de mano.',
      'Flexionar codos por falta de empuje escapular.',
      'Despegar la mano sin haber centrado primero el hombro sobre el brazo de apoyo.',
    ],
    jointSafetyCues: [
      'Progresa primero la tolerancia de muñeca antes de aumentar velocidad de traslados.',
    ],
    technicalCues: ['Codos rectos', 'Cadera fija', 'Empuje continuo'],
    progressions: ['Desplazamientos alrededor de seta de potro', 'Flairs en seta asistidos'],
    regressions: ['Toques de hombro lentos en plancha alta'],
    sourceAttribution: 'Guía biomecánica Alba Movement · Preparación de aparato potro',
  },
  {
    id: 'cat-highbar-swing',
    canonicalName: 'Barra Fija / Paralelas: Tap Swings y preparación de Kip',
    aliases: ['tap swings', 'preparacion de kip', 'preparación de kip', 'barra fija / paralelas'],
    verified: true,
    patternName: 'Oscilación hollow-arch controlada en aparato',
    diagramType: 'tap_swing',
    muscleGroup: 'Espalda',
    equipment: 'barra_fija_paralelas',
    equipmentLabel: 'Barra fija o Barras paralelas',
    difficulty: 'intermedio',
    defaultLoadType: 'bodyweight',
    primaryMusclesList: ['Espalda'],
    secondaryMusclesList: ['Core', 'Hombros'],
    targetMuscles: 'Dorsal ancho, flexores de cadera, recto abdominal y agarre',
    primaryMuscles: 'Coordinación elástica hollow-arch con hombros abiertos',
    stabilizerMuscles: 'Antebrazos, serrato y erectores espinales',
    goalTags: ['gimnasia', 'calistenia'],
    setup: 'Verifica altura segura de la barra y sujeción completa con pulgares rodeando la barra (uso de calleras si aplica).',
    gripPlacement: 'Agarre prono completo con pulgar rodeando la barra; evita agarre suicida en oscilaciones dinámicas.',
    phases: {
      preparacion: 'Inicia desde cuelgue activo suave con piernas juntas y rodillas extendidas.',
      excentrica: 'Atrás pasa ligeramente a arco controlado abriendo hombros sin doblar codos.',
      tensionMaxima: 'Justo bajo la barra cambia rápido ("tap") hacia posición hollow al frente.',
      concentrica: 'Presiona la barra hacia atrás con brazos rectos en el ascenso frontal.',
    },
    steps: [
      'Mantén pies juntos y rodillas bloqueadas en todo el balanceo.',
      'Alterna arco suave atrás con cierre hollow al cruzar la vertical.',
      'Controla la amplitud sin perder el agarre ni doblar codos.',
    ],
    breathing: 'Exhala corto en el latigazo hollow frontal; inhala atrás.',
    mistakes: [
      'Doblar rodillas y lanzar talones atrás en desorden.',
      'Soltar escápulas permitiendo tirones bruscos en hombros.',
      'Abrir los pulgares perdiendo seguridad en el cambio de fase.',
    ],
    jointSafetyCues: [
      'Usa siempre pulgar rodeando la barra en swings dinámicos.',
    ],
    technicalCues: ['Pulgares rodeando barra', 'Pies juntos', 'Hollow-arch limpio'],
    progressions: ['Swings altos controlados', 'Kip a soporte'],
    regressions: ['Alternancia hollow-arch estática en barra'],
    sourceAttribution: 'Guía biomecánica Alba Movement · Técnica en barra fija',
  },
  {
    id: 'cat-zanetti-weights',
    canonicalName: 'Pesas complementarias gimnásticas: Elevaciones Zanetti',
    aliases: ['elevaciones zanetti', 'zanetti', 'pesas complementarias gimnasticas', 'pesas complementarias gimnásticas'],
    verified: true,
    patternName: 'Fuerza auxiliar tendinosa con brazos rectos (Gimnasia)',
    diagramType: 'zanetti_lift',
    muscleGroup: 'Hombros',
    equipment: 'mancuernas',
    equipmentLabel: 'Mancuernas ligeras + Banco',
    difficulty: 'intermedio',
    defaultLoadType: 'external_load',
    primaryMusclesList: ['Hombros'],
    secondaryMusclesList: ['Pecho', 'Brazos'],
    targetMuscles: 'Deltoides anterior, pectoral clavicular, porción larga/corta del bíceps y manguito rotador',
    primaryMuscles: 'Acondicionamiento específico de hombro y bíceps para anillas/planche',
    stabilizerMuscles: 'Escápulas en depresión y flexores de antebrazo',
    goalTags: ['gimnasia', 'salud articular', 'fuerza'],
    setup: 'Acostado en banco plano (Zanetti) o inclinado con cargas ligeras-moderadas y codos 100% bloqueados.',
    gripPlacement: 'Agarre supino (palmas arriba) sujetando mancuernas ligeras con muñecas alineadas y codos totalmente extendidos.',
    phases: {
      preparacion: 'Deprime escápulas y fija brazos por debajo de la línea del banco sin hiperextender hombro.',
      excentrica: 'Desciende en 3s controlando la tensión en la cara anterior del hombro y bíceps.',
      tensionMaxima: 'Pausa 1s horizontal o ligeramente encima del pecho manteniendo brazos rectos.',
      concentrica: 'Eleva con brazos bloqueados hasta la vertical (o 45° según variante) sin impulso.',
    },
    steps: [
      'Prioriza un peso muy conservador que permita control tendinoso impecable.',
      'Mantén los codos completamente rectos pero sin golpear la articulación.',
      'Combina con rotaciones externas ligeras para equilibrar el manguito rotador.',
    ],
    breathing: 'Exhala al elevar las mancuernas; inhala en la bajada lenta de 3s.',
    mistakes: [
      'Usar mancuernas demasiado pesadas doblando codos o sobrecargando el tendón bicipital.',
      'Dejar caer los brazos por debajo de tu movilidad segura.',
      'Despegar los hombros del banco perdiendo depresión escapular al subir.',
    ],
    jointSafetyCues: [
      'El objetivo es adaptar tejido conectivo, no levantar ego-peso; detén ante molestia tendinosa.',
    ],
    technicalCues: ['Carga conservadora', 'Brazos rectos', 'Tempo 3-1-2'],
    progressions: ['Zanetti Press desde inclinación mayor', 'Maltese DB presses ligeros'],
    regressions: ['Elevación frontal supina ligera con rango corto'],
    sourceAttribution: 'Guía biomecánica Alba Movement · Pesas auxiliares en gimnasia',
  },
  {
    id: 'cat-pallof-agility',
    canonicalName: 'Pallof Press rotacional + cambios de dirección',
    aliases: ['pallof press', 'cambios de direccion en conos', 'cambios de dirección en conos'],
    verified: true,
    patternName: 'Antirotación del core de pie y frenado multidireccional',
    diagramType: 'pallof_press',
    muscleGroup: 'Core',
    equipment: 'polea',
    equipmentLabel: 'Polea / Banda elástica + Conos',
    difficulty: 'principiante',
    defaultLoadType: 'external_load',
    primaryMusclesList: ['Core'],
    secondaryMusclesList: ['Piernas'],
    targetMuscles: 'Oblicuos, transverso abdominal, glúteo medio y cuádriceps en frenado',
    primaryMuscles: 'Core en antirotación de pie y desaceleración lateral en cancha',
    stabilizerMuscles: 'Estabilizadores de cadera, rodilla y tobillo',
    goalTags: ['deportes', 'estabilidad', 'movilidad'],
    setup: 'De costado respecto a la polea o banda elástica, posición atlética con rodillas semiflexionadas y manos al centro del pecho.',
    gripPlacement: 'Ambas manos entrelazadas sobre el maneral o banda a la altura del esternón, hombros nivelados.',
    phases: {
      preparacion: 'Activa glúteos y abdomen en postura atlética centrada.',
      excentrica: 'Recoge las manos hacia el pecho controlando la tracción lateral de la banda.',
      tensionMaxima: 'Sostén 2s con brazos extendidos al frente resistiendo la rotación de torso y pelvis.',
      concentrica: 'Empuja en línea recta frente al esternón sin dejar que la carga te gire.',
    },
    steps: [
      'Alinea pies al ancho de hombros en ligera sentadilla atlética.',
      'Extiende brazos recto al frente evitando que el torso rote hacia el anclaje.',
      'Combina en cancha con frenados bajos manteniendo centro de gravedad estable.',
    ],
    breathing: 'Exhala mientras extiendes los brazos al frente; inhala al recoger.',
    mistakes: [
      'Dejar rotar caderas o hombros hacia la polea.',
      'Frenar con rodillas bloqueadas y torso demasiado erguido en cambios de dirección.',
      'Encoger los hombros o extender asimétricamente un brazo antes que el otro.',
    ],
    jointSafetyCues: [
      'Mantén rodilla alineada con puntera durante cada desaceleración lateral.',
    ],
    technicalCues: ['Pelvis frontal', 'Centro bajo', 'Sin torsión'],
    progressions: ['Pallof Press en postura dividida (Split Stance)', 'Cortes reactivos en conos'],
    regressions: ['Pallof isométrico con banda ligera'],
    sourceAttribution: 'Guía biomecánica Alba Movement · Transferencia deportiva',
  },
];

const BY_ID_MAP = new Map<string, ExerciseCatalogEntry>(
  EXERCISE_CATALOG.map((entry) => [entry.id, entry])
);

const NORMALIZED_INDEX: Array<{ key: string; entry: ExerciseCatalogEntry }> = [];
for (const entry of EXERCISE_CATALOG) {
  NORMALIZED_INDEX.push({ key: normalizeExerciseKey(entry.canonicalName), entry });
  for (const alias of entry.aliases) {
    NORMALIZED_INDEX.push({ key: normalizeExerciseKey(alias), entry });
  }
}
// Sort longest keys first so specific phrases (e.g. "jalon al pecho", "sentadilla bulgara") match before shorter ones
NORMALIZED_INDEX.sort((a, b) => b.key.length - a.key.length);

function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function hasWordBoundaryPhrase(haystack: string, needle: string): boolean {
  if (!needle) return false;
  const re = new RegExp(`(?:^|\\s|-)${escapeRegex(needle)}(?:$|\\s|-)`);
  return re.test(haystack);
}

export function findExerciseCatalogEntry(exerciseName: string): ExerciseCatalogEntry | null {
  const raw = exerciseName.trim();
  if (!raw) return null;

  // 1. Canonical ID match first
  const byId = BY_ID_MAP.get(raw);
  if (byId) return byId;

  const norm = normalizeExerciseKey(raw);
  if (!norm) return null;

  // 2. Exact normalized name or alias match
  const exact = NORMALIZED_INDEX.find((item) => item.key === norm);
  if (exact) return exact.entry;

  // 3. Disambiguation guards before phrase matching (prevent cross-family collisions)
  if (/\bmanna\b/.test(norm)) return null;
  if (/\bdragon\s*flag\b/.test(norm)) return BY_ID_MAP.get('cat-dragon-flag') || null;
  if (/\bhollow\b.*\brock/.test(norm) || /\bbalanceo.*\bhollow\b/.test(norm)) {
    return BY_ID_MAP.get('cat-hollow-rocks') || null;
  }
  if (/\bcompresion\b.*\bpica\b|\bseated pike compression\b/.test(norm)) {
    return BY_ID_MAP.get('cat-seated-compression') || null;
  }
  if (/\bv[\s-]?sit\b/.test(norm) && !/\bl[\s-]?sit\b/.test(norm)) {
    return BY_ID_MAP.get('cat-vsit') || null;
  }
  if (/\bzanetti\b/.test(norm)) {
    return BY_ID_MAP.get('cat-zanetti-weights') || null;
  }
  if (/\bpullover\b/.test(norm)) {
    return null;
  }
  if (/\bremo ergometro\b|\bpasadas de remo\b/.test(norm)) {
    return null;
  }
  if (/\bhspu\b|\bflexiones en pino\b|\bhandstand push/.test(norm)) {
    return BY_ID_MAP.get('cat-handstand') || null;
  }
  if (/\bsentadilla bulgara\b|\bsplit squat\b/.test(norm)) {
    return BY_ID_MAP.get('cat-lunge') || null;
  }
  if (/\bsalto\b|\bjump\b|\bbox jump\b|\bburpee\b/.test(norm)) {
    return null;
  }
  if (/\bplancha lateral\b|\bcopenhagen\b|\brueda abdominal\b|\bdead bug\b|\bbicho muerto\b/.test(norm)) {
    return null;
  }
  if (/\belevacion de talones\b|\bempuje de trineo\b|\bsprint en trineo\b|\bsprints en bicicleta\b/.test(norm)) {
    return null;
  }

  // 4. Safe word-boundary phrase match (never loose substring matching on short generic words)
  const boundaryMatch = NORMALIZED_INDEX.find(
    (item) =>
      item.key.length >= 4 &&
      hasWordBoundaryPhrase(norm, item.key)
  );
  return boundaryMatch ? boundaryMatch.entry : null;
}

export function inferExerciseLoadType(
  exerciseName: string,
  weightKg = 0,
  holdSeconds?: number,
  distanceMeters?: number
): ExerciseLoadType {
  if ((holdSeconds || 0) > 0) return 'isometric';
  if ((distanceMeters || 0) > 0) return 'cardio_distance';
  const entry = findExerciseCatalogEntry(exerciseName);
  if (entry) {
    if (entry.defaultLoadType === 'bodyweight' && weightKg > 0) {
      return 'weighted_bodyweight';
    }
    return entry.defaultLoadType;
  }
  const norm = normalizeExerciseKey(exerciseName);
  if (
    norm.includes('plancha') ||
    norm.includes('hold') ||
    norm.includes('isometric') ||
    norm.includes('l-sit')
  ) {
    return 'isometric';
  }
  if (
    norm.includes('cinta') ||
    norm.includes('sprint') ||
    norm.includes('bici') ||
    norm.includes('carrera') ||
    norm.includes('caminata')
  ) {
    return 'cardio_distance';
  }
  if (
    norm.includes('dominada') ||
    norm.includes('flexion') ||
    norm.includes('fondo') ||
    norm.includes('burpee')
  ) {
    return weightKg > 0 ? 'weighted_bodyweight' : 'bodyweight';
  }
  return 'external_load';
}

export function searchExerciseCatalog(filters: {
  query?: string;
  muscleGroup?: string;
  equipment?: ExerciseEquipmentType | 'all';
  difficulty?: ExerciseDifficulty | 'all';
}): ExerciseCatalogEntry[] {
  const q = normalizeExerciseKey(filters.query || '');
  return EXERCISE_CATALOG.filter((item) => {
    if (
      filters.muscleGroup &&
      filters.muscleGroup !== 'all' &&
      item.muscleGroup !== filters.muscleGroup
    ) {
      return false;
    }
    if (
      filters.equipment &&
      filters.equipment !== 'all' &&
      item.equipment !== filters.equipment
    ) {
      return false;
    }
    if (
      filters.difficulty &&
      filters.difficulty !== 'all' &&
      item.difficulty !== filters.difficulty
    ) {
      return false;
    }
    if (!q) return true;
    const hay = normalizeExerciseKey(
      `${item.canonicalName} ${item.aliases.join(' ')} ${item.patternName} ${item.targetMuscles} ${item.equipmentLabel}`
    );
    return hay.includes(q);
  });
}
