export interface ProgressionLadderStep {
  level: number;
  name: string;
  advanceCriteria: string;
  regressionTrigger: string;
  keyTechnicalCue: string;
  minRepsOrSeconds: number;
  metricUnit: 'reps' | 'seconds' | 'added_kg';
}

export interface ModalityProgressionLadder {
  id: string;
  title: string;
  discipline: 'calisthenics' | 'hypertrophy' | 'strength';
  aliases: string[];
  steps: ProgressionLadderStep[];
}

export const PROGRESSION_LADDERS: ModalityProgressionLadder[] = [
  {
    id: 'pull_ups',
    title: 'Progresión de Dominadas y Tracción Vertical',
    discipline: 'calisthenics',
    aliases: ['dominadas', 'pull up', 'pull-up', 'chin up', 'traccion vertical'],
    steps: [
      {
        level: 1,
        name: 'Dominadas excéntricas lentas (5–6 s) + depresiones escapulares',
        advanceCriteria: '4 series de 5 excéntricas limpias de 5 s sin colapso escapular.',
        regressionTrigger: 'No controlar al menos 3 s de bajada o molestia en epitróclea.',
        keyTechnicalCue: 'Hombros lejos de las orejas durante toda la bajada.',
        minRepsOrSeconds: 5,
        metricUnit: 'reps',
      },
      {
        level: 2,
        name: 'Dominadas asistidas (banda ligera) o negativas parciales',
        advanceCriteria: '4 × 8 repeticiones estrictas con asistencia mínima y rango completo.',
        regressionTrigger: 'Pérdida de extensión completa abajo o balanceo.',
        keyTechnicalCue: 'Pecho hacia la barra sin encoger cuello.',
        minRepsOrSeconds: 8,
        metricUnit: 'reps',
      },
      {
        level: 3,
        name: 'Dominadas estrictas con peso corporal',
        advanceCriteria: '3–4 series de 10–12 reps limpias (RIR 1–2) con pausa breve abajo.',
        regressionTrigger: 'Menos de 5 reps limpias o fatiga tendinosa de codo.',
        keyTechnicalCue: 'Depresión escapular antes de flexionar codos.',
        minRepsOrSeconds: 10,
        metricUnit: 'reps',
      },
      {
        level: 4,
        name: 'Dominadas lastradas progresivas (+5 a +15 kg)',
        advanceCriteria: '4 × 6–8 reps con técnica sólida y RIR 1–2 antes de añadir +2.5 kg.',
        regressionTrigger: 'Dos sesiones seguidas cayendo >2 reps o dolor medial de codo.',
        keyTechnicalCue: 'Cinturón estable evitando balanceo pendular.',
        minRepsOrSeconds: 6,
        metricUnit: 'reps',
      },
      {
        level: 5,
        name: 'Dominadas lastradas pesadas (+20 kg+) / Dominadas explosivas al pecho',
        advanceCriteria: 'Consolidar bloques de fuerza/potencia con descarga cada 4–5 semanas.',
        regressionTrigger: 'Fatiga acumulada de agarre o codo.',
        keyTechnicalCue: 'Mantener velocidad intencional y control excéntrico.',
        minRepsOrSeconds: 5,
        metricUnit: 'reps',
      },
    ],
  },
  {
    id: 'planche',
    title: 'Progresión de Planche (Brazo Recto)',
    discipline: 'calisthenics',
    aliases: ['planche', 'tuck planche', 'straddle planche', 'full planche', 'planche lean'],
    steps: [
      {
        level: 1,
        name: 'Planche Lean en suelo/paralelas con protracción escapular',
        advanceCriteria: '5 × 20–30 s sólidos con codos 100% bloqueados y sin molestia en muñeca/bíceps.',
        regressionTrigger: 'Dolor en muñeca o tendón distal del bíceps -> pasar a paralelas y reducir inclinación.',
        keyTechnicalCue: 'Protracción activa, codos bloqueados y retroversión pélvica.',
        minRepsOrSeconds: 20,
        metricUnit: 'seconds',
      },
      {
        level: 2,
        name: 'Tuck Planche',
        advanceCriteria: '5 × 12–15 s con hombros adelantados sobre manos y espalda estable.',
        regressionTrigger: 'Doblar codos o caer por debajo de 5 s con fatiga alta.',
        keyTechnicalCue: 'Empujar el suelo separando escápulas activamente.',
        minRepsOrSeconds: 12,
        metricUnit: 'seconds',
      },
      {
        level: 3,
        name: 'Advanced Tuck Planche',
        advanceCriteria: '5 × 10–12 s con espalda plana y rodillas abiertas a 90° respecto al torso.',
        regressionTrigger: 'Colapso lumbar o pérdida de bloqueo de codo.',
        keyTechnicalCue: 'Alinear cadera a la altura de hombros.',
        minRepsOrSeconds: 10,
        metricUnit: 'seconds',
      },
      {
        level: 4,
        name: 'Straddle Planche',
        advanceCriteria: '5 × 6–10 s limpios en línea horizontal.',
        regressionTrigger: 'Piking excesivo o irritación bicipital -> regresar a Adv Tuck / banda calibrada.',
        keyTechnicalCue: 'Glúteos apretados y compresión activa de piernas.',
        minRepsOrSeconds: 6,
        metricUnit: 'seconds',
      },
      {
        level: 5,
        name: 'Full Planche',
        advanceCriteria: 'Mantener 3–8 s limpios con brazos rectos y línea corporal neutra.',
        regressionTrigger: 'Cualquier señal de sobrecarga en tendón distal del bíceps.',
        keyTechnicalCue: 'Control absoluto de la proyección del centro de masa.',
        minRepsOrSeconds: 5,
        metricUnit: 'seconds',
      },
    ],
  },
  {
    id: 'front_lever',
    title: 'Progresión de Front Lever',
    discipline: 'calisthenics',
    aliases: ['front lever', 'tuck front lever', 'straddle front lever', 'full front lever'],
    steps: [
      {
        level: 1,
        name: 'Tuck Front Lever',
        advanceCriteria: '5 × 15–20 s con brazos completamente rectos y espalda paralela al suelo.',
        regressionTrigger: 'Flexión de codos o pérdida de depresión escapular.',
        keyTechnicalCue: 'Empujar la barra hacia la cadera con brazos rectos.',
        minRepsOrSeconds: 15,
        metricUnit: 'seconds',
      },
      {
        level: 2,
        name: 'Advanced Tuck Front Lever',
        advanceCriteria: '5 × 12–15 s con cadera a la altura de hombros y espalda plana.',
        regressionTrigger: 'Caída de cadera >15° por debajo de la horizontal.',
        keyTechnicalCue: 'Escápulas retraídas-neutras y deprimidas.',
        minRepsOrSeconds: 12,
        metricUnit: 'seconds',
      },
      {
        level: 3,
        name: 'One-Leg / Half-Lay Front Lever',
        advanceCriteria: '5 × 10 s alternando pierna simétricamente sin rotación pélvica.',
        regressionTrigger: 'Asimetría marcada o fatiga de dorsal/epitróclea.',
        keyTechnicalCue: 'Retroversión pélvica manteniendo bloque sólido.',
        minRepsOrSeconds: 10,
        metricUnit: 'seconds',
      },
      {
        level: 4,
        name: 'Straddle Front Lever',
        advanceCriteria: '5 × 8–10 s en línea horizontal limpia.',
        regressionTrigger: 'Doblar codos o hundir cadera.',
        keyTechnicalCue: 'Tensión máxima en dorsal, tríceps cabeza larga y abdomen.',
        minRepsOrSeconds: 8,
        metricUnit: 'seconds',
      },
      {
        level: 5,
        name: 'Full Front Lever',
        advanceCriteria: 'Mantener 5–10 s completamente horizontal.',
        regressionTrigger: 'Fatiga acumulada de tracción o molestias en codo.',
        keyTechnicalCue: 'Línea perfecta hombros-cadera-tobillos.',
        minRepsOrSeconds: 5,
        metricUnit: 'seconds',
      },
    ],
  },
  {
    id: 'dips',
    title: 'Progresión de Fondos y Anillas',
    discipline: 'calisthenics',
    aliases: ['fondos', 'dips', 'anillas', 'ring dips'],
    steps: [
      {
        level: 1,
        name: 'Soporte en paralelas con depresión escapular',
        advanceCriteria: '4 × 30–40 s estables sin hundir hombros.',
        regressionTrigger: 'Dolor anterior de hombro.',
        keyTechnicalCue: 'Empujar paralelas hacia abajo alargando cuello.',
        minRepsOrSeconds: 30,
        metricUnit: 'seconds',
      },
      {
        level: 2,
        name: 'Fondos estrictos en paralelas (peso corporal)',
        advanceCriteria: '4 × 12 reps controladas (~90° codo) sin rebote ni molestia.',
        regressionTrigger: 'Menos de 6 reps limpias o molestia acromioclavicular.',
        keyTechnicalCue: 'Control excéntrico 2 s y escápulas estables.',
        minRepsOrSeconds: 12,
        metricUnit: 'reps',
      },
      {
        level: 3,
        name: 'Fondos lastrados en paralelas o Soporte en anillas RTO',
        advanceCriteria: '4 × 8 reps con +10–15 kg o 4 × 30 s en soporte RTO estable.',
        regressionTrigger: 'Inestabilidad o dolor en codo/hombro.',
        keyTechnicalCue: 'Anillas pegadas al torso; en lastre mantener trayectoria limpia.',
        minRepsOrSeconds: 8,
        metricUnit: 'reps',
      },
      {
        level: 4,
        name: 'Fondos en anillas con bloqueo RTO',
        advanceCriteria: '4 × 8–10 reps limpias con rotación externa arriba.',
        regressionTrigger: 'Temblor descontrolado o apertura lateral de anillas.',
        keyTechnicalCue: 'Bloquear codos y girar anillas afuera en cada rep.',
        minRepsOrSeconds: 8,
        metricUnit: 'reps',
      },
    ],
  },
  {
    id: 'handstand',
    title: 'Progresión de Handstand (Pino)',
    discipline: 'calisthenics',
    aliases: ['handstand', 'pino', 'hspu'],
    steps: [
      {
        level: 1,
        name: 'Pike hold elevado + acondicionamiento de muñecas',
        advanceCriteria: '4 × 30 s con hombros empujando fuerte hacia arriba.',
        regressionTrigger: 'Molestia en muñeca -> usar paralelas o reducir ángulo.',
        keyTechnicalCue: 'Empujar el suelo al máximo (elevación escapular).',
        minRepsOrSeconds: 30,
        metricUnit: 'seconds',
      },
      {
        level: 2,
        name: 'Wall Handstand pecho a pared',
        advanceCriteria: '4 × 45–60 s en línea recta sin arquear zona lumbar.',
        regressionTrigger: 'Pérdida de alineación o fatiga de muñecas.',
        keyTechnicalCue: 'Retroversión pélvica y mirada fija entre las manos.',
        minRepsOrSeconds: 45,
        metricUnit: 'seconds',
      },
      {
        level: 3,
        name: 'Equilibrio con toe/heel pulls en pared',
        advanceCriteria: 'Separarse 5–10 s controlando caídas con presión de dedos.',
        regressionTrigger: 'Caer sin control -> volver a línea en pared.',
        keyTechnicalCue: 'Corregir el balance desde los dedos (cambered hand).',
        minRepsOrSeconds: 10,
        metricUnit: 'seconds',
      },
      {
        level: 4,
        name: 'Handstand libre',
        advanceCriteria: 'Consistencia de 20–30 s libres en la mayoría de intentos.',
        regressionTrigger: 'Fatiga de hombros alta (entrenar siempre fresco al inicio).',
        keyTechnicalCue: 'Microajustes de dedos y línea continua.',
        minRepsOrSeconds: 20,
        metricUnit: 'seconds',
      },
    ],
  },
  {
    id: 'hypertrophy_double_progression',
    title: 'Doble Progresión de Hipertrofia',
    discipline: 'hypertrophy',
    aliases: ['hipertrofia', 'press', 'remo', 'curl', 'elevaciones', 'hipertrofia general'],
    steps: [
      {
        level: 1,
        name: 'Consolidación técnica (RIR 2–3 en rango medio)',
        advanceCriteria: 'Completar todas las series con rango completo y tempo controlado.',
        regressionTrigger: 'Pérdida de técnica o compensaciones visibles.',
        keyTechnicalCue: 'Control excéntrico 2–3 s y estabilidad articular.',
        minRepsOrSeconds: 8,
        metricUnit: 'reps',
      },
      {
        level: 2,
        name: 'Progresión de repeticiones hasta tope de rango (ej. 8 -> 12 reps)',
        advanceCriteria: 'Alcanzar el límite superior del rango en todas las series a RIR 1–2.',
        regressionTrigger: 'Estancamiento >3 semanas -> revisar volumen, descanso o variante.',
        keyTechnicalCue: 'Mantener misma técnica al acercarse al tope de reps.',
        minRepsOrSeconds: 12,
        metricUnit: 'reps',
      },
      {
        level: 3,
        name: 'Subida de carga (+2.5% a +5%) y reinicio en base del rango',
        advanceCriteria: 'Volver a construir desde el extremo inferior del rango sin sacrificar recorrido.',
        regressionTrigger: 'Caer por debajo del mínimo del rango -> microcarga menor.',
        keyTechnicalCue: 'Priorizar tensión mecánica limpia sobre ego.',
        minRepsOrSeconds: 8,
        metricUnit: 'reps',
      },
    ],
  },
  {
    id: 'strength_wave',
    title: 'Ondulación de Fuerza Máxima (Sentadilla / Banca / Peso Muerto)',
    discipline: 'strength',
    aliases: ['fuerza', 'sentadilla', 'press de banca', 'peso muerto', 'powerlifting'],
    steps: [
      {
        level: 1,
        name: 'Acumulación de fuerza (70–77.5% 1RM, 4×6–8, RIR 2–3)',
        advanceCriteria: 'Completar 3–4 semanas con técnica consistente y fatiga controlada.',
        regressionTrigger: 'Fatiga axial alta -> reducir 1 serie por básico.',
        keyTechnicalCue: 'Bracing 360° y velocidad intencional en concéntrica.',
        minRepsOrSeconds: 6,
        metricUnit: 'reps',
      },
      {
        level: 2,
        name: 'Intensificación (80–87.5% 1RM, 4×3–5, RIR 1–2)',
        advanceCriteria: 'Mantener velocidad y RPE ≤ 8.5 al subir carga semanal.',
        regressionTrigger: 'Dos sesiones seguidas con RPE ≥ 9.5 y caída de carga.',
        keyTechnicalCue: 'Respetar descansos completos (3–4 min).',
        minRepsOrSeconds: 3,
        metricUnit: 'reps',
      },
      {
        level: 3,
        name: 'Realización / Pico (88–95% 1RM, volumen bajo) + Descarga programada',
        advanceCriteria: 'Expresar fuerza acumulada sin fallo técnico y descargar 1 semana (-40% volumen).',
        regressionTrigger: 'Molestia articular o fatiga del SNC -> adelantar descarga.',
        keyTechnicalCue: 'Ejecución de competición y recuperación prioritaria.',
        minRepsOrSeconds: 1,
        metricUnit: 'reps',
      },
    ],
  },
];

export function findProgressionLadder(query: string): ModalityProgressionLadder | null {
  const q = String(query || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  return (
    PROGRESSION_LADDERS.find((ladder) =>
      ladder.aliases.some((alias) => q.includes(alias) || alias.includes(q))
    ) ?? null
  );
}
