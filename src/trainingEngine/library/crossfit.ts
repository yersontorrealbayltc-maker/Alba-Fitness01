import type { EngineExerciseEntry } from '../types.js';

export const LIBRARY_CROSSFIT_EXERCISES: readonly EngineExerciseEntry[] = [
  {
    "id": "lib-arrancada-snatch",
    "name": "Arrancada (snatch)",
    "muscleGroup": "Piernas",
    "secondaryMuscles": [],
    "disciplines": [
      "conditioning",
      "strength",
      "speed_power",
      "sports"
    ],
    "equipmentRequired": [
      "gym"
    ],
    "loadType": "external_load",
    "difficulty": "advanced",
    "jointStress": [
      "lower_back",
      "shoulder_impingement"
    ],
    "movementPattern": "CrossFit y halterofilia",
    "targetCapability": "Potencia, cadena posterior",
    "movementIntent": "Agarre ancho, extensión triple explosiva, jalar bajo la barra y recibir en sentadilla overhead.",
    "defaultReps": "3-6",
    "defaultRestSeconds": 180,
    "cues": [
      "Agarre ancho",
      "Extensión triple explosiva",
      "Jalar bajo la barra",
      "Recibir en sentadilla overhead"
    ],
    "commonMistake": "Barra lejos del cuerpo",
    "substituteFamily": "olympic_lift",
    "sports": [
      "halterofilia",
      "crossfit",
      "strongman",
      "rugby",
      "lucha"
    ],
    "qualities": [
      "potencia"
    ],
    "regressionOf": "lib-cargada-de-potencia-power-clean",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "requiresSupervision": true,
    "safetyWarning": "Ejercicio técnico de alto riesgo: exige nivel avanzado validado y supervisión de un entrenador cualificado.",
    "categoryLabel": "CrossFit y halterofilia",
    "equipmentLabelDetail": "Barra",
    "schematicPattern": "olympic_lift"
  },
  {
    "id": "lib-cargada-clean",
    "name": "Cargada (clean)",
    "muscleGroup": "Piernas",
    "secondaryMuscles": [],
    "disciplines": [
      "conditioning",
      "strength",
      "speed_power",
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
    "movementPattern": "CrossFit y halterofilia",
    "targetCapability": "Potencia, cadena posterior",
    "movementIntent": "Barra cerca del cuerpo, extensión triple, recibir en sentadilla frontal con codos altos.",
    "defaultReps": "3-6",
    "defaultRestSeconds": 180,
    "cues": [
      "Barra cerca del cuerpo",
      "Extensión triple",
      "Recibir en sentadilla frontal con codos altos"
    ],
    "commonMistake": "Recibir sin codos arriba",
    "substituteFamily": "olympic_lift",
    "sports": [
      "halterofilia",
      "crossfit",
      "strongman",
      "rugby",
      "lucha"
    ],
    "qualities": [
      "potencia"
    ],
    "progressionOf": "lib-envion-jerk",
    "regressionOf": "lib-cargada-de-potencia-power-clean",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "requiresSupervision": true,
    "safetyWarning": "Ejercicio técnico de alto riesgo: exige nivel avanzado validado y supervisión de un entrenador cualificado.",
    "categoryLabel": "CrossFit y halterofilia",
    "equipmentLabelDetail": "Barra",
    "schematicPattern": "olympic_lift"
  },
  {
    "id": "lib-cargada-de-potencia-power-clean",
    "name": "Cargada de potencia (power clean)",
    "muscleGroup": "Espalda",
    "secondaryMuscles": [
      "Brazos",
      "Piernas"
    ],
    "disciplines": [
      "conditioning",
      "strength",
      "speed_power",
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
    "movementPattern": "CrossFit y halterofilia",
    "targetCapability": "Potencia",
    "movementIntent": "Extensión triple y recepción en cuarto de sentadilla.",
    "defaultReps": "6-10",
    "defaultRestSeconds": 120,
    "cues": [
      "Extensión triple",
      "Recepción en cuarto de sentadilla"
    ],
    "commonMistake": "Jalar con los brazos",
    "substituteFamily": "olympic_lift",
    "sports": [
      "halterofilia",
      "crossfit",
      "strongman",
      "rugby",
      "lucha"
    ],
    "qualities": [
      "potencia"
    ],
    "progressionOf": "lib-cargada-clean",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "requiresSupervision": true,
    "safetyWarning": "Ejercicio técnico de alto riesgo: exige nivel avanzado validado y supervisión de un entrenador cualificado.",
    "categoryLabel": "CrossFit y halterofilia",
    "equipmentLabelDetail": "Barra",
    "schematicPattern": "olympic_lift"
  },
  {
    "id": "lib-envion-jerk",
    "name": "Envión (jerk)",
    "muscleGroup": "Hombros",
    "secondaryMuscles": [
      "Piernas"
    ],
    "disciplines": [
      "conditioning",
      "strength",
      "speed_power",
      "sports"
    ],
    "equipmentRequired": [
      "gym"
    ],
    "loadType": "external_load",
    "difficulty": "advanced",
    "jointStress": [
      "shoulder_impingement"
    ],
    "movementPattern": "CrossFit y halterofilia",
    "targetCapability": "Hombros, piernas",
    "movementIntent": "Pequeña flexión, empuje explosivo y dividir piernas bajo la barra.",
    "defaultReps": "3-6",
    "defaultRestSeconds": 180,
    "cues": [
      "Pequeña flexión",
      "Empuje explosivo",
      "Dividir piernas bajo la barra"
    ],
    "commonMistake": "Presionar en vez de empujar con piernas",
    "substituteFamily": "olympic_lift",
    "sports": [
      "halterofilia",
      "crossfit",
      "strongman",
      "rugby",
      "lucha"
    ],
    "qualities": [
      "potencia"
    ],
    "regressionOf": "lib-cargada-clean",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "requiresSupervision": true,
    "safetyWarning": "Ejercicio técnico de alto riesgo: exige nivel avanzado validado y supervisión de un entrenador cualificado.",
    "categoryLabel": "CrossFit y halterofilia",
    "equipmentLabelDetail": "Barra",
    "schematicPattern": "olympic_lift"
  },
  {
    "id": "lib-sentadilla-overhead",
    "name": "Sentadilla overhead",
    "muscleGroup": "Hombros",
    "secondaryMuscles": [
      "Core",
      "Piernas"
    ],
    "disciplines": [
      "conditioning",
      "strength",
      "speed_power",
      "sports"
    ],
    "equipmentRequired": [
      "gym"
    ],
    "loadType": "external_load",
    "difficulty": "advanced",
    "jointStress": [
      "knee_pain",
      "lower_back",
      "shoulder_impingement"
    ],
    "movementPattern": "CrossFit y halterofilia",
    "targetCapability": "Hombros, core, piernas",
    "movementIntent": "Barra sobre cabeza con brazos bloqueados, activa los hombros, sentadilla profunda.",
    "defaultReps": "3-6",
    "defaultRestSeconds": 180,
    "cues": [
      "Barra sobre cabeza con brazos bloqueados",
      "Activa los hombros",
      "Sentadilla profunda"
    ],
    "commonMistake": "Brazos se doblan",
    "substituteFamily": "squat",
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
    "regressionOf": "lib-sentadilla-frontal",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "requiresSupervision": true,
    "safetyWarning": "Ejercicio técnico de alto riesgo: exige nivel avanzado validado y supervisión de un entrenador cualificado.",
    "categoryLabel": "CrossFit y halterofilia",
    "equipmentLabelDetail": "Barra",
    "schematicPattern": "squat"
  },
  {
    "id": "lib-thruster-con-barra",
    "name": "Thruster con barra",
    "muscleGroup": "Hombros",
    "secondaryMuscles": [
      "Piernas"
    ],
    "disciplines": [
      "conditioning",
      "strength",
      "speed_power",
      "sports"
    ],
    "equipmentRequired": [
      "gym"
    ],
    "loadType": "external_load",
    "difficulty": "intermediate",
    "jointStress": [],
    "movementPattern": "CrossFit y halterofilia",
    "targetCapability": "Piernas, hombros",
    "movementIntent": "Sentadilla frontal profunda y press explosivo continuo.",
    "defaultReps": "6-10",
    "defaultRestSeconds": 120,
    "cues": [
      "Sentadilla frontal profunda",
      "Press explosivo continuo"
    ],
    "commonMistake": "Pausa entre ambas fases",
    "substituteFamily": "squat",
    "sports": [
      "halterofilia",
      "crossfit",
      "strongman",
      "rugby",
      "lucha"
    ],
    "qualities": [
      "potencia"
    ],
    "regressionOf": "lib-thruster-con-mancuernas",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "CrossFit y halterofilia",
    "equipmentLabelDetail": "Barra",
    "schematicPattern": "squat"
  },
  {
    "id": "lib-wall-ball",
    "name": "Wall ball",
    "muscleGroup": "Hombros",
    "secondaryMuscles": [
      "Piernas"
    ],
    "disciplines": [
      "conditioning",
      "strength",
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
    "movementPattern": "CrossFit y halterofilia",
    "targetCapability": "Piernas, hombros, cardio",
    "movementIntent": "Sentadilla profunda, lanzamiento a un objetivo en la pared, atrapar y repetir.",
    "defaultReps": "6-10",
    "defaultRestSeconds": 120,
    "cues": [
      "Sentadilla profunda",
      "Lanzamiento a un objetivo en la pared",
      "Atrapar",
      "Repetir"
    ],
    "commonMistake": "Lanzar sin extender cadera",
    "substituteFamily": "squat",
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
    "categoryLabel": "CrossFit y halterofilia",
    "equipmentLabelDetail": "Balón medicinal",
    "schematicPattern": "squat"
  },
  {
    "id": "lib-doble-salto-de-cuerda-double-under",
    "name": "Doble salto de cuerda (double under)",
    "muscleGroup": "Full Body",
    "secondaryMuscles": [
      "Piernas",
      "Core"
    ],
    "disciplines": [
      "conditioning",
      "strength",
      "speed_power",
      "sports"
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
      "knee_pain"
    ],
    "movementPattern": "CrossFit y halterofilia",
    "targetCapability": "Coordinación, cardio",
    "movementIntent": "Muñecas rápidas, salto vertical pequeño, pasar la cuerda dos veces.",
    "defaultReps": "6-10",
    "defaultRestSeconds": 120,
    "cues": [
      "Muñecas rápidas",
      "Salto vertical pequeño",
      "Pasar la cuerda dos veces"
    ],
    "commonMistake": "Saltos muy altos",
    "substituteFamily": "jump_plyo",
    "sports": [
      "halterofilia",
      "crossfit",
      "strongman",
      "rugby",
      "lucha"
    ],
    "qualities": [
      "potencia",
      "resistencia",
      "agarre"
    ],
    "regressionOf": "lib-comba-cuerda-de-saltar",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "CrossFit y halterofilia",
    "equipmentLabelDetail": "Comba",
    "schematicPattern": "jump_plyo"
  },
  {
    "id": "lib-toes-to-bar",
    "name": "Toes-to-bar",
    "muscleGroup": "Core",
    "secondaryMuscles": [],
    "disciplines": [
      "conditioning",
      "strength",
      "speed_power",
      "sports"
    ],
    "equipmentRequired": [
      "barra_fija",
      "gym"
    ],
    "loadType": "external_load",
    "difficulty": "intermediate",
    "jointStress": [],
    "movementPattern": "CrossFit y halterofilia",
    "targetCapability": "Core, agarre",
    "movementIntent": "Balanceo corto, subir pies a la barra con control.",
    "defaultReps": "6-10",
    "defaultRestSeconds": 120,
    "cues": [
      "Balanceo corto",
      "Subir pies a la barra con control"
    ],
    "commonMistake": "Perder el control del balanceo",
    "substituteFamily": "pullup_bar",
    "sports": [
      "halterofilia",
      "crossfit",
      "strongman",
      "rugby",
      "lucha"
    ],
    "qualities": [
      "agarre"
    ],
    "regressionOf": "lib-elevacion-de-piernas-colgado",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "CrossFit y halterofilia",
    "equipmentLabelDetail": "Barra",
    "schematicPattern": "pullup_bar"
  },
  {
    "id": "lib-subida-de-cuerda",
    "name": "Subida de cuerda",
    "muscleGroup": "Espalda",
    "secondaryMuscles": [
      "Brazos"
    ],
    "disciplines": [
      "conditioning",
      "strength",
      "speed_power",
      "sports"
    ],
    "equipmentRequired": [
      "gym"
    ],
    "loadType": "external_load",
    "difficulty": "intermediate",
    "jointStress": [],
    "movementPattern": "CrossFit y halterofilia",
    "targetCapability": "Dorsal, agarre",
    "movementIntent": "Pies bloquean la cuerda, extender piernas y tirar con brazos, ritmo seguro.",
    "defaultReps": "6-10",
    "defaultRestSeconds": 120,
    "cues": [
      "Pies bloquean la cuerda",
      "Extender piernas",
      "Tirar con brazos",
      "Ritmo seguro"
    ],
    "commonMistake": "Soltarse al bajar",
    "substituteFamily": "pullup_bar",
    "sports": [
      "halterofilia",
      "crossfit",
      "strongman",
      "rugby",
      "lucha"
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
    "categoryLabel": "CrossFit y halterofilia",
    "equipmentLabelDetail": "Cuerda",
    "schematicPattern": "pullup_bar"
  },
  {
    "id": "lib-burpee-sobre-la-barra",
    "name": "Burpee sobre la barra",
    "muscleGroup": "Full Body",
    "secondaryMuscles": [
      "Piernas",
      "Core"
    ],
    "disciplines": [
      "conditioning",
      "strength",
      "speed_power",
      "sports"
    ],
    "equipmentRequired": [
      "gym"
    ],
    "loadType": "external_load",
    "difficulty": "intermediate",
    "jointStress": [],
    "movementPattern": "CrossFit y halterofilia",
    "targetCapability": "Cuerpo completo",
    "movementIntent": "Burpee y salto lateral sobre la barra con ambos pies.",
    "defaultReps": "6-10",
    "defaultRestSeconds": 120,
    "cues": [
      "Burpee",
      "Salto lateral sobre la barra con ambos pies"
    ],
    "commonMistake": "Tropezar con la barra",
    "substituteFamily": "pushup",
    "sports": [
      "halterofilia",
      "crossfit",
      "strongman",
      "rugby",
      "lucha"
    ],
    "qualities": [
      "resistencia"
    ],
    "progressionOf": "lib-devil-press",
    "regressionOf": "lib-burpee",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "CrossFit y halterofilia",
    "equipmentLabelDetail": "Barra en suelo",
    "schematicPattern": "pushup"
  },
  {
    "id": "lib-devil-press",
    "name": "Devil press",
    "muscleGroup": "Full Body",
    "secondaryMuscles": [
      "Piernas",
      "Core"
    ],
    "disciplines": [
      "conditioning",
      "strength",
      "speed_power",
      "sports"
    ],
    "equipmentRequired": [
      "gym",
      "home_dumbbells"
    ],
    "loadType": "external_load",
    "difficulty": "advanced",
    "jointStress": [
      "shoulder_impingement",
      "wrist_pain"
    ],
    "movementPattern": "CrossFit y halterofilia",
    "targetCapability": "Cuerpo completo",
    "movementIntent": "Burpee con mancuernas y snatch a doble mano.",
    "defaultReps": "3-6",
    "defaultRestSeconds": 180,
    "cues": [
      "Burpee con mancuernas",
      "Snatch a doble mano"
    ],
    "commonMistake": "Redondear la espalda al subir",
    "substituteFamily": "olympic_lift",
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
    "regressionOf": "lib-burpee-sobre-la-barra",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "requiresSupervision": true,
    "safetyWarning": "Ejercicio técnico de alto riesgo: exige nivel avanzado validado y supervisión de un entrenador cualificado.",
    "categoryLabel": "CrossFit y halterofilia",
    "equipmentLabelDetail": "Mancuernas",
    "schematicPattern": "olympic_lift"
  },
  {
    "id": "lib-turkish-get-up",
    "name": "Turkish get-up",
    "muscleGroup": "Hombros",
    "secondaryMuscles": [
      "Core"
    ],
    "disciplines": [
      "conditioning",
      "strength",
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
    "movementPattern": "CrossFit y halterofilia",
    "targetCapability": "Hombro, core",
    "movementIntent": "Mirar el peso, pasos definidos: codo, mano, puente, rodilla, de pie.",
    "defaultReps": "6-10",
    "defaultRestSeconds": 120,
    "cues": [
      "Mirar el peso",
      "Pasos definidos: codo",
      "Mano",
      "Puente, Rodilla, De pie"
    ],
    "commonMistake": "Perder el brazo vertical",
    "substituteFamily": "olympic_lift",
    "sports": [
      "halterofilia",
      "crossfit",
      "strongman",
      "rugby",
      "lucha"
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
    "categoryLabel": "CrossFit y halterofilia",
    "equipmentLabelDetail": "Kettlebell",
    "schematicPattern": "olympic_lift"
  },
  {
    "id": "lib-ghd-sit-up",
    "name": "GHD sit-up",
    "muscleGroup": "Core",
    "secondaryMuscles": [],
    "disciplines": [
      "conditioning",
      "strength",
      "speed_power",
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
    "movementPattern": "CrossFit y halterofilia",
    "targetCapability": "Abdomen, flexores",
    "movementIntent": "Extender sin perder el control lumbar, subir con las piernas firmes.",
    "defaultReps": "3-6",
    "defaultRestSeconds": 180,
    "cues": [
      "Extender sin perder el control lumbar",
      "Subir con las piernas firmes"
    ],
    "commonMistake": "Arquear en exceso",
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
    "categoryLabel": "CrossFit y halterofilia",
    "equipmentLabelDetail": "GHD",
    "schematicPattern": "plank_core"
  },
  {
    "id": "lib-handstand-push-up",
    "name": "Handstand push-up",
    "muscleGroup": "Hombros",
    "secondaryMuscles": [],
    "disciplines": [
      "conditioning",
      "strength",
      "speed_power",
      "sports"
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
    "movementPattern": "CrossFit y halterofilia",
    "targetCapability": "Hombros",
    "movementIntent": "Cabeza al suelo en un triángulo con las manos, empujar sin arquear.",
    "defaultReps": "12s",
    "defaultHoldSeconds": 12,
    "defaultRestSeconds": 150,
    "cues": [
      "Cabeza al suelo en un triángulo con las manos",
      "Empujar sin arquear"
    ],
    "commonMistake": "Arquear la espalda",
    "substituteFamily": "handstand",
    "skillId": "skill_handstand",
    "modality": "dynamic",
    "sports": [
      "halterofilia",
      "crossfit",
      "strongman",
      "rugby",
      "lucha"
    ],
    "qualities": [
      "equilibrio"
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
    "categoryLabel": "CrossFit y halterofilia",
    "equipmentLabelDetail": "Pared",
    "schematicPattern": "handstand"
  },
  {
    "id": "lib-zancada-con-barra-sobre-la-cabeza-overhead-lunge",
    "name": "Zancada con barra sobre la cabeza (overhead lunge)",
    "muscleGroup": "Piernas",
    "secondaryMuscles": [],
    "disciplines": [
      "conditioning",
      "strength",
      "speed_power",
      "sports"
    ],
    "equipmentRequired": [
      "gym"
    ],
    "loadType": "external_load",
    "difficulty": "advanced",
    "jointStress": [
      "knee_pain",
      "shoulder_impingement"
    ],
    "movementPattern": "CrossFit y halterofilia",
    "targetCapability": "Hombros, glúteo",
    "movementIntent": "Barra bloqueada arriba, paso largo, torso erguido.",
    "defaultReps": "3-6",
    "defaultRestSeconds": 180,
    "cues": [
      "Barra bloqueada arriba",
      "Paso largo",
      "Torso erguido"
    ],
    "commonMistake": "Barra adelante de la línea de los hombros",
    "substituteFamily": "lunge",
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
    "categoryLabel": "CrossFit y halterofilia",
    "equipmentLabelDetail": "Barra",
    "schematicPattern": "lunge"
  }
];
