export type RpExperienceLevel = 'beginner' | 'intermediate' | 'advanced';

export type RpVolumeZone =
  | 'below_mv'
  | 'maintenance'
  | 'mev_to_mav'
  | 'mav_to_mrv'
  | 'above_mrv';

export type RpCalibrationMode = 'baseline_level_estimate' | 'individual_response_calibrated';

export type RpSampleConfidence =
  | 'insufficient_data'
  | 'single_session_caution'
  | 'multi_session_trend';

/**
 * Individual autoregulation signals that adapt baseline RP volume landmarks
 * (MV / MEV / MAV / MRV) and deload magnitude to the user's real recovery & response.
 */
export interface RpIndividualResponseSignal {
  /** 1 = muy fatigado o con agujetas fuertes al repetir músculo, 5 = recuperado antes de la sesión */
  recoveryScore1To5?: number;
  /** 1 = estímulo/bombeo pobre, 5 = excelente conexión mente-músculo y SFR */
  stimulusQuality1To5?: number;
  /** Tendencia de rendimiento en cargas/repeticiones en las últimas 2-3 sesiones */
  performanceTrend?: 'improving' | 'stable' | 'declining';
  /** RIR promedio efectivo en series de trabajo (0 = fallo, 4 = muy lejos del fallo) */
  averageRir?: number;
  /** Frecuencia semanal para el grupo muscular (1-5 sesiones/semana) */
  weeklyFrequency?: number;
  /** Estrés articular/tendinoso percibido (0 = nulo, 10 = molesto/alto) */
  jointStress1To10?: number;
  /** MEV personal observado históricamente para este músculo (si existe historial) */
  observedPersonalMev?: number;
  /** MRV personal observado históricamente para este músculo (si existe historial) */
  observedPersonalMrv?: number;
  /** Número de sesiones recientes que respaldan esta señal (0 = sin datos, 1 = sesión aislada, >=2 = tendencia real) */
  observedSessionsCount?: number;
  /** Número de sesiones consecutivas con baja recuperación o caída de rendimiento */
  consecutiveLowRecoverySessions?: number;
}

export interface RpDeloadPlan {
  multiplier: number;
  deloadReferenceBasis: 'scheduled_deload_week_working_sets';
  autoDeloadOnMissingData: false;
  rationaleEs: string;
  fallbackUsed: boolean;
  sampleConfidence: RpSampleConfidence;
}

export interface RpMuscleLandmarks {
  muscleKey: string;
  labelEs: string;
  aliases: readonly string[];
  mv: number;
  mev: number;
  mavMin: number;
  mavMax: number;
  mrv: number;
  frequencyRange: [number, number];
  sfrNote: string;
}

export const RP_VOLUME_LANDMARKS: readonly RpMuscleLandmarks[] = [
  {
    muscleKey: 'chest',
    labelEs: 'Pecho',
    aliases: ['pecho', 'pectoral', 'pectorales', 'chest', 'banca'],
    mv: 4,
    mev: 8,
    mavMin: 12,
    mavMax: 20,
    mrv: 22,
    frequencyRange: [2, 3],
    sfrNote: 'Prioriza presses convergentes/mancuernas y aperturas en polea de alto SFR.',
  },
  {
    muscleKey: 'back',
    labelEs: 'Espalda',
    aliases: ['espalda', 'dorsal', 'dorsales', 'back', 'remo', 'jalon', 'dominadas'],
    mv: 6,
    mev: 10,
    mavMin: 14,
    mavMax: 22,
    mrv: 25,
    frequencyRange: [2, 4],
    sfrNote: 'Combina tracción vertical y remos con soporte de pecho para limitar fatiga lumbar.',
  },
  {
    muscleKey: 'quads',
    labelEs: 'Cuádriceps',
    aliases: ['cuadriceps', 'piernas', 'pierna', 'quads', 'sentadilla', 'prensa'],
    mv: 6,
    mev: 8,
    mavMin: 12,
    mavMax: 18,
    mrv: 20,
    frequencyRange: [2, 3],
    sfrNote: 'Equilibra sentadillas/hack con prensa y extensión para controlar la fatiga sistémica.',
  },
  {
    muscleKey: 'hamstrings',
    labelEs: 'Isquiotibiales',
    aliases: ['isquiotibiales', 'isquios', 'femoral', 'femorales', 'hamstrings', 'peso muerto rumano'],
    mv: 4,
    mev: 6,
    mavMin: 10,
    mavMax: 16,
    mrv: 20,
    frequencyRange: [2, 3],
    sfrNote: 'Alterna bisagra de cadera (RDL) con curl femoral sentado/acostado.',
  },
  {
    muscleKey: 'glutes',
    labelEs: 'Glúteos',
    aliases: ['gluteos', 'gluteo', 'glutes', 'hip thrust', 'cadera'],
    mv: 4,
    mev: 6,
    mavMin: 10,
    mavMax: 16,
    mrv: 20,
    frequencyRange: [2, 4],
    sfrNote: 'Empuje de cadera, zancadas y trabajo unilateral maximizan estímulo con menor fatiga axial.',
  },
  {
    muscleKey: 'side_rear_delts',
    labelEs: 'Hombros (lateral/posterior)',
    aliases: ['hombros', 'hombro', 'deltoides', 'shoulders', 'delts', 'elevaciones laterales'],
    mv: 6,
    mev: 8,
    mavMin: 14,
    mavMax: 22,
    mrv: 26,
    frequencyRange: [2, 4],
    sfrNote: 'Elevaciones laterales en polea y face pulls toleran alta frecuencia y alto SFR.',
  },
  {
    muscleKey: 'biceps',
    labelEs: 'Bíceps',
    aliases: ['biceps', 'bicep', 'brazo', 'brazos', 'curl'],
    mv: 4,
    mev: 6,
    mavMin: 12,
    mavMax: 18,
    mrv: 22,
    frequencyRange: [2, 4],
    sfrNote: 'Curls inclinados y en polea ofrecen gran tensión en estiramiento con baja fatiga sistémica.',
  },
  {
    muscleKey: 'triceps',
    labelEs: 'Tríceps',
    aliases: ['triceps', 'tricep', 'extension', 'fondos'],
    mv: 4,
    mev: 6,
    mavMin: 10,
    mavMax: 16,
    mrv: 20,
    frequencyRange: [2, 4],
    sfrNote: 'Incluye trabajo por encima de la cabeza para cabeza larga + polea para estabilidad.',
  },
  {
    muscleKey: 'calves',
    labelEs: 'Pantorrillas',
    aliases: ['pantorrillas', 'gemelos', 'calves', 'soleo'],
    mv: 4,
    mev: 6,
    mavMin: 10,
    mavMax: 16,
    mrv: 20,
    frequencyRange: [2, 4],
    sfrNote: 'Usa pausa de 1–2s en estiramiento completo para evitar rebote del tendón de Aquiles.',
  },
  {
    muscleKey: 'core',
    labelEs: 'Core y Abdominales',
    aliases: ['core', 'abdomen', 'abdominales', 'abs', 'plancha'],
    mv: 0,
    mev: 4,
    mavMin: 8,
    mavMax: 16,
    mrv: 20,
    frequencyRange: [2, 4],
    sfrNote: 'Prioriza flexión de tronco cargada (crunch en polea, elevación de piernas colgado).',
  },
] as const;

export interface RpVolumeEvaluation {
  muscleKey: string;
  labelEs: string;
  weeklySets: number;
  landmarks: {
    mv: number;
    mev: number;
    mavMin: number;
    mavMax: number;
    mrv: number;
  };
  calibrationMode: RpCalibrationMode;
  sampleConfidence: RpSampleConfidence;
  adaptiveAdjustmentsEs: string[];
  recommendedDeloadMultiplier: number;
  deloadTargetSets: number;
  deloadBasisEs: string;
  deloadRationaleEs: string;
  zone: RpVolumeZone;
  recommendedSetDelta: number;
  deloadSuggested: boolean;
  guidanceEs: string;
}

export interface RpMesocycleWeek {
  weekNumber: number;
  phase: 'acumulacion' | 'pico' | 'descarga';
  targetRir: string;
  volumeMultiplier: number;
  guidanceEs: string;
}

function normalizeMuscleName(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function resolveRpMuscleLandmarks(muscleName: string): RpMuscleLandmarks | null {
  const clean = normalizeMuscleName(muscleName);
  if (!clean) return null;
  for (const entry of RP_VOLUME_LANDMARKS) {
    if (entry.muscleKey === clean || normalizeMuscleName(entry.labelEs) === clean) {
      return entry;
    }
    if (entry.aliases.some((alias) => clean.includes(alias))) {
      return entry;
    }
  }
  return null;
}

function getLevelVolumeScale(level: RpExperienceLevel): number {
  if (level === 'beginner') return 0.78;
  if (level === 'advanced') return 1.08;
  return 1.0;
}

function hasAnyIndividualSignal(signal?: RpIndividualResponseSignal): boolean {
  if (!signal) return false;
  return (
    typeof signal.recoveryScore1To5 === 'number' ||
    typeof signal.stimulusQuality1To5 === 'number' ||
    typeof signal.performanceTrend === 'string' ||
    typeof signal.averageRir === 'number' ||
    typeof signal.weeklyFrequency === 'number' ||
    typeof signal.jointStress1To10 === 'number' ||
    typeof signal.observedPersonalMev === 'number' ||
    typeof signal.observedPersonalMrv === 'number'
  );
}

export function resolveRpSampleConfidence(
  signal?: RpIndividualResponseSignal
): RpSampleConfidence {
  if (!hasAnyIndividualSignal(signal)) {
    return 'insufficient_data';
  }
  if (typeof signal?.observedSessionsCount === 'number') {
    if (signal.observedSessionsCount <= 0) {
      // Allow explicit historical MEV/MRV bounds even if recent session counter is 0
      if (
        typeof signal.observedPersonalMev === 'number' ||
        typeof signal.observedPersonalMrv === 'number'
      ) {
        return 'multi_session_trend';
      }
      return 'insufficient_data';
    }
    if (
      signal.observedSessionsCount === 1 &&
      (signal.consecutiveLowRecoverySessions ?? 0) < 2
    ) {
      return 'single_session_caution';
    }
  }
  return 'multi_session_trend';
}

export function computeAdaptiveDeloadPlan(
  signal?: RpIndividualResponseSignal
): RpDeloadPlan {
  const sampleConfidence = resolveRpSampleConfidence(signal);

  if (sampleConfidence === 'insufficient_data' || !signal) {
    return {
      multiplier: 0.5,
      deloadReferenceBasis: 'scheduled_deload_week_working_sets',
      autoDeloadOnMissingData: false,
      fallbackUsed: true,
      sampleConfidence: 'insufficient_data',
      rationaleEs:
        'Datos individuales insuficientes: NO se activa una descarga automática. Solo si corresponde semana programada de descarga al cierre del mesociclo, el ratio de referencia por defecto es retener el 50% de las series efectivas acumuladas (4 RIR) hasta registrar al menos 2 sesiones.',
    };
  }

  if (sampleConfidence === 'single_session_caution') {
    const severeJointPain = typeof signal.jointStress1To10 === 'number' && signal.jointStress1To10 >= 9;
    const multiplier = severeJointPain ? 0.5 : 0.55;
    return {
      multiplier,
      deloadReferenceBasis: 'scheduled_deload_week_working_sets',
      autoDeloadOnMissingData: false,
      fallbackUsed: true,
      sampleConfidence,
      rationaleEs: severeJointPain
        ? 'Observación aislada (1 sesión) con dolor/estrés articular muy alto (>=9/10): se sugiere descarga preventiva reteniendo el 50% de las series efectivas actuales para proteger tejidos.'
        : 'Observación aislada (1 sesión): no se fuerza descarga ni recorte drástico; si llega la semana programada de descarga, el ratio orientativo es retener el 55% de las series efectivas mientras se confirman 1–2 sesiones más.',
    };
  }

  let multiplier = 0.5;
  const reasons: string[] = [];

  if (typeof signal.jointStress1To10 === 'number' && signal.jointStress1To10 >= 7) {
    multiplier -= 0.05;
    reasons.push(`estrés articular alto (${signal.jointStress1To10}/10)`);
  }
  if (typeof signal.recoveryScore1To5 === 'number') {
    if (signal.recoveryScore1To5 <= 2) {
      multiplier -= 0.05;
      reasons.push(`recuperación sostenida baja (${signal.recoveryScore1To5}/5)`);
    } else if (signal.recoveryScore1To5 >= 4) {
      multiplier += 0.08;
      reasons.push(`buena recuperación basal (${signal.recoveryScore1To5}/5)`);
    }
  }
  if (signal.performanceTrend === 'declining') {
    multiplier -= 0.05;
    reasons.push('tendencia de rendimiento en descenso');
  } else if (signal.performanceTrend === 'improving') {
    multiplier += 0.05;
    reasons.push('rendimiento todavía en progresión');
  }
  if (typeof signal.averageRir === 'number' && signal.averageRir <= 0.5) {
    multiplier -= 0.03;
    reasons.push(`proximidad extrema al fallo (${signal.averageRir} RIR)`);
  }

  const bounded = Number(Math.max(0.45, Math.min(0.65, multiplier)).toFixed(2));
  const pct = Math.round(bounded * 100);
  const rationaleEs =
    reasons.length > 0
      ? `Descarga calibrada al ${pct}% (${bounded <= 0.5 ? 'profunda' : 'moderada'}) justificada por: ${reasons.join(', ')}.`
      : `Descarga estándar al ${pct}% basada en tendencia equilibrada sin signos extremos de fatiga.`;

  return {
    multiplier: bounded,
    deloadReferenceBasis: 'scheduled_deload_week_working_sets',
    autoDeloadOnMissingData: false,
    fallbackUsed: false,
    sampleConfidence,
    rationaleEs,
  };
}

export function computeAdaptiveDeloadMultiplier(signal?: RpIndividualResponseSignal): number {
  return computeAdaptiveDeloadPlan(signal).multiplier;
}

export function evaluateMuscleVolumeRP(
  muscleName: string,
  weeklySets: number,
  level: RpExperienceLevel = 'intermediate',
  signal?: RpIndividualResponseSignal
): RpVolumeEvaluation {
  const matched = resolveRpMuscleLandmarks(muscleName) ?? RP_VOLUME_LANDMARKS[0];
  const scale = getLevelVolumeScale(level);
  const safeSets = Math.max(0, Math.round(Number.isFinite(weeklySets) ? weeklySets : 0));

  let mv = Math.max(0, Math.round(matched.mv * scale));
  let mev = Math.max(mv, Math.round(matched.mev * scale));
  let mavMin = Math.max(mev + 2, Math.round(matched.mavMin * scale));
  let mavMax = Math.max(mavMin + 2, Math.round(matched.mavMax * scale));
  let mrv = Math.max(mavMax + 2, Math.round(matched.mrv * scale));

  const adaptiveAdjustmentsEs: string[] = [];
  const sampleConfidence = resolveRpSampleConfidence(signal);
  const deloadPlan = computeAdaptiveDeloadPlan(signal);
  const calibrated = sampleConfidence !== 'insufficient_data' && Boolean(signal);

  if (sampleConfidence === 'insufficient_data' && signal && hasAnyIndividualSignal(signal)) {
    adaptiveAdjustmentsEs.push(
      'Historial insuficiente (0 sesiones confirmadas): se mantienen hitos base por nivel como alternativa segura hasta acumular al menos 2 sesiones.'
    );
  } else if (calibrated && signal) {
    let mrvShift = 0;
    let mevShift = 0;

    if (
      typeof signal.observedPersonalMev === 'number' &&
      Number.isFinite(signal.observedPersonalMev) &&
      signal.observedPersonalMev >= 0
    ) {
      mev = Math.max(mv, Math.min(24, Math.round(signal.observedPersonalMev)));
      adaptiveAdjustmentsEs.push(`MEV calibrado con tu historial observado (${mev} series/sem).`);
    }

    if (
      typeof signal.observedPersonalMrv === 'number' &&
      Number.isFinite(signal.observedPersonalMrv) &&
      signal.observedPersonalMrv >= 4
    ) {
      mrv = Math.max(mev + 4, Math.min(34, Math.round(signal.observedPersonalMrv)));
      adaptiveAdjustmentsEs.push(`MRV calibrado con tu tolerancia histórica (${mrv} series/sem).`);
    }

    if (sampleConfidence === 'single_session_caution') {
      // Damped caution: never make drastic volume cuts from 1 isolated bad session
      if (
        (typeof signal.recoveryScore1To5 === 'number' && signal.recoveryScore1To5 <= 2) ||
        signal.performanceTrend === 'declining'
      ) {
        mrvShift -= 1;
        adaptiveAdjustmentsEs.push(
          'Observación aislada (1 sesión): se aplica cautela amortiguada (-1 serie máx. en MRV) sin recortes drásticos ni descarga prematura; confirma en 1–2 sesiones más.'
        );
      }
      if (typeof signal.jointStress1To10 === 'number' && signal.jointStress1To10 >= 9) {
        mrvShift -= 2;
        adaptiveAdjustmentsEs.push(
          `Estrés articular agudo muy alto (${signal.jointStress1To10}/10): se aplica protección articular inmediata (-2 MRV) y ejercicios de alto SFR.`
        );
      }
    } else {
      if (typeof signal.recoveryScore1To5 === 'number') {
        if (signal.recoveryScore1To5 <= 2) {
          mrvShift -= 3;
          adaptiveAdjustmentsEs.push(
            `Recuperación baja sostenida (${signal.recoveryScore1To5}/5): se reduce el techo MRV efectivo en 3 series.`
          );
        } else if (signal.recoveryScore1To5 >= 4.5 && signal.performanceTrend !== 'declining') {
          mrvShift += 2;
          adaptiveAdjustmentsEs.push(
            `Recuperación muy rápida (${signal.recoveryScore1To5}/5): margen extra de +2 series en MRV.`
          );
        }
      }

      if (signal.performanceTrend === 'declining') {
        mrvShift -= 2;
        adaptiveAdjustmentsEs.push(
          'Tendencia de rendimiento en descenso: se ajusta MRV a la baja (-2 series) y se prioriza recuperación/descarga.'
        );
      } else if (signal.performanceTrend === 'improving' && (signal.recoveryScore1To5 ?? 3) >= 3) {
        mrvShift += 1;
        adaptiveAdjustmentsEs.push(
          'Progresión positiva sostenida: tolerancia de volumen confirmada (+1 serie).'
        );
      }

      if (typeof signal.averageRir === 'number') {
        if (signal.averageRir <= 0.5) {
          mrvShift -= 2;
          mevShift -= 1;
          adaptiveAdjustmentsEs.push(
            `Proximidad extrema al fallo (${signal.averageRir} RIR): cada serie exige más recuperación (-2 MRV, -1 MEV).`
          );
        } else if (signal.averageRir >= 3) {
          mrvShift += 1;
          adaptiveAdjustmentsEs.push(
            `RIR conservador (${signal.averageRir} RIR): tolera +1 serie adicional con menor fatiga local.`
          );
        }
      }

      if (typeof signal.weeklyFrequency === 'number') {
        if (signal.weeklyFrequency <= 1) {
          mrvShift -= 2;
          adaptiveAdjustmentsEs.push(
            'Frecuencia 1x/sem: se recorta MRV en 2 series para evitar volumen basura en una sola sesión.'
          );
        } else if (signal.weeklyFrequency >= 3) {
          mrvShift += 1;
          adaptiveAdjustmentsEs.push(
            `Frecuencia alta (${signal.weeklyFrequency}x/sem): mejor reparto de fatiga (+1 serie en MRV).`
          );
        }
      }

      if (typeof signal.jointStress1To10 === 'number' && signal.jointStress1To10 >= 7) {
        const jointPenalty = signal.jointStress1To10 >= 9 ? 3 : 2;
        mrvShift -= jointPenalty;
        adaptiveAdjustmentsEs.push(
          `Estrés articular alto (${signal.jointStress1To10}/10): recorte preventivo de -${jointPenalty} series en MRV y priorización de alto SFR.`
        );
      }
    }

    if (typeof signal.stimulusQuality1To5 === 'number' && signal.stimulusQuality1To5 <= 2) {
      adaptiveAdjustmentsEs.push(
        'Estímulo/SFR bajo (<=2/5): antes de añadir volumen, revisa técnica, rango de movimiento y selección de ejercicios.'
      );
    }

    mev = Math.max(mv, Math.min(24, mev + mevShift));
    mrv = Math.max(mev + 4, Math.min(34, mrv + mrvShift));
    mavMin = Math.max(mev + 1, Math.min(mrv - 2, Math.round(mev + (mrv - mev) * 0.35)));
    mavMax = Math.max(mavMin + 1, Math.min(mrv - 1, Math.round(mev + (mrv - mev) * 0.78)));
  }

  const calibrationMode: RpCalibrationMode = calibrated
    ? 'individual_response_calibrated'
    : 'baseline_level_estimate';
  const recommendedDeloadMultiplier = deloadPlan.multiplier;
  const deloadPctLabel = `${Math.round(recommendedDeloadMultiplier * 100)}%`;

  let zone: RpVolumeZone;
  let recommendedSetDelta = 0;
  let deloadSuggested = false;
  let guidanceEs = '';

  const earlyDeloadTriggered =
    sampleConfidence === 'multi_session_trend' &&
    ((signal?.performanceTrend === 'declining' && safeSets >= mavMax) ||
      ((signal?.recoveryScore1To5 ?? 5) <= 2 &&
        (signal?.jointStress1To10 ?? 0) >= 7 &&
        safeSets >= mavMin));

  const acuteJointSafetyTrigger =
    sampleConfidence === 'single_session_caution' &&
    typeof signal?.jointStress1To10 === 'number' &&
    signal.jointStress1To10 >= 9 &&
    safeSets >= mavMin;

  if (safeSets < mv) {
    zone = 'below_mv';
    recommendedSetDelta = Math.max(2, mev - safeSets);
    guidanceEs = `${matched.labelEs} está por debajo de MV (${safeSets}/${mv} series). Sube gradualmente hacia MEV (${mev} series/sem).`;
  } else if (safeSets < mev) {
    zone = 'maintenance';
    recommendedSetDelta = Math.max(1, mev - safeSets);
    guidanceEs = `${matched.labelEs} está en zona de mantenimiento (${safeSets} series). Añade +${recommendedSetDelta} series si buscas hipertrofia.`;
  } else if (safeSets <= mavMax && !earlyDeloadTriggered && !acuteJointSafetyTrigger) {
    zone = 'mev_to_mav';
    const poorStimulus = (signal?.stimulusQuality1To5 ?? 5) <= 2;
    const singleBadSessionHold =
      sampleConfidence === 'single_session_caution' &&
      ((signal?.recoveryScore1To5 ?? 5) <= 2 || signal?.performanceTrend === 'declining');
    recommendedSetDelta = poorStimulus || singleBadSessionHold ? 0 : safeSets < mavMin ? 2 : 1;
    guidanceEs = singleBadSessionHold
      ? `${matched.labelEs} está en zona MEV–MAV (${safeSets} series) tras 1 mala sesión aislada. Mantén el volumen estable hoy sin recortes drásticos y reevalúa tras 1–2 sesiones.`
      : poorStimulus
      ? `${matched.labelEs} está en zona MEV–MAV (${safeSets} series), pero con estímulo/SFR bajo. Mejora ejecución y selección de ejercicios antes de sumar más series.`
      : `${matched.labelEs} está en zona óptima MEV–MAV (${safeSets} series; objetivo ${mavMin}–${mavMax}). Progresa +${recommendedSetDelta} serie solo si te recuperas antes de la siguiente sesión.`;
  } else if (safeSets <= mrv && !earlyDeloadTriggered && !acuteJointSafetyTrigger) {
    zone = 'mav_to_mrv';
    recommendedSetDelta = 0;
    guidanceEs = `${matched.labelEs} se acerca a su MRV (${safeSets}/${mrv} series). Mantén volumen, vigila fatiga articular y prepara descarga (~${deloadPctLabel} del volumen) al cerrar el mesociclo.`;
  } else {
    zone = safeSets > mrv ? 'above_mrv' : 'mav_to_mrv';
    recommendedSetDelta = -Math.max(2, Math.max(safeSets - mavMax, 2));
    deloadSuggested = true;
    guidanceEs =
      safeSets > mrv
        ? `${matched.labelEs} supera el MRV ${calibrated ? 'calibrado' : 'estimado'} (${safeSets} > ${mrv} series). Reduce volumen o programa una descarga al ${deloadPctLabel} (3–4 RIR).`
        : `${matched.labelEs} acumula señales confirmadas de fatiga/rendimiento en descenso (${safeSets} series). Adelanta descarga al ${deloadPctLabel} antes de continuar progresando.`;
  }

  const deloadTargetSets = Math.max(
    mv,
    Math.min(safeSets, Math.max(2, Math.round(safeSets * recommendedDeloadMultiplier)))
  );
  const deloadBasisEs =
    sampleConfidence === 'insufficient_data'
      ? `Ratio orientativo (${deloadPctLabel}) aplicable únicamente en semana programada de descarga sobre tus series efectivas semanales (${safeSets} → ${deloadTargetSets} series/sem a 4 RIR); nunca dispara descarga automática por datos faltantes.`
      : `Ratio calibrado (${deloadPctLabel}) sobre tus series efectivas semanales actuales (${safeSets} → ${deloadTargetSets} series/sem${deloadSuggested ? ', descarga sugerida ahora' : ', reservado para cierre de mesociclo'}).`;

  return {
    muscleKey: matched.muscleKey,
    labelEs: matched.labelEs,
    weeklySets: safeSets,
    landmarks: { mv, mev, mavMin, mavMax, mrv },
    calibrationMode,
    sampleConfidence,
    adaptiveAdjustmentsEs,
    recommendedDeloadMultiplier,
    deloadTargetSets,
    deloadBasisEs,
    deloadRationaleEs: deloadPlan.rationaleEs,
    zone,
    recommendedSetDelta,
    deloadSuggested,
    guidanceEs,
  };
}

export function buildRpMesocyclePlan(
  accumulationWeeks: number = 4,
  level: RpExperienceLevel = 'intermediate',
  signal?: RpIndividualResponseSignal
): RpMesocycleWeek[] {
  const safeAccum = Math.max(3, Math.min(6, Math.round(accumulationWeeks)));
  const plan: RpMesocycleWeek[] = [];

  for (let week = 1; week <= safeAccum; week += 1) {
    const progress = (week - 1) / Math.max(1, safeAccum - 1);
    const isPeak = week === safeAccum;
    const baseRir =
      level === 'beginner'
        ? Math.max(1, Math.round(3 - progress * 2))
        : Math.max(0, Math.round(3 - progress * 3));
    const volumeMultiplier = Number((0.75 + progress * 0.35).toFixed(2));
    plan.push({
      weekNumber: week,
      phase: isPeak ? 'pico' : 'acumulacion',
      targetRir: isPeak && level !== 'beginner' ? '0–1 RIR' : `${baseRir} RIR`,
      volumeMultiplier,
      guidanceEs: isPeak
        ? 'Semana pico antes de descarga: máxima proximidad al fallo técnico y volumen cerca de MAV alto/MRV.'
        : week === 1
        ? 'Semana 1 cerca de MEV: prioriza técnica limpia, buen bombeo y referencia de recuperación.'
        : 'Incrementa 1–2 series en músculos recuperados y busca +1 rep o +1–2.5% de carga.',
    });
  }

  const deloadPlan = computeAdaptiveDeloadPlan(signal);
  const deloadMultiplier = deloadPlan.multiplier;
  const deloadPct = Math.round(deloadMultiplier * 100);
  const deloadRir = deloadMultiplier <= 0.5 ? '4 RIR' : '3–4 RIR';

  plan.push({
    weekNumber: safeAccum + 1,
    phase: 'descarga',
    targetRir: deloadRir,
    volumeMultiplier: deloadMultiplier,
    guidanceEs:
      deloadPlan.sampleConfidence === 'multi_session_trend'
        ? `Semana de descarga RP adaptada al ${deloadPct}% (${deloadRir}): ${deloadPlan.rationaleEs} Sostén calorías en mantenimiento.`
        : `Semana de descarga RP (${deloadPct}%, ${deloadRir}): ${deloadPlan.rationaleEs}`,
  });

  return plan;
}

export interface RoutineVolumeInput {
  scheduledDays?: string[];
  exercises: Array<{ muscleGroup?: string; sets: number }>;
}

function resolveMuscleSignal(
  muscleKey: string,
  signals?: RpIndividualResponseSignal | Record<string, RpIndividualResponseSignal>
): RpIndividualResponseSignal | undefined {
  if (!signals) return undefined;
  const candidateMap = signals as Record<string, RpIndividualResponseSignal | undefined>;
  if (muscleKey in candidateMap && candidateMap[muscleKey]) {
    return candidateMap[muscleKey];
  }
  if (hasAnyIndividualSignal(signals as RpIndividualResponseSignal)) {
    return signals as RpIndividualResponseSignal;
  }
  return undefined;
}

export function evaluateWeeklyRoutineVolumeRP(
  routines: readonly RoutineVolumeInput[],
  level: RpExperienceLevel = 'intermediate',
  signals?: RpIndividualResponseSignal | Record<string, RpIndividualResponseSignal>
): RpVolumeEvaluation[] {
  const setsByMuscle = new Map<string, number>();
  const frequencyByMuscle = new Map<string, number>();

  for (const routine of routines) {
    const weeklySessions = Math.max(1, routine.scheduledDays?.length || 1);
    const seenInRoutine = new Set<string>();
    for (const ex of routine.exercises || []) {
      const landmark = resolveRpMuscleLandmarks(ex.muscleGroup || '');
      if (!landmark) continue;
      const sets = Math.max(0, Number(ex.sets) || 0) * weeklySessions;
      setsByMuscle.set(landmark.muscleKey, (setsByMuscle.get(landmark.muscleKey) || 0) + sets);
      if (!seenInRoutine.has(landmark.muscleKey)) {
        seenInRoutine.add(landmark.muscleKey);
        frequencyByMuscle.set(
          landmark.muscleKey,
          (frequencyByMuscle.get(landmark.muscleKey) || 0) + weeklySessions
        );
      }
    }
  }

  return Array.from(setsByMuscle.entries())
    .map(([muscleKey, weeklySets]) => {
      const baseSignal = resolveMuscleSignal(muscleKey, signals);
      const effectiveSignal =
        baseSignal && typeof baseSignal.weeklyFrequency !== 'number'
          ? { ...baseSignal, weeklyFrequency: frequencyByMuscle.get(muscleKey) }
          : baseSignal;
      return evaluateMuscleVolumeRP(muscleKey, weeklySets, level, effectiveSignal);
    })
    .sort((a, b) => b.weeklySets - a.weeklySets);
}
