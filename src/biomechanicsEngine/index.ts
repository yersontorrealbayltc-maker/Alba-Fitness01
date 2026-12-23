import { BIOMECHANICS_EXERCISE_PROFILES } from './exerciseProfiles.js';
import type {
  BiomechanicalAnalysisReport,
  ExerciseVariantBiomechanicalProfile,
  JointTorqueEstimationInput,
  JointTorqueEstimationResult,
  VariantComparisonDimension,
  VariantComparisonResult,
} from './types.js';

export * from './types.js';
export { BIOMECHANICS_EXERCISE_PROFILES };

const GRAVITY_MS2 = 9.80665;

const CALISTHENICS_LEVER_COM_RATIO: Record<
  NonNullable<JointTorqueEstimationInput['leverVariant']>,
  { label: string; comDistanceRatioOfHeight: number; assumption: string }
> = {
  tuck_planche: {
    label: 'Tuck Planche',
    comDistanceRatioOfHeight: 0.24,
    assumption: 'Aproximación antropométrica simplificada (rodillas recogidas): CoM ~0.24 × estatura desde pivote glenohumeral.',
  },
  adv_tuck_planche: {
    label: 'Advanced Tuck Planche',
    comDistanceRatioOfHeight: 0.33,
    assumption: 'Aproximación antropométrica simplificada (espalda plana, cadera extendida parcialmente): CoM ~0.33 × estatura.',
  },
  straddle_planche: {
    label: 'Straddle Planche',
    comDistanceRatioOfHeight: 0.45,
    assumption: 'Aproximación antropométrica simplificada (piernas abiertas): CoM ~0.45 × estatura desde hombro.',
  },
  full_planche: {
    label: 'Full Planche',
    comDistanceRatioOfHeight: 0.56,
    assumption: 'Aproximación antropométrica estándar (Winter/Dempster cuerpo extendido): CoM ~0.56 × estatura desde hombro.',
  },
  tuck_front_lever: {
    label: 'Tuck Front Lever',
    comDistanceRatioOfHeight: 0.25,
    assumption: 'Aproximación antropométrica simplificada (Tuck Front Lever): CoM ~0.25 × estatura desde hombro.',
  },
  straddle_front_lever: {
    label: 'Straddle Front Lever',
    comDistanceRatioOfHeight: 0.46,
    assumption: 'Aproximación antropométrica simplificada (Straddle Front Lever): CoM ~0.46 × estatura desde hombro.',
  },
  full_front_lever: {
    label: 'Full Front Lever',
    comDistanceRatioOfHeight: 0.56,
    assumption: 'Aproximación antropométrica estándar (Full Front Lever): CoM ~0.56 × estatura desde hombro.',
  },
};

function normalize(input: string): string {
  return String(input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function findBiomechanicalProfile(query: string): ExerciseVariantBiomechanicalProfile | null {
  const q = normalize(query);
  if (!q) return null;

  let best: ExerciseVariantBiomechanicalProfile | null = null;
  let bestScore = 0;

  for (const profile of BIOMECHANICS_EXERCISE_PROFILES) {
    const candidates = [profile.variantName, profile.exerciseFamily, ...profile.aliases].map(normalize);
    let score = 0;
    for (const c of candidates) {
      if (q === c) score = Math.max(score, 100);
      else if (q.includes(c)) score = Math.max(score, 70 + c.length);
      else if (c.includes(q) && q.length >= 4) score = Math.max(score, 50 + q.length);
    }
    if (score > bestScore) {
      bestScore = score;
      best = profile;
    }
  }

  return best;
}

export function getBiomechanicalProfileById(id: string): ExerciseVariantBiomechanicalProfile | undefined {
  return BIOMECHANICS_EXERCISE_PROFILES.find((p) => p.id === id);
}

export function analyzeExerciseBiomechanics(exerciseQuery: string): BiomechanicalAnalysisReport | null {
  const profile = findBiomechanicalProfile(exerciseQuery);
  if (!profile) return null;

  return {
    profile,
    precisionKind: 'qualitative_estimate',
    scientificLimitations: [
      'El perfil biomecánico describe tendencias mecánicas generales; la antropometría individual (longitud de fémures, brazos y torso) modifica los brazos de momento reales.',
      'No se reportan torques exactos en N·m salvo que el usuario aporte carga externa, longitudes segmentarias y ángulos articulares.',
      'La mayor demanda mecánica en un músculo orienta la selección de ejercicios, pero no constituye medición directa de hipertrofia.',
    ],
  };
}

export function compareExerciseVariants(
  variantQueryA: string,
  variantQueryB: string
): VariantComparisonResult | null {
  const variantA = getBiomechanicalProfileById(variantQueryA) ?? findBiomechanicalProfile(variantQueryA);
  const variantB = getBiomechanicalProfileById(variantQueryB) ?? findBiomechanicalProfile(variantQueryB);
  if (!variantA || !variantB || variantA.id === variantB.id) return null;

  const dimensions: VariantComparisonDimension[] = [
    {
      dimension: 'Brazos de momento y palanca',
      variantA: variantA.momentArmSummary,
      variantB: variantB.momentArmSummary,
      practicalTakeaway: `Elige ${variantA.variantName} si priorizas su patrón de palanca; cambia a ${variantB.variantName} cuando busques redistribuir el torque articular.`,
    },
    {
      dimension: 'Perfil de resistencia',
      variantA: `${variantA.resistanceProfile} — ${variantA.resistanceProfileExplanation}`,
      variantB: `${variantB.resistanceProfile} — ${variantB.resistanceProfileExplanation}`,
      practicalTakeaway:
        variantA.resistanceProfile !== variantB.resistanceProfile
          ? 'Ambas variantes se complementan al cargar puntos distintos de la curva fuerza-longitud.'
          : 'Comparten perfil de resistencia similar; la elección depende de estabilidad y confort articular.',
    },
    {
      dimension: 'Demanda de estabilidad',
      variantA: variantA.stabilityDemand,
      variantB: variantB.stabilityDemand,
      practicalTakeaway:
        variantA.stabilityDemand === variantB.stabilityDemand
          ? 'Exigencia de estabilidad comparable.'
          : 'La variante más estable facilita sobrecarga máxima; la menos estable aumenta control neuromuscular.',
    },
    {
      dimension: 'Fatiga local vs sistémica',
      variantA: `Local: ${variantA.localFatigue} | Sistémica: ${variantA.systemicFatigue} | Carga tendinosa: ${variantA.tendonLoadRisk}`,
      variantB: `Local: ${variantB.localFatigue} | Sistémica: ${variantB.systemicFatigue} | Carga tendinosa: ${variantB.tendonLoadRisk}`,
      practicalTakeaway:
        'En semanas con alta fatiga global, priorizar la variante con menor fatiga sistémica preserva estímulo sin sobrepasar la recuperación.',
    },
    {
      dimension: 'Torque relativo por articulación clave',
      variantA: `Hombro: ${variantA.jointTorqueProfile.shoulder}, Codo: ${variantA.jointTorqueProfile.elbow}, Columna: ${variantA.jointTorqueProfile.spine}, Cadera: ${variantA.jointTorqueProfile.hip}, Rodilla: ${variantA.jointTorqueProfile.knee}`,
      variantB: `Hombro: ${variantB.jointTorqueProfile.shoulder}, Codo: ${variantB.jointTorqueProfile.elbow}, Columna: ${variantB.jointTorqueProfile.spine}, Cadera: ${variantB.jointTorqueProfile.hip}, Rodilla: ${variantB.jointTorqueProfile.knee}`,
      practicalTakeaway:
        'Permite adaptar el ejercicio cuando existe fatiga o sensibilidad en una articulación concreta.',
    },
  ];

  const summary = `Comparativa biomecánica entre ${variantA.variantName} y ${variantB.variantName}: ${variantA.variantName} destaca por ${variantA.idealFor[0]?.toLowerCase() ?? 'su mecánica específica'}, mientras que ${variantB.variantName} destaca por ${variantB.idealFor[0]?.toLowerCase() ?? 'su distribución alternativa de torque'}.`;

  return {
    variantA,
    variantB,
    dimensions,
    summary,
    scientificCaveat:
      'Comparación basada en principios de biomecánica rígida y kinesiología (estimación cualitativa). Los torques exactos en N·m dependen de masas, ángulos y longitudes individuales.',
  };
}

/**
 * Estimates static joint torque rigorously.
 * NEVER fabricates numeric torques when required physical measurements are absent.
 */
export function estimateJointTorqueModel(input: JointTorqueEstimationInput): JointTorqueEstimationResult {
  // Case 1: Exact rigid-body static calculation when load + perpendicular moment arm (or length + angle) are supplied
  if (
    typeof input.externalLoadKg === 'number' &&
    Number.isFinite(input.externalLoadKg) &&
    input.externalLoadKg > 0
  ) {
    if (typeof input.momentArmMeters === 'number' && Number.isFinite(input.momentArmMeters) && input.momentArmMeters > 0) {
      const torque = Number((input.externalLoadKg * GRAVITY_MS2 * input.momentArmMeters).toFixed(2));
      return {
        torqueNm: torque,
        unit: 'N·m',
        precisionKind: 'exact_calculation',
        formula: 'τ = m × g × r_⊥',
        inputsUsed: {
          externalLoadKg: input.externalLoadKg,
          gravityMs2: GRAVITY_MS2,
          momentArmMeters: input.momentArmMeters,
        },
        missingInputs: [],
        assumptions: [
          'Equilibrio estático (velocidad y aceleración angulares ≈ 0).',
          'No incluye masa del segmento corporal propio ni coactivación antagonista.',
        ],
        explanation: `Con una carga de ${input.externalLoadKg} kg y un brazo de momento perpendicular de ${input.momentArmMeters} m, el torque externo estático es ${torque} N·m.`,
      };
    }

    if (
      typeof input.segmentLengthMeters === 'number' &&
      Number.isFinite(input.segmentLengthMeters) &&
      input.segmentLengthMeters > 0 &&
      typeof input.angleFromVerticalDeg === 'number' &&
      Number.isFinite(input.angleFromVerticalDeg)
    ) {
      const rad = (input.angleFromVerticalDeg * Math.PI) / 180;
      const perpendicularArm = Math.abs(input.segmentLengthMeters * Math.sin(rad));
      const torque = Number((input.externalLoadKg * GRAVITY_MS2 * perpendicularArm).toFixed(2));
      return {
        torqueNm: torque,
        unit: 'N·m',
        precisionKind: 'exact_calculation',
        formula: 'τ = m × g × L × |sin(θ)|',
        inputsUsed: {
          externalLoadKg: input.externalLoadKg,
          gravityMs2: GRAVITY_MS2,
          segmentLengthMeters: input.segmentLengthMeters,
          angleFromVerticalDeg: input.angleFromVerticalDeg,
        },
        missingInputs: [],
        assumptions: [
          'Modelo estático rígido respecto al eje articular.',
          'Ángulo θ medido desde la vertical gravitatoria (90° = brazo horizontal, torque máximo).',
        ],
        explanation: `A ${input.angleFromVerticalDeg}° desde la vertical con longitud ${input.segmentLengthMeters} m y ${input.externalLoadKg} kg, el brazo perpendicular es ${perpendicularArm.toFixed(3)} m y el torque estático es ${torque} N·m.`,
      };
    }
  }

  // Case 2: Simplified anthropometric calisthenics lever model
  if (
    input.leverVariant &&
    typeof input.bodyweightKg === 'number' &&
    input.bodyweightKg > 0 &&
    typeof input.heightCm === 'number' &&
    input.heightCm > 0
  ) {
    const spec = CALISTHENICS_LEVER_COM_RATIO[input.leverVariant];
    const heightM = input.heightCm / 100;
    const effectiveArmM = Number((heightM * spec.comDistanceRatioOfHeight).toFixed(3));
    const torque = Number((input.bodyweightKg * GRAVITY_MS2 * effectiveArmM).toFixed(1));

    return {
      torqueNm: torque,
      unit: 'N·m',
      precisionKind: 'simplified_model',
      formula: 'τ_est ≈ masa_corporal × g × (estatura × factor_CoM_palanca)',
      inputsUsed: {
        leverVariant: spec.label,
        bodyweightKg: input.bodyweightKg,
        heightCm: input.heightCm,
        comDistanceRatio: spec.comDistanceRatioOfHeight,
        effectiveMomentArmMeters: effectiveArmM,
      },
      missingInputs: ['Medición antropométrica individual exacta del centro de masa'],
      assumptions: [
        spec.assumption,
        'Supone cuerpo horizontal (90° respecto a gravedad) y reparto simétrico entre ambos hombros (~50% del torque total por hombro).',
        'Modelo simplificado orientativo; la proporción real piernas/torso puede variar el torque en ±12–18%.',
      ],
      explanation: `Modelo simplificado para ${spec.label} (${input.bodyweightKg} kg, ${input.heightCm} cm): brazo de momento estimado de ${effectiveArmM} m -> torque total aproximado de ${torque} N·m (~${(torque / 2).toFixed(1)} N·m por hombro).`,
    };
  }

  // Case 3: Missing inputs -> Honest qualitative refusal to invent numbers
  const missingInputs: string[] = [];
  if (!input.externalLoadKg && !input.bodyweightKg) missingInputs.push('masa o carga externa (kg)');
  if (!input.momentArmMeters && !input.segmentLengthMeters && !input.heightCm) {
    missingInputs.push('brazo de momento (m) o longitud del segmento + ángulo (°)');
  }

  return {
    torqueNm: null,
    unit: 'N·m',
    precisionKind: 'qualitative_estimate',
    formula: 'τ = F × r_⊥ = m × g × L × sin(θ)',
    inputsUsed: {},
    missingInputs,
    assumptions: [
      'No se inventan valores numéricos de torque articular cuando faltan datos antropométricos o de carga.',
    ],
    explanation: `Datos insuficientes para calcular un torque exacto en N·m. Faltan: ${missingInputs.join(', ')}.`,
  };
}

export function buildBiomechanicsCoachSnippet(query: string): string | null {
  const q = normalize(query);

  // Detect variant comparison requests
  const comparisonPairs: Array<{ test: RegExp; a: string; b: string }> = [
    { test: /(barra alta|high bar).*(barra baja|low bar)|(barra baja|low bar).*(barra alta|high bar)/, a: 'squat_high_bar', b: 'squat_low_bar' },
    { test: /(frontal|front squat).*(barra alta|barra baja|sentadilla)/, a: 'squat_front', b: 'squat_high_bar' },
    { test: /(convencional|conventional).*(sumo)|(sumo).*(convencional|conventional)/, a: 'deadlift_conventional', b: 'deadlift_sumo' },
    { test: /(rumano|rdl).*(convencional|peso muerto)|(convencional).*(rumano|rdl)/, a: 'deadlift_romanian', b: 'deadlift_conventional' },
    { test: /(prona|pull.?up).*(supina|chin.?up)|(supina|chin.?up).*(prona|pull.?up)/, a: 'pullup_pronated', b: 'pullup_supinated' },
    { test: /(paralelas).*(anillas)|(anillas).*(paralelas)/, a: 'dips_parallel_bars', b: 'dips_rings' },
    { test: /(mancuerna).*(polea)|(polea).*(mancuerna)/, a: 'lateral_raise_dumbbell', b: 'lateral_raise_cable' },
    { test: /(plano|barra).*(inclinado)|(inclinado).*(plano|barra)/, a: 'bench_flat_barbell', b: 'bench_incline_dumbbell' },
    { test: /(planche).*(front lever)|(front lever).*(planche)/, a: 'planche_progression', b: 'front_lever_progression' },
  ];

  for (const pair of comparisonPairs) {
    if (pair.test.test(q)) {
      const comp = compareExerciseVariants(pair.a, pair.b);
      if (comp) {
        return [
          `Comparativa biomecánica: ${comp.variantA.variantName} vs ${comp.variantB.variantName}`,
          comp.summary,
          ...comp.dimensions.map(
            (d) => `• ${d.dimension}: ${comp.variantA.variantName} (${d.variantA}) vs ${comp.variantB.variantName} (${d.variantB}). Clave práctica: ${d.practicalTakeaway}`
          ),
          `• Limitación científica: ${comp.scientificCaveat}`,
        ].join('\n');
      }
    }
  }

  const analysis = analyzeExerciseBiomechanics(query);
  if (!analysis) return null;
  const p = analysis.profile;

  return [
    `Análisis biomecánico — ${p.variantName} (cadena ${p.kineticChain === 'closed' ? 'cerrada' : 'abierta'}, palanca ${p.leverClass}):`,
    `• Brazos de momento: ${p.momentArmSummary}`,
    `• Perfil de resistencia (${p.resistanceProfile}): ${p.resistanceProfileExplanation}`,
    `• Relación longitud-tensión: ${p.lengthTensionNotes}`,
    `• Centro de masa y estabilidad (${p.stabilityDemand}): ${p.centerOfMassNotes}`,
    `• Fatiga local: ${p.localFatigue} | Fatiga sistémica: ${p.systemicFatigue} | Estrés tendinoso: ${p.tendonLoadRisk}.`,
    `• Claves técnicas: ${p.technicalCues.join(' ')}`,
    `• Limitaciones del modelo: ${analysis.scientificLimitations[1]}`,
  ].join('\n');
}
