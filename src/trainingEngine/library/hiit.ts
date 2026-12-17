import type { EngineExerciseEntry } from '../types.js';

export const LIBRARY_HIIT_EXERCISES: readonly EngineExerciseEntry[] = [
  {
    "id": "lib-burpee",
    "name": "Burpee",
    "muscleGroup": "Full Body",
    "secondaryMuscles": [
      "Piernas",
      "Core"
    ],
    "disciplines": [
      "conditioning",
      "sports"
    ],
    "equipmentRequired": [
      "suelo",
      "bodyweight"
    ],
    "loadType": "bodyweight",
    "difficulty": "intermediate",
    "jointStress": [],
    "movementPattern": "HIIT e intervalos",
    "targetCapability": "Cuerpo completo",
    "movementIntent": "Pecho al suelo, saltar con los pies, salto con palmada arriba, ritmo constante.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Pecho al suelo",
      "Saltar con los pies",
      "Salto con palmada arriba",
      "Ritmo constante"
    ],
    "commonMistake": "Cadera caída en la flexión",
    "substituteFamily": "pushup",
    "sports": [
      "powerlifting",
      "fisicoculturismo",
      "futbol",
      "baloncesto"
    ],
    "qualities": [
      "resistencia"
    ],
    "progressionOf": "lib-burpee-sobre-la-barra",
    "regressionOf": "lib-mountain-climbers",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "HIIT e intervalos",
    "equipmentLabelDetail": "Ninguno",
    "schematicPattern": "pushup"
  },
  {
    "id": "lib-mountain-climbers",
    "name": "Mountain climbers",
    "muscleGroup": "Hombros",
    "secondaryMuscles": [
      "Core"
    ],
    "disciplines": [
      "conditioning",
      "sports"
    ],
    "equipmentRequired": [
      "suelo",
      "bodyweight"
    ],
    "loadType": "bodyweight",
    "difficulty": "beginner",
    "jointStress": [],
    "movementPattern": "HIIT e intervalos",
    "targetCapability": "Core, hombros, cardio",
    "movementIntent": "Posición de plancha, llevar rodillas alternas al pecho con cadera baja.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Posición de plancha",
      "Llevar rodillas alternas al pecho con cadera baja"
    ],
    "commonMistake": "Cadera alta",
    "substituteFamily": "plank_core",
    "sports": [
      "powerlifting",
      "fisicoculturismo",
      "futbol",
      "baloncesto"
    ],
    "qualities": [
      "resistencia"
    ],
    "progressionOf": "lib-burpee",
    "regressionOf": "lib-jumping-jacks",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "HIIT e intervalos",
    "equipmentLabelDetail": "Ninguno",
    "schematicPattern": "plank_core"
  },
  {
    "id": "lib-jumping-jacks",
    "name": "Jumping jacks",
    "muscleGroup": "Full Body",
    "secondaryMuscles": [
      "Piernas",
      "Core"
    ],
    "disciplines": [
      "conditioning",
      "sports"
    ],
    "equipmentRequired": [
      "suelo",
      "bodyweight"
    ],
    "loadType": "bodyweight",
    "difficulty": "beginner",
    "jointStress": [],
    "movementPattern": "HIIT e intervalos",
    "targetCapability": "Cardio",
    "movementIntent": "Saltos amplios con brazos arriba, aterrizar suave.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Saltos amplios con brazos arriba",
      "Aterrizar suave"
    ],
    "commonMistake": "Aterrizar con rodillas rígidas",
    "substituteFamily": "plank_core",
    "sports": [
      "powerlifting",
      "fisicoculturismo",
      "futbol",
      "baloncesto"
    ],
    "qualities": [
      "resistencia"
    ],
    "progressionOf": "lib-mountain-climbers",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "HIIT e intervalos",
    "equipmentLabelDetail": "Ninguno",
    "schematicPattern": "plank_core"
  },
  {
    "id": "lib-sprints-en-bicicleta",
    "name": "Sprints en bicicleta",
    "muscleGroup": "Piernas",
    "secondaryMuscles": [],
    "disciplines": [
      "conditioning",
      "sports"
    ],
    "equipmentRequired": [
      "gym"
    ],
    "loadType": "external_load",
    "difficulty": "intermediate",
    "jointStress": [
      "hamstring_tightness"
    ],
    "movementPattern": "HIIT e intervalos",
    "targetCapability": "Potencia aeróbica",
    "movementIntent": "8-30 s al máximo con recuperación activa, cadencia alta.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "8-30 s al máximo con recuperación activa",
      "Cadencia alta"
    ],
    "commonMistake": "Resistencia demasiado alta",
    "substituteFamily": "cardio_run",
    "sports": [
      "powerlifting",
      "fisicoculturismo",
      "futbol",
      "baloncesto"
    ],
    "qualities": [
      "resistencia",
      "velocidad"
    ],
    "regressionOf": "lib-ciclismo-en-bicicleta",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "HIIT e intervalos",
    "equipmentLabelDetail": "Bicicleta",
    "schematicPattern": "cardio_run"
  },
  {
    "id": "lib-swing-con-kettlebell",
    "name": "Swing con kettlebell",
    "muscleGroup": "Piernas",
    "secondaryMuscles": [],
    "disciplines": [
      "conditioning",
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
    "movementPattern": "HIIT e intervalos",
    "targetCapability": "Cadena posterior, cardio",
    "movementIntent": "Bisagra de cadera, empuje explosivo de glúteo, brazos solo guían, kettlebell al pecho.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Bisagra de cadera",
      "Empuje explosivo de glúteo",
      "Brazos solo guían",
      "Kettlebell al pecho"
    ],
    "commonMistake": "Convertirlo en sentadilla; elevar con brazos",
    "substituteFamily": "deadlift_hinge",
    "sports": [
      "powerlifting",
      "fisicoculturismo",
      "futbol",
      "baloncesto"
    ],
    "qualities": [
      "potencia",
      "resistencia"
    ],
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "HIIT e intervalos",
    "equipmentLabelDetail": "Kettlebell",
    "schematicPattern": "deadlift_hinge"
  },
  {
    "id": "lib-cuerdas-de-batalla",
    "name": "Cuerdas de batalla",
    "muscleGroup": "Hombros",
    "secondaryMuscles": [],
    "disciplines": [
      "conditioning",
      "sports"
    ],
    "equipmentRequired": [
      "gym"
    ],
    "loadType": "external_load",
    "difficulty": "beginner",
    "jointStress": [],
    "movementPattern": "HIIT e intervalos",
    "targetCapability": "Hombros, cardio",
    "movementIntent": "Rodillas ligeras, olas alternas con el core firme.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Rodillas ligeras",
      "Olas alternas con el core firme"
    ],
    "commonMistake": "Doblar la espalda",
    "substituteFamily": "plank_core",
    "sports": [
      "powerlifting",
      "fisicoculturismo",
      "futbol",
      "baloncesto"
    ],
    "qualities": [
      "resistencia",
      "agarre"
    ],
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "HIIT e intervalos",
    "equipmentLabelDetail": "Cuerdas",
    "schematicPattern": "plank_core"
  },
  {
    "id": "lib-thruster-con-mancuernas",
    "name": "Thruster con mancuernas",
    "muscleGroup": "Hombros",
    "secondaryMuscles": [
      "Piernas"
    ],
    "disciplines": [
      "conditioning",
      "sports"
    ],
    "equipmentRequired": [
      "gym",
      "home_dumbbells"
    ],
    "loadType": "external_load",
    "difficulty": "intermediate",
    "jointStress": [],
    "movementPattern": "HIIT e intervalos",
    "targetCapability": "Piernas, hombros",
    "movementIntent": "Sentadilla frontal y press en un solo movimiento fluido.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Sentadilla frontal",
      "Press en un solo movimiento fluido"
    ],
    "commonMistake": "Detenerse entre sentadilla y press",
    "substituteFamily": "squat",
    "sports": [
      "powerlifting",
      "fisicoculturismo",
      "futbol",
      "baloncesto"
    ],
    "qualities": [
      "potencia",
      "resistencia"
    ],
    "progressionOf": "lib-thruster-con-barra",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "HIIT e intervalos",
    "equipmentLabelDetail": "Mancuernas",
    "schematicPattern": "squat"
  },
  {
    "id": "lib-saltos-al-cajon",
    "name": "Saltos al cajón",
    "muscleGroup": "Piernas",
    "secondaryMuscles": [],
    "disciplines": [
      "conditioning",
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
    "movementPattern": "HIIT e intervalos",
    "targetCapability": "Potencia, cardio",
    "movementIntent": "Aterrizar suave con ambos pies sobre el cajón, extender cadera arriba.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Aterrizar suave con ambos pies sobre el cajón",
      "Extender cadera arriba"
    ],
    "commonMistake": "Saltar demasiado alto sin control",
    "substituteFamily": "jump_plyo",
    "sports": [
      "powerlifting",
      "fisicoculturismo",
      "futbol",
      "baloncesto"
    ],
    "qualities": [
      "potencia",
      "resistencia"
    ],
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "HIIT e intervalos",
    "equipmentLabelDetail": "Cajón",
    "schematicPattern": "jump_plyo"
  },
  {
    "id": "lib-sprint-en-trineo",
    "name": "Sprint en trineo",
    "muscleGroup": "Piernas",
    "secondaryMuscles": [],
    "disciplines": [
      "conditioning",
      "sports"
    ],
    "equipmentRequired": [
      "gym"
    ],
    "loadType": "cardio_distance",
    "difficulty": "intermediate",
    "jointStress": [
      "hamstring_tightness"
    ],
    "movementPattern": "HIIT e intervalos",
    "targetCapability": "Potencia, piernas",
    "movementIntent": "Torso inclinado, pasos poderosos, empujar con los brazos extendidos.",
    "defaultReps": "4x30 m",
    "defaultDistanceMeters": 30,
    "defaultRestSeconds": 120,
    "cues": [
      "Torso inclinado",
      "Pasos poderosos",
      "Empujar con los brazos extendidos"
    ],
    "commonMistake": "Pasos cortos y erguidos",
    "substituteFamily": "cardio_run",
    "sports": [
      "powerlifting",
      "fisicoculturismo",
      "futbol",
      "baloncesto"
    ],
    "qualities": [
      "resistencia",
      "velocidad"
    ],
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "HIIT e intervalos",
    "equipmentLabelDetail": "Trineo",
    "schematicPattern": "cardio_run"
  },
  {
    "id": "lib-tabata-protocolo-20-10",
    "name": "Tabata (protocolo 20/10)",
    "muscleGroup": "Full Body",
    "secondaryMuscles": [
      "Piernas",
      "Core"
    ],
    "disciplines": [
      "conditioning",
      "sports"
    ],
    "equipmentRequired": [
      "suelo",
      "bodyweight"
    ],
    "loadType": "external_load",
    "difficulty": "intermediate",
    "jointStress": [],
    "movementPattern": "HIIT e intervalos",
    "targetCapability": "Capacidad anaeróbica",
    "movementIntent": "20 s de esfuerzo máximo, 10 s de descanso, 8 rondas, ejercicio simple.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "20 s de esfuerzo máximo",
      "10 s de descanso",
      "8 rondas",
      "Ejercicio simple"
    ],
    "commonMistake": "Elegir ejercicios técnicos",
    "substituteFamily": "plank_core",
    "sports": [
      "powerlifting",
      "fisicoculturismo",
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
    "categoryLabel": "HIIT e intervalos",
    "equipmentLabelDetail": "Cualquiera",
    "schematicPattern": "plank_core"
  },
  {
    "id": "lib-circuito-de-estaciones",
    "name": "Circuito de estaciones",
    "muscleGroup": "Full Body",
    "secondaryMuscles": [
      "Piernas",
      "Core"
    ],
    "disciplines": [
      "conditioning",
      "sports"
    ],
    "equipmentRequired": [
      "gym"
    ],
    "loadType": "external_load",
    "difficulty": "beginner",
    "jointStress": [],
    "movementPattern": "HIIT e intervalos",
    "targetCapability": "Cuerpo completo",
    "movementIntent": "6-10 estaciones, 30-40 s trabajo, 15-20 s descanso, técnica constante.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "6-10 estaciones",
      "30-40 s trabajo",
      "15-20 s descanso",
      "Técnica constante"
    ],
    "commonMistake": "Calidad baja por fatiga",
    "substituteFamily": "plank_core",
    "sports": [
      "powerlifting",
      "fisicoculturismo",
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
    "categoryLabel": "HIIT e intervalos",
    "equipmentLabelDetail": "Variado",
    "schematicPattern": "plank_core"
  },
  {
    "id": "lib-pasadas-de-remo-500-m",
    "name": "Pasadas de remo 500 m",
    "muscleGroup": "Espalda",
    "secondaryMuscles": [
      "Brazos"
    ],
    "disciplines": [
      "conditioning",
      "sports"
    ],
    "equipmentRequired": [
      "gym"
    ],
    "loadType": "external_load",
    "difficulty": "intermediate",
    "jointStress": [],
    "movementPattern": "HIIT e intervalos",
    "targetCapability": "Anaeróbico",
    "movementIntent": "Máxima potencia en 500 m, descanso 1-2 min.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Máxima potencia en 500 m",
      "Descanso 1-2 min"
    ],
    "commonMistake": "Salir con el máximo ritmo de golpe",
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
      "resistencia"
    ],
    "regressionOf": "lib-remo-ergometro",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "HIIT e intervalos",
    "equipmentLabelDetail": "Remo",
    "schematicPattern": "row_pull"
  }
];
