import * as THREE from 'three';
import { BLOCK_MATERIAL } from './blocks';
import { FOG_FAR } from './world-light';
import { hash } from './world-horizon-noise';

/*
 * El relieve del horizonte (world-horizon.ts) se arma con columnas en grilla,
 * como el resto del mundo, pero se guardan solo las caras que asoman: el trozo
 * de cada costado que sobresale de su vecina, los techos que alguna cámara
 * alcanza a ver y nada que solo se vería más allá de la bruma. Los costados y
 * techos vecinos iguales van en una sola cara. Todo va en pocas mallas con el
 * material de los bloques, cortadas a lo largo de las islas para que las que
 * quedan fuera de cuadro no se dibujen.
 */

/** Nivel del mar donde se apoya la lejanía (las olas van de -3.29 a -3.01). */
export const SEA = -3;
/** Ninguna cámara sube más que esto: los techos más altos nunca se ven. */
const TOP_SEEN = 17;
/** Las cámaras andan un poco delante de la fila de islas. */
const CAM_V = -12;
/** Largo de cada trozo a lo largo de las islas. */
const CHUNK = 110;
/** Costados en el orden +x, -x, +z, -z: su normal en x y en z. */
const SIDE_X = [1, -1, 0, 0] as const;
const SIDE_Z = [0, 0, 1, -1] as const;

/** Una capa de relieve: dónde está, de qué tamaño son sus columnas, su forma y sus colores. */
export interface Field {
  /** Lado de cada columna y alto de cada escalón. */
  cell: number;
  step: number;
  /** Franja que ocupa: a lo largo de las islas (u) y hacia atrás de ellas (v). */
  u0: number;
  u1: number;
  v0: number;
  v1: number;
  /** Altura sobre el mar, sin escalonar (0 o menos: agua). */
  height(u: number, v: number): number;
  /** Color del techo y de los dos escalones de arriba de cada costado. */
  paint(u: number, v: number, h: number, out: THREE.Color): void;
  /** Color del risco: lo que asoma más abajo de esos dos escalones. */
  cliff(u: number, v: number, h: number, out: THREE.Color): void;
}

/** Relieve ya escalonado de una capa. */
export interface Relief {
  /** Altura (y) del techo de la columna en ese punto; null sobre el agua o fuera de la capa. */
  topAt(x: number, z: number): number | null;
  /** Lleva el punto al centro de su columna. */
  snap(p: THREE.Vector3): THREE.Vector3;
}

/** Caras de un trozo, en arreglos que crecen solos (más rápido que push en Hermes). */
class Part {
  pos = new Float32Array(12 * 512);
  nor = new Float32Array(12 * 512);
  col = new Float32Array(12 * 512);
  idx = new Uint32Array(6 * 512);
  quads = 0;

  reserve() {
    if ((this.quads + 1) * 12 <= this.pos.length) return;
    const grow = <T extends Float32Array | Uint32Array>(a: T): T => {
      const next = new (a.constructor as new (n: number) => T)(a.length * 2);
      next.set(a);
      return next;
    };
    this.pos = grow(this.pos);
    this.nor = grow(this.nor);
    this.col = grow(this.col);
    this.idx = grow(this.idx);
  }
}

const lo = new THREE.Color();
const hi = new THREE.Color();
const paint = new THREE.Color();
const rock = new THREE.Color();
/** Esquinas de la cara que se está armando (sin crear arreglos por cara). */
const Q = new Float32Array(12);
function setQ(ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number, dx: number, dy: number, dz: number) {
  Q[0] = ax;
  Q[1] = ay;
  Q[2] = az;
  Q[3] = bx;
  Q[4] = by;
  Q[5] = bz;
  Q[6] = cx;
  Q[7] = cy;
  Q[8] = cz;
  Q[9] = dx;
  Q[10] = dy;
  Q[11] = dz;
}

export class HorizonMesh {
  private readonly parts = new Map<number, Part>();
  /** Puntos (x, z) por donde anda la cámara a lo largo de las islas. */
  private readonly camXZ: Float32Array;

  /** `cams`: de dónde a dónde (a lo largo de las islas) puede estar la cámara. */
  constructor(
    readonly along: THREE.Vector3,
    readonly back: THREE.Vector3,
    cams: readonly [number, number],
  ) {
    const p = new THREE.Vector3();
    this.camXZ = new Float32Array(18);
    for (let k = 0; k <= 8; k++) {
      this.at(cams[0] + ((cams[1] - cams[0]) * k) / 8, CAM_V, p);
      this.camXZ[k * 2] = p.x;
      this.camXZ[k * 2 + 1] = p.z;
    }
  }

  /** Punto del mundo a `u` a lo largo de las islas y `v` hacia atrás. */
  at(u: number, v: number, out: THREE.Vector3): THREE.Vector3 {
    return out.set(this.along.x * u + this.back.x * v, 0, this.along.z * u + this.back.z * v);
  }

  private part(x: number, z: number): Part {
    const key = Math.floor((x * this.along.x + z * this.along.z) / CHUNK);
    let p = this.parts.get(key);
    if (!p) this.parts.set(key, (p = new Part()));
    return p;
  }

  /** Alguna cámara ve esta cara (normal nx,0,nz) desde su lado y antes de que la bruma la borre. */
  private seen(x: number, z: number, nx: number, nz: number): boolean {
    const c = this.camXZ;
    for (let k = 0; k < c.length; k += 2) {
      const ox = c[k]! - x;
      const oz = c[k + 1]! - z;
      if (ox * nx + oz * nz > 0 && ox * ox + oz * oz < FOG_FAR * FOG_FAR) return true;
    }
    return false;
  }

  /** Cara de cuatro esquinas (las dos primeras abajo), vista desde el lado de su normal. */
  private quad(p: Part, nx: number, ny: number, nz: number, a: THREE.Color, b: THREE.Color) {
    const q = Q;
    p.reserve();
    const o = p.quads * 12;
    for (let k = 0; k < 4; k++) {
      const c = k < 2 ? a : b;
      p.pos[o + k * 3] = q[k * 3]!;
      p.pos[o + k * 3 + 1] = q[k * 3 + 1]!;
      p.pos[o + k * 3 + 2] = q[k * 3 + 2]!;
      p.nor[o + k * 3] = nx;
      p.nor[o + k * 3 + 1] = ny;
      p.nor[o + k * 3 + 2] = nz;
      p.col[o + k * 3] = c.r;
      p.col[o + k * 3 + 1] = c.g;
      p.col[o + k * 3 + 2] = c.b;
    }
    const ax = q[3]! - q[0]!;
    const ay = q[4]! - q[1]!;
    const az = q[5]! - q[2]!;
    const bx = q[6]! - q[0]!;
    const by = q[7]! - q[1]!;
    const bz = q[8]! - q[2]!;
    const ccw = (ay * bz - az * by) * nx + (az * bx - ax * bz) * ny + (ax * by - ay * bx) * nz > 0;
    const v = p.quads * 4;
    const i = p.quads * 6;
    p.idx[i] = v;
    p.idx[i + 1] = ccw ? v + 1 : v + 2;
    p.idx[i + 2] = ccw ? v + 2 : v + 1;
    p.idx[i + 3] = v;
    p.idx[i + 4] = ccw ? v + 2 : v + 3;
    p.idx[i + 5] = ccw ? v + 3 : v + 2;
    p.quads++;
  }

  /** Techo de x0..x1 × z0..z1 a la altura y (si alguna cámara lo ve). */
  top(x0: number, z0: number, x1: number, z1: number, y: number, c: THREE.Color) {
    if (y > TOP_SEEN) return;
    setQ(x0, y, z0, x0, y, z1, x1, y, z1, x1, y, z0);
    this.quad(this.part((x0 + x1) / 2, (z0 + z1) / 2), 0, 1, 0, c, c);
  }

  /** Costado `dir` (+x, -x, +z, -z) de un bloque centrado en x,z con medio ancho hx,hz, de y0 a y1. */
  side(dir: number, x: number, z: number, hx: number, hz: number, y0: number, y1: number, a: THREE.Color, b: THREE.Color) {
    const dx = SIDE_X[dir]!;
    const dz = SIDE_Z[dir]!;
    const fx = x + dx * hx;
    const fz = z + dz * hz;
    if (!this.seen(fx, fz, dx, dz)) return;
    const ex = dz !== 0 ? hx : 0;
    const ez = dx !== 0 ? hz : 0;
    setQ(fx - ex, y0, fz - ez, fx + ex, y0, fz + ez, fx + ex, y1, fz + ez, fx - ex, y1, fz - ez);
    this.quad(this.part(x, z), dx, 0, dz, a, b);
  }

  /** Bloque suelto de w×h×d (copas, troncos, rocas) apoyado en y0, con la base más oscura. */
  box(x: number, z: number, w: number, d: number, y0: number, h: number, c: THREE.Color) {
    lo.copy(c).multiplyScalar(0.78);
    for (let dir = 0; dir < 4; dir++) this.side(dir, x, z, w / 2, d / 2, y0, y0 + h, lo, c);
    this.top(x - w / 2, z - d / 2, x + w / 2, z + d / 2, y0 + h, c);
  }

  /** Escalona la capa en columnas y guarda las caras que asoman. */
  relief(f: Field): Relief {
    const { cell, step } = f;
    const { along, back } = this;
    let x0 = Infinity;
    let x1 = -Infinity;
    let z0 = Infinity;
    let z1 = -Infinity;
    for (const u of [f.u0, f.u1]) {
      for (const v of [f.v0, f.v1]) {
        const x = along.x * u + back.x * v;
        const z = along.z * u + back.z * v;
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        z0 = Math.min(z0, z);
        z1 = Math.max(z1, z);
      }
    }
    x0 = Math.floor(x0 / cell) * cell;
    z0 = Math.floor(z0 / cell) * cell;
    const nx = Math.ceil((x1 - x0) / cell);
    const nz = Math.ceil((z1 - z0) / cell);
    const cx = (i: number) => x0 + (i + 0.5) * cell;
    const cz = (j: number) => z0 + (j + 0.5) * cell;
    // La franja va en diagonal a la grilla: cada columna (i) y cada fila (j) solo recorre su tramo.
    const reach = (fixed: number, a1: number, c1: number, a2: number, c2: number, from: number, n: number): [number, number] => {
      let lo = -Infinity;
      let hi = Infinity;
      for (const [a, c, l, h] of [[a1, c1, f.u0, f.u1], [a2, c2, f.v0, f.v1]] as const) {
        if (Math.abs(c) < 1e-6) continue;
        const e0 = (l - fixed * a) / c;
        const e1 = (h - fixed * a) / c;
        lo = Math.max(lo, Math.min(e0, e1));
        hi = Math.min(hi, Math.max(e0, e1));
      }
      return [Math.max(0, Math.floor((lo - from) / cell) - 1), Math.min(n - 1, Math.ceil((hi - from) / cell) + 1)];
    };
    const cols = Array.from({ length: nx }, (_, i) => reach(cx(i), along.x, along.z, back.x, back.z, z0, nz));
    const rows = Array.from({ length: nz }, (_, j) => reach(cz(j), along.z, along.x, back.z, back.x, x0, nx));
    // Altura escalonada, color de la columna y color del risco de cada celda.
    const H = new Float32Array(nx * nz);
    const P = new Float32Array(nx * nz * 3);
    const K = new Float32Array(nx * nz * 3);
    for (let i = 0; i < nx; i++) {
      for (let j = cols[i]![0]; j <= cols[i]![1]; j++) {
        const x = cx(i);
        const z = cz(j);
        const u = x * along.x + z * along.z;
        const v = x * back.x + z * back.z;
        if (u < f.u0 || u > f.u1 || v < f.v0 || v > f.v1) continue;
        const h = Math.max(0, Math.round(f.height(u, v) / step)) * step;
        if (h <= 0) continue;
        const c = i * nz + j;
        H[c] = h;
        f.paint(u, v, h, paint);
        f.cliff(u, v, h, rock);
        paint.toArray(P, c * 3);
        rock.toArray(K, c * 3);
      }
    }
    const hAt = (i: number, j: number) => (i < 0 || j < 0 || i >= nx || j >= nz ? 0 : H[i * nz + j]!);
    const near = (a: number, b: number) => {
      let d = 0;
      for (let k = 0; k < 3; k++) d += Math.abs(P[a * 3 + k]! - P[b * 3 + k]!) + Math.abs(K[a * 3 + k]! - K[b * 3 + k]!);
      return d < 0.06;
    };
    const half = cell / 2;
    const band = step * 2;

    // Techos: los vecinos a la misma altura y del mismo color van en una sola cara.
    for (let j = 0; j < nz; j++) {
      let a = -1;
      for (let i = rows[j]![0]; i <= rows[j]![1] + 1; i++) {
        const c = i * nz + j;
        const h = i < nx ? H[c]! : 0;
        const ca = a * nz + j;
        if (a >= 0 && !(h === H[ca] && near(c, ca))) {
          paint.fromArray(P, ca * 3).multiplyScalar(0.94 + hash(a, j, 7) * 0.12);
          this.top(cx(a) - half, cz(j) - half, cx(i - 1) + half, cz(j) + half, SEA + H[ca]!, paint);
          a = -1;
        }
        if (h > 0 && a < 0) a = i;
      }
    }

    // Costados: lo que sobresale de la vecina; abajo de dos escalones, el risco en estratos.
    for (let dir = 0; dir < 4; dir++) {
      const dx = SIDE_X[dir]!;
      const dz = SIDE_Z[dir]!;
      // Las caras ±z se juntan a lo largo de x; las ±x, a lo largo de z.
      const rowsX = dz !== 0;
      const outer = rowsX ? nz : nx;
      const inner = rowsX ? nx : nz;
      for (let o = 0; o < outer; o++) {
        let a = -1;
        const [t0, t1] = (rowsX ? rows : cols)[o]!;
        for (let t = t0; t <= t1 + 1; t++) {
          const i = rowsX ? t : o;
          const j = rowsX ? o : t;
          const c = i * nz + j;
          const h = t < inner ? H[c]! : 0;
          const hn = t < inner ? hAt(i + dx, j + dz) : 0;
          const open = h > hn;
          if (a >= 0) {
            const ia = rowsX ? a : o;
            const ja = rowsX ? o : a;
            const ca = ia * nz + ja;
            if (!(open && h === H[ca] && hn === hAt(ia + dx, ja + dz) && near(c, ca))) {
              const ib = rowsX ? t - 1 : o;
              const jb = rowsX ? o : t - 1;
              const k = 0.93 + hash(ia, ja, 11 + dir) * 0.14;
              paint.fromArray(P, ca * 3).multiplyScalar(k);
              rock.fromArray(K, ca * 3).multiplyScalar(k);
              const hb = hAt(ia + dx, ja + dz);
              this.wall(dir, (cx(ia) + cx(ib)) / 2, (cz(ja) + cz(jb)) / 2, (ib - ia + 1) * half, (jb - ja + 1) * half, hb > 0 ? SEA + hb : SEA - 0.4, SEA + H[ca]!, band);
              a = -1;
            }
          }
          if (open && a < 0) a = t;
        }
      }
    }

    const cellOf = (x: number, z: number): [number, number] => [Math.floor((x - x0) / cell), Math.floor((z - z0) / cell)];
    return {
      topAt(x, z) {
        const [i, j] = cellOf(x, z);
        const h = hAt(i, j);
        return h > 0 ? SEA + h : null;
      },
      snap(p) {
        const [i, j] = cellOf(p.x, p.z);
        return p.set(cx(i), p.y, cz(j));
      },
    };
  }

  /** Costado de columnas (colores en `paint` y `rock`): dos escalones con su color y debajo el risco en estratos. */
  private wall(dir: number, x: number, z: number, hx: number, hz: number, floor: number, y: number, band: number) {
    const cut = Math.max(floor, y - band);
    this.side(dir, x, z, hx, hz, cut, y, lo.copy(paint).multiplyScalar(0.84), paint);
    for (let yb = cut, s = 0; yb > floor + 0.01; yb -= band, s++) {
      const shade = s % 2 ? 0.9 : 1;
      lo.copy(rock).multiplyScalar(0.78 * shade);
      hi.copy(rock).multiplyScalar(0.97 * shade);
      this.side(dir, x, z, hx, hz, Math.max(floor, yb - band), yb, lo, hi);
    }
  }

  /** Una malla por trozo, con el material de los bloques y sin sombras. */
  build(): THREE.Mesh[] {
    return [...this.parts.values()].map((p) => {
      const geo = new THREE.BufferGeometry();
      const verts = p.quads * 4;
      geo.setAttribute('position', new THREE.BufferAttribute(p.pos.slice(0, verts * 3), 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(p.nor.slice(0, verts * 3), 3));
      geo.setAttribute('color', new THREE.BufferAttribute(p.col.slice(0, verts * 3), 3));
      const idx = p.idx.subarray(0, p.quads * 6);
      geo.setIndex(new THREE.BufferAttribute(verts > 65535 ? idx.slice() : Uint16Array.from(idx), 1));
      geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, BLOCK_MATERIAL);
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      return mesh;
    });
  }
}
