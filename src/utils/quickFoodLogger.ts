import {
  ALBA_FOOD_CATALOG,
  catalogEntryToFoodCandidate,
  findPreparationVariantsForFood,
  getCatalogFoodByName,
  searchAlbaCatalogEntries,
  type CatalogFoodEntry,
} from '../../shared/foodCatalog';
import {
  scalePer100gMacros,
  sumFoodItemMacros,
  type DailyNutritionTotals,
} from '../../shared/nutritionShared';
import type { FoodNutritionItem, MealSlotType, NutritionLog } from '../types';
import type { StagedFoodRow } from '../components/nutrition/FoodBreakdownChevronList';
import {
  resolveHouseholdUnitGrams,
  type HouseholdUnitKey,
} from './householdPortions';

export interface SavedMealTemplateLike {
  id: string;
  title: string;
  defaultSlot: MealSlotType;
  items: FoodNutritionItem[];
  totalCalories: number;
  totalProteinG: number;
  totalCarbsG: number;
  totalFatG: number;
  createdAtIso?: string;
}

export type PhotoHiddenIngredientKey =
  | 'aceite'
  | 'mantequilla'
  | 'salsa'
  | 'queso'
  | 'ninguno';

export interface PhotoHiddenIngredientChip {
  key: PhotoHiddenIngredientKey;
  label: string;
  portionHint?: string;
  defaultGrams?: number;
  catalogFoodName?: string;
}

export const PHOTO_HIDDEN_INGREDIENT_CHIPS: readonly PhotoHiddenIngredientChip[] = [
  {
    key: 'aceite',
    label: 'Aceite',
    portionHint: '1 cda · 14 g aprox.',
    defaultGrams: 14,
    catalogFoodName: 'Aceite de oliva',
  },
  {
    key: 'mantequilla',
    label: 'Mantequilla',
    portionHint: '1 cda · 12 g aprox.',
    defaultGrams: 12,
    catalogFoodName: 'Mantequilla',
  },
  {
    key: 'salsa',
    label: 'Salsa',
    portionHint: '2 cdas · 30 g aprox.',
    defaultGrams: 30,
    catalogFoodName: 'Salsa guasacaca / criolla casera (aprox.)',
  },
  {
    key: 'queso',
    label: 'Queso',
    portionHint: '1 porción · 30 g aprox.',
    defaultGrams: 30,
    catalogFoodName: 'Queso blanco venezolano / duro (aprox.)',
  },
  {
    key: 'ninguno',
    label: 'Ninguno',
  },
];

export interface ParsedFoodMatch {
  segment: string;
  entry: CatalogFoodEntry;
  quantity: number;
  unitKey: HouseholdUnitKey | 'gramos';
  portionLabel: string;
  grams: number;
  isApproximate: boolean;
}

export interface NaturalPhraseParseResult {
  originalQuery: string;
  items: ParsedFoodMatch[];
  unmatchedSegments: string[];
  fallbackToSearch: boolean;
}

export interface PreviousDayCopySummary {
  sourceDateKey: string;
  isYesterday: boolean;
  entries: NutritionLog[];
  totals: DailyNutritionTotals;
}

export interface RecentSlotMealItem {
  id: string;
  title: string;
  slot: MealSlotType;
  lastDateKey: string;
  items: FoodNutritionItem[];
  totals: DailyNutritionTotals;
}

const NUMBER_WORDS: Record<string, number> = {
  un: 1,
  una: 1,
  uno: 1,
  dos: 2,
  tres: 3,
  cuatro: 4,
  cinco: 5,
  seis: 6,
  siete: 7,
  ocho: 8,
  nueve: 9,
  diez: 10,
  medio: 0.5,
  media: 0.5,
  cuarto: 0.25,
};

const STOP_WORDS = new Set([
  'de',
  'del',
  'la',
  'el',
  'los',
  'las',
  'un',
  'una',
  'unos',
  'unas',
  'con',
  'sin',
  'en',
  'al',
  'a',
  'y',
  'e',
  'mas',
  'para',
  'por',
  'mi',
  'me',
  'comi',
  'comimos',
  'desayune',
  'almorce',
  'cene',
  'tome',
  'hoy',
]);

function normalizeText(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function makeQuickRowId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function catalogEntryToStagedFoodRow(
  entry: CatalogFoodEntry,
  grams: number,
  options?: {
    selectionReason?: string;
    idPrefix?: string;
  }
): StagedFoodRow {
  const safeGrams = Math.max(1, Math.min(5000, Math.round(grams)));
  const candidate = catalogEntryToFoodCandidate(entry);
  const scaled = scalePer100gMacros(candidate.per100g, safeGrams);
  const prepAlts = findPreparationVariantsForFood(entry, 5);

  return {
    id: makeQuickRowId(options?.idPrefix || 'quick'),
    name: entry.name,
    category: entry.category,
    grams: safeGrams,
    source: 'alba_catalog',
    confidence: 'alta',
    smallPortionNote: entry.smallPortionNote,
    selectionReason:
      options?.selectionReason ||
      (entry.isApproximate
        ? 'Catálogo Alba (valores aprox. · editable)'
        : 'Catálogo nutricional Alba'),
    cookingMethod: entry.primaryCookingMethod ?? null,
    preparationContext: entry.preparationContext ?? null,
    preparationAmbiguous: false,
    preparationAlternatives: prepAlts,
    variantGroup: entry.variantGroup,
    confirmedByUser: true,
    per100gDb: {
      source: 'alba_catalog',
      ...candidate.per100g,
    },
    ...scaled,
  };
}

export function buildHiddenIngredientStagedRow(
  key: Exclude<PhotoHiddenIngredientKey, 'ninguno'>
): StagedFoodRow | null {
  const chip = PHOTO_HIDDEN_INGREDIENT_CHIPS.find((c) => c.key === key);
  if (!chip || !chip.catalogFoodName) return null;

  const exact =
    getCatalogFoodByName(chip.catalogFoodName) ||
    searchAlbaCatalogEntries(chip.label, { limit: 1 })[0] ||
    ALBA_FOOD_CATALOG.find((item) => normalizeText(item.name).includes(chip.key));

  if (!exact) return null;

  return catalogEntryToStagedFoodRow(exact, chip.defaultGrams || 15, {
    idPrefix: `hidden_${key}`,
    selectionReason: `Ingrediente añadido tras foto (${chip.portionHint || 'porción aprox.'})`,
  });
}

interface ExtractedQuantityAndUnit {
  quantity: number;
  explicitUnit: HouseholdUnitKey | 'gramos' | null;
  explicitGrams: number | null;
  remainingFoodQuery: string;
}

const HOUSEHOLD_UNIT_PATTERNS: Array<{ pattern: RegExp; unitKey: HouseholdUnitKey }> = [
  { pattern: /^(cucharaditas?|cdtas?|cdta\.?)\b/i, unitKey: 'cucharadita' },
  { pattern: /^(cucharadas?|cdas?|cda\.?)\b/i, unitKey: 'cucharada' },
  { pattern: /^(cucharones?|cucharon)\b/i, unitKey: 'cucharon' },
  { pattern: /^(tazas?|tz\.?)\b/i, unitKey: 'taza' },
  { pattern: /^(punados?|puñados?|punado|puñado)\b/i, unitKey: 'punado' },
  { pattern: /^(vasos?)\b/i, unitKey: 'vaso' },
  { pattern: /^(rebanadas?|lonjas?|lonchas?|rodajas?|porciones?|porcion)\b/i, unitKey: 'rebanada' },
  { pattern: /^(tajadas?)\b/i, unitKey: 'tajada' },
  { pattern: /^(platos?)\b/i, unitKey: 'plato' },
  { pattern: /^(unidades?|unidad|piezas?|pieza|trozos?|trozo)\b/i, unitKey: 'unidad' },
];

function extractQuantityAndUnit(segment: string): ExtractedQuantityAndUnit {
  let working = normalizeText(segment);
  // Strip casual leading filler verbs ("comi", "desayune", "tome", "me comi")
  working = working.replace(
    /^(me\s+)?(comi|comimos|desayune|almorce|cene|tome|tomamos|quiero|anadir|agregar|registrar)\s+/i,
    ''
  );

  // Check explicit weight/volume directly attached or separated: "200g de pollo", "150 gr arroz", "250 ml leche"
  const directWeightMatch = working.match(
    /^(\d+(?:[.,]\d+)?)\s*(kg|g|gr|grs|gramos?|ml|cc|oz|onzas?)\b(?:\s+de\b)?\s*(.*)$/i
  );
  if (directWeightMatch) {
    const rawVal = Number(directWeightMatch[1].replace(',', '.'));
    const unitRaw = directWeightMatch[2].toLowerCase();
    const rest = (directWeightMatch[3] || '').trim();
    let grams = rawVal;
    if (unitRaw === 'kg') grams = rawVal * 1000;
    else if (unitRaw === 'oz' || unitRaw.startsWith('onza')) grams = rawVal * 28.35;
    return {
      quantity: rawVal,
      explicitUnit: 'gramos',
      explicitGrams: Math.max(1, Math.round(grams)),
      remainingFoodQuery: rest,
    };
  }

  let quantity = 1;
  let foundQty = false;

  // Check leading fraction like "1/2" or "3/4"
  const fractionMatch = working.match(/^(\d+)\s*\/\s*(\d+)\s+(.*)$/);
  if (fractionMatch && Number(fractionMatch[2]) > 0) {
    quantity = Number(fractionMatch[1]) / Number(fractionMatch[2]);
    working = fractionMatch[3].trim();
    foundQty = true;
  }

  // Check leading numeric value: "2 arepas", "1.5 tazas"
  if (!foundQty) {
    const numMatch = working.match(/^(\d+(?:[.,]\d+)?)\s+(.*)$/);
    if (numMatch) {
      quantity = Number(numMatch[1].replace(',', '.'));
      working = numMatch[2].trim();
      foundQty = true;
    }
  }

  // Check "un par de ..."
  if (!foundQty) {
    const pairMatch = working.match(/^(?:un\s+)?par\s+de\s+(.*)$/);
    if (pairMatch) {
      quantity = 2;
      working = pairMatch[1].trim();
      foundQty = true;
    }
  }

  // Check leading Spanish number word: "dos arepas", "un jugo", "medio platano"
  if (!foundQty) {
    const wordMatch = working.match(/^([a-z]+)\s+(.*)$/);
    if (wordMatch && Object.prototype.hasOwnProperty.call(NUMBER_WORDS, wordMatch[1])) {
      quantity = NUMBER_WORDS[wordMatch[1]];
      working = wordMatch[2].trim();
      foundQty = true;
    }
  }

  // Check explicit household unit after quantity: "taza de arroz", "cucharon de caraotas"
  let explicitUnit: HouseholdUnitKey | null = null;
  for (const { pattern, unitKey } of HOUSEHOLD_UNIT_PATTERNS) {
    const m = working.match(pattern);
    if (m) {
      explicitUnit = unitKey;
      working = working.slice(m[0].length).trim().replace(/^de\s+/i, '').trim();
      break;
    }
  }

  // Strip trailing explicit grams e.g. "pechuga de pollo 180g"
  let explicitGrams: number | null = null;
  const trailingWeight = working.match(
    /^(.*?)\s+(\d+(?:[.,]\d+)?)\s*(kg|g|gr|grs|gramos?|ml|cc|oz|onzas?)$/i
  );
  if (trailingWeight && trailingWeight[1].trim()) {
    const rawVal = Number(trailingWeight[2].replace(',', '.'));
    const unitRaw = trailingWeight[3].toLowerCase();
    let grams = rawVal;
    if (unitRaw === 'kg') grams = rawVal * 1000;
    else if (unitRaw === 'oz' || unitRaw.startsWith('onza')) grams = rawVal * 28.35;
    explicitGrams = Math.max(1, Math.round(grams));
    explicitUnit = null;
    working = trailingWeight[1].trim();
  }

  // Handle "tajadas" when food noun itself implies unit ("3 tajadas" with empty rest -> tajadas de platano)
  if (!working && explicitUnit === 'tajada') {
    working = 'tajadas de platano maduro';
  }

  return {
    quantity: Number.isFinite(quantity) && quantity > 0 ? quantity : 1,
    explicitUnit: explicitGrams ? 'gramos' : explicitUnit,
    explicitGrams,
    remainingFoodQuery: working,
  };
}

function meaningfulTokens(text: string): string[] {
  return normalizeText(text)
    .split(/\s+/)
    .map((token) => {
      if (token.length > 4 && token.endsWith('es') && !token.endsWith('tes')) {
        return token.slice(0, -1);
      }
      if (token.length > 3 && token.endsWith('s')) {
        return token.slice(0, -1);
      }
      return token;
    })
    .filter((token) => token.length >= 2 && !STOP_WORDS.has(token));
}

function findBestCatalogMatchForQuery(query: string): CatalogFoodEntry | null {
  const cleaned = normalizeText(query);
  if (!cleaned) return null;

  const queryTokens = meaningfulTokens(cleaned);
  if (queryTokens.length === 0) return null;

  const candidates = searchAlbaCatalogEntries(cleaned, { limit: 8 });
  if (candidates.length === 0) return null;

  // Verify real lexical overlap so gibberish like "xyz123 inventado" never matches randomly
  for (const candidate of candidates) {
    const idx = candidate.searchIndex;
    const overlapCount = queryTokens.filter((token) => idx.includes(token)).length;
    if (overlapCount === 0) continue;

    // For multi-word queries, prefer candidate matching majority of tokens
    if (queryTokens.length >= 2 && overlapCount < Math.ceil(queryTokens.length * 0.5)) {
      continue;
    }
    return candidate;
  }

  return null;
}

function inferImplicitUnitKey(foodQuery: string, entry: CatalogFoodEntry): HouseholdUnitKey {
  const norm = normalizeText(`${foodQuery} ${entry.name}`);
  if (norm.includes('arepa')) return 'arepa';
  if (norm.includes('cachapa')) return 'cachapa';
  if (norm.includes('pabellon')) return 'plato';
  if (norm.includes('jugo') || norm.includes('papelon') || norm.includes('leche') || norm.includes('refresco')) {
    return 'vaso';
  }
  if (norm.includes('caraota') || norm.includes('frijol') || norm.includes('lenteja') || norm.includes('garbanzo')) {
    return 'cucharon';
  }
  if (norm.includes('arroz') || norm.includes('avena') || norm.includes('pasta')) {
    return 'taza';
  }
  if (norm.includes('almendra') || norm.includes('nuez') || norm.includes('mani') || norm.includes('frutos secos')) {
    return 'punado';
  }
  if (norm.includes('aceite') || norm.includes('mantequilla') || norm.includes('salsa') || norm.includes('mayonesa')) {
    return 'cucharada';
  }
  return 'unidad';
}

function formatPortionLabel(
  quantity: number,
  unitKey: HouseholdUnitKey | 'gramos',
  grams: number,
  resolvedLabel: string
): string {
  if (unitKey === 'gramos') {
    return `${grams} g`;
  }
  const cleanUnit = resolvedLabel.replace(/^1\s+/i, '');
  if (quantity === 0.5) return `½ ${cleanUnit} (${grams} g aprox.)`;
  if (quantity === 0.25) return `¼ ${cleanUnit} (${grams} g aprox.)`;
  if (quantity === 1) return `1 ${cleanUnit} (${grams} g aprox.)`;
  const pluralUnit =
    cleanUnit.endsWith('n') || cleanUnit.endsWith('r')
      ? `${cleanUnit}es`
      : cleanUnit.endsWith('s')
        ? cleanUnit
        : `${cleanUnit}s`;
  return `${quantity} ${pluralUnit} (${grams} g aprox.)`;
}

function parseSingleSegment(segment: string): ParsedFoodMatch[] {
  const extracted = extractQuantityAndUnit(segment);
  const foodQuery = extracted.remainingFoodQuery;
  if (!foodQuery) return [];

  // Check "A con B" composite vs split
  const conMatch = foodQuery.match(/^(.+?)\s+con\s+(.+)$/i);
  if (conMatch) {
    const leftText = conMatch[1].trim();
    const rightText = conMatch[2].trim();
    const directComposite = findBestCatalogMatchForQuery(foodQuery);

    if (directComposite) {
      const leftTokens = meaningfulTokens(leftText);
      const rightTokens = meaningfulTokens(rightText);
      const hasLeft = leftTokens.some((t) => directComposite.searchIndex.includes(t));
      const hasRight = rightTokens.some((t) => directComposite.searchIndex.includes(t));
      if (hasLeft && hasRight) {
        const unitKey: HouseholdUnitKey | 'gramos' =
          extracted.explicitUnit ?? inferImplicitUnitKey(foodQuery, directComposite);
        const resolved =
          unitKey === 'gramos'
            ? { grams: extracted.explicitGrams || 100, label: `${extracted.explicitGrams || 100} g` }
            : resolveHouseholdUnitGrams(unitKey, directComposite.name, directComposite.category);
        const totalGrams =
          unitKey === 'gramos'
            ? Math.max(1, Math.round(extracted.explicitGrams || 100))
            : Math.max(1, Math.round(resolved.grams * extracted.quantity));
        return [
          {
            segment: segment.trim(),
            entry: directComposite,
            quantity: extracted.quantity,
            unitKey,
            portionLabel: formatPortionLabel(extracted.quantity, unitKey, totalGrams, resolved.label),
            grams: totalGrams,
            isApproximate: unitKey !== 'gramos' || directComposite.isApproximate,
          },
        ];
      }
    }

    // Otherwise split into two editable items ("2 arepas con huevos" -> "2 arepas" + "huevos")
    const prefixQty =
      extracted.explicitUnit === 'gramos' && extracted.explicitGrams
        ? `${extracted.explicitGrams}g `
        : extracted.quantity !== 1 || extracted.explicitUnit
          ? `${extracted.quantity} ${extracted.explicitUnit && extracted.explicitUnit !== 'unidad' ? `${extracted.explicitUnit} de ` : ''}`
          : '';
    const leftParsed = parseSingleSegment(`${prefixQty}${leftText}`.trim());
    const rightParsed = parseSingleSegment(rightText);
    if (leftParsed.length > 0 || rightParsed.length > 0) {
      return [...leftParsed, ...rightParsed];
    }
  }

  const matched = findBestCatalogMatchForQuery(foodQuery);
  if (!matched) return [];

  const unitKey: HouseholdUnitKey | 'gramos' =
    extracted.explicitUnit ?? inferImplicitUnitKey(foodQuery, matched);

  const resolved =
    unitKey === 'gramos'
      ? { grams: extracted.explicitGrams || 100, label: `${extracted.explicitGrams || 100} g` }
      : resolveHouseholdUnitGrams(unitKey, matched.name, matched.category);

  const totalGrams =
    unitKey === 'gramos'
      ? Math.max(1, Math.round(extracted.explicitGrams || 100))
      : Math.max(1, Math.round(resolved.grams * extracted.quantity));

  return [
    {
      segment: segment.trim(),
      entry: matched,
      quantity: extracted.quantity,
      unitKey,
      portionLabel: formatPortionLabel(extracted.quantity, unitKey, totalGrams, resolved.label),
      grams: totalGrams,
      isApproximate: unitKey !== 'gramos' || matched.isApproximate,
    },
  ];
}

/**
 * Interpreta una frase natural (escrita o dictada por voz) en español, como:
 * "2 arepas con queso y un jugo de naranja"
 * y devuelve alimentos listos para editar. Si nada coincide, indica fallbackToSearch: true.
 */
export function parseNaturalFoodPhrase(rawText: string): NaturalPhraseParseResult {
  const originalQuery = String(rawText || '').trim();
  if (!originalQuery) {
    return {
      originalQuery: '',
      items: [],
      unmatchedSegments: [],
      fallbackToSearch: false,
    };
  }

  const rawSegments = originalQuery
    .split(/(?:\s*[,;+\n]\s*|\s+\by\b\s+|\s+\be\b\s+|\s+\bm[aá]s\b\s+)/i)
    .map((s) => s.trim())
    .filter(Boolean);

  const items: ParsedFoodMatch[] = [];
  const unmatchedSegments: string[] = [];

  for (const seg of rawSegments) {
    const parsed = parseSingleSegment(seg);
    if (parsed.length > 0) {
      items.push(...parsed);
    } else {
      unmatchedSegments.push(seg);
    }
  }

  return {
    originalQuery,
    items,
    unmatchedSegments,
    fallbackToSearch: items.length === 0,
  };
}

function shiftDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + deltaDays);
  const year = dt.getFullYear();
  const month = String(dt.getMonth() + 1).padStart(2, '0');
  const day = String(dt.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Obtiene las comidas del día anterior (ayer) o del último día previo con registros.
 */
export function getPreviousLoggedDaySummary(
  logs: readonly NutritionLog[],
  todayDateKey: string
): PreviousDayCopySummary | null {
  const pastLogs = logs.filter((log) => log.dateKey && log.dateKey < todayDateKey);
  if (pastLogs.length === 0) return null;

  const yesterdayKey = shiftDateKey(todayDateKey, -1);
  const yesterdayLogs = pastLogs.filter((log) => log.dateKey === yesterdayKey);

  let sourceDateKey = yesterdayKey;
  let entries = yesterdayLogs;
  let isYesterday = true;

  if (entries.length === 0) {
    const sortedKeys = Array.from(new Set(pastLogs.map((l) => l.dateKey))).sort((a, b) =>
      b.localeCompare(a)
    );
    sourceDateKey = sortedKeys[0];
    entries = pastLogs.filter((log) => log.dateKey === sourceDateKey);
    isYesterday = sourceDateKey === yesterdayKey;
  }

  const totals = sumFoodItemMacros(entries.flatMap((entry) => entry.items));
  return {
    sourceDateKey,
    isYesterday,
    entries,
    totals,
  };
}

/**
 * Clona una comida existente hacia una franja y fecha destino con IDs frescos.
 */
export function buildClonedMealItems(
  items: readonly FoodNutritionItem[]
): FoodNutritionItem[] {
  return items.map((item, idx) => ({
    ...item,
    id: makeQuickRowId(`copy_${idx}`),
  }));
}

export function buildClonedNutritionLogPayload(
  sourceLog: NutritionLog,
  targetSlot: MealSlotType,
  targetDateKey: string,
  userId: string
): {
  userId: string;
  dateKey: string;
  mealSlot: MealSlotType;
  dishTitle: string;
  entryMethod: 'manual';
  items: FoodNutritionItem[];
  totals: DailyNutritionTotals;
} {
  const clonedItems = buildClonedMealItems(sourceLog.items);
  return {
    userId,
    dateKey: targetDateKey,
    mealSlot: targetSlot,
    dishTitle: sourceLog.dishTitle || 'Comida copiada',
    entryMethod: 'manual',
    items: clonedItems,
    totals: sumFoodItemMacros(clonedItems),
  };
}

/**
 * Agrupa recientes y favoritos filtrados por franja horaria (desayuno, almuerzo, cena, snack)
 * para repetir comidas habituales con un solo toque.
 */
export function getRecentsAndFavoritesForSlot<T extends SavedMealTemplateLike>(
  logs: readonly NutritionLog[],
  savedMeals: readonly T[],
  slot: MealSlotType,
  maxRecents = 6
): {
  favorites: T[];
  recents: RecentSlotMealItem[];
} {
  const favorites = savedMeals.filter((meal) => meal.defaultSlot === slot);

  const seenFingerprints = new Set<string>();
  const recents: RecentSlotMealItem[] = [];

  const slotLogs = [...logs]
    .filter((log) => log.mealSlot === slot && log.items.length > 0)
    .sort((a, b) => {
      const dateCmp = (b.dateKey || '').localeCompare(a.dateKey || '');
      if (dateCmp !== 0) return dateCmp;
      return String(b.id || '').localeCompare(String(a.id || ''));
    });

  for (const log of slotLogs) {
    const title = (log.dishTitle || log.items.map((i) => i.name).join(', ')).trim();
    const kcal = Math.round(log.totalCalories || 0);
    const fingerprint = `${normalizeText(title)}|${kcal}`;
    if (seenFingerprints.has(fingerprint)) continue;
    seenFingerprints.add(fingerprint);
    recents.push({
      id: log.id,
      title,
      slot: log.mealSlot,
      lastDateKey: log.dateKey,
      items: log.items,
      totals: {
        caloriesKcal: kcal,
        proteinG: Number(log.totalProteinG || 0),
        carbsG: Number(log.totalCarbsG || 0),
        fatG: Number(log.totalFatG || 0),
        fiberG: Number(log.totalFiberG || 0),
        sodiumMg: Number(log.totalSodiumMg || 0),
        sugarsG: Number(log.totalSugarsG || 0),
      },
    });
    if (recents.length >= maxRecents) break;
  }

  return { favorites, recents };
}

/**
 * Convierte items guardados de una comida (favorito o reciente) en filas editables del staging.
 */
export function foodItemsToStagedRows(items: readonly FoodNutritionItem[]): StagedFoodRow[] {
  return items.map((item, idx) => {
    const matched = getCatalogFoodByName(item.name);
    const grams = Math.max(1, Math.round(item.grams || 100));
    const per100gDb = matched
      ? {
          source: 'alba_catalog' as const,
          ...catalogEntryToFoodCandidate(matched).per100g,
        }
      : {
          source: 'alba_catalog' as const,
          caloriesKcal: Math.round(((item.caloriesKcal || 0) * 100) / grams),
          proteinG: Math.round((((item.proteinG || 0) * 100) / grams) * 10) / 10,
          carbsG: Math.round((((item.carbsG || 0) * 100) / grams) * 10) / 10,
          fatG: Math.round((((item.fatG || 0) * 100) / grams) * 10) / 10,
          fiberG:
            item.fiberG === null || item.fiberG === undefined
              ? null
              : Math.round(((item.fiberG * 100) / grams) * 10) / 10,
          sodiumMg: Math.round(((item.sodiumMg || 0) * 100) / grams),
          sugarsG: Math.round((((item.sugarsG || 0) * 100) / grams) * 10) / 10,
        };

    return {
      ...item,
      id: makeQuickRowId(`repeat_${idx}`),
      confirmedByUser: true,
      per100gDb,
      preparationAlternatives: matched ? findPreparationVariantsForFood(matched, 5) : [],
    };
  });
}
