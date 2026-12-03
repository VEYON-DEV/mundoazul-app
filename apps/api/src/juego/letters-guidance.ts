import { activityById, LETTER_ACTIVITY_IDS } from '@mundoazul/shared';

const letterActivityTitles = LETTER_ACTIVITY_IDS.map((id) => activityById(id)!.title).join(', ');

export const LETTERS_ACTIVITY_GUIDANCE =
  `Puedes proponer, abrir o incluir en una misión las actividades de Letras (${letterActivityTitles}) solo si la persona pide practicar leer, escribir o firmar su nombre, o si ya consta que practica alguna de ellas. Nunca supongas que la persona no sabe leer ni guardes ese dato como hecho personal.`;

export const LETTERS_ISLAND_GUIDANCE = 'Menciona o visita el Reino de las Letras si la persona pide ir al reino, practicar leer, escribir o firmar su nombre, o si ya practica en esa isla. Nunca supongas que la persona no sabe leer ni guardes ese dato como hecho personal.';
