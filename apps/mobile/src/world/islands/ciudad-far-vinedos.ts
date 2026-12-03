import { ARC, band, type Far, facing, onShore } from './ciudad-far-base';

/** Álamos en huso. Las ramas laterales y las caras doradas se leen desde la otra orilla. */
export function alamo(f: Far, d: number, u: number, y: number, h: number) {
  const [x, z] = onShore(d, u);
  const w = h * 0.23;
  f.box(w * 0.23, h * 0.54, w * 0.25, '#9C7852', x, y, z);
  f.box(w, h * 0.46, w * 0.86, '#638336', x, y + h * 0.21, z);
  f.box(w * 0.72, h * 0.34, w * 0.72, '#99AC42', x + w * 0.07, y + h * 0.56, z);
  f.box(w * 0.36, h * 0.18, w * 0.42, '#C7C653', x + w * 0.13, y + h * 0.85, z);
  f.box(w * 0.43, h * 0.29, w * 0.5, '#C2B943', x + w * 0.35, y + h * 0.40, z + w * 0.18);
}

const CULTIVOS = ['#E8B94F', '#9BBC47', '#AE77AC', '#D48F47', '#799D57'] as const;

/** Las parcelas ocupan los claros detrás de la caleta y del risco, en ambos costados del pueblo. */
export function vinedos(f: Far) {
  ladera(f, ARC + 22, ARC + 50, 1.55);
  ladera(f, -36, -19, 1.25);
}

function ladera(f: Far, inicio: number, fin: number, base: number) {
  const rows = 6;
  for (let k = 0; k < rows; k++) {
    const y = base + 0.75 + k * 0.9;
    const d = 7.4 + k * 2.75;
    const a = inicio + k * 0.55;
    const b = fin - k * 0.8;
    // Un camino claro enlaza los descansos alternando el lugar donde sube cada escalinata.
    const subida = a + (b - a) * (k % 2 ? 0.35 : 0.65);
    let plot = 0;
    for (let u = a; u < b; u += 4.6, plot++) {
      const end = Math.min(u + 4.6, b);
      const front = d + 0.45 * Math.sin(plot + k * 0.7);
      band(f, u, end, front, d + 3.3, -0.6, y + 0.6, '#BA9568');
      band(f, u, end, front - 0.05, d + 3.32, y, 0.14, '#E4C38D');
      const tint = CULTIVOS[(plot + k * 3) % CULTIVOS.length]!;
      for (let row = 0; row < 3; row++) {
        const bed = d + 0.83 + row * 0.72;
        for (const [left, right] of [[u + 0.12, Math.min(end - 0.12, subida - 0.55)], [Math.max(u + 0.12, subida + 0.55), end - 0.12]] as const) {
          if (right - left < 0.25) continue;
          band(f, left, right, bed, bed + 0.49, y + 0.14, 0.26, row === 1 ? '#849E4C' : tint, true);
        }
      }
      if ((plot + k) % 4 === 0 && Math.abs(u + 0.7 - subida) > 1.4) {
        alamo(f, d + 1.9, u + 0.7, y + 0.14, 3.1 + 0.7 * Math.cos(k));
        alamo(f, d + 2.1, u + 1.85, y + 0.14, 2.3);
      }
    }
    for (let step = 0; step < 4; step++) {
      const [x, z] = onShore(d - 1.0 + step * 0.34, subida);
      f.fine(1.12, 0.24 * (step + 1), 0.4, '#F7D7A1', x, y - 0.8, z, facing(subida));
    }
  }
}
