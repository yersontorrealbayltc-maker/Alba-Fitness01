import {
  RAW_ALBA_FOOD_CATALOG_ROWS,
  type RawCatalogFoodTuple,
} from './foodCatalogData.js';
import { RAW_ALBA_MEATS_AND_FAST_FOOD_ROWS } from './foodCatalogMeatsAndFastFoodData.js';
import { RAW_ALBA_VENEZUELAN_FOOD_ROWS } from './foodCatalogVenezuelanData.js';
import {
  COOKING_METHOD_LABELS,
  detectCookingMethodsFromText,
  detectPreparationContextFromText,
  PREPARATION_CONTEXT_LABELS,
  roundOptionalNutritionValue,
  type CookingMethod,
  type PreparationContext,
  type VerifiedFoodCandidate,
} from './nutritionShared.js';
import {
  cookingMethodToPreparationState,
  detectPreparationStateFromText,
  resolveFoodDensityProfile,
} from './portionEstimationEngine.js';

export const ALBA_FOOD_CATALOG_VERSION = '2026.12';

export const ALBA_FOOD_CATALOG_CATEGORIES = [
  'FRUTAS',
  'VERDURAS, HORTALIZAS, TUBÉRCULOS Y RAÍCES',
  'LEGUMBRES Y DERIVADOS',
  'CEREALES, PANES Y DERIVADOS',
  'FRUTOS SECOS Y SEMILLAS',
  'CARNES Y AVES',
  'PESCADOS Y MARISCOS',
  'HUEVOS Y LÁCTEOS',
  'GRASAS Y ACEITES',
  'ESPECIAS Y HIERBAS',
  'ENDULZANTES, SALSAS, DULCES Y BEBIDAS',
  'COMIDAS RÁPIDAS Y CALLEJERAS',
] as const;

export type FoodCatalogCategory = (typeof ALBA_FOOD_CATALOG_CATEGORIES)[number];

export const ALBA_FOOD_CATALOG_DISCLAIMER =
  'Valores orientativos por 100 g de porción comestible (referencia tipo tablas USDA, no medición clínica definitiva). Los macros varían según cocción (pérdida de agua o absorción de aceite), salsas, variedad o marca.';

export const ALBA_FOOD_CATALOG_SPICES_NOTE =
  'Valores expresados por 100 g; en especias y hierbas una porción real habitual es de 1 a 5 g.';

export const ALBA_FOOD_CATALOG_COOKING_NOTE =
  'En carnes, asar u hornear concentra proteína por pérdida de agua y freír/empanizar suma calorías y grasa. En comidas rápidas, la versión casera vs. calle varía según aceite, quesos y salsas.';

export const ALBA_FOOD_CATALOG_LIMITATIONS: readonly string[] = [
  'Base ampliable de alimentos en 12 categorías (incluyendo carnes por método de cocción y comidas rápidas caseras vs. callejeras); no sustituye a un nutricionista ni a una tabla oficial como USDA FoodData Central.',
  'Los valores varían según variedad, madurez, marca, origen y forma de cocción (crudo, vapor, hervido, horno, plancha, salsa o frito/empanizado).',
  'En comidas rápidas (versión casera vs. calle/comercial), las calorías y grasas cambian según tipo de aceite, salsas, quesos y porción.',
  'Carbohidratos incluyen la fibra. En especias, cacao, espirulina y bebidas con alcohol las calorías pueden diferir del cálculo 4/4/9.',
  'En especias y hierbas las cifras corresponden a 100 g, aunque la porción real de consumo suele ser de 1 a 5 g.',
  'Los campos sin dato disponible (n/d), como la fibra del tempeh, se conservan como no disponibles en lugar de rellenarse con un 0 falso.',
];

export interface CatalogFoodEntry {
  id: string;
  normalizedKey: string;
  category: FoodCatalogCategory;
  name: string;
  kcal100g: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  /** null cuando el dato es n/d / no disponible (ej. Tempeh). Nunca 0 inventado. */
  fiberG: number | null;
  isApproximate: boolean;
  smallPortionCategory: boolean;
  defaultServingGrams: number;
  servingLabel: string;
  smallPortionNote?: string;
  cookingMethods: readonly CookingMethod[];
  primaryCookingMethod?: CookingMethod;
  preparationContext?: PreparationContext;
  variantGroup?: string;
  searchAliases: readonly string[];
  searchIndex: string;
}

export interface FoodCatalogCategoryMeta {
  id: FoodCatalogCategory;
  shortLabel: string;
  count: number;
  smallPortionCategory: boolean;
  note?: string;
}

const CATEGORY_SHORT_LABELS: Record<FoodCatalogCategory, string> = {
  FRUTAS: 'Frutas',
  'VERDURAS, HORTALIZAS, TUBÉRCULOS Y RAÍCES': 'Verduras y raíces',
  'LEGUMBRES Y DERIVADOS': 'Legumbres',
  'CEREALES, PANES Y DERIVADOS': 'Cereales y panes',
  'FRUTOS SECOS Y SEMILLAS': 'Frutos secos y semillas',
  'CARNES Y AVES': 'Carnes y aves',
  'PESCADOS Y MARISCOS': 'Pescados y mariscos',
  'HUEVOS Y LÁCTEOS': 'Huevos y lácteos',
  'GRASAS Y ACEITES': 'Grasas y aceites',
  'ESPECIAS Y HIERBAS': 'Especias y hierbas',
  'ENDULZANTES, SALSAS, DULCES Y BEBIDAS': 'Salsas, dulces y bebidas',
  'COMIDAS RÁPIDAS Y CALLEJERAS': 'Comidas rápidas',
};

const CATEGORY_SET = new Set<string>(ALBA_FOOD_CATALOG_CATEGORIES);

const EN_TO_ES_CATALOG_TOKENS: Record<string, string[]> = {
  apple: ['manzana'],
  banana: ['banano', 'cambur', 'platano'],
  orange: ['naranja'],
  lemon: ['limon'],
  lime: ['lima'],
  grapefruit: ['toronja', 'pomelo'],
  grape: ['uva'],
  grapes: ['uva'],
  strawberry: ['fresa'],
  blueberry: ['arandano', 'azul'],
  raspberry: ['frambuesa'],
  blackberry: ['mora'],
  cherry: ['cereza'],
  peach: ['durazno', 'melocoton'],
  pear: ['pera'],
  pineapple: ['pina'],
  watermelon: ['sandia'],
  avocado: ['aguacate', 'palta'],
  coconut: ['coco'],
  broccoli: ['brocoli'],
  cauliflower: ['coliflor'],
  cabbage: ['repollo', 'col'],
  spinach: ['espinaca'],
  lettuce: ['lechuga'],
  cucumber: ['pepino'],
  tomato: ['tomate'],
  carrot: ['zanahoria'],
  beet: ['remolacha'],
  onion: ['cebolla'],
  garlic: ['ajo'],
  ginger: ['jengibre'],
  pepper: ['pimenton', 'pimiento', 'pimienta'],
  eggplant: ['berenjena'],
  zucchini: ['calabacin'],
  pumpkin: ['auyama', 'calabaza', 'zapallo'],
  asparagus: ['esparrago'],
  mushroom: ['champinon', 'hongo'],
  corn: ['maiz', 'choclo'],
  peas: ['arvejas', 'guisantes'],
  potato: ['papa', 'patata'],
  sweet: ['batata', 'camote'],
  cassava: ['yuca'],
  lentils: ['lentejas'],
  chickpeas: ['garbanzos'],
  beans: ['frijol', 'caraotas', 'alubia'],
  black: ['negro', 'negra'],
  soy: ['soja'],
  rice: ['arroz'],
  white: ['blanco', 'blanca'],
  brown: ['integral'],
  oats: ['avena'],
  oatmeal: ['avena'],
  bread: ['pan'],
  flour: ['harina'],
  quinoa: ['quinua'],
  almond: ['almendra'],
  almonds: ['almendra'],
  walnut: ['nuez'],
  peanut: ['mani', 'cacahuete'],
  butter: ['mantequilla'],
  chia: ['chia'],
  flax: ['linaza'],
  chicken: ['pollo'],
  breast: ['pechuga'],
  thigh: ['muslo'],
  wings: ['alitas'],
  turkey: ['pavo'],
  duck: ['pato'],
  rabbit: ['conejo'],
  quail: ['codorniz'],
  beef: ['res'],
  steak: ['solomillo', 'lomito', 'ribeye', 'bistec'],
  sirloin: ['solomillo', 'lomito'],
  tenderloin: ['solomillo', 'lomito'],
  brisket: ['brisket', 'pechuga'],
  ribeye: ['ribeye', 'ojo', 'bife'],
  picanha: ['picana', 'cuadril'],
  ground: ['molida'],
  ribs: ['costilla', 'costillas'],
  pork: ['cerdo'],
  loin: ['lomo'],
  chop: ['chuleta'],
  bacon: ['tocineta', 'bacon', 'panceta'],
  ham: ['jamon'],
  sausage: ['salchicha', 'chorizo'],
  lamb: ['cordero'],
  goat: ['cabra', 'chivo'],
  veal: ['ternera'],
  venison: ['venado', 'ciervo'],
  bison: ['bisonte', 'bufalo'],
  boar: ['jabali'],
  ostrich: ['avestruz'],
  liver: ['higado'],
  fish: ['pescado'],
  salmon: ['salmon'],
  tuna: ['atun'],
  sardines: ['sardinas'],
  cod: ['bacalao'],
  shrimp: ['camaron', 'langostino'],
  squid: ['calamar'],
  calamari: ['calamar'],
  octopus: ['pulpo'],
  burger: ['hamburguesa'],
  hamburger: ['hamburguesa'],
  cheeseburger: ['hamburguesa', 'queso'],
  hotdog: ['perro', 'caliente', 'hot', 'dog'],
  pizza: ['pizza'],
  fries: ['papas', 'fritas'],
  nuggets: ['nuggets'],
  taco: ['tacos'],
  tacos: ['tacos'],
  burrito: ['burrito'],
  quesadilla: ['quesadilla'],
  nachos: ['nachos'],
  arepa: ['arepa'],
  arepas: ['arepa'],
  cachapa: ['cachapa'],
  cachapas: ['cachapa'],
  pabellon: ['pabellon', 'criollo'],
  caraota: ['caraotas', 'frijol', 'negro'],
  caraotas: ['caraotas', 'frijol', 'negro'],
  tajada: ['tajadas', 'platano', 'maduro'],
  tajadas: ['tajadas', 'platano', 'maduro'],
  platanos: ['platano'],
  cambures: ['cambur', 'banano'],
  telita: ['telita', 'queso', 'blanco'],
  guayanes: ['guayanes', 'queso', 'blanco'],
  papelon: ['papelon', 'limon'],
  guasacaca: ['guasacaca', 'salsa'],
  casabe: ['casabe', 'yuca'],
  empanada: ['empanada'],
  empanadas: ['empanada'],
  tequeno: ['tequenos'],
  tequenos: ['tequenos'],
  huevos: ['huevo'],
  almendras: ['almendra'],
  nueces: ['nuez'],
  manzanas: ['manzana'],
  naranjas: ['naranja'],
  fresas: ['fresa'],
  uvas: ['uva'],
  papas: ['papa'],
  tomates: ['tomate'],
  aguacates: ['aguacate'],
  quesos: ['queso'],
  salsas: ['salsa'],
  salsa: ['salsa', 'guasacaca', 'ketchup'],
  jugo: ['jugo'],
  zumo: ['jugo'],
  shawarma: ['shawarma', 'kebab'],
  kebab: ['kebab', 'shawarma'],
  falafel: ['falafel'],
  sushi: ['sushi'],
  ramen: ['ramen', 'fideos'],
  noodles: ['fideos'],
  samosa: ['samosa', 'pastelillo'],
  donut: ['dona', 'rosquilla'],
  doughnut: ['dona', 'rosquilla'],
  churro: ['churros'],
  churros: ['churros'],
  waffle: ['waffle', 'crepe'],
  crepe: ['crepe', 'panqueca'],
  icecream: ['helado'],
  egg: ['huevo'],
  eggs: ['huevo'],
  milk: ['leche'],
  yogurt: ['yogur'],
  greek: ['griego'],
  cheese: ['queso'],
  whey: ['whey', 'proteina'],
  protein: ['proteina'],
  oil: ['aceite'],
  olive: ['oliva'],
  cinnamon: ['canela'],
  turmeric: ['curcuma'],
  cumin: ['comino'],
  oregano: ['oregano'],
  basil: ['albahaca'],
  parsley: ['perejil'],
  cilantro: ['cilantro'],
  mint: ['menta'],
  sugar: ['azucar'],
  honey: ['miel'],
  vinegar: ['vinagre'],
  mustard: ['mostaza'],
  cocoa: ['cacao'],
  chocolate: ['chocolate'],
  coffee: ['cafe'],
  tea: ['te'],
  // Spanish regional & preparation synonyms
  sancochado: ['hervido', 'sancochada'],
  sancochada: ['hervida', 'hervido'],
  lomito: ['solomillo'],
  solomillo: ['lomito'],
  parrilla: ['asado', 'asada', 'plancha'],
  horneado: ['horno'],
  horneada: ['horno'],
  horneados: ['horno'],
  airfryer: ['horno'],
  rebozado: ['empanizado', 'frito'],
  empanado: ['empanizado'],
  empanada_pan: ['empanizada'],
  guisado: ['salsa', 'estofado'],
  guisada: ['salsa', 'estofado'],
  estofado: ['salsa', 'guisado'],
  casero: ['casera'],
  callejero: ['calle'],
  callejera: ['calle'],
  callejeros: ['calle'],
  comercial: ['calle'],
  cadena: ['calle'],
  homemade: ['casera', 'casero'],
  street: ['calle', 'callejero', 'callejera'],
  fastfood: ['calle', 'fast', 'food'],
  fried: ['frito', 'frita', 'fritos', 'fritas'],
  breaded: ['empanizado', 'empanizada', 'rebozado'],
  baked: ['horno', 'horneado', 'horneada'],
  oven: ['horno'],
  grilled: ['plancha', 'asado', 'asada', 'parrilla'],
  boiled: ['hervido', 'hervida', 'sancochada'],
  steamed: ['vapor'],
  sauce: ['salsa', 'guisado', 'estofado'],
};

const STOP_WORDS = new Set([
  'de',
  'del',
  'la',
  'las',
  'el',
  'los',
  'en',
  'al',
  'con',
  'sin',
  'por',
  'para',
  'un',
  'una',
  'of',
  'in',
  'and',
  'or',
  'with',
  'without',
  'version',
]);

const GENERIC_COOKED_HINT_WORDS = new Set(['cocido', 'cocida', 'cocidos', 'cocidas', 'cooked']);
const SPECIFIC_PREP_WORDS = new Set([
  'crudo',
  'cruda',
  'crudas',
  'raw',
  'dry',
  'uncooked',
  'vapor',
  'steamed',
  'hervido',
  'hervida',
  'sancochado',
  'sancochada',
  'escalfado',
  'boiled',
  'horno',
  'horneado',
  'horneada',
  'horneados',
  'airfryer',
  'baked',
  'oven',
  'plancha',
  'asado',
  'asada',
  'asadas',
  'parrilla',
  'rostizado',
  'rostizada',
  'sellado',
  'grilled',
  'roasted',
  'frito',
  'frita',
  'fritos',
  'fritas',
  'empanizado',
  'empanizada',
  'empanizadas',
  'rebozado',
  'rebozados',
  'tempura',
  'fried',
  'breaded',
  'salsa',
  'guisado',
  'guisada',
  'estofado',
  'ajillo',
  'sauce',
  'casera',
  'casero',
  'homemade',
  'calle',
  'callejero',
  'callejera',
  'callejeros',
  'comercial',
  'cadena',
  'fast',
  'street',
]);

const RAW_HINT_WORDS = new Set([
  'crudo',
  'cruda',
  'crudas',
  'seco',
  'seca',
  'secos',
  'secas',
  'raw',
  'dry',
  'uncooked',
]);

export function normalizeFoodKey(text: string): string {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s/%]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function makeFoodId(name: string): string {
  const slug = normalizeFoodKey(name)
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  return `alba_cat_${slug || 'food'}`;
}

function deriveVariantGroup(name: string, category: FoodCatalogCategory): string | undefined {
  const key = normalizeFoodKey(name);

  if (category === 'COMIDAS RÁPIDAS Y CALLEJERAS') {
    if (key.includes('hamburguesa') && key.includes('pollo')) return 'hamburguesa_pollo';
    if (key.includes('hamburguesa')) return 'hamburguesa_res';
    if (key.includes('perro caliente') || key.includes('hot dog')) return 'perro_caliente';
    if (key.includes('pizza')) return 'pizza';
    if (key.includes('papas fritas')) return 'papas_fritas';
    if (key.includes('salchipapas')) return 'salchipapas';
    if (key.includes('nuggets')) return 'nuggets_pollo';
    if (key.includes('alitas')) return 'alitas_fast_food';
    if (key.includes('tacos')) return 'tacos';
    if (key.includes('burrito')) return 'burrito';
    if (key.includes('quesadilla')) return 'quesadilla';
    if (key.includes('nachos')) return 'nachos';
    if (key.includes('arepa')) return 'arepa';
    if (key.includes('empanada')) return 'empanada';
    if (key.includes('tequenos')) return 'tequenos';
    if (key.includes('cachapa')) return 'cachapa';
    if (key.includes('pepito')) return 'pepito';
    if (key.includes('choripan')) return 'choripan';
    if (key.includes('shawarma') || key.includes('kebab')) return 'shawarma';
    if (key.includes('falafel')) return 'falafel';
    if (key.includes('sushi')) return 'sushi';
    if (key.includes('arroz frito') || key.includes('arroz chino')) return 'arroz_frito';
    if (key.includes('fideos') || key.includes('ramen')) return 'fideos_ramen';
    if (key.includes('samosa') || key.includes('pastelillo')) return 'samosa';
    if (key.includes('pollo frito') || key.includes('broaster')) return 'pollo_frito';
    if (key.includes('dona') || key.includes('rosquilla')) return 'dona';
    if (key.includes('churros')) return 'churros';
    if (key.includes('crepe') || key.includes('waffle') || key.includes('panqueca')) return 'crepe_waffle';
    if (key.includes('helado')) return 'helado';
    return undefined;
  }

  if (key.includes('arepa')) return 'arepa';

  if (category === 'CARNES Y AVES') {
    if (key.includes('pollo') && key.includes('pechuga')) return 'pollo_pechuga';
    if (key.includes('pollo') && key.includes('muslo')) return 'pollo_muslo';
    if (key.includes('pollo') && key.includes('alitas')) return 'pollo_alitas';
    if (key.includes('pavo') && key.includes('pechuga')) return 'pavo_pechuga';
    if (key.includes('pavo')) return 'pavo_otros';
    if (key.includes('pato')) return 'pato';
    if (key.includes('conejo')) return 'conejo';
    if ((key.includes('res') || key.includes('bistec')) && (key.includes('solomillo') || key.includes('lomito'))) {
      return 'res_solomillo';
    }
    if (key.includes('ribeye') || key.includes('ojo de bife')) return 'res_ribeye';
    if (key.includes('res') && key.includes('molida')) return 'res_molida';
    if (key.includes('res') && key.includes('costilla')) return 'res_costilla';
    if (key.includes('res') && (key.includes('milanesa') || key.includes('bistec empanizado'))) return 'res_milanesa';
    if (key.includes('res') && (key.includes('mechada') || key.includes('falda'))) return 'res_mechada';
    if (key.includes('res') && key.includes('higado')) return 'res_higado';
    if (key.includes('cerdo') && key.includes('lomo')) return 'cerdo_lomo';
    if (key.includes('cerdo') && key.includes('chuleta')) return 'cerdo_chuleta';
    if (key.includes('cerdo') && (key.includes('pierna') || key.includes('pernil'))) return 'cerdo_pierna';
    if (
      key.includes('tocineta') ||
      key.includes('bacon') ||
      (key.includes('cerdo') && (key.includes('panceta') || key.includes('chicharron')))
    ) {
      return 'cerdo_panceta';
    }
    if (key.includes('cerdo') && (key.includes('salchicha') || key.includes('chorizo'))) return 'cerdo_chorizo';
    if (key.includes('cordero')) return 'cordero';
    if (key.includes('cabra') || key.includes('chivo')) return 'cabra';
    if (key.includes('ternera')) return 'ternera';
    if (key.includes('venado') || key.includes('ciervo')) return 'venado';
    return undefined;
  }

  if (category === 'PESCADOS Y MARISCOS') {
    if (
      key.includes('pescado blanco') ||
      key === 'bacalao' ||
      key === 'tilapia'
    ) {
      return 'pescado_blanco';
    }
    if (key.includes('salmon')) return 'salmon';
    if (key.includes('atun fresco')) return 'atun_fresco';
    if (key.includes('camaron') || key.includes('langostino')) return 'camaron';
    if (key.includes('calamar')) return 'calamar';
    if (key.includes('pulpo')) return 'pulpo';
  }

  return undefined;
}

function buildFoodAliases(name: string): string[] {
  const parts = name
    .split(/[\/,]/)
    .map((p) => normalizeFoodKey(p))
    .filter(Boolean);
  const full = normalizeFoodKey(name);
  const withoutParens = normalizeFoodKey(name.replace(/\([^)]*\)/g, ' '));
  return Array.from(new Set([full, withoutParens, ...parts].filter(Boolean)));
}

function parseCsvLineRfc4180(line: string): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }
    if (ch === ',' && !inQuotes) {
      fields.push(current);
      current = '';
      continue;
    }
    current += ch;
  }
  fields.push(current);
  return fields;
}

function buildEntryFromTuple(tuple: RawCatalogFoodTuple): CatalogFoodEntry {
  const [rawCategory, rawName, kcal100g, proteinG, carbsG, fatG, rawFiber] = tuple;
  const category = (
    CATEGORY_SET.has(rawCategory) ? rawCategory : 'ENDULZANTES, SALSAS, DULCES Y BEBIDAS'
  ) as FoodCatalogCategory;
  const name = rawName.trim();
  const normalizedKey = normalizeFoodKey(name);
  const isSpices = category === 'ESPECIAS Y HIERBAS';
  const isApproximate = /\(aprox\.?\)|\(promedio\)/i.test(name);
  const defaultServingGrams = isSpices ? 5 : 100;
  const cookingMethods = detectCookingMethodsFromText(name);
  const primaryCookingMethod = cookingMethods[0];
  const preparationContext = detectPreparationContextFromText(name) ?? undefined;
  const variantGroup = deriveVariantGroup(name, category);
  const searchAliases = buildFoodAliases(name);
  const methodLabels = cookingMethods.map((m) => COOKING_METHOD_LABELS[m]).join(' ');
  const contextLabel = preparationContext ? PREPARATION_CONTEXT_LABELS[preparationContext] : '';
  const searchIndex = normalizeFoodKey(
    `${name} ${category} ${CATEGORY_SHORT_LABELS[category]} ${methodLabels} ${contextLabel} ${variantGroup || ''}`
  );

  return {
    id: makeFoodId(name),
    normalizedKey,
    category,
    name,
    kcal100g: Number(kcal100g),
    proteinG: Number(proteinG),
    carbsG: Number(carbsG),
    fatG: Number(fatG),
    fiberG: roundOptionalNutritionValue(rawFiber, 1),
    isApproximate,
    smallPortionCategory: isSpices,
    defaultServingGrams,
    servingLabel: isSpices ? '100 g ref. (porción habitual 1–5 g)' : '100 g comestibles',
    ...(isSpices ? { smallPortionNote: ALBA_FOOD_CATALOG_SPICES_NOTE } : {}),
    cookingMethods,
    ...(primaryCookingMethod ? { primaryCookingMethod } : {}),
    ...(preparationContext ? { preparationContext } : {}),
    ...(variantGroup ? { variantGroup } : {}),
    searchAliases,
    searchIndex,
  };
}

/**
 * Parsea texto CSV con encabezados:
 * categoria,alimento,kcal_100g,proteina_g,carbohidratos_g,grasa_g,fibra_g
 * Conserva n/d o celdas vacías de fibra como null (nunca 0 inventado).
 */
export function parseNutritionCatalogCsv(csvText: string): CatalogFoodEntry[] {
  const cleaned = String(csvText || '').replace(/^\uFEFF/, '');
  const lines = cleaned.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length <= 1) return [];

  const entries: CatalogFoodEntry[] = [];
  for (const line of lines.slice(1)) {
    const fields = parseCsvLineRfc4180(line);
    if (fields.length < 6) continue;
    const category = fields[0]?.trim();
    const name = fields[1]?.trim();
    const kcal = Number(fields[2]?.trim());
    const protein = Number(fields[3]?.trim());
    const carbs = Number(fields[4]?.trim());
    const fat = Number(fields[5]?.trim());
    const fiber = roundOptionalNutritionValue(fields[6] ?? null, 1);

    if (
      !category ||
      !name ||
      !Number.isFinite(kcal) ||
      !Number.isFinite(protein) ||
      !Number.isFinite(carbs) ||
      !Number.isFinite(fat)
    ) {
      continue;
    }

    entries.push(
      buildEntryFromTuple([category, name, kcal, protein, carbs, fat, fiber])
    );
  }

  return mergeFoodCatalogEntries([], entries);
}

/**
 * Parsea la base tabular ampliada de carnes (por método de cocción) y comidas rápidas
 * (versión casera vs. calle / comercial).
 */
export function parseExpandedMeatsFastFoodText(rawText: string): CatalogFoodEntry[] {
  const cleaned = String(rawText || '').replace(/^\uFEFF/, '');
  const lines = cleaned.split(/\r?\n/);
  let currentCategory: FoodCatalogCategory | null = null;
  const entries: CatalogFoodEntry[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (/^##\s*1\./i.test(trimmed) || /^##\s*2\./i.test(trimmed) || /^##\s*3\./i.test(trimmed)) {
      currentCategory = 'CARNES Y AVES';
      continue;
    }
    if (/^##\s*4\./i.test(trimmed)) {
      currentCategory = 'PESCADOS Y MARISCOS';
      continue;
    }
    if (/^##\s*5\./i.test(trimmed)) {
      currentCategory = 'COMIDAS RÁPIDAS Y CALLEJERAS';
      continue;
    }
    if (!currentCategory || /^Alimento\s+kcal/i.test(trimmed) || /^-+$/.test(trimmed)) {
      continue;
    }

    const match = trimmed.match(
      /^(.+?)\s+(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?|n\/d)$/i
    );
    if (!match) continue;

    const name = match[1].trim();
    const kcal = Number(match[2]);
    const protein = Number(match[3]);
    const carbs = Number(match[4]);
    const fat = Number(match[5]);
    const fiber = roundOptionalNutritionValue(match[6], 1);

    if (
      !name ||
      !Number.isFinite(kcal) ||
      !Number.isFinite(protein) ||
      !Number.isFinite(carbs) ||
      !Number.isFinite(fat)
    ) {
      continue;
    }

    entries.push(
      buildEntryFromTuple([currentCategory, name, kcal, protein, carbs, fat, fiber])
    );
  }

  return mergeFoodCatalogEntries([], entries);
}

/**
 * Combina entradas preservando las existentes cuando coinciden por clave normalizada
 * (evita duplicados sin perder registros previos útiles).
 */
export function mergeFoodCatalogEntries(
  existing: ReadonlyArray<CatalogFoodEntry>,
  incoming: ReadonlyArray<CatalogFoodEntry>
): CatalogFoodEntry[] {
  const seen = new Set<string>();
  const merged: CatalogFoodEntry[] = [];

  for (const item of existing) {
    const key = item.normalizedKey || normalizeFoodKey(item.name);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    merged.push(item);
  }

  for (const item of incoming) {
    const key = item.normalizedKey || normalizeFoodKey(item.name);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    merged.push(item);
  }

  return merged;
}

export const ALBA_FOOD_CATALOG: readonly CatalogFoodEntry[] = mergeFoodCatalogEntries(
  mergeFoodCatalogEntries(
    RAW_ALBA_FOOD_CATALOG_ROWS.map(buildEntryFromTuple),
    RAW_ALBA_MEATS_AND_FAST_FOOD_ROWS.map(buildEntryFromTuple)
  ),
  RAW_ALBA_VENEZUELAN_FOOD_ROWS.map(buildEntryFromTuple)
);

const CATALOG_BY_ID = new Map<string, CatalogFoodEntry>(
  ALBA_FOOD_CATALOG.map((item) => [item.id, item])
);

const CATALOG_BY_KEY = new Map<string, CatalogFoodEntry>(
  ALBA_FOOD_CATALOG.map((item) => [item.normalizedKey, item])
);

const CATALOG_BY_VARIANT_GROUP = new Map<string, CatalogFoodEntry[]>();
for (const entry of ALBA_FOOD_CATALOG) {
  if (!entry.variantGroup) continue;
  const bucket = CATALOG_BY_VARIANT_GROUP.get(entry.variantGroup) || [];
  bucket.push(entry);
  CATALOG_BY_VARIANT_GROUP.set(entry.variantGroup, bucket);
}

export const ALBA_FOOD_CATEGORY_SUMMARY: readonly FoodCatalogCategoryMeta[] =
  ALBA_FOOD_CATALOG_CATEGORIES.map((category) => {
    const count = ALBA_FOOD_CATALOG.filter((item) => item.category === category).length;
    const isSpices = category === 'ESPECIAS Y HIERBAS';
    return {
      id: category,
      shortLabel: CATEGORY_SHORT_LABELS[category],
      count,
      smallPortionCategory: isSpices,
      ...(isSpices ? { note: ALBA_FOOD_CATALOG_SPICES_NOTE } : {}),
    };
  });

export function getCatalogFoodById(id: string): CatalogFoodEntry | undefined {
  return CATALOG_BY_ID.get(id);
}

export function getCatalogFoodByName(name: string): CatalogFoodEntry | undefined {
  return CATALOG_BY_KEY.get(normalizeFoodKey(name));
}

export function catalogEntryToFoodCandidate(
  entry: CatalogFoodEntry
): VerifiedFoodCandidate {
  const preparationState =
    detectPreparationStateFromText(entry.name) ??
    cookingMethodToPreparationState(entry.primaryCookingMethod) ??
    undefined;
  const densityProfile = resolveFoodDensityProfile(
    entry.name,
    preparationState,
    entry.category
  );
  return {
    id: entry.id,
    name: entry.name,
    category: entry.category,
    source: 'alba_catalog',
    version: ALBA_FOOD_CATALOG_VERSION,
    ...(entry.searchAliases && entry.searchAliases.length > 0
      ? { synonyms: entry.searchAliases }
      : {}),
    servingLabel: entry.servingLabel,
    defaultServingGrams: entry.defaultServingGrams,
    isApproximate: entry.isApproximate,
    ...(entry.smallPortionNote ? { smallPortionNote: entry.smallPortionNote } : {}),
    ...(entry.primaryCookingMethod ? { cookingMethod: entry.primaryCookingMethod } : {}),
    ...(preparationState ? { preparationState } : {}),
    ...(entry.preparationContext ? { preparationContext: entry.preparationContext } : {}),
    ...(densityProfile ? { densityGPerMl: densityProfile.densityGPerMl } : {}),
    ...(entry.variantGroup ? { variantGroup: entry.variantGroup } : {}),
    disclaimer: ALBA_FOOD_CATALOG_DISCLAIMER,
    per100g: {
      caloriesKcal: entry.kcal100g,
      proteinG: entry.proteinG,
      carbsG: entry.carbsG,
      fatG: entry.fatG,
      fiberG: entry.fiberG,
      sodiumMg: 0,
      sugarsG: 0,
    },
  };
}

function expandCatalogQueryTokens(rawQuery: string): {
  coreTokens: string[];
  prepTokens: string[];
  wantsGenericCooked: boolean;
  wantsRaw: boolean;
  wantedCookingMethods: CookingMethod[];
  wantedPrepContext: PreparationContext | null;
} {
  const rawWords = normalizeFoodKey(rawQuery)
    .replace(/\//g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));

  const wantedCookingMethods = detectCookingMethodsFromText(rawQuery);
  const wantedPrepContext = detectPreparationContextFromText(rawQuery);
  const wantsGenericCooked = rawWords.some((t) => GENERIC_COOKED_HINT_WORDS.has(t));
  const wantsRaw = rawWords.some((t) => RAW_HINT_WORDS.has(t)) || wantedCookingMethods.includes('crudo');

  const coreExpanded = new Set<string>();
  const prepExpanded = new Set<string>();

  for (const token of rawWords) {
    if (GENERIC_COOKED_HINT_WORDS.has(token)) {
      continue;
    }
    if (SPECIFIC_PREP_WORDS.has(token)) {
      prepExpanded.add(token);
      const mapped = EN_TO_ES_CATALOG_TOKENS[token];
      if (mapped) {
        for (const m of mapped) prepExpanded.add(m);
      }
      continue;
    }
    coreExpanded.add(token);
    const mapped = EN_TO_ES_CATALOG_TOKENS[token];
    if (mapped) {
      for (const m of mapped) coreExpanded.add(m);
    }
  }

  // Fallback if query was only cooking/state words (e.g. "frito", "casera")
  if (coreExpanded.size === 0) {
    for (const token of rawWords) coreExpanded.add(token);
  }

  return {
    coreTokens: Array.from(coreExpanded),
    prepTokens: Array.from(prepExpanded),
    wantsGenericCooked,
    wantsRaw,
    wantedCookingMethods,
    wantedPrepContext,
  };
}

export interface SearchAlbaCatalogOptions {
  category?: FoodCatalogCategory | 'ALL' | string;
  limit?: number;
  cookingMethod?: CookingMethod | null;
  preparationContext?: PreparationContext | null;
}

export function searchAlbaCatalogEntries(
  query: string,
  options: SearchAlbaCatalogOptions = {}
): CatalogFoodEntry[] {
  const { category, limit = 50 } = options;
  const cleanQuery = normalizeFoodKey(query);
  const maxResults = Math.max(1, Math.min(ALBA_FOOD_CATALOG.length, limit));

  const pool =
    category && category !== 'ALL' && CATEGORY_SET.has(category)
      ? ALBA_FOOD_CATALOG.filter((item) => item.category === category)
      : ALBA_FOOD_CATALOG;

  if (!cleanQuery) {
    return pool.slice(0, maxResults);
  }

  const {
    coreTokens,
    prepTokens,
    wantsGenericCooked,
    wantsRaw,
    wantedCookingMethods: queryMethods,
    wantedPrepContext: queryContext,
  } = expandCatalogQueryTokens(cleanQuery);

  const effectiveMethods = new Set<CookingMethod>(queryMethods);
  if (options.cookingMethod) {
    effectiveMethods.add(options.cookingMethod);
  }
  const effectiveContext = options.preparationContext ?? queryContext;

  const scored: Array<{ entry: CatalogFoodEntry; score: number }> = [];

  for (const entry of pool) {
    let score = 0;
    const nameKey = entry.normalizedKey;

    if (nameKey === cleanQuery) {
      score += 170;
    } else if (entry.searchAliases.some((a) => a === cleanQuery)) {
      score += 150;
    } else if (
      nameKey.startsWith(cleanQuery) ||
      entry.searchAliases.some((a) => a.startsWith(cleanQuery))
    ) {
      score += 95;
    } else if (nameKey.includes(cleanQuery)) {
      score += 75;
    }

    const nameWords = nameKey
      .replace(/\//g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
    const nameWordSet = new Set(nameWords);
    const indexWords = entry.searchIndex
      .replace(/\//g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
    const indexWordSet = new Set(indexWords);

    let matchedCoreCount = 0;
    for (const token of coreTokens) {
      if (nameWordSet.has(token)) {
        matchedCoreCount += 1;
        score += 34;
      } else if (nameWords.some((w) => w.startsWith(token))) {
        matchedCoreCount += 1;
        score += 20;
      } else if (nameKey.includes(token)) {
        matchedCoreCount += 1;
        score += 14;
      } else if (indexWordSet.has(token)) {
        matchedCoreCount += 1;
        score += 12;
      }
    }

    if (coreTokens.length > 1 && matchedCoreCount >= coreTokens.length) {
      score += 38;
    }

    let matchedPrepCount = 0;
    for (const token of prepTokens) {
      if (nameWordSet.has(token) || indexWordSet.has(token)) {
        matchedPrepCount += 1;
        score += 10;
      }
    }

    // Exact cooking method alignment
    if (effectiveMethods.size > 0) {
      const hasMatchingMethod = entry.cookingMethods.some((m) => effectiveMethods.has(m));
      if (hasMatchingMethod) {
        score += 34;
      } else if (entry.cookingMethods.length > 0) {
        score -= 22;
      }
    } else if (wantsGenericCooked) {
      const entryIsRaw =
        entry.cookingMethods.includes('crudo') ||
        nameWords.some((w) => RAW_HINT_WORDS.has(w));
      const entryIsFried = entry.cookingMethods.includes('frito_empanizado');
      const entryIsPlainCooked =
        !entryIsRaw &&
        !entryIsFried &&
        (entry.cookingMethods.length > 0 ||
          entry.category === 'CARNES Y AVES' ||
          nameWords.some((w) => GENERIC_COOKED_HINT_WORDS.has(w)));
      if (entryIsPlainCooked) score += 12;
      if (entryIsRaw) score -= 20;
      if (entryIsFried) score -= 12;
      // Favor concise baseline match when user asked generically (e.g. "cooked chicken breast")
      if (entry.cookingMethods.length === 0 && entry.category === 'CARNES Y AVES') {
        score += 6;
      }
    }

    if (wantsRaw) {
      const entryIsRaw =
        entry.cookingMethods.includes('crudo') ||
        nameWords.some((w) => RAW_HINT_WORDS.has(w));
      if (entryIsRaw) score += 18;
      else if (entry.cookingMethods.length > 0) score -= 16;
    }

    // Preparation context alignment (casera vs. calle / comercial)
    if (effectiveContext) {
      if (entry.preparationContext === effectiveContext) {
        score += 36;
      } else if (entry.preparationContext && entry.preparationContext !== effectiveContext) {
        score -= 26;
      }
    }

    const totalMatches = matchedCoreCount + matchedPrepCount;
    if (score >= 16 && (totalMatches > 0 || nameKey.includes(cleanQuery))) {
      scored.push({ entry, score });
    }
  }

  scored.sort(
    (a, b) =>
      b.score - a.score ||
      a.entry.name.length - b.entry.name.length ||
      a.entry.name.localeCompare(b.entry.name, 'es')
  );
  return scored.slice(0, maxResults).map((s) => s.entry);
}

export function searchAlbaCatalogFoods(
  query: string,
  options: SearchAlbaCatalogOptions = {}
): VerifiedFoodCandidate[] {
  return searchAlbaCatalogEntries(query, options).map(catalogEntryToFoodCandidate);
}

/**
 * Encuentra variantes hermanas por método de cocción (ej. al horno vs. frito vs. plancha)
 * y/o contexto de preparación (versión casera vs. calle) para mostrar chips rápidos de ajuste.
 */
export function findPreparationVariantsForFood(
  target: {
    id?: string;
    name: string;
    variantGroup?: string;
    cookingMethod?: CookingMethod | null;
    preparationContext?: PreparationContext | null;
  },
  limit = 4
): VerifiedFoodCandidate[] {
  const matchedEntry =
    (target.id ? getCatalogFoodById(target.id) : undefined) ||
    getCatalogFoodByName(target.name) ||
    searchAlbaCatalogEntries(target.name, { limit: 1 })[0];

  const groupKey = target.variantGroup || matchedEntry?.variantGroup;
  if (!groupKey) return [];

  const siblings = CATALOG_BY_VARIANT_GROUP.get(groupKey) || [];
  const currentKey = normalizeFoodKey(target.name);
  const currentId = target.id || matchedEntry?.id;

  const filtered = siblings.filter((entry) => {
    if (currentId && entry.id === currentId) return false;
    if (entry.normalizedKey === currentKey) return false;
    return true;
  });

  if (filtered.length === 0) return [];

  // Prioritize siblings that provide a distinct preparation context (casera <-> calle)
  // or distinct cooking method (horno <-> frito <-> plancha <-> hervido)
  const prioritized = [...filtered].sort((a, b) => {
    const scoreSibling = (entry: CatalogFoodEntry): number => {
      let s = 0;
      if (
        target.preparationContext &&
        entry.preparationContext &&
        entry.preparationContext !== target.preparationContext
      ) {
        s += 40;
      } else if (entry.preparationContext) {
        s += 18;
      }
      if (
        target.cookingMethod &&
        entry.primaryCookingMethod &&
        entry.primaryCookingMethod !== target.cookingMethod
      ) {
        s += 28;
      } else if (entry.primaryCookingMethod) {
        s += 14;
      }
      // Prefer cooked eating states over raw when offering quick swaps (unless raw was selected)
      if (entry.primaryCookingMethod === 'crudo' && target.cookingMethod !== 'crudo') {
        s -= 8;
      }
      return s;
    };
    return scoreSibling(b) - scoreSibling(a) || a.name.localeCompare(b.name, 'es');
  });

  const seenProfile = new Set<string>();
  const picked: CatalogFoodEntry[] = [];
  for (const entry of prioritized) {
    // Avoid showing two visually redundant entries with the exact same method+kcal (e.g., Pechuga de pollo sin piel & Pollo, pechuga sin piel, a la plancha)
    const profileKey = `${entry.primaryCookingMethod || 'base'}:${entry.preparationContext || 'none'}:${entry.kcal100g}`;
    if (seenProfile.has(profileKey)) continue;
    seenProfile.add(profileKey);
    picked.push(entry);
    if (picked.length >= limit) break;
  }

  return picked.map(catalogEntryToFoodCandidate);
}
