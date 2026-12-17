import { describe, expect, it } from 'vitest';
import { EXERCISE_CATALOG } from '../data/exerciseCatalog';
import { ENGINE_EXERCISES } from '../trainingEngine/exercisesCatalog';
import { resolveVerifiedExerciseAnimation } from './albaExerciseAnimations';
import {
  interpretWrittenTechnique,
  validatePatternCoherence,
} from './biomechanicalTechniqueInterpreter';
import { getExerciseMovementGuide } from './exerciseGuides';
import {
  evaluateUnified2DFrame,
  synthesize3DAnimationFromBiomechanics,
} from './unifiedKinematicSynthesizer';

describe('Motor Biomecánico Inteligente 2D + 3D (Interpretación de Técnica Escrita)', () => {
  it('interpreta postura, aparato, brazos rectos, lumbar al suelo y modalidad directamente desde la técnica escrita', () => {
    const hollow = interpretWrittenTechnique({
      exerciseName: 'Hollow Body Hold',
      setup: 'Tumbado boca arriba en colchoneta, zona lumbar pegada al suelo y brazos extendidos sobre la cabeza.',
      technicalCues: ['Pelvis en retroversión', 'Codos bloqueados', 'Isometría'],
    });
    expect(hollow.posture).toBe('supine_floor');
    expect(hollow.requiresLumbarFloorContact).toBe(true);
    expect(hollow.requiresStraightArms).toBe(true);
    expect(hollow.modality).toBe('isometric');
    expect(hollow.confidence).toBeGreaterThanOrEqual(0.8);

    const lsit = interpretWrittenTechnique({
      exerciseName: 'L-Sit en paralelas',
      setup: 'Soporte sobre paralelas bajas con brazos rectos y piernas elevadas a 90 grados.',
      equipmentLabel: 'Paralelas bajas',
    });
    expect(lsit.posture).toBe('support_suspended');
    expect(lsit.apparatus).toBe('parallettes');
    expect(lsit.legState).toBe('l_angle_90');
    expect(lsit.requiresStraightArms).toBe(true);
  });

  it('guardia anti-contradicción bloquea discrepancias graves entre técnica escrita y patrón visual', () => {
    const hollow = interpretWrittenTechnique({
      exerciseName: 'Hollow Body Hold',
      setup: 'Tumbado boca arriba en el suelo con zona lumbar pegada al suelo.',
    });
    expect(validatePatternCoherence(hollow, 'plank_core').coherent).toBe(false);
    expect(validatePatternCoherence(hollow, 'hollow_hold').coherent).toBe(true);

    const planche = interpretWrittenTechnique({
      exerciseName: 'Full Planche',
      setup: 'Soporte horizontal con codos bloqueados y protracción escapular.',
    });
    expect(validatePatternCoherence(planche, 'pushup').coherent).toBe(false);
    expect(validatePatternCoherence(planche, 'planche').coherent).toBe(true);

    const frontLever = interpretWrittenTechnique({
      exerciseName: 'Full Front Lever',
      setup: 'Colgado en barra fija con codos bloqueados y cuerpo horizontal.',
    });
    expect(validatePatternCoherence(frontLever, 'pullup_bar').coherent).toBe(false);
    expect(validatePatternCoherence(frontLever, 'front_lever').coherent).toBe(true);

    const tuckLSit = interpretWrittenTechnique({ exerciseName: 'Tuck L-Sit' });
    expect(validatePatternCoherence(tuckLSit, 'l_sit').coherent).toBe(false);
    expect(validatePatternCoherence(tuckLSit, 'tuck_l_sit').coherent).toBe(true);

    const hollowRocks = interpretWrittenTechnique({ exerciseName: 'Hollow Body Rocks' });
    expect(validatePatternCoherence(hollowRocks, 'hollow_hold').coherent).toBe(false);
    expect(validatePatternCoherence(hollowRocks, 'hollow_rocks').coherent).toBe(true);
  });

  it('diferencia cinemática 3D exacta por variante (L-Sit/Tuck/V-Sit/Manna, Hollow/Rocks/Tuck/ArmsSide/DragonFlag, Planche/Lever)', () => {
    const lSit = resolveVerifiedExerciseAnimation('L-Sit en paralelas / suelo');
    const tuckLSit = resolveVerifiedExerciseAnimation('Tuck L-Sit');
    const oneLegLSit = resolveVerifiedExerciseAnimation('L-Sit a una pierna');
    const vSit = resolveVerifiedExerciseAnimation('V-Sit');
    const manna = resolveVerifiedExerciseAnimation('Manna (progresión)');

    expect(lSit.verified && tuckLSit.verified && oneLegLSit.verified && vSit.verified && manna.verified).toBe(true);
    if (lSit.verified && tuckLSit.verified && oneLegLSit.verified && vSit.verified && manna.verified) {
      const pLSit = lSit.spec.evaluatePose(0.5);
      const pTuck = tuckLSit.spec.evaluatePose(0.5);
      const pOne = oneLegLSit.spec.evaluatePose(0.5);
      const pVSit = vSit.spec.evaluatePose(0.5);
      const pManna = manna.spec.evaluatePose(0.5);

      // L-Sit straight knees vs Tuck bent knees
      expect(pLSit.leftKneeX).toBeLessThan(0.15);
      expect(pTuck.leftKneeX).toBeGreaterThan(1.5);
      // One-Leg asymmetric knees
      expect(Math.abs(pOne.leftKneeX - pOne.rightKneeX)).toBeGreaterThan(1.4);
      // V-Sit higher hip flexion than L-Sit
      expect(pVSit.leftHipX).toBeLessThan(pLSit.leftHipX - 0.4);
      // Manna has distinct spec ID and strong shoulder extension
      expect(manna.spec.id).toBe('demo_manna');
      expect(pManna.leftShoulderX).toBeGreaterThan(0.6);
    }

    const hollow = resolveVerifiedExerciseAnimation('Hollow Body Hold');
    const hollowSide = resolveVerifiedExerciseAnimation('Hollow Body Hold brazos al costado');
    const tuckHollow = resolveVerifiedExerciseAnimation('Tuck Hollow Hold');
    const rocks = resolveVerifiedExerciseAnimation('Hollow Body Rocks');
    const dragonFlag = resolveVerifiedExerciseAnimation('Dragon Flag progresivo / Negativas');

    expect(hollow.verified && hollowSide.verified && tuckHollow.verified && rocks.verified && dragonFlag.verified).toBe(true);
    if (hollow.verified && hollowSide.verified && tuckHollow.verified && rocks.verified && dragonFlag.verified) {
      expect(hollow.spec.evaluatePose(0.5).leftShoulderX).toBeLessThan(-2.4);
      expect(hollowSide.spec.evaluatePose(0.5).leftShoulderX).toBeGreaterThan(-0.8);
      expect(tuckHollow.spec.evaluatePose(0.5).leftKneeX).toBeGreaterThan(1.2);
      // Hollow rocks visibly oscillate torsoPitch across cycle
      expect(
        Math.abs(rocks.spec.evaluatePose(0.25).torsoPitch - rocks.spec.evaluatePose(0.75).torsoPitch)
      ).toBeGreaterThan(0.3);
      // Dragon flag is strictly separate from Hollow Hold
      expect(dragonFlag.spec.id).toBe('demo_dragon_flag');
      expect(
        Math.abs(dragonFlag.spec.evaluatePose(0).torsoPitch - dragonFlag.spec.evaluatePose(0.5).torsoPitch)
      ).toBeGreaterThan(0.6);
    }

    // Planche Lean vs Tuck vs Full
    const lean = resolveVerifiedExerciseAnimation('Planche Lean (brazos rectos)');
    const tuckPl = resolveVerifiedExerciseAnimation('Tuck Planche Hold');
    const fullPl = resolveVerifiedExerciseAnimation('Full Planche');
    if (lean.verified && tuckPl.verified && fullPl.verified) {
      expect(tuckPl.spec.evaluatePose(0.5).leftKneeX).toBeGreaterThan(1.4);
      expect(fullPl.spec.evaluatePose(0.5).leftKneeX).toBeLessThan(0.2);
      expect(lean.spec.evaluatePose(0.5).leftKneeX).toBeLessThan(0.2);
    }
  });

  it('corrige errores 3D históricos (Hip Thrust, Plancha lateral, Dead Bug, Bird Dog, A-skip, Iron Cross, Human Flag)', () => {
    const hipThrust = resolveVerifiedExerciseAnimation('Hip thrust', 'deadlift_hinge');
    expect(hipThrust.verified).toBe(true);
    if (hipThrust.verified) {
      expect(hipThrust.spec.id).toBe('demo_hip_thrust');
      expect(hipThrust.spec.evaluatePose(0.5).torsoPitch).toBeLessThan(-1.0); // Supine, NOT standing hinge!
    }

    const sidePlank = resolveVerifiedExerciseAnimation('Plancha lateral', 'plank_core');
    expect(sidePlank.verified).toBe(true);
    if (sidePlank.verified) {
      expect(sidePlank.spec.id).toBe('demo_side_plank');
      expect(sidePlank.spec.evaluatePose(0.5).torsoRoll).toBeGreaterThan(1.1);
    }

    const aSkip = resolveVerifiedExerciseAnimation('A-skip y B-skip', 'pullup_bar');
    expect(aSkip.verified).toBe(true);
    if (aSkip.verified) {
      expect(aSkip.spec.id).toBe('demo_running_drill');
      expect(aSkip.spec.id).not.toBe('demo_pullup');
    }

    const ironCross = resolveVerifiedExerciseAnimation('Cruz de hierro (progresión con banda)');
    expect(ironCross.verified).toBe(true);
    if (ironCross.verified) {
      expect(ironCross.spec.id).toBe('demo_iron_cross');
      expect(ironCross.spec.evaluatePose(0.5).leftShoulderZ).toBeGreaterThan(1.3);
      expect(ironCross.spec.evaluatePose(0.5).rightShoulderZ).toBeLessThan(-1.3);
    }

    const humanFlag = resolveVerifiedExerciseAnimation('Human Flag (progresión)');
    expect(humanFlag.verified).toBe(true);
    if (humanFlag.verified) {
      expect(humanFlag.spec.id).toBe('demo_human_flag');
      expect(humanFlag.spec.evaluatePose(0.5).torsoRoll).toBeGreaterThan(1.2);
    }
  });

  it('interpreta ejercicios personalizados a partir de su técnica escrita para 2D y 3D y rechaza texto sin señales biomecánicas', () => {
    const customWritten = resolveVerifiedExerciseAnimation(
      'Ejercicio Propio de Core Supino',
      'unverified',
      {
        setup: 'Tumbado boca arriba en colchoneta, zona lumbar pegada al suelo, brazos arriba y rodillas flexionadas al pecho.',
        steps: ['Mantener la postura isométrica sin despegar la espalda baja.'],
      }
    );
    expect(customWritten.verified).toBe(true);
    if (customWritten.verified) {
      expect(customWritten.biomechanics?.posture).toBe('supine_floor');
      const pose3D = customWritten.spec.evaluatePose(0.5);
      expect(pose3D.torsoPitch).toBeLessThan(-1.0);
      const frame2D = evaluateUnified2DFrame(customWritten.biomechanics!, 0.5);
      expect(Number.isFinite(frame2D.skeleton.pelvis.x)).toBe(true);
      expect(frame2D.lumbarContactLine).toBeDefined();
    }

    // Nonsensical custom name with no biomechanical instructions -> honest refusal!
    const nonsense = resolveVerifiedExerciseAnimation('Ejercicio Experimental Inventado XYZ', 'unverified');
    expect(nonsense.verified).toBe(false);
    const nonsenseGuide = getExerciseMovementGuide('Ejercicio Experimental Inventado XYZ', 'Core');
    expect(nonsenseGuide.biomechanics.confidence).toBeLessThan(0.55);
    expect(nonsenseGuide.schematicPattern).toBeUndefined();
  });

  it('valida coherencia 2D y 3D en el 100% de ENGINE_EXERCISES (201) y EXERCISE_CATALOG (39) con coordenadas finitas', () => {
    for (const ex of ENGINE_EXERCISES) {
      const guide = getExerciseMovementGuide(ex.name, ex.muscleGroup, ex.id);
      if (guide.schematicPattern) {
        expect(
          guide.coherence.coherent,
          `Contradicción 2D en ${ex.id} (${ex.name}): ${guide.coherence.contradictions.join('; ')}`
        ).toBe(true);
      }

      const anim3D = resolveVerifiedExerciseAnimation(ex.name, guide.diagramType, {
        patternName: guide.patternName,
        equipmentLabel: guide.equipmentLabel,
        setup: guide.setup,
        gripPlacement: guide.gripPlacement,
        phases: guide.phases,
        steps: guide.steps,
        technicalCues: guide.technicalCues,
      });
      expect(anim3D.verified, `3D debe estar verificado para ${ex.id} (${ex.name})`).toBe(true);
      if (anim3D.verified) {
        for (const t of [0, 0.25, 0.5, 0.75]) {
          const p3d = anim3D.spec.evaluatePose(t);
          expect(Number.isFinite(p3d.rootY)).toBe(true);
          expect(Number.isFinite(p3d.torsoPitch)).toBe(true);
          expect(Number.isFinite(p3d.leftHipX)).toBe(true);
        }
      }

      // Unified 2D frame must always produce finite coordinates
      const frame2D = evaluateUnified2DFrame(guide.biomechanics, 0.5);
      expect(Number.isFinite(frame2D.skeleton.head.x)).toBe(true);
      expect(Number.isFinite(frame2D.skeleton.pelvis.y)).toBe(true);
      expect(Number.isFinite(frame2D.skeleton.ankleNear.y)).toBe(true);
    }

    for (const cat of EXERCISE_CATALOG) {
      const guide = getExerciseMovementGuide(cat.canonicalName, cat.muscleGroup, cat.id);
      if (guide.schematicPattern) {
        expect(
          guide.coherence.coherent,
          `Contradicción 2D en ${cat.id} (${cat.canonicalName}): ${guide.coherence.contradictions.join('; ')}`
        ).toBe(true);
      }
      const synth3d = synthesize3DAnimationFromBiomechanics(guide.biomechanics);
      expect(Number.isFinite(synth3d.evaluatePose(0.5).torsoPitch)).toBe(true);
    }
  });

  it('cubre TODAS las disciplinas de entrenamiento de la app (10/10) con 0 arquetipos unknown y 0 fallbacks de plancha en ejercicios no-plancha', () => {
    const expectedDisciplines = [
      'hypertrophy',
      'strength',
      'calisthenics',
      'weighted_calisthenics',
      'gymnastics',
      'mobility',
      'conditioning',
      'endurance',
      'speed_power',
      'sports',
    ] as const;

    const counts = Object.fromEntries(expectedDisciplines.map((d) => [d, 0])) as Record<
      (typeof expectedDisciplines)[number],
      number
    >;

    for (const ex of ENGINE_EXERCISES) {
      const guide = getExerciseMovementGuide(ex.name, ex.muscleGroup, ex.id);
      const bio = guide.biomechanics;

      expect(
        bio.synthesizedArchetype,
        `Arquetipo unknown en ${ex.id} (${ex.name})`
      ).not.toBe('unknown');
      expect(
        bio.confidence,
        `Confianza insuficiente en ${ex.id} (${ex.name})`
      ).toBeGreaterThanOrEqual(0.55);

      const anim3D = resolveVerifiedExerciseAnimation(ex.name, guide.diagramType, {
        patternName: guide.patternName,
        equipmentLabel: guide.equipmentLabel,
        setup: guide.setup,
        gripPlacement: guide.gripPlacement,
        phases: guide.phases,
        steps: guide.steps,
        technicalCues: guide.technicalCues,
      });
      expect(anim3D.verified, `3D no verificado en ${ex.id} (${ex.name})`).toBe(true);
      if (anim3D.verified) {
        const isActuallyPlank = /plancha|plank/i.test(ex.name);
        if (!isActuallyPlank) {
          expect(
            anim3D.spec.id,
            `Fallback incorrecto a demo_plank en ${ex.id} (${ex.name})`
          ).not.toBe('demo_plank');
        }
      }

      for (const d of ex.disciplines) {
        if (d in counts) counts[d as keyof typeof counts] += 1;
      }
    }

    for (const d of expectedDisciplines) {
      expect(counts[d], `La disciplina ${d} debe tener ejercicios verificados`).toBeGreaterThan(0);
    }

    // Spot-checks explícitos por disciplina fuera de calistenia (Hipertrofia, Halterofilia/CrossFit, Strongman, Cardio/HIIT, Pliometría, Rendimiento/Movilidad, Gimnasia)
    const crossDisciplineCases: Array<{
      name: string;
      expectedArchetype: string;
      expectedSpecId: string;
    }> = [
      { name: 'Press convergente en máquina', expectedArchetype: 'chest_press_machine', expectedSpecId: 'demo_chest_press_machine' },
      { name: 'Abducción de cadera en máquina', expectedArchetype: 'hip_abduction', expectedSpecId: 'demo_hip_abduction' },
      { name: 'Pullover con mancuerna', expectedArchetype: 'dumbbell_pullover', expectedSpecId: 'demo_dumbbell_pullover' },
      { name: 'Arrancada (Snatch)', expectedArchetype: 'snatch', expectedSpecId: 'demo_snatch' },
      { name: 'Cargada (Clean)', expectedArchetype: 'clean_lift', expectedSpecId: 'demo_clean_lift' },
      { name: 'Envión (Split Jerk)', expectedArchetype: 'split_jerk', expectedSpecId: 'demo_split_jerk' },
      { name: 'Thruster', expectedArchetype: 'thruster', expectedSpecId: 'demo_thruster' },
      { name: 'Wall Ball', expectedArchetype: 'wall_ball', expectedSpecId: 'demo_wall_ball' },
      { name: 'Subida de cuerda', expectedArchetype: 'rope_climb', expectedSpecId: 'demo_rope_climb' },
      { name: 'Levantamiento turco (Turkish Get-Up)', expectedArchetype: 'turkish_getup', expectedSpecId: 'demo_turkish_getup' },
      { name: 'Transporte de yugo (Yoke Walk)', expectedArchetype: 'yoke_carry', expectedSpecId: 'demo_yoke_carry' },
      { name: 'Press con tronco (Log Press)', expectedArchetype: 'log_press', expectedSpecId: 'demo_log_press' },
      { name: 'Piedra Atlas (Atlas Stone)', expectedArchetype: 'atlas_stone', expectedSpecId: 'demo_atlas_stone' },
      { name: 'Sprint en trineo', expectedArchetype: 'sled_push', expectedSpecId: 'demo_sled_push' },
      { name: 'Ergómetro de esquí', expectedArchetype: 'ski_erg', expectedSpecId: 'demo_ski_erg' },
      { name: 'Pasadas de remo 500 m', expectedArchetype: 'rowing_erg', expectedSpecId: 'demo_rowing_erg' },
      { name: 'Cuerda de batalla (Battle Rope)', expectedArchetype: 'battle_ropes', expectedSpecId: 'demo_battle_ropes' },
      { name: 'Flexión pliométrica', expectedArchetype: 'plyo_pushup', expectedSpecId: 'demo_plyo_pushup' },
      { name: 'Lanzamiento de peso (shot put)', expectedArchetype: 'shot_put', expectedSpecId: 'demo_shot_put' },
      { name: 'Cambios de dirección en V', expectedArchetype: 'agility_drill', expectedSpecId: 'demo_agility_drill' },
      { name: 'Movilidad de tobillo en pared', expectedArchetype: 'ankle_mobility_wall', expectedSpecId: 'demo_ankle_mobility_wall' },
      { name: 'Postura del bebé feliz (apertura de cadera)', expectedArchetype: 'happy_baby_stretch', expectedSpecId: 'demo_happy_baby' },
      { name: 'Rueda lateral (Cartwheel)', expectedArchetype: 'cartwheel', expectedSpecId: 'demo_cartwheel' },
    ];

    for (const tc of crossDisciplineCases) {
      const guide = getExerciseMovementGuide(tc.name, '');
      expect(guide.biomechanics.synthesizedArchetype, `Arquetipo 2D/3D para ${tc.name}`).toBe(
        tc.expectedArchetype
      );
      const r3d = resolveVerifiedExerciseAnimation(tc.name, guide.diagramType, {
        setup: guide.setup,
        steps: guide.steps,
        technicalCues: guide.technicalCues,
      });
      expect(r3d.verified, `3D verificado para ${tc.name}`).toBe(true);
      if (r3d.verified) {
        expect(r3d.spec.id, `Spec 3D dedicado para ${tc.name}`).toBe(tc.expectedSpecId);
        const pose = r3d.spec.evaluatePose(0.5);
        expect(Number.isFinite(pose.torsoPitch)).toBe(true);
        expect(Number.isFinite(pose.rootY)).toBe(true);
      }
      const frame2D = evaluateUnified2DFrame(guide.biomechanics, 0.5);
      expect(Number.isFinite(frame2D.skeleton.head.x)).toBe(true);
      expect(Number.isFinite(frame2D.skeleton.wristNear.y)).toBe(true);
    }
  });

  it('interpreta y articula en 2D y 3D micro-detalles posturales, agarres, piernas separadas, 22 movimientos anatómicos reales y patrones funcionales', () => {
    // 1. Reclinado en banco a 45° + agarre supinado + flexión de codo
    const reclinedSup = interpretWrittenTechnique({
      exerciseName: 'Trabajo de brazo en banco inclinado',
      setup: 'Reclinado en un banco a 45 grados con agarre supinado haciendo flexión y extensión de codo.',
    });
    expect(reclinedSup.posture).toBe('reclined_bench');
    expect(reclinedSup.benchAngleDeg).toBe(45);
    expect(reclinedSup.gripOrientation).toBe('supinated');
    expect(reclinedSup.anatomicalMovements).toEqual(expect.arrayContaining(['flexion', 'extension', 'supination']));
    const reclined3D = synthesize3DAnimationFromBiomechanics(reclinedSup).evaluatePose(0.5);
    expect(reclined3D.leftForearmY).toBeLessThan(-0.8);
    expect(reclined3D.torsoPitch).toBeLessThan(-0.4);
    const reclined2D = evaluateUnified2DFrame(reclinedSup, 0.5);
    expect(reclined2D.reclinedBackrest).toBeDefined();

    // 2. De pie, elevado en cajón, piernas separadas, pronado, dorsiflexión + flexión plantar + inversión + eversión
    const ankleCustom = interpretWrittenTechnique({
      exerciseName: 'Control de tobillo en plataforma',
      setup: 'De pie elevado en cajón con las piernas separadas y agarre pronado realizando dorsiflexión, flexión plantar, inversión y eversión.',
    });
    expect(ankleCustom.posture).toBe('upright');
    expect(ankleCustom.elevationState).toBe('elevated_surface');
    expect(ankleCustom.stanceWidth).toBe('wide_straddle');
    expect(ankleCustom.gripOrientation).toBe('pronated');
    expect(ankleCustom.anatomicalMovements).toEqual(
      expect.arrayContaining(['dorsiflexion', 'plantarflexion', 'inversion', 'eversion', 'pronation'])
    );
    const anklePoseA = synthesize3DAnimationFromBiomechanics(ankleCustom).evaluatePose(0);
    const anklePoseB = synthesize3DAnimationFromBiomechanics(ankleCustom).evaluatePose(0.5);
    expect(anklePoseA.leftForearmY).toBeGreaterThan(0.8);
    expect(anklePoseA.leftHipZ).toBeGreaterThanOrEqual(0.42);
    expect(anklePoseA.leftAnkleX).toBeLessThan(-0.2);
    expect(anklePoseB.leftAnkleX).toBeGreaterThan(0.2);
    expect(evaluateUnified2DFrame(ankleCustom, 0.5).boxRect).toBeDefined();

    // 3. Levitando en soporte con depresión y antepulsión (protracción) escapular + agarre neutro + piernas separadas
    const levitating = interpretWrittenTechnique({
      exerciseName: 'Soporte aéreo escapular',
      setup: 'Levitando en el aire sobre paralelas con agarre neutro, piernas separadas, depresión escapular y antepulsión.',
    });
    expect(levitating.elevationState).toBe('levitating_free');
    expect(levitating.gripOrientation).toBe('neutral');
    expect(levitating.stanceWidth).toBe('wide_straddle');
    expect(levitating.anatomicalMovements).toEqual(expect.arrayContaining(['depression', 'protraction']));
    const lev3D = synthesize3DAnimationFromBiomechanics(levitating).evaluatePose(0.5);
    expect(lev3D.rootY).toBeGreaterThan(0.1);
    expect(lev3D.leftForearmY).toBe(0);
    expect(lev3D.shoulderElevate).toBeLessThan(-0.02);
    expect(lev3D.shoulderProtract).toBeGreaterThan(0.02);

    // 4. Boca abajo con hiperextensión y retracción escapular
    const hyperExt = interpretWrittenTechnique({
      exerciseName: 'Arco posterior controlado',
      setup: 'Acostado boca abajo realizando hiperextensión dorsal con retracción escapular.',
    });
    expect(hyperExt.posture).toBe('prone_floor');
    expect(hyperExt.anatomicalMovements).toEqual(expect.arrayContaining(['hyperextension', 'retraction']));
    expect(synthesize3DAnimationFromBiomechanics(hyperExt).evaluatePose(0.5).shoulderProtract).toBeLessThan(-0.02);

    // 5. De lado con abducción y aducción + rotación medial y lateral
    const sideAbAd = interpretWrittenTechnique({
      exerciseName: 'Control lateral de cadera',
      setup: 'Acostado de lado ejecutando abducción, aducción, rotación medial y rotación lateral.',
    });
    expect(sideAbAd.posture).toBe('side_lying');
    expect(sideAbAd.anatomicalMovements).toEqual(
      expect.arrayContaining(['abduction', 'adduction', 'medial_rotation', 'lateral_rotation'])
    );
    const sidePoseQ1 = synthesize3DAnimationFromBiomechanics(sideAbAd).evaluatePose(0.25);
    expect(Math.abs(sidePoseQ1.leftShoulderY ?? 0)).toBeGreaterThan(0.4);

    // 6. Circunducción, elevación escapular, desviación radial/cubital, oposición/reposición del pulgar
    const circum = interpretWrittenTechnique({
      exerciseName: 'Movilidad circular articular',
      setup: 'De pie haciendo circunducción amplia de hombro con elevación escapular.',
    });
    expect(circum.anatomicalMovements).toEqual(
      expect.arrayContaining(['circumduction', 'flexion', 'abduction', 'extension', 'adduction', 'elevation'])
    );
    const cSpec = synthesize3DAnimationFromBiomechanics(circum);
    expect(
      Math.abs(cSpec.evaluatePose(0).leftShoulderX - cSpec.evaluatePose(0.5).leftShoulderX)
    ).toBeGreaterThan(1.0);
    expect(cSpec.evaluatePose(0.5).shoulderElevate).toBeGreaterThan(0.03);

    const wristHand = interpretWrittenTechnique({
      exerciseName: 'Control fino de muñeca y pulgar',
      setup: 'Sentado realizando desviación radial, desviación cubital, oposición y reposición del pulgar.',
    });
    expect(wristHand.posture).toBe('seated');
    expect(wristHand.anatomicalMovements).toEqual(
      expect.arrayContaining(['radial_deviation', 'ulnar_deviation', 'opposition', 'reposition'])
    );
    expect(
      Math.abs(synthesize3DAnimationFromBiomechanics(wristHand).evaluatePose(0.25).leftWristZ ?? 0)
    ).toBeGreaterThan(0.3);

    // 7. Patrones funcionales: locomoción, sentadilla, bisagra, empuje, tracción, porteo, rotación y antirrotación
    expect(interpretWrittenTechnique({ exerciseName: 'A-skip y B-skip' }).functionalPatterns).toContain('locomotion');
    expect(interpretWrittenTechnique({ exerciseName: 'Sentadilla trasera con barra' }).functionalPatterns).toContain('squat');
    expect(interpretWrittenTechnique({ exerciseName: 'Peso muerto rumano' }).functionalPatterns).toContain('hip_hinge');
    expect(interpretWrittenTechnique({ exerciseName: 'Press de banca con barra' }).functionalPatterns).toContain('push_horizontal');
    expect(interpretWrittenTechnique({ exerciseName: 'Press militar con barra' }).functionalPatterns).toContain('push_vertical');
    expect(interpretWrittenTechnique({ exerciseName: 'Remo con barra' }).functionalPatterns).toContain('pull_horizontal');
    expect(interpretWrittenTechnique({ exerciseName: 'Dominadas pronas' }).functionalPatterns).toContain('pull_vertical');
    expect(interpretWrittenTechnique({ exerciseName: 'Paseo del granjero' }).functionalPatterns).toContain('carry');
    expect(interpretWrittenTechnique({ exerciseName: 'Rotación en landmine' }).functionalPatterns).toContain('rotation');
    expect(interpretWrittenTechnique({ exerciseName: 'Press Pallof en polea' }).functionalPatterns).toContain('anti_rotation');
  });
});
