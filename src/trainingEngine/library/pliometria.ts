import type { EngineExerciseEntry } from '../types.js';

export const LIBRARY_PLIOMETRIA_EXERCISES: readonly EngineExerciseEntry[] = [
  {
    "id": "lib-salto-al-cajon",
    "name": "Salto al cajón",
    "muscleGroup": "Piernas",
    "secondaryMuscles": [],
    "disciplines": [
      "speed_power",
      "sports"
    ],
    "equipmentRequired": [
      "gym",
      "home_dumbbells",
      "bodyweight"
    ],
    "loadType": "external_load",
    "difficulty": "intermediate",
    "jointStress": [
      "knee_pain"
    ],
    "movementPattern": "Pliometría y potencia",
    "targetCapability": "Potencia de piernas",
    "movementIntent": "Balanceo de brazos, salto vertical, aterrizaje suave sobre el cajón, bajar caminando.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Balanceo de brazos",
      "Salto vertical",
      "Aterrizaje suave sobre el cajón",
      "Bajar caminando"
    ],
    "commonMistake": "Bajar saltando del cajón",
    "substituteFamily": "jump_plyo",
    "sports": [
      "baloncesto",
      "voleibol",
      "futbol",
      "atletismo",
      "tenis",
      "rugby",
      "balonmano"
    ],
    "qualities": [
      "potencia"
    ],
    "progressionOf": "lib-salto-en-profundidad-drop-jump",
    "regressionOf": "lib-sentadilla-con-salto",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Pliometría y potencia",
    "equipmentLabelDetail": "Cajón",
    "schematicPattern": "jump_plyo"
  },
  {
    "id": "lib-salto-en-profundidad-drop-jump",
    "name": "Salto en profundidad (drop jump)",
    "muscleGroup": "Piernas",
    "secondaryMuscles": [],
    "disciplines": [
      "speed_power",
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
      "knee_pain"
    ],
    "movementPattern": "Pliometría y potencia",
    "targetCapability": "Reactividad",
    "movementIntent": "Bajar del cajón, contacto muy breve con el suelo y saltar de inmediato.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Bajar del cajón",
      "Contacto muy breve con el suelo",
      "Saltar de inmediato"
    ],
    "commonMistake": "Cajón demasiado alto",
    "substituteFamily": "jump_plyo",
    "sports": [
      "baloncesto",
      "voleibol",
      "futbol",
      "atletismo",
      "tenis",
      "rugby",
      "balonmano"
    ],
    "qualities": [
      "potencia"
    ],
    "progressionOf": "lib-saltos-de-vallas-hurdle-hops",
    "regressionOf": "ex-pwr-box-jump",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "requiresSupervision": true,
    "safetyWarning": "Ejercicio técnico de alto riesgo: exige nivel avanzado validado y supervisión de un entrenador cualificado.",
    "categoryLabel": "Pliometría y potencia",
    "equipmentLabelDetail": "Cajón bajo",
    "schematicPattern": "jump_plyo"
  },
  {
    "id": "lib-salto-en-largo-sin-carrera",
    "name": "Salto en largo sin carrera",
    "muscleGroup": "Piernas",
    "secondaryMuscles": [],
    "disciplines": [
      "speed_power",
      "sports"
    ],
    "equipmentRequired": [
      "suelo",
      "bodyweight"
    ],
    "loadType": "bodyweight",
    "difficulty": "intermediate",
    "jointStress": [
      "knee_pain"
    ],
    "movementPattern": "Pliometría y potencia",
    "targetCapability": "Potencia horizontal",
    "movementIntent": "Balanceo de brazos, extensión triple y aterrizaje estable.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Balanceo de brazos",
      "Extensión triple",
      "Aterrizaje estable"
    ],
    "commonMistake": "Aterrizar sin control",
    "substituteFamily": "jump_plyo",
    "sports": [
      "baloncesto",
      "voleibol",
      "futbol",
      "atletismo",
      "tenis",
      "rugby",
      "balonmano"
    ],
    "qualities": [
      "potencia"
    ],
    "progressionOf": "lib-bounds-zancadas-saltadas",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Pliometría y potencia",
    "equipmentLabelDetail": "Ninguno",
    "schematicPattern": "jump_plyo"
  },
  {
    "id": "lib-saltos-de-vallas-hurdle-hops",
    "name": "Saltos de vallas (hurdle hops)",
    "muscleGroup": "Piernas",
    "secondaryMuscles": [],
    "disciplines": [
      "speed_power",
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
      "knee_pain"
    ],
    "movementPattern": "Pliometría y potencia",
    "targetCapability": "Reactividad",
    "movementIntent": "Contactos mínimos, saltar con rodillas al pecho.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Contactos mínimos",
      "Saltar con rodillas al pecho"
    ],
    "commonMistake": "Rodillas rígidas",
    "substituteFamily": "jump_plyo",
    "sports": [
      "baloncesto",
      "voleibol",
      "futbol",
      "atletismo",
      "tenis",
      "rugby",
      "balonmano"
    ],
    "qualities": [
      "potencia"
    ],
    "regressionOf": "ex-pwr-box-jump",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Pliometría y potencia",
    "equipmentLabelDetail": "Vallas bajas",
    "schematicPattern": "jump_plyo"
  },
  {
    "id": "lib-bounds-zancadas-saltadas",
    "name": "Bounds (zancadas saltadas)",
    "muscleGroup": "Piernas",
    "secondaryMuscles": [],
    "disciplines": [
      "speed_power",
      "sports"
    ],
    "equipmentRequired": [
      "suelo",
      "bodyweight"
    ],
    "loadType": "external_load",
    "difficulty": "intermediate",
    "jointStress": [
      "knee_pain"
    ],
    "movementPattern": "Pliometría y potencia",
    "targetCapability": "Potencia horizontal",
    "movementIntent": "Zancada larga con impulso de brazos, ritmo continuo.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Zancada larga con impulso de brazos",
      "Ritmo continuo"
    ],
    "commonMistake": "Perder la altura del salto",
    "substituteFamily": "lunge",
    "sports": [
      "baloncesto",
      "voleibol",
      "futbol",
      "atletismo",
      "tenis",
      "rugby",
      "balonmano"
    ],
    "qualities": [
      "potencia"
    ],
    "progressionOf": "lib-saltos-a-una-pierna",
    "regressionOf": "lib-salto-en-largo-sin-carrera",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Pliometría y potencia",
    "equipmentLabelDetail": "Pista",
    "schematicPattern": "lunge"
  },
  {
    "id": "lib-saltos-laterales-skater",
    "name": "Saltos laterales (skater)",
    "muscleGroup": "Piernas",
    "secondaryMuscles": [],
    "disciplines": [
      "speed_power",
      "sports"
    ],
    "equipmentRequired": [
      "suelo",
      "bodyweight"
    ],
    "loadType": "bodyweight",
    "difficulty": "intermediate",
    "jointStress": [
      "knee_pain"
    ],
    "movementPattern": "Pliometría y potencia",
    "targetCapability": "Potencia lateral, estabilidad",
    "movementIntent": "Saltar de lado a lado aterrizando en una pierna con control.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Saltar de lado a lado aterrizando en una pierna con control"
    ],
    "commonMistake": "Rodilla hacia dentro",
    "substituteFamily": "jump_plyo",
    "sports": [
      "baloncesto",
      "voleibol",
      "futbol",
      "atletismo",
      "tenis",
      "rugby",
      "balonmano"
    ],
    "qualities": [
      "potencia",
      "agilidad"
    ],
    "progressionOf": "lib-saltos-a-una-pierna",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Pliometría y potencia",
    "equipmentLabelDetail": "Ninguno",
    "schematicPattern": "jump_plyo"
  },
  {
    "id": "lib-split-squat-jump",
    "name": "Split squat jump",
    "muscleGroup": "Piernas",
    "secondaryMuscles": [],
    "disciplines": [
      "speed_power",
      "sports"
    ],
    "equipmentRequired": [
      "suelo",
      "bodyweight"
    ],
    "loadType": "bodyweight",
    "difficulty": "intermediate",
    "jointStress": [],
    "movementPattern": "Pliometría y potencia",
    "targetCapability": "Cuádriceps, potencia",
    "movementIntent": "Salto vertical en zancada, aterrizar en la misma posición.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Salto vertical en zancada",
      "Aterrizar en la misma posición"
    ],
    "commonMistake": "Torso inclinado",
    "substituteFamily": "lunge",
    "sports": [
      "baloncesto",
      "voleibol",
      "futbol",
      "atletismo",
      "tenis",
      "rugby",
      "balonmano"
    ],
    "qualities": [
      "potencia"
    ],
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Pliometría y potencia",
    "equipmentLabelDetail": "Ninguno",
    "schematicPattern": "lunge"
  },
  {
    "id": "lib-flexion-pliometrica",
    "name": "Flexión pliométrica",
    "muscleGroup": "Pecho",
    "secondaryMuscles": [
      "Brazos",
      "Hombros"
    ],
    "disciplines": [
      "speed_power",
      "sports"
    ],
    "equipmentRequired": [
      "suelo",
      "bodyweight"
    ],
    "loadType": "bodyweight",
    "difficulty": "advanced",
    "jointStress": [
      "wrist_pain"
    ],
    "movementPattern": "Pliometría y potencia",
    "targetCapability": "Pecho, tríceps",
    "movementIntent": "Empujar para que las manos despeguen y aterrizar con codos flexionados.",
    "defaultReps": "4-6",
    "defaultRestSeconds": 150,
    "cues": [
      "Empujar para que las manos despeguen",
      "Aterrizar con codos flexionados"
    ],
    "commonMistake": "Aterrizar con brazos rígidos",
    "substituteFamily": "pushup",
    "sports": [
      "baloncesto",
      "voleibol",
      "futbol",
      "atletismo",
      "tenis",
      "rugby",
      "balonmano"
    ],
    "qualities": [
      "potencia"
    ],
    "regressionOf": "lib-flexiones-arqueras",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Pliometría y potencia",
    "equipmentLabelDetail": "Ninguno",
    "schematicPattern": "pushup"
  },
  {
    "id": "lib-lanzamiento-de-balon-medicinal-sobre-la-cabeza",
    "name": "Lanzamiento de balón medicinal sobre la cabeza",
    "muscleGroup": "Piernas",
    "secondaryMuscles": [],
    "disciplines": [
      "speed_power",
      "sports"
    ],
    "equipmentRequired": [
      "gym",
      "home_dumbbells",
      "bodyweight"
    ],
    "loadType": "external_load",
    "difficulty": "beginner",
    "jointStress": [],
    "movementPattern": "Pliometría y potencia",
    "targetCapability": "Potencia total",
    "movementIntent": "Extensión de cadera y tronco, lanzar al frente con ambos brazos.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Extensión de cadera",
      "Tronco",
      "Lanzar al frente con ambos brazos"
    ],
    "commonMistake": "Usar solo los brazos",
    "substituteFamily": "jump_plyo",
    "sports": [
      "baloncesto",
      "voleibol",
      "futbol",
      "atletismo",
      "tenis",
      "rugby",
      "balonmano"
    ],
    "qualities": [
      "potencia"
    ],
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Pliometría y potencia",
    "equipmentLabelDetail": "Balón medicinal",
    "schematicPattern": "jump_plyo"
  },
  {
    "id": "lib-lanzamiento-de-balon-medicinal-rotacional",
    "name": "Lanzamiento de balón medicinal rotacional",
    "muscleGroup": "Piernas",
    "secondaryMuscles": [
      "Core"
    ],
    "disciplines": [
      "speed_power",
      "sports"
    ],
    "equipmentRequired": [
      "gym",
      "home_dumbbells",
      "bodyweight"
    ],
    "loadType": "external_load",
    "difficulty": "intermediate",
    "jointStress": [],
    "movementPattern": "Pliometría y potencia",
    "targetCapability": "Core, potencia rotacional",
    "movementIntent": "Rotación desde la cadera, pie trasero gira, lanzar contra pared.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Rotación desde la cadera",
      "Pie trasero gira",
      "Lanzar contra pared"
    ],
    "commonMistake": "Rotar solo con los brazos",
    "substituteFamily": "jump_plyo",
    "sports": [
      "baloncesto",
      "voleibol",
      "futbol",
      "atletismo",
      "tenis",
      "rugby",
      "balonmano"
    ],
    "qualities": [
      "potencia"
    ],
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Pliometría y potencia",
    "equipmentLabelDetail": "Balón medicinal",
    "schematicPattern": "jump_plyo"
  },
  {
    "id": "lib-saltos-a-una-pierna",
    "name": "Saltos a una pierna",
    "muscleGroup": "Piernas",
    "secondaryMuscles": [],
    "disciplines": [
      "speed_power",
      "sports"
    ],
    "equipmentRequired": [
      "suelo",
      "bodyweight"
    ],
    "loadType": "bodyweight",
    "difficulty": "advanced",
    "jointStress": [
      "knee_pain"
    ],
    "movementPattern": "Pliometría y potencia",
    "targetCapability": "Potencia, estabilidad",
    "movementIntent": "Saltar y aterrizar con una pierna con rodilla alineada.",
    "defaultReps": "4-6",
    "defaultRestSeconds": 150,
    "cues": [
      "Saltar",
      "Aterrizar con una pierna con rodilla alineada"
    ],
    "commonMistake": "Rodilla hacia dentro",
    "substituteFamily": "jump_plyo",
    "sports": [
      "baloncesto",
      "voleibol",
      "futbol",
      "atletismo",
      "tenis",
      "rugby",
      "balonmano"
    ],
    "qualities": [
      "potencia"
    ],
    "regressionOf": "lib-saltos-laterales-skater",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Pliometría y potencia",
    "equipmentLabelDetail": "Ninguno",
    "schematicPattern": "jump_plyo"
  },
  {
    "id": "lib-salto-con-sentadilla-jump-squat-con-carga-ligera",
    "name": "Salto con sentadilla (jump squat) con carga ligera",
    "muscleGroup": "Piernas",
    "secondaryMuscles": [
      "Core"
    ],
    "disciplines": [
      "speed_power",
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
    "movementPattern": "Pliometría y potencia",
    "targetCapability": "Potencia",
    "movementIntent": "Carga ligera, extensión rápida y aterrizaje suave.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Carga ligera",
      "Extensión rápida",
      "Aterrizaje suave"
    ],
    "commonMistake": "Cargas muy pesadas",
    "substituteFamily": "squat",
    "sports": [
      "baloncesto",
      "voleibol",
      "futbol",
      "atletismo",
      "tenis",
      "rugby",
      "balonmano"
    ],
    "qualities": [
      "potencia"
    ],
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Pliometría y potencia",
    "equipmentLabelDetail": "Barra o chaleco",
    "schematicPattern": "squat"
  }
];
