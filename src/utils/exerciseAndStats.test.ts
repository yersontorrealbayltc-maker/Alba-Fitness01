import { describe, expect, it } from 'vitest';
import {
  EXERCISE_CATALOG,
  findExerciseCatalogEntry,
  inferExerciseLoadType,
  searchExerciseCatalog,
} from '../data/exerciseCatalog';
import { computeVerifiedChallenges } from './challengeEngine';
import { resolveVerifiedExerciseAnimation } from './albaExerciseAnimations';
import { hasBundledAlbaGlbAsset } from './albaGlbRigAdapter';
import { resolveAlbaMascotPose, type AlbaCoachMood } from './albaMascotPoses';
import { getExerciseMovementGuide } from './exerciseGuides';
import {
  calculateCurrentStreak,
  comparePeriodAttendanceAndVolume,
  computeExecutedWeeklyMuscleVolume,
  formatLiftMetricLabel,
  getCurrentWeekDates,
  getTodayKey,
  isCountableAttendanceLog,
  isCountableLiftLog,
  toDateKey,
} from './fitnessUtils';
import {
  computeWeeklyCompliance,
  detectDuplicateRoutine,
  detectScheduleDayConflicts,
  distributeDaysAcrossWeek,
  generateTrainingProgram,
} from './trainingPlanner';
import {
  detectExhaustionOrDiscouragement,
  evaluateWorkoutSessionIntegrity,
  isDuplicateLiftLogForSession,
} from './sessionIntegrity';
import {
  computeContextTrainingStats,
  resolveTrainingStatsDomain,
} from './trainingContextStats';
import { detectBrowserVoiceSupport } from './coachVoiceAdapter';
import {
  calculateNutritionPlan,
  calibrateNutritionTargetsFromWeightTrend,
  computeHydrationProgress,
} from './nutritionPlanner';
import { ENGINE_EXERCISES } from '../trainingEngine/exercisesCatalog';
import type { AttendanceLog, LiftLog, NutritionLog, WeightLog, WorkoutRoutine } from '../types';

describe('Catálogo de Ejercicios, Guías Honestas, Planificador y Estadísticas', () => {
  describe('exerciseCatalog & exerciseGuides', () => {
    it('contiene al menos 16 ejercicios biomecánicos verificados y busca por nombre/grupo muscular', () => {
      expect(EXERCISE_CATALOG.length).toBeGreaterThanOrEqual(16);
      const found = findExerciseCatalogEntry('Press de banca plano');
      expect(found?.muscleGroup).toBe('Pecho');
      expect(found?.defaultLoadType).toBe('external_load');

      const calisthenics = searchExerciseCatalog({ muscleGroup: 'Espalda' });
      expect(calisthenics.some((e) => e.canonicalName.includes('Dominadas'))).toBe(true);
    });

    it('infiere correctamente tipo de carga para ejercicios de peso corporal, isométricos y carga externa', () => {
      expect(inferExerciseLoadType('Dominadas pronas estrictas', 0)).toBe('bodyweight');
      expect(inferExerciseLoadType('Plancha abdominal', 0, 45)).toBe('isometric');
      expect(inferExerciseLoadType('Press de banca plano', 60)).toBe('external_load');
    });

    it('devuelve ficha técnica biomecánica completa (agarre y 3 errores) para el catálogo y ficha personalizada para ejercicios sin video verificado', () => {
      const verified = getExerciseMovementGuide('Sentadilla libre con barra', 'Piernas');
      expect(verified.verified).toBe(true);
      expect(verified.diagramType).not.toBe('unverified');
      expect(verified.gripPlacement.length).toBeGreaterThan(10);
      expect(verified.mistakes.length).toBeGreaterThanOrEqual(3);
      expect(verified.technicalCues.length).toBeGreaterThan(0);

      for (const item of EXERCISE_CATALOG) {
        const g = getExerciseMovementGuide(item.canonicalName, item.muscleGroup);
        expect(g.gripPlacement.trim().length).toBeGreaterThan(0);
        expect(g.mistakes.length).toBeGreaterThanOrEqual(3);
        expect(g.technicalCues.length).toBeGreaterThan(0);
      }

      const unknown = getExerciseMovementGuide('Ejercicio Experimental Inventado XYZ', 'Core');
      expect(unknown.verified).toBe(false);
      expect(unknown.diagramType).toBe('unverified');
      expect(unknown.patternName).toBe('Ficha técnica personalizada');
      expect(unknown.gripPlacement.length).toBeGreaterThan(10);
      expect(unknown.mistakes.length).toBeGreaterThanOrEqual(3);
      expect(unknown.sourceAttribution.toLowerCase()).toContain('ficha biomecánica');
    });

    it('mantiene AlbaMascot3D estrictamente como avatar acompañante con sus 9 estados de ánimo (incluyendo talking y motivation)', () => {
      const moods: AlbaCoachMood[] = [
        'idle',
        'greeting',
        'talking',
        'listening',
        'resting',
        'cheering',
        'motivation',
        'thinking',
        'supportive',
      ];
      for (const mood of moods) {
        const pose0 = resolveAlbaMascotPose(mood, 0);
        const pose1 = resolveAlbaMascotPose(mood, 1);
        expect(Number.isFinite(pose0.rootY)).toBe(true);
        expect(Number.isFinite(pose1.torsoPitch)).toBe(true);
        expect(['calm', 'happy', 'focused', 'concerned']).toContain(pose0.expression);
        expect(['calm', 'happy', 'focused', 'concerned']).toContain(pose1.expression);
      }
      expect(typeof hasBundledAlbaGlbAsset()).toBe('boolean');
    });

    it('reproduce demostración 3D solo para ejercicios verificados y rechaza inventar animación en ejercicios personalizados', () => {
      const squatDemo = resolveVerifiedExerciseAnimation('Sentadilla libre con barra', 'squat');
      expect(squatDemo.verified).toBe(true);
      if (squatDemo.verified) {
        const midPose = squatDemo.spec.evaluatePose(0.5);
        expect(midPose.phaseLabel.length).toBeGreaterThan(0);
        expect(Number.isFinite(midPose.torsoPitch)).toBe(true);
        expect(Number.isFinite(midPose.leftKneeX)).toBe(true);
        expect(Number.isFinite(midPose.rootY)).toBe(true);
      }

      const plancheDemo = resolveVerifiedExerciseAnimation('Tuck Planche Hold');
      expect(plancheDemo.verified).toBe(true);

      const unknownDemo = resolveVerifiedExerciseAnimation('Movimiento Inventado XYZ 9000', 'unverified');
      expect(unknownDemo.verified).toBe(false);
    });

    it('garantiza correspondencia 1:1 verificada entre cada ejercicio de ENGINE_EXERCISES, su guía técnica y su animación 3D sin colisiones biomecánicas', () => {
      expect(ENGINE_EXERCISES.length).toBeGreaterThanOrEqual(30);
      for (const ex of ENGINE_EXERCISES) {
        const guide = getExerciseMovementGuide(ex.name, ex.muscleGroup);
        expect(guide.verified).toBe(true);
        expect(guide.diagramType).not.toBe('unverified');
        expect(guide.mistakes.length).toBeGreaterThanOrEqual(3);

        const anim = resolveVerifiedExerciseAnimation(ex.name, guide.diagramType);
        expect(anim.verified).toBe(true);
        if (anim.verified) {
          const pose = anim.spec.evaluatePose(0.5);
          expect(Number.isFinite(pose.rootY)).toBe(true);
          expect(Number.isFinite(pose.torsoPitch)).toBe(true);
        }
      }

      // Critical biomechanical disambiguations
      const legCurlGuide = getExerciseMovementGuide('Curl femoral tumbado o sentado', 'Piernas');
      expect(legCurlGuide.diagramType).toBe('leg_curl');
      expect(findExerciseCatalogEntry('Curl femoral tumbado o sentado')?.muscleGroup).toBe('Piernas');
      const legCurlAnim = resolveVerifiedExerciseAnimation('Curl femoral tumbado o sentado', legCurlGuide.diagramType);
      expect(legCurlAnim.verified).toBe(true);
      if (legCurlAnim.verified) {
        expect(legCurlAnim.spec.id).toBe('demo_leg_curl');
      }

      const frontLeverAnim = resolveVerifiedExerciseAnimation('Tuck Front Lever Hold');
      expect(frontLeverAnim.verified).toBe(true);
      if (frontLeverAnim.verified) {
        expect(frontLeverAnim.spec.id).toBe('demo_front_lever');
      }

      const backLeverAnim = resolveVerifiedExerciseAnimation('Back Lever en anillas');
      expect(backLeverAnim.verified).toBe(true);
      if (backLeverAnim.verified) {
        expect(backLeverAnim.spec.id).toBe('demo_back_lever');
      }

      const pikeAnim = resolveVerifiedExerciseAnimation('Pike Push-Ups elevados');
      expect(pikeAnim.verified).toBe(true);
      if (pikeAnim.verified) {
        expect(pikeAnim.spec.id).toBe('demo_pike_pushup');
      }

      const lSitAnim = resolveVerifiedExerciseAnimation('L-Sit en paralelas / suelo');
      expect(lSitAnim.verified).toBe(true);
      if (lSitAnim.verified) {
        expect(lSitAnim.spec.id).toBe('demo_lsit');
      }

      const hollowAnim = resolveVerifiedExerciseAnimation('Hollow Body Hold');
      expect(hollowAnim.verified).toBe(true);
      if (hollowAnim.verified) {
        expect(hollowAnim.spec.id).toBe('demo_hollow_hold');
      }

      const ringAnim = resolveVerifiedExerciseAnimation('Soporte en anillas (RTO / estable)');
      expect(ringAnim.verified).toBe(true);
      if (ringAnim.verified) {
        expect(ringAnim.spec.id).toBe('demo_ring_support');
      }

      const muAnim = resolveVerifiedExerciseAnimation('Muscle-Up estricto');
      expect(muAnim.verified).toBe(true);
      if (muAnim.verified) {
        expect(muAnim.spec.id).toBe('demo_muscle_up');
      }
    });
  });

  describe('trainingPlanner (rutinas, conflictos, duplicados, descarga)', () => {
    const sampleRoutine: WorkoutRoutine = {
      id: 'r1',
      userId: 'u1',
      title: 'Torso Fuerza',
      focus: 'strength',
      scheduledDays: ['lun', 'jue'],
      estimatedMinutes: 55,
      exercises: [
        { id: 'e1', name: 'Press de banca plano', muscleGroup: 'Pecho', sets: 4, reps: '6', weightKg: 60, restSeconds: 120 },
        { id: 'e2', name: 'Remo con barra', muscleGroup: 'Espalda', sets: 4, reps: '8', weightKg: 55, restSeconds: 90 },
      ],
      assignedByCoach: false,
    };

    it('detecta rutinas duplicadas por título o >=80% de ejercicios compartidos', () => {
      const sameTitle = detectDuplicateRoutine(
        { title: 'torso fuerza', exercises: [{ name: 'Press de banca plano' }] },
        [sampleRoutine]
      );
      expect(sameTitle.isDuplicate).toBe(true);

      const sameExercises = detectDuplicateRoutine(
        {
          title: 'Otra Rutina Diferente',
          exercises: [
            { name: 'Press de banca plano' },
            { name: 'Remo con barra' },
          ],
        },
        [sampleRoutine]
      );
      expect(sameExercises.isDuplicate).toBe(true);
    });

    it('detecta conflictos de días compartidos y calcula adherencia semanal real', () => {
      const r2: WorkoutRoutine = { ...sampleRoutine, id: 'r2', title: 'Torso B', scheduledDays: ['jue'] };
      const conflicts = detectScheduleDayConflicts([sampleRoutine, r2]);
      expect(conflicts).toHaveLength(1);
      expect(conflicts[0].dayCode).toBe('jue');

      const weekDates = getCurrentWeekDates();
      const firstDayKey = `${weekDates[0].getFullYear()}-${String(weekDates[0].getMonth() + 1).padStart(2, '0')}-${String(weekDates[0].getDate()).padStart(2, '0')}`;
      const compliance = computeWeeklyCompliance(
        [sampleRoutine],
        [{ id: 'a1', userId: 'u1', dateKey: firstDayKey, durationMinutes: 50, routineName: 'Torso', notes: '' }],
        weekDates
      );
      expect(compliance.plannedDaysCount).toBe(2);
      expect(compliance.executedWeekdaysCount).toBe(1);
      expect(compliance.compliancePct).toBe(50);
    });

    it('aplica descarga automática cuando fatigueStatus === fatigued y distribuye días equilibrados', () => {
      expect(distributeDaysAcrossWeek(3)).toEqual(['lun', 'mie', 'vie']);
      const deloadProgram = generateTrainingProgram({
        userId: 'u1',
        goal: 'hypertrophy',
        level: 'intermediate',
        discipline: 'hypertrophy',
        daysPerWeek: 4,
        equipment: 'gym',
        fatigueStatus: 'fatigued',
      });
      expect(deloadProgram).toHaveLength(2);
      expect(deloadProgram[0].phaseLabel).toBe('descarga');
      expect(deloadProgram[0].exercises[0].sets).toBe(2);
    });
  });

  describe('fitnessUtils & challengeEngine (peso corporal, volumen ejecutado, anti-trampa)', () => {
    it('formatea correctamente etiquetas de peso corporal, lastrado, asistido, isométrico y carga externa', () => {
      expect(formatLiftMetricLabel({ id: '1', userId: 'u1', exerciseName: 'Dominadas', muscleGroup: 'Espalda', dateKey: '2026-11-28', loadType: 'bodyweight', weightKg: 0, sets: 3, reps: 10 })).toContain('Peso corporal');
      expect(formatLiftMetricLabel({ id: '2', userId: 'u1', exerciseName: 'Dominadas', muscleGroup: 'Espalda', dateKey: '2026-11-28', loadType: 'weighted_bodyweight', weightKg: 15, addedLoadKg: 15, sets: 3, reps: 8 })).toContain('+15 kg');
      expect(formatLiftMetricLabel({ id: '3', userId: 'u1', exerciseName: 'Dominadas', muscleGroup: 'Espalda', dateKey: '2026-11-28', loadType: 'assisted_bodyweight', weightKg: 0, assistanceKg: 20, sets: 3, reps: 8 })).toContain('-20 kg');
      expect(formatLiftMetricLabel({ id: '4', userId: 'u1', exerciseName: 'Plancha', muscleGroup: 'Core', dateKey: '2026-11-28', loadType: 'isometric', weightKg: 0, durationSeconds: 45, sets: 3, reps: 1 })).toBe('3×45s');
      expect(formatLiftMetricLabel({ id: '5', userId: 'u1', exerciseName: 'Press', muscleGroup: 'Pecho', dateKey: '2026-11-28', loadType: 'external_load', weightKg: 80, sets: 4, reps: 6 })).toContain('80 kg');
    });

    it('calcula volumen ejecutado semanal con ponderación 1.0 primario y 0.5 secundario', () => {
      const lifts: LiftLog[] = [
        {
          id: 'l1',
          userId: 'u1',
          exerciseName: 'Press de banca',
          muscleGroup: 'Pecho',
          weightKg: 80,
          sets: 4,
          reps: 8,
          dateKey: '2026-11-26',
        },
      ];
      const vol = computeExecutedWeeklyMuscleVolume(lifts, 7, '2026-11-28');
      const pecho = vol.find((v) => v.muscleGroup === 'Pecho');
      const brazos = vol.find((v) => v.muscleGroup === 'Brazos');
      expect(pecho?.primarySets).toBe(4);
      expect(brazos?.secondarySets).toBe(2);

      const cmp = comparePeriodAttendanceAndVolume([], lifts, 7, '2026-11-28');
      expect(cmp.hasEnoughData).toBe(false);
    });

    it('aplica reglas anti-trampa en retos verificados (deduplica día, ignora fechas futuras, limita series)', () => {
      const attendance: AttendanceLog[] = [
        { id: '1', userId: 'u1', dateKey: '2026-11-28', durationMinutes: 45, routineName: 'A', notes: '' },
        { id: '2', userId: 'u1', dateKey: '2026-11-28', durationMinutes: 60, routineName: 'B', notes: '' }, // duplicate day
        { id: '3', userId: 'u1', dateKey: '2026-11-29', durationMinutes: 60, routineName: 'Future', notes: '' }, // future ignored
        { id: '4', userId: 'u1', dateKey: '2026-11-27', durationMinutes: 2, routineName: 'TooShort', notes: '' }, // <5min ignored
      ];
      const lifts: LiftLog[] = [
        { id: 'l1', userId: 'u1', exerciseName: 'Squat', muscleGroup: 'Piernas', weightKg: 100, sets: 25, reps: 5, dateKey: '2026-11-28' }, // capped to 12 sets
      ];
      const nutrition: NutritionLog[] = [];

      const challenges = computeVerifiedChallenges({
        attendanceLogs: attendance,
        liftLogs: lifts,
        nutritionLogs: nutrition,
        todayKey: '2026-11-28',
      });
      const daily = challenges.find((c) => c.id === 'chg-daily-session');
      const weeklyConsistency = challenges.find((c) => c.id === 'chg-weekly-consistency');
      const weeklySets = challenges.find((c) => c.id === 'chg-weekly-sets');

      expect(daily?.completed).toBe(true);
      expect(weeklyConsistency?.currentValue).toBe(1); // deduped + ignored future & <5m
      expect(weeklySets?.currentValue).toBe(12); // capped at 12 per record
    });
  });

  describe('sessionIntegrity & trainingContextStats (detección de pruebas, fatiga y métricas por disciplina)', () => {
    it('rechaza sesiones rápidas o marcado acelerado como exploración y valida sesiones reales', () => {
      const quickTest = evaluateWorkoutSessionIntegrity({
        elapsedSeconds: 15,
        completedSetsCount: 3,
        totalPlannedSets: 6,
        exerciseCount: 3,
        setCheckTimestampsMs: [1000, 3000, 5000],
      });
      expect(quickTest.status).toBe('exploratory_test');
      expect(quickTest.shouldPersist).toBe(false);
      expect(quickTest.reasonCode).toBe('too_short_total_duration');

      const rapidTap = evaluateWorkoutSessionIntegrity({
        elapsedSeconds: 150,
        completedSetsCount: 4,
        totalPlannedSets: 6,
        exerciseCount: 3,
        setCheckTimestampsMs: [10000, 12000, 14000, 15500],
        usedTimerOrHold: false,
      });
      expect(rapidTap.status).toBe('exploratory_test');
      expect(rapidTap.shouldPersist).toBe(false);
      expect(rapidTap.reasonCode).toBe('rapid_set_tapping');

      const realSession = evaluateWorkoutSessionIntegrity({
        elapsedSeconds: 1850,
        completedSetsCount: 6,
        totalPlannedSets: 8,
        exerciseCount: 4,
        setCheckTimestampsMs: [60000, 180000, 300000, 480000, 660000, 840000],
      });
      expect(realSession.status).toBe('verified');
      expect(realSession.shouldPersist).toBe(true);
    });

    it('clasifica sesiones incompletas y sesiones en revisión con umbrales dinámicos y protege contra duplicados', () => {
      // Sesión cerrada al 50% (<70%) con duración plausible -> incomplete
      const incomplete = evaluateWorkoutSessionIntegrity({
        elapsedSeconds: 420,
        completedSetsCount: 3,
        totalPlannedSets: 6,
        exerciseCount: 2,
        exercises: [
          { sets: 3, restSeconds: 60 },
          { sets: 3, restSeconds: 60 },
        ],
        setCheckTimestampsMs: [60000, 180000, 320000],
      });
      expect(incomplete.status).toBe('incomplete');
      expect(incomplete.shouldPersist).toBe(true);
      expect(incomplete.reasonCode).toBe('incomplete_session');

      // Sesión con discrepancia frente a isométricos/descansos programados -> review con confirmación explícita
      const review = evaluateWorkoutSessionIntegrity({
        elapsedSeconds: 115,
        completedSetsCount: 4,
        totalPlannedSets: 4,
        exerciseCount: 1,
        exercises: [{ sets: 4, holdSeconds: 30, restSeconds: 60 }],
        usedTimerOrHold: true,
        setCheckTimestampsMs: [30000, 60000, 90000, 115000],
      });
      expect(review.status).toBe('review');
      expect(review.shouldPersist).toBe(true);
      expect(review.requiresReviewConfirmation).toBe(true);
      expect(review.reasonCode).toBe('mixed_pacing_or_duration_discrepancy');

      // Guardia contra LiftLog duplicado de la misma rutina y fecha
      const existingLogs: LiftLog[] = [
        {
          id: 'l1',
          userId: 'u1',
          exerciseName: 'Press de banca plano',
          muscleGroup: 'Pecho',
          weightKg: 70,
          sets: 4,
          reps: 8,
          dateKey: '2026-11-28',
          notes: 'Desde rutina "Torso Fuerza"',
        },
      ];
      expect(
        isDuplicateLiftLogForSession(
          {
            exerciseName: 'press de banca plano',
            dateKey: '2026-11-28',
            sets: 4,
            reps: 8,
            weightKg: 70,
            routineTitle: 'Torso Fuerza',
          },
          existingLogs
        )
      ).toBe(true);
      expect(
        isDuplicateLiftLogForSession(
          {
            exerciseName: 'Sentadilla',
            dateKey: '2026-11-28',
            sets: 4,
            reps: 8,
            weightKg: 90,
            routineTitle: 'Torso Fuerza',
          },
          existingLogs
        )
      ).toBe(false);
    });

    it('excluye sesiones de exploración y en revisión del conteo de racha real', () => {
      const todayKey = getTodayKey();
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      const yesterdayKey = toDateKey(yesterday);

      const exploratoryLog: AttendanceLog = {
        id: 'att-exp',
        userId: 'u1',
        dateKey: todayKey,
        durationMinutes: 1,
        routineName: 'Test rápido',
        notes: 'Sesión marcada como prueba rapida',
      };
      const reviewLog: AttendanceLog = {
        id: 'att-rev',
        userId: 'u1',
        dateKey: todayKey,
        durationMinutes: 15,
        routineName: 'Rutina dudosa',
        notes: '[Estado: En revisión] Guardada tras confirmar',
      };
      const validYesterday: AttendanceLog = {
        id: 'att-ok',
        userId: 'u1',
        dateKey: yesterdayKey,
        durationMinutes: 45,
        routineName: 'Torso',
        notes: 'Completada desde modo entrenamiento',
      };

      expect(isCountableAttendanceLog(exploratoryLog)).toBe(false);
      expect(isCountableAttendanceLog(reviewLog)).toBe(false);
      expect(isCountableAttendanceLog(validYesterday)).toBe(true);
      expect(calculateCurrentStreak([exploratoryLog, reviewLog])).toBe(0);
      expect(calculateCurrentStreak([exploratoryLog, validYesterday])).toBe(1);

      const reviewLift: LiftLog = {
        id: 'l-rev',
        userId: 'u1',
        exerciseName: 'Press de banca',
        muscleGroup: 'Pecho',
        weightKg: 250,
        sets: 5,
        reps: 5,
        notes: '[Estado: En revisión] Desde rutina "Test"',
        dateKey: todayKey,
      };
      expect(isCountableLiftLog(reviewLift)).toBe(false);
    });

    it('detecta señales de fatiga, desánimo y dolor articular pero no falsos positivos neutros ni negaciones', () => {
      expect(detectExhaustionOrDiscouragement('ya no puedo más con este peso')).toMatchObject({
        detected: true,
        category: 'discouragement',
      });
      expect(detectExhaustionOrDiscouragement('no puedo más')).toMatchObject({
        detected: true,
        category: 'discouragement',
      });
      expect(detectExhaustionOrDiscouragement('me duele el hombro derecho al bajar')).toMatchObject({
        detected: true,
        category: 'pain_alert',
      });
      expect(detectExhaustionOrDiscouragement('estoy muy cansado hoy')).toMatchObject({
        detected: true,
        category: 'exhaustion',
      });
      expect(detectExhaustionOrDiscouragement('me siento sin energía para la última serie')).toMatchObject({
        detected: true,
        category: 'exhaustion',
      });
      expect(detectExhaustionOrDiscouragement('terminé la serie 3 con buena técnica').detected).toBe(false);

      // Negaciones explícitas ("no", "sin", "ya no", "nunca", "tampoco") no deben disparar alertas erróneas
      expect(detectExhaustionOrDiscouragement('no me duele nada')).toEqual({
        detected: false,
        category: 'none',
      });
      expect(detectExhaustionOrDiscouragement('ya no me duele el hombro')).toEqual({
        detected: false,
        category: 'none',
      });
      expect(detectExhaustionOrDiscouragement('sin dolor agudo ni tirón, todo en orden')).toEqual({
        detected: false,
        category: 'none',
      });
      expect(detectExhaustionOrDiscouragement('no tengo ninguna molestia fuerte hoy')).toEqual({
        detected: false,
        category: 'none',
      });
      expect(detectExhaustionOrDiscouragement('no estoy cansado ni fatigado')).toEqual({
        detected: false,
        category: 'none',
      });
      expect(detectExhaustionOrDiscouragement('ya no estoy agotada y no estoy sin energía')).toEqual({
        detected: false,
        category: 'none',
      });
      expect(detectExhaustionOrDiscouragement('no me rindo y no quiero dejarlo')).toEqual({
        detected: false,
        category: 'none',
      });

      // Casos límite multi-cláusula y entrada corta
      expect(detectExhaustionOrDiscouragement('no me duele el hombro, pero me duele la rodilla')).toMatchObject({
        detected: true,
        category: 'pain_alert',
      });
      expect(detectExhaustionOrDiscouragement('no me duele nada pero estoy muy cansado')).toMatchObject({
        detected: true,
        category: 'exhaustion',
      });
      expect(detectExhaustionOrDiscouragement('no, estoy muy cansado')).toMatchObject({
        detected: true,
        category: 'exhaustion',
      });
      expect(detectExhaustionOrDiscouragement('ok')).toEqual({
        detected: false,
        category: 'none',
      });
    });

    it('adapta tarjetas de estadísticas reales al contexto de disciplina activo', () => {
      const strengthStats = computeContextTrainingStats({
        activeRoutine: {
          id: 'r-str',
          userId: 'u1',
          title: 'Fuerza 5x5',
          focus: 'strength',
          discipline: 'strength',
          scheduledDays: ['lun'],
          estimatedMinutes: 60,
          exercises: [],
          assignedByCoach: false,
        },
        routines: [],
        logs: [],
        liftLogs: [
          {
            id: 'l1',
            userId: 'u1',
            exerciseName: 'Sentadilla',
            muscleGroup: 'Piernas',
            loadType: 'external_load',
            weightKg: 120,
            sets: 5,
            reps: 5,
            dateKey: '2026-11-28',
          },
        ],
      });
      expect(strengthStats.domain).toBe('strength_weighted');
      expect(strengthStats.cards.some((c) => c.value.includes('120 kg'))).toBe(true);

      const caliStats = computeContextTrainingStats({
        activeRoutine: {
          id: 'r-cal',
          userId: 'u1',
          title: 'Calistenia Skills',
          focus: 'strength',
          discipline: 'calisthenics',
          scheduledDays: ['mar'],
          estimatedMinutes: 45,
          exercises: [],
          assignedByCoach: false,
        },
        routines: [],
        logs: [],
        liftLogs: [],
      });
      expect(caliStats.domain).toBe('calisthenics_skills');

      const hiitStats = computeContextTrainingStats({
        activeRoutine: {
          id: 'r-hiit',
          userId: 'u1',
          title: 'HIIT Sprints',
          focus: 'cardio',
          discipline: 'hiit',
          intervals: { workSeconds: 30, restSeconds: 30, rounds: 8 },
          scheduledDays: ['mie'],
          estimatedMinutes: 25,
          exercises: [],
          assignedByCoach: false,
        },
        routines: [],
        logs: [],
        liftLogs: [],
      });
      expect(hiitStats.domain).toBe('cardio_intervals');
    });

    it('separa Hipertrofia, Calistenia Básica, Calistenia Lastrada, Skills y Gimnasia Artística calculando progresiones reales sin contaminación', () => {
      expect(resolveTrainingStatsDomain('gymnastics')).toBe('gymnastics_skills');
      expect(resolveTrainingStatsDomain('calisthenics', undefined, 'basica')).toBe('calisthenics_basic');
      expect(resolveTrainingStatsDomain('calisthenics', undefined, 'skills')).toBe('calisthenics_skills');
      expect(resolveTrainingStatsDomain('weighted_calisthenics')).toBe('weighted_calisthenics');
      expect(resolveTrainingStatsDomain('hypertrophy')).toBe('hypertrophy');

      const skillLogs: LiftLog[] = [
        {
          id: 'sk-1',
          userId: 'u1',
          exerciseName: 'Tuck Planche Hold',
          muscleGroup: 'Hombros',
          loadType: 'isometric',
          weightKg: 0,
          durationSeconds: 18,
          sets: 4,
          reps: 1,
          dateKey: getTodayKey(),
        },
        {
          id: 'sk-2',
          userId: 'u1',
          exerciseName: 'Front Lever Hold',
          muscleGroup: 'Espalda',
          loadType: 'isometric',
          weightKg: 0,
          durationSeconds: 14,
          sets: 3,
          reps: 1,
          dateKey: getTodayKey(),
        },
        {
          id: 'sk-3',
          userId: 'u1',
          exerciseName: 'Handstand libre en paralelas',
          muscleGroup: 'Hombros',
          loadType: 'isometric',
          weightKg: 0,
          durationSeconds: 42,
          sets: 5,
          reps: 1,
          dateKey: getTodayKey(),
        },
        {
          id: 'sk-4',
          userId: 'u1',
          exerciseName: 'Manna / V-sit en anillas',
          muscleGroup: 'Core',
          loadType: 'isometric',
          weightKg: 0,
          durationSeconds: 12,
          sets: 3,
          reps: 1,
          dateKey: getTodayKey(),
        },
        {
          id: 'sk-5',
          userId: 'u1',
          exerciseName: 'Back Lever en anillas',
          muscleGroup: 'Espalda',
          loadType: 'isometric',
          weightKg: 0,
          durationSeconds: 20,
          sets: 3,
          reps: 1,
          dateKey: getTodayKey(),
        },
        {
          id: 'sk-6',
          userId: 'u1',
          exerciseName: 'Muscle-Up estricto',
          muscleGroup: 'Espalda',
          loadType: 'bodyweight',
          weightKg: 0,
          sets: 3,
          reps: 6,
          dateKey: getTodayKey(),
        },
        {
          id: 'sk-fake-review',
          userId: 'u1',
          exerciseName: 'Tuck Planche Hold',
          muscleGroup: 'Hombros',
          loadType: 'isometric',
          weightKg: 0,
          durationSeconds: 999,
          sets: 1,
          reps: 1,
          notes: '[Estado: En revisión] prueba rapida',
          dateKey: getTodayKey(),
        },
      ];

      const gymStats = computeContextTrainingStats({
        activeRoutine: {
          id: 'r-gym',
          userId: 'u1',
          title: 'Gimnasia Anillas y Pino',
          focus: 'strength',
          discipline: 'gymnastics',
          scheduledDays: ['lun'],
          estimatedMinutes: 50,
          exercises: [],
          assignedByCoach: false,
        },
        routines: [],
        logs: [],
        liftLogs: skillLogs,
      });

      expect(gymStats.domain).toBe('gymnastics_skills');
      expect(gymStats.domainLabel).toContain('Gimnasia');
      expect(gymStats.skillMetrics?.find((m) => m.skillId === 'planche')?.bestHoldSeconds).toBe(18);
      expect(gymStats.skillMetrics?.find((m) => m.skillId === 'front_lever')?.bestHoldSeconds).toBe(14);
      expect(gymStats.skillMetrics?.find((m) => m.skillId === 'back_lever')?.bestHoldSeconds).toBe(20);
      expect(gymStats.skillMetrics?.find((m) => m.skillId === 'handstand')?.bestHoldSeconds).toBe(42);
      expect(gymStats.skillMetrics?.find((m) => m.skillId === 'muscle_up')?.bestReps).toBe(6);
      expect(gymStats.skillMetrics?.find((m) => m.skillId === 'manna')?.bestHoldSeconds).toBe(12);
    });

    it('delimita honestamente capacidades de voz del navegador y pipeline pendiente cuando no existe SpeechRecognition', () => {
      const caps = detectBrowserVoiceSupport();
      expect(caps.speechRecognitionSupported).toBe(false);
      expect(caps.status).toBe('unsupported_browser');
      expect(caps.backendVoicePipelineStatus).toBe('pending_configuration');
    });
  });

  describe('nutritionPlanner & empty-state statistics (calibración adaptativa, hidratación y vacíos)', () => {
    it('incluye topes de micronutrientes, agua sugerida y mantiene vacíos explícitos sin inventar datos', () => {
      const plan = calculateNutritionPlan({
        weightKg: 75,
        age: 29,
        goal: 'fat_loss',
        weeklyTargetDays: 4,
        heightCm: 176,
        sex: 'male',
      });
      expect(plan.sodiumMaxMg).toBe(2300);
      expect(plan.addedSugarMaxG).toBeGreaterThan(20);
      expect(plan.fiberG).toBeGreaterThanOrEqual(20);
      expect(plan.waterLiters).toBeGreaterThanOrEqual(2.5);

      expect(calculateCurrentStreak([])).toBe(0);
      expect(comparePeriodAttendanceAndVolume([], [], 7).hasEnoughData).toBe(false);
      const emptyVol = computeExecutedWeeklyMuscleVolume([], 7);
      expect(emptyVol.every((v) => v.effectiveSets === 0)).toBe(true);
    });

    it('calibración nutricional exige >=2 pesajes con >=7 días y ajusta calorías respetando el mínimo seguro', () => {
      const basePlan = calculateNutritionPlan({
        weightKg: 75,
        age: 29,
        goal: 'fat_loss',
        weeklyTargetDays: 4,
        heightCm: 176,
        sex: 'male',
      });

      const oneWeight: WeightLog[] = [{ id: 'w1', userId: 'u1', dateKey: '2026-11-20', weightKg: 75 }];
      expect(calibrateNutritionTargetsFromWeightTrend(basePlan, oneWeight, 'fat_loss').hasEnoughData).toBe(false);

      const shortSpan: WeightLog[] = [
        { id: 'w1', userId: 'u1', dateKey: '2026-11-20', weightKg: 75 },
        { id: 'w2', userId: 'u1', dateKey: '2026-11-24', weightKg: 75.8 },
      ];
      expect(calibrateNutritionTargetsFromWeightTrend(basePlan, shortSpan, 'fat_loss').hasEnoughData).toBe(false);

      const fatLossStalledUp: WeightLog[] = [
        { id: 'w1', userId: 'u1', dateKey: '2026-11-01', weightKg: 75 },
        { id: 'w2', userId: 'u1', dateKey: '2026-11-15', weightKg: 75.9 },
      ];
      const calDown = calibrateNutritionTargetsFromWeightTrend(basePlan, fatLossStalledUp, 'fat_loss');
      expect(calDown.hasEnoughData).toBe(true);
      expect(calDown.suggestedDeltaKcal).toBe(-150);
      expect(calDown.adjustedTargetCalories).toBeGreaterThanOrEqual(Math.round(basePlan.bmr * 1.08));

      const fatLossTooFast: WeightLog[] = [
        { id: 'w1', userId: 'u1', dateKey: '2026-11-01', weightKg: 75 },
        { id: 'w2', userId: 'u1', dateKey: '2026-11-15', weightKg: 72.4 },
      ];
      const calUp = calibrateNutritionTargetsFromWeightTrend(basePlan, fatLossTooFast, 'fat_loss');
      expect(calUp.suggestedDeltaKcal).toBe(150);

      const hyperPlan = calculateNutritionPlan({
        weightKg: 70,
        age: 26,
        goal: 'hypertrophy',
        weeklyTargetDays: 4,
        heightCm: 175,
        sex: 'male',
      });
      const hyperLosing: WeightLog[] = [
        { id: 'w1', userId: 'u1', dateKey: '2026-11-01', weightKg: 70 },
        { id: 'w2', userId: 'u1', dateKey: '2026-11-15', weightKg: 69.2 },
      ];
      const calHyper = calibrateNutritionTargetsFromWeightTrend(hyperPlan, hyperLosing, 'hypertrophy');
      expect(calHyper.suggestedDeltaKcal).toBe(150);
    });

    it('calcula progreso diario de hidratación con límites seguros', () => {
      expect(computeHydrationProgress(1250, 2.5)).toEqual({
        loggedMl: 1250,
        targetMl: 2500,
        pct: 50,
        remainingMl: 1250,
      });
      expect(computeHydrationProgress(3500, 2.5)).toEqual({
        loggedMl: 3500,
        targetMl: 2500,
        pct: 100,
        remainingMl: 0,
      });
      expect(computeHydrationProgress(-200, 2.0).loggedMl).toBe(0);
    });
  });
});

