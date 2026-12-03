import type { AvatarConfig } from '@mundoazul/shared';
import { type BlockBatch, shade } from './blocks';
import { type Body, DARK, FOREARM, TORSO_H, UPPER_ARM, WHITE } from './person-body';

/*
 * La prenda de arriba del personaje: el torso con su cuello, botones y
 * bolsillos, su estampado y las mangas. El detalle de la prenda (pañuelo del
 * saco, flecos del poncho, rombos andinos) usa su propia ranura, topTrimColor.
 */

type Pattern = AvatarConfig['pattern'];

/** Torso vestido: tronco, barriga, cuello de piel, detalles de la prenda y su estampado. */
export function addTop(T: BlockBatch, cfg: AvatarConfig, body: Body, rand: () => number) {
  const { skin, topColor: top, topColor2: top2, topTrimColor: trim } = cfg;
  const { bw, bd, fz } = body;
  T.boxC(bw, TORSO_H, bd, top, 0, TORSO_H / 2, 0);
  if (cfg.belly === 1) T.boxC(bw - 0.1, 0.18, 0.05, top, 0, 0.14, bd / 2 + 0.02);
  if (cfg.belly === 2) T.boxC(bw - 0.06, 0.24, 0.09, top, 0, 0.15, bd / 2 + 0.04);
  T.boxC(0.13, 0.05, 0.13, skin, 0, TORSO_H + 0.015, 0); // cuello

  switch (cfg.top) {
    case 'camiseta':
      T.boxC(0.17, 0.03, 0.02, shade(top, 0.84), 0, TORSO_H - 0.022, fz);
      break;
    case 'polo':
      T.boxC(0.22, 0.045, 0.02, shade(top, 0.82), 0, TORSO_H - 0.03, fz);
      T.boxC(0.02, 0.1, 0.012, shade(top, 0.8), 0, TORSO_H - 0.1, fz);
      break;
    case 'camisa':
    case 'guayabera': {
      const collar = cfg.top === 'guayabera' ? shade(top, 0.92) : top2;
      T.boxC(0.1, 0.05, 0.02, collar, -0.055, TORSO_H - 0.02, fz, 0, 0, 0.45);
      T.boxC(0.1, 0.05, 0.02, collar, 0.055, TORSO_H - 0.02, fz, 0, 0, -0.45);
      T.boxC(0.022, TORSO_H - 0.06, 0.012, shade(top, 0.8), 0, (TORSO_H - 0.06) / 2, fz);
      for (let y = 0.07; y < TORSO_H - 0.08; y += 0.08) T.boxC(0.018, 0.018, 0.016, WHITE, 0, y, fz + 0.004);
      if (cfg.top === 'guayabera') {
        for (const x of [-bw * 0.32, -bw * 0.2, bw * 0.2, bw * 0.32]) T.boxC(0.012, TORSO_H - 0.12, 0.012, shade(top, 0.85), x, (TORSO_H - 0.12) / 2 + 0.04, fz);
        for (const x of [-bw * 0.26, bw * 0.26]) T.boxC(0.09, 0.07, 0.012, shade(top, 0.9), x, 0.08, fz + 0.002);
      } else {
        T.boxC(0.08, 0.07, 0.012, shade(top, 0.9), -bw * 0.25, TORSO_H - 0.13, fz + 0.002);
      }
      break;
    }
    case 'blusa':
      T.boxC(0.07, 0.1, 0.02, skin, -0.028, TORSO_H - 0.04, fz, 0, 0, 0.5);
      T.boxC(0.07, 0.1, 0.02, skin, 0.028, TORSO_H - 0.04, fz, 0, 0, -0.5);
      T.boxC(bw + 0.02, 0.045, bd + 0.02, shade(top, 0.86), 0, 0.02, 0);
      break;
    case 'chompa':
      T.boxC(bw + 0.02, 0.06, bd + 0.02, shade(top, 0.8), 0, 0.03, 0);
      T.boxC(0.2, 0.05, 0.18, shade(top, 0.8), 0, TORSO_H - 0.01, 0);
      break;
    case 'chompa-v':
      T.boxC(0.075, 0.13, 0.02, top2, -0.03, TORSO_H - 0.055, fz, 0, 0, 0.42);
      T.boxC(0.075, 0.13, 0.02, top2, 0.03, TORSO_H - 0.055, fz, 0, 0, -0.42);
      T.boxC(0.06, 0.05, 0.022, skin, 0, TORSO_H - 0.02, fz + 0.001);
      T.boxC(bw + 0.02, 0.06, bd + 0.02, shade(top, 0.8), 0, 0.03, 0);
      break;
    case 'cardigan':
      T.boxC(0.15, TORSO_H - 0.02, 0.02, top2, 0, (TORSO_H - 0.02) / 2, fz);
      for (let y = 0.08; y < TORSO_H - 0.06; y += 0.09) T.boxC(0.022, 0.022, 0.02, shade(top, 0.7), 0.095, y, fz + 0.004);
      T.boxC(bw + 0.02, 0.045, bd + 0.02, shade(top, 0.85), 0, 0.022, 0);
      break;
    case 'casaca':
      T.boxC(0.022, TORSO_H - 0.04, 0.014, DARK, 0, (TORSO_H - 0.04) / 2, fz);
      T.boxC(bw - 0.06, 0.08, bd + 0.03, shade(top, 0.8), 0, TORSO_H - 0.01, 0);
      for (const x of [-bw * 0.27, bw * 0.27]) T.boxC(0.1, 0.012, 0.014, shade(top, 0.75), x, 0.12, fz);
      T.boxC(bw + 0.02, 0.05, bd + 0.02, shade(top, 0.82), 0, 0.025, 0);
      break;
    case 'chaqueta':
      for (let y = 0.06; y < TORSO_H - 0.04; y += 0.075) T.boxC(bw + 0.008, 0.014, bd + 0.008, shade(top, 0.8), 0, y, 0);
      T.boxC(0.022, TORSO_H - 0.04, 0.016, DARK, 0, (TORSO_H - 0.04) / 2, fz + 0.002);
      T.boxC(bw - 0.05, 0.09, bd + 0.04, shade(top, 0.88), 0, TORSO_H - 0.005, 0);
      break;
    case 'saco':
      T.boxC(0.12, 0.2, 0.02, top2, 0, TORSO_H - 0.1, fz - 0.002);
      T.boxC(0.06, 0.22, 0.022, shade(top, 0.78), -0.055, TORSO_H - 0.11, fz + 0.002, 0, 0, -0.32);
      T.boxC(0.06, 0.22, 0.022, shade(top, 0.78), 0.055, TORSO_H - 0.11, fz + 0.002, 0, 0, 0.32);
      T.boxC(0.06, 0.03, 0.014, trim, -bw * 0.27, TORSO_H - 0.13, fz + 0.002); // pañuelo del bolsillo
      for (const y of [0.08, 0.15]) T.boxC(0.022, 0.022, 0.02, DARK, 0.03, y, fz + 0.004);
      break;
    case 'chaleco':
      T.boxC(0.11, 0.16, 0.02, top2, 0, TORSO_H - 0.08, fz - 0.002);
      for (let y = 0.06; y < TORSO_H - 0.14; y += 0.07) T.boxC(0.02, 0.02, 0.02, shade(top, 0.7), 0, y, fz + 0.004);
      break;
    case 'poncho':
      T.boxC(bw + 0.18, 0.3, bd + 0.14, top, 0, TORSO_H - 0.15, 0);
      T.boxC(bw + 0.19, 0.06, bd + 0.15, top2, 0, TORSO_H - 0.2, 0);
      for (let x = -(bw + 0.16) / 2; x <= (bw + 0.16) / 2; x += 0.045) T.boxC(0.018, 0.04, bd + 0.15, trim, x, TORSO_H - 0.32, 0); // flecos
      break;
    case 'vestido':
      T.boxC(0.16, 0.04, 0.02, shade(top, 0.82), 0, TORSO_H - 0.03, fz);
      T.boxC(bw + 0.015, 0.035, bd + 0.015, shade(top, 0.78), 0, 0.03, 0);
      break;
    case 'mandil': {
      const front = fz + (cfg.belly ? 0.02 + cfg.belly * 0.02 : 0);
      T.boxC(bw * 0.72, TORSO_H * 0.5, 0.016, top2, 0, TORSO_H * 0.27, front);
      for (const x of [-bw * 0.28, bw * 0.28]) T.boxC(0.025, TORSO_H * 0.5, 0.016, top2, x, TORSO_H * 0.72, fz + 0.002);
      T.boxC(0.12, 0.07, 0.018, shade(top2, 0.88), 0, 0.12, front + 0.003);
      T.boxC(0.16, 0.03, 0.02, shade(top, 0.84), 0, TORSO_H - 0.022, fz);
      break;
    }
    case 'buzo':
      T.boxC(0.24, 0.1, 0.06, shade(top, 0.85), 0, TORSO_H - 0.02, -bd / 2 - 0.02);
      T.boxC(0.2, 0.1, 0.014, shade(top, 0.9), 0, 0.09, fz);
      T.boxC(0.012, 0.09, 0.012, WHITE, -0.03, TORSO_H - 0.07, fz + 0.002);
      T.boxC(0.012, 0.09, 0.012, WHITE, 0.03, TORSO_H - 0.07, fz + 0.002);
      break;
  }
  const target = cfg.top === 'poncho' ? { w: bw + 0.18, d: bd + 0.14, y0: TORSO_H - 0.3, h: 0.3 } : { w: bw, d: bd, y0: 0.06, h: TORSO_H - 0.1 };
  if (cfg.top !== 'mandil') addPattern(T, cfg.pattern, target, top2, trim, rand);
}

/** Estampado sobre una caja de tela: el segundo color dibuja el motivo y el detalle, los rombos andinos. */
export function addPattern(
  b: BlockBatch,
  pattern: Pattern,
  t: { w: number; d: number; y0: number; h: number },
  c2: string,
  trim: string,
  rand: () => number,
) {
  const { w, d, y0, h } = t;
  const fz = d / 2 + 0.004;
  switch (pattern) {
    case 'rayas':
      for (let y = y0 + 0.03; y < y0 + h; y += 0.075) b.boxC(w + 0.006, 0.028, d + 0.006, c2, 0, y, 0);
      break;
    case 'cuadros':
      // Cuadros finos: líneas delgadas y juntas, como una camisa a cuadritos.
      for (let y = y0 + 0.025; y < y0 + h; y += 0.055) b.boxC(w + 0.006, 0.011, d + 0.006, c2, 0, y, 0);
      for (let x = -w / 2 + 0.03; x < w / 2; x += 0.055) {
        b.boxC(0.011, h, 0.012, c2, x, y0 + h / 2, fz);
        b.boxC(0.011, h, 0.012, c2, x, y0 + h / 2, -fz);
      }
      break;
    case 'flores':
      for (let i = 0; i < 14; i++) {
        const x = (rand() - 0.5) * (w - 0.06);
        const y = y0 + 0.03 + rand() * (h - 0.06);
        const z = i % 2 === 0 ? fz : -fz;
        b.boxC(0.038, 0.038, 0.012, c2, x, y, z, 0, 0, Math.PI / 4);
        b.boxC(0.016, 0.016, 0.014, '#F7D35A', x, y, z + Math.sign(z) * 0.003);
      }
      break;
    case 'puntos':
      for (let y = y0 + 0.04; y < y0 + h; y += 0.07) {
        for (let x = -w / 2 + 0.05; x < w / 2 - 0.02; x += 0.07) {
          b.boxC(0.024, 0.024, 0.012, c2, x + ((y * 100) % 2 ? 0.035 : 0), y, fz);
          b.boxC(0.024, 0.024, 0.012, c2, x, y, -fz);
        }
      }
      break;
    case 'andino': {
      const y = y0 + h * 0.55;
      b.boxC(w + 0.006, 0.085, d + 0.006, c2, 0, y, 0);
      for (let x = -w / 2 + 0.04; x < w / 2 - 0.02; x += 0.06) {
        for (const z of [fz + 0.002, -fz - 0.002]) b.boxC(0.04, 0.04, 0.012, trim, x, y, z, 0, 0, Math.PI / 4);
      }
      b.boxC(w + 0.008, 0.014, d + 0.008, trim, 0, y + 0.05, 0);
      b.boxC(w + 0.008, 0.014, d + 0.008, trim, 0, y - 0.05, 0);
      break;
    }
    case 'liso':
      break;
  }
}

/** Brazo y antebrazo: manga corta o larga con su puño, y la mano. */
export function addArm(U: BlockBatch, F: BlockBatch, cfg: AvatarConfig, aw: number) {
  const { skin, topColor: top, topColor2: top2 } = cfg;
  const shortSleeve = cfg.top === 'polo' || cfg.top === 'camiseta' || cfg.top === 'blusa' || cfg.top === 'vestido';
  const sleeve = cfg.top === 'chaleco' ? top2 : top;
  const cuff = cfg.top === 'chompa' || cfg.top === 'chompa-v' || cfg.top === 'casaca' || cfg.top === 'chaqueta' || cfg.top === 'buzo' ? shade(sleeve, 0.8) : null;
  if (shortSleeve) {
    const puff = cfg.top === 'blusa' ? 0.035 : 0.012;
    U.boxC(aw + puff, 0.12, aw + puff, sleeve, 0, -0.06, 0);
    U.boxC(aw, UPPER_ARM - 0.11, aw - 0.005, skin, 0, -0.12 - (UPPER_ARM - 0.12) / 2 + 0.005, 0);
    F.boxC(aw - 0.01, FOREARM - 0.06, aw - 0.015, skin, 0, -(FOREARM - 0.06) / 2, 0);
  } else {
    U.boxC(aw, UPPER_ARM + 0.01, aw, sleeve, 0, -UPPER_ARM / 2 + 0.005, 0);
    if (cfg.pattern === 'rayas') for (let y = -0.05; y > -UPPER_ARM; y -= 0.08) U.boxC(aw + 0.006, 0.025, aw + 0.006, top2, 0, y, 0);
    if (cfg.pattern === 'cuadros') for (let y = -0.03; y > -UPPER_ARM; y -= 0.055) U.boxC(aw + 0.006, 0.011, aw + 0.006, top2, 0, y, 0);
    if (cfg.top === 'chaqueta') for (let y = -0.06; y > -UPPER_ARM; y -= 0.075) U.boxC(aw + 0.006, 0.014, aw + 0.006, shade(top, 0.8), 0, y, 0);
    F.boxC(aw - 0.005, FOREARM - 0.06, aw - 0.005, sleeve, 0, -(FOREARM - 0.06) / 2, 0);
    if (cuff) F.boxC(aw + 0.005, 0.035, aw + 0.005, cuff, 0, -(FOREARM - 0.075), 0);
  }
  F.boxC(aw - 0.015, 0.075, aw - 0.01, skin, 0, -FOREARM + 0.035, 0.005); // mano
}
