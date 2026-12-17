import type { EngineExerciseEntry } from '../types.js';

export const LIBRARY_GIMNASIA_EXERCISES: readonly EngineExerciseEntry[] = [
  {
    "id": "lib-vertical-de-manos-handstand",
    "name": "Vertical de manos (handstand)",
    "muscleGroup": "Hombros",
    "secondaryMuscles": [
      "Core"
    ],
    "disciplines": [
      "gymnastics",
      "calisthenics"
    ],
    "equipmentRequired": [
      "suelo",
      "bodyweight"
    ],
    "loadType": "isometric",
    "difficulty": "intermediate",
    "jointStress": [
      "shoulder_impingement",
      "wrist_pain"
    ],
    "movementPattern": "Gimnasia artística",
    "targetCapability": "Hombros, core",
    "movementIntent": "Brazos extendidos, hombros abiertos, glúteos apretados, mirada entre las manos.",
    "defaultReps": "25s",
    "defaultHoldSeconds": 25,
    "defaultRestSeconds": 75,
    "cues": [
      "Brazos extendidos",
      "Hombros abiertos",
      "Glúteos apretados",
      "Mirada entre las manos"
    ],
    "commonMistake": "Arco lumbar excesivo",
    "substituteFamily": "handstand",
    "skillId": "skill_handstand",
    "modality": "isometric",
    "sports": [
      "gimnasia",
      "calistenia",
      "escalada_deportiva",
      "parkour"
    ],
    "qualities": [
      "equilibrio"
    ],
    "progressionOf": "lib-flexiones-en-pino-contra-la-pared-hspu",
    "regressionOf": "ex-wall-handstand",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Gimnasia artística",
    "equipmentLabelDetail": "Suelo",
    "schematicPattern": "handstand"
  },
  {
    "id": "lib-rueda-lateral",
    "name": "Rueda lateral",
    "muscleGroup": "Hombros",
    "secondaryMuscles": [],
    "disciplines": [
      "gymnastics",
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
    "movementPattern": "Gimnasia artística",
    "targetCapability": "Hombros, coordinación",
    "movementIntent": "Brazo y pierna alternos en línea recta, cuerpo extendido.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Brazo",
      "Pierna alternos en línea recta",
      "Cuerpo extendido"
    ],
    "commonMistake": "Pasar con piernas flexionadas",
    "substituteFamily": "handstand",
    "sports": [
      "gimnasia",
      "calistenia",
      "escalada_deportiva",
      "parkour"
    ],
    "qualities": [
      "equilibrio"
    ],
    "progressionOf": "lib-rondada-y-flic-flac-progresion",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Gimnasia artística",
    "equipmentLabelDetail": "Suelo",
    "schematicPattern": "handstand"
  },
  {
    "id": "lib-rodada-adelante",
    "name": "Rodada adelante",
    "muscleGroup": "Core",
    "secondaryMuscles": [],
    "disciplines": [
      "gymnastics",
      "calisthenics"
    ],
    "equipmentRequired": [
      "suelo",
      "bodyweight"
    ],
    "loadType": "bodyweight",
    "difficulty": "beginner",
    "jointStress": [],
    "movementPattern": "Gimnasia artística",
    "targetCapability": "Core, flexibilidad",
    "movementIntent": "Barbilla al pecho, apoyar manos y hombros, rodar por la espalda redondeada sin cargar la cabeza.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Barbilla al pecho",
      "Apoyar manos",
      "Hombros",
      "Rodar por la espalda redondeada sin cargar la cabeza"
    ],
    "commonMistake": "Apoyar la cabeza en el suelo",
    "substituteFamily": "plank_core",
    "sports": [
      "gimnasia",
      "calistenia",
      "escalada_deportiva",
      "parkour"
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
    "categoryLabel": "Gimnasia artística",
    "equipmentLabelDetail": "Colchoneta",
    "schematicPattern": "plank_core"
  },
  {
    "id": "lib-kip-en-barra",
    "name": "Kip en barra",
    "muscleGroup": "Espalda",
    "secondaryMuscles": [
      "Brazos",
      "Core"
    ],
    "disciplines": [
      "gymnastics",
      "calisthenics"
    ],
    "equipmentRequired": [
      "barra_fija",
      "gym"
    ],
    "loadType": "bodyweight",
    "difficulty": "advanced",
    "jointStress": [],
    "movementPattern": "Gimnasia artística",
    "targetCapability": "Dorsal, core",
    "movementIntent": "Cuerpo en arco y luego en hueco para generar impulso hacia arriba.",
    "defaultReps": "4-6",
    "defaultRestSeconds": 150,
    "cues": [
      "Cuerpo en arco",
      "Luego en hueco para generar impulso hacia arriba"
    ],
    "commonMistake": "Tirar solo con brazos",
    "substituteFamily": "pullup_bar",
    "sports": [
      "gimnasia",
      "calistenia",
      "escalada_deportiva",
      "parkour"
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
    "requiresSupervision": true,
    "safetyWarning": "Ejercicio técnico de alto riesgo: exige nivel avanzado validado y supervisión de un entrenador cualificado.",
    "categoryLabel": "Gimnasia artística",
    "equipmentLabelDetail": "Barra",
    "schematicPattern": "pullup_bar"
  },
  {
    "id": "lib-soporte-en-anillas",
    "name": "Soporte en anillas",
    "muscleGroup": "Hombros",
    "secondaryMuscles": [
      "Brazos"
    ],
    "disciplines": [
      "gymnastics",
      "calisthenics"
    ],
    "equipmentRequired": [
      "anillas"
    ],
    "loadType": "isometric",
    "difficulty": "intermediate",
    "jointStress": [],
    "movementPattern": "Gimnasia artística",
    "targetCapability": "Tríceps, hombros",
    "movementIntent": "Brazos bloqueados, anillas pegadas a las caderas, rotar manos hacia fuera.",
    "defaultReps": "25s",
    "defaultHoldSeconds": 25,
    "defaultRestSeconds": 75,
    "cues": [
      "Brazos bloqueados",
      "Anillas pegadas a las caderas",
      "Rotar manos hacia fuera"
    ],
    "commonMistake": "Hombros encogidos",
    "substituteFamily": "pullup_bar",
    "skillId": "skill_iron_cross",
    "modality": "isometric",
    "sports": [
      "gimnasia",
      "calistenia",
      "escalada_deportiva",
      "parkour"
    ],
    "qualities": [
      "fuerza"
    ],
    "progressionOf": "lib-cruz-de-hierro-progresion-con-banda",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Gimnasia artística",
    "equipmentLabelDetail": "Anillas",
    "schematicPattern": "pullup_bar"
  },
  {
    "id": "lib-cruz-de-hierro-progresion-con-banda",
    "name": "Cruz de hierro progresión con banda",
    "muscleGroup": "Pecho",
    "secondaryMuscles": [
      "Hombros"
    ],
    "disciplines": [
      "gymnastics",
      "calisthenics"
    ],
    "equipmentRequired": [
      "anillas"
    ],
    "loadType": "isometric",
    "difficulty": "advanced",
    "jointStress": [
      "shoulder_impingement",
      "elbow_tendonitis"
    ],
    "movementPattern": "Gimnasia artística",
    "targetCapability": "Pecho, dorsal, bíceps",
    "movementIntent": "Brazos rectos con asistencia, abrir lento, rotación externa de manos.",
    "defaultReps": "12s",
    "defaultHoldSeconds": 12,
    "defaultRestSeconds": 150,
    "cues": [
      "Brazos rectos con asistencia",
      "Abrir lento",
      "Rotación externa de manos"
    ],
    "commonMistake": "Doblar codos",
    "substituteFamily": "pullup_bar",
    "skillId": "skill_iron_cross",
    "modality": "isometric",
    "sports": [
      "gimnasia",
      "calistenia",
      "escalada_deportiva",
      "parkour"
    ],
    "qualities": [
      "fuerza"
    ],
    "regressionOf": "ex-gym-ring-support",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "requiresSupervision": true,
    "safetyWarning": "Ejercicio técnico de alto riesgo: exige nivel avanzado validado y supervisión de un entrenador cualificado.",
    "categoryLabel": "Gimnasia artística",
    "equipmentLabelDetail": "Anillas",
    "schematicPattern": "pullup_bar"
  },
  {
    "id": "lib-giro-gigante-en-barra-fija",
    "name": "Giro gigante en barra fija",
    "muscleGroup": "Espalda",
    "secondaryMuscles": [
      "Brazos"
    ],
    "disciplines": [
      "gymnastics",
      "calisthenics"
    ],
    "equipmentRequired": [
      "barra_fija",
      "gym"
    ],
    "loadType": "bodyweight",
    "difficulty": "advanced",
    "jointStress": [],
    "movementPattern": "Gimnasia artística",
    "targetCapability": "Dorsal, hombros",
    "movementIntent": "Cuerpo en línea recta con acople de hombros y cadera, giro continuo.",
    "defaultReps": "4-6",
    "defaultRestSeconds": 150,
    "cues": [
      "Cuerpo en línea recta con acople de hombros",
      "Cadera",
      "Giro continuo"
    ],
    "commonMistake": "Doblar piernas o arco inconsistente",
    "substituteFamily": "pullup_bar",
    "sports": [
      "gimnasia",
      "calistenia",
      "escalada_deportiva",
      "parkour"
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
    "requiresSupervision": true,
    "safetyWarning": "Ejercicio técnico de alto riesgo: exige nivel avanzado validado y supervisión de un entrenador cualificado.",
    "categoryLabel": "Gimnasia artística",
    "equipmentLabelDetail": "Barra",
    "schematicPattern": "pullup_bar"
  },
  {
    "id": "lib-salto-mortal-hacia-atras-progresion",
    "name": "Salto mortal hacia atrás (progresión)",
    "muscleGroup": "Full Body",
    "secondaryMuscles": [
      "Piernas",
      "Core"
    ],
    "disciplines": [
      "gymnastics",
      "calisthenics"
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
    "movementPattern": "Gimnasia artística",
    "targetCapability": "Potencia, coordinación",
    "movementIntent": "Hacer en progresiones: rebote, tuck sobre foso, con supervisión.",
    "defaultReps": "4-6",
    "defaultRestSeconds": 150,
    "cues": [
      "Hacer en progresiones: rebote",
      "Tuck sobre foso",
      "Con supervisión"
    ],
    "commonMistake": "Practicar sin supervisión",
    "substituteFamily": "jump_plyo",
    "sports": [
      "gimnasia",
      "calistenia",
      "escalada_deportiva",
      "parkour"
    ],
    "qualities": [
      "potencia"
    ],
    "regressionOf": "lib-rondada-y-flic-flac-progresion",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "requiresSupervision": true,
    "safetyWarning": "Ejercicio técnico de alto riesgo: exige nivel avanzado validado y supervisión de un entrenador cualificado.",
    "categoryLabel": "Gimnasia artística",
    "equipmentLabelDetail": "Colchoneta y supervisor",
    "schematicPattern": "jump_plyo"
  },
  {
    "id": "lib-rondada-y-flic-flac-progresion",
    "name": "Rondada y flic-flac (progresión)",
    "muscleGroup": "Full Body",
    "secondaryMuscles": [
      "Piernas",
      "Core"
    ],
    "disciplines": [
      "gymnastics",
      "calisthenics"
    ],
    "equipmentRequired": [
      "suelo",
      "bodyweight"
    ],
    "loadType": "bodyweight",
    "difficulty": "advanced",
    "jointStress": [],
    "movementPattern": "Gimnasia artística",
    "targetCapability": "Potencia, coordinación",
    "movementIntent": "Aprender por etapas: rueda, rondada, rebote, con supervisión y colchoneta.",
    "defaultReps": "4-6",
    "defaultRestSeconds": 150,
    "cues": [
      "Aprender por etapas: rueda",
      "Rondada",
      "Rebote",
      "Con supervisión, Colchoneta"
    ],
    "commonMistake": "Saltarse etapas o entrenar solo",
    "substituteFamily": "plank_core",
    "sports": [
      "gimnasia",
      "calistenia",
      "escalada_deportiva",
      "parkour"
    ],
    "qualities": [
      "agilidad"
    ],
    "progressionOf": "lib-salto-mortal-hacia-atras-progresion",
    "regressionOf": "lib-rueda-lateral",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "requiresSupervision": true,
    "safetyWarning": "Ejercicio técnico de alto riesgo: exige nivel avanzado validado y supervisión de un entrenador cualificado.",
    "categoryLabel": "Gimnasia artística",
    "equipmentLabelDetail": "Colchoneta y supervisor",
    "schematicPattern": "plank_core"
  },
  {
    "id": "lib-equilibrio-en-la-viga-postura",
    "name": "Equilibrio en la viga: postura",
    "muscleGroup": "Core",
    "secondaryMuscles": [],
    "disciplines": [
      "gymnastics",
      "calisthenics"
    ],
    "equipmentRequired": [
      "gym"
    ],
    "loadType": "isometric",
    "difficulty": "intermediate",
    "jointStress": [],
    "movementPattern": "Gimnasia artística",
    "targetCapability": "Equilibrio, core",
    "movementIntent": "Caminar con pies en línea, mirada al frente, brazos para equilibrar.",
    "defaultReps": "25s",
    "defaultHoldSeconds": 25,
    "defaultRestSeconds": 75,
    "cues": [
      "Caminar con pies en línea",
      "Mirada al frente",
      "Brazos para equilibrar"
    ],
    "commonMistake": "Mirar los pies",
    "substituteFamily": "plank_core",
    "sports": [
      "gimnasia",
      "calistenia",
      "escalada_deportiva",
      "parkour"
    ],
    "qualities": [
      "equilibrio"
    ],
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Gimnasia artística",
    "equipmentLabelDetail": "Viga",
    "schematicPattern": "plank_core"
  }
];
