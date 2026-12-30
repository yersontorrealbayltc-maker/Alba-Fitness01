// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  OWNER_PILOT_GYM_STORAGE_KEY,
  OwnerPilotGymToggleCard,
} from '../../components/owner/OwnerPilotGymToggleCard';
import { Pilot4WeekPreviewBanner } from '../../components/routines/Pilot4WeekPreviewBanner';
import { TrainingProgramDetailView } from '../../components/routines/TrainingProgramDetailView';
import { ADMIN_EMAIL, type TrainingProgramRecord, type WorkoutRoutine } from '../../types';
import { ENGINE_EXERCISES } from '../exercisesCatalog';
import { serializeProgramToRecord } from '../index';
import { generateAlbaIntelligenceProgram } from '../selectionEngine';
import {
  calculateRealSessionMinutes,
  evaluateNextWeekLoadProgression,
  generatePilotGym4WeekBlock,
  tryGenerateOwnerPilotGymProgram,
  UNIFIED_ENGINE_EVIDENCE_RULES,
  type JointLoadZone,
  type PilotGymPlanRequest,
} from '../unifiedEngine';
import type { ProgramGenerationRequest } from '../types';

const VALID_EXERCISE_MAP = new Map(ENGINE_EXERCISES.map((e) => [e.id, e]));
const VALID_RULE_IDS = new Set(UNIFIED_ENGINE_EVIDENCE_RULES.map((r) => r.id));

const PROFILE_1_BEGINNER: PilotGymPlanRequest = {
  level: 'beginner',
  daysPerWeek: 3,
  sessionMinutes: 45,
  goalIds: ['gym_general_hypertrophy'],
};

const PROFILE_2_SHOULDER: PilotGymPlanRequest = {
  level: 'intermediate',
  daysPerWeek: 4,
  sessionMinutes: 55,
  goalIds: ['gym_general_hypertrophy'],
  limitations: ['shoulder_impingement'],
  localPainScore0To10: { hombro: 4 },
};

const PROFILE_3_ADV_SLEEP: PilotGymPlanRequest = {
  level: 'advanced',
  ageYears: 30,
  daysPerWeek: 5,
  sessionMinutes: 60,
  goalIds: ['gym_general_base_strength', 'gym_general_hypertrophy'],
  sleepHoursLastNight: 5,
  chronicSleepHoursAvg: 5,
};

describe('Pilot Gym General — final checks, real deload, real duration, Olympic filter & owner toggle', () => {
  beforeEach(() => {
    window.localStorage.removeItem(OWNER_PILOT_GYM_STORAGE_KEY);
  });

  afterEach(() => {
    cleanup();
  });

  it('1. La descarga (Semana 4) reduce de verdad ~40% las series respecto a la Semana 1 en los 3 perfiles', () => {
    for (const req of [PROFILE_1_BEGINNER, PROFILE_2_SHOULDER, PROFILE_3_ADV_SLEEP]) {
      const block = generatePilotGym4WeekBlock(req);
      const countSets = (weekIdx: number) =>
        block.weeks[weekIdx].sessions.reduce(
          (sum, s) => sum + s.exercises.reduce((a, e) => a + e.sets, 0),
          0
        );
      const w1Sets = countSets(0);
      const w4Sets = countSets(3);
      const reductionRatio = (w1Sets - w4Sets) / w1Sets;

      expect(w4Sets).toBeLessThan(w1Sets);
      expect(reductionRatio).toBeGreaterThanOrEqual(0.32);
      expect(reductionRatio).toBeLessThanOrEqual(0.48);
    }
  });

  it('2. Cada sesión cabe realmente en el tiempo elegido contando calentamiento, ejecución, descansos y transiciones', () => {
    for (const req of [PROFILE_1_BEGINNER, PROFILE_2_SHOULDER, PROFILE_3_ADV_SLEEP]) {
      const block = generatePilotGym4WeekBlock(req);
      for (const week of block.weeks) {
        for (const session of week.sessions) {
          const recomputedMinutes = calculateRealSessionMinutes(
            session.exercises,
            session.warmupMinutes
          );
          expect(session.estimatedMinutes).toBe(recomputedMinutes);
          expect(recomputedMinutes).toBeLessThanOrEqual(req.sessionMinutes);
        }
      }
    }
  });

  it('3. Sube carga solo si completó reps + RIR previsto + sin dolor + sueño adecuado; con poco sueño mantiene', () => {
    // Completa reps, RIR previsto, 0 dolor, 7.5 h sueño -> sube carga
    expect(
      evaluateNextWeekLoadProgression({
        completedTargetReps: true,
        achievedExpectedRir: true,
        painScore0To10: 0,
        sleepHours: 7.5,
      }).action
    ).toBe('increase_load');

    // Poco sueño (5 h en adulto) -> mantiene aunque haya completado reps y RIR
    expect(
      evaluateNextWeekLoadProgression({
        completedTargetReps: true,
        achievedExpectedRir: true,
        painScore0To10: 0,
        sleepHours: 5,
        ageYears: 30,
      }).action
    ).toBe('maintain');

    // Dolor leve (2/10) -> mantiene sin subir carga
    expect(
      evaluateNextWeekLoadProgression({
        completedTargetReps: true,
        achievedExpectedRir: true,
        painScore0To10: 2,
        sleepHours: 8,
      }).action
    ).toBe('maintain');

    // No completó RIR previsto -> mantiene
    expect(
      evaluateNextWeekLoadProgression({
        completedTargetReps: true,
        achievedExpectedRir: false,
        painScore0To10: 0,
        sleepHours: 8,
      }).action
    ).toBe('maintain');

    // Dolor alto (>=5/10) -> reducir / derivar a profesional
    expect(
      evaluateNextWeekLoadProgression({
        completedTargetReps: false,
        achievedExpectedRir: false,
        painScore0To10: 6,
        sleepHours: 8,
      }).action
    ).toBe('reduce_or_refer');

    // En Perfil 3 (5 h sueño), Semanas 2 y 3 mantienen carga (no proponen "+2,5%" ni "+5%")
    const sleepBlock = generatePilotGym4WeekBlock(PROFILE_3_ADV_SLEEP);
    for (const week of [sleepBlock.weeks[1], sleepBlock.weeks[2]]) {
      for (const ex of week.sessions.flatMap((s) => s.exercises)) {
        expect(ex.progressionCue.toLowerCase()).toContain('mantén');
        expect(ex.progressionCue).not.toContain('+2,5%');
        expect(ex.progressionCue).not.toContain('+5%');
      }
    }
  });

  it('4. Molestia de hombro, básicos S/B/D, presupuestos locales válidos y SNC solo como dato interno', () => {
    const b2 = generatePilotGym4WeekBlock(PROFILE_2_SHOULDER);
    const w1Shoulder = b2.weeks[0];
    expect(w1Shoulder.professionalReferralNotice).toContain('profesional');
    expect(w1Shoulder.weeklyZoneLoads.hombro).toBeLessThanOrEqual(w1Shoulder.zoneBudgets.hombro);
    for (const ex of w1Shoulder.sessions.flatMap((s) => s.exercises)) {
      expect(ex.exerciseId).not.toBe('ex-back-squat');
      expect(VALID_EXERCISE_MAP.get(ex.exerciseId)?.jointStress).not.toContain('shoulder_impingement');
      if (ex.note) {
        expect(ex.note.toLowerCase()).not.toContain('segura');
        expect(ex.note.toLowerCase()).toContain('alternativa de menor carga');
      }
    }

    const b3 = generatePilotGym4WeekBlock(PROFILE_3_ADV_SLEEP);
    const w1Adv = b3.weeks[0];
    const ids = new Set(w1Adv.sessions.flatMap((s) => s.exercises.map((e) => e.exerciseId)));
    expect(ids.has('ex-bench-barbell')).toBe(true);
    expect(ids.has('ex-back-squat')).toBe(true);
    expect(ids.has('lib-peso-muerto-convencional')).toBe(true);
    expect(w1Adv.internalCnsMetrics).toBeDefined();
    expect(w1Adv.appliedAdjustments.every((a) => VALID_RULE_IDS.has(a.ruleId))).toBe(true);
    for (const z of Object.keys(w1Adv.zoneBudgets) as JointLoadZone[]) {
      expect(w1Adv.weeklyZoneLoads[z]).toBeLessThanOrEqual(w1Adv.zoneBudgets[z]);
    }
  });

  it('5. El motor actual excluye levantamientos olímpicos y sentadilla overhead de planes de gym general', () => {
    const prog = generateAlbaIntelligenceProgram({
      userId: 'u-gym-adv',
      disciplineId: 'hypertrophy',
      objectiveId: 'hyp_powerbuilding',
      secondaryObjectiveIds: ['str_maximal'],
      methodologyId: 'ppl_ul',
      daysPerWeek: 5,
      sessionDurationMin: 60,
      equipment: ['gym', 'home_dumbbells', 'bodyweight'],
      assessment: {
        selfReportedLevel: 'advanced',
        maxStrictPullUps: 16,
        maxStrictPushUps: 40,
        maxStrictDips: 20,
        lSitHoldSeconds: 10,
        hollowBodySeconds: 40,
        plancheLeanSeconds: 0,
        tuckPlancheSeconds: 0,
        advTuckPlancheSeconds: 0,
        straddlePlancheSeconds: 0,
        tuckFrontLeverSeconds: 0,
        advTuckFrontLeverSeconds: 0,
        straddleFrontLeverSeconds: 0,
        wallHandstandSeconds: 0,
        freestandingHandstandSeconds: 0,
        ringSupportHoldSeconds: 0,
        weightedPullUpMaxAddedKg: 10,
        weightedDipMaxAddedKg: 15,
        squat1RmKg: 150,
        bench1RmKg: 115,
        deadlift1RmKg: 185,
        wristComfortScore: 4,
        shoulderFlexionScore: 4,
        pikeCompressionScore: 4,
        limitations: [],
        fatigueStatus: 'normal',
      },
    });

    const allNames = prog.sessions.flatMap((s) => s.routine.exercises.map((e) => e.name.toLowerCase()));
    expect(allNames.length).toBeGreaterThan(0);
    for (const name of allNames) {
      expect(name).not.toMatch(/arrancada|snatch|cargada|clean|envi[oó]n|jerk|sentadilla\s+overhead|overhead\s+squat/i);
    }
  });

  it('6. Interruptor del piloto: invisible para no-dueños, desactivado por defecto para el dueño y sin aviso SNC en pantalla', () => {
    const { container, rerender } = render(<OwnerPilotGymToggleCard isOwner={false} />);
    expect(container.firstChild).toBeNull();

    rerender(<OwnerPilotGymToggleCard isOwner={true} />);
    const toggle = screen.getByRole('switch');
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    expect(screen.queryByText(/series semanales/i)).toBeNull();

    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-checked')).toBe('true');
    expect(screen.getAllByText(/series semanales/i)).toHaveLength(4);
    // El aviso SNC no debe aparecer en pantalla del usuario
    expect(screen.queryByText(/SNC/i)).toBeNull();
  });

  it('7. Nunca acorta descansos de Sentadilla, Banca o Peso Muerto para encajar el tiempo; quita antes accesorios', () => {
    const tightStrengthReq: PilotGymPlanRequest = {
      level: 'advanced',
      ageYears: 28,
      daysPerWeek: 5,
      sessionMinutes: 45,
      goalIds: ['gym_general_base_strength', 'gym_general_hypertrophy'],
    };
    const wideStrengthReq: PilotGymPlanRequest = {
      ...tightStrengthReq,
      sessionMinutes: 65,
    };

    const tightBlock = generatePilotGym4WeekBlock(tightStrengthReq);
    const wideBlock = generatePilotGym4WeekBlock(wideStrengthReq);

    const protectedIds = new Set([
      'ex-bench-barbell',
      'ex-back-squat',
      'lib-peso-muerto-convencional',
    ]);

    for (const week of tightBlock.weeks) {
      for (const session of week.sessions) {
        expect(session.estimatedMinutes).toBeLessThanOrEqual(45);
        for (const ex of session.exercises) {
          if (protectedIds.has(ex.exerciseId) || ex.role === 'strength_primary') {
            expect(ex.restSeconds).toBe(180);
          }
        }
      }
    }

    // En la semana 1 ajustada a 45 min, se recortaron/quitaron accesorios antes de tocar S/B/D
    const tightAccessories = tightBlock.weeks[0].sessions.reduce(
      (sum, s) => sum + s.exercises.filter((e) => e.role === 'isolation_or_prehab').reduce((a, e) => a + e.sets, 0),
      0
    );
    const wideAccessories = wideBlock.weeks[0].sessions.reduce(
      (sum, s) => sum + s.exercises.filter((e) => e.role === 'isolation_or_prehab').reduce((a, e) => a + e.sets, 0),
      0
    );
    expect(tightAccessories).toBeLessThan(wideAccessories);
  });

  it('8. Conexión real del interruptor: solo el dueño con interruptor ON usa el piloto en rutinas de gym; otros usuarios o OFF siguen igual', () => {
    const baseGymReq: ProgramGenerationRequest = {
      userId: 'u-test',
      disciplineId: 'hypertrophy',
      objectiveId: 'hyp_muscle_gain',
      methodologyId: 'upper_lower',
      daysPerWeek: 4,
      sessionDurationMin: 55,
      equipment: ['gym', 'home_dumbbells', 'bodyweight'],
      assessment: {
        selfReportedLevel: 'intermediate',
        maxStrictPullUps: 8,
        maxStrictPushUps: 25,
        maxStrictDips: 10,
        lSitHoldSeconds: 0,
        hollowBodySeconds: 30,
        plancheLeanSeconds: 0,
        tuckPlancheSeconds: 0,
        advTuckPlancheSeconds: 0,
        straddlePlancheSeconds: 0,
        tuckFrontLeverSeconds: 0,
        advTuckFrontLeverSeconds: 0,
        straddleFrontLeverSeconds: 0,
        wallHandstandSeconds: 0,
        freestandingHandstandSeconds: 0,
        ringSupportHoldSeconds: 0,
        weightedPullUpMaxAddedKg: 0,
        weightedDipMaxAddedKg: 0,
        wristComfortScore: 4,
        shoulderFlexionScore: 4,
        pikeCompressionScore: 4,
        limitations: [],
        fatigueStatus: 'normal',
      },
    };

    // 1. Interruptor apagado + dueño -> null (todo sigue igual)
    expect(tryGenerateOwnerPilotGymProgram(baseGymReq, ADMIN_EMAIL)).toBeNull();

    // 2. Interruptor encendido + otro usuario -> null (todo sigue igual)
    window.localStorage.setItem(OWNER_PILOT_GYM_STORAGE_KEY, 'true');
    expect(tryGenerateOwnerPilotGymProgram(baseGymReq, 'miembro@alba.com')).toBeNull();

    // 3. Interruptor encendido + dueño + disciplina no-gym (calistenia) -> null
    expect(
      tryGenerateOwnerPilotGymProgram({ ...baseGymReq, disciplineId: 'calisthenics' }, ADMIN_EMAIL)
    ).toBeNull();

    // 4. Interruptor encendido + dueño + gym -> genera programa Piloto con 4 semanas y sin SNC
    const result = tryGenerateOwnerPilotGymProgram(baseGymReq, ADMIN_EMAIL);
    expect(result).not.toBeNull();
    expect(result!.block.weeks).toHaveLength(4);
    expect(result!.program.title).toContain('Piloto');
    expect(result!.program.methodologyLabel).toContain('Piloto');
    expect(result!.program.periodization.durationWeeks).toBe(4);
    expect(result!.program.periodization.weeklySchedule).toHaveLength(4);
    expect(JSON.stringify(result!.program)).not.toMatch(/\bSNC\b/i);
  });

  it('9. Pilot4WeekPreviewBanner muestra etiqueta Piloto, las 4 semanas interactivas y cero avisos SNC', () => {
    const block = generatePilotGym4WeekBlock(PROFILE_1_BEGINNER);
    render(<Pilot4WeekPreviewBanner block={block} />);

    expect(screen.getByText('Piloto')).toBeTruthy();
    expect(screen.getByRole('tab', { name: /Semana 1/i })).toBeTruthy();
    expect(screen.getByRole('tab', { name: /Semana 2/i })).toBeTruthy();
    expect(screen.getByRole('tab', { name: /Semana 3/i })).toBeTruthy();
    const week4Tab = screen.getByRole('tab', { name: /Semana 4/i });
    expect(week4Tab).toBeTruthy();

    fireEvent.click(week4Tab);
    expect(screen.getByText(/Semana 4 · Descarga/i)).toBeTruthy();
    expect(screen.queryByText(/SNC/i)).toBeNull();
  });

  it('10. El plan piloto guarda las 4 semanas como rutinas ejecutables y permite abrir Semanas 2 a 4 en sesión en vivo (solo dueño con interruptor ON)', () => {
    window.localStorage.setItem(OWNER_PILOT_GYM_STORAGE_KEY, 'true');
    const req: ProgramGenerationRequest = {
      userId: 'owner-1',
      disciplineId: 'hypertrophy',
      objectiveId: 'hyp_muscle_gain',
      methodologyId: 'upper_lower',
      daysPerWeek: 4,
      sessionDurationMin: 55,
      equipment: ['gym', 'home_dumbbells', 'bodyweight'],
      assessment: {
        selfReportedLevel: 'intermediate',
        maxStrictPullUps: 8,
        maxStrictPushUps: 25,
        maxStrictDips: 10,
        lSitHoldSeconds: 0,
        hollowBodySeconds: 30,
        plancheLeanSeconds: 0,
        tuckPlancheSeconds: 0,
        advTuckPlancheSeconds: 0,
        straddlePlancheSeconds: 0,
        tuckFrontLeverSeconds: 0,
        advTuckFrontLeverSeconds: 0,
        straddleFrontLeverSeconds: 0,
        wallHandstandSeconds: 0,
        freestandingHandstandSeconds: 0,
        ringSupportHoldSeconds: 0,
        weightedPullUpMaxAddedKg: 0,
        weightedDipMaxAddedKg: 0,
        wristComfortScore: 4,
        shoulderFlexionScore: 4,
        pikeCompressionScore: 4,
        limitations: [],
        fatigueStatus: 'normal',
      },
    };

    const result = tryGenerateOwnerPilotGymProgram(req, true);
    expect(result).not.toBeNull();
    // 4 días × 4 semanas = 16 rutinas ejecutables guardadas (Semanas 1, 2, 3 y 4)
    expect(result!.program.sessions).toHaveLength(16);
    for (const wk of [1, 2, 3, 4]) {
      const wkRoutines = result!.program.sessions.filter((s) =>
        (s.routine.sessionRole || '').startsWith(`pilot_w${wk}_`)
      );
      expect(wkRoutines).toHaveLength(4);
    }

    const record: TrainingProgramRecord = serializeProgramToRecord('owner-1', req, result!.program);
    const savedRoutines: WorkoutRoutine[] = result!.program.sessions.map((s) => s.routine);
    const onStartSession = vi.fn();

    render(
      <TrainingProgramDetailView
        program={record}
        linkedRoutines={savedRoutines}
        isOwner={true}
        onBack={() => {}}
        onStartSession={onStartSession}
        onEditSession={() => {}}
        onDuplicateProgram={async () => {}}
        onArchiveProgram={async () => {}}
        onRestoreProgram={async () => {}}
      />
    );

    // Cambiar a Semana 4 (Descarga) e iniciar la primera sesión en vivo
    const week4Tab = screen.getByRole('tab', { name: /Semana 4/i });
    fireEvent.click(week4Tab);
    const startButtons = screen.getAllByRole('button', { name: /Iniciar sesión/i });
    expect(startButtons).toHaveLength(4);
    fireEvent.click(startButtons[0]);

    expect(onStartSession).toHaveBeenCalledTimes(1);
    const startedRoutine = onStartSession.mock.calls[0][0] as WorkoutRoutine;
    expect(startedRoutine.title).toContain('[Piloto · S4]');
    expect(startedRoutine.sessionRole).toBe('pilot_w4_d1');
    expect(startedRoutine.exercises[0].targetRir).toBeDefined();
  });
});
