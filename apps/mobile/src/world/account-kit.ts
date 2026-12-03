import type { BlockBatch } from './blocks';

/*
 * La paleta de Mi casa y las tres maneras de poner bloques que comparten sus
 * piezas: en el lugar, girados con su mueble, o como dibujo de píxeles en una pared.
 */

export const P = {
  floor: ['#C9774E', '#D4865A', '#BF6E47'],
  grout: '#E3C29A',
  wall: '#F5E4C8',
  wallShade: '#EAD3B0',
  stone: '#E9DCC4',
  stoneDark: '#CDBB9C',
  beam: '#8E5A34',
  plank: ['#C98B55', '#B97B48'],
  wood: '#B5784A',
  woodLight: '#D39A63',
  woodDark: '#7E4D2C',
  iron: '#2B2B33',
  brass: '#F2B233',
  brassDark: '#C98E1C',
  door: '#2F64D6',
  doorLight: '#4F82EA',
  doorDark: '#1F4BB0',
  azul: '#1D4ED8',
  rug: '#3B6FD8',
  cream: '#F3E7CF',
  linen: '#FFF8EC',
  pot: '#D8693F',
  potDark: '#B5532F',
  leaf: ['#4CBF6A', '#2E9E5B', '#3FAE5F', '#5FCB72'],
  bloom: ['#FFFFFF', '#F28AB0', '#E5484D', '#FCD34D'],
  radio: '#9A5B33',
  grille: '#4A2A18',
} as const;

/** Pone una caja de w×h×d; `y` es su base. */
export type Put = (w: number, h: number, d: number, color: string, x: number, y: number, z: number) => void;

/** Mueble armado en su propio marco (su frente mira a +z), puesto girado `yaw` en (ox, oz). */
export function turned(b: BlockBatch, ox: number, oz: number, yaw: number): Put {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return (w, h, d, color, x, y, z) => {
    b.box(w, h, d, color, ox + x * c + z * s, y, oz - x * s + z * c, yaw);
  };
}

export const onBatch = (b: BlockBatch): Put => (w, h, d, color, x, y, z) => {
  b.box(w, h, d, color, x, y, z);
};

/** Dibujo de píxeles pegado a una pared (centrado en x, y, z); `rows` de arriba abajo, mirando hacia `face`. */
export function pixels(put: Put, rows: readonly string[], pal: Record<string, string>, x: number, y: number, z: number, px: number, face: 'x+' | 'x-' | 'z+') {
  const cols = rows[0]!.length;
  rows.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      const color = pal[row[i]!];
      if (!color) continue;
      const u = (i - (cols - 1) / 2) * px;
      const v = y + ((rows.length - 1) / 2 - j) * px - px / 2;
      if (face === 'z+') put(px, px, 0.04, color, x + u, v, z);
      else put(0.04, px, px, color, x, v, face === 'x+' ? z - u : z + u);
    }
  });
}

/**
 * Mata de hojas en forma de cúpula (radio r, alto h, base en y), con flores
 * salpicadas si `bloom` trae colores. `rand` la hace igual en cada celular.
 */
export function foliage(put: Put, rand: () => number, x: number, y: number, z: number, r: number, h: number, bloom: readonly string[] = [], grain = 1) {
  // Hojas chicas y muchas, para que la mata se lea como mata y no como cubos; `grain` las agranda (y
  // las raléa) en lo que se ve lejos, donde una hoja chica no se distingue y solo gasta vértices.
  const leaf = (0.05 + r * 0.06) * grain;
  const n = Math.round(6 + 1.6 * (r / leaf) ** 2);
  for (let k = 0; k < n; k++) {
    const a = rand() * Math.PI * 2;
    const t = Math.sqrt(rand());
    const lx = Math.cos(a) * r * t;
    const lz = Math.sin(a) * r * t;
    const flower = bloom.length > 0 && rand() < 0.3;
    // Las hojas llenan la copa; las flores van en su superficie, donde se ven.
    const ly = y + h * (1 - t * t) * (flower ? 1 : 0.6 + rand() * 0.4);
    const color = flower ? bloom[Math.floor(rand() * bloom.length)]! : P.leaf[Math.floor(rand() * P.leaf.length)]!;
    const s = flower ? 0.9 : 0.75 + rand() * 0.5;
    put(leaf * s, leaf * 0.7 * s, leaf * s, color, x + lx, ly, z + lz);
  }
}
