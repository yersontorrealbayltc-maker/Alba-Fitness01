import type { EngineExerciseEntry } from '../types.js';
import { LIBRARY_CALISTENIA_EXERCISES } from './calistenia.js';
import { LIBRARY_CARDIO_EXERCISES } from './cardio.js';
import { LIBRARY_CROSSFIT_EXERCISES } from './crossfit.js';
import { LIBRARY_FUERZA_EXERCISES } from './fuerza.js';
import { LIBRARY_GIMNASIA_EXERCISES } from './gimnasia.js';
import { LIBRARY_HIIT_EXERCISES } from './hiit.js';
import { LIBRARY_HIPERTROFIA_EXERCISES } from './hipertrofia.js';
import { LIBRARY_PLIOMETRIA_EXERCISES } from './pliometria.js';
import { LIBRARY_RENDIMIENTO_EXERCISES } from './rendimiento.js';
import { LIBRARY_STRONGMAN_EXERCISES } from './strongman.js';

export {
  LIBRARY_CALISTENIA_EXERCISES,
  LIBRARY_CARDIO_EXERCISES,
  LIBRARY_CROSSFIT_EXERCISES,
  LIBRARY_FUERZA_EXERCISES,
  LIBRARY_GIMNASIA_EXERCISES,
  LIBRARY_HIIT_EXERCISES,
  LIBRARY_HIPERTROFIA_EXERCISES,
  LIBRARY_PLIOMETRIA_EXERCISES,
  LIBRARY_RENDIMIENTO_EXERCISES,
  LIBRARY_STRONGMAN_EXERCISES,
};

export const ALL_LIBRARY_EXERCISES: readonly EngineExerciseEntry[] = [
  ...LIBRARY_FUERZA_EXERCISES,
  ...LIBRARY_HIPERTROFIA_EXERCISES,
  ...LIBRARY_CALISTENIA_EXERCISES,
  ...LIBRARY_GIMNASIA_EXERCISES,
  ...LIBRARY_CARDIO_EXERCISES,
  ...LIBRARY_HIIT_EXERCISES,
  ...LIBRARY_CROSSFIT_EXERCISES,
  ...LIBRARY_PLIOMETRIA_EXERCISES,
  ...LIBRARY_RENDIMIENTO_EXERCISES,
  ...LIBRARY_STRONGMAN_EXERCISES,
];

/**
 * Maps JSON library IDs whose movement already exists in ENGINE_EXERCISES (ex-*)
 * or appears twice across categories, so cues/commonMistake/sports/qualities merge
 * without duplicating IDs or exercises.
 */
export const EQUIVALENT_LIBRARY_ID_MAP: Readonly<Record<string, string>> = {
  "lib-press-de-banca-con-barra": "ex-bench-barbell",
  "lib-press-inclinado-con-mancuernas": "ex-incline-db-press",
  "lib-remo-con-barra": "ex-barbell-row",
  "lib-remo-con-mancuerna-a-una-mano": "ex-db-row",
  "lib-jalon-al-pecho": "ex-lat-pulldown",
  "lib-sentadilla-trasera-con-barra": "ex-back-squat",
  "lib-sentadilla-goblet": "ex-goblet-squat",
  "lib-prensa-de-piernas": "ex-leg-press",
  "lib-peso-muerto-rumano": "ex-rdl-barbell",
  "lib-curl-femoral-tumbado-o-sentado": "ex-leg-curl",
  "lib-sentadilla-bulgara": "ex-bulgarian-split",
  "lib-press-militar-de-pie": "ex-ohp-barbell",
  "lib-elevaciones-laterales": "ex-lateral-raise",
  "lib-face-pull": "ex-face-pull",
  "lib-curl-de-biceps-con-barra": "ex-biceps-curl",
  "lib-extension-de-triceps-sobre-la-cabeza": "ex-triceps-overhead",
  "lib-remo-australiano": "ex-aust-row",
  "lib-dominada-pronada": "ex-strict-pullup",
  "lib-flexion-de-brazos-estandar": "ex-strict-pushup",
  "lib-fondos-en-paralelas": "ex-parallel-dips",
  "lib-hollow-body-hold": "ex-hollow-hold",
  "lib-planche-lean": "ex-planche-lean",
  "lib-tuck-planche": "ex-tuck-planche",
  "lib-front-lever-progresion": "ex-tuck-front-lever",
  "lib-handstand-contra-la-pared": "ex-wall-handstand",
  "lib-l-sit-en-paralelas-o-suelo": "ex-lsit-parallettes",
  "lib-back-lever-progresion": "ex-skin-cat-back-lever",
  "lib-soporte-en-anillas": "ex-gym-ring-support",
  "lib-swing-con-kettlebell": "ex-hiit-kb-swing",
  "lib-carrera-continua-suave": "ex-end-zone2",
  "lib-salto-al-cajon": "ex-pwr-box-jump",
  "lib-saltos-al-cajon": "ex-pwr-box-jump",
  "lib-sprint-de-aceleracion-10-30-m": "ex-pwr-sprint",
  "lib-nordic-hamstring-curl": "lib-curl-nordico",
  "lib-anti-rotacion-con-polea-pallof": "lib-pallof-press",
  "lib-handstand-push-up": "lib-flexiones-en-pino-contra-la-pared-hspu",
  "lib-vertical-de-manos-handstand": "lib-handstand-libre"
};
