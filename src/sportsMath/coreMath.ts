import type {
  DescriptiveStatsValue,
  LinearRegressionValue,
  MathCalculationResult,
} from './types.js';

const GRAVITY_MS2 = 9.80665;

export function roundTo(value: number, decimals = 2): number {
  if (!Number.isFinite(value)) return 0;
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

type Token =
  | { type: 'number'; value: number }
  | { type: 'ident'; value: string }
  | { type: 'op'; value: string }
  | { type: 'lparen' }
  | { type: 'rparen' }
  | { type: 'comma' };

function tokenizeExpression(expr: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  const s = expr.replace(/×/g, '*').replace(/÷/g, '/').replace(/,/g, '.');

  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let numStr = '';
      let dots = 0;
      while (i < s.length && /[0-9.]/.test(s[i])) {
        if (s[i] === '.') dots += 1;
        if (dots > 1) throw new Error('Número mal formado en la expresión.');
        numStr += s[i];
        i += 1;
      }
      const parsed = Number(numStr);
      if (!Number.isFinite(parsed)) throw new Error(`Número inválido: ${numStr}`);
      tokens.push({ type: 'number', value: parsed });
      continue;
    }
    if (/[a-zA-Z_]/.test(ch)) {
      let ident = '';
      while (i < s.length && /[a-zA-Z0-9_]/.test(s[i])) {
        ident += s[i];
        i += 1;
      }
      tokens.push({ type: 'ident', value: ident.toLowerCase() });
      continue;
    }
    if ('+-*/^'.includes(ch)) {
      tokens.push({ type: 'op', value: ch });
      i += 1;
      continue;
    }
    if (ch === '(') {
      tokens.push({ type: 'lparen' });
      i += 1;
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'rparen' });
      i += 1;
      continue;
    }
    if (ch === ';') {
      tokens.push({ type: 'comma' });
      i += 1;
      continue;
    }
    throw new Error(`Carácter no permitido en expresión matemática: "${ch}"`);
  }

  return tokens;
}

const SAFE_FUNCTIONS: Record<string, (...args: number[]) => number> = {
  sqrt: (x) => {
    if (x < 0) throw new Error('Raíz cuadrada de número negativo fuera de los reales.');
    return Math.sqrt(x);
  },
  abs: (x) => Math.abs(x),
  sin: (x) => Math.sin(x),
  cos: (x) => Math.cos(x),
  tan: (x) => Math.tan(x),
  sind: (x) => Math.sin((x * Math.PI) / 180),
  cosd: (x) => Math.cos((x * Math.PI) / 180),
  tand: (x) => Math.tan((x * Math.PI) / 180),
  log: (x) => {
    if (x <= 0) throw new Error('Logaritmo requiere argumento positivo.');
    return Math.log10(x);
  },
  ln: (x) => {
    if (x <= 0) throw new Error('Logaritmo natural requiere argumento positivo.');
    return Math.log(x);
  },
  exp: (x) => Math.exp(x),
  round: (x) => Math.round(x),
  floor: (x) => Math.floor(x),
  ceil: (x) => Math.ceil(x),
  min: (...xs) => Math.min(...xs),
  max: (...xs) => Math.max(...xs),
};

const SAFE_CONSTANTS: Record<string, number> = {
  pi: Math.PI,
  e: Math.E,
  g: GRAVITY_MS2,
};

/**
 * Deterministic recursive-descent arithmetic evaluator. Never uses eval() or Function().
 */
export function evaluateSafeMathExpression(expression: string): MathCalculationResult<number> {
  const cleanExpr = String(expression || '').trim();
  const tokens = tokenizeExpression(cleanExpr);
  if (tokens.length === 0) {
    throw new Error('Expresión matemática vacía.');
  }

  let pos = 0;
  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  const parseExpression = (): number => {
    let left = parseTerm();
    while (peek()?.type === 'op' && ((peek() as { value: string }).value === '+' || (peek() as { value: string }).value === '-')) {
      const op = (consume() as { value: string }).value;
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  };

  const parseTerm = (): number => {
    let left = parsePower();
    while (peek()?.type === 'op' && ((peek() as { value: string }).value === '*' || (peek() as { value: string }).value === '/')) {
      const op = (consume() as { value: string }).value;
      const right = parsePower();
      if (op === '/') {
        if (Math.abs(right) < 1e-12) throw new Error('División entre cero no definida.');
        left /= right;
      } else {
        left *= right;
      }
    }
    return left;
  };

  const parsePower = (): number => {
    const base = parseUnary();
    if (peek()?.type === 'op' && (peek() as { value: string }).value === '^') {
      consume();
      const exp = parsePower();
      return Math.pow(base, exp);
    }
    return base;
  };

  const parseUnary = (): number => {
    if (peek()?.type === 'op' && ((peek() as { value: string }).value === '+' || (peek() as { value: string }).value === '-')) {
      const op = (consume() as { value: string }).value;
      const val = parseUnary();
      return op === '-' ? -val : val;
    }
    return parsePrimary();
  };

  const parsePrimary = (): number => {
    const tok = peek();
    if (!tok) throw new Error('Expresión incompleta.');

    if (tok.type === 'number') {
      consume();
      return tok.value;
    }

    if (tok.type === 'ident') {
      consume();
      if (peek()?.type === 'lparen') {
        const fn = SAFE_FUNCTIONS[tok.value];
        if (!fn) throw new Error(`Función matemática no soportada: ${tok.value}`);
        consume();
        const args: number[] = [];
        if (peek()?.type !== 'rparen') {
          args.push(parseExpression());
          while (peek()?.type === 'comma') {
            consume();
            args.push(parseExpression());
          }
        }
        if (peek()?.type !== 'rparen') throw new Error('Falta paréntesis de cierre.');
        consume();
        return fn(...args);
      }
      if (tok.value in SAFE_CONSTANTS) {
        return SAFE_CONSTANTS[tok.value];
      }
      throw new Error(`Identificador desconocido: ${tok.value}`);
    }

    if (tok.type === 'lparen') {
      consume();
      const value = parseExpression();
      if (peek()?.type !== 'rparen') throw new Error('Falta paréntesis de cierre.');
      consume();
      return value;
    }

    throw new Error('Token inesperado en expresión matemática.');
  };

  const raw = parseExpression();
  if (pos < tokens.length) {
    throw new Error('Sobran tokens al final de la expresión matemática.');
  }
  if (!Number.isFinite(raw)) {
    throw new Error('El resultado numérico no es finito.');
  }

  const rounded = roundTo(raw, 4);
  return {
    value: rounded,
    unit: 'adimensional',
    formula: cleanExpr,
    inputs: { expression: cleanExpr },
    rounding: '4 decimales',
    assumptions: ['Evaluación aritmética exacta en punto flotante IEEE-754 mediante analizador sintáctico seguro.'],
    warnings: [],
    modelSelected: 'SafeRecursiveDescentParser',
    modelSelectionReason: 'Evaluación directa sin eval() para expresiones algebraicas y trigonométricas.',
    precisionKind: 'exact_calculation',
    meaning: `Resultado exacto de ${cleanExpr} = ${rounded}.`,
  };
}

export function calculatePercentageChange(initialValue: number, finalValue: number): MathCalculationResult<number> {
  if (initialValue === 0) {
    return {
      value: 0,
      unit: '%',
      formula: '((final - inicial) / |inicial|) × 100',
      inputs: { initialValue, finalValue },
      rounding: '2 decimales',
      assumptions: [],
      warnings: ['No se puede calcular variación porcentual cuando el valor inicial es 0.'],
      modelSelected: 'RelativePercentageDelta',
      modelSelectionReason: 'Cálculo de cambio porcentual relativo.',
      precisionKind: 'insufficient_data',
      meaning: 'Valor inicial igual a cero; usa diferencia absoluta en lugar de porcentaje.',
    };
  }
  const pct = roundTo(((finalValue - initialValue) / Math.abs(initialValue)) * 100, 2);
  return {
    value: pct,
    unit: '%',
    formula: '((final - inicial) / |inicial|) × 100',
    inputs: { initialValue, finalValue },
    rounding: '2 decimales',
    assumptions: ['Variación relativa respecto al valor base inicial.'],
    warnings: [],
    modelSelected: 'RelativePercentageDelta',
    modelSelectionReason: 'Cálculo exacto de cambio porcentual.',
    precisionKind: 'exact_calculation',
    meaning: `Variación de ${pct >= 0 ? '+' : ''}${pct}% entre ${initialValue} y ${finalValue}.`,
  };
}

export function calculateRuleOfThree(a: number, b: number, c: number): MathCalculationResult<number> {
  if (Math.abs(a) < 1e-12) throw new Error('El divisor A en regla de tres no puede ser 0.');
  const x = roundTo((b * c) / a, 4);
  return {
    value: x,
    unit: 'unidades equivalentes a B',
    formula: 'x = (B × C) / A',
    inputs: { a, b, c },
    rounding: '4 decimales',
    assumptions: ['Proporcionalidad directa lineal entre magnitudes.'],
    warnings: [],
    modelSelected: 'DirectRuleOfThree',
    modelSelectionReason: 'Relación proporcional directa.',
    precisionKind: 'exact_calculation',
    meaning: `Si ${a} corresponde a ${b}, entonces ${c} corresponde a ${x}.`,
  };
}

export function solveLinearEquation(a: number, b: number, c = 0): MathCalculationResult<number | null> {
  if (Math.abs(a) < 1e-12) {
    const isIdentity = Math.abs(b - c) < 1e-12;
    return {
      value: null,
      unit: 'adimensional',
      formula: 'a·x + b = c',
      inputs: { a, b, c },
      rounding: '4 decimales',
      assumptions: [],
      warnings: [isIdentity ? 'Infinitas soluciones (identidad).' : 'Sin solución real (ecuación inconsistente).'],
      modelSelected: 'LinearEquationSolver',
      modelSelectionReason: 'Ecuación de primer grado.',
      precisionKind: 'exact_calculation',
      meaning: isIdentity ? 'Cualquier valor real satisface la ecuación.' : 'No existe solución real.',
    };
  }
  const x = roundTo((c - b) / a, 4);
  return {
    value: x,
    unit: 'adimensional',
    formula: 'x = (c - b) / a',
    inputs: { a, b, c },
    rounding: '4 decimales',
    assumptions: ['Ecuación lineal en una variable real.'],
    warnings: [],
    modelSelected: 'LinearEquationSolver',
    modelSelectionReason: 'Despeje algebraico exacto de ecuación lineal.',
    precisionKind: 'exact_calculation',
    meaning: `La solución exacta de ${a}x + (${b}) = ${c} es x = ${x}.`,
  };
}

export function solveQuadraticEquation(
  a: number,
  b: number,
  c: number
): MathCalculationResult<{ discriminant: number; roots: number[] }> {
  if (Math.abs(a) < 1e-12) {
    const linear = solveLinearEquation(b, c, 0);
    return {
      value: { discriminant: b * b, roots: linear.value === null ? [] : [linear.value] },
      unit: 'adimensional',
      formula: 'b·x + c = 0 (caso degenerado a = 0)',
      inputs: { a, b, c },
      rounding: '4 decimales',
      assumptions: ['Al ser a = 0, la ecuación se reduce a lineal.'],
      warnings: [],
      modelSelected: 'QuadraticSolver',
      modelSelectionReason: 'Reducción a ecuación lineal.',
      precisionKind: 'exact_calculation',
      meaning: linear.meaning,
    };
  }

  const discriminant = roundTo(b * b - 4 * a * c, 6);
  if (discriminant < 0) {
    return {
      value: { discriminant, roots: [] },
      unit: 'adimensional',
      formula: 'x = (-b ± √(b² - 4ac)) / (2a)',
      inputs: { a, b, c },
      rounding: '4 decimales',
      assumptions: ['Resolución en el conjunto de los números reales.'],
      warnings: ['Discriminante negativo: no existen raíces reales (solo complejas conjugadas).'],
      modelSelected: 'QuadraticSolver',
      modelSelectionReason: 'Fórmula general de segundo grado.',
      precisionKind: 'exact_calculation',
      meaning: `El discriminante Δ = ${discriminant} < 0; no tiene raíces reales.`,
    };
  }

  const sqrtD = Math.sqrt(discriminant);
  const x1 = roundTo((-b + sqrtD) / (2 * a), 4);
  const x2 = roundTo((-b - sqrtD) / (2 * a), 4);
  const roots = Math.abs(x1 - x2) < 1e-9 ? [x1] : [x1, x2];

  return {
    value: { discriminant, roots },
    unit: 'adimensional',
    formula: 'x = (-b ± √(b² - 4ac)) / (2a)',
    inputs: { a, b, c },
    rounding: '4 decimales',
    assumptions: ['Coeficientes reales con a ≠ 0.'],
    warnings: [],
    modelSelected: 'QuadraticSolver',
    modelSelectionReason: 'Fórmula cuadrática exacta.',
    precisionKind: 'exact_calculation',
    meaning:
      roots.length === 1
        ? `Raíz real doble: x = ${roots[0]} (Δ = 0).`
        : `Raíces reales: x₁ = ${roots[0]} y x₂ = ${roots[1]} (Δ = ${discriminant}).`,
  };
}

export function solveLinearSystem(
  matrixA: number[][],
  vectorB: number[]
): MathCalculationResult<number[] | null> {
  const n = vectorB.length;
  if (n === 0 || matrixA.length !== n || matrixA.some((row) => row.length !== n)) {
    throw new Error('Matriz A y vector b deben tener dimensiones cuadradas compatibles.');
  }

  const aug = matrixA.map((row, i) => [...row, vectorB[i]]);

  for (let col = 0; col < n; col += 1) {
    let pivotRow = col;
    for (let row = col + 1; row < n; row += 1) {
      if (Math.abs(aug[row][col]) > Math.abs(aug[pivotRow][col])) {
        pivotRow = row;
      }
    }
    if (Math.abs(aug[pivotRow][col]) < 1e-12) {
      return {
        value: null,
        unit: 'vector solución',
        formula: 'A · x = b (eliminación gaussiana con pivoteo parcial)',
        inputs: { dimension: n },
        rounding: '4 decimales',
        assumptions: [],
        warnings: ['Sistema singular o mal condicionado: sin solución única.'],
        modelSelected: 'GaussianEliminationPartialPivot',
        modelSelectionReason: 'Resolución exacta de sistemas lineales NxN.',
        precisionKind: 'exact_calculation',
        meaning: 'La matriz es singular; el sistema no tiene solución única.',
      };
    }
    [aug[col], aug[pivotRow]] = [aug[pivotRow], aug[col]];

    for (let row = col + 1; row < n; row += 1) {
      const factor = aug[row][col] / aug[col][col];
      for (let j = col; j <= n; j += 1) {
        aug[row][j] -= factor * aug[col][j];
      }
    }
  }

  const x = new Array<number>(n).fill(0);
  for (let i = n - 1; i >= 0; i -= 1) {
    let sum = aug[i][n];
    for (let j = i + 1; j < n; j += 1) {
      sum -= aug[i][j] * x[j];
    }
    x[i] = roundTo(sum / aug[i][i], 4);
  }

  return {
    value: x,
    unit: 'vector solución',
    formula: 'A · x = b (eliminación gaussiana con pivoteo parcial)',
    inputs: { dimension: n },
    rounding: '4 decimales',
    assumptions: ['Sistema lineal determinado de dimensión N×N.'],
    warnings: [],
    modelSelected: 'GaussianEliminationPartialPivot',
    modelSelectionReason: 'Estabilidad numérica mediante pivoteo parcial.',
    precisionKind: 'exact_calculation',
    meaning: `Solución única del sistema ${n}×${n}: [${x.join(', ')}].`,
  };
}

export function calculateDescriptiveStats(values: number[]): MathCalculationResult<DescriptiveStatsValue> {
  const clean = values.filter((v) => Number.isFinite(v));
  if (clean.length === 0) {
    return {
      value: {
        count: 0,
        mean: 0,
        median: 0,
        min: 0,
        max: 0,
        range: 0,
        varianceSample: 0,
        stdDevSample: 0,
        coefficientOfVariationPct: null,
      },
      unit: 'unidades de serie',
      formula: 'μ = Σx/n, s = √(Σ(x-μ)²/(n-1))',
      inputs: { valuesCount: 0 },
      rounding: '3 decimales',
      assumptions: [],
      warnings: ['No se aportaron datos numéricos válidos.'],
      modelSelected: 'SampleDescriptiveStatistics',
      modelSelectionReason: 'Resumen estadístico muestral.',
      precisionKind: 'insufficient_data',
      meaning: 'Datos insuficientes para calcular estadísticas descriptivas.',
    };
  }

  const sorted = [...clean].sort((a, b) => a - b);
  const count = sorted.length;
  const mean = sorted.reduce((acc, v) => acc + v, 0) / count;
  const mid = Math.floor(count / 2);
  const median = count % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
  const min = sorted[0];
  const max = sorted[count - 1];
  const varianceSample =
    count > 1 ? sorted.reduce((acc, v) => acc + (v - mean) ** 2, 0) / (count - 1) : 0;
  const stdDevSample = Math.sqrt(varianceSample);
  const cv = Math.abs(mean) > 1e-9 ? roundTo((stdDevSample / Math.abs(mean)) * 100, 2) : null;

  const value: DescriptiveStatsValue = {
    count,
    mean: roundTo(mean, 3),
    median: roundTo(median, 3),
    min: roundTo(min, 3),
    max: roundTo(max, 3),
    range: roundTo(max - min, 3),
    varianceSample: roundTo(varianceSample, 4),
    stdDevSample: roundTo(stdDevSample, 3),
    coefficientOfVariationPct: cv,
  };

  return {
    value,
    unit: 'unidades de serie',
    formula: 'μ = Σx / n; s = √(Σ(x - μ)² / (n - 1))',
    inputs: { count, sample: clean },
    rounding: '3 decimales',
    assumptions: ['Se utiliza varianza muestral (n - 1) para estimar dispersión real de sesiones.'],
    warnings: count < 3 ? ['Muestra pequeña (n < 3): la desviación estándar tiene baja estabilidad.'] : [],
    modelSelected: 'SampleDescriptiveStatistics',
    modelSelectionReason: 'Estadística descriptiva estándar para series deportivas.',
    precisionKind: 'exact_calculation',
    meaning: `Media ${value.mean}, mediana ${value.median}, DE ${value.stdDevSample} (rango ${value.min}–${value.max}).`,
  };
}

function erfApprox(x: number): number {
  const sign = x >= 0 ? 1 : -1;
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const y =
    1 -
    (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t) *
      Math.exp(-ax * ax);
  return sign * y;
}

export function calculateNormalZScore(
  value: number,
  mean: number,
  stdDev: number
): MathCalculationResult<{ zScore: number; cumulativeProbabilityPct: number }> {
  if (stdDev <= 0) throw new Error('La desviación estándar debe ser mayor que cero.');
  const z = (value - mean) / stdDev;
  const cdf = 0.5 * (1 + erfApprox(z / Math.SQRT2));
  return {
    value: { zScore: roundTo(z, 3), cumulativeProbabilityPct: roundTo(cdf * 100, 2) },
    unit: 'z / percentil %',
    formula: 'z = (x - μ) / σ; Φ(z) = 0.5 · (1 + erf(z / √2))',
    inputs: { value, mean, stdDev },
    rounding: '3 decimales (z), 2 decimales (%)',
    assumptions: ['Supone distribución aproximadamente normal alrededor de la media histórica.'],
    warnings: [],
    modelSelected: 'NormalZScoreAbramowitzStegun',
    modelSelectionReason: 'Permite detectar caídas anómalas o picos estadísticamente relevantes respecto al historial.',
    precisionKind: 'exact_calculation',
    meaning: `z = ${roundTo(z, 2)} (percentil aproximado ${roundTo(cdf * 100, 1)}%).`,
  };
}

export function calculateLinearRegression(
  points: Array<{ x: number; y: number }>
): MathCalculationResult<LinearRegressionValue> {
  const clean = points.filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
  if (clean.length < 2) {
    return {
      value: { slope: 0, intercept: 0, rSquared: 0, pearsonR: 0, predictedNext: 0 },
      unit: 'unidades Y por unidad X',
      formula: 'y = m·x + b (Mínimos Cuadrados Ordinarios)',
      inputs: { pointsCount: clean.length },
      rounding: '4 decimales',
      assumptions: [],
      warnings: ['Se requieren al menos 2 puntos para ajustar una regresión lineal.'],
      modelSelected: 'OrdinaryLeastSquares',
      modelSelectionReason: 'Tendencia lineal mínima.',
      precisionKind: 'insufficient_data',
      meaning: 'Datos insuficientes para estimar tendencia lineal.',
    };
  }

  const n = clean.length;
  const sumX = clean.reduce((acc, p) => acc + p.x, 0);
  const sumY = clean.reduce((acc, p) => acc + p.y, 0);
  const meanX = sumX / n;
  const meanY = sumY / n;

  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  for (const p of clean) {
    const dx = p.x - meanX;
    const dy = p.y - meanY;
    sxx += dx * dx;
    syy += dy * dy;
    sxy += dx * dy;
  }

  const slope = sxx > 1e-12 ? sxy / sxx : 0;
  const intercept = meanY - slope * meanX;
  const pearsonR = sxx > 1e-12 && syy > 1e-12 ? sxy / Math.sqrt(sxx * syy) : 0;
  const rSquared = pearsonR * pearsonR;
  const nextX = clean[n - 1].x + (n > 1 ? Math.max(1, clean[n - 1].x - clean[n - 2].x) : 1);
  const predictedNext = slope * nextX + intercept;

  return {
    value: {
      slope: roundTo(slope, 4),
      intercept: roundTo(intercept, 4),
      rSquared: roundTo(rSquared, 4),
      pearsonR: roundTo(pearsonR, 4),
      predictedNext: roundTo(predictedNext, 3),
    },
    unit: 'ΔY / ΔX',
    formula: 'm = Σ(x-x̄)(y-ȳ) / Σ(x-x̄)²; b = ȳ - m·x̄; r = Sxy / √(Sxx·Syy)',
    inputs: { pointsCount: n },
    rounding: '4 decimales',
    assumptions: ['Asume relación localmente lineal en la ventana analizada; toda proyección futura es estimación, no resultado observado.'],
    warnings: n < 4 ? ['Menos de 4 observaciones: R² y pendiente pueden ser sensibles a un solo valor atípico.'] : [],
    modelSelected: 'OrdinaryLeastSquares',
    modelSelectionReason: 'Regresión lineal ordinaria para evaluar tasa real de progresión y correlación.',
    precisionKind: 'exact_calculation',
    meaning: `Pendiente ${roundTo(slope, 3)} por unidad de tiempo (r = ${roundTo(pearsonR, 2)}, R² = ${roundTo(rSquared, 2)}).`,
  };
}

export function numericalDerivative(
  fn: (x: number) => number,
  x: number,
  h = 1e-5
): MathCalculationResult<number> {
  const deriv = roundTo((fn(x + h) - fn(x - h)) / (2 * h), 5);
  return {
    value: deriv,
    unit: 'tasa instantánea dy/dx',
    formula: "f'(x) ≈ (f(x + h) - f(x - h)) / (2h)",
    inputs: { x, h },
    rounding: '5 decimales',
    assumptions: ['Función suave derivable en un entorno de x.'],
    warnings: [],
    modelSelected: 'CentralDifferenceDerivative',
    modelSelectionReason: 'Error de truncamiento O(h²) superior a diferencias adelantadas.',
    precisionKind: 'exact_calculation',
    meaning: `Derivada numérica en x = ${x}: ${deriv}.`,
  };
}

export function numericalIntegralSimpson(
  fn: (x: number) => number,
  a: number,
  b: number,
  steps = 100
): MathCalculationResult<number> {
  const n = Math.max(2, steps % 2 === 0 ? steps : steps + 1);
  const h = (b - a) / n;
  let sum = fn(a) + fn(b);
  for (let i = 1; i < n; i += 1) {
    sum += (i % 2 === 0 ? 2 : 4) * fn(a + i * h);
  }
  const area = roundTo((h / 3) * sum, 5);
  return {
    value: area,
    unit: 'área bajo la curva',
    formula: '∫[a,b] f(x)dx ≈ (h/3)[f(x₀) + 4Σf(x_impar) + 2Σf(x_par) + f(xₙ)]',
    inputs: { a, b, steps: n },
    rounding: '5 decimales',
    assumptions: ['Función continua integrable en [a, b].'],
    warnings: [],
    modelSelected: 'CompositeSimpsonsRule',
    modelSelectionReason: 'Alta precisión O(h⁴) para trabajo mecánico e impulsos acumulados.',
    precisionKind: 'exact_calculation',
    meaning: `Integral definida en [${a}, ${b}] = ${area}.`,
  };
}

export function goldenSectionOptimize(
  fn: (x: number) => number,
  a: number,
  b: number,
  mode: 'min' | 'max' = 'max',
  tolerance = 1e-5
): MathCalculationResult<{ x: number; fx: number }> {
  const phi = (1 + Math.sqrt(5)) / 2;
  let low = Math.min(a, b);
  let high = Math.max(a, b);
  let c = high - (high - low) / phi;
  let d = low + (high - low) / phi;

  let iterations = 0;
  while (Math.abs(high - low) > tolerance && iterations < 200) {
    const fc = fn(c);
    const fd = fn(d);
    const pickLeft = mode === 'min' ? fc < fd : fc > fd;
    if (pickLeft) {
      high = d;
      d = c;
      c = high - (high - low) / phi;
    } else {
      low = c;
      c = d;
      d = low + (high - low) / phi;
    }
    iterations += 1;
  }

  const xOpt = roundTo((low + high) / 2, 4);
  const fxOpt = roundTo(fn(xOpt), 4);
  return {
    value: { x: xOpt, fx: fxOpt },
    unit: 'óptimo (x, f(x))',
    formula: 'Búsqueda de sección áurea (φ = (1+√5)/2)',
    inputs: { a, b, mode, tolerance },
    rounding: '4 decimales',
    assumptions: ['Función unimodal en el intervalo [a, b].'],
    warnings: [],
    modelSelected: 'GoldenSectionSearch',
    modelSelectionReason: 'Optimización libre de derivadas para encontrar cargas o ángulos óptimos.',
    precisionKind: 'exact_calculation',
    meaning: `Óptimo (${mode}) en x = ${xOpt} con f(x) = ${fxOpt}.`,
  };
}

export function calculateEWMA(values: number[], alpha = 0.25): MathCalculationResult<number[]> {
  const clean = values.filter((v) => Number.isFinite(v));
  if (clean.length === 0) {
    return {
      value: [],
      unit: 'serie suavizada',
      formula: 'EWMA_t = α · x_t + (1 - α) · EWMA_{t-1}',
      inputs: { alpha },
      rounding: '3 decimales',
      assumptions: [],
      warnings: ['Serie vacía.'],
      modelSelected: 'EWMA',
      modelSelectionReason: 'Suavizado exponencial ponderado para series temporales de carga.',
      precisionKind: 'insufficient_data',
      meaning: 'No hay puntos suficientes para suavizar la serie.',
    };
  }
  const safeAlpha = Math.max(0.01, Math.min(1, alpha));
  const series: number[] = [roundTo(clean[0], 3)];
  let prev = clean[0];
  for (let i = 1; i < clean.length; i += 1) {
    prev = safeAlpha * clean[i] + (1 - safeAlpha) * prev;
    series.push(roundTo(prev, 3));
  }
  return {
    value: series,
    unit: 'serie suavizada',
    formula: 'EWMA_t = α · x_t + (1 - α) · EWMA_{t-1}',
    inputs: { alpha: safeAlpha, pointsCount: clean.length },
    rounding: '3 decimales',
    assumptions: ['Pondera más las sesiones recientes mediante decaimiento exponencial.'],
    warnings: [],
    modelSelected: 'EWMA',
    modelSelectionReason: 'Reduce ruido diario en carga de entrenamiento y rendimiento.',
    precisionKind: 'exact_calculation',
    meaning: `Último valor suavizado EWMA: ${series[series.length - 1]}.`,
  };
}

export function calculateWorkAndPower(input: {
  massKg: number;
  verticalDisplacementMeters: number;
  reps?: number;
  durationSeconds?: number;
}): MathCalculationResult<{ forceN: number; workJ: number; powerW: number | null }> {
  const reps = Math.max(1, input.reps ?? 1);
  const forceN = roundTo(input.massKg * GRAVITY_MS2, 2);
  const workJ = roundTo(forceN * input.verticalDisplacementMeters * reps, 2);
  const powerW =
    input.durationSeconds && input.durationSeconds > 0
      ? roundTo(workJ / input.durationSeconds, 2)
      : null;

  return {
    value: { forceN, workJ, powerW },
    unit: powerW !== null ? 'J / W' : 'J',
    formula: 'F = m·g; W = F·d·reps; P = W / t',
    inputs: {
      massKg: input.massKg,
      verticalDisplacementMeters: input.verticalDisplacementMeters,
      reps,
      durationSeconds: input.durationSeconds,
    },
    rounding: '2 decimales',
    assumptions: [
      `g = ${GRAVITY_MS2} m/s²; considera únicamente trabajo gravitatorio concéntrico vertical.`,
      'No contabiliza trabajo interno de segmentos ni pérdidas metabólicas.',
    ],
    warnings: [],
    modelSelected: 'ClassicalMechanicalWorkPower',
    modelSelectionReason: 'Física mecánica clásica aplicada a levantamientos verticales.',
    precisionKind: 'exact_calculation',
    meaning:
      powerW !== null
        ? `Trabajo mecánico vertical: ${workJ} J; potencia media: ${powerW} W.`
        : `Trabajo mecánico vertical: ${workJ} J (fuerza ${forceN} N).`,
  };
}

export function calculateLeverTorque(input: {
  forceOrMassKg: number;
  isMassKg?: boolean;
  leverArmMeters: number;
  angleDeg?: number;
}): MathCalculationResult<number> {
  const forceN = input.isMassKg === false ? input.forceOrMassKg : input.forceOrMassKg * GRAVITY_MS2;
  const angleDeg = input.angleDeg ?? 90;
  const rad = (angleDeg * Math.PI) / 180;
  const torque = roundTo(forceN * input.leverArmMeters * Math.abs(Math.sin(rad)), 2);
  return {
    value: torque,
    unit: 'N·m',
    formula: 'τ = F · r · |sin(θ)|',
    inputs: {
      forceN: roundTo(forceN, 2),
      leverArmMeters: input.leverArmMeters,
      angleDeg,
    },
    rounding: '2 decimales',
    assumptions: ['Equilibrio estático de cuerpo rígido.'],
    warnings: [],
    modelSelected: 'RigidBodyStaticTorque',
    modelSelectionReason: 'Cálculo exacto de momento de fuerza en palancas.',
    precisionKind: 'exact_calculation',
    meaning: `Torque resultante: ${torque} N·m con brazo ${input.leverArmMeters} m a ${angleDeg}°.`,
  };
}
