import type { AvatarConfig } from '@mundoazul/shared';
import type * as THREE from 'three';
import { type BlockBatch, shade } from './blocks';
import { blockBox, type Body, DARK, FOREARM, TORSO_H, WHITE } from './person-body';
import type { Face } from './person-face';
import { BASKET, CANE_WOOD } from './person-materials';

/*
 * Accesorios: sombrero, lentes, aretes, lo del cuello, la muñeca y la mano.
 * Cada uno se pinta con su propia ranura de color (hatColor, neckColor,
 * earsColor, wristColor, handColor…): cambiar una nunca toca otra pieza.
 * Correas, hojas del libro, frutas y paja son acabados fijos.
 */

/** Asas de la canasta original: con otro color, se oscurecen en la misma proporción. */
const BASKET_HANDLE = '#8B6236';

/** Oscurece `base` canal por canal en la proporción de `to` respecto de `from` (con `base = from` da `to` exacto). */
export function relativeShade(base: string, from: string, to: string): string {
  const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const [b, f, t] = [rgb(base), rgb(from), rgb(to)];
  return `#${b.map((v, i) => Math.min(255, Math.round((v * t[i]!) / f[i]!)).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}

export function addGlasses(b: BlockBatch, style: AvatarConfig['glasses'], c: string, face: Face) {
  if (style === 'ninguno') return;
  const { eyeX, eyeY, hw, hd } = face;
  const z = face.fzH + 0.03;
  const t = style === 'finos' ? 0.016 : style === 'gruesos' ? 0.032 : style === 'sol' ? 0.026 : 0.02;
  const round = style === 'redondos';
  const lw = round ? 0.1 : 0.115;
  const lh = style === 'lectura' ? 0.05 : round ? 0.1 : 0.088;
  const cy = style === 'lectura' ? eyeY - 0.035 : eyeY;
  for (const side of [-1, 1]) {
    const x = side * eyeX;
    if (style === 'sol') b.boxC(lw, lh, 0.008, '#1E2433', x, cy, z - 0.004);
    b.boxC(lw, t, t, c, x, cy - lh / 2, z);
    if (style !== 'lectura') b.boxC(lw, t, t, c, x, cy + lh / 2, z);
    b.boxC(t, lh, t, c, x - lw / 2, cy, z);
    b.boxC(t, lh, t, c, x + lw / 2, cy, z);
    if (round) {
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) b.boxC(0.03, t, t, c, x + sx * (lw / 2 - 0.01), cy + sy * (lh / 2 - 0.01), z + 0.001, 0, 0, sx * sy * 0.78);
    }
    // Patillas hacia las orejas
    b.boxC(t, t, hd * 0.5, c, side * (hw / 2 + 0.006), cy + lh / 2 - 0.01, z - hd * 0.25 - 0.02);
    b.boxC(Math.abs(side * (hw / 2 + 0.006) - (x + side * lw / 2)) + t, t, t, c, (side * (hw / 2 + 0.006) + x + side * lw / 2) / 2, cy + lh / 2 - 0.01, z);
  }
  b.boxC(2 * eyeX - lw + t, t, t, c, 0, cy + (style === 'lectura' ? 0.0 : lh * 0.15), z);
}

/** Aretes en las dos orejas. Devuelve lo que se ve de cerca: el lóbulo derecho con su arete. */
export function addEarrings(b: BlockBatch, cfg: AvatarConfig, face: Face): THREE.Box3 {
  const { hw, earY, ek } = face;
  const c = cfg.earsColor;
  if (cfg.ears !== 'ninguno') {
    for (const side of [-1, 1]) {
      const x = side * (hw / 2 + 0.025);
      if (cfg.ears === 'argollas') {
        b.boxC(0.008, 0.05, 0.035, c, x, earY - 0.08 * ek, 0);
        b.boxC(0.008, 0.008, 0.035, c, x, earY - 0.08 * ek - 0.025, 0);
      } else {
        b.boxC(0.03, 0.03, 0.03, c, x, earY - 0.065 * ek, 0);
      }
    }
  }
  return blockBox(0.04, 0.07 * ek, 0.05, hw / 2 + 0.025, earY - 0.075 * ek, 0);
}

export function addHat(b: BlockBatch, cfg: AvatarConfig, face: Face) {
  const { hw, hh, hd, HT, base } = face;
  const { hatColor: c, hatColor2: c2 } = cfg;
  switch (cfg.hat) {
    case 'sombrero-paja': {
      const straw = '#D8BB78';
      b.boxC(hw + 0.32, 0.035, hd + 0.32, straw, 0, HT + 0.02, 0);
      b.boxC(hw + 0.02, 0.17, hd + 0.02, straw, 0, HT + 0.11, 0);
      b.boxC(hw + 0.03, 0.045, hd + 0.03, c, 0, HT + 0.06, 0);
      b.boxC(hw - 0.08, 0.02, hd - 0.08, shade(straw, 0.85), 0, HT + 0.2, 0);
      break;
    }
    case 'sombrero-andino': {
      const felt = '#F0E8D6';
      b.boxC(hw + 0.18, 0.03, hd + 0.18, felt, 0, HT + 0.02, 0);
      b.boxC(hw - 0.02, 0.27, hd - 0.02, felt, 0, HT + 0.16, 0);
      b.boxC(hw - 0.01, 0.035, hd - 0.01, DARK, 0, HT + 0.06, 0);
      b.boxC(hw - 0.005, 0.015, hd - 0.005, c, 0, HT + 0.085, 0);
      break;
    }
    case 'sombrero-ala': {
      const felt = shade(c, 0.62);
      b.boxC(hw + 0.2, 0.03, hd + 0.2, felt, 0, HT + 0.02, 0);
      b.boxC(hw - 0.01, 0.17, hd - 0.04, felt, 0, HT + 0.11, 0);
      b.boxC(hw - 0.12, 0.02, hd - 0.16, shade(felt, 0.82), 0, HT + 0.2, 0);
      b.boxC(hw, 0.035, hd - 0.03, DARK, 0, HT + 0.05, 0);
      break;
    }
    case 'panuelo-cabeza': {
      // Pañuelo que cubre el cabello y se anuda en la nuca; los puntos usan el segundo color.
      b.boxC(hw + 0.05, 0.1, hd + 0.05, c, 0, HT + 0.02, 0);
      for (const s of [-1, 1]) b.boxC(0.04, hh * 0.72, hd * 0.78, c, s * (hw / 2 + 0.025), HT - hh * 0.36, -0.02);
      b.boxC(hw + 0.05, hh * 0.78, 0.05, c, 0, HT - hh * 0.39, -hd / 2 - 0.02);
      b.boxC(hw + 0.055, 0.03, 0.05, shade(c, 0.85), 0, HT - 0.02, hd / 2 + 0.005);
      b.boxC(0.1, 0.07, 0.07, shade(c, 0.85), 0, base + 0.08, -hd / 2 - 0.06);
      for (const s of [-1, 1]) b.boxC(0.05, 0.12, 0.03, c, s * 0.035, base - 0.01, -hd / 2 - 0.07, 0, 0, s * 0.2);
      for (let i = 0; i < 5; i++) b.boxC(0.03, 0.03, 0.012, c2, (i - 2) * hw * 0.2, HT + 0.03 + (i % 2) * 0.03, hd / 2 + 0.03, 0, 0, Math.PI / 4);
      break;
    }
    case 'gorra':
      b.boxC(hw + 0.04, 0.13, hd + 0.04, c, 0, HT + 0.035, 0);
      b.boxC(hw * 0.85, 0.025, 0.2, shade(c, 0.85), 0, HT - 0.02, hd / 2 + 0.09);
      b.boxC(0.04, 0.025, 0.04, shade(c, 0.8), 0, HT + 0.11, 0);
      break;
    case 'boina':
      b.boxC(hw + 0.1, 0.07, hd + 0.08, c, 0.02, HT + 0.03, -0.01, 0, 0, -0.12);
      b.boxC(0.03, 0.04, 0.03, shade(c, 0.8), 0.02, HT + 0.085, -0.01);
      break;
    case 'chullo':
      b.boxC(hw + 0.04, 0.17, hd + 0.04, c, 0, HT + 0.035, 0);
      for (const y of [HT + 0.0, HT + 0.07]) b.boxC(hw + 0.045, 0.03, hd + 0.045, c2, 0, y, 0);
      for (let x = -hw / 2 + 0.03; x < hw / 2; x += 0.06) b.boxC(0.025, 0.025, 0.012, WHITE, x, HT + 0.035, hd / 2 + 0.028, 0, 0, Math.PI / 4);
      for (const s of [-1, 1]) {
        b.boxC(0.05, 0.16, 0.13, c, s * (hw / 2 + 0.03), HT - 0.13, -0.01);
        b.boxC(0.015, 0.14, 0.015, c2, s * (hw / 2 + 0.03), HT - 0.28, 0.01);
      }
      b.boxC(0.07, 0.07, 0.07, WHITE, 0, HT + 0.155, 0);
      break;
    case 'ninguno':
      break;
  }
}

/** Bufanda, chal, collares, corbata o pañuelo, sobre el frente de la prenda. */
export function addNeckwear(T: BlockBatch, cfg: AvatarConfig, body: Body) {
  const { bw, bd, fz } = body;
  const c = cfg.neckColor;
  switch (cfg.neck) {
    case 'bufanda':
      T.boxC(0.28, 0.08, bd + 0.05, c, 0, TORSO_H - 0.02, 0);
      T.boxC(0.08, 0.24, 0.035, c, -0.07, TORSO_H - 0.16, fz + 0.02);
      for (let x = -0.1; x <= -0.04; x += 0.02) T.boxC(0.01, 0.03, 0.01, shade(c, 0.8), x, TORSO_H - 0.295, fz + 0.02);
      break;
    case 'chal':
      T.boxC(bw + 0.1, 0.13, bd + 0.07, c, 0, TORSO_H - 0.07, 0);
      for (const x of [-bw / 2 + 0.03, bw / 2 - 0.03]) T.boxC(0.1, 0.24, 0.03, c, x, TORSO_H - 0.22, fz + 0.03);
      break;
    case 'perlas':
    case 'collar':
      for (let i = -3; i <= 3; i++) T.boxC(0.026, 0.026, 0.02, c, i * 0.03, TORSO_H - 0.05 - (9 - i * i) * 0.006, fz + 0.006);
      if (cfg.neck === 'collar') T.boxC(0.035, 0.045, 0.02, c, 0, TORSO_H - 0.13, fz + 0.008);
      break;
    case 'corbata':
      T.boxC(0.05, 0.04, 0.025, c, 0, TORSO_H - 0.035, fz + 0.01);
      T.boxC(0.05, 0.24, 0.02, c, 0, TORSO_H - 0.18, fz + 0.008);
      break;
    case 'panuelo':
      T.boxC(0.12, 0.12, 0.02, c, 0, TORSO_H - 0.06, fz + 0.012, 0, 0, Math.PI / 4);
      break;
    case 'ninguno':
      break;
  }
}

/** Reloj (correa oscura, caja de metal) a la izquierda y pulsera a la derecha. Devuelve la muñeca vista de cerca. */
export function addWristwear(F: BlockBatch, cfg: AvatarConfig, aw: number, side: -1 | 1): THREE.Box3 {
  const wristY = -(FOREARM - 0.085);
  const watch = cfg.wrist === 'reloj' || cfg.wrist === 'ambos';
  const bracelet = cfg.wrist === 'pulsera' || cfg.wrist === 'ambos';
  if (watch && side === -1) {
    F.boxC(aw + 0.012, 0.025, aw + 0.012, DARK, 0, wristY, 0);
    F.boxC(0.035, 0.035, 0.012, cfg.wristColor, -aw / 2 - 0.008, wristY, 0, 0, Math.PI / 2, 0);
  }
  if (bracelet && side === 1) F.boxC(aw + 0.012, 0.018, aw + 0.012, cfg.wristColor, 0, wristY, 0);
  return blockBox(aw + 0.02, 0.05, aw + 0.02, 0, wristY, 0);
}

/**
 * Lo que lleva en la mano: el bastón en la derecha; cartera, canasta o libro en
 * la izquierda. Devuelve la caja de la pieza (o de la mano vacía) en ese antebrazo.
 */
export function addHandItem(F: BlockBatch, cfg: AvatarConfig, aw: number, side: -1 | 1, cane: boolean): THREE.Box3 | null {
  const c = cfg.handColor;
  const spot = { box: null as THREE.Box3 | null };
  const put = (w: number, h: number, d: number, color: string, x: number, y: number, z: number) => {
    F.boxC(w, h, d, color, x, y, z);
    const box = blockBox(w, h, d, x, y, z);
    spot.box = spot.box ? spot.box.union(box) : box;
  };
  if (side === 1 && cane) {
    // Si la animación pide bastón sin que la persona lo haya elegido, es de madera.
    const wood = cfg.hand === 'baston' ? c : CANE_WOOD;
    put(0.035, 0.46, 0.035, wood, 0, -FOREARM - 0.2, 0.04);
    put(0.035, 0.035, 0.1, wood, 0, -FOREARM + 0.02, 0.01);
  }
  if (side === -1) {
    if (cfg.hand === 'bolso') {
      put(0.012, 0.12, 0.012, shade(c, 0.7), -aw / 2 - 0.01, -0.07, 0);
      put(0.06, 0.13, 0.17, c, -aw / 2 - 0.04, -0.17, 0);
      put(0.062, 0.03, 0.172, shade(c, 0.8), -aw / 2 - 0.04, -0.12, 0);
    } else if (cfg.hand === 'canasta') {
      const handle = relativeShade(c, BASKET, BASKET_HANDLE);
      put(0.18, 0.11, 0.13, c, 0, -FOREARM - 0.08, 0.02);
      put(0.012, 0.13, 0.012, handle, -0.08, -FOREARM + 0.02, 0.02);
      put(0.012, 0.13, 0.012, handle, 0.08, -FOREARM + 0.02, 0.02);
      for (const [x, fruit] of [[-0.04, '#E5484D'], [0.0, '#2E9E5B'], [0.045, '#F2B233']] as const) put(0.04, 0.04, 0.04, fruit, x, -FOREARM - 0.015, 0.02);
    } else if (cfg.hand === 'libro') {
      put(0.15, 0.03, 0.12, c, 0.03, -FOREARM - 0.005, 0.06);
      put(0.14, 0.032, 0.11, WHITE, 0.03, -FOREARM - 0.004, 0.062);
    } else if (cfg.hand === 'ninguno') {
      spot.box = blockBox(aw + 0.04, 0.12, aw + 0.04, 0, -FOREARM + 0.035, 0.005);
    }
  }
  return cfg.hand === 'baston' ? (side === 1 ? spot.box : null) : side === -1 ? spot.box : null;
}
