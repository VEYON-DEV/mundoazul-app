import type { ShopItemId } from '@mundoazul/shared';
import * as THREE from 'three';
import type { BlockBatch } from './blocks';
import { blockGroup, C, type Kit, place, type Pt } from './kit';

/*
 * Lo que se compra en la tienda para tu casa. Cada pieza se arma con los
 * mismos bloques en tu jardín (donde aparece al comprarla) y en la vitrina de
 * la tienda (su vista previa en 3D): solo cambia dónde va.
 */

export interface ShopPiece {
  /** En tu jardín, alrededor de tu casa (coordenadas de la ciudad). */
  yard(k: Kit, house: Pt): void;
  /** En la vitrina: alrededor del origen, mirando hacia la cámara de la ciudad. */
  showcase(k: Kit): void;
}

/** Giro que pone de frente a la cámara de la ciudad (ver VIEW en kit) lo que mira hacia +z. */
const FACING = Math.atan2(0.45, 0.66);

export const SHOP_PIECES: Record<ShopItemId, ShopPiece> = {
  macetas: {
    yard: (k, [hx, hz]) => {
      for (const [x, z] of [[hx - 1.1, hz + 2.2], [hx + 1.1, hz + 2.2], [-6.15, 8.0], [-4.85, 8.0], [-6.15, 11.0], [-4.85, 11.0]] as const) pot(k, x, z);
    },
    showcase: (k) => {
      for (const [x, z] of [[-0.3, 0.14], [0.3, 0.14], [0, -0.32]] as const) pot(k, x, z);
    },
  },
  farol: { yard: (k) => k.lamp(-4.3, 14.0, 0), showcase: (k) => k.lamp(0, 0, 0) },
  banca: { yard: (k) => k.bench(-8.6, 6.4, 0), showcase: (k) => k.bench(0, 0, 0) },
  'arbol-palta': { yard: (k) => palta(k, -9.2, 13.0), showcase: (k) => palta(k, 0, 0) },
  huerto: { yard: (k) => huerto(k, -2.2, 9.2), showcase: (k) => huerto(k, 0, 0) },
  bicicleta: { yard: (k) => bike(k.b, -2.4, 13.4), showcase: (k) => bike(k.b, 0, 0) },
  perro: {
    yard: (k) => k.mover(dog(k), [[-9.8, 8.0], [-6.8, 8.0], [-6.8, 12.2], [-9.8, 12.2]], 0.9, 0),
    showcase: (k) => {
      const d = dog(k);
      // De tres cuartos: se ve su perfil con la cabeza hacia ti.
      d.rotation.y = FACING + 1.1;
      k.add(d);
    },
  },
  // Gato echado en la entrada: mueve la cola y voltea a mirarte.
  gato: {
    yard: (k, [hx, hz]) => k.add(cat(k, hx + 0.45, hz + 2.05)),
    showcase: (k) => {
      const c = cat(k, 0, 0);
      // El gato mira hacia +x: también de tres cuartos.
      c.rotation.y = FACING - 1.05;
      k.add(c);
    },
  },
  fuente: { yard: (k) => fountain(k, -8.2, 10.2), showcase: (k) => fountain(k, 0, 0) },
};

/** Maceta de barro con tres flores que asoman sobre la tierra (las de `Kit.flower` nacen en el suelo y quedarían enterradas). */
function pot(k: Kit, x: number, z: number) {
  k.b.box(0.36, 0.32, 0.36, '#C4673A', x, 0, z).box(0.3, 0.04, 0.3, C.soil, x, 0.32, z);
  for (const [dx, dz] of [[-0.07, -0.07], [0.08, 0.02], [-0.02, 0.09]] as const) {
    k.b.box(0.06, 0.18, 0.06, '#3E9B48', x + dx, 0.36, z + dz).box(0.16, 0.12, 0.16, k.pick(C.petals), x + dx, 0.54, z + dz);
  }
}

function palta(k: Kit, x: number, z: number) {
  k.tree(x, z, 2.0, '#2E7D3A', '#3F9B4A', '#4E7A2E');
}

/** Tres camas de cultivo (lechuga, tomate y maíz) centradas en z. */
function huerto(k: Kit, x: number, z: number) {
  k.bed(x, z - 1.8, 2.4, 'lechuga');
  k.bed(x, z, 2.4, 'tomate');
  k.bed(x, z + 1.8, 2.4, 'maiz');
}

function fountain(k: Kit, x: number, z: number) {
  k.fountain(x, z, 1.0, C.stone, '#3B6FD8');
}

/** Bicicleta de lado (a lo largo de x), con canasta adelante. */
function bike(b: BlockBatch, x: number, z: number) {
  const at = place(x, z, 0);
  for (const wx of [-0.45, 0.45]) {
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const [px, pz] = at(wx + Math.cos(a) * 0.3, 0);
      b.boxC(0.05, 0.2, 0.05, '#24262B', px, 0.32 + Math.sin(a) * 0.3, pz, 0, 0, a);
    }
  }
  b.boxC(0.9, 0.05, 0.05, '#E5484D', x, 0.5, z).boxC(0.6, 0.05, 0.05, '#E5484D', x - 0.1, 0.42, z, 0, 0, 0.6);
  b.boxC(0.05, 0.45, 0.05, '#E5484D', x - 0.2, 0.55, z).box(0.24, 0.06, 0.12, '#24262B', x - 0.2, 0.78, z);
  b.boxC(0.05, 0.5, 0.05, '#E5484D', x + 0.38, 0.6, z, 0, 0, -0.25).box(0.05, 0.05, 0.45, '#24262B', x + 0.32, 0.86, z);
  b.box(0.28, 0.2, 0.28, '#C9A66B', x + 0.55, 0.62, z);
}

/** Perrito que trota (su cuerpo rebota); quien lo usa lo pone en su sitio o lo hace pasear. */
function dog(k: Kit): THREE.Group {
  const dog = new THREE.Group();
  const body = blockGroup((d) => {
    d.box(0.26, 0.18, 0.46, '#9A5B2E', 0, 0.16, 0).box(0.2, 0.2, 0.2, '#9A5B2E', 0, 0.3, 0.3);
    d.box(0.06, 0.08, 0.06, '#5B3A22', -0.07, 0.5, 0.28).box(0.06, 0.08, 0.06, '#5B3A22', 0.07, 0.5, 0.28).box(0.05, 0.18, 0.05, '#9A5B2E', 0, 0.3, -0.24);
    for (const [px, pz] of [[-0.08, 0.16], [0.08, 0.16], [-0.08, -0.16], [0.08, -0.16]] as const) d.box(0.06, 0.16, 0.06, '#7A4E2D', px, 0, pz);
  });
  dog.add(body);
  k.anims.push((_dt, t) => (body.position.y = Math.abs(Math.sin(t * 12)) * 0.05));
  return dog;
}

/** Gato echado que mueve la cola y voltea la cabeza. */
function cat(k: Kit, x: number, z: number): THREE.Group {
  const cat = new THREE.Group();
  const head = blockGroup((c) => {
    c.box(0.18, 0.16, 0.18, '#F2A65A', 0, 0.04, 0).box(0.05, 0.07, 0.04, '#D9853B', -0.05, 0.2, 0.06).box(0.05, 0.07, 0.04, '#D9853B', 0.05, 0.2, 0.06);
  });
  const tail = blockGroup((c) => c.box(0.05, 0.05, 0.28, '#D9853B', 0, 0.04, -0.14));
  head.position.x = 0.22;
  tail.position.x = -0.18;
  cat.add(blockGroup((c) => c.box(0.36, 0.14, 0.2, '#F2A65A', 0, 0, 0)), head, tail);
  cat.position.set(x, 0.12, z);
  k.anims.push((_dt, t) => {
    tail.rotation.y = -1.2 + Math.sin(t * 2.2) * 0.45;
    head.rotation.y = 0.5 + Math.sin(t * 0.4) * 0.5;
  });
  return cat;
}
