import type { EngineExerciseEntry } from '../types.js';

export const LIBRARY_STRONGMAN_EXERCISES: readonly EngineExerciseEntry[] = [
  {
    "id": "lib-empuje-de-trineo-pesado",
    "name": "Empuje de trineo pesado",
    "muscleGroup": "Piernas",
    "secondaryMuscles": [
      "Core"
    ],
    "disciplines": [
      "strength",
      "conditioning",
      "sports"
    ],
    "equipmentRequired": [
      "gym"
    ],
    "loadType": "external_load",
    "difficulty": "intermediate",
    "jointStress": [],
    "movementPattern": "Strongman y acarreos",
    "targetCapability": "Piernas, core",
    "movementIntent": "Brazos extendidos, torso inclinado, pasos largos y firmes.",
    "defaultReps": "6-10",
    "defaultRestSeconds": 120,
    "cues": [
      "Brazos extendidos",
      "Torso inclinado",
      "Pasos largos",
      "Firmes"
    ],
    "commonMistake": "Erguirse y perder potencia",
    "substituteFamily": "plank_core",
    "sports": [
      "halterofilia",
      "crossfit",
      "strongman",
      "rugby",
      "lucha"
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
    "categoryLabel": "Strongman y acarreos",
    "equipmentLabelDetail": "Trineo",
    "schematicPattern": "plank_core"
  },
  {
    "id": "lib-acarreo-con-yugo",
    "name": "Acarreo con yugo",
    "muscleGroup": "Full Body",
    "secondaryMuscles": [
      "Piernas",
      "Core"
    ],
    "disciplines": [
      "strength",
      "conditioning",
      "sports"
    ],
    "equipmentRequired": [
      "gym"
    ],
    "loadType": "external_load",
    "difficulty": "advanced",
    "jointStress": [
      "lower_back"
    ],
    "movementPattern": "Strongman y acarreos",
    "targetCapability": "Core, piernas",
    "movementIntent": "Hombros apretados, pasos cortos y rápidos.",
    "defaultReps": "3-6",
    "defaultRestSeconds": 180,
    "cues": [
      "Hombros apretados",
      "Pasos cortos",
      "Rápidos"
    ],
    "commonMistake": "Pasos largos",
    "substituteFamily": "olympic_lift",
    "sports": [
      "halterofilia",
      "crossfit",
      "strongman",
      "rugby",
      "lucha"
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
    "requiresSupervision": true,
    "safetyWarning": "Ejercicio técnico de alto riesgo: exige nivel avanzado validado y supervisión de un entrenador cualificado.",
    "categoryLabel": "Strongman y acarreos",
    "equipmentLabelDetail": "Yugo",
    "schematicPattern": "olympic_lift"
  },
  {
    "id": "lib-levantamiento-de-piedra-atlas-stone",
    "name": "Levantamiento de piedra (atlas stone)",
    "muscleGroup": "Espalda",
    "secondaryMuscles": [
      "Brazos",
      "Core",
      "Piernas"
    ],
    "disciplines": [
      "strength",
      "conditioning",
      "sports"
    ],
    "equipmentRequired": [
      "gym"
    ],
    "loadType": "external_load",
    "difficulty": "advanced",
    "jointStress": [
      "lower_back"
    ],
    "movementPattern": "Strongman y acarreos",
    "targetCapability": "Espalda, bíceps, piernas",
    "movementIntent": "Rodar sobre las piernas, bisagra de cadera, abrazar la piedra y levantar.",
    "defaultReps": "3-6",
    "defaultRestSeconds": 180,
    "cues": [
      "Rodar sobre las piernas",
      "Bisagra de cadera",
      "Abrazar la piedra",
      "Levantar"
    ],
    "commonMistake": "Levantar solo con espalda",
    "substituteFamily": "olympic_lift",
    "sports": [
      "halterofilia",
      "crossfit",
      "strongman",
      "rugby",
      "lucha"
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
    "requiresSupervision": true,
    "safetyWarning": "Ejercicio técnico de alto riesgo: exige nivel avanzado validado y supervisión de un entrenador cualificado.",
    "categoryLabel": "Strongman y acarreos",
    "equipmentLabelDetail": "Piedra",
    "schematicPattern": "olympic_lift"
  },
  {
    "id": "lib-press-de-tronco-log-press",
    "name": "Press de tronco (log press)",
    "muscleGroup": "Hombros",
    "secondaryMuscles": [
      "Brazos"
    ],
    "disciplines": [
      "strength",
      "conditioning",
      "sports"
    ],
    "equipmentRequired": [
      "gym"
    ],
    "loadType": "external_load",
    "difficulty": "advanced",
    "jointStress": [
      "shoulder_impingement",
      "wrist_pain"
    ],
    "movementPattern": "Strongman y acarreos",
    "targetCapability": "Hombros, tríceps",
    "movementIntent": "Cargar a los hombros, pequeña flexión y empuje explosivo.",
    "defaultReps": "3-6",
    "defaultRestSeconds": 180,
    "cues": [
      "Cargar a los hombros",
      "Pequeña flexión",
      "Empuje explosivo"
    ],
    "commonMistake": "Sin extensión de piernas",
    "substituteFamily": "overhead_press",
    "sports": [
      "halterofilia",
      "crossfit",
      "strongman",
      "rugby",
      "lucha"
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
    "categoryLabel": "Strongman y acarreos",
    "equipmentLabelDetail": "Log",
    "schematicPattern": "overhead_press"
  },
  {
    "id": "lib-arrastre-de-neumatico",
    "name": "Arrastre de neumático",
    "muscleGroup": "Piernas",
    "secondaryMuscles": [],
    "disciplines": [
      "strength",
      "conditioning",
      "sports"
    ],
    "equipmentRequired": [
      "gym"
    ],
    "loadType": "external_load",
    "difficulty": "intermediate",
    "jointStress": [],
    "movementPattern": "Strongman y acarreos",
    "targetCapability": "Cadena posterior",
    "movementIntent": "Cadena tensa, caminar hacia atrás con pasos controlados.",
    "defaultReps": "6-10",
    "defaultRestSeconds": 120,
    "cues": [
      "Cadena tensa",
      "Caminar hacia atrás con pasos controlados"
    ],
    "commonMistake": "Redondear la espalda",
    "substituteFamily": "deadlift_hinge",
    "sports": [
      "halterofilia",
      "crossfit",
      "strongman",
      "rugby",
      "lucha"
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
    "categoryLabel": "Strongman y acarreos",
    "equipmentLabelDetail": "Neumático",
    "schematicPattern": "deadlift_hinge"
  },
  {
    "id": "lib-bolsa-de-arena-al-hombro",
    "name": "Bolsa de arena al hombro",
    "muscleGroup": "Full Body",
    "secondaryMuscles": [
      "Piernas",
      "Core"
    ],
    "disciplines": [
      "strength",
      "conditioning",
      "sports"
    ],
    "equipmentRequired": [
      "gym"
    ],
    "loadType": "external_load",
    "difficulty": "intermediate",
    "jointStress": [],
    "movementPattern": "Strongman y acarreos",
    "targetCapability": "Cuerpo completo",
    "movementIntent": "Levantar a la cadera, cargar y lanzar sobre el hombro con extensión de cadera.",
    "defaultReps": "6-10",
    "defaultRestSeconds": 120,
    "cues": [
      "Levantar a la cadera",
      "Cargar",
      "Lanzar sobre el hombro con extensión de cadera"
    ],
    "commonMistake": "Usar solo la espalda",
    "substituteFamily": "plank_core",
    "sports": [
      "halterofilia",
      "crossfit",
      "strongman",
      "rugby",
      "lucha"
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
    "categoryLabel": "Strongman y acarreos",
    "equipmentLabelDetail": "Saco de arena",
    "schematicPattern": "plank_core"
  }
];
