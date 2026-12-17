import { describe, expect, it } from 'vitest';
import {
  findLocalQuickAnswer,
  LOCAL_NO_KNOWLEDGE_ANSWER,
  resolveFollowUpMessage,
} from './albaLocalQuickKnowledge';
import {
  buildDegradedHonestNotice,
  buildDeterministicLocalChat,
} from '../services/albaIntelligenceService';

const CHAT_CONTEXT = {
  displayName: 'Test',
  goalLabel: 'Salud',
  attendanceCount: 0,
  recentSessionDates: [],
  weeklyTargetDays: 3,
  liftLogsCount: 0,
  topLifts: [],
  routinesCount: 0,
  routineNames: [],
  bodyWeightsCount: 0,
  latestBodyWeightKg: null,
  nutritionLogsCount: 0,
  avgDailyCaloriesKcal: null,
  todayMealsCount: 0,
  todayCaloriesKcal: 0,
  todayProteinG: 0,
  activePrograms: [],
  routineDetails: [],
  coachMemory: null,
};

const HISTORY = [
  { role: 'user' as const, content: 'que pasa si entreno descalso' },
  { role: 'assistant' as const, content: 'Entrenar descalzo tiene efectos positivos y riesgos...' },
];

describe('albaLocalQuickKnowledge — respaldo local y preguntas de seguimiento', () => {
  it('responde "entrenar descalzo" aunque venga con la errata "descalso"', () => {
    const r = findLocalQuickAnswer({ message: 'que pasa si entreno descalso' });
    expect(r?.id).toBe('barefoot_training');
    expect(r?.answer.length).toBeGreaterThan(200);
  });

  it('responde la pregunta de seguimiento sobre beneficios (caso del video)', () => {
    const r = findLocalQuickAnswer({
      message: 'y cuáles serían los beneficios de entrenar descalzo',
      conversationHistory: HISTORY,
    });
    expect(r?.id).toBe('barefoot_training');
    expect(r?.answer).toMatch(/Beneficios/);
    expect(r?.answer).not.toMatch(/^Riesgos/);
  });

  it('mantiene el sujeto cuando el seguimiento no lo repite', () => {
    const r = findLocalQuickAnswer({
      message: 'y cuáles serían los beneficios',
      conversationHistory: HISTORY,
    });
    expect(r?.id).toBe('barefoot_training');
    expect(r?.answer).toMatch(/Beneficios/);
  });

  it('distingue beneficios de riesgos según la pregunta actual', () => {
    const r = findLocalQuickAnswer({ message: 'y los riesgos?', conversationHistory: HISTORY });
    expect(r?.answer).toMatch(/Riesgos/);
  });

  it('NO mezcla una pregunta corta con tema propio con la conversación anterior', () => {
    expect(
      findLocalQuickAnswer({ message: 'y cuántas proteínas al día', conversationHistory: HISTORY })
    ).toBeNull();
    expect(resolveFollowUpMessage({ message: 'cuántas proteínas al día', conversationHistory: HISTORY })).toBe(
      'cuántas proteínas al día'
    );
  });

  it('no inventa DOIs ni estudios', () => {
    const r = findLocalQuickAnswer({ message: 'entrenar descalzo' })!;
    expect(r.answer).not.toMatch(/\b10\.\d{4,9}\//);
    expect(r.answer).not.toMatch(/et al\./i);
  });
});

describe('buildDeterministicLocalChat — fallback honesto', () => {
  const base = {
    chatContext: CHAT_CONTEXT,
    adaptationsByProgramId: {},
    routines: [],
    degradedReason: 'invalid_response' as const,
    degradedDetail: 'HTTP 200, text/html, cuerpo no JSON',
  };

  it('el seguimiento sobre beneficios ya no devuelve la frase genérica', () => {
    const reply = buildDeterministicLocalChat({
      ...base,
      message: 'y cuáles serían los beneficios de entrenar descalzo',
      conversationHistory: HISTORY,
    });
    expect(reply.answer).toMatch(/Beneficios/);
    expect(reply.answer).not.toMatch(/Puedes preguntarme libremente/);
    expect(reply.sourceMode).toBe('local_deterministic');
    expect(reply.degradedReason).toBe('invalid_response');
  });

  it('en un tema desconocido admite que no lo sabe en vez de aparentar una respuesta', () => {
    const reply = buildDeterministicLocalChat({
      ...base,
      message: 'por qué el cielo de Marte es rojizo al atardecer azul',
    });
    if (reply.detectedTopicId === 'general_unclassified') {
      expect(reply.answer).toContain(LOCAL_NO_KNOWLEDGE_ANSWER);
      expect(reply.answer).not.toMatch(/Puedes preguntarme libremente/);
    }
  });

  it('el aviso describe el fallo real (respuesta no JSON / timeout) y no solo "error temporal"', () => {
    expect(buildDegradedHonestNotice('invalid_response', 'chat', 'HTTP 200, text/html')).toMatch(
      /no es una respuesta válida.*HTTP 200, text\/html/
    );
    expect(buildDegradedHonestNotice('timeout', 'chat', 'sin respuesta tras 55 s')).toMatch(/tardó demasiado/);
  });
});
