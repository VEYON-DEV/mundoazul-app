import type { IconName } from '../../ui/icons';
import type { AccountPlace, AccountZone } from '../../world/account-views';
import type { AccountSpot } from './account-model';

/** Lugares de la casa que llevan fuera de ella: el armario, el planeta, los trofeos y el cajón del escritorio. */
export type HouseExit = 'personaje' | 'mundo' | 'avance' | 'cuaderno';

/** En qué rincón de la casa está cada ajuste. */
export const ZONE_OF: Record<AccountSpot, AccountZone> = {
  inicio: 'inicio',
  voz: 'voz',
  ritmo: 'voz',
  hey: 'voz',
  ayuda: 'cuenta',
  datos: 'cuenta',
  salir: 'cuenta',
  borrar: 'cuenta',
};

interface PlaceBase {
  place: AccountPlace;
  /** Nombre visible de la marca (siempre con texto, nunca solo el ícono). */
  label: string;
  icon: IconName;
  hint: string;
}

/** Una marca abre un ajuste de la casa o lleva a otra pantalla, nunca las dos cosas. */
export type PlaceSpec = PlaceBase & ({ spot: AccountSpot; exit?: undefined } | { exit: HouseExit; spot?: undefined });

/**
 * El menú de la casa (account-menu), en orden: primero lo que más se usa (tus
 * mundos, tu cuaderno, tus logros) y después lo de ajustar (tu personaje, tu
 * voz, tu cuenta). El lector oye el nombre y una pista corta.
 */
export const MENU: readonly PlaceSpec[] = [
  { exit: 'mundo', place: 'planeta', label: 'Mis mundos', icon: 'mundo', hint: 'Tus islas y sus actividades' },
  { exit: 'cuaderno', place: 'cuaderno', label: 'Mi cuaderno', icon: 'cuaderno', hint: 'Lo que sé de ti, tus objetivos y tus notas' },
  { exit: 'avance', place: 'trofeo', label: 'Mis logros', icon: 'energia', hint: 'Tus esferas, tus misiones y la tienda' },
  { exit: 'personaje', place: 'armario', label: 'Mi personaje', icon: 'ropa', hint: 'Cambia tu cara, tu cabello y tu ropa' },
  { spot: 'voz', place: 'radio', label: 'Mi voz', icon: 'escuchar', hint: 'Cómo suena tu personaje y qué tan rápido habla' },
  { spot: 'datos', place: 'album', label: 'Mi cuenta', icon: 'yo', hint: 'Tus datos, la ayuda y cerrar sesión' },
];

/**
 * Las marcas de cada rincón, una por objeto del rincón. El inicio no tiene:
 * es el menú. Borrar la cuenta nunca es una marca: se llega desde Mis datos.
 */
export const PINS: Record<AccountZone, readonly PlaceSpec[]> = {
  inicio: [],
  voz: [
    { spot: 'voz', place: 'radio', label: 'Voz', icon: 'escuchar', hint: 'Encender la voz y elegir cómo suena' },
    { spot: 'ritmo', place: 'reloj', label: 'Velocidad', icon: 'reloj', hint: 'Qué tan rápido habla' },
    { spot: 'hey', place: 'campana', label: 'Llamarlo', icon: 'mano', hint: 'Llamarlo con la voz, sin tocar la pantalla' },
  ],
  cuenta: [
    { spot: 'datos', place: 'album', label: 'Mis datos', icon: 'yo', hint: 'Tu nombre, tu número y tu personaje' },
    { spot: 'ayuda', place: 'ventana', label: 'Ayuda', icon: 'info', hint: 'Escribirle o que te acompañe en otras apps' },
    { spot: 'salir', place: 'llave', label: 'Cerrar sesión', icon: 'llave', hint: 'Salir de esta cuenta sin borrar nada' },
  ],
};

/** Título del panel de cada ajuste. */
export const TITLES: Record<AccountSpot, string> = {
  inicio: 'Mi casa',
  voz: 'Voz',
  ritmo: 'Velocidad',
  hey: 'Llamarlo por voz',
  ayuda: 'Ayuda',
  datos: 'Mis datos',
  salir: 'Cerrar sesión',
  borrar: 'Borrar mi cuenta',
};
