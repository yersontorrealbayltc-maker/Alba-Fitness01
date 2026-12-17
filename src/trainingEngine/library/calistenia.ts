import type { EngineExerciseEntry } from '../types.js';

export const LIBRARY_CALISTENIA_EXERCISES: readonly EngineExerciseEntry[] = [
  {
    "id": "lib-flexiones-en-diamante",
    "name": "Flexiones en diamante",
    "muscleGroup": "Pecho",
    "secondaryMuscles": [
      "Brazos",
      "Hombros"
    ],
    "disciplines": [
      "calisthenics",
      "hypertrophy"
    ],
    "equipmentRequired": [
      "suelo",
      "bodyweight"
    ],
    "loadType": "bodyweight",
    "difficulty": "intermediate",
    "jointStress": [
      "wrist_pain"
    ],
    "movementPattern": "Calistenia",
    "targetCapability": "Tríceps, pecho",
    "movementIntent": "Manos juntas bajo el pecho, codos cerca del cuerpo, cuerpo recto.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Manos juntas bajo el pecho",
      "Codos cerca del cuerpo",
      "Cuerpo recto"
    ],
    "commonMistake": "Codos abiertos; cadera caída",
    "substituteFamily": "pushup",
    "sports": [
      "gimnasia",
      "calistenia",
      "escalada_deportiva",
      "parkour"
    ],
    "qualities": [
      "fuerza"
    ],
    "progressionOf": "lib-flexiones-declinadas",
    "regressionOf": "ex-strict-pushup",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Calistenia",
    "equipmentLabelDetail": "Ninguno",
    "schematicPattern": "pushup"
  },
  {
    "id": "lib-flexiones-arqueras",
    "name": "Flexiones arqueras",
    "muscleGroup": "Pecho",
    "secondaryMuscles": [
      "Brazos",
      "Hombros"
    ],
    "disciplines": [
      "calisthenics",
      "hypertrophy"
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
    "movementPattern": "Calistenia",
    "targetCapability": "Pecho, tríceps",
    "movementIntent": "Manos muy anchas, bajar hacia un lado mientras el otro brazo se extiende.",
    "defaultReps": "4-6",
    "defaultRestSeconds": 150,
    "cues": [
      "Manos muy anchas",
      "Bajar hacia un lado mientras el otro brazo se extiende"
    ],
    "commonMistake": "Girar el torso",
    "substituteFamily": "pushup",
    "sports": [
      "gimnasia",
      "calistenia",
      "escalada_deportiva",
      "parkour"
    ],
    "qualities": [
      "fuerza"
    ],
    "progressionOf": "lib-flexion-pliometrica",
    "regressionOf": "lib-flexiones-declinadas",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Calistenia",
    "equipmentLabelDetail": "Ninguno",
    "schematicPattern": "pushup"
  },
  {
    "id": "lib-flexiones-declinadas",
    "name": "Flexiones declinadas",
    "muscleGroup": "Pecho",
    "secondaryMuscles": [
      "Hombros"
    ],
    "disciplines": [
      "calisthenics",
      "hypertrophy"
    ],
    "equipmentRequired": [
      "bodyweight",
      "suelo",
      "gym",
      "home_dumbbells"
    ],
    "loadType": "external_load",
    "difficulty": "intermediate",
    "jointStress": [
      "wrist_pain"
    ],
    "movementPattern": "Calistenia",
    "targetCapability": "Pecho alto, hombros",
    "movementIntent": "Pies elevados, cuerpo recto, bajar el pecho entre las manos.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Pies elevados",
      "Cuerpo recto",
      "Bajar el pecho entre las manos"
    ],
    "commonMistake": "Cadera elevada",
    "substituteFamily": "pushup",
    "sports": [
      "gimnasia",
      "calistenia",
      "escalada_deportiva",
      "parkour"
    ],
    "qualities": [
      "fuerza"
    ],
    "progressionOf": "lib-flexiones-arqueras",
    "regressionOf": "lib-flexiones-en-diamante",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Calistenia",
    "equipmentLabelDetail": "Cajón o banco",
    "schematicPattern": "pushup"
  },
  {
    "id": "lib-flexiones-en-pino-contra-la-pared-hspu",
    "name": "Flexiones en pino contra la pared (HSPU)",
    "muscleGroup": "Hombros",
    "secondaryMuscles": [
      "Brazos"
    ],
    "disciplines": [
      "calisthenics",
      "hypertrophy"
    ],
    "equipmentRequired": [
      "suelo",
      "bodyweight"
    ],
    "loadType": "bodyweight",
    "difficulty": "advanced",
    "jointStress": [
      "shoulder_impingement",
      "wrist_pain"
    ],
    "movementPattern": "Calistenia",
    "targetCapability": "Hombros, tríceps",
    "movementIntent": "Pies en la pared, cuerpo recto, bajar la cabeza entre las manos, empujar sin arquear.",
    "defaultReps": "4-6",
    "defaultRestSeconds": 150,
    "cues": [
      "Pies en la pared",
      "Cuerpo recto",
      "Bajar la cabeza entre las manos",
      "Empujar sin arquear"
    ],
    "commonMistake": "Arquear la espalda baja",
    "substituteFamily": "pushup",
    "skillId": "skill_handstand",
    "modality": "dynamic",
    "sports": [
      "gimnasia",
      "calistenia",
      "escalada_deportiva",
      "parkour"
    ],
    "qualities": [
      "fuerza"
    ],
    "regressionOf": "ex-pike-pushup",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "requiresSupervision": true,
    "safetyWarning": "Ejercicio técnico de alto riesgo: exige nivel avanzado validado y supervisión de un entrenador cualificado.",
    "categoryLabel": "Calistenia",
    "equipmentLabelDetail": "Pared",
    "schematicPattern": "handstand"
  },
  {
    "id": "lib-fondos-en-banco",
    "name": "Fondos en banco",
    "muscleGroup": "Brazos",
    "secondaryMuscles": [],
    "disciplines": [
      "calisthenics",
      "hypertrophy"
    ],
    "equipmentRequired": [
      "bodyweight",
      "suelo",
      "gym",
      "home_dumbbells"
    ],
    "loadType": "external_load",
    "difficulty": "beginner",
    "jointStress": [
      "shoulder_impingement"
    ],
    "movementPattern": "Calistenia",
    "targetCapability": "Tríceps",
    "movementIntent": "Manos en el banco, cadera cerca, bajar hasta 90 grados.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Manos en el banco",
      "Cadera cerca",
      "Bajar hasta 90 grados"
    ],
    "commonMistake": "Hombros adelantados",
    "substituteFamily": "dip_bars",
    "sports": [
      "gimnasia",
      "calistenia",
      "escalada_deportiva",
      "parkour"
    ],
    "qualities": [
      "fuerza"
    ],
    "progressionOf": "ex-parallel-dips",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Calistenia",
    "equipmentLabelDetail": "Banco",
    "schematicPattern": "dip_bars"
  },
  {
    "id": "lib-muscle-up-en-barra",
    "name": "Muscle-up en barra",
    "muscleGroup": "Espalda",
    "secondaryMuscles": [
      "Pecho",
      "Brazos"
    ],
    "disciplines": [
      "calisthenics"
    ],
    "equipmentRequired": [
      "barra_fija",
      "gym"
    ],
    "loadType": "bodyweight",
    "difficulty": "advanced",
    "jointStress": [
      "elbow_tendonitis"
    ],
    "movementPattern": "Calistenia",
    "targetCapability": "Dorsal, pecho, tríceps",
    "movementIntent": "Tirón explosivo al pecho, codos por encima de la barra, transición rápida y fondo.",
    "defaultReps": "4-6",
    "defaultRestSeconds": 150,
    "cues": [
      "Tirón explosivo al pecho",
      "Codos por encima de la barra",
      "Transición rápida",
      "Fondo"
    ],
    "commonMistake": "Tirar con los brazos sin explosión",
    "substituteFamily": "pullup_bar",
    "skillId": "skill_muscle_up",
    "modality": "dynamic",
    "sports": [
      "gimnasia",
      "calistenia",
      "escalada_deportiva",
      "parkour"
    ],
    "qualities": [
      "fuerza"
    ],
    "progressionOf": "ex-weighted-muscleup",
    "regressionOf": "ex-explosive-high-pullup",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Calistenia",
    "equipmentLabelDetail": "Barra",
    "schematicPattern": "pullup_bar"
  },
  {
    "id": "lib-pull-up-con-l-sit",
    "name": "Pull-up con L-sit",
    "muscleGroup": "Espalda",
    "secondaryMuscles": [
      "Brazos",
      "Core"
    ],
    "disciplines": [
      "calisthenics",
      "gymnastics"
    ],
    "equipmentRequired": [
      "barra_fija",
      "gym"
    ],
    "loadType": "isometric",
    "difficulty": "advanced",
    "jointStress": [],
    "movementPattern": "Calistenia",
    "targetCapability": "Dorsal, abdomen",
    "movementIntent": "Piernas rectas al frente, tirar sin balanceo.",
    "defaultReps": "12s",
    "defaultHoldSeconds": 12,
    "defaultRestSeconds": 150,
    "cues": [
      "Piernas rectas al frente",
      "Tirar sin balanceo"
    ],
    "commonMistake": "Doblar rodillas",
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
    "regressionOf": "ex-strict-pullup",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Calistenia",
    "equipmentLabelDetail": "Barra",
    "schematicPattern": "pullup_bar"
  },
  {
    "id": "lib-l-sit-en-paralelas-o-suelo",
    "name": "L-sit en paralelas o suelo",
    "muscleGroup": "Core",
    "secondaryMuscles": [
      "Brazos"
    ],
    "disciplines": [
      "calisthenics",
      "gymnastics"
    ],
    "equipmentRequired": [
      "paralelas",
      "barras_paralelas"
    ],
    "loadType": "isometric",
    "difficulty": "intermediate",
    "jointStress": [],
    "movementPattern": "Calistenia",
    "targetCapability": "Abdomen, tríceps, flexores",
    "movementIntent": "Brazos bloqueados, hombros bajos, piernas rectas horizontales.",
    "defaultReps": "25s",
    "defaultHoldSeconds": 25,
    "defaultRestSeconds": 75,
    "cues": [
      "Brazos bloqueados",
      "Hombros bajos",
      "Piernas rectas horizontales"
    ],
    "commonMistake": "Hombros a las orejas",
    "substituteFamily": "plank_core",
    "skillId": "skill_lsit_manna",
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
    "progressionOf": "lib-v-sit",
    "regressionOf": "ex-hollow-hold",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Calistenia",
    "equipmentLabelDetail": "Paralelas",
    "schematicPattern": "plank_core"
  },
  {
    "id": "lib-v-sit",
    "name": "V-sit",
    "muscleGroup": "Core",
    "secondaryMuscles": [],
    "disciplines": [
      "calisthenics",
      "gymnastics"
    ],
    "equipmentRequired": [
      "paralelas",
      "suelo"
    ],
    "loadType": "isometric",
    "difficulty": "advanced",
    "jointStress": [],
    "movementPattern": "Calistenia",
    "targetCapability": "Core, flexibilidad",
    "movementIntent": "Subir las piernas por encima de la horizontal, hombros deprimidos.",
    "defaultReps": "12s",
    "defaultHoldSeconds": 12,
    "defaultRestSeconds": 150,
    "cues": [
      "Subir las piernas por encima de la horizontal",
      "Hombros deprimidos"
    ],
    "commonMistake": "Doblar las rodillas",
    "substituteFamily": "plank_core",
    "skillId": "skill_lsit_manna",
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
    "regressionOf": "ex-lsit-parallettes",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Calistenia",
    "equipmentLabelDetail": "Paralelas o suelo",
    "schematicPattern": "plank_core"
  },
  {
    "id": "lib-dragon-flag",
    "name": "Dragon flag",
    "muscleGroup": "Core",
    "secondaryMuscles": [],
    "disciplines": [
      "calisthenics"
    ],
    "equipmentRequired": [
      "bodyweight",
      "suelo",
      "gym",
      "home_dumbbells"
    ],
    "loadType": "external_load",
    "difficulty": "advanced",
    "jointStress": [],
    "movementPattern": "Calistenia",
    "targetCapability": "Core, espalda",
    "movementIntent": "Hombros fijos al banco, cuerpo recto, bajar en bloque sin doblar cadera.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Hombros fijos al banco",
      "Cuerpo recto",
      "Bajar en bloque sin doblar cadera"
    ],
    "commonMistake": "Doblar la cadera",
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
    "regressionOf": "ex-hollow-hold",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Calistenia",
    "equipmentLabelDetail": "Banco",
    "schematicPattern": "plank_core"
  },
  {
    "id": "lib-human-flag-progresion",
    "name": "Human flag progresión",
    "muscleGroup": "Hombros",
    "secondaryMuscles": [],
    "disciplines": [
      "calisthenics"
    ],
    "equipmentRequired": [
      "barra_fija"
    ],
    "loadType": "bodyweight",
    "difficulty": "advanced",
    "jointStress": [],
    "movementPattern": "Calistenia",
    "targetCapability": "Oblicuos, hombros",
    "movementIntent": "Brazo inferior empuja, superior tira, cuerpo en línea horizontal.",
    "defaultReps": "4-6",
    "defaultRestSeconds": 150,
    "cues": [
      "Brazo inferior empuja",
      "Superior tira",
      "Cuerpo en línea horizontal"
    ],
    "commonMistake": "Dejar caer la cadera",
    "substituteFamily": "plank_core",
    "skillId": "skill_human_flag",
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
    "regressionOf": "lib-plancha-lateral",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Calistenia",
    "equipmentLabelDetail": "Poste o barra vertical",
    "schematicPattern": "plank_core"
  },
  {
    "id": "lib-handstand-contra-la-pared",
    "name": "Handstand contra la pared",
    "muscleGroup": "Hombros",
    "secondaryMuscles": [
      "Core"
    ],
    "disciplines": [
      "calisthenics",
      "gymnastics"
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
    "movementPattern": "Calistenia",
    "targetCapability": "Hombros, core",
    "movementIntent": "Manos a 15-20 cm de la pared, cuerpo recto, empujar el suelo, dedos controlan el equilibrio.",
    "defaultReps": "25s",
    "defaultHoldSeconds": 25,
    "defaultRestSeconds": 75,
    "cues": [
      "Manos a 15-20 cm de la pared",
      "Cuerpo recto",
      "Empujar el suelo",
      "Dedos controlan el equilibrio"
    ],
    "commonMistake": "Banana: arquear la espalda",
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
    "progressionOf": "lib-handstand-libre",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Calistenia",
    "equipmentLabelDetail": "Pared",
    "schematicPattern": "handstand"
  },
  {
    "id": "lib-handstand-libre",
    "name": "Handstand libre",
    "muscleGroup": "Hombros",
    "secondaryMuscles": [],
    "disciplines": [
      "calisthenics",
      "gymnastics"
    ],
    "equipmentRequired": [
      "suelo",
      "bodyweight"
    ],
    "loadType": "isometric",
    "difficulty": "advanced",
    "jointStress": [
      "shoulder_impingement",
      "wrist_pain"
    ],
    "movementPattern": "Calistenia",
    "targetCapability": "Hombros, equilibrio",
    "movementIntent": "Línea recta de manos a pies, hombros abiertos, corrección con los dedos.",
    "defaultReps": "12s",
    "defaultHoldSeconds": 12,
    "defaultRestSeconds": 150,
    "cues": [
      "Línea recta de manos a pies",
      "Hombros abiertos",
      "Corrección con los dedos"
    ],
    "commonMistake": "Colapsar los codos",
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
    "requiresSupervision": true,
    "safetyWarning": "Ejercicio técnico de alto riesgo: exige nivel avanzado validado y supervisión de un entrenador cualificado.",
    "categoryLabel": "Calistenia",
    "equipmentLabelDetail": "Ninguno",
    "schematicPattern": "handstand"
  },
  {
    "id": "lib-planche-lean",
    "name": "Planche lean",
    "muscleGroup": "Hombros",
    "secondaryMuscles": [
      "Core"
    ],
    "disciplines": [
      "calisthenics",
      "gymnastics"
    ],
    "equipmentRequired": [
      "suelo",
      "bodyweight"
    ],
    "loadType": "isometric",
    "difficulty": "intermediate",
    "jointStress": [
      "shoulder_impingement",
      "wrist_pain",
      "elbow_tendonitis"
    ],
    "movementPattern": "Calistenia",
    "targetCapability": "Hombros, core",
    "movementIntent": "Inclinación hacia delante en plancha con hombros por delante de manos, brazos rectos.",
    "defaultReps": "25s",
    "defaultHoldSeconds": 25,
    "defaultRestSeconds": 75,
    "cues": [
      "Inclinación hacia delante en plancha con hombros por delante de manos",
      "Brazos rectos"
    ],
    "commonMistake": "Doblar los codos",
    "substituteFamily": "pushup",
    "skillId": "skill_full_planche",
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
    "progressionOf": "ex-tuck-planche",
    "regressionOf": "ex-planche-scap-shrugs",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Calistenia",
    "equipmentLabelDetail": "Ninguno",
    "schematicPattern": "pushup"
  },
  {
    "id": "lib-tuck-planche",
    "name": "Tuck planche",
    "muscleGroup": "Hombros",
    "secondaryMuscles": [
      "Core"
    ],
    "disciplines": [
      "calisthenics",
      "gymnastics"
    ],
    "equipmentRequired": [
      "paralelas",
      "suelo"
    ],
    "loadType": "isometric",
    "difficulty": "advanced",
    "jointStress": [
      "shoulder_impingement",
      "wrist_pain",
      "elbow_tendonitis"
    ],
    "movementPattern": "Calistenia",
    "targetCapability": "Hombros, core",
    "movementIntent": "Rodillas al pecho, espalda redondeada, hombros por delante de las manos.",
    "defaultReps": "12s",
    "defaultHoldSeconds": 12,
    "defaultRestSeconds": 150,
    "cues": [
      "Rodillas al pecho",
      "Espalda redondeada",
      "Hombros por delante de las manos"
    ],
    "commonMistake": "Cadera alta con hombros atrás",
    "substituteFamily": "pushup",
    "skillId": "skill_full_planche",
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
    "progressionOf": "ex-straddle-planche-band",
    "regressionOf": "ex-planche-lean",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Calistenia",
    "equipmentLabelDetail": "Paralelas o suelo",
    "schematicPattern": "pushup"
  },
  {
    "id": "lib-front-lever-progresion",
    "name": "Front lever progresión",
    "muscleGroup": "Espalda",
    "secondaryMuscles": [
      "Brazos",
      "Core"
    ],
    "disciplines": [
      "calisthenics",
      "gymnastics"
    ],
    "equipmentRequired": [
      "barra_fija",
      "gym"
    ],
    "loadType": "isometric",
    "difficulty": "advanced",
    "jointStress": [
      "elbow_tendonitis"
    ],
    "movementPattern": "Calistenia",
    "targetCapability": "Dorsal, core",
    "movementIntent": "Hombros deprimidos, brazos rectos, cuerpo horizontal comenzando en tuck.",
    "defaultReps": "12s",
    "defaultHoldSeconds": 12,
    "defaultRestSeconds": 150,
    "cues": [
      "Hombros deprimidos",
      "Brazos rectos",
      "Cuerpo horizontal comenzando en tuck"
    ],
    "commonMistake": "Doblar codos o caer la cadera",
    "substituteFamily": "pullup_bar",
    "skillId": "skill_front_lever",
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
    "progressionOf": "ex-front-lever-rows",
    "regressionOf": "ex-scap-pullup",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Calistenia",
    "equipmentLabelDetail": "Barra",
    "schematicPattern": "pullup_bar"
  },
  {
    "id": "lib-back-lever-progresion",
    "name": "Back lever progresión",
    "muscleGroup": "Espalda",
    "secondaryMuscles": [
      "Brazos"
    ],
    "disciplines": [
      "calisthenics",
      "gymnastics"
    ],
    "equipmentRequired": [
      "barra_fija",
      "anillas"
    ],
    "loadType": "isometric",
    "difficulty": "advanced",
    "jointStress": [
      "shoulder_impingement",
      "elbow_tendonitis"
    ],
    "movementPattern": "Calistenia",
    "targetCapability": "Dorsal, bíceps, hombros",
    "movementIntent": "Entrar con skin the cat controlado, cuerpo horizontal boca abajo.",
    "defaultReps": "12s",
    "defaultHoldSeconds": 12,
    "defaultRestSeconds": 150,
    "cues": [
      "Entrar con skin the cat controlado",
      "Cuerpo horizontal boca abajo"
    ],
    "commonMistake": "Hiperextender hombros sin control",
    "substituteFamily": "pullup_bar",
    "skillId": "skill_back_lever",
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
    "regressionOf": "lib-skin-the-cat",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Calistenia",
    "equipmentLabelDetail": "Barra o anillas",
    "schematicPattern": "pullup_bar"
  },
  {
    "id": "lib-skin-the-cat",
    "name": "Skin the cat",
    "muscleGroup": "Espalda",
    "secondaryMuscles": [
      "Brazos"
    ],
    "disciplines": [
      "calisthenics",
      "gymnastics"
    ],
    "equipmentRequired": [
      "barra_fija",
      "anillas"
    ],
    "loadType": "bodyweight",
    "difficulty": "intermediate",
    "jointStress": [],
    "movementPattern": "Calistenia",
    "targetCapability": "Hombros, dorsal",
    "movementIntent": "Pasar las piernas por entre los brazos con control, hombros abiertos, volver igual.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Pasar las piernas por entre los brazos con control",
      "Hombros abiertos",
      "Volver igual"
    ],
    "commonMistake": "Soltar sin control",
    "substituteFamily": "pullup_bar",
    "skillId": "skill_back_lever",
    "modality": "isometric",
    "sports": [
      "gimnasia",
      "calistenia",
      "escalada_deportiva",
      "parkour"
    ],
    "qualities": [
      "movilidad"
    ],
    "progressionOf": "ex-skin-cat-back-lever",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Calistenia",
    "equipmentLabelDetail": "Anillas o barra",
    "schematicPattern": "pullup_bar"
  },
  {
    "id": "lib-sentadilla-con-salto",
    "name": "Sentadilla con salto",
    "muscleGroup": "Piernas",
    "secondaryMuscles": [
      "Core"
    ],
    "disciplines": [
      "calisthenics",
      "hypertrophy"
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
    "movementPattern": "Calistenia",
    "targetCapability": "Cuádriceps, potencia",
    "movementIntent": "Bajar a 90 grados, salto explosivo, aterrizar suave.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Bajar a 90 grados",
      "Salto explosivo",
      "Aterrizar suave"
    ],
    "commonMistake": "Aterrizar con rodillas rígidas",
    "substituteFamily": "squat",
    "sports": [
      "gimnasia",
      "calistenia",
      "escalada_deportiva",
      "parkour"
    ],
    "qualities": [
      "potencia"
    ],
    "progressionOf": "ex-pwr-box-jump",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Calistenia",
    "equipmentLabelDetail": "Ninguno",
    "schematicPattern": "squat"
  },
  {
    "id": "lib-puente-bridge-en-el-suelo",
    "name": "Puente (bridge) en el suelo",
    "muscleGroup": "Hombros",
    "secondaryMuscles": [],
    "disciplines": [
      "calisthenics",
      "gymnastics",
      "mobility"
    ],
    "equipmentRequired": [
      "suelo",
      "bodyweight"
    ],
    "loadType": "bodyweight",
    "difficulty": "intermediate",
    "jointStress": [
      "lower_back"
    ],
    "movementPattern": "Calistenia",
    "targetCapability": "Hombros, espalda, cadera",
    "movementIntent": "Manos junto a hombros, empujar con brazos y piernas.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Manos junto a hombros",
      "Empujar con brazos",
      "Piernas"
    ],
    "commonMistake": "Cuello colgado",
    "substituteFamily": "plank_core",
    "sports": [
      "gimnasia",
      "calistenia",
      "escalada_deportiva",
      "parkour"
    ],
    "qualities": [
      "movilidad"
    ],
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Calistenia",
    "equipmentLabelDetail": "Ninguno",
    "schematicPattern": "plank_core"
  },
  {
    "id": "lib-dominada-a-una-mano-progresion",
    "name": "Dominada a una mano progresión",
    "muscleGroup": "Espalda",
    "secondaryMuscles": [
      "Brazos"
    ],
    "disciplines": [
      "calisthenics"
    ],
    "equipmentRequired": [
      "barra_fija",
      "gym"
    ],
    "loadType": "bodyweight",
    "difficulty": "advanced",
    "jointStress": [
      "elbow_tendonitis"
    ],
    "movementPattern": "Calistenia",
    "targetCapability": "Dorsal, bíceps",
    "movementIntent": "Una mano en la barra y la otra ayuda, reducir ayuda gradualmente.",
    "defaultReps": "4-6",
    "defaultRestSeconds": 150,
    "cues": [
      "Una mano en la barra",
      "La otra ayuda",
      "Reducir ayuda gradualmente"
    ],
    "commonMistake": "Balanceo excesivo",
    "substituteFamily": "pullup_bar",
    "sports": [
      "gimnasia",
      "calistenia",
      "escalada_deportiva",
      "parkour"
    ],
    "qualities": [
      "agarre"
    ],
    "regressionOf": "ex-weighted-pullup",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Calistenia",
    "equipmentLabelDetail": "Barra",
    "schematicPattern": "pullup_bar"
  }
];
