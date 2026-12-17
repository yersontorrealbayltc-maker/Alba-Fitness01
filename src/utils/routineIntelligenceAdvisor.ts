import type { FitnessLevel, RoutineDiscipline, RoutineFocus } from '../types';
import {
  INTENSIFICATION_TECHNIQUES,
  isTechniqueAllowedForLevel,
  normalizeTechniqueId,
} from '../trainingEngine/intensificationTechniques';

export interface RoutineAdvisorExerciseInput {
  id: string;
  name: string;
  muscleGroup: string;
  sets: number;
  repRange: string;
  restSeconds: number;
  techniqueId?: string;
  tempo?: string;
  loadType?: string;
}

export interface RoutineAdvisorInput {
  exercises: RoutineAdvisorExerciseInput[];
  level: FitnessLevel;
  focus: RoutineFocus;
  discipline: RoutineDiscipline;
  daysPerWeek: number;
  targetMinutes: number;
  currentMethodologyId?: string;
}

export interface MethodologyRecommendation {
  methodologyId: string;
  label: string;
  reason: string;
  idealDaysRange: string;
  confidence: 'alta' | 'media';
  alternatives: Array<{
    methodologyId: string;
    label: string;
    reason: string;
  }>;
}

export interface RoutineAuditWarning {
  id: string;
  severity: 'warning' | 'info';
  category: 'volume' | 'balance' | 'fatigue' | 'techniques' | 'duration';
  title: string;
  detail: string;
}

export interface SmartExercisePrescription {
  exerciseId: string;
  recommendedSets: number;
  recommendedRepRange: string;
  recommendedRpe: number;
  recommendedRir: number;
  recommendedRestSeconds: number;
  recommendedTempo: string;
  recommendedTechniqueId: string;
}

export interface RoutineIntelligenceReport {
  methodology: MethodologyRecommendation;
  estimatedMinutes: number;
  totalSets: number;
  patternBalance: {
    pushSets: number;
    pullSets: number;
    lowerSets: number;
    coreSets: number;
  };
  warnings: RoutineAuditWarning[];
  prescriptions: SmartExercisePrescription[];
  overallScoreLabel: string;
}

const PUSH_REGEX = /\b(press|flexi[oó]n|fondo|dip|elevaci[oó]n|extensi[oó]n de tr[ií]ceps|cruce|apertura|planche|handstand|pino|hspu)\b/i;
const PULL_REGEX = /\b(remo|jal[oó]n|dominada|pull[- ]?up|chin[- ]?up|face pull|curl|front lever|muscle up|pullover|peso muerto|hip hinge)\b/i;
const LOWER_REGEX = /\b(sentadilla|squat|prensa|zancada|b[uú]lgara|femoral|cu[aá]driceps|gemelo|pantorrilla|hip thrust|peso muerto|rdl|gl[uú]teo)\b/i;
const CORE_REGEX = /\b(plancha|hollow|l-sit|v-sit|dragon flag|ab|core|crunch|rueda abdominal|pallof)\b/i;
const COMPOUND_HEAVY_REGEX = /\b(sentadilla|squat|peso muerto|deadlift|press de banca|bench|press militar|dominada|fondo|remo con barra|front lever|planche|muscle up|hack squat|prensa)\b/i;

function classifyPattern(ex: RoutineAdvisorExerciseInput): 'push' | 'pull' | 'lower' | 'core' {
  const m = (ex.muscleGroup || '').toLowerCase();
  const n = (ex.name || '').toLowerCase();
  if (m.includes('pierna') || m.includes('glúteo') || m.includes('gluteo') || LOWER_REGEX.test(n)) {
    return 'lower';
  }
  if (m.includes('core') || m.includes('abdomen') || CORE_REGEX.test(n)) {
    return 'core';
  }
  if (m.includes('espalda') || PULL_REGEX.test(n)) {
    return 'pull';
  }
  if (m.includes('pecho') || m.includes('hombro') || PUSH_REGEX.test(n)) {
    return 'push';
  }
  return 'push';
}

function estimateMinutesFromExercises(exercises: RoutineAdvisorExerciseInput[]): number {
  if (exercises.length === 0) return 0;
  const totalSec = exercises.reduce((acc, ex) => {
    const sets = Math.max(1, Number(ex.sets) || 1);
    const workPerSetSec = 42;
    const restSec = Math.max(20, Number(ex.restSeconds) || 90);
    return acc + sets * (workPerSetSec + restSec);
  }, 300); // 5 min warm-up buffer
  return Math.max(10, Math.round(totalSec / 60));
}

export function recommendRoutineMethodology(
  input: Pick<RoutineAdvisorInput, 'daysPerWeek' | 'focus' | 'discipline' | 'level' | 'exercises'>
): MethodologyRecommendation {
  const days = Math.max(1, Math.min(7, Math.round(input.daysPerWeek || 3)));
  const muscles = new Set(input.exercises.map((e) => (e.muscleGroup || '').toLowerCase()));
  const hasUpperAndLower =
    Array.from(muscles).some((m) => m.includes('pierna')) &&
    Array.from(muscles).some((m) => m.includes('pecho') || m.includes('espalda') || m.includes('hombro'));

  if (input.focus === 'strength' && days >= 3 && input.level !== 'beginner') {
    return {
      methodologyId: 'dup',
      label: 'DUP (Ondulante Diaria)',
      reason: `Con ${days} días/semana y objetivo de fuerza en nivel ${input.level === 'advanced' ? 'avanzado' : 'intermedio'}, alternar días pesados y técnicos acelera ganancias de fuerza sin saturar el SNC.`,
      idealDaysRange: '3–5 días/sem',
      confidence: 'alta',
      alternatives: [
        {
          methodologyId: 'upper_lower',
          label: 'Torso / Pierna',
          reason: 'Reparte la fatiga axial manteniendo frecuencia 2 en básicos.',
        },
        {
          methodologyId: 'phul',
          label: 'PHUL (Fuerza + Hipertrofia)',
          reason: 'Combina 2 días de fuerza pesada con 2 días de volumen muscular.',
        },
      ],
    };
  }

  if (days <= 3 || (hasUpperAndLower && days <= 3)) {
    return {
      methodologyId: 'full_body',
      label: 'Full Body',
      reason: `Para ${days} día${days === 1 ? '' : 's'}/semana, Full Body garantiza estimular cada grupo muscular con alta frecuencia y máxima recuperación entre sesiones.`,
      idealDaysRange: '2–3 días/sem',
      confidence: 'alta',
      alternatives: [
        {
          methodologyId: 'upper_lower',
          label: 'Torso / Pierna',
          reason: 'Útil si prefieres sesiones separadas de tren superior e inferior.',
        },
        {
          methodologyId: 'linear',
          label: 'Progresión Lineal',
          reason: 'Simple y directa para consolidar cargas semana a semana.',
        },
      ],
    };
  }

  if (days === 4) {
    if (
      input.focus === 'strength' ||
      input.discipline === 'strength' ||
      input.discipline === 'weighted_calisthenics'
    ) {
      return {
        methodologyId: 'phul',
        label: 'PHUL (Fuerza + Hipertrofia)',
        reason: '4 días/semana es el punto óptimo para PHUL: dos sesiones orientadas a fuerza máxima y dos orientadas a hipertrofia.',
        idealDaysRange: '4 días/sem',
        confidence: 'alta',
        alternatives: [
          {
            methodologyId: 'upper_lower',
            label: 'Torso / Pierna',
            reason: 'Distribución simétrica con recuperación predecible.',
          },
          {
            methodologyId: 'dup',
            label: 'DUP (Ondulante)',
            reason: 'Alterna rangos de repeticiones a lo largo de la semana.',
          },
        ],
      };
    }

    return {
      methodologyId: 'upper_lower',
      label: 'Torso / Pierna',
      reason: 'Con 4 días/semana, Torso/Pierna logra frecuencia 2 en todos los grupos musculares equilibrando volumen y recuperación.',
      idealDaysRange: '4 días/sem',
      confidence: 'alta',
      alternatives: [
        {
          methodologyId: 'phul',
          label: 'PHUL (Fuerza + Hipertrofia)',
          reason: 'Ideal si quieres añadir días dedicados a fuerza pesada.',
        },
        {
          methodologyId: 'ppl',
          label: 'Push / Pull / Legs (PPL)',
          reason: 'Divide los patrones de empuje, tracción y pierna.',
        },
      ],
    };
  }

  if (days === 5) {
    return {
      methodologyId: input.level === 'advanced' ? 'phat' : 'ppl',
      label: input.level === 'advanced' ? 'PHAT (Fuerza + Hipertrofia 5d)' : 'Push / Pull / Legs + Torso/Pierna',
      reason:
        input.level === 'advanced'
          ? 'Con 5 días y nivel avanzado, PHAT combina días de potencia neuromuscular con días de hipertrofia dirigida.'
          : 'Con 5 días/semana, dividir por patrones PPL permite acumular volumen efectivo sin solapar fatiga local.',
      idealDaysRange: '5 días/sem',
      confidence: 'alta',
      alternatives: [
        {
          methodologyId: 'upper_lower',
          label: 'Torso / Pierna + Especialización',
          reason: 'Permite añadir un 5.º día enfocado en grupos rezagados o skills.',
        },
        {
          methodologyId: 'arnold_split',
          label: 'Arnold Split',
          reason: 'Alta densidad en pecho/espalda, hombros/brazos y piernas.',
        },
      ],
    };
  }

  return {
    methodologyId: 'ppl',
    label: 'Push / Pull / Legs (PPL x2)',
    reason: `Con ${days} días/semana, PPL x2 ofrece frecuencia 2 real separando empuje, tracción y piernas con excelente recuperación local.`,
    idealDaysRange: '5–6 días/sem',
    confidence: 'alta',
    alternatives: [
      {
        methodologyId: 'arnold_split',
        label: 'Arnold Split (6d)',
        reason: 'Especialización clásica en antagonistas para atletas con alta capacidad de recuperación.',
      },
      {
        methodologyId: 'dup',
        label: 'DUP (Ondulante)',
        reason: 'Modula intensidad pesada/media/ligera para evitar sobreentrenamiento.',
      },
    ],
  };
}

export function buildSmartPrescriptions(
  input: Pick<RoutineAdvisorInput, 'exercises' | 'focus' | 'level'>
): SmartExercisePrescription[] {
  return input.exercises.map((ex, idx) => {
    const isCompound = COMPOUND_HEAVY_REGEX.test(ex.name);
    const isFirstTier = idx < 2 && isCompound;

    if (input.focus === 'strength') {
      return {
        exerciseId: ex.id,
        recommendedSets: isFirstTier ? 4 : 3,
        recommendedRepRange: isFirstTier ? '3-5' : '6-8',
        recommendedRpe: isFirstTier ? 8.5 : 8,
        recommendedRir: isFirstTier ? 1.5 : 2,
        recommendedRestSeconds: isFirstTier ? 180 : 120,
        recommendedTempo: isFirstTier ? '2-1-X-0' : '2-0-1-0',
        recommendedTechniqueId: 'straight',
      };
    }

    if (input.focus === 'cardio' || input.focus === 'mobility') {
      return {
        exerciseId: ex.id,
        recommendedSets: 3,
        recommendedRepRange: '12-15',
        recommendedRpe: 7,
        recommendedRir: 3,
        recommendedRestSeconds: 45,
        recommendedTempo: '2-1-2-0',
        recommendedTechniqueId: 'straight',
      };
    }

    // Hypertrophy / Fullbody default
    const baseSets = input.level === 'beginner' ? 3 : isFirstTier ? 4 : 3;
    return {
      exerciseId: ex.id,
      recommendedSets: baseSets,
      recommendedRepRange: isCompound ? '6-10' : '10-15',
      recommendedRpe: input.level === 'beginner' ? 7.5 : 8.5,
      recommendedRir: input.level === 'beginner' ? 2.5 : 1.5,
      recommendedRestSeconds: isCompound ? 120 : 75,
      recommendedTempo: isCompound ? '3-0-1-0' : '2-1-1-1',
      recommendedTechniqueId: 'straight',
    };
  });
}

export function analyzeRoutineWithAlbaIntelligence(
  input: RoutineAdvisorInput
): RoutineIntelligenceReport {
  const methodology = recommendRoutineMethodology(input);
  const prescriptions = buildSmartPrescriptions(input);
  const estimatedMinutes = estimateMinutesFromExercises(input.exercises);
  const totalSets = input.exercises.reduce((s, e) => s + Math.max(1, Number(e.sets) || 1), 0);

  const patternBalance = { pushSets: 0, pullSets: 0, lowerSets: 0, coreSets: 0 };
  let heavyCompoundCount = 0;
  let highIntensityTechCount = 0;
  const disallowedTechniques: string[] = [];

  for (const ex of input.exercises) {
    const sets = Math.max(1, Number(ex.sets) || 1);
    const pat = classifyPattern(ex);
    if (pat === 'push') patternBalance.pushSets += sets;
    else if (pat === 'pull') patternBalance.pullSets += sets;
    else if (pat === 'lower') patternBalance.lowerSets += sets;
    else patternBalance.coreSets += sets;

    if (COMPOUND_HEAVY_REGEX.test(ex.name)) heavyCompoundCount += 1;

    const techId = normalizeTechniqueId(ex.techniqueId || 'straight');
    if (techId !== 'straight') {
      highIntensityTechCount += 1;
      if (!isTechniqueAllowedForLevel(techId, input.level)) {
        const meta = INTENSIFICATION_TECHNIQUES[techId];
        disallowedTechniques.push(`${ex.name} (${meta?.label || techId})`);
      }
    }
  }

  const warnings: RoutineAuditWarning[] = [];

  // 1. Volume check by athlete level
  const maxRecommendedSessionSets =
    input.level === 'beginner' ? 16 : input.level === 'intermediate' ? 22 : 28;
  if (totalSets > maxRecommendedSessionSets) {
    warnings.push({
      id: 'warn-excess-volume',
      severity: 'warning',
      category: 'volume',
      title: `Volumen alto para nivel ${input.level === 'beginner' ? 'principiante' : input.level === 'intermediate' ? 'intermedio' : 'avanzado'}`,
      detail: `Has acumulado ${totalSets} series en una sesión (rango óptimo sugerido ≤ ${maxRecommendedSessionSets}). Considera dividir en dos días o recortar series accesorias.`,
    });
  }

  // 2. Push/Pull pattern imbalance
  if (
    patternBalance.pushSets >= 6 &&
    patternBalance.pullSets === 0 &&
    input.exercises.length >= 3 &&
    input.focus !== 'cardio'
  ) {
    warnings.push({
      id: 'warn-push-no-pull',
      severity: 'info',
      category: 'balance',
      title: 'Sin tracción en esta sesión',
      detail: `Tienes ${patternBalance.pushSets} series de empuje y 0 de tracción. Si es una sesión dedicada de empuje (Push), asegúrate de equilibrarlo en tu día de tracción (Pull).`,
    });
  } else if (
    patternBalance.pushSets > 0 &&
    patternBalance.pullSets > 0 &&
    patternBalance.pushSets > patternBalance.pullSets * 2
  ) {
    warnings.push({
      id: 'warn-push-pull-ratio',
      severity: 'warning',
      category: 'balance',
      title: 'Desequilibrio empuje vs. tracción',
      detail: `Empuje (${patternBalance.pushSets} series) duplica a tracción (${patternBalance.pullSets} series). Añadir un remo o face pull protege la salud del hombro.`,
    });
  }

  // 3. Fatigue overlap (too many heavy compounds in one session)
  if (heavyCompoundCount >= 5) {
    warnings.push({
      id: 'warn-fatigue-overlap',
      severity: 'warning',
      category: 'fatigue',
      title: 'Solapamiento alto de fatiga neuromuscular',
      detail: `Has incluido ${heavyCompoundCount} ejercicios compuestos pesados en la misma sesión. Mantén 2–4 principales y usa accesorios guiados para el resto.`,
    });
  }

  // 4. Intensification techniques check
  if (disallowedTechniques.length > 0) {
    warnings.push({
      id: 'warn-tech-level',
      severity: 'warning',
      category: 'techniques',
      title: 'Técnicas de intensificación no recomendadas para tu nivel',
      detail: `Revisa: ${disallowedTechniques.join(', ')}. En tu nivel actual las series rectas progresivas generan mejores ganancias con menos riesgo.`,
    });
  } else if (highIntensityTechCount >= 3) {
    warnings.push({
      id: 'warn-tech-density',
      severity: 'warning',
      category: 'techniques',
      title: 'Demasiadas técnicas de intensificación en una sesión',
      detail: `Usar ${highIntensityTechCount} técnicas intensificadoras dispara la fatiga residual. Limítalas a 1–2 ejercicios aislados al final de la sesión.`,
    });
  }

  // 5. Duration vs target time
  const safeTargetMin = Math.max(20, Number(input.targetMinutes) || 60);
  if (input.exercises.length > 0 && estimatedMinutes > safeTargetMin + 12) {
    warnings.push({
      id: 'warn-duration-exceeded',
      severity: 'warning',
      category: 'duration',
      title: 'Duración estimada superior a tu tiempo disponible',
      detail: `Esta sesión estima ~${estimatedMinutes} min frente a tu objetivo de ${safeTargetMin} min. Reduce 1 ejercicio o agrupa accesorios en superserie antagonista.`,
    });
  }

  const warningCount = warnings.filter((w) => w.severity === 'warning').length;
  const overallScoreLabel =
    input.exercises.length === 0
      ? 'Añade ejercicios para analizar la sesión'
      : warningCount === 0
      ? 'Estructura equilibrada y lista para progresar'
      : warningCount === 1
      ? 'Buena base con 1 ajuste recomendado'
      : `${warningCount} ajustes recomendados antes de guardar`;

  return {
    methodology,
    estimatedMinutes,
    totalSets,
    patternBalance,
    warnings,
    prescriptions,
    overallScoreLabel,
  };
}
