// @vitest-environment jsdom
import React, { useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AthletePerformanceMarksPanel } from '../../components/routines/AthletePerformanceMarksPanel';
import {
  compareTrainingMarksSameFormat,
  computeAthleteProfileEngineAdjustments,
  deleteAthletePerformanceMark,
  getAthleteMarksStorageKey,
  readAthletePerformanceMarks,
  saveAthletePerformanceMarks,
  updateAthletePerformanceMark,
  type AthletePerformanceMark,
} from '../athletePerformanceProfile';
import {
  interpretUniversalWorkout,
  isUniversalWorkoutMessage,
} from '../universalWorkoutInterpreter';

describe('Intérprete universal de entrenamientos + Perfil del atleta en 3 niveles', () => {
  beforeEach(() => {
    window.localStorage.removeItem(getAthleteMarksStorageKey('u-universal'));
  });

  afterEach(() => {
    cleanup();
  });

  it('1. AMRAP: registra marcas de entrenamiento comparables solo con el mismo formato y estimación nunca presentada como récord', () => {
    const amrapMsg =
      'Hice un AMRAP de 20 minutos, 8 rondas de 10 fondos, 5 dominadas y 15 sentadillas';
    expect(isUniversalWorkoutMessage(amrapMsg)).toBe(true);

    const res1 = interpretUniversalWorkout({
      message: amrapMsg,
      userId: 'u-universal',
      dateKey: '2026-12-20',
    });

    expect(res1.modality).toBe('circuito');
    const roundsMark1 = res1.proposedMarks.find((m) => m.metricKind === 'circuit_rounds')!;
    const volMark1 = res1.proposedMarks.find((m) => m.metricKind === 'session_volume_reps')!;
    const estMark1 = res1.proposedMarks.find((m) => m.tier === 'estimate')!;

    expect(roundsMark1.tier).toBe('training');
    expect(roundsMark1.value).toBe(8);
    expect(volMark1.tier).toBe('training');
    expect(volMark1.value).toBe(240);
    // Estimación siempre rotulada y nunca como récord
    expect(estMark1.isEstimate).toBe(true);
    expect(estMark1.isRecord).toBe(false);
    expect(estMark1.estimateLabel).toContain('no es récord');

    saveAthletePerformanceMarks('u-universal', res1.proposedMarks);

    // Mismo formato 10 días después (9 rondas) -> SÍ se compara (+1 ronda)
    const resSameFormat = interpretUniversalWorkout({
      message: 'Hice un AMRAP de 20 minutos, 9 rondas de 10 fondos, 5 dominadas y 15 sentadillas',
      userId: 'u-universal',
      dateKey: '2026-12-30',
      existingMarks: readAthletePerformanceMarks('u-universal'),
    });
    const roundsMarkSame = resSameFormat.proposedMarks.find(
      (m) => m.metricKind === 'circuit_rounds'
    )!;
    const cmpSame = compareTrainingMarksSameFormat(
      roundsMarkSame,
      readAthletePerformanceMarks('u-universal')
    );
    expect(cmpSame.comparableCount).toBe(1);
    expect(cmpSame.delta).toBe(1);

    // Formato distinto (AMRAP de 15 min) -> NO se compara con el de 20 min
    const resDiffFormat = interpretUniversalWorkout({
      message: 'Hice un AMRAP de 15 minutos, 7 rondas de 10 fondos, 5 dominadas y 15 sentadillas',
      userId: 'u-universal',
      dateKey: '2026-12-30',
      existingMarks: readAthletePerformanceMarks('u-universal'),
    });
    const roundsMarkDiff = resDiffFormat.proposedMarks.find(
      (m) => m.metricKind === 'circuit_rounds'
    )!;
    const cmpDiff = compareTrainingMarksSameFormat(
      roundsMarkDiff,
      readAthletePerformanceMarks('u-universal')
    );
    expect(cmpDiff.comparableCount).toBe(0);
    expect(cmpDiff.previousSameFormat).toBeNull();
  });

  it('2. Carrera: registra marca demostrada (10 km en 48 min), ritmo de entrenamiento y ajusta piernas explicando qué dato usó', () => {
    const runMsg = 'Corrí 10 km en 48 minutos';
    expect(isUniversalWorkoutMessage(runMsg)).toBe(true);

    const res = interpretUniversalWorkout({
      message: runMsg,
      userId: 'u-universal',
      dateKey: '2026-12-30',
    });

    expect(res.modality).toBe('carrera');
    expect(res.distanceKm).toBe(10);
    expect(res.paceMinPerKm).toBe(4.8);

    const distMark = res.proposedMarks.find((m) => m.tier === 'demonstrated')!;
    const paceMark = res.proposedMarks.find((m) => m.tier === 'training')!;

    expect(distMark.metricKind).toBe('distance_time');
    expect(distMark.value).toBe(10);
    expect(distMark.secondaryValue).toBe(48);
    expect(distMark.dateKey).toBe('2026-12-30');
    expect(distMark.captureSource).toBe('declarada_por_atleta');
    expect(paceMark.value).toBe(4.8);
    expect(paceMark.unit).toBe('min/km');

    // El motor ajusta recuperación de pierna y explica qué dato usó
    expect(res.engineGuidance.avoidHighImpactLowerNext24h).toBe(true);
    expect(res.engineGuidance.volumeMultiplierSuggestion).toBeLessThan(1);
    expect(res.engineGuidance.adjustments[0].dataUsedExplanation).toContain('10 km');
    expect(res.engineGuidance.adjustments[0].dataUsedExplanation).toContain('2026-12-30');
  });

  it('3. Partido: registra partido de fútbol de 90 minutos y ajusta volumen/impacto de pierna explicando el dato usado', () => {
    const matchMsg = 'Jugué un partido de fútbol de 90 minutos';
    expect(isUniversalWorkoutMessage(matchMsg)).toBe(true);

    const res = interpretUniversalWorkout({
      message: matchMsg,
      userId: 'u-universal',
      dateKey: '2026-12-30',
    });

    expect(res.modality).toBe('partido');
    expect(res.proposedMarks).toHaveLength(1);
    expect(res.proposedMarks[0].tier).toBe('training');
    expect(res.proposedMarks[0].value).toBe(90);
    expect(res.proposedMarks[0].unit).toBe('min');

    expect(res.engineGuidance.avoidHighImpactLowerNext24h).toBe(true);
    expect(res.engineGuidance.volumeMultiplierSuggestion).toBeLessThanOrEqual(0.75);
    expect(res.engineGuidance.adjustments[0].dataUsedExplanation).toContain('90 min');
    expect(res.engineGuidance.adjustments[0].dataUsedExplanation).toContain('2026-12-30');
  });

  it('4. Máximo real ("hice 18 dominadas seguidas"): actualiza marca demostrada, desbloquea progresión y exige confirmación si luego reporta una cifra anómala', () => {
    const maxMsg = 'Hice 18 dominadas seguidas';
    expect(isUniversalWorkoutMessage(maxMsg)).toBe(true);

    const res = interpretUniversalWorkout({
      message: maxMsg,
      userId: 'u-universal',
      dateKey: '2026-12-28',
    });

    expect(res.modality).toBe('calistenia');
    const maxMark = res.proposedMarks.find((m) => m.tier === 'demonstrated')!;
    expect(maxMark.metricKind).toBe('max_reps');
    expect(maxMark.value).toBe(18);
    expect(maxMark.isRecord).toBe(true);
    expect(maxMark.origin).toBe('chat_alba_intelligence');
    expect(maxMark.captureSource).toBe('declarada_por_atleta');

    // Motor desbloquea dominadas lastradas explicando qué dato usó
    expect(res.engineGuidance.unlockedProgressions.length).toBeGreaterThan(0);
    expect(res.engineGuidance.adjustments[0].dataUsedExplanation).toContain('18 reps');

    // Guardar sin duplicados
    const save1 = saveAthletePerformanceMarks('u-universal', [maxMark]);
    expect(save1.saved).toHaveLength(1);
    const saveDup = saveAthletePerformanceMarks('u-universal', [maxMark]);
    expect(saveDup.saved).toHaveLength(0);
    expect(saveDup.skippedDuplicates).toHaveLength(1);

    // Cifra muy superior al historial (18 -> 32 dominadas, +78%) exige confirmación antes de guardar
    const outlierRes = interpretUniversalWorkout({
      message: 'Hice 32 dominadas seguidas',
      userId: 'u-universal',
      dateKey: '2026-12-30',
      existingMarks: readAthletePerformanceMarks('u-universal'),
    });
    expect(outlierRes.hasPendingOutlierConfirmation).toBe(true);
    expect(outlierRes.proposedMarks[0].requiresOutlierConfirmation).toBe(true);
    expect(outlierRes.proposedMarks[0].outlierWarning).toContain('35%');

    // Sin confirmación explícita NO se guarda
    const blockedSave = saveAthletePerformanceMarks('u-universal', outlierRes.proposedMarks);
    expect(blockedSave.saved).toHaveLength(0);
    expect(blockedSave.pendingOutlierConfirmation).toHaveLength(1);

    // Con confirmación explícita SÍ se guarda
    const confirmedSave = saveAthletePerformanceMarks('u-universal', [
      { ...outlierRes.proposedMarks[0], confirmedByUser: true },
    ]);
    expect(confirmedSave.saved).toHaveLength(1);
  });

  it('5. Ciclismo, natación, pesas (estimación nunca récord), movilidad y edición/borrado en UI de AthletePerformanceMarksPanel', () => {
    const bike = interpretUniversalWorkout({
      message: 'Rodé 40 km en bicicleta en 1 hora 20 min',
      userId: 'u-universal',
      dateKey: '2026-12-27',
    });
    expect(bike.modality).toBe('ciclismo');
    expect(bike.distanceKm).toBe(40);

    const swim = interpretUniversalWorkout({
      message: 'Nadé 1500 metros en 30 minutos',
      userId: 'u-universal',
      dateKey: '2026-12-28',
    });
    expect(swim.modality).toBe('natacion');
    expect(swim.distanceKm).toBe(1.5);

    const weights = interpretUniversalWorkout({
      message: 'Hice press banca 4x6 con 100 kg',
      userId: 'u-universal',
      dateKey: '2026-12-29',
    });
    expect(weights.modality).toBe('pesas');
    const est1Rm = weights.proposedMarks.find((m) => m.tier === 'estimate')!;
    expect(est1Rm.isEstimate).toBe(true);
    expect(est1Rm.isRecord).toBe(false);
    expect(est1Rm.label.toLowerCase()).toContain('no es récord');

    const mobility = interpretUniversalWorkout({
      message: 'Hice 25 minutos de movilidad de cadera y hombro',
      userId: 'u-universal',
      dateKey: '2026-12-30',
    });
    expect(mobility.modality).toBe('movilidad');

    saveAthletePerformanceMarks('u-universal', [
      ...weights.proposedMarks,
      ...mobility.proposedMarks,
    ]);

    const Wrapper: React.FC = () => {
      const [marks, setMarks] = useState<AthletePerformanceMark[]>(() =>
        readAthletePerformanceMarks('u-universal')
      );
      return (
        <AthletePerformanceMarksPanel
          marks={marks}
          onUpdateMark={(id, patch) => setMarks(updateAthletePerformanceMark('u-universal', id, patch))}
          onDeleteMark={(id) => setMarks(deleteAthletePerformanceMark('u-universal', id))}
        />
      );
    };

    render(<Wrapper />);
    expect(screen.getByText(/Perfil de marcas del atleta \(3\)/i)).toBeTruthy();

    // Editar la primera marca
    const editBtns = screen.getAllByRole('button', { name: /Editar marca/i });
    fireEvent.click(editBtns[0]);
    const valInput = screen.getByLabelText(/Editar valor/i);
    fireEvent.change(valInput, { target: { value: '105' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambio' }));
    expect(readAthletePerformanceMarks('u-universal').some((m) => m.value === 105)).toBe(true);

    // Borrar una marca
    const delBtns = screen.getAllByRole('button', { name: /Borrar marca/i });
    fireEvent.click(delBtns[0]);
    expect(readAthletePerformanceMarks('u-universal')).toHaveLength(2);

    // Verificar que computeAthleteProfileEngineAdjustments no falla con las marcas restantes
    const guidance = computeAthleteProfileEngineAdjustments(
      readAthletePerformanceMarks('u-universal'),
      '2026-12-30'
    );
    expect(guidance.volumeMultiplierSuggestion).toBeGreaterThan(0);
  });
});
