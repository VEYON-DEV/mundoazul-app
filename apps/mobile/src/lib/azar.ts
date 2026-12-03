/** Mezcla una lista al azar (Fisher-Yates) sin cambiar la original. */
export function barajar<T>(lista: readonly T[]): T[] {
  const out = [...lista];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** n elementos distintos al azar. */
export const elegir = <T,>(lista: readonly T[], n: number): T[] => barajar(lista).slice(0, n);
