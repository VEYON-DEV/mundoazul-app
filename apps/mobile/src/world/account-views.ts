import * as THREE from 'three';
import { DESK, PLANET, RADIO, ROOM, TROPHY, VOICE_Z, WARDROBE_X, WINDOW } from './account-layout';
import type { StageFrame } from './stage-frame';

/*
 * Cómo se mira Mi casa: los lugares donde van las marcas, y para cada rincón
 * dónde se para tu personaje, hacia dónde mira y qué debe caber en el hueco
 * libre de la pantalla. Quien mira está de pie en la sala: la cámara va a la
 * altura de los ojos y se aleja por el piso lo justo para que el rincón quepa,
 * sin subir nunca hacia el techo ni salir de la sala. El lente se abre en un
 * teléfono vertical y se cierra en una pantalla ancha.
 */

const { X0, X1, Z0, Z1 } = ROOM;

export type AccountZone = 'inicio' | 'voz' | 'cuenta';
export type AccountPlace = 'armario' | 'radio' | 'reloj' | 'campana' | 'ventana' | 'album' | 'llave' | 'trofeo' | 'planeta' | 'cuaderno';

/** Punto en el plano del mueble girado `yaw` (su frente mira a +z), como en account-furniture. */
const onDesk = (lx: number, y: number, lz: number) =>
  new THREE.Vector3(DESK.x + lx * Math.cos(DESK.yaw) + lz * Math.sin(DESK.yaw), y, DESK.z - lx * Math.sin(DESK.yaw) + lz * Math.cos(DESK.yaw));

/** Punta de cada marca: justo encima de su objeto. */
export const PLACE_AT: Record<AccountPlace, THREE.Vector3> = {
  armario: new THREE.Vector3(WARDROBE_X, 2.3, Z0 + 0.6),
  radio: new THREE.Vector3(RADIO.x, 1.28, RADIO.z),
  reloj: new THREE.Vector3(X1 - 0.04, 2.52, VOICE_Z.reloj),
  campana: new THREE.Vector3(X1 - 0.3, 2.1, VOICE_Z.campana),
  ventana: new THREE.Vector3(X0 + 0.04, WINDOW.top + 0.14, WINDOW.z),
  album: onDesk(0.12, 1.2, -0.08),
  llave: onDesk(0.27, 0.84, 0.15),
  trofeo: new THREE.Vector3(TROPHY.x - 0.08, TROPHY.y + 0.42, Z0 + 0.17),
  planeta: new THREE.Vector3(PLANET.x, PLANET.y + 0.32, PLANET.z),
  // El tirador del cajón derecho del escritorio (account-furniture), donde se guarda tu cuaderno. Queda
  // bajo la etiqueta de «Mi cuenta»: así ninguna marca de antes se corre ni su hilo cruza otra etiqueta.
  cuaderno: onDesk(0.19, 0.53, 0.27),
};

/** Alto de la cabeza de tu personaje (para tocarlo). */
export const HEAD_Y = 1.62;
/** Alto de los ojos de quien mira la casa, de pie. */
const EYE = 1.58;

export interface ZoneView {
  /** Centro, ancho y alto (m) de lo que debe verse, con aire para las marcas. */
  center: THREE.Vector3;
  w: number;
  h: number;
  /** Rumbo por el piso del centro hacia la cámara (radianes; 0 = desde la entrada hacia el fondo). */
  heading: number;
  /** Dónde se para tu personaje, hacia dónde gira el cuerpo y hacia dónde mira. */
  stand: { x: number; z: number };
  yaw: number;
  look: number;
}

export const ZONES: Record<AccountZone, ZoneView> = {
  // Desde la entrada de la sala: el armario, la puerta abierta al pueblo, los trofeos y el planeta al fondo; el
  // escritorio y la radio más cerca, a los lados; tu personaje en su alfombra, en la luz que entra por la puerta.
  inicio: { center: new THREE.Vector3(0.1, 0.95, -0.35), w: 3.0, h: 4.1, heading: 0, stand: { x: -0.35, z: 0.2 }, yaw: 0.15, look: 0 },
  // La radio en su mesita, el reloj y la campana en la pared derecha; tu personaje al lado.
  voz: { center: new THREE.Vector3(1.3, 1.3, 0.75), w: 2.3, h: 2.0, heading: Math.atan2(-0.62, 0.78), stand: { x: 0.5, z: 0.75 }, yaw: 0.55, look: 0.3 },
  // El escritorio con la foto, el álbum y la llave, y detrás la ventana de la ayuda.
  cuenta: { center: new THREE.Vector3(-1.3, 1.25, 1.1), w: 2.4, h: 2.0, heading: Math.atan2(0.62, 0.78), stand: { x: -0.3, z: 0.95 }, yaw: -0.35, look: -0.3 },
};

/**
 * Mi casa como menú: tu personaje de pie y de cuerpo entero, mirando un poco hacia
 * el menú que va al otro costado, con la sala detrás. Solo se usa en el inicio.
 */
export const MENU_VIEW: ZoneView = {
  center: new THREE.Vector3(-0.35, 1.18, 0.2), w: 0.92, h: 2.0, heading: 0.12, stand: { x: -0.35, z: 0.2 }, yaw: 0.22, look: 0.25,
};

export const FULL_FRAME: StageFrame = { left: 0, top: 0, right: 1, bottom: 1 };

/** Lo más cerca de las paredes que puede ir la cámara. */
const MARGIN = 0.3;

/** Hasta dónde se puede ir por el piso desde `from` en el rumbo `heading` sin salir de la sala. */
function floorReach(from: THREE.Vector3, heading: number): number {
  const dx = Math.sin(heading);
  const dz = Math.cos(heading);
  let reach = Infinity;
  const limit = (p: number, d: number, lo: number, hi: number) => {
    if (d > 1e-6) reach = Math.min(reach, (hi - p) / d);
    else if (d < -1e-6) reach = Math.min(reach, (lo - p) / d);
  };
  limit(from.x, dx, X0 + MARGIN, X1 - MARGIN);
  limit(from.z, dz, Z0 + MARGIN, Z1 - MARGIN);
  return Math.max(0, reach);
}

/**
 * Lente vertical (grados) según la forma de la pantalla: el ancho visto se
 * mantiene parecido, así un teléfono vertical ve los dos lados de la sala y
 * una pantalla ancha no la estira en un pasillo.
 */
export function lensFor(aspect: number): number {
  const wide = Math.tan((32 * Math.PI) / 180);
  const fov = (2 * Math.atan(wide / Math.max(0.1, aspect)) * 180) / Math.PI;
  return Math.min(72, Math.max(44, fov));
}

/**
 * Pone en `out` dónde va la cámara para que la zona quepa en el hueco libre:
 * a la altura de los ojos, alejándose por el piso (por alto o por ancho, lo
 * que pida más) sin salir de la sala. Devuelve cuánto correr la imagen, en
 * fracciones de pantalla, para centrarla en el hueco.
 */
export function fitZone(out: THREE.Vector3, zone: ZoneView, f: StageFrame, fov: number, aspect: number) {
  const t = Math.tan((fov * Math.PI) / 360);
  const w = Math.max(0.2, f.right - f.left);
  const h = Math.max(0.2, f.bottom - f.top);
  const fit = Math.max(zone.h / (2 * t * h), zone.w / (2 * t * aspect * w));
  const dist = Math.min(fit, floorReach(zone.center, zone.heading));
  out.set(zone.center.x + Math.sin(zone.heading) * dist, EYE, zone.center.z + Math.cos(zone.heading) * dist);
  return { x: 0.5 - (f.left + f.right) / 2, y: 0.5 - (f.top + f.bottom) / 2 };
}

/** Hueco libre de la pantalla para la interfaz que flota sobre la casa (en puntos). */
export interface OverlayBand {
  top: number;
  bottom: number;
  width: number;
}

const EDGE = 6;
const GAP = 6;
/** Largo del hilo entre una etiqueta y su objeto cuando va justo encima. */
export const LEAD = 12;
/** Radio de la punta de cada marca: ninguna etiqueta tapa el objeto de otra. */
const TIP = 12;

function clamp(v: number, lo: number, hi: number) {
  'worklet';
  return Math.min(Math.max(lo, hi), Math.max(lo, v));
}

/** ¿El rectángulo (con su margen) toca alguna caja ya puesta, la punta de otra marca o la suya propia? */
function blocked(boxes: number[], tips: number[], own: number, x: number, y: number, w: number, h: number): boolean {
  'worklet';
  for (let j = 0; j < boxes.length; j += 4) {
    if (x < boxes[j]! + boxes[j + 2]! + GAP && x + w + GAP > boxes[j]! && y < boxes[j + 1]! + boxes[j + 3]! + GAP && y + h + GAP > boxes[j + 1]!) return true;
  }
  for (let j = 0; j < tips.length; j += 2) {
    if (Number.isNaN(tips[j]!)) continue;
    // La propia punta solo estorba si la etiqueta la tapa; la de otra, si se le acerca.
    const r = j / 2 === own ? TIP / 2 : TIP;
    if (x < tips[j]! + r && x + w > tips[j]! - r && y < tips[j + 1]! + r && y + h > tips[j + 1]! - r) return true;
  }
  return false;
}

/**
 * Lugar libre de la lista (x, y de a pares) dentro del hueco más cerca de (px, py): primero el
 * hilo más corto (del borde de la etiqueta al punto) y, a igual hilo, el centro más cercano;
 * si ninguno, (x0, y0).
 */
function nearestFree(options: number[], boxes: number[], tips: number[], own: number, w: number, h: number, band: OverlayBand, x0: number, y0: number, px: number, py: number): [number, number] {
  'worklet';
  let best = Infinity;
  let at: [number, number] = [x0, y0];
  for (let k = 0; k < options.length; k += 2) {
    const cx = options[k]!;
    const cy = options[k + 1]!;
    const lead = Math.hypot(Math.max(cx - px, 0, px - cx - w), Math.max(cy - py, 0, py - cy - h));
    const cost = lead + 0.1 * (Math.abs(cx + w / 2 - px) + Math.abs(cy + h / 2 - py));
    if (cost >= best || cx < EDGE || cx > band.width - w - EDGE || cy < band.top || cy > band.bottom - h) continue;
    if (blocked(boxes, tips, own, cx, cy, w, h)) continue;
    best = cost;
    at = [cx, cy];
  }
  return at;
}

/**
 * Dónde va lo que flota sobre la casa, en puntos de pantalla. `at` trae x, y y
 * visible (1/0) de cada lugar y, desde `body`, la punta del pelo y los pies de
 * tu personaje; `slots` dice qué lugar es cada marca y `sizes`, el ancho y alto
 * de su etiqueta. Cada etiqueta parte de encima de su punta o, si choca con algo
 * (otra etiqueta, tu personaje, la punta de otra marca), busca el lugar libre más
 * cercano, siempre dentro del hueco y sin tapar las puntas. Después, el
 * globito (si `bubble` tiene ancho) busca lugar junto a la cara, sin taparla.
 * Devuelve el globito (x, y, lado: 1 a la derecha de la cara, -1 a la
 * izquierda) y luego, por marca, la etiqueta (x, y) y la punta del hilo (x, y;
 * NaN si el objeto queda fuera del hueco). Una marca sin objeto a la vista sale toda en NaN.
 */
export function placeOverlay(at: number[], body: number, sizes: number[], slots: readonly number[], bubble: { w: number; h: number }, band: OverlayBand): number[] {
  'worklet';
  const out: number[] = [NaN, NaN, 1];
  const boxes: number[] = [];
  const hx = at[body];
  const hy = at[body + 1];
  const fy = at[body + 3];
  const person = hx !== undefined && hy !== undefined && fy !== undefined;
  // Tu personaje tiene la cabeza grande: la cara ocupa la mitad de arriba de su alto. Nada tapa la
  // cabeza ni los hombros; junto al cuerpo sí puede ir una etiqueta (si no, la del escritorio, detrás
  // de tu personaje, quedaba lejísimos de su objeto).
  const tall = person ? Math.max(40, fy - hy) : 0;
  if (person) boxes.push(hx - tall * 0.22, hy - tall * 0.1, tall * 0.44, tall * 0.6);
  const tips: number[] = [];
  for (const s of slots) {
    const inside = at[s + 2] === 1 && at[s + 1]! > band.top && at[s + 1]! < band.bottom;
    tips.push(inside ? at[s]! : NaN, inside ? at[s + 1]! : NaN);
  }
  for (let i = 0; i < slots.length; i++) {
    const s = slots[i]!;
    const w = sizes[i * 2] ?? 0;
    const h = sizes[i * 2 + 1] ?? 0;
    if (at[s + 2] !== 1 || !w) {
      out.push(NaN, NaN, NaN, NaN);
      continue;
    }
    const ax = at[s]!;
    const ay = at[s + 1]!;
    const x0 = clamp(ax - w / 2, EDGE, band.width - w - EDGE);
    const y0 = clamp(ay - h - LEAD, band.top, band.bottom - h);
    let [x, y] = [x0, y0];
    if (blocked(boxes, tips, i, x0, y0, w, h)) {
      // Columnas y filas posibles: alrededor de su objeto (encima, debajo, a los costados, corrida a un
      // lado o al otro) y pegada a cada cosa que estorba (otra etiqueta, tu personaje, otra punta).
      // Se prueban todas las combinaciones: a veces el único lugar cerca es el hueco entre dos.
      const xs = [x0, ax - w + TIP * 2, ax - TIP * 2, ax + LEAD, ax - LEAD - w];
      const ys = [y0, ay + LEAD, ay - h / 2, ay - h + TIP, ay - TIP];
      for (let j = 0; j < boxes.length; j += 4) {
        xs.push(boxes[j]! + boxes[j + 2]! + GAP, boxes[j]! - w - GAP);
        ys.push(boxes[j + 1]! + boxes[j + 3]! + GAP, boxes[j + 1]! - h - GAP);
      }
      for (let j = 0; j < tips.length; j += 2) {
        if (j / 2 === i || Number.isNaN(tips[j]!)) continue;
        xs.push(tips[j]! + TIP, tips[j]! - TIP - w);
        ys.push(tips[j + 1]! + TIP, tips[j + 1]! - TIP - h);
      }
      const options: number[] = [];
      for (const cy of ys) for (const cx of xs) options.push(cx, cy);
      // El más cercano a su objeto (hilo corto), aunque quede debajo de él.
      [x, y] = nearestFree(options, boxes, tips, i, w, h, band, x0, y0, ax, ay);
    }
    out.push(x, y, tips[i * 2]!, tips[i * 2 + 1]!);
    boxes.push(x, y, w, h);
  }
  if (person && bubble.w > 0) {
    // Junto a la cara: a la derecha, a la izquierda, encima o contra un borde, a varias alturas; el lugar
    // libre más cercano al preferido (a la derecha, a la altura de los ojos). Puede quedar junto al cuerpo, nunca sobre la cara.
    const face = hy + tall * 0.2 - bubble.h / 2;
    const right = hx + tall * 0.22 + GAP + 1;
    const xs = [right, hx - tall * 0.22 - GAP - 1 - bubble.w, hx - bubble.w / 2, EDGE, band.width - bubble.w - EDGE];
    const ys = [face, face - bubble.h * 0.75, face + bubble.h * 0.75, hy - tall * 0.1 - GAP - bubble.h, face - bubble.h * 1.5, face + bubble.h * 1.5, face + bubble.h * 2.25];
    // Si junto a la cara no hay lugar (texto grande, pantalla chica): pegado a lo que ya está puesto.
    for (let j = 0; j < boxes.length; j += 4) {
      xs.push(boxes[j]! + boxes[j + 2]! + GAP, boxes[j]! - bubble.w - GAP);
      ys.push(boxes[j + 1]! + boxes[j + 3]! + GAP, boxes[j + 1]! - bubble.h - GAP);
    }
    ys.push(band.top, band.bottom - bubble.h);
    const options: number[] = [];
    for (const cy of ys) for (const cx of xs) options.push(cx, cy);
    const x0 = clamp(right, EDGE, band.width - bubble.w - EDGE);
    const y0 = clamp(face, band.top, band.bottom - bubble.h);
    const [x, y] = nearestFree(options, boxes, tips, -1, bubble.w, bubble.h, band, x0, y0, x0 + bubble.w / 2, y0 + bubble.h / 2);
    out[0] = x;
    out[1] = y;
    out[2] = x + bubble.w / 2 < hx ? -1 : 1;
  }
  return out;
}
