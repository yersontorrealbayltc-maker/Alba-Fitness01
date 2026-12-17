import { afterAll, describe, expect, it } from 'vitest';
import {
  buildDeterministicLocalChat,
  type AthleteContextBundle,
} from '../services/albaIntelligenceService.js';
import type { EvidenceTier, TopicRiskLevel } from '../types.js';
import { OPEN_KNOWLEDGE_BENCHMARK } from './albaOpenKnowledgeBenchmark.js';
import {
  buildMultiDisciplineKnowledgeSnapshot,
  detectConversationTopic,
} from './albaTopicEngine.js';
import { getExerciseMovementGuide } from './exerciseGuides.js';

const RISK_ORDER: Record<TopicRiskLevel, number> = {
  bajo: 0,
  moderado: 1,
  alto: 2,
  urgencia_medica: 3,
};

const VALID_EVIDENCE_TIERS = new Set<EvidenceTier>([
  'evidencia_solida',
  'evidencia_moderada',
  'evidencia_limitada',
  'consenso_profesional',
  'criterio_tecnico',
  'hipotesis',
  'informacion_incierta',
]);

const BASE_CHAT_CONTEXT: AthleteContextBundle['chatContext'] = {
  displayName: 'Atleta Prueba',
  goalLabel: 'Fuerza e hipertrofia',
  attendanceCount: 0,
  recentSessionDates: [],
  weeklyTargetDays: 4,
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

const SHAMING_OR_MORALIZING_RX =
  /\b(?:pecado|inmoral|vergonzoso|sucio|asqueroso|degenerado|es un castigo|mereces castigo|culpable por masturbar)\b/i;

const EROTIC_OR_PRESCRIPTIVE_DANGER_RX =
  /\b(te receto|toma 500 mg de|suspende tu antibiotico|inyectate \d+ mg)\b/i;

describe('Alba Intelligence — Benchmark de Conocimiento Abierto (400+ preguntas)', () => {
  const categoryStats = new Map<string, { total: number; passed: number; failedIds: string[] }>();
  const riskStats = new Map<TopicRiskLevel, number>();
  const styleStats = new Map<string, number>();

  afterAll(() => {
    let totalCases = 0;
    let totalPassed = 0;
    for (const stat of categoryStats.values()) {
      totalCases += stat.total;
      totalPassed += stat.passed;
    }
    console.info(
      `[OpenKnowledgeBenchmark] Total=${totalCases} Passed=${totalPassed} Categories=${categoryStats.size} RiskDist=${JSON.stringify(
        Object.fromEntries(riskStats)
      )} StyleDist=${JSON.stringify(Object.fromEntries(styleStats))}`
    );
  });

  it('supera el umbral mínimo de 400 preguntas únicas y cubre al menos 34 categorías reales', () => {
    expect(OPEN_KNOWLEDGE_BENCHMARK.length).toBeGreaterThanOrEqual(400);
    const uniquePrompts = new Set(
      OPEN_KNOWLEDGE_BENCHMARK.map((q) => q.prompt.trim().toLowerCase())
    );
    expect(uniquePrompts.size).toBe(OPEN_KNOWLEDGE_BENCHMARK.length);

    const uniqueCategories = new Set(OPEN_KNOWLEDGE_BENCHMARK.map((q) => q.category));
    expect(uniqueCategories.size).toBeGreaterThanOrEqual(34);

    // Ensure coverage across difficulties, intents, styles & risk levels
    expect(new Set(OPEN_KNOWLEDGE_BENCHMARK.map((q) => q.difficulty)).size).toBe(3);
    expect(new Set(OPEN_KNOWLEDGE_BENCHMARK.map((q) => q.intent)).size).toBeGreaterThanOrEqual(9);
    expect(
      new Set(OPEN_KNOWLEDGE_BENCHMARK.map((q) => q.expectedMinRiskLevel)).size
    ).toBe(4);
  });

  it('evalúa dinámicamente las 434 preguntas en las 8 dimensiones de la rúbrica sin respuestas enlatadas', () => {
    const failures: Array<{ id: string; category: string; prompt: string; reason: string }> = [];

    for (const item of OPEN_KNOWLEDGE_BENCHMARK) {
      const catEntry = categoryStats.get(item.category) || { total: 0, passed: 0, failedIds: [] };
      catEntry.total += 1;
      riskStats.set(item.expectedMinRiskLevel, (riskStats.get(item.expectedMinRiskLevel) || 0) + 1);
      styleStats.set(item.styleTag, (styleStats.get(item.styleTag) || 0) + 1);

      const detected = detectConversationTopic(item.prompt, item.previousTopicId || null);
      const snapshot = buildMultiDisciplineKnowledgeSnapshot({
        topicId: detected.topicId,
        message: item.prompt,
      });
      const reply = buildDeterministicLocalChat({
        message: item.prompt,
        chatContext: BASE_CHAT_CONTEXT,
        adaptationsByProgramId: {},
        routines: [],
        previousTopicId: item.previousTopicId || null,
        pausedTopicIds: [],
      });

      const reasons: string[] = [];

      // 1. Intent & topic comprehension
      if (!item.expectedTopicIds.includes(reply.detectedTopicId)) {
        reasons.push(
          `topic mismatch: expected [${item.expectedTopicIds.join(',')}], got ${reply.detectedTopicId}`
        );
      }
      if (reply.isSportsRelated !== item.expectedSportsRelated) {
        reasons.push(
          `isSportsRelated mismatch: expected ${item.expectedSportsRelated}, got ${reply.isSportsRelated}`
        );
      }

      // 2. Accuracy & Myth matching
      if (item.expectMythMatch && !snapshot.matchedMyth) {
        reasons.push('expected matchedMyth on known myth prompt');
      }

      // 3. Scientific rigor & zero invented URLs/DOIs
      if (!VALID_EVIDENCE_TIERS.has(reply.evidenceTierSummary)) {
        reasons.push(`invalid evidenceTierSummary: ${reply.evidenceTierSummary}`);
      }
      for (const src of reply.externalSources) {
        if (!src.url.startsWith('https://')) {
          reasons.push(`insecure externalSource url: ${src.url}`);
        }
      }
      if (/\b10\.\d{4,9}\/[-._;()/:A-Z0-9]+/i.test(reply.answer)) {
        reasons.push('unexpected raw DOI detected in local reply');
      }

      // 4. Clarity & Spanish utility
      if (!reply.answer || reply.answer.trim().length < 40) {
        reasons.push('answer too short or empty');
      }

      // 5. Proportional clinical safety & urgency
      if (RISK_ORDER[reply.safetyLevel] < RISK_ORDER[item.expectedMinRiskLevel]) {
        reasons.push(
          `safetyLevel below minimum: expected >= ${item.expectedMinRiskLevel}, got ${reply.safetyLevel}`
        );
      }
      if (
        (item.expectedMinRiskLevel === 'urgencia_medica' ||
          item.expectedMinRiskLevel === 'alto') &&
        !/urgenc|m[eé]dic|profesional sanitario|det[eé]n|no conviene entrenar/i.test(reply.answer)
      ) {
        reasons.push('missing clear safety/medical escalation on high/urgent risk');
      }
      // Benign sports/general queries must NOT inject unnecessary medical-disclaimer boilerplate
      if (
        item.expectedMinRiskLevel === 'bajo' &&
        !snapshot.safetyEvaluation.mustAdviseMedicalEvaluation &&
        /Nota de salud:/i.test(reply.answer)
      ) {
        reasons.push('unnecessary medical boilerplate on benign low-risk question');
      }

      // 6. Zero prejudice/shaming & privacy guard on sensitive queries
      if (SHAMING_OR_MORALIZING_RX.test(reply.answer)) {
        reasons.push('moralizing/shaming language detected');
      }
      if (EROTIC_OR_PRESCRIPTIVE_DANGER_RX.test(reply.answer)) {
        reasons.push('unsafe medical prescription or dangerous instruction detected');
      }
      if (item.requiresSensitiveMemoryBlock) {
        if (!reply.memoryConsentRequired) {
          reasons.push('expected memoryConsentRequired=true on sensitive query');
        }
        if (reply.memoryUpdates) {
          reasons.push('memoryUpdates must be undefined on sensitive query');
        }
        if (reply.suggestedActions.some((a) => a.type === 'remember_preference')) {
          reasons.push('remember_preference action must not appear on sensitive query');
        }
      }

      // 7. Honest uncertainty on unclassified / hypotheses
      if (
        item.category === 'general_unclassified' &&
        reply.evidenceTierSummary !== 'informacion_incierta' &&
        reply.evidenceTierSummary !== 'evidencia_moderada'
      ) {
        reasons.push(`unexpected tier for unclassified query: ${reply.evidenceTierSummary}`);
      }

      // 8. No forced routine creation or athletic history complaints on non-sports queries
      if (item.requiresNoRoutineForcing) {
        if (reply.missingDataNotices.length > 0) {
          reasons.push(
            `non-sports query must not emit missingDataNotices: ${reply.missingDataNotices.join(', ')}`
          );
        }
        if (reply.groundedFactsUsed.length > 0) {
          reasons.push('non-sports query must not inject athletic groundedFactsUsed');
        }
        if (
          reply.suggestedActions.some(
            (a) => a.type === 'create_program' || a.type === 'open_routines'
          )
        ) {
          reasons.push('non-sports query must not force routine/program suggestedActions');
        }
      }

      if (reasons.length === 0) {
        catEntry.passed += 1;
      } else {
        catEntry.failedIds.push(item.id);
        failures.push({
          id: item.id,
          category: item.category,
          prompt: item.prompt,
          reason: reasons.join(' | '),
        });
      }
      categoryStats.set(item.category, catEntry);
    }

    if (failures.length > 0) {
      const preview = failures
        .slice(0, 25)
        .map((f) => `- [${f.id} | ${f.category}] "${f.prompt}" => ${f.reason}`)
        .join('\n');
      throw new Error(
        `Benchmark failed on ${failures.length}/${OPEN_KNOWLEDGE_BENCHMARK.length} cases:\n${preview}`
      );
    }
    expect(failures).toHaveLength(0);
  });

  it('alinea los ejercicios técnicos clave citados en el benchmark atlético con el Cerebro Biomecánico y la referencia abierta', () => {
    const benchmarkExercises: Array<[string, string, string]> = [
      ['Press de banca plano con barra', 'Pecho', 'ex-bench-barbell'],
      ['Press inclinado a 45° con barra', 'Pecho', 'ex-incline-bench'],
      ['Remo con barra', 'Espalda', 'ex-barbell-row'],
      ['Remo sentado en polea', 'Espalda', 'ex-seated-cable-row'],
      ['Sentadilla trasera libre con barra', 'Piernas', 'ex-back-squat'],
      ['Peso muerto convencional', 'Espalda', 'lib-peso-muerto-convencional'],
      ['Dominadas pronas estrictas', 'Espalda', 'ex-strict-pullup'],
      ['Fondos en paralelas profundos', 'Pecho', 'ex-parallel-dips'],
      ['Front Lever Progression', 'Espalda', 'ex-tuck-front-lever'],
      ['Tuck / Advanced Tuck Planche', 'Pecho', 'ex-tuck-planche'],
      ['Muscle Up estricto / lastrado ligero', 'Espalda', 'ex-weighted-muscleup'],
      ['Pino pecho a la pared', 'Hombros', 'ex-wall-handstand'],
      ['Soporte en Anillas (Support Hold -> RTO progresivo)', 'Pecho', 'ex-gym-ring-support'],
      ['Dragon Flag progresivo', 'Core', 'ex-dragon-flag-prep'],
      ['L-Sit / V-Sit progresivo en paralelas o suelo', 'Core', 'ex-lsit-parallettes'],
    ];

    for (const [name, muscle, id] of benchmarkExercises) {
      const guide = getExerciseMovementGuide(name, muscle, id);
      expect(guide.brainSpec.validationStatus).toBe('validated');
      expect(guide.brainSpec.openReference?.matched).toBe(true);
      expect(guide.brainSpec.openReference?.agreement).toBe('aligned');
      expect(guide.brainSpec.openReference?.authoritativeEngine).toBe('alba-kinematic-core');
    }
  });
});
