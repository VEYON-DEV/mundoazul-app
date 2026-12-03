import * as THREE from 'three';
import type { BlockBatch } from '../blocks';
import { C, type Kit, place } from '../kit';

/*
 * Lugares de Ciudad Digital donde se aprende: el pabellón de los mensajes, el
 * puesto para evitar estafas, el quiosco de videollamadas y la escultura de la
 * plaza. Todo va a las mallas por lotes del kit; `lit` es la malla que brilla
 * (o la fija, si la isla duerme). Techos abiertos o cortos: la cámara mira desde
 * arriba y tiene que ver la mesa, la pantalla y a los vecinos.
 */

/** Piedra clara y cálida, turquesa y azulejo. */
export const DG = {
  stone: '#EFE4CD',
  stone2: '#E4D6BA',
  stoneDark: '#CFBA96',
  wall: '#F7EEDD',
  wall2: '#F1D9B4',
  wall3: '#F6E6CE',
  turq: '#1FA6B6',
  deep: '#127C8D',
  azul: '#2F6FC0',
  terra: '#C9653D',
  terra2: '#DB7B4E',
  orange: '#F08A3C',
  glow: '#8FF0F4',
  warm: '#FFD98A',
  screen: '#1B2B44',
  pink: '#E0479E',
  leaf: '#3E9B48',
  leaf2: '#5DBB4C',
  water: '#3FA7D6',
  water2: '#7CCDEB',
} as const;

const RING_GEO = new THREE.TorusGeometry(1, 0.05, 4, 32);

/** Cajas de una pieza girada `r` sobre (x, z), en coordenadas locales con el frente hacia +z. */
function turned(batch: BlockBatch, x: number, z: number, r: number) {
  const at = place(x, z, r);
  return (w: number, h: number, d: number, c: string, lx: number, y: number, lz: number) => {
    const [px, pz] = at(lx, lz);
    batch.box(w, h, d, c, px, y, pz, r);
  };
}

/** Maceta de barro con flores. */
export function pot(b: BlockBatch, x: number, z: number, bloom: string = DG.pink, y = 0) {
  b.box(0.5, 0.42, 0.5, DG.terra, x, y, z).box(0.42, 0.05, 0.42, C.soil, x, y + 0.42, z);
  b.box(0.56, 0.36, 0.56, DG.leaf, x, y + 0.45, z).box(0.36, 0.24, 0.36, DG.leaf2, x + 0.05, y + 0.78, z - 0.04);
  b.box(0.16, 0.14, 0.16, bloom, x + 0.18, y + 0.8, z + 0.16).box(0.14, 0.12, 0.14, bloom, x - 0.2, y + 0.7, z + 0.2).box(0.14, 0.12, 0.14, C.white, x - 0.08, y + 0.92, z - 0.18);
}

/** Pabellón de los Mensajes: pérgola sin techo macizo, mesa de demostración con un celular grande y letrero con un sobre. */
export function learningPavilion(k: Kit, lit: BlockBatch, x: number, z: number) {
  const { b } = k;
  const front = z + 2.15;
  const back = z - 2.15;
  b.box(7.4, 0.18, 4.6, DG.stoneDark, x, 0, z).box(7.0, 0.02, 4.2, DG.stone, x, 0.18, z);
  // Muro del fondo y muro izquierdo; el lado derecho, abierto, con pilares y jardinera.
  b.box(7.4, 3.4, 0.35, DG.wall, x, 0.18, back + 0.1);
  b.box(0.35, 3.4, 4.4, DG.wall2, x - 3.55, 0.18, z);
  for (const [px, pz] of [[x - 3.55, front - 0.1], [x + 3.5, front - 0.1], [x + 3.5, back + 0.1]] as const) b.box(0.4, 3.4, 0.4, DG.wall, px, 0.18, pz);
  b.box(0.35, 0.6, 3.0, DG.stoneDark, x + 3.5, 0.18, z - 0.5).box(0.3, 0.3, 2.9, DG.leaf, x + 3.5, 0.78, z - 0.5);
  for (const dz of [-1.6, -0.9, -0.2, 0.5]) b.box(0.18, 0.16, 0.18, dz > 0 ? C.white : DG.pink, x + 3.55, 1.06, z + dz);
  // Dintel pintado a franjas, pérgola de madera y un toldo a rayas sobre la mitad del fondo.
  b.box(7.6, 0.42, 0.42, DG.wall, x, 3.3, front - 0.1);
  for (let i = 0; i < 18; i++) b.box(0.42, 0.28, 0.04, i % 2 ? C.white : DG.azul, x - 3.57 + i * 0.42, 3.37, front + 0.12);
  for (let i = 0; i < 10; i++) b.box(0.14, 0.16, 4.5, C.wood, x - 3.4 + i * 0.755, 3.72, z);
  for (const pz of [front - 0.1, back + 0.1]) b.box(7.5, 0.16, 0.16, C.woodDark, x, 3.58, pz);
  for (let i = 0; i < 15; i++) b.box(0.5, 0.05, 2.0, i % 2 ? C.white : DG.azul, x - 3.5 + i * 0.5, 3.88, back + 1.1);
  for (const [vx, vz] of [[-3.0, 0.4], [-1.5, 1.6], [2.6, 1.2], [1.1, -0.2]] as const) {
    b.box(0.9, 0.22, 0.7, DG.leaf, x + vx, 3.88, z + vz).box(0.2, 0.16, 0.2, DG.pink, x + vx + 0.25, 4.08, z + vz + 0.1);
  }
  // Foquitos cálidos bajo el dintel.
  for (let i = 0; i < 12; i++) lit.box(0.1, 0.12, 0.1, DG.warm, x - 3.3 + i * 0.6, 3.18, front - 0.05);

  // Estantes con libros y la pantalla de práctica con burbujas de chat.
  for (const sx of [-2.4, 2.4]) {
    b.box(1.5, 2.3, 0.36, C.woodDark, x + sx, 0.18, back + 0.45);
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < 3; i++) b.box(0.36, 0.42, 0.26, C.flags[(row * 3 + i + (sx > 0 ? 2 : 0)) % 6]!, x + sx - 0.45 + i * 0.45, 0.45 + row * 0.62, back + 0.56);
    }
  }
  b.box(2.3, 1.35, 0.08, DG.screen, x, 1.2, back + 0.3);
  lit.box(2.1, 1.15, 0.03, '#DDF4FA', x, 1.3, back + 0.35);
  for (const [bx, by, bw, c] of [[-0.4, 2.1, 1.0, C.white], [0.45, 1.8, 0.9, DG.turq], [-0.35, 1.5, 1.1, C.white]] as const) lit.box(bw, 0.2, 0.03, c, x + bx, by, back + 0.38);

  // Mesa de demostración: el celular grande mira a la cámara y a quien llega.
  const tz = z + 1.0;
  b.box(3.0, 0.1, 1.1, C.wood, x, 0.63, tz);
  for (const [lx, lz] of [[-1.35, -0.45], [1.35, -0.45], [-1.35, 0.45], [1.35, 0.45]] as const) b.box(0.1, 0.45, 0.1, C.woodDark, x + lx, 0.18, tz + lz);
  b.box(0.36, 0.08, 0.3, C.metal, x, 0.73, tz - 0.1).box(0.74, 1.18, 0.1, DG.screen, x, 0.81, tz - 0.12);
  lit.box(0.6, 1.0, 0.03, '#C8F4FA', x, 0.9, tz - 0.06);
  for (const [bx, by, c] of [[-0.08, 1.62, C.white], [0.1, 1.4, DG.turq], [-0.06, 1.18, C.white]] as const) lit.box(0.36, 0.13, 0.03, c, x + bx, by, tz - 0.04);
  for (const sx of [-1.3, 1.3]) {
    // Tableta y taza frente a cada alumno.
    b.box(0.42, 0.03, 0.32, DG.screen, x + sx, 0.73, tz - 0.25).box(0.12, 0.12, 0.12, C.white, x + sx + 0.38, 0.73, tz - 0.3);
    lit.box(0.34, 0.02, 0.24, DG.glow, x + sx, 0.76, tz - 0.25);
    b.box(0.42, 0.22, 0.42, C.woodDark, x + sx, 0.18, tz - 0.9);
  }
  // Lámparas colgantes sobre la mesa.
  for (const lx of [-0.9, 0.9]) {
    b.box(0.03, 0.85, 0.03, C.metal, x + lx, 2.85, tz);
    k.light(0.34, 0.22, 0.34, x + lx, 2.63, tz, lit === b ? -1 : 0, DG.warm);
  }
  // Dos alumnos sentados con su tableta y alguien que les explica.
  for (const sx of [-1.3, 1.3]) k.npc(x + sx, tz - 0.9, 0, 'sit').root.position.y = 0.18;
  k.npc(x + 2.0, tz + 0.15, -1.07, 'talk', false).root.position.y = 0.18;

  // Letrero sobre el dintel (la marca de la estación flota justo encima) y bandera con sobre en el pilar.
  b.box(1.5, 0.62, 0.1, DG.azul, x, 3.68, front + 0.14);
  envelope(lit, x, 3.76, front + 0.2, 0);
  b.box(0.06, 0.62, 0.72, DG.azul, x + 3.78, 2.15, front - 0.3).box(0.5, 0.05, 0.05, C.metal, x + 3.6, 2.8, front - 0.3);
  envelope(lit, x + 3.82, 2.24, front - 0.3, Math.PI / 2);
}

/** Sobre blanco con su solapa: el ícono de los Mensajes. */
function envelope(lit: BlockBatch, x: number, y: number, z: number, r: number) {
  const box = turned(lit, x, z, r);
  box(0.68, 0.44, 0.04, C.white, 0, y, 0);
  for (const [lx, ly] of [[-0.26, 0.34], [-0.13, 0.25], [0, 0.16], [0.13, 0.25], [0.26, 0.34]] as const) box(0.13, 0.08, 0.03, DG.azul, lx, y + ly, 0.03);
}

/** Puesto para evitar estafas: monitor con alerta roja, candado y escudo; un vecino ayuda a otra a revisar. */
export function scamDesk(k: Kit, lit: BlockBatch, x: number, z: number, r: number) {
  const box = turned(k.b, x, z, r);
  const glow = turned(lit, x, z, r);
  const at = place(x, z, r);
  box(3.5, 0.12, 2.7, DG.stoneDark, 0, 0, 0.05);
  box(3.5, 3.3, 0.3, DG.wall3, 0, 0.12, -1.15);
  // Muro izquierdo corto: desde la cámara se ve el candado del fondo.
  box(0.3, 3.3, 0.8, DG.wall3, -1.6, 0.12, -0.9);
  for (const lx of [-1.6, 1.6]) box(0.26, 2.75, 0.26, DG.stoneDark, lx, 0.12, 0.45);
  // Toldo naranja y blanco, corto para que se vea el escritorio desde arriba.
  for (let i = 0; i < 9; i++) {
    const lx = -1.6 + (i + 0.5) * 0.4;
    box(0.4, 0.08, 0.92, i % 2 ? C.white : DG.orange, lx, 2.87, -0.74);
    box(0.4, 0.08, 0.82, i % 2 ? C.white : DG.orange, lx, 2.7, 0.08);
  }
  // Escritorio con el monitor de la alerta.
  box(2.2, 0.6, 0.75, C.wood, 0.1, 0.12, 0.05);
  box(0.6, 0.03, 0.24, '#DDE3EA', -0.2, 0.72, 0.3);
  box(0.12, 0.24, 0.12, C.metal, -0.2, 0.72, -0.1);
  box(1.12, 0.76, 0.08, DG.screen, -0.2, 0.92, -0.08);
  glow(1.0, 0.64, 0.03, C.white, -0.2, 0.98, -0.025);
  [0.62, 0.48, 0.34, 0.2].forEach((w, i) => glow(w, 0.11, 0.03, '#E5484D', -0.2, 1.04 + i * 0.11, 0.0));
  glow(0.06, 0.2, 0.03, C.white, -0.2, 1.16, 0.02);
  glow(0.06, 0.06, 0.03, C.white, -0.2, 1.07, 0.02);
  box(0.42, 0.22, 0.42, C.woodDark, -0.2, 0.12, 0.95);
  // Candado en el muro y escudo arriba del toldo: la marca flota sobre el puesto.
  box(0.78, 0.78, 0.06, DG.azul, -1.05, 0.95, -0.97);
  const [lx, lz] = at(-1.05, -0.92);
  k.pixels(['.WWW.', 'W...W', 'WWWWW', 'WW.WW', 'WWWWW'], { W: C.white }, lx, 1.1, lz, 0.1, r);
  box(1.0, 0.55, 0.06, DG.orange, 0, 2.97, -0.97);
  const [sx, sz] = at(0, -0.92);
  k.pixels(['WWWWW', 'WWWWW', '.WWW.', '..W..'], { W: C.white }, sx, 3.04, sz, 0.1, r);
  // Pizarra en la vereda con el escudo y macetas a los lados.
  const [cx, cz] = at(-1.75, 1.75);
  k.b.box(0.72, 1.0, 0.1, C.woodDark, cx, 0, cz, 0.6).box(0.6, 0.76, 0.03, '#2E3A3F', cx + 0.03, 0.14, cz + 0.05, 0.6);
  k.pixels(['WWW', 'WWW', '.W.'], { W: '#F4F1E8' }, cx + 0.05, 0.42, cz + 0.08, 0.12, 0.6);
  for (const [px, pz] of [at(1.95, 1.0), at(-1.95, 0.9)]) pot(k.b, px, pz, DG.orange);
  // Un vecino ayuda desde detrás del escritorio; otro revisa sentado.
  const [hx, hz] = at(0.6, -0.6);
  k.npc(hx, hz, r, 'talk', true).root.position.y = 0.12;
  const [ux, uz] = at(-0.2, 0.95);
  k.npc(ux, uz, r + Math.PI, 'sit', true).root.position.y = 0.12;
}

/** Quiosco de videollamadas: pantalla grande con una abuela sonriendo, cámara arriba y mostrador. */
export function videoKiosk(k: Kit, lit: BlockBatch, x: number, z: number) {
  const { b } = k;
  b.box(3.2, 0.2, 2.0, DG.stoneDark, x, 0, z - 0.1);
  b.box(2.6, 2.7, 0.45, DG.turq, x, 0.2, z - 0.75);
  for (const sx of [-1, 1]) b.box(0.3, 2.7, 0.9, DG.deep, x + sx * 1.3, 0.2, z - 0.55);
  // Alero corto: no tapa la pantalla desde arriba.
  b.box(3.1, 0.25, 0.95, DG.turq, x, 2.9, z - 0.6).box(3.15, 0.08, 1.0, C.white, x, 3.15, z - 0.6);
  k.light(2.7, 0.06, 0.06, x, 2.84, z - 0.12, lit === b ? -1 : 0, '#E9FBFF', C.white);
  // Pantalla: fondo celeste, la abuela con lentes y su ventanita propia.
  b.box(1.9, 1.5, 0.1, DG.screen, x, 0.85, z - 0.48);
  const sz = z - 0.415;
  const fz = z - 0.39;
  lit.box(1.7, 1.3, 0.03, '#BFE9F7', x, 0.95, sz);
  // Fondo de la cara al ras; lentes, sonrisa y la carita de la ventanita, un poco delante.
  const y0 = 1.05;
  for (const [w, h, dx, dy, c, dz] of [
    [0.84, 0.3, 0, 0, '#F28AB0', 0],
    [0.56, 0.55, 0, 0.3, '#F2C9A0', 0],
    [0.74, 0.18, 0, 0.8, '#F4F4F4', 0],
    [0.12, 0.42, -0.34, 0.42, '#F4F4F4', 0],
    [0.12, 0.42, 0.34, 0.42, '#F4F4F4', 0],
    [0.34, 0.26, 0.6, 0.02, '#9FD3E6', 0],
    [0.17, 0.11, -0.13, 0.57, '#3B3B3B', 0.012],
    [0.17, 0.11, 0.13, 0.57, '#3B3B3B', 0.012],
    [0.22, 0.05, 0, 0.4, '#C2415B', 0.012],
    [0.12, 0.12, 0.6, 0.06, '#C98E62', 0.012],
  ] as const) lit.box(w, h, 0.03, c, x + dx, y0 + dy, fz + dz);
  // Mostrador con botones de llamar y colgar y un teléfono; cámara para la foto sobre el alero.
  b.box(2.2, 0.75, 0.5, '#F4FAFB', x, 0.2, z - 0.1).box(2.3, 0.06, 0.6, DG.deep, x, 0.95, z - 0.1);
  lit.box(0.22, 0.22, 0.04, '#2E9E5B', x - 0.4, 0.5, z + 0.16);
  lit.box(0.22, 0.22, 0.04, '#E5484D', x + 0.4, 0.5, z + 0.16);
  b.box(0.34, 0.1, 0.22, DG.screen, x + 0.7, 1.01, z - 0.12);
  b.box(0.5, 0.32, 0.32, DG.screen, x - 0.9, 3.23, z - 0.55);
  lit.box(0.16, 0.16, 0.04, DG.glow, x - 0.9, 3.31, z - 0.38);
  // Ícono de videollamada en el alero.
  b.box(0.62, 0.5, 0.06, DG.azul, x + 0.95, 3.23, z - 0.1);
  lit.box(0.28, 0.2, 0.03, C.white, x + 0.89, 3.38, z - 0.05).box(0.1, 0.14, 0.03, C.white, x + 1.1, 3.41, z - 0.05);
  for (const s of [-1, 1]) pot(b, x + s * 1.9, z - 0.3, C.white);
  // Alguien saluda a la abuela de la pantalla; otro vecino se prepara para la foto.
  k.npc(x - 1.1, z + 1.3, Math.PI, 'wave', true);
  k.npc(x + 1.6, z + 1.3, Math.PI - 0.4, 'phone', false);
}

/** Escultura de la plaza: burbuja de chat cian que brilla suave y ondas que se abren despacio (salvo si la isla duerme). */
export function talkSculpture(k: Kit, lit: BlockBatch, x: number, z: number, asleep: boolean) {
  const { b } = k;
  b.box(2.9, 0.08, 2.9, DG.stoneDark, x, 0, z).box(2.5, 0.04, 2.5, DG.water2, x, 0.08, z);
  for (const s of [-1, 1]) b.box(2.9, 0.24, 0.2, DG.stoneDark, x, 0, z + s * 1.35).box(0.2, 0.24, 2.5, DG.stoneDark, x + s * 1.35, 0, z);
  b.box(0.9, 0.55, 0.9, DG.wall, x, 0.08, z).box(1.05, 0.12, 1.05, DG.stoneDark, x, 0.63, z);
  b.box(0.28, 1.75, 0.28, DG.turq, x, 0.75, z);
  const glow = turned(lit, x, z, 0.6);
  glow(1.75, 0.95, 0.32, DG.glow, 0, 2.55, 0);
  // Cuerpos de distinto grosor: sus caras no quedan en el mismo plano.
  glow(1.45, 1.25, 0.28, DG.glow, 0, 2.4, 0);
  glow(0.3, 0.3, 0.28, DG.glow, -0.45, 2.18, 0);
  const face = turned(b, x, z, 0.6);
  for (const lx of [-0.42, 0, 0.42]) face(0.22, 0.22, 0.06, C.white, lx, 2.92, 0.18);
  if (asleep) return;
  const rings = [0, 1, 2].map(() => {
    const m = new THREE.Mesh(RING_GEO, new THREE.MeshBasicMaterial({ color: DG.glow, transparent: true, depthWrite: false }));
    m.rotation.x = Math.PI / 2;
    m.position.set(x, 3.0, z);
    m.userData.shared = true;
    k.add(m);
    return m;
  });
  k.anims.push((_dt, t) => {
    rings.forEach((m, i) => {
      const ph = (t * 0.25 + i / 3) % 1;
      m.scale.setScalar(0.9 + ph * 1.6);
      (m.material as THREE.MeshBasicMaterial).opacity = (1 - ph) * 0.5;
    });
  });
}
