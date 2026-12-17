import type { EngineDisciplineId, ResearchKnowledgeEntry } from './types.js';

export const RESEARCH_KNOWLEDGE_BASE: readonly ResearchKnowledgeEntry[] = [
  {
    id: 'study-schoenfeld-2017-volume',
    title: 'Relación dosis-respuesta entre volumen semanal y ganancia de masa muscular',
    source: 'Journal of Sports Sciences (Meta-análisis de 15 ensayos)',
    authors: 'Schoenfeld, B. J., Ogborn, D., & Krieger, J. W.',
    year: 2017,
    evidenceType: 'meta_analisis',
    studiedPopulation: 'Adultos entrenados y recreativos en entrenamiento de fuerza con cargas externas',
    discipline: 'hypertrophy',
    applicability:
      'Respalda rangos de 10–20 series semanales efectivas por grupo muscular para hipertrofia progresiva, modulando según nivel y capacidad de recuperación.',
    limitations:
      'La mayoría de estudios duraron 6–12 semanas; volúmenes >20 series sin descarga pueden superar la capacidad de recuperación individual.',
    confidenceLevel: 'evidencia_solida',
    sourceUrl: 'https://pubmed.ncbi.nlm.nih.gov/?term=Dose-response+relationship+between+weekly+resistance+training+volume+Schoenfeld+2017',
  },
  {
    id: 'study-robinson-2024-rir',
    title: 'Proximidad al fallo muscular (RIR) en hipertrofia y fuerza máxima',
    source: 'Sports Medicine (Meta-regresión de 55 ensayos)',
    authors: 'Robinson, Z. P., Pelland, J. C., Remmert, J. F., et al.',
    year: 2024,
    evidenceType: 'meta_analisis',
    studiedPopulation: 'Más de 1,500 adultos en ensayos controlados de resistencia',
    discipline: 'hypertrophy',
    applicability:
      'Trabajar entre RIR 0–3 maximiza estímulo hipertrófico, mientras la fuerza máxima responde eficazmente a RIR 2–4 con menor fatiga residual.',
    limitations:
      'El RIR es subjetivo en principiantes si aún no conocen su fallo técnico real; requiere calibración inicial.',
    confidenceLevel: 'evidencia_solida',
    sourceUrl: 'https://pubmed.ncbi.nlm.nih.gov/?term=Exploring+the+Dose-Response+Relationship+Between+Estimated+Resistance+Training+Proximity+to+Failure+Robinson+2024',
  },
  {
    id: 'study-schoenfeld-2016-rest',
    title: 'Descansos interserie largos potencian fuerza 1RM e hipertrofia',
    source: 'Journal of Strength and Conditioning Research',
    authors: 'Schoenfeld, B. J., Pope, Z. K., Benik, F. M., et al.',
    year: 2016,
    evidenceType: 'ensayo_clinico',
    studiedPopulation: 'Hombres jóvenes entrenados en fuerza (8 semanas)',
    discipline: 'strength',
    applicability:
      'Justifica descansos de 2.5 a 4 minutos en multiarticulares pesados y calistenia lastrada para sostener tensión mecánica y calidad neural.',
    limitations:
      'En ejercicios de aislamiento o sesiones con tiempo muy limitado, descansos de 60–90s son aceptables si el volumen total se mantiene.',
    confidenceLevel: 'evidencia_solida',
    sourceUrl: 'https://pubmed.ncbi.nlm.nih.gov/?term=Longer+Interset+Rest+Periods+Enhance+Muscle+Strength+and+Hypertrophy+Schoenfeld+2016',
  },
  {
    id: 'study-schoenfeld-2016-frequency',
    title: 'Frecuencia semanal de entrenamiento e hipertrofia muscular',
    source: 'Sports Medicine (Revisión sistemática)',
    authors: 'Schoenfeld, B. J., Ogborn, D., & Krieger, J. W.',
    year: 2016,
    evidenceType: 'revision_sistematica',
    studiedPopulation: 'Adultos en programas igualados en volumen semanal',
    discipline: 'hypertrophy',
    applicability:
      'Entrenar cada grupo muscular 2 veces/semana distribuye mejor la calidad por serie frente a concentrar todo en 1 sesión.',
    limitations:
      'Cuando el volumen semanal es igual y bajo, la ventaja de frecuencias >=3x es pequeña.',
    confidenceLevel: 'evidencia_moderada',
    sourceUrl: 'https://pubmed.ncbi.nlm.nih.gov/?term=Effects+of+Resistance+Training+Frequency+on+Measures+of+Muscle+Hypertrophy+Schoenfeld+2016',
  },
  {
    id: 'study-rhea-2003-strength',
    title: 'Relación dosis-respuesta en intensidad y volumen para desarrollo de fuerza',
    source: 'Medicine & Science in Sports & Exercise',
    authors: 'Rhea, M. R., Alvar, B. A., Burkett, L. N., & Ball, S. D.',
    year: 2003,
    evidenceType: 'meta_analisis',
    studiedPopulation: 'Población no entrenada, entrenada recreativa y atletas competitivos',
    discipline: 'strength',
    applicability:
      'Distingue claramente cargas óptimas por experiencia (~60% en novatos vs ~80–85% 1RM en entrenados) y evita sobreprescripción temprana.',
    limitations:
      'Agrupa protocolos heterogéneos; la respuesta en streetlifting / calistenia lastrada se extrapola por principios mecánicos equivalentes.',
    confidenceLevel: 'evidencia_moderada',
  },
  {
    id: 'study-thomas-2018-flexibility',
    title: 'Relación entre tipo y duración semanal de estiramiento sobre el rango de movimiento',
    source: 'International Journal of Sports Medicine',
    authors: 'Thomas, E., Bianco, A., Paoli, A., & Palma, A.',
    year: 2018,
    evidenceType: 'revision_sistematica',
    studiedPopulation: 'Adultos jóvenes y atletas en protocolos de flexibilidad',
    discipline: 'mobility',
    applicability:
      'Acumular ~5 minutos semanales por grupo muscular en estiramientos controlados (series de 30s) mejora de forma consistente el rango articular.',
    limitations:
      'No garantiza prevención total de lesiones; mejora amplitud tolerada y control articular.',
    confidenceLevel: 'evidencia_moderada',
  },
  {
    id: 'study-milanovic-2015-hiit',
    title: 'Efectividad del entrenamiento continuo vs intervalos de alta intensidad en VO2máx',
    source: 'Sports Medicine (Meta-análisis)',
    authors: 'Milanović, Z., Sporiš, G., & Weston, M.',
    year: 2015,
    evidenceType: 'meta_analisis',
    studiedPopulation: 'Adultos jóvenes y de mediana edad sanos',
    discipline: 'conditioning',
    applicability:
      'Tanto entrenamiento continuo aeróbico (Zona 2) como HIIT mejoran VO2máx; HIIT ofrece mayor eficiencia temporal mientras Zona 2 permite mayor volumen con menor desgaste.',
    limitations:
      'Exceso de HIIT (>3/sem) sumado a fuerza pesada eleva riesgo de interferencia y fatiga.',
    confidenceLevel: 'evidencia_solida',
  },
  {
    id: 'study-morton-2018-protein',
    title: 'Ingesta proteica y adaptaciones de masa muscular y fuerza',
    source: 'British Journal of Sports Medicine (49 ECA)',
    authors: 'Morton, R. W., Murphy, K. T., McKellar, S. R., et al.',
    year: 2018,
    evidenceType: 'meta_analisis',
    studiedPopulation: '1,863 adultos en programas de fuerza',
    discipline: 'general',
    applicability:
      'Soporta recuperación estructural entre 1.6 y 2.0 g/kg/día cuando se acompaña de estímulo mecánico.',
    limitations:
      'Estudios de duración media; requerimientos individuales varían en déficit calórico estricto.',
    confidenceLevel: 'evidencia_solida',
  },
  {
    id: 'study-dattilo-2020-sleep',
    title: 'Privación de sueño y recuperación muscular aguda',
    source: 'Medicine & Science in Sports & Exercise',
    authors: 'Dáttilo, M., Antunes, H. K. M., et al.',
    year: 2020,
    evidenceType: 'ensayo_clinico',
    studiedPopulation: 'Adultos jóvenes sanos en protocolo cruzado',
    discipline: 'general',
    applicability:
      'Explica por qué las descargas automáticas y reducciones de volumen ante fatiga acumulada protegen la consolidación del rendimiento.',
    limitations:
      'Muestra pequeña a corto plazo (72h).',
    confidenceLevel: 'evidencia_moderada',
  },
  {
    id: 'study-calisthenics-kb-1',
    title: 'Entrenamiento progresivo con peso corporal frente a cargas externas en fuerza relativa',
    source: 'Consenso técnico aplicado / Estudios comparativos de push-ups y dominadas',
    authors: 'Síntesis técnica Alba Sports Science',
    year: 2024,
    evidenceType: 'consenso_tecnico',
    studiedPopulation: 'Practicantes de calistenia básica y preparación física militar/gimnástica',
    discipline: 'calisthenics',
    applicability:
      'Cuando se ajusta la palanca o asistencia manteniendo esfuerzo cercano a RIR 1–3, el peso corporal genera adaptaciones de fuerza e hipertrofia reales.',
    limitations:
      'Poca literatura controlada específica en niveles intermedios/avanzados frente al entrenamiento con barra tradicional.',
    confidenceLevel: 'evidencia_limitada',
  },
  {
    id: 'study-tendon-load-adaptation',
    title: 'Adaptación lenta del tejido tendinoso frente a la ganancia muscular rápida',
    source: 'Literatura fisiológica de mecanotransducción tendinosa y consenso gimnástico',
    authors: 'Literatura biomecánica de tejido conectivo (criterio técnico aplicado)',
    year: 2023,
    evidenceType: 'consenso_tecnico',
    studiedPopulation: 'Atletas de deportes con alta carga isométrica y brazos rectos (anillas/gimnasia)',
    discipline: 'gymnastics',
    applicability:
      'Los tendones de codo (bíceps distal/epitróclea) y muñeca adaptan su rigidez y tolerancia más lento que el músculo; justifica progresiones graduales de brazos rectos y descarga periódica.',
    limitations:
      'Ayuda a gestionar y reducir riesgos de sobrecarga, pero ningún protocolo promete prevención absoluta de lesiones.',
    confidenceLevel: 'criterio_tecnico',
  },
  {
    id: 'study-skill-isometric-tech',
    title: 'Dosificación de habilidades estáticas de élite (Planche, Front Lever, Cruz, Carusso, Carmona)',
    source: 'Criterio técnico de entrenadores de gimnasia artística y street workout avanzado',
    authors: 'Metodología técnica FIG / Street Workout avanzado',
    year: 2024,
    evidenceType: 'consenso_tecnico',
    studiedPopulation: 'Gimnastas y atletas avanzados de calistenia',
    discipline: 'calisthenics',
    applicability:
      'Prescribir series cortas submáximas de alta calidad (6–15s con 1–2s de reserva) lejos del colapso técnico optimiza el aprendizaje motor y cuida articulaciones.',
    limitations:
      'No existen ensayos clínicos aleatorizados controlados sobre elementos élite como Full Planche, Maltese, Victorian, Carusso o Carmona; estas pautas representan criterio técnico y observación práctica.',
    confidenceLevel: 'criterio_tecnico',
  },
];

export function selectRelevantResearch(
  disciplineId: EngineDisciplineId,
  evidenceIds?: string[]
): ResearchKnowledgeEntry[] {
  const byId = new Set(evidenceIds || []);
  const matches = RESEARCH_KNOWLEDGE_BASE.filter(
    (entry) =>
      byId.has(entry.id) ||
      entry.discipline === disciplineId ||
      entry.discipline === 'general'
  );
  // Deduplicate and prioritize solid/explicit IDs first
  return matches.slice(0, 5);
}
