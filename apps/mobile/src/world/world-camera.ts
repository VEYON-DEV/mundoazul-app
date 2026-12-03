import type { ActivityId } from '@mundoazul/shared';
import * as THREE from 'three';
import { type IslandRuntime, PORTAL_AT, VIEW } from './build-world';

/*
 * Encuadres de la cámara del mundo. El encuadre inicial es amplio: se ve la
 * mayor parte del lugar, con profundidad (la cámara sigue baja y en diagonal,
 * no encima como sobre un tablero), tu personaje reconocible en primer plano y
 * arriba el horizonte con el mar y la cordillera. Con dos dedos se acerca, se
 * aleja y se gira, siempre dentro de `VIEW_LIMITS`.
 *
 * Son cálculos puros sobre los datos de cada isla (su corazón, su distancia de
 * cámara, dónde te espera tu personaje): no guardan estado ni mueven nada.
 */

export type Shot = 'carrusel' | 'corazon' | 'estacion';

/** Dónde va la cámara (p) y a qué mira (t). */
export interface CameraPose {
  t: THREE.Vector3;
  p: THREE.Vector3;
}

/** Lo que la persona ajustó con dos dedos: cuánto se alejó (1 = encuadre inicial) y cuánto giró (radianes). */
export interface ViewAdjust {
  zoom: number;
  yaw: number;
}

interface ShotStyle {
  /** Grados sobre el horizonte desde los que la cámara ve el punto que mira. */
  elev: number;
  /** Grados que la mirada sube por encima de ese punto: lo deja más abajo en pantalla y trae el horizonte. */
  lookUp: number;
  /** Giro fijo (radianes) desde VIEW: de lado, el portal no tapa la isla. */
  yaw: number;
  /** Multiplica la distancia de la toma. */
  reach: number;
  /** Cuánto se corre la mirada desde lo que se encuadra hacia el corazón de la isla (0 … 1). */
  toward: number;
}

type Framing = Record<'portrait' | 'landscape', ShotStyle>;

const STYLE: Record<Shot, Framing> = {
  // La isla casi entera de una mirada: tu personaje junto al portal, abajo, y el lugar detrás. En
  // vertical, la vista que la persona eligió en el celular (alejada al máximo de antes y girada).
  carrusel: {
    portrait: { elev: 36, lookUp: 9, yaw: 0.3, reach: 2.7, toward: 0 },
    landscape: { elev: 23, lookUp: 7.5, yaw: 0.3, reach: 1.7, toward: 0 },
  },
  // Dentro de la isla, más alta, para ver por encima de lo que hay adelante.
  corazon: {
    portrait: { elev: 32, lookUp: 6, yaw: 0, reach: 1.3, toward: 0 },
    landscape: { elev: 29, lookUp: 5, yaw: 0, reach: 1.05, toward: 0 },
  },
  // La estación elegida con su entorno: sus marcas quedan fáciles de tocar.
  estacion: {
    portrait: { elev: 28, lookUp: 4, yaw: 0, reach: 1.1, toward: 0.2 },
    landscape: { elev: 27, lookUp: 4.5, yaw: 0, reach: 0.86, toward: 0.2 },
  },
};

/**
 * Carrusel de una isla dormida: más alto y lejos, por encima de las nubes que la
 * tapan (de cerca, la cámara quedaba dentro de ellas y la pantalla se veía blanca).
 */
const SLEEPING: Framing = {
  portrait: { elev: 34, lookUp: 9, yaw: 0.3, reach: 2.2, toward: 0 },
  landscape: { elev: 28, lookUp: 13, yaw: 0.3, reach: 1.8, toward: 0 },
};

/**
 * Carrusel vertical de una isla con portal: el portal está junto a tu personaje y,
 * de frente, tapa el centro de la isla. La cámara gira hacia el corazón de la isla
 * y se corre a la izquierda (metros): tu personaje y el portal quedan a la derecha
 * y lo propio de cada isla, al centro.
 */
const BESIDE_PORTAL = { yaw: -0.8, side: 2.6 };

/** Tu ciudad es la isla más grande: en vertical, la cámara un poco más cerca para reconocer a tu personaje. */
const HOME_REACH = 2.3;

/**
 * Estaciones que de frente quedaban tapadas, medido sobre la geometría actual de
 * su isla (lo comprueba world-camera-immersive.test.ts): la cámara se gira o
 * sube un poco para ver a tu personaje entero y la marca.
 */
const STATION_VIEW: Partial<Record<ActivityId, { yaw?: number; elev?: number }>> = {
  // La pérgola del rincón de descanso queda delante del pozo de agua.
  agua: { yaw: -0.3 },
  // Un farol de la plaza queda delante del calendario.
  agenda: { yaw: -0.3 },
  // Una máquina de ejercicio tapa los pies: la cámara mira un poco más desde arriba.
  rutina: { elev: 32 },
};

/**
 * Hasta dónde llegan los dos dedos. Alejarse sube la cámara (`elevPerZoom`
 * grados por unidad de zoom) hasta `elev` máxima: nunca mira desde arriba como a
 * un mapa. Acercarse no la baja: a ras de las copas altas (Mente) quedaría
 * dentro de un árbol.
 */
export const VIEW_LIMITS = {
  zoom: [0.4, 1.3] as const,
  elev: [20, 46] as const,
  elevPerZoom: 14,
  /** Giro (radianes) a cada lado del encuadre inicial: en el carrusel, sin perder de vista tu isla. */
  yaw: { carrusel: 0.7, dentro: 1.2 },
} as const;

const isPortrait = (aspect: number) => aspect < 0.8;

/** Apertura vertical: en vertical más amplia (más primer plano y profundidad). */
export function fovFor(aspect: number): number {
  return isPortrait(aspect) ? 52 : 36;
}

/**
 * Plano cercano según lo lejos que mira la cámara: al 10 % de la distancia. El
 * escalón del buffer de profundidad crece con distancia² / cercano; así, a la
 * distancia de lo que se mira, queda bajo 7,5 mm (la mitad de las capas más
 * finas: ventana encendida sobre la apagada, letras de los letreros) aun con los
 * 16 bits que pide expo-gl en Android (el Samsung da 24). Es margen, no la causa
 * de las franjas que se veían en el celular: esas venían de un programa de
 * shader compartido (world-shader-keys.ts).
 */
export function nearFor(distance: number): number {
  return THREE.MathUtils.clamp(distance * 0.1, 0.3, 6);
}

export function clampZoom(zoom: number): number {
  return THREE.MathUtils.clamp(zoom, VIEW_LIMITS.zoom[0], VIEW_LIMITS.zoom[1]);
}

export function clampYaw(yaw: number, inside: boolean): number {
  const max = inside ? VIEW_LIMITS.yaw.dentro : VIEW_LIMITS.yaw.carrusel;
  return THREE.MathUtils.clamp(yaw, -max, max);
}

/** Elevación de la toma con el zoom de la persona, dentro de sus límites. */
export function elevFor(base: number, zoom: number): number {
  return THREE.MathUtils.clamp(base + Math.max(0, zoom - 1) * VIEW_LIMITS.elevPerZoom, VIEW_LIMITS.elev[0], VIEW_LIMITS.elev[1]);
}

const UP = new THREE.Vector3(0, 1, 0);
const BACK = new THREE.Vector3(VIEW.x, 0, VIEW.z).normalize();
const dir = new THREE.Vector3();
const tmp = new THREE.Vector3();
const heart = new THREE.Vector3();
/** En el carrusel se encuadra la cintura de tu personaje. */
const WAIST = 0.9;
/** Dentro de tu ciudad, cuánto se corre la mirada de tu casa hacia el paseo de tu personaje (0 casa … 1 paseo). */
const HOME_WALK = 0.6;

/** Hacia dónde se aleja la cámara del punto que mira: desde VIEW, girado `azimuth` y con su elevación. */
function away(out: THREE.Vector3, elevDeg: number, azimuth: number): THREE.Vector3 {
  const el = THREE.MathUtils.degToRad(elevDeg);
  return out.copy(BACK).multiplyScalar(Math.cos(el)).setY(Math.sin(el)).applyAxisAngle(UP, azimuth);
}

/** Donde te espera tu personaje en el carrusel: junto al portal o, en tu ciudad, en su paseo. */
export function greetSpot(out: THREE.Vector3, isl: IslandRuntime): THREE.Vector3 {
  return out.copy(isl.greet);
}

/**
 * El encuadre de una toma. `azimuth` gira la cámara alrededor del punto mirado
 * y `zoom` la aleja (>1) o acerca (<1) del encuadre inicial.
 * Escribe en `out` (no crea vectores: se llama en cada cuadro).
 */
export function shotPose(
  out: CameraPose,
  isl: IslandRuntime,
  shot: Shot,
  aspect: number,
  azimuth = 0,
  station: number | null = null,
  zoom = 1,
): CameraPose {
  const framing = shot === 'carrusel' && isl.state === 'dormida' ? SLEEPING : STYLE[shot];
  const base = framing[isPortrait(aspect) ? 'portrait' : 'landscape'];
  const { t, p } = out;
  const st = shot === 'estacion' && station !== null ? isl.stations[station] : undefined;
  const tweak = st ? STATION_VIEW[st.activity] : undefined;
  const elev = elevFor(tweak?.elev ?? base.elev, zoom);
  const beside = framing === STYLE.carrusel && isl.portal && isPortrait(aspect) ? BESIDE_PORTAL : undefined;
  // En el carrusel, tu personaje; dentro, la estación elegida o el corazón de la isla (en tu ciudad, tu casa).
  heart.copy(isl.center).add(isl.heart);
  if (shot === 'carrusel') greetSpot(t, isl).setY(WAIST);
  else if (st) t.copy(st.focus);
  else t.copy(heart).add(UP);
  // Lo que se encuadra se corre hacia el corazón: se ve más del lugar sin perderlo de vista.
  if (base.toward) t.lerp(heart.setY(t.y), base.toward);
  // Tu casa y tu personaje, que pasea delante: así no queda bajo la barra de abajo.
  if (shot === 'corazon' && isl.meta.home) t.lerp(tmp.copy(isl.greet).setY(t.y), HOME_WALK);
  const reach = framing === STYLE.carrusel && isl.meta.home && isPortrait(aspect) ? HOME_REACH : base.reach;
  const d = (shot === 'carrusel' ? isl.dist : isl.insideDist) * reach * zoom;
  p.copy(t).addScaledVector(away(dir, elev, azimuth + base.yaw + (tweak?.yaw ?? 0) + (beside?.yaw ?? 0)), d);
  // Mismo punto en planta, mirada más alta: solo cambia la altura de lo que mira.
  const flat = Math.hypot(p.x - t.x, p.z - t.z);
  t.y = p.y - flat * Math.tan(THREE.MathUtils.degToRad(elev - base.lookUp));
  // De lado, cámara y mirada juntas: no cambia hacia dónde mira.
  if (beside) {
    tmp.set(t.z - p.z, 0, p.x - t.x).setLength(beside.side);
    p.add(tmp);
    t.add(tmp);
  }
  return out;
}

/** Frente al portal, al cruzarlo para entrar. */
export function portalPose(out: CameraPose, isl: IslandRuntime): CameraPose {
  out.t.copy(isl.center).add(PORTAL_AT).add(tmp.set(0, 2.05, 0));
  out.p.copy(out.t).add(tmp.set(VIEW.x * 0.6, 0.15, 3.0));
  return out;
}
