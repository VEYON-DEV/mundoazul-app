import type { BlockBatch } from '../blocks';
import { blockGroup, C, type Kit } from '../kit';
import { DG, pot } from './digital-landmarks';

/*
 * El barrio de Ciudad Digital: casas bajas de piedra clara con postigos,
 * balcones y buganvillas, una terraza alta con café, el campanario y la dársena
 * con su faro. Las casas del fondo suben de altura para que la isla se lea en
 * capas (cerca, medio y lejos) y dejen ver el mar por la esquina del faro.
 */

export interface HouseLook {
  wall: string;
  shutter?: string;
  /** Techo de tejas (si no, azotea con baranda y plantas). */
  roof?: string;
  /** Toldo a rayas sobre la vidriera de la planta baja. */
  awning?: string;
  balcony?: boolean;
  /** Buganvilla en la esquina que mira a la cámara. */
  vines?: boolean;
  /** Altura del piso de la planta baja (casas detrás de la terraza). */
  base?: number;
}

/**
 * Casa con el frente hacia +z ('z') o hacia +x ('x'). Ventanas solo en el
 * frente y en el costado que mira a la cámara: las otras caras nunca se ven.
 */
export function townHouse(k: Kit, x: number, z: number, w: number, d: number, h: number, face: 'x' | 'z', look: HouseLook) {
  const b = k.b;
  // Coordenadas locales: lx a lo largo de la fachada, lz hacia afuera.
  const box = face === 'z'
    ? (bw: number, bh: number, bd: number, c: string, lx: number, y: number, lz: number) => void b.box(bw, bh, bd, c, x + lx, y, z + lz)
    : (bw: number, bh: number, bd: number, c: string, lx: number, y: number, lz: number) => void b.box(bd, bh, bw, c, x + lz, y, z - lx);
  const win = (bw: number, bh: number, bd: number, lx: number, y: number, lz: number, level: number) => {
    if (face === 'z') k.light(bw, bh, bd, x + lx, y, z + lz, level, DG.warm, '#BFE3F0');
    else k.light(bd, bh, bw, x + lz, y, z - lx, level, DG.warm, '#BFE3F0');
  };
  const shutter = look.shutter ?? DG.azul;
  const y0 = look.base ?? 0;
  const front = d / 2 + 0.03;
  const side = face === 'z' ? 1 : -1;
  box(w, h, d, look.wall, 0, 0, 0);
  box(w + 0.08, y0 + 0.42, d + 0.08, DG.stoneDark, 0, 0, 0);
  box(w + 0.2, 0.15, d + 0.2, DG.stone2, 0, h - 0.15, 0);
  if (look.roof) {
    box(w + 0.4, 0.3, d + 0.4, look.roof, 0, h, 0);
    box(w - 0.3, 0.3, d - 0.5, look.roof, 0, h + 0.3, 0);
    box(Math.max(0.4, w - 1.1), 0.3, Math.max(0.4, d - 1.4), DG.terra2, 0, h + 0.6, 0);
  } else {
    for (const s of [-1, 1]) box(w, 0.4, 0.15, look.wall, 0, h, s * (d / 2 - 0.07));
    for (const s of [-1, 1]) box(0.15, 0.4, d, look.wall, s * (w / 2 - 0.07), h, 0);
    pot(b, x + (face === 'z' ? w / 4 : 0), z + (face === 'z' ? 0 : -w / 4), DG.pink, h);
  }
  // Planta baja: puerta y vidriera encendida, con su toldo.
  box(0.8, 1.55, 0.08, C.woodDark, -w / 2 + 0.7, y0, front);
  win(Math.min(1.5, w - 1.7), 1.0, 0.06, 0.45, y0 + 0.55, front, 0);
  if (look.awning) {
    for (let i = 0; i < 5; i++) box(0.34, 0.07, 0.85, i % 2 ? C.white : look.awning, 0.45 - 0.68 + i * 0.34, y0 + 1.75, front + 0.4);
  }
  // Pisos altos: ventanas con postigos y jardinera; algunas se encienden con la esfera.
  const floors = Math.max(0, Math.floor((h - y0 - 2.0) / 1.7));
  const cols = Math.max(1, Math.floor(w / 1.4));
  for (let f = 0; f < floors; f++) {
    const y = y0 + 2.35 + f * 1.7;
    for (let c = 0; c < cols; c++) {
      const lx = -w / 2 + ((c + 0.5) * w) / cols;
      win(0.5, 0.75, 0.06, lx, y, front, f === 0 && c === 0 ? 0 : k.autoLevel());
      for (const s of [-1, 1]) box(0.2, 0.75, 0.05, shutter, lx + s * 0.38, y, front + 0.01);
      box(0.7, 0.16, 0.2, DG.terra, lx, y - 0.16, front + 0.08);
      box(0.62, 0.12, 0.14, DG.leaf, lx, y, front + 0.08);
    }
    win(0.5, 0.75, 0.06, side * (w / 2 + 0.03), y, 0, k.autoLevel());
  }
  if (look.balcony && floors > 0) {
    const y = y0 + 2.2;
    box(w * 0.7, 0.1, 0.6, C.wood, 0, y - 0.1, front + 0.3);
    box(w * 0.7, 0.08, 0.06, C.woodDark, 0, y + 0.72, front + 0.58);
    for (const s of [-1, 0, 1]) box(0.08, 0.72, 0.06, C.woodDark, s * w * 0.33, y, front + 0.58);
    for (const s of [-1, 1]) {
      box(0.3, 0.26, 0.3, DG.terra, s * w * 0.25, y, front + 0.35);
      box(0.34, 0.24, 0.34, DG.pink, s * w * 0.25, y + 0.26, front + 0.35);
    }
  }
  if (look.vines) {
    // Buganvilla que cae por la esquina del frente que da a la cámara.
    const cx = side * (w / 2 - 0.15);
    for (let i = 0; i < 5; i++) {
      const y = h - 0.5 - i * 0.62;
      box(0.55 - i * 0.05, 0.6, 0.3, i % 2 ? DG.leaf : DG.pink, cx, y, front + 0.12);
      if (i < 3) box(0.32, 0.4, 0.4, i % 2 ? '#F06DB5' : DG.leaf2, cx + side * 0.25, y + 0.1, front - 0.15);
    }
  }
}

/** Campanario del barrio: fuste claro, campanario abierto con su campana y tejado. */
export function bellTower(k: Kit, x: number, z: number) {
  const b = k.b;
  b.box(2.1, 0.5, 2.1, DG.stoneDark, x, 0, z).box(1.9, 6.8, 1.9, DG.wall2, x, 0, z);
  for (const y of [2.6, 4.6]) b.box(0.3, 0.7, 0.06, DG.screen, x, y, z + 0.97).box(0.06, 0.7, 0.3, DG.screen, x + 0.97, y, z);
  b.box(2.1, 0.2, 2.1, DG.stone2, x, 6.8, z);
  for (const [dx, dz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) b.box(0.4, 1.5, 0.4, DG.wall2, x + dx * 0.75, 7.0, z + dz * 0.75);
  b.box(0.5, 0.55, 0.5, '#E2B65C', x, 7.55, z).box(0.06, 0.25, 0.06, C.metal, x, 8.1, z);
  b.box(2.2, 0.25, 2.2, DG.stone2, x, 8.5, z);
  [1.9, 1.3, 0.7].forEach((s, i) => b.box(s, 0.35, s, i % 2 ? DG.terra2 : DG.terra, x, 8.75 + i * 0.35, z));
  // Reloj al frente.
  b.box(0.9, 0.9, 0.06, C.white, x, 5.4, z + 0.97).box(0.06, 0.32, 0.03, DG.screen, x, 5.85, z + 1.01).box(0.26, 0.06, 0.03, DG.screen, x + 0.1, 5.85, z + 1.01);
}

/** Ciprés angosto (en la malla de follaje). */
export function cypress(k: Kit, x: number, z: number, h = 3.6) {
  k.b.box(0.24, 0.5, 0.24, C.trunk, x, 0, z);
  k.fol.box(0.8, h * 0.55, 0.8, '#2F6B3A', x, 0.4, z).box(0.6, h * 0.35, 0.6, '#3B7D45', x, 0.4 + h * 0.55, z).box(0.3, 0.4, 0.3, '#3B7D45', x, 0.4 + h * 0.9, z);
}

/**
 * Dársena en la esquina del fondo: agua a ras del suelo con muelle, faro que
 * se enciende y veleros que se mecen apenas (quietos si la isla duerme).
 */
export function marina(k: Kit, lit: BlockBatch, x0: number, x1: number, z0: number, z1: number, asleep: boolean) {
  const b = k.b;
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  const w = x1 - x0;
  const d = z1 - z0;
  // El agua cubre las flores del borde de la isla: queda como una dársena a ras del muelle.
  b.box(w, 0.33, d, DG.water, cx, 0, cz).box(w - 0.6, 0.02, d - 0.6, DG.water2, cx, 0.33, cz);
  // Muelle con bolardos del lado del barrio; murito bajo hacia el mar, abierto en la boca.
  b.box(w + 0.3, 0.5, 0.3, DG.stoneDark, cx, 0, z1 + 0.15).box(0.3, 0.5, d, DG.stoneDark, x1 + 0.15, 0, cz);
  for (let px = x0 + 1; px < x1 - 0.5; px += 2.2) b.box(0.2, 0.75, 0.2, C.metal, px, 0, z1 + 0.15);
  b.box(2.6, 0.45, 0.3, DG.stoneDark, x0 + 1.3, 0, z0 + 0.15).box(w - 6.2, 0.45, 0.3, DG.stoneDark, x1 - (w - 6.2) / 2, 0, z0 + 0.15);
  b.box(0.3, 0.45, d, DG.stoneDark, x0 + 0.15, 0, cz);
  for (const [gx, gz] of [[0.3, 0.3], [0.55, 0.62], [0.72, 0.38], [0.4, 0.78], [0.82, 0.7]] as const) {
    lit.box(0.5, 0.02, 0.08, '#E9FBFF', x0 + w * gx, 0.35, z0 + d * gz);
  }
  // Faro sobre rocas en la esquina.
  const fx = x0 + 1.4;
  const fz = z0 + 1.4;
  b.box(2.2, 0.5, 2.0, '#B9B1A4', fx, 0, fz).box(1.2, 0.35, 1.4, '#A39B8E', fx + 0.7, 0, fz + 0.6);
  for (let i = 0; i < 5; i++) b.box(1.3 - i * 0.06, 1.2, 1.3 - i * 0.06, i % 2 ? DG.turq : C.white, fx, 0.5 + i * 1.2, fz);
  b.box(1.9, 0.18, 1.9, DG.deep, fx, 6.5, fz);
  for (const s of [-1, 1]) b.box(1.9, 0.4, 0.06, C.metal, fx, 6.68, fz + s * 0.92).box(0.06, 0.4, 1.9, C.metal, fx + s * 0.92, 6.68, fz);
  k.light(0.95, 0.85, 0.95, fx, 6.7, fz, lit === b ? -1 : 0, '#FFE7A0', C.glass);
  b.box(1.25, 0.3, 1.25, DG.deep, fx, 7.55, fz).box(0.7, 0.3, 0.7, DG.turq, fx, 7.85, fz).box(0.14, 0.4, 0.14, C.metal, fx, 8.15, fz);
  k.pixels(['..Y..', 'YYYYY', '.YYY.', 'Y...Y'], { Y: '#FCD34D' }, fx, 8.65, fz, 0.22, 0.6, 4, 0.22);

  const boats = blockGroup((g) => {
    for (const [bx, bz, c] of [[x0 + 4.5, z0 + 1.6, C.white], [x0 + 6.6, z0 + 2.3, '#F4E1C1']] as const) {
      g.box(0.8, 0.3, 2.0, c, bx, 0.3, bz).box(0.6, 0.12, 1.6, C.wood, bx, 0.6, bz).box(0.82, 0.08, 2.02, DG.azul, bx, 0.52, bz);
      g.box(0.08, 2.4, 0.08, C.woodDark, bx, 0.6, bz).box(0.05, 1.8, 0.9, C.white, bx, 0.9, bz - 0.5);
      g.box(0.3, 0.2, 0.05, DG.turq, bx, 3.0, bz);
    }
    g.box(0.7, 0.25, 1.3, DG.orange, x0 + 3.4, 0.3, z0 + 3.1).box(0.5, 0.06, 1.0, C.wood, x0 + 3.4, 0.5, z0 + 3.1);
  });
  k.add(boats);
  if (!asleep) k.anims.push((_dt, t) => (boats.position.y = Math.sin(t * 0.9) * 0.025));
}

/**
 * Terraza alta detrás del quiosco: muro de contención con flores, escalera
 * desde la plaza y un café con sombrillas donde conversan dos vecinos.
 */
export function upperTerrace(k: Kit, x0: number, x1: number, z0: number, z1: number, top: number) {
  const b = k.b;
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  const w = x1 - x0;
  b.box(w, top, z1 - z0, DG.stoneDark, cx, 0, cz).box(w + 0.1, 0.08, z1 - z0 + 0.1, DG.stone, cx, top, cz);
  // Hilada clara en el muro: se lee la piedra sin cajas de más.
  b.box(w + 0.02, 0.12, 0.04, DG.stone2, cx, top * 0.5, z1 + 0.01);
  // Jardinera corrida en el borde, con buganvilla que cuelga sobre el muro.
  b.box(w - 2.4, 0.38, 0.45, DG.terra, cx + 1.0, top + 0.08, z1 - 0.3).box(w - 2.5, 0.28, 0.4, DG.leaf, cx + 1.0, top + 0.46, z1 - 0.3);
  for (let i = 0, px = x0 + 2.6; px < x1 - 0.4; i++, px += 1.1) {
    b.box(0.24, 0.16, 0.24, i % 2 ? DG.pink : C.white, px, top + 0.72, z1 - 0.3);
    if (i % 3 === 1) b.box(0.5, 0.7, 0.18, DG.pink, px + 0.3, top - 0.55, z1 + 0.08);
  }
  // Escalera hacia la plaza.
  for (let i = 0; i < 4; i++) b.box(1.4, top * ((i + 1) / 4), 0.4, DG.stone, x0 + 1.1, 0, z1 + 1.4 - i * 0.4);
  // Café: dos mesitas con sombrilla a rayas; en una conversan dos vecinos.
  for (const [tx, umb] of [[cx - 0.4, DG.turq], [cx + 2.6, DG.orange]] as const) {
    b.box(0.7, 0.05, 0.7, C.white, tx, top + 0.62, cz).box(0.1, 0.62, 0.1, C.metal, tx, top, cz);
    b.box(0.06, 2.0, 0.06, C.metal, tx, top + 0.62, cz);
    b.box(1.8, 0.12, 1.8, umb, tx, top + 2.45, cz).box(1.2, 0.12, 1.2, C.white, tx, top + 2.57, cz).box(0.5, 0.1, 0.5, umb, tx, top + 2.69, cz);
  }
  for (const s of [-1, 1]) {
    b.box(0.4, 0.22, 0.4, C.woodDark, cx - 0.4 + s * 0.65, top, cz);
    k.npc(cx - 0.4 + s * 0.65, cz, -s * (Math.PI / 2), 'sit', true).root.position.y = top;
  }
  pot(b, x1 - 0.5, z0 + 0.6, DG.pink, top);
  pot(b, cx + 3.8, z1 - 1.2, C.white, top);
  // Gatito dormido sobre el muro.
  b.box(0.36, 0.14, 0.2, '#F2A65A', x1 - 0.7, top + 0.08, z1 - 0.15).box(0.16, 0.14, 0.16, '#F2A65A', x1 - 0.5, top + 0.12, z1 - 0.15);
}
