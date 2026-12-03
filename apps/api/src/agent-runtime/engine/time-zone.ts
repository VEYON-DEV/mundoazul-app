export const DEFAULT_TIME_ZONE = 'America/Lima';
const shape = /^[A-Za-z][A-Za-z0-9_+-]*(?:\/[A-Za-z0-9_+-]+){0,2}$/;
export function canonicalTimeZone(value: string): string {
  if (typeof value !== 'string' || value.length > 64 || !shape.test(value)) throw new Error('invalid_time_zone');
  let resolved: string;
  try { resolved = new Intl.DateTimeFormat('en-US', { timeZone: value }).resolvedOptions().timeZone; }
  catch { throw new Error('invalid_time_zone'); }
  if (resolved.length > 64 || !shape.test(resolved)) throw new Error('invalid_time_zone');
  return resolved;
}
