import type { FitnessLevel, RoutinePhase } from '../types.js';
import { getEngineDiscipline } from './disciplines.js';
import { getObjectiveById } from './objectives.js';
import type {
  EngineDisciplineId,
  InitialCapacityAssessment,
  PeriodizationModelId,
  PeriodizationPlan,
  PrerequisiteCheckResult,
  ThreeLayerArchitecture,
  WeeklyBlockPhase,
  WeeklyExecutionBlock,
} from './types.js';
import type { VolumeIntensityPrescription } from './volumeIntensityEngine.js';

const MODEL_LABELS: Record<PeriodizationModelId, string> = {
  linear: 'Periodización Lineal Progresiva',
  undulating: 'Periodización Ondulante Diaria (DUP)',
  weekly_undulating: 'Periodización Ondulante Semanal (WUP)',
  block: 'Periodización por Bloques (Acumulación -> Intensificación -> Realización)',
  conjugated: 'Modelo Conjugado (Fuerza / Velocidad / Complemento)',
  autoregulated: 'Periodización Autorregulada por RIR/RPE y Fatiga',
  skill_specific: 'Periodización Técnica por Habilidades y Tejidos',
};

const PHASE_LABELS: Record<WeeklyBlockPhase, string> = {
  adaptacion: 'Adaptación anatómica y técnica',
  acumulacion: 'Acumulación de volumen',
  intensificacion: 'Intensificación de carga/palanca',
  realizacion: 'Realización y consolidación',
  descarga: 'Descarga activa',
  evaluacion: 'Evaluación y testeo',
};

export function buildWeeklyExecutionSchedule(params: {
  model: PeriodizationModelId;
  durationWeeks: number;
  initialPhase: RoutinePhase;
  baseTargetRir: number;
  disciplineId: EngineDisciplineId;
}): WeeklyExecutionBlock[] {
  const weeks = Math.max(1, Math.min(12, Math.round(params.durationWeeks)));
  if (params.initialPhase === 'descarga' || weeks === 1) {
    return [
      {
        weekNumber: 1,
        phase: 'descarga',
        phaseLabel: PHASE_LABELS.descarga,
        volumeMultiplier: 0.62,
        targetRpeRange: '6.0–7.0',
        targetRirRange: '3–4 RIR',
        focusNote: 'Reducir 35–40% de series manteniendo calidad técnica y frescura articular.',
        isDeload: true,
      },
    ];
  }

  const schedule: WeeklyExecutionBlock[] = [];
  for (let w = 1; w <= weeks; w++) {
    const isLast = w === weeks;
    if (isLast && weeks >= 4) {
      schedule.push({
        weekNumber: w,
        phase: params.model === 'block' || params.model === 'skill_specific' ? 'evaluacion' : 'descarga',
        phaseLabel:
          params.model === 'block' || params.model === 'skill_specific'
            ? PHASE_LABELS.evaluacion
            : PHASE_LABELS.descarga,
        volumeMultiplier: 0.65,
        targetRpeRange: '6.5–7.5',
        targetRirRange: '2.5–3.5 RIR',
        focusNote:
          params.model === 'skill_specific'
            ? 'Descargar fatiga tendinosa y re-evaluar segundos limpios o progresión antes del siguiente bloque.'
            : 'Descargar volumen acumulado (-35%) y validar marcas reales para calibrar el próximo mesociclo.',
        isDeload: true,
      });
      continue;
    }

    if (params.model === 'block') {
      const phase: WeeklyBlockPhase =
        w === 1 && params.initialPhase === 'adaptacion'
          ? 'adaptacion'
          : w <= Math.ceil((weeks - 1) * 0.55)
          ? 'acumulacion'
          : w < weeks - 1
          ? 'intensificacion'
          : 'realizacion';
      const volMult =
        phase === 'adaptacion' ? 0.85 : phase === 'acumulacion' ? 1.0 + (w - 1) * 0.05 : phase === 'intensificacion' ? 0.92 : 0.82;
      schedule.push({
        weekNumber: w,
        phase,
        phaseLabel: PHASE_LABELS[phase],
        volumeMultiplier: Number(volMult.toFixed(2)),
        targetRpeRange:
          phase === 'adaptacion'
            ? '7.0–7.5'
            : phase === 'acumulacion'
            ? '7.5–8.0'
            : phase === 'intensificacion'
            ? '8.0–9.0'
            : '8.5–9.0',
        targetRirRange:
          phase === 'adaptacion'
            ? '2.5–3 RIR'
            : phase === 'acumulacion'
            ? '2–2.5 RIR'
            : '1–2 RIR',
        focusNote:
          phase === 'acumulacion'
            ? 'Construir base de volumen efectivo sin llegar al fallo prematuro.'
            : phase === 'intensificacion'
            ? 'Elevar carga o dificultad de palanca reduciendo ligeramente el volumen.'
            : phase === 'realizacion'
            ? 'Expresar la fuerza/habilidad ganada con descansos completos y técnica máxima.'
            : 'Aclimatar tejidos, rangos de movimiento y patrón técnico base.',
        isDeload: false,
      });
      continue;
    }

    if (params.model === 'weekly_undulating') {
      const cycleIdx = (w - 1) % 3;
      const phase: WeeklyBlockPhase =
        cycleIdx === 0 ? 'acumulacion' : cycleIdx === 1 ? 'intensificacion' : 'realizacion';
      schedule.push({
        weekNumber: w,
        phase,
        phaseLabel: PHASE_LABELS[phase],
        volumeMultiplier: cycleIdx === 0 ? 1.05 : cycleIdx === 1 ? 0.95 : 0.88,
        targetRpeRange: cycleIdx === 0 ? '7.5–8.0' : cycleIdx === 1 ? '8.0–8.5' : '8.5–9.0',
        targetRirRange: cycleIdx === 0 ? '2–2.5 RIR' : cycleIdx === 1 ? '1.5–2 RIR' : '1–1.5 RIR',
        focusNote:
          cycleIdx === 0
            ? 'Semana de volumen moderado-alto en rangos medios.'
            : cycleIdx === 1
            ? 'Semana de tensión mecánica más alta y menor volumen.'
            : 'Semana pico controlada antes de rotar estímulo.',
        isDeload: false,
      });
      continue;
    }

    if (params.model === 'skill_specific') {
      const phase: WeeklyBlockPhase =
        w === 1 ? 'adaptacion' : w <= Math.ceil(weeks * 0.65) ? 'acumulacion' : 'realizacion';
      schedule.push({
        weekNumber: w,
        phase,
        phaseLabel: PHASE_LABELS[phase],
        volumeMultiplier: phase === 'adaptacion' ? 0.85 : phase === 'acumulacion' ? 1.0 : 0.9,
        targetRpeRange: phase === 'adaptacion' ? '6.5–7.5' : '7.5–8.5',
        targetRirRange: '1.5–3s reserva',
        focusNote:
          phase === 'adaptacion'
            ? 'Preparación tendinosa (muñecas, codos, escápulas) e isométricos submáximos limpios.'
            : phase === 'acumulacion'
            ? 'Consolidar segundos totales de calidad, negativas controladas y fuerza accesoria específica.'
            : 'Intentos técnicos limpios frescos y verificación de criterios para cambiar de palanca.',
        isDeload: false,
      });
      continue;
    }

    if (params.model === 'autoregulated') {
      const phase: WeeklyBlockPhase = w === 1 ? 'adaptacion' : 'acumulacion';
      schedule.push({
        weekNumber: w,
        phase,
        phaseLabel: PHASE_LABELS[phase],
        volumeMultiplier: w === 1 ? 0.9 : 1.0,
        targetRpeRange: '7.5–8.5 (autorregulado)',
        targetRirRange: `${Math.max(1, params.baseTargetRir)}–${Math.min(3, params.baseTargetRir + 1)} RIR`,
        focusNote:
          'Ajustar carga y series del día según recuperación percibida y RIR real de la primera serie.',
        isDeload: false,
      });
      continue;
    }

    // Linear, Undulating (DUP), Conjugated
    const progressRatio = (w - 1) / Math.max(1, weeks - 2);
    const phase: WeeklyBlockPhase =
      w === 1 && params.initialPhase === 'adaptacion'
        ? 'adaptacion'
        : progressRatio < 0.6
        ? 'acumulacion'
        : 'intensificacion';
    const volMult =
      params.model === 'linear'
        ? Number((0.92 + progressRatio * 0.14).toFixed(2))
        : Number((0.96 + progressRatio * 0.08).toFixed(2));
    schedule.push({
      weekNumber: w,
      phase,
      phaseLabel: PHASE_LABELS[phase],
      volumeMultiplier: volMult,
      targetRpeRange:
        phase === 'adaptacion'
          ? '7.0–7.5'
          : phase === 'acumulacion'
          ? '7.5–8.5'
          : '8.0–9.0',
      targetRirRange:
        phase === 'adaptacion'
          ? '2.5–3 RIR'
          : phase === 'acumulacion'
          ? '1.5–2.5 RIR'
          : '1–2 RIR',
      focusNote:
        params.model === 'undulating'
          ? 'Alternar días de carga alta y días de volumen controlado dentro de la misma semana.'
          : params.model === 'conjugated'
          ? 'Separar esfuerzo máximo/técnico, esfuerzo dinámico y accesorios de soporte.'
          : `Progresión lineal semana ${w}: añadir +1 rep o incremento mínimo de carga si la técnica permanece estable.`,
      isDeload: false,
    });
  }

  return schedule;
}

export function resolveThreeLayerArchitecture(params: {
  disciplineId: EngineDisciplineId;
  methodologyId?: string;
  methodologyLabel?: string;
  daysPerWeek: number;
  model: PeriodizationModelId;
}): ThreeLayerArchitecture {
  const splitLabel =
    params.methodologyLabel ||
    (params.daysPerWeek <= 3
      ? 'Full Body'
      : params.daysPerWeek === 4
      ? 'Torso / Pierna'
      : 'Push / Pull / Legs');

  const executionMethodology =
    params.disciplineId === 'calisthenics' || params.disciplineId === 'gymnastics'
      ? {
          id: 'skill_blocks_straight',
          label: 'Bloques técnicos frescos + series rectas controladas',
          description:
            'Primero isométricos/skills con SNC fresco y descansos largos; luego negativos, dinámicos y fuerza accesoria.',
        }
      : params.disciplineId === 'strength' || params.disciplineId === 'weighted_calisthenics'
      ? {
          id: 'straight_top_backoff',
          label: 'Series rectas con top-set / back-off controlados',
          description:
            'Prioriza calidad neural y velocidad de ejecución con descansos completos en los levantamientos base.',
        }
      : params.disciplineId === 'conditioning' || params.disciplineId === 'endurance'
      ? {
          id: 'intervals_density',
          label: 'Bloques de densidad controlada e intervalos',
          description:
            'Gestiona trabajo/descanso medido para sostener potencia aeróbica o umbral sin degradar técnica.',
        }
      : {
          id: 'straight_double_progression',
          label: 'Series rectas progresivas + accesorios selectivos',
          description:
            'Doble progresión en compuestos y uso opcional de técnicas de intensificación solo en accesorios.',
        };

  return {
    weeklySplit: {
      id: params.methodologyId || 'auto_split',
      label: splitLabel,
      description: `Organiza cómo se reparten los grupos y patrones a lo largo de ${params.daysPerWeek} días/semana.`,
    },
    executionMethodology,
    periodizationModel: {
      id: params.model,
      label: MODEL_LABELS[params.model],
      description: 'Define cómo evolucionan volumen, intensidad y descargas semana a semana.',
    },
  };
}

export function buildPeriodizationPlan(params: {
  disciplineId: EngineDisciplineId;
  subTrack?: string;
  objectiveId: string;
  model?: PeriodizationModelId;
  methodologyId?: string;
  methodologyLabel?: string;
  level: FitnessLevel;
  daysPerWeek: number;
  assessment: InitialCapacityAssessment;
  prerequisiteCheck: PrerequisiteCheckResult;
  volumePrescription: VolumeIntensityPrescription;
}): PeriodizationPlan {
  const discipline = getEngineDiscipline(params.disciplineId);
  const objective = getObjectiveById(params.objectiveId);
  const model =
    params.model ||
    objective?.recommendedPeriodization ||
    discipline.defaultPeriodization;

  const deload = params.assessment.fatigueStatus === 'fatigued';
  const mesocyclePhase: RoutinePhase = deload
    ? 'descarga'
    : params.level === 'beginner' ||
      !params.prerequisiteCheck.allowedTargetSkill ||
      params.assessment.limitations.length > 0
    ? 'adaptacion'
    : 'acumulacion';

  const durationWeeks =
    deload
      ? 1
      : model === 'block'
      ? 6
      : model === 'skill_specific'
      ? 6
      : params.level === 'beginner'
      ? 4
      : 6;

  let blockGoal = `Consolidar ${objective?.shortLabel || discipline.label} mediante estímulo dosificado a ${params.daysPerWeek} días/semana.`;
  if (deload) {
    blockGoal =
      'Semana de descarga activa: disipar fatiga acumulada (-35 a -40% volumen) preservando calidad técnica.';
  } else if (!params.prerequisiteCheck.allowedTargetSkill && params.prerequisiteCheck.assignedStepName) {
    blockGoal = `Construir los prerrequisitos faltantes mediante ${params.prerequisiteCheck.assignedStepName} antes de escalar a la habilidad objetivo.`;
  }

  const intensityDistribution =
    model === 'undulating'
      ? `Ondulación entre sesiones pesadas/técnicas (RIR ${params.volumePrescription.targetRir}) y sesiones de volumen moderado (RIR 1–2).`
      : model === 'weekly_undulating'
      ? 'Ondulación semanal rotando acumulación (RPE 7.5–8), intensificación (RPE 8–8.5) y realización controlada.'
      : model === 'block'
      ? 'Semanas 1–3 Acumulación (RPE 7–8, 72–80%), Semanas 4–5 Intensificación (RPE 8–9, 82–90%), Semana 6 Descarga/Testeo.'
      : model === 'conjugated'
      ? 'Días diferenciados: esfuerzo máximo/técnico, día dinámico de velocidad y días complementarios sin solapamiento.'
      : model === 'autoregulated'
      ? 'Intensidad autorregulada por RIR/RPE y fatiga percibida al inicio de cada sesión.'
      : model === 'skill_specific'
      ? 'Exposición isométrica/técnica submáxima (RIR 1–2s reserva) en primer bloque fresco, seguida de fuerza básica y salud tendinosa.'
      : `Incremento gradual semanal de carga o tiempo bajo tensión manteniendo RIR ${params.volumePrescription.targetRir}–3.`;

  const volumeDistribution =
    params.disciplineId === 'hypertrophy'
      ? `Volumen distribuido en ${params.daysPerWeek} sesiones buscando frecuencia >=2x en grupos prioritarios sin acumular series basura en un solo día.`
      : params.disciplineId === 'weighted_calisthenics'
      ? `${params.volumePrescription.primarySetsPerExercise} series efectivas en movimientos lastrados principales + ${params.volumePrescription.accessorySetsPerExercise} series de soporte escapular/brazo.`
      : params.disciplineId === 'calisthenics' || params.disciplineId === 'gymnastics'
      ? 'Volumen bajo-moderado en isométricos de alta demanda neural y volumen controlado en preparación articular/básicos.'
      : 'Volumen repartido evitando juntar dos sesiones de alta fatiga neuromuscular consecutivas.';

  const plannedProgression =
    params.disciplineId === 'calisthenics' && params.subTrack === 'skills'
      ? 'Progresión doble conservadora: consolidar +2–3s limpios por serie o +1 rep estricta durante 2 sesiones antes de cambiar de palanca.'
      : params.disciplineId === 'weighted_calisthenics' || params.disciplineId === 'strength'
      ? 'Añadir +1.25–2.5 kg o +1 rep limpia cuando todas las series objetivo se completen <= RPE 8.'
      : 'Doble progresión: completar el límite superior de repeticiones con técnica limpia en 2 sesiones y subir carga +2–5%.';

  const deloadCriteria =
    'Aplicar descarga (reducir 35–40% de series y bajar RPE 1.5 puntos) cada 4–6 semanas o si se detectan >=2 sesiones consecutivas con caída >=8% o sensación "fatigado".';

  const evaluationCriteria =
    params.disciplineId === 'calisthenics' || params.disciplineId === 'gymnastics'
      ? 'Calidad de línea corporal (codos rectos, escápula activa, retroversión), segundos sostenidos limpios y ausencia de dolor articular.'
      : 'Evolución de 1RM estimado, repeticiones efectivas, RPE ejecutado vs objetivo y adherencia semanal real.';

  const advancementOrModificationConditions =
    'Avanzar de fase solo al cumplir los hitos mínimos durante >=2 semanas estables. Modificar o regresar de palanca ante estancamiento >=14 días o sobrecarga tendinosa.';

  const weeklySchedule = buildWeeklyExecutionSchedule({
    model,
    durationWeeks,
    initialPhase: mesocyclePhase,
    baseTargetRir: params.volumePrescription.targetRir,
    disciplineId: params.disciplineId,
  });

  const threeLayers = resolveThreeLayerArchitecture({
    disciplineId: params.disciplineId,
    methodologyId: params.methodologyId,
    methodologyLabel: params.methodologyLabel,
    daysPerWeek: params.daysPerWeek,
    model,
  });

  return {
    model,
    modelLabel: MODEL_LABELS[model],
    macrocycleLabel: `Macrociclo ${discipline.label}`,
    mesocyclePhase,
    microcycleStructure: `${params.daysPerWeek} días diferenciados / semana`,
    blockGoal,
    durationWeeks,
    priorityCapacities: [
      ...discipline.primaryCapacities.slice(0, 2),
      ...(params.assessment.priorityMuscles?.length
        ? [`Prioridad muscular: ${params.assessment.priorityMuscles.join(', ')}`]
        : []),
    ],
    intensityDistribution,
    volumeDistribution,
    plannedProgression,
    deloadCriteria,
    evaluationCriteria,
    advancementOrModificationConditions,
    weeklyMuscleVolumeTarget: params.volumePrescription.weeklySetsPerMuscle,
    weeklySchedule,
    threeLayers,
  };
}

