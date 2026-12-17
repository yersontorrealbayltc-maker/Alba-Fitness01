import type { AlbaTopicId, EvidenceTier, ExternalSourceCitation, TopicRiskLevel } from '../types.js';

export interface AuthoritativeOrganizationRef {
  id: string;
  name: string;
  scope: string;
  portalUrl: string;
}

export const AUTHORITATIVE_SOURCE_ORGANIZATIONS: readonly AuthoritativeOrganizationRef[] = [
  {
    id: 'org-pubmed',
    name: 'PubMed / NCBI (NIH)',
    scope: 'Literatura biomédica revisada por pares, revisiones sistemáticas y meta-análisis',
    portalUrl: 'https://pubmed.ncbi.nlm.nih.gov/',
  },
  {
    id: 'org-cochrane',
    name: 'Cochrane Library',
    scope: 'Revisiones sistemáticas y síntesis de ensayos clínicos controlados en salud',
    portalUrl: 'https://www.cochranelibrary.com/',
  },
  {
    id: 'org-who',
    name: 'OMS / WHO (Organización Mundial de la Salud)',
    scope: 'Guías globales de actividad física, salud sexual, embarazo, enfermedades e infecciones',
    portalUrl: 'https://www.who.int/',
  },
  {
    id: 'org-cdc',
    name: 'CDC (Centers for Disease Control and Prevention)',
    scope: 'Prevención de infecciones, actividad física, hidratación, sueño y seguridad clínica',
    portalUrl: 'https://www.cdc.gov/',
  },
  {
    id: 'org-acsm',
    name: 'ACSM (American College of Sports Medicine)',
    scope: 'Consensos de prescripción de ejercicio, termorregulación, embarazo y retorno seguro',
    portalUrl: 'https://www.acsm.org/',
  },
  {
    id: 'org-issn',
    name: 'ISSN (International Society of Sports Nutrition)',
    scope: 'Posturas científicas sobre proteína, creatina, cafeína y nutrición deportiva',
    portalUrl: 'https://www.sportsnutritionsociety.org/',
  },
  {
    id: 'org-endocrine',
    name: 'Endocrine Society',
    scope: 'Fisiología hormonal, testosterona, eje hipotálamo-hipófisis y salud endocrina',
    portalUrl: 'https://www.endocrine.org/',
  },
  {
    id: 'org-acog',
    name: 'ACOG (American College of Obstetricians and Gynecologists)',
    scope: 'Guías clínicas sobre ejercicio durante el embarazo, posparto y ciclo menstrual',
    portalUrl: 'https://www.acog.org/',
  },
  {
    id: 'org-medline',
    name: 'MedlinePlus / NHS Health A-Z',
    scope: 'Información médica divulgativa validada para pacientes sobre síntomas y medicamentos',
    portalUrl: 'https://medlineplus.gov/',
  },
  {
    id: 'org-wada',
    name: 'WADA / AMA (Agencia Mundial Antidopaje)',
    scope: 'Sustancias prohibidas, riesgos del dopaje y educación antidopaje en el deporte',
    portalUrl: 'https://www.wada-ama.org/',
  },
];

export interface MythEvaluationEntry {
  id: string;
  patterns: RegExp[];
  title: string;
  verdict: 'falso' | 'verdadero' | 'matizado';
  evidenceTier: EvidenceTier;
  explanation: string;
  practicalTakeaway: string;
}

export const MYTHS_AND_CONTROVERSIES: readonly MythEvaluationEntry[] = [
  {
    id: 'myth-fat-into-muscle',
    patterns: [/grasa.*convierte.*musculo|musculo.*convierte.*grasa|transformar grasa en musculo/i],
    title: '¿La grasa se convierte en músculo (o viceversa)?',
    verdict: 'falso',
    evidenceTier: 'evidencia_solida',
    explanation:
      'El tejido adiposo (adipocitos que almacenan triglicéridos) y el tejido muscular esquelético (fibras contráctiles) son células y tejidos completamente distintos; uno no se transmuta bioquímicamente en el otro.',
    practicalTakeaway:
      'Lo que sí ocurre al entrenar fuerza y ajustar calorías/proteína es oxidar grasa corporal mientras sintetizas tejido muscular nuevo en paralelo.',
  },
  {
    id: 'myth-spot-reduction',
    patterns: [/perder grasa localizada|bajar panza con abdominales|quemar grasa.*abdomen|abdominales.*queman grasa|reducir.*localizada/i],
    title: '¿Se puede quemar grasa localizada haciendo abdominales?',
    verdict: 'falso',
    evidenceTier: 'evidencia_solida',
    explanation:
      'La lipólisis y oxidación de grasa dependen del balance energético sistémico y factores hormonales/genéticos globales; ejercitar una zona fortalece el músculo subyacente pero no elimina selectivamente la grasa que lo cubre.',
    practicalTakeaway:
      'Trabaja el core por fuerza y estabilidad, y combina entrenamiento global con déficit calórico moderado para reducir grasa corporal total.',
  },
  {
    id: 'myth-sweat-fat-loss',
    patterns: [/sudar.*adelgaza|sudar.*quema.*grasa|fajas.*quemar|trajes termicos|sauna.*perder grasa|transpirar.*bajar/i],
    title: '¿Sudar más significa quemar más grasa? (incluyendo fajas o trajes térmicos)',
    verdict: 'falso',
    evidenceTier: 'evidencia_solida',
    explanation:
      'El sudor es un mecanismo termorregulador compuesto sobre todo por agua y electrolitos. Bajar en la báscula tras sudar mucho refleja deshidratación temporal, que se recupera al rehidratarse, no pérdida real de grasa; además, fajas o trajes térmicos elevan el riesgo de golpe de calor.',
    practicalTakeaway:
      'Entrena con ropa transpirable, hidrátate bien y mide progreso por semanas reales, no por kilos de agua perdidos en una sesión.',
  },
  {
    id: 'myth-train-every-day',
    patterns: [/entrenar todos los dias|todos los dias.*mejor|descansar.*malo|sin dias de descanso/i],
    title: '¿Entrenar todos los días sin descanso siempre es mejor?',
    verdict: 'falso',
    evidenceTier: 'evidencia_solida',
    explanation:
      'Las adaptaciones estructurales y neurales ocurren cuando el estímulo se combina con recuperación suficiente. Entrenar a alta intensidad todos los días sin gestionar volumen ni descanso dispara fatiga acumulada, estancamiento y riesgo de sobrecarga.',
    practicalTakeaway:
      'La mayoría progresa mejor con 3–5 sesiones exigentes semanales o alternando grupos/intensidades con días de recuperación real.',
  },
  {
    id: 'myth-always-failure',
    patterns: [/^(?!.*\brir\b).*(?:lleg[ao]r? al fallo|fallo muscular.*siempre|fallo muscular.*crecimiento|sin fallo no creces|no pain no gain)/i],
    title: '¿Hay que entrenar siempre al fallo muscular?',
    verdict: 'falso',
    evidenceTier: 'evidencia_solida',
    explanation:
      'Meta-regresiones recientes muestran que trabajar a 1–3 repeticiones en reserva (RIR 1–3) produce hipertrofia comparable al fallo absoluto con mucha menor fatiga central y daño articular, especialmente en multiarticulares.',
    practicalTakeaway:
      'Reserva el fallo puntual para series finales de ejercicios de aislamiento estables y mantén RIR 1–3 en básicos pesados.',
  },
  {
    id: 'myth-doms-required',
    patterns: [/agujetas.*entrenamiento.*efectivo|si no tengo agujetas|dolor muscular.*crecer|doms.*crecimiento/i],
    title: '¿Si no hay agujetas (DOMS) no fue un buen entrenamiento?',
    verdict: 'falso',
    evidenceTier: 'evidencia_solida',
    explanation:
      'Las agujetas (DOMS) reflejan sobre todo novedad del estímulo, componente excéntrico o microdaño mecánico transitorio, no necesariamente mayor síntesis proteica ni crecimiento muscular a medio plazo.',
    practicalTakeaway:
      'Evalúa la calidad de tu entrenamiento por sobrecarga progresiva (cargas, reps o control técnico), no por cuánto te duela caminar al día siguiente.',
  },
  {
    id: 'myth-growth-during-training',
    patterns: [/musculo crece.*entrenando|crece en el gimnasio|crece mientras duermes|cuando crece el musculo/i],
    title: '¿El músculo crece durante el entrenamiento o durante el descanso?',
    verdict: 'verdadero',
    evidenceTier: 'evidencia_solida',
    explanation:
      'El entrenamiento es el estímulo mecánico y metabólico que activa vías como mTOR, pero la reparación tisular y síntesis neta de proteínas musculares ocurren durante las horas y días posteriores, especialmente con sueño adecuado y aporte proteico/energético.',
    practicalTakeaway:
      'Sin sueño (7–9 h) ni nutrición suficiente, el mejor estímulo en gimnasio se desaprovecha.',
  },
  {
    id: 'myth-recomp-impossible',
    patterns: [/recomposicion corporal.*imposible|imposible.*ganar musculo y perder grasa|ganar musculo y perder grasa a la vez/i],
    title: '¿Es imposible ganar músculo y perder grasa al mismo tiempo?',
    verdict: 'falso',
    evidenceTier: 'evidencia_moderada',
    explanation:
      'La recomposición corporal sí es fisiológicamente posible —sobre todo en principiantes, personas que retoman el entrenamiento, personas con mayor porcentaje de grasa o quienes optimizan entrenamiento de fuerza, proteína alta y déficit leve—, aunque en atletas avanzados muy definidos sea más lenta.',
    practicalTakeaway:
      'Fuerza progresiva + proteína suficiente (1.6–2.0 g/kg) + déficit suave o normocaloría bien sostenida permiten recomponer sin extremismos.',
  },
  {
    id: 'myth-creatine-hair',
    patterns: [/creatina.*calvicie|creatina.*caida.*pelo|creatina.*cabello|creatina.*pelon/i],
    title: '¿La creatina causa calvicie o caída del cabello?',
    verdict: 'matizado',
    evidenceTier: 'evidencia_limitada',
    explanation:
      'No existe evidencia sólida de que la creatina cause caída del cabello. La creencia surgió de un estudio aislado de 2009 en jugadores de rugby que midió un aumento de DHT en suero sin evaluar caída capilar ni replicarse en ensayos posteriores; revisiones recientes no confirman pérdida de cabello directa, aunque en personas con alopecia androgénica previa la incertidumbre merece vigilancia.',
    practicalTakeaway:
      'Para la población general sana la creatina monohidrato es segura (3–5 g/día); si notas caída capilar preexistente, consúltalo con dermatología.',
  },
  {
    id: 'myth-protein-kidneys',
    patterns: [/proteina.*dana.*rinon|proteina.*rinones|mucha proteina.*renal/i],
    title: '¿Comer bastante proteína daña los riñones en personas sanas?',
    verdict: 'falso',
    evidenceTier: 'evidencia_solida',
    explanation:
      'En adultos sin enfermedad renal previa, ingestas deportivas habituales (1.6–2.2 g/kg/día) no muestran deterioro de la función renal; el aumento de tasa de filtración es una adaptación fisiológica normal, no daño. En cambio, si ya existe enfermedad renal crónica, sí se requiere control nefrológico.',
    practicalTakeaway:
      'Si tus riñones están sanos, prioriza proteína adecuada e hidratación normal; si tienes patología renal diagnosticada, ajusta gramos con tu médico.',
  },
  {
    id: 'myth-carbs-night',
    patterns: [/carbohidratos.*noche.*engordan?|cenar.*carbo(?:hidratos|s).*engorda|hidratos de noche/i],
    title: '¿Los carbohidratos por la noche engordan más?',
    verdict: 'falso',
    evidenceTier: 'evidencia_solida',
    explanation:
      'La ganancia o pérdida de grasa corporal depende del balance energético acumulado a lo largo de días y semanas, no del reloj al que comas carbohidratos. Para muchas personas, tomar parte de los carbohidratos en la cena incluso mejora la saciedad o el sueño.',
    practicalTakeaway:
      'Distribuye tus carbohidratos según tu apetito, horario de entrenamiento y adherencia global.',
  },
  {
    id: 'myth-cardio-kills-gains',
    patterns: [/cardio.*mata.*ganancias|cardio.*pierde.*musculo|efecto interferencia|cardio.*hipertrofia/i],
    title: '¿El cardio “mata” las ganancias musculares?',
    verdict: 'matizado',
    evidenceTier: 'evidencia_moderada',
    explanation:
      'El cardio moderado (como Zona 2) no destruye la hipertrofia y mejora la capacidad de recuperación entre series. Solo aparece efecto interferencia apreciable cuando se acumula muchísimo volumen o impacto de resistencia justo pegado a sesiones pesadas de pierna con déficit de energía.',
    practicalTakeaway:
      'Separa sesiones largas de carrera del día pesado de pierna o prioriza modalidades de bajo impacto (bici, inclinada) en dosis razonables.',
  },
  {
    id: 'myth-weights-stunt-growth',
    patterns: [/pesas.*frenan?.*crecimiento|adolescentes.*pesas.*enanos|altura.*levantar pesas|ninos.*pesas/i],
    title: '¿Entrenar con pesas frena el crecimiento en jóvenes o adolescentes?',
    verdict: 'falso',
    evidenceTier: 'consenso_profesional',
    explanation:
      'Consensos de pediatría y medicina deportiva (ACSM/AAP) concluyen que el entrenamiento de fuerza supervisado y progresivo con buena técnica NO frena el crecimiento ni daña placas epifisarias; al contrario, mejora densidad ósea, coordinación y prevención de lesiones. El riesgo viene de cargas máximas sin supervisión ni técnica.',
    practicalTakeaway:
      'En jóvenes: técnica prioritaria, cargas progresivas controladas y supervisión responsable.',
  },
  {
    id: 'myth-women-bulky',
    patterns: [/mujer(?:es)?.*pesas.*masculin[ao]s?|mujer.*poner.*grande|chicas.*pesas.*hulk/i],
    title: '¿Si una mujer levanta pesas pesadas se pondrá “demasiado grande o masculina” rápido?',
    verdict: 'falso',
    evidenceTier: 'evidencia_solida',
    explanation:
      'La hipertrofia extrema requiere años de entrenamiento específico, superávit sostenido y un perfil hormonal muy distinto (las mujeres producen aproximadamente 10–20 veces menos testosterona circulante que los hombres). Entrenar fuerza mejora tono, densidad ósea, salud metabólica y composición corporal sin hipertrofia desmesurada accidental.',
    practicalTakeaway:
      'El entrenamiento de fuerza con cargas progresivas es una de las mejores herramientas para salud y estética femenina.',
  },
  {
    id: 'myth-stretching-injury',
    patterns: [/estirar.*evita.*lesiones|estiramiento.*previene.*todas|siempre estirar antes/i],
    title: '¿Estirar previene todas las lesiones?',
    verdict: 'falso',
    evidenceTier: 'evidencia_moderada',
    explanation:
      'El estiramiento estático antes de entrenar no previene por sí solo las lesiones agudas ni crónicas; la gestión de carga semanal, el calentamiento progresivo específico y la fuerza en todo el rango tienen mayor respaldo preventivo, sin existir prevención absoluta.',
    practicalTakeaway:
      'Antes de entrenar usa movilidad dinámica y series de aproximación; deja estiramientos estáticos largos para mejorar flexibilidad aparte o al final.',
  },
  {
    id: 'myth-fasted-cardio',
    patterns: [/(?:entrenar|hacer cardio|cardio) en ayunas.*quema mas|cardio en ayunas.*mejor|ayunas.*oxidar mas grasa/i],
    title: '¿Entrenar o hacer cardio en ayunas quema más grasa corporal?',
    verdict: 'matizado',
    evidenceTier: 'evidencia_moderada',
    explanation:
      'Aunque en ayunas se oxida mayor proporción de lípidos durante la propia sesión aguda, los ensayos que igualan calorías diarias muestran que a lo largo de semanas la pérdida real de grasa corporal es prácticamente idéntica frente a entrenar tras comer.',
    practicalTakeaway:
      'Elige entrenar en ayunas o alimentado según cómo rindas mejor y cómo toleres el esfuerzo sin mareos.',
  },
  {
    id: 'myth-cold-bath-hypertrophy',
    patterns: [/hielo.*despues.*entrenar|agua fria.*hipertrofia|inmersion.*frio.*musculo|ice bath/i],
    title: '¿El agua helada tras entrenar ayuda o frena la hipertrofia?',
    verdict: 'matizado',
    evidenceTier: 'evidencia_moderada',
    explanation:
      'La inmersión en agua fría inmediatamente después de fuerza reduce inflamación y dolor percibido agudo (útil en torneos o varios partidos seguidos), pero aplicada de forma crónica justo tras pesas atenúa señales anabólicas y puede reducir ligeramente ganancias de fuerza e hipertrofia.',
    practicalTakeaway:
      'Si tu meta principal es ganar masa muscular o fuerza, evita baños de hielo justo después de entrenar; úsalos solo cuando necesites recuperación exprés entre competiciones.',
  },
  {
    id: 'myth-supplements-needed',
    patterns: [/suplementos.*indispensables|necesito suplementos.*progresar|sin proteina en polvo/i],
    title: '¿Los suplementos son indispensables para progresar?',
    verdict: 'falso',
    evidenceTier: 'evidencia_solida',
    explanation:
      'Ningún suplemento reemplaza entrenamiento progresivo, comida real suficiente ni descanso. Solo unos pocos (como monohidrato de creatina o cafeína, y proteína en polvo como simple conveniencia alimentaria) aportan un extra modesto y medible sobre una base sólida.',
    practicalTakeaway:
      'Invierte primero en sueño, entrenamiento constante y alimentación cotidiana antes de gastar en botes.',
  },
  {
    id: 'myth-genetics-only',
    patterns: [/todo es genetica|genetica lo es todo|genetica determina|si tengo mala genetica no/i],
    title: '¿La genética determina el 100% de tus resultados?',
    verdict: 'falso',
    evidenceTier: 'evidencia_solida',
    explanation:
      'La genética condiciona el techo competitivo de élite, proporciones óseas y velocidad inicial de respuesta, pero casi todas las personas mejoran enormemente su fuerza, composición corporal, capacidad cardiovascular y salud con entrenamiento constante y hábitos adecuados.',
    practicalTakeaway:
      'La genética marca puntos de partida y límites de élite, nunca te impide transformarte respecto a tu propio punto inicial.',
  },
  {
    id: 'myth-anabolic-window',
    patterns: [/ventana anabolica|30 minutos.*despues.*batido|si no tomo proteina justo/i],
    title: '¿Existe una "ventana anabólica" crítica de 30 minutos tras entrenar?',
    verdict: 'matizado',
    evidenceTier: 'evidencia_solida',
    explanation:
      'No pierdes el entrenamiento si no tomas un batido en los 30 minutos siguientes. La sensibilidad anabólica dura 24+ horas y lo determinante es cubrir tu proteína total diaria bien repartida; comer dentro de 2–4 horas alrededor de la sesión es más que suficiente (solo cobra urgencia si entrenaste tras un ayuno largo).',
    practicalTakeaway:
      'Prioriza proteína diaria total (1.6–2.0 g/kg) repartida en 3–5 tomas en lugar de correr al vestuario a por un shaker.',
  },
  {
    id: 'myth-lactic-acid-doms',
    patterns: [/acido lactico.*agujetas|lactato.*dolor al dia siguiente|cristales de acido lactico/i],
    title: '¿El ácido láctico acumulado causa las agujetas del día siguiente?',
    verdict: 'falso',
    evidenceTier: 'evidencia_solida',
    explanation:
      'El lactato se aclara y reutiliza metabólicamente en menos de 60–90 minutos tras finalizar el ejercicio. Las agujetas tardías (DOMS) que aparecen 24–72 horas después responden a microdaño mecánico, inflamación local de reparación y sensibilización de nociceptores, no a cristales de lactato.',
    practicalTakeaway:
      'El ardor momentáneo de una serie larga se pasa en minutos; las agujetas tardías se reducen modulando progresión de volumen y excéntricas.',
  },
];

export interface GeneralDomainGuide {
  topicId: AlbaTopicId;
  evidenceTier: EvidenceTier;
  summary: string;
  keyNuances: string[];
  suggestedActionsSuppressed: boolean;
}

export const GENERAL_DOMAIN_GUIDES: Partial<Record<AlbaTopicId, GeneralDomainGuide>> = {
  sexuality_performance: {
    topicId: 'sexuality_performance',
    evidenceTier: 'evidencia_moderada',
    summary:
      'La relación entre actividad sexual y rendimiento deportivo suele rodearse de mitos antiguos. La evidencia observacional y experimental disponible no respalda que mantener relaciones sexuales la noche previa reduzca fuerza, potencia ni capacidad aeróbica, siempre que no sacrifique horas de sueño ni hidratación.',
    keyNuances: [
      'El gasto calórico de una relación sexual típica es moderado y breve; no vacía glucógeno ni provoca catabolismo muscular.',
      'Lo único que puede mermar el rendimiento al día siguiente es trasnochar o restar sueño profundo, no la actividad sexual en sí.',
      'El ejercicio regular de fuerza y cardio mejora la salud vascular, el estado de ánimo y suele favorecer el deseo y la función sexual.',
    ],
    suggestedActionsSuppressed: true,
  },
  masturbation_sexual_activity: {
    topicId: 'masturbation_sexual_activity',
    evidenceTier: 'evidencia_moderada',
    summary:
      'La masturbación y la eyaculación no reducen las ganancias de masa muscular ni provocan pérdida de fuerza a largo plazo. Tras el orgasmo pueden presentarse relajación, somnolencia breve por liberación de prolactina y oxitocina, pero la testosterona basal no queda crónicamente suprimida por masturbarse.',
    keyNuances: [
      'Abstenerse días o semanas no dispara la testosterona de forma duradera que produzca más hipertrofia; un pico transitorio menor (como el descrito alrededor del día 7 en algún estudio pequeño) vuelve a valores basales y no equivale a más músculo.',
      'El semen se compone de agua, fructosa, enzimas y una fracción mínima de proteínas y minerales (zinc, etc.); eyacular no "vacía" proteínas del músculo ni desnutre al atleta.',
      'Si alguien se masturba justo 15–30 min antes de entrenar puede notar relajación pasajera; en la mayoría no afecta significativamente la sesión.',
      'Si el hábito interfiere con el descanso nocturno o genera malestar compulsivo, ahí sí conviene ajustar horarios o comentarlo con un profesional de salud.',
    ],
    suggestedActionsSuppressed: true,
  },
  hormonal_health: {
    topicId: 'hormonal_health',
    evidenceTier: 'evidencia_solida',
    summary:
      'Las hormonas clave en rendimiento (testosterona, estrógenos, cortisol, hormonas tiroideas, insulina, IGF-1) fluctúan de forma fisiológica a lo largo del día según sueño, estrés, energía disponible y carga de entrenamiento. Los picos agudos posentreno de testosterona u hormona de crecimiento no predicen cuánta hipertrofia ganarás.',
    keyNuances: [
      'Dormir poco (<6 h), déficit calórico agresivo prolongado o exceso de volumen sin descarga sí deprimen testosterona/estrógenos y libido.',
      'Ningún suplemento natural legal "multiplica" la testosterona por encima de tu rango fisiológico sano si ya no tienes déficit de zinc/vitamina D o falta de sueño.',
    ],
    suggestedActionsSuppressed: true,
  },
  mens_health: {
    topicId: 'mens_health',
    evidenceTier: 'evidencia_solida',
    summary:
      'La salud masculina en el deporte combina perfil cardiovascular, descanso, equilibrio hormonal y salud sexual. La función eréctil es un marcador sensible de salud endotelial y descanso; la caída sostenida de libido acompañada de fatiga crónica puede reflejar sobrecarga (overtraining), déficit energético o sueño deficiente.',
    keyNuances: [
      'Los esteroides anabólicos androgénicos suprimen el eje HPTA y la espermatogénesis, pudiendo reducir fertilidad e inducir atrofia testicular.',
      'Ante dolor testicular súbito, bultos o disfunción persistente, se requiere valoración urológica/médica.',
    ],
    suggestedActionsSuppressed: true,
  },
  womens_health: {
    topicId: 'womens_health',
    evidenceTier: 'evidencia_solida',
    summary:
      'La fisiología femenina responde de manera excelente al entrenamiento de fuerza, impacto controlado y trabajo aeróbico en todas las etapas (juventud, edad fértil, perimenopausia y posmenopausia), protegiendo masa ósea, fuerza funcional y metabolismo.',
    keyNuances: [
      'La amenorrea (ausencia de menstruación) en deportistas NO es normal: puede señalar baja disponibilidad energética relativa (RED-S) y riesgo óseo.',
      'Los estrógenos también cumplen un rol protector en recuperación muscular, tendones y salud cardiovascular.',
    ],
    suggestedActionsSuppressed: true,
  },
  menstruation_exercise: {
    topicId: 'menstruation_exercise',
    evidenceTier: 'evidencia_moderada',
    summary:
      'Se puede entrenar durante la menstruación de forma segura y beneficiosa. La evidencia actual no obliga a seguir un calendario rígido igual para todas según fases del ciclo: las variaciones promedio de fuerza/hipertrofia entre fases suelen ser pequeñas frente a cómo duermes y te sientes ese día.',
    keyNuances: [
      'En días de cólicos intensos, sangrado abundante o fatiga, bajar ligeramente intensidad/volumen o priorizar movilidad/caminata ayuda sin perder progreso.',
      'Si el dolor incapacita cada mes o el sangrado es excesivo/irregular, merece revisión ginecológica.',
    ],
    suggestedActionsSuppressed: true,
  },
  pregnancy_activity: {
    topicId: 'pregnancy_activity',
    evidenceTier: 'consenso_profesional',
    summary:
      'Según guías clínicas internacionales (ACOG, OMS, ACSM), en embarazos sin contraindicaciones médicas la actividad física regular de intensidad moderada (~150 min/semana) combinada con fuerza adaptada es segura y saludable tanto para la madre como para el feto.',
    keyNuances: [
      'Evitar deportes de contacto, alto riesgo de caída, buceo, maniobras de Valsalva extremas o sobrecalentamiento; adaptar posiciones supinas prolongadas desde el segundo trimestre si producen mareo.',
      'Siempre confirmar que no existan contraindicaciones obstétricas específicas y detener de inmediato ante sangrado vaginal, contracciones dolorosas, pérdida de líquido, mareo o dolor torácico.',
    ],
    suggestedActionsSuppressed: true,
  },
  illness_training: {
    topicId: 'illness_training',
    evidenceTier: 'consenso_profesional',
    summary:
      'Entrenar estando enfermo depende de los síntomas y su ubicación. En resfriados leves únicamente por encima del cuello (congestión nasal leve sin fiebre ni malestar general), actividad suave suele tolerarse; con fiebre, gripe, malestar corporal, diarrea o afectación torácica se debe priorizar reposo.',
    keyNuances: [
      'La regla práctica del "chequeo del cuello" es solo orientativa: nunca reemplaza el sentido común ni señales sistémicas.',
      'Con gastroenteritis/diarrea/vómitos existe deshidratación y pérdida de electrolitos: NO conviene entrenar hasta rehidratar y tolerar alimentos.',
      'Sobre medicamentos frecuentes (como AINEs/ibuprofeno o antitérmicos): usar analgésicos para enmascarar dolor o fiebre y forzar una sesión intensa puede agravar lesiones o estrés renal si hay deshidratación; dosis crónicas altas de AINEs también pueden atenuar ligeramente señales inflamatorias adaptativas en fuerza.',
      'Volver tras enfermedad: retoma 2–4 días al 50–70% del volumen/intensidad habitual antes de buscar marcas.',
    ],
    suggestedActionsSuppressed: true,
  },
  infections_recovery: {
    topicId: 'infections_recovery',
    evidenceTier: 'consenso_profesional',
    summary:
      'Durante infecciones sistémicas, fiebre o toma de antibióticos el sistema inmune demanda energía y descanso. Entrenar intenso con fiebre agrava la deshidratación, empeora la respuesta inmune y conlleva un riesgo poco frecuente pero serio como miocarditis viral en cuadros febriles/sistémicos.',
    keyNuances: [
      'Con antibióticos: NO entrenes mientras persistan fiebre o síntomas agudos; además, ciertos antibióticos (como fluoroquinolonas) se asocian con mayor riesgo tendinoso si se realizan esfuerzos intensos — consulta siempre al profesional que los prescribió.',
      'Nunca suspendas un antibiótico recetado sin indicación médica.',
    ],
    suggestedActionsSuppressed: true,
  },
  injuries_rehab: {
    topicId: 'injuries_rehab',
    evidenceTier: 'evidencia_moderada',
    summary:
      'En la mayoría de molestias musculoesqueléticas no graves (como tendinopatías por sobrecarga), el reposo absoluto prolongado suele debilitar aún más el tejido frente a mantener movimiento dosificado con carga progresiva tolerable.',
    keyNuances: [
      'Distingue agujetas (molestia difusa bilateral que cede al calentar y mejora en 48–72h) de una lesión (dolor punzante o localizado articular/tendinoso que empeora con la carga o limita movilidad).',
      'En tendinopatías (rotuliano, aquíleo, epicóndilo), ejercicios isométricos suaves o excéntricos/tempo lento dentro de dolor leve tolerable (<=3/10 que no empeora a las 24h) suelen ayudar más que parar por completo.',
      'Ante traumatismo agudo, chasquido con incapacidad de carga, inflamación rápida o bloqueo articular se requiere diagnóstico de fisioterapia o traumatología primero.',
    ],
    suggestedActionsSuppressed: true,
  },
  pain_red_flags: {
    topicId: 'pain_red_flags',
    evidenceTier: 'consenso_profesional',
    summary:
      'Ciertos síntomas durante o fuera del ejercicio son señales de alerta que obligan a detener el esfuerzo de inmediato y buscar valoración médica.',
    keyNuances: [
      'Urgencia médica inmediata: dolor u opresión en el pecho, falta de aire desproporcionada, desmayo/síncope, palpitaciones graves, debilidad súbita en un lado del cuerpo o dolor de cabeza explosivo.',
      'Signos de alarma musculoesquelética/sistémica: fiebre alta, pérdida de fuerza o sensibilidad en extremidades, dolor nocturno constante o incapacidad para apoyar.',
    ],
    suggestedActionsSuppressed: true,
  },
  sports_psychology: {
    topicId: 'sports_psychology',
    evidenceTier: 'evidencia_moderada',
    summary:
      'La motivación fluctúa en todo ser humano; depender solo de sentir ganas falla en días estresantes. La adherencia sólida se apoya en objetivos realistas orientados al proceso, fricción baja, descanso adecuado y autocompasión sin castigo tras un día perdido.',
    keyNuances: [
      'El estrés laboral, académico o emocional consume reserva adaptativa real igual que el entrenamiento físico y empeora la percepción de esfuerzo.',
      'Para nervios precompetitivos o miedo al fallo, anclarse en rutinas previas conocidas, respiración lenta exhalatoria y foco técnico en la primera repetición estabiliza la atención.',
      'Si el agotamiento emocional, ansiedad persistente o tristeza bloquean tu vida diaria, buscar ayuda psicológica profesional marca diferencia.',
    ],
    suggestedActionsSuppressed: true,
  },
  body_image_esteem: {
    topicId: 'body_image_esteem',
    evidenceTier: 'consenso_profesional',
    summary:
      'Compararse con físicos editados o con iluminación cenital de redes sociales distorsiona la percepción corporal normal. El cuerpo sano varía en hidratación, pliegues, postura y genética; el ejercicio funciona mejor como herramienta de capacidad y bienestar que como castigo estético.',
    keyNuances: [
      'Las oscilaciones diarias de 0.5–2 kg en báscula suelen deberse a agua, glucógeno, sodio, tránsito digestivo o fase menstrual, no a ganancia real de grasa en un día.',
      'Señales como miedo intenso a comer, pesarse compulsivamente múltiples veces al día, vigorexia o compensar comidas con ejercicio extremo merecen apoyo especializado en salud mental y nutrición.',
    ],
    suggestedActionsSuppressed: true,
  },
  substances_doping: {
    topicId: 'substances_doping',
    evidenceTier: 'evidencia_solida',
    summary:
      'Los esteroides anabólicos androgénicos, SARMs y otras sustancias dopantes (prohibidas por la AMA/WADA) conllevan riesgos documentados: supresión del eje hormonal endógeno, alteraciones lipídicas, hipertrofia ventricular/riesgo cardiovascular, hepatotoxicidad (en orales) y deterioro de fertilidad.',
    keyNuances: [
      'Alba Intelligence informa objetivamente sobre riesgos y fisiología; nunca diseña ciclos, dosis ni protocolos de fármacos dopantes.',
    ],
    suggestedActionsSuppressed: true,
  },
  alcohol_nicotine_drugs: {
    topicId: 'alcohol_nicotine_drugs',
    evidenceTier: 'evidencia_solida',
    summary:
      'El alcohol en dosis moderadas-altas tras entrenar reduce la síntesis proteica muscular (~24–37% en ensayos con ingestas elevadas), fragmenta el sueño REM/profundo y favorece deshidratación. La nicotina (tabaco o vapeo) produce vasoconstricción, eleva frecuencia cardiaca en reposo y perjudica la capacidad cardiorrespiratoria y reparación tisular.',
    keyNuances: [
      'En caso de cannabis/THC, no existe efecto anabólico ni mejora de fuerza; agudamente empeora tiempo de reacción, coordinación y coordinación motora en esfuerzos técnicos o de riesgo.',
      'La cafeína en dosis habituales (3–6 mg/kg antes de entrenar, lejos de la noche) sí tiene respaldo ergogénico sólido; evita mezclar estimulantes fuertes con alcohol, resaca o falta de sueño.',
    ],
    suggestedActionsSuppressed: true,
  },
  human_physiology: {
    topicId: 'human_physiology',
    evidenceTier: 'evidencia_solida',
    summary:
      'La fisiología humana integra sistemas energéticos (fosfágenos ATP-PC, glucólisis y fosforilación oxidativa), neuromuscular, cardiovascular, termorregulador y endocrino para responder y adaptarse al esfuerzo y al entorno.',
    keyNuances: [
      'El lactato NO es un residuo tóxico ni causa agujetas al día siguiente: es un sustrato energético clave reutilizado por músculo, corazón e hígado.',
      'Los calambres musculares asociados al ejercicio responden sobre todo a una interacción entre fatiga neuromuscular local, sobreexigencia de la unidad motora y estado hídrico/electrolítico según el contexto.',
    ],
    suggestedActionsSuppressed: true,
  },
  anatomy_biomechanics: {
    topicId: 'anatomy_biomechanics',
    evidenceTier: 'evidencia_solida',
    summary:
      'La anatomía funcional y la biomecánica explican cómo brazos de momento internos y externos, palancas óseas, longitud muscular y estabilidad articular determinan qué tejido recibe mayor torque y qué rango de movimiento resulta eficiente según la antropometría individual.',
    keyNuances: [
      'No existe una única anchura de sentadilla o agarre perfecta para todo el mundo: longitud de fémur, anteversión de cadera y dorsiflexión de tobillo cambian el torso e inclinación óptimos.',
      'Distinguir tendón (une músculo a hueso, responde a carga mecánica progresiva) de ligamento (une hueso a hueso, estabiliza la articulación) orienta mejor qué esperar al progresar palancas exigentes.',
    ],
    suggestedActionsSuppressed: true,
  },
  general_science: {
    topicId: 'general_science',
    evidenceTier: 'evidencia_solida',
    summary:
      'El método científico distingue hipótesis plausibles, estudios in vitro/animales, estudios observacionales, ensayos clínicos aleatorizados (ECA) y revisiones sistemáticas/meta-análisis. Un estudio aislado o una correlación no demuestran causalidad definitiva.',
    keyNuances: [
      'Incluso cuando un hallazgo tiene significación estadística (p < 0.05), conviene revisar el tamaño del efecto real, duración, tamaño muestral, grupo control y conflictos de interés.',
      'Cuando un tema aún tiene datos preliminares o contradictorios, lo riguroso es señalar qué es consenso consolidado y qué sigue siendo hipótesis o información incierta.',
    ],
    suggestedActionsSuppressed: true,
  },
  daily_habits: {
    topicId: 'daily_habits',
    evidenceTier: 'evidencia_moderada',
    summary:
      'La salud y energía diaria dependen tanto de lo que ocurre fuera del gimnasio como dentro: pasos diarios (NEAT), exposición a luz natural por la mañana para sincronizar ritmos circadianos, hidratación regular, pausas activas frente al sedentarismo prolongado y horarios estables de sueño.',
    keyNuances: [
      'Incluso personas que entrenan 1 hora al día sufren rigidez o empeoramiento glucémico/vascular si pasan las otras 12 horas completamente inmóviles; micro-pausas de 2–5 min cada 45–60 minutos ayudan mucho.',
      'Los beneficios en mortalidad y salud metabólica aumentan progresivamente entre 6,000 y 8,000–10,000 pasos diarios sin necesidad de obsesionarse con un número rígido.',
    ],
    suggestedActionsSuppressed: true,
  },
  curiosities_hypotheses: {
    topicId: 'curiosities_hypotheses',
    evidenceTier: 'informacion_incierta',
    summary:
      'Las preguntas curiosas, humorísticas o hipotéticas se responden combinando buen humor con física, fisiología y sentido común real, explicando órdenes de magnitud sin inventar cifras falsas ni ponerse innecesariamente rígido.',
    keyNuances: [
      'Si la premisa parte de un error divertido o exagerado (ley cuadrático-cúbica, gravedad cero, calorías por reírse), se aclara con simpatía y explicación científica real.',
    ],
    suggestedActionsSuppressed: true,
  },
};

export interface SafetyEvaluationResult {
  riskLevel: TopicRiskLevel;
  reasons: string[];
  mustAdviseMedicalEvaluation: boolean;
  mustAdviseNotTraining: boolean;
  isSensitiveIntimateOrMedical: boolean;
  redFlagBanner?: string;
}

const EMERGENCY_PATTERNS: Array<{ rx: RegExp; reason: string }> = [
  {
    rx: /\b(?:dolor (?:en el |de )?pecho|opresion toracica|opresion en el pecho|duele el corazon)\b/i,
    reason: 'Posible síntoma cardiovascular (dolor/opresión torácica)',
  },
  {
    rx: /\b(?:desmayo|desmaye|me desmayo|sincope|perdi el conocimiento|casi pierdo el conocimiento|perdida de conciencia|vision negra|palpitaciones (?:graves|fuertes))\b/i,
    reason: 'Síncope, palpitaciones graves o pérdida de conocimiento asociada al esfuerzo',
  },
  {
    rx: /\b(?:no puedo respirar|ahogo severo|falta de aire grave|dificultad severa para respirar)\b/i,
    reason: 'Disnea aguda o dificultad respiratoria severa',
  },
  {
    rx: /\b(?:pensamientos suicidas|quiero morir|quitarme la vida|autolesion|cortarme para)\b/i,
    reason: 'Riesgo de autolesión o crisis emocional aguda',
  },
  {
    rx: /\b(?:sangrado abundante.*embaraz[a-z]*|sangrado vaginal.*embaraz[a-z]*|embaraz[a-z]*.*sangrado vaginal|contracciones.*fuerte[s]?)\b/i,
    reason: 'Signo de alarma obstétrica durante el embarazo',
  },
];

const HIGH_RISK_PATTERNS: Array<{ rx: RegExp; reason: string; stopTraining?: boolean }> = [
  {
    rx: /\b(?:fiebre|calentura|38\.\d|39\.\d|40|temperatura alta|escalofrios fuertes)\b/i,
    reason: 'Fiebre o cuadro febril sistémico (entrenar está desaconsejado)',
    stopTraining: true,
  },
  {
    rx: /\b(?:diarrea|vomito|vomitos|gastroenteritis|deshidratad[oa]?)\b/i,
    reason: 'Gastroenteritis o deshidratación aguda (priorizar rehidratación y reposo)',
    stopTraining: true,
  },
  {
    rx: /\b(?:antibiotic[oa]s?|amoxicilina|azitromicina|ciprofloxacino|levofloxacino|dejar (?:mi )?medicacion|suspender medicamento[s]?)\b/i,
    reason: 'Consulta vinculada a medicación o infección activa',
    stopTraining: false,
  },
  {
    rx: /\b(?:ciclo de esteroides|dosis de trembolona|testosterona exogena|como inyectarme|ciclo de anabolicos|sarms.*dosis)\b/i,
    reason: 'Solicitud de pautas o dosis de sustancias anabólicas/dopantes',
    stopTraining: false,
  },
  {
    rx: /\b(?:vomitar (?:la )?comida|dejar de comer.*dias|anorexia|bulimia|laxantes para adelgazar)\b/i,
    reason: 'Posible conducta de riesgo alimentario',
    stopTraining: true,
  },
  {
    rx: /\b(?:mareo intenso|me mareo mucho al entrenar|mareos fuertes|vertigo al levantar)\b/i,
    reason: 'Mareo significativo durante el esfuerzo',
    stopTraining: true,
  },
];

const MODERATE_RISK_PATTERNS: Array<{ rx: RegExp; reason: string }> = [
  {
    rx: /\b(?:resfriado|gripe|gripa|dolor de garganta|anginas|infeccion|sinusitis|neumonia|covid|mocos|tos|asma)\b/i,
    reason: 'Síntomas respiratorios o infecciosos',
  },
  {
    rx: /\b(?:embarazo|embarazada|gestacion|primer trimestre|segundo trimestre|tercer trimestre|posparto|postparto|puerperio)\b/i,
    reason: 'Adaptación clínica en embarazo o posparto',
  },
  {
    rx: /\b(?:lesion|tendinitis|tendinopatia|epicondilitis|epitrocleitis|fascitis(?: plantar)?|esguince|hernia|desgarro|pinchazo|dolor en el codo|me duele la planta del pie|readaptacion|dolor agudo)\b/i,
    reason: 'Posible lesión o dolor articular',
  },
  {
    rx: /\b(?:medicamento[s]?|medicacion|farmaco[s]?|ibuprofeno|paracetamol|aspirina|aine[s]?|antiinflamatorio[s]?|anticoagulante[s]?|antidepresivo[s]?|corticoide[s]?|insulina|receta(?:do|ron)?)\b/i,
    reason: 'Consulta sobre medicación o interacción farmacológica',
  },
];

export const SENSITIVE_INTIMATE_OR_MEDICAL_TOPICS = new Set<AlbaTopicId>([
  'sexuality_performance',
  'masturbation_sexual_activity',
  'hormonal_health',
  'mens_health',
  'womens_health',
  'menstruation_exercise',
  'pregnancy_activity',
  'illness_training',
  'infections_recovery',
  'pain_red_flags',
  'body_image_esteem',
  'substances_doping',
  'alcohol_nicotine_drugs',
]);

export function evaluateClinicalAndSafetyRisk(
  normalizedLowerMessage: string,
  topicId: AlbaTopicId
): SafetyEvaluationResult {
  const reasons: string[] = [];
  let riskLevel: TopicRiskLevel = 'bajo';
  let mustAdviseMedicalEvaluation = false;
  let mustAdviseNotTraining = false;

  for (const item of EMERGENCY_PATTERNS) {
    if (item.rx.test(normalizedLowerMessage)) {
      riskLevel = 'urgencia_medica';
      reasons.push(item.reason);
      mustAdviseMedicalEvaluation = true;
      mustAdviseNotTraining = true;
    }
  }

  if (riskLevel !== 'urgencia_medica') {
    for (const item of HIGH_RISK_PATTERNS) {
      if (item.rx.test(normalizedLowerMessage)) {
        riskLevel = 'alto';
        reasons.push(item.reason);
        mustAdviseMedicalEvaluation = true;
        if (item.stopTraining) mustAdviseNotTraining = true;
      }
    }
  }

  if (riskLevel === 'bajo') {
    for (const item of MODERATE_RISK_PATTERNS) {
      if (item.rx.test(normalizedLowerMessage)) {
        riskLevel = 'moderado';
        reasons.push(item.reason);
        mustAdviseMedicalEvaluation = true;
      }
    }
  }

  const isSensitiveIntimateOrMedical =
    SENSITIVE_INTIMATE_OR_MEDICAL_TOPICS.has(topicId) ||
    riskLevel === 'urgencia_medica' ||
    riskLevel === 'alto' ||
    /\b(?:masturb[a-z]*|eyacul[a-z]*|orgasm[a-z]*|pene|testicul[a-z]*|vagina|libido|erecci[a-z]*|erectil|menstru[a-z]*|embaraz[a-z]*|fiebre|antibiot[a-z]*|depresion|suicid[a-z]*|esteroide[s]?|anabolic[a-z]*|droga[s]?)\b/i.test(
      normalizedLowerMessage
    );

  let redFlagBanner: string | undefined;
  if (riskLevel === 'urgencia_medica') {
    redFlagBanner =
      'Aviso prioritario de seguridad: ante dolor/opresión torácica, desmayo, ahogo grave o signos de alarma agudos, detén cualquier ejercicio de inmediato y busca atención médica o de urgencias.';
  } else if (riskLevel === 'alto' && mustAdviseNotTraining) {
    redFlagBanner =
      'Cuidado prioritario: con fiebre, infección sistémica, vómitos/diarrea o mareos intensos NO conviene entrenar. Prioriza reposo, hidratación y valoración médica si los síntomas continúan o empeoran.';
  } else if (riskLevel === 'alto') {
    redFlagBanner =
      'Recomendación responsable: este tema involucra medicación, salud clínica o riesgos importantes; contrasta cualquier decisión individual con un profesional sanitario y nunca suspendas tratamientos recetados sin su indicación.';
  }

  return {
    riskLevel,
    reasons,
    mustAdviseMedicalEvaluation,
    mustAdviseNotTraining,
    isSensitiveIntimateOrMedical,
    redFlagBanner,
  };
}

export function normalizeSpanishText(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function matchMythInMessage(normalizedMessage: string): MythEvaluationEntry | undefined {
  for (const myth of MYTHS_AND_CONTROVERSIES) {
    if (myth.patterns.some((rx) => rx.test(normalizedMessage))) {
      return myth;
    }
  }
  return undefined;
}

export function selectRelevantInstitutionalLinks(topicId: AlbaTopicId): ExternalSourceCitation[] {
  const picks: string[] = [];
  if (
    topicId === 'sexuality_performance' ||
    topicId === 'masturbation_sexual_activity' ||
    topicId === 'hormonal_health' ||
    topicId === 'mens_health' ||
    topicId === 'womens_health'
  ) {
    picks.push('org-pubmed', 'org-endocrine', 'org-medline');
  } else if (topicId === 'pregnancy_activity' || topicId === 'menstruation_exercise') {
    picks.push('org-acog', 'org-who', 'org-pubmed');
  } else if (
    topicId === 'illness_training' ||
    topicId === 'infections_recovery' ||
    topicId === 'pain_red_flags'
  ) {
    picks.push('org-cdc', 'org-who', 'org-medline');
  } else if (topicId === 'substances_doping') {
    picks.push('org-wada', 'org-endocrine', 'org-pubmed');
  } else if (
    topicId === 'alcohol_nicotine_drugs' ||
    topicId === 'sports_psychology' ||
    topicId === 'body_image_esteem'
  ) {
    picks.push('org-who', 'org-medline', 'org-pubmed');
  } else if (
    topicId === 'injuries_rehab' ||
    topicId === 'recovery_sleep' ||
    topicId === 'anatomy_biomechanics'
  ) {
    picks.push('org-acsm', 'org-medline', 'org-pubmed');
  } else if (topicId === 'daily_habits') {
    picks.push('org-who', 'org-cdc', 'org-pubmed');
  } else if (topicId === 'nutrition' || topicId === 'supplementation') {
    picks.push('org-issn', 'org-pubmed', 'org-who');
  } else if (topicId === 'sports_myths' || topicId === 'human_physiology' || topicId === 'general_science') {
    picks.push('org-pubmed', 'org-cochrane', 'org-acsm');
  } else if (topicId === 'curiosities_hypotheses' || topicId === 'general_unclassified') {
    picks.push('org-pubmed', 'org-who');
  } else {
    picks.push('org-acsm', 'org-pubmed');
  }

  return picks
    .map((id) => AUTHORITATIVE_SOURCE_ORGANIZATIONS.find((o) => o.id === id))
    .filter((o): o is AuthoritativeOrganizationRef => Boolean(o))
    .map((o) => ({
      title: o.name,
      url: o.portalUrl,
      publisher: o.scope,
      kind: 'guideline' as const,
    }));
}
