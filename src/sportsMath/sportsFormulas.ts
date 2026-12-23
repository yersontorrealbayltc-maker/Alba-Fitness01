import { calculateEWMA, roundTo } from './coreMath.js';
import type { MathCalculationResult, OneRmModelComparison } from './types.js';

const GRAVITY_MS2 = 9.80665;

export function calculate1RMBrzycki(weightKg: number, reps: number): number | null {
  if (reps <= 0 || weightKg <= 0) return null;
  if (reps === 1) return roundTo(weightKg, 2);
  if (reps >= 37) return null;
  return roundTo(weightKg * (36 / (37 - reps)), 2);
}

export function calculate1RMEpley(weightKg: number, reps: number): number {
  if (reps <= 1) return roundTo(weightKg, 2);
  return roundTo(weightKg * (1 + reps / 30), 2);
}

export function calculate1RMLombardi(weightKg: number, reps: number): number {
  if (reps <= 1) return roundTo(weightKg, 2);
  return roundTo(weightKg * Math.pow(reps, 0.1), 2);
}

/**
 * Intelligently selects Brzycki, Epley, or Lombardi based on repetition range and optional RIR/RPE.
 */
export function estimate1RM(input: {
  weightKg: number;
  reps: number;
  rir?: number;
  rpe?: number;
  preferredFormula?: 'auto' | 'brzycki' | 'epley' | 'lombardi';
}): MathCalculationResult<OneRmModelComparison> {
  const { weightKg, reps, preferredFormula = 'auto' } = input;
  if (!Number.isFinite(weightKg) || weightKg <= 0 || !Number.isFinite(reps) || reps < 1) {
    return {
      value: {
        selected1RM: 0,
        brzycki: null,
        epley: 0,
        lombardi: 0,
        effectiveRepsUsed: 0,
        trainingLoadsByPct: {},
      },
      unit: 'kg',
      formula: '1RM estimado',
      inputs: { weightKg, reps, rir: input.rir, rpe: input.rpe },
      rounding: '1 decimal',
      assumptions: [],
      warnings: ['Peso y repeticiones deben ser mayores que cero.'],
      modelSelected: 'none',
      modelSelectionReason: 'Entradas inválidas.',
      precisionKind: 'insufficient_data',
      meaning: 'Datos insuficientes o inválidos para estimar 1RM.',
    };
  }

  const inferredRir =
    typeof input.rir === 'number' && Number.isFinite(input.rir)
      ? Math.max(0, Math.min(6, input.rir))
      : typeof input.rpe === 'number' && Number.isFinite(input.rpe)
        ? Math.max(0, Math.min(6, 10 - input.rpe))
        : 0;

  const effectiveReps = roundTo(reps + inferredRir, 1);
  const brzycki = calculate1RMBrzycki(weightKg, effectiveReps);
  const epley = calculate1RMEpley(weightKg, effectiveReps);
  const lombardi = calculate1RMLombardi(weightKg, effectiveReps);

  let modelSelected = 'Epley';
  let modelSelectionReason = 'Rango 7–10 repeticiones: Epley ofrece equilibrio robusto sin dispararse.';
  let formula = '1RM = peso × (1 + reps_efectivas / 30)';
  let selected1RM = epley;

  if (effectiveReps <= 1.01) {
    modelSelected = '1RM Observado Directo';
    modelSelectionReason = '1 repetición máxima directa (sin extrapolación).';
    formula = '1RM = peso levantado';
    selected1RM = roundTo(weightKg, 1);
  } else if (preferredFormula === 'brzycki' && brzycki !== null) {
    modelSelected = 'Brzycki';
    modelSelectionReason = 'Fórmula seleccionada explícitamente.';
    formula = '1RM = peso × 36 / (37 - reps_efectivas)';
    selected1RM = roundTo(brzycki, 1);
  } else if (preferredFormula === 'lombardi') {
    modelSelected = 'Lombardi';
    modelSelectionReason = 'Fórmula seleccionada explícitamente.';
    formula = '1RM = peso × (reps_efectivas^0.10)';
    selected1RM = roundTo(lombardi, 1);
  } else if (preferredFormula === 'epley') {
    modelSelected = 'Epley';
    modelSelectionReason = 'Fórmula seleccionada explícitamente.';
    selected1RM = roundTo(epley, 1);
  } else if (effectiveReps <= 6 && brzycki !== null) {
    modelSelected = 'Brzycki';
    modelSelectionReason = 'Rango 2–6 repeticiones: Brzycki suele ser más conservadora y precisa en bajas repeticiones.';
    formula = '1RM = peso × 36 / (37 - reps_efectivas)';
    selected1RM = roundTo(brzycki, 1);
  } else if (effectiveReps <= 10) {
    modelSelected = 'Epley';
    modelSelectionReason = 'Rango 7–10 repeticiones: Epley ofrece comportamiento estable en series moderadas.';
    selected1RM = roundTo(epley, 1);
  } else {
    modelSelected = 'Lombardi';
    modelSelectionReason =
      'Más de 10 repeticiones: Lombardi evita la sobreestimación pronunciada de Brzycki/Epley en series largas.';
    formula = '1RM = peso × (reps_efectivas^0.10)';
    selected1RM = roundTo(lombardi, 1);
  }

  const warnings: string[] = [];
  if (effectiveReps > 10) {
    warnings.push(
      'Por encima de 10 repeticiones la estimación de 1RM pierde precisión real debido a la fatiga metabólica individual.'
    );
  }
  if (inferredRir > 0) {
    warnings.push(
      `Se sumaron ${inferredRir} RIR estimados (reps efectivas = ${effectiveReps}); la precisión depende de qué tan exacto sea el RIR percibido.`
    );
  }

  const pctList = [65, 70, 75, 80, 85, 90, 95];
  const trainingLoadsByPct: Record<string, number> = {};
  for (const pct of pctList) {
    trainingLoadsByPct[`${pct}%`] = roundTo((selected1RM * pct) / 100, 1);
  }

  return {
    value: {
      selected1RM,
      brzycki,
      epley: roundTo(epley, 1),
      lombardi: roundTo(lombardi, 1),
      effectiveRepsUsed: effectiveReps,
      trainingLoadsByPct,
    },
    unit: 'kg',
    formula,
    inputs: { weightKg, reps, rir: input.rir, rpe: input.rpe, effectiveReps },
    rounding: '1 decimal (0.1 kg)',
    assumptions: [
      'Asume ejecución técnica consistente con rango completo de movimiento.',
      'El 1RM estimado es un modelo predictivo útil para dosificar cargas, no una marca levantada en competición.',
    ],
    warnings,
    modelSelected,
    modelSelectionReason,
    precisionKind: effectiveReps <= 1.01 ? 'exact_calculation' : 'estimated_model',
    meaning: `1RM estimado (${modelSelected}): ${selected1RM} kg (referencias: 80% ≈ ${trainingLoadsByPct['80%']} kg, 85% ≈ ${trainingLoadsByPct['85%']} kg).`,
  };
}

export function calculateLoadFrom1RMPercent(
  oneRmKg: number,
  percent: number
): MathCalculationResult<number> {
  const load = roundTo((oneRmKg * percent) / 100, 1);
  return {
    value: load,
    unit: 'kg',
    formula: 'Carga = 1RM × (% / 100)',
    inputs: { oneRmKg, percent },
    rounding: '1 decimal',
    assumptions: ['Basado en 1RM actual vigente del ejercicio.'],
    warnings: percent > 100 ? ['Porcentaje superior al 100% del 1RM (solo aplicable a excéntricas supramáximas supervisadas).'] : [],
    modelSelected: 'LinearPercent1RM',
    modelSelectionReason: 'Conversión directa de porcentaje de intensidad a carga.',
    precisionKind: 'exact_calculation',
    meaning: `El ${percent}% de un 1RM de ${oneRmKg} kg corresponde a ${load} kg.`,
  };
}

export function calculateRelativeIntensityAndRPE(input: {
  reps: number;
  rpe?: number;
  rir?: number;
}): MathCalculationResult<{ estimatedPct1RM: number; rpe: number; rir: number; zoneLabel: string }> {
  const rir =
    typeof input.rir === 'number'
      ? Math.max(0, Math.min(6, input.rir))
      : typeof input.rpe === 'number'
        ? Math.max(0, Math.min(6, 10 - input.rpe))
        : 2;
  const rpe = roundTo(10 - rir, 1);
  const totalRepsCapacity = Math.max(1, input.reps + rir);
  // Invert Epley/Brzycki blend to estimate %1RM cleanly
  const pct =
    totalRepsCapacity <= 1
      ? 100
      : totalRepsCapacity <= 6
        ? roundTo(((37 - totalRepsCapacity) / 36) * 100, 1)
        : roundTo((1 / (1 + totalRepsCapacity / 30)) * 100, 1);

  const zoneLabel =
    pct >= 85
      ? 'Fuerza máxima / alta tensión neural'
      : pct >= 70
        ? 'Hipertrofia / fuerza-hipertrofia'
        : 'Resistencia muscular / técnica / descarga';

  return {
    value: { estimatedPct1RM: pct, rpe, rir, zoneLabel },
    unit: '% 1RM',
    formula: 'RIR = 10 - RPE; %1RM estimado desde capacidad total (reps + RIR)',
    inputs: { reps: input.reps, rpe, rir },
    rounding: '1 decimal',
    assumptions: ['Tabla RPE/RIR general (Zourdos/Helms); la curva reps-%1RM varía entre atletas y ejercicios.'],
    warnings: [],
    modelSelected: 'RPE_RIR_RelativeIntensityModel',
    modelSelectionReason: 'Traduce autorregulación RPE/RIR a porcentaje orientativo del 1RM.',
    precisionKind: 'estimated_model',
    meaning: `${input.reps} reps a RPE ${rpe} (RIR ${rir}) equivalen aproximadamente a ~${pct}% del 1RM (${zoneLabel}).`,
  };
}

export function calculateTonnageAndDensity(input: {
  sets: Array<{ weightKg: number; reps: number; restSeconds?: number }>;
  totalDurationMinutes?: number;
}): MathCalculationResult<{
  totalSets: number;
  totalReps: number;
  tonnageKg: number;
  averageLoadKg: number;
  densityKgPerMin: number | null;
  repsPerMin: number | null;
}> {
  const valid = input.sets.filter((s) => s.weightKg >= 0 && s.reps > 0);
  const totalSets = valid.length;
  const totalReps = valid.reduce((acc, s) => acc + s.reps, 0);
  const tonnageKg = roundTo(valid.reduce((acc, s) => acc + s.weightKg * s.reps, 0), 1);
  const averageLoadKg = totalReps > 0 ? roundTo(tonnageKg / totalReps, 2) : 0;

  const estimatedMinutes =
    input.totalDurationMinutes && input.totalDurationMinutes > 0
      ? input.totalDurationMinutes
      : valid.some((s) => s.restSeconds && s.restSeconds > 0)
        ? valid.reduce((acc, s) => acc + (s.restSeconds ?? 90) + s.reps * 3, 0) / 60
        : null;

  const densityKgPerMin = estimatedMinutes ? roundTo(tonnageKg / estimatedMinutes, 1) : null;
  const repsPerMin = estimatedMinutes ? roundTo(totalReps / estimatedMinutes, 2) : null;

  return {
    value: { totalSets, totalReps, tonnageKg, averageLoadKg, densityKgPerMin, repsPerMin },
    unit: 'kg / (kg/min)',
    formula: 'Tonelaje = Σ(peso_i × reps_i); Densidad = Tonelaje / duración_min',
    inputs: { totalSets, totalDurationMinutes: input.totalDurationMinutes },
    rounding: '1 decimal',
    assumptions: ['El tonelaje mide volumen de carga mecánico, pero no diferencia por sí solo proximidad al fallo.'],
    warnings: [],
    modelSelected: 'VolumeLoadAndDensity',
    modelSelectionReason: 'Métrica exacta de carga externa acumulada y densidad de sesión.',
    precisionKind: 'exact_calculation',
    meaning: `${totalSets} series, ${totalReps} reps, tonelaje total ${tonnageKg} kg (carga media ${averageLoadKg} kg)${densityKgPerMin ? ` y densidad ${densityKgPerMin} kg/min` : ''}.`,
  };
}

export function estimateEffectiveHypertrophySets(
  sets: Array<{ reps: number; rir?: number; rpe?: number; completed?: boolean }>
): MathCalculationResult<{
  totalSets: number;
  estimatedEffectiveSets: number;
  effectiveRatioPct: number;
}> {
  const completed = sets.filter((s) => s.completed !== false && s.reps > 0);
  let effective = 0;
  for (const s of completed) {
    const rir =
      typeof s.rir === 'number'
        ? s.rir
        : typeof s.rpe === 'number'
          ? 10 - s.rpe
          : 2; // conservative assumption when RPE/RIR not recorded
    if (rir <= 3) effective += 1;
    else if (rir <= 4) effective += 0.65;
    else if (rir <= 5) effective += 0.3;
  }

  const roundedEffective = roundTo(effective, 1);
  const ratio = completed.length > 0 ? roundTo((roundedEffective / completed.length) * 100, 1) : 0;

  return {
    value: {
      totalSets: completed.length,
      estimatedEffectiveSets: roundedEffective,
      effectiveRatioPct: ratio,
    },
    unit: 'series efectivas estimadas',
    formula: 'Serie con RIR ≤ 3 = 1.0; RIR 4 = 0.65; RIR 5 = 0.30; RIR > 5 = 0',
    inputs: { completedSets: completed.length },
    rounding: '1 decimal',
    assumptions: [
      'Modelo práctico de series estimulantes (Beardsley/Helms/Schoenfeld): requiere proximidad al fallo (RIR 0–4) y técnica estable.',
      'IMPORTANTE: Es una estimación de estímulo, NO una medición directa de hipertrofia histológica real.',
    ],
    warnings: completed.some((s) => s.rir === undefined && s.rpe === undefined)
      ? ['Algunas series no tenían RPE/RIR registrado; se asumió RIR 2 moderado como referencia.']
      : [],
    modelSelected: 'EstimatedStimulatingSetsModel',
    modelSelectionReason: 'Cuantifica volumen útil de hipertrofia separando series de calentamiento de series efectivas.',
    precisionKind: 'estimated_model',
    meaning: `${roundedEffective} series efectivas estimadas de ${completed.length} series totales (${ratio}%).`,
  };
}

export function calculateCalisthenicsMetrics(input: {
  bodyweightKg: number;
  addedLoadKg?: number;
  holdSecondsSets?: number[];
  leverStage?: 'tuck' | 'adv_tuck' | 'one_leg' | 'straddle' | 'full';
}): MathCalculationResult<{
  totalSystemLoadKg: number;
  relativeLoadRatio: number;
  totalHoldSeconds: number;
  averageHoldSeconds: number;
  leverMultiplier: number;
  estimatedTorqueIndex: number;
}> {
  const added = input.addedLoadKg ?? 0;
  const totalSystemLoadKg = roundTo(input.bodyweightKg + added, 2);
  const relativeLoadRatio =
    input.bodyweightKg > 0 ? roundTo(totalSystemLoadKg / input.bodyweightKg, 3) : 1;
  const holds = (input.holdSecondsSets ?? []).filter((h) => h > 0);
  const totalHoldSeconds = roundTo(holds.reduce((a, b) => a + b, 0), 1);
  const averageHoldSeconds = holds.length > 0 ? roundTo(totalHoldSeconds / holds.length, 1) : 0;

  const leverMultipliers: Record<string, number> = {
    tuck: 0.45,
    adv_tuck: 0.6,
    one_leg: 0.75,
    straddle: 0.84,
    full: 1.0,
  };
  const leverMultiplier = input.leverStage ? leverMultipliers[input.leverStage] ?? 1.0 : 1.0;
  const estimatedTorqueIndex = roundTo(totalSystemLoadKg * GRAVITY_MS2 * leverMultiplier, 1);

  return {
    value: {
      totalSystemLoadKg,
      relativeLoadRatio,
      totalHoldSeconds,
      averageHoldSeconds,
      leverMultiplier,
      estimatedTorqueIndex,
    },
    unit: 'kg / s / índice relativo',
    formula: 'Carga total = BW + lastre; Ratio = (BW + lastre) / BW; Índice palanca = Carga × g × factor_progresión',
    inputs: {
      bodyweightKg: input.bodyweightKg,
      addedLoadKg: added,
      leverStage: input.leverStage ?? 'full',
      holdSetsCount: holds.length,
    },
    rounding: '2 decimales',
    assumptions: [
      'Los multiplicadores de palanca (Tuck 0.45 -> Full 1.00) son razones geométricas aproximadas del desplazamiento del centro de masa.',
    ],
    warnings: [],
    modelSelected: 'CalisthenicsLeverAndRelativeLoadModel',
    modelSelectionReason: 'Permite cuantificar sobrecarga en peso corporal, streetlifting e isométricos estáticos.',
    precisionKind: 'estimated_model',
    meaning: `Carga total ${totalSystemLoadKg} kg (${relativeLoadRatio}× peso corporal)${totalHoldSeconds > 0 ? `, tiempo acumulado ${totalHoldSeconds} s (media ${averageHoldSeconds} s/serie)` : ''}.`,
  };
}

export function calculateLoadFatigueACWR(dailyLoads: number[]): MathCalculationResult<{
  acuteLoad7d: number;
  chronicLoad28d: number;
  acwr: number | null;
  status: 'bajo_estimulo' | 'zona_optima' | 'precaucion' | 'sobrecarga_alta' | 'datos_insuficientes';
}> {
  const clean = dailyLoads.filter((v) => Number.isFinite(v) && v >= 0);
  if (clean.length < 7) {
    return {
      value: { acuteLoad7d: 0, chronicLoad28d: 0, acwr: null, status: 'datos_insuficientes' },
      unit: 'ratio ACWR',
      formula: 'ACWR = EWMA_aguda(7d, α=2/8) / EWMA_crónica(28d, α=2/29)',
      inputs: { daysAvailable: clean.length },
      rounding: '2 decimales',
      assumptions: [],
      warnings: ['Se requieren al menos 7 días de registros para estimar carga aguda y idealmente 21–28 días para crónica.'],
      modelSelected: 'EWMA_ACWR',
      modelSelectionReason: 'Modelo EWMA (Williams et al.) menos sensible a saltos artificiales de ventana fija.',
      precisionKind: 'insufficient_data',
      meaning: 'Historial insuficiente (< 7 días) para calcular relación carga aguda/crónica.',
    };
  }

  const acuteSeries = calculateEWMA(clean, 2 / (7 + 1)).value;
  const chronicSeries = calculateEWMA(clean, 2 / (28 + 1)).value;
  const acute = roundTo(acuteSeries[acuteSeries.length - 1], 2);
  const chronic = roundTo(chronicSeries[chronicSeries.length - 1], 2);
  const acwr = chronic > 1e-6 ? roundTo(acute / chronic, 2) : null;

  let status: 'bajo_estimulo' | 'zona_optima' | 'precaucion' | 'sobrecarga_alta' | 'datos_insuficientes' =
    'datos_insuficientes';
  if (acwr !== null) {
    if (acwr < 0.8) status = 'bajo_estimulo';
    else if (acwr <= 1.3) status = 'zona_optima';
    else if (acwr <= 1.5) status = 'precaucion';
    else status = 'sobrecarga_alta';
  }

  return {
    value: { acuteLoad7d: acute, chronicLoad28d: chronic, acwr, status },
    unit: 'ratio ACWR',
    formula: 'ACWR = EWMA_7d / EWMA_28d',
    inputs: { daysAvailable: clean.length },
    rounding: '2 decimales',
    assumptions: [
      'El ACWR es una señal orientativa de progresión de carga (0.80–1.30 zona estable), no un predictor determinista aislado de lesión.',
    ],
    warnings:
      clean.length < 21
        ? [`Base crónica parcial (${clean.length} días < 21 días): interpretar el ratio con cautela.`]
        : [],
    modelSelected: 'EWMA_ACWR',
    modelSelectionReason: 'Evalúa picos súbitos de volumen/carga frente a la base crónica del atleta.',
    precisionKind: 'estimated_model',
    meaning: `ACWR = ${acwr ?? 'N/D'} (aguda ${acute}, crónica ${chronic}) -> ${status.replace(/_/g, ' ')}.`,
  };
}

export function calculateRunningPaceAndSpeed(input: {
  distanceKm: number;
  durationMinutes: number;
}): MathCalculationResult<{
  speedKmH: number;
  speedMS: number;
  paceMinPerKm: number;
  paceFormatted: string;
}> {
  if (input.distanceKm <= 0 || input.durationMinutes <= 0) {
    throw new Error('Distancia y tiempo deben ser mayores que cero.');
  }
  const speedKmH = roundTo(input.distanceKm / (input.durationMinutes / 60), 2);
  const speedMS = roundTo((input.distanceKm * 1000) / (input.durationMinutes * 60), 2);
  const paceMinPerKm = roundTo(input.durationMinutes / input.distanceKm, 2);
  const mins = Math.floor(paceMinPerKm);
  const secs = Math.round((paceMinPerKm - mins) * 60);
  const paceFormatted = `${mins}:${String(secs === 60 ? 0 : secs).padStart(2, '0')} min/km`;

  return {
    value: { speedKmH, speedMS, paceMinPerKm, paceFormatted },
    unit: 'km/h | m/s | min/km',
    formula: 'v = d / t; Ritmo = minutos / km',
    inputs: { distanceKm: input.distanceKm, durationMinutes: input.durationMinutes },
    rounding: '2 decimales',
    assumptions: ['Ritmo medio constante sin ajuste por desnivel ni viento.'],
    warnings: [],
    modelSelected: 'KinematicsPaceSpeed',
    modelSelectionReason: 'Cálculo cinemático exacto de velocidad y ritmo.',
    precisionKind: 'exact_calculation',
    meaning: `${input.distanceKm} km en ${input.durationMinutes} min = ritmo medio ${paceFormatted} (${speedKmH} km/h, ${speedMS} m/s).`,
  };
}

export function calculateHeartRateZones(input: {
  ageYears: number;
  restingHrBpm?: number;
  measuredMaxHrBpm?: number;
}): MathCalculationResult<{
  maxHrBpm: number;
  zones: Array<{ zone: string; label: string; minBpm: number; maxBpm: number }>;
}> {
  const maxHr = input.measuredMaxHrBpm
    ? Math.round(input.measuredMaxHrBpm)
    : Math.round(208 - 0.7 * input.ageYears);
  const useKarvonen = typeof input.restingHrBpm === 'number' && input.restingHrBpm >= 30 && input.restingHrBpm < maxHr;

  const computeBpm = (pct: number) =>
    useKarvonen
      ? Math.round((input.restingHrBpm as number) + (maxHr - (input.restingHrBpm as number)) * pct)
      : Math.round(maxHr * pct);

  const bands = [
    { zone: 'Z1', label: 'Recuperación activa', lo: 0.5, hi: 0.6 },
    { zone: 'Z2', label: 'Base aeróbica', lo: 0.6, hi: 0.7 },
    { zone: 'Z3', label: 'Tempo aeróbico', lo: 0.7, hi: 0.8 },
    { zone: 'Z4', label: 'Umbral anaeróbico', lo: 0.8, hi: 0.9 },
    { zone: 'Z5', label: 'VO2máx / alta intensidad', lo: 0.9, hi: 1.0 },
  ];

  const zones = bands.map((b) => ({
    zone: b.zone,
    label: b.label,
    minBpm: computeBpm(b.lo),
    maxBpm: computeBpm(b.hi),
  }));

  return {
    value: { maxHrBpm: maxHr, zones },
    unit: 'lpm (bpm)',
    formula: useKarvonen
      ? 'Karvonen: FC_objetivo = FC_reposo + % × (FC_máx - FC_reposo); FC_máx ≈ 208 - 0.7×edad'
      : 'Tanaka: FC_máx ≈ 208 - 0.7 × edad; Zonas por % de FC_máx',
    inputs: {
      ageYears: input.ageYears,
      restingHrBpm: input.restingHrBpm,
      measuredMaxHrBpm: input.measuredMaxHrBpm,
    },
    rounding: 'entero (lpm)',
    assumptions: [
      'La FC máxima estimada por edad (Tanaka) presenta una desviación estándar individual de ±7–10 lpm.',
    ],
    warnings: input.measuredMaxHrBpm
      ? []
      : ['FC máxima estimada por fórmula de Tanaka; para máxima precisión usar prueba de esfuerzo o FC máxima medida.'],
    modelSelected: useKarvonen ? 'KarvonenHRReserve' : 'TanakaMaxHRZones',
    modelSelectionReason: useKarvonen
      ? 'Usa frecuencia cardíaca de reserva al disponer de FC en reposo.'
      : 'Tanaka es más precisa que 220-edad en población adulta entrenada.',
    precisionKind: 'estimated_model',
    meaning: `FC máx estimada ${maxHr} lpm. Zona 2 aeróbica: ${zones[1].minBpm}–${zones[1].maxBpm} lpm; Zona 4 umbral: ${zones[3].minBpm}–${zones[3].maxBpm} lpm.`,
  };
}
