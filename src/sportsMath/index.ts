export * from './types.js';
export * from './coreMath.js';
export * from './sportsFormulas.js';

import {
  calculateLeverTorque,
  calculatePercentageChange,
  calculateWorkAndPower,
  evaluateSafeMathExpression,
  solveLinearEquation,
  solveQuadraticEquation,
} from './coreMath.js';
import {
  calculateHeartRateZones,
  calculateLoadFrom1RMPercent,
  calculateRunningPaceAndSpeed,
  calculateTonnageAndDensity,
  estimate1RM,
} from './sportsFormulas.js';
import type { MathCalculationResult } from './types.js';

export interface FreeformMathSolution {
  matched: boolean;
  category: string;
  result?: MathCalculationResult<unknown>;
  formattedAnswer: string;
}

export function formatMathResultForCoach(title: string, res: MathCalculationResult<unknown>): string {
  const inputSummary = Object.entries(res.inputs)
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => `${k}: ${Array.isArray(v) ? `[${v.length} valores]` : v}`)
    .join(', ');

  const lines = [
    `${title} (${res.precisionKind === 'exact_calculation' ? 'cálculo exacto' : res.precisionKind === 'estimated_model' ? 'modelo estimado' : 'datos insuficientes'}):`,
    `• Datos de entrada: ${inputSummary || 'sin datos suficientes'}.`,
    `• Fórmula / modelo (${res.modelSelected}): ${res.formula}.`,
    `• Resultado: ${res.meaning}`,
  ];

  if (res.assumptions.length > 0) {
    lines.push(`• Supuestos: ${res.assumptions[0]}`);
  }
  if (res.warnings.length > 0) {
    lines.push(`• Limitación / aviso: ${res.warnings.join(' ')}`);
  }

  return lines.join('\n');
}

/**
 * Deterministic natural-language solver for sports math, physics, algebra, and arithmetic questions.
 */
export function solveFreeformSportsMathQuery(query: string): FreeformMathSolution {
  const raw = String(query || '').trim();
  const q = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  // 1. 1RM calculation (e.g. "1rm con 80 kg x 8", "levante 100kg 5 reps rpe 8")
  const rmMatch =
    q.match(/(?:1rm|rm|maximo|maxima)[^0-9]*(\d+(?:[.,]\d+)?)\s*(?:kg)?\s*(?:x|por|a|con|en)?\s*(\d+(?:[.,]\d+)?)\s*(?:reps?|repeticiones?)?/) ||
    q.match(/(\d+(?:[.,]\d+)?)\s*kg\s*(?:x|por|a)\s*(\d+(?:[.,]\d+)?)\s*(?:reps?|repeticiones?)?/);
  if (rmMatch && (/1rm|rm|max|peso|kg/.test(q))) {
    const weightKg = Number(rmMatch[1].replace(',', '.'));
    const reps = Number(rmMatch[2].replace(',', '.'));
    const rpeMatch = q.match(/rpe\s*(\d+(?:[.,]\d+)?)/);
    const rirMatch = q.match(/rir\s*(\d+(?:[.,]\d+)?)/);
    const res = estimate1RM({
      weightKg,
      reps,
      rpe: rpeMatch ? Number(rpeMatch[1].replace(',', '.')) : undefined,
      rir: rirMatch ? Number(rirMatch[1].replace(',', '.')) : undefined,
    });
    return {
      matched: true,
      category: '1rm',
      result: res,
      formattedAnswer: formatMathResultForCoach('Estimación de 1RM', res),
    };
  }

  // 2. Tonnage calculation (e.g. "4x8 con 75 kg", "4 series de 10 reps con 60 kg")
  const tonnageMatch = q.match(
    /(\d+)\s*(?:series?\s*(?:de)?|x)\s*(\d+)\s*(?:reps?|repeticiones?)?\s*(?:con|a|de|x)?\s*(\d+(?:[.,]\d+)?)\s*kg/
  );
  if (tonnageMatch && /tonelaje|volumen|series|x\s*\d+/.test(q)) {
    const setsCount = Number(tonnageMatch[1]);
    const reps = Number(tonnageMatch[2]);
    const weightKg = Number(tonnageMatch[3].replace(',', '.'));
    const sets = Array.from({ length: Math.min(30, setsCount) }, () => ({ weightKg, reps }));
    const res = calculateTonnageAndDensity({ sets });
    return {
      matched: true,
      category: 'tonnage',
      result: res,
      formattedAnswer: formatMathResultForCoach('Cálculo de tonelaje y volumen', res),
    };
  }

  // 3. Percentage of a load or number (e.g. "80% de 120 kg")
  const pctOfMatch = q.match(/(\d+(?:[.,]\d+)?)\s*%\s*de\s*(\d+(?:[.,]\d+)?)\s*(kg)?/);
  if (pctOfMatch) {
    const pct = Number(pctOfMatch[1].replace(',', '.'));
    const base = Number(pctOfMatch[2].replace(',', '.'));
    const res = calculateLoadFrom1RMPercent(base, pct);
    if (!pctOfMatch[3]) {
      res.unit = 'unidades';
      res.meaning = `El ${pct}% de ${base} es ${res.value}.`;
    }
    return {
      matched: true,
      category: 'percentage',
      result: res,
      formattedAnswer: formatMathResultForCoach('Cálculo porcentual', res),
    };
  }

  // 4. Percentage change (e.g. "subi de 80 a 92 kg")
  const deltaMatch = q.match(/(?:cambio|variacion|mejora|subi|pase)\s*(?:porcentual)?[^0-9]*de\s*(\d+(?:[.,]\d+)?)\s*(?:kg)?\s*a\s*(\d+(?:[.,]\d+)?)/);
  if (deltaMatch) {
    const res = calculatePercentageChange(
      Number(deltaMatch[1].replace(',', '.')),
      Number(deltaMatch[2].replace(',', '.'))
    );
    return {
      matched: true,
      category: 'percentage_change',
      result: res,
      formattedAnswer: formatMathResultForCoach('Variación porcentual', res),
    };
  }

  // 5. Running pace & speed (e.g. "10 km en 45 min")
  const paceMatch = q.match(/(\d+(?:[.,]\d+)?)\s*km\s*en\s*(\d+(?:[.,]\d+)?)\s*(?:min|minutos)/);
  if (paceMatch) {
    const res = calculateRunningPaceAndSpeed({
      distanceKm: Number(paceMatch[1].replace(',', '.')),
      durationMinutes: Number(paceMatch[2].replace(',', '.')),
    });
    return {
      matched: true,
      category: 'pace',
      result: res,
      formattedAnswer: formatMathResultForCoach('Ritmo y velocidad de carrera', res),
    };
  }

  // 6. Heart rate zones (e.g. "zonas de frecuencia cardiaca edad 30 reposo 55")
  if (/frecuencia cardiaca|zonas.*fc|fc max|pulsaciones/.test(q)) {
    const ageMatch = q.match(/(?:edad|tengo)\s*(\d{2})|(\d{2})\s*anos/);
    if (ageMatch) {
      const ageYears = Number(ageMatch[1] || ageMatch[2]);
      const restMatch = q.match(/reposo\s*(?:de)?\s*(\d{2,3})/);
      const res = calculateHeartRateZones({
        ageYears,
        restingHrBpm: restMatch ? Number(restMatch[1]) : undefined,
      });
      return {
        matched: true,
        category: 'heart_rate_zones',
        result: res,
        formattedAnswer: formatMathResultForCoach('Zonas de frecuencia cardíaca', res),
      };
    }
  }

  // 7. Torque physics (e.g. "torque 20 kg brazo 0.4 m")
  if (/torque|momento de fuerza|palanca/.test(q)) {
    const massMatch = q.match(/(\d+(?:[.,]\d+)?)\s*kg/);
    const armMatch = q.match(/(?:brazo|longitud|distancia|radio|r)\s*(?:de)?\s*(\d+(?:[.,]\d+)?)\s*(cm|m)/);
    if (massMatch && armMatch) {
      const massKg = Number(massMatch[1].replace(',', '.'));
      const rawLen = Number(armMatch[1].replace(',', '.'));
      const leverArmMeters = armMatch[2] === 'cm' ? rawLen / 100 : rawLen;
      const angleMatch = q.match(/(\d+(?:[.,]\d+)?)\s*(?:°|grados)/);
      const res = calculateLeverTorque({
        forceOrMassKg: massKg,
        isMassKg: true,
        leverArmMeters,
        angleDeg: angleMatch ? Number(angleMatch[1].replace(',', '.')) : 90,
      });
      return {
        matched: true,
        category: 'torque',
        result: res,
        formattedAnswer: formatMathResultForCoach('Cálculo de torque mecánico', res),
      };
    }
  }

  // 8. Mechanical work / power (e.g. "trabajo/potencia 80 kg 0.6 m en 1.2 s")
  if (/trabajo mecanico|potencia/.test(q)) {
    const massMatch = q.match(/(\d+(?:[.,]\d+)?)\s*kg/);
    const distMatch = q.match(/(\d+(?:[.,]\d+)?)\s*m(?:\b|\s)/);
    if (massMatch && distMatch) {
      const timeMatch = q.match(/(\d+(?:[.,]\d+)?)\s*(?:s|seg|segundos)/);
      const res = calculateWorkAndPower({
        massKg: Number(massMatch[1].replace(',', '.')),
        verticalDisplacementMeters: Number(distMatch[1].replace(',', '.')),
        durationSeconds: timeMatch ? Number(timeMatch[1].replace(',', '.')) : undefined,
      });
      return {
        matched: true,
        category: 'work_power',
        result: res,
        formattedAnswer: formatMathResultForCoach('Trabajo y potencia mecánica', res),
      };
    }
  }

  // 9. Quadratic equation ax^2 + bx + c = 0
  const quadMatch = q.match(/([+-]?\d*\.?\d*)\s*x\^2\s*([+-]\s*\d*\.?\d*)\s*x\s*([+-]\s*\d+\.?\d*)\s*=\s*0/);
  if (quadMatch) {
    const parseCoeff = (s: string) => {
      const clean = s.replace(/\s+/g, '');
      if (clean === '' || clean === '+') return 1;
      if (clean === '-') return -1;
      return Number(clean);
    };
    const res = solveQuadraticEquation(parseCoeff(quadMatch[1]), parseCoeff(quadMatch[2]), parseCoeff(quadMatch[3]));
    return {
      matched: true,
      category: 'quadratic',
      result: res,
      formattedAnswer: formatMathResultForCoach('Ecuación cuadrática', res),
    };
  }

  // 10. Linear equation ax + b = c
  const linMatch = q.match(/([+-]?\d*\.?\d*)\s*x\s*([+-]\s*\d+\.?\d*)?\s*=\s*([+-]?\d+\.?\d*)/);
  if (linMatch && !q.includes('x^2')) {
    const rawA = linMatch[1].replace(/\s+/g, '');
    const a = rawA === '' || rawA === '+' ? 1 : rawA === '-' ? -1 : Number(rawA);
    const b = linMatch[2] ? Number(linMatch[2].replace(/\s+/g, '')) : 0;
    const c = Number(linMatch[3].replace(/\s+/g, ''));
    const res = solveLinearEquation(a, b, c);
    return {
      matched: true,
      category: 'linear_equation',
      result: res,
      formattedAnswer: formatMathResultForCoach('Ecuación lineal', res),
    };
  }

  // 11. Pure safe math expression (e.g. "calcula (120 * 0.85) + 15" or "sqrt(144) * 3")
  const exprCandidate = raw
    .replace(/^(?:calcula|cuanto es|resuelve|evalua|resultado de)\s*:?\s*/i, '')
    .replace(/[?¿¡!]+$/g, '')
    .trim();
  if (/^[0-9a-zA-Z+\-*/^().,;\s×÷]+$/.test(exprCandidate) && /[+\-*/^×÷(]/.test(exprCandidate) && /\d/.test(exprCandidate)) {
    try {
      const res = evaluateSafeMathExpression(exprCandidate);
      return {
        matched: true,
        category: 'arithmetic',
        result: res,
        formattedAnswer: formatMathResultForCoach('Cálculo matemático', res),
      };
    } catch {
      // Fall through if natural language wasn't a pure expression
    }
  }

  return { matched: false, category: 'none', formattedAnswer: '' };
}
