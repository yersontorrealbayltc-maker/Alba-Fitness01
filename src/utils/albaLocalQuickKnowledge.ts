/**
 * Respaldo local de conocimiento abierto para Alba Intelligence.
 *
 * Se usa SOLO cuando Gemini no responde (error, timeout, respuesta no JSON, offline).
 * Objetivos:
 *  1. Resolver preguntas de seguimiento ("¿y cuáles serían los beneficios?") usando el
 *     historial, para que no se pierda el sujeto de la conversación.
 *  2. Responder con contenido real y prudente a temas frecuentes (ej. entrenar descalzo)
 *     en vez de devolver una frase genérica que parece una respuesta pero no responde nada.
 *
 * Reglas de contenido: sin cifras inventadas, sin DOIs ni estudios inventados, con matices.
 */

export interface LocalQuickAnswer {
  id: string;
  title: string;
  answer: string;
  evidenceTier: 'evidencia_moderada' | 'evidencia_limitada' | 'consenso_profesional';
}

interface QuickKnowledgeEntry {
  id: string;
  title: string;
  /** Texto normalizado (sin tildes, minúsculas) que activa el tema. */
  topicRx: RegExp;
  evidenceTier: LocalQuickAnswer['evidenceTier'];
  general: string;
  benefits: string;
  risks: string;
}

const FOLLOW_UP_START_RX = /^(y|pero|entonces|ademas|tambien|y si|y que|y cuales|y cuanto|y como|y por que)\b/;
const FOLLOW_UP_PRONOUN_RX = /\b(eso|esto|ello|lo mismo|ese tema|esa opcion|lo anterior|al respecto)\b/;
const BENEFITS_RX = /\b(benefici\w*|ventaj\w*|sirve|sirven|para que|bueno|buena|mejora\w*|aporta\w*)\b/;
const RISKS_RX = /\b(riesg\w*|peligr\w*|lesion\w*|danar|dano\w*|contraindic\w*|malo|mala|desventaj\w*|cuidado)\b/;

export function normalizeQuickText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const QUICK_KNOWLEDGE: QuickKnowledgeEntry[] = [
  {
    id: 'barefoot_training',
    title: 'Entrenar descalzo',
    // Incluye la errata frecuente "descalso".
    topicRx: /\b(descalz\w*|descals\w*|barefoot|sin zapatill\w*|sin calzado|calzado minimalista|minimalista)\b/,
    evidenceTier: 'evidencia_moderada',
    general:
      'Entrenar descalzo cambia cómo el pie recibe y reparte la carga. Puede aportar más información sensorial y trabajo de la musculatura del pie, pero también te deja sin amortiguación ni protección. Depende del ejercicio, del suelo y de tu adaptación previa.',
    benefits:
      'Beneficios posibles de entrenar descalzo (evidencia moderada, sobre todo en biomecánica y fuerza del pie; no es una solución mágica):\n' +
      '• Más información sensorial de la planta del pie (propiocepción), útil para el equilibrio y el control del apoyo.\n' +
      '• Mayor activación de la musculatura intrínseca del pie y del arco, que bien dosificada ayuda a la estabilidad del tobillo.\n' +
      '• En levantamientos como sentadilla o peso muerto, una base firme y sin espuma blanda suele dar un apoyo más estable y mejor transferencia de fuerza.\n' +
      '• Mejor sensación de contacto con el suelo en trabajo de movilidad, equilibrio y calistenia.\n\n' +
      'Cómo empezar con prudencia: hazlo de forma gradual (unos minutos y aumentando), en superficies limpias y seguras, y prioriza ejercicios controlados antes que impacto.',
    risks:
      'Riesgos y precauciones de entrenar descalzo:\n' +
      '• Si pasas de golpe a correr o saltar descalzo, el pie y la pantorrilla asumen más carga y puede haber sobrecarga (fascia plantar, tendón de Aquiles, metatarsos).\n' +
      '• Menos protección ante golpes, objetos caídos o suelos mojados o poco limpios; en gimnasios muchas veces se exige calzado por normativa.\n' +
      '• Si tienes diabetes, neuropatía, heridas o dolor persistente en el pie, consúltalo antes con un profesional sanitario.\n\n' +
      'La transición gradual es la clave para reducir el riesgo.',
  },
];

export interface QuickKnowledgeInput {
  message: string;
  conversationHistory?: Array<{ role: 'user' | 'assistant'; content: string }>;
}

/**
 * Si el mensaje parece un seguimiento corto ("y cuáles serían los beneficios"),
 * devuelve el mensaje junto con la última pregunta del usuario para no perder el sujeto.
 */
const FOLLOW_UP_FILLER = new Set([
  'y', 'o', 'pero', 'entonces', 'ademas', 'tambien', 'que', 'cual', 'cuales', 'cuanto', 'cuantos',
  'cuanta', 'cuantas', 'como', 'por', 'para', 'porque', 'el', 'la', 'los', 'las', 'un', 'una', 'unos',
  'unas', 'de', 'del', 'al', 'en', 'es', 'son', 'ser', 'seria', 'serian', 'sera', 'seran', 'hay', 'tiene',
  'tienen', 'tendria', 'tendrian', 'eso', 'esto', 'ello', 'mas', 'si', 'se', 'me', 'te', 'lo', 'le',
  'dime', 'dices', 'explica', 'explicame', 'otros', 'otras', 'algun', 'alguna', 'algunos', 'algunas',
  'principales', 'habria', 'conviene', 'vale', 'pena',
]);

/** Cantidad de palabras con contenido propio (que no son conectores ni de intención). */
function countOwnContentWords(norm: string): number {
  return norm
    .split(' ')
    .filter(Boolean)
    .filter((w) => !FOLLOW_UP_FILLER.has(w) && !BENEFITS_RX.test(w) && !RISKS_RX.test(w)).length;
}

/**
 * Si el mensaje parece un seguimiento corto ("y cuáles serían los beneficios"),
 * devuelve el mensaje junto con la última pregunta del usuario para no perder el sujeto.
 * Una pregunta corta con tema propio ("cuántas proteínas al día") NO se mezcla con la anterior.
 */
export function resolveFollowUpMessage(input: QuickKnowledgeInput): string {
  const current = input.message.trim();
  const norm = normalizeQuickText(current);
  const wordCount = norm.split(' ').filter(Boolean).length;
  const alreadyHasTopic = QUICK_KNOWLEDGE.some((e) => e.topicRx.test(norm));
  const startsLikeFollowUp = FOLLOW_UP_START_RX.test(norm) || FOLLOW_UP_PRONOUN_RX.test(norm);
  const hasNoSubjectOfItsOwn = countOwnContentWords(norm) === 0;
  const looksLikeFollowUp = hasNoSubjectOfItsOwn && (startsLikeFollowUp || wordCount <= 6);

  if (alreadyHasTopic || !looksLikeFollowUp) return current;

  const previousUser = [...(input.conversationHistory || [])]
    .reverse()
    .find((m) => m.role === 'user' && normalizeQuickText(m.content) !== norm);
  if (!previousUser) return current;
  return `${previousUser.content.trim()} ${current}`.slice(0, 700);
}

export function findLocalQuickAnswer(input: QuickKnowledgeInput): LocalQuickAnswer | null {
  const resolved = resolveFollowUpMessage(input);
  const resolvedNorm = normalizeQuickText(resolved);
  const currentNorm = normalizeQuickText(input.message);

  const entry = QUICK_KNOWLEDGE.find((e) => e.topicRx.test(resolvedNorm));
  if (!entry) return null;

  // La intención (beneficios / riesgos) se lee del mensaje ACTUAL; si no hay, de la combinada.
  const askedBenefits = BENEFITS_RX.test(currentNorm) || (!RISKS_RX.test(currentNorm) && BENEFITS_RX.test(resolvedNorm));
  const askedRisks = RISKS_RX.test(currentNorm) || (!askedBenefits && RISKS_RX.test(resolvedNorm));

  let answer: string;
  if (askedBenefits && askedRisks) {
    answer = `${entry.benefits}\n\n${entry.risks}`;
  } else if (askedBenefits) {
    answer = entry.benefits;
  } else if (askedRisks) {
    answer = entry.risks;
  } else {
    answer = `${entry.general}\n\n${entry.benefits}\n\n${entry.risks}`;
  }

  return { id: entry.id, title: entry.title, answer, evidenceTier: entry.evidenceTier };
}

/** Respuesta honesta cuando ni Gemini ni el respaldo local conocen el tema. */
export const LOCAL_NO_KNOWLEDGE_ANSWER =
  'No pude consultar a Gemini en este momento y esta pregunta no está en mi base local, así que prefiero no inventarte una respuesta. ' +
  'Pulsa "Reintentar" o vuelve a enviar la pregunta en unos segundos; si el problema continúa, revisa tu conexión.';
