import * as THREE from 'three';
import { BlockBatch, seeded } from '../blocks';
import { FOLIAGE_MATERIAL, type Kit } from '../kit';

/*
 * Mallas y sorteo propios de la lejanía del Bosque de la Mente. Lo que se arma
 * aquí no gasta el sorteo ni la variación de color del kit, así el primer plano
 * sale idéntico. Recibe sombra pero no la echa: la lejanía no oscurece lo cercano.
 */

export interface Far {
  /** Roca, tierra, troncos, agua y el castillo. */
  b: BlockBatch;
  /** Copas: el mismo material con viento que las del primer plano. */
  fol: BlockBatch;
  /** Ventanas encendidas (la malla de luces del kit); null si la isla duerme. */
  glow: BlockBatch | null;
  /** Sorteo propio de la lejanía. */
  r: () => number;
}

export function createFar(k: Kit, lit: number): Far {
  const grey = lit < 0 ? 0.55 : 0;
  return {
    b: new BlockBatch({ jitter: 0.07, seed: 4311, skipBottom: true, grey }),
    fol: new BlockBatch({ jitter: 0.09, seed: 4327, skipBottom: true, grey }),
    glow: lit >= 0 ? k.glow(lit) : null,
    r: seeded(9277),
  };
}

/** Agrega las mallas de la lejanía a la isla (dos mallas fijas, sin sombra propia). */
export function finishFar(k: Kit, f: Far) {
  if (!f.b.isEmpty) k.add(f.b.build({ castShadow: false }));
  if (!f.fol.isEmpty) k.add(f.fol.build({ castShadow: false, material: FOLIAGE_MATERIAL }));
}

export const rnd = (f: Far, a: number, b: number) => a + f.r() * (b - a);
export const pickR = <T>(f: Far, list: readonly T[]): T => list[Math.floor(f.r() * list.length)]!;

/** Velo de la distancia: lavanda fría y clara (con la luz de la tarde queda neutro). */
const VEIL = new THREE.Color('#B4B8DA');
const tmp = new THREE.Color();
/** Mezcla un color con el velo (t = 0 nítido … 1 todo velo): lo lejano pierde saturación. */
export const veil = (hex: string, t: number) => (t <= 0 ? hex : `#${tmp.set(hex).lerp(VEIL, t).getHexString()}`);
