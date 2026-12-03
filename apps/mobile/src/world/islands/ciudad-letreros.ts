import { type Kit, place } from '../kit';

/*
 * Letreros de Mi ciudad ("Mi casa", "La plaza", "Viajar"): un tablero crema
 * con su icono y el texto en píxeles grandes, de frente a la cámara. El
 * tablero va en la malla de luces (se enciende de noche) y las letras oscuras
 * encima, así se leen igual de día y de noche. Cada fila de píxeles seguidos
 * es una sola caja.
 */

/** Letras de 7 de alto (2 más abajo para la p y la j); de arriba abajo, '#' es tinta. */
const GLYPHS: Record<string, readonly string[]> = {
  M: ['#...#', '##.##', '#.#.#', '#...#', '#...#', '#...#', '#...#'],
  L: ['#...', '#...', '#...', '#...', '#...', '#...', '####'],
  V: ['#...#', '#...#', '#...#', '#...#', '.#.#.', '.#.#.', '..#..'],
  a: ['....', '....', '.##.', '...#', '.###', '#..#', '.###'],
  c: ['...', '...', '.##', '#..', '#..', '#..', '.##'],
  i: ['#', '.', '#', '#', '#', '#', '#'],
  j: ['.#', '..', '.#', '.#', '.#', '.#', '.#', '.#', '#.'],
  l: ['#', '#', '#', '#', '#', '#', '#'],
  p: ['....', '....', '###.', '#..#', '#..#', '#..#', '###.', '#...', '#...'],
  r: ['....', '....', '#.##', '##..', '#...', '#...', '#...'],
  s: ['....', '....', '.###', '#...', '.##.', '...#', '###.'],
  z: ['....', '....', '####', '...#', '.##.', '#...', '####'],
  ' ': ['..'],
};

/** Iconos de 9×8 en el color de cada letrero. */
const SIGN_ICONS = {
  casa: ['....#....', '...###...', '..#####..', '.#######.', '#########', '.###.###.', '.###.###.', '.###.###.'],
  pileta: ['....#....', '....#....', '..#####..', '....#....', '.#######.', '....#....', '#########', '#########'],
  velero: ['....#....', '....##...', '....###..', '....####.', '....#....', '#########', '.#######.', '..#####..'],
} as const;

const ROWS = 9;
const INK = '#4A2C17';
const BOARD = '#FFF3DC';
const FRAME = '#7A4E2D';

export interface SignSpec {
  text: string;
  icon: keyof typeof SIGN_ICONS;
  /** Color del icono y del borde. */
  accent: string;
  /** Altura del borde de abajo del tablero. */
  y: number;
  /** Giro: el tablero mira hacia +z local. */
  r: number;
  /** Tamaño de cada píxel. */
  px?: number;
  /** Poste desde el suelo (los colgados de una pared no lo llevan). */
  post?: boolean;
}

/** Ancho en píxeles de un texto (con un píxel entre letras). */
function textWidth(text: string): number {
  return [...text].reduce((w, ch, i) => w + GLYPHS[ch]![0]!.length + (i ? 1 : 0), 0);
}

/** Tablero con icono y texto centrado en (x, z). */
export function sign(k: Kit, x: number, z: number, s: SignSpec) {
  const px = s.px ?? 0.07;
  const at = place(x, z, s.r);
  const iconW = 9;
  const inner = iconW + 3 + textWidth(s.text);
  const w = (inner + 6) * px;
  const h = (ROWS + 4) * px;
  const box = (bw: number, bh: number, bd: number, c: string, lx: number, y: number, lz: number, glow = false) => {
    const [qx, qz] = at(lx, lz);
    (glow ? k.glow(0) : k.b).box(bw, bh, bd, c, qx, y, qz, s.r);
  };
  if (s.post) {
    box(0.14, s.y + 0.1, 0.14, FRAME, 0, 0, -0.08);
    box(0.3, 0.12, 0.3, '#5B3A22', 0, 0, -0.08);
  }
  // Marco, tablero que se enciende y una franja del color del lugar.
  box(w + 0.12, h + 0.12, 0.08, FRAME, 0, s.y - 0.06, -0.02);
  box(w, h, 0.04, BOARD, 0, s.y, 0.04, true);
  box(w, 0.06, 0.05, s.accent, 0, s.y, 0.07);
  // Píxeles: el icono a la izquierda y el texto a su derecha, sobre la línea de base del tablero.
  const left = -w / 2 + 3 * px;
  const base = s.y + 3 * px;
  runs(SIGN_ICONS[s.icon], left, base - px / 2, px, (bx, by, len) => box(len * px, px, 0.03, s.accent, bx, by, 0.08));
  let cursor = left + (iconW + 3) * px;
  for (const ch of s.text) {
    const glyph = GLYPHS[ch]!;
    // Las letras con rabito (p, j) bajan dos filas bajo la línea de base.
    runs(glyph, cursor, base - Math.max(0, glyph.length - 7) * px, px, (bx, by, len) => box(len * px, px, 0.03, INK, bx, by, 0.08));
    cursor += (glyph[0]!.length + 1) * px;
  }
}

/** Recorre cada tramo de '#' seguidos: centro x, altura de abajo y largo en píxeles. */
function runs(rows: readonly string[], left: number, bottom: number, px: number, draw: (cx: number, y: number, len: number) => void) {
  rows.forEach((row, j) => {
    const y = bottom + (rows.length - 1 - j) * px;
    let start = -1;
    for (let i = 0; i <= row.length; i++) {
      const ink = row[i] === '#';
      if (ink && start < 0) start = i;
      if (!ink && start >= 0) {
        draw(left + ((start + i) / 2) * px, y, i - start);
        start = -1;
      }
    }
  });
}
