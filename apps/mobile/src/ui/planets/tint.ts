function mix(hex: string, to: number, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = (s: number) => {
    const a = (n >> s) & 255;
    return Math.round(a + (((to >> s) & 255) - a) * k) << s;
  };
  return `#${(ch(16) | ch(8) | ch(0)).toString(16).padStart(6, '0')}`;
}

/** Mezcla un color con blanco (0 = igual, 1 = blanco). */
export function lighten(hex: string, k: number): string {
  return mix(hex, 0xffffff, k);
}

/** Mezcla un color con el azul de noche de MundoAzul (0 = igual, 1 = noche). */
export function deepen(hex: string, k: number): string {
  return mix(hex, 0x0e2a5c, k);
}
