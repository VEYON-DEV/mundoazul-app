/** De los tamaños «AnchoxAlto» del sensor, el más chico cuyo lado largo llegue a 1280 px. */
export function tamanoParaMirar(tamanos: string[]): string {
  const medidos = tamanos
    .map((t) => ({ t, lado: Math.max(...t.split('x').map(Number)) }))
    .filter((m) => Number.isFinite(m.lado) && m.lado > 0)
    .sort((a, b) => a.lado - b.lado);
  return (medidos.find((m) => m.lado >= 1280) ?? medidos[medidos.length - 1])?.t ?? '';
}
