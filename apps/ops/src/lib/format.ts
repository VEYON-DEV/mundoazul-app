// Formato de datos operativos. Desconocido nunca se presenta como cero.
const LOCALE = 'es-PE';
const ZONE = 'America/Lima';

const time = new Intl.DateTimeFormat(LOCALE, { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false, timeZone: ZONE });
const shortTime = new Intl.DateTimeFormat(LOCALE, { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: ZONE });
const dateTime = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit',
  minute: '2-digit', hour12: false, timeZone: ZONE });
const day = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short', timeZone: ZONE });
const integer = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 0 });
// «US$» fijo: el símbolo de es-PE varía según la versión de ICU del navegador («USD», «US$»).
const usd = new Intl.NumberFormat(LOCALE, { minimumFractionDigits: 2, maximumFractionDigits: 6 });

const valid = (iso: string | null | undefined): Date | null => {
  if (!iso) return null;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
};

export const formatTime = (iso: string | null | undefined): string => { const date = valid(iso); return date ? time.format(date) : '—'; };
export const formatShortTime = (iso: string | null | undefined): string => { const date = valid(iso); return date ? shortTime.format(date) : '—'; };
export const formatDateTime = (iso: string | null | undefined): string => { const date = valid(iso); return date ? dateTime.format(date) : '—'; };

/** «09:55» si es hoy, «12 mar» si no. */
export function formatWhen(iso: string | null | undefined, now = new Date()): string {
  const date = valid(iso);
  if (!date) return '—';
  return day.format(date) === day.format(now) ? shortTime.format(date) : day.format(date);
}

export function formatAgo(timestamp: number, now = Date.now()): string {
  const seconds = Math.max(0, Math.round((now - timestamp) / 1000));
  if (seconds < 60) return `hace ${seconds} s`;
  const minutes = Math.round(seconds / 60);
  return minutes < 60 ? `hace ${minutes} min` : `hace ${Math.round(minutes / 60)} h`;
}

export function formatDuration(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return 'Desconocido';
  if (ms < 1000) return `${Math.round(ms)} ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)} s`;
  const minutes = Math.floor(ms / 60_000);
  return `${minutes} min ${Math.round((ms % 60_000) / 1000)} s`;
}

export const formatSeconds = (ms: number): string => (ms / 1000).toFixed(1);
export const formatInteger = (value: number | null | undefined): string =>
  value === null || value === undefined || !Number.isFinite(value) ? 'Desconocido' : integer.format(value);

export const shortId = (value: string | null | undefined): string => (value ? value.replace(/-/g, '').slice(0, 8) : '—');
export const shortDigest = (value: string | null | undefined): string => (value ? value.slice(0, 10) : '—');

const DECIMAL = /^-?\d+(\.\d+)?$/;

/** Suma exacta de montos decimales en texto, sin pasar por `number`. */
export function sumDecimals(values: readonly string[]): string {
  if (values.length === 0) return '0';
  const scale = Math.max(...values.map(value => {
    if (!DECIMAL.test(value)) throw new Error(`Monto inválido: ${value}`);
    return value.split('.')[1]?.length ?? 0;
  }));
  const total = values.reduce((sum, value) => {
    const negative = value.startsWith('-');
    const [whole = '0', fraction = ''] = value.replace('-', '').split('.');
    const units = BigInt(whole + fraction.padEnd(scale, '0'));
    return sum + (negative ? -units : units);
  }, 0n);
  const negative = total < 0n;
  const digits = (negative ? -total : total).toString().padStart(scale + 1, '0');
  const whole = digits.slice(0, digits.length - scale);
  const fraction = scale ? digits.slice(digits.length - scale).replace(/0+$/, '') : '';
  return `${negative ? '-' : ''}${whole}${fraction ? `.${fraction}` : ''}`;
}

/** Monto conocido en USD. `null` es «Sin precio», nunca US$ 0. */
export function formatMoney(amount: string | null | undefined): string {
  if (amount === null || amount === undefined) return 'Sin precio';
  if (!DECIMAL.test(amount)) return 'Monto ilegible';
  return `US$ ${usd.format(amount as Intl.StringNumericLiteral)}`;
}

export const plural = (count: number, one: string, many: string): string => `${integer.format(count)} ${count === 1 ? one : many}`;

export function initials(name: string | null | undefined): string {
  const words = (name ?? '').trim().split(/\s+/).map(word => word.replace(/[^\p{L}\p{N}]/gu, '')).filter(Boolean);
  if (words.length === 0) return '?';
  return (words.length === 1 ? words[0]!.slice(0, 2) : `${words[0]![0]}${words.at(-1)![0]}`).toUpperCase();
}
