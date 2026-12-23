import type { AnatomicalBibliographicRef, AnatomicalBone } from './types.js';

export const ANATOMY_BIBLIOGRAPHIC_REFERENCES: AnatomicalBibliographicRef[] = [
  {
    id: 'ref_gray_anatomy',
    citation: 'Standring, S. Gray’s Anatomy: The Anatomical Basis of Clinical Practice',
    editionOrYear: '42nd ed., 2020',
    scope: 'Nomenclatura anatómica, orígenes, inserciones, inervación, irrigación y articulaciones.',
  },
  {
    id: 'ref_neumann_kinesiology',
    citation: 'Neumann, D. A. Kinesiology of the Musculoskeletal System: Foundations for Rehabilitation',
    editionOrYear: '3rd ed., 2017',
    scope: 'Artrocinemática, rangos fisiológicos, estabilizadores articulares y función biomecánica.',
  },
  {
    id: 'ref_kapandji_physiology',
    citation: 'Kapandji, I. A. Fisiología Articular (Miembro superior, miembro inferior y raquis)',
    editionOrYear: '6.ª ed.',
    scope: 'Planos, ejes articulares, transmisión de cargas y restricción ligamentaria.',
  },
  {
    id: 'ref_cook_purdam_tendon',
    citation: 'Cook, J. L., & Purdam, C. R. Is tendon pathology a continuum? Br J Sports Med',
    editionOrYear: '2009 / rev. 2016',
    scope: 'Adaptación tendinosa, exposición progresiva a la carga y diferenciación de tendinopatías.',
  },
  {
    id: 'ref_acsm_bone_health',
    citation: 'ACSM Position Stand: Physical Activity and Bone Health (Kohrt et al., Med Sci Sports Exerc)',
    editionOrYear: '2004 / rev. 2021',
    scope: 'Remodelación ósea (Ley de Wolff), cargas axiales y estímulos mecánicos osteogénicos.',
  },
];

export const BONE_ADAPTATION_PRINCIPLE =
  'Los huesos no se entrenan mediante aislamiento muscular, sino mediante estímulos mecánicos progresivos (compresión axial, tracción tendinosa e impacto dosificado) acordes a la Ley de Wolff y el principio de mecanostato.';

export const ANATOMICAL_BONES: AnatomicalBone[] = [
  {
    id: 'bone_cranium_mandible',
    anatomicalName: 'Cráneo y mandíbula',
    division: 'axial',
    region: 'cranium',
    regionLabel: 'Cráneo',
    relatedJointIds: ['joint_cervical_spine'],
    mechanicalFunctions: [
      'Protección del encéfalo y órganos sensoriales',
      'Base de inserción para musculatura cervical superior y masticatoria',
    ],
    relevantMuscleInsertions: ['Esternocleidomastoideo', 'Trapecio superior', 'Masetero', 'Temporal'],
    forceTransmissionRole:
      'La alineación neutra craneocervical reduce el momento flexor sobre C1–C7 durante empujes, tracciones y cargas axiales.',
    exerciseAdaptations:
      'No requiere carga directa; la estabilidad craneocervical mejora mediante control postural isométrico.',
    boneHealthConsiderations:
      'Evitar hiperextensión cervical forzada en peso muerto o presión craneal directa en apoyos invertidos sin progresión.',
    referenceIds: ['ref_gray_anatomy', 'ref_neumann_kinesiology'],
    confidence: 'alta',
    validationStatus: 'validated',
    pendingDataFields: [],
  },
  {
    id: 'bone_vertebral_column',
    anatomicalName: 'Columna vertebral (cervical C1–C7, torácica T1–T12, lumbar L1–L5 y sacro)',
    division: 'axial',
    region: 'vertebral_column',
    regionLabel: 'Columna vertebral',
    relatedJointIds: ['joint_cervical_spine', 'joint_thoracic_spine', 'joint_lumbar_spine'],
    mechanicalFunctions: [
      'Soporte axial del tronco y transmisión de fuerzas entre tren inferior y superior',
      'Protección de la médula espinal y absorción de impactos mediante curvaturas fisiológicas',
    ],
    relevantMuscleInsertions: [
      'Erectores espinales',
      'Multífidos',
      'Cuadrado lumbar',
      'Psoas mayor',
      'Dorsal ancho (fascia toracolumbar)',
    ],
    forceTransmissionRole:
      'Transfiere fuerzas de reacción del suelo hacia la barra o los brazos; la rigidez del core (bracing) distribuye la compresión y minimiza cizalla excesiva.',
    exerciseAdaptations:
      'La carga axial progresiva (sentadillas, peso muerto, acarreos) estimula la densidad mineral ósea vertebral cuando se respeta la tolerancia y técnica.',
    boneHealthConsiderations:
      'Progresar volumen axial gradualmente; en osteopenia/osteoporosis evitar flexión lumbar cargada máxima sin supervisión médica.',
    referenceIds: ['ref_gray_anatomy', 'ref_acsm_bone_health'],
    confidence: 'alta',
    validationStatus: 'validated',
    pendingDataFields: [],
  },
  {
    id: 'bone_thoracic_cage',
    anatomicalName: 'Caja torácica (esternón y 12 pares de costillas)',
    division: 'axial',
    region: 'thoracic_cage',
    regionLabel: 'Caja torácica',
    relatedJointIds: ['joint_thoracic_spine', 'joint_scapulothoracic'],
    mechanicalFunctions: [
      'Protección cardiopulmonar y soporte para la mecánica ventilatoria',
      'Superficie de deslizamiento para la escápula y anclaje del tronco anterior',
    ],
    relevantMuscleInsertions: [
      'Pectoral mayor',
      'Pectoral menor',
      'Serrato anterior',
      'Recto abdominal',
      'Oblicuos',
      'Diafragma',
    ],
    forceTransmissionRole:
      'Actúa como cilindro presurizado junto al diafragma y pared abdominal para estabilizar el tronco bajo carga.',
    exerciseAdaptations:
      'Se adapta a la tracción muscular y presurización intraabdominal; la movilidad costal y torácica facilita la elevación segura del brazo.',
    boneHealthConsiderations:
      'Evitar rebotar la barra sobre el esternón en press de banca y controlar la respiración bajo cargas elevadas.',
    referenceIds: ['ref_gray_anatomy', 'ref_kapandji_physiology'],
    confidence: 'alta',
    validationStatus: 'validated',
    pendingDataFields: [],
  },
  {
    id: 'bone_clavicle',
    anatomicalName: 'Clavícula',
    division: 'appendicular',
    region: 'shoulder_girdle',
    regionLabel: 'Cintura escapular',
    relatedJointIds: ['joint_acromioclavicular', 'joint_glenohumeral'],
    mechanicalFunctions: [
      'Único puntal óseo que conecta el miembro superior con el esqueleto axial',
      'Mantiene el hombro separado del tórax optimizando el brazo de palanca del deltoides y pectoral',
    ],
    relevantMuscleInsertions: [
      'Pectoral mayor (porción clavicular)',
      'Deltoides anterior',
      'Trapecio superior',
      'Esternocleidomastoideo',
    ],
    forceTransmissionRole:
      'Transmite compresión desde la mano y brazo hacia el esternón en empujes, fondos, planche y handstand.',
    exerciseAdaptations:
      'Responde a cargas progresivas de empuje y soporte cerrado con aumento gradual de resistencia cortical.',
    boneHealthConsiderations:
      'Sensible a impactos directos y sobrecarga acromioclavicular en fondos excesivamente profundos sin control escapular.',
    referenceIds: ['ref_gray_anatomy', 'ref_neumann_kinesiology'],
    confidence: 'alta',
    validationStatus: 'validated',
    pendingDataFields: [],
  },
  {
    id: 'bone_scapula',
    anatomicalName: 'Escápula (omóplato)',
    division: 'appendicular',
    region: 'shoulder_girdle',
    regionLabel: 'Cintura escapular',
    relatedJointIds: ['joint_scapulothoracic', 'joint_glenohumeral', 'joint_acromioclavicular'],
    mechanicalFunctions: [
      'Plataforma móvil que orienta la cavidad glenoidea en todo el rango del hombro',
      'Anclaje central de 17 músculos que coordinan empuje y tracción',
    ],
    relevantMuscleInsertions: [
      'Trapecio (superior, medio, inferior)',
      'Romboides',
      'Serrato anterior',
      'Manguito rotador',
      'Deltoides',
      'Bíceps y tríceps (cabezas largas)',
    ],
    forceTransmissionRole:
      'Transfiere fuerza entre el tronco y el húmero; su rotación ascendente y protracción/retracción determinan la eficacia mecánica en dominadas, presses y skills.',
    exerciseAdaptations:
      'Las adaptaciones funcionales primarias son neuromusculares (ritmo escapulohumeral) y densidad en zonas de inserción tendinosa.',
    boneHealthConsiderations:
      'La discinesia o fatiga del serrato/trapecio inferior aumenta el estrés subacromial en movimientos sobre la cabeza.',
    referenceIds: ['ref_gray_anatomy', 'ref_neumann_kinesiology'],
    confidence: 'alta',
    validationStatus: 'validated',
    pendingDataFields: [],
  },
  {
    id: 'bone_humerus',
    anatomicalName: 'Húmero',
    division: 'appendicular',
    region: 'upper_limbs',
    regionLabel: 'Miembros superiores',
    relatedJointIds: ['joint_glenohumeral', 'joint_elbow'],
    mechanicalFunctions: [
      'Palanca principal del brazo para empujes, tracciones y lanzamientos',
      'Articula en la glenohumeral proximalmente y con cúbito y radio distalmente',
    ],
    relevantMuscleInsertions: [
      'Deltoides',
      'Pectoral mayor',
      'Dorsal ancho',
      'Manguito rotador',
      'Braquial',
      'Tríceps braquial',
    ],
    forceTransmissionRole:
      'Soporta momentos flectores y torsionales importantes en press de banca, elevaciones laterales, planche y anillas.',
    exerciseAdaptations:
      'El entrenamiento de fuerza y soportes en cadena cerrada incrementan el grosor cortical del húmero en atletas de fuerza y gimnasia.',
    boneHealthConsiderations:
      'Controlar rotación interna forzada bajo carga para proteger cabeza humeral y espacio subacromial.',
    referenceIds: ['ref_gray_anatomy', 'ref_acsm_bone_health'],
    confidence: 'alta',
    validationStatus: 'validated',
    pendingDataFields: [],
  },
  {
    id: 'bone_radius_ulna',
    anatomicalName: 'Radio y cúbito (antebrazo)',
    division: 'appendicular',
    region: 'upper_limbs',
    regionLabel: 'Miembros superiores',
    relatedJointIds: ['joint_elbow', 'joint_wrist'],
    mechanicalFunctions: [
      'Permiten la pronosupinación del antebrazo y la orientación de la mano',
      'El cúbito domina la estabilidad del codo; el radio transmite ~80% de la carga axial en la muñeca',
    ],
    relevantMuscleInsertions: [
      'Bíceps braquial (radio)',
      'Braquial (cúbito)',
      'Tríceps (olécranon cubital)',
      'Pronador redondo',
      'Flexores y extensores de muñeca',
    ],
    forceTransmissionRole:
      'Transmiten toda la carga desde la barra, mancuerna o suelo hacia el codo y hombro.',
    exerciseAdaptations:
      'Los apoyos progresivos en suelo/paralelas (planche, handstand) y agarres pesados estimulan el remodelado cortical del radio y cúbito.',
    boneHealthConsiderations:
      'El aumento brusco de volumen en planche o barra recta puede generar periostitis cubital ("forearm splints"); progresar volumen gradualmente.',
    referenceIds: ['ref_gray_anatomy', 'ref_kapandji_physiology'],
    confidence: 'alta',
    validationStatus: 'validated',
    pendingDataFields: [],
  },
  {
    id: 'bone_hand_carpals_metacarpals',
    anatomicalName: 'Huesos de la mano (carpo, metacarpos y falanges)',
    division: 'appendicular',
    region: 'upper_limbs',
    regionLabel: 'Miembros superiores',
    relatedJointIds: ['joint_wrist', 'joint_hand_mcp_ip'],
    mechanicalFunctions: [
      'Interfaz directa de agarre, tracción y apoyo corporal',
      'Forman arcos estructurales que distribuyen presión palmar y digital',
    ],
    relevantMuscleInsertions: [
      'Flexores y extensores extrínsecos de muñeca y dedos',
      'Musculatura intrínseca tenar, hipotenar e interóseos',
    ],
    forceTransmissionRole:
      'Transmiten tensión de agarre en peso muerto/dominadas y carga compresiva en flexiones/handstand.',
    exerciseAdaptations:
      'El agarre progresivo y la carga controlada en extensión de muñeca mejoran la tolerancia mecánica del carpo y tejidos adyacentes.',
    boneHealthConsiderations:
      'Alinear muñeca neutra en presses pesados y preparar extensión de muñeca gradualmente antes de soportes invertidos.',
    referenceIds: ['ref_gray_anatomy', 'ref_neumann_kinesiology'],
    confidence: 'alta',
    validationStatus: 'validated',
    pendingDataFields: [],
  },
  {
    id: 'bone_pelvis',
    anatomicalName: 'Pelvis (coxal: ilion, isquion y pubis)',
    division: 'appendicular',
    region: 'pelvis',
    regionLabel: 'Pelvis',
    relatedJointIds: ['joint_hip', 'joint_lumbar_spine'],
    mechanicalFunctions: [
      'Anillo óseo de transferencia de fuerzas entre la columna vertebral y los miembros inferiores',
      'Proporciona el acetábulo para la articulación de la cadera',
    ],
    relevantMuscleInsertions: [
      'Glúteo mayor, medio y menor',
      'Isquiosurales (tuberosidad isquiática)',
      'Recto femoral',
      'Aductores',
      'Recto abdominal y oblicuos',
      'Ilíaco',
    ],
    forceTransmissionRole:
      'Puente mecánico central: la inclinación pélvica anterior o posterior modifica directamente la longitud-tensión de isquios, glúteos y abdomen.',
    exerciseAdaptations:
      'Cargas de bipedestación y bisagra de cadera estimulan el trabeculado óseo del anillo pélvico y cuello femoral.',
    boneHealthConsiderations:
      'Vigilar asimetrías persistentes o dolor inguinal/púbico ante aumentos rápidos de carrera o cambios de dirección.',
    referenceIds: ['ref_gray_anatomy', 'ref_acsm_bone_health'],
    confidence: 'alta',
    validationStatus: 'validated',
    pendingDataFields: [],
  },
  {
    id: 'bone_femur',
    anatomicalName: 'Fémur',
    division: 'appendicular',
    region: 'lower_limbs',
    regionLabel: 'Miembros inferiores',
    relatedJointIds: ['joint_hip', 'joint_knee_tibiofemoral', 'joint_knee_patellofemoral'],
    mechanicalFunctions: [
      'Hueso más largo y resistente del cuerpo humano; palanca primaria de locomoción y sentadilla',
      'Su longitud relativa condiciona el brazo de momento de cadera y rodilla en sentadilla y peso muerto',
    ],
    relevantMuscleInsertions: [
      'Vastos del cuádriceps',
      'Glúteo mayor y medio',
      'Aductores',
      'Psoas ilíaco',
      'Gastrocnemio (cóndilos)',
    ],
    forceTransmissionRole:
      'Soporta elevadas cargas compresivas y flectoras en sentadilla, saltos, carrera y peso muerto.',
    exerciseAdaptations:
      'La carga axial progresiva (sentadillas, zancadas, peso muerto) y el impacto controlado son los estímulos más eficaces para preservar o aumentar la DMO del cuello femoral.',
    boneHealthConsiderations:
      'El cuello femoral es una zona clave de salud ósea a largo plazo; requiere estímulo mecánico progresivo y nutrición adecuada (proteína, calcio, vitamina D y disponibilidad energética).',
    referenceIds: ['ref_gray_anatomy', 'ref_acsm_bone_health'],
    confidence: 'alta',
    validationStatus: 'validated',
    pendingDataFields: [],
  },
  {
    id: 'bone_patella',
    anatomicalName: 'Rótula (patela)',
    division: 'appendicular',
    region: 'lower_limbs',
    regionLabel: 'Miembros inferiores',
    relatedJointIds: ['joint_knee_patellofemoral'],
    mechanicalFunctions: [
      'Hueso sesamoideo que aumenta el brazo de momento interno del cuádriceps sobre la rodilla',
      'Reduce la fricción del tendón cuadricipital sobre los cóndilos femorales',
    ],
    relevantMuscleInsertions: ['Tendón del cuádriceps', 'Tendón rotuliano'],
    forceTransmissionRole:
      'Amplifica la ventaja mecánica extensora de la rodilla; las fuerzas de compresión femororrotuliana aumentan con mayor flexión de rodilla y carga externa.',
    exerciseAdaptations:
      'El cartílago retropatelar y el hueso subcondral toleran bien cargas progresivas cuando se dosifican sin picos abruptos de volumen.',
    boneHealthConsiderations:
      'Evitar incrementos bruscos de sentadilla profunda o saltos si aparece dolor anterior de rodilla persistente.',
    referenceIds: ['ref_gray_anatomy', 'ref_neumann_kinesiology'],
    confidence: 'alta',
    validationStatus: 'validated',
    pendingDataFields: [],
  },
  {
    id: 'bone_tibia_fibula',
    anatomicalName: 'Tibia y peroné (pierna)',
    division: 'appendicular',
    region: 'lower_limbs',
    regionLabel: 'Miembros inferiores',
    relatedJointIds: ['joint_knee_tibiofemoral', 'joint_ankle_talocrural'],
    mechanicalFunctions: [
      'La tibia soporta casi toda la carga axial de la pierna; el peroné estabiliza la mortaja del tobillo y ofrece inserción muscular',
    ],
    relevantMuscleInsertions: [
      'Tendón rotuliano (tuberosidad tibial)',
      'Tibial anterior',
      'Sóleo',
      'Peroneos',
      'Isquiosurales (pata de ganso y cabeza del peroné)',
    ],
    forceTransmissionRole:
      'Transfieren las fuerzas reactivas del suelo hacia la rodilla y cadera; el ángulo tibial modula la demanda sobre cuádriceps vs cadera.',
    exerciseAdaptations:
      'El entrenamiento de fuerza y los saltos/carrera progresivos fortalecen la corteza tibial; los picos súbitos de impacto pueden producir estrés óseo tibial.',
    boneHealthConsiderations:
      'Progresar volumen de carrera y pliometría de forma gradual (no duplicar impactos de una semana a otra) para prevenir síndrome de estrés tibial.',
    referenceIds: ['ref_gray_anatomy', 'ref_acsm_bone_health'],
    confidence: 'alta',
    validationStatus: 'validated',
    pendingDataFields: [],
  },
  {
    id: 'bone_foot_tarsals_metatarsals',
    anatomicalName: 'Huesos del pie (tarso: astrágalo y calcáneo, metatarsos y falanges)',
    division: 'appendicular',
    region: 'lower_limbs',
    regionLabel: 'Miembros inferiores',
    relatedJointIds: ['joint_ankle_talocrural', 'joint_ankle_subtalar', 'joint_foot_arch_mtp'],
    mechanicalFunctions: [
      'Forman el trípode plantar (calcáneo, 1.º y 5.º metatarsiano) y los arcos longitudinal/transverso',
      'Absorben impacto al aterrizar y actúan como palanca rígida en el despegue',
    ],
    relevantMuscleInsertions: [
      'Tendón de Aquiles (calcáneo)',
      'Tibial anterior y posterior',
      'Peroneos',
      'Musculatura intrínseca plantar',
    ],
    forceTransmissionRole:
      'Base de apoyo de toda cadena cinética cerrada de pie; un trípode plantar estable mejora la alineación de rodilla y cadera.',
    exerciseAdaptations:
      'La carga progresiva de pie, elevaciones de talón y trabajo de pie corto mejoran la rigidez funcional del arco y tolerancia metatarsiana.',
    boneHealthConsiderations:
      'Evitar cambios bruscos a calzado minimalista o picos súbitos de impacto para prevenir fracturas de estrés metatarsianas.',
    referenceIds: ['ref_gray_anatomy', 'ref_kapandji_physiology'],
    confidence: 'alta',
    validationStatus: 'validated',
    pendingDataFields: [],
  },
];
