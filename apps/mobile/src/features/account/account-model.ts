export const ACCOUNT_SPOTS = ['inicio', 'voz', 'ritmo', 'hey', 'ayuda', 'datos', 'salir', 'borrar'] as const;
export type AccountSpot = (typeof ACCOUNT_SPOTS)[number];

/** Nunca se interpreta una ruta arbitraria ni un parámetro duplicado como un ajuste. */
export function accountSpot(value: unknown): AccountSpot {
  // La confirmación de borrado solo se abre desde el control de Mis datos.
  if (value === 'borrar') return 'datos';
  return typeof value === 'string' && ACCOUNT_SPOTS.includes(value as AccountSpot) ? value as AccountSpot : 'inicio';
}

export const ACCOUNT_EXPLANATIONS: Record<AccountSpot, string> = {
  inicio: 'Esta es tu casa. ¿A dónde vamos?',
  voz: 'Elige cómo quieres que suene mi voz. Puedes escuchar una muestra antes de seguir.',
  ritmo: '¿Voy muy rápido? Podemos hablar despacio, a ritmo normal o más rápido.',
  hey: 'Puedes llamarme diciendo Hey. Para escucharte necesito que permitas usar el micrófono.',
  ayuda: 'Puedo escucharte, recibir lo que escribas o acompañarte en otras apps si tú lo activas.',
  datos: 'Aquí puedes ver tu nombre y cómo se guarda tu personaje. Tu número ayuda a recuperarlo en otro celular.',
  salir: 'Cerrar sesión te permite salir de esta cuenta sin borrar tu personaje ni tu avance.',
  borrar: 'Borrar tu cuenta elimina tu personaje y tus datos. Para hacerlo tendrás que confirmarlo en la pantalla.',
};

/**
 * En Android la frase es «Hola, MundoAzul», del lector local del acompañante: las grabaciones
 * fijas dicen «Hey» y no se cambian aquí, así que esta explicación la dice la voz de siempre.
 */
const ANDROID_EXPLANATIONS: Partial<Record<AccountSpot, string>> = {
  hey: 'Puedes llamarme diciendo «hola», «oye» o «hey», aquí en MundoAzul o mientras te acompaño en otras apps. Para escucharte necesito que permitas usar el micrófono.',
};

export function accountExplanation(spot: AccountSpot, android: boolean): string {
  return (android && ANDROID_EXPLANATIONS[spot]) || ACCOUNT_EXPLANATIONS[spot];
}

/**
 * Lo que se lee en el panel de cada ajuste: una línea corta. La explicación
 * completa la dice tu personaje (su grabación fija) al tocarla.
 */
const ACCOUNT_CAPTIONS: Record<AccountSpot, string> = {
  inicio: '¿A dónde vamos?',
  voz: 'Elige cómo suena mi voz.',
  ritmo: '¿Voy muy rápido?',
  hey: 'Llámame diciendo «Hey».',
  ayuda: 'Escríbeme o deja que te acompañe.',
  datos: 'Tu nombre y tu número.',
  salir: 'Sales sin borrar nada.',
  borrar: 'Se borra todo. No se puede deshacer.',
};
const ANDROID_CAPTIONS: Partial<Record<AccountSpot, string>> = { hey: 'Llámame diciendo «hola».' };

export function accountCaption(spot: AccountSpot, android: boolean): string {
  return (android && ANDROID_CAPTIONS[spot]) || ACCOUNT_CAPTIONS[spot];
}

/** La hoja de una página de Mi cuaderno junto a tu personaje: nunca más ancha que esto. */
const PAGE_MAX = 600;
/** Más angosta que esto, la letra se parte: entonces la hoja va sola. */
const PAGE_MIN = 420;
/** Lo que necesita tu personaje (con el micrófono a sus pies) al lado de la hoja. */
const AVATAR_STRIP = 200;
/** El margen de la hoja contra cada borde de la pantalla. */
const GUTTER = 12;

/**
 * El ancho de la hoja con una página abierta y si va sola. En una tablet la hoja
 * queda a la derecha y tu personaje a su lado; en el celular no caben los dos,
 * así que la hoja ocupa todo el ancho (con su margen) y tu personaje queda detrás.
 */
export function pageSheet(width: number): { width: number; alone: boolean } {
  const beside = Math.min(PAGE_MAX, width - GUTTER - AVATAR_STRIP);
  if (beside >= PAGE_MIN) return { width: Math.round(beside), alone: false };
  return { width: Math.max(0, Math.round(width - 2 * GUTTER)), alone: true };
}

/** La columna de un rincón de la cuenta: entre estos anchos, y tu personaje con al menos esto a su lado. */
const CORNER_MIN = 216;
const CORNER_MAX = 340;
const CORNER_STRIP = 96;

/**
 * El ancho de la columna de un rincón de la cuenta (Mis datos, Ayuda, Cerrar
 * sesión), que va a la derecha como el menú de la casa, con tu personaje de
 * cuerpo entero al otro lado. Con letra grande se ensancha para que ninguna
 * palabra se parta; tu personaje conserva su franja.
 */
export function cornerColumn(width: number, fontScale: number): number {
  const share = fontScale >= 1.2 ? 0.68 : 0.6;
  const wanted = Math.min(CORNER_MAX, Math.max(CORNER_MIN, width * share));
  return Math.max(0, Math.round(Math.min(wanted, width - GUTTER - CORNER_STRIP)));
}
