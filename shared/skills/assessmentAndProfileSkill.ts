import type { RpExperienceLevel } from './rpTrainingSkill.js';
import type { FitnessGoalKey } from './nutritionAndFitnessSkill.js';

export interface AthleticAssessmentInput {
  level: RpExperienceLevel;
  goal: FitnessGoalKey;
  weeklyTargetDays: number;
  actualSessionsLast7Days: number;
  sleepHoursAvg?: number;
  fatigueLevel1To10?: number;
  hasAnthropometrics: boolean;
  injuryOrPainNotes?: string;
}

export interface AthleticAssessmentReport {
  readinessScore: number;
  readinessState: 'optimal' | 'moderate' | 'recovery_needed';
  adherencePct: number;
  recommendedSplitEs: string;
  startingVolumeTierEs: string;
  strengthsEs: string[];
  gapsEs: string[];
  safetyFlagsEs: string[];
}

export interface ProfileOptimizationInput {
  displayName?: string;
  username?: string;
  bio?: string;
  photoUrl?: string;
  coverUrl?: string;
  goal?: string;
  level?: string;
  heightCm?: number;
  age?: number;
  sex?: string;
  weeklyTargetDays?: number;
  streakDays?: number;
}

export interface ProfileAuditCheck {
  id: string;
  labelEs: string;
  passed: boolean;
  points: number;
  actionEs: string;
}

export interface ProfileOptimizationReport {
  score: number;
  tierEs: 'Optimizado' | 'En progreso' | 'Incompleto';
  checks: ProfileAuditCheck[];
  nextActionsEs: string[];
}

export interface SocialMediaSetupInput {
  username?: string;
  bio?: string;
  photoUrl?: string;
  coverUrl?: string;
  postsCount: number;
  highlightsCount: number;
  followersCount: number;
  hasNotificationsEnabled?: boolean;
}

export interface SocialMediaSetupReport {
  readinessScore: number;
  stageEs: 'Listo para crecer' | 'Base configurada' | 'Configuración inicial';
  contentPillarsEs: string[];
  checklist: Array<{ id: string; labelEs: string; completed: boolean; tipEs: string }>;
}

const VALID_USERNAME_RE = /^[a-z0-9_.]{3,30}$/;

/**
 * Runtime implementation of the `assessment` skill.
 */
export function runAthleticAssessment(
  input: AthleticAssessmentInput
): AthleticAssessmentReport {
  const targetDays = Math.max(1, Math.min(7, Math.round(input.weeklyTargetDays || 4)));
  const actualDays = Math.max(0, Math.min(14, Math.round(input.actualSessionsLast7Days || 0)));
  const adherencePct = Math.min(100, Math.round((actualDays / targetDays) * 100));

  let score = 70;
  const strengthsEs: string[] = [];
  const gapsEs: string[] = [];
  const safetyFlagsEs: string[] = [];

  if (adherencePct >= 80) {
    score += 15;
    strengthsEs.push(`Adherencia semanal sólida (${actualDays}/${targetDays} sesiones, ${adherencePct}%).`);
  } else if (adherencePct >= 50) {
    score += 5;
    gapsEs.push(`Adherencia media (${actualDays}/${targetDays} sesiones). Ajusta el split a tu agenda real.`);
  } else {
    score -= 15;
    gapsEs.push(`Adherencia baja (${actualDays}/${targetDays}). Empieza con 2–3 sesiones sostenibles.`);
  }

  if (typeof input.sleepHoursAvg === 'number') {
    if (input.sleepHoursAvg >= 7.2) {
      score += 10;
      strengthsEs.push(`Buen promedio de sueño (${input.sleepHoursAvg.toFixed(1)} h/noche).`);
    } else if (input.sleepHoursAvg < 6.2) {
      score -= 18;
      gapsEs.push(`Sueño corto (${input.sleepHoursAvg.toFixed(1)} h). Limita volumen cerca de MEV hasta recuperarte.`);
    }
  }

  if (typeof input.fatigueLevel1To10 === 'number') {
    if (input.fatigueLevel1To10 >= 8) {
      score -= 22;
      gapsEs.push(`Fatiga percibida alta (${input.fatigueLevel1To10}/10): prioriza descarga o sesión técnica ligera.`);
    } else if (input.fatigueLevel1To10 <= 4) {
      score += 5;
      strengthsEs.push('Fatiga sistémica controlada y lista para progresión.');
    }
  }

  if (input.hasAnthropometrics) {
    score += 5;
    strengthsEs.push('Datos antropométricos completos para calibrar carga y nutrición.');
  } else {
    gapsEs.push('Completa estatura, edad y sexo en tu perfil para mayor precisión energética.');
  }

  const painNotes = (input.injuryOrPainNotes || '').trim();
  if (painNotes.length > 0) {
    score -= 10;
    safetyFlagsEs.push(
      `Molestia reportada ("${painNotes.slice(0, 60)}"): usa rangos indoloros, ejercicios de alto SFR y consulta profesional si persiste.`
    );
  }

  const readinessScore = Math.max(0, Math.min(100, Math.round(score)));
  const readinessState: AthleticAssessmentReport['readinessState'] =
    readinessScore >= 75 ? 'optimal' : readinessScore >= 52 ? 'moderate' : 'recovery_needed';

  const recommendedSplitEs =
    targetDays <= 3
      ? 'Full Body 3 días (alta eficiencia por sesión)'
      : targetDays === 4
      ? 'Torso / Pierna 4 días (frecuencia 2x equilibrada)'
      : 'Push / Pull / Legs o Torso-Pierna + Especialización (5–6 días)';

  const startingVolumeTierEs =
    readinessState === 'recovery_needed'
      ? 'Volumen conservador (MV–MEV) con 2–3 RIR hasta recuperar fatiga'
      : input.level === 'beginner'
      ? 'MEV inicial (8–10 series/grupo grande) priorizando dominio técnico'
      : input.level === 'advanced'
      ? 'MEV → MAV alto con autoregulación por recuperación y descarga cada 4–5 semanas'
      : 'MEV → MAV medio (10–16 series/grupo grande) con progresión semanal de 3 a 1 RIR';

  return {
    readinessScore,
    readinessState,
    adherencePct,
    recommendedSplitEs,
    startingVolumeTierEs,
    strengthsEs,
    gapsEs,
    safetyFlagsEs,
  };
}

/**
 * Runtime implementation of the `profile-optimization` skill (Alba Fitness + Alba Social).
 */
export function evaluateProfileOptimization(
  profile: ProfileOptimizationInput
): ProfileOptimizationReport {
  const cleanName = (profile.displayName || '').trim();
  const cleanUser = (profile.username || '').trim().toLowerCase();
  const cleanBio = (profile.bio || '').trim();
  const hasAvatar = Boolean((profile.photoUrl || '').trim());
  const hasCover = Boolean((profile.coverUrl || '').trim());
  const hasAnthro = Boolean(profile.heightCm && profile.age && profile.sex);
  const hasGoalAndLevel = Boolean(profile.goal && profile.level && profile.weeklyTargetDays);
  const hasConsistency = (profile.streakDays || 0) >= 3;

  const checks: ProfileAuditCheck[] = [
    {
      id: 'identity_handle',
      labelEs: 'Nombre visible y @usuario limpio',
      passed: cleanName.length >= 3 && VALID_USERNAME_RE.test(cleanUser),
      points: 20,
      actionEs: 'Define tu nombre real y un @usuario corto en minúsculas (3–30 caracteres).',
    },
    {
      id: 'visual_identity',
      labelEs: 'Foto de perfil y portada configuradas',
      passed: hasAvatar && hasCover,
      points: 20,
      actionEs: hasAvatar
        ? 'Añade una foto de portada para completar tu presencia visual en Alba Social.'
        : 'Sube una foto de perfil nítida y una portada deportiva.',
    },
    {
      id: 'bio_clarity',
      labelEs: 'Biografía atlética clara (20–180 caracteres)',
      passed: cleanBio.length >= 20 && cleanBio.length <= 180,
      points: 20,
      actionEs: 'Escribe una bio breve indicando tu disciplina, objetivo actual o especialidad.',
    },
    {
      id: 'athletic_calibration',
      labelEs: 'Objetivo, nivel y datos antropométricos completos',
      passed: hasGoalAndLevel && hasAnthro,
      points: 20,
      actionEs: 'Completa estatura, edad, sexo y días meta para calibrar macros y volumen RP.',
    },
    {
      id: 'consistency_proof',
      labelEs: 'Constancia activa registrada (racha >= 3 días)',
      passed: hasConsistency,
      points: 20,
      actionEs: 'Registra tus sesiones esta semana para activar tu racha visible en el perfil.',
    },
  ];

  const score = checks.reduce((sum, c) => sum + (c.passed ? c.points : 0), 0);
  const tierEs: ProfileOptimizationReport['tierEs'] =
    score >= 80 ? 'Optimizado' : score >= 50 ? 'En progreso' : 'Incompleto';
  const nextActionsEs = checks.filter((c) => !c.passed).map((c) => c.actionEs);

  return {
    score,
    tierEs,
    checks,
    nextActionsEs,
  };
}

/**
 * Runtime implementation of the `social-media-setup` skill (Alba Social).
 */
export function evaluateSocialMediaSetup(
  input: SocialMediaSetupInput
): SocialMediaSetupReport {
  const cleanUser = (input.username || '').trim().toLowerCase();
  const cleanBio = (input.bio || '').trim();

  const checklist = [
    {
      id: 'handle_and_bio',
      labelEs: 'Identidad pública (@usuario + bio clara)',
      completed: VALID_USERNAME_RE.test(cleanUser) && cleanBio.length >= 20,
      tipEs: 'Usa un @usuario fácil de recordar y explica en 1 línea qué entrenas o compartes.',
    },
    {
      id: 'visual_branding',
      labelEs: 'Avatar y portada de perfil listos',
      completed: Boolean((input.photoUrl || '').trim()) && Boolean((input.coverUrl || '').trim()),
      tipEs: 'Mantén buena iluminación en el avatar y una portada limpia que destaque tu disciplina.',
    },
    {
      id: 'first_posts',
      labelEs: 'Al menos 3 publicaciones en Alba Social',
      completed: input.postsCount >= 3,
      tipEs: 'Publica tus primeros 3 hitos: rutina favorita, récord personal o plato de proteína.',
    },
    {
      id: 'story_highlights',
      labelEs: 'Historias destacadas organizadas',
      completed: input.highlightsCount >= 1,
      tipEs: 'Agrupa historias en destacados cortos como "PRs", "Rutinas" o "Nutrición".',
    },
    {
      id: 'community_engagement',
      labelEs: 'Notificaciones sociales y red inicial activa',
      completed: Boolean(input.hasNotificationsEnabled) || input.followersCount >= 5,
      tipEs: 'Activa notificaciones sociales para responder comentarios y construir tu comunidad.',
    },
  ];

  const completedCount = checklist.filter((item) => item.completed).length;
  const readinessScore = Math.round((completedCount / checklist.length) * 100);
  const stageEs: SocialMediaSetupReport['stageEs'] =
    readinessScore >= 80
      ? 'Listo para crecer'
      : readinessScore >= 40
      ? 'Base configurada'
      : 'Configuración inicial';

  return {
    readinessScore,
    stageEs,
    contentPillarsEs: [
      'Progreso y PRs semanales (prueba cuantitativa)',
      'Desgloses técnicos y rutinas efectivas',
      'Nutrición práctica y recetas altas en proteína',
      'Constancia, rachas y comunidad de gimnasio',
    ],
    checklist,
  };
}
