import type {
  AgentOpsActivity, AgentOpsAttempt, AgentOpsCheckpoint, AgentOpsContactDetail, AgentOpsContextEvent, AgentOpsMessage, AgentOpsTurn,
} from '@mundoazul/shared';
import { sumDecimals } from '../../lib/format';
import type { Tone } from '../../lib/status';
import { audioOutput } from './audio-timing';
import { turnPlayback } from './playback';

export type ThreadItem =
  | { kind: 'turn'; turn: AgentOpsTurn; user: AgentOpsMessage[]; assistant: AgentOpsMessage[]; activities: AgentOpsActivity[] }
  | { kind: 'event'; event: AgentOpsContextEvent }
  | { kind: 'boundary'; revision: number };

const byId = <T extends { id: string }>(lists: T[][]): T[] => {
  const seen = new Map<string, T>();
  for (const list of lists) for (const item of list) seen.set(item.id, item);
  return [...seen.values()];
};

/** Une páginas del hilo (las anteriores primero) sin duplicar registros; la última página manda en el contacto. */
export function mergeDetails(pages: readonly AgentOpsContactDetail[]): AgentOpsContactDetail | undefined {
  const latest = pages.at(-1);
  if (!latest) return undefined;
  return {
    contact: latest.contact,
    turns: byId(pages.map(page => page.turns)).sort((a, b) => a.source_cursor - b.source_cursor),
    messages: byId(pages.map(page => page.messages)),
    activities: byId(pages.map(page => page.activities)),
    context_events: byId(pages.map(page => page.context_events)).sort((a, b) => a.source_cursor - b.source_cursor),
    before: pages[0]!.before,
  };
}

export function latestTurnId(detail: AgentOpsContactDetail | undefined): string | null {
  return detail?.turns.reduce<AgentOpsTurn | null>((last, turn) => (!last || turn.source_cursor > last.source_cursor ? turn : last), null)?.id ?? null;
}

/** Hilo legible: habla por turno, eventos de contexto como divisores y la regla del resumen. */
export function buildThread(detail: AgentOpsContactDetail, checkpoint?: AgentOpsCheckpoint | null): ThreadItem[] {
  const messages = new Map<string, AgentOpsMessage[]>();
  for (const message of detail.messages) messages.set(message.turn_id, [...(messages.get(message.turn_id) ?? []), message]);
  const activities = new Map<string, AgentOpsActivity[]>();
  for (const activity of detail.activities) activities.set(activity.turn_id, [...(activities.get(activity.turn_id) ?? []), activity]);

  const entries: { cursor: number; order: number; item: ThreadItem }[] = [
    ...detail.context_events.map(event => ({ cursor: event.source_cursor, order: 0, item: { kind: 'event', event } as ThreadItem })),
    ...detail.turns.map(turn => {
      const own = (messages.get(turn.id) ?? []).sort((a, b) => a.created_at.localeCompare(b.created_at));
      return { cursor: turn.source_cursor, order: 1, item: { kind: 'turn', turn, user: own.filter(m => m.role === 'user'),
        assistant: own.filter(m => m.role === 'assistant'),
        activities: (activities.get(turn.id) ?? []).sort((a, b) => a.step - b.step || a.ordinal - b.ordinal) } as ThreadItem };
    }),
  ].sort((a, b) => a.cursor - b.cursor || a.order - b.order);

  const items = entries.map(entry => entry.item);
  if (checkpoint && checkpoint.revision > 0 && checkpoint.through_cursor > 0) {
    const lastCovered = entries.findLastIndex(entry => entry.cursor <= checkpoint.through_cursor);
    if (lastCovered >= 0) items.splice(lastCovered + 1, 0, { kind: 'boundary', revision: checkpoint.revision });
  }
  return items;
}

export interface ReceiptPart { text: string; tone: Tone }

/** Recibo de una línea: Generado · Salida de audio · Reproducción, cada hecho por separado. */
export function receipt(turn: AgentOpsTurn, assistant: readonly AgentOpsMessage[]): ReceiptPart[] {
  if (!turn.generated_at && assistant.length === 0) return [];
  const partial = assistant.some(message => message.is_partial);
  return [{ text: partial ? 'Generado parcial' : 'Generado', tone: partial ? 'warn' : 'neutral' }, audioOutput(turn), turnPlayback(turn)];
}

export interface CostGroup { operation: string; attempts: number; unknown: number; known: string; total: string | null }

/** Costos de un turno por operación, con suma decimal exacta. Un intento sin precio deja el total desconocido. */
export function turnCosts(attempts: readonly AgentOpsAttempt[]): { groups: CostGroup[]; known: string; unknown: number; total: string | null } {
  const groups = new Map<string, AgentOpsAttempt[]>();
  for (const attempt of attempts) groups.set(attempt.operation, [...(groups.get(attempt.operation) ?? []), attempt]);
  const summarize = (operation: string, list: readonly AgentOpsAttempt[]): CostGroup => {
    const known = sumDecimals(list.flatMap(item => (item.amount === null ? [] : [item.amount])));
    const unknown = list.filter(item => item.amount === null).length;
    return { operation, attempts: list.length, unknown, known, total: unknown ? null : known };
  };
  const all = summarize('all', attempts);
  return { groups: [...groups].map(([operation, list]) => summarize(operation, list)), known: all.known, unknown: all.unknown, total: all.total };
}
