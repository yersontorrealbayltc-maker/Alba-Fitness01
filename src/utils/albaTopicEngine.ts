import { ENGINE_DISCIPLINES } from '../trainingEngine/disciplines.js';
import { ENGINE_EXERCISES } from '../trainingEngine/exercisesCatalog.js';
import {
  evaluateClinicalAndSafetyRisk,
  GENERAL_DOMAIN_GUIDES,
  matchMythInMessage,
  normalizeSpanishText,
  selectRelevantInstitutionalLinks,
  type MythEvaluationEntry,
  type SafetyEvaluationResult,
} from '../trainingEngine/generalKnowledgeBase.js';
import { ENGINE_OBJECTIVES } from '../trainingEngine/objectives.js';
import { RESEARCH_KNOWLEDGE_BASE } from '../trainingEngine/researchKnowledgeBase.js';
import { SKILLS_CATALOG } from '../trainingEngine/skillsCatalog.js';
import type {
  EngineDisciplineId,
  ResearchKnowledgeEntry,
  SkillDefinition,
} from '../trainingEngine/types.js';
import type {
  AlbaTopicId,
  AlbaTopicShiftInfo,
  EvidenceTier,
  ExternalSourceCitation,
} from '../types.js';

export interface AlbaTopicMeta {
  id: AlbaTopicId;
  label: string;
  disciplineId?: EngineDisciplineId;
  isSportsTopic: boolean;
  priorityWeight?: number;
  keywords: RegExp[];
}

export const ALBA_TOPIC_DEFINITIONS: readonly AlbaTopicMeta[] = [
  // 1. Pain red flags & medical emergencies (high specificity)
  {
    id: 'pain_red_flags',
    label: 'Dolor y señales de alerta',
    isSportsTopic: false,
    priorityWeight: 3.2,
    keywords: [
      /\b(?:dolor de pecho|dolor en el pecho|opresion toracica|opresion en el pecho|duele el corazon|desmay[oa]s?|desmaye|sincope|perdi el conocimiento|me mareo mucho|mareos al entrenar|mareos fuertes|no puedo respirar|falta de aire grave|palpitaciones (?:graves|fuertes)|vision negra|hormigueo en el brazo|perdida de fuerza repentina|senales de alerta)\b/i,
    ],
  },
  // 2. Infections, fever & antibiotics
  {
    id: 'infections_recovery',
    label: 'Infecciones, fiebre y recuperación',
    isSportsTopic: false,
    priorityWeight: 2.8,
    keywords: [
      /\b(?:fiebre|calentura|38\.?\d?|39\.?\d?|infeccion(?:es)?|antibiotic[oa]s?|amoxicilina|azitromicina|ciprofloxacino|levofloxacino|pus|amigdalitis|anginas|neumonia|covid|viral|bacteriana|recuperarme tras infeccion)\b/i,
    ],
  },
  // 3. Common illnesses & training
  {
    id: 'illness_training',
    label: 'Enfermedades y entrenamiento',
    isSportsTopic: false,
    priorityWeight: 2.6,
    keywords: [
      /\b(?:enferm[oa]s?|resfriado|catarro|gripe|gripa|dolor de garganta|congestion nasal|diarrea|vomit[oa]s?|gastroenteritis|asma|mocos|tos|estoy malito|entrenar enferm[oa]|volver tras enfermedad|dejar (?:mi )?medicacion|medicacion recetada|medicamento[s]?)\b/i,
    ],
  },
  // 4. Pregnancy & physical activity
  {
    id: 'pregnancy_activity',
    label: 'Embarazo y actividad física',
    isSportsTopic: false,
    priorityWeight: 3.1,
    keywords: [
      /\b(?:embaraz[a-z]*|gestacion|primer trimestre|segundo trimestre|tercer trimestre|posparto|postparto|puerperio|diastasis|suelo pelvico.*embaraz[a-z]*|feto|sangrado vaginal|acog)\b/i,
    ],
  },
  // 5. Menstruation & exercise
  {
    id: 'menstruation_exercise',
    label: 'Menstruación y ejercicio',
    isSportsTopic: false,
    priorityWeight: 2.6,
    keywords: [
      /\b(?:menstrua[a-z]*|menstrual[a-z]*|(?:mi|la|con la) regla(?! del?\b)|periodo menstrual|bajo el periodo|ovulacion|fase lutea|fase folicular|colicos|dismenorrea|sindrome premenstrual|spm|amenorrea|dolor menstrual|sangrado abundante)\b/i,
    ],
  },
  // 6. Masturbation, ejaculation & sexual activity
  {
    id: 'masturbation_sexual_activity',
    label: 'Masturbación y actividad sexual',
    isSportsTopic: false,
    priorityWeight: 4.0,
    keywords: [
      /\b(?:masturb[a-z]*|eyacul[a-z]*|semen|esperma|orgasm[a-z]*|paja|jalarsela|hacerse una|venire|venirse|abstinencia sexual|nofap|prolactina|liquido seminal)\b/i,
    ],
  },
  // 7. Sexuality & physical performance
  {
    id: 'sexuality_performance',
    label: 'Sexualidad y rendimiento físico',
    isSportsTopic: false,
    priorityWeight: 3.9,
    keywords: [
      /\b(?:sexo|sexual(?:idad)?|relaciones sexuales|tener relaciones|coito|libido|deseo sexual|erecci[a-z]*|disfuncion erectil|antes de competir|noche previa|rendimiento sexual|funcion sexual|intimidad|ansiedad de desempeno|polvo|coger antes)\b/i,
    ],
  },
  // 8. Men's health
  {
    id: 'mens_health',
    label: 'Salud masculina',
    isSportsTopic: false,
    priorityWeight: 3.2,
    keywords: [
      /\b(?:salud masculina|prostat[a-z]*|perineal|testicul[a-z]*|varicocele|espermatogenesis|fertilidad masculina|pene|glande|andrologo|urologo|kegel.*masculin[a-z]*|masculina.*pelvico|problema vascular|fatiga sexual)\b/i,
    ],
  },
  // 9. Women's health
  {
    id: 'womens_health',
    label: 'Salud femenina',
    isSportsTopic: false,
    priorityWeight: 3.3,
    keywords: [
      /\b(?:salud femenina|menopausia|perimenopausia|sop|ovario poliquistico|endometriosis|suelo pelvico|salud de la mujer|ginecolog[a-z]*|estrogenos|progesterona|densidad osea.*mujer|fitness femenino|pesos rosas|mujeres.*rutinas)\b/i,
    ],
  },
  // 10. Hormonal health
  {
    id: 'hormonal_health',
    label: 'Salud hormonal',
    isSportsTopic: false,
    priorityWeight: 3.1,
    keywords: [
      /\b(?:hormon[a-z]*|testosterona|cortisol|tiroides|hipotiroidismo|hipertiroidismo|insulina|igf[- ]?1|leptina|eje hpta|endocrin[oa]|dht)\b/i,
    ],
  },
  // 11. Substances, steroids & doping
  {
    id: 'substances_doping',
    label: 'Sustancias, esteroides y dopaje',
    isSportsTopic: false,
    priorityWeight: 3.6,
    keywords: [
      /\b(?:esteroide[s]?|anabolic[oa]s?|sarm[s]?|trembolona|deca|dianabol|winstrol|clembuterol|dopaje|doping|antidop[a-z]*|wada|ama|ciclo quimico|chuzarse|inyectarse testosterona|sin diagnostico|terapia hormonal.*recetada|pct|post ciclo)\b/i,
    ],
  },
  // 12. Alcohol, nicotine & drugs
  {
    id: 'alcohol_nicotine_drugs',
    label: 'Alcohol, nicotina y otras drogas',
    isSportsTopic: false,
    priorityWeight: 3.5,
    keywords: [
      /\b(?:alcohol|cerveza|vino|vodka|ron|borrachera|resaca|fumar|tabaco|nicotin[a-z]*|vaper|vapeo|vapear|cigarrill[oa]s?|marihuana|cannabis|thc|cbd|droga[s]?|cocaina)\b/i,
    ],
  },
  // 13. Body image & self-esteem
  {
    id: 'body_image_esteem',
    label: 'Imagen corporal y autoestima',
    isSportsTopic: false,
    priorityWeight: 2.6,
    keywords: [
      /\b(?:imagen corporal|autoestima|complejo|me veo gord[oa]|me veo flac[oa]|dismorfia|vigorexia|trastorno[s]? alimentario[s]?|anorexia|bulimia|atracon|vomitar comida|redes sociales|instagram.*saludable|cuerpos reales|cuerpo perfecto|espejo|iluminacion cenital|bascula.*(?:kilo|subi|grasa)|subi.*kilo[s]?.*(?:ayer|bascula)|gane grasa)\b/i,
    ],
  },
  // 14. Sports psychology & mental health
  {
    id: 'sports_psychology',
    label: 'Psicología deportiva y mental',
    isSportsTopic: false,
    priorityWeight: 2.8,
    keywords: [
      /\b(?:psicologia deportiva|ansiedad|depresion|estres mental|desmotivacion|sin ganas|burnout|miedo a fallar|nervios antes de competir|concentracion|salud mental|frustracion|disciplina mental|estado de animo|ayuda psicologica)\b/i,
    ],
  },
  // 15. Sports myths & controversies
  {
    id: 'sports_myths',
    label: 'Mitos y controversias deportivas',
    isSportsTopic: true,
    priorityWeight: 2.6,
    keywords: [
      /\b(?:mito|mitos|grasa.*musculo|grasa localizada|sudar adelgaza|fajas termicas|trajes termicos|hielo despues|agua fria.*hipertrofia|ventana anabolica|acido lactico.*agujetas|pesas frenan el crecimiento|cardio mata|entrenar todos los dias)\b/i,
    ],
  },
  // 16. Injuries & rehabilitation
  {
    id: 'injuries_rehab',
    label: 'Lesiones y readaptación',
    isSportsTopic: true,
    priorityWeight: 2.2,
    keywords: [
      /\b(?:lesion(?:es|o|ado)?|tendinitis|tendinopatia|fascitis(?: plantar)?|espolon|esguince|desgarro|contractura|hernia discal|protusion|manguito rotador|epicondilitis|epitrocleitis|menisco|ligamento|rehabilitacion|readaptacion|fisioterapia|traumatologia|dolor tendinoso|me duele (?:la planta del pie|el talon|el hombro|la rodilla|el tobillo|la muneca))\b/i,
    ],
  },
  // 17. Supplementation
  {
    id: 'supplementation',
    label: 'Suplementación deportiva',
    isSportsTopic: true,
    priorityWeight: 2.9,
    keywords: [
      /\b(?:creatina|creatine|proteina en polvo|whey|caseina|cafeina.*entrenar|pre[- ]?entreno|preworkout|beta[- ]?alanina|citrulina|electrolitos|magnesio|omega[- ]?3|vitamina d|bcaa|glutamina|ashwagandha|tribulus(?: terrestris)?|colageno|melatonina|suplement[a-z]*)\b/i,
      /\b(?:bcaa|tribulus(?: terrestris)?|creatina|beta[- ]?alanina|citrulina|colageno|ashwagandha)\b/i,
    ],
  },
  // 18. Nutrition
  {
    id: 'nutrition',
    label: 'Nutrición y macros',
    isSportsTopic: true,
    priorityWeight: 1.7,
    keywords: [
      /\b(?:nutricion|calorias|kcal|macros|macronutrientes|proteina|proteinas|carbohidratos|carbos|grasas|dieta|deficit|superavit|volumen limpio|comida[s]?|desayuno|almuerzo|cena|escaner|food scanner|ayuno|hambre|ambre|hidratacion|agua diaria|fruta|fibra|engorda)\b/i,
    ],
  },
  // 19. Sleep & recovery
  {
    id: 'recovery_sleep',
    label: 'Sueño y recuperación',
    isSportsTopic: true,
    priorityWeight: 1.9,
    keywords: [
      /\b(?:sueno|dormir|horas diarias|antes de acostarse|calidad de descanso|descanso(?!\s+(?:entre\s+series|de\s+\d+))|descansar|insomnio|siesta|fatiga|sobreentrenamiento|descarga|deload|cansado|agotado|agujetas|doms|recuperacion|recuperarse|estres(?!\s+mental))\b/i,
    ],
  },
  // 20. Gymnastics
  {
    id: 'gymnastics',
    label: 'Gimnasia artística y anillas',
    disciplineId: 'gymnastics',
    isSportsTopic: true,
    priorityWeight: 1.9,
    keywords: [
      /\b(?:gimnasia|anillas|iron cross|cruz de hierro|maltese|victorian|carusso|carmona|german hang|skin the cat|rto|potro|paralelas altas|brazos rectos)\b/i,
    ],
  },
  // 21. Weighted calisthenics
  {
    id: 'weighted_calisthenics',
    label: 'Calistenia con lastre',
    disciplineId: 'weighted_calisthenics',
    isSportsTopic: true,
    priorityWeight: 3.6,
    keywords: [
      /\b(?:lastre|lastrada|lastradas|lastrado|lastrados|streetlifting|cinturon de lastre|weighted pull|weighted dip|dominadas con peso|fondos con peso|dominadas lastradas|fondos lastrados)\b/i,
    ],
  },
  // 22. Advanced calisthenics & skills
  {
    id: 'calisthenics',
    label: 'Calistenia avanzada y skills',
    disciplineId: 'calisthenics',
    isSportsTopic: true,
    priorityWeight: 1.8,
    keywords: [
      /\b(?:front lever|back lever|planche|plancha|handstand|pino|vertical|muscle ?up|l[- ]?sit|v[- ]?sit|manna|human flag|bandera humana|hefesto|dragon flag|skills|calistenia)\b/i,
    ],
  },
  // 23. Basic calisthenics
  {
    id: 'calisthenics_basic',
    label: 'Calistenia básica',
    disciplineId: 'calisthenics',
    isSportsTopic: true,
    priorityWeight: 3.1,
    keywords: [
      /\b(?:calistenia basica|principiante calistenia|primera dominada|dominadas basicas|dominadas excentricas|dominadas con balanceo|flexiones|lagartijas(?: cerradas| abiertas)?|fondos en paralelas|peso corporal|barra del parque|sentadillas libres)\b/i,
    ],
  },
  // 24. Mobility & flexibility
  {
    id: 'mobility',
    label: 'Movilidad y flexibilidad',
    disciplineId: 'mobility',
    isSportsTopic: true,
    priorityWeight: 1.8,
    keywords: [
      /\b(?:movilidad|flexibilidad|estirar|estiram[a-z]*(?!.*tension mecanica)|split|splits|pica|pike|dorsiflexion|toracica|hombro rigido|cadera|rango articular|rom)\b/i,
    ],
  },
  // 25. Cardio & endurance
  {
    id: 'cardio_endurance',
    label: 'Cardio y resistencia',
    disciplineId: 'conditioning',
    isSportsTopic: true,
    priorityWeight: 1.7,
    keywords: [
      /\b(?:cardio|resistencia|aerobico|vo2(?:max)?|zona 2|correr|running|maraton|5k|10k|hiit|tabata|emom|intervalos|metcon|acondicionamiento|comba|cuerda|bicicleta|umbral aerobico|gemelos)\b/i,
    ],
  },
  // 26. Speed & power
  {
    id: 'speed_power',
    label: 'Velocidad y potencia',
    disciplineId: 'speed_power',
    isSportsTopic: true,
    priorityWeight: 1.8,
    keywords: [
      /\b(?:potencia|explosiv[oa]|explosividad|velocidad|pliometri[a-z]*|salto vertical|sprint[s]?|saltos|rfd|desarrollo de fuerza)\b/i,
    ],
  },
  // 27. Other sports performance
  {
    id: 'sports',
    label: 'Rendimiento en otros deportes',
    disciplineId: 'sports',
    isSportsTopic: true,
    priorityWeight: 1.7,
    keywords: [
      /\b(?:deporte|futbol|baloncesto|basquet|boxeo|artes marciales|mma|natacion|ciclismo|tenis|padel|atletismo|voleibol|crossfit|transferencia deportiva|partido|temporada|pretemporada)\b/i,
    ],
  },
  // 28. Strength & powerlifting
  {
    id: 'strength',
    label: 'Fuerza y powerlifting',
    disciplineId: 'strength',
    isSportsTopic: true,
    priorityWeight: 1.7,
    keywords: [
      /\b(?:fuerza maxima|powerlifting|1rm|rm|sentadilla pesada|peso muerto|press banca|press militar|subir peso|cargas maximas|barra olimpica|series pesadas|periodiz[a-z]*|fuerza)\b/i,
    ],
  },
  // 29. Hypertrophy & bodybuilding
  {
    id: 'hypertrophy',
    label: 'Hipertrofia y musculación',
    disciplineId: 'hypertrophy',
    isSportsTopic: true,
    priorityWeight: 1.5,
    keywords: [
      /\b(?:hipertrofia|masa muscular|crecimiento muscular|tension mecanica|crezcan|muscul[oa]|musculacion|volumen semanal|ganar musculo|estetica|pecho|espalda|piernas|hombros|brazos|brasos|biceps|triceps|cuadriceps|gluteo|rir|congestion|descanso entre series|gimnasio|pesas)\b/i,
    ],
  },
  // 30. App-specific technique & Alba Form
  {
    id: 'exercise_technique',
    label: 'Técnica y biomecánica',
    isSportsTopic: true,
    priorityWeight: 1.9,
    keywords: [
      /\b(?:alba form|video tecnico|correccion tecnica|ejecucion del ejercicio|tecnica de sentadilla|tecnica de dominada|tecnica de press)\b/i,
    ],
  },
  // 31. Anatomy & biomechanics
  {
    id: 'anatomy_biomechanics',
    label: 'Anatomía y biomecánica',
    isSportsTopic: true,
    priorityWeight: 2.1,
    keywords: [
      /\b(?:anatomia|biomecanica|brazo de momento|palanca[s]?|insercion(?:es)?|origen muscular|articulacion(?:es)?|tendon|ligamento|rotacion externa|escapula|antropometria|femur|angulo.*rodilla|angulo.*sentadilla|postura)\b/i,
    ],
  },
  // 32. Routine adjustment
  {
    id: 'routine_adjustment',
    label: 'Ajuste o cambio de rutina',
    isSportsTopic: true,
    priorityWeight: 1.7,
    keywords: [
      /\b(?:cambiar ejercicio|sustituir|reemplazar|ajustar peso|ajustar reps|mi rutina|rutina actual|dividir dias|split semanal|mesociclo|mi programa)\b/i,
    ],
  },
  // 33. Challenges & stats
  {
    id: 'challenges_stats',
    label: 'Retos, racha y progreso',
    isSportsTopic: true,
    priorityWeight: 2.0,
    keywords: [
      /\b(?:retos|reto|racha|asistencia|estadisticas|progreso|imc|peso corporal|pesaje|consistencia|adherencia)\b/i,
    ],
  },
  // 34. Human physiology
  {
    id: 'human_physiology',
    label: 'Fisiología humana',
    isSportsTopic: false,
    priorityWeight: 1.9,
    keywords: [
      /\b(?:fisiologia|atp|mitocondri[a-z]*|sintesis proteica|mtor|sistema nervioso|calambre[s]?|sudor|sudoracion|homeostasis|glucogeno|metabolismo|termogenesis|tiritona|tiembla.*frio|frecuencia cardiaca|tension arterial|presion arterial|circulacion|digestion)\b/i,
    ],
  },
  // 35. General science
  {
    id: 'general_science',
    label: 'Ciencia general',
    isSportsTopic: false,
    priorityWeight: 1.7,
    keywords: [
      /\b(?:ciencia|cientific[oa]|meta[- ]?analisis|ensayo[s]? clinico[s]?|pubmed|evidencia cientifica|metodo cientifico|fisica|quimica|biologia|evolucion|genetica|adn|neurociencia|astronomia|espacio|gravedad)\b/i,
    ],
  },
  // 36. Daily habits & lifestyle
  {
    id: 'daily_habits',
    label: 'Hábitos y vida cotidiana',
    isSportsTopic: false,
    priorityWeight: 2.1,
    keywords: [
      /\b(?:habito[s]?|vida cotidiana|rutina diaria|pasos diarios|neat|sedentarismo|oficina|trabajar sentado|laburo sentado|pantalla[s]?|luz solar|cafe por la manana|ducha fria|productividad|organizar mi dia|horario[s]? de comidas)\b/i,
    ],
  },
  // 37. Curiosities, humor & hypothetical questions
  {
    id: 'curiosities_hypotheses',
    label: 'Curiosidades y preguntas raras',
    isSportsTopic: false,
    priorityWeight: 3.0,
    keywords: [
      /\b(?:curiosidad|pregunta rara|pregunta tonta|hipotetic[oa]|hipoteticamente|que pasaria si|cuantas calorias quema reirse|si entreno en la luna|gravedad cero|superheroe|dinosaurio|broma|chiste|jajaja|jaja|absurdo|ridiculo|raro|pizza entera|se anulan las calorias)\b/i,
    ],
  },
];

const TOPIC_MAP = new Map<AlbaTopicId, AlbaTopicMeta>(
  ALBA_TOPIC_DEFINITIONS.map((item) => [item.id, item])
);

const EXTRA_TOPIC_LABELS: Partial<Record<AlbaTopicId, string>> = {
  general_planning: 'Planificación general',
  general_unclassified: 'Consulta abierta general',
};

export function getTopicLabel(topicId: AlbaTopicId): string {
  return TOPIC_MAP.get(topicId)?.label || EXTRA_TOPIC_LABELS[topicId] || 'Consulta abierta general';
}

export function getDisciplineForTopic(topicId: AlbaTopicId): EngineDisciplineId | undefined {
  return TOPIC_MAP.get(topicId)?.disciplineId;
}

export function isSportsTrainingTopic(topicId: AlbaTopicId): boolean {
  if (topicId === 'general_planning') return true;
  if (topicId === 'general_unclassified') return false;
  return TOPIC_MAP.get(topicId)?.isSportsTopic ?? false;
}

export function stripWorkoutContextPrefix(rawMessage: string): string {
  return rawMessage
    .replace(/^\[Contexto sesión en curso:[^\]]*\]\s*/i, '')
    .trim();
}

const GENERIC_FOLLOW_UP_PATTERNS: readonly RegExp[] = [
  /^[\s¿¡]*(?:si|ok|vale|perfecto|gracias|genial|entiendo|claro|dale|hecho|listo)[.!?\s]*$/i,
  /^[\s¿¡]*(?:y\s+)?(?:por que|como|cuando|cuanto|cual)[?\s]*$/i,
  /\b(?:cuantas series|cuantas reps|cuantas veces|cuanto descanso|cuantos minutos|cuanto tiempo|dame un ejemplo|como empiezo|que mas|explicalo|explicame|continua|sigue|detallame|profundiza|por que pasa eso|seguro)\b/i,
];

const FOLLOW_UP_OPENER_RX =
  /^[\s¿¡]*(?:y\s+(?:si|como|cuando|cuanto|cuantos|cuantas|que|donde|con|en|para|tras|despues|al)|entonces\b|pero\s+si\b|en ese caso\b|a partir de ahi\b)/i;

function scoreTopics(cleanMessage: string): Array<{ meta: AlbaTopicMeta; score: number }> {
  const normalized = normalizeSpanishText(cleanMessage);
  const results: Array<{ meta: AlbaTopicMeta; score: number }> = [];

  for (const def of ALBA_TOPIC_DEFINITIONS) {
    let rawMatches = 0;
    for (const rx of def.keywords) {
      const globalRx = new RegExp(rx.source, rx.flags.includes('g') ? rx.flags : `${rx.flags}g`);
      const matches = normalized.match(globalRx);
      if (matches && matches.length > 0) {
        rawMatches += matches.length;
      }
    }
    if (rawMatches > 0) {
      const weight = def.priorityWeight ?? 1;
      results.push({ meta: def, score: rawMatches * weight });
    }
  }

  // Boost sports_myths whenever a known myth pattern from MYTHS_AND_CONTROVERSIES matches
  const matchedMyth = matchMythInMessage(normalized);
  if (matchedMyth) {
    const mythMeta = TOPIC_MAP.get('sports_myths');
    if (mythMeta) {
      const existing = results.find((r) => r.meta.id === 'sports_myths');
      if (existing) {
        existing.score += 5.0;
      } else {
        results.push({ meta: mythMeta, score: 6.0 });
      }
    }
  }

  results.sort((a, b) => b.score - a.score);
  return results;
}

export function isGenericConversationFollowUp(message: string): boolean {
  const clean = stripWorkoutContextPrefix(message).trim();
  const normalized = normalizeSpanishText(clean);
  if (!normalized) return true;
  if (GENERIC_FOLLOW_UP_PATTERNS.some((rx) => rx.test(normalized))) {
    const matchedTopics = scoreTopics(clean);
    return matchedTopics.length === 0;
  }
  return normalized.split(/\s+/).length <= 3 && scoreTopics(clean).length === 0;
}

export interface TopicDetectionResult {
  topicId: AlbaTopicId;
  topicLabel: string;
  disciplineId?: EngineDisciplineId;
  isSportsTopic: boolean;
  isGenericFollowUp: boolean;
}

export function detectConversationTopic(
  message: string,
  previousTopicId?: AlbaTopicId | null
): TopicDetectionResult {
  const clean = stripWorkoutContextPrefix(message);
  const normalized = normalizeSpanishText(clean);
  const scored = scoreTopics(clean);
  const explicitShiftCue = /\b(?:cambiando de tema|otra pregunta|ahora sobre|aparte de eso)\b/i.test(
    normalized
  );

  // Contextual continuation: if a topic is already active and user opens with "¿Y si... / ¿Y cuánto... / ¿Y en qué...?"
  // without an explicit topic change cue and without multi-topic divergence
  if (
    previousTopicId &&
    !explicitShiftCue &&
    FOLLOW_UP_OPENER_RX.test(normalized) &&
    (scored.length === 0 ||
      (scored.length === 1 && scored[0].score <= 3.9 && scored[0].meta.id !== previousTopicId))
  ) {
    return {
      topicId: previousTopicId,
      topicLabel: getTopicLabel(previousTopicId),
      disciplineId: getDisciplineForTopic(previousTopicId),
      isSportsTopic: isSportsTrainingTopic(previousTopicId),
      isGenericFollowUp: true,
    };
  }

  if (scored.length > 0) {
    const top = scored[0].meta;
    return {
      topicId: top.id,
      topicLabel: top.label,
      disciplineId: top.disciplineId,
      isSportsTopic: top.isSportsTopic,
      isGenericFollowUp: false,
    };
  }

  const generic = isGenericConversationFollowUp(clean);
  if (previousTopicId && generic) {
    return {
      topicId: previousTopicId,
      topicLabel: getTopicLabel(previousTopicId),
      disciplineId: getDisciplineForTopic(previousTopicId),
      isSportsTopic: isSportsTrainingTopic(previousTopicId),
      isGenericFollowUp: true,
    };
  }

  // Classify explicit training-planning requests vs open general queries (excluding clinical medication queries)
  const looksLikeTrainingPlanning =
    /\b(?:rutina|entrenamiento|programa|mesociclo|plan semanal)\b/i.test(normalized) &&
    !/\b(?:espejo|medicacion|cuerpo|Redes)\b/i.test(normalized);

  if (looksLikeTrainingPlanning) {
    return {
      topicId: 'general_planning',
      topicLabel: 'Planificación general',
      isSportsTopic: true,
      isGenericFollowUp: generic,
    };
  }

  return {
    topicId: 'general_unclassified',
    topicLabel: 'Consulta abierta general',
    isSportsTopic: false,
    isGenericFollowUp: generic,
  };
}

const PUBMED_ELIGIBLE_TOPICS = new Set<AlbaTopicId>([
  'illness_training',
  'infections_recovery',
  'pregnancy_activity',
  'hormonal_health',
  'mens_health',
  'womens_health',
  'pain_red_flags',
  'substances_doping',
  'alcohol_nicotine_drugs',
  'sexuality_performance',
  'masturbation_sexual_activity',
  'menstruation_exercise',
  'injuries_rehab',
  'recovery_sleep',
  'anatomy_biomechanics',
  'body_image_esteem',
  'sports_psychology',
  'general_science',
  'human_physiology',
  'sports_myths',
]);

const CLINICAL_OR_STUDY_TRIGGER_RX =
  /\b(estudio|estudios|evidencia|metaanalisis|cientifico|pubmed|oms|who|acsm|guia clinica|actualidad|2024|2025|2026|ultimo|reciente|medicamento|antibiotico|ibuprofeno|paracetamol|aine|aspirina|melatonina|ashwagandha|magnesio|vitamina|creatina|cafeina|colageno|probiotico|electrolitos|vacuna|tendinopatia|fascitis|menisco|cortisol|prolactina|testosterona|estrogeno|tiroides|riesgo|efectos secundarios|seguro tomar)\b/i;

export function needsPubMedLookup(message: string, topicId: AlbaTopicId): boolean {
  const norm = normalizeSpanishText(message);
  if (PUBMED_ELIGIBLE_TOPICS.has(topicId)) {
    return true;
  }
  return CLINICAL_OR_STUDY_TRIGGER_RX.test(norm);
}

export function needsWebGroundingLookup(message: string, topicId: AlbaTopicId): boolean {
  const norm = normalizeSpanishText(message);
  if (
    topicId === 'general_science' ||
    topicId === 'general_unclassified' ||
    topicId === 'curiosities_hypotheses' ||
    topicId === 'daily_habits'
  ) {
    return true;
  }
  return /\b(2024|2025|2026|ultimo estudio|reciente|actualidad|evidencia actual)\b/i.test(norm);
}

export function needsExternalSourceLookup(message: string, topicId: AlbaTopicId): boolean {
  return needsPubMedLookup(message, topicId) || needsWebGroundingLookup(message, topicId);
}


export interface TopicShiftEvaluation extends TopicDetectionResult {
  topicShift: AlbaTopicShiftInfo | null;
}

export function evaluateTopicShift(params: {
  message: string;
  previousTopicId?: AlbaTopicId | null;
  pausedTopicIds?: AlbaTopicId[];
}): TopicShiftEvaluation {
  const detected = detectConversationTopic(params.message, params.previousTopicId);
  const prevId = params.previousTopicId || null;

  if (
    !prevId ||
    detected.isGenericFollowUp ||
    detected.topicId === prevId ||
    detected.topicId === 'general_planning' ||
    detected.topicId === 'general_unclassified'
  ) {
    return {
      ...detected,
      topicShift: null,
    };
  }

  if (/^(retomemos el tema anterior|dejar en pausa)/i.test(stripWorkoutContextPrefix(params.message))) {
    return {
      ...detected,
      topicShift: null,
    };
  }

  const prevLabel = getTopicLabel(prevId);
  const currLabel = detected.topicLabel;

  return {
    ...detected,
    topicShift: {
      detected: true,
      previousTopicId: prevId,
      previousTopicLabel: prevLabel,
      currentTopicId: detected.topicId,
      currentTopicLabel: currLabel,
      confirmationPrompt: `Cambiaste a ${currLabel}. ¿Aún quieres continuar luego con ${prevLabel} o prefieres dejarlo en pausa por ahora?`,
      suggestedResumePrompt: `Retomemos el tema anterior (${prevLabel}). ¿Cuál era el punto clave o el siguiente paso práctico?`,
    },
  };
}

export interface MultiDisciplineKnowledgeSnapshot {
  guidanceMode: 'exploratory' | 'personalized';
  topicId: AlbaTopicId;
  topicLabel: string;
  isSportsRelated: boolean;
  disciplineLabel?: string;
  matchedSkill?: SkillDefinition;
  matchedMyth?: MythEvaluationEntry;
  safetyEvaluation: SafetyEvaluationResult;
  evidenceTierSummary: EvidenceTier;
  institutionalLinks: ExternalSourceCitation[];
  matchingExercises: Array<{ id: string; name: string; muscleGroup: string; difficulty: string }>;
  relevantResearch: ResearchKnowledgeEntry[];
  educationalSummary: string;
  prerequisiteNote?: string;
  suggestedDisciplineId?: EngineDisciplineId;
  suggestedGoalPrompt?: string;
}

function matchSkillInMessage(lower: string): SkillDefinition | undefined {
  if (/planche|plancha/.test(lower)) {
    return SKILLS_CATALOG.find((s) => s.id === 'skill_full_planche');
  }
  if (/front[- ]?lever/.test(lower)) {
    return SKILLS_CATALOG.find((s) => s.id === 'skill_front_lever');
  }
  if (/back[- ]?lever|german[- ]?hang|skin[- ]?the[- ]?cat/.test(lower)) {
    return SKILLS_CATALOG.find((s) => s.id === 'skill_back_lever');
  }
  if (/handstand|pino|hspu|vertical/.test(lower)) {
    return SKILLS_CATALOG.find((s) => s.id === 'skill_handstand');
  }
  if (/l[- ]?sit|v[- ]?sit|manna/.test(lower)) {
    return SKILLS_CATALOG.find((s) => s.id === 'skill_lsit_manna');
  }
  if (/human[- ]?flag|bandera/.test(lower)) {
    return SKILLS_CATALOG.find((s) => s.id === 'skill_human_flag');
  }
  if (/muscle[- ]?up|hefesto/.test(lower)) {
    return SKILLS_CATALOG.find((s) => s.id === 'skill_muscle_up');
  }
  if (/iron[- ]?cross|cruz|maltese|victorian/.test(lower)) {
    return SKILLS_CATALOG.find((s) => s.id === 'skill_iron_cross');
  }
  if (/carusso/.test(lower)) {
    return SKILLS_CATALOG.find((s) => s.id === 'skill_carusso_rings');
  }
  if (/carmona/.test(lower)) {
    return SKILLS_CATALOG.find((s) => s.id === 'skill_carmona_rings');
  }
  return undefined;
}

export function buildMultiDisciplineKnowledgeSnapshot(params: {
  topicId: AlbaTopicId;
  message: string;
  activePrograms?: Array<{ disciplineId: string; title: string }>;
  routineDisciplines?: string[];
  attendanceCount?: number;
  nutritionLogsCount?: number;
}): MultiDisciplineKnowledgeSnapshot {
  const clean = stripWorkoutContextPrefix(params.message);
  const normalized = normalizeSpanishText(clean);
  const topicLabel = getTopicLabel(params.topicId);
  const isSportsRelated = isSportsTrainingTopic(params.topicId);
  const mappedDiscipline = getDisciplineForTopic(params.topicId);
  const matchedSkill = isSportsRelated ? matchSkillInMessage(normalized) : undefined;
  const matchedMyth = matchMythInMessage(normalized);
  const safetyEvaluation = evaluateClinicalAndSafetyRisk(normalized, params.topicId);
  const institutionalLinks = selectRelevantInstitutionalLinks(params.topicId);

  const userDisciplineSet = new Set<string>([
    ...(params.activePrograms || []).map((p) => p.disciplineId),
    ...(params.routineDisciplines || []).filter(Boolean),
  ]);

  const hasHistoryInDiscipline = mappedDiscipline
    ? userDisciplineSet.has(mappedDiscipline)
    : false;
  const hasNutritionHistory = (params.nutritionLogsCount || 0) > 0;
  const hasAttendanceHistory = (params.attendanceCount || 0) > 0;

  let guidanceMode: 'exploratory' | 'personalized' = 'exploratory';
  if (params.topicId === 'nutrition' && hasNutritionHistory) {
    guidanceMode = 'personalized';
  } else if (
    (params.topicId === 'routine_adjustment' || params.topicId === 'challenges_stats') &&
    hasAttendanceHistory
  ) {
    guidanceMode = 'personalized';
  } else if (mappedDiscipline && hasHistoryInDiscipline && hasAttendanceHistory) {
    guidanceMode = 'personalized';
  }

  const disciplineDef = mappedDiscipline
    ? ENGINE_DISCIPLINES.find((d) => d.id === mappedDiscipline)
    : undefined;

  const researchFilter = (entry: ResearchKnowledgeEntry): boolean => {
    if (params.topicId === 'nutrition' || params.topicId === 'supplementation') {
      return entry.id === 'study-morton-2018-protein';
    }
    if (params.topicId === 'recovery_sleep') {
      return entry.id === 'study-dattilo-2020-sleep';
    }
    if (params.topicId === 'mobility') {
      return entry.discipline === 'mobility';
    }
    if (
      params.topicId === 'cardio_endurance' ||
      params.topicId === 'speed_power' ||
      params.topicId === 'sports'
    ) {
      return entry.discipline === 'conditioning' || entry.discipline === 'strength';
    }
    if (
      params.topicId === 'calisthenics' ||
      params.topicId === 'calisthenics_basic' ||
      params.topicId === 'weighted_calisthenics'
    ) {
      return entry.discipline === 'calisthenics' || entry.discipline === 'strength';
    }
    if (params.topicId === 'gymnastics') {
      return entry.discipline === 'gymnastics' || entry.discipline === 'calisthenics';
    }
    if (mappedDiscipline) {
      return entry.discipline === mappedDiscipline || entry.discipline === 'general';
    }
    return entry.discipline === 'general';
  };

  let relevantResearch: ResearchKnowledgeEntry[] = [];
  if (isSportsRelated) {
    relevantResearch = RESEARCH_KNOWLEDGE_BASE.filter(researchFilter).slice(0, 3);
    if (relevantResearch.length === 0) {
      relevantResearch = RESEARCH_KNOWLEDGE_BASE.slice(0, 2);
    }
  } else if (
    params.topicId === 'sexuality_performance' ||
    params.topicId === 'masturbation_sexual_activity' ||
    params.topicId === 'illness_training' ||
    params.topicId === 'hormonal_health'
  ) {
    relevantResearch = RESEARCH_KNOWLEDGE_BASE.filter((r) => r.discipline === 'general').slice(0, 2);
  }

  const matchingExercises =
    isSportsRelated && mappedDiscipline
      ? ENGINE_EXERCISES.filter((ex) => ex.disciplines.includes(mappedDiscipline))
          .slice(0, 4)
          .map((ex) => ({
            id: ex.id,
            name: ex.name,
            muscleGroup: ex.muscleGroup,
            difficulty: ex.difficulty,
          }))
      : [];

  let prerequisiteNote: string | undefined;
  if (matchedSkill) {
    const t = matchedSkill.prerequisiteThresholds;
    const reqParts: string[] = [];
    if (t.minPullUps) reqParts.push(`${t.minPullUps}+ dominadas estrictas`);
    if (t.minDips) reqParts.push(`${t.minDips}+ fondos estrictos`);
    if (t.minPushUps) reqParts.push(`${t.minPushUps}+ flexiones estrictas`);
    if (t.minHollowSec) reqParts.push(`${t.minHollowSec}s hollow body`);
    if (t.minRingSupportSec) reqParts.push(`${t.minRingSupportSec}s soporte en anillas`);
    if (t.minWeightedPullUpKg) reqParts.push(`+${t.minWeightedPullUpKg} kg dominada lastrada`);
    if (t.minWeightedDipKg) reqParts.push(`+${t.minWeightedDipKg} kg fondo lastrado`);
    if (t.minWallHsSec) reqParts.push(`${t.minWallHsSec}s pino en pared`);

    const stepPreview = matchedSkill.progressionSteps
      .slice(0, 3)
      .map((s) => `${s.order}. ${s.name}`)
      .join(' -> ');

    prerequisiteNote = `Prerrequisitos orientativos de ${matchedSkill.name}: ${
      reqParts.length > 0 ? reqParts.join(', ') : 'base articular y control escapular'
    }. Progresión inicial recomendada: ${stepPreview}. Demandas articulares clave: ${matchedSkill.jointDemands[0]}.`;
  }

  let educationalSummary = '';
  let suggestedGoalPrompt: string | undefined;
  let evidenceTierSummary: EvidenceTier = 'evidencia_moderada';

  const domainGuide = GENERAL_DOMAIN_GUIDES[params.topicId];

  if (matchedMyth) {
    const verdictLabel =
      matchedMyth.verdict === 'falso'
        ? 'Mito falso'
        : matchedMyth.verdict === 'verdadero'
        ? 'Afirmación verdadera'
        : 'Tema matizado';
    evidenceTierSummary = matchedMyth.evidenceTier;
    educationalSummary = `${matchedMyth.title} [${verdictLabel}]. ${matchedMyth.explanation} En la práctica: ${matchedMyth.practicalTakeaway}`;
  } else if (domainGuide) {
    evidenceTierSummary = domainGuide.evidenceTier;
    educationalSummary = `${domainGuide.summary}\n${domainGuide.keyNuances.map((n) => `• ${n}`).join('\n')}`;
  } else if (params.topicId === 'supplementation') {
    evidenceTierSummary = 'evidencia_solida';
    educationalSummary =
      'Orientación sobre suplementación deportiva: la base real siempre es cubrir ingesta calórica, proteína diaria (1.6–2.0 g/kg en entrenamiento de fuerza) y descanso. A nivel de evidencia, el monohidrato de creatina (3–5 g/día continuos, sin fase de carga obligatoria) es la opción con mayor respaldo para fuerza y potencia; la proteína en polvo es simplemente una vía práctica para completar macros y los electrolitos ayudan en sesiones largas o con alta sudoración.';
  } else if (params.topicId === 'recovery_sleep') {
    evidenceTierSummary = 'evidencia_solida';
    educationalSummary =
      'Orientación sobre descanso y recuperación: dormir menos de 7 horas reduce la recuperación neuromuscular, empeora la tolerancia al volumen y eleva la fatiga percibida (RPE). Prioriza 7–9 h consistentes, separa sesiones muy demandantes del mismo patrón al menos 48 h y aplica una semana de descarga (-30% a -40% de series manteniendo técnica) cuando el rendimiento o el sueño empeoren varios días seguidos.';
  } else if (params.topicId === 'mobility') {
    evidenceTierSummary = 'evidencia_moderada';
    educationalSummary =
      'Orientación en movilidad y flexibilidad: acumular ~5 minutos semanales por grupo/articulación mediante trabajo controlado (series de 30–45 s combinando estiramiento y control activo al final del rango) mejora el ROM útil para sentadilla, overhead y calistenia sin restar fuerza si se ubica al final de la sesión o en bloques dedicados.';
    suggestedGoalPrompt = 'Programa de movilidad funcional 3 días centrado en hombro, cadera y tobillo';
  } else if (params.topicId === 'cardio_endurance') {
    evidenceTierSummary = 'evidencia_solida';
    educationalSummary =
      'Orientación en resistencia, cardio y HIIT: combinar 2–3 sesiones en Zona 2 (ritmo conversacional, bajo desgaste) con 1–2 bloques de intervalos de alta intensidad (HIIT/Tabata/EMOM) eleva VO2máx sin interferir en exceso con tus sesiones de fuerza si separas los estímulos pesados.';
    suggestedGoalPrompt = 'Plan de acondicionamiento híbrido Zona 2 + HIIT 3 días';
  } else if (params.topicId === 'speed_power') {
    evidenceTierSummary = 'evidencia_moderada';
    educationalSummary =
      'Orientación en velocidad y potencia: la potencia máxima exige intención explosiva en la fase concéntrica con fatiga baja (series cortas de 2–5 reps o pliometría limpia, descansos completos de 2–3 minutos) antes de acumular volumen fatigante.';
    suggestedGoalPrompt = 'Programa de potencia y pliometría atlética 3 días';
  } else if (params.topicId === 'sports') {
    evidenceTierSummary = 'evidencia_moderada';
    educationalSummary =
      'Orientación para rendimiento deportivo: el entrenamiento fuera de pista busca transferir fuerza unilateral, estabilidad de core/tobillo y capacidad de repetir esfuerzos (RSA) sin llegar sobrecargado a tu deporte principal.';
    suggestedGoalPrompt = 'Programa de preparación física complementaria para deporte';
  } else if (params.topicId === 'calisthenics_basic') {
    evidenceTierSummary = 'evidencia_moderada';
    educationalSummary =
      'En calistenia básica se construye fuerza relativa con patrones fundamentales (dominadas o remos inclinados, flexiones graduadas, fondos y sentadillas), progresando por palanca, rango de movimiento y repeticiones limpias cerca de RIR 1–3 antes de pasar a habilidades avanzadas.';
    suggestedGoalPrompt = 'Programa de calistenia básica 3 días para dominar flexiones, fondos y dominadas';
  } else if (params.topicId === 'gymnastics' || params.topicId === 'calisthenics') {
    evidenceTierSummary = matchedSkill ? 'criterio_tecnico' : 'evidencia_moderada';
    const objPreview = ENGINE_OBJECTIVES.filter(
      (o) => o.disciplineId === (mappedDiscipline || 'calisthenics')
    )
      .slice(0, 3)
      .map((o) => o.shortLabel)
      .join(' · ');
    educationalSummary = matchedSkill
      ? `${matchedSkill.name}: ${matchedSkill.anatomicalNotes} Se dosifica con series submáximas de alta calidad técnica (6–15 s o bajas repeticiones limpias lejos del fallo) respetando la adaptación tendinosa.`
      : `En ${disciplineDef?.label || topicLabel} puedes trabajar por objetivos claros (${objPreview || 'base corporal, skills o anillas'}) sin necesidad de cambiar tu rutina actual hasta que tú decidas crear un plan.`;
    suggestedGoalPrompt = `Programa de ${disciplineDef?.label || 'calistenia'} adaptado a mis métricas actuales`;
  } else if (params.topicId === 'weighted_calisthenics') {
    evidenceTierSummary = 'evidencia_moderada';
    educationalSummary =
      'Orientación en calistenia lastrada (Streetlifting): prioriza dominadas y fondos con lastre externo progresivo en rangos de 3–6 reps (RIR 2–3) con descansos de 2.5–4 minutos para proteger codos y hombros mientras sube la fuerza relativa.';
    suggestedGoalPrompt = 'Programa de calistenia con lastre 3 días para subir dominadas y fondos';
  } else if (params.topicId === 'hypertrophy' || params.topicId === 'strength') {
    evidenceTierSummary = 'evidencia_solida';
    educationalSummary =
      params.topicId === 'strength'
        ? 'Orientación en fuerza máxima: enfócate en multiarticulares principales a 3–6 repeticiones (RIR 2–4, descansos de 3 min) con progresión semanal medible de carga o calidad técnica.'
        : 'Orientación en hipertrofia: apunta a 10–18 series semanales efectivas por grupo muscular repartidas en 2 frecuencias semanales, trabajando cerca de RIR 1–3 y priorizando técnica consistente.';
    suggestedGoalPrompt =
      params.topicId === 'strength'
        ? 'Programa de fuerza máxima 3-4 días en multiarticulares'
        : 'Programa de hipertrofia equilibrado 4 días';
  } else if (disciplineDef) {
    evidenceTierSummary = 'evidencia_moderada';
    educationalSummary = `${disciplineDef.label}: ${disciplineDef.description}`;
    suggestedGoalPrompt = `Programa de ${disciplineDef.label}`;
  } else {
    evidenceTierSummary =
      params.topicId === 'general_unclassified' ? 'informacion_incierta' : 'evidencia_moderada';
    educationalSummary =
      'Puedes preguntarme libremente sobre deporte, fisiología humana, sexualidad y rendimiento, enfermedades comunes, mitos, ciencia general o hábitos cotidianos. Cuando el tema depende de estudios preliminares o contexto individual, lo aclararé con transparencia.';
  }

  return {
    guidanceMode,
    topicId: params.topicId,
    topicLabel,
    isSportsRelated,
    disciplineLabel: disciplineDef?.label,
    matchedSkill,
    matchedMyth,
    safetyEvaluation,
    evidenceTierSummary,
    institutionalLinks,
    matchingExercises,
    relevantResearch,
    educationalSummary,
    prerequisiteNote,
    suggestedDisciplineId: isSportsRelated ? mappedDiscipline : undefined,
    suggestedGoalPrompt: isSportsRelated ? suggestedGoalPrompt : undefined,
  };
}
