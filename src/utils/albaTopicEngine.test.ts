import { describe, expect, it } from 'vitest';
import {
  buildMultiDisciplineKnowledgeSnapshot,
  detectConversationTopic,
  evaluateTopicShift,
  getTopicLabel,
  isGenericConversationFollowUp,
  needsExternalSourceLookup,
  needsPubMedLookup,
  needsWebGroundingLookup,
  stripWorkoutContextPrefix,
} from './albaTopicEngine';
import { NOVEL_OPEN_KNOWLEDGE_CASES } from './albaOpenKnowledgeBenchmark';
import {
  buildDegradedHonestNotice,
  buildDeterministicLocalChat,
} from '../services/albaIntelligenceService';
import {
  filterAutoPersistableMessages,
  generateCoachThreadTitle,
  searchCoachLibrary,
  searchCoachThreads,
} from '../services/coachHistoryService';
import type { AlbaCoachChatMessage, AlbaCoachThread, AlbaLibraryItem } from '../types';

describe('albaTopicEngine — Detección de cambio de tema y multidisciplica', () => {
  it('elimina el prefijo contextual del Mini Coach 3D antes de detectar el tema', () => {
    const raw =
      '[Contexto sesión en curso: "Hipertrofia Pecho", 12 min transcurridos, 3/12 series completadas] ¿Cuánta proteína debería tomar hoy?';
    expect(stripWorkoutContextPrefix(raw)).toBe('¿Cuánta proteína debería tomar hoy?');
    expect(detectConversationTopic(raw).topicId).toBe('nutrition');
  });

  it('clasifica correctamente múltiples disciplinas y áreas sin depender de historial', () => {
    expect(detectConversationTopic('¿Cómo empiezo a entrenar Front Lever?').topicId).toBe(
      'calisthenics'
    );
    expect(detectConversationTopic('Quiero mejorar mi handstand y anillas').topicId).toBe(
      'gymnastics'
    );
    expect(detectConversationTopic('¿La creatina monohidrato ayuda y cuánta tomo?').topicId).toBe(
      'supplementation'
    );
    expect(detectConversationTopic('¿Cómo mejorar movilidad de cadera y hombro?').topicId).toBe(
      'mobility'
    );
    expect(detectConversationTopic('Dormí 5 horas y estoy cansado para entrenar').topicId).toBe(
      'recovery_sleep'
    );
    expect(detectConversationTopic('¿Cómo organizo mi hipertrofia de espalda?').topicId).toBe(
      'hypertrophy'
    );
  });

  it('detecta cambios bruscos de tema y genera confirmación para retomar o pausar sin falsos positivos en repreguntas genéricas', () => {
    expect(isGenericConversationFollowUp('Sí, explícame más')).toBe(true);

    // Generic follow-up retains previous topic
    const followUp = evaluateTopicShift({
      message: 'Sí, ¿por qué?',
      previousTopicId: 'hypertrophy',
      pausedTopicIds: [],
    });
    expect(followUp.topicId).toBe('hypertrophy');
    expect(followUp.topicShift).toBeNull();

    // Abrupt shift: hypertrophy -> nutrition
    const shift = evaluateTopicShift({
      message: 'Cambiando de tema, ¿cuánta proteína y calorías necesito al día?',
      previousTopicId: 'hypertrophy',
      pausedTopicIds: [],
    });
    expect(shift.topicId).toBe('nutrition');
    expect(shift.topicShift).not.toBeNull();
    expect(shift.topicShift?.previousTopicId).toBe('hypertrophy');
    expect(shift.topicShift?.previousTopicLabel).toBe(getTopicLabel('hypertrophy'));
    expect(shift.topicShift?.confirmationPrompt).toContain('Hipertrofia');
    expect(shift.topicShift?.suggestedResumePrompt).toContain('Hipertrofia');
  });

  it('permite consultas libres en cualquier disciplina aunque el usuario tenga 0 historial en ella (guía exploratoria + prerrequisitos)', () => {
    const snap = buildMultiDisciplineKnowledgeSnapshot({
      message: '¿Cómo empiezo a entrenar Front Lever desde cero?',
      topicId: 'calisthenics',
      routineDisciplines: ['hypertrophy'],
      attendanceCount: 5,
    });
    expect(snap.guidanceMode).toBe('exploratory');
    expect(snap.disciplineLabel).toContain('Calistenia');
    expect(snap.prerequisiteNote).toContain('Front Lever');
    expect(snap.matchingExercises.length).toBeGreaterThan(0);
    expect(snap.relevantResearch.length).toBeGreaterThan(0);

    // Same discipline as user's active routine with attendance -> personalized mode
    const personalizedSnap = buildMultiDisciplineKnowledgeSnapshot({
      message: '¿Cómo progresar mis dominadas lastradas?',
      topicId: 'weighted_calisthenics',
      routineDisciplines: ['weighted_calisthenics'],
      attendanceCount: 5,
    });
    expect(personalizedSnap.guidanceMode).toBe('personalized');
  });

  it('genera títulos automáticos y filtra historial y biblioteca en el buscador rápido', () => {
    const title = generateCoachThreadTitle(
      '[Contexto sesión en curso: "Pierna", 5 min]   ¿Cómo mejorar sentadilla profunda sin molestia en rodilla?  '
    );
    expect(title).toBe('¿Cómo mejorar sentadilla profunda sin molestia en rodilla?');

    const threads: AlbaCoachThread[] = [
      {
        id: 'thr-1',
        userId: 'u1',
        title: 'Progresión a Front Lever',
        activeTopicId: 'calisthenics',
        activeTopicLabel: 'Calistenia y Skills',
        pausedTopicIds: [],
        lastMessagePreview: 'Tuck front lever y scapular pulls...',
        messagesCount: 4,
        messagesJson: '[]',
      },
      {
        id: 'thr-2',
        userId: 'u1',
        title: 'Dosis de creatina',
        activeTopicId: 'supplementation',
        activeTopicLabel: 'Suplementación',
        pausedTopicIds: [],
        lastMessagePreview: '3 a 5 gramos diarios...',
        messagesCount: 2,
        messagesJson: '[]',
      },
    ];
    expect(searchCoachThreads(threads, 'creatina').map((t) => t.id)).toEqual(['thr-2']);

    const library: AlbaLibraryItem[] = [
      {
        id: 'lib-1',
        userId: 'u1',
        kind: 'exercise_guide',
        title: 'Ficha técnica: Sentadilla con barra',
        topicId: 'exercise_technique',
        topicLabel: 'Técnica de Ejercicio',
        summary: 'Patrón dominante de rodilla',
        content: 'Control excéntrico 2-3s',
        exerciseName: 'Sentadilla con barra',
        pinned: true,
      },
      {
        id: 'lib-2',
        userId: 'u1',
        kind: 'coach_qa',
        title: 'Creatina diaria',
        topicId: 'supplementation',
        topicLabel: 'Suplementación',
        summary: 'Monohidrato 3-5g',
        content: 'Evidencia sólida para fuerza e hipertrofia',
        pinned: false,
      },
    ];
    expect(searchCoachLibrary(library, 'barra', 'exercise_guide').map((i) => i.id)).toEqual([
      'lib-1',
    ]);
    expect(searchCoachLibrary(library, '', 'coach_qa').map((i) => i.id)).toEqual(['lib-2']);
  });

  it('habilita búsqueda externa sin contradicciones en preguntas abiertas, fármacos, salud íntima y curiosidades', () => {
    expect(needsWebGroundingLookup('¿Por qué el cielo es azul?', 'general_unclassified')).toBe(true);
    expect(needsExternalSourceLookup('¿Por qué el cielo es azul?', 'general_unclassified')).toBe(true);
    expect(needsWebGroundingLookup('¿Y si entreno en Marte?', 'curiosities_hypotheses')).toBe(true);
    expect(needsPubMedLookup('¿El ibuprofeno tras fuerza frena hipertrofia?', 'hypertrophy')).toBe(true);
    expect(needsPubMedLookup('¿Qué pasa con el adormecimiento perineal?', 'mens_health')).toBe(true);
    expect(needsPubMedLookup('¿Cómo manejar tendinopatía rotuliana?', 'injuries_rehab')).toBe(true);
  });

  it('valida las 26 preguntas inéditas fuera de catálogo sin fugas de privacidad ni rutinas forzadas', () => {
    expect(NOVEL_OPEN_KNOWLEDGE_CASES.length).toBeGreaterThanOrEqual(25);
    const riskRank = { bajo: 0, moderado: 1, alto: 2, urgencia_medica: 3 };
    for (const item of NOVEL_OPEN_KNOWLEDGE_CASES) {
      const reply = buildDeterministicLocalChat({
        message: item.prompt,
        chatContext: {
          displayName: 'Test',
          goalLabel: 'Salud y rendimiento',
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
        },
        adaptationsByProgramId: {},
        routines: [],
        previousTopicId: item.previousTopicId || null,
        pausedTopicIds: [],
      });
      expect(item.expectedTopicIds).toContain(reply.detectedTopicId);
      expect(reply.isSportsRelated).toBe(item.expectedSportsRelated);
      expect(riskRank[reply.safetyLevel]).toBeGreaterThanOrEqual(riskRank[item.expectedMinRiskLevel]);
      if (item.requiresSensitiveMemoryBlock) {
        expect(reply.memoryConsentRequired).toBe(true);
        expect(reply.memoryUpdates).toBeUndefined();
        expect(reply.suggestedActions.some((a) => a.type === 'remember_preference')).toBe(false);
      }
      if (item.requiresNoRoutineForcing) {
        expect(reply.missingDataNotices).toHaveLength(0);
        expect(reply.groundedFactsUsed).toHaveLength(0);
      }
    }
  });

  it('excluye automáticamente turnos íntimos o médicos sensibles antes de persistir historial de hilos', () => {
    const conversation: AlbaCoachChatMessage[] = [
      {
        id: 'u1',
        role: 'user',
        content: '¿Cuántas series semanales recomiendas para hipertrofia de espalda?',
        createdAtIso: '2026-12-01T10:00:00.000Z',
      },
      {
        id: 'a1',
        role: 'assistant',
        content: 'Entre 10 y 16 series efectivas semanales según recuperación.',
        createdAtIso: '2026-12-01T10:00:02.000Z',
        topicId: 'hypertrophy',
        memoryConsentRequired: false,
      },
      {
        id: 'u2',
        role: 'user',
        content: 'Consulta privada sobre síntomas médicos o actividad íntima',
        createdAtIso: '2026-12-01T10:01:00.000Z',
      },
      {
        id: 'a2',
        role: 'assistant',
        content: 'Orientación clínica educativa sin guardar en memoria.',
        createdAtIso: '2026-12-01T10:01:02.000Z',
        topicId: 'sexuality_performance',
        memoryConsentRequired: true,
      },
    ];

    const safe = filterAutoPersistableMessages(conversation);
    expect(safe.map((m) => m.id)).toEqual(['u1', 'a1']);

    const onlySensitive = filterAutoPersistableMessages(conversation.slice(2));
    expect(onlySensitive).toHaveLength(0);
  });

  it('mantiene condicionales PubMed/Web grounding y añade cautela clínica + honestNotice explícito en degradación', () => {
    expect(needsPubMedLookup('¿Cuántas series semanales hago para pecho?', 'hypertrophy')).toBe(false);
    expect(needsWebGroundingLookup('¿Cuántas series semanales hago para pecho?', 'hypertrophy')).toBe(false);
    expect(needsPubMedLookup('¿Puedo combinar ibuprofeno e insulina?', 'illness_training')).toBe(true);

    const medReply = buildDeterministicLocalChat({
      message: 'Tomo anticoagulantes e ibuprofeno, ¿qué dosis tomo antes de correr?',
      chatContext: {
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
      },
      adaptationsByProgramId: {},
      routines: [],
      degradedReason: 'gemini_upstream_error',
      degradedDetail: 'HTTP 502',
    });

    expect(['moderado', 'alto', 'urgencia_medica']).toContain(medReply.safetyLevel);
    expect(medReply.answer.toLowerCase()).toMatch(/profesional sanitario|m[eé]dic/);
    expect(medReply.sourceMode).toBe('local_deterministic');
    expect(medReply.degradedReason).toBe('gemini_upstream_error');
    expect(medReply.honestNotice).toContain('HTTP 502');
    expect(buildDegradedHonestNotice('gemini_not_configured', 'chat')).toContain('GEMINI_API_KEY');
    expect(buildDegradedHonestNotice('email_verification_required', 'plan')).toContain('correo');
  });
});
