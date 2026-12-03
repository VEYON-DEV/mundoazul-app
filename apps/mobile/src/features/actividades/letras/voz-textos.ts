import { LETTER_LESSONS, activityById } from '@mundoazul/shared';
import { GLIFOS } from './glifos';
import { palabrasIlustradas } from './lectura-modelo';
import { palabrasDe } from './leccion-modelo';

export const LETRAS_DICE = {
  escucha: 'Escucha.',
  lee: 'Lee conmigo.',
  leela: 'Ahora léela tú, en voz alta.',
  traza: 'Sigue la letra con tu dedo. Empieza en el punto.',
  bien: 'Eso es.',
  lejos: 'Prueba otra vez. Empieza en el punto.',
  demuestra: 'Casi. Mira cómo se hace y prueba otra vez.',
  pideNombre: 'Para escribir tu nombre, pídele a quien te acompaña que lo escriba aquí.',
  firma: 'Ahora firma con tu dedo, a tu manera.',
  eligeDibujo: 'Lee la palabra y toca el dibujo que le corresponde.',
  letraQueFalta: 'Mira el dibujo. ¿Qué letra falta en la palabra?',
  lecturaNoGuardada: 'No pude guardar tu avance. Toca Guardar otra vez.',
} as const;
/** Solo para leer en el globo (no se dicen): el globo no escribe lo que se busca, que es justo lo que se practica. */
export const GLOBO_LETRAS = {
  encuentra: '¿Dónde dice lo que oíste?',
  arma: 'Arma la palabra del dibujo, sílaba por sílaba.',
  armaOida: 'Arma la palabra que oíste, sílaba por sílaba.',
} as const;
export const encuentra = (objetivo: string) => `¿Dónde dice «${objetivo}»?`;
export const arma = (palabra: string) => `Arma «${palabra}». Toca las sílabas en orden.`;
export const faltaTrazo = (numero: number) => `Te falta el trazo ${numero}.`;
// En dos clips para reutilizar las respuestas sin grabar cada combinación.
export const tocaste = (ficha: string) => `Esa dice «${ficha}».`;
export const esEsta = (correcta: string) => `«${correcta}» es esta.`;
export const dibujoTocado = (palabra: string) => `Ese dibujo representa «${palabra}».`;

export function textosFijosLetras(): string[] {
  const textos: string[] = Object.values(LETRAS_DICE);
  const maxTrazos = Math.max(...Object.values(GLIFOS).map(({ trazos }) => trazos.length));
  for (let numero = 1; numero <= maxTrazos; numero += 1) textos.push(faltaTrazo(numero));
  for (const lesson of LETTER_LESSONS) {
    const { keys, syllables, words, build, sentences } = lesson;
    const partes = [...new Set([...syllables, ...build.flatMap(({ parts }) => parts)])];
    const lectura: readonly string[] = sentences.length ? sentences : words.slice(0, 3);
    textos.push(
      lesson.intro,
      ...keys.map(({ word }) => word),
      ...partes,
      ...syllables.map(encuentra),
      ...partes.flatMap((parte) => [tocaste(parte), esEsta(parte)]),
      ...build.map(({ word }) => arma(word)),
      ...lectura.flatMap(palabrasDe),
    );
  }
  textos.push(activityById('lee-y-elige')!.intro, activityById('completa-palabra')!.intro);
  for (const { texto } of palabrasIlustradas(LETTER_LESSONS.map(({ id }) => id))) textos.push(texto, dibujoTocado(texto));
  for (const letra of new Set(LETTER_LESSONS.flatMap(({ keys }) => keys.map(({ letter }) => letter)))) textos.push(tocaste(letra));
  return textos;
}
