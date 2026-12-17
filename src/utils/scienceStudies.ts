import { CommunityStudy } from '../types';

export const CURATED_SCIENCE_STUDIES: CommunityStudy[] = [
  {
    id: 'study-schoenfeld-2017-volume',
    title:
      'Relación dosis-respuesta entre el volumen semanal de entrenamiento y el aumento de masa muscular',
    authors: 'Schoenfeld, B. J., Ogborn, D. & Krieger, J. W.',
    journal: 'Journal of Sports Sciences',
    year: 2017,
    topic: 'hipertrofia',
    evidenceLevel: 'meta_analisis',
    audience: 'pro_elite',
    summary:
      'Meta-análisis de 15 estudios (34 grupos) que encontró una relación positiva gradual entre el número de series semanales por grupo muscular y el crecimiento muscular (p = 0.002), con un +0.37% adicional por serie semanal y un +3.9% promedio a favor de volúmenes mayores.',
    practicalTakeaway:
      'Apunta a 10–16 series efectivas por grupo muscular a la semana, distribuidas sin acumular fatiga innecesaria si te recuperas adecuadamente.',
    sourceUrl:
      'https://pubmed.ncbi.nlm.nih.gov/?term=Dose-response+relationship+between+weekly+resistance+training+volume+Schoenfeld+2017',
    isCuratedBase: true,
  },
  {
    id: 'study-robinson-2024-rir',
    title:
      'Proximidad al fallo muscular (RIR), ganancia de fuerza e hipertrofia: serie de meta-regresiones',
    authors: 'Robinson, Z. P., Pelland, J. C., Remmert, J. F., et al.',
    journal: 'Sports Medicine',
    year: 2024,
    topic: 'tecnica',
    evidenceLevel: 'meta_analisis',
    audience: 'pro_elite',
    summary:
      'Evaluó 55 ensayos controlados (>1,500 participantes) midiendo repeticiones en recámara (RIR). Demostró que acercarse más al fallo aumenta de forma significativa la hipertrofia, mientras que las ganancias de fuerza máxima fueron similares en un rango más amplio de RIR.',
    practicalTakeaway:
      'Para hipertrofia trabaja la mayoría de tus series entre 0 y 3 repeticiones en recámara (RIR 0–3). Para fuerza, detente a RIR 2–4 para gestionar mejor la fatiga.',
    sourceUrl:
      'https://pubmed.ncbi.nlm.nih.gov/?term=Exploring+the+Dose-Response+Relationship+Between+Estimated+Resistance+Training+Proximity+to+Failure+Robinson+2024',
    isCuratedBase: true,
  },
  {
    id: 'study-schoenfeld-2016-rest',
    title:
      'Periodos de descanso más largos entre series potencian la fuerza y la hipertrofia en hombres entrenados',
    authors: 'Schoenfeld, B. J., Pope, Z. K., Benik, F. M., et al.',
    journal: 'Journal of Strength and Conditioning Research',
    year: 2016,
    topic: 'fuerza',
    evidenceLevel: 'ensayo_clinico',
    audience: 'pro_elite',
    summary:
      'Durante 8 semanas con atletas entrenados realizando rutinas idénticas (8–12 RM), el grupo que descansó 3 minutos entre series obtuvo mejoras significativamente mayores en fuerza 1RM (sentadilla y press banca) y grosor muscular en cuádriceps frente al grupo de 1 minuto.',
    practicalTakeaway:
      'En ejercicios multiarticulares pesados descansa 2.5 a 3 minutos entre series para sostener la carga mecánica y no sacrificar repeticiones efectivas.',
    sourceUrl:
      'https://pubmed.ncbi.nlm.nih.gov/?term=Longer+Interset+Rest+Periods+Enhance+Muscle+Strength+and+Hypertrophy+Schoenfeld+2016',
    isCuratedBase: true,
  },
  {
    id: 'study-schoenfeld-2016-frequency',
    title:
      'Efectos de la frecuencia semanal de entrenamiento sobre la hipertrofia muscular',
    authors: 'Schoenfeld, B. J., Ogborn, D. & Krieger, J. W.',
    journal: 'Sports Medicine',
    year: 2016,
    topic: 'hipertrofia',
    evidenceLevel: 'revision_sistematica',
    audience: 'pro_elite',
    summary:
      'Revisión sistemática que comparó entrenar cada músculo 1 vez vs 2–3 veces por semana. Al igualar el volumen total semanal, las diferencias se redujeron, pero frecuencias de 2+ días facilitaron ejecutar más volumen de alta calidad por sesión.',
    practicalTakeaway:
      'Divide tu volumen semanal entrenando cada grupo muscular 2 veces por semana en lugar de concentrar 16 series en un solo día.',
    sourceUrl:
      'https://pubmed.ncbi.nlm.nih.gov/?term=Effects+of+Resistance+Training+Frequency+on+Measures+of+Muscle+Hypertrophy+Schoenfeld+2016',
    isCuratedBase: true,
  },
  {
    id: 'study-morton-2018-protein',
    title:
      'Suplementación proteica y ganancias de masa muscular y fuerza inducidas por el entrenamiento de fuerza',
    authors: 'Morton, R. W., Murphy, K. T., McKellar, S. R., et al.',
    journal: 'British Journal of Sports Medicine',
    year: 2018,
    topic: 'nutricion',
    evidenceLevel: 'meta_analisis',
    audience: 'pro_elite',
    summary:
      'Meta-análisis de 49 ensayos aleatorizados (1,863 adultos): la ingesta adecuada de proteína amplificó las ganancias de masa libre de grasa y 1RM, alcanzando su meseta estadística promedio alrededor de 1.6 g/kg de peso corporal al día.',
    practicalTakeaway:
      'Prioriza cubrir entre 1.6 y 2.0 g de proteína por kg de peso corporal al día repartidos en 3–4 comidas antes de preocuparte por suplementos secundarios.',
    sourceUrl:
      'https://pubmed.ncbi.nlm.nih.gov/?term=effect+of+protein+supplementation+on+resistance+training-induced+gains+Morton+2018',
    isCuratedBase: true,
  },
  {
    id: 'study-dattilo-2020-sleep',
    title:
      'Efectos de la privación de sueño en la recuperación aguda del músculo esquelético tras el ejercicio',
    authors: 'Dáttilo, M., Antunes, H. K. M., Galbes, N. M. N., et al.',
    journal: 'Medicine & Science in Sports & Exercise',
    year: 2020,
    topic: 'recuperacion',
    evidenceLevel: 'ensayo_clinico',
    audience: 'pro_elite',
    summary:
      'Estudio cruzado aleatorizado que evaluó marcadores de daño muscular, fuerza isométrica, citocinas inflamatorias (IL-6, TNF-α) y perfil hormonal (testosterona, cortisol, IGF-1) tras privación de sueño frente a noches de descanso completo.',
    practicalTakeaway:
      'El músculo no crece durante la serie, sino al recuperarse: proteger 7–9 horas de sueño nocturno es determinante para consolidar tus adaptaciones.',
    sourceUrl:
      'https://pubmed.ncbi.nlm.nih.gov/?term=Effects+of+Sleep+Deprivation+on+Acute+Skeletal+Muscle+Recovery+after+Exercise+Dattilo+2020',
    isCuratedBase: true,
  },
];
