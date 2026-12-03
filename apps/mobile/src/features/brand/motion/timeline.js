/*
 * Guion y medidas de la animación. 8 s a 24 fps: fotogramas 0–191, 1280 × 720.
 * Estilo: formas planas, pocas tintas y movimiento con peso (resortes
 * amortiguados, aplastar y estirar al aterrizar). Los demás módulos leen sus
 * tiempos y medidas de aquí.
 */
import { WORDMARK } from './assets/wordmark.js';

export const WIDTH = 1280;
export const HEIGHT = 720;
export const FPS = 24;
export const FRAMES = 192;
export const LAST = FRAMES - 1;

/** Paleta plana del logo. Sin degradados. */
export const COLORS = {
  fondo: '#0C1E4A',
  nucleo: '#8DBBFF',
  planeta: '#2F6BF0',
  sombra: '#2456D3',
  anillo: '#FFC53D',
  cohete: '#FFFFFF',
  ventana: '#2F6BF0',
  marco: '#0C1E4A',
  llama: '#FFC53D',
  estrella: '#FFFFFF',
  mundo: '#FFFFFF',
  azul: '#8DBBFF',
};

/** Fases del guion, en fotogramas [inicio, fin). */
export const PHASES = [
  { id: 'nucleo', label: 'Núcleo', from: 0, to: 15 },
  { id: 'formacion', label: 'El núcleo se vuelve planeta', from: 15, to: 46 },
  { id: 'orbita', label: 'Órbita del cohete', from: 46, to: 90 },
  { id: 'aterrizaje', label: 'Aterrizaje', from: 90, to: 118 },
  { id: 'nombre', label: 'Rebote y nombre', from: 118, to: 168 },
  { id: 'logo', label: 'Logo final', from: 168, to: FRAMES },
];

/** Momentos clave. Los tramos son [inicio, fin] en fotogramas. */
export const BEATS = {
  corePop: 3, // el núcleo aparece de golpe y rebota
  splash: [3, 18], // una onda sale del núcleo y se adelgaza hasta desaparecer
  anticipation: [15, 21], // se encoge un poco antes de crecer
  inflate: 21, // crece hasta el tamaño del planeta con un rebote
  tint: [21, 31],
  shade: [31, 45], // la sombra entra deslizándose
  orbitStart: 46, // el cohete ya orbita, oculto detrás del planeta
  orbitEnd: 90, // una vuelta exacta: el anillo queda cerrado
  apex: 102, // sube por detrás y asoma sobre el planeta
  engineOff: 104, // apaga arriba y cae: el planeta lo recibe
  touchdown: 116, // las aletas tocan la superficie
  pan: [120, 144], // la composición deja lugar al nombre
  stars: [121, 125], // dos estrellas aparecen tras el contacto
  mundo: 138, // primera letra de MUNDO; las demás cada `stagger`
  azul: 146,
  stagger: 2,
  twinkle: [176, 186], // la estrella grande guiña una vez
};

export const CHECKPOINTS = [
  { id: 'nucleo', label: 'Núcleo', frame: 8 },
  { id: 'transformacion', label: 'Transformación', frame: 26 },
  { id: 'orbita-delante', label: 'Órbita delante', frame: 68 },
  { id: 'orbita-detras', label: 'Órbita detrás', frame: 84 },
  { id: 'contacto', label: 'Contacto', frame: 118 },
  { id: 'logo-final', label: 'Logo final', frame: LAST },
];

export const PLANET = { radius: 100, coreRadius: 16, shade: 0.16 };

/** Anillo: elipse de 1,62 × 0,44 radios, girada −18°; el cohete la recorre como órbita circular inclinada. */
export const RING = { rx: 162, ry: 44, tilt: -18, width: 15 };
export const ORBIT = { radius: RING.rx, inclination: Math.acos(RING.ry / RING.rx), roll: RING.tilt };

/**
 * Cohete con la punta hacia arriba: base de las aletas en y = 0, punta en
 * y = −70. Se apoya en las esquinas interiores de las aletas (x = ±17).
 * `pivot` es el centro de giro en vuelo, a media altura; `hover`, la altura
 * del ápice sobre el reposo, desde donde cae.
 */
export const ROCKET = { scale: 0.9, height: 70, pivot: 35, foot: 17, hover: 58 };
/** Velocidad al tocar (px por fotograma): cae por gravedad desde el reposo en el ápice. */
export const TOUCH_SPEED = (2 * ROCKET.hover) / (BEATS.touchdown - BEATS.apex);

/** Estrellas del logo, relativas al centro del planeta. */
export const STARS = [
  { x: 130, y: -92, r: 10, color: COLORS.estrella },
  { x: -142, y: -35, r: 6.5, color: COLORS.nucleo },
];

const TEXT_WIDTH = 300; // ancho de MUNDO y de AZUL, justificadas
const LEAD = 16;
const GAP = 64;
const tilt = (RING.tilt * Math.PI) / 180;
const ringHalf = Math.hypot(RING.rx * Math.cos(tilt), RING.ry * Math.sin(tilt)) + RING.width / 2;
const left = (WIDTH - (ringHalf * 2 + GAP + TEXT_WIDTH)) / 2;
const centerY = 380;

export const CAMERA = {
  hero: { x: WIDTH / 2, y: centerY },
  final: { x: left + ringHalf, y: centerY },
};

const unit = TEXT_WIDTH / WORDMARK.lines[0].width; // px por unidad de MUNDO
const heights = WORDMARK.lines.map((l) => WORDMARK.cap * l.scale * unit);
const blockTop = centerY - 6 - (heights[0] + LEAD + heights[1]) / 2;

/** Nombre apilado: cada línea con su escala, su borde superior y su primer fotograma. */
export const NAME = {
  x: left + ringHalf * 2 + GAP,
  lines: WORDMARK.lines.map((l, i) => ({
    scale: unit * l.scale,
    top: i === 0 ? blockTop : blockTop + heights[0] + LEAD,
    color: i === 0 ? COLORS.mundo : COLORS.azul,
    start: i === 0 ? BEATS.mundo : BEATS.azul,
  })),
};

export function phaseAt(frame) {
  return PHASES.find((p) => frame >= p.from && frame < p.to) ?? PHASES[PHASES.length - 1];
}
