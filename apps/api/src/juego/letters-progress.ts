import { BadRequestException } from '@nestjs/common';
import {
  addDays, LETTER_ACTIVITY_IDS, LETTER_LESSON_IDS, LETTER_READING_ROUNDS,
  type ActivityId, type CompleteActivityInput, type LetterLessonId,
} from '@mundoazul/shared';
import { and, eq, gte, inArray, lt, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Tx } from '../db/as-user.js';
import { activityLog } from '../db/schema.js';

const lessonData = z.strictObject({ leccion: z.enum(LETTER_LESSON_IDS) });
// Una práctica traza a lo sumo el apodo, cuyo máximo admitido es de 40 caracteres.
const MAX_TRACED_LETTERS = 40;
const tracingData = z.strictObject({ letras: z.number().int().nonnegative().max(MAX_TRACED_LETTERS) });
const readingData = z.strictObject({
  aciertos: z.number().int().min(0).max(LETTER_READING_ROUNDS),
  rondas: z.literal(LETTER_READING_ROUNDS),
});

export function validateLettersCompletion(id: ActivityId, data: CompleteActivityInput['data']): void {
  if (id === 'letras' && !lessonData.safeParse(data).success) {
    throw new BadRequestException({ code: 'invalid_lesson', message: 'Elige una lección del Reino de las Letras y vuelve a enviarla en data.leccion.' });
  }
  if ((id === 'escribir' || id === 'mi-nombre') && !tracingData.safeParse(data).success) {
    throw new BadRequestException({ code: 'invalid_letter_count', message: `Envía solo la cantidad de letras trazadas en data.letras, como entero entre 0 y ${MAX_TRACED_LETTERS}.` });
  }
  if ((id === 'lee-y-elige' || id === 'completa-palabra') && !readingData.safeParse(data).success) {
    throw new BadRequestException({
      code: 'invalid_reading_counts',
      message: `Envía solo data.aciertos como entero entre 0 y ${LETTER_READING_ROUNDS} y data.rondas igual a ${LETTER_READING_ROUNDS}.`,
    });
  }
}

export async function completedLessons(tx: Tx, userId: string, before?: string): Promise<LetterLessonId[]> {
  const rows = await tx.selectDistinct({ lesson: sql<string | null>`${activityLog.data}->>'leccion'` })
    .from(activityLog)
    .where(and(eq(activityLog.userId, userId), eq(activityLog.activityId, 'letras'),
      before ? lt(activityLog.day, before) : undefined));
  const done = new Set(rows.map((row) => row.lesson));
  return LETTER_LESSON_IDS.filter((id) => done.has(id));
}

export async function practicedLettersRecently(tx: Tx, userId: string, date: string): Promise<boolean> {
  const rows = await tx.select({ day: activityLog.day })
    .from(activityLog)
    .where(and(
      eq(activityLog.userId, userId),
      inArray(activityLog.activityId, LETTER_ACTIVITY_IDS),
      gte(activityLog.day, addDays(date, -14)),
      lt(activityLog.day, date),
    )).limit(1);
  return rows.length > 0;
}
