import {
  ExerciseDifficulty,
  findExerciseCatalogEntry,
  MovementDiagramType,
  MovementPhases,
} from '../data/exerciseCatalog';
import {
  getEngineExerciseById,
  getEngineExerciseByName,
} from '../trainingEngine/exercisesCatalog';
import { EQUIPMENT_LABELS } from '../trainingEngine/disciplines';
import type {
  EngineExerciseEntry,
  ExerciseMediaMetadata,
  ExerciseQualityTag,
  ExerciseSchematicPattern,
  ExerciseVisual2DMetadata,
} from '../trainingEngine/types';
import { resolveExerciseVisual2D } from './exerciseVisual2DRegistry';
import {
  interpretWrittenTechnique,
  validatePatternCoherence,
  type BiomechanicalCoherenceReport,
  type InterpretedBiomechanics,
} from './biomechanicalTechniqueInterpreter';
import {
  resolveBiomechanicalBrainSpec,
  type BiomechanicalExerciseSpec,
} from './biomechanicalBrain';

export type { MovementDiagramType, MovementPhases };

export interface ExerciseMovementGuide {
  id?: string;
  verified: boolean;
  patternName: string;
  diagramType: MovementDiagramType;
  schematicPattern?: ExerciseSchematicPattern;
  visual2D: ExerciseVisual2DMetadata;
  biomechanics: InterpretedBiomechanics;
  brainSpec: BiomechanicalExerciseSpec;
  coherence: BiomechanicalCoherenceReport;
  equipmentLabel: string;
  difficulty: ExerciseDifficulty;
  primaryMusclesList: string[];
  secondaryMusclesList: string[];
  targetMuscles: string;
  primaryMuscles: string;
  stabilizerMuscles: string;
  setup: string;
  gripPlacement: string;
  phases: MovementPhases;
  steps: string[];
  breathing: string;
  mistakes: string[];
  commonMistake?: string;
  jointSafetyCues: string[];
  technicalCues: string[];
  progressions: string[];
  regressions: string[];
  sourceAttribution: string;
  media?: ExerciseMediaMetadata;
  requiresSupervision?: boolean;
  safetyWarning?: string;
  qualities?: ExerciseQualityTag[];
  sports?: string[];
}

function mapDifficulty(diff: EngineExerciseEntry['difficulty']): ExerciseDifficulty {
  if (diff === 'beginner') return 'principiante';
  if (diff === 'advanced') return 'avanzado';
  return 'intermedio';
}

function resolveDiagramTypeFromEngineEntry(entry: EngineExerciseEntry): MovementDiagramType {
  const nameLower = entry.name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (nameLower.includes('planche')) return 'planche';
  if (nameLower.includes('front lever')) return 'front_lever';
  if (nameLower.includes('back lever') || nameLower.includes('skin the cat')) return 'back_lever';
  if (nameLower.includes('muscle-up') || nameLower.includes('muscle up')) return 'muscle_up';
  if (nameLower.includes('handstand') || nameLower.includes('pino') || nameLower.includes('vertical de manos')) {
    return nameLower.includes('hspu') || nameLower.includes('push') ? 'pike_pushup' : 'handstand';
  }
  if (nameLower.includes('l-sit') || nameLower.includes('v-sit')) return 'l_sit';
  if (nameLower.includes('hollow')) return 'hollow_hold';
  if (nameLower.includes('anillas') && nameLower.includes('soporte')) return 'ring_support';
  if (/\bkip\b/.test(nameLower)) return 'tap_swing';
  if (nameLower.includes('pallof')) return 'pallof_press';
  if (nameLower.includes('swing con kettlebell')) return 'kettlebell_swing';
  if (nameLower.includes('curl femoral') || nameLower.includes('nordic') || nameLower.includes('nordico')) return 'leg_curl';
  if (nameLower.includes('curl ') && !nameLower.includes('femoral')) return 'bicep_curl';
  if (nameLower.includes('triceps') || nameLower.includes('frances')) return 'triceps_pushdown';
  if (nameLower.includes('elevaciones laterales') || nameLower.includes('pajaros')) return 'lateral_raise';
  if (nameLower.includes('jalon')) return 'pulldown_machine';
  if (nameLower.includes('zanetti')) return 'zanetti_lift';

  switch (entry.schematicPattern) {
    case 'squat':
      return 'squat';
    case 'lunge':
      return 'lunge';
    case 'bench_press':
      return 'bench_press';
    case 'pushup':
      return 'pushup';
    case 'dip_bars':
      return 'dip_bars';
    case 'deadlift_hinge':
      return 'deadlift_hinge';
    case 'row_pull':
      return 'row_pull';
    case 'pullup_bar':
      return 'pullup_bar';
    case 'overhead_press':
      return 'overhead_press';
    case 'plank_core':
      return 'plank_core';
    case 'handstand':
      return 'handstand';
    case 'cardio_run':
      return nameLower.includes('sprint') || nameLower.includes('shuttle') || nameLower.includes('agilidad')
        ? 'lunge'
        : 'cardio_erg';
    case 'jump_plyo':
      return nameLower.includes('split') || nameLower.includes('bounds') || nameLower.includes('skater')
        ? 'lunge'
        : 'squat';
    case 'olympic_lift':
      return nameLower.includes('envion') || nameLower.includes('thruster') || nameLower.includes('overhead')
        ? 'overhead_press'
        : 'deadlift_hinge';
    case 'mobility':
      if (nameLower.includes('muneca')) return 'wrist_prep';
      if (nameLower.includes('cadera') || nameLower.includes('split') || nameLower.includes('tobillo')) {
        return 'splits_pancake';
      }
      return 'shoulder_flexion';
    default:
      if (entry.muscleGroup === 'Piernas') return 'squat';
      if (entry.muscleGroup === 'Pecho') return 'pushup';
      if (entry.muscleGroup === 'Espalda') return 'row_pull';
      if (entry.muscleGroup === 'Hombros') return 'overhead_press';
      if (entry.muscleGroup === 'Core') return 'plank_core';
      return 'cardio_erg';
  }
}

function buildStepsFromEngineEntry(entry: EngineExerciseEntry): string[] {
  const baseCues = entry.cues.map((c) => c.trim()).filter(Boolean);
  const steps = [...baseCues];
  if (entry.movementIntent && steps.length < 3) {
    steps.push(entry.movementIntent);
  }
  const fallbackPool = [
    'Estabiliza tronco, escápulas y respiración antes de comenzar.',
    'Controla la trayectoria completa sin impulsos ni rebotes.',
    'Detén la serie si pierdes alineación técnica limpia.',
  ];
  for (const extra of fallbackPool) {
    if (steps.length >= 3) break;
    if (!steps.some((s) => s.toLowerCase() === extra.toLowerCase())) {
      steps.push(extra);
    }
  }
  return steps.slice(0, 4);
}

function buildMistakesFromEngineEntry(entry: EngineExerciseEntry): string[] {
  const primaryMistake =
    entry.commonMistake?.trim() ||
    'Perder la alineación postural o usar impulso excesivo durante el recorrido.';
  const genericExtras = [
    'Aumentar carga o dificultad antes de consolidar técnica limpia.',
    'Acortar el recorrido útil por fatiga o prisa en las repeticiones.',
    'Ignorar molestias articulares agudas en hombro, codo, muñeca o lumbar.',
  ];
  const out = [primaryMistake];
  for (const m of genericExtras) {
    if (out.length >= 3) break;
    if (m.toLowerCase() !== primaryMistake.toLowerCase()) out.push(m);
  }
  return out;
}

function finalizeGuideWithBiomechanics(
  exerciseName: string,
  base: Omit<ExerciseMovementGuide, 'biomechanics' | 'brainSpec' | 'coherence'>
): ExerciseMovementGuide {
  const techniqueInput = {
    exerciseId: base.id,
    exerciseName,
    patternName: base.patternName,
    equipmentLabel: base.equipmentLabel,
    setup: base.setup,
    gripPlacement: base.gripPlacement,
    phases: base.phases,
    steps: base.steps,
    technicalCues: base.technicalCues,
    breathing: base.breathing,
  };
  const biomechanics = interpretWrittenTechnique(techniqueInput);
  const brainSpec = resolveBiomechanicalBrainSpec(techniqueInput, biomechanics);

  let chosenPattern = base.schematicPattern;
  let coherence = validatePatternCoherence(biomechanics, chosenPattern);

  // Anti-contradiction self-healing: if a legacy pattern contradicts the written technique,
  // adopt the interpreter's coherent recommendedPattern (or defer to live kinematic 2D synthesis).
  if (chosenPattern && !coherence.coherent && biomechanics.confidence >= 0.55) {
    if (biomechanics.recommendedPattern) {
      const altCoherence = validatePatternCoherence(biomechanics, biomechanics.recommendedPattern);
      if (altCoherence.coherent) {
        chosenPattern = biomechanics.recommendedPattern;
        coherence = altCoherence;
      } else {
        chosenPattern = undefined;
      }
    } else {
      chosenPattern = undefined;
    }
  }

  return {
    ...base,
    schematicPattern: chosenPattern,
    biomechanics,
    brainSpec,
    coherence,
  };
}

export function getExerciseMovementGuide(
  exerciseName: string,
  muscleGroup = '',
  exerciseId?: string
): ExerciseMovementGuide {
  const engineEntry =
    (exerciseId ? getEngineExerciseById(exerciseId) : undefined) ||
    getEngineExerciseById(exerciseName) ||
    getEngineExerciseByName(exerciseName);
  const catalogEntry =
    (exerciseId ? findExerciseCatalogEntry(exerciseId) : undefined) ||
    findExerciseCatalogEntry(exerciseName);

  const canonicalVisualId = engineEntry?.id || catalogEntry?.id || exerciseId;
  const visual2D = resolveExerciseVisual2D(exerciseName, canonicalVisualId);

  if (catalogEntry) {
    const resolvedProg = engineEntry?.progressionOf
      ? getEngineExerciseById(engineEntry.progressionOf)?.name
      : undefined;
    const resolvedReg = engineEntry?.regressionOf
      ? getEngineExerciseById(engineEntry.regressionOf)?.name
      : undefined;

    return finalizeGuideWithBiomechanics(exerciseName, {
      id: engineEntry?.id || catalogEntry.id,
      verified: catalogEntry.verified,
      patternName: catalogEntry.patternName,
      diagramType: catalogEntry.diagramType,
      schematicPattern: visual2D.pattern,
      visual2D,
      equipmentLabel: catalogEntry.equipmentLabel,
      difficulty: catalogEntry.difficulty,
      primaryMusclesList: catalogEntry.primaryMusclesList,
      secondaryMusclesList: catalogEntry.secondaryMusclesList,
      targetMuscles: catalogEntry.targetMuscles,
      primaryMuscles: catalogEntry.primaryMuscles,
      stabilizerMuscles: catalogEntry.stabilizerMuscles,
      setup: catalogEntry.setup,
      gripPlacement: catalogEntry.gripPlacement,
      phases: catalogEntry.phases,
      steps: catalogEntry.steps.slice(0, 4),
      breathing: catalogEntry.breathing,
      mistakes: catalogEntry.mistakes,
      commonMistake: engineEntry?.commonMistake || catalogEntry.mistakes[0],
      jointSafetyCues: catalogEntry.jointSafetyCues,
      technicalCues: catalogEntry.technicalCues,
      progressions: resolvedProg
        ? [resolvedProg, ...catalogEntry.progressions.filter((p) => p !== resolvedProg)]
        : catalogEntry.progressions,
      regressions: resolvedReg
        ? [resolvedReg, ...catalogEntry.regressions.filter((r) => r !== resolvedReg)]
        : catalogEntry.regressions,
      sourceAttribution: catalogEntry.sourceAttribution,
      media: engineEntry?.media || { imageUrl: '', videoUrl: '', source: '', license: '' },
      requiresSupervision: engineEntry?.requiresSupervision,
      safetyWarning: engineEntry?.safetyWarning,
      qualities: engineEntry?.qualities,
      sports: engineEntry?.sports,
    });
  }

  if (engineEntry) {
    const diagramType = resolveDiagramTypeFromEngineEntry(engineEntry);
    const equipDetail =
      engineEntry.equipmentLabelDetail ||
      engineEntry.equipmentRequired
        .map((eq) => EQUIPMENT_LABELS[eq] || eq)
        .slice(0, 2)
        .join(' · ') ||
      'Sin material específico';
    const steps = buildStepsFromEngineEntry(engineEntry);
    const mistakes = buildMistakesFromEngineEntry(engineEntry);
    const progTarget = engineEntry.progressionOf
      ? getEngineExerciseById(engineEntry.progressionOf)
      : undefined;
    const regTarget = engineEntry.regressionOf
      ? getEngineExerciseById(engineEntry.regressionOf)
      : undefined;

    return finalizeGuideWithBiomechanics(exerciseName, {
      id: engineEntry.id,
      verified: true,
      patternName: engineEntry.movementPattern,
      diagramType,
      schematicPattern: visual2D.pattern,
      visual2D,
      equipmentLabel: equipDetail,
      difficulty: mapDifficulty(engineEntry.difficulty),
      primaryMusclesList: [engineEntry.muscleGroup],
      secondaryMusclesList: [...engineEntry.secondaryMuscles],
      targetMuscles: engineEntry.targetCapability,
      primaryMuscles: `${engineEntry.muscleGroup} (${engineEntry.targetCapability})`,
      stabilizerMuscles:
        engineEntry.secondaryMuscles.length > 0
          ? engineEntry.secondaryMuscles.join(', ')
          : 'Core y estabilizadores articulares',
      setup: engineEntry.movementIntent,
      gripPlacement: `Equipamiento: ${equipDetail}. Alinea manos, pies y columna antes de iniciar.`,
      phases: {
        preparacion: steps[0] || 'Posición inicial neutra y estable.',
        excentrica: 'Controla el descenso o transición manteniendo tensión estable.',
        tensionMaxima: steps[1] || engineEntry.movementIntent,
        concentrica: steps[2] || 'Completa la fase principal con alineación limpia.',
      },
      steps,
      breathing: 'Inhala durante la preparación o descenso; exhala de forma controlada al vencer la fase de esfuerzo.',
      mistakes,
      commonMistake: mistakes[0],
      jointSafetyCues: engineEntry.safetyWarning
        ? [engineEntry.safetyWarning]
        : [
            'Detén el ejercicio ante dolor articular punzante y ajusta carga o palanca.',
          ],
      technicalCues: engineEntry.cues.slice(0, 4),
      progressions: progTarget
        ? [progTarget.name]
        : ['Consolidar rango completo limpio antes de avanzar de palanca o carga'],
      regressions: regTarget
        ? [regTarget.name]
        : ['Reducir intensidad, usar apoyo parcial o volver a variante de menor palanca'],
      sourceAttribution:
        'Guía técnica general de Alba Fitness (esquema propio; no sustituye supervisión presencial en ejercicios avanzados).',
      media: engineEntry.media || { imageUrl: '', videoUrl: '', source: '', license: '' },
      requiresSupervision: engineEntry.requiresSupervision,
      safetyWarning: engineEntry.safetyWarning,
      qualities: engineEntry.qualities,
      sports: engineEntry.sports,
    });
  }

  const groupLabel = muscleGroup.trim() || 'Grupo muscular general';
  return finalizeGuideWithBiomechanics(exerciseName, {
    verified: false,
    patternName: 'Ficha técnica personalizada',
    diagramType: 'unverified',
    schematicPattern: visual2D.pattern,
    visual2D,
    equipmentLabel: 'Ejercicio personalizado',
    difficulty: 'intermedio',
    primaryMusclesList: [groupLabel],
    secondaryMusclesList: [],
    targetMuscles: groupLabel,
    primaryMuscles: `${groupLabel} (registro personalizado)`,
    stabilizerMuscles: 'Estabilizadores articulares y faja abdominal según variante utilizada',
    setup:
      'Coloca pies, cadera y columna en posición neutra y estable antes de iniciar la serie. Ajusta carga y rango sin molestias articulares.',
    gripPlacement:
      'Sujeta o apoya el implemento manteniendo muñecas neutras, agarre simétrico y alineación directa con la línea de fuerza.',
    phases: {
      preparacion: 'Coloca la articulación en posición neutra y estabiliza el tronco antes de iniciar.',
      excentrica: 'Controla la fase de descenso durante 2–3 segundos sin pérdida postural.',
      tensionMaxima: 'Evita rebotes en el punto de máximo estiramiento o acortamiento.',
      concentrica: 'Ejecuta el esfuerzo manteniendo alineación articular limpia.',
    },
    steps: [
      'Asegura un rango de movimiento libre de dolor articular antes de sumar carga.',
      'Mantén ritmo controlado en bajada y subida sin usar impulso excesivo.',
      'Si el ejercicio corresponde a una variante del catálogo Alba Movement, explora la biblioteca para ver su ficha completa.',
    ],
    breathing: 'Inhala en la fase excéntrica o de preparación; exhala durante el esfuerzo principal.',
    mistakes: [
      'Aumentar carga antes de dominar la trayectoria estable.',
      'Forzar rangos extremos perdiendo neutralidad articular o lumbar.',
      'Acelerar la fase excéntrica usando rebotes o impulso corporal.',
    ],
    jointSafetyCues: [
      'Detén la serie si notas molestia articular punzante y reduce palanca o peso.',
    ],
    technicalCues: ['Control postural', 'Rango seguro', 'Sin rebotes'],
    progressions: ['Incrementar repeticiones limpias antes de subir carga'],
    regressions: ['Reducir carga o usar apoyo/rango parcial controlado'],
    sourceAttribution:
      'Demostración verificada pendiente en Alba Movement (ficha biomecánica orientativa sin animación automática genérica).',
    media: { imageUrl: '', videoUrl: '', source: '', license: '' },
  });
}
