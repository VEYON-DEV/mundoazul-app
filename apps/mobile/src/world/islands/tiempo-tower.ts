import * as THREE from 'three';
import { solid } from '../blocks';
import { C, type Kit, place, VIEW } from '../kit';
import { planter, T } from './tiempo-parts';

/*
 * Los relojes de la isla: la torre de arenisca y añil que se eleva junto a los
 * Recordatorios y el reloj de sol del primer plano.
 */

const TAU = Math.PI * 2;
const OCT = Math.PI / 4;
/** Giro que deja una pieza plana de frente a la cámara. */
const FACING = Math.atan2(VIEW.x, VIEW.z);
/** Arriba del fuste: banda añil y cuerpo del reloj. */
const SHAFT = 3.6;
const DIAL_Y = SHAFT + 0.22 + 0.85;

/** Caja girada que se enciende (ventanas de la torre): apagada en el lote fijo y prendida en el de su nivel. */
function litBox(k: Kit, w: number, h: number, d: number, on: string, off: string, x: number, y: number, z: number, r: number, level: number) {
  k.b.box(w, h, d, off, x, y, z, r);
  if (level >= 0) k.glow(level).box(w + 0.03, h + 0.03, d + 0.03, on, x, y - 0.015, z, r);
}

/** Octágono que se enciende (la esfera del reloj): apagado en el lote fijo y prendido en el de su nivel. */
function litOctagon(k: Kit, s: number, d: number, on: string, off: string, x: number, y: number, z: number, r: number, level: number) {
  for (const spin of [0, OCT]) {
    k.b.boxC(s, s, d, off, x, y, z, 0, r, spin);
    if (level >= 0) k.glow(level).boxC(s + 0.03, s + 0.03, d + 0.03, on, x, y, z, 0, r, spin);
  }
}

/**
 * Torre del reloj (≈9 m), girada de frente a la cámara: base con escalinata,
 * fuste con esquinas de piedra, estandartes con sol, la esfera que marca la
 * hora de Lima, campanario con su campana dorada y techo de tejas azules.
 * Solo las tres agujas van sueltas; todo lo demás va al lote fijo de la isla.
 */
export function tiempoTower(k: Kit, x: number, z: number, warm: number) {
  const at = place(x, z, FACING);
  /** Caja en coordenadas de la torre (+z local mira a la cámara). */
  const box = (w: number, h: number, d: number, c: string, lx: number, y: number, lz: number, batch = k.b) => {
    const [px, pz] = at(lx, lz);
    batch.box(w, h, d, c, px, y, pz, FACING);
  };
  box(3.2, 0.6, 3.2, T.sandDeep, 0, 0, 0);
  box(3.3, 0.08, 3.3, T.sandShade, 0, 0.6, 0);
  box(1.7, 0.4, 0.34, T.sandShade, 0, 0, 1.77);
  box(1.7, 0.2, 0.34, T.sandShade, 0, 0, 2.11);
  box(2.6, SHAFT - 0.68, 2.6, T.sand, 0, 0.68, 0);
  // Esquinas de piedra trabadas en las dos aristas del frente.
  for (const sx of [-1, 1]) {
    for (let i = 0, y = 0.68; y < SHAFT - 0.3; i++, y += 0.44) {
      const alongX = i % 2 === 0;
      box(alongX ? 0.62 : 0.46, 0.4, alongX ? 0.46 : 0.62, T.sandShade, sx * (alongX ? 1.02 : 1.1), y, alongX ? 1.1 : 1.02);
    }
  }
  // Puerta de madera con marco de piedra.
  box(1.1, 1.75, 0.04, T.sandShade, 0, 0.68, 1.31);
  box(0.86, 1.5, 0.06, C.woodDark, 0, 0.68, 1.33);
  box(0.08, 0.08, 0.04, T.gold, 0.26, 1.35, 1.37);

  // Ventana alta en cada cara; estandartes añiles con un sol dorado en las tres que se ven.
  for (const turn of [0, Math.PI / 2, -Math.PI / 2, Math.PI]) {
    const r = FACING + turn;
    const face = place(x, z, r);
    const [wx, wz] = face(0, 1.32);
    litBox(k, 0.5, 0.95, 0.06, T.window, '#A9C7E8', wx, 2.35, wz, r, turn === 0 ? warm : k.autoLevel());
    const [sx, sz] = face(0, 1.36);
    k.b.box(0.7, 0.08, 0.12, T.sandShade, sx, 2.27, sz, r);
    if (turn === Math.PI) continue;
    for (const lx of [-0.8, 0.8]) {
      const [bx, bz] = face(lx, 1.34);
      k.b.box(0.52, 0.05, 0.08, T.gold, bx, SHAFT - 0.3, bz, r).box(0.42, SHAFT - 2.2, 0.04, T.indigo, bx, 1.9, bz, r);
      k.b.box(0.2, 0.16, 0.04, T.indigo, bx, 1.74, bz, r);
      const [px, pz] = face(lx, 1.37);
      for (const spin of [0, OCT]) k.b.boxC(0.2, 0.2, 0.03, T.goldLight, px, SHAFT - 0.75, pz, 0, r, spin);
    }
  }

  // Banda añil, cuerpo del reloj y cornisa.
  box(2.9, 0.22, 2.9, T.indigo, 0, SHAFT, 0);
  box(2.8, 1.7, 2.8, T.cream, 0, SHAFT + 0.22, 0);
  box(3.1, 0.2, 3.1, T.indigo, 0, SHAFT + 1.92, 0);
  // La esfera de frente: aro dorado, cara clara que brilla de noche, horas añiles y tres agujas.
  const [rx, rz] = at(0, 1.42);
  for (const spin of [0, OCT]) k.b.boxC(1.62, 1.62, 0.06, T.gold, rx, DIAL_Y, rz, 0, FACING, spin);
  const [fx, fz] = at(0, 1.45);
  litOctagon(k, 1.36, 0.06, '#FFF4D6', '#F8EEDC', fx, DIAL_Y, fz, FACING, warm);
  for (let h = 0; h < 12; h++) {
    const a = (h / 12) * TAU;
    const s = h % 3 === 0 ? 0.13 : 0.07;
    const [mx, mz] = at(Math.sin(a) * 0.52, 1.51);
    k.b.boxC(s, s, 0.03, T.indigo, mx, DIAL_Y + Math.cos(a) * 0.52, mz, 0, FACING);
  }
  const [cx, cz] = at(0, 1.6);
  k.b.boxC(0.1, 0.1, 0.03, T.gold, cx, DIAL_Y, cz, 0, FACING);
  const dial = new THREE.Group();
  const [hx, hz] = at(0, 1.5);
  dial.position.set(hx, DIAL_Y, hz);
  dial.rotation.y = FACING;
  k.add(dial);
  const hand = (w: number, len: number, color: string, depth: number) => {
    const pivot = new THREE.Group();
    pivot.position.z = depth;
    dial.add(pivot);
    solid(w, len, 0.03, color, 0, -0.06, 0, pivot);
    return pivot;
  };
  const hours = hand(0.09, 0.36, T.indigo, 0.02);
  const minutes = hand(0.06, 0.5, T.indigo, 0.04);
  const seconds = hand(0.03, 0.54, '#E5484D', 0.06);

  // Campanario: cuatro pilares, arcos, la campana dorada y el techo de tejas azules.
  const bell = SHAFT + 2.12;
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) box(0.5, 1.2, 0.5, T.sand, sx * 1.1, bell, sz * 1.1);
  for (const turn of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const face = place(x, z, FACING + turn);
    for (const lx of [-0.72, 0.72]) {
      const [ax, az] = face(lx, 1.1);
      k.b.box(0.24, 0.24, 0.3, T.sand, ax, bell + 0.96, az, FACING + turn);
    }
  }
  box(0.06, 0.3, 0.06, C.metal, 0, bell + 0.9, 0);
  box(0.2, 0.14, 0.2, T.gold, 0, bell + 0.78, 0);
  box(0.42, 0.24, 0.42, T.gold, 0, bell + 0.54, 0);
  box(0.58, 0.3, 0.58, T.goldLight, 0, bell + 0.24, 0);
  box(0.7, 0.1, 0.7, T.gold, 0, bell + 0.14, 0);
  box(2.8, 0.26, 2.8, T.sand, 0, bell + 1.2, 0);
  box(3.0, 0.18, 3.0, T.indigo, 0, bell + 1.46, 0);
  const roof = bell + 1.64;
  [2.6, 1.8, 1.0].forEach((w, i) => box(w, 0.3, w, i % 2 ? T.tile2 : T.tile, 0, roof + i * 0.3, 0));
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) box(0.2, 0.2, 0.2, T.gold, sx * 1.42, roof - 0.18, sz * 1.42);
  box(0.14, 0.35, 0.14, T.gold, 0, roof + 0.9, 0);
  for (const spin of [0, OCT]) k.b.boxC(0.28, 0.28, 0.07, T.goldLight, x, roof + 1.42, z, 0, FACING, spin);

  // Glicina que trepa por la arista del frente que da a la plaza.
  for (const [y, dz, c] of [[0.7, 0.1, T.leaf], [1.5, -0.3, T.lavender], [2.3, 0.2, T.violet], [3.0, -0.1, T.lilac], [0.9, 0.9, T.lavender]] as const) {
    box(0.4, 0.55, 0.5, c, 1.36, y, 1.0 - dz, k.fol);
    box(0.42, 0.5, 0.36, c === T.leaf ? T.leaf2 : c, 1.0 - dz, y + 0.2, 1.37, k.fol);
  }

  // Con la esfera maestra: pináculos y remate dorados.
  const crown = k.deco(4);
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) box(0.26, 0.5, 0.26, T.goldLight, sx * 1.42, roof + 0.02, sz * 1.42, crown);
  box(0.26, 0.26, 0.26, T.goldLight, 0, roof + 1.62, 0, crown);

  k.anims.push(() => {
    // Hora de Lima (UTC−5), sin crear objetos en cada cuadro.
    const ms = Date.now() - 5 * 3600000;
    hours.rotation.z = -(((ms / 3600000) % 12) / 12) * TAU;
    minutes.rotation.z = -(((ms / 60000) % 60) / 60) * TAU;
    seconds.rotation.z = -(((ms / 1000) % 60) / 60) * TAU;
  });
}

/**
 * Reloj de sol del primer plano: dais octogonal de arenisca, esfera con anillo
 * añil y horas doradas, gnomon dorado de frente a la cámara y maceteros en flor.
 */
export function tiempoSundial(k: Kit, x: number, z: number) {
  const { b } = k;
  [0, OCT].forEach((spin, i) => {
    // El segundo cuadrado, apenas más alto: sin caras en el mismo plano.
    const e = i * 0.006;
    b.box(3.2, 0.055 + e, 3.2, T.paver2, x, 0, z, spin);
    b.box(2.5, 0.26 + e, 2.5, T.sandShade, x, 0, z, spin);
    b.box(2.2, 0.06, 2.2, T.indigo, x, 0.26 + e, z, spin);
    b.box(1.74, 0.075, 1.74, T.cream, x, 0.26 + e, z, spin);
  });
  for (let h = 0; h < 12; h++) {
    const a = (h / 12) * TAU;
    b.box(0.09, 0.03, h % 3 ? 0.12 : 0.2, T.gold, x + Math.sin(a) * 0.98, 0.32, z + Math.cos(a) * 0.98, a);
  }
  // Gnomon: triángulo dorado escalonado y su sombra a media tarde.
  const at = place(x, z, FACING);
  for (let i = 0; i < 4; i++) {
    const len = 1.2 - i * 0.28;
    const [gx, gz] = at(-0.55 + len / 2, 0);
    b.box(len, 0.18, 0.06, i % 2 ? T.goldLight : T.gold, gx, 0.34 + i * 0.18, gz, FACING);
  }
  const [shx, shz] = place(x, z, FACING + 0.9)(0.38, 0.12);
  b.box(0.8, 0.01, 0.08, '#B3956A', shx, 0.342, shz, FACING + 0.9);
  // Maceteros en tres esquinas; la cuarta queda abierta hacia la vereda.
  for (const a of [OCT, 3 * OCT, -3 * OCT]) planter(k, x + Math.sin(a) * 1.95, z + Math.cos(a) * 1.95, 0.64, 0.64);
}
