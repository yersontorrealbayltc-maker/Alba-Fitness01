import type { EngineExerciseEntry } from '../types.js';

export const LIBRARY_RENDIMIENTO_EXERCISES: readonly EngineExerciseEntry[] = [
  {
    "id": "lib-a-skip-y-b-skip",
    "name": "A-skip y B-skip",
    "muscleGroup": "Full Body",
    "secondaryMuscles": [
      "Piernas",
      "Core"
    ],
    "disciplines": [
      "sports",
      "strength",
      "conditioning"
    ],
    "equipmentRequired": [
      "suelo",
      "bodyweight"
    ],
    "loadType": "bodyweight",
    "difficulty": "beginner",
    "jointStress": [],
    "movementPattern": "Rendimiento deportivo",
    "targetCapability": "Mecánica de carrera",
    "movementIntent": "Rodilla al frente, pie bajo la cadera, contacto activo.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Rodilla al frente",
      "Pie bajo la cadera",
      "Contacto activo"
    ],
    "commonMistake": "Pisada con talón adelantado",
    "substituteFamily": "pullup_bar",
    "sports": [
      "futbol",
      "rugby",
      "baloncesto",
      "voleibol",
      "tenis",
      "atletismo",
      "hockey",
      "maraton"
    ],
    "qualities": [
      "velocidad"
    ],
    "progressionOf": "ex-pwr-sprint",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Rendimiento deportivo",
    "equipmentLabelDetail": "Ninguno",
    "schematicPattern": "pullup_bar"
  },
  {
    "id": "lib-sprint-de-aceleracion-10-30-m",
    "name": "Sprint de aceleración 10-30 m",
    "muscleGroup": "Piernas",
    "secondaryMuscles": [],
    "disciplines": [
      "sports",
      "speed_power"
    ],
    "equipmentRequired": [
      "suelo",
      "bodyweight"
    ],
    "loadType": "cardio_distance",
    "difficulty": "intermediate",
    "jointStress": [
      "hamstring_tightness"
    ],
    "movementPattern": "Rendimiento deportivo",
    "targetCapability": "Velocidad",
    "movementIntent": "Inclinación del cuerpo, primeros pasos potentes, subir gradualmente.",
    "defaultReps": "4x30 m",
    "defaultDistanceMeters": 30,
    "defaultRestSeconds": 120,
    "cues": [
      "Inclinación del cuerpo",
      "Primeros pasos potentes",
      "Subir gradualmente"
    ],
    "commonMistake": "Incorporarse demasiado pronto",
    "substituteFamily": "cardio_run",
    "sports": [
      "futbol",
      "rugby",
      "baloncesto",
      "voleibol",
      "tenis",
      "atletismo",
      "hockey",
      "maraton"
    ],
    "qualities": [
      "velocidad"
    ],
    "progressionOf": "lib-sprint-lanzado-30-60-m",
    "regressionOf": "lib-a-skip-y-b-skip",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Rendimiento deportivo",
    "equipmentLabelDetail": "Pista",
    "schematicPattern": "cardio_run"
  },
  {
    "id": "lib-sprint-lanzado-30-60-m",
    "name": "Sprint lanzado 30-60 m",
    "muscleGroup": "Piernas",
    "secondaryMuscles": [],
    "disciplines": [
      "sports",
      "speed_power"
    ],
    "equipmentRequired": [
      "suelo",
      "bodyweight"
    ],
    "loadType": "cardio_distance",
    "difficulty": "advanced",
    "jointStress": [
      "hamstring_tightness"
    ],
    "movementPattern": "Rendimiento deportivo",
    "targetCapability": "Velocidad máxima",
    "movementIntent": "Postura alta, contactos rápidos, relajación.",
    "defaultReps": "4x30 m",
    "defaultDistanceMeters": 30,
    "defaultRestSeconds": 120,
    "cues": [
      "Postura alta",
      "Contactos rápidos",
      "Relajación"
    ],
    "commonMistake": "Tensión en cuello y hombros",
    "substituteFamily": "cardio_run",
    "sports": [
      "futbol",
      "rugby",
      "baloncesto",
      "voleibol",
      "tenis",
      "atletismo",
      "hockey",
      "maraton"
    ],
    "qualities": [
      "velocidad"
    ],
    "regressionOf": "ex-pwr-sprint",
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Rendimiento deportivo",
    "equipmentLabelDetail": "Pista",
    "schematicPattern": "cardio_run"
  },
  {
    "id": "lib-shuttle-run-5-10-5",
    "name": "Shuttle run 5-10-5",
    "muscleGroup": "Full Body",
    "secondaryMuscles": [
      "Piernas",
      "Core"
    ],
    "disciplines": [
      "sports",
      "strength",
      "conditioning"
    ],
    "equipmentRequired": [
      "suelo",
      "bodyweight"
    ],
    "loadType": "external_load",
    "difficulty": "intermediate",
    "jointStress": [],
    "movementPattern": "Rendimiento deportivo",
    "targetCapability": "Agilidad",
    "movementIntent": "Tocar la línea, bajar la cadera y empujar al cambio.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Tocar la línea",
      "Bajar la cadera",
      "Empujar al cambio"
    ],
    "commonMistake": "Cambios con pasos largos",
    "substituteFamily": "cardio_run",
    "sports": [
      "futbol",
      "rugby",
      "baloncesto",
      "voleibol",
      "tenis",
      "atletismo",
      "hockey",
      "maraton"
    ],
    "qualities": [
      "agilidad"
    ],
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Rendimiento deportivo",
    "equipmentLabelDetail": "Conos",
    "schematicPattern": "cardio_run"
  },
  {
    "id": "lib-cambios-de-direccion-en-v",
    "name": "Cambios de dirección en V",
    "muscleGroup": "Full Body",
    "secondaryMuscles": [
      "Piernas",
      "Core"
    ],
    "disciplines": [
      "sports",
      "strength",
      "conditioning"
    ],
    "equipmentRequired": [
      "suelo",
      "bodyweight"
    ],
    "loadType": "external_load",
    "difficulty": "intermediate",
    "jointStress": [],
    "movementPattern": "Rendimiento deportivo",
    "targetCapability": "Agilidad",
    "movementIntent": "Frenar con cadera baja, empujar con pierna exterior.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Frenar con cadera baja",
      "Empujar con pierna exterior"
    ],
    "commonMistake": "Rodilla hacia dentro al frenar",
    "substituteFamily": "cardio_run",
    "sports": [
      "futbol",
      "rugby",
      "baloncesto",
      "voleibol",
      "tenis",
      "atletismo",
      "hockey",
      "maraton"
    ],
    "qualities": [
      "agilidad"
    ],
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Rendimiento deportivo",
    "equipmentLabelDetail": "Conos",
    "schematicPattern": "cardio_run"
  },
  {
    "id": "lib-escalera-de-coordinacion",
    "name": "Escalera de coordinación",
    "muscleGroup": "Full Body",
    "secondaryMuscles": [
      "Piernas",
      "Core"
    ],
    "disciplines": [
      "sports",
      "strength",
      "conditioning"
    ],
    "equipmentRequired": [
      "suelo",
      "bodyweight"
    ],
    "loadType": "external_load",
    "difficulty": "beginner",
    "jointStress": [],
    "movementPattern": "Rendimiento deportivo",
    "targetCapability": "Pies rápidos",
    "movementIntent": "Apoyos cortos en el antepié, cabeza levantada.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Apoyos cortos en el antepié",
      "Cabeza levantada"
    ],
    "commonMistake": "Mirar siempre los pies",
    "substituteFamily": "cardio_run",
    "sports": [
      "futbol",
      "rugby",
      "baloncesto",
      "voleibol",
      "tenis",
      "atletismo",
      "hockey",
      "maraton"
    ],
    "qualities": [
      "velocidad",
      "agilidad"
    ],
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Rendimiento deportivo",
    "equipmentLabelDetail": "Escalera",
    "schematicPattern": "cardio_run"
  },
  {
    "id": "lib-copenhagen-plank",
    "name": "Copenhagen plank",
    "muscleGroup": "Piernas",
    "secondaryMuscles": [],
    "disciplines": [
      "sports",
      "strength",
      "conditioning"
    ],
    "equipmentRequired": [
      "bodyweight",
      "suelo",
      "gym",
      "home_dumbbells"
    ],
    "loadType": "isometric",
    "difficulty": "advanced",
    "jointStress": [],
    "movementPattern": "Rendimiento deportivo",
    "targetCapability": "Aductores",
    "movementIntent": "Plancha lateral con la pierna superior en el banco, subir la cadera.",
    "defaultReps": "12s",
    "defaultHoldSeconds": 12,
    "defaultRestSeconds": 150,
    "cues": [
      "Plancha lateral con la pierna superior en el banco",
      "Subir la cadera"
    ],
    "commonMistake": "Cadera cae",
    "substituteFamily": "plank_core",
    "sports": [
      "futbol",
      "rugby",
      "baloncesto",
      "voleibol",
      "tenis",
      "atletismo",
      "hockey",
      "maraton"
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
    "categoryLabel": "Rendimiento deportivo",
    "equipmentLabelDetail": "Banco",
    "schematicPattern": "plank_core"
  },
  {
    "id": "lib-nordic-hamstring-curl",
    "name": "Nordic hamstring curl",
    "muscleGroup": "Piernas",
    "secondaryMuscles": [],
    "disciplines": [
      "sports",
      "strength",
      "conditioning"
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
    "movementPattern": "Rendimiento deportivo",
    "targetCapability": "Isquiotibiales",
    "movementIntent": "Bajar lento con el cuerpo recto, controlar la caída.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Bajar lento con el cuerpo recto",
      "Controlar la caída"
    ],
    "commonMistake": "Doblar la cadera",
    "substituteFamily": "deadlift_hinge",
    "sports": [
      "futbol",
      "rugby",
      "baloncesto",
      "voleibol",
      "tenis",
      "atletismo",
      "hockey",
      "maraton"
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
    "categoryLabel": "Rendimiento deportivo",
    "equipmentLabelDetail": "Sujeción de talones",
    "schematicPattern": "deadlift_hinge"
  },
  {
    "id": "lib-rotacion-con-landmine",
    "name": "Rotación con landmine",
    "muscleGroup": "Core",
    "secondaryMuscles": [],
    "disciplines": [
      "sports",
      "strength",
      "conditioning"
    ],
    "equipmentRequired": [
      "gym"
    ],
    "loadType": "external_load",
    "difficulty": "intermediate",
    "jointStress": [],
    "movementPattern": "Rendimiento deportivo",
    "targetCapability": "Core, oblicuos",
    "movementIntent": "Girar la barra con rotación de cadera y torso, brazos extendidos.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Girar la barra con rotación de cadera",
      "Torso",
      "Brazos extendidos"
    ],
    "commonMistake": "Girar solo con los brazos",
    "substituteFamily": "overhead_press",
    "sports": [
      "tenis",
      "padel",
      "voleibol",
      "golf",
      "beisbol_softbol",
      "boxeo",
      "judo"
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
    "categoryLabel": "Rendimiento deportivo",
    "equipmentLabelDetail": "Barra, landmine",
    "schematicPattern": "overhead_press"
  },
  {
    "id": "lib-anti-rotacion-con-polea-pallof",
    "name": "Anti-rotación con polea (Pallof)",
    "muscleGroup": "Core",
    "secondaryMuscles": [],
    "disciplines": [
      "sports",
      "strength",
      "conditioning"
    ],
    "equipmentRequired": [
      "gym"
    ],
    "loadType": "external_load",
    "difficulty": "beginner",
    "jointStress": [],
    "movementPattern": "Rendimiento deportivo",
    "targetCapability": "Core",
    "movementIntent": "Resistir la rotación mientras extiendes los brazos.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Resistir la rotación mientras extiendes los brazos"
    ],
    "commonMistake": "El torso gira",
    "substituteFamily": "mobility",
    "sports": [
      "tenis",
      "padel",
      "voleibol",
      "golf",
      "beisbol_softbol",
      "boxeo",
      "judo"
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
    "categoryLabel": "Rendimiento deportivo",
    "equipmentLabelDetail": "Polea",
    "schematicPattern": "mobility"
  },
  {
    "id": "lib-elevacion-tibial-tibialis-raise",
    "name": "Elevación tibial (tibialis raise)",
    "muscleGroup": "Piernas",
    "secondaryMuscles": [],
    "disciplines": [
      "sports",
      "strength",
      "conditioning"
    ],
    "equipmentRequired": [
      "suelo",
      "bodyweight"
    ],
    "loadType": "bodyweight",
    "difficulty": "beginner",
    "jointStress": [],
    "movementPattern": "Rendimiento deportivo",
    "targetCapability": "Tibial anterior",
    "movementIntent": "Talones en el suelo, levantar la punta del pie hacia la espinilla.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Talones en el suelo",
      "Levantar la punta del pie hacia la espinilla"
    ],
    "commonMistake": "Doblar rodillas",
    "substituteFamily": "plank_core",
    "sports": [
      "maraton",
      "atletismo",
      "futbol",
      "voleibol",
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
    "categoryLabel": "Rendimiento deportivo",
    "equipmentLabelDetail": "Pared",
    "schematicPattern": "plank_core"
  },
  {
    "id": "lib-entrenamiento-de-agarre-colgado-pasivo",
    "name": "Entrenamiento de agarre: colgado pasivo",
    "muscleGroup": "Hombros",
    "secondaryMuscles": [],
    "disciplines": [
      "sports",
      "strength",
      "conditioning"
    ],
    "equipmentRequired": [
      "barra_fija",
      "gym"
    ],
    "loadType": "isometric",
    "difficulty": "beginner",
    "jointStress": [],
    "movementPattern": "Rendimiento deportivo",
    "targetCapability": "Agarre, hombros",
    "movementIntent": "Colgar con hombros activos hasta fatiga controlada.",
    "defaultReps": "25s",
    "defaultHoldSeconds": 25,
    "defaultRestSeconds": 75,
    "cues": [
      "Colgar con hombros activos hasta fatiga controlada"
    ],
    "commonMistake": "Soltar de golpe",
    "substituteFamily": "pullup_bar",
    "sports": [
      "boxeo",
      "judo",
      "lucha",
      "mma",
      "rugby",
      "escalada_deportiva"
    ],
    "qualities": [
      "agarre"
    ],
    "media": {
      "imageUrl": "",
      "videoUrl": "",
      "source": "",
      "license": ""
    },
    "categoryLabel": "Rendimiento deportivo",
    "equipmentLabelDetail": "Barra",
    "schematicPattern": "pullup_bar"
  },
  {
    "id": "lib-ytw-hombros",
    "name": "YTW (hombros)",
    "muscleGroup": "Hombros",
    "secondaryMuscles": [],
    "disciplines": [
      "sports",
      "mobility",
      "gymnastics"
    ],
    "equipmentRequired": [
      "gym",
      "home_dumbbells"
    ],
    "loadType": "external_load",
    "difficulty": "beginner",
    "jointStress": [],
    "movementPattern": "Rendimiento deportivo",
    "targetCapability": "Manguito, escápula",
    "movementIntent": "Boca abajo, formar Y, T y W con control escapular.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Boca abajo",
      "Formar Y",
      "T",
      "W con control escapular"
    ],
    "commonMistake": "Encoger hombros",
    "substituteFamily": "mobility",
    "sports": [
      "voleibol",
      "tenis",
      "badminton",
      "natacion",
      "beisbol_softbol",
      "balonmano"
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
    "categoryLabel": "Rendimiento deportivo",
    "equipmentLabelDetail": "Mancuernas ligeras",
    "schematicPattern": "mobility"
  },
  {
    "id": "lib-rotacion-externa-con-banda",
    "name": "Rotación externa con banda",
    "muscleGroup": "Hombros",
    "secondaryMuscles": [],
    "disciplines": [
      "sports",
      "mobility",
      "gymnastics"
    ],
    "equipmentRequired": [
      "bandas_elasticas",
      "bodyweight"
    ],
    "loadType": "external_load",
    "difficulty": "beginner",
    "jointStress": [],
    "movementPattern": "Rendimiento deportivo",
    "targetCapability": "Manguito rotador",
    "movementIntent": "Codo pegado, rotar el antebrazo hacia afuera.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Codo pegado",
      "Rotar el antebrazo hacia afuera"
    ],
    "commonMistake": "Separar el codo del cuerpo",
    "substituteFamily": "mobility",
    "sports": [
      "voleibol",
      "tenis",
      "badminton",
      "natacion",
      "beisbol_softbol",
      "balonmano"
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
    "categoryLabel": "Rendimiento deportivo",
    "equipmentLabelDetail": "Banda",
    "schematicPattern": "mobility"
  },
  {
    "id": "lib-hip-airplane",
    "name": "Hip airplane",
    "muscleGroup": "Piernas",
    "secondaryMuscles": [],
    "disciplines": [
      "sports",
      "strength",
      "conditioning"
    ],
    "equipmentRequired": [
      "suelo",
      "bodyweight"
    ],
    "loadType": "bodyweight",
    "difficulty": "intermediate",
    "jointStress": [],
    "movementPattern": "Rendimiento deportivo",
    "targetCapability": "Glúteo medio, equilibrio",
    "movementIntent": "Sobre una pierna, rotar la cadera abriendo y cerrando.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Sobre una pierna",
      "Rotar la cadera abriendo",
      "Cerrando"
    ],
    "commonMistake": "Perder el equilibrio y rotar la rodilla",
    "substituteFamily": "plank_core",
    "sports": [
      "futbol",
      "baloncesto",
      "voleibol",
      "tenis",
      "atletismo"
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
    "categoryLabel": "Rendimiento deportivo",
    "equipmentLabelDetail": "Ninguno",
    "schematicPattern": "plank_core"
  },
  {
    "id": "lib-movilidad-de-tobillo-en-pared",
    "name": "Movilidad de tobillo en pared",
    "muscleGroup": "Piernas",
    "secondaryMuscles": [],
    "disciplines": [
      "sports",
      "mobility",
      "gymnastics"
    ],
    "equipmentRequired": [
      "suelo",
      "bodyweight"
    ],
    "loadType": "bodyweight",
    "difficulty": "beginner",
    "jointStress": [],
    "movementPattern": "Rendimiento deportivo",
    "targetCapability": "Movilidad de tobillo",
    "movementIntent": "Rodilla hacia la pared sin despegar el talón.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Rodilla hacia la pared sin despegar el talón"
    ],
    "commonMistake": "Talón se despega",
    "substituteFamily": "mobility",
    "sports": [
      "maraton",
      "atletismo",
      "futbol",
      "voleibol",
      "baloncesto"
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
    "categoryLabel": "Rendimiento deportivo",
    "equipmentLabelDetail": "Pared",
    "schematicPattern": "mobility"
  },
  {
    "id": "lib-rotacion-toracica-en-cuadrupedia",
    "name": "Rotación torácica en cuadrupedia",
    "muscleGroup": "Core",
    "secondaryMuscles": [],
    "disciplines": [
      "sports",
      "mobility",
      "gymnastics"
    ],
    "equipmentRequired": [
      "suelo",
      "bodyweight"
    ],
    "loadType": "bodyweight",
    "difficulty": "beginner",
    "jointStress": [],
    "movementPattern": "Rendimiento deportivo",
    "targetCapability": "Movilidad torácica",
    "movementIntent": "Mano en la nuca, abrir el codo hacia el techo.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Mano en la nuca",
      "Abrir el codo hacia el techo"
    ],
    "commonMistake": "Mover la zona lumbar",
    "substituteFamily": "mobility",
    "sports": [
      "tenis",
      "padel",
      "voleibol",
      "golf",
      "beisbol_softbol",
      "boxeo",
      "judo"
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
    "categoryLabel": "Rendimiento deportivo",
    "equipmentLabelDetail": "Ninguno",
    "schematicPattern": "mobility"
  },
  {
    "id": "lib-postura-del-bebe-feliz-apertura-de-cadera",
    "name": "Postura del bebé feliz / apertura de cadera",
    "muscleGroup": "Piernas",
    "secondaryMuscles": [
      "Core"
    ],
    "disciplines": [
      "sports",
      "mobility",
      "gymnastics"
    ],
    "equipmentRequired": [
      "suelo",
      "bodyweight"
    ],
    "loadType": "isometric",
    "difficulty": "beginner",
    "jointStress": [],
    "movementPattern": "Rendimiento deportivo",
    "targetCapability": "Movilidad de cadera",
    "movementIntent": "Rodillas hacia las axilas, espalda baja apoyada.",
    "defaultReps": "25s",
    "defaultHoldSeconds": 25,
    "defaultRestSeconds": 75,
    "cues": [
      "Rodillas hacia las axilas",
      "Espalda baja apoyada"
    ],
    "commonMistake": "Forzar el rango",
    "substituteFamily": "mobility",
    "sports": [
      "futbol",
      "baloncesto",
      "voleibol",
      "tenis",
      "atletismo"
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
    "categoryLabel": "Rendimiento deportivo",
    "equipmentLabelDetail": "Ninguno",
    "schematicPattern": "mobility"
  },
  {
    "id": "lib-lanzamiento-de-peso-shot-put-tecnica-basica",
    "name": "Lanzamiento de peso (shot put) técnica básica",
    "muscleGroup": "Full Body",
    "secondaryMuscles": [
      "Piernas",
      "Core"
    ],
    "disciplines": [
      "sports",
      "strength",
      "conditioning"
    ],
    "equipmentRequired": [
      "gym"
    ],
    "loadType": "external_load",
    "difficulty": "intermediate",
    "jointStress": [],
    "movementPattern": "Rendimiento deportivo",
    "targetCapability": "Potencia total",
    "movementIntent": "Empuje de cadera y brazo desde el hombro, pie delantero estable.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Empuje de cadera",
      "Brazo desde el hombro",
      "Pie delantero estable"
    ],
    "commonMistake": "Lanzar con el brazo sin cadera",
    "substituteFamily": "plank_core",
    "sports": [
      "futbol",
      "baloncesto",
      "voleibol",
      "tenis",
      "atletismo"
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
    "categoryLabel": "Rendimiento deportivo",
    "equipmentLabelDetail": "Bola de peso",
    "schematicPattern": "plank_core"
  },
  {
    "id": "lib-entrenamiento-de-cuello-arnes-o-bandas",
    "name": "Entrenamiento de cuello (arnés o bandas)",
    "muscleGroup": "Hombros",
    "secondaryMuscles": [],
    "disciplines": [
      "sports",
      "strength",
      "conditioning"
    ],
    "equipmentRequired": [
      "bandas_elasticas",
      "bodyweight"
    ],
    "loadType": "external_load",
    "difficulty": "intermediate",
    "jointStress": [],
    "movementPattern": "Rendimiento deportivo",
    "targetCapability": "Cuello",
    "movementIntent": "Rango corto, controlado, aumentar carga gradualmente.",
    "defaultReps": "8-12",
    "defaultRestSeconds": 90,
    "cues": [
      "Rango corto",
      "Controlado",
      "Aumentar carga gradualmente"
    ],
    "commonMistake": "Cargas altas sin progresión",
    "substituteFamily": "plank_core",
    "sports": [
      "boxeo",
      "judo",
      "lucha",
      "mma",
      "rugby",
      "escalada_deportiva"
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
    "categoryLabel": "Rendimiento deportivo",
    "equipmentLabelDetail": "Banda o arnés",
    "schematicPattern": "plank_core"
  }
];
