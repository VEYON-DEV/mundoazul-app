import type { MilestoneEntry, MilestoneHistory } from '@mundoazul/shared';

/*
 * Cómo se recorren las páginas del historial de un paso. El servidor las da de
 * 50 en 50, de lo más nuevo a lo más viejo, y su cursor es opaco: solo se usa
 * el que él devuelve. Sus primeras páginas pueden repetir lo que la hoja ya
 * trae (la hoja tiene las 200 anotaciones más nuevas de toda la cuenta).
 */

/** Tope de páginas por lectura: el servidor guarda hasta 500 anotaciones por paso, de 50 en 50. */
export const MAX_PAGES = 10;

export type PageLoader = (before: string | undefined, signal: AbortSignal) => Promise<MilestoneHistory>;

export interface PagesRead {
  /** Lo leído, de lo más nuevo a lo más viejo, sin repetir. */
  entries: MilestoneEntry[];
  /** Cursor para seguir, tal como lo dio el servidor; `null` si no hay más. */
  next: string | null;
  read: number;
}

export const mergeEntries = (a: MilestoneEntry[], b: MilestoneEntry[]) => {
  const seen = new Set(a.map((e) => e.id));
  return [...a, ...b.filter((e) => !seen.has(e.id))];
};

/**
 * Lee al menos una página desde `from` y sigue mientras quede cursor, no se
 * llegue a `MAX_PAGES` y `enough` no diga basta. Devuelve `null` si se canceló.
 * Un cursor que ya se pidió es un error: nunca se pide dos veces la misma página.
 */
export async function readPages(load: PageLoader, from: string | null, signal: AbortSignal, enough: (read: PagesRead) => boolean): Promise<PagesRead | null> {
  const asked = new Set<string | null>();
  let read: PagesRead = { entries: [], next: from, read: 0 };
  do {
    if (asked.has(read.next)) throw new Error('El servidor repitió una página del historial.');
    asked.add(read.next);
    const page = await load(read.next ?? undefined, signal);
    if (signal.aborted) return null;
    read = { entries: mergeEntries(read.entries, page.entries), next: page.nextCursor, read: read.read + 1 };
  } while (read.next !== null && read.read < MAX_PAGES && !enough(read));
  return read;
}

/** Basta cuando lo leído trae al menos una anotación que todavía no se ve. */
export const bringsNew = (known: ReadonlySet<string>) => (read: PagesRead) => read.entries.some((e) => !known.has(e.id));
