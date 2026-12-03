import { type Far, Frame } from './ciudad-far-base';

/*
 * Las casas del pueblo de la otra orilla: adobe pintado sobre zócalo de piedra,
 * teja inclinada, puertas con marco, ventanas hundidas entre alféizar y
 * postigos, balcones de madera (abiertos o de cajón, como los de Lima),
 * azoteas con cuarto y tanque, chimeneas y portales. Cada casa sale distinta
 * del azar propio de la orilla: ancho, pisos, techo, colores y adornos.
 */

const FLOOR = 1.0;
const PLINTH = '#9C8A73';
const GLASS = '#2C4560';
const WARM = '#FFD98A';
const WOOD = '#8A5A33';
const WOOD_DARK = '#5E3B22';
const WALLS = ['#FBF6EC', '#F6E8D0', '#F3D7A2', '#F0C6B8', '#D5E4F0', '#F5CD92', '#E2EBCB', '#FFFFFF', '#EFD9C9'] as const;
const TEJAS = ['#C2461F', '#D2552C', '#B8431E', '#C9603A', '#A93F22', '#D96A3B'] as const;
const TRIMS = ['#FFFDF6', '#EEE2C8', '#FFF4DE'] as const;
const SHUTTERS = ['#2F7D5B', '#2E6FA8', '#8C4A2F', '#3E9DA6', '#5B7F3A'] as const;
const DOORS = ['#6B3F22', '#2E5E9E', '#7E2F2A', '#3D6E4E', '#8A5A33'] as const;
const FLOWERS = ['#E0457B', '#F06A3C', '#D63A5A', '#F2B233', '#B54BC8'] as const;
const CHIMNEYS = ['#B7754F', '#D9C9AE', '#A8644A'] as const;

export type Roof = 'dos-aguas' | 'hastial' | 'teja-baja' | 'azotea' | 'una-agua';
export type Balcon = 'no' | 'abierto' | 'cajon';

export interface Casa {
  /** Ancho (fachada), fondo y pisos. */
  w: number;
  dep: number;
  floors: number;
  wall: string;
  roof: Roof;
  teja: string;
  trim: string;
  shutters: string | null;
  door: string;
  balcon: Balcon;
  chimney: boolean;
  /** Portales en la planta baja (frente a la plaza). */
  portales: boolean;
  /** 2: ventanas con alféizar y dintel; 1: más simples (filas altas, que se tapan entre sí). */
  detail: number;
}

type Kind = 'casita' | 'alta' | 'azotea' | 'torre';

/** Una casa al azar (del azar de la orilla). */
export function randomCasa(f: Far, detail: number, kind: Kind = f.pick(['casita', 'casita', 'alta', 'alta', 'alta', 'azotea', 'torre'] as const)): Casa {
  const floors = kind === 'casita' ? 1 : kind === 'torre' ? 3 : 2;
  const roofs: readonly Roof[] =
    kind === 'azotea' ? ['azotea'] : kind === 'casita' ? ['dos-aguas', 'hastial', 'una-agua', 'teja-baja'] : kind === 'torre' ? ['hastial', 'dos-aguas'] : ['dos-aguas', 'teja-baja', 'hastial', 'dos-aguas'];
  const w = kind === 'torre' ? f.rnd(1.25, 1.5) : kind === 'casita' ? f.rnd(1.5, 2.1) : f.rnd(1.8, 2.5);
  return {
    w,
    dep: kind === 'torre' ? f.rnd(1.25, 1.5) : f.rnd(1.35, 1.85),
    floors,
    wall: f.pick(WALLS),
    roof: f.pick(roofs),
    teja: f.pick(TEJAS),
    trim: f.pick(TRIMS),
    shutters: f.chance(0.5) ? f.pick(SHUTTERS) : null,
    door: f.pick(DOORS),
    balcon: floors > 1 && f.chance(0.7) ? (f.chance(0.4) ? 'cajon' : 'abierto') : 'no',
    chimney: kind !== 'azotea' && f.chance(0.4),
    portales: false,
    detail,
  };
}

/** Una casa con su frente (+z del marco) hacia `r`, apoyada en `y`. */
export function house(f: Far, x: number, y: number, z: number, r: number, c: Casa) {
  const F = new Frame(f, x, y, z, r);
  const H = c.floors * FLOOR + 0.2;
  F.box(c.w, H, c.dep, c.wall, 0, 0, 0);
  if (c.detail > 1) F.box(c.w + 0.1, 0.22, c.dep + 0.1, PLINTH, 0, 0, 0);
  if (c.floors > 1 && c.detail > 1) F.fine(c.w + 0.06, 0.07, c.dep + 0.06, c.trim, 0, FLOOR + 0.12, 0);
  facade(F, c);
  side(F, c);
  roof(F, c, H);
}

/** Puerta con marco y escalón. */
function door(F: Frame, c: Casa, lx: number) {
  const front = c.dep / 2;
  F.fine(0.52, 0.78, 0.03, c.trim, lx, 0, front + 0.015).fine(0.36, 0.66, 0.05, c.door, lx, 0, front + 0.03);
}

/**
 * Ventana hundida: vidrio (o luz encendida), alféizar, dintel y, si tiene,
 * postigos abiertos. `out` es hacia dónde sale del muro: 0 al frente, ±1 a los costados.
 */
function window(F: Frame, c: Casa, lx: number, ly: number, lz: number, out = 0) {
  const put = (w: number, h: number, d: number, col: string, along: number, oy: number, off: number, lit = false) => {
    // En un costado, el ancho corre por z del marco y el grosor por x.
    const [bw, bd, px, pz] = out ? [d, w, lx + out * off, lz - out * along] : [w, d, lx + along, lz + off];
    if (lit) F.glow(bw, h, bd, col, px, oy, pz);
    else F.fine(bw, h, bd, col, px, oy, pz);
  };
  const lit = F.f.chance(0.2);
  put(0.3, 0.4, 0.04, lit ? WARM : GLASS, 0, ly, 0.03, lit);
  put(0.44, 0.06, 0.14, c.trim, 0, ly - 0.06, 0.06);
  if (out) return;
  if (c.detail > 1) put(0.44, 0.05, 0.08, c.trim, 0, ly + 0.4, 0.03);
  // Postigos abiertos: una tabla detrás del vidrio que asoma a los dos lados.
  if (c.shutters) put(0.6, 0.42, 0.03, c.shutters, 0, ly - 0.01, 0.015);
}

/** Posiciones repartidas a lo ancho, dejando libre `skip` (la puerta). */
function spots(w: number, gap: number, skip: number | null): number[] {
  const n = Math.max(1, Math.floor((w - 0.3) / gap));
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const lx = -((n - 1) * gap) / 2 + i * gap;
    if (skip === null || Math.abs(lx - skip) > 0.48) out.push(lx);
  }
  return out;
}

function facade(F: Frame, c: Casa) {
  const front = c.dep / 2;
  if (c.portales) {
    // Portales: arcos de piedra delante de una galería en sombra.
    const n = Math.max(3, Math.round(c.w / 0.7));
    F.fine(c.w - 0.16, 0.8, 0.04, '#4C3D33', 0, 0.02, front + 0.02);
    for (let i = 0; i < n; i++) F.box(0.15, 0.84, 0.15, c.trim, -c.w / 2 + 0.1 + (i * (c.w - 0.2)) / (n - 1), 0, front + 0.38);
    F.box(c.w + 0.08, 0.16, 0.56, c.trim, 0, 0.84, front + 0.22);
  } else {
    const dx = c.w > 1.7 ? F.f.pick([-0.32, 0.32, 0]) * c.w : 0;
    door(F, c, dx);
    for (const lx of spots(c.w, 0.8, dx)) window(F, c, lx, 0.42, front);
  }
  for (let fl = 1; fl < c.floors; fl++) {
    const ly = fl * FLOOR + 0.48;
    if (fl === 1 && c.balcon !== 'no') {
      balcony(F, c);
      for (const lx of spots(c.w, 0.8, 0)) if (Math.abs(lx) > 0.75) window(F, c, lx, ly, front);
    } else for (const lx of spots(c.w, 0.8, null)) window(F, c, lx, ly, front);
  }
}

/** Ventanas del costado que se ve desde la cámara. */
function side(F: Frame, c: Casa) {
  const sx = (F.seesRight ? 1 : -1) * (c.w / 2);
  for (let fl = c.detail < 2 ? c.floors - 1 : 0; fl < c.floors; fl++) window(F, c, sx, fl * FLOOR + 0.45, 0, Math.sign(sx));
}

function balcony(F: Frame, c: Casa) {
  const front = c.dep / 2;
  const bw = Math.min(c.w - 0.3, 1.35);
  const y = FLOOR + 0.12;
  if (c.balcon === 'cajon') {
    // Balcón de cajón: una caja de madera volada con su ventanal corrido y techito.
    F.box(bw, 0.78, 0.42, WOOD, 0, y, front + 0.21);
    F.fine(bw - 0.16, 0.3, 0.04, '#3B2A1E', 0, y + 0.36, front + 0.43).fine(bw + 0.1, 0.07, 0.5, WOOD_DARK, 0, y + 0.78, front + 0.22);
    return;
  }
  F.fine(0.34, 0.66, 0.04, GLASS, 0, y + 0.02, front + 0.02);
  F.fine(bw, 0.07, 0.44, WOOD, 0, y, front + 0.22).fine(bw, 0.3, 0.05, WOOD_DARK, 0, y + 0.07, front + 0.42);
  // Buganvilla que cae de la baranda.
  F.fine(bw * 0.45, 0.16, 0.12, F.f.pick(FLOWERS), -bw * 0.22, y + 0.37, front + 0.42).fine(0.22, 0.5, 0.06, F.f.pick(FLOWERS), bw / 2 - 0.12, y - 0.3, front + 0.45);
}

function roof(F: Frame, c: Casa, H: number) {
  const { w, dep } = c;
  const front = dep / 2;
  const cap = '#8E3517';
  let top = H;
  switch (c.roof) {
    case 'dos-aguas': {
      const half = dep / 2 + 0.22;
      F.ridge(w + 0.28, half, c.teja, 0, H - 0.1, 0, true).fine(w + 0.3, 0.07, 0.1, cap, 0, H - 0.14 + half, 0);
      top = H - 0.1 + half;
      break;
    }
    case 'hastial': {
      // Hastial al frente: el triángulo del muro con su ventanita de altillo.
      const half = w / 2 + 0.2;
      F.ridge(dep + 0.26, half, c.teja, 0, H - 0.1, 0, false).fine(0.1, 0.07, dep + 0.28, cap, 0, H - 0.14 + half, 0);
      const s = half * 0.3;
      F.box(2 * (half - 0.22 - s), s, 0.05, c.wall, 0, H, front + 0.15).box(2 * (half - 0.22 - 2 * s), s, 0.05, c.wall, 0, H + s, front + 0.15);
      F.fine(0.2, 0.2, 0.04, GLASS, 0, H + s * 0.35, front + 0.18);
      top = H - 0.1 + half;
      break;
    }
    case 'teja-baja': {
      // Dos planchas de teja de poca pendiente, con alero.
      const p = 0.45;
      const span = dep / 2 + 0.28;
      const rise = (dep / 2) * Math.tan(p);
      const cy = H + rise - (span / 2) * Math.tan(p) + 0.04;
      F.plank(span / Math.cos(p), 0.1, w + 0.4, c.teja, 0, cy, span / 2, true, p).plank(span / Math.cos(p), 0.1, w + 0.4, c.teja, 0, cy, -span / 2, true, -p);
      F.fine(w + 0.42, 0.08, 0.14, cap, 0, H + rise + 0.02, 0);
      F.box(w, rise * 0.5, dep * 0.5 - 0.05, c.wall, 0, H, 0).box(w, rise * 0.3, dep * 0.2, c.wall, 0, H + rise * 0.5, 0);
      top = H + rise;
      break;
    }
    case 'una-agua': {
      const p = 0.3;
      const rise = dep * Math.tan(p);
      F.plank((dep + 0.5) / Math.cos(p), 0.1, w + 0.3, c.teja, 0, H + rise / 2 + 0.02, 0, true, p);
      F.box(w, rise * 0.5, dep * 0.5, c.wall, 0, H, -dep / 4);
      top = H + rise;
      break;
    }
    case 'azotea': {
      // Azotea con parapeto, cuartito de atrás con su techito y tanque de agua.
      F.box(w + 0.12, 0.12, dep + 0.12, c.trim, 0, H, 0).box(w + 0.12, 0.24, 0.08, c.wall, 0, H + 0.12, front + 0.02);
      F.box(w * 0.42, 0.62, dep * 0.45, c.wall, -w * 0.22, H + 0.12, -dep * 0.2).fine(w * 0.42 + 0.14, 0.08, dep * 0.45 + 0.14, c.teja, -w * 0.22, H + 0.74, -dep * 0.2);
      F.fine(0.06, 0.62, 0.3, GLASS, -w * 0.01, H + 0.14, -dep * 0.2);
      F.fine(0.34, 0.32, 0.34, '#D8DEE6', w * 0.26, H + 0.12, -dep * 0.22).fine(0.4, 0.06, 0.4, '#9FB0C2', w * 0.26, H + 0.44, -dep * 0.22);
      return;
    }
  }
  if (c.chimney) {
    const lx = w * (F.f.chance(0.5) ? 0.28 : -0.3);
    F.box(0.26, top - H + 0.45, 0.26, F.f.pick(CHIMNEYS), lx, H, -dep * 0.18).fine(0.36, 0.08, 0.36, '#6E5A4E', lx, top + 0.45, -dep * 0.18);
  }
}
