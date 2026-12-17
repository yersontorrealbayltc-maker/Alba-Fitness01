import type { EngineExerciseEntry } from '../types.js';

export const LIBRARY_CARDIO_EXERCISES: readonly EngineExerciseEntry[] = [
  {
    "id": "lib-carrera-continua-suave",
    "name": "Carrera continua suave",
    "muscleGroup": "Full Body",
    "secondaryMuscles": [
      "Piernas",
      "Core"
    ],
    "disciplines": [
      "endurance",
      "conditioning",
      "sports"
    ],
    "equipmentRequired": [
      "suelo",
      "bodyweight"
    ],
    "loadType": "cardio_distance",
    "difficulty": "beginner",
    "jointStress": [],
    "movementPattern": "Cardio y resistencia",
    "targetCapability": "Sistema aeróbico",
    "movementIntent": "Ritmo en que puedes conversar, cadencia relajada, pisada bajo el cuerpo, brazos a 90 grados.",
    "defaultReps": "30 min",
    "defaultDistanceMeters": 4500,
    "defaultRestSeconds": 0,
    "cues": [
      "Ritmo en que puedes conversar",
      "Cadencia relajada",
      "Pisada bajo el cuerpo",
      "Brazos a 90 grados"
    ],
    "commonMistake": "Ir demasiado rápido desde el inicio",
    "substituteFamily": "cardio_run",
    "sports": [
      "atletismo",
      "maraton",
      "triatlon",
      "ciclismo",
      "remo",
      "futbol",
      "baloncesto"
    ],
    "qualities": [
      "resistencia"
    ],
    "progressionOf": "lib-fartlek",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Cardio y resistencia",
    "equipmentLabelDetail": "Ninguno",
    "schematicPattern": "cardio_run"
  },
  {
    "id": "lib-intervalos-largos-de-carrera",
    "name": "Intervalos largos de carrera",
    "muscleGroup": "Full Body",
    "secondaryMuscles": [
      "Piernas",
      "Core"
    ],
    "disciplines": [
      "endurance",
      "conditioning",
      "sports"
    ],
    "equipmentRequired": [
      "suelo",
      "bodyweight"
    ],
    "loadType": "cardio_distance",
    "difficulty": "intermediate",
    "jointStress": [],
    "movementPattern": "Cardio y resistencia",
    "targetCapability": "VO2máx, resistencia",
    "movementIntent": "3-5 min a ritmo exigente con recuperación igual o menor, mantener técnica.",
    "defaultReps": "20-30 min",
    "defaultDistanceMeters": 4000,
    "defaultRestSeconds": 60,
    "cues": [
      "3-5 min a ritmo exigente con recuperación igual o menor",
      "Mantener técnica"
    ],
    "commonMistake": "Salir muy fuerte y caer",
    "substituteFamily": "cardio_run",
    "sports": [
      "atletismo",
      "maraton",
      "triatlon",
      "ciclismo",
      "remo",
      "futbol",
      "baloncesto"
    ],
    "qualities": [
      "resistencia"
    ],
    "progressionOf": "lib-carrera-en-cuesta",
    "regressionOf": "ex-end-zone2",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Cardio y resistencia",
    "equipmentLabelDetail": "Ninguno",
    "schematicPattern": "cardio_run"
  },
  {
    "id": "lib-fartlek",
    "name": "Fartlek",
    "muscleGroup": "Full Body",
    "secondaryMuscles": [
      "Piernas",
      "Core"
    ],
    "disciplines": [
      "endurance",
      "conditioning",
      "sports"
    ],
    "equipmentRequired": [
      "suelo",
      "bodyweight"
    ],
    "loadType": "cardio_distance",
    "difficulty": "intermediate",
    "jointStress": [],
    "movementPattern": "Cardio y resistencia",
    "targetCapability": "Aeróbico, cambios de ritmo",
    "movementIntent": "Alternar ritmos libres durante la carrera continua según sensaciones.",
    "defaultReps": "20-30 min",
    "defaultDistanceMeters": 4000,
    "defaultRestSeconds": 60,
    "cues": [
      "Alternar ritmos libres durante la carrera continua según sensaciones"
    ],
    "commonMistake": "Descansar demasiado",
    "substituteFamily": "cardio_run",
    "sports": [
      "atletismo",
      "maraton",
      "triatlon",
      "ciclismo",
      "remo",
      "futbol",
      "baloncesto"
    ],
    "qualities": [
      "resistencia"
    ],
    "progressionOf": "lib-intervalos-largos-de-carrera",
    "regressionOf": "ex-end-zone2",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Cardio y resistencia",
    "equipmentLabelDetail": "Ninguno",
    "schematicPattern": "cardio_run"
  },
  {
    "id": "lib-carrera-en-cuesta",
    "name": "Carrera en cuesta",
    "muscleGroup": "Full Body",
    "secondaryMuscles": [
      "Piernas",
      "Core"
    ],
    "disciplines": [
      "endurance",
      "conditioning",
      "sports"
    ],
    "equipmentRequired": [
      "suelo",
      "bodyweight"
    ],
    "loadType": "cardio_distance",
    "difficulty": "intermediate",
    "jointStress": [],
    "movementPattern": "Cardio y resistencia",
    "targetCapability": "Potencia, resistencia",
    "movementIntent": "Inclinar el cuerpo levemente, zancada corta, brazos activos.",
    "defaultReps": "20-30 min",
    "defaultDistanceMeters": 4000,
    "defaultRestSeconds": 60,
    "cues": [
      "Inclinar el cuerpo levemente",
      "Zancada corta",
      "Brazos activos"
    ],
    "commonMistake": "Inclinarse mucho desde la cintura",
    "substituteFamily": "cardio_run",
    "sports": [
      "atletismo",
      "maraton",
      "triatlon",
      "ciclismo",
      "remo",
      "futbol",
      "baloncesto"
    ],
    "qualities": [
      "resistencia"
    ],
    "regressionOf": "lib-intervalos-largos-de-carrera",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Cardio y resistencia",
    "equipmentLabelDetail": "Pendiente",
    "schematicPattern": "cardio_run"
  },
  {
    "id": "lib-ciclismo-en-bicicleta",
    "name": "Ciclismo en bicicleta",
    "muscleGroup": "Piernas",
    "secondaryMuscles": [],
    "disciplines": [
      "endurance",
      "conditioning",
      "sports"
    ],
    "equipmentRequired": [
      "gym"
    ],
    "loadType": "cardio_distance",
    "difficulty": "beginner",
    "jointStress": [],
    "movementPattern": "Cardio y resistencia",
    "targetCapability": "Aeróbico, piernas",
    "movementIntent": "Sillín a la altura de la cadera, pedalada circular, espalda neutra.",
    "defaultReps": "30 min",
    "defaultDistanceMeters": 4500,
    "defaultRestSeconds": 0,
    "cues": [
      "Sillín a la altura de la cadera",
      "Pedalada circular",
      "Espalda neutra"
    ],
    "commonMistake": "Sillín mal ajustado",
    "substituteFamily": "cardio_run",
    "sports": [
      "atletismo",
      "maraton",
      "triatlon",
      "ciclismo",
      "remo",
      "futbol",
      "baloncesto"
    ],
    "qualities": [
      "resistencia"
    ],
    "progressionOf": "lib-sprints-en-bicicleta",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Cardio y resistencia",
    "equipmentLabelDetail": "Bicicleta",
    "schematicPattern": "cardio_run"
  },
  {
    "id": "lib-remo-ergometro",
    "name": "Remo ergómetro",
    "muscleGroup": "Espalda",
    "secondaryMuscles": [
      "Brazos",
      "Core",
      "Piernas"
    ],
    "disciplines": [
      "endurance",
      "conditioning",
      "sports"
    ],
    "equipmentRequired": [
      "gym"
    ],
    "loadType": "cardio_distance",
    "difficulty": "intermediate",
    "jointStress": [],
    "movementPattern": "Cardio y resistencia",
    "targetCapability": "Aeróbico, espalda, piernas",
    "movementIntent": "Secuencia: piernas, tronco, brazos; recuperación en orden inverso; mango a la altura del abdomen.",
    "defaultReps": "30 min",
    "defaultDistanceMeters": 4500,
    "defaultRestSeconds": 0,
    "cues": [
      "Secuencia: piernas",
      "Tronco",
      "Brazos",
      "Recuperación en orden inverso, Mango a la altura del abdomen"
    ],
    "commonMistake": "Tirar con brazos antes de empujar con piernas",
    "substituteFamily": "row_pull",
    "sports": [
      "atletismo",
      "maraton",
      "triatlon",
      "ciclismo",
      "remo",
      "futbol",
      "baloncesto"
    ],
    "qualities": [
      "resistencia"
    ],
    "progressionOf": "lib-pasadas-de-remo-500-m",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Cardio y resistencia",
    "equipmentLabelDetail": "Remo",
    "schematicPattern": "row_pull"
  },
  {
    "id": "lib-natacion-crol",
    "name": "Natación crol",
    "muscleGroup": "Espalda",
    "secondaryMuscles": [
      "Brazos"
    ],
    "disciplines": [
      "endurance",
      "conditioning",
      "sports"
    ],
    "equipmentRequired": [
      "piscina"
    ],
    "loadType": "cardio_distance",
    "difficulty": "intermediate",
    "jointStress": [],
    "movementPattern": "Cardio y resistencia",
    "targetCapability": "Aeróbico, hombros",
    "movementIntent": "Cuerpo alineado, rotación del tronco, respiración lateral, patada desde la cadera.",
    "defaultReps": "30 min",
    "defaultDistanceMeters": 4500,
    "defaultRestSeconds": 0,
    "cues": [
      "Cuerpo alineado",
      "Rotación del tronco",
      "Respiración lateral",
      "Patada desde la cadera"
    ],
    "commonMistake": "Levantar la cabeza para respirar",
    "substituteFamily": "cardio_run",
    "sports": [
      "natacion",
      "triatlon",
      "waterpolo",
      "acuaticos"
    ],
    "qualities": [
      "resistencia"
    ],
    "progressionOf": "lib-natacion-de-aguas-abiertas",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Cardio y resistencia",
    "equipmentLabelDetail": "Piscina",
    "schematicPattern": "cardio_run"
  },
  {
    "id": "lib-comba-cuerda-de-saltar",
    "name": "Comba (cuerda de saltar)",
    "muscleGroup": "Full Body",
    "secondaryMuscles": [
      "Piernas",
      "Core"
    ],
    "disciplines": [
      "endurance",
      "conditioning",
      "sports"
    ],
    "equipmentRequired": [
      "bodyweight",
      "suelo",
      "gym",
      "home_dumbbells"
    ],
    "loadType": "cardio_distance",
    "difficulty": "beginner",
    "jointStress": [],
    "movementPattern": "Cardio y resistencia",
    "targetCapability": "Aeróbico, coordinación",
    "movementIntent": "Saltar bajo, muñecas giran la cuerda, aterrizar en el antepié.",
    "defaultReps": "30 min",
    "defaultDistanceMeters": 4500,
    "defaultRestSeconds": 0,
    "cues": [
      "Saltar bajo",
      "Muñecas giran la cuerda",
      "Aterrizar en el antepié"
    ],
    "commonMistake": "Brazos grandes y saltos altos",
    "substituteFamily": "jump_plyo",
    "sports": [
      "atletismo",
      "maraton",
      "triatlon",
      "ciclismo",
      "remo",
      "futbol",
      "baloncesto"
    ],
    "qualities": [
      "resistencia",
      "agarre"
    ],
    "progressionOf": "lib-doble-salto-de-cuerda-double-under",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Cardio y resistencia",
    "equipmentLabelDetail": "Comba",
    "schematicPattern": "jump_plyo"
  },
  {
    "id": "lib-caminata-inclinada-en-cinta",
    "name": "Caminata inclinada en cinta",
    "muscleGroup": "Piernas",
    "secondaryMuscles": [],
    "disciplines": [
      "endurance",
      "conditioning",
      "sports"
    ],
    "equipmentRequired": [
      "gym"
    ],
    "loadType": "cardio_distance",
    "difficulty": "beginner",
    "jointStress": [],
    "movementPattern": "Cardio y resistencia",
    "targetCapability": "Aeróbico, glúteo",
    "movementIntent": "Postura alta, pasos naturales, sin agarrarse a la barra.",
    "defaultReps": "30 min",
    "defaultDistanceMeters": 4500,
    "defaultRestSeconds": 0,
    "cues": [
      "Postura alta",
      "Pasos naturales",
      "Sin agarrarse a la barra"
    ],
    "commonMistake": "Agarrarse con los brazos",
    "substituteFamily": "cardio_run",
    "sports": [
      "atletismo",
      "maraton",
      "triatlon",
      "ciclismo",
      "remo",
      "futbol",
      "baloncesto"
    ],
    "qualities": [
      "resistencia"
    ],
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Cardio y resistencia",
    "equipmentLabelDetail": "Cinta",
    "schematicPattern": "cardio_run"
  },
  {
    "id": "lib-ergometro-de-esqui-ski-erg",
    "name": "Ergómetro de esquí (ski erg)",
    "muscleGroup": "Espalda",
    "secondaryMuscles": [
      "Brazos",
      "Core"
    ],
    "disciplines": [
      "endurance",
      "conditioning",
      "sports"
    ],
    "equipmentRequired": [
      "gym"
    ],
    "loadType": "cardio_distance",
    "difficulty": "intermediate",
    "jointStress": [],
    "movementPattern": "Cardio y resistencia",
    "targetCapability": "Aeróbico, dorsal, core",
    "movementIntent": "Brazos arriba, bisagra de cadera y tirar hacia abajo rápido.",
    "defaultReps": "30 min",
    "defaultDistanceMeters": 4500,
    "defaultRestSeconds": 0,
    "cues": [
      "Brazos arriba",
      "Bisagra de cadera",
      "Tirar hacia abajo rápido"
    ],
    "commonMistake": "Usar solo los brazos",
    "substituteFamily": "cardio_run",
    "sports": [
      "atletismo",
      "maraton",
      "triatlon",
      "ciclismo",
      "remo",
      "futbol",
      "baloncesto"
    ],
    "qualities": [
      "resistencia"
    ],
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Cardio y resistencia",
    "equipmentLabelDetail": "Ski erg",
    "schematicPattern": "cardio_run"
  },
  {
    "id": "lib-escaladora-escaleras",
    "name": "Escaladora / escaleras",
    "muscleGroup": "Piernas",
    "secondaryMuscles": [],
    "disciplines": [
      "endurance",
      "conditioning",
      "sports"
    ],
    "equipmentRequired": [
      "gym"
    ],
    "loadType": "cardio_distance",
    "difficulty": "beginner",
    "jointStress": [],
    "movementPattern": "Cardio y resistencia",
    "targetCapability": "Aeróbico, piernas",
    "movementIntent": "Pie completo en el escalón, postura erguida, ritmo constante.",
    "defaultReps": "30 min",
    "defaultDistanceMeters": 4500,
    "defaultRestSeconds": 0,
    "cues": [
      "Pie completo en el escalón",
      "Postura erguida",
      "Ritmo constante"
    ],
    "commonMistake": "Apoyarse en los pasamanos",
    "substituteFamily": "cardio_run",
    "sports": [
      "atletismo",
      "maraton",
      "triatlon",
      "ciclismo",
      "remo",
      "futbol",
      "baloncesto"
    ],
    "qualities": [
      "resistencia",
      "velocidad",
      "agilidad"
    ],
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Cardio y resistencia",
    "equipmentLabelDetail": "Máquina o escalera",
    "schematicPattern": "cardio_run"
  },
  {
    "id": "lib-eliptica",
    "name": "Elíptica",
    "muscleGroup": "Full Body",
    "secondaryMuscles": [
      "Piernas",
      "Core"
    ],
    "disciplines": [
      "endurance",
      "conditioning",
      "sports"
    ],
    "equipmentRequired": [
      "gym"
    ],
    "loadType": "cardio_distance",
    "difficulty": "beginner",
    "jointStress": [],
    "movementPattern": "Cardio y resistencia",
    "targetCapability": "Aeróbico, bajo impacto",
    "movementIntent": "Postura alta, empujar y tirar con los brazos, ritmo constante.",
    "defaultReps": "30 min",
    "defaultDistanceMeters": 4500,
    "defaultRestSeconds": 0,
    "cues": [
      "Postura alta",
      "Empujar",
      "Tirar con los brazos",
      "Ritmo constante"
    ],
    "commonMistake": "Inclinarse sobre el manubrio",
    "substituteFamily": "cardio_run",
    "sports": [
      "atletismo",
      "maraton",
      "triatlon",
      "ciclismo",
      "remo",
      "futbol",
      "baloncesto"
    ],
    "qualities": [
      "resistencia"
    ],
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Cardio y resistencia",
    "equipmentLabelDetail": "Elíptica",
    "schematicPattern": "cardio_run"
  },
  {
    "id": "lib-natacion-de-aguas-abiertas",
    "name": "Natación de aguas abiertas",
    "muscleGroup": "Espalda",
    "secondaryMuscles": [
      "Brazos"
    ],
    "disciplines": [
      "endurance",
      "conditioning",
      "sports"
    ],
    "equipmentRequired": [
      "piscina"
    ],
    "loadType": "cardio_distance",
    "difficulty": "advanced",
    "jointStress": [],
    "movementPattern": "Cardio y resistencia",
    "targetCapability": "Aeróbico, orientación",
    "movementIntent": "Levantar la mirada cada pocas brazadas, respirar bilateral.",
    "defaultReps": "30 min",
    "defaultDistanceMeters": 4500,
    "defaultRestSeconds": 0,
    "cues": [
      "Levantar la mirada cada pocas brazadas",
      "Respirar bilateral"
    ],
    "commonMistake": "Nadar sin acompañante o seguridad",
    "substituteFamily": "cardio_run",
    "sports": [
      "natacion",
      "triatlon",
      "waterpolo",
      "acuaticos"
    ],
    "qualities": [
      "resistencia"
    ],
    "regressionOf": "lib-natacion-crol",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "requiresSupervision": true,
    "safetyWarning": "Ejercicio técnico de alto riesgo: exige nivel avanzado validado y supervisión de un entrenador cualificado.",
    "categoryLabel": "Cardio y resistencia",
    "equipmentLabelDetail": "Mar o lago",
    "schematicPattern": "cardio_run"
  }
];
