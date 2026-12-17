import type { RawCatalogFoodTuple } from './foodCatalogData.js';

/**
 * Alimentos venezolanos y preparaciones cotidianas frecuentes (valores orientativos por 100 g).
 * Todos los registros aproximados conservan explícitamente "(aprox.)" en su nombre para
 * mostrarse con claridad en búsqueda, porciones caseras y confirmación nutricional.
 */
export const RAW_ALBA_VENEZUELAN_FOOD_ROWS: readonly RawCatalogFoodTuple[] = [
  ['CEREALES, PANES Y DERIVADOS', 'Arepa con queso blanco (aprox.)', 238, 10.6, 30.2, 8.2, 1.9],
  ['CEREALES, PANES Y DERIVADOS', 'Cachapa de maíz sola (aprox.)', 174, 4.8, 33.4, 2.4, 2.8],
  ['CEREALES, PANES Y DERIVADOS', 'Casabe de yuca (aprox.)', 330, 1.8, 79.5, 0.5, 4.2],
  ['HUEVOS Y LÁCTEOS', 'Queso blanco venezolano / duro (aprox.)', 321, 22.8, 1.8, 24.6, 0],
  ['HUEVOS Y LÁCTEOS', 'Queso blanco fresco / telita / guayanés (aprox.)', 248, 17.5, 2.4, 18.6, 0],
  ['VERDURAS, HORTALIZAS, TUBÉRCULOS Y RAÍCES', 'Plátano maduro horneado / asado (aprox.)', 142, 1.4, 36.2, 0.5, 2.6],
  ['VERDURAS, HORTALIZAS, TUBÉRCULOS Y RAÍCES', 'Tajadas de plátano maduro frito (aprox.)', 252, 1.5, 38.4, 11.2, 2.4],
  ['VERDURAS, HORTALIZAS, TUBÉRCULOS Y RAÍCES', 'Yuca sancochada / hervida (aprox.)', 148, 1.2, 35.4, 0.3, 1.7],
  ['LEGUMBRES Y DERIVADOS', 'Caraotas negras guisadas venezolanas (aprox.)', 146, 8.2, 21.8, 3.1, 7.6],
  ['COMIDAS RÁPIDAS Y CALLEJERAS', 'Pabellón criollo (aprox.)', 178, 10.4, 21.2, 5.8, 3.2],
  ['COMIDAS RÁPIDAS Y CALLEJERAS', 'Arepa reina pepiada (aprox.)', 208, 11.8, 21.4, 8.4, 2.6],
  ['ENDULZANTES, SALSAS, DULCES Y BEBIDAS', 'Papelón con limón (aprox.)', 42, 0.1, 10.8, 0, 0.1],
  ['ENDULZANTES, SALSAS, DULCES Y BEBIDAS', 'Salsa guasacaca / criolla casera (aprox.)', 112, 1.4, 4.8, 9.8, 2.4],
];
