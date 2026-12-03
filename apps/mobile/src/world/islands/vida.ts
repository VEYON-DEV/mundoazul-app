import { C, type IslandLayout, type Kit, place, type Pt } from '../kit';
import { cypress, lanternPost, pot, raisedBed, sunflower, veg, wheelbarrow, wildflowers } from './vida-huerta';
import { drinkingFountain, harvestKitchen, restingNook } from './vida-places';
import { terraces } from './vida-terraces';

/*
 * Jardín de la Vida: una huerta en terrazas sube hasta la casa de campo y el
 * invernadero; abajo, junto a las veredas, tres lugares para el bienestar: la
 * cocina de la huerta (comer bien), la fuente con su arroyo (tomar agua) y la
 * pérgola florida (descansar). Lo alto queda al fondo, lo bajo cerca de la
 * cámara, y las veredas a cada estación quedan libres.
 */

const SAND = '#E8D2A2';
const FLAGS = ['#F1E2BE', '#E4CFA3', '#EBD8B0', '#F5E8CA'];
const FRUITS = ['#F59E0B', '#E5484D', '#FCD34D', '#F28C28'];

export function vida(k: Kit): IslandLayout {
  const { b } = k;
  k.base('#79C66A', '#8FD27A');

  // Veredas de lajas: la principal, el ramal a la cocina y la entrada de piedras desde el portal.
  walk(k, [5.6, 4.6], [-10.2, 4.6], 1.6);
  walk(k, [0.35, 4.0], [0.0, 0.3], 1.4);
  steppingStones(k, [[8.4, 10.0], [8.4, 8.8], [6.8, 6.6], [4.8, 4.6]]);
  steppingStones(k, [[4.8, 3.8], [4.8, 2.6]]);
  // Bordillo de piedras y matas al sur de la vereda, sin tapar el ramal ni el rincón de descanso.
  for (let x = -9.6; x < 5.2; x += 0.9 + k.rand() * 0.5) {
    if (Math.abs(x - 0.2) > 1.0 && Math.abs(x + 6.6) > 2.0) b.box(0.4, 0.1, 0.22, k.pick(['#CDB48A', '#D8C29A', '#5AAE4E']), x, 0, 5.52);
  }

  // Fondo: la huerta en terrazas con la casa de campo y el invernadero.
  terraces(k);

  // Comer bien y tomar agua: las dos estaciones.
  harvestKitchen(k, -1.0, -1.6);
  drinkingFountain(k, -11.8, 1.4);

  // Entre la fuente y la cocina: el sendero que sube a la casa, camas de huerta y un limonero.
  walk(k, [-5.8, -2.9], [-5.8, 3.8], 1.2);
  raisedBed(b, -7.9, 0, 1.7, 2.4, ['col', 'zanahoria']);
  raisedBed(b, -7.9, 0, -0.3, 2.4, ['lechuga', 'pimiento']);
  for (const [x, z, s, bloom] of [[-4.6, 0.2, 1.0, '#FCD34D'], [-4.5, 2.6, 0.9, '#F28AB0'], [-0.6, 0.7, 0.8, '#E5484D']] as const) pot(b, x, 0, z, s, bloom);

  // Cerca de la cámara: el rincón de descanso, fresas, hierbas, lavanda y margaritas.
  restingNook(k, -6.6, 7.0);
  raisedBed(b, -1.6, 0, 7.0, 3.0, ['fresa', 'albahaca'], 0.45);
  raisedBed(b, 2.2, 0, 7.2, 2.4, ['tomate', 'pimiento']);
  raisedBed(b, 8.9, 0, 5.4, 2.2, ['lechuga', 'fresa'], 0.45);
  k.npc(-2.2, 6.05, 0, 'garden', true, { hat: 'panuelo-cabeza', top: 'blusa', topColor: '#F2B6C6' });
  for (let x = -9.4; x <= -2.6; x += 0.46) {
    veg(b, 'lavanda', x, 0, 9.5);
    veg(b, 'lavanda', x + 0.23, 0, 10.0);
  }
  wildflowers(k, -6.0, 11.7, 7.0, 1.6, [C.white, C.white, '#FCD34D', '#F28AB0'], 0.55);
  wildflowers(k, 1.4, 10.6, 3.6, 1.8, [C.white, '#C38BE8', '#FCD34D'], 0.55);
  sunflower(b, -8.7, 0, 6.0, 1.7);
  sunflower(b, -9.0, 0, 6.7, 1.4);
  sunflower(b, 0.9, 0, 6.3, 1.5);
  for (const [x, z, s, bloom] of [[-9.0, 7.6, 1.1, '#E5484D'], [3.6, 6.2, 1.0, '#FCD34D'], [4.0, 1.4, 0.8, '#F28AB0']] as const) pot(b, x, 0, z, s, bloom);
  cypress(k, -14.2, 0, 4.6, 3.8);
  cypress(k, -14.3, 0, 10.6, 3.2);

  // Junto a la llegada: hierbas, flores, la carretilla de cosecha y un cerquito.
  raisedBed(b, 2.7, 0, 3.0, 1.6, ['albahaca', 'lechuga'], 0.4);
  k.flowerBed(6.5, 3.0, 1.6, 1.2);
  wheelbarrow(b, 2.9, 1.3, ['#E5484D', '#F28C28', '#6CC24A', '#FCD34D', '#E5484D', '#6CC24A']);
  k.fence(0.9, 5.75, 3.3, 5.75, '#B98552');

  // Faroles de madera junto a las veredas y al pie de la escalera.
  for (const [x, z] of [[-4.2, 5.75], [-0.6, 5.75], [3.6, 5.75], [9.7, 8.4], [6.0, 1.8], [-6.9, -2.9], [-4.7, -2.9], [-9.4, 0.9]] as const) lanternPost(k, x, z);

  // A la derecha: colmenas, frutales y el huerto de árboles que sigue hacia el fondo.
  for (const x of [11.4, 12.4, 13.4]) beehive(k, x, -2.4);
  for (const [i, z] of [-6.0, -9.4, -12.8].entries()) {
    for (const [j, x] of [5.0, 8.0, 11.0, 13.4].entries()) k.tree(x, z, 1.8 + ((i + j) % 2) * 0.3, '#2E9E5B', '#4CBF6A', FRUITS[(i + j) % FRUITS.length]);
  }
  for (const [x, z, h, f] of [
    [10.0, -0.6, 2.0, '#F59E0B'], [13.2, 2.8, 2.3, ''], [12.0, 6.4, 2.1, '#E5484D'], [13.4, 11.6, 2.2, ''],
    [3.6, 12.8, 2.0, '#FCD34D'], [-1.8, 13.2, 2.2, ''], [-10.0, 12.8, 2.0, '#F59E0B'], [-9.6, -1.8, 1.8, '#FCD34D'],
  ] as const) k.tree(x, z, h, '#2E9E5B', '#4CBF6A', f || undefined);
  k.bush(10.6, 3.4);
  k.bush(6.6, 9.4, '#5AAE4E', '#FCD34D');
  k.bush(-12.4, 10.4, '#5AAE4E', C.white);

  // Con la esfera: más flores (2), banderines sobre la cocina (3) y una palta dorada gigante (4).
  k.flowerBed(-3.6, 9.9, 2.4, 0.8, 2);
  k.flowerBed(5.8, 8.9, 2.2, 0.8, 2);
  k.bloom(2);
  k.bunting(-3.5, -0.1, 1.5, -0.1, 3, 2.5);
  k.bloom(4, 16);
  k.deco(4).box(1.2, 0.3, 1.2, C.stone, 11.4, 0, 8.6).box(0.9, 1.0, 0.8, '#FCD34D', 11.4, 0.3, 8.6).box(0.6, 0.6, 0.6, '#F2B233', 11.4, 1.3, 8.6).box(0.1, 0.25, 0.1, '#7A4E2D', 11.4, 1.9, 8.6);

  // Paseantes por la vereda principal.
  k.walker([[-8.8, 4.85], [3.6, 4.85]], 0.5, 0.2, true, false, { hand: 'canasta' });
  k.walker([[3.8, 4.3], [-7.0, 4.3]], 0.4, 0.7, true, true);

  return {
    heart: [-4.8, 1.0, 0.6],
    insideDist: 24,
    route: [[8.4, 8.8], [6.8, 6.6], [4.8, 4.6], [4.8, 3.2]],
    orb: [7.4, 0.4],
  };
}

/** Vereda recta de arena con lajas en dos hileras, de `a` a `c` (puede ir en diagonal). */
function walk(k: Kit, a: Pt, c: Pt, w: number) {
  const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
  const r = Math.atan2(c[0] - a[0], c[1] - a[1]);
  const mx = (a[0] + c[0]) / 2;
  const mz = (a[1] + c[1]) / 2;
  const at = place(mx, mz, r);
  k.b.box(w, 0.04, len + 0.4, SAND, mx, 0, mz, r);
  for (let s = -len / 2; s < len / 2; s += 0.72) {
    for (const side of [-1, 1]) {
      const [x, z] = at(side * w * 0.23, s + (side > 0 ? 0.36 : 0) + 0.2);
      k.b.box(w * 0.42, 0.05, 0.6, k.pick(FLAGS), x, 0, z, r + (k.rand() - 0.5) * 0.12);
    }
  }
}

/** Piedras grandes y planas sobre el pasto, una tras otra, siguiendo los puntos. */
function steppingStones(k: Kit, pts: readonly Pt[]) {
  pts.slice(1).forEach((c, i) => {
    const a = pts[i]!;
    const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
    const r = Math.atan2(c[0] - a[0], c[1] - a[1]);
    for (let s = 0; s < len; s += 0.8) {
      const t = s / len;
      k.b.box(1.0, 0.06, 0.66, k.pick(FLAGS), a[0] + (c[0] - a[0]) * t, 0, a[1] + (c[1] - a[1]) * t, r + (k.rand() - 0.5) * 0.3);
    }
  });
}

/** Colmena de cajones apilados. */
function beehive(k: Kit, x: number, z: number) {
  k.b.box(0.7, 0.2, 0.7, C.wood, x, 0, z).box(0.6, 0.32, 0.6, C.white, x, 0.2, z).box(0.6, 0.32, 0.6, '#FCD34D', x, 0.52, z).box(0.72, 0.1, 0.72, C.woodDark, x, 0.84, z);
}
