import type { AlbaTopicId } from '../types.js';

/**
 * Lightweight topic label & prefix utilities kept separate from `albaTopicEngine.ts`
 * so app-shell services (such as `coachHistoryService`) never statically pull
 * `exercisesCatalog`, `skillsCatalog`, or `generalKnowledgeBase` into the initial bundle.
 */
export const ALBA_TOPIC_LABELS: Readonly<Record<AlbaTopicId, string>> = {
  pain_red_flags: 'Dolor y señales de alerta',
  infections_recovery: 'Infecciones, fiebre y recuperación',
  illness_training: 'Enfermedades y entrenamiento',
  pregnancy_activity: 'Embarazo y actividad física',
  menstruation_exercise: 'Menstruación y ejercicio',
  masturbation_sexual_activity: 'Masturbación y actividad sexual',
  sexuality_performance: 'Sexualidad y rendimiento físico',
  mens_health: 'Salud masculina',
  womens_health: 'Salud femenina',
  hormonal_health: 'Salud hormonal',
  substances_doping: 'Sustancias, esteroides y dopaje',
  alcohol_nicotine_drugs: 'Alcohol, nicotina y otras drogas',
  body_image_esteem: 'Imagen corporal y autoestima',
  sports_psychology: 'Psicología deportiva y mental',
  sports_myths: 'Mitos y controversias deportivas',
  injuries_rehab: 'Lesiones y readaptación',
  supplementation: 'Suplementación deportiva',
  nutrition: 'Nutrición y macros',
  recovery_sleep: 'Sueño y recuperación',
  gymnastics: 'Gimnasia artística y anillas',
  weighted_calisthenics: 'Calistenia con lastre',
  calisthenics: 'Calistenia avanzada y skills',
  calisthenics_basic: 'Calistenia básica',
  mobility: 'Movilidad y flexibilidad',
  cardio_endurance: 'Cardio y resistencia',
  speed_power: 'Velocidad y potencia',
  sports: 'Rendimiento en otros deportes',
  strength: 'Fuerza y powerlifting',
  hypertrophy: 'Hipertrofia y musculación',
  exercise_technique: 'Técnica y biomecánica',
  anatomy_biomechanics: 'Anatomía y biomecánica',
  routine_adjustment: 'Ajuste o cambio de rutina',
  challenges_stats: 'Retos, racha y progreso',
  human_physiology: 'Fisiología humana',
  general_science: 'Ciencia general',
  daily_habits: 'Hábitos y vida cotidiana',
  curiosities_hypotheses: 'Curiosidades y preguntas raras',
  general_planning: 'Planificación general',
  general_unclassified: 'Consulta abierta general',
};

export const VALID_ALBA_TOPIC_IDS: ReadonlySet<AlbaTopicId> = new Set<AlbaTopicId>(
  Object.keys(ALBA_TOPIC_LABELS) as AlbaTopicId[]
);

export function getTopicLabel(topicId: AlbaTopicId): string {
  return ALBA_TOPIC_LABELS[topicId] || 'Consulta abierta general';
}

export function stripWorkoutContextPrefix(rawMessage: string): string {
  return rawMessage
    .replace(/^\[Contexto sesión en curso:[^\]]*\]\s*/i, '')
    .trim();
}
