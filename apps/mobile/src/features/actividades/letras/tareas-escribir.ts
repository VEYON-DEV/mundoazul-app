import { LETTER_LESSONS, type LetterLessonId } from '@mundoazul/shared';
import { glifoDe, type Glifo } from './glifos';
import type { Leccion } from './progreso';

export interface TareaEscribir {
  tipo: 'letra' | 'repaso' | 'palabra';
  texto: string;
  glifos: readonly Glifo[];
}

function tarea(tipo: TareaEscribir['tipo'], texto: string): TareaEscribir | null {
  const glifos: Glifo[] = [];
  for (const char of texto) {
    const glifo = glifoDe(char);
    if (!glifo) return null;
    glifos.push(glifo);
  }
  return { tipo, texto, glifos };
}

function letraDe(leccion: Leccion): string | undefined {
  return leccion.graphemes.findLast((grafema) => grafema.length === 1) ?? leccion.keys[0]?.letter[0];
}

export function tareasEscribir(hechas: readonly LetterLessonId[]): TareaEscribir[] {
  const aprendidas = LETTER_LESSONS.filter(({ id }) => hechas.includes(id));
  const ultima = aprendidas.at(-1);
  if (!ultima) return ['a', 'e', 'i'].map((texto) => tarea('letra', texto)!);

  const letra = letraDe(ultima)!;
  const repaso = aprendidas.slice(0, -1).map(letraDe).findLast((char) => char && char !== letra);
  const palabra = [...ultima.words, ...ultima.build.map(({ word }) => word)].find((word) => (
    [...word].length <= 5 && [...word].every((char) => glifoDe(char))
  ));
  return [
    tarea('letra', letra),
    tarea('letra', letra.toUpperCase()),
    repaso ? tarea('repaso', repaso) : null,
    palabra ? tarea('palabra', palabra) : null,
  ].filter((item): item is TareaEscribir => Boolean(item));
}
