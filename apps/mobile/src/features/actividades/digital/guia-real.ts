/*
 * Tareas de la Ciudad Digital hechas en el celular de verdad, no en un
 * simulador: la actividad enciende Acompañarme con el objetivo (el avatar lo
 * recibe en cada turno como dato de la app, no como palabras de la persona) y
 * la persona sale de MundoAzul con su personaje flotando encima. Aquí solo
 * viven los datos y la fase que se ve en la pantalla; sin React Native, para
 * probarlo.
 */

export type TareaReal = 'mensaje' | 'foto' | 'instalar';

export interface Tarea {
  /** La app donde se hace, para la pantalla («Te espero en WhatsApp»). */
  app: 'WhatsApp' | 'Play Store';
  /**
   * Lo que tu personaje guía afuera (companionGoal, máx. 200). Dicho para él,
   * sin comillas angulares: el servidor lo cita entre «».
   */
  objetivo: string;
  /** Si no puede salir contigo (iPhone, sin voz): los mismos pasos, cortos, en pantalla. */
  pasos: readonly [string, string, string];
}

export const TAREAS: Record<TareaReal, Tarea> = {
  mensaje: {
    app: 'WhatsApp',
    objetivo:
      'WhatsApp: enviar un mensaje a alguien de su familia. Pasos: abrir WhatsApp, elegir el chat, escribir y tocar Enviar. Si no tiene WhatsApp, guiar a instalarlo desde Play Store.',
    pasos: ['Abre WhatsApp y toca el chat de tu familiar.', 'Toca la cajita y escribe tu mensaje.', 'Toca Enviar, la flechita.'],
  },
  foto: {
    app: 'WhatsApp',
    objetivo:
      'WhatsApp: enviar una foto a alguien de su familia. Pasos: abrir su chat, tocar el clip o la cámara, elegir o tomar la foto y tocar Enviar. Si no tiene WhatsApp, guiar a instalarlo.',
    pasos: ['Abre WhatsApp y entra al chat de tu familiar.', 'Toca el clip o la cámara y elige tu foto.', 'Toca Enviar, la flechita.'],
  },
  instalar: {
    app: 'Play Store',
    objetivo:
      'Play Store: instalar WhatsApp. Pasos: abrir Play Store, buscar WhatsApp y tocar Instalar. Si ya dice Abrir, ya está instalado: decírselo y seguir.',
    pasos: ['Abre Play Store.', 'Busca «WhatsApp».', 'Toca Instalar y espera.'],
  },
};

/** Los pasos en pantalla; en iPhone la tienda es App Store y el botón dice Obtener. */
export function pasosDe(t: TareaReal, os: string): readonly string[] {
  if (t !== 'instalar' || os !== 'ios') return TAREAS[t].pasos;
  return ['Abre App Store.', 'Busca «WhatsApp».', 'Toca Obtener y espera.'];
}

/** Lo que dice tu personaje en cada momento: corto, para salir rápido. */
/** Abre la aplicación sin destinatario, texto ni archivo. */
export const WHATSAPP_HOME = 'whatsapp://';
export const puedeAbrirWhatsApp = (tarea: TareaReal, fase: FaseGuia): boolean =>
  tarea !== 'instalar' && (fase === 'listo' || fase === 'sin-acompanante' || fase === 'volvio' || fase === 'apagado');

export const LINEAS = {
  listo: 'Listo, abre WhatsApp y tócame si quieres que te guíe.',
  permiso: 'Para acompañarte en WhatsApp necesito un permiso. Toca «Dar permiso».',
  volvio: '¡Volviste! ¿Lo lograste?',
  volvioInstalar: '¡Volviste! ¿Ya se instaló WhatsApp?',
  otraVez: 'No pasa nada. Puedes volver a abrir WhatsApp.',
  instalar: 'Primero instalemos WhatsApp. Te llevo a la tienda del celular.',
  instalado: '¡Muy bien! Ahora abre WhatsApp y te guío.',
  instaladoSolo: '¡Muy bien! Ahora sigue los pasos de aquí.',
  otraVezSolo: 'No pasa nada. Inténtalo otra vez cuando quieras.',
  sinAcompanante: 'Te dejo los pasos aquí. Hazlo en WhatsApp y vuelve a contarme.',
  despues: 'Está bien. Cuando quieras, salimos juntos.',
} as const;

/**
 * Lo que se ve:
 * - encendiendo: tu personaje habla y se prepara para salir.
 * - permiso: falta mostrarse sobre otras apps (Ajustes del celular).
 * - listo: ya flota afuera con el objetivo; falta salir.
 * - volvio: salió y regresó: ¿lo lograste?
 * - apagado: se intentó y no está encendido (un permiso negado, Detener, bloqueo).
 * - sin-acompanante: este celular no puede (iPhone, voz apagada): pasos en pantalla.
 */
export type FaseGuia = 'encendiendo' | 'permiso' | 'listo' | 'volvio' | 'apagado' | 'sin-acompanante';

export interface EstadoGuia {
  /** Android con el acompañante y la voz encendida. */
  soporta: boolean;
  activo: boolean;
  /** Prendiéndose ahora (permisos del sistema, retrato). */
  encendiendo: boolean;
  /** Ya puede mostrarse sobre otras apps. */
  permitido: boolean;
  /** Tu personaje terminó su saludo y ya se pidió encenderlo. */
  intentado: boolean;
  /** Salió de MundoAzul y volvió. */
  volvio: boolean;
}

export function faseGuia(e: EstadoGuia): FaseGuia {
  if (e.volvio) return 'volvio';
  if (!e.soporta) return 'sin-acompanante';
  if (e.activo) return 'listo';
  if (e.encendiendo || (!e.intentado && e.permitido)) return 'encendiendo';
  return e.permitido ? 'apagado' : 'permiso';
}

/** Dónde se instala WhatsApp: primero la app de la tienda, después su página web. */
export function tiendaWhatsApp(os: string): { nombre: string; urls: readonly string[] } {
  return os === 'ios'
    ? { nombre: 'App Store', urls: ['itms-apps://apps.apple.com/app/id310633997', 'https://apps.apple.com/app/id310633997'] }
    : { nombre: 'Play Store', urls: ['market://details?id=com.whatsapp', 'https://play.google.com/store/apps/details?id=com.whatsapp'] };
}
