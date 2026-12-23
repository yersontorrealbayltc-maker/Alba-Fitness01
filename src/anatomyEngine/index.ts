import {
  ALL_ANATOMICAL_REGIONS,
  ANATOMICAL_REGION_LABELS,
  type AnatomicalBone,
  type AnatomicalJoint,
  type AnatomicalLigament,
  type AnatomicalMuscle,
  type AnatomicalRegionId,
  type AnatomicalTendon,
  type AnatomyCoverageReport,
  type ExerciseMuscleRoleMap,
  type TissueDifferentiationGuide,
} from './types.js';
import {
  ANATOMICAL_BONES,
  ANATOMY_BIBLIOGRAPHIC_REFERENCES,
  BONE_ADAPTATION_PRINCIPLE,
} from './bonesCatalog.js';
import { ANATOMICAL_JOINTS } from './jointsCatalog.js';
import {
  ANATOMICAL_LIGAMENTS,
  ANATOMICAL_TENDONS,
  LIGAMENT_NON_CONTRACTILE_DISCLAIMER,
  TISSUE_DIFFERENTIATION_GUIDES,
} from './tendonsLigamentsCatalog.js';
import { ANATOMICAL_MUSCLES, HYPERTROPHY_MEASUREMENT_CAVEAT } from './musclesCatalog.js';

export * from './types.js';
export {
  ANATOMICAL_BONES,
  ANATOMICAL_JOINTS,
  ANATOMICAL_LIGAMENTS,
  ANATOMICAL_MUSCLES,
  ANATOMICAL_TENDONS,
  ANATOMY_BIBLIOGRAPHIC_REFERENCES,
  BONE_ADAPTATION_PRINCIPLE,
  HYPERTROPHY_MEASUREMENT_CAVEAT,
  LIGAMENT_NON_CONTRACTILE_DISCLAIMER,
  TISSUE_DIFFERENTIATION_GUIDES,
};

interface ExerciseRoleSeed {
  canonicalKey: string;
  exerciseName: string;
  aliases: string[];
  agonistIds: string[];
  antagonistIds: string[];
  synergistIds: string[];
  stabilizerIds: string[];
  jointIds: string[];
  tendonIds: string[];
  ligamentIds: string[];
}

const EXERCISE_ANATOMY_SEEDS: ExerciseRoleSeed[] = [
  {
    canonicalKey: 'bench_press',
    exerciseName: 'Press de banca',
    aliases: ['press de banca', 'bench press', 'banca', 'press plano', 'press inclinado'],
    agonistIds: ['mus_pectoralis_major', 'mus_deltoid', 'mus_triceps_brachii'],
    antagonistIds: ['mus_latissimus_dorsi', 'mus_rhomboids', 'mus_biceps_brachii'],
    synergistIds: ['mus_serratus_anterior', 'mus_pectoralis_minor'],
    stabilizerIds: ['mus_supraspinatus', 'mus_infraspinatus_teres_minor', 'mus_subscapularis', 'mus_trapezius', 'mus_rectus_abdominis'],
    jointIds: ['joint_glenohumeral', 'joint_scapulothoracic', 'joint_elbow', 'joint_wrist'],
    tendonIds: ['ten_pectoralis_major', 'ten_rotator_cuff'],
    ligamentIds: ['lig_glenohumeral_complex', 'lig_acromioclavicular_coracoclavicular', 'lig_wrist_radiocarpal'],
  },
  {
    canonicalKey: 'pull_up',
    exerciseName: 'Dominadas',
    aliases: ['dominadas', 'pull up', 'pull-up', 'chin up', 'chin-up', 'jalon'],
    agonistIds: ['mus_latissimus_dorsi', 'mus_biceps_brachii', 'mus_brachialis'],
    antagonistIds: ['mus_deltoid', 'mus_triceps_brachii', 'mus_pectoralis_major'],
    synergistIds: ['mus_trapezius', 'mus_rhomboids', 'mus_brachioradialis', 'mus_wrist_flexors'],
    stabilizerIds: ['mus_infraspinatus_teres_minor', 'mus_subscapularis', 'mus_rectus_abdominis', 'mus_transversus_abdominis'],
    jointIds: ['joint_glenohumeral', 'joint_scapulothoracic', 'joint_elbow', 'joint_wrist', 'joint_hand_mcp_ip'],
    tendonIds: ['ten_elbow_common_flexor_extensor', 'ten_distal_biceps', 'ten_rotator_cuff'],
    ligamentIds: ['lig_glenohumeral_complex', 'lig_elbow_ucl'],
  },
  {
    canonicalKey: 'dips',
    exerciseName: 'Fondos en paralelas / anillas',
    aliases: ['fondos', 'dips', 'dip', 'paralelas', 'fondos en anillas'],
    agonistIds: ['mus_pectoralis_major', 'mus_triceps_brachii', 'mus_deltoid'],
    antagonistIds: ['mus_latissimus_dorsi', 'mus_biceps_brachii', 'mus_trapezius'],
    synergistIds: ['mus_pectoralis_minor', 'mus_serratus_anterior'],
    stabilizerIds: ['mus_subscapularis', 'mus_infraspinatus_teres_minor', 'mus_rectus_abdominis', 'mus_wrist_flexors'],
    jointIds: ['joint_glenohumeral', 'joint_acromioclavicular', 'joint_scapulothoracic', 'joint_elbow', 'joint_wrist'],
    tendonIds: ['ten_pectoralis_major', 'ten_rotator_cuff'],
    ligamentIds: ['lig_glenohumeral_complex', 'lig_acromioclavicular_coracoclavicular'],
  },
  {
    canonicalKey: 'squat',
    exerciseName: 'Sentadilla',
    aliases: ['sentadilla', 'squat', 'sentadillas', 'sentadilla frontal', 'barra alta', 'barra baja'],
    agonistIds: ['mus_quadriceps', 'mus_gluteus_maximus', 'mus_adductors'],
    antagonistIds: ['mus_hamstrings', 'mus_iliopsoas'],
    synergistIds: ['mus_soleus', 'mus_gastrocnemius', 'mus_erector_spinae'],
    stabilizerIds: ['mus_gluteus_medius_minimus', 'mus_transversus_abdominis', 'mus_rectus_abdominis', 'mus_multifidus', 'mus_intrinsic_foot'],
    jointIds: ['joint_hip', 'joint_knee_tibiofemoral', 'joint_knee_patellofemoral', 'joint_ankle_talocrural', 'joint_lumbar_spine'],
    tendonIds: ['ten_patellar', 'ten_achilles'],
    ligamentIds: ['lig_knee_acl', 'lig_knee_pcl', 'lig_knee_mcl_lcl', 'lig_spinal_longitudinal'],
  },
  {
    canonicalKey: 'deadlift',
    exerciseName: 'Peso muerto',
    aliases: ['peso muerto', 'deadlift', 'peso muerto rumano', 'peso muerto sumo', 'rdl'],
    agonistIds: ['mus_gluteus_maximus', 'mus_hamstrings', 'mus_erector_spinae'],
    antagonistIds: ['mus_rectus_abdominis', 'mus_iliopsoas'],
    synergistIds: ['mus_quadriceps', 'mus_adductors', 'mus_latissimus_dorsi', 'mus_trapezius', 'mus_wrist_flexors'],
    stabilizerIds: ['mus_multifidus', 'mus_transversus_abdominis', 'mus_obliques', 'mus_rhomboids', 'mus_intrinsic_foot'],
    jointIds: ['joint_hip', 'joint_lumbar_spine', 'joint_knee_tibiofemoral', 'joint_thoracic_spine', 'joint_hand_mcp_ip'],
    tendonIds: ['ten_proximal_hamstring', 'ten_elbow_common_flexor_extensor'],
    ligamentIds: ['lig_spinal_longitudinal', 'lig_hip_iliofemoral', 'lig_knee_acl'],
  },
  {
    canonicalKey: 'lateral_raise',
    exerciseName: 'Elevaciones laterales',
    aliases: ['elevaciones laterales', 'lateral raise', 'vuelos laterales'],
    agonistIds: ['mus_deltoid', 'mus_supraspinatus'],
    antagonistIds: ['mus_latissimus_dorsi', 'mus_pectoralis_major'],
    synergistIds: ['mus_trapezius', 'mus_serratus_anterior'],
    stabilizerIds: ['mus_infraspinatus_teres_minor', 'mus_subscapularis', 'mus_obliques'],
    jointIds: ['joint_glenohumeral', 'joint_scapulothoracic', 'joint_acromioclavicular'],
    tendonIds: ['ten_rotator_cuff'],
    ligamentIds: ['lig_glenohumeral_complex', 'lig_acromioclavicular_coracoclavicular'],
  },
  {
    canonicalKey: 'planche',
    exerciseName: 'Planche',
    aliases: ['planche', 'tuck planche', 'straddle planche', 'full planche', 'planche lean'],
    agonistIds: ['mus_deltoid', 'mus_pectoralis_major', 'mus_serratus_anterior'],
    antagonistIds: ['mus_latissimus_dorsi', 'mus_rhomboids', 'mus_trapezius'],
    synergistIds: ['mus_biceps_brachii', 'mus_rectus_abdominis', 'mus_gluteus_maximus', 'mus_wrist_flexors'],
    stabilizerIds: ['mus_supraspinatus', 'mus_subscapularis', 'mus_transversus_abdominis', 'mus_triceps_brachii', 'mus_intrinsic_hand'],
    jointIds: ['joint_glenohumeral', 'joint_scapulothoracic', 'joint_elbow', 'joint_wrist', 'joint_lumbar_spine'],
    tendonIds: ['ten_distal_biceps', 'ten_rotator_cuff', 'ten_pectoralis_major'],
    ligamentIds: ['lig_wrist_radiocarpal', 'lig_glenohumeral_complex', 'lig_elbow_ucl'],
  },
  {
    canonicalKey: 'front_lever',
    exerciseName: 'Front Lever',
    aliases: ['front lever', 'tuck front lever', 'straddle front lever', 'full front lever'],
    agonistIds: ['mus_latissimus_dorsi', 'mus_trapezius', 'mus_rhomboids'],
    antagonistIds: ['mus_deltoid', 'mus_pectoralis_major'],
    synergistIds: ['mus_triceps_brachii', 'mus_rectus_abdominis', 'mus_gluteus_maximus', 'mus_wrist_flexors'],
    stabilizerIds: ['mus_infraspinatus_teres_minor', 'mus_erector_spinae', 'mus_transversus_abdominis', 'mus_obliques'],
    jointIds: ['joint_glenohumeral', 'joint_scapulothoracic', 'joint_elbow', 'joint_lumbar_spine', 'joint_hand_mcp_ip'],
    tendonIds: ['ten_elbow_common_flexor_extensor', 'ten_rotator_cuff'],
    ligamentIds: ['lig_glenohumeral_complex', 'lig_spinal_longitudinal'],
  },
  {
    canonicalKey: 'muscle_up',
    exerciseName: 'Muscle-Up',
    aliases: ['muscle-up', 'muscle up', 'muscleup'],
    agonistIds: ['mus_latissimus_dorsi', 'mus_pectoralis_major', 'mus_triceps_brachii', 'mus_deltoid'],
    antagonistIds: ['mus_rhomboids'],
    synergistIds: ['mus_biceps_brachii', 'mus_brachialis', 'mus_wrist_flexors', 'mus_rectus_abdominis'],
    stabilizerIds: ['mus_trapezius', 'mus_serratus_anterior', 'mus_subscapularis', 'mus_infraspinatus_teres_minor'],
    jointIds: ['joint_glenohumeral', 'joint_scapulothoracic', 'joint_elbow', 'joint_wrist'],
    tendonIds: ['ten_elbow_common_flexor_extensor', 'ten_rotator_cuff', 'ten_pectoralis_major'],
    ligamentIds: ['lig_glenohumeral_complex', 'lig_elbow_ucl', 'lig_wrist_radiocarpal'],
  },
  {
    canonicalKey: 'rings_support',
    exerciseName: 'Soporte y trabajo en anillas (RTO)',
    aliases: ['anillas', 'rings', 'rto', 'soporte en anillas', 'ring support'],
    agonistIds: ['mus_pectoralis_major', 'mus_triceps_brachii', 'mus_deltoid'],
    antagonistIds: ['mus_latissimus_dorsi', 'mus_rhomboids'],
    synergistIds: ['mus_biceps_brachii', 'mus_serratus_anterior', 'mus_pectoralis_minor'],
    stabilizerIds: ['mus_supraspinatus', 'mus_infraspinatus_teres_minor', 'mus_subscapularis', 'mus_trapezius', 'mus_transversus_abdominis'],
    jointIds: ['joint_glenohumeral', 'joint_scapulothoracic', 'joint_elbow', 'joint_wrist'],
    tendonIds: ['ten_distal_biceps', 'ten_pectoralis_major', 'ten_rotator_cuff'],
    ligamentIds: ['lig_glenohumeral_complex', 'lig_elbow_ucl', 'lig_wrist_radiocarpal'],
  },
  {
    canonicalKey: 'handstand',
    exerciseName: 'Handstand / Pino',
    aliases: ['handstand', 'pino', 'hspu', 'handstand push-up', 'flexiones en pino'],
    agonistIds: ['mus_deltoid', 'mus_trapezius', 'mus_triceps_brachii', 'mus_serratus_anterior'],
    antagonistIds: ['mus_latissimus_dorsi', 'mus_biceps_brachii'],
    synergistIds: ['mus_rectus_abdominis', 'mus_gluteus_maximus', 'mus_wrist_flexors', 'mus_intrinsic_hand'],
    stabilizerIds: ['mus_supraspinatus', 'mus_infraspinatus_teres_minor', 'mus_transversus_abdominis', 'mus_deep_neck_flexors'],
    jointIds: ['joint_glenohumeral', 'joint_scapulothoracic', 'joint_elbow', 'joint_wrist', 'joint_hand_mcp_ip', 'joint_thoracic_spine'],
    tendonIds: ['ten_rotator_cuff'],
    ligamentIds: ['lig_wrist_radiocarpal', 'lig_glenohumeral_complex'],
  },
];

function normalizeText(input: string): string {
  return String(input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

const MUSCLE_BY_ID = new Map<string, AnatomicalMuscle>(ANATOMICAL_MUSCLES.map((m) => [m.id, m]));
const BONE_BY_ID = new Map<string, AnatomicalBone>(ANATOMICAL_BONES.map((b) => [b.id, b]));
const JOINT_BY_ID = new Map<string, AnatomicalJoint>(ANATOMICAL_JOINTS.map((j) => [j.id, j]));
const TENDON_BY_ID = new Map<string, AnatomicalTendon>(ANATOMICAL_TENDONS.map((t) => [t.id, t]));
const LIGAMENT_BY_ID = new Map<string, AnatomicalLigament>(ANATOMICAL_LIGAMENTS.map((l) => [l.id, l]));
const REF_BY_ID = new Set<string>(ANATOMY_BIBLIOGRAPHIC_REFERENCES.map((r) => r.id));

export function getMuscleById(id: string): AnatomicalMuscle | undefined {
  return MUSCLE_BY_ID.get(id);
}

export function getMusclesByRegion(region: AnatomicalRegionId): AnatomicalMuscle[] {
  return ANATOMICAL_MUSCLES.filter((m) => m.region === region);
}

export interface AnatomySearchResults {
  muscles: AnatomicalMuscle[];
  bones: AnatomicalBone[];
  joints: AnatomicalJoint[];
  tendons: AnatomicalTendon[];
  ligaments: AnatomicalLigament[];
}

export function findAnatomicalStructures(query: string): AnatomySearchResults {
  const q = normalizeText(query);
  if (!q) {
    return {
      muscles: ANATOMICAL_MUSCLES,
      bones: ANATOMICAL_BONES,
      joints: ANATOMICAL_JOINTS,
      tendons: ANATOMICAL_TENDONS,
      ligaments: ANATOMICAL_LIGAMENTS,
    };
  }

  const tokens = q.split(/\s+/).filter((t) => t.length >= 2);
  const matches = (haystack: string) => {
    const norm = normalizeText(haystack);
    return norm.includes(q) || (tokens.length > 0 && tokens.every((t) => norm.includes(t)));
  };

  return {
    muscles: ANATOMICAL_MUSCLES.filter((m) =>
      matches(
        [
          m.anatomicalName,
          ...m.alternativeNames,
          ANATOMICAL_REGION_LABELS[m.region],
          m.subRegion,
          m.primaryAction,
          ...m.exercisesInvolving,
        ].join(' ')
      )
    ),
    bones: ANATOMICAL_BONES.filter((b) =>
      matches([b.anatomicalName, b.regionLabel, b.division, ...b.mechanicalFunctions, ...b.relevantMuscleInsertions].join(' '))
    ),
    joints: ANATOMICAL_JOINTS.filter((j) =>
      matches([j.anatomicalName, ...j.subdivisions, ANATOMICAL_REGION_LABELS[j.region], ...j.relatedExercises].join(' '))
    ),
    tendons: ANATOMICAL_TENDONS.filter((t) =>
      matches([t.anatomicalName, t.originMuscleName, t.insertionSite, ...t.loadingExercises].join(' '))
    ),
    ligaments: ANATOMICAL_LIGAMENTS.filter((l) =>
      matches([l.anatomicalName, l.relatedJointName, l.stabilizingFunction, ...l.mechanicalRestraints].join(' '))
    ),
  };
}

export function getExerciseAnatomicalMap(exerciseNameOrQuery: string): ExerciseMuscleRoleMap | null {
  const norm = normalizeText(exerciseNameOrQuery);
  if (!norm) return null;

  const seed = EXERCISE_ANATOMY_SEEDS.find((item) =>
    item.aliases.some((alias) => norm.includes(normalizeText(alias)) || normalizeText(alias).includes(norm))
  );
  if (!seed) return null;

  const pickMuscles = (ids: string[]) => ids.map((id) => MUSCLE_BY_ID.get(id)).filter((x): x is AnatomicalMuscle => Boolean(x));
  const pickJoints = (ids: string[]) => ids.map((id) => JOINT_BY_ID.get(id)).filter((x): x is AnatomicalJoint => Boolean(x));
  const pickTendons = (ids: string[]) => ids.map((id) => TENDON_BY_ID.get(id)).filter((x): x is AnatomicalTendon => Boolean(x));
  const pickLigaments = (ids: string[]) => ids.map((id) => LIGAMENT_BY_ID.get(id)).filter((x): x is AnatomicalLigament => Boolean(x));

  return {
    exerciseName: seed.exerciseName,
    canonicalKey: seed.canonicalKey,
    agonists: pickMuscles(seed.agonistIds),
    antagonists: pickMuscles(seed.antagonistIds),
    synergists: pickMuscles(seed.synergistIds),
    stabilizers: pickMuscles(seed.stabilizerIds),
    involvedJoints: pickJoints(seed.jointIds),
    loadedTendons: pickTendons(seed.tendonIds),
    protectedLigaments: pickLigaments(seed.ligamentIds),
    scientificCaveat: `${HYPERTROPHY_MEASUREMENT_CAVEAT} ${LIGAMENT_NON_CONTRACTILE_DISCLAIMER}`,
  };
}

export function differentiateTissueCondition(query?: string): TissueDifferentiationGuide[] {
  const norm = normalizeText(query || '');
  const all = [
    TISSUE_DIFFERENTIATION_GUIDES.tendon,
    TISSUE_DIFFERENTIATION_GUIDES.ligament,
    TISSUE_DIFFERENTIATION_GUIDES.muscle,
  ];
  if (!norm) return all;

  const filtered = all.filter((guide) => {
    if (guide.tissue === 'tendon' && /tendon|tendin|aquiles|rotul|epicond|epitrocl|manguito/.test(norm)) return true;
    if (guide.tissue === 'ligament' && /ligament|esguince|lca|acl|lcp|lcm|inestabilidad|torcedura/.test(norm)) return true;
    if (guide.tissue === 'muscle' && /muscul|agujetas|doms|distension|rotura fibrilar|contractura/.test(norm)) return true;
    return false;
  });

  return filtered.length > 0 ? filtered : all;
}

/**
 * Verifiable, auditable coverage & integrity report.
 * Never claims 100% anatomical completeness without checking real IDs, regions, and cross-references.
 */
export function getAnatomyCoverageReport(): AnatomyCoverageReport {
  const seenIds = new Set<string>();
  const duplicateIds: string[] = [];
  const brokenReferences: string[] = [];
  const pendingExpansionItems: string[] = [];

  const registerId = (id: string) => {
    if (seenIds.has(id)) duplicateIds.push(id);
    seenIds.add(id);
  };

  for (const m of ANATOMICAL_MUSCLES) {
    registerId(m.id);
    if (m.validationStatus !== 'validated' || m.pendingDataFields.length > 0) {
      pendingExpansionItems.push(m.id);
    }
    for (const jid of m.involvedJointIds) {
      if (!JOINT_BY_ID.has(jid)) brokenReferences.push(`${m.id} -> missing joint ${jid}`);
    }
    for (const rid of m.referenceIds) {
      if (!REF_BY_ID.has(rid)) brokenReferences.push(`${m.id} -> missing ref ${rid}`);
    }
  }

  for (const b of ANATOMICAL_BONES) {
    registerId(b.id);
    if (b.validationStatus !== 'validated' || b.pendingDataFields.length > 0) {
      pendingExpansionItems.push(b.id);
    }
    for (const jid of b.relatedJointIds) {
      if (!JOINT_BY_ID.has(jid)) brokenReferences.push(`${b.id} -> missing joint ${jid}`);
    }
    for (const rid of b.referenceIds) {
      if (!REF_BY_ID.has(rid)) brokenReferences.push(`${b.id} -> missing ref ${rid}`);
    }
  }

  for (const j of ANATOMICAL_JOINTS) {
    registerId(j.id);
    if (j.validationStatus !== 'validated' || j.pendingDataFields.length > 0) {
      pendingExpansionItems.push(j.id);
    }
    for (const mid of j.involvedMuscleIds) {
      if (!MUSCLE_BY_ID.has(mid)) brokenReferences.push(`${j.id} -> missing muscle ${mid}`);
    }
    for (const lid of j.involvedLigamentIds) {
      if (!LIGAMENT_BY_ID.has(lid)) brokenReferences.push(`${j.id} -> missing ligament ${lid}`);
    }
    for (const rid of j.referenceIds) {
      if (!REF_BY_ID.has(rid)) brokenReferences.push(`${j.id} -> missing ref ${rid}`);
    }
  }

  for (const t of ANATOMICAL_TENDONS) {
    registerId(t.id);
    if (!MUSCLE_BY_ID.has(t.originMuscleId)) {
      brokenReferences.push(`${t.id} -> missing muscle ${t.originMuscleId}`);
    }
    if (!BONE_BY_ID.has(t.insertionBoneId)) {
      brokenReferences.push(`${t.id} -> missing bone ${t.insertionBoneId}`);
    }
    for (const rid of t.referenceIds) {
      if (!REF_BY_ID.has(rid)) brokenReferences.push(`${t.id} -> missing ref ${rid}`);
    }
  }

  for (const l of ANATOMICAL_LIGAMENTS) {
    registerId(l.id);
    if (!JOINT_BY_ID.has(l.relatedJointId)) {
      brokenReferences.push(`${l.id} -> missing joint ${l.relatedJointId}`);
    }
    for (const rid of l.referenceIds) {
      if (!REF_BY_ID.has(rid)) brokenReferences.push(`${l.id} -> missing ref ${rid}`);
    }
  }

  const coveredSet = new Set<AnatomicalRegionId>([
    ...ANATOMICAL_MUSCLES.map((m) => m.region),
    ...ANATOMICAL_JOINTS.map((j) => j.region),
  ]);
  const coveredRegions = ALL_ANATOMICAL_REGIONS.filter((r) => coveredSet.has(r));
  const missingRegions = ALL_ANATOMICAL_REGIONS.filter((r) => !coveredSet.has(r));

  const allStructures = [
    ...ANATOMICAL_MUSCLES,
    ...ANATOMICAL_BONES,
    ...ANATOMICAL_JOINTS,
    ...ANATOMICAL_TENDONS,
    ...ANATOMICAL_LIGAMENTS,
  ];
  const validatedStructuresCount = allStructures.filter((s) => s.validationStatus === 'validated').length;

  return {
    totalStructures: allStructures.length,
    musclesCount: ANATOMICAL_MUSCLES.length,
    superficialMusclesCount: ANATOMICAL_MUSCLES.filter((m) => m.layer === 'superficial').length,
    deepMusclesCount: ANATOMICAL_MUSCLES.filter((m) => m.layer === 'deep').length,
    bonesCount: ANATOMICAL_BONES.length,
    jointsCount: ANATOMICAL_JOINTS.length,
    tendonsCount: ANATOMICAL_TENDONS.length,
    ligamentsCount: ANATOMICAL_LIGAMENTS.length,
    coveredRegions,
    missingRegions,
    regionCoveragePct: Math.round((coveredRegions.length / ALL_ANATOMICAL_REGIONS.length) * 100),
    validatedStructuresCount,
    validatedPct: allStructures.length > 0 ? Math.round((validatedStructuresCount / allStructures.length) * 100) : 0,
    duplicateIds,
    brokenReferences,
    pendingExpansionItems,
    references: ANATOMY_BIBLIOGRAPHIC_REFERENCES,
  };
}

export function buildAnatomyCoachSnippet(query: string): string | null {
  const exerciseMap = getExerciseAnatomicalMap(query);
  if (exerciseMap) {
    const agonists = exerciseMap.agonists.map((m) => m.anatomicalName).join(', ');
    const synergists = exerciseMap.synergists.map((m) => m.anatomicalName).join(', ');
    const stabilizers = exerciseMap.stabilizers.map((m) => m.anatomicalName).join(', ');
    const antagonists = exerciseMap.antagonists.map((m) => m.anatomicalName).join(', ');
    const joints = exerciseMap.involvedJoints.map((j) => j.anatomicalName).join(', ');
    const tendons = exerciseMap.loadedTendons.map((t) => t.anatomicalName).join(', ');
    const ligaments = exerciseMap.protectedLigaments.map((l) => l.anatomicalName).join(', ');

    return [
      `Análisis anatómico verificado de ${exerciseMap.exerciseName}:`,
      `• Agonistas principales: ${agonists}.`,
      `• Sinergistas: ${synergists || 'sin sinergistas adicionales destacados'}.`,
      `• Estabilizadores: ${stabilizers}.`,
      `• Antagonistas: ${antagonists}.`,
      `• Articulaciones involucradas: ${joints}.`,
      `• Tendones con carga relevante: ${tendons || 'carga tendinosa moderada'}.`,
      `• Ligamentos a proteger (tejido pasivo): ${ligaments || 'estabilidad capsuloligamentaria general'}.`,
      `• Rigor científico: ${exerciseMap.scientificCaveat}`,
    ].join('\n');
  }

  const norm = normalizeText(query);
  if (/ligamento|tendon|tendinopat|esguince|distension|diferencia/.test(norm)) {
    const guides = differentiateTissueCondition(query);
    return [
      'Diferenciación anatómica de tejidos (tendón, ligamento y músculo):',
      ...guides.map(
        (g) =>
          `• ${g.title}: ${g.mechanism} Principio práctico: ${g.trainingPrinciple} Advertencia: ${g.medicalWarning}`
      ),
      `• Aclaración clave sobre ligamentos: ${LIGAMENT_NON_CONTRACTILE_DISCLAIMER}`,
    ].join('\n');
  }

  const search = findAnatomicalStructures(query);
  if (search.muscles.length > 0 && search.muscles.length <= 4) {
    const m = search.muscles[0];
    return [
      `Ficha anatómica — ${m.anatomicalName} (${ANATOMICAL_REGION_LABELS[m.region]}, plano ${m.layer === 'deep' ? 'profundo' : 'superficial'}):`,
      `• Origen: ${m.origin}`,
      `• Inserción: ${m.insertion}`,
      `• Inervación / irrigación: ${m.innervation} | ${m.arterialSupply}`,
      `• Acción principal: ${m.primaryAction}`,
      `• Función biomecánica: ${m.biomechanicalFunction}`,
      `• Ejercicios compuestos: ${m.compoundExercises.join(', ') || 'No aplica'} | Aislamiento: ${m.isolationExercises.join(', ') || 'No aplica'}`,
      `• Seguridad: ${m.safetyConsiderations}`,
      `• ${m.hypertrophyMeasurementNote}`,
    ].join('\n');
  }

  if (search.tendons.length > 0 && search.tendons.length <= 3) {
    const t = search.tendons[0];
    return [
      `Tendón — ${t.anatomicalName}:`,
      `• Músculo de origen: ${t.originMuscleName} -> Inserción: ${t.insertionSite}.`,
      `• Transmisión de fuerzas: ${t.forceTransmission}`,
      `• Exposición progresiva: ${t.progressiveExposureMethods.join('; ')}.`,
      `• Recuperación: ${t.recoveryConsiderations}`,
    ].join('\n');
  }

  if (search.ligaments.length > 0 && search.ligaments.length <= 3) {
    const l = search.ligaments[0];
    return [
      `Ligamento — ${l.anatomicalName} (${l.relatedJointName}):`,
      `• Inserciones: ${l.insertions}`,
      `• Función estabilizadora: ${l.stabilizingFunction}`,
      `• Restricciones mecánicas: ${l.mechanicalRestraints.join('; ')}.`,
      `• Protección: ${l.protectionConsiderations}`,
      `• ${l.contractileDisclaimer}`,
    ].join('\n');
  }

  if (search.bones.length > 0 && search.bones.length <= 3) {
    const b = search.bones[0];
    return [
      `Estructura ósea — ${b.anatomicalName} (esqueleto ${b.division === 'axial' ? 'axial' : 'apendicular'}):`,
      `• Funciones mecánicas: ${b.mechanicalFunctions.join('; ')}.`,
      `• Transmisión de fuerzas: ${b.forceTransmissionRole}`,
      `• Adaptación al ejercicio: ${b.exerciseAdaptations}`,
      `• Principio óseo: ${BONE_ADAPTATION_PRINCIPLE}`,
    ].join('\n');
  }

  return null;
}
