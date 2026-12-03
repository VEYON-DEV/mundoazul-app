import * as THREE from 'three';
import { BlockBatch, seeded } from '../blocks';
import { LIGHT_MATERIAL } from '../kit';
import { barrioLejano } from './vinculos-background-ladera';
import { monte } from './vinculos-background-monte';
import type { Plaza } from './vinculos-plaza';

/*
 * Lejanía de la Plaza de los Vínculos: detrás del mirador, un puente de
 * arcos cruza el brazo de mar hasta la otra orilla, donde un barrio sube por
 * la ladera en terrazas (callejones, escalinatas, una plazuela con soportales
 * y una capilla con espadaña) y, más atrás, un monte de cumbres quebradas.
 *
 * Va en mallas propias, con su propio azar: no toca el sorteo ni los colores
 * de la plaza de adelante. Lo lejano se aclara hacia el color del aire.
 */

/** Color del aire a la distancia: lo más lejano se funde un poco con él. */
const AIR = new THREE.Color('#C3CBDF');
const tmp = new THREE.Color();
/** Desde aquí hacia atrás (v) las piezas van en la malla lejana. */
const FAR_V = -46;

/** Caja en coordenadas locales de una pieza girada (x a lo ancho, z hacia el frente). */
export type Part = (w: number, h: number, d: number, color: string, lx: number, y: number, lz: number) => void;

export class Fondo {
  private readonly near: BlockBatch;
  private readonly far: BlockBatch;
  /** Ventanas encendidas por nivel de la esfera (0 = desde el comienzo). */
  private readonly lamps: BlockBatch[] = [];
  private readonly rng = seeded(733);
  private readonly turn0: number;
  /** Malla donde caen las cajas mientras se dibuja una luz. */
  private into: BlockBatch | null = null;

  constructor(readonly p: Plaza) {
    this.near = new BlockBatch({ jitter: 0.05, seed: 701, skipBottom: true });
    this.far = new BlockBatch({ jitter: 0.04, seed: 709, skipBottom: true });
    this.turn0 = p.face(0, 1);
  }

  rnd(a: number, b: number): number {
    return a + this.rng() * (b - a);
  }

  pick<T>(list: readonly T[]): T {
    return list[Math.floor(this.rng() * list.length)]!;
  }

  chance(p: number): boolean {
    return this.rng() < p;
  }

  /** Caja con base en `y` en la plaza girada (u, v); se aclara con la distancia. */
  box(w: number, h: number, d: number, color: string, u: number, y: number, v: number, turn = 0): this {
    const [x, z] = this.p.pt(u, v);
    const haze = Math.min(0.62, Math.max(0, (-v - 22) / 52) * 0.5);
    const c = haze > 0 ? `#${tmp.set(color).lerp(AIR, haze).getHexString()}` : color;
    (this.into ?? (v < FAR_V ? this.far : this.near)).box(w, h, d, c, x, y, z, this.turn0 + turn);
    return this;
  }

  /** Pieza girada `turn` con centro en (u, v): sus partes se dan en coordenadas propias. */
  local(u: number, v: number, turn: number): Part {
    const c = Math.cos(turn);
    const s = Math.sin(turn);
    return (w, h, d, color, lx, y, lz) => this.box(w, h, d, color, u + c * lx + s * lz, y, v - s * lx + c * lz, turn);
  }

  /** Vidrio de ventana: algunas se encienden con el avance de la esfera. */
  pane(part: Part, w: number, h: number, d: number, lx: number, y: number, lz: number, glass: string) {
    part(w, h, d, glass, lx, y, lz);
    if (!this.chance(0.42)) return;
    const level = this.chance(0.35) ? 0 : 1 + Math.floor(this.rng() * 4);
    // La misma caja (posición y giro), un poco más chica, en la malla que brilla.
    this.into = this.lamps[level] ??= new BlockBatch({ skipBottom: true });
    part(w * 0.9, h * 0.9, d + 0.02, '#FFD58A', lx, y + h * 0.05, lz);
    this.into = null;
  }

  /**
   * Arma las mallas en un grupo propio: sin sombras (quedan fuera del alcance del sol
   * de la isla) y con los materiales comunes. En el carrusel se ocultan: ahí se ven
   * las islas vecinas y esta orilla quedaría detrás de ellas.
   */
  finish() {
    const group = new THREE.Group();
    group.userData.vinculosFondo = true;
    const add = (mesh: THREE.Mesh) => {
      mesh.userData.vinculosFondo = true;
      group.add(mesh);
      return mesh;
    };
    for (const b of [this.near, this.far]) if (!b.isEmpty) add(b.build({ castShadow: false, receiveShadow: false }));
    const tiers: [THREE.Mesh, number][] = [];
    this.lamps.forEach((b, level) => {
      if (b.isEmpty) return;
      const mesh = add(b.build({ castShadow: false, receiveShadow: false, material: LIGHT_MATERIAL }));
      mesh.visible = level === 0;
      if (level > 0) tiers.push([mesh, level]);
    });
    const { k } = this.p;
    k.add(group);
    if (tiers.length) k.onProgress((pr) => tiers.forEach(([m, level]) => (m.visible = pr.level >= level)));
    k.anims.push(() => (group.visible = !k.far));
  }
}

/** Fondo de la Plaza de los Vínculos: se llama al final, cuando la plaza ya está armada. */
export function vinculosBackground(p: Plaza) {
  // Una isla dormida no se puede visitar: solo se ve en el carrusel, donde este fondo va oculto.
  if (!p.awake) return;
  const f = new Fondo(p);
  monte(f);
  barrioLejano(f);
  f.finish();
}
