import * as THREE from 'three';
import { BlockBatch, seeded } from '../blocks';
import { place } from '../kit';

/*
 * Lo común de la otra orilla de Mi ciudad. La tierra rodea la esquina de atrás
 * del lago: al oeste (x < -26) y al norte (z < -26). Todo se mide desde la
 * orilla: `d` metros tierra adentro y `u` metros a lo largo de ella (u < 0 por
 * el oeste, de 0 a ARC la curva de la esquina, más de ARC por el norte). Así el
 * pueblo sube en terrazas que forman un anfiteatro de frente a la cámara.
 *
 * Usa su propio azar y sus propios lotes de bloques: no mueve el azar ni los
 * colores de lo cercano. Lo lejano se aclara hacia el azul del aire.
 */

export const SHORE = -26;
/** Radio con que la curva de la esquina convierte su ángulo en metros de orilla. */
const RC = 7;
/** Metros de orilla que ocupa la curva de la esquina. */
export const ARC = (Math.PI / 2) * RC;
/** La cámara de la ciudad en planta: desde ahí se mide la bruma y hacia ahí miran las fachadas. */
const EYE_X = 1.7;
const EYE_Z = 18.9;
const AIR = new THREE.Color('#BFCBE2');
const tint = new THREE.Color();

/** Los lotes de la otra orilla y su azar propio. */
export class Far {
  /** Detalle chico (ventanas, marcos, balcones): sin variación de tono, para que no se ensucie. */
  readonly d = new BlockBatch({ jitter: 0.02, seed: 2713, skipBottom: true });
  private readonly rand = seeded(2719);

  constructor(
    /** Relieve, muros y cuerpos de las casas. */
    readonly b: BlockBatch,
    /** Ventanas encendidas (brillan de noche). */
    readonly lit: BlockBatch,
  ) {}

  rnd(a: number, b: number): number {
    return a + this.rand() * (b - a);
  }

  chance(p: number): boolean {
    return this.rand() < p;
  }

  pick<T>(list: readonly T[]): T {
    return list[Math.floor(this.rand() * list.length)]!;
  }

  /** Perspectiva aérea: cuanto más lejos de la cámara, más claro y azulado. */
  air(color: string, x: number, z: number): string {
    const t = THREE.MathUtils.clamp((Math.hypot(x - EYE_X, z - EYE_Z) - 44) / 120, 0, 0.62);
    return `#${tint.set(color).lerp(AIR, t).getHexString()}`;
  }

  box(w: number, h: number, d: number, c: string, x: number, y: number, z: number, r = 0): this {
    this.b.box(w, h, d, this.air(c, x, z), x, y, z, r);
    return this;
  }

  boxC(w: number, h: number, d: number, c: string, x: number, y: number, z: number, rx: number, ry: number, rz: number): this {
    this.b.boxC(w, h, d, this.air(c, x, z), x, y, z, rx, ry, rz);
    return this;
  }

  fine(w: number, h: number, d: number, c: string, x: number, y: number, z: number, r = 0): this {
    this.d.box(w, h, d, this.air(c, x, z), x, y, z, r);
    return this;
  }

  fineC(w: number, h: number, d: number, c: string, x: number, y: number, z: number, rx: number, ry: number, rz: number): this {
    this.d.boxC(w, h, d, this.air(c, x, z), x, y, z, rx, ry, rz);
    return this;
  }
}

/** Piezas en el marco de una casa girada: x a lo ancho, z hacia su frente. */
export class Frame {
  private readonly at: (lx: number, lz: number) => [number, number];

  constructor(
    readonly f: Far,
    readonly x: number,
    readonly y: number,
    readonly z: number,
    readonly r: number,
  ) {
    this.at = place(x, z, r);
  }

  /** Bloque grueso (muros, cuerpos). */
  box(w: number, h: number, d: number, c: string, lx: number, ly: number, lz: number): this {
    const [x, z] = this.at(lx, lz);
    this.f.box(w, h, d, c, x, this.y + ly, z, this.r);
    return this;
  }

  /** Detalle (ventanas, marcos, barandas). */
  fine(w: number, h: number, d: number, c: string, lx: number, ly: number, lz: number): this {
    const [x, z] = this.at(lx, lz);
    this.f.fine(w, h, d, c, x, this.y + ly, z, this.r);
    return this;
  }

  glow(w: number, h: number, d: number, c: string, lx: number, ly: number, lz: number): this {
    const [x, z] = this.at(lx, lz);
    this.f.lit.box(w, h, d, c, x, this.y + ly, z, this.r);
    return this;
  }

  /**
   * Prisma de tejado a dos aguas (una caja girada 45° sobre su largo): `half` es
   * su media diagonal, `cy` la altura de su centro. A lo ancho de la casa o hacia su frente.
   */
  ridge(len: number, half: number, c: string, lx: number, cy: number, lz: number, alongX: boolean): this {
    const [x, z] = this.at(lx, lz);
    const a = half * Math.SQRT2;
    this.f.boxC(a, a, len, c, x, this.y + cy, z, 0, this.r + (alongX ? Math.PI / 2 : 0), Math.PI / 4);
    return this;
  }

  /** Plancha inclinada `tilt` (sube hacia +x del marco o, a lo ancho, hacia atrás). */
  plank(across: number, thick: number, along: number, c: string, lx: number, cy: number, lz: number, alongX: boolean, tilt: number): this {
    const [x, z] = this.at(lx, lz);
    this.f.boxC(across, thick, along, c, x, this.y + cy, z, 0, this.r + (alongX ? Math.PI / 2 : 0), tilt);
    return this;
  }

  /** ¿La cámara ve la cara +x (derecha) del marco? */
  get seesRight(): boolean {
    return (EYE_X - this.x) * Math.cos(this.r) - (EYE_Z - this.z) * Math.sin(this.r) > 0;
  }
}

/** Metros tierra adentro desde la orilla (negativo dentro del lago). */
export function depth(x: number, z: number): number {
  const dx = SHORE - x;
  const dz = SHORE - z;
  return dx > 0 && dz > 0 ? Math.hypot(dx, dz) : Math.max(dx, dz);
}

/** Punto a `d` metros tierra adentro y `u` metros a lo largo de la orilla. */
export function onShore(d: number, u: number): [number, number] {
  if (u <= 0) return [SHORE - d, SHORE - u];
  if (u >= ARC) return [SHORE + (u - ARC), SHORE - d];
  const a = u / RC;
  return [SHORE - d * Math.cos(a), SHORE - d * Math.sin(a)];
}

/** Giro de lo que mira al lago desde la orilla en `u` (su +x sigue la orilla). */
export function facing(u: number): number {
  if (u <= 0) return Math.PI / 2;
  if (u >= ARC) return 0;
  return Math.PI / 2 - u / RC;
}

/** Cuánto avanza `u` para recorrer `len` metros a `d` metros de la orilla (en la curva es más). */
export function stepU(u: number, d: number, len: number): number {
  return u > 0 && u < ARC ? (len * RC) / Math.max(d, 1.5) : len;
}

/** Giro que pone algo en (x, z) de frente a la cámara. */
export function toEye(x: number, z: number): number {
  return Math.atan2(EYE_X - x, EYE_Z - z);
}

/** Mezcla de dos giros por el camino corto. */
export function blendYaw(a: number, b: number, t: number): number {
  const d = Math.atan2(Math.sin(b - a), Math.cos(b - a));
  return a + d * t;
}

/**
 * Caja tendida a lo largo de la orilla entre u0 y u1, desde `d0` hasta `d1`
 * tierra adentro (muros de terraza, playas, sembríos).
 */
export function band(f: Far, u0: number, u1: number, d0: number, d1: number, y: number, h: number, c: string, fine = false) {
  const dm = (d0 + d1) / 2;
  const [ax, az] = onShore(dm, u0);
  const [bx, bz] = onShore(dm, u1);
  const [ox, oz] = onShore(d1, u0);
  const [px, pz] = onShore(d1, u1);
  const w = Math.max(Math.hypot(ax - bx, az - bz), Math.hypot(ox - px, oz - pz)) + 0.12;
  const r = Math.atan2(-(bz - az), bx - ax);
  // En los tramos rectos va sin girar: la caja sale sin su cara de abajo (un sexto menos).
  const flat = u0 >= ARC || u1 <= 0;
  const put = (fine ? f.fine : f.box).bind(f);
  if (flat && u1 <= 0) put(d1 - d0, h, w, c, (ax + bx) / 2, y, (az + bz) / 2);
  else if (flat) put(w, h, d1 - d0, c, (ax + bx) / 2, y, (az + bz) / 2);
  else put(w, h, d1 - d0, c, (ax + bx) / 2, y, (az + bz) / 2, r);
}
