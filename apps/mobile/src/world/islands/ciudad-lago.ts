import * as THREE from 'three';
import { BlockBatch, seeded } from '../blocks';
import { blockGroup, C, type Kit, LIGHT_MATERIAL, place, type Pt, VIEW } from '../kit';
import { Far } from './ciudad-far-base';
import { pueblo } from './ciudad-far-pueblo';
import { relieve } from './ciudad-far-relieve';

/*
 * El lago de Mi ciudad. En la esquina de atrás de la isla (la que queda al
 * fondo de la cámara) el agua llega a un malecón en diagonal, de frente a la
 * cámara, con su muelle para viajar. Estando dentro de tu ciudad el lago sigue
 * más allá de la isla hasta la otra orilla: un pueblo en terrazas con su
 * iglesia, andenes, lomas y cordillera (ciudad-far-*), en mallas que se ocultan
 * en el carrusel (ahí la isla vuelve a flotar sola en el mar, entre sus vecinas).
 */

/** Giro que pone de frente a la cámara de la ciudad lo que mira hacia +z. */
export const FACING = Math.atan2(VIEW.x, VIEW.z);
const SIN = Math.sin(FACING);
const COS = Math.cos(FACING);
const QX = -14.3;
const QZ = -3.3;
/** Coordenadas del malecón: u a lo largo de la orilla (a la derecha en pantalla), w tierra adentro (hacia la cámara). */
export const shore = place(QX, QZ, FACING);

const EDGE = 19;
const STONE = '#BFA98A';
const CAP = '#E6D6B8';
const PAVE = ['#EAD7B5', '#DCC39C'] as const;
const DEEP = '#3E95D4';
const SHALLOW = '#5DB4E6';
const GLINT = '#FFF1C4';

/** El agua, el malecón con faroles y bancas, el muelle y los botes. */
export function lakeside(k: Kit) {
  water(k);
  quay(k);
  pier(k);
}

/** Agua sobre la esquina de atrás, en filas que siguen la diagonal (el malecón tapa el serrucho). */
function water(k: Kit) {
  const { b } = k;
  const top = QZ + ((QX + EDGE) * SIN) / COS;
  for (let z = -EDGE + 0.25; z < top - 0.25; z += 0.5) {
    const xMax = Math.min(EDGE, QX - ((z - QZ) * COS) / SIN);
    const band = xMax - 2.1;
    if (band > -EDGE) b.box(band + EDGE, 0.06, 0.5, DEEP, (band - EDGE) / 2, -0.02, z);
    const from = Math.max(-EDGE, band);
    b.box(xMax - from, 0.06, 0.5, SHALLOW, (xMax + from) / 2, -0.02, z);
  }
  const glint = k.glow(0);
  for (const [u, w] of [[-3, -1.6], [1.5, -2.2], [4.2, -3.6], [7.5, -1.4], [10.8, -2.6], [14, -1.2], [17.5, -2.1], [21, -1.1]] as const) {
    const [x, z] = shore(u, w);
    glint.box(0.9, 0.012, 0.12, GLINT, x, 0.04, z, FACING);
  }
}

function tiles(k: Kit, u0: number, u1: number, w0: number, w1: number, size: number) {
  let n = 0;
  for (let u = u0; u < u1 - 0.01; u += size) {
    for (let w = w0; w < w1 - 0.01; w += size) {
      const [x, z] = shore(u + size / 2, w + size / 2);
      k.b.box(size, 0.05, size, PAVE[n++ % 2]!, x, 0, z, FACING);
    }
  }
}

/** Muro bajo con remate a lo largo de la orilla (u en la diagonal, o recto en el borde de la isla). */
function wall(k: Kit, x: number, z: number, len: number, r: number) {
  k.b.box(len, 0.42, 0.5, STONE, x, 0, z, r).box(len, 0.08, 0.62, CAP, x, 0.42, z, r);
}

function quay(k: Kit) {
  // La diagonal (con el hueco del muelle) y los bordes de la isla donde la tierra da al lago.
  for (const [u0, u1] of [[-5.6, -2.45], [-0.75, 27.5]] as const) {
    const [x, z] = shore((u0 + u1) / 2, 0);
    wall(k, x, z, u1 - u0, FACING);
  }
  wall(k, -18.75, 9.05, 19.1, Math.PI / 2);
  wall(k, 13.4, -18.75, 10.4, 0);
  // El paseo: frente a la plaza lo pone la plaza misma (sus baldosas llegan al muro).
  tiles(k, 1.5, 27.3, 0.25, 2.75, 1.25);
  for (let i = 0; i < 28; i++) k.b.box(1.1, 0.05, 1.1, PAVE[(i + (i >> 1)) % 2]!, i % 2 ? -16.85 : -17.95, 0, 3.55 + (i >> 1) * 1.1);
  for (let i = 0; i < 16; i++) k.b.box(1.1, 0.05, 1.1, PAVE[(i + (i >> 1)) % 2]!, 9.55 + (i >> 1) * 1.1, 0, i % 2 ? -16.85 : -17.95);

  // Faroles junto al muro y bancas mirando al agua.
  for (const u of [4.6, 9, 14.5, 20, 25.5]) k.lamp(...shore(u, 0.55));
  for (const z of [4.6, 9.4, 14.2, 18.2]) k.lamp(-18.05, z);
  for (const x of [11, 16]) k.lamp(x, -18.05);
  for (const [u, sitters] of [[8, 0], [11.5, 1], [17, 0], [22.5, 0]] as const) k.bench(...shore(u, 1.15), FACING + Math.PI, sitters);
  for (const [z, sitters] of [[6.8, 0], [11.6, 1], [16.4, 0]] as const) k.bench(-17.55, z, -Math.PI / 2, sitters);

  // Botes de remo amarrados junto al muro.
  for (const [u, color] of [[4.4, '#E5484D'], [6.4, '#F2B233'], [13.2, '#2E9E5B']] as const) {
    const [x, z] = shore(u, -0.85);
    k.b.box(1.5, 0.24, 0.62, color, x, 0, z, FACING).box(1.2, 0.06, 0.42, C.wood, x, 0.2, z, FACING);
  }

  // Paseantes por el malecón (detrás de las bancas y de la iglesia).
  k.walker([shore(8.2, 1.95), shore(26, 1.95)], 0.5, 0.15, true);
  k.walker([[-17.4, 3.4], [-17.4, 18.0]], 0.45, 0.4, true, true);
}

/** Muelle de tablones, quien pesca en la punta y la lancha para viajar. */
function pier(k: Kit) {
  const { b } = k;
  for (let i = 0; i < 7; i++) {
    const [x, z] = shore(-1.6, 0.05 - i * 0.46);
    b.box(1.5, 0.08, 0.42, i % 2 ? '#8B5E34' : C.wood, x, 0.04, z, FACING);
  }
  for (const [u, w] of [[-2.3, -1.3], [-0.9, -1.3], [-2.3, -2.95], [-0.9, -2.95]] as const) {
    const [x, z] = shore(u, w);
    b.box(0.16, 0.55, 0.16, C.woodDark, x, -0.02, z);
  }
  k.npc(...shore(-1.2, -2.75), FACING + Math.PI, 'idle', true, { hat: 'sombrero-paja' });

  const ferry = blockGroup((bb) => {
    bb.box(1.0, 0.42, 2.6, C.white, 0, 0, 0).box(1.04, 0.12, 2.64, '#2D6FD6', 0, 0.3, 0);
    bb.box(0.8, 0.55, 1.3, '#BFE6F5', 0, 0.42, 0.1).box(0.92, 0.08, 1.5, C.white, 0, 0.97, 0.1);
    bb.box(0.06, 0.5, 0.06, C.metal, 0, 1.05, -0.5).box(0.3, 0.2, 0.02, '#E5484D', 0.15, 1.3, -0.5);
  });
  const [fx, fz] = shore(-0.15, -2.0);
  ferry.position.set(fx, 0, fz);
  ferry.rotation.y = FACING;
  k.add(ferry);
  k.anims.push((_dt, t) => {
    ferry.position.y = Math.sin(t * 1.3) * 0.03;
    ferry.rotation.z = Math.sin(t * 0.9) * 0.02;
  });
}

/* ---------- La otra orilla (solo dentro de tu ciudad) ---------- */

/** El lago más allá de la isla y la otra orilla, como un telón: se ve al estar dentro de tu ciudad. */
export function farShore(k: Kit) {
  const rand = seeded(91);
  const rnd = (a: number, b: number) => a + rand() * (b - a);
  const b = new BlockBatch({ jitter: 0.05, seed: 93, skipBottom: true });
  const lit = new BlockBatch({ skipBottom: true });

  // Agua en bandas en L alrededor de la esquina de atrás: más clara junto a las orillas.
  for (const [d1, d2, c] of [[0, 1.5, '#4AA3DB'], [1.5, 5, '#3B93D2'], [5, 7, '#58B1E2']] as const) {
    b.box(d2 - d1, 0.06, 19.4 + EDGE + d2, c, -EDGE - (d1 + d2) / 2, -0.02, (19.4 - EDGE - d2) / 2);
    b.box(19.4 + EDGE + d1, 0.06, d2 - d1, c, (19.4 - EDGE - d1) / 2, -0.02, -EDGE - (d1 + d2) / 2);
  }
  for (let i = 0; i < 14; i++) {
    const along = rnd(-24, 18);
    const off = -EDGE - rnd(0.8, 6.2);
    const [x, z] = i % 2 ? [off, along] : [along, off];
    lit.box(i % 2 ? 0.12 : 1.0, 0.012, i % 2 ? 1.0 : 0.12, GLINT, x, 0.04, z);
  }

  // La otra orilla: el pueblo en terrazas que mira a la cámara, su campo, lomas y cordillera.
  const far = new Far(b, lit);
  relieve(far);
  pueblo(far);

  const group = new THREE.Group();
  group.add(b.build({ castShadow: false }), far.d.build({ castShadow: false }), lit.build({ castShadow: false, receiveShadow: false, material: LIGHT_MATERIAL }));
  k.add(group);
  const boats = sailboats(k, group);
  k.anims.push((_dt, t) => {
    // En el carrusel se ven las islas vecinas, que quedarían encima de esta orilla.
    group.visible = !k.far;
    if (!group.visible) return;
    boats.forEach((bt, i) => (bt.children[0]!.position.y = Math.sin(t * 1.1 + i * 2) * 0.04));
  });
}

/** Veleros que cruzan despacio el lago, de una punta a la otra. */
function sailboats(k: Kit, group: THREE.Group): THREE.Group[] {
  const routes: [Pt, Pt][] = [[[-22.6, -15], [-22.6, 15]], [[-15, -22.4], [16, -22.4]]];
  return routes.map(([from, to], i) => {
    const boat = new THREE.Group();
    boat.add(
      blockGroup((bb) => {
        bb.box(0.6, 0.3, 1.5, i ? '#E8643C' : C.white, 0, 0, 0).box(0.06, 1.7, 0.06, C.woodDark, 0, 0.3, 0.1);
        bb.box(0.04, 1.2, 0.7, i ? C.white : '#F2B233', 0.04, 0.6, -0.25);
      }),
    );
    k.mover(boat, [from, to], 0.3 - i * 0.06, i * 0.4, 0.04);
    group.add(boat);
    return boat;
  });
}
