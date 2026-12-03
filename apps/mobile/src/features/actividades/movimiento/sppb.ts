import type { Wheel } from './wheel-routines';

/*
 * Batería corta de desempeño físico (SPPB, Guralnik 1994): equilibrio, 4 metros
 * caminando y levantarse cinco veces de la silla, de 0 a 4 puntos cada una.
 * Vivifrail asigna la rueda por el total (0–3 A, 4–6 B, 7–9 C, 10–12 D) y
 * agrega «+» en B y C con riesgo de caídas. La app solo hace la cuenta: la
 * letra la confirma la profesional que te evalúa.
 */

/** Segundos que se sostiene cada postura de equilibrio. */
export const HOLD = 10;
/** Pasado este tiempo, levantarse cinco veces vale 0. */
export const CHAIR_LIMIT = 60;
/** 4 m en más de 5 s es caminar a menos de 0,8 m/s: riesgo de caídas. */
const SLOW_GAIT = 5;

export type Pose = 'juntos' | 'semi' | 'tandem';
export const POSES: readonly Pose[] = ['juntos', 'semi', 'tandem'];

export interface SppbTimes {
  /** Segundos sostenidos en cada postura, en orden; si una no llega a 10, las siguientes no se hacen. */
  balance: readonly number[];
  /** El mejor intento de 4 m, en segundos; null: no pudo. */
  gait: number | null;
  /** Segundos para levantarse cinco veces; null: no pudo. */
  chair: number | null;
}

export interface FallRisk {
  /** Caídas en el último año: 2 vale «dos o más». */
  falls: 0 | 1 | 2;
  /** La única caída necesitó atención médica. */
  doctor: boolean;
  /** Un médico le diagnosticó problemas de memoria. */
  memory: boolean;
}

export interface SppbPoints {
  balance: number;
  gait: number;
  chair: number;
  total: number;
}

/** Los cortes se leen con centésimas, cortadas como en un cronómetro (sin el error de coma flotante). */
const cents = (s: number) => Math.floor(Math.round(s * 1000) / 10) / 100;

export function balancePoints(held: readonly number[]): number {
  const [side = 0, semi = 0, tandem = 0] = held;
  if (side < HOLD) return 0;
  if (semi < HOLD) return 1;
  return 2 + (tandem >= HOLD ? 2 : tandem >= 3 ? 1 : 0);
}

export function gaitPoints(seconds: number | null): number {
  if (seconds === null) return 0;
  const t = cents(seconds);
  return t < 4.82 ? 4 : t <= 6.2 ? 3 : t <= 8.7 ? 2 : 1;
}

export function chairPoints(seconds: number | null): number {
  if (seconds === null) return 0;
  const t = cents(seconds);
  return t <= 11.19 ? 4 : t <= 13.69 ? 3 : t <= 16.69 ? 2 : t <= CHAIR_LIMIT ? 1 : 0;
}

export function pointsOf(times: SppbTimes): SppbPoints {
  const balance = balancePoints(times.balance), gait = gaitPoints(times.gait), chair = chairPoints(times.chair);
  return { balance, gait, chair, total: balance + gait + chair };
}

export const wheelFor = (total: number): Wheel => (total <= 3 ? 'A' : total <= 6 ? 'B' : total <= 9 ? 'C' : 'D');

/** No caminar los 4 m o hacerlo en más de 5 s ya marca el riesgo, sin preguntar. */
export const slowGait = (gait: number | null): boolean => gait === null || cents(gait) > SLOW_GAIT;

/** Solo B y C llevan «+»: ahí importan las caídas y la memoria, si la marcha no lo decidió. */
export const asksFallRisk = (times: SppbTimes): boolean => {
  const wheel = wheelFor(pointsOf(times).total);
  return (wheel === 'B' || wheel === 'C') && !slowGait(times.gait);
};

export function passportFor(times: SppbTimes, risk: FallRisk | null): { wheel: Wheel; plus: boolean } {
  const wheel = wheelFor(pointsOf(times).total);
  const falls = risk !== null && (risk.falls === 2 || (risk.falls === 1 && risk.doctor));
  const plus = (wheel === 'B' || wheel === 'C') && (slowGait(times.gait) || falls || risk?.memory === true);
  return { wheel, plus };
}
