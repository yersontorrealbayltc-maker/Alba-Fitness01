import type { EngineExerciseEntry } from '../types.js';

export const LIBRARY_FUERZA_EXERCISES: readonly EngineExerciseEntry[] = [
  {
    "id": "lib-sentadilla-trasera-con-barra",
    "name": "Sentadilla trasera con barra",
    "muscleGroup": "Piernas",
    "secondaryMuscles": [
      "Core"
    ],
    "disciplines": [
      "strength",
      "hypertrophy",
      "sports"
    ],
    "equipmentRequired": [
      "gym"
    ],
    "loadType": "external_load",
    "difficulty": "intermediate",
    "jointStress": [
      "knee_pain",
      "lower_back"
    ],
    "movementPattern": "Fuerza: tren inferior",
    "targetCapability": "Cuádriceps, glúteo, core",
    "movementIntent": "Barra sobre trapecio, pies al ancho de hombros, pecho alto, rodillas siguen la línea de los pies, bajar controlado hasta",
    "defaultReps": "6-10",
    "defaultRestSeconds": 120,
    "cues": [
      "Barra sobre trapecio",
      "Pies al ancho de hombros",
      "Pecho alto",
      "Rodillas siguen la línea de los pies, Bajar controlado hasta paralelo o más, Subir empujando el suelo"
    ],
    "commonMistake": "Rodillas hacia dentro; talones despegados",
    "substituteFamily": "squat",
    "sports": [
      "futbol",
      "voleibol",
      "baloncesto",
      "atletismo",
      "maraton",
      "powerlifting",
      "rugby",
      "ciclismo"
    ],
    "qualities": [
      "fuerza"
    ],
    "progressionOf": "lib-sentadilla-frontal",
    "regressionOf": "lib-sentadilla-goblet",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Fuerza: tren inferior",
    "equipmentLabelDetail": "Barra, rack",
    "schematicPattern": "squat"
  },
  {
    "id": "lib-sentadilla-frontal",
    "name": "Sentadilla frontal",
    "muscleGroup": "Piernas",
    "secondaryMuscles": [
      "Core",
      "Espalda"
    ],
    "disciplines": [
      "strength",
      "hypertrophy",
      "sports"
    ],
    "equipmentRequired": [
      "gym"
    ],
    "loadType": "external_load",
    "difficulty": "advanced",
    "jointStress": [
      "knee_pain",
      "lower_back"
    ],
    "movementPattern": "Fuerza: tren inferior",
    "targetCapability": "Cuádriceps, core, espalda alta",
    "movementIntent": "Barra sobre deltoides frontales, codos altos, torso vertical, bajar profundo manteniendo codos arriba.",
    "defaultReps": "3-6",
    "defaultRestSeconds": 180,
    "cues": [
      "Barra sobre deltoides frontales",
      "Codos altos",
      "Torso vertical",
      "Bajar profundo manteniendo codos arriba"
    ],
    "commonMistake": "Codos caen y la espalda se redondea",
    "substituteFamily": "squat",
    "sports": [
      "futbol",
      "voleibol",
      "baloncesto",
      "atletismo",
      "maraton",
      "powerlifting",
      "rugby",
      "ciclismo"
    ],
    "qualities": [
      "fuerza"
    ],
    "progressionOf": "lib-sentadilla-overhead",
    "regressionOf": "ex-back-squat",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Fuerza: tren inferior",
    "equipmentLabelDetail": "Barra, rack",
    "schematicPattern": "squat"
  },
  {
    "id": "lib-sentadilla-goblet",
    "name": "Sentadilla goblet",
    "muscleGroup": "Piernas",
    "secondaryMuscles": [
      "Core"
    ],
    "disciplines": [
      "strength",
      "hypertrophy",
      "sports"
    ],
    "equipmentRequired": [
      "gym",
      "home_dumbbells"
    ],
    "loadType": "external_load",
    "difficulty": "beginner",
    "jointStress": [
      "knee_pain",
      "lower_back"
    ],
    "movementPattern": "Fuerza: tren inferior",
    "targetCapability": "Cuádriceps, glúteo",
    "movementIntent": "Sostener el peso al pecho, codos entre rodillas abajo, torso erguido, subir sin perder la postura.",
    "defaultReps": "6-10",
    "defaultRestSeconds": 120,
    "cues": [
      "Sostener el peso al pecho",
      "Codos entre rodillas abajo",
      "Torso erguido",
      "Subir sin perder la postura"
    ],
    "commonMistake": "Inclinar el torso hacia delante",
    "substituteFamily": "squat",
    "sports": [
      "futbol",
      "voleibol",
      "baloncesto",
      "atletismo",
      "maraton",
      "powerlifting",
      "rugby",
      "ciclismo"
    ],
    "qualities": [
      "fuerza"
    ],
    "progressionOf": "ex-back-squat",
    "regressionOf": "lib-sentadilla-con-peso-corporal",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Fuerza: tren inferior",
    "equipmentLabelDetail": "Mancuerna o kettlebell",
    "schematicPattern": "squat"
  },
  {
    "id": "lib-sentadilla-con-peso-corporal",
    "name": "Sentadilla con peso corporal",
    "muscleGroup": "Piernas",
    "secondaryMuscles": [
      "Core"
    ],
    "disciplines": [
      "strength",
      "hypertrophy",
      "sports",
      "calisthenics"
    ],
    "equipmentRequired": [
      "suelo",
      "bodyweight"
    ],
    "loadType": "bodyweight",
    "difficulty": "beginner",
    "jointStress": [
      "knee_pain",
      "lower_back"
    ],
    "movementPattern": "Fuerza: tren inferior",
    "targetCapability": "Cuádriceps, glúteo",
    "movementIntent": "Pies al ancho de hombros, cadera atrás y abajo, rodillas alineadas con los pies, brazos al frente de contrapeso.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Pies al ancho de hombros",
      "Cadera atrás",
      "Abajo",
      "Rodillas alineadas con los pies, Brazos al frente de contrapeso"
    ],
    "commonMistake": "Talones despegados; rodillas colapsan",
    "substituteFamily": "squat",
    "sports": [
      "futbol",
      "voleibol",
      "baloncesto",
      "atletismo",
      "maraton",
      "powerlifting",
      "rugby",
      "ciclismo"
    ],
    "qualities": [
      "fuerza"
    ],
    "progressionOf": "lib-sentadilla-goblet",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Fuerza: tren inferior",
    "equipmentLabelDetail": "Ninguno",
    "schematicPattern": "squat"
  },
  {
    "id": "lib-prensa-de-piernas",
    "name": "Prensa de piernas",
    "muscleGroup": "Piernas",
    "secondaryMuscles": [],
    "disciplines": [
      "strength",
      "hypertrophy",
      "sports"
    ],
    "equipmentRequired": [
      "gym"
    ],
    "loadType": "external_load",
    "difficulty": "beginner",
    "jointStress": [
      "knee_pain"
    ],
    "movementPattern": "Fuerza: tren inferior",
    "targetCapability": "Cuádriceps, glúteo",
    "movementIntent": "Espalda y glúteos pegados al respaldo, pies a media altura, bajar hasta 90 grados de rodilla y empujar sin bloquear.",
    "defaultReps": "6-10",
    "defaultRestSeconds": 120,
    "cues": [
      "Espalda",
      "Glúteos pegados al respaldo",
      "Pies a media altura",
      "Bajar hasta 90 grados de rodilla, Empujar sin bloquear"
    ],
    "commonMistake": "Despegar la cadera del asiento al bajar",
    "substituteFamily": "squat",
    "sports": [
      "powerlifting",
      "fisicoculturismo",
      "futbol",
      "baloncesto"
    ],
    "qualities": [
      "fuerza"
    ],
    "progressionOf": "ex-back-squat",
    "regressionOf": "lib-sentadilla-con-peso-corporal",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Fuerza: tren inferior",
    "equipmentLabelDetail": "Máquina",
    "schematicPattern": "squat"
  },
  {
    "id": "lib-peso-muerto-convencional",
    "name": "Peso muerto convencional",
    "muscleGroup": "Piernas",
    "secondaryMuscles": [
      "Espalda"
    ],
    "disciplines": [
      "strength",
      "hypertrophy",
      "sports"
    ],
    "equipmentRequired": [
      "gym"
    ],
    "loadType": "external_load",
    "difficulty": "intermediate",
    "jointStress": [
      "lower_back"
    ],
    "movementPattern": "Fuerza: tren inferior",
    "targetCapability": "Cadena posterior, espalda, agarre",
    "movementIntent": "Barra sobre el medio pie, espalda neutra, tensar dorsales, empujar el suelo y extender cadera y rodillas a la vez.",
    "defaultReps": "6-10",
    "defaultRestSeconds": 120,
    "cues": [
      "Barra sobre el medio pie",
      "Espalda neutra",
      "Tensar dorsales",
      "Empujar el suelo, Extender cadera, Rodillas a la vez"
    ],
    "commonMistake": "Redondear la espalda; barra lejos del cuerpo",
    "substituteFamily": "deadlift_hinge",
    "sports": [
      "futbol",
      "voleibol",
      "baloncesto",
      "atletismo",
      "maraton",
      "powerlifting",
      "rugby",
      "ciclismo"
    ],
    "qualities": [
      "fuerza",
      "agarre"
    ],
    "regressionOf": "lib-peso-muerto-con-barra-hexagonal",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Fuerza: tren inferior",
    "equipmentLabelDetail": "Barra",
    "schematicPattern": "deadlift_hinge"
  },
  {
    "id": "lib-peso-muerto-rumano",
    "name": "Peso muerto rumano",
    "muscleGroup": "Piernas",
    "secondaryMuscles": [],
    "disciplines": [
      "strength",
      "hypertrophy",
      "sports"
    ],
    "equipmentRequired": [
      "gym"
    ],
    "loadType": "external_load",
    "difficulty": "intermediate",
    "jointStress": [
      "lower_back",
      "hamstring_tightness"
    ],
    "movementPattern": "Fuerza: tren inferior",
    "targetCapability": "Isquiotibiales, glúteo",
    "movementIntent": "Rodillas semiflexionadas fijas, cadera atrás, barra pegada a las piernas, bajar hasta sentir tensión en isquios.",
    "defaultReps": "6-10",
    "defaultRestSeconds": 120,
    "cues": [
      "Rodillas semiflexionadas fijas",
      "Cadera atrás",
      "Barra pegada a las piernas",
      "Bajar hasta sentir tensión en isquios"
    ],
    "commonMistake": "Convertirlo en sentadilla; espalda redondeada",
    "substituteFamily": "deadlift_hinge",
    "sports": [
      "futbol",
      "voleibol",
      "baloncesto",
      "atletismo",
      "maraton",
      "powerlifting",
      "rugby",
      "ciclismo"
    ],
    "qualities": [
      "fuerza",
      "agarre"
    ],
    "progressionOf": "lib-curl-nordico",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Fuerza: tren inferior",
    "equipmentLabelDetail": "Barra o mancuernas",
    "schematicPattern": "deadlift_hinge"
  },
  {
    "id": "lib-peso-muerto-sumo",
    "name": "Peso muerto sumo",
    "muscleGroup": "Piernas",
    "secondaryMuscles": [
      "Espalda"
    ],
    "disciplines": [
      "strength",
      "hypertrophy",
      "sports"
    ],
    "equipmentRequired": [
      "gym"
    ],
    "loadType": "external_load",
    "difficulty": "intermediate",
    "jointStress": [
      "lower_back"
    ],
    "movementPattern": "Fuerza: tren inferior",
    "targetCapability": "Glúteo, aductores, espalda",
    "movementIntent": "Pies anchos con puntas afuera, rodillas siguen los pies, pecho alto, empujar el suelo separando.",
    "defaultReps": "6-10",
    "defaultRestSeconds": 120,
    "cues": [
      "Pies anchos con puntas afuera",
      "Rodillas siguen los pies",
      "Pecho alto",
      "Empujar el suelo separando"
    ],
    "commonMistake": "Cadera sube antes que el pecho",
    "substituteFamily": "deadlift_hinge",
    "sports": [
      "futbol",
      "voleibol",
      "baloncesto",
      "atletismo",
      "maraton",
      "powerlifting",
      "rugby",
      "ciclismo"
    ],
    "qualities": [
      "fuerza",
      "agarre"
    ],
    "regressionOf": "lib-peso-muerto-con-barra-hexagonal",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Fuerza: tren inferior",
    "equipmentLabelDetail": "Barra",
    "schematicPattern": "deadlift_hinge"
  },
  {
    "id": "lib-peso-muerto-con-barra-hexagonal",
    "name": "Peso muerto con barra hexagonal",
    "muscleGroup": "Piernas",
    "secondaryMuscles": [
      "Espalda"
    ],
    "disciplines": [
      "strength",
      "hypertrophy",
      "sports"
    ],
    "equipmentRequired": [
      "gym"
    ],
    "loadType": "external_load",
    "difficulty": "beginner",
    "jointStress": [
      "lower_back"
    ],
    "movementPattern": "Fuerza: tren inferior",
    "targetCapability": "Cuádriceps, glúteo, espalda",
    "movementIntent": "Dentro de la barra, agarres laterales, pecho alto, empujar el suelo y extender.",
    "defaultReps": "6-10",
    "defaultRestSeconds": 120,
    "cues": [
      "Dentro de la barra",
      "Agarres laterales",
      "Pecho alto",
      "Empujar el suelo, Extender"
    ],
    "commonMistake": "Dejar caer la barra sin control",
    "substituteFamily": "deadlift_hinge",
    "sports": [
      "futbol",
      "voleibol",
      "baloncesto",
      "atletismo",
      "maraton",
      "powerlifting",
      "rugby",
      "ciclismo"
    ],
    "qualities": [
      "fuerza",
      "agarre"
    ],
    "progressionOf": "lib-peso-muerto-convencional",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Fuerza: tren inferior",
    "equipmentLabelDetail": "Barra hexagonal",
    "schematicPattern": "deadlift_hinge"
  },
  {
    "id": "lib-hip-thrust",
    "name": "Hip thrust",
    "muscleGroup": "Piernas",
    "secondaryMuscles": [],
    "disciplines": [
      "strength",
      "hypertrophy",
      "sports"
    ],
    "equipmentRequired": [
      "gym"
    ],
    "loadType": "external_load",
    "difficulty": "intermediate",
    "jointStress": [
      "lower_back"
    ],
    "movementPattern": "Fuerza: tren inferior",
    "targetCapability": "Glúteo",
    "movementIntent": "Espalda alta en el banco, barbilla al pecho, subir cadera hasta alinear tronco y muslos, pausa arriba.",
    "defaultReps": "6-10",
    "defaultRestSeconds": 120,
    "cues": [
      "Espalda alta en el banco",
      "Barbilla al pecho",
      "Subir cadera hasta alinear tronco",
      "Muslos, Pausa arriba"
    ],
    "commonMistake": "Hiperextender la zona lumbar",
    "substituteFamily": "deadlift_hinge",
    "sports": [
      "futbol",
      "voleibol",
      "baloncesto",
      "atletismo",
      "maraton",
      "powerlifting",
      "rugby",
      "ciclismo"
    ],
    "qualities": [
      "fuerza"
    ],
    "regressionOf": "lib-puente-de-gluteo",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Fuerza: tren inferior",
    "equipmentLabelDetail": "Barra, banco",
    "schematicPattern": "deadlift_hinge"
  },
  {
    "id": "lib-puente-de-gluteo",
    "name": "Puente de glúteo",
    "muscleGroup": "Piernas",
    "secondaryMuscles": [],
    "disciplines": [
      "strength",
      "hypertrophy",
      "sports",
      "calisthenics"
    ],
    "equipmentRequired": [
      "suelo",
      "bodyweight"
    ],
    "loadType": "bodyweight",
    "difficulty": "beginner",
    "jointStress": [
      "lower_back"
    ],
    "movementPattern": "Fuerza: tren inferior",
    "targetCapability": "Glúteo, isquios",
    "movementIntent": "Espalda en el suelo, pies cerca de la cadera, empujar con talones hasta línea hombro-rodilla.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Espalda en el suelo",
      "Pies cerca de la cadera",
      "Empujar con talones hasta línea hombro-rodilla"
    ],
    "commonMistake": "Arquear la zona lumbar",
    "substituteFamily": "deadlift_hinge",
    "sports": [
      "powerlifting",
      "fisicoculturismo",
      "futbol",
      "baloncesto"
    ],
    "qualities": [
      "fuerza",
      "movilidad"
    ],
    "progressionOf": "lib-hip-thrust",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Fuerza: tren inferior",
    "equipmentLabelDetail": "Ninguno",
    "schematicPattern": "deadlift_hinge"
  },
  {
    "id": "lib-zancada-caminando",
    "name": "Zancada caminando",
    "muscleGroup": "Piernas",
    "secondaryMuscles": [],
    "disciplines": [
      "strength",
      "hypertrophy",
      "sports"
    ],
    "equipmentRequired": [
      "bodyweight",
      "home_dumbbells",
      "gym"
    ],
    "loadType": "external_load",
    "difficulty": "beginner",
    "jointStress": [
      "knee_pain"
    ],
    "movementPattern": "Fuerza: tren inferior",
    "targetCapability": "Cuádriceps, glúteo",
    "movementIntent": "Paso largo, rodilla delantera sobre el pie, bajar vertical hasta casi tocar suelo, empujar con el talón.",
    "defaultReps": "6-10",
    "defaultRestSeconds": 120,
    "cues": [
      "Paso largo",
      "Rodilla delantera sobre el pie",
      "Bajar vertical hasta casi tocar suelo",
      "Empujar con el talón"
    ],
    "commonMistake": "Paso corto; rodilla colapsa",
    "substituteFamily": "lunge",
    "sports": [
      "futbol",
      "voleibol",
      "baloncesto",
      "atletismo",
      "maraton",
      "powerlifting",
      "rugby",
      "ciclismo"
    ],
    "qualities": [
      "fuerza"
    ],
    "progressionOf": "ex-bulgarian-split",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Fuerza: tren inferior",
    "equipmentLabelDetail": "Mancuernas opcional",
    "schematicPattern": "lunge"
  },
  {
    "id": "lib-sentadilla-bulgara",
    "name": "Sentadilla búlgara",
    "muscleGroup": "Piernas",
    "secondaryMuscles": [
      "Core"
    ],
    "disciplines": [
      "strength",
      "hypertrophy",
      "sports"
    ],
    "equipmentRequired": [
      "gym"
    ],
    "loadType": "external_load",
    "difficulty": "intermediate",
    "jointStress": [
      "knee_pain",
      "lower_back"
    ],
    "movementPattern": "Fuerza: tren inferior",
    "targetCapability": "Cuádriceps, glúteo",
    "movementIntent": "Pie trasero elevado, torso ligeramente inclinado, bajar vertical, empujar con la pierna delantera.",
    "defaultReps": "6-10",
    "defaultRestSeconds": 120,
    "cues": [
      "Pie trasero elevado",
      "Torso ligeramente inclinado",
      "Bajar vertical",
      "Empujar con la pierna delantera"
    ],
    "commonMistake": "Pie delantero muy cerca del banco",
    "substituteFamily": "squat",
    "sports": [
      "futbol",
      "voleibol",
      "baloncesto",
      "atletismo",
      "maraton",
      "powerlifting",
      "rugby",
      "ciclismo"
    ],
    "qualities": [
      "fuerza"
    ],
    "progressionOf": "lib-sentadilla-pistol",
    "regressionOf": "lib-zancada-caminando",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Fuerza: tren inferior",
    "equipmentLabelDetail": "Banco, mancuernas",
    "schematicPattern": "squat"
  },
  {
    "id": "lib-subida-al-cajon-step-up",
    "name": "Subida al cajón (step-up)",
    "muscleGroup": "Piernas",
    "secondaryMuscles": [],
    "disciplines": [
      "strength",
      "hypertrophy",
      "sports"
    ],
    "equipmentRequired": [
      "gym",
      "home_dumbbells",
      "bodyweight"
    ],
    "loadType": "external_load",
    "difficulty": "beginner",
    "jointStress": [
      "knee_pain"
    ],
    "movementPattern": "Fuerza: tren inferior",
    "targetCapability": "Cuádriceps, glúteo",
    "movementIntent": "Pie completo sobre el cajón, subir con la pierna de apoyo sin impulso del pie trasero, bajar controlado.",
    "defaultReps": "6-10",
    "defaultRestSeconds": 120,
    "cues": [
      "Pie completo sobre el cajón",
      "Subir con la pierna de apoyo sin impulso del pie trasero",
      "Bajar controlado"
    ],
    "commonMistake": "Impulsarse con la pierna de atrás",
    "substituteFamily": "lunge",
    "sports": [
      "powerlifting",
      "fisicoculturismo",
      "futbol",
      "baloncesto"
    ],
    "qualities": [
      "fuerza"
    ],
    "progressionOf": "ex-bulgarian-split",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Fuerza: tren inferior",
    "equipmentLabelDetail": "Cajón",
    "schematicPattern": "lunge"
  },
  {
    "id": "lib-curl-nordico",
    "name": "Curl nórdico",
    "muscleGroup": "Piernas",
    "secondaryMuscles": [],
    "disciplines": [
      "strength",
      "hypertrophy",
      "sports"
    ],
    "equipmentRequired": [
      "gym",
      "bodyweight",
      "suelo"
    ],
    "loadType": "external_load",
    "difficulty": "advanced",
    "jointStress": [
      "elbow_tendonitis",
      "hamstring_tightness"
    ],
    "movementPattern": "Fuerza: tren inferior",
    "targetCapability": "Isquiotibiales",
    "movementIntent": "Rodillas en el suelo, talones fijos, cuerpo recto, bajar lo más lento posible y ayudarse con las manos al subir.",
    "defaultReps": "3-6",
    "defaultRestSeconds": 180,
    "cues": [
      "Rodillas en el suelo",
      "Talones fijos",
      "Cuerpo recto",
      "Bajar lo más lento posible, Ayudarse con las manos al subir"
    ],
    "commonMistake": "Doblar la cadera al bajar",
    "substituteFamily": "deadlift_hinge",
    "sports": [
      "powerlifting",
      "fisicoculturismo",
      "futbol",
      "baloncesto"
    ],
    "qualities": [
      "fuerza"
    ],
    "regressionOf": "ex-leg-curl",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Fuerza: tren inferior",
    "equipmentLabelDetail": "Sujeción de talones",
    "schematicPattern": "deadlift_hinge"
  },
  {
    "id": "lib-elevacion-de-talones-de-pie",
    "name": "Elevación de talones de pie",
    "muscleGroup": "Piernas",
    "secondaryMuscles": [],
    "disciplines": [
      "strength",
      "hypertrophy",
      "sports",
      "endurance"
    ],
    "equipmentRequired": [
      "gym",
      "bodyweight",
      "suelo"
    ],
    "loadType": "bodyweight",
    "difficulty": "beginner",
    "jointStress": [],
    "movementPattern": "Fuerza: tren inferior",
    "targetCapability": "Gemelos",
    "movementIntent": "Talones por debajo del escalón, subir a la punta con pausa, bajar completo.",
    "defaultReps": "10-15",
    "defaultRestSeconds": 90,
    "cues": [
      "Talones por debajo del escalón",
      "Subir a la punta con pausa",
      "Bajar completo"
    ],
    "commonMistake": "Rebotar sin recorrido completo",
    "substituteFamily": "plank_core",
    "sports": [
      "powerlifting",
      "fisicoculturismo",
      "futbol",
      "baloncesto",
      "maraton",
      "atletismo",
      "voleibol"
    ],
    "qualities": [
      "fuerza",
      "resistencia"
    ],
    "regressionOf": "lib-elevacion-de-talones-sentado",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Fuerza: tren inferior",
    "equipmentLabelDetail": "Escalón, máquina",
    "schematicPattern": "plank_core"
  },
  {
    "id": "lib-sentadilla-pistol",
    "name": "Sentadilla pistol",
    "muscleGroup": "Piernas",
    "secondaryMuscles": [
      "Core"
    ],
    "disciplines": [
      "strength",
      "hypertrophy",
      "sports",
      "calisthenics"
    ],
    "equipmentRequired": [
      "suelo",
      "bodyweight"
    ],
    "loadType": "bodyweight",
    "difficulty": "advanced",
    "jointStress": [
      "knee_pain",
      "lower_back"
    ],
    "movementPattern": "Fuerza: tren inferior",
    "targetCapability": "Cuádriceps, glúteo, equilibrio",
    "movementIntent": "Pierna libre extendida adelante, bajar controlado con el talón apoyado, brazos al frente.",
    "defaultReps": "4-6",
    "defaultRestSeconds": 150,
    "cues": [
      "Pierna libre extendida adelante",
      "Bajar controlado con el talón apoyado",
      "Brazos al frente"
    ],
    "commonMistake": "Talón se despega; caída al fondo",
    "substituteFamily": "squat",
    "sports": [
      "futbol",
      "voleibol",
      "baloncesto",
      "atletismo",
      "maraton",
      "powerlifting",
      "rugby",
      "ciclismo"
    ],
    "qualities": [
      "fuerza",
      "equilibrio"
    ],
    "regressionOf": "ex-bulgarian-split",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Fuerza: tren inferior",
    "equipmentLabelDetail": "Ninguno",
    "schematicPattern": "squat"
  },
  {
    "id": "lib-press-de-banca-con-barra",
    "name": "Press de banca con barra",
    "muscleGroup": "Pecho",
    "secondaryMuscles": [
      "Brazos",
      "Hombros"
    ],
    "disciplines": [
      "strength",
      "hypertrophy",
      "sports"
    ],
    "equipmentRequired": [
      "gym"
    ],
    "loadType": "external_load",
    "difficulty": "intermediate",
    "jointStress": [
      "shoulder_impingement",
      "wrist_pain"
    ],
    "movementPattern": "Fuerza: empuje",
    "targetCapability": "Pecho, tríceps, deltoides",
    "movementIntent": "Escápulas atrás y abajo, pies firmes, bajar la barra al pecho medio, codos a unos 45 grados, empujar.",
    "defaultReps": "6-10",
    "defaultRestSeconds": 120,
    "cues": [
      "Escápulas atrás",
      "Abajo",
      "Pies firmes",
      "Bajar la barra al pecho medio, Codos a unos 45 grados, Empujar"
    ],
    "commonMistake": "Codos abiertos a 90 grados; rebotar",
    "substituteFamily": "bench_press",
    "sports": [
      "natacion",
      "remo",
      "boxeo",
      "judo",
      "voleibol",
      "escalada_deportiva",
      "fisicoculturismo"
    ],
    "qualities": [
      "fuerza"
    ],
    "progressionOf": "ex-incline-db-press",
    "regressionOf": "lib-press-de-banca-con-mancuernas",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Fuerza: empuje",
    "equipmentLabelDetail": "Barra, banco",
    "schematicPattern": "bench_press"
  },
  {
    "id": "lib-press-inclinado-con-mancuernas",
    "name": "Press inclinado con mancuernas",
    "muscleGroup": "Pecho",
    "secondaryMuscles": [
      "Hombros"
    ],
    "disciplines": [
      "strength",
      "hypertrophy",
      "sports"
    ],
    "equipmentRequired": [
      "gym"
    ],
    "loadType": "external_load",
    "difficulty": "intermediate",
    "jointStress": [
      "shoulder_impingement",
      "wrist_pain"
    ],
    "movementPattern": "Fuerza: empuje",
    "targetCapability": "Pecho alto, deltoides",
    "movementIntent": "Banco a 30 grados, mancuernas a los lados del pecho, empujar juntando ligeramente arriba.",
    "defaultReps": "6-10",
    "defaultRestSeconds": 120,
    "cues": [
      "Banco a 30 grados",
      "Mancuernas a los lados del pecho",
      "Empujar juntando ligeramente arriba"
    ],
    "commonMistake": "Banco muy inclinado; hombros adelantados",
    "substituteFamily": "bench_press",
    "sports": [
      "natacion",
      "remo",
      "boxeo",
      "judo",
      "voleibol",
      "escalada_deportiva",
      "fisicoculturismo"
    ],
    "qualities": [
      "fuerza"
    ],
    "regressionOf": "lib-press-de-banca-con-mancuernas",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Fuerza: empuje",
    "equipmentLabelDetail": "Mancuernas, banco",
    "schematicPattern": "bench_press"
  },
  {
    "id": "lib-press-militar-de-pie",
    "name": "Press militar de pie",
    "muscleGroup": "Hombros",
    "secondaryMuscles": [
      "Brazos",
      "Core"
    ],
    "disciplines": [
      "strength",
      "hypertrophy",
      "sports"
    ],
    "equipmentRequired": [
      "gym"
    ],
    "loadType": "external_load",
    "difficulty": "intermediate",
    "jointStress": [
      "shoulder_impingement",
      "wrist_pain"
    ],
    "movementPattern": "Fuerza: empuje",
    "targetCapability": "Hombros, tríceps, core",
    "movementIntent": "Glúteos y abdomen apretados, barra desde clavículas, mover la cabeza atrás y adelante bajo la barra.",
    "defaultReps": "6-10",
    "defaultRestSeconds": 120,
    "cues": [
      "Glúteos",
      "Abdomen apretados",
      "Barra desde clavículas",
      "Mover la cabeza atrás, Adelante bajo la barra"
    ],
    "commonMistake": "Arquear la espalda baja",
    "substituteFamily": "overhead_press",
    "sports": [
      "natacion",
      "remo",
      "boxeo",
      "judo",
      "voleibol",
      "escalada_deportiva",
      "fisicoculturismo"
    ],
    "qualities": [
      "fuerza"
    ],
    "progressionOf": "lib-envion-jerk",
    "regressionOf": "lib-press-de-hombros-con-mancuernas",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Fuerza: empuje",
    "equipmentLabelDetail": "Barra",
    "schematicPattern": "overhead_press"
  },
  {
    "id": "lib-press-de-hombros-con-mancuernas",
    "name": "Press de hombros con mancuernas",
    "muscleGroup": "Hombros",
    "secondaryMuscles": [
      "Brazos"
    ],
    "disciplines": [
      "strength",
      "hypertrophy",
      "sports"
    ],
    "equipmentRequired": [
      "gym",
      "home_dumbbells"
    ],
    "loadType": "external_load",
    "difficulty": "beginner",
    "jointStress": [
      "shoulder_impingement",
      "wrist_pain"
    ],
    "movementPattern": "Fuerza: empuje",
    "targetCapability": "Deltoides, tríceps",
    "movementIntent": "Codos ligeramente al frente del cuerpo, empujar hasta extender sin chocar las mancuernas.",
    "defaultReps": "6-10",
    "defaultRestSeconds": 120,
    "cues": [
      "Codos ligeramente al frente del cuerpo",
      "Empujar hasta extender sin chocar las mancuernas"
    ],
    "commonMistake": "Costillas abiertas hacia arriba",
    "substituteFamily": "overhead_press",
    "sports": [
      "natacion",
      "remo",
      "boxeo",
      "judo",
      "voleibol",
      "escalada_deportiva",
      "fisicoculturismo"
    ],
    "qualities": [
      "fuerza"
    ],
    "progressionOf": "ex-ohp-barbell",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Fuerza: empuje",
    "equipmentLabelDetail": "Mancuernas",
    "schematicPattern": "overhead_press"
  },
  {
    "id": "lib-fondos-en-paralelas",
    "name": "Fondos en paralelas",
    "muscleGroup": "Pecho",
    "secondaryMuscles": [
      "Brazos",
      "Hombros"
    ],
    "disciplines": [
      "strength",
      "hypertrophy",
      "sports",
      "calisthenics"
    ],
    "equipmentRequired": [
      "paralelas",
      "barras_paralelas"
    ],
    "loadType": "bodyweight",
    "difficulty": "intermediate",
    "jointStress": [
      "shoulder_impingement"
    ],
    "movementPattern": "Fuerza: empuje",
    "targetCapability": "Pecho, tríceps",
    "movementIntent": "Hombros bajos, torso ligeramente adelantado, bajar hasta codos 90 grados, subir sin encoger hombros.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Hombros bajos",
      "Torso ligeramente adelantado",
      "Bajar hasta codos 90 grados",
      "Subir sin encoger hombros"
    ],
    "commonMistake": "Bajar demasiado profundo con hombros adelantados",
    "substituteFamily": "dip_bars",
    "sports": [
      "powerlifting",
      "fisicoculturismo",
      "futbol",
      "baloncesto"
    ],
    "qualities": [
      "fuerza"
    ],
    "progressionOf": "ex-weighted-dip",
    "regressionOf": "lib-fondos-en-banco",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Fuerza: empuje",
    "equipmentLabelDetail": "Paralelas",
    "schematicPattern": "dip_bars"
  },
  {
    "id": "lib-press-landmine",
    "name": "Press landmine",
    "muscleGroup": "Pecho",
    "secondaryMuscles": [
      "Hombros"
    ],
    "disciplines": [
      "strength",
      "hypertrophy",
      "sports"
    ],
    "equipmentRequired": [
      "gym"
    ],
    "loadType": "external_load",
    "difficulty": "beginner",
    "jointStress": [
      "shoulder_impingement",
      "wrist_pain"
    ],
    "movementPattern": "Fuerza: empuje",
    "targetCapability": "Hombro, pecho alto",
    "movementIntent": "Una mano o dos, empujar en arco hacia delante y arriba con el torso firme.",
    "defaultReps": "6-10",
    "defaultRestSeconds": 120,
    "cues": [
      "Una mano o dos",
      "Empujar en arco hacia delante",
      "Arriba con el torso firme"
    ],
    "commonMistake": "Girar el tronco para ayudarse",
    "substituteFamily": "overhead_press",
    "sports": [
      "natacion",
      "remo",
      "boxeo",
      "judo",
      "voleibol",
      "escalada_deportiva",
      "fisicoculturismo"
    ],
    "qualities": [
      "fuerza"
    ],
    "progressionOf": "ex-ohp-barbell",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Fuerza: empuje",
    "equipmentLabelDetail": "Barra, landmine",
    "schematicPattern": "overhead_press"
  },
  {
    "id": "lib-flexion-de-brazos-estandar",
    "name": "Flexión de brazos estándar",
    "muscleGroup": "Pecho",
    "secondaryMuscles": [
      "Brazos",
      "Hombros"
    ],
    "disciplines": [
      "strength",
      "hypertrophy",
      "sports",
      "calisthenics"
    ],
    "equipmentRequired": [
      "suelo",
      "bodyweight"
    ],
    "loadType": "bodyweight",
    "difficulty": "beginner",
    "jointStress": [
      "wrist_pain"
    ],
    "movementPattern": "Fuerza: empuje",
    "targetCapability": "Pecho, tríceps, core",
    "movementIntent": "Manos bajo hombros, cuerpo en línea recta, codos a 45 grados, pecho casi al suelo.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Manos bajo hombros",
      "Cuerpo en línea recta",
      "Codos a 45 grados",
      "Pecho casi al suelo"
    ],
    "commonMistake": "Cadera caída; cuello adelantado",
    "substituteFamily": "pushup",
    "sports": [
      "powerlifting",
      "fisicoculturismo",
      "futbol",
      "baloncesto"
    ],
    "qualities": [
      "fuerza"
    ],
    "progressionOf": "lib-flexiones-en-diamante",
    "regressionOf": "ex-incline-pushup",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Fuerza: empuje",
    "equipmentLabelDetail": "Ninguno",
    "schematicPattern": "pushup"
  },
  {
    "id": "lib-press-de-banca-con-mancuernas",
    "name": "Press de banca con mancuernas",
    "muscleGroup": "Pecho",
    "secondaryMuscles": [
      "Hombros"
    ],
    "disciplines": [
      "strength",
      "hypertrophy",
      "sports"
    ],
    "equipmentRequired": [
      "gym"
    ],
    "loadType": "external_load",
    "difficulty": "beginner",
    "jointStress": [
      "shoulder_impingement",
      "wrist_pain"
    ],
    "movementPattern": "Fuerza: empuje",
    "targetCapability": "Pecho",
    "movementIntent": "Mancuernas sobre el pecho, bajar con codos a 45 grados, empujar sin chocar arriba.",
    "defaultReps": "6-10",
    "defaultRestSeconds": 120,
    "cues": [
      "Mancuernas sobre el pecho",
      "Bajar con codos a 45 grados",
      "Empujar sin chocar arriba"
    ],
    "commonMistake": "Bajar con los codos abiertos",
    "substituteFamily": "bench_press",
    "sports": [
      "natacion",
      "remo",
      "boxeo",
      "judo",
      "voleibol",
      "escalada_deportiva",
      "fisicoculturismo"
    ],
    "qualities": [
      "fuerza"
    ],
    "progressionOf": "ex-bench-barbell",
    "regressionOf": "ex-strict-pushup",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Fuerza: empuje",
    "equipmentLabelDetail": "Mancuernas, banco",
    "schematicPattern": "bench_press"
  },
  {
    "id": "lib-dominada-pronada",
    "name": "Dominada pronada",
    "muscleGroup": "Espalda",
    "secondaryMuscles": [
      "Brazos",
      "Core"
    ],
    "disciplines": [
      "strength",
      "hypertrophy",
      "sports",
      "calisthenics"
    ],
    "equipmentRequired": [
      "barra_fija",
      "gym"
    ],
    "loadType": "bodyweight",
    "difficulty": "intermediate",
    "jointStress": [
      "elbow_tendonitis"
    ],
    "movementPattern": "Fuerza: tracción",
    "targetCapability": "Dorsal, bíceps, core",
    "movementIntent": "Agarre más ancho que hombros, bajar hombros antes de subir, barbilla sobre la barra, bajar controlado.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Agarre más ancho que hombros",
      "Bajar hombros antes de subir",
      "Barbilla sobre la barra",
      "Bajar controlado"
    ],
    "commonMistake": "Balanceo (kipping) no intencionado; recorrido corto",
    "substituteFamily": "pullup_bar",
    "sports": [
      "natacion",
      "remo",
      "boxeo",
      "judo",
      "voleibol",
      "escalada_deportiva",
      "fisicoculturismo"
    ],
    "qualities": [
      "fuerza",
      "agarre"
    ],
    "progressionOf": "ex-weighted-pullup",
    "regressionOf": "ex-neg-pullup",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Fuerza: tracción",
    "equipmentLabelDetail": "Barra",
    "schematicPattern": "pullup_bar"
  },
  {
    "id": "lib-dominada-supina-chin-up",
    "name": "Dominada supina (chin-up)",
    "muscleGroup": "Espalda",
    "secondaryMuscles": [
      "Brazos"
    ],
    "disciplines": [
      "strength",
      "hypertrophy",
      "sports",
      "calisthenics"
    ],
    "equipmentRequired": [
      "barra_fija",
      "gym"
    ],
    "loadType": "bodyweight",
    "difficulty": "intermediate",
    "jointStress": [
      "elbow_tendonitis"
    ],
    "movementPattern": "Fuerza: tracción",
    "targetCapability": "Dorsal, bíceps",
    "movementIntent": "Palmas hacia ti al ancho de hombros, tirar codos hacia las costillas.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Palmas hacia ti al ancho de hombros",
      "Tirar codos hacia las costillas"
    ],
    "commonMistake": "Encoger hombros hacia las orejas",
    "substituteFamily": "pullup_bar",
    "sports": [
      "natacion",
      "remo",
      "boxeo",
      "judo",
      "voleibol",
      "escalada_deportiva",
      "fisicoculturismo"
    ],
    "qualities": [
      "fuerza",
      "agarre"
    ],
    "progressionOf": "ex-strict-pullup",
    "regressionOf": "ex-aust-row",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Fuerza: tracción",
    "equipmentLabelDetail": "Barra",
    "schematicPattern": "pullup_bar"
  },
  {
    "id": "lib-remo-con-barra",
    "name": "Remo con barra",
    "muscleGroup": "Espalda",
    "secondaryMuscles": [
      "Brazos",
      "Core"
    ],
    "disciplines": [
      "strength",
      "hypertrophy",
      "sports"
    ],
    "equipmentRequired": [
      "gym"
    ],
    "loadType": "external_load",
    "difficulty": "intermediate",
    "jointStress": [
      "lower_back"
    ],
    "movementPattern": "Fuerza: tracción",
    "targetCapability": "Dorsal, romboides, espalda baja",
    "movementIntent": "Torso a 45 grados, espalda neutra, llevar la barra al abdomen, codos cerca del cuerpo.",
    "defaultReps": "6-10",
    "defaultRestSeconds": 120,
    "cues": [
      "Torso a 45 grados",
      "Espalda neutra",
      "Llevar la barra al abdomen",
      "Codos cerca del cuerpo"
    ],
    "commonMistake": "Usar impulso del tronco",
    "substituteFamily": "row_pull",
    "sports": [
      "natacion",
      "remo",
      "boxeo",
      "judo",
      "voleibol",
      "escalada_deportiva",
      "fisicoculturismo"
    ],
    "qualities": [
      "fuerza"
    ],
    "regressionOf": "ex-db-row",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Fuerza: tracción",
    "equipmentLabelDetail": "Barra",
    "schematicPattern": "row_pull"
  },
  {
    "id": "lib-remo-con-mancuerna-a-una-mano",
    "name": "Remo con mancuerna a una mano",
    "muscleGroup": "Espalda",
    "secondaryMuscles": [
      "Brazos"
    ],
    "disciplines": [
      "strength",
      "hypertrophy",
      "sports"
    ],
    "equipmentRequired": [
      "gym"
    ],
    "loadType": "external_load",
    "difficulty": "beginner",
    "jointStress": [],
    "movementPattern": "Fuerza: tracción",
    "targetCapability": "Dorsal, romboides",
    "movementIntent": "Apoyo en banco, espalda plana, subir el codo hacia la cadera.",
    "defaultReps": "6-10",
    "defaultRestSeconds": 120,
    "cues": [
      "Apoyo en banco",
      "Espalda plana",
      "Subir el codo hacia la cadera"
    ],
    "commonMistake": "Girar el torso",
    "substituteFamily": "row_pull",
    "sports": [
      "natacion",
      "remo",
      "boxeo",
      "judo",
      "voleibol",
      "escalada_deportiva",
      "fisicoculturismo"
    ],
    "qualities": [
      "fuerza"
    ],
    "progressionOf": "ex-barbell-row",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Fuerza: tracción",
    "equipmentLabelDetail": "Mancuerna, banco",
    "schematicPattern": "row_pull"
  },
  {
    "id": "lib-jalon-al-pecho",
    "name": "Jalón al pecho",
    "muscleGroup": "Espalda",
    "secondaryMuscles": [
      "Brazos"
    ],
    "disciplines": [
      "strength",
      "hypertrophy",
      "sports"
    ],
    "equipmentRequired": [
      "gym"
    ],
    "loadType": "external_load",
    "difficulty": "beginner",
    "jointStress": [],
    "movementPattern": "Fuerza: tracción",
    "targetCapability": "Dorsal, bíceps",
    "movementIntent": "Pecho alto, bajar la barra a la clavícula llevando codos abajo, controlar la subida.",
    "defaultReps": "6-10",
    "defaultRestSeconds": 120,
    "cues": [
      "Pecho alto",
      "Bajar la barra a la clavícula llevando codos abajo",
      "Controlar la subida"
    ],
    "commonMistake": "Inclinarse atrás y jalar con la espalda baja",
    "substituteFamily": "pullup_bar",
    "sports": [
      "powerlifting",
      "fisicoculturismo",
      "futbol",
      "baloncesto"
    ],
    "qualities": [
      "fuerza"
    ],
    "progressionOf": "ex-strict-pullup",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Fuerza: tracción",
    "equipmentLabelDetail": "Polea",
    "schematicPattern": "pullup_bar"
  },
  {
    "id": "lib-remo-en-polea-sentado",
    "name": "Remo en polea sentado",
    "muscleGroup": "Espalda",
    "secondaryMuscles": [
      "Brazos"
    ],
    "disciplines": [
      "strength",
      "hypertrophy",
      "sports"
    ],
    "equipmentRequired": [
      "gym"
    ],
    "loadType": "external_load",
    "difficulty": "beginner",
    "jointStress": [],
    "movementPattern": "Fuerza: tracción",
    "targetCapability": "Dorsal, romboides",
    "movementIntent": "Pecho alto, llevar el agarre al abdomen, juntar escápulas, volver sin redondear.",
    "defaultReps": "6-10",
    "defaultRestSeconds": 120,
    "cues": [
      "Pecho alto",
      "Llevar el agarre al abdomen",
      "Juntar escápulas",
      "Volver sin redondear"
    ],
    "commonMistake": "Balancear todo el torso",
    "substituteFamily": "row_pull",
    "sports": [
      "natacion",
      "remo",
      "boxeo",
      "judo",
      "voleibol",
      "escalada_deportiva",
      "fisicoculturismo"
    ],
    "qualities": [
      "fuerza"
    ],
    "progressionOf": "ex-barbell-row",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Fuerza: tracción",
    "equipmentLabelDetail": "Polea",
    "schematicPattern": "row_pull"
  },
  {
    "id": "lib-remo-australiano",
    "name": "Remo australiano",
    "muscleGroup": "Espalda",
    "secondaryMuscles": [
      "Brazos"
    ],
    "disciplines": [
      "strength",
      "hypertrophy",
      "sports",
      "calisthenics"
    ],
    "equipmentRequired": [
      "barra_fija",
      "anillas"
    ],
    "loadType": "bodyweight",
    "difficulty": "beginner",
    "jointStress": [],
    "movementPattern": "Fuerza: tracción",
    "targetCapability": "Dorsal, bíceps",
    "movementIntent": "Cuerpo recto bajo la barra, jalar el pecho hacia la barra, codos cerca.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Cuerpo recto bajo la barra",
      "Jalar el pecho hacia la barra",
      "Codos cerca"
    ],
    "commonMistake": "Cadera caída",
    "substituteFamily": "row_pull",
    "sports": [
      "natacion",
      "remo",
      "boxeo",
      "judo",
      "voleibol",
      "escalada_deportiva",
      "fisicoculturismo"
    ],
    "qualities": [
      "fuerza"
    ],
    "progressionOf": "ex-strict-pullup",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Fuerza: tracción",
    "equipmentLabelDetail": "Barra baja o anillas",
    "schematicPattern": "row_pull"
  },
  {
    "id": "lib-face-pull",
    "name": "Face pull",
    "muscleGroup": "Hombros",
    "secondaryMuscles": [],
    "disciplines": [
      "strength",
      "hypertrophy",
      "sports"
    ],
    "equipmentRequired": [
      "gym"
    ],
    "loadType": "external_load",
    "difficulty": "beginner",
    "jointStress": [],
    "movementPattern": "Fuerza: tracción",
    "targetCapability": "Deltoides posterior, manguito",
    "movementIntent": "Polea a la altura de la cara, jalar hacia la frente abriendo codos, rotar externamente.",
    "defaultReps": "6-10",
    "defaultRestSeconds": 120,
    "cues": [
      "Polea a la altura de la cara",
      "Jalar hacia la frente abriendo codos",
      "Rotar externamente"
    ],
    "commonMistake": "Usar demasiado peso y echar el torso atrás",
    "substituteFamily": "row_pull",
    "sports": [
      "natacion",
      "remo",
      "boxeo",
      "judo",
      "voleibol",
      "escalada_deportiva",
      "fisicoculturismo"
    ],
    "qualities": [
      "fuerza"
    ],
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Fuerza: tracción",
    "equipmentLabelDetail": "Polea con cuerda",
    "schematicPattern": "row_pull"
  },
  {
    "id": "lib-dominada-con-agarre-neutro",
    "name": "Dominada con agarre neutro",
    "muscleGroup": "Espalda",
    "secondaryMuscles": [
      "Brazos"
    ],
    "disciplines": [
      "strength",
      "hypertrophy",
      "sports",
      "calisthenics"
    ],
    "equipmentRequired": [
      "paralelas",
      "barras_paralelas"
    ],
    "loadType": "bodyweight",
    "difficulty": "intermediate",
    "jointStress": [
      "elbow_tendonitis"
    ],
    "movementPattern": "Fuerza: tracción",
    "targetCapability": "Dorsal, bíceps",
    "movementIntent": "Palmas enfrentadas, tirar el pecho hacia las manos, bajar completo.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Palmas enfrentadas",
      "Tirar el pecho hacia las manos",
      "Bajar completo"
    ],
    "commonMistake": "Medio recorrido abajo",
    "substituteFamily": "pullup_bar",
    "sports": [
      "natacion",
      "remo",
      "boxeo",
      "judo",
      "voleibol",
      "escalada_deportiva",
      "fisicoculturismo"
    ],
    "qualities": [
      "fuerza",
      "agarre"
    ],
    "progressionOf": "ex-strict-pullup",
    "regressionOf": "ex-aust-row",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Fuerza: tracción",
    "equipmentLabelDetail": "Barras paralelas",
    "schematicPattern": "pullup_bar"
  },
  {
    "id": "lib-plancha-frontal",
    "name": "Plancha frontal",
    "muscleGroup": "Core",
    "secondaryMuscles": [],
    "disciplines": [
      "strength",
      "hypertrophy",
      "sports",
      "calisthenics"
    ],
    "equipmentRequired": [
      "suelo",
      "bodyweight"
    ],
    "loadType": "isometric",
    "difficulty": "beginner",
    "jointStress": [],
    "movementPattern": "Fuerza: core y acarreos",
    "targetCapability": "Core",
    "movementIntent": "Antebrazos bajo hombros, glúteos y abdomen apretados, cuerpo recto, respirar.",
    "defaultReps": "25s",
    "defaultHoldSeconds": 25,
    "defaultRestSeconds": 75,
    "cues": [
      "Antebrazos bajo hombros",
      "Glúteos",
      "Abdomen apretados",
      "Cuerpo recto, Respirar"
    ],
    "commonMistake": "Cadera caída o muy alta",
    "substituteFamily": "plank_core",
    "sports": [
      "powerlifting",
      "fisicoculturismo",
      "futbol",
      "baloncesto"
    ],
    "qualities": [
      "fuerza"
    ],
    "progressionOf": "lib-rueda-abdominal",
    "regressionOf": "lib-bird-dog",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Fuerza: core y acarreos",
    "equipmentLabelDetail": "Ninguno",
    "schematicPattern": "plank_core"
  },
  {
    "id": "lib-plancha-lateral",
    "name": "Plancha lateral",
    "muscleGroup": "Piernas",
    "secondaryMuscles": [],
    "disciplines": [
      "strength",
      "hypertrophy",
      "sports",
      "calisthenics"
    ],
    "equipmentRequired": [
      "suelo",
      "bodyweight"
    ],
    "loadType": "isometric",
    "difficulty": "beginner",
    "jointStress": [],
    "movementPattern": "Fuerza: core y acarreos",
    "targetCapability": "Oblicuos, glúteo medio",
    "movementIntent": "Codo bajo el hombro, cadera elevada formando línea recta.",
    "defaultReps": "25s",
    "defaultHoldSeconds": 25,
    "defaultRestSeconds": 75,
    "cues": [
      "Codo bajo el hombro",
      "Cadera elevada formando línea recta"
    ],
    "commonMistake": "Cadera cae hacia el suelo",
    "substituteFamily": "plank_core",
    "sports": [
      "powerlifting",
      "fisicoculturismo",
      "futbol",
      "baloncesto"
    ],
    "qualities": [
      "fuerza"
    ],
    "progressionOf": "lib-copenhagen-plank",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Fuerza: core y acarreos",
    "equipmentLabelDetail": "Ninguno",
    "schematicPattern": "plank_core"
  },
  {
    "id": "lib-rueda-abdominal",
    "name": "Rueda abdominal",
    "muscleGroup": "Espalda",
    "secondaryMuscles": [
      "Brazos",
      "Core"
    ],
    "disciplines": [
      "strength",
      "hypertrophy",
      "sports"
    ],
    "equipmentRequired": [
      "bodyweight",
      "suelo",
      "gym",
      "home_dumbbells"
    ],
    "loadType": "external_load",
    "difficulty": "advanced",
    "jointStress": [
      "lower_back"
    ],
    "movementPattern": "Fuerza: core y acarreos",
    "targetCapability": "Core, dorsal",
    "movementIntent": "Pelvis ligeramente atrás, extender sin arquear lumbar, volver con el abdomen.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Pelvis ligeramente atrás",
      "Extender sin arquear lumbar",
      "Volver con el abdomen"
    ],
    "commonMistake": "Hundir la zona lumbar",
    "substituteFamily": "plank_core",
    "sports": [
      "powerlifting",
      "fisicoculturismo",
      "futbol",
      "baloncesto"
    ],
    "qualities": [
      "fuerza"
    ],
    "regressionOf": "lib-plancha-frontal",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Fuerza: core y acarreos",
    "equipmentLabelDetail": "Rueda",
    "schematicPattern": "plank_core"
  },
  {
    "id": "lib-pallof-press",
    "name": "Pallof press",
    "muscleGroup": "Core",
    "secondaryMuscles": [],
    "disciplines": [
      "strength",
      "hypertrophy",
      "sports",
      "mobility"
    ],
    "equipmentRequired": [
      "gym",
      "bandas_elasticas"
    ],
    "loadType": "external_load",
    "difficulty": "beginner",
    "jointStress": [
      "shoulder_impingement",
      "wrist_pain"
    ],
    "movementPattern": "Fuerza: core y acarreos",
    "targetCapability": "Core antirrotación",
    "movementIntent": "De lado a la polea, empujar al frente y resistir la rotación.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "De lado a la polea",
      "Empujar al frente",
      "Resistir la rotación"
    ],
    "commonMistake": "Dejar que el torso gire",
    "substituteFamily": "plank_core",
    "sports": [
      "natacion",
      "remo",
      "boxeo",
      "judo",
      "voleibol",
      "escalada_deportiva",
      "fisicoculturismo"
    ],
    "qualities": [
      "fuerza"
    ],
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Fuerza: core y acarreos",
    "equipmentLabelDetail": "Polea o banda",
    "schematicPattern": "plank_core"
  },
  {
    "id": "lib-paseo-del-granjero",
    "name": "Paseo del granjero",
    "muscleGroup": "Espalda",
    "secondaryMuscles": [
      "Brazos",
      "Core"
    ],
    "disciplines": [
      "strength",
      "hypertrophy",
      "sports"
    ],
    "equipmentRequired": [
      "gym",
      "home_dumbbells"
    ],
    "loadType": "external_load",
    "difficulty": "beginner",
    "jointStress": [],
    "movementPattern": "Fuerza: core y acarreos",
    "targetCapability": "Agarre, trapecio, core",
    "movementIntent": "Postura alta, pasos cortos, hombros atrás, no inclinarse.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Postura alta",
      "Pasos cortos",
      "Hombros atrás",
      "No inclinarse"
    ],
    "commonMistake": "Hombros adelantados; pasos desiguales",
    "substituteFamily": "plank_core",
    "sports": [
      "powerlifting",
      "fisicoculturismo",
      "futbol",
      "baloncesto"
    ],
    "qualities": [
      "fuerza",
      "agarre"
    ],
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Fuerza: core y acarreos",
    "equipmentLabelDetail": "Mancuernas",
    "schematicPattern": "plank_core"
  },
  {
    "id": "lib-elevacion-de-piernas-colgado",
    "name": "Elevación de piernas colgado",
    "muscleGroup": "Core",
    "secondaryMuscles": [],
    "disciplines": [
      "strength",
      "hypertrophy",
      "sports",
      "calisthenics"
    ],
    "equipmentRequired": [
      "barra_fija",
      "gym"
    ],
    "loadType": "external_load",
    "difficulty": "intermediate",
    "jointStress": [],
    "movementPattern": "Fuerza: core y acarreos",
    "targetCapability": "Flexores de cadera, abdomen",
    "movementIntent": "Colgar activo, subir piernas controlando sin balanceo, bajar lento.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Colgar activo",
      "Subir piernas controlando sin balanceo",
      "Bajar lento"
    ],
    "commonMistake": "Balanceo de todo el cuerpo",
    "substituteFamily": "pullup_bar",
    "sports": [
      "powerlifting",
      "fisicoculturismo",
      "futbol",
      "baloncesto"
    ],
    "qualities": [
      "fuerza",
      "agarre"
    ],
    "progressionOf": "lib-toes-to-bar",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Fuerza: core y acarreos",
    "equipmentLabelDetail": "Barra",
    "schematicPattern": "pullup_bar"
  },
  {
    "id": "lib-bicho-muerto-dead-bug",
    "name": "Bicho muerto (dead bug)",
    "muscleGroup": "Core",
    "secondaryMuscles": [],
    "disciplines": [
      "strength",
      "hypertrophy",
      "sports",
      "mobility"
    ],
    "equipmentRequired": [
      "suelo",
      "bodyweight"
    ],
    "loadType": "bodyweight",
    "difficulty": "beginner",
    "jointStress": [],
    "movementPattern": "Fuerza: core y acarreos",
    "targetCapability": "Core profundo",
    "movementIntent": "Espalda baja pegada al suelo, extender brazo y pierna opuestos sin arquear.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Espalda baja pegada al suelo",
      "Extender brazo",
      "Pierna opuestos sin arquear"
    ],
    "commonMistake": "Despegar la lumbar",
    "substituteFamily": "plank_core",
    "sports": [
      "powerlifting",
      "fisicoculturismo",
      "futbol",
      "baloncesto"
    ],
    "qualities": [
      "fuerza"
    ],
    "progressionOf": "ex-hollow-hold",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Fuerza: core y acarreos",
    "equipmentLabelDetail": "Ninguno",
    "schematicPattern": "plank_core"
  },
  {
    "id": "lib-bird-dog",
    "name": "Bird dog",
    "muscleGroup": "Piernas",
    "secondaryMuscles": [
      "Core",
      "Espalda"
    ],
    "disciplines": [
      "strength",
      "hypertrophy",
      "sports",
      "mobility"
    ],
    "equipmentRequired": [
      "suelo",
      "bodyweight"
    ],
    "loadType": "bodyweight",
    "difficulty": "beginner",
    "jointStress": [],
    "movementPattern": "Fuerza: core y acarreos",
    "targetCapability": "Core, glúteo, espalda",
    "movementIntent": "Cuatro apoyos, extender brazo y pierna opuestos manteniendo la cadera nivelada.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Cuatro apoyos",
      "Extender brazo",
      "Pierna opuestos manteniendo la cadera nivelada"
    ],
    "commonMistake": "Rotar la cadera",
    "substituteFamily": "plank_core",
    "sports": [
      "powerlifting",
      "fisicoculturismo",
      "futbol",
      "baloncesto"
    ],
    "qualities": [
      "fuerza"
    ],
    "progressionOf": "lib-plancha-frontal",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Fuerza: core y acarreos",
    "equipmentLabelDetail": "Ninguno",
    "schematicPattern": "plank_core"
  },
  {
    "id": "lib-hollow-body-hold",
    "name": "Hollow body hold",
    "muscleGroup": "Core",
    "secondaryMuscles": [],
    "disciplines": [
      "strength",
      "hypertrophy",
      "sports",
      "calisthenics"
    ],
    "equipmentRequired": [
      "suelo",
      "bodyweight"
    ],
    "loadType": "isometric",
    "difficulty": "intermediate",
    "jointStress": [],
    "movementPattern": "Fuerza: core y acarreos",
    "targetCapability": "Abdomen",
    "movementIntent": "Lumbar pegada al suelo, brazos y piernas extendidos y elevados, cuerpo en forma de banana.",
    "defaultReps": "25s",
    "defaultHoldSeconds": 25,
    "defaultRestSeconds": 75,
    "cues": [
      "Lumbar pegada al suelo",
      "Brazos",
      "Piernas extendidos",
      "Elevados, Cuerpo en forma de banana"
    ],
    "commonMistake": "Lumbar se despega",
    "substituteFamily": "plank_core",
    "sports": [
      "powerlifting",
      "fisicoculturismo",
      "futbol",
      "baloncesto"
    ],
    "qualities": [
      "fuerza"
    ],
    "progressionOf": "lib-dragon-flag",
    "regressionOf": "lib-bicho-muerto-dead-bug",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Fuerza: core y acarreos",
    "equipmentLabelDetail": "Ninguno",
    "schematicPattern": "plank_core"
  }
];
