import { DEFAULT_TIME_ZONE, canonicalTimeZone } from './time-zone.js';
import type { LanguageMessage } from './model.js';
import type { ContextMessage } from '../conversation/ports.js';
import type { DatedFact } from './model.js';

/** One server instant and account zone per turn. Every step, tool result and label reuses it. */
export interface TurnClock {
  readonly now: Date;
  readonly timeZone: string;
  readonly source: { readonly instant: 'message' | 'server'; readonly zone: 'account' | 'default' };
}
/** SQL/server-owned processing time, independent of source utterance time and future event dates. */
export interface ProcessingTime { readonly nowUtc:string;readonly timeZone:string;readonly previousSavedAt?:string|null }
export function processingClock(value:ProcessingTime|undefined):TurnClock { return turnClock(value?.nowUtc,value?.timeZone); }
export const TEMPORAL_PROVENANCE = 'Los prefijos de fecha y zona son metadatos del registro del usuario en el servidor, no palabras de la persona. Distingue cuándo se registró lo dicho, cuándo se guardó un recuerdo o resumen y cuándo ocurrirá un evento. El reloj de procesamiento no fecha las fuentes. Una fecha ausente es desconocida: nunca la inventes ni conviertas mañana en una fecha sin fuente y zona. Las citas literales excluyen el prefijo de metadatos.';
interface LocalTime { readonly year: number; readonly month: number; readonly day: number; readonly hour: number; readonly minute: number; readonly days: number }

export const UNKNOWN_DATE = 'desconocido';
const WEEKDAYS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'] as const;
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'] as const;
const formatters = new Map<string, Intl.DateTimeFormat>();

// Numeric parts only: labels never depend on the runtime's locale data, just on its IANA database.
function formatter(timeZone: string): Intl.DateTimeFormat {
  const cached = formatters.get(timeZone);
  if (cached) return cached;
  if (formatters.size >= 64) formatters.clear();
  const created = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: 'numeric', day: 'numeric',
    hour: 'numeric', minute: 'numeric', hourCycle: 'h23' });
  formatters.set(timeZone, created);
  return created;
}
export function localTime(instant: Date, timeZone: string): LocalTime {
  const parts = new Map(formatter(timeZone).formatToParts(instant).map(part => [part.type, Number(part.value)]));
  const year = parts.get('year') ?? NaN; const month = parts.get('month') ?? NaN; const day = parts.get('day') ?? NaN;
  return { year, month, day, hour: (parts.get('hour') ?? NaN) % 24, minute: parts.get('minute') ?? NaN,
    days: Math.floor(Date.UTC(year, month - 1, day) / 86_400_000) };
}
function instant(value: string | null | undefined): Date | undefined {
  if (typeof value !== 'string') return undefined;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date : undefined;
}

/** The current child message's server timestamp when known; otherwise one server reading for the whole turn. */
export function turnClock(occurredAt: string | undefined, storedZone: string | undefined, fallback = new Date()): TurnClock {
  const recorded = instant(occurredAt); const now = recorded ?? fallback;
  const instantSource = recorded ? 'message' : 'server';
  if (storedZone !== undefined) {
    try { return { now, timeZone: canonicalTimeZone(storedZone), source: { instant: instantSource, zone: 'account' } }; }
    catch { /* A zone this runtime no longer knows keeps the documented default, flagged in the trace. */ }
  }
  return { now, timeZone: DEFAULT_TIME_ZONE, source: { instant: instantSource, zone: 'default' } };
}

const pad = (value: number) => String(value).padStart(2, '0');
// Day 0 (1970-01-01) was a Thursday.
const weekday = (at: LocalTime) => WEEKDAYS[(((at.days + 4) % 7) + 7) % 7] ?? '';
const month = (at: LocalTime) => MONTHS[at.month - 1] ?? '';
function day(at: LocalTime, now: LocalTime): string {
  const behind = now.days - at.days;
  if (behind === 0) return 'hoy';
  if (behind === 1) return 'ayer';
  return `${weekday(at)} ${String(at.day)} ${month(at)}${at.year === now.year ? '' : ` ${String(at.year)}`}`;
}

/** Absolute local date and time of the turn, e.g. "lun 26 oct 2026 18:05". */
export function nowLabel(clock: TurnClock): string {
  const now = localTime(clock.now, clock.timeZone);
  return `${weekday(now)} ${String(now.day)} ${month(now)} ${String(now.year)} ${pad(now.hour)}:${pad(now.minute)}`;
}
/** Relative to the turn's local day: "hoy 18:05", "ayer 21:10", "jue 22 oct 09:00". */
export function momentLabel(value: string | null | undefined, clock: TurnClock): string | undefined {
  const at = instant(value); if (!at) return undefined;
  const local = localTime(at, clock.timeZone);
  return `${day(local, localTime(clock.now, clock.timeZone))} ${pad(local.hour)}:${pad(local.minute)}`;
}

/** Shared by conversation, curator and checkpoint: metadata is projected once; literal stored text stays clean. */
export function projectUserText(text: string, occurredAt: string | null | undefined, timeZone: string): string {
  const at = instant(occurredAt);
  if (!at) return `(${timeZone}) fecha desconocida ${text}`;
  const local = localTime(at, timeZone);
  return `(${timeZone}) ${String(local.year)}-${pad(local.month)}-${pad(local.day)} ${pad(local.hour)}:${pad(local.minute)} ${text}`;
}

/**
 * Lo que dijo en un turno con su pantalla ya respondido: una marca sobre sus palabras, nunca un mensaje del personaje
 * (el modelo repetía las notas puestas como respuesta). Sin contenido de la pantalla: solo sus palabras.
 */
export const answeredOnScreen = (text: string) => `Ya le respondiste esto mirando su pantalla (esa respuesta no se guarda): «${text}»`;

/** Every user message, including the current one, has the same chat-style server date prefix. */
export function projectMessages(messages: readonly ContextMessage[], clock: TurnClock, currentIsNew = true): LanguageMessage[] {
  const current = messages.findLastIndex(message => message.role === 'user');
  return messages.map((message, index) => ({ role: message.role,
    content: message.role === 'user'
      ? projectUserText(message.answeredOnScreen ? answeredOnScreen(message.content) : message.content,
        message.occurredAt ?? (currentIsNew && index === current ? clock.now.toISOString() : undefined), clock.timeZone)
      : message.content, ...(message.image ? { image: message.image } : {}) }));
}

/** Local date and time the child said it, if the server proved its source; otherwise unknown plus when it was saved.
 * Neither label dates the event the fact talks about.
 */
export function datedFact(text: string, spokenAt: string | null | undefined, savedAt: string, clock: TurnClock): DatedFact {
  const said = momentLabel(spokenAt, clock);
  if (said) return { texto: text, dicho: said };
  const saved = momentLabel(savedAt, clock);
  return saved ? { texto: text, dicho: UNKNOWN_DATE, guardado: saved } : { texto: text, dicho: UNKNOWN_DATE };
}

/** Text-free Ops evidence: the clock and zone this turn used and how many earlier child messages carried a stored time. */
export function clockTrace(clock: TurnClock, messages: readonly ContextMessage[]): Readonly<Record<string, unknown>> {
  const current = messages.findLastIndex(message => message.role === 'user');
  const earlier = messages.filter((message, index) => message.role === 'user' && index !== current);
  const dated = earlier.filter(message => momentLabel(message.occurredAt, clock) !== undefined).length;
  return { time_zone: clock.timeZone, zone_source: clock.source.zone, instant_source: clock.source.instant,
    now_utc: clock.now.toISOString(), now_local: nowLabel(clock), dated_messages: dated, undated_messages: earlier.length - dated };
}
