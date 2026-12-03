import { passportLabel } from './passport-model';
import { passportFor, POSES } from './sppb';
import { type Flow, timesOf } from './therapy-flow';

/*
 * Lo que dice tu personaje en Mi prueba física. Son frases fijas (grabadas en el
 * celular con las dos voces), con indicaciones que se añaden según el paso.
 * Las cuentas usan los números de la Rutina («Uno»…«Diez»).
 */

export const SAY = {
  aguanto: 'Van diez. Muy bien.',
  sillaLista: 'Cinco. Muy bien. Descansa un momento.',
  pausa: 'Pausa. Descansa y seguimos cuando quieras.',
  sinCamara: 'No pude usar la cámara. Estamos en pausa; puedes seguir sin ella.',
  juntos: 'Párate con los pies juntos, uno al lado del otro. Aguanta diez segundos.',
  semi: 'Ahora adelanta un pie hasta que el talón quede al lado del dedo gordo.',
  tandem: 'Ahora pon un pie delante del otro, el talón tocando la punta.',
  marcha: 'Ahora camina hasta la marca de cuatro metros, a tu paso de siempre.',
  otra: 'Bien. Si quieres, camina otra vez: vale el mejor tiempo.',
  sillaUna: 'Siéntate con los brazos cruzados. ¿Puedes pararte una vez sin usar las manos?',
  silla: 'Ahora párate y siéntate cinco veces, lo más rápido que puedas, sin usar las manos.',
  riesgo: 'Unas preguntas rápidas, sobre caídas y memoria.',
  ejemplo: 'Este es un ejemplo. Con estos tiempos, la letra sería la C más.',
  manual: 'Toca la letra que te dieron en tu consulta.',
} as const;

export const THERAPY_SAFETY =
  'Vamos a buscar tu letra con tres pruebas cortas. Hazlas con alguien a tu lado. Prepara una silla firme sin ruedas y cuatro metros libres. Si sientes dolor, mareo o falta de aire, detente. ¿Todo listo? Di sí o no.';

export const REVEAL: Record<string, string> = {
  A: 'Tu letra sería la A. Confírmala en tu próxima consulta.',
  B: 'Tu letra sería la B. Confírmala en tu próxima consulta.',
  'B+': 'Tu letra sería la B más. Confírmala en tu próxima consulta.',
  C: 'Tu letra sería la C. Confírmala en tu próxima consulta.',
  'C+': 'Tu letra sería la C más. Confírmala en tu próxima consulta.',
  D: 'Tu letra sería la D. Confírmala en tu próxima consulta.',
};

/**
 * Dónde poner el celular: la misma frase de la Rutina. Todavía no está grabada
 * (tampoco en la Rutina): se dice con la voz remota, como allá. Por eso no va
 * en THERAPY_SPEECH.
 */
export const PLACE_PHONE =
  'Primero ponemos el celular. Ponlo vertical, apoyado en una silla, en una mesa o en el piso contra algo firme. Aléjate unos tres pasos, hasta que te veas entero, con la luz de frente. Cuando te vea, seguimos.';

/** Todas las frases, para comprobar que están grabadas. */
export const THERAPY_SPEECH: readonly string[] = [...Object.values(SAY), ...Object.values(REVEAL)];

/** La frase de cada paso de la prueba. */
export function lineFor(f: Flow, camera: boolean): string | null {
  const s = f.step;
  if (s.kind === 'equilibrio') {
    const start = camera ? 'di listo o deja que quien te acompaña marque el inicio' : 'quien te acompaña marca el inicio';
    return `${SAY[POSES[s.pose]!]} Cuando tengas los pies en esa posición, ${start}.`;
  }
  if (s.kind === 'marcha') return f.tries.length === 0 ? `${SAY.marcha} Quien te acompaña marca el inicio y la llegada.` : SAY.otra;
  if (s.kind === 'silla-una') return SAY.sillaUna;
  if (s.kind === 'silla') return `Vuelve a sentarte. ${SAY.silla} Cuando termine de decir uno, empieza. Si cuentas con alguien, también puede darte la señal.`;
  if (s.kind === 'riesgo') return SAY.riesgo;
  if (s.kind === 'letra') return f.demo ? SAY.ejemplo : (REVEAL[passportLabel(passportFor(timesOf(f), f.risk))] ?? null);
  return null;
}
