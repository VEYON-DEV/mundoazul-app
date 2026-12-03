import { LETTER_LESSONS, LETTER_LESSON_IDS, type LetterLesson, type LetterLessonId } from '@mundoazul/shared';

export type Leccion = LetterLesson & { id: LetterLessonId };
export interface ProgresoLetras {
  hechas: readonly LetterLessonId[];
  proxima: LetterLessonId | null;
  elegibles: readonly Leccion[];
}

export function ordenarLecciones(ids: readonly unknown[]): LetterLessonId[] {
  const seen = new Set(ids);
  return LETTER_LESSON_IDS.filter((id) => seen.has(id));
}

export function progresoLetras(ids: readonly unknown[]): ProgresoLetras {
  const hechas = ordenarLecciones(ids);
  const proxima = LETTER_LESSON_IDS.find((id) => !hechas.includes(id)) ?? null;
  const elegibles = LETTER_LESSONS.filter(({ id }) => hechas.includes(id) || id === proxima);
  return { hechas, proxima, elegibles };
}
