// Solo en desarrollo: EXPO_PUBLIC_FORCE_HOUR=11 fija la hora para revisar el día o la noche.
const forced = __DEV__ ? Number(process.env.EXPO_PUBLIC_FORCE_HOUR) : NaN;

/** Hora decimal en Lima (UTC−5, sin horario de verano). */
export function limaHour(now = new Date()): number {
  if (Number.isFinite(forced)) return forced;
  return (now.getUTCHours() + 19) % 24 + now.getUTCMinutes() / 60;
}

/**
 * 0 = pleno día, 1 = noche cerrada. Amanece entre 5:30 y 6:30 y anochece
 * entre 18:00 y 19:00, más o menos como en Lima todo el año.
 */
export function nightAmount(hour: number): number {
  if (hour >= 6.5 && hour <= 18) return 0;
  if (hour > 18 && hour < 19) return hour - 18;
  if (hour > 5.5 && hour < 6.5) return 6.5 - hour;
  return 1;
}

/** 0..1: luz cálida de la tarde (de 16:30 a 18:30). */
export function duskAmount(hour: number): number {
  if (hour < 16.5 || hour > 19) return 0;
  if (hour <= 18) return (hour - 16.5) / 1.5;
  return Math.max(0, 1 - (hour - 18));
}
