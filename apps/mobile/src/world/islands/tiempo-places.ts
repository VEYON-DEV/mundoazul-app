import { C, type Kit } from '../kit';
import { BLOOMS, pot, T } from './tiempo-parts';

/*
 * Los lugares de la vida diaria en la Torre del Tiempo: el rincón de los
 * Recordatorios (banca con el pastillero cerrado y la campana azul), la casita
 * de "Mi día" con su calendario de fichas en relieve y el árbol de los
 * cumpleaños con faroles y fotos colgadas. Cada uno se arma alrededor de la
 * marca de su estación (stations.ts) y deja libre el lugar donde se para tu personaje.
 */

const BELL = '#2F5FD0';
const BELL_RIM = '#4C7BE6';
const SKIN = ['#E8B48C', '#C98E62', '#F1C9A5', '#A8714A'] as const;
const HAIR = ['#3B2A20', '#D9D4CC', '#6B4A32', '#2B2B2B'] as const;
const SHIRT = [T.lavender, '#F28AB0', T.blue, T.goldLight] as const;
const WISTERIA = [T.lavender, T.violet, T.lilac] as const;

/**
 * Rincón de los Recordatorios, alrededor de la marca (ax, az): patio de
 * baldosas, banca-mesa con el pastillero de la semana (tapas de mañana y de
 * noche), la campana azul a su lado, pérgola con glicinas detrás y el perro
 * que acompaña. Tu personaje llega por delante (+z).
 */
export function reminderNook(k: Kit, ax: number, az: number, warm: number) {
  const { b, fol } = k;
  k.tiles(ax + 0.1, az + 0.3, 4, 3, T.paver, T.paver2);
  // Muro bajo y pérgola con glicinas al fondo.
  b.box(4.2, 0.7, 0.4, T.sandDeep, ax + 0.1, 0, az - 1.45).box(4.3, 0.08, 0.48, T.sandShade, ax + 0.1, 0.7, az - 1.45);
  for (const dx of [-1.75, 1.95]) b.box(0.34, 2.5, 0.34, T.sand, ax + dx, 0, az - 1.4).box(0.44, 0.12, 0.44, T.sandShade, ax + dx, 2.5, az - 1.4);
  b.box(4.1, 0.18, 0.24, T.indigo, ax + 0.1, 2.56, az - 1.4);
  for (let i = 0; i < 5; i++) b.box(0.1, 0.1, 1.2, C.woodDark, ax - 1.5 + i * 0.8, 2.74, az - 1.25);
  fol.box(4.0, 0.22, 0.9, T.leaf, ax + 0.1, 2.8, az - 1.3);
  for (let i = 0; i < 8; i++) {
    const h = 0.45 + ((i * 5) % 3) * 0.14;
    fol.box(0.4, h, 0.32, WISTERIA[i % 3]!, ax - 1.6 + i * 0.5, 2.5 - h, az - 1.18);
  }
  // Farol cálido en el pilar de la entrada.
  b.box(0.06, 0.06, 0.26, C.metal, ax - 1.75, 1.98, az - 1.1);
  k.light(0.24, 0.3, 0.24, ax - 1.75, 1.66, az - 0.98, warm, T.lantern, '#E9C9A0');

  // Banca-mesa de madera.
  for (const dx of [-0.85, 0.85]) b.box(0.14, 0.56, 0.52, C.woodDark, ax + dx, 0, az);
  b.box(2.1, 0.1, 0.66, C.wood, ax, 0.56, az).box(1.9, 0.08, 0.06, C.woodDark, ax, 0.48, az + 0.3);
  // Pastillero cerrado: siete días, fila de mañana (celeste) y de noche (añil), con un sol y una luna al frente.
  const ox = ax + 0.15;
  b.box(1.0, 0.1, 0.42, '#F4F6FB', ox, 0.66, az);
  for (let d = 0; d < 7; d++) {
    const lx = ox - 0.42 + d * 0.14;
    b.box(0.12, 0.04, 0.18, '#9CC8F4', lx, 0.76, az + 0.1).box(0.12, 0.04, 0.18, T.blue, lx, 0.76, az - 0.1);
  }
  b.box(0.1, 0.07, 0.02, T.goldLight, ox - 0.36, 0.68, az + 0.22).box(0.1, 0.07, 0.02, '#E8ECF8', ox + 0.36, 0.68, az + 0.22);
  // Campana azul sobre su poste, al lado de la banca.
  const bx = ax - 1.45;
  b.box(0.3, 0.08, 0.3, C.woodDark, bx, 0, az).box(0.1, 0.82, 0.1, C.wood, bx, 0.08, az).box(0.3, 0.06, 0.3, C.woodDark, bx, 0.9, az);
  b.box(0.44, 0.07, 0.44, BELL_RIM, bx, 0.96, az).box(0.36, 0.18, 0.36, BELL, bx, 1.03, az).box(0.26, 0.12, 0.26, BELL, bx, 1.21, az);
  b.box(0.14, 0.06, 0.14, BELL_RIM, bx, 1.33, az).box(0.06, 0.1, 0.06, T.gold, bx, 1.39, az);
  pot(k, ax + 1.55, az - 0.55);
  pot(k, ax - 1.2, az - 0.85);
  dog(k, ax + 1.35, az + 0.8);
}

/** Perro sentado mirando hacia la plaza. */
function dog(k: Kit, x: number, z: number) {
  const fur = '#D9A066';
  const pale = '#F4E2C6';
  const dark = '#A8713F';
  k.b.box(0.36, 0.34, 0.5, fur, x, 0.02, z - 0.05).box(0.3, 0.36, 0.2, pale, x, 0.22, z + 0.22);
  k.b.box(0.34, 0.3, 0.32, fur, x, 0.58, z + 0.26).box(0.18, 0.14, 0.14, pale, x, 0.6, z + 0.48).box(0.07, 0.06, 0.04, '#3A2A20', x, 0.7, z + 0.56);
  for (const s of [-1, 1]) {
    k.b.box(0.1, 0.22, 0.12, dark, x + s * 0.19, 0.6, z + 0.22).box(0.08, 0.3, 0.08, pale, x + s * 0.1, 0, z + 0.28);
    k.b.box(0.05, 0.05, 0.02, '#2B2B2B', x + s * 0.08, 0.76, z + 0.425);
  }
  k.b.box(0.08, 0.08, 0.3, dark, x + 0.1, 0.12, z - 0.42);
}

/**
 * Casita de "Mi día" con el calendario de fichas en relieve junto a la puerta,
 * centrado en la marca (ax, az) de su fachada (+z). Puerta añil, ventana con
 * postigos azules, glicinas, la vecina sentada al sol y un patio de baldosas
 * que se une a la vereda.
 */
export function calendarHome(k: Kit, ax: number, az: number, warm: number) {
  const { b, fol } = k;
  const w = 5.2;
  const d = 3.2;
  const hx = ax - 1.5;
  const hz = az - 1.8;
  const fz = hz + d / 2;
  k.tiles(ax - 1.1, fz + 1.0, 6, 2, T.paver, T.paver2);
  b.box(w + 0.1, 0.42, d + 0.1, T.sandDeep, hx, 0, hz).box(w, 2.5, d, T.cream, hx, 0.42, hz);
  for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1]] as const) {
    for (let i = 0, y = 0.42; y < 2.7; i++, y += 0.46) {
      const alongX = i % 2 === 0;
      b.box(alongX ? 0.5 : 0.36, 0.42, alongX ? 0.36 : 0.5, T.sandShade, hx + sx * (w / 2 - (alongX ? 0.22 : 0.15)), y, hz + sz * (d / 2 - (alongX ? 0.15 : 0.22)));
    }
  }
  // Techo de tejas de barro escalonado y chimenea.
  b.box(w + 0.6, 0.16, d + 0.7, T.terracotta2, hx, 2.92, hz).box(w + 0.3, 0.3, d + 0.2, T.terracotta, hx, 3.08, hz);
  b.box(w + 0.1, 0.3, d - 0.8, T.terracotta2, hx, 3.38, hz).box(w - 0.1, 0.28, d - 1.8, T.terracotta, hx, 3.68, hz);
  b.box(w - 0.3, 0.14, 0.5, T.terracotta2, hx, 3.96, hz);
  b.box(0.5, 1.1, 0.5, T.sandShade, hx - 1.5, 3.2, hz - 0.6).box(0.62, 0.12, 0.62, T.sandDeep, hx - 1.5, 4.3, hz - 0.6);

  // Puerta añil con alero y farol.
  const dx = ax - 1.55;
  b.box(1.1, 1.95, 0.05, T.sandShade, dx, 0.42, fz + 0.02).box(0.86, 1.72, 0.07, '#33479E', dx, 0.42, fz + 0.04);
  b.box(0.07, 0.07, 0.04, T.gold, dx + 0.28, 1.25, fz + 0.09);
  b.box(1.4, 0.1, 0.7, T.terracotta2, dx, 2.42, fz + 0.35);
  for (const s of [-1, 1]) b.box(0.08, 0.3, 0.08, C.woodDark, dx + s * 0.6, 2.12, fz + 0.62);
  b.box(0.06, 0.06, 0.2, C.metal, dx + 0.75, 2.25, fz + 0.1);
  k.light(0.2, 0.28, 0.2, dx + 0.75, 1.95, fz + 0.18, warm, T.lantern, '#E9C9A0');
  // Ventana encendida con postigos y jardinera.
  const wx = ax - 2.95;
  k.light(0.78, 0.82, 0.06, wx, 1.12, fz + 0.03, warm, T.window, '#A9C7E8');
  b.box(0.95, 0.08, 0.16, T.sandShade, wx, 1.04, fz + 0.08).box(0.9, 0.18, 0.22, T.terracotta2, wx, 0.84, fz + 0.14);
  for (const s of [-1, 1]) b.box(0.32, 0.86, 0.05, T.shutter, wx + s * 0.58, 1.1, fz + 0.04);
  for (let i = 0; i < 4; i++) b.box(0.18, 0.14, 0.16, k.pick(BLOOMS), wx - 0.3 + i * 0.2, 1.02, fz + 0.16);
  // Ventana del costado (+x).
  const sxw = hx + w / 2 + 0.02;
  k.light(0.06, 0.82, 0.78, sxw, 1.12, hz, k.autoLevel(), T.window, '#A9C7E8');
  for (const s of [-1, 1]) b.box(0.05, 0.86, 0.32, T.shutter, sxw + 0.02, 1.1, hz + s * 0.58);

  // Calendario de pared: marco de madera, cabecera añil y fichas en relieve; hoy brilla.
  const cz = fz + 0.03;
  b.box(1.34, 1.52, 0.06, C.woodDark, ax, 0.94, cz).box(1.2, 1.38, 0.04, '#FBF6EA', ax, 1.01, cz + 0.03);
  b.box(1.2, 0.3, 0.05, T.indigo, ax, 2.09, cz + 0.045);
  for (const s of [-1, 1]) b.box(0.06, 0.14, 0.06, T.gold, ax + s * 0.35, 2.33, cz + 0.06);
  const marks: Record<string, string> = { '0-4': T.lavender, '1-0': T.lilac, '2-1': '#F28AB0', '3-3': T.blue };
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 5; c++) {
      const tx = ax - 0.44 + c * 0.22;
      const ty = 1.74 - r * 0.21;
      if (r === 1 && c === 2) k.light(0.19, 0.17, 0.05, tx, ty, cz + 0.07, warm, T.goldLight, T.gold);
      else b.box(0.19, 0.17, 0.05, marks[`${r}-${c}`] ?? '#FFF8E8', tx, ty, cz + 0.07);
    }
  }
  b.box(0.9, 0.05, 0.16, C.wood, ax, 0.86, cz + 0.08).box(0.3, 0.04, 0.04, T.goldLight, ax + 0.2, 0.91, cz + 0.1);

  // Glicinas sobre la esquina y el alero de la puerta.
  for (const [lx, y, c] of [[-w / 2 + 0.2, 2.2, T.violet], [-w / 2 + 0.5, 2.65, T.lavender], [-w / 2 + 0.1, 1.6, T.leaf], [-1.0, 2.55, T.lilac], [-0.4, 2.6, T.leaf2]] as const) {
    fol.box(0.7, 0.6, 0.4, c, hx + lx, y, fz + 0.22);
  }
  // La vecina toma el sol en su banca; macetas a los lados de la puerta.
  k.bench(ax - 3.1, fz + 0.6, 0, 0);
  k.npc(ax - 3.1, fz + 0.62, 0, 'sit', true, { topColor: '#B98BD6' });
  pot(k, dx - 0.72, fz + 0.32);
  pot(k, ax + 0.95, fz + 0.32);
  // Muro bajo del jardín, hacia el frente.
  b.box(5.2, 0.5, 0.35, T.sandDeep, ax - 3.5, 0, fz + 2.65).box(5.3, 0.08, 0.42, T.sandShade, ax - 3.5, 0.5, fz + 2.65);
}

/**
 * Árbol de los cumpleaños: copa ancha con flores blancas, faroles cálidos
 * colgando, fotos de la familia en un cordel y regalos al pie. Dos vecinos
 * conversan a su sombra.
 */
export function birthdayTree(k: Kit, x: number, z: number, warm: number) {
  const { b, fol } = k;
  b.box(1.0, 0.25, 1.0, C.trunk, x, 0, z).box(0.62, 2.7, 0.62, C.trunk, x, 0.25, z);
  b.boxC(0.3, 1.2, 0.3, C.trunk, x - 0.55, 3.0, z + 0.2, 0, 0, 0.7).boxC(0.3, 1.3, 0.3, C.trunk, x + 0.6, 3.05, z - 0.1, 0, 0, -0.75);
  b.boxC(0.26, 1.0, 0.26, C.trunk, x + 0.1, 3.0, z + 0.6, 0.7, 0, 0);
  fol.box(4.4, 1.4, 4.0, T.leaf, x + 0.2, 2.9, z - 0.1).box(3.4, 1.1, 3.2, T.leaf2, x, 4.3, z - 0.2).box(2.0, 0.7, 1.9, '#8CCB64', x + 0.3, 5.4, z - 0.3);
  for (const [lx, y, lz, s, c] of [[2.3, 3.2, 0.6, 1.2, T.leaf2], [-1.6, 3.3, 0.9, 1.1, T.leaf], [0.6, 3.1, 2.1, 1.25, T.leaf2], [-0.8, 3.5, -2.2, 1.1, T.leaf]] as const) {
    fol.box(s, 0.95, s, c, x + lx, y, z + lz);
  }
  for (const [lx, y, lz] of [[1.2, 4.32, 1.3], [-1.3, 4.0, 1.6], [2.1, 4.1, -0.9], [0.2, 5.38, 0.5], [-1.6, 4.32, -1.0], [2.85, 3.9, 0.4], [0.9, 3.95, 2.7], [-0.4, 5.1, -1.2]] as const) {
    fol.box(0.28, 0.2, 0.28, lx > 0 ? C.white : '#F6C9DA', x + lx, y, z + lz);
  }
  // Faroles que cuelgan del borde de la copa.
  for (const [lx, lz] of [[1.9, 1.4], [0.5, 1.75], [-1.1, 1.55], [2.2, -0.3], [-1.9, 0.1], [1.3, -1.6]] as const) {
    const px = x + lx;
    const pz = z + lz;
    b.box(0.03, 0.3, 0.03, C.metal, px, 2.6, pz).box(0.3, 0.06, 0.3, T.gold, px, 2.54, pz).box(0.18, 0.05, 0.18, T.gold, px, 2.15, pz);
    k.light(0.24, 0.32, 0.24, px, 2.2, pz, warm, T.lantern, '#E9C9A0');
  }
  // Fotos de la familia colgadas de un cordel, mirando a la vereda.
  const sz = z + 1.95;
  b.box(2.9, 0.03, 0.03, '#8A6A4A', x + 0.1, 2.5, sz);
  for (let i = 0; i < 4; i++) {
    const px = x - 0.9 + i * 0.65;
    b.box(0.04, 0.06, 0.04, T.gold, px, 2.44, sz).box(0.34, 0.42, 0.04, C.white, px, 2.0, sz);
    b.box(0.26, 0.32, 0.02, '#BFE0F7', px, 2.05, sz + 0.03).box(0.2, 0.08, 0.02, SHIRT[i]!, px, 2.06, sz + 0.045);
    b.box(0.12, 0.12, 0.02, SKIN[i]!, px, 2.14, sz + 0.045).box(0.14, 0.05, 0.02, HAIR[i]!, px, 2.25, sz + 0.045);
  }
  // Regalos al pie del tronco.
  b.box(0.5, 0.4, 0.5, T.lavender, x + 0.75, 0, z + 0.75).box(0.52, 0.42, 0.1, T.goldLight, x + 0.75, 0, z + 0.75);
  b.box(0.1, 0.42, 0.52, T.goldLight, x + 0.75, 0, z + 0.75).box(0.22, 0.1, 0.1, T.goldLight, x + 0.75, 0.42, z + 0.75);
  b.box(0.36, 0.3, 0.36, '#8EC8F0', x + 1.25, 0, z + 0.3).box(0.38, 0.32, 0.08, C.white, x + 1.25, 0, z + 0.3);
  // Dos vecinos conversan a la sombra.
  k.npc(x + 1.6, z + 1.2, 2.23, 'talk');
  k.npc(x + 2.5, z + 0.5, -0.91, 'talk', false, { topColor: '#F2B6C8' });
}
