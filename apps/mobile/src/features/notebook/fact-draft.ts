import { personalFactValueSchema, type PersonalFactKind, type PersonalFactValue, type PracticeActivityId } from '@mundoazul/shared';
import { ACTIVITY_OPTIONS, isReported, type Channel, type Mobility, type ReportedKind } from './fact-catalog';

/*
 * El borrador de un dato mientras se escribe o se elige. Vive solo en memoria
 * del diálogo: no se guarda en el celular y sobrevive a un conflicto, un error
 * o una respuesta dudosa del servidor hasta que la persona lo cierra.
 */

export type Draft =
  | { kind: ReportedKind; name: string; note: string }
  | { kind: 'mobility'; value: Mobility | null }
  | { kind: 'available_minutes'; value: number }
  | { kind: 'preferred_activities'; value: PracticeActivityId[] }
  | { kind: 'communication_preference'; value: Channel | null };

export const MIN_MINUTES = 5;
export const MAX_MINUTES = 60;
const STEP = 5;
const MAX_TEXT = 200;

/** Borrador para anotar algo nuevo de ese tipo, o para cambiar un dato que ya está. */
export function draftFor(kind: PersonalFactKind, fact?: PersonalFactValue): Draft {
  const same = fact?.kind === kind ? fact : undefined;
  if (isReported(kind)) {
    const value = (same as Extract<PersonalFactValue, { kind: ReportedKind }> | undefined)?.value;
    return { kind, name: value?.name ?? '', note: value?.note ?? '' };
  }
  switch (kind) {
    case 'mobility':
      return { kind, value: same?.kind === 'mobility' ? same.value : null };
    case 'available_minutes':
      return { kind, value: same?.kind === 'available_minutes' ? same.value : 15 };
    case 'preferred_activities':
      return { kind, value: same?.kind === 'preferred_activities' ? [...same.value] : [] };
    default:
      return { kind: 'communication_preference', value: same?.kind === 'communication_preference' ? same.value : null };
  }
}

/** Sube o baja de a 5 minutos, siempre en múltiplos de 5 y dentro de 5–60. */
export function stepMinutes(value: number, direction: 1 | -1): number {
  const next = direction > 0 ? Math.floor(value / STEP) * STEP + STEP : Math.ceil(value / STEP) * STEP - STEP;
  return Math.min(MAX_MINUTES, Math.max(MIN_MINUTES, next));
}

/** Marca o desmarca una actividad, conservando el orden del catálogo. */
export function toggleActivity(selected: readonly PracticeActivityId[], id: PracticeActivityId): PracticeActivityId[] {
  const next = selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id];
  return ACTIVITY_OPTIONS.map((o) => o.value).filter((v) => next.includes(v));
}

// Caracteres de control o de formato invisibles: el contrato los rechaza.
const INVISIBLE = /[\p{Cc}\p{Cf}]/u;

function textProblem(text: string, required: boolean): string | null {
  const t = text.trim();
  if (!t) return required ? 'Escribe qué es, con tus palabras.' : null;
  if (t.length > MAX_TEXT) return `Es muy largo: usa hasta ${MAX_TEXT} letras.`;
  if (INVISIBLE.test(t)) return 'Hay un signo que no puedo guardar. Bórralo y vuelve a escribir.';
  return null;
}

/** El dato listo para anotar, o lo que falta corregir dicho con palabras simples. */
export function readDraft(draft: Draft): { fact: PersonalFactValue } | { problem: string } {
  let candidate: unknown;
  if (isReported(draft.kind)) {
    const d = draft as Extract<Draft, { kind: ReportedKind }>;
    const problem = textProblem(d.name, true) ?? textProblem(d.note, false);
    if (problem) return { problem };
    const note = d.note.trim();
    candidate = { kind: d.kind, value: note ? { name: d.name.trim(), note } : { name: d.name.trim() } };
  } else if ((draft.kind === 'mobility' || draft.kind === 'communication_preference') && draft.value === null) {
    return { problem: 'Elige una de las opciones.' };
  } else {
    candidate = draft;
  }
  const parsed = personalFactValueSchema.safeParse(candidate);
  return parsed.success ? { fact: parsed.data } : { problem: 'Revisa lo que elegiste: algo no se puede anotar así.' };
}
