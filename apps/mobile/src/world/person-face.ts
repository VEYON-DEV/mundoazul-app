import { type AvatarConfig, mixHex } from '@mundoazul/shared';
import { type BlockBatch, shade } from './blocks';
import { WHITE } from './person-body';

/*
 * La cara del personaje: la forma de la cabeza, orejas, ojos, cejas, nariz,
 * boca, mejillas, arrugas y marcas. Devuelve las medidas que usan el cabello,
 * los lentes, los aretes y el sombrero para quedar en su lugar.
 */

const HEAD = {
  redonda: { w: 0.38, h: 0.36 },
  cuadrada: { w: 0.4, h: 0.36 },
  ovalada: { w: 0.36, h: 0.39 },
  corazon: { w: 0.39, h: 0.37 },
} as const;

const EYE_DIMS = {
  normales: [0.075, 0.075],
  redondos: [0.082, 0.09],
  almendrados: [0.09, 0.056],
  serenos: [0.078, 0.062],
  caidos: [0.078, 0.07],
  sonrientes: [0.075, 0.075],
} as const;

const LIPSTICK = { rosado: '#D9668A', rojo: '#C0303A', coral: '#E8705A', vino: '#8A2440' } as const;
const MOUTH = '#8A3B2E';
const LASH = '#2A211E';

/** Medidas de la cabeza ya armada. */
export interface Face {
  /** Ancho, alto y fondo de la cabeza; `base` es el mentón y `HT` la coronilla. */
  hw: number;
  hh: number;
  hd: number;
  base: number;
  HT: number;
  /** Frente de la cara, donde se pegan ojos y boca. */
  fzH: number;
  earY: number;
  /** Escala de las orejas. */
  ek: number;
  eyeX: number;
  eyeY: number;
  mouthY: number;
}

export function addFace(H: BlockBatch, cfg: AvatarConfig, rand: () => number): Face {
  const skin = cfg.skin;
  const shape = HEAD[cfg.faceShape];
  const hw = shape.w + cfg.faceWidth * 0.022;
  const hh = shape.h + cfg.faceLength * 0.022;
  const hd = 0.36;
  const base = 0.02;
  const HT = base + hh; // altura de la coronilla
  const fzH = hd / 2 + 0.006;
  switch (cfg.faceShape) {
    case 'redonda':
      H.boxC(hw, hh, hd, skin, 0, base + hh / 2, 0);
      // Esquinas suavizadas: la cara se ve menos cuadrada.
      for (const x of [-1, 1]) H.boxC(0.03, hh - 0.06, hd - 0.04, skin, x * (hw / 2 + 0.01), base + hh / 2, 0);
      break;
    case 'cuadrada':
      H.boxC(hw, hh, hd, skin, 0, base + hh / 2, 0);
      break;
    case 'ovalada':
      H.boxC(hw, hh - 0.05, hd, skin, 0, base + 0.05 + (hh - 0.05) / 2, 0);
      H.boxC(hw - 0.07, 0.05, hd - 0.02, skin, 0, base + 0.025, 0);
      break;
    case 'corazon':
      H.boxC(hw, hh - 0.08, hd, skin, 0, base + 0.08 + (hh - 0.08) / 2, 0);
      H.boxC(hw - 0.08, 0.05, hd - 0.02, skin, 0, base + 0.055, 0);
      H.boxC(hw - 0.17, 0.035, hd - 0.04, skin, 0, base + 0.0125, 0);
      break;
  }
  const earY = base + hh * 0.5;
  const ek = 1 + cfg.earSize * 0.15;
  for (const x of [-1, 1]) H.boxC(0.04, 0.09 * ek, 0.07 * ek, shade(skin, 0.96), x * (hw / 2 + 0.02), earY, -0.01);

  // Ojos
  const k = 1 + cfg.eyeSize * 0.13;
  const eyeX = hw * (0.21 + cfg.eyeSpacing * 0.025);
  const eyeY = base + hh * (0.58 + cfg.eyeHeight * 0.035);
  const [ew, eh] = EYE_DIMS[cfg.eyes];
  const sw = ew * k;
  const sh = eh * k;
  const iris = cfg.eyeColor;
  for (const side of [-1, 1]) {
    const x = side * eyeX;
    if (cfg.eyes === 'sonrientes') {
      H.boxC(0.05 * k, 0.018, 0.012, shade(iris, 0.6), x - 0.018 * k, eyeY, fzH + 0.002, 0, 0, side * 0.5);
      H.boxC(0.05 * k, 0.018, 0.012, shade(iris, 0.6), x + 0.018 * k, eyeY, fzH + 0.002, 0, 0, -side * 0.5);
    } else {
      H.boxC(sw, sh, 0.012, WHITE, x, eyeY, fzH);
      const iw = sw * 0.66;
      const ih = Math.min(sh - 0.012, sw * 0.8);
      const iy = eyeY - (cfg.eyes === 'serenos' ? 0.008 : 0);
      H.boxC(iw, ih, 0.012, iris, x - side * 0.006, iy, fzH + 0.003);
      H.boxC(iw * 0.45, ih * 0.5, 0.012, '#111111', x - side * 0.006, iy, fzH + 0.005);
      H.boxC(0.016, 0.016, 0.012, WHITE, x - side * 0.006 + 0.012, iy + ih * 0.22, fzH + 0.007);
      if (cfg.eyes === 'serenos') H.boxC(sw + 0.004, sh * 0.4, 0.014, shade(skin, 0.9), x, eyeY + sh * 0.3, fzH + 0.008);
      if (cfg.eyes === 'caidos') H.boxC(sw * 0.6, 0.024, 0.014, shade(skin, 0.88), x + side * sw * 0.24, eyeY + sh / 2 - 0.004, fzH + 0.008, 0, 0, -side * 0.38);
    }
    if (cfg.lashes === 'si') {
      if (cfg.eyes !== 'sonrientes') H.boxC(sw + 0.008, 0.014, 0.014, LASH, x, eyeY + sh / 2, fzH + 0.006);
      H.boxC(0.026, 0.012, 0.014, LASH, x + side * (sw / 2 + 0.008), eyeY + sh / 2 + 0.008, fzH + 0.006, 0, 0, side * 0.55);
    }
    if (cfg.eyeBags === 'si') H.boxC(sw * 0.9, 0.014, 0.012, shade(skin, 0.86), x, eyeY - sh / 2 - 0.014, fzH);
    addBrow(H, cfg, x, side, eyeY + (0.075 * k) / 2 + 0.038, fzH);
  }

  // Nariz
  const noseY = base + hh * 0.42;
  const nk = 1 + cfg.noseSize * 0.15;
  const nw = 0.05 * (1 + cfg.noseWidth * 0.18);
  const nh = 0.07 * nk;
  const nd = 0.05 * nk;
  const noseC = shade(skin, 0.93);
  const front = hd / 2;
  switch (cfg.nose) {
    case 'recta':
      H.boxC(nw, nh, nd, noseC, 0, noseY, front + nd / 2);
      break;
    case 'respingada':
      H.boxC(nw, nh * 0.85, nd * 0.7, noseC, 0, noseY + 0.006, front + nd * 0.35);
      H.boxC(nw * 1.05, 0.03 * nk, nd * 0.95, noseC, 0, noseY - nh * 0.3, front + nd * 0.47);
      break;
    case 'aguilena':
      H.boxC(nw * 0.9, nh * 1.15, nd, noseC, 0, noseY + 0.008, front + nd / 2);
      H.boxC(nw * 0.8, 0.03, 0.02, noseC, 0, noseY + nh * 0.18, front + nd + 0.008);
      H.boxC(nw, 0.03, nd * 0.9, noseC, 0, noseY - nh * 0.55, front + nd * 0.45);
      break;
    case 'redonda':
      H.boxC(nw * 0.85, nh, nd * 0.8, noseC, 0, noseY, front + nd * 0.4);
      H.boxC(nw * 1.3, 0.045 * nk, nd * 1.05, noseC, 0, noseY - nh * 0.36, front + nd * 0.52);
      break;
  }

  const mouthY = base + hh * 0.24;
  const mk = 1 + cfg.mouthWidth * 0.12;
  addMouth(H, cfg, mouthY, mk, fzH);
  if (cfg.cheeks === 'rubor') for (const x of [-hw * 0.3, hw * 0.3]) H.boxC(0.065, 0.03, 0.012, '#F09A9A', x, mouthY + 0.055, fzH - 0.002);

  // Arrugas: patas de gallo, surcos junto a la boca y líneas en la frente
  const wrinkle = shade(skin, 0.8);
  const forehead = !['flequillo', 'permanente', 'afro'].includes(cfg.hairStyle) && cfg.hat !== 'panuelo-cabeza';
  for (const side of [-1, 1]) {
    if (cfg.wrinkles >= 1) {
      for (const dy of [0.012, -0.012]) H.boxC(0.03, 0.008, 0.012, wrinkle, side * (eyeX + sw / 2 + 0.028), eyeY + dy, fzH, 0, 0, side * dy * 30);
    }
    if (cfg.wrinkles >= 2) H.boxC(0.01, 0.07, 0.012, wrinkle, side * (0.075 * mk), mouthY + 0.04, fzH, 0, 0, side * 0.25);
    if (cfg.wrinkles >= 3 && cfg.eyeBags === 'no') H.boxC(sw * 0.8, 0.008, 0.012, wrinkle, side * eyeX, eyeY - sh / 2 - 0.016, fzH);
  }
  if (cfg.wrinkles >= 2 && forehead) H.boxC(0.14, 0.01, 0.012, wrinkle, 0, eyeY + 0.13, fzH);
  if (cfg.wrinkles >= 3 && forehead) H.boxC(0.1, 0.01, 0.012, wrinkle, 0, eyeY + 0.155, fzH);

  if (cfg.mark === 'lunar') H.boxC(0.02, 0.02, 0.012, '#4A2C1A', 0.09 * mk, mouthY + 0.035, fzH + 0.001);
  if (cfg.mark === 'pecas') {
    for (let i = 0; i < 9; i++) {
      const x = (rand() - 0.5) * hw * 0.62;
      H.boxC(0.012, 0.012, 0.012, shade(skin, 0.72), x, noseY + 0.01 + (rand() - 0.5) * 0.05, fzH + 0.001);
    }
  }
  return { hw, hh, hd, base, HT, fzH, earY, ek, eyeX, eyeY, mouthY };
}

function addBrow(H: BlockBatch, cfg: AvatarConfig, x: number, side: number, by: number, fzH: number) {
  const bt = 0.022 + cfg.browThickness * 0.0065;
  const bwid = 0.09 + cfg.browThickness * 0.004;
  const bc = cfg.browColor;
  switch (cfg.brows) {
    case 'rectas':
      H.boxC(bwid, bt, 0.012, bc, x, by, fzH + 0.002);
      break;
    case 'arqueadas':
      H.boxC(bwid * 0.56, bt, 0.012, bc, x - side * 0.022, by + 0.004, fzH + 0.002, 0, 0, side * 0.25);
      H.boxC(bwid * 0.56, bt, 0.012, bc, x + side * 0.022, by + 0.004, fzH + 0.002, 0, 0, -side * 0.25);
      break;
    case 'caidas':
      H.boxC(bwid, bt, 0.012, bc, x, by, fzH + 0.002, 0, 0, -side * 0.22);
      break;
    case 'anguladas':
      H.boxC(bwid, bt, 0.012, bc, x, by, fzH + 0.002, 0, 0, side * 0.22);
      break;
  }
}

/** Gesto de la boca, labio de abajo y labial. */
function addMouth(H: BlockBatch, cfg: AvatarConfig, mouthY: number, mk: number, fzH: number) {
  const lipColor = cfg.lipstick === 'no' ? mixHex(shade(cfg.skin, 0.85), '#B85A55', 0.35) : LIPSTICK[cfg.lipstick];
  const lineColor = cfg.lipstick === 'no' ? MOUTH : shade(lipColor, 0.8);
  let mouthBottom = mouthY - 0.011;
  switch (cfg.mouth) {
    case 'sonrisa':
      H.boxC(0.1 * mk, 0.022, 0.012, lineColor, 0, mouthY, fzH);
      for (const x of [-0.055 * mk, 0.055 * mk]) H.boxC(0.024, 0.02, 0.012, lineColor, x, mouthY + 0.012, fzH);
      break;
    case 'amplia':
      H.boxC(0.13 * mk, 0.045, 0.012, '#5A1E1E', 0, mouthY, fzH);
      H.boxC(0.11 * mk, 0.016, 0.012, WHITE, 0, mouthY + 0.011, fzH + 0.002);
      for (const x of [-0.07 * mk, 0.07 * mk]) H.boxC(0.022, 0.022, 0.012, '#5A1E1E', x, mouthY + 0.02, fzH);
      mouthBottom = mouthY - 0.0225;
      break;
    case 'tranquila':
      H.boxC(0.085 * mk, 0.018, 0.012, lineColor, 0, mouthY, fzH);
      mouthBottom = mouthY - 0.009;
      break;
    case 'risa':
      H.boxC(0.12 * mk, 0.06, 0.012, '#5A1E1E', 0, mouthY - 0.004, fzH);
      H.boxC(0.1 * mk, 0.016, 0.012, WHITE, 0, mouthY + 0.016, fzH + 0.002);
      H.boxC(0.07 * mk, 0.02, 0.012, '#D86A75', 0, mouthY - 0.02, fzH + 0.002);
      mouthBottom = mouthY - 0.034;
      break;
  }
  const lowerLip = 0.012 + cfg.lips * 0.005;
  if (lowerLip > 0.005 || cfg.lipstick !== 'no') {
    H.boxC(0.075 * mk, Math.max(0.008, lowerLip), 0.012, lipColor, 0, mouthBottom - Math.max(0.008, lowerLip) / 2, fzH);
  }
  if (cfg.lipstick !== 'no' && (cfg.mouth === 'sonrisa' || cfg.mouth === 'tranquila')) {
    H.boxC(0.08 * mk, 0.01 + Math.max(0, cfg.lips) * 0.003, 0.012, lipColor, 0, mouthY + 0.014, fzH - 0.001);
  }
}
