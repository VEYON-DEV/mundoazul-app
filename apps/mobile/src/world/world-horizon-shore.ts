import * as THREE from 'three';
import { type Field, type HorizonMesh, type Relief, SEA } from './world-horizon-mesh';
import { fbm, lookup, noise, smooth } from './world-horizon-noise';

/*
 * La otra orilla, la más cercana de las tres capas del horizonte: playas en las
 * ensenadas, promontorios con acantilado, desembocaduras de los ríos que bajan
 * de los desfiladeros y arboledas agrupadas (copas redondas, cipreses y pinos)
 * con rocas sueltas en el agua. En las estribaciones, grupos de pinos oscuros
 * que rompen el borde de las lomas.
 */

const C = (hex: string) => new THREE.Color(hex);

const SAND = C('#E3D3A3');
const GRASS = [C('#78B058'), C('#A3B765')] as const;
/** Roca de los promontorios, la del acantilado y la que moja el agua. */
const HEAD = C('#A39B88');
const BLUFF = C('#8C8577');
const WET = C('#6A665B');

const TRUNK = C('#6B4A2F');
const LEAF = [C('#4F9A45'), C('#5DA84B'), C('#3F8A44'), C('#7AAA4A')] as const;
const CYPRESS = C('#2F6B3E');
const PINE = C('#356E44');
const HILL_PINE = C('#2C5A43');
const STONE = [C('#8D8B86'), C('#A39C8C')] as const;

export type ShoreField = Field & { coast(u: number): number };

export function shoreField(u0: number, u1: number, band: readonly [number, number], gorges: readonly number[]): ShoreField {
  /** Línea de la costa: ensenadas anchas y puntas cortas. */
  const coast = lookup(u0, u1, (u) => band[0] + 3 + 9 * fbm(u * 0.022, 0.3, 131) + 3 * (noise(u * 0.1, 0.7, 137) - 0.5));
  /** Promontorios: la tierra cae al agua en acantilado. */
  const headland = lookup(u0, u1, (u) => smooth(0.56, 0.72, noise(u * 0.04, 2.1, 139)));
  /** Cuánto sube la tierra desde la costa. */
  const rise = lookup(u0, u1, (u) => 0.06 + 0.07 * fbm(u * 0.04, 1, 141));
  return {
    cell: 2.2,
    step: 0.7,
    u0,
    u1,
    v0: band[0],
    v1: band[1],
    coast,
    height(u, v) {
      const inland = v - coast(u);
      if (inland < 0) return 0;
      let h = 0.6 + inland * rise(u) + 2 * (fbm(u * 0.09, v * 0.09, 143) - 0.45);
      h = Math.max(0.6, h) + headland(u) * (2.4 + 3.2 * noise(u * 0.18, v * 0.18, 149)) * smooth(0, 2, inland);
      // Sube al fondo para empalmar con las estribaciones.
      h = Math.max(h, (v - band[1] + 12) * 0.3);
      for (const g of gorges) {
        const a = Math.abs(u - g) / 3.2;
        if (a < 1) h *= a * a;
      }
      return h;
    },
    paint(u, v, h, out) {
      if (h < 0.9 && v - coast(u) < 5) out.copy(SAND);
      else if (headland(u) > 0.5 && h > 2.2) out.copy(HEAD).lerp(GRASS[0], noise(u * 0.3, v * 0.3, 151) * 0.5);
      else out.copy(GRASS[0]).lerp(GRASS[1], noise(u * 0.07, v * 0.07, 153));
    },
    cliff(_u, _v, h, out) {
      out.copy(BLUFF).lerp(WET, smooth(2.5, 0.5, h));
    },
  };
}

type Kind = 'round' | 'cypress' | 'pine';

const leaf = new THREE.Color();

function tree(mesh: HorizonMesh, x: number, z: number, y: number, kind: Kind, rand: () => number) {
  if (kind === 'round') {
    const w = 1.8 + rand() * 0.9;
    const h = 1.3 + rand() * 0.7;
    const trunk = 0.8 + rand() * 0.5;
    mesh.box(x, z, 0.4, 0.4, y, trunk + 0.2, TRUNK);
    leaf.copy(LEAF[Math.floor(rand() * LEAF.length)]!);
    mesh.box(x, z, w, w * (0.85 + rand() * 0.3), y + trunk, h, leaf);
    mesh.box(x + (rand() - 0.5) * 0.4, z + (rand() - 0.5) * 0.4, w * 0.62, w * 0.62, y + trunk + h, h * 0.55, leaf.multiplyScalar(1.1));
  } else if (kind === 'cypress') {
    const h = 2.8 + rand() * 1.6;
    mesh.box(x, z, 0.3, 0.3, y, 0.5, TRUNK);
    mesh.box(x, z, 0.95, 0.95, y + 0.4, h, CYPRESS);
    mesh.box(x, z, 0.55, 0.55, y + 0.4 + h, 0.7, CYPRESS);
  } else {
    const s = 0.9 + rand() * 0.4;
    mesh.box(x, z, 0.35, 0.35, y, 0.7, TRUNK);
    [2.2, 1.5, 0.8].forEach((w, k) => mesh.box(x, z, w * s, w * s, y + 0.6 + k * 0.75 * s, 0.85 * s, PINE));
  }
}

export interface GroveGround {
  shore: Relief;
  hills: Relief;
  coast(u: number): number;
  wooded(u: number, v: number): boolean;
  /** Fondo de la orilla y frente de las estribaciones (hacia atrás). */
  shoreBack: number;
  hills0: number;
}

/** Árboles y rocas sobre el relieve ya escalonado (su propio azar). */
export function groves(mesh: HorizonMesh, g: GroveGround, u0: number, u1: number, rand: () => number) {
  const p = new THREE.Vector3();
  // Arboledas de la orilla: grupos de 2 a 7, mezclados; algunos son solo cipreses.
  for (let u = u0 + rand() * 8; u < u1; u += 6 + rand() * 11) {
    const coast = g.coast(u);
    const v = coast + 4 + rand() * Math.max(1, g.shoreBack - coast - 7);
    const n = 2 + Math.floor(rand() * 6);
    const cypresses = rand() < 0.25;
    for (let t = 0; t < n; t++) {
      g.shore.snap(mesh.at(u + (rand() - 0.5) * 9, v + (rand() - 0.5) * 6, p));
      const y = g.shore.topAt(p.x, p.z);
      const r = rand();
      // Ni en la arena ni en el agua.
      if (y === null || y < SEA + 1.1) continue;
      const kind: Kind = cypresses ? 'cypress' : r < 0.6 ? 'round' : r < 0.82 ? 'cypress' : 'pine';
      tree(mesh, p.x + (rand() - 0.5) * 0.6, p.z + (rand() - 0.5) * 0.6, y, kind, rand);
    }
  }
  // Rocas sueltas en la línea del agua.
  for (let u = u0; u < u1; u += 5 + rand() * 12) {
    const n = 1 + Math.floor(rand() * 3);
    for (let k = 0; k < n; k++) {
      const at = u + rand() * 3;
      mesh.at(at, g.coast(at) - 0.8 + rand() * 1.6, p);
      const w = 0.7 + rand() * 1.1;
      mesh.box(p.x, p.z, w, w * (0.7 + rand() * 0.5), SEA - 0.4, 1 + rand() * 0.9, STONE[k % 2]!);
    }
  }
  // Pinos oscuros en los bosques de las estribaciones: rompen el borde de las lomas.
  for (let c = 0; c < 44; c++) {
    const u = u0 + rand() * (u1 - u0);
    const v = g.hills0 + 4 + rand() * 40;
    const n = 2 + Math.floor(rand() * 4);
    for (let t = 0; t < n; t++) {
      const tu = u + (rand() - 0.5) * 10;
      const tv = v + (rand() - 0.5) * 6;
      g.hills.snap(mesh.at(tu, tv, p));
      const y = g.hills.topAt(p.x, p.z);
      const h = 1.8 + rand() * 1.2;
      if (y === null || !g.wooded(tu, tv)) continue;
      mesh.box(p.x, p.z, 1.3, 1.3, y, h, HILL_PINE);
      mesh.box(p.x, p.z, 0.7, 0.7, y + h, 0.9, HILL_PINE);
    }
  }
}
