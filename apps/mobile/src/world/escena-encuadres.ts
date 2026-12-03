import type { IslandId } from '@mundoazul/shared';
import type * as THREE from 'three';
import { mesaConPlato, mesaDeCartas, mesaDeLetras, relojDePie, voxPhone } from './escena-props';

/*
 * Encuadres de «tu personaje en su isla» (la escena de cabecera del rediseño). Valores
 * visuales afinados sobre renders reales (`.dev-logs/rediseno-20261128/recursos/escenas.html`):
 * tu personaje está en el origen de la escenografía de su isla, mirando hacia `phi`, y la
 * cámara lo encuadra desde `phi + dyaw`. El motor (Escena) solo los consume.
 */

/** Lo que hace tu personaje en cada isla y con qué utilería. */
export type EscenaPose = {
  /** Actividad del animador de la app (`person-anim.ts`). */
  activity: 'wave' | 'idle' | 'exercise' | 'seatedRest' | 'phone';
  /** Hacia dónde mira tu personaje (rad, giro en y). */
  phi: number;
  /** Sentado: necesita la silla de la app (`buildChair`) bajo él. */
  seated?: boolean;
  /** Utilería en el marco de tu personaje (gira con `phi`; z hacia adelante). */
  props?: () => THREE.Object3D;
  /** Objeto que va en su mano derecha (se cuelga del codo derecho del esqueleto). */
  inHand?: () => THREE.Object3D;
};

/** Cámara: distancia, alto, a qué alto mira, cuánto rodea; y dónde caen sus pies en la imagen. */
export type EscenaCamara = {
  r: number;
  hc: number;
  look: number;
  dyaw: number;
  fov: number;
  /** Fracción del alto de la imagen donde caen sus pies (0 arriba, 1 abajo). */
  feet: number;
  /** Fracción del ancho donde cae su centro. */
  x: number;
};

/** Dónde se usa la escena: cada uso tiene su proporción y su encuadre. */
export type EscenaUso = 'bienvenida' | 'hoy' | 'yo' | 'isla' | 'carta' | 'ancha';

/** Cielo de cada isla (arriba → horizonte). La niebla toma el color del horizonte. */
export const CIELO: Record<IslandId, readonly [string, string]> = {
  ciudad: ['#FFD27A', '#FFF1D6'],
  movimiento: ['#FFB199', '#FFE9DF'],
  mente: ['#BBA9FF', '#EEE8FF'],
  digital: ['#8EDBE8', '#E3F8FB'],
  tiempo: ['#A9B1F5', '#E9EBFF'],
  vida: ['#9FDDB4', '#E6F7EC'],
  vinculos: ['#F2A7C3', '#FCE8F0'],
  conocimiento: ['#F6D38A', '#FDF3DC'],
  autonomia: ['#D9B48F', '#F7EBDD'],
};

const pinHand = () => {
  const phone = voxPhone();
  phone.position.set(0.02, -0.215, 0.03);
  phone.rotation.set(-1.2, 0, 0);
  return phone;
};

/** Pose por isla (las dormidas usan la de Mi ciudad). */
export const POSE: Partial<Record<IslandId, EscenaPose>> = {
  ciudad: { activity: 'wave', phi: 0.95 },
  movimiento: { activity: 'exercise', phi: 1.05 },
  mente: { activity: 'seatedRest', phi: 1.0, seated: true, props: mesaDeCartas },
  digital: { activity: 'phone', phi: 1.05, inHand: pinHand },
  tiempo: { activity: 'idle', phi: 1.0, props: relojDePie },
  vida: { activity: 'seatedRest', phi: 1.0, seated: true, props: mesaConPlato },
  // Sentado a la mesa de su cuaderno, con la pizarra al lado.
  conocimiento: { activity: 'seatedRest', phi: 1.0, seated: true, props: mesaDeLetras },
};

/** En «Yo» tu personaje solo está, tranquilo, en su ciudad. */
export const POSE_YO: EscenaPose = { activity: 'idle', phi: 0.95 };

/** Cuánto rodea la cámara a tu personaje en cada isla (rad), para que nada tape la toma. */
const DYAW: Partial<Record<IslandId, number>> = { ciudad: 0.3, movimiento: -0.1, mente: -0.1, digital: -0.5, tiempo: 0.3, vida: 0.3, conocimiento: 0.2 };

/** Proporción (ancho/alto) de cada uso, en dp del diseño de 360 de ancho. */
export const PROPORCION: Record<EscenaUso, { w: number; h: number }> = {
  bienvenida: { w: 360, h: 800 },
  hoy: { w: 360, h: 400 },
  yo: { w: 360, h: 460 },
  isla: { w: 360, h: 460 },
  carta: { w: 158, h: 210 },
  /** Las tarjetas de Mundos: a todo el ancho, como una foto apaisada. */
  ancha: { w: 360, h: 202 },
};

/** Encuadre de una isla en un uso. */
export function encuadre(island: IslandId, uso: EscenaUso): EscenaCamara {
  const pose = POSE[island] ?? POSE.ciudad!;
  const seated = Boolean(pose.seated);
  const base = { fov: 30, dyaw: DYAW[island] ?? 0.3, hc: seated ? 2.3 : 2.0, look: seated ? 0.5 : 0.75 };
  switch (uso) {
    case 'bienvenida':
      return { ...base, r: 6.4, hc: 1.6, look: 0.8, feet: 0.64, x: 0.5 };
    case 'hoy':
      return { ...base, r: 4.6, feet: 0.8, x: 0.3 };
    case 'yo':
      return { ...base, dyaw: 0.1, r: 4.6, feet: 0.84, x: 0.5 };
    case 'isla':
      return { ...base, r: seated ? 5.4 : 5.8, feet: 0.83, x: 0.7 };
    case 'carta':
      return { ...base, r: seated ? 4.2 : 4.4, feet: 0.9, x: 0.5 };
    case 'ancha':
      // Abierta, para que se vea la isla; tu personaje a la derecha y con los pies sobre el
      // degradado del nombre, que ocupa el 40 % de abajo.
      return { ...base, r: seated ? 5.6 : 6.0, feet: 0.68, x: 0.64 };
  }
}
