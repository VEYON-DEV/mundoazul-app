import type { AvatarConfig } from '@mundoazul/shared';
import * as THREE from 'three';

/*
 * Medidas del esqueleto y del cuerpo del personaje, compartidas por las piezas
 * (person-upper, person-lower, person-face, person-accessories). Cambiar una
 * medida aquí mueve todas las piezas que la usan a la vez.
 */

export const HIP_Y = 0.4;
export const THIGH = 0.2;
export const SHIN = 0.2;
export const TORSO_H = 0.42;
export const UPPER_ARM = 0.22;
export const FOREARM = 0.2;

/** Acabados fijos: hebillas, correas, botones y dientes no son colores elegibles. */
export const GOLD = '#D4AF37';
export const DARK = '#24262B';
export const WHITE = '#FAFAF7';

/** Anchos del cuerpo según la contextura y lo abultada que es la prenda de arriba. */
export interface Body {
  /** Torso sin ropa. */
  tw: number;
  td: number;
  /** Pierna y brazo. */
  lw: number;
  aw: number;
  /** Torso con la prenda de arriba puesta. */
  bw: number;
  bd: number;
  /** Frente de la prenda, donde van botones, cuellos y collares. */
  fz: number;
}

export function bodyOf(cfg: AvatarConfig): Body {
  const tw = 0.42 + cfg.build * 0.04;
  const td = 0.26 + cfg.build * 0.02;
  const bulky = cfg.top === 'casaca' || cfg.top === 'buzo' || cfg.top === 'chaqueta' ? 0.02 : 0;
  const bd = td + bulky;
  return { tw, td, lw: 0.155 + cfg.build * 0.01, aw: 0.125 + cfg.build * 0.008, bw: tw + bulky, bd, fz: bd / 2 + 0.006 };
}

/** Lo que muestra de cerca una pieza pequeña (aretes, muñeca, mano), en coordenadas de su grupo. */
export interface DetailSpot {
  parent: THREE.Object3D;
  box: THREE.Box3;
}
export type DetailField = 'ears' | 'wrist' | 'hand';

/** Caja de un bloque centrado en x,y,z (sin giro): sirve para encuadrar lo que se dibujó. */
export function blockBox(w: number, h: number, d: number, x: number, y: number, z: number): THREE.Box3 {
  return new THREE.Box3(new THREE.Vector3(x - w / 2, y - h / 2, z - d / 2), new THREE.Vector3(x + w / 2, y + h / 2, z + d / 2));
}
