import type { Activity, PlanExecution } from '@mundoazul/shared';
import type { EnVivo } from './ActivityHeader';

/** Lo que la actividad le pasa al contenedor al terminar. */
export interface ActivityResult {
  /** 0..100: qué tan bien le fue. */
  score?: number;
  /** Datos simples para personalizar después (aciertos, minutos…). Nunca datos sensibles. */
  data?: Record<string, string | number | boolean>;
}

/**
 * Contrato de cada actividad. El contenedor (app/actividad/[id].tsx) pone el
 * encabezado con el título y el botón de salir, registra la energía en la API
 * y muestra la celebración. La actividad solo se ocupa de su juego o ejercicio.
 */
export interface ActivityProps {
  /** Frozen server receipt, independent of subsequent edits to the ficha or plan. */
  execution?:PlanExecution;
  activity: Activity;
  /** La persona terminó la actividad. */
  onComplete: (result: ActivityResult) => void | Promise<boolean>;
  /** Salir sin terminar. */
  onExit: () => void;
  /** Tu personaje lo dice en pantalla y en voz alta. */
  say: (text: string) => Promise<boolean>;
  /** Cambia lo que dice el globo de tu personaje, sin hablar: para las actividades que narran con su propia voz. */
  mostrar?: (text: string) => void;
  /** Registra qué se oye al tocar a tu personaje. Devuelve la función para cancelar el registro. */
  registrarRepeticion?: (repetir: () => void) => () => void;
  /**
   * Pone el avance en la cápsula de arriba («3/8», y el tiempo si corre). Con el avance puesto, la
   * cápsula muestra el anillo en vez de la flecha de volver; al tocarla se abre «Salir». `null` la
   * devuelve a su forma de reposo (por ejemplo, en la explicación antes de empezar).
   */
  avance?: (vivo: EnVivo | null) => void;
  /**
   * Pliega la escena de arriba y el globo, como cuando se abre el teclado, para que una pregunta que
   * ocupa toda la tarjeta (por ejemplo, el calendario) quepa sin bajar la pantalla. `false` los devuelve.
   */
  plegar?: (plegado: boolean) => void;
}
