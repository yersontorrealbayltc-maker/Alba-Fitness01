import type { VerifiedRuleCitation } from './types.js';

/**
 * Verified rule-by-rule evidence registry for the unified engine.
 * Every scientific citation was verified against its original publication;
 * any operational threshold or percentage not directly established by a study
 * is explicitly classified as `regla_prudencial`.
 */
export const UNIFIED_ENGINE_EVIDENCE_RULES: readonly VerifiedRuleCitation[] = [
  {
    id: 'rule-hypertrophy-volume',
    ruleName: 'Volumen semanal de hipertrofia (dosis-respuesta)',
    classification: 'evidencia_solida',
    verifiedAgainstOriginal: true,
    citation: {
      authors: 'Schoenfeld BJ, Ogborn D, Krieger JW',
      year: 2017,
      title: 'Dose-response relationship between weekly resistance training volume and increases in muscle mass: A systematic review and meta-analysis',
      journal: 'Journal of Sports Sciences',
      identifier: 'PMID: 27433992',
      studiedPopulation: 'Adultos en ensayos controlados de entrenamiento de fuerza (15 estudios)',
      whatOriginalFound:
        'Relación dosis-respuesta graduada: >=10 series semanales por grupo muscular produjeron mayor hipertrofia que <5 series.',
    },
    prudentialNote:
      'El techo exacto de 20 series/semana es referencia práctica, no un límite fijo probado para todos los individuos.',
  },
  {
    id: 'rule-rir-proximity',
    ruleName: 'Proximidad al fallo (RIR) para hipertrofia vs fuerza',
    classification: 'evidencia_solida',
    verifiedAgainstOriginal: true,
    citation: {
      authors: 'Robinson ZP, Pelland JC, Remmert JF, et al.',
      year: 2024,
      title: 'Exploring the Dose-Response Relationship Between Estimated Resistance Training Proximity to Failure, Strength Gain, and Muscle Hypertrophy: A Series of Meta-Regressions',
      journal: 'Sports Medicine',
      identifier: 'PMID: 38970765',
      studiedPopulation: '55 ensayos controlados en adultos',
      whatOriginalFound:
        'La hipertrofia aumentó al acercarse más al fallo; la ganancia de fuerza mostró relación prácticamente plana respecto a entrenar hasta el fallo.',
    },
  },
  {
    id: 'rule-maintenance-dose',
    ruleName: 'Dosis mínima de mantenimiento por bloque',
    classification: 'evidencia_moderada',
    verifiedAgainstOriginal: true,
    citation: {
      authors: 'Spiering BA, Mujika I, Sharp MA, Foulis SA',
      year: 2021,
      title: 'Maintaining Physical Performance: The Minimal Dose of Exercise Needed to Preserve Endurance and Strength Over Time',
      journal: 'Journal of Strength and Conditioning Research, 35(5):1449–1458',
      identifier: 'PMID: 33629972',
      studiedPopulation: 'Revisión narrativa en adultos jóvenes y mayores',
      whatOriginalFound:
        'En adultos jóvenes, 1 sesión/semana y 1 serie/ejercicio mantuvo fuerza e hipertrofia hasta 32 semanas si se sostuvo la intensidad relativa; en adultos mayores se requirieron al menos 2 sesiones/semana y 2–3 series/ejercicio.',
    },
  },
  {
    id: 'rule-concurrent-interference',
    ruleName: 'Interferencia concurrente (aeróbico + fuerza/potencia)',
    classification: 'evidencia_moderada',
    verifiedAgainstOriginal: true,
    citation: {
      authors: 'Schumann M, Feuerbacher JF, Sünkeler M, et al.',
      year: 2022,
      title: 'Compatibility of Concurrent Aerobic and Strength Training for Skeletal Muscle Size and Function: An Updated Systematic Review and Meta-Analysis',
      journal: 'Sports Medicine, 52(3):601–612',
      identifier: 'PMID: 34757594',
      studiedPopulation: '43 estudios en adultos entrenados y no entrenados',
      whatOriginalFound:
        'El entrenamiento concurrente NO perjudicó la hipertrofia ni la fuerza máxima, pero sí atenuó las ganancias de fuerza explosiva/potencia, especialmente cuando aeróbico y fuerza se hicieron en la misma sesión.',
    },
    prudentialNote:
      'Separar sesiones de fuerza explosiva y resistencia en distintos bloques/días está respaldado; separar hipertrofia de carrera en 24 h es regla prudencial de manejo de fatiga.',
  },
  {
    id: 'rule-taper-volume',
    ruleName: 'Descarga pre-competición (Taper)',
    classification: 'evidencia_solida',
    verifiedAgainstOriginal: true,
    citation: {
      authors: 'Bosquet L, Montpetit J, Arvisais D, Mujika I',
      year: 2007,
      title: 'Effects of tapering on performance: a meta-analysis',
      journal: 'Medicine & Science in Sports & Exercise, 39(8):1358–1365',
      identifier: 'PMID: 17762369',
      studiedPopulation: '27 estudios en atletas entrenados (resistencia y potencia)',
      whatOriginalFound:
        'La mejora óptima de rendimiento se observó con un taper de ~2 semanas reduciendo el volumen entre 41% y 60% sin reducir intensidad ni frecuencia.',
    },
  },
  {
    id: 'rule-sleep-adolescent-injury',
    ruleName: 'Sueño crónico insuficiente en atletas adolescentes (<18 años)',
    classification: 'evidencia_moderada',
    verifiedAgainstOriginal: true,
    citation: {
      authors: 'Milewski MD, Skaggs DL, Bishop GA, et al.',
      year: 2014,
      title: 'Chronic lack of sleep is associated with increased sports injuries in adolescent athletes',
      journal: 'Journal of Pediatric Orthopaedics, 34(2):129–133',
      identifier: 'DOI: 10.1097/BPO.0000000000000151 / PMID: 25028798',
      studiedPopulation: 'Atletas adolescentes escolares (grados 7–12)',
      whatOriginalFound:
        'Los adolescentes que dormían crónicamente <8 horas por noche tuvieron 1,7 veces mayor riesgo de lesión musculoesquelética.',
    },
    prudentialNote:
      'No demostró un umbral de <6 h en adultos ni un recorte fijo de -20% de volumen; ese recorte operativo se documenta por separado como regla prudencial.',
  },
  {
    id: 'rule-sleep-adult-prudential-cut',
    ruleName: 'Recorte operativo de volumen por falta de sueño en adultos',
    classification: 'regla_prudencial',
    verifiedAgainstOriginal: true,
    citation: {
      authors: 'Fullagar HHK, Skorski S, Duffield R, Hammes D, Coutts AJ, Meyer T',
      year: 2015,
      title: 'Sleep and athletic performance: the effects of sleep loss on exercise performance, and physiological and cognitive responses to exercise',
      journal: 'Sports Medicine, 45(2):161–186',
      identifier: 'PMID: 25315456',
      studiedPopulation: 'Revisión sobre privación/restricción de sueño en deportistas adultos',
      whatOriginalFound:
        'La pérdida de sueño deteriora funciones cognitivas, percepción de esfuerzo y rendimiento sostenido, con efectos variables en fuerza máxima aislada.',
    },
    prudentialNote:
      'Regla prudencial: bajar volumen ~20% con <6 h de sueño en adultos es un ajuste conservador configurable en loadConfig.ts, no un porcentaje derivado de un ensayo clínico.',
  },
  {
    id: 'rule-straight-arm-48h',
    ruleName: 'Separación mínima de 48 h entre sesiones pesadas de brazo recto',
    classification: 'regla_prudencial',
    verifiedAgainstOriginal: false,
    prudentialNote:
      'Regla prudencial / consenso técnico: no existe un ECA que fije exactamente 48 h para Planche, Front Lever o Iron Cross; se aplica para reducir sobrecarga acumulada del tendón distal del bíceps, epitróclea y muñeca.',
  },
  {
    id: 'rule-pre-event-lower-24h',
    ruleName: 'Evitar piernas pesadas o saltos fuertes el día previo a partido o tirada larga',
    classification: 'regla_prudencial',
    verifiedAgainstOriginal: false,
    prudentialNote:
      'Regla prudencial / consenso técnico: evita fatiga neuromuscular y daño muscular (DOMS) en las 24 h previas a un partido o tirada larga clave.',
  },
  {
    id: 'rule-zone-load-budgets',
    ruleName: 'Presupuestos numéricos de carga por zona articular y recortes por dolor',
    classification: 'regla_prudencial',
    verifiedAgainstOriginal: false,
    prudentialNote:
      'Regla prudencial: las unidades locales de carga (UCL) y porcentajes de recorte por dolor (0–10) son parámetros configurables de ingeniería de carga; no existe una fórmula clínica universal.',
  },
];

export function getUnifiedRuleCitationById(id: string): VerifiedRuleCitation | undefined {
  return UNIFIED_ENGINE_EVIDENCE_RULES.find((r) => r.id === id);
}
