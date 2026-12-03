import { type AvatarConfig, mixHex } from '@mundoazul/shared';
import { type BlockBatch, shade } from './blocks';
import type { Face } from './person-face';

/*
 * Cabello y vello facial. El amarre del recogido, la cola y la trenza usa su
 * propia ranura (hairTieColor); las canas son mechones claros sobre el color.
 */

export function addHair(b: BlockBatch, style: AvatarConfig['hairStyle'], c: string, tie: string, h: Face, gray: number, streak: string) {
  const { hw, hh, hd, base, HT } = h;
  // Canas: mechones más claros sobre la coronilla y la nuca.
  const cap = (th: number, inset = 0) => {
    b.boxC(hw + 0.03, th, hd + 0.03 - inset, c, 0, HT + th / 2 - 0.03, -inset / 2);
    for (let i = 0; i < gray * 2; i++) {
      const z = -hd / 2 + 0.05 + ((i * 0.37) % 1) * (hd - 0.1 - inset);
      b.boxC(hw * (0.35 + ((i * 0.53) % 1) * 0.45), 0.012, 0.03, streak, (((i * 0.71) % 1) - 0.5) * hw * 0.3, HT + th - 0.026, z - inset / 2);
    }
  };
  const back = (len: number, depth = 0.09) => {
    b.boxC(hw + 0.03, len, depth, c, 0, HT - len / 2, -hd / 2 - depth / 2 + 0.03);
    for (let i = 0; i < gray * 2; i++) {
      const x = (((i * 0.61) % 1) - 0.5) * (hw - 0.04);
      b.boxC(0.03, len * (0.4 + ((i * 0.29) % 1) * 0.5), 0.012, streak, x, HT - len * 0.35, -hd / 2 - depth + 0.026);
    }
  };
  const sides = (len: number, wide = 0.05) => {
    for (const s of [-1, 1]) b.boxC(wide, len, hd * 0.82, c, s * (hw / 2 + wide / 2 - 0.01), HT - len / 2 - 0.02, -0.02);
  };
  const lumps = (n: number, size: number) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      b.boxC(size, size * 0.8, size, c, Math.cos(a) * hw * 0.28, HT + 0.06, Math.sin(a) * hd * 0.25);
    }
  };
  switch (style) {
    case 'corto':
      cap(0.08);
      back(hh * 0.6);
      sides(hh * 0.3);
      break;
    case 'raya-lado':
      cap(0.08);
      back(hh * 0.62);
      sides(hh * 0.32);
      b.boxC(hw * 0.62, 0.05, hd * 0.82, c, hw * 0.16, HT + 0.07, -0.01);
      b.boxC(hw * 0.58, 0.05, 0.05, c, hw * 0.14, HT - 0.015, hd / 2 + 0.008, 0, 0, -0.14);
      b.boxC(0.012, 0.012, hd * 0.7, shade(c, 0.75), -hw * 0.17, HT + 0.051, -0.02);
      break;
    case 'tupe':
      cap(0.08);
      back(hh * 0.6);
      sides(hh * 0.3, 0.04);
      b.boxC(hw * 0.8, 0.1, 0.13, c, 0, HT + 0.07, hd / 2 - 0.05);
      b.boxC(hw * 0.7, 0.04, 0.05, shade(c, 1.1), 0, HT + 0.125, hd / 2 - 0.03);
      break;
    case 'peinado-atras':
      cap(0.09, 0.05);
      back(hh * 0.65);
      sides(hh * 0.32, 0.04);
      b.boxC(hw * 0.7, 0.03, hd * 0.6, shade(c, 1.12), 0, HT + 0.065, -0.04);
      break;
    case 'flequillo':
      cap(0.1);
      back(hh * 0.7);
      sides(hh * 0.5);
      b.boxC(hw * 0.86, 0.075, 0.045, c, 0, HT - 0.05, hd / 2 + 0.008);
      break;
    case 'ondulado':
      cap(0.1);
      back(hh * 0.75);
      sides(hh * 0.55, 0.06);
      lumps(3, 0.13);
      for (const s of [-1, 1]) b.boxC(0.07, 0.1, hd * 0.6, c, s * (hw / 2 + 0.04), base + hh * 0.3, -0.03);
      break;
    case 'rizado':
      cap(0.11);
      back(hh * 0.75);
      sides(hh * 0.6, 0.1);
      lumps(5, 0.15);
      break;
    case 'afro':
      b.boxC(hw + 0.2, hh * 0.62, hd + 0.18, c, 0, HT - 0.01, -0.02);
      back(hh * 0.85, 0.16);
      sides(hh * 0.7, 0.14);
      lumps(7, 0.17);
      break;
    case 'media-melena':
      cap(0.1);
      b.boxC(hw + 0.05, hh * 0.92, 0.1, c, 0, HT - hh * 0.46, -hd / 2 - 0.02);
      sides(hh * 0.78, 0.07);
      for (const s of [-1, 1]) b.boxC(0.075, 0.08, hd * 0.45, c, s * (hw / 2 + 0.03), base + hh * 0.18, hd * 0.12);
      break;
    case 'recogido':
      cap(0.1);
      back(hh * 0.7);
      sides(hh * 0.4);
      b.boxC(0.2, 0.15, 0.13, c, 0, base + hh * 0.28, -hd / 2 - 0.08);
      b.boxC(0.21, 0.025, 0.14, tie, 0, base + hh * 0.36, -hd / 2 - 0.08);
      break;
    case 'permanente':
      b.boxC(hw + 0.14, 0.17, hd + 0.12, c, 0, HT + 0.05, -0.02);
      back(hh * 0.8, 0.14);
      sides(hh * 0.62, 0.13);
      lumps(6, 0.15);
      for (const s of [-1, 1]) for (const y of [0.25, 0.45]) b.boxC(0.13, 0.11, 0.13, c, s * (hw / 2 + 0.06), base + hh * y, hd * 0.2);
      break;
    case 'mono':
      cap(0.1);
      back(hh * 0.7);
      sides(hh * 0.45);
      b.boxC(0.22, 0.2, 0.2, c, 0, HT + 0.1, -0.12);
      b.boxC(0.23, 0.03, 0.21, shade(c, 0.85), 0, HT + 0.03, -0.12);
      break;
    case 'cola':
      cap(0.1);
      back(hh * 0.7);
      sides(hh * 0.45);
      b.boxC(0.06, 0.05, 0.06, tie, 0, HT - 0.06, -hd / 2 - 0.06);
      b.boxC(0.1, 0.3, 0.1, c, 0, HT - 0.24, -hd / 2 - 0.07);
      break;
    case 'trenza':
      cap(0.1);
      back(hh * 0.75);
      sides(hh * 0.45);
      for (let i = 0; i < 6; i++) b.boxC(0.08, 0.065, 0.08, shade(c, i % 2 ? 0.88 : 1), (i % 2 ? 0.015 : -0.015), base - 0.02 - i * 0.06, -hd / 2 - 0.04);
      b.boxC(0.05, 0.04, 0.05, tie, 0, base - 0.39, -hd / 2 - 0.04);
      break;
    case 'melena':
      cap(0.1);
      b.boxC(hw + 0.05, hh + 0.12, 0.1, c, 0, HT - (hh + 0.12) / 2, -hd / 2 - 0.02);
      sides(hh * 0.85, 0.07);
      break;
    case 'melena-larga':
      cap(0.1);
      b.boxC(hw + 0.06, hh + 0.36, 0.1, c, 0, HT - (hh + 0.36) / 2, -hd / 2 - 0.02);
      sides(hh + 0.08, 0.07);
      for (const s of [-1, 1]) b.boxC(0.08, 0.22, 0.08, c, s * (hw / 2 - 0.02), base - 0.1, hd / 2 - 0.06);
      break;
    case 'entradas':
      back(hh * 0.62);
      sides(hh * 0.45, 0.05);
      for (const s of [-1, 1]) b.boxC(0.1, 0.05, 0.12, c, s * hw * 0.3, HT + 0.005, -hd * 0.3);
      break;
    case 'calvicie':
      back(hh * 0.58);
      sides(hh * 0.42, 0.05);
      break;
    case 'rapado':
      b.boxC(hw + 0.012, 0.03, hd + 0.012, c, 0, HT + 0.005, 0);
      back(hh * 0.55, 0.03);
      sides(hh * 0.35, 0.02);
      break;
    case 'calvo':
      break;
  }
}

export function addFacialHair(
  b: BlockBatch,
  style: AvatarConfig['facialHair'],
  c: string,
  skin: string,
  f: Face,
) {
  const { hw, hh, hd, base, mouthY, fzH } = f;
  const mustache = (wide: number, tall: number) => b.boxC(wide, tall, 0.02, c, 0, mouthY + 0.03 + tall / 2 - 0.012, fzH + 0.006);
  switch (style) {
    case 'sombra': {
      // Barba de unos días: una sombra del color de la barba pegada a la piel.
      const stub = mixHex(skin, c, 0.4);
      b.boxC(hw * 0.86, mouthY - base - 0.012, 0.012, stub, 0, base + (mouthY - base - 0.012) / 2, fzH - 0.004);
      b.boxC(0.13, 0.03, 0.012, stub, 0, mouthY + 0.03, fzH - 0.004);
      for (const s of [-1, 1]) b.boxC(0.016, hh * 0.45, hd * 0.55, stub, s * (hw / 2 + 0.003), base + hh * 0.22, hd * 0.18);
      break;
    }
    case 'chivo':
      b.boxC(0.075, 0.075, 0.026, c, 0, base + 0.03, fzH + 0.004);
      b.boxC(0.03, 0.02, 0.02, c, 0, mouthY - 0.03, fzH + 0.004);
      break;
    case 'bigote':
      mustache(0.16, 0.03);
      break;
    case 'bigote-grueso':
      mustache(0.2, 0.05);
      for (const s of [-1, 1]) b.boxC(0.03, 0.06, 0.02, c, s * 0.09, mouthY + 0.01, fzH + 0.006);
      break;
    case 'candado':
      mustache(0.15, 0.03);
      b.boxC(0.1, 0.06, 0.02, c, 0, mouthY - 0.05, fzH + 0.004);
      for (const s of [-1, 1]) b.boxC(0.02, 0.07, 0.02, c, s * 0.06, mouthY - 0.01, fzH + 0.004);
      break;
    case 'patillas':
      for (const s of [-1, 1]) b.boxC(0.04, hh * 0.42, 0.1, c, s * (hw / 2 - 0.005), base + hh * 0.42, hd / 2 - 0.06);
      break;
    case 'barba-corta':
      mustache(0.16, 0.03);
      b.boxC(hw * 0.8, 0.07, 0.03, c, 0, base + 0.03, fzH + 0.002);
      for (const s of [-1, 1]) b.boxC(0.035, 0.14, hd * 0.55, c, s * (hw / 2 - 0.005), base + 0.08, hd * 0.18);
      break;
    case 'barba-completa':
      // Cubre la mandíbula y se angosta hacia la punta del mentón.
      mustache(0.17, 0.035);
      b.boxC(hw + 0.01, mouthY - base - 0.01, 0.05, c, 0, base + (mouthY - base - 0.01) / 2, hd / 2 - 0.006);
      b.boxC(hw * 0.7, 0.05, 0.05, c, 0, base - 0.02, hd / 2 - 0.02);
      b.boxC(hw * 0.4, 0.03, 0.045, c, 0, base - 0.055, hd / 2 - 0.03);
      for (const s of [-1, 1]) b.boxC(0.045, 0.2, hd * 0.7, c, s * (hw / 2), base + 0.1, hd * 0.1);
      break;
    case 'ninguno':
      break;
  }
}
