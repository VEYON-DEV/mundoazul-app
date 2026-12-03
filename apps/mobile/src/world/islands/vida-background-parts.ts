import * as THREE from 'three';
import type { BlockBatch } from '../blocks';
import { place } from '../kit';
import { hazed } from './vida-background-land';

/*
 * Piezas de las casas del fondo de la Vida: un marco girado donde cada casa se
 * arma en sus propias medidas, tejados de verdad (dos aguas, cuatro aguas y
 * pirámide), ventanas con marco, alféizar y postigos, y zócalos que bajan
 * hasta el bancal. Solo las usan los módulos vida-background-*.
 */

const E = new THREE.Euler();
const Q = new THREE.Quaternion();

/** Casa armada en coordenadas propias: (lx, lz) sobre su planta y ly desde su piso. */
export interface Frame {
  box(w: number, h: number, d: number, color: string, lx: number, ly: number, lz: number): Frame;
  /** Caja inclinada (rx hacia el frente, rz hacia el costado), centrada en (lx, ly, lz). */
  tilt(w: number, h: number, d: number, color: string, lx: number, ly: number, lz: number, rx: number, rz: number): Frame;
  /** Caja que brilla de noche (ventana encendida). */
  glow(w: number, h: number, d: number, color: string, lx: number, ly: number, lz: number): Frame;
}

export function frame(b: BlockBatch, lit: BlockBatch, x: number, y: number, z: number, r = 0): Frame {
  const at = place(x, z, r);
  const c = (hex: string) => hazed(hex, z);
  const f: Frame = {
    box(w, h, d, color, lx, ly, lz) {
      const [px, pz] = at(lx, lz);
      b.box(w, h, d, c(color), px, y + ly, pz, r);
      return f;
    },
    tilt(w, h, d, color, lx, ly, lz, rx, rz) {
      const [px, pz] = at(lx, lz);
      Q.setFromEuler(E.set(rx, r, rz, 'YXZ'));
      E.setFromQuaternion(Q, 'XYZ');
      b.boxC(w, h, d, c(color), px, y + ly, pz, E.x, E.y, E.z);
      return f;
    },
    glow(w, h, d, color, lx, ly, lz) {
      const [px, pz] = at(lx, lz);
      lit.box(w, h, d, color, px, y + ly, pz, r);
      return f;
    },
  };
  return f;
}

/**
 * Tejado a dos aguas sobre una planta w × d con alero `over`. `alongX`: la
 * cumbrera corre a lo largo de x (las aguas miran al frente y atrás).
 * Debajo, el hastial escalonado del color de la pared cierra los costados.
 */
export function gable(f: Frame, w: number, d: number, y0: number, pitch: number, tile: string, wall: string, alongX = true, over = 0.28, lx = 0, lz = 0, tiles = false) {
  const span = alongX ? d : w;
  const len = alongX ? w : d;
  const rise = (span / 2) * Math.tan(pitch);
  const slope = (span / 2 + over) / Math.cos(pitch);
  const off = (span / 2 + over) / 2;
  const mid = y0 + ((span / 2 - over) / 2) * Math.tan(pitch);
  for (const s of [-1, 1]) {
    if (alongX) f.tilt(len + over * 2, 0.16, slope, tile, lx, mid + 0.08, lz + s * off, s * pitch, 0);
    else f.tilt(slope, 0.16, len + over * 2, tile, lx + s * off, mid + 0.08, lz, 0, -s * pitch);
  }
  f.box(alongX ? len + over * 2 + 0.06 : 0.24, 0.16, alongX ? 0.24 : len + over * 2 + 0.06, '#A9482A', lx, y0 + rise + 0.02, lz);
  // Hastial: dos escalones del color de la pared que llenan el triángulo bajo las aguas.
  for (const [k, hk] of [[0.72, 0.5], [0.34, 0.85]] as const) {
    const sw = span * k;
    f.box(alongX ? len : sw, rise * hk, alongX ? sw : len, wall, lx, y0, lz);
  }
  // Tejas: canales que bajan por las aguas del frente (se ven como líneas).
  if (alongX && tiles) for (let t = -len / 2 + 0.3; t < len / 2; t += 0.55) f.tilt(0.12, 0.08, slope * 0.92, shadeTile(tile), lx + t, mid + 0.18, lz + off, pitch, 0);
}

/** Tejado a cuatro aguas (pirámide si w = d): aguas inclinadas sobre un relleno oscuro. */
export function hip(f: Frame, w: number, d: number, y0: number, pitch: number, tile: string, over = 0.24, lx = 0, lz = 0) {
  const m = Math.min(w, d) / 2;
  const rise = m * Math.tan(pitch);
  const sl = (m + over) / Math.cos(pitch);
  const yc = y0 + ((m - over) / 2) * Math.tan(pitch) + 0.07;
  const reach = (m + over) / 2;
  f.box(w * 0.86, rise * 0.8, d * 0.86, '#8E3F24', lx, y0, lz);
  for (const s of [-1, 1]) {
    f.tilt(w + over * 2 - m * 0.6, 0.15, sl, tile, lx, yc, lz + s * (d / 2 + over - reach), s * pitch, 0);
    f.tilt(sl, 0.14, (d + over * 2) * 0.58, shadeTile(tile), lx + s * (w / 2 + over - reach), yc - 0.02, lz, 0, -s * pitch);
  }
  if (w !== d) f.box(Math.abs(w - d) + 0.2, 0.14, 0.2, '#A9482A', lx, y0 + rise - 0.02, lz);
}

const tile = new THREE.Color();
const shadeTile = (hex: string) => `#${tile.set(hex).multiplyScalar(0.86).getHexString()}`;

/**
 * Ventana en la cara del frente (+z) o del costado (+x) de una planta w × d:
 * vidrio oscuro (o encendido), alféizar claro y postigos. `lit` la enciende de noche.
 */
export function pane(f: Frame, face: 'z' | 'x', a: number, y: number, half: number, shutter = '#3E8C8A', lit = false, h = 0.56) {
  const put = (w: number, hh: number, out: number, da: number, dy: number, color: string, glow = false) => {
    const lx = face === 'z' ? a + da : half + out;
    const lz = face === 'z' ? half + out : a + da;
    const [bw, bd] = face === 'z' ? [w, 0.06] : [0.06, w];
    if (glow) f.glow(bw, hh, bd, color, lx, y + dy, lz);
    else f.box(bw, hh, bd, color, lx, y + dy, lz);
  };
  put(0.4, h, 0.035, 0, 0, lit ? '#FFD38A' : '#3A4656', lit);
  put(0.62, 0.08, 0.08, 0, -0.12, '#D6C6A6');
  if (shutter) for (const s of [-1, 1]) put(0.14, h, 0.05, s * 0.36, 0, shutter);
}

/** Puerta con dintel. */
export function door(f: Frame, face: 'z' | 'x', a: number, y: number, half: number, w = 0.62, h = 1.1, color = '#7A4E2D') {
  if (face === 'z') f.box(w, h, 0.07, color, a, y, half + 0.02).box(w + 0.2, 0.1, 0.12, '#D6C6A6', a, y + h, half + 0.03);
  else f.box(0.07, h, w, color, half + 0.02, y, a).box(0.12, 0.1, w + 0.2, '#D6C6A6', half + 0.03, y + h, a);
}

/** Chimenea con su sombrerete. */
export function chimney(f: Frame, lx: number, lz: number, y0: number, h: number, color = '#E8DCC4') {
  f.box(0.42, h, 0.42, color, lx, y0, lz).box(0.56, 0.1, 0.56, '#B9A27E', lx, y0 + h, lz).box(0.2, 0.12, 0.2, '#5A4A3E', lx, y0 + h + 0.1, lz);
}

/** Zócalo de piedra que baja hasta el bancal (la casa se asienta aunque el suelo baje). */
export function plinth(f: Frame, w: number, d: number, depth: number, color = '#B9A584') {
  f.box(w + 0.16, depth + 0.18, d + 0.16, color, 0, -depth, 0);
}
