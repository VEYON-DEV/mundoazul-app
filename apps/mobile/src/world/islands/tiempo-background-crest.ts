import { choose, H, type Hill, rnd } from './tiempo-background-kit';
import { T } from './tiempo-parts';

/*
 * Lo más alto del cerro y su vegetación: la peña de la esquina de atrás en
 * estratos de roca (cada uno con su cornisa clara y su mata de pasto), con
 * una ermita en la cima; cipreses de alturas y talles distintos, pinos
 * piñoneros de copa plana, olivos y matas. Arriba la roca va más clara y fría.
 */

/** Estrato de roca: x, z, ancho, fondo, base, alto. Del pie de la peña a la cima. */
const STRATA = [
  [-13.8, -13.1, 2.3, 3.6, 4.4, 1.2],
  [-12.5, -14.3, 1.3, 1.2, 4.4, 1.9],
  [-14.0, -13.6, 2.0, 2.6, 5.6, 1.1],
  [-14.3, -14.1, 1.4, 1.7, 6.7, 1.1],
  [-14.5, -14.4, 0.95, 1.1, 7.8, 0.9],
  [-14.5, -9.0, 1.0, 2.4, 3.2, 1.1],
  [-14.6, -9.6, 0.7, 1.2, 4.3, 0.8],
] as const;

/** La peña: cada estrato con su cara de roca, una cornisa saliente clara, pasto arriba y piedras sueltas. */
export function crest(hill: Hill) {
  const { b } = hill;
  STRATA.forEach(([x, z, w, d, y, h], i) => {
    // Más alto, más claro: la lejanía se lee por el tono.
    const face = y > 6.5 ? H.rockFar : y > 5 ? H.rockLight : i % 2 ? H.rock2 : H.rock;
    b.box(w, h * 0.55, d, face, x, y, z).box(w - 0.12, h * 0.45, d - 0.1, face === H.rock ? H.rock2 : H.rock, x - 0.06, y + h * 0.55, z - 0.05);
    // Cornisa del estrato y rebabas que rompen la arista que ve la cámara.
    b.box(w * 0.6, 0.16, 0.24, H.rockLight, x + w * 0.12, y + h * 0.5, z + d / 2 + 0.06);
    b.box(0.24, h * 0.5, d * 0.5, H.rockLight, x + w / 2 + 0.06, y + h * 0.2, z + d * 0.1);
    b.box(w * 0.7, 0.12, d * 0.6, H.rockGrass, x - w * 0.1, y + h, z - d * 0.12);
    if (h > 1) b.box(rnd(hill, 0.4, 0.6), rnd(hill, 0.3, 0.5), rnd(hill, 0.4, 0.6), H.rock2, x + w / 2 - 0.1, y, z + d / 2 + 0.1);
  });
  // Pasto que cuelga de las cornisas y matas en los rellanos.
  for (const [x, z, y] of [[-12.6, -11.4, 5.6], [-13.4, -12.4, 6.7], [-13.7, -13.2, 7.8], [-11.9, -13.7, 6.3], [-14.1, -7.8, 4.3]] as const) {
    hill.fol.box(0.6, 0.3, 0.5, T.leaf, x, y - 0.06, z).box(0.36, 0.2, 0.34, H.rockGrass, x + 0.16, y + 0.2, z - 0.1);
  }
  hermitage(hill, -14.45, -14.35, 8.7);
  pine(hill, -12.9, -12.0, 5.6, 1.0, 0.1);
  pine(hill, -13.5, -13.3, 7.8, 0.8, -0.12);
  pine(hill, -12.4, -14.2, 6.3, 0.7, 0.06);
  cypress(hill, -12.95, -11.25, 4.4, 2.4, 0.9);
  cypress(hill, -14.4, -10.6, 3.2, 2.6, 0.8);
}

/** Ermita de la cima: cubo de cal con su espadaña, tejado de barro y cruz. */
function hermitage(hill: Hill, x: number, z: number, y: number) {
  hill.b.box(0.9, 0.8, 0.9, '#F4ECDD', x, y, z).box(1.06, 0.12, 1.06, T.farRoof, x, y + 0.8, z).box(0.6, 0.18, 0.6, T.farRoof, x, y + 0.92, z);
  hill.b.box(0.5, 0.42, 0.14, '#F4ECDD', x + 0.1, y + 0.92, z + 0.38).box(0.18, 0.18, 0.06, '#4A4E5E', x + 0.1, y + 1.06, z + 0.46);
  hill.b.box(0.24, 0.42, 0.04, '#6B4228', x, y, z + 0.46).box(0.06, 0.3, 0.06, T.gold, x + 0.1, y + 1.34, z + 0.38);
}

/**
 * Ciprés del cerro: columna que se afina en cuatro tramos. `slim` lo hace más
 * angosto; cada uno lleva su tono para que la hilera no parezca clonada.
 */
export function cypress(hill: Hill, x: number, z: number, y: number, h: number, slim = 1) {
  const c1 = choose(hill, [T.cypress, '#2A5E35', T.cypress, '#356F40']);
  const c2 = choose(hill, [T.cypress2, '#43874D', T.cypress2]);
  const s = 0.8 * slim;
  hill.b.box(0.18, 0.36, 0.18, '#7A4E2D', x, y, z);
  hill.fol.box(s, h * 0.38, s, c1, x, y + 0.3, z).box(s * 0.84, h * 0.28, s * 0.84, c2, x + 0.03, y + 0.3 + h * 0.38, z - 0.02);
  hill.fol.box(s * 0.6, h * 0.2, s * 0.6, c1, x, y + 0.3 + h * 0.66, z).box(s * 0.3, h * 0.14, s * 0.3, c2, x - 0.02, y + 0.3 + h * 0.86, z);
}

/** Pino piñonero: tronco algo inclinado y copa plana y ancha en dos pisos. */
export function pine(hill: Hill, x: number, z: number, y: number, s = 1, lean = 0) {
  const h = 1.5 * s;
  const tx = x + Math.sin(lean) * h;
  hill.b.boxC(0.16, h, 0.16, '#7A4E2D', x + Math.sin(lean) * h * 0.5, y + h / 2, z, 0, 0, -lean);
  hill.fol.box(1.8 * s, 0.36 * s, 1.4 * s, H.pine, tx, y + h - 0.1, z).box(1.2 * s, 0.3 * s, 1.0 * s, H.pine2, tx - 0.1 * s, y + h + 0.24 * s, z + 0.06);
  hill.fol.box(0.7 * s, 0.24 * s, 0.6 * s, H.pine2, tx + 0.7 * s, y + h - 0.2, z + 0.2);
}

/** Olivo: tronco corto y copa gris verdosa redondeada. */
export function olive(hill: Hill, x: number, z: number, y: number, s = 1) {
  hill.b.box(0.2, 0.55 * s, 0.2, '#8A6A4A', x, y, z).box(0.12, 0.3, 0.12, '#8A6A4A', x + 0.14, y + 0.4 * s, z);
  hill.fol.box(1.0 * s, 0.5 * s, 0.9 * s, H.olive, x, y + 0.5 * s, z).box(0.66 * s, 0.34 * s, 0.6 * s, H.olive2, x + 0.1, y + 0.92 * s, z - 0.06);
}
