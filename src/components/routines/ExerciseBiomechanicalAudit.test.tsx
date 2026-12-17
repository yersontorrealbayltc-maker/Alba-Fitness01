// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { EXERCISE_CATALOG, findExerciseCatalogEntry } from '../../data/exerciseCatalog';
import { ENGINE_EXERCISES } from '../../trainingEngine/exercisesCatalog';
import { resolveVerifiedExerciseAnimation } from '../../utils/albaExerciseAnimations';
import { getExerciseMovementGuide } from '../../utils/exerciseGuides';
import {
  CANONICAL_VISUAL_2D_BY_ID,
  PATTERN_VISUAL_SPECS,
  resolveExerciseVisual2D,
} from '../../utils/exerciseVisual2DRegistry';
import { normalizeExerciseKey } from '../../utils/fitnessUtils';
import type { ExerciseItem } from '../../types';
import { ExerciseGuideModal } from '../ExerciseGuideModal';
import { ExerciseHeroVisual } from './ExerciseHeroVisual';
import { ExerciseSchematicSvg } from './ExerciseSchematicSvg';

afterEach(() => {
  cleanup();
});

function makeExerciseItem(id: string, name: string, muscleGroup = 'Core'): ExerciseItem {
  return {
    id,
    name,
    muscleGroup,
    sets: 3,
    reps: '20 s',
    weightKg: 0,
    restSeconds: 60,
    loadType: 'isometric',
    holdSeconds: 20,
  };
}

describe('Auditoría Biomecánica 2D — Regresión, Separación de Familias y Fallback Honesto', () => {
  it('1. L-Sit y sus variantes nunca usan plank_core y tienen ilustraciones diferenciadas', () => {
    const lSitParallettes = getExerciseMovementGuide('L-Sit en paralelas / suelo', 'Core', 'ex-lsit-parallettes');
    const lSitFloor = getExerciseMovementGuide('L-Sit en suelo', 'Core');
    const tuckLSit = getExerciseMovementGuide('Tuck L-Sit', 'Core');
    const oneLegLSit = getExerciseMovementGuide('L-Sit a una pierna', 'Core');
    const vSit = getExerciseMovementGuide('V-Sit en paralelas o suelo', 'Core');
    const seatedComp = getExerciseMovementGuide(
      'Compresión activa de pica (Seated Pike Compression)',
      'Core',
      'ex-gym-pike-compression'
    );

    expect(lSitParallettes.schematicPattern).toBe('l_sit');
    expect(lSitFloor.schematicPattern).toBe('l_sit_floor');
    expect(tuckLSit.schematicPattern).toBe('tuck_l_sit');
    expect(oneLegLSit.schematicPattern).toBe('one_leg_l_sit');
    expect(vSit.schematicPattern).toBe('v_sit');
    expect(seatedComp.schematicPattern).toBe('seated_compression');

    for (const guide of [lSitParallettes, lSitFloor, tuckLSit, oneLegLSit, vSit, seatedComp]) {
      expect(guide.schematicPattern).not.toBe('plank_core');
      expect(guide.visual2D.status).toBe('provisional');
    }
  });

  it('2. Hollow Body Hold y sus variantes nunca usan plank_core y tienen ilustraciones diferenciadas', () => {
    const hollowFull = getExerciseMovementGuide('Hollow Body Hold', 'Core', 'cat-hollow-hold');
    const hollowArmsSide = getExerciseMovementGuide('Hollow Body Hold brazos al costado', 'Core');
    const tuckHollow = getExerciseMovementGuide('Tuck Hollow Hold', 'Core');
    const oneLegHollow = getExerciseMovementGuide('Hollow Hold a una pierna', 'Core');
    const hollowRocks = getExerciseMovementGuide('Hollow Body Rocks', 'Core', 'cat-hollow-rocks');

    expect(hollowFull.schematicPattern).toBe('hollow_hold');
    expect(hollowArmsSide.schematicPattern).toBe('hollow_hold_arms_side');
    expect(tuckHollow.schematicPattern).toBe('tuck_hollow_hold');
    expect(oneLegHollow.schematicPattern).toBe('one_leg_hollow_hold');
    expect(hollowRocks.schematicPattern).toBe('hollow_rocks');

    for (const guide of [hollowFull, hollowArmsSide, tuckHollow, oneLegHollow, hollowRocks]) {
      expect(guide.schematicPattern).not.toBe('plank_core');
      expect(guide.visual2D.status).toBe('provisional');
    }
  });

  it('3. L-Sit y Hollow Body Hold producen patrones distintos y SVG renderizado distinto', () => {
    const lSitGuide = getExerciseMovementGuide('L-Sit en paralelas / suelo', 'Core', 'ex-lsit-parallettes');
    const hollowGuide = getExerciseMovementGuide('Hollow Body Hold', 'Core', 'cat-hollow-hold');

    expect(lSitGuide.schematicPattern).not.toBe(hollowGuide.schematicPattern);

    const { container: c1, unmount: u1 } = render(
      <ExerciseSchematicSvg
        pattern={lSitGuide.schematicPattern}
        visual2D={lSitGuide.visual2D}
        exerciseName="L-Sit en paralelas / suelo"
      />
    );
    const lSitSvgMarkup = c1.querySelector('svg')?.innerHTML || '';
    const lSitPatternAttr = screen.getByTestId('exercise-schematic-svg').getAttribute('data-schematic-pattern');
    u1();

    const { container: c2, unmount: u2 } = render(
      <ExerciseSchematicSvg
        pattern={hollowGuide.schematicPattern}
        visual2D={hollowGuide.visual2D}
        exerciseName="Hollow Body Hold"
      />
    );
    const hollowSvgMarkup = c2.querySelector('svg')?.innerHTML || '';
    const hollowPatternAttr = screen.getByTestId('exercise-schematic-svg').getAttribute('data-schematic-pattern');
    u2();

    expect(lSitPatternAttr).toBe('l_sit');
    expect(hollowPatternAttr).toBe('hollow_hold');
    expect(lSitSvgMarkup.length).toBeGreaterThan(100);
    expect(hollowSvgMarkup.length).toBeGreaterThan(100);
    expect(lSitSvgMarkup).not.toBe(hollowSvgMarkup);
  });

  it('4. Dragon Flag no se resuelve como Hollow Body Hold y tiene entrada y SVG propios', () => {
    const cat = findExerciseCatalogEntry('Dragon Flag progresivo / Negativas');
    expect(cat?.id).toBe('cat-dragon-flag');
    expect(cat?.id).not.toBe('cat-hollow-hold');

    const guide = getExerciseMovementGuide('Dragon Flag progresivo / Negativas', 'Core', 'ex-dragon-flag-prep');
    expect(guide.schematicPattern).toBe('dragon_flag');
    expect(guide.schematicPattern).not.toBe('hollow_hold');
    expect(guide.schematicPattern).not.toBe('plank_core');
  });

  it('5. Planche (Lean, Tuck, Full) no usa pushup', () => {
    const lean = getExerciseMovementGuide('Planche Lean (brazos rectos)', 'Hombros', 'ex-planche-lean');
    const tuck = getExerciseMovementGuide('Tuck Planche Hold', 'Hombros', 'ex-tuck-planche');
    const full = getExerciseMovementGuide('Planche (Lean / Tuck / Straddle / Full)', 'Hombros', 'cat-planche');

    expect(lean.schematicPattern).toBe('planche_lean');
    expect(tuck.schematicPattern).toBe('tuck_planche');
    expect(full.schematicPattern).toBe('planche');
    for (const g of [lean, tuck, full]) {
      expect(g.schematicPattern).not.toBe('pushup');
    }
  });

  it('6. Front Lever y Back Lever no usan pullup_bar y son distintos entre sí', () => {
    const tuckFL = getExerciseMovementGuide(
      'Front Lever Progression (Tuck / Adv Tuck)',
      'Espalda',
      'ex-tuck-front-lever'
    );
    const fullFL = getExerciseMovementGuide(
      'Negativas lentas de Front Lever',
      'Espalda',
      'ex-front-lever-negatives'
    );
    const backLever = getExerciseMovementGuide(
      'Skin the Cat / German Hang y Back Lever',
      'Espalda',
      'ex-skin-cat-back-lever'
    );

    expect(tuckFL.schematicPattern).toBe('tuck_front_lever');
    expect(fullFL.schematicPattern).toBe('front_lever');
    expect(backLever.schematicPattern).toBe('back_lever');
    expect(fullFL.schematicPattern).not.toBe(backLever.schematicPattern);
    for (const g of [tuckFL, fullFL, backLever]) {
      expect(g.schematicPattern).not.toBe('pullup_bar');
    }
  });

  it('7. Muscle-Up usa ilustración específica de 2 fases y no pullup_bar', () => {
    const guide = getExerciseMovementGuide('Muscle-up en barra', 'Espalda', 'lib-muscle-up-en-barra');
    expect(guide.schematicPattern).toBe('muscle_up');
    expect(guide.schematicPattern).not.toBe('pullup_bar');
    expect(guide.visual2D.phasesCount).toBe(2);
    expect(PATTERN_VISUAL_SPECS.muscle_up.modality).toBe('transition');
  });

  it('8. Ring Support usa ilustración frontal específica de anillas y no dip_bars', () => {
    const guide = getExerciseMovementGuide(
      'Soporte en anillas (RTO / estable)',
      'Hombros',
      'ex-gym-ring-support'
    );
    expect(guide.schematicPattern).toBe('ring_support');
    expect(guide.schematicPattern).not.toBe('dip_bars');
    expect(guide.visual2D.cameraView).toBe('front');
  });

  it('9. Pike Push-Up usa ilustración en V invertida y no overhead_press', () => {
    const guide = getExerciseMovementGuide('Pike Push-Ups elevados', 'Hombros', 'ex-pike-pushup');
    expect(guide.schematicPattern).toBe('pike_pushup');
    expect(guide.schematicPattern).not.toBe('overhead_press');
  });

  it('10. Ninguna ilustración recién creada se marca falsamente como verified; toda entrada con pattern existe en PATTERN_VISUAL_SPECS', () => {
    for (const [id, meta] of Object.entries(CANONICAL_VISUAL_2D_BY_ID)) {
      if (meta.status === 'verified' || meta.status === 'reviewed' || meta.status === 'provisional') {
        expect(meta.pattern, `ID ${id} debe tener pattern explícito`).toBeDefined();
        expect(PATTERN_VISUAL_SPECS[meta.pattern!], `Pattern ${meta.pattern} debe existir`).toBeDefined();
      } else {
        expect(meta.status).toBe('unavailable');
        expect(meta.pattern).toBeUndefined();
      }
      // Honest policy: newly drawn schematics remain provisional until expert visual sign-off
      expect(meta.status).not.toBe('verified');
    }
  });

  it('11. Ejercicios sin demostración 2D específica (Manna, Zanetti, Hip Thrust, Cruz de hierro, personalizados) muestran fallback honesto y jamás plank_core', () => {
    const pendingCases: Array<[string, string, string]> = [
      ['lib-manna-progresion', 'Manna (progresión)', 'Core'],
      ['ex-planche-zanetti-press', 'Elevaciones Zanetti / Planche Press con mancuernas', 'Hombros'],
      ['lib-hip-thrust', 'Hip thrust', 'Piernas'],
      ['lib-cruz-de-hierro-progresion-con-banda', 'Cruz de hierro (progresión con banda)', 'Hombros'],
      ['custom-1', 'Ejercicio Experimental Inventado XYZ', 'Core'],
    ];

    for (const [id, name, group] of pendingCases) {
      const guide = getExerciseMovementGuide(name, group, id);
      expect(guide.visual2D.status, `${name} debe ser unavailable`).toBe('unavailable');
      expect(guide.schematicPattern, `${name} no debe caer en ningún pattern genérico`).toBeUndefined();

      const { unmount } = render(
        <ExerciseSchematicSvg
          pattern={guide.schematicPattern}
          visual2D={guide.visual2D}
          exerciseName={name}
        />
      );
      expect(screen.getByTestId('exercise-schematic-unavailable')).toBeTruthy();
      expect(screen.queryByTestId('exercise-schematic-svg')).toBeNull();
      expect(screen.getAllByText(/Demostración 2D específica pendiente/i).length).toBeGreaterThan(0);
      unmount();
    }
  });

  it('12. Vista compacta (ExerciseHeroVisual) y completa (ExerciseGuideModal) renderizan exactamente la misma ilustración canónica o estado pendiente', () => {
    const cases: Array<{ id: string; name: string; group: string; expectedPattern?: string }> = [
      { id: 'ex-lsit-parallettes', name: 'L-Sit en paralelas / suelo', group: 'Core', expectedPattern: 'l_sit' },
      { id: 'cat-hollow-hold', name: 'Hollow Body Hold', group: 'Core', expectedPattern: 'hollow_hold' },
      { id: 'ex-dragon-flag-prep', name: 'Dragon Flag progresivo / Negativas', group: 'Core', expectedPattern: 'dragon_flag' },
      { id: 'ex-gym-ring-support', name: 'Soporte en anillas (RTO / estable)', group: 'Hombros', expectedPattern: 'ring_support' },
      { id: 'lib-manna-progresion', name: 'Manna (progresión)', group: 'Core', expectedPattern: 'manna' },
      { id: 'custom-xyz', name: 'Ejercicio Experimental Inventado XYZ', group: 'Core', expectedPattern: undefined },
    ];

    for (const tc of cases) {
      const heroRender = render(
        <ExerciseHeroVisual exerciseId={tc.id} exerciseName={tc.name} muscleGroup={tc.group} />
      );
      const heroPattern = tc.expectedPattern
        ? screen.getByTestId('exercise-schematic-svg').getAttribute('data-schematic-pattern')
        : screen.getByTestId('exercise-schematic-unavailable').getAttribute('data-visual-status');
      heroRender.unmount();

      const modalRender = render(
        <ExerciseGuideModal exercise={makeExerciseItem(tc.id, tc.name, tc.group)} onClose={vi.fn()} />
      );
      const modalPattern = tc.expectedPattern
        ? screen.getByTestId('exercise-schematic-svg').getAttribute('data-schematic-pattern')
        : screen.getByTestId('exercise-schematic-unavailable').getAttribute('data-visual-status');
      modalRender.unmount();

      expect(heroPattern).toBe(modalPattern);
      if (tc.expectedPattern) {
        expect(heroPattern).toBe(tc.expectedPattern);
      } else {
        expect(heroPattern).toBe('unavailable');
      }
    }
  });

  it('13. Las animaciones 3D existentes siguen intactas y verificadas tras la separación 2D', () => {
    const checks: Array<[string, string, string]> = [
      ['L-Sit en paralelas / suelo', 'l_sit', 'demo_lsit'],
      ['Hollow Body Hold', 'hollow_hold', 'demo_hollow_hold'],
      ['Tuck Planche Hold', 'planche', 'demo_planche'],
      ['Front Lever Progression (Tuck / Adv Tuck)', 'front_lever', 'demo_front_lever'],
      ['Back Lever en anillas', 'back_lever', 'demo_back_lever'],
      ['Muscle-Up estricto', 'muscle_up', 'demo_muscle_up'],
      ['Soporte en anillas (RTO / estable)', 'ring_support', 'demo_ring_support'],
      ['Pike Push-Ups elevados', 'pike_pushup', 'demo_pike_pushup'],
      ['Sentadilla libre con barra', 'squat', 'demo_squat'],
    ];

    for (const [name, diagramType, expectedSpecId] of checks) {
      const anim = resolveVerifiedExerciseAnimation(name, diagramType as never);
      expect(anim.verified, `3D de ${name} debe seguir verificado`).toBe(true);
      if (anim.verified) {
        expect(anim.spec.id).toBe(expectedSpecId);
      }
    }
  });

  it('14. Cero alias duplicados en EXERCISE_CATALOG y cero colisiones cruzadas en casos críticos', () => {
    const seen = new Map<string, string>();
    for (const entry of EXERCISE_CATALOG) {
      for (const term of [entry.canonicalName, ...entry.aliases]) {
        const norm = normalizeExerciseKey(term);
        const prev = seen.get(norm);
        expect(prev && prev !== entry.id ? `${term}: ${prev} vs ${entry.id}` : null).toBeNull();
        seen.set(norm, entry.id);
      }
    }

    // Disambiguation regressions
    expect(findExerciseCatalogEntry('Dragon Flag')?.id).toBe('cat-dragon-flag');
    expect(findExerciseCatalogEntry('Manna (progresión)')).toBeNull();
    expect(findExerciseCatalogEntry('Sentadilla búlgara')?.id).toBe('cat-lunge');
    expect(findExerciseCatalogEntry('Flexiones en pino (HSPU)')?.id).toBe('cat-handstand');
    expect(findExerciseCatalogEntry('A-skip y B-skip')).toBeNull();
    expect(findExerciseCatalogEntry('Remo ergómetro (concept2)')?.id).not.toBe('cat-row');
    expect(resolveExerciseVisual2D('Remo ergómetro (concept2)', 'lib-remo-ergometro').status).toBe(
      'unavailable'
    );
    expect(findExerciseCatalogEntry('Elevación de talones de pie')).toBeNull();
    expect(findExerciseCatalogEntry('Empuje de trineo (sled push)')).toBeNull();
    expect(findExerciseCatalogEntry('Compresión activa de pica (Seated Pike Compression)')?.id).toBe(
      'cat-seated-compression'
    );
    expect(resolveExerciseVisual2D('Pullover de dorsal para Front Lever', 'ex-straight-arm-lat-pull').status).toBe(
      'unavailable'
    );
    expect(resolveExerciseVisual2D('Elevaciones Zanetti / Planche Press con mancuernas', 'ex-planche-zanetti-press').status).toBe(
      'unavailable'
    );
  });

  it('15. Todos los ejercicios de ENGINE_EXERCISES y EXERCISE_CATALOG tienen política 2D explícita en CANONICAL_VISUAL_2D_BY_ID', () => {
    expect(ENGINE_EXERCISES.length).toBeGreaterThanOrEqual(200);
    expect(EXERCISE_CATALOG.length).toBeGreaterThanOrEqual(39);

    for (const ex of ENGINE_EXERCISES) {
      expect(
        CANONICAL_VISUAL_2D_BY_ID[ex.id],
        `Falta política 2D explícita para ENGINE_EXERCISES ${ex.id} (${ex.name})`
      ).toBeDefined();
    }
    for (const cat of EXERCISE_CATALOG) {
      expect(
        CANONICAL_VISUAL_2D_BY_ID[cat.id],
        `Falta política 2D explícita para EXERCISE_CATALOG ${cat.id} (${cat.canonicalName})`
      ).toBeDefined();
    }
  });
});
