import { PROGRAM_WEEKS, type Wheel, WHEELS } from './wheel-routines';

/*
 * La rueda que te dio tu doctora: la letra, si lleva «+» (riesgo de caídas,
 * solo en B y C) y desde cuándo la sigues, para saber en qué semana del
 * programa vas. Lógica pura; se guarda solo en el celular (passport.ts).
 */

export interface Passport {
  wheel: Wheel;
  plus: boolean;
  /** Día en que empezaste esta rueda, AAAA-MM-DD. */
  since: string;
}

/** Las letras que puede dar la doctora, como se leen en el pasaporte. */
export const PASSPORTS: readonly { wheel: Wheel; plus: boolean }[] = [
  { wheel: 'A', plus: false },
  { wheel: 'B', plus: false },
  { wheel: 'B', plus: true },
  { wheel: 'C', plus: false },
  { wheel: 'C', plus: true },
  { wheel: 'D', plus: false },
];

export const passportLabel = (p: { wheel: Wheel; plus: boolean }) => `${p.wheel}${p.plus ? '+' : ''}`;

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** El día local, AAAA-MM-DD. */
export function dayOf(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Lo guardado, o nada si no se entiende: nunca se inventa una letra. */
export function readPassport(raw: string | null): Passport | null {
  if (!raw) return null;
  try {
    const saved = JSON.parse(raw) as Partial<Passport>;
    if (!saved || !WHEELS.includes(saved.wheel as Wheel) || typeof saved.since !== 'string' || !DAY.test(saved.since)) return null;
    const wheel = saved.wheel as Wheel;
    return { wheel, plus: saved.plus === true && (wheel === 'B' || wheel === 'C'), since: saved.since };
  } catch {
    return null;
  }
}

/** Semana del programa desde que empezaste la rueda: la primera es la 1. */
export function weekOf(p: Passport, today: Date): number {
  const [y, m, d] = p.since.split('-').map(Number) as [number, number, number];
  const start = Date.UTC(y, m - 1, d);
  const now = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.max(1, Math.floor((now - start) / (7 * 86_400_000)) + 1);
}

/**
 * Elegir otra letra empieza de nuevo la cuenta de semanas; la misma la conserva.
 * Volver a elegirla en la lista pasadas las semanas del programa (`again`: te
 * volvieron a evaluar y te dieron la misma) empieza otro programa.
 */
export function choosePassport(current: Passport | null, pick: { wheel: Wheel; plus: boolean }, today: Date, again = false): Passport {
  const plus = pick.plus && (pick.wheel === 'B' || pick.wheel === 'C');
  const same = current && current.wheel === pick.wheel && current.plus === plus;
  if (same && !(again && weekOf(current, today) > PROGRAM_WEEKS)) return current;
  return { wheel: pick.wheel, plus, since: dayOf(today) };
}

/**
 * La rueda de hoy. Sin letra guardada, la que eliges queda como tuya. Con una
 * guardada, tocarla sigue tu programa y otra letra se hace solo hoy, desde la
 * semana 1, sin cambiar la tuya (`saved` es la misma de antes).
 */
export function wheelToday(current: Passport | null, pick: { wheel: Wheel; plus: boolean }, today: Date, again = false): { saved: Passport; wheel: Wheel; plus: boolean; week: number } {
  const plus = pick.plus && (pick.wheel === 'B' || pick.wheel === 'C');
  if (current && (current.wheel !== pick.wheel || current.plus !== plus)) return { saved: current, wheel: pick.wheel, plus, week: 1 };
  const saved = choosePassport(current, pick, today, again);
  return { saved, wheel: saved.wheel, plus: saved.plus, week: weekOf(saved, today) };
}
