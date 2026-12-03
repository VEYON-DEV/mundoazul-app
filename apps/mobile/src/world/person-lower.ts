import type { AvatarConfig } from '@mundoazul/shared';
import { type BlockBatch, shade } from './blocks';
import { type Body, DARK, GOLD, SHIN, THIGH, WHITE } from './person-body';
import { addPattern } from './person-upper';

/*
 * De la cintura abajo: la cadera con cinturón, faldas y la falda del vestido,
 * las piernas y los zapatos. La pollera lleva su ribete (bottomTrimColor) y su
 * franja (bottomColor2) como ranuras propias.
 */

/** La falda del vestido sale de la prenda de arriba; las demás, de la de abajo. */
export const wearsSkirt = (cfg: AvatarConfig) => cfg.top === 'vestido' || cfg.bottom === 'falda' || cfg.bottom === 'falda-larga' || cfg.bottom === 'pollera';

/** Cadera: pelvis, cinturón, faldas y el delantal del mandil. */
export function addPelvis(P: BlockBatch, cfg: AvatarConfig, body: Body, rand: () => number) {
  const { tw, td } = body;
  const { topColor: top, bottomColor: bottom } = cfg;
  const dressSkirt = cfg.top === 'vestido';
  P.boxC(tw - 0.02, 0.1, td - 0.02, dressSkirt ? top : bottom, 0, -0.04, 0);
  if (!dressSkirt && (cfg.bottom === 'pantalon' || cfg.bottom === 'jean')) {
    P.boxC(tw + 0.005, 0.03, td + 0.005, DARK, 0, 0.005, 0);
    P.boxC(0.04, 0.03, 0.012, GOLD, 0, 0.005, td / 2 + 0.006);
  }
  if (dressSkirt) {
    P.boxC(tw + 0.09, 0.27, td + 0.09, top, 0, -0.11, 0);
    addPattern(P, cfg.pattern, { w: tw + 0.09, d: td + 0.09, y0: -0.23, h: 0.24 }, cfg.topColor2, cfg.topTrimColor, rand);
  } else if (cfg.bottom === 'falda') {
    P.boxC(tw + 0.07, 0.23, td + 0.07, bottom, 0, -0.095, 0);
  } else if (cfg.bottom === 'falda-larga') {
    P.boxC(tw + 0.11, 0.33, td + 0.11, bottom, 0, -0.145, 0);
    P.boxC(tw + 0.115, 0.03, td + 0.115, shade(bottom, 0.82), 0, -0.29, 0);
  } else if (cfg.bottom === 'pollera') {
    P.boxC(tw + 0.12, 0.12, td + 0.12, bottom, 0, -0.06, 0);
    P.boxC(tw + 0.2, 0.24, td + 0.2, bottom, 0, -0.2, 0);
    P.boxC(tw + 0.205, 0.035, td + 0.205, cfg.bottomTrimColor, 0, -0.27, 0);
    P.boxC(tw + 0.205, 0.018, td + 0.205, cfg.bottomColor2, 0, -0.22, 0);
  }
  if (cfg.top === 'mandil') {
    const skirtOut = cfg.bottom === 'pollera' ? 0.1 : cfg.bottom === 'falda-larga' ? 0.06 : cfg.bottom === 'falda' ? 0.04 : 0;
    P.boxC(tw * 0.72, 0.3, 0.016, cfg.topColor2, 0, -0.12, td / 2 + skirtOut + 0.012);
    P.boxC(tw + 0.01, 0.03, td + 0.01, cfg.topColor2, 0, 0.0, 0);
  }
}

/** Muslo y canilla de un lado, con el pantalón (o la piel bajo la falda) y el zapato. */
export function addLeg(Th: BlockBatch, Sh: BlockBatch, cfg: AvatarConfig, lw: number, side: -1 | 1) {
  const { skin, bottomColor: bottom } = cfg;
  const dressSkirt = cfg.top === 'vestido';
  const pants = !wearsSkirt(cfg);
  const thighColor = pants ? bottom : skin;
  const shinColor = pants && cfg.bottom !== 'bermuda' ? bottom : skin;
  Th.boxC(lw, THIGH + 0.02, lw + 0.01, thighColor, 0, -THIGH / 2, 0);
  Sh.boxC(lw - 0.01, SHIN - 0.03, lw, shinColor, 0, -(SHIN - 0.03) / 2, 0);
  if (cfg.bottom === 'bermuda' && !dressSkirt) Th.boxC(lw + 0.012, 0.03, lw + 0.022, shade(bottom, 0.85), 0, -THIGH + 0.01, 0);
  if (cfg.bottom === 'jean' && !dressSkirt) {
    Th.boxC(0.008, THIGH, 0.008, shade(bottom, 1.3), side * (lw / 2 + 0.002), -THIGH / 2, 0);
    Sh.boxC(0.008, SHIN - 0.04, 0.008, shade(bottom, 1.3), side * (lw / 2 + 0.002), -(SHIN - 0.04) / 2, 0);
  }
  if (cfg.bottom === 'buzo' && !dressSkirt) {
    Th.boxC(0.012, THIGH, 0.03, WHITE, side * (lw / 2 + 0.003), -THIGH / 2, 0);
    Sh.boxC(0.012, SHIN - 0.05, 0.03, WHITE, side * (lw / 2 + 0.003), -(SHIN - 0.05) / 2, 0);
  }
  addShoe(Sh, cfg.shoes, cfg.shoesColor, skin, lw);
}

function addShoe(b: BlockBatch, style: AvatarConfig['shoes'], c: string, skin: string, lw: number) {
  const y = -SHIN;
  switch (style) {
    case 'zapatos':
      b.boxC(lw + 0.012, 0.065, lw + 0.085, c, 0, y + 0.032, 0.035);
      b.boxC(lw + 0.016, 0.02, lw + 0.09, DARK, 0, y + 0.01, 0.035);
      break;
    case 'mocasines':
      b.boxC(lw + 0.01, 0.055, lw + 0.075, c, 0, y + 0.028, 0.03);
      b.boxC(lw - 0.03, 0.012, 0.03, shade(c, 0.75), 0, y + 0.058, 0.08);
      break;
    case 'zapatillas':
      b.boxC(lw + 0.02, 0.075, lw + 0.09, c, 0, y + 0.045, 0.035);
      b.boxC(lw + 0.025, 0.028, lw + 0.095, WHITE, 0, y + 0.014, 0.035);
      for (const z of [0.05, 0.08]) b.boxC(lw - 0.03, 0.01, 0.012, WHITE, 0, y + 0.084, z);
      break;
    case 'sandalias':
      b.boxC(lw + 0.012, 0.022, lw + 0.08, '#7A5136', 0, y + 0.011, 0.03);
      b.boxC(lw - 0.01, 0.035, lw + 0.06, skin, 0, y + 0.035, 0.03);
      for (const z of [0.0, 0.06]) b.boxC(lw + 0.004, 0.02, 0.03, c, 0, y + 0.045, z);
      break;
    case 'botas':
      b.boxC(lw + 0.016, 0.15, lw + 0.016, c, 0, y + 0.1, 0);
      b.boxC(lw + 0.016, 0.07, lw + 0.08, c, 0, y + 0.035, 0.035);
      b.boxC(lw + 0.02, 0.02, lw + 0.085, DARK, 0, y + 0.01, 0.035);
      break;
    case 'pantuflas': {
      const fluffy = shade(c, 1.15);
      b.boxC(lw + 0.04, 0.07, lw + 0.1, fluffy, 0, y + 0.035, 0.035);
      b.boxC(0.05, 0.05, 0.05, WHITE, 0, y + 0.08, 0.08);
      break;
    }
  }
}
