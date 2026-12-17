import type { EngineExerciseEntry } from '../types.js';

export const LIBRARY_HIPERTROFIA_EXERCISES: readonly EngineExerciseEntry[] = [
  {
    "id": "lib-curl-de-biceps-con-barra",
    "name": "Curl de bíceps con barra",
    "muscleGroup": "Brazos",
    "secondaryMuscles": [],
    "disciplines": [
      "hypertrophy"
    ],
    "equipmentRequired": [
      "gym"
    ],
    "loadType": "external_load",
    "difficulty": "beginner",
    "jointStress": [
      "elbow_tendonitis"
    ],
    "movementPattern": "Hipertrofia: aislamiento",
    "targetCapability": "Bíceps",
    "movementIntent": "Codos fijos a los lados, subir sin balancear, bajar lento.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Codos fijos a los lados",
      "Subir sin balancear",
      "Bajar lento"
    ],
    "commonMistake": "Balancear el tronco",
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
    "progressionOf": "lib-curl-predicador",
    "regressionOf": "lib-curl-martillo",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Hipertrofia: aislamiento",
    "equipmentLabelDetail": "Barra",
    "schematicPattern": "plank_core"
  },
  {
    "id": "lib-curl-martillo",
    "name": "Curl martillo",
    "muscleGroup": "Brazos",
    "secondaryMuscles": [],
    "disciplines": [
      "hypertrophy"
    ],
    "equipmentRequired": [
      "gym",
      "home_dumbbells"
    ],
    "loadType": "external_load",
    "difficulty": "beginner",
    "jointStress": [
      "elbow_tendonitis"
    ],
    "movementPattern": "Hipertrofia: aislamiento",
    "targetCapability": "Braquial, bíceps",
    "movementIntent": "Palmas enfrentadas, codos fijos, subir hasta el hombro.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Palmas enfrentadas",
      "Codos fijos",
      "Subir hasta el hombro"
    ],
    "commonMistake": "Mover los codos hacia adelante",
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
    "progressionOf": "ex-biceps-curl",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Hipertrofia: aislamiento",
    "equipmentLabelDetail": "Mancuernas",
    "schematicPattern": "plank_core"
  },
  {
    "id": "lib-curl-predicador",
    "name": "Curl predicador",
    "muscleGroup": "Brazos",
    "secondaryMuscles": [],
    "disciplines": [
      "hypertrophy"
    ],
    "equipmentRequired": [
      "gym"
    ],
    "loadType": "external_load",
    "difficulty": "intermediate",
    "jointStress": [
      "elbow_tendonitis"
    ],
    "movementPattern": "Hipertrofia: aislamiento",
    "targetCapability": "Bíceps",
    "movementIntent": "Brazos apoyados, bajar casi hasta extender, subir sin levantar los codos.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Brazos apoyados",
      "Bajar casi hasta extender",
      "Subir sin levantar los codos"
    ],
    "commonMistake": "Rebotar abajo",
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
    "regressionOf": "ex-biceps-curl",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Hipertrofia: aislamiento",
    "equipmentLabelDetail": "Banco predicador",
    "schematicPattern": "plank_core"
  },
  {
    "id": "lib-extension-de-triceps-en-polea",
    "name": "Extensión de tríceps en polea",
    "muscleGroup": "Brazos",
    "secondaryMuscles": [],
    "disciplines": [
      "hypertrophy"
    ],
    "equipmentRequired": [
      "gym"
    ],
    "loadType": "external_load",
    "difficulty": "beginner",
    "jointStress": [],
    "movementPattern": "Hipertrofia: aislamiento",
    "targetCapability": "Tríceps",
    "movementIntent": "Codos pegados al cuerpo, extender completo, volver controlado.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Codos pegados al cuerpo",
      "Extender completo",
      "Volver controlado"
    ],
    "commonMistake": "Abrir los codos y usar el peso del cuerpo",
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
    "progressionOf": "lib-press-frances",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Hipertrofia: aislamiento",
    "equipmentLabelDetail": "Polea",
    "schematicPattern": "plank_core"
  },
  {
    "id": "lib-press-frances",
    "name": "Press francés",
    "muscleGroup": "Brazos",
    "secondaryMuscles": [],
    "disciplines": [
      "hypertrophy"
    ],
    "equipmentRequired": [
      "gym"
    ],
    "loadType": "external_load",
    "difficulty": "intermediate",
    "jointStress": [
      "shoulder_impingement",
      "wrist_pain",
      "elbow_tendonitis"
    ],
    "movementPattern": "Hipertrofia: aislamiento",
    "targetCapability": "Tríceps",
    "movementIntent": "Codos apuntando al techo, bajar hacia la frente, extender sin abrir codos.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Codos apuntando al techo",
      "Bajar hacia la frente",
      "Extender sin abrir codos"
    ],
    "commonMistake": "Abrir los codos",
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
    "regressionOf": "lib-extension-de-triceps-en-polea",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Hipertrofia: aislamiento",
    "equipmentLabelDetail": "Barra Z",
    "schematicPattern": "plank_core"
  },
  {
    "id": "lib-extension-de-triceps-sobre-la-cabeza",
    "name": "Extensión de tríceps sobre la cabeza",
    "muscleGroup": "Brazos",
    "secondaryMuscles": [],
    "disciplines": [
      "hypertrophy"
    ],
    "equipmentRequired": [
      "gym",
      "home_dumbbells"
    ],
    "loadType": "external_load",
    "difficulty": "beginner",
    "jointStress": [],
    "movementPattern": "Hipertrofia: aislamiento",
    "targetCapability": "Tríceps largo",
    "movementIntent": "Codos junto a las orejas, bajar detrás de la cabeza, extender.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Codos junto a las orejas",
      "Bajar detrás de la cabeza",
      "Extender"
    ],
    "commonMistake": "Arquear la espalda",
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
    "progressionOf": "lib-press-frances",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Hipertrofia: aislamiento",
    "equipmentLabelDetail": "Mancuerna o polea",
    "schematicPattern": "plank_core"
  },
  {
    "id": "lib-elevaciones-laterales",
    "name": "Elevaciones laterales",
    "muscleGroup": "Hombros",
    "secondaryMuscles": [],
    "disciplines": [
      "hypertrophy"
    ],
    "equipmentRequired": [
      "gym",
      "home_dumbbells"
    ],
    "loadType": "external_load",
    "difficulty": "beginner",
    "jointStress": [],
    "movementPattern": "Hipertrofia: aislamiento",
    "targetCapability": "Deltoides lateral",
    "movementIntent": "Codos ligeramente flexionados, subir hasta la altura del hombro con el dedo meñique alto.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Codos ligeramente flexionados",
      "Subir hasta la altura del hombro con el dedo meñique alto"
    ],
    "commonMistake": "Balanceo con el torso",
    "substituteFamily": "overhead_press",
    "sports": [
      "powerlifting",
      "fisicoculturismo",
      "futbol",
      "baloncesto"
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
    "categoryLabel": "Hipertrofia: aislamiento",
    "equipmentLabelDetail": "Mancuernas",
    "schematicPattern": "overhead_press"
  },
  {
    "id": "lib-pajaros-aperturas-inversas",
    "name": "Pájaros (aperturas inversas)",
    "muscleGroup": "Hombros",
    "secondaryMuscles": [
      "Espalda"
    ],
    "disciplines": [
      "hypertrophy"
    ],
    "equipmentRequired": [
      "gym"
    ],
    "loadType": "external_load",
    "difficulty": "beginner",
    "jointStress": [
      "shoulder_impingement"
    ],
    "movementPattern": "Hipertrofia: aislamiento",
    "targetCapability": "Deltoides posterior",
    "movementIntent": "Torso inclinado, abrir brazos hacia los lados sin encoger hombros.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Torso inclinado",
      "Abrir brazos hacia los lados sin encoger hombros"
    ],
    "commonMistake": "Usar el trapecio",
    "substituteFamily": "bench_press",
    "sports": [
      "powerlifting",
      "fisicoculturismo",
      "futbol",
      "baloncesto"
    ],
    "qualities": [
      "fuerza"
    ],
    "progressionOf": "ex-face-pull",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Hipertrofia: aislamiento",
    "equipmentLabelDetail": "Mancuernas o máquina",
    "schematicPattern": "bench_press"
  },
  {
    "id": "lib-aperturas-con-mancuernas",
    "name": "Aperturas con mancuernas",
    "muscleGroup": "Pecho",
    "secondaryMuscles": [
      "Hombros"
    ],
    "disciplines": [
      "hypertrophy"
    ],
    "equipmentRequired": [
      "gym"
    ],
    "loadType": "external_load",
    "difficulty": "intermediate",
    "jointStress": [
      "shoulder_impingement"
    ],
    "movementPattern": "Hipertrofia: aislamiento",
    "targetCapability": "Pecho",
    "movementIntent": "Codos semiflexionados, abrir hasta sentir estiramiento, cerrar en arco.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Codos semiflexionados",
      "Abrir hasta sentir estiramiento",
      "Cerrar en arco"
    ],
    "commonMistake": "Bajar demasiado y lesionar hombro",
    "substituteFamily": "bench_press",
    "sports": [
      "powerlifting",
      "fisicoculturismo",
      "futbol",
      "baloncesto"
    ],
    "qualities": [
      "fuerza"
    ],
    "regressionOf": "lib-cruce-de-poleas",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Hipertrofia: aislamiento",
    "equipmentLabelDetail": "Mancuernas, banco",
    "schematicPattern": "bench_press"
  },
  {
    "id": "lib-cruce-de-poleas",
    "name": "Cruce de poleas",
    "muscleGroup": "Pecho",
    "secondaryMuscles": [
      "Hombros"
    ],
    "disciplines": [
      "hypertrophy"
    ],
    "equipmentRequired": [
      "gym"
    ],
    "loadType": "external_load",
    "difficulty": "beginner",
    "jointStress": [],
    "movementPattern": "Hipertrofia: aislamiento",
    "targetCapability": "Pecho",
    "movementIntent": "Brazos semiflexionados, juntar al frente con contracción del pecho.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Brazos semiflexionados",
      "Juntar al frente con contracción del pecho"
    ],
    "commonMistake": "Doblar codos como un press",
    "substituteFamily": "bench_press",
    "sports": [
      "powerlifting",
      "fisicoculturismo",
      "futbol",
      "baloncesto"
    ],
    "qualities": [
      "fuerza"
    ],
    "progressionOf": "lib-aperturas-con-mancuernas",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Hipertrofia: aislamiento",
    "equipmentLabelDetail": "Poleas",
    "schematicPattern": "bench_press"
  },
  {
    "id": "lib-extension-de-cuadriceps",
    "name": "Extensión de cuádriceps",
    "muscleGroup": "Piernas",
    "secondaryMuscles": [],
    "disciplines": [
      "hypertrophy"
    ],
    "equipmentRequired": [
      "gym"
    ],
    "loadType": "external_load",
    "difficulty": "beginner",
    "jointStress": [],
    "movementPattern": "Hipertrofia: aislamiento",
    "targetCapability": "Cuádriceps",
    "movementIntent": "Espalda apoyada, extender hasta casi bloquear, bajar controlado.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Espalda apoyada",
      "Extender hasta casi bloquear",
      "Bajar controlado"
    ],
    "commonMistake": "Patear con impulso",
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
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Hipertrofia: aislamiento",
    "equipmentLabelDetail": "Máquina",
    "schematicPattern": "plank_core"
  },
  {
    "id": "lib-curl-femoral-tumbado-o-sentado",
    "name": "Curl femoral tumbado o sentado",
    "muscleGroup": "Piernas",
    "secondaryMuscles": [],
    "disciplines": [
      "hypertrophy"
    ],
    "equipmentRequired": [
      "gym"
    ],
    "loadType": "external_load",
    "difficulty": "beginner",
    "jointStress": [
      "elbow_tendonitis"
    ],
    "movementPattern": "Hipertrofia: aislamiento",
    "targetCapability": "Isquiotibiales",
    "movementIntent": "Cadera fija, flexionar completo, bajar lento.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Cadera fija",
      "Flexionar completo",
      "Bajar lento"
    ],
    "commonMistake": "Levantar la cadera",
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
    "progressionOf": "lib-curl-nordico",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Hipertrofia: aislamiento",
    "equipmentLabelDetail": "Máquina",
    "schematicPattern": "deadlift_hinge"
  },
  {
    "id": "lib-elevacion-de-talones-sentado",
    "name": "Elevación de talones sentado",
    "muscleGroup": "Piernas",
    "secondaryMuscles": [],
    "disciplines": [
      "hypertrophy"
    ],
    "equipmentRequired": [
      "gym"
    ],
    "loadType": "external_load",
    "difficulty": "beginner",
    "jointStress": [],
    "movementPattern": "Hipertrofia: aislamiento",
    "targetCapability": "Sóleo",
    "movementIntent": "Rodillas a 90 grados, recorrido completo con pausa abajo y arriba.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Rodillas a 90 grados",
      "Recorrido completo con pausa abajo",
      "Arriba"
    ],
    "commonMistake": "Rebotes cortos",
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
    "progressionOf": "lib-elevacion-de-talones-de-pie",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Hipertrofia: aislamiento",
    "equipmentLabelDetail": "Máquina",
    "schematicPattern": "plank_core"
  },
  {
    "id": "lib-encogimientos-de-trapecio",
    "name": "Encogimientos de trapecio",
    "muscleGroup": "Espalda",
    "secondaryMuscles": [
      "Brazos"
    ],
    "disciplines": [
      "hypertrophy"
    ],
    "equipmentRequired": [
      "gym"
    ],
    "loadType": "external_load",
    "difficulty": "beginner",
    "jointStress": [],
    "movementPattern": "Hipertrofia: aislamiento",
    "targetCapability": "Trapecio",
    "movementIntent": "Subir hombros verticalmente, pausa, bajar. Sin rotar hombros.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Subir hombros verticalmente",
      "Pausa",
      "Bajar. Sin rotar hombros"
    ],
    "commonMistake": "Girar los hombros",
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
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Hipertrofia: aislamiento",
    "equipmentLabelDetail": "Mancuernas o barra",
    "schematicPattern": "plank_core"
  },
  {
    "id": "lib-abduccion-de-cadera-en-maquina",
    "name": "Abducción de cadera en máquina",
    "muscleGroup": "Piernas",
    "secondaryMuscles": [],
    "disciplines": [
      "hypertrophy"
    ],
    "equipmentRequired": [
      "gym"
    ],
    "loadType": "external_load",
    "difficulty": "beginner",
    "jointStress": [],
    "movementPattern": "Hipertrofia: aislamiento",
    "targetCapability": "Glúteo medio",
    "movementIntent": "Espalda apoyada, abrir piernas con control, pausa al abrir.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Espalda apoyada",
      "Abrir piernas con control",
      "Pausa al abrir"
    ],
    "commonMistake": "Mover la cadera con impulso",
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
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Hipertrofia: aislamiento",
    "equipmentLabelDetail": "Máquina",
    "schematicPattern": "plank_core"
  },
  {
    "id": "lib-crunch-en-polea",
    "name": "Crunch en polea",
    "muscleGroup": "Core",
    "secondaryMuscles": [],
    "disciplines": [
      "hypertrophy"
    ],
    "equipmentRequired": [
      "gym"
    ],
    "loadType": "external_load",
    "difficulty": "intermediate",
    "jointStress": [],
    "movementPattern": "Hipertrofia: aislamiento",
    "targetCapability": "Abdomen",
    "movementIntent": "Cadera fija, flexionar columna acercando costillas a cadera.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Cadera fija",
      "Flexionar columna acercando costillas a cadera"
    ],
    "commonMistake": "Jalar con los brazos",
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
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Hipertrofia: aislamiento",
    "equipmentLabelDetail": "Polea",
    "schematicPattern": "plank_core"
  },
  {
    "id": "lib-pullover-con-mancuerna",
    "name": "Pullover con mancuerna",
    "muscleGroup": "Espalda",
    "secondaryMuscles": [
      "Pecho"
    ],
    "disciplines": [
      "hypertrophy"
    ],
    "equipmentRequired": [
      "gym"
    ],
    "loadType": "external_load",
    "difficulty": "intermediate",
    "jointStress": [],
    "movementPattern": "Hipertrofia: aislamiento",
    "targetCapability": "Dorsal, pecho",
    "movementIntent": "Brazos casi rectos, bajar detrás de la cabeza con costillas abajo, volver en arco.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Brazos casi rectos",
      "Bajar detrás de la cabeza con costillas abajo",
      "Volver en arco"
    ],
    "commonMistake": "Arquear la espalda baja",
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
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Hipertrofia: aislamiento",
    "equipmentLabelDetail": "Mancuerna, banco",
    "schematicPattern": "plank_core"
  }
];
