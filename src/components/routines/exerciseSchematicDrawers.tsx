import React from 'react';
import type { ExerciseSchematicPattern, Visual2DCameraView } from '../../trainingEngine/types';

export interface SchematicPoseDefinition {
  pattern: ExerciseSchematicPattern;
  layout: 'isometric' | 'two_phase';
  cameraView: Visual2DCameraView;
  primaryLabel: string;
  secondaryLabel?: string;
  alignmentCues?: string[];
  viewBoxWidth?: number;
  renderPrimary: () => React.ReactNode;
  renderSecondary?: () => React.ReactNode;
}

// Brand & anatomical palette (Alba Fitness light & dark safe)
const ORANGE = '#F04E23';
const ORANGE_SOFT = 'rgba(240, 78, 35, 0.22)';
const LIMB_BACK = '#C9411C'; // slightly deeper tone for far-side limb to prevent overlap confusion
const JOINT_FILL = '#FFF5F1';
const FLOOR_GRAY = '#94A3B8';
const EQUIP_STROKE = '#64748B';
const EQUIP_DARK = '#475569';
const CUE_TEAL = '#10B981';
const CUE_TEXT = '#64748B';

// Reusable anatomical & apparatus primitives
const Floor: React.FC<{ y?: number; x1?: number; x2?: number }> = ({ y = 114, x1 = 12, x2 = 148 }) => (
  <line x1={x1} y1={y} x2={x2} y2={y} stroke={FLOOR_GRAY} strokeWidth="2.4" strokeLinecap="round" />
);

const FloorMat: React.FC<{ y?: number; x1?: number; x2?: number }> = ({ y = 114, x1 = 14, x2 = 206 }) => (
  <>
    <line x1={x1} y1={y} x2={x2} y2={y} stroke={FLOOR_GRAY} strokeWidth="2.4" strokeLinecap="round" />
    <rect x={x1 + 8} y={y - 4} width={x2 - x1 - 16} height="4" rx="2" fill={EQUIP_STROKE} opacity="0.35" />
  </>
);

const Joint: React.FC<{ cx: number; cy: number; r?: number }> = ({ cx, cy, r = 2.6 }) => (
  <circle cx={cx} cy={cy} r={r} fill={JOINT_FILL} stroke={ORANGE} strokeWidth="1.6" />
);

const Head: React.FC<{ cx: number; cy: number; r?: number }> = ({ cx, cy, r = 7.5 }) => (
  <circle cx={cx} cy={cy} r={r} fill={ORANGE} />
);

const Limb: React.FC<{
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  width?: number;
  back?: boolean;
}> = ({ x1, y1, x2, y2, width = 4, back = false }) => (
  <line
    x1={x1}
    y1={y1}
    x2={x2}
    y2={y2}
    stroke={back ? LIMB_BACK : ORANGE}
    strokeWidth={width}
    strokeLinecap="round"
    opacity={back ? 0.58 : 1}
  />
);

const Torso: React.FC<{ x1: number; y1: number; x2: number; y2: number; width?: number }> = ({
  x1,
  y1,
  x2,
  y2,
  width = 6.2,
}) => (
  <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={ORANGE} strokeWidth={width} strokeLinecap="round" />
);

const Parallette: React.FC<{ x: number; yTop: number; yFloor?: number; width?: number }> = ({
  x,
  yTop,
  yFloor = 114,
  width = 24,
}) => (
  <g stroke={EQUIP_DARK} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" fill="none">
    <line x1={x - width / 2} y1={yTop} x2={x + width / 2} y2={yTop} strokeWidth="3.2" />
    <line x1={x - width / 2 + 3} y1={yTop} x2={x - width / 2 + 1} y2={yFloor} />
    <line x1={x + width / 2 - 3} y1={yTop} x2={x + width / 2 - 1} y2={yFloor} />
  </g>
);

const HighBar: React.FC<{ y?: number; x1?: number; x2?: number; barX?: number }> = ({
  y = 18,
  x1 = 22,
  x2 = 138,
  barX,
}) => (
  <g>
    <line x1={x1} y1={y} x2={x2} y2={y} stroke={EQUIP_DARK} strokeWidth="3.2" strokeLinecap="round" />
    {typeof barX === 'number' && <circle cx={barX} cy={y} r="3.8" fill={EQUIP_DARK} />}
  </g>
);

const RingStraps: React.FC<{ leftX: number; rightX: number; ringY: number; topY?: number }> = ({
  leftX,
  rightX,
  ringY,
  topY = 8,
}) => (
  <g stroke={EQUIP_DARK} fill="none">
    <line x1={leftX} y1={topY} x2={leftX} y2={ringY - 6} strokeWidth="2" />
    <line x1={rightX} y1={topY} x2={rightX} y2={ringY - 6} strokeWidth="2" />
    <circle cx={leftX} cy={ringY} r="6.5" strokeWidth="2.8" />
    <circle cx={rightX} cy={ringY} r="6.5" strokeWidth="2.8" />
  </g>
);

const SvgBadgeText: React.FC<{ x: number; y: number; text: string; color?: string; anchor?: 'start' | 'middle' | 'end' }> = ({
  x,
  y,
  text,
  color = CUE_TEXT,
  anchor = 'middle',
}) => (
  <text x={x} y={y} textAnchor={anchor} fill={color} fontSize="8.5" fontWeight="700" fontFamily="system-ui, sans-serif">
    {text}
  </text>
);

export const SCHEMATIC_DEFINITIONS: Record<ExerciseSchematicPattern, SchematicPoseDefinition> = {
  // ===========================================================================
  // FASE 2: L-SIT & COMPRESSION FAMILY
  // ===========================================================================
  l_sit: {
    pattern: 'l_sit',
    layout: 'isometric',
    cameraView: 'side',
    primaryLabel: 'Posición L-Sit completo (paralelas)',
    alignmentCues: [
      'Codos 100% bloqueados y hombros deprimidos',
      'Ángulo recto 90° entre tronco erguido y piernas',
      'Rodillas extendidas, puntas estiradas y talones en el aire',
    ],
    viewBoxWidth: 220,
    renderPrimary: () => (
      <>
        <Floor x1={14} x2={206} y={114} />
        {/* Parallettes */}
        <Parallette x={80} yTop={92} yFloor={114} width={28} />
        {/* Clearance zone under glutes and heels */}
        <line x1={62} y1={94} x2={172} y2={94} stroke={CUE_TEAL} strokeWidth="1" strokeDasharray="3 3" opacity="0.65" />
        {/* 90-degree L-angle guide */}
        <path d="M84 74 L94 74 L94 84" fill="none" stroke={CUE_TEAL} strokeWidth="1.5" />
        <SvgBadgeText x={105} y={71} text="90°" color={CUE_TEAL} />
        {/* Shoulder depression cue arrow */}
        <path d="M62 44 L62 56 M59 53 L62 56 L65 53" fill="none" stroke={CUE_TEAL} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        {/* Far leg & far arm subtly behind */}
        <Limb x1={82} y1={85} x2={166} y2={85} width={3.4} back />
        <Limb x1={77} y1={52} x2={77} y2={91} width={3.2} back />
        {/* Head & upright torso */}
        <Head cx={80} cy={31} r={7.5} />
        <Torso x1={80} y1={41} x2={80} y2={84} width={6.4} />
        {/* Straight locked supporting arm on parallette */}
        <Limb x1={80} y1={48} x2={80} y2={70} width={3.8} />
        <Limb x1={80} y1={70} x2={80} y2={92} width={3.5} />
        {/* Straight horizontal legs with pointed toes well off ground */}
        <Limb x1={80} y1={84} x2={128} y2={84} width={4.6} />
        <Limb x1={128} y1={84} x2={168} y2={84} width={3.8} />
        {/* Pointed foot */}
        <Limb x1={168} y1={84} x2={178} y2={86} width={2.8} />
        {/* Joints */}
        <Joint cx={80} cy={48} />
        <Joint cx={80} cy={70} r={2.2} />
        <Joint cx={80} cy={84} />
        <Joint cx={128} cy={84} r={2.3} />
        <SvgBadgeText x={148} y={107} text="Talones sin tocar suelo" color={CUE_TEAL} />
      </>
    ),
  },

  l_sit_floor: {
    pattern: 'l_sit_floor',
    layout: 'isometric',
    cameraView: 'side',
    primaryLabel: 'Posición L-Sit completo (suelo)',
    alignmentCues: [
      'Palmas firmes en el suelo con dedos abiertos',
      'Empuje máximo de hombros abajo para despegar cadera y talones',
      'Piernas rectas paralelas al suelo y puntas estiradas',
    ],
    viewBoxWidth: 220,
    renderPrimary: () => (
      <>
        <Floor x1={14} x2={206} y={114} />
        {/* Palms pressed flat on floor */}
        <line x1={74} y1={113} x2={90} y2={113} stroke={EQUIP_DARK} strokeWidth="3.2" strokeLinecap="round" />
        {/* 90-degree indicator */}
        <path d="M84 89 L93 89 L93 98" fill="none" stroke={CUE_TEAL} strokeWidth="1.5" />
        <SvgBadgeText x={104} y={86} text="90°" color={CUE_TEAL} />
        {/* Far leg */}
        <Limb x1={82} y1={100} x2={168} y2={100} width={3.4} back />
        {/* Upright torso & head */}
        <Head cx={80} cy={46} r={7.5} />
        <Torso x1={80} y1={56} x2={80} y2={99} width={6.4} />
        {/* Locked straight arms reaching directly to floor */}
        <Limb x1={80} y1={64} x2={80} y2={88} width={3.8} />
        <Limb x1={80} y1={88} x2={80} y2={112} width={3.5} />
        {/* Straight horizontal legs elevated clearly above floor */}
        <Limb x1={80} y1={99} x2={128} y2={99} width={4.6} />
        <Limb x1={128} y1={99} x2={168} y2={99} width={3.8} />
        <Limb x1={168} y1={99} x2={178} y2={101} width={2.8} />
        <Joint cx={80} cy={64} />
        <Joint cx={80} cy={88} r={2.2} />
        <Joint cx={80} cy={99} />
        <Joint cx={128} cy={99} r={2.3} />
        <SvgBadgeText x={148} y={110} text="Cadera y talones en el aire" color={CUE_TEAL} />
      </>
    ),
  },

  tuck_l_sit: {
    pattern: 'tuck_l_sit',
    layout: 'isometric',
    cameraView: 'side',
    primaryLabel: 'Tuck L-Sit (rodillas recogidas al pecho)',
    alignmentCues: [
      'Codos bloqueados y hombros empujando paralelas abajo',
      'Rodillas recogidas cerca del pecho para acortar palanca',
      'Pies juntos y despegados del suelo',
    ],
    viewBoxWidth: 220,
    renderPrimary: () => (
      <>
        <Floor x1={14} x2={206} y={114} />
        <Parallette x={96} yTop={92} yFloor={114} width={28} />
        {/* Far leg tucked */}
        <Limb x1={98} y1={82} x2={124} y2={68} width={3.4} back />
        <Limb x1={124} y1={68} x2={116} y2={96} width={3.1} back />
        {/* Head & torso */}
        <Head cx={94} cy={31} r={7.5} />
        <Torso x1={94} y1={41} x2={96} y2={82} width={6.4} />
        {/* Locked supporting arms */}
        <Limb x1={95} y1={48} x2={96} y2={70} width={3.8} />
        <Limb x1={96} y1={70} x2={96} y2={92} width={3.5} />
        {/* Tucked knees high toward chest */}
        <Limb x1={96} y1={82} x2={126} y2={66} width={4.6} />
        <Limb x1={126} y1={66} x2={118} y2={95} width={3.8} />
        <Limb x1={118} y1={95} x2={125} y2={100} width={2.8} />
        <Joint cx={95} cy={48} />
        <Joint cx={96} cy={70} r={2.2} />
        <Joint cx={96} cy={82} />
        <Joint cx={126} cy={66} r={2.3} />
        <SvgBadgeText x={156} y={70} text="Rodillas al pecho" color={CUE_TEAL} />
      </>
    ),
  },

  one_leg_l_sit: {
    pattern: 'one_leg_l_sit',
    layout: 'isometric',
    cameraView: 'side',
    primaryLabel: 'L-Sit a una pierna (progresión intermedia)',
    alignmentCues: [
      'Una pierna totalmente extendida en horizontal',
      'La otra rodilla recogida cerca del pecho',
      'Brazos bloqueados y hombros deprimidos',
    ],
    viewBoxWidth: 220,
    renderPrimary: () => (
      <>
        <Floor x1={14} x2={206} y={114} />
        <Parallette x={82} yTop={92} yFloor={114} width={28} />
        {/* Back leg tucked */}
        <Limb x1={82} y1={83} x2={112} y2={67} width={3.8} back />
        <Limb x1={112} y1={67} x2={104} y2={94} width={3.3} back />
        {/* Head & torso */}
        <Head cx={82} cy={31} r={7.5} />
        <Torso x1={82} y1={41} x2={82} y2={84} width={6.4} />
        {/* Locked supporting arms */}
        <Limb x1={82} y1={48} x2={82} y2={92} width={3.8} />
        {/* Front leg fully straight horizontal */}
        <Limb x1={82} y1={84} x2={130} y2={84} width={4.6} />
        <Limb x1={130} y1={84} x2={170} y2={84} width={3.8} />
        <Limb x1={170} y1={84} x2={179} y2={86} width={2.8} />
        <Joint cx={82} cy={48} />
        <Joint cx={82} cy={84} />
        <Joint cx={130} cy={84} r={2.3} />
        <SvgBadgeText x={152} y={74} text="1 extendida · 1 recogida" color={CUE_TEAL} />
      </>
    ),
  },

  v_sit: {
    pattern: 'v_sit',
    layout: 'isometric',
    cameraView: 'side',
    primaryLabel: 'Posición V-Sit (flexión de cadera > 90°)',
    alignmentCues: [
      'Cadera empujada hacia adelante y tronco inclinado atrás',
      'Piernas rectas elevadas muy por encima de la horizontal (forma de V)',
      'Hombros en extensión activa con codos 100% bloqueados',
    ],
    viewBoxWidth: 220,
    renderPrimary: () => (
      <>
        <Floor x1={14} x2={206} y={114} />
        <Parallette x={94} yTop={92} yFloor={114} width={28} />
        {/* V angle guide */}
        <path d="M98 71 Q108 66 112 76" fill="none" stroke={CUE_TEAL} strokeWidth="1.5" />
        <SvgBadgeText x={110} y={56} text="< 60° (V)" color={CUE_TEAL} />
        {/* Far leg */}
        <Limb x1={104} y1={86} x2={156} y2={33} width={3.4} back />
        {/* Torso leaned slightly back behind hands, hips pushed forward */}
        <Head cx={74} cy={38} r={7.5} />
        <Torso x1={79} y1={48} x2={102} y2={86} width={6.4} />
        {/* Locked supporting arms angled slightly forward to parallettes */}
        <Limb x1={84} y1={55} x2={94} y2={92} width={3.8} />
        {/* Straight legs elevated steeply (> 45° above horizontal) */}
        <Limb x1={102} y1={86} x2={132} y2={58} width={4.6} />
        <Limb x1={132} y1={58} x2={158} y2={33} width={3.8} />
        <Limb x1={158} y1={33} x2={165} y2={26} width={2.8} />
        <Joint cx={84} cy={55} />
        <Joint cx={102} cy={86} />
        <Joint cx={132} cy={58} r={2.3} />
        <SvgBadgeText x={165} y={107} text="Piernas altas en V" color={CUE_TEAL} />
      </>
    ),
  },

  seated_compression: {
    pattern: 'seated_compression',
    layout: 'two_phase',
    cameraView: 'side',
    primaryLabel: 'Sentado en pica',
    secondaryLabel: 'Elevación activa',
    renderPrimary: () => (
      <>
        <Floor />
        {/* Glutes ON the floor, legs resting on floor, hands forward */}
        <Head cx={42} cy={58} r={7} />
        <Torso x1={46} y1={68} x2={52} y2={108} width={5.8} />
        <Limb x1={49} y1={76} x2={86} y2={112} width={3.5} />
        <Limb x1={52} y1={108} x2={132} y2={111} width={4.2} />
        <Joint cx={52} cy={108} />
        <Joint cx={94} cy={110} r={2} />
        <SvgBadgeText x={78} y={126} text="Glúteos apoyados" color={CUE_TEXT} />
      </>
    ),
    renderSecondary: () => (
      <>
        <Floor />
        {/* Glutes stay ON floor, torso leans forward, straight legs actively lifted */}
        <Head cx={60} cy={62} r={7} />
        <Torso x1={62} y1={72} x2={52} y2={108} width={5.8} />
        <Limb x1={59} y1={79} x2={92} y2={112} width={3.5} />
        <Limb x1={52} y1={108} x2={94} y2={95} width={4.2} />
        <Limb x1={94} y1={95} x2={132} y2={84} width={3.6} />
        {/* Upward lift cue arrow */}
        <path d="M126 104 L126 90 M123 93 L126 90 L129 93" fill="none" stroke={CUE_TEAL} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        <Joint cx={52} cy={108} />
        <Joint cx={94} cy={95} r={2} />
        <SvgBadgeText x={84} y={126} text="Compresión activa" color={CUE_TEAL} />
      </>
    ),
  },

  // ===========================================================================
  // FASE 3: HOLLOW BODY & SUPINE CORE FAMILY
  // ===========================================================================
  hollow_hold: {
    pattern: 'hollow_hold',
    layout: 'isometric',
    cameraView: 'side',
    primaryLabel: 'Hollow Body Hold completo (supino)',
    alignmentCues: [
      'Tumbado boca arriba con zona lumbar pegada al suelo',
      'Escápulas y hombros elevados, brazos extendidos sobre cabeza',
      'Piernas rectas elevadas sin tocar suelo formando curva hueca',
    ],
    viewBoxWidth: 220,
    renderPrimary: () => (
      <>
        <FloorMat x1={12} x2={208} y={114} />
        {/* Highlighted lumbar-to-floor contact zone */}
        <rect x="86" y="106" width="38" height="6" rx="3" fill={CUE_TEAL} opacity="0.35" />
        <line x1="88" y1="109" x2="122" y2="109" stroke={CUE_TEAL} strokeWidth="2.5" strokeLinecap="round" />
        <SvgBadgeText x={105} y={126} text="Lumbar pegada al suelo" color={CUE_TEAL} />
        {/* Far arm overhead & far leg lifted */}
        <Limb x1={74} y1={93} x2={28} y2={76} width={3.1} back />
        <Limb x1={124} y1={104} x2={192} y2={83} width={3.4} back />
        {/* Curved hollow torso (supine, scapulae lifted, lumbar pressed down, pelvis tilted) */}
        <path
          d="M72 92 Q98 109 124 103"
          fill="none"
          stroke={ORANGE}
          strokeWidth="6.4"
          strokeLinecap="round"
        />
        {/* Head lifted off floor looking toward toes */}
        <Head cx={60} cy={83} r={7.2} />
        {/* Straight arms extended overhead past ears */}
        <Limb x1={72} y1={91} x2={50} y2={82} width={3.6} />
        <Limb x1={50} y1={82} x2={26} y2={73} width={3.3} />
        {/* Straight legs lifted off floor with pointed toes */}
        <Limb x1={124} y1={103} x2={160} y2={92} width={4.6} />
        <Limb x1={160} y1={92} x2={192} y2={82} width={3.8} />
        <Limb x1={192} y1={82} x2={201} y2={79} width={2.8} />
        {/* Joints */}
        <Joint cx={72} cy={91} />
        <Joint cx={124} cy={103} />
        <Joint cx={160} cy={92} r={2.2} />
        {/* Clearance indicators */}
        <SvgBadgeText x={44} y={62} text="Escápulas arriba" color={CUE_TEXT} />
        <SvgBadgeText x={178} y={68} text="Talones en el aire" color={CUE_TEXT} />
      </>
    ),
  },

  hollow_hold_arms_side: {
    pattern: 'hollow_hold_arms_side',
    layout: 'isometric',
    cameraView: 'side',
    primaryLabel: 'Hollow Body Hold (brazos junto al cuerpo)',
    alignmentCues: [
      'Lumbar pegada al suelo en retroversión pélvica',
      'Brazos extendidos hacia los pies para reducir palanca',
      'Escápulas y piernas rectas elevadas del suelo',
    ],
    viewBoxWidth: 220,
    renderPrimary: () => (
      <>
        <FloorMat x1={12} x2={208} y={114} />
        <line x1="84" y1="109" x2="118" y2="109" stroke={CUE_TEAL} strokeWidth="2.5" strokeLinecap="round" />
        <SvgBadgeText x={102} y={126} text="Lumbar pegada" color={CUE_TEAL} />
        <path d="M68 90 Q96 109 122 103" fill="none" stroke={ORANGE} strokeWidth="6.4" strokeLinecap="round" />
        <Head cx={56} cy={81} r={7.2} />
        {/* Arms reaching forward along sides toward feet */}
        <Limb x1={70} y1={90} x2={114} y2={88} width={3.6} />
        {/* Straight lifted legs */}
        <Limb x1={122} y1={103} x2={160} y2={90} width={4.6} />
        <Limb x1={160} y1={90} x2={192} y2={79} width={3.8} />
        <Limb x1={192} y1={79} x2={200} y2={76} width={2.8} />
        <Joint cx={70} cy={90} />
        <Joint cx={122} cy={103} />
        <Joint cx={160} cy={90} r={2.2} />
      </>
    ),
  },

  tuck_hollow_hold: {
    pattern: 'tuck_hollow_hold',
    layout: 'isometric',
    cameraView: 'side',
    primaryLabel: 'Tuck Hollow Hold (regresión rodillas recogidas)',
    alignmentCues: [
      'Lumbar firmemente pegada al suelo sin hueco',
      'Rodillas flexionadas sobre cadera y escápulas despegadas',
      'Brazos extendidos hacia adelante manteniendo costillas cerradas',
    ],
    viewBoxWidth: 220,
    renderPrimary: () => (
      <>
        <FloorMat x1={12} x2={208} y={114} />
        <line x1="86" y1="109" x2="124" y2="109" stroke={CUE_TEAL} strokeWidth="2.5" strokeLinecap="round" />
        <SvgBadgeText x={105} y={126} text="Lumbar pegada · Palanca corta" color={CUE_TEAL} />
        <path d="M72 90 Q100 109 126 103" fill="none" stroke={ORANGE} strokeWidth="6.4" strokeLinecap="round" />
        <Head cx={60} cy={80} r={7.2} />
        {/* Arms forward */}
        <Limb x1={74} y1={90} x2={116} y2={82} width={3.6} />
        {/* Knees tucked at ~90 deg */}
        <Limb x1={126} y1={103} x2={122} y2={68} width={4.6} />
        <Limb x1={122} y1={68} x2={158} y2={68} width={3.8} />
        <Joint cx={74} cy={90} />
        <Joint cx={126} cy={103} />
        <Joint cx={122} cy={68} r={2.2} />
      </>
    ),
  },

  one_leg_hollow_hold: {
    pattern: 'one_leg_hollow_hold',
    layout: 'isometric',
    cameraView: 'side',
    primaryLabel: 'Hollow Hold a una pierna',
    alignmentCues: [
      'Lumbar pegada al suelo durante todo el hold',
      'Una rodilla recogida y la otra pierna extendida elevada',
      'Escápulas despegadas y costillas cerradas',
    ],
    viewBoxWidth: 220,
    renderPrimary: () => (
      <>
        <FloorMat x1={12} x2={208} y={114} />
        <line x1="84" y1="109" x2="120" y2="109" stroke={CUE_TEAL} strokeWidth="2.5" strokeLinecap="round" />
        <SvgBadgeText x={102} y={126} text="Lumbar pegada" color={CUE_TEAL} />
        {/* Tucked back leg */}
        <Limb x1={122} y1={103} x2={118} y2={70} width={3.8} back />
        <Limb x1={118} y1={70} x2={150} y2={70} width={3.2} back />
        <path d="M70 90 Q96 109 122 103" fill="none" stroke={ORANGE} strokeWidth="6.4" strokeLinecap="round" />
        <Head cx={58} cy={81} r={7.2} />
        <Limb x1={72} y1={90} x2={34} y2={76} width={3.5} />
        {/* Extended front leg */}
        <Limb x1={122} y1={103} x2={160} y2={90} width={4.6} />
        <Limb x1={160} y1={90} x2={192} y2={80} width={3.8} />
        <Joint cx={72} cy={90} />
        <Joint cx={122} cy={103} />
        <Joint cx={160} cy={90} r={2.2} />
      </>
    ),
  },

  hollow_rocks: {
    pattern: 'hollow_rocks',
    layout: 'two_phase',
    cameraView: 'side',
    primaryLabel: 'Balanceo atrás',
    secondaryLabel: 'Balanceo al frente',
    renderPrimary: () => (
      <>
        <Floor y={114} />
        {/* Curved body rocked back onto upper lumbar/scapulae, legs higher */}
        <path d="M52 104 Q76 112 96 100" fill="none" stroke={ORANGE} strokeWidth="5.8" strokeLinecap="round" />
        <Head cx={41} cy={98} r={6.6} />
        <Limb x1={52} y1={103} x2={22} y2={98} width={3.2} />
        <Limb x1={96} y1={100} x2={138} y2={68} width={4} />
        {/* Curved rocking motion arrow */}
        <path d="M62 122 Q80 128 98 122" fill="none" stroke={CUE_TEAL} strokeWidth="1.6" />
        <path d="M65 120 L60 122 L65 125" fill="none" stroke={CUE_TEAL} strokeWidth="1.5" />
        <Joint cx={96} cy={100} />
      </>
    ),
    renderSecondary: () => (
      <>
        <Floor y={114} />
        {/* Curved body rocked forward onto sacrum/glutes, shoulders higher, legs lower */}
        <path d="M52 84 Q78 106 104 108" fill="none" stroke={ORANGE} strokeWidth="5.8" strokeLinecap="round" />
        <Head cx={42} cy={74} r={6.6} />
        <Limb x1={52} y1={84} x2={26} y2={62} width={3.2} />
        <Limb x1={104} y1={108} x2={146} y2={100} width={4} />
        <path d="M62 122 Q80 128 98 122" fill="none" stroke={CUE_TEAL} strokeWidth="1.6" />
        <path d="M95 120 L100 122 L95 125" fill="none" stroke={CUE_TEAL} strokeWidth="1.5" />
        <Joint cx={104} cy={108} />
      </>
    ),
  },

  dragon_flag: {
    pattern: 'dragon_flag',
    layout: 'two_phase',
    cameraView: 'side',
    primaryLabel: 'Extensión alta',
    secondaryLabel: 'Descenso en bloque',
    renderPrimary: () => (
      <>
        <Floor y={114} />
        {/* Bench */}
        <rect x="26" y="92" width="104" height="7" rx="3" fill={EQUIP_DARK} />
        <line x1="36" y1="99" x2="36" y2="114" stroke={EQUIP_STROKE} strokeWidth="3" />
        <line x1="120" y1="99" x2="120" y2="114" stroke={EQUIP_STROKE} strokeWidth="3" />
        {/* Hands gripping top edge of bench behind head */}
        <Head cx={42} cy={83} r={6.5} />
        <Limb x1={54} y1={88} x2={28} y2={92} width={3.4} />
        {/* Rigid body pivoted steeply from upper back/shoulders */}
        <Torso x1={56} y1={89} x2={76} y2={52} width={5.8} />
        <Limb x1={76} y1={52} x2={98} y2={18} width={4.2} />
        <Joint cx={56} cy={89} />
        <Joint cx={76} cy={52} />
      </>
    ),
    renderSecondary: () => (
      <>
        <Floor y={114} />
        <rect x="26" y="92" width="104" height="7" rx="3" fill={EQUIP_DARK} />
        <line x1="36" y1="99" x2="36" y2="114" stroke={EQUIP_STROKE} strokeWidth="3" />
        <line x1="120" y1="99" x2="120" y2="114" stroke={EQUIP_STROKE} strokeWidth="3" />
        {/* Upper back pivot on bench, straight rigid line lowered to ~30° without hip pike */}
        <Head cx={42} cy={83} r={6.5} />
        <Limb x1={54} y1={88} x2={28} y2={92} width={3.4} />
        <Torso x1={56} y1={89} x2={96} y2={70} width={5.8} />
        <Limb x1={96} y1={70} x2={140} y2={49} width={4.2} />
        <line x1={56} y1={89} x2={140} y2={49} stroke={CUE_TEAL} strokeWidth="1" strokeDasharray="3 3" />
        <Joint cx={56} cy={89} />
        <Joint cx={96} cy={70} />
      </>
    ),
  },

  // ===========================================================================
  // FASE 4: CALISTHENICS & GYMNASTICS SPECIALIZED PATTERNS
  // ===========================================================================
  planche_lean: {
    pattern: 'planche_lean',
    layout: 'isometric',
    cameraView: 'side',
    primaryLabel: 'Planche Lean (hombros adelantados)',
    alignmentCues: [
      'Hombros claramente por delante de las muñecas',
      'Codos 100% bloqueados y escápulas en protracción',
      'Cuerpo compacto en hollow con puntas de pies apoyadas',
    ],
    viewBoxWidth: 220,
    renderPrimary: () => (
      <>
        <Floor x1={14} x2={206} y={114} />
        {/* Vertical plumb line showing shoulders ahead of wrists */}
        <line x1="126" y1="54" x2="126" y2="114" stroke={CUE_TEAL} strokeWidth="1.2" strokeDasharray="3 3" />
        <line x1="150" y1="68" x2="150" y2="114" stroke={ORANGE_SOFT} strokeWidth="2" />
        <SvgBadgeText x={144} y={48} text="Inclinación adelante" color={CUE_TEAL} />
        {/* Feet on floor, straight protracted body */}
        <Head cx={168} cy={66} r={7.2} />
        <Torso x1={152} y1={72} x2={96} y2={88} width={6.2} />
        <Limb x1={96} y1={88} x2={38} y2={112} width={4.2} />
        {/* Straight locked arms angled backward from forward shoulders to hands */}
        <Limb x1={150} y1={74} x2={126} y2={112} width={3.8} />
        <Joint cx={150} cy={74} />
        <Joint cx={138} cy={93} r={2.2} />
        <Joint cx={96} cy={88} />
      </>
    ),
  },

  tuck_planche: {
    pattern: 'tuck_planche',
    layout: 'isometric',
    cameraView: 'side',
    primaryLabel: 'Tuck Planche (suspensión agrupada)',
    alignmentCues: [
      'Cuerpo completamente suspendido sin apoyar pies',
      'Caderas alineadas a la altura de los hombros',
      'Codos bloqueados y protracción escapular firme',
    ],
    viewBoxWidth: 220,
    renderPrimary: () => (
      <>
        <Floor x1={14} x2={206} y={114} />
        <Parallette x={118} yTop={92} yFloor={114} width={28} />
        {/* Horizontal alignment line shoulders to hips */}
        <line x1="68" y1="52" x2="156" y2="52" stroke={CUE_TEAL} strokeWidth="1.2" strokeDasharray="3 3" />
        <Head cx={156} cy={51} r={7.2} />
        {/* Rounded/protracted upper back horizontal */}
        <path d="M142 53 Q114 45 84 55" fill="none" stroke={ORANGE} strokeWidth="6.4" strokeLinecap="round" />
        {/* Locked arms angled slightly from forward shoulders down to parallettes */}
        <Limb x1={140} y1={55} x2={118} y2={92} width={3.8} />
        {/* Knees tucked tightly under chest, feet off ground */}
        <Limb x1={84} y1={55} x2={98} y2={78} width={4.4} />
        <Limb x1={98} y1={78} x2={76} y2={88} width={3.6} />
        <Joint cx={140} cy={55} />
        <Joint cx={129} cy={73} r={2.2} />
        <Joint cx={84} cy={55} />
        <SvgBadgeText x={110} y={40} text="Cadera a altura de hombros" color={CUE_TEAL} />
      </>
    ),
  },

  planche: {
    pattern: 'planche',
    layout: 'isometric',
    cameraView: 'side',
    primaryLabel: 'Straddle / Full Planche horizontal',
    alignmentCues: [
      'Línea horizontal completa hombros-cadera-tobillos en el aire',
      'Hombros muy adelantados sobre apoyo con codos 100% rectos',
      'Escápulas protruidas y glúteos activos',
    ],
    viewBoxWidth: 220,
    renderPrimary: () => (
      <>
        <Floor x1={14} x2={206} y={114} />
        <Parallette x={122} yTop={92} yFloor={114} width={28} />
        <line x1="24" y1="56" x2="188" y2="56" stroke={CUE_TEAL} strokeWidth="1.2" strokeDasharray="3 3" />
        <Head cx={176} cy={54} r={7.2} />
        {/* Full horizontal body suspended above parallettes */}
        <Torso x1={160} y1={56} x2={106} y2={56} width={6.4} />
        <Limb x1={106} y1={56} x2={34} y2={56} width={4.4} />
        <Limb x1={34} y1={56} x2={24} y2={58} width={3} />
        {/* Straight locked arms leaning sharply forward */}
        <Limb x1={154} y1={57} x2={122} y2={92} width={3.8} />
        <Joint cx={154} cy={57} />
        <Joint cx={138} cy={74} r={2.2} />
        <Joint cx={106} cy={56} />
        <SvgBadgeText x={110} y={42} text="Línea horizontal · Brazos rectos" color={CUE_TEAL} />
      </>
    ),
  },

  tuck_front_lever: {
    pattern: 'tuck_front_lever',
    layout: 'isometric',
    cameraView: 'side',
    primaryLabel: 'Tuck Front Lever (espalda horizontal)',
    alignmentCues: [
      'Colgado de barra con brazos 100% extendidos',
      'Espalda paralela al suelo boca arriba (supino)',
      'Rodillas recogidas al pecho con escápulas deprimidas',
    ],
    viewBoxWidth: 220,
    renderPrimary: () => (
      <>
        <HighBar y={20} x1={36} x2={184} barX={124} />
        <line x1="60" y1="80" x2="170" y2="80" stroke={CUE_TEAL} strokeWidth="1.2" strokeDasharray="3 3" />
        {/* Straight arms from bar down to shoulders */}
        <Limb x1={124} y1={20} x2={144} y2={78} width={3.8} />
        {/* Horizontal supine torso */}
        <Head cx={162} cy={78} r={7.2} />
        <Torso x1={146} y1={80} x2={92} y2={80} width={6.4} />
        {/* Tucked knees over chest */}
        <Limb x1={92} y1={80} x2={106} y2={56} width={4.4} />
        <Limb x1={106} y1={56} x2={82} y2={58} width={3.6} />
        <Joint cx={144} cy={78} />
        <Joint cx={134} cy={49} r={2.2} />
        <Joint cx={92} cy={80} />
        <SvgBadgeText x={110} y={104} text="Espalda horizontal · Codos rectos" color={CUE_TEAL} />
      </>
    ),
  },

  front_lever: {
    pattern: 'front_lever',
    layout: 'isometric',
    cameraView: 'side',
    primaryLabel: 'Front Lever horizontal (supino)',
    alignmentCues: [
      'Cuerpo horizontal boca arriba suspendido de barra/anillas',
      'Brazos 100% rectos empujando la barra hacia la cadera',
      'Hombros, cadera y tobillos alineados sin doblar codos',
    ],
    viewBoxWidth: 220,
    renderPrimary: () => (
      <>
        <HighBar y={20} x1={36} x2={184} barX={122} />
        <line x1="22" y1="80" x2="196" y2="80" stroke={CUE_TEAL} strokeWidth="1.2" strokeDasharray="3 3" />
        {/* Locked straight arms from bar down to shoulders */}
        <Limb x1={122} y1={20} x2={156} y2={79} width={3.8} />
        {/* Supine horizontal body (chest facing UP toward bar) */}
        <Head cx={176} cy={78} r={7.2} />
        <Torso x1={158} y1={80} x2={104} y2={80} width={6.4} />
        <Limb x1={104} y1={80} x2={34} y2={80} width={4.4} />
        <Limb x1={34} y1={80} x2={24} y2={78} width={3} />
        <Joint cx={156} cy={79} />
        <Joint cx={139} cy={50} r={2.2} />
        <Joint cx={104} cy={80} />
        <SvgBadgeText x={110} y={104} text="Boca arriba · Suspensión horizontal" color={CUE_TEAL} />
      </>
    ),
  },

  back_lever: {
    pattern: 'back_lever',
    layout: 'isometric',
    cameraView: 'side',
    primaryLabel: 'Back Lever horizontal (prono)',
    alignmentCues: [
      'Cuerpo horizontal boca abajo suspendido por detrás de los brazos',
      'Hombros en extensión posterior controlada y codos rectos',
      'Retroversión pélvica suave para proteger lumbar',
    ],
    viewBoxWidth: 220,
    renderPrimary: () => (
      <>
        <HighBar y={20} x1={36} x2={184} barX={102} />
        <line x1="22" y1="80" x2="196" y2="80" stroke={CUE_TEAL} strokeWidth="1.2" strokeDasharray="3 3" />
        {/* Arms extending behind back from shoulders up to bar */}
        <Limb x1={102} y1={20} x2={146} y2={78} width={3.8} />
        {/* Prone horizontal body (chest facing DOWN toward floor) */}
        <Head cx={166} cy={83} r={7.2} />
        <Torso x1={148} y1={79} x2={96} y2={79} width={6.4} />
        <Limb x1={96} y1={79} x2={30} y2={79} width={4.4} />
        <Limb x1={30} y1={79} x2={22} y2={82} width={3} />
        {/* Downward chest orientation cue */}
        <path d="M120 88 L120 96 M117 93 L120 96 L123 93" fill="none" stroke={CUE_TEAL} strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        <Joint cx={146} cy={78} />
        <Joint cx={124} cy={49} r={2.2} />
        <Joint cx={96} cy={79} />
        <SvgBadgeText x={110} y={109} text="Boca abajo · Brazos por detrás" color={CUE_TEAL} />
      </>
    ),
  },

  muscle_up: {
    pattern: 'muscle_up',
    layout: 'two_phase',
    cameraView: 'side',
    primaryLabel: '1. Tirón explosivo en C',
    secondaryLabel: '2. Transición y bloqueo',
    renderPrimary: () => (
      <>
        <HighBar y={42} x1={26} x2={134} barX={82} />
        {/* Curved C-pull path around bar */}
        <path d="M62 84 Q56 54 74 44" fill="none" stroke={CUE_TEAL} strokeWidth="1.5" strokeDasharray="3 2" />
        <Head cx={66} cy={52} r={6.6} />
        <Torso x1={68} y1={62} x2={72} y2={92} width={5.6} />
        {/* Explosive high pull toward sternum */}
        <Limb x1={68} y1={64} x2={54} y2={72} width={3.4} />
        <Limb x1={54} y1={72} x2={82} y2={42} width={3.4} />
        <Limb x1={72} y1={92} x2={86} y2={122} width={4} />
        <Joint cx={68} cy={64} />
        <Joint cx={72} cy={92} />
      </>
    ),
    renderSecondary: () => (
      <>
        <HighBar y={74} x1={26} x2={134} barX={82} />
        {/* Locked out dip support ABOVE the bar */}
        <Head cx={80} cy={22} r={6.6} />
        <Torso x1={80} y1={31} x2={82} y2={68} width={5.6} />
        <Limb x1={80} y1={37} x2={82} y2={74} width={3.5} />
        <Limb x1={82} y1={68} x2={80} y2={116} width={4} />
        <Joint cx={80} cy={37} />
        <Joint cx={82} cy={68} />
      </>
    ),
  },

  ring_support: {
    pattern: 'ring_support',
    layout: 'isometric',
    cameraView: 'front',
    primaryLabel: 'Soporte en Anillas (vista frontal)',
    alignmentCues: [
      'Codos 100% bloqueados y anillas pegadas a las caderas',
      'Hombros deprimidos lejos de las orejas',
      'Cuerpo recto y estable sin balanceo (RTO progresivo)',
    ],
    viewBoxWidth: 220,
    renderPrimary: () => (
      <>
        <RingStraps leftX={84} rightX={136} ringY={74} topY={8} />
        {/* Front view vertical body supported on rings */}
        <Head cx={110} cy={26} r={7.5} />
        {/* Shoulders bar & vertical torso */}
        <line x1={94} y1={41} x2={126} y2={41} stroke={ORANGE} strokeWidth="5.2" strokeLinecap="round" />
        <Torso x1={110} y1={41} x2={110} y2={76} width={8} />
        {/* Straight locked arms pressing down into both rings */}
        <Limb x1={94} y1={41} x2={84} y2={74} width={3.6} />
        <Limb x1={126} y1={41} x2={136} y2={74} width={3.6} />
        {/* Straight legs together */}
        <Limb x1={106} y1={76} x2={106} y2={116} width={4} />
        <Limb x1={114} y1={76} x2={114} y2={116} width={4} />
        {/* Depression arrows */}
        <path d="M62 34 L62 48 M59 45 L62 48 L65 45" fill="none" stroke={CUE_TEAL} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M158 34 L158 48 M155 45 L158 48 L161 45" fill="none" stroke={CUE_TEAL} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        <Joint cx={94} cy={41} r={2.3} />
        <Joint cx={126} cy={41} r={2.3} />
        <SvgBadgeText x={110} y={128} text="Brazos rectos · Anillas junto al tronco" color={CUE_TEAL} />
      </>
    ),
  },

  pike_pushup: {
    pattern: 'pike_pushup',
    layout: 'two_phase',
    cameraView: 'side',
    primaryLabel: 'V invertida (pica)',
    secondaryLabel: 'Descenso en trípode',
    renderPrimary: () => (
      <>
        <Floor />
        {/* Inverted V: hands on floor right, hips high apex, feet on floor left */}
        <Head cx={102} cy={78} r={6.8} />
        <Torso x1={94} y1={68} x2={74} y2={38} width={5.8} />
        {/* Straight arms to hands */}
        <Limb x1={94} y1={68} x2={114} y2={112} width={3.6} />
        {/* Straight legs down to toes */}
        <Limb x1={74} y1={38} x2={34} y2={112} width={4.2} />
        <Joint cx={74} cy={38} />
        <Joint cx={94} cy={68} />
      </>
    ),
    renderSecondary: () => (
      <>
        <Floor />
        {/* Crown of head lowers FORWARD of hands (tripod), elbows bent back */}
        <Head cx={124} cy={104} r={6.8} />
        <Torso x1={112} y1={94} x2={76} y2={52} width={5.8} />
        {/* Forearm vertical, elbow bent behind */}
        <Limb x1={112} y1={94} x2={104} y2={82} width={3.6} />
        <Limb x1={104} y1={82} x2={106} y2={112} width={3.6} />
        <Limb x1={76} y1={52} x2={34} y2={112} width={4.2} />
        <Joint cx={76} cy={52} />
        <Joint cx={104} cy={82} r={2.2} />
        <SvgBadgeText x={122} y={126} text="Cabeza delante" color={CUE_TEAL} />
      </>
    ),
  },

  active_hang: {
    pattern: 'active_hang',
    layout: 'two_phase',
    cameraView: 'side',
    primaryLabel: 'Cuelgue pasivo',
    secondaryLabel: 'Depresión escapular',
    renderPrimary: () => (
      <>
        <HighBar y={16} />
        {/* Arms straight, shoulders elevated near ears */}
        <Limb x1={80} y1={16} x2={80} y2={52} width={3.6} />
        <Head cx={80} cy={49} r={6.8} />
        <Torso x1={80} y1={56} x2={80} y2={92} width={5.8} />
        <Limb x1={80} y1={92} x2={80} y2={122} width={4} />
        <Joint cx={80} cy={54} />
      </>
    ),
    renderSecondary: () => (
      <>
        <HighBar y={16} />
        {/* Elbows stay 100% straight, shoulders depressed down and head rises clear */}
        <Limb x1={80} y1={16} x2={80} y2={48} width={3.6} />
        <Head cx={80} cy={38} r={6.8} />
        <Torso x1={80} y1={48} x2={80} y2={84} width={5.8} />
        <Limb x1={80} y1={84} x2={82} y2={114} width={4} />
        <path d="M56 54 L56 42 M53 45 L56 42 L59 45" fill="none" stroke={CUE_TEAL} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        <Joint cx={80} cy={48} />
        <SvgBadgeText x={80} y={126} text="Codos rectos" color={CUE_TEAL} />
      </>
    ),
  },

  tap_swing: {
    pattern: 'tap_swing',
    layout: 'two_phase',
    cameraView: 'side',
    primaryLabel: 'Fase atrás (Arch)',
    secondaryLabel: 'Tap al frente (Hollow)',
    renderPrimary: () => (
      <>
        <HighBar y={16} barX={80} />
        {/* Straight arms, body arched slightly behind vertical */}
        <Limb x1={80} y1={16} x2={68} y2={52} width={3.5} />
        <Head cx={72} cy={44} r={6.5} />
        <path d="M68 52 Q66 74 52 94" fill="none" stroke={ORANGE} strokeWidth="5.6" strokeLinecap="round" />
        <Limb x1={52} y1={94} x2={34} y2={116} width={4} />
        <Joint cx={68} cy={52} />
      </>
    ),
    renderSecondary: () => (
      <>
        <HighBar y={16} barX={80} />
        {/* Straight arms, hollow snap forward */}
        <Limb x1={80} y1={16} x2={92} y2={52} width={3.5} />
        <Head cx={88} cy={44} r={6.5} />
        <path d="M92 52 Q94 74 108 92" fill="none" stroke={ORANGE} strokeWidth="5.6" strokeLinecap="round" />
        <Limb x1={108} y1={92} x2={132} y2={106} width={4} />
        <path d="M74 114 Q102 118 124 110" fill="none" stroke={CUE_TEAL} strokeWidth="1.5" />
        <Joint cx={92} cy={52} />
      </>
    ),
  },

  pommel_support: {
    pattern: 'pommel_support',
    layout: 'two_phase',
    cameraView: 'front',
    primaryLabel: 'Soporte centrado',
    secondaryLabel: 'Traslado lateral',
    renderPrimary: () => (
      <>
        <Floor />
        {/* Pommel horse / support block */}
        <rect x="44" y="88" width="72" height="14" rx="5" fill={EQUIP_DARK} />
        <line x1="56" y1="102" x2="56" y2="114" stroke={EQUIP_STROKE} strokeWidth="3" />
        <line x1="104" y1="102" x2="104" y2="114" stroke={EQUIP_STROKE} strokeWidth="3" />
        <Head cx={80} cy={28} r={6.8} />
        <line x1="64" y1="42" x2="96" y2="42" stroke={ORANGE} strokeWidth="5" strokeLinecap="round" />
        <Torso x1={80} y1={42} x2={80} y2={76} width={6.8} />
        <Limb x1={64} y1={42} x2={60} y2={88} width={3.5} />
        <Limb x1={96} y1={42} x2={100} y2={88} width={3.5} />
        <Joint cx={64} cy={42} r={2} />
        <Joint cx={96} cy={42} r={2} />
      </>
    ),
    renderSecondary: () => (
      <>
        <Floor />
        <rect x="44" y="88" width="72" height="14" rx="5" fill={EQUIP_DARK} />
        <line x1="56" y1="102" x2="56" y2="114" stroke={EQUIP_STROKE} strokeWidth="3" />
        <line x1="104" y1="102" x2="104" y2="114" stroke={EQUIP_STROKE} strokeWidth="3" />
        {/* Weight shifted over left arm, right hand lifted briefly */}
        <Head cx={66} cy={28} r={6.8} />
        <line x1="52" y1="42" x2="84" y2="42" stroke={ORANGE} strokeWidth="5" strokeLinecap="round" />
        <Torso x1={68} y1={42} x2={74} y2={76} width={6.8} />
        <Limb x1={54} y1={42} x2={58} y2={88} width={3.6} />
        <Limb x1={84} y1={42} x2={102} y2={70} width={3.4} />
        <path d="M84 22 L68 22 M71 19 L68 22 L71 25" fill="none" stroke={CUE_TEAL} strokeWidth="1.5" strokeLinecap="round" />
        <Joint cx={54} cy={42} r={2} />
      </>
    ),
  },

  wrist_prep: {
    pattern: 'wrist_prep',
    layout: 'two_phase',
    cameraView: 'side',
    primaryLabel: 'Cuadrupedia neutra',
    secondaryLabel: 'Inclinación controlada',
    renderPrimary: () => (
      <>
        <Floor />
        {/* Quadruped knees on floor, arms straight vertical over wrists */}
        <Head cx={112} cy={62} r={6.5} />
        <Torso x1={102} y1={70} x2={56} y2={72} width={5.6} />
        <Limb x1={102} y1={70} x2={102} y2={112} width={3.5} />
        <Limb x1={56} y1={72} x2={56} y2={112} width={4} />
        <Limb x1={56} y1={112} x2={34} y2={112} width={3.6} />
        <Joint cx={102} cy={70} />
        <Joint cx={102} cy={112} r={2.2} />
      </>
    ),
    renderSecondary: () => (
      <>
        <Floor />
        {/* Shoulders shifted gently forward over palms with locked elbows */}
        <Head cx={126} cy={64} r={6.5} />
        <Torso x1={116} y1={72} x2={68} y2={74} width={5.6} />
        <Limb x1={116} y1={72} x2={102} y2={112} width={3.5} />
        <Limb x1={68} y1={74} x2={56} y2={112} width={4} />
        <Limb x1={56} y1={112} x2={34} y2={112} width={3.6} />
        <path d="M98 54 L118 54 M115 51 L118 54 L115 57" fill="none" stroke={CUE_TEAL} strokeWidth="1.5" strokeLinecap="round" />
        <Joint cx={116} cy={72} />
        <Joint cx={102} cy={112} r={2.2} />
      </>
    ),
  },

  shoulder_flexion: {
    pattern: 'shoulder_flexion',
    layout: 'isometric',
    cameraView: 'side',
    primaryLabel: 'Flexión overhead de hombro (Butcher’s Block)',
    alignmentCues: [
      'Codos apoyados en banco con pica/barra',
      'Extensión torácica manteniendo costillas cerradas',
      'Sin arquear la zona lumbar',
    ],
    viewBoxWidth: 220,
    renderPrimary: () => (
      <>
        <Floor x1={14} x2={206} y={114} />
        {/* Bench on right */}
        <rect x="136" y="74" width="52" height="8" rx="3" fill={EQUIP_DARK} />
        <line x1="146" y1="82" x2="146" y2="114" stroke={EQUIP_STROKE} strokeWidth="3" />
        <line x1="178" y1="82" x2="178" y2="114" stroke={EQUIP_STROKE} strokeWidth="3" />
        {/* Kneeling athlete opening shoulder flexion */}
        <Head cx={118} cy={80} r={7} />
        <Torso x1={112} y1={76} x2={64} y2={74} width={6} />
        {/* Arms extended forward to elbows on bench, forearms flexed up holding PVC pipe */}
        <Limb x1={112} y1={76} x2={150} y2={72} width={3.6} />
        <Limb x1={150} y1={72} x2={146} y2={48} width={3.4} />
        <circle cx={146} cy={46} r="3" fill={EQUIP_DARK} />
        {/* Knees on floor */}
        <Limb x1={64} y1={74} x2={60} y2={112} width={4.2} />
        <Limb x1={60} y1={112} x2={34} y2={112} width={3.6} />
        <Joint cx={112} cy={76} />
        <Joint cx={150} cy={72} r={2.2} />
        <SvgBadgeText x={110} y={104} text="Apertura torácica · Costillas cerradas" color={CUE_TEAL} />
      </>
    ),
  },

  splits_pancake: {
    pattern: 'splits_pancake',
    layout: 'isometric',
    cameraView: 'side',
    primaryLabel: 'Apertura de cadera (Pancake / Splits)',
    alignmentCues: [
      'Espalda larga plegando desde la pelvis',
      'Rodillas extendidas con activación suave de cuádriceps',
      'Avance progresivo con respiración lenta',
    ],
    viewBoxWidth: 220,
    renderPrimary: () => (
      <>
        <Floor x1={14} x2={206} y={114} />
        {/* Seated straddle pancake lean */}
        <Limb x1={68} y1={108} x2={164} y2={110} width={3.8} back />
        <Head cx={136} cy={72} r={7} />
        <Torso x1={126} y1={78} x2={68} y2={108} width={6} />
        <Limb x1={122} y1={82} x2={162} y2={104} width={3.4} />
        <Limb x1={68} y1={108} x2={148} y2={112} width={4.4} />
        <Joint cx={68} cy={108} />
        <SvgBadgeText x={110} y={56} text="Columna larga desde cadera" color={CUE_TEAL} />
      </>
    ),
  },

  handstand: {
    pattern: 'handstand',
    layout: 'isometric',
    cameraView: 'side',
    primaryLabel: 'Pino / Handstand vertical',
    alignmentCues: [
      'Alineación vertical muñeca-hombro-cadera-tobillo',
      'Hombros empujando el suelo hacia arriba (elevación escapular)',
      'Costillas cerradas evitando arqueo lumbar',
    ],
    viewBoxWidth: 220,
    renderPrimary: () => (
      <>
        <Floor x1={14} x2={206} y={114} />
        {/* Reference wall behind */}
        <line x1="142" y1="12" x2="142" y2="114" stroke={EQUIP_STROKE} strokeWidth="2" strokeDasharray="4 3" opacity="0.65" />
        {/* Vertical alignment axis */}
        <line x1="108" y1="14" x2="108" y2="114" stroke={CUE_TEAL} strokeWidth="1.2" strokeDasharray="3 3" />
        {/* Inverted vertical athlete */}
        <Head cx={108} cy={92} r={6.8} />
        <Limb x1={108} y1={82} x2={108} y2={112} width={3.8} />
        <Torso x1={108} y1={82} x2={108} y2={48} width={6.2} />
        <Limb x1={108} y1={48} x2={108} y2={16} width={4.2} />
        <Joint cx={108} cy={82} />
        <Joint cx={108} cy={48} />
        <SvgBadgeText x={64} y={56} text="Línea vertical" color={CUE_TEAL} />
        <SvgBadgeText x={166} y={60} text="Pared" color={CUE_TEXT} />
      </>
    ),
  },

  pushup: {
    pattern: 'pushup',
    layout: 'two_phase',
    cameraView: 'side',
    primaryLabel: 'Plancha alta',
    secondaryLabel: 'Pecho cerca del suelo',
    renderPrimary: () => (
      <>
        <Floor />
        <Head cx={124} cy={62} r={6.8} />
        <Torso x1={114} y1={68} x2={68} y2={88} width={5.8} />
        <Limb x1={68} y1={88} x2={28} y2={112} width={4} />
        <Limb x1={112} y1={70} x2={112} y2={112} width={3.6} />
        <Joint cx={112} cy={70} />
        <Joint cx={68} cy={88} />
      </>
    ),
    renderSecondary: () => (
      <>
        <Floor />
        <Head cx={126} cy={92} r={6.8} />
        <Torso x1={114} y1={96} x2={68} y2={102} width={5.8} />
        <Limb x1={68} y1={102} x2={28} y2={112} width={4} />
        <Limb x1={112} y1={96} x2={98} y2={86} width={3.4} />
        <Limb x1={98} y1={86} x2={112} y2={112} width={3.4} />
        <Joint cx={98} cy={86} r={2} />
        <Joint cx={68} cy={102} />
      </>
    ),
  },

  pullup_bar: {
    pattern: 'pullup_bar',
    layout: 'two_phase',
    cameraView: 'side',
    primaryLabel: 'Cuelgue activo',
    secondaryLabel: 'Pecho a la barra',
    renderPrimary: () => (
      <>
        <HighBar y={16} barX={80} />
        <Limb x1={80} y1={16} x2={80} y2={48} width={3.6} />
        <Head cx={80} cy={40} r={6.8} />
        <Torso x1={80} y1={50} x2={80} y2={84} width={5.8} />
        <Limb x1={80} y1={84} x2={80} y2={120} width={4} />
        <Joint cx={80} cy={50} />
        <Joint cx={80} cy={84} />
      </>
    ),
    renderSecondary: () => (
      <>
        <HighBar y={16} barX={80} />
        <Head cx={82} cy={12} r={6.6} />
        <Torso x1={82} y1={24} x2={82} y2={58} width={5.8} />
        <Limb x1={82} y1={26} x2={66} y2={44} width={3.4} />
        <Limb x1={66} y1={44} x2={80} y2={16} width={3.4} />
        <Limb x1={82} y1={58} x2={84} y2={98} width={4} />
        <Joint cx={66} cy={44} r={2} />
        <Joint cx={82} cy={58} />
      </>
    ),
  },

  dip_bars: {
    pattern: 'dip_bars',
    layout: 'two_phase',
    cameraView: 'side',
    primaryLabel: 'Soporte arriba',
    secondaryLabel: 'Fondo 90°',
    renderPrimary: () => (
      <>
        <Floor />
        <line x1="56" y1="68" x2="108" y2="68" stroke={EQUIP_DARK} strokeWidth="3.2" strokeLinecap="round" />
        <line x1="60" y1="68" x2="60" y2="114" stroke={EQUIP_STROKE} strokeWidth="2.4" />
        <line x1="104" y1="68" x2="104" y2="114" stroke={EQUIP_STROKE} strokeWidth="2.4" />
        <Head cx={84} cy={22} r={6.6} />
        <Torso x1={84} y1={32} x2={84} y2={66} width={5.8} />
        <Limb x1={84} y1={36} x2={84} y2={68} width={3.5} />
        <Limb x1={84} y1={66} x2={80} y2={96} width={4} />
        <Limb x1={80} y1={96} x2={68} y2={108} width={3.5} />
        <Joint cx={84} cy={36} />
      </>
    ),
    renderSecondary: () => (
      <>
        <Floor />
        <line x1="56" y1="68" x2="108" y2="68" stroke={EQUIP_DARK} strokeWidth="3.2" strokeLinecap="round" />
        <line x1="60" y1="68" x2="60" y2="114" stroke={EQUIP_STROKE} strokeWidth="2.4" />
        <line x1="104" y1="68" x2="104" y2="114" stroke={EQUIP_STROKE} strokeWidth="2.4" />
        <Head cx={94} cy={42} r={6.6} />
        <Torso x1={90} y1={52} x2={82} y2={82} width={5.8} />
        {/* Elbow flexed ~90 deg behind rail */}
        <Limb x1={88} y1={54} x2={68} y2={54} width={3.5} />
        <Limb x1={68} y1={54} x2={76} y2={68} width={3.5} />
        <Limb x1={82} y1={82} x2={78} y2={106} width={4} />
        <Joint cx={68} cy={54} r={2.2} />
      </>
    ),
  },

  plank_core: {
    pattern: 'plank_core',
    layout: 'isometric',
    cameraView: 'side',
    primaryLabel: 'Plancha frontal en antebrazos (prono)',
    alignmentCues: [
      'Codos bajo hombros empujando el suelo activamente',
      'Línea recta oreja-hombro-cadera-tobillo sin hundir lumbar',
      'Glúteos y abdomen compactos con costillas cerradas',
    ],
    viewBoxWidth: 220,
    renderPrimary: () => (
      <>
        <FloorMat x1={12} x2={208} y={114} />
        {/* Neutral alignment reference line */}
        <line x1="34" y1="108" x2="164" y2="76" stroke={CUE_TEAL} strokeWidth="1.2" strokeDasharray="3 3" />
        {/* Prone forearm plank */}
        <Head cx={170} cy={74} r={7.2} />
        <Torso x1={154} y1={79} x2={98} y2={92} width={6.4} />
        <Limb x1={98} y1={92} x2={36} y2={109} width={4.4} />
        {/* Forearm vertical down to floor mat */}
        <Limb x1={152} y1={81} x2={152} y2={110} width={3.8} />
        <Limb x1={152} y1={110} x2={172} y2={110} width={3.5} />
        <Joint cx={152} cy={81} />
        <Joint cx={152} cy={110} r={2.2} />
        <Joint cx={98} cy={92} />
        <SvgBadgeText x={110} y={62} text="Línea neutra prono · Sin hundir cadera" color={CUE_TEAL} />
      </>
    ),
  },

  // ===========================================================================
  // FASE 4: STRENGTH & HYPERTROPHY SPECIALIZED PATTERNS
  // ===========================================================================
  squat: {
    pattern: 'squat',
    layout: 'two_phase',
    cameraView: 'side',
    primaryLabel: 'Inicio',
    secondaryLabel: 'Abajo',
    renderPrimary: () => (
      <>
        <Floor />
        <circle cx="80" cy="24" r="7" fill={ORANGE} />
        <line x1="68" y1="36" x2="92" y2="36" stroke={EQUIP_DARK} strokeWidth="3.2" strokeLinecap="round" />
        <Torso x1={80} y1={34} x2={80} y2={70} width={5.8} />
        <Limb x1={80} y1={70} x2={80} y2={92} width={4.4} />
        <Limb x1={80} y1={92} x2={80} y2={112} width={3.8} />
        <Joint cx={80} cy={70} />
        <Joint cx={80} cy={92} r={2.2} />
      </>
    ),
    renderSecondary: () => (
      <>
        <Floor />
        <circle cx="70" cy="48" r="7" fill={ORANGE} />
        <line x1="58" y1="58" x2="82" y2="58" stroke={EQUIP_DARK} strokeWidth="3.2" strokeLinecap="round" />
        <Torso x1={68} y1={58} x2={56} y2={84} width={5.8} />
        <Limb x1={56} y1={84} x2={90} y2={84} width={4.4} />
        <Limb x1={90} y1={84} x2={82} y2={112} width={3.8} />
        <Joint cx={56} cy={84} />
        <Joint cx={90} cy={84} r={2.2} />
      </>
    ),
  },

  deadlift_hinge: {
    pattern: 'deadlift_hinge',
    layout: 'two_phase',
    cameraView: 'side',
    primaryLabel: 'Arriba (bloqueo)',
    secondaryLabel: 'Bisagra de cadera',
    renderPrimary: () => (
      <>
        <Floor />
        <Head cx={80} cy={24} r={7} />
        <Torso x1={80} y1={34} x2={80} y2={72} width={5.8} />
        <Limb x1={80} y1={42} x2={86} y2={76} width={3.4} />
        <circle cx="88" cy="78" r="4.5" fill={EQUIP_DARK} />
        <Limb x1={80} y1={72} x2={80} y2={112} width={4.2} />
        <Joint cx={80} cy={72} />
      </>
    ),
    renderSecondary: () => (
      <>
        <Floor />
        <Head cx={104} cy={46} r={7} />
        <Torso x1={94} y1={54} x2={56} y2={72} width={5.8} />
        <Limb x1={92} y1={56} x2={92} y2={92} width={3.4} />
        <circle cx="92" cy="96" r="5" fill={EQUIP_DARK} />
        <Limb x1={56} y1={72} x2={76} y2={90} width={4.4} />
        <Limb x1={76} y1={90} x2={76} y2={112} width={3.8} />
        <Joint cx={56} cy={72} />
        <Joint cx={76} cy={90} r={2.2} />
      </>
    ),
  },

  bench_press: {
    pattern: 'bench_press',
    layout: 'two_phase',
    cameraView: 'side',
    primaryLabel: 'Brazos extendidos',
    secondaryLabel: 'Barra al esternón',
    renderPrimary: () => (
      <>
        <Floor />
        <rect x="28" y="84" width="90" height="7" rx="3" fill={EQUIP_DARK} />
        <line x1="38" y1="91" x2="38" y2="114" stroke={EQUIP_STROKE} strokeWidth="2.8" />
        <line x1="108" y1="91" x2="108" y2="114" stroke={EQUIP_STROKE} strokeWidth="2.8" />
        <Head cx={42} cy={74} r={6.5} />
        <Torso x1={52} y1={80} x2={98} y2={80} width={5.6} />
        <Limb x1={98} y1={80} x2={122} y2={82} width={4} />
        <Limb x1={122} y1={82} x2={122} y2={112} width={3.6} />
        <Limb x1={68} y1={79} x2={68} y2={38} width={3.6} />
        <circle cx="68" cy="36" r="5" fill={EQUIP_DARK} />
        <Joint cx={68} cy={79} />
      </>
    ),
    renderSecondary: () => (
      <>
        <Floor />
        <rect x="28" y="84" width="90" height="7" rx="3" fill={EQUIP_DARK} />
        <line x1="38" y1="91" x2="38" y2="114" stroke={EQUIP_STROKE} strokeWidth="2.8" />
        <line x1="108" y1="91" x2="108" y2="114" stroke={EQUIP_STROKE} strokeWidth="2.8" />
        <Head cx={42} cy={74} r={6.5} />
        <Torso x1={52} y1={80} x2={98} y2={80} width={5.6} />
        <Limb x1={98} y1={80} x2={122} y2={82} width={4} />
        <Limb x1={122} y1={82} x2={122} y2={112} width={3.6} />
        <Limb x1={68} y1={79} x2={60} y2={92} width={3.5} />
        <Limb x1={60} y1={92} x2={72} y2={68} width={3.5} />
        <circle cx="72" cy="66" r="5" fill={EQUIP_DARK} />
        <Joint cx={60} cy={92} r={2} />
      </>
    ),
  },

  overhead_press: {
    pattern: 'overhead_press',
    layout: 'two_phase',
    cameraView: 'side',
    primaryLabel: 'En clavículas',
    secondaryLabel: 'Bloqueo vertical',
    renderPrimary: () => (
      <>
        <Floor />
        <Head cx={80} cy={28} r={6.8} />
        <Torso x1={80} y1={38} x2={80} y2={74} width={5.8} />
        <Limb x1={80} y1={44} x2={92} y2={58} width={3.4} />
        <Limb x1={92} y1={58} x2={88} y2={42} width={3.4} />
        <circle cx="88" cy="40" r="4.6" fill={EQUIP_DARK} />
        <Limb x1={80} y1={74} x2={80} y2={112} width={4.2} />
        <Joint cx={80} cy={74} />
      </>
    ),
    renderSecondary: () => (
      <>
        <Floor />
        <Head cx={80} cy={34} r={6.8} />
        <Torso x1={80} y1={44} x2={80} y2={76} width={5.8} />
        <Limb x1={80} y1={48} x2={80} y2={14} width={3.6} />
        <circle cx="80" cy="12" r="4.8" fill={EQUIP_DARK} />
        <Limb x1={80} y1={76} x2={80} y2={112} width={4.2} />
        <Joint cx={80} cy={48} />
      </>
    ),
  },

  row_pull: {
    pattern: 'row_pull',
    layout: 'two_phase',
    cameraView: 'side',
    primaryLabel: 'Extensión',
    secondaryLabel: 'Codos a cadera',
    renderPrimary: () => (
      <>
        <Floor />
        <Head cx={112} cy={44} r={6.8} />
        <Torso x1={102} y1={52} x2={62} y2={68} width={5.8} />
        <Limb x1={100} y1={54} x2={100} y2={92} width={3.5} />
        <circle cx="100" cy="96" r="4.8" fill={EQUIP_DARK} />
        <Limb x1={62} y1={68} x2={72} y2={112} width={4.2} />
        <Joint cx={62} cy={68} />
      </>
    ),
    renderSecondary: () => (
      <>
        <Floor />
        <Head cx={112} cy={44} r={6.8} />
        <Torso x1={102} y1={52} x2={62} y2={68} width={5.8} />
        <Limb x1={100} y1={54} x2={82} y2={48} width={3.5} />
        <Limb x1={82} y1={48} x2={86} y2={70} width={3.5} />
        <circle cx="86" cy="72" r="4.8" fill={EQUIP_DARK} />
        <Limb x1={62} y1={68} x2={72} y2={112} width={4.2} />
        <Joint cx={82} cy={48} r={2} />
      </>
    ),
  },

  lunge: {
    pattern: 'lunge',
    layout: 'two_phase',
    cameraView: 'side',
    primaryLabel: 'Posición dividida',
    secondaryLabel: 'Descenso 90°/90°',
    renderPrimary: () => (
      <>
        <Floor />
        <Head cx={80} cy={24} r={6.8} />
        <Torso x1={80} y1={34} x2={80} y2={70} width={5.8} />
        <Limb x1={80} y1={70} x2={54} y2={112} width={3.8} back />
        <Limb x1={80} y1={70} x2={104} y2={112} width={4.2} />
        <Joint cx={80} cy={70} />
      </>
    ),
    renderSecondary: () => (
      <>
        <Floor />
        <Head cx={78} cy={42} r={6.8} />
        <Torso x1={78} y1={52} x2={78} y2={84} width={5.8} />
        {/* Back leg knee near floor */}
        <Limb x1={78} y1={84} x2={56} y2={106} width={3.8} back />
        <Limb x1={56} y1={106} x2={34} y2={110} width={3.4} back />
        {/* Front leg 90 deg */}
        <Limb x1={78} y1={84} x2={106} y2={86} width={4.4} />
        <Limb x1={106} y1={86} x2={106} y2={112} width={3.8} />
        <Joint cx={78} cy={84} />
        <Joint cx={106} cy={86} r={2.2} />
      </>
    ),
  },

  lat_pulldown: {
    pattern: 'lat_pulldown',
    layout: 'two_phase',
    cameraView: 'side',
    primaryLabel: 'Extensión arriba',
    secondaryLabel: 'Barra a clavícula',
    renderPrimary: () => (
      <>
        <Floor />
        {/* Pulley cable & overhead bar */}
        <line x1="88" y1="8" x2="88" y2="24" stroke={EQUIP_STROKE} strokeWidth="2" />
        <line x1="74" y1="24" x2="102" y2="24" stroke={EQUIP_DARK} strokeWidth="3.2" strokeLinecap="round" />
        {/* Seat & thigh pad */}
        <rect x="44" y="84" width="44" height="6" rx="2.5" fill={EQUIP_DARK} />
        <circle cx="94" cy="76" r="4" fill={EQUIP_STROKE} />
        {/* Seated torso slightly reclined */}
        <Head cx={68} cy={42} r={6.6} />
        <Torso x1={68} y1={52} x2={64} y2={82} width={5.8} />
        <Limb x1={68} y1={54} x2={88} y2={24} width={3.5} />
        <Limb x1={64} y1={82} x2={100} y2={82} width={4.2} />
        <Limb x1={100} y1={82} x2={100} y2={112} width={3.8} />
        <Joint cx={68} cy={54} />
      </>
    ),
    renderSecondary: () => (
      <>
        <Floor />
        <line x1="82" y1="8" x2="82" y2="54" stroke={EQUIP_STROKE} strokeWidth="2" />
        <line x1="68" y1="54" x2="96" y2="54" stroke={EQUIP_DARK} strokeWidth="3.2" strokeLinecap="round" />
        <rect x="44" y="84" width="44" height="6" rx="2.5" fill={EQUIP_DARK} />
        <circle cx="94" cy="76" r="4" fill={EQUIP_STROKE} />
        <Head cx={64} cy={44} r={6.6} />
        <Torso x1={66} y1={54} x2={64} y2={82} width={5.8} />
        {/* Elbows driven down toward hips */}
        <Limb x1={66} y1={56} x2={68} y2={76} width={3.5} />
        <Limb x1={68} y1={76} x2={82} y2={54} width={3.5} />
        <Limb x1={64} y1={82} x2={100} y2={82} width={4.2} />
        <Limb x1={100} y1={82} x2={100} y2={112} width={3.8} />
        <Joint cx={68} cy={76} r={2.2} />
      </>
    ),
  },

  bicep_curl: {
    pattern: 'bicep_curl',
    layout: 'two_phase',
    cameraView: 'side',
    primaryLabel: 'Extensión abajo',
    secondaryLabel: 'Flexión de codo',
    renderPrimary: () => (
      <>
        <Floor />
        <Head cx={78} cy={24} r={6.8} />
        <Torso x1={78} y1={34} x2={78} y2={72} width={5.8} />
        {/* Upper arm pinned at torso, forearm extended down holding dumbbell/bar */}
        <Limb x1={78} y1={42} x2={78} y2={64} width={3.6} />
        <Limb x1={78} y1={64} x2={82} y2={86} width={3.4} />
        <circle cx="84" cy="88" r="4.6" fill={EQUIP_DARK} />
        <Limb x1={78} y1={72} x2={78} y2={112} width={4.2} />
        <Joint cx={78} cy={64} r={2.2} />
      </>
    ),
    renderSecondary: () => (
      <>
        <Floor />
        <Head cx={78} cy={24} r={6.8} />
        <Torso x1={78} y1={34} x2={78} y2={72} width={5.8} />
        {/* Elbow stays pinned at side, forearm curled up to shoulder */}
        <Limb x1={78} y1={42} x2={78} y2={64} width={3.6} />
        <Limb x1={78} y1={64} x2={96} y2={46} width={3.4} />
        <circle cx="98" cy="44" r="4.6" fill={EQUIP_DARK} />
        <path d="M98 76 Q106 64 102 52" fill="none" stroke={CUE_TEAL} strokeWidth="1.4" />
        <Limb x1={78} y1={72} x2={78} y2={112} width={4.2} />
        <Joint cx={78} cy={64} r={2.2} />
      </>
    ),
  },

  triceps_extension: {
    pattern: 'triceps_extension',
    layout: 'two_phase',
    cameraView: 'side',
    primaryLabel: 'Flexión 90°',
    secondaryLabel: 'Extensión total',
    renderPrimary: () => (
      <>
        <Floor />
        {/* High cable line on right */}
        <line x1="118" y1="8" x2="104" y2="54" stroke={EQUIP_STROKE} strokeWidth="2" />
        <Head cx={72} cy={26} r={6.8} />
        <Torso x1={74} y1={36} x2={70} y2={72} width={5.8} />
        {/* Elbow pinned by ribs, forearm flexed up */}
        <Limb x1={74} y1={42} x2={82} y2={62} width={3.6} />
        <Limb x1={82} y1={62} x2={104} y2={54} width={3.4} />
        <circle cx="104" cy="54" r="3.6" fill={EQUIP_DARK} />
        <Limb x1={70} y1={72} x2={70} y2={112} width={4.2} />
        <Joint cx={82} cy={62} r={2.2} />
      </>
    ),
    renderSecondary: () => (
      <>
        <Floor />
        <line x1="118" y1="8" x2="90" y2="86" stroke={EQUIP_STROKE} strokeWidth="2" />
        <Head cx={72} cy={26} r={6.8} />
        <Torso x1={74} y1={36} x2={70} y2={72} width={5.8} />
        {/* Elbow stays pinned, forearm locked downward */}
        <Limb x1={74} y1={42} x2={82} y2={62} width={3.6} />
        <Limb x1={82} y1={62} x2={90} y2={86} width={3.4} />
        <circle cx="90" cy="88" r="3.6" fill={EQUIP_DARK} />
        <path d="M104 62 Q104 74 96 84" fill="none" stroke={CUE_TEAL} strokeWidth="1.4" />
        <Limb x1={70} y1={72} x2={70} y2={112} width={4.2} />
        <Joint cx={82} cy={62} r={2.2} />
      </>
    ),
  },

  lateral_raise: {
    pattern: 'lateral_raise',
    layout: 'two_phase',
    cameraView: 'front',
    primaryLabel: 'Brazos abajo (frontal)',
    secondaryLabel: 'Abducción a 90°',
    renderPrimary: () => (
      <>
        <Floor />
        {/* Front view standing with dumbbells at sides */}
        <Head cx={80} cy={24} r={6.8} />
        <line x1="66" y1="38" x2="94" y2="38" stroke={ORANGE} strokeWidth="5" strokeLinecap="round" />
        <Torso x1={80} y1={38} x2={80} y2={74} width={7} />
        <Limb x1={66} y1={38} x2={60} y2={76} width={3.4} />
        <Limb x1={94} y1={38} x2={100} y2={76} width={3.4} />
        <circle cx="59" cy="79" r="3.8" fill={EQUIP_DARK} />
        <circle cx="101" cy="79" r="3.8" fill={EQUIP_DARK} />
        <Limb x1={75} y1={74} x2={74} y2={112} width={4} />
        <Limb x1={85} y1={74} x2={86} y2={112} width={4} />
      </>
    ),
    renderSecondary: () => (
      <>
        <Floor />
        {/* Front view arms abducted horizontally to shoulder height */}
        <Head cx={80} cy={24} r={6.8} />
        <line x1="66" y1="38" x2="94" y2="38" stroke={ORANGE} strokeWidth="5" strokeLinecap="round" />
        <Torso x1={80} y1={38} x2={80} y2={74} width={7} />
        <Limb x1={66} y1={38} x2={30} y2={40} width={3.5} />
        <Limb x1={94} y1={38} x2={130} y2={40} width={3.5} />
        <circle cx="26" cy="40" r="3.8" fill={EQUIP_DARK} />
        <circle cx="134" cy="40" r="3.8" fill={EQUIP_DARK} />
        <path d="M46 64 Q38 54 34 46" fill="none" stroke={CUE_TEAL} strokeWidth="1.4" />
        <path d="M114 64 Q122 54 126 46" fill="none" stroke={CUE_TEAL} strokeWidth="1.4" />
        <Limb x1={75} y1={74} x2={74} y2={112} width={4} />
        <Limb x1={85} y1={74} x2={86} y2={112} width={4} />
        <Joint cx={66} cy={38} r={2} />
        <Joint cx={94} cy={38} r={2} />
      </>
    ),
  },

  leg_curl: {
    pattern: 'leg_curl',
    layout: 'two_phase',
    cameraView: 'side',
    primaryLabel: 'Piernas extendidas',
    secondaryLabel: 'Flexión de rodilla',
    renderPrimary: () => (
      <>
        <Floor />
        {/* Prone leg curl bench */}
        <rect x="24" y="84" width="94" height="7" rx="3" fill={EQUIP_DARK} />
        <line x1="34" y1="91" x2="34" y2="114" stroke={EQUIP_STROKE} strokeWidth="2.8" />
        <line x1="106" y1="91" x2="106" y2="114" stroke={EQUIP_STROKE} strokeWidth="2.8" />
        {/* Prone athlete */}
        <Head cx={34} cy={72} r={6.5} />
        <Torso x1={44} y1={79} x2={84} y2={80} width={5.6} />
        <Limb x1={84} y1={80} x2={114} y2={80} width={4.2} />
        <Limb x1={114} y1={80} x2={142} y2={84} width={3.6} />
        {/* Ankle roller pad */}
        <circle cx="136" cy="76" r="4.5" fill={EQUIP_STROKE} />
        <Joint cx={114} cy={80} r={2.2} />
      </>
    ),
    renderSecondary: () => (
      <>
        <Floor />
        <rect x="24" y="84" width="94" height="7" rx="3" fill={EQUIP_DARK} />
        <line x1="34" y1="91" x2="34" y2="114" stroke={EQUIP_STROKE} strokeWidth="2.8" />
        <line x1="106" y1="91" x2="106" y2="114" stroke={EQUIP_STROKE} strokeWidth="2.8" />
        <Head cx={34} cy={72} r={6.5} />
        <Torso x1={44} y1={79} x2={84} y2={80} width={5.6} />
        {/* Hip stays pinned flat, knee curls heel up toward glutes */}
        <Limb x1={84} y1={80} x2={114} y2={80} width={4.2} />
        <Limb x1={114} y1={80} x2={98} y2={50} width={3.6} />
        <circle cx="96" cy="52" r="4.5" fill={EQUIP_STROKE} />
        <path d="M134 72 Q128 54 108 48" fill="none" stroke={CUE_TEAL} strokeWidth="1.5" />
        <Joint cx={114} cy={80} r={2.2} />
      </>
    ),
  },

  pallof_press: {
    pattern: 'pallof_press',
    layout: 'two_phase',
    cameraView: 'front',
    primaryLabel: 'Manos al esternón',
    secondaryLabel: 'Empuje antirotación',
    renderPrimary: () => (
      <>
        <Floor />
        {/* Lateral cable anchor on left */}
        <rect x="14" y="42" width="6" height="30" rx="2" fill={EQUIP_DARK} />
        <line x1="20" y1="54" x2="86" y2="54" stroke={EQUIP_STROKE} strokeWidth="2" strokeDasharray="3 2" />
        {/* Athletic stance front/3-4 view */}
        <Head cx={86} cy={26} r={6.6} />
        <Torso x1={86} y1={36} x2={86} y2={74} width={6.8} />
        <Limb x1={76} y1={44} x2={86} y2={54} width={3.4} />
        <Limb x1={96} y1={44} x2={86} y2={54} width={3.4} />
        <circle cx="86" cy="54" r="3.4" fill={EQUIP_DARK} />
        <Limb x1={80} y1={74} x2={72} y2={112} width={4} />
        <Limb x1={92} y1={74} x2={100} y2={112} width={4} />
      </>
    ),
    renderSecondary: () => (
      <>
        <Floor />
        <rect x="14" y="42" width="6" height="30" rx="2" fill={EQUIP_DARK} />
        <line x1="20" y1="54" x2="112" y2="54" stroke={EQUIP_STROKE} strokeWidth="2" strokeDasharray="3 2" />
        {/* Arms extended straight ahead resisting lateral cable pull */}
        <Head cx={86} cy={26} r={6.6} />
        <Torso x1={86} y1={36} x2={86} y2={74} width={6.8} />
        <Limb x1={86} y1={46} x2={116} y2={54} width={3.6} />
        <circle cx="118" cy="54" r="3.8" fill={EQUIP_DARK} />
        <path d="M98 40 L114 40 M111 37 L114 40 L111 43" fill="none" stroke={CUE_TEAL} strokeWidth="1.5" strokeLinecap="round" />
        <Limb x1={80} y1={74} x2={72} y2={112} width={4} />
        <Limb x1={92} y1={74} x2={100} y2={112} width={4} />
        <SvgBadgeText x={86} y={126} text="Torso sin rotar" color={CUE_TEAL} />
      </>
    ),
  },

  kettlebell_swing: {
    pattern: 'kettlebell_swing',
    layout: 'two_phase',
    cameraView: 'side',
    primaryLabel: 'Carga en bisagra',
    secondaryLabel: 'Extensión de cadera',
    renderPrimary: () => (
      <>
        <Floor />
        {/* Deep hip hinge, kettlebell swung back between thighs */}
        <Head cx={108} cy={46} r={6.6} />
        <Torso x1={98} y1={54} x2={58} y2={72} width={5.8} />
        <Limb x1={96} y1={56} x2={68} y2={88} width={3.5} />
        {/* Kettlebell */}
        <circle cx="63" cy="93" r="6" fill={EQUIP_DARK} />
        <Limb x1={58} y1={72} x2={78} y2={88} width={4.2} />
        <Limb x1={78} y1={88} x2={76} y2={112} width={3.8} />
        <Joint cx={58} cy={72} />
      </>
    ),
    renderSecondary: () => (
      <>
        <Floor />
        {/* Standing vertical hip lock, straight arms floating KB at chest height */}
        <Head cx={68} cy={24} r={6.6} />
        <Torso x1={68} y1={34} x2={68} y2={72} width={5.8} />
        <Limb x1={68} y1={44} x2={114} y2={48} width={3.5} />
        <circle cx="121" cy="50" r="6" fill={EQUIP_DARK} />
        <path d="M98 76 Q116 68 120 58" fill="none" stroke={CUE_TEAL} strokeWidth="1.5" />
        <Limb x1={68} y1={72} x2={68} y2={112} width={4.2} />
        <Joint cx={68} cy={72} />
      </>
    ),
  },

  olympic_lift: {
    pattern: 'olympic_lift',
    layout: 'two_phase',
    cameraView: 'side',
    primaryLabel: 'Tirón explosivo',
    secondaryLabel: 'Recepción estable',
    renderPrimary: () => (
      <>
        <Floor />
        <Head cx={92} cy={40} r={6.8} />
        <Torso x1={86} y1={48} x2={64} y2={76} width={5.8} />
        <Limb x1={84} y1={52} x2={92} y2={88} width={3.5} />
        <circle cx="92" cy="92" r="5.2" fill={EQUIP_DARK} />
        <Limb x1={64} y1={76} x2={82} y2={92} width={4.2} />
        <Limb x1={82} y1={92} x2={76} y2={112} width={3.8} />
        <Joint cx={64} cy={76} />
      </>
    ),
    renderSecondary: () => (
      <>
        <Floor />
        <Head cx={78} cy={46} r={6.8} />
        <Torso x1={76} y1={56} x2={66} y2={84} width={5.8} />
        <Limb x1={76} y1={56} x2={82} y2={20} width={3.5} />
        <circle cx="82" cy="18" r="5.2" fill={EQUIP_DARK} />
        <Limb x1={66} y1={84} x2={92} y2={88} width={4.2} />
        <Limb x1={92} y1={88} x2={84} y2={112} width={3.8} />
        <Joint cx={66} cy={84} />
      </>
    ),
  },

  // ===========================================================================
  // FASE 4: CONDITIONING & PLYOMETRICS
  // ===========================================================================
  cardio_run: {
    pattern: 'cardio_run',
    layout: 'two_phase',
    cameraView: 'side',
    primaryLabel: 'Impulso',
    secondaryLabel: 'Zancada activa',
    renderPrimary: () => (
      <>
        <Floor />
        <Head cx={90} cy={26} r={6.8} />
        <Torso x1={86} y1={36} x2={74} y2={70} width={5.6} />
        {/* Arm drive */}
        <Limb x1={84} y1={42} x2={100} y2={54} width={3.2} />
        <Limb x1={100} y1={54} x2={112} y2={44} width={3.2} />
        {/* Legs stride */}
        <Limb x1={74} y1={70} x2={52} y2={110} width={3.8} back />
        <Limb x1={74} y1={70} x2={100} y2={84} width={4.2} />
        <Limb x1={100} y1={84} x2={92} y2={108} width={3.6} />
      </>
    ),
    renderSecondary: () => (
      <>
        <Floor />
        <Head cx={94} cy={26} r={6.8} />
        <Torso x1={90} y1={36} x2={78} y2={70} width={5.6} />
        <Limb x1={88} y1={42} x2={70} y2={56} width={3.2} />
        <Limb x1={70} y1={56} x2={60} y2={48} width={3.2} />
        <Limb x1={78} y1={70} x2={102} y2={72} width={4.2} />
        <Limb x1={102} y1={72} x2={108} y2={98} width={3.6} />
        <Limb x1={78} y1={70} x2={48} y2={98} width={3.8} back />
      </>
    ),
  },

  jump_plyo: {
    pattern: 'jump_plyo',
    layout: 'two_phase',
    cameraView: 'side',
    primaryLabel: 'Carga elástica',
    secondaryLabel: 'Despegue vertical',
    renderPrimary: () => (
      <>
        <Floor />
        <Head cx={88} cy={44} r={6.8} />
        <Torso x1={82} y1={54} x2={66} y2={80} width={5.8} />
        <Limb x1={80} y1={58} x2={54} y2={72} width={3.4} />
        <Limb x1={66} y1={80} x2={90} y2={88} width={4.2} />
        <Limb x1={90} y1={88} x2={78} y2={112} width={3.8} />
      </>
    ),
    renderSecondary: () => (
      <>
        <Floor />
        <Head cx={80} cy={18} r={6.8} />
        <Torso x1={80} y1={28} x2={80} y2={62} width={5.8} />
        <Limb x1={80} y1={34} x2={96} y2={12} width={3.4} />
        <Limb x1={80} y1={62} x2={78} y2={94} width={4.2} />
        <path d="M52 96 L52 72 M48 76 L52 72 L56 76" fill="none" stroke={CUE_TEAL} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </>
    ),
  },

  mobility: {
    pattern: 'mobility',
    layout: 'isometric',
    cameraView: 'side',
    primaryLabel: 'Movilidad articular controlada',
    alignmentCues: ['Respiración nasal lenta', 'Rango controlado sin dolor agudo'],
    viewBoxWidth: 220,
    renderPrimary: () => (
      <>
        <FloorMat x1={12} x2={208} y={114} />
        <Head cx={110} cy={40} r={7} />
        <Torso x1={110} y1={50} x2={106} y2={84} width={6} />
        <Limb x1={110} y1={54} x2={144} y2={38} width={3.5} />
        <Limb x1={106} y1={84} x2={138} y2={86} width={4.2} />
        <Limb x1={138} y1={86} x2={138} y2={112} width={3.8} />
        <Limb x1={106} y1={84} x2={82} y2={108} width={3.8} back />
        <Limb x1={82} y1={108} x2={56} y2={110} width={3.4} back />
      </>
    ),
  },
};

export function getSchematicDefinition(pattern: ExerciseSchematicPattern): SchematicPoseDefinition {
  return SCHEMATIC_DEFINITIONS[pattern];
}
