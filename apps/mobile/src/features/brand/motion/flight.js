/*
 * Vuelo del cohete en coordenadas del mundo (origen en el centro del planeta,
 * y hacia abajo, z hacia la cámara). Una vuelta exacta de órbita que empieza
 * y termina oculta detrás del planeta; luego sube por detrás, asoma, apaga el
 * motor arriba y cae de pie sobre el planeta, que lo recibe aplastándose.
 */
import {
  DEG, TAU, add, bezier, bezierTangent, clamp, easeOutQuad, len2, len3,
  lerp, lerpAngle, rotate2, scale, smoothstep, span,
} from './math.js';
import { BEATS, ORBIT, ROCKET, TOUCH_SPEED } from './timeline.js';
import { squashAt, surfaceY } from './planet.js';

const { radius: RHO, inclination: INC } = ORBIT;
const ROLL = ORBIT.roll * DEG;
export const DEPTH = RHO * Math.sin(INC);
const START = -Math.PI / 2; // detrás del centro del planeta: nace oculto
const OMEGA = TAU / (BEATS.orbitEnd - BEATS.orbitStart);

/** Punto de la órbita para el ángulo φ (φ = 0 a la derecha, φ = π/2 delante). */
export function orbitPoint(phi) {
  const flat = { x: RHO * Math.cos(phi), y: RHO * Math.sin(phi) * Math.cos(INC) };
  return { ...rotate2(flat, ROLL), z: RHO * Math.sin(phi) * Math.sin(INC) };
}

function orbitVelocity(phi) {
  const d = { x: -RHO * Math.sin(phi), y: RHO * Math.cos(phi) * Math.cos(INC) };
  return scale({ ...rotate2(d, ROLL), z: RHO * Math.cos(phi) * Math.sin(INC) }, OMEGA);
}

export const orbitAngle = (t) => START + OMEGA * (clamp(t, BEATS.orbitStart, BEATS.orbitEnd) - BEATS.orbitStart);

// ── Anclas compartidas por la superficie y el cohete ────────────────────────

const K = ROCKET.scale;
const PIVOT = ROCKET.pivot * K; // de la base al centro de giro
/** Esquinas interiores de las aletas sobre el planeta en reposo. */
export const FEET = [-1, 1].map((side) => ({ x: side * ROCKET.foot * K, y: surfaceY(ROCKET.foot * K, 1, 1) }));
/** Centro del cohete apoyado sobre el planeta en reposo. */
export const REST = { x: 0, y: FEET[0].y - PIVOT, z: 0 };
const APEX = { x: 0, y: REST.y - ROCKET.hover, z: 0 };
export const UP = -Math.PI / 2;

// ── Tramos ──────────────────────────────────────────────────────────────────

const LEAVE = orbitPoint(START + TAU);
const LEAVE_V = orbitVelocity(START + TAU);
const climbT = BEATS.apex - BEATS.orbitEnd;
// Sale de la órbita por detrás, sube y asoma; z llega a 0 recién en el ápice.
const CLIMB = [LEAVE, add(LEAVE, scale(LEAVE_V, climbT / 6)), { x: 0, y: APEX.y + 70, z: -60 }, APEX];

/** El cohete también se aplasta al caer, sobre su base; empieza sin brusquedad. */
export function rocketSquashAt(t) {
  const tau = t - BEATS.touchdown;
  if (tau <= 0) return { sx: 1, sy: 1 };
  const w = 0.55;
  const k = 0.2 * smoothstep(clamp(tau / 3)) * Math.exp(-0.3 * w * tau) * Math.sin(w * Math.sqrt(1 - 0.09) * tau);
  return { sx: 1 + 0.7 * k, sy: 1 - k };
}

/** Base del cohete apoyado: las esquinas de las aletas sobre la superficie aplastada. */
export function landedBase(t) {
  const { sx, sy } = squashAt(t);
  return surfaceY(ROCKET.foot * K * rocketSquashAt(t).sx, sx, sy);
}

/** Posición y velocidad del centro del cohete en el instante t. */
export function trajectory(t) {
  if (t < BEATS.orbitEnd) {
    const phi = orbitAngle(t);
    return { pos: orbitPoint(phi), vel: orbitVelocity(phi) };
  }
  if (t < BEATS.apex) {
    const s = span(t, BEATS.orbitEnd, BEATS.apex);
    const u = easeOutQuad(s); // llega al ápice sin velocidad
    return { pos: bezier(...CLIMB, u), vel: scale(bezierTangent(...CLIMB, u), (2 * (1 - s)) / climbT) };
  }
  if (t < BEATS.touchdown) {
    const s = span(t, BEATS.apex, BEATS.touchdown);
    return { pos: { x: 0, y: APEX.y + ROCKET.hover * s * s, z: 0 }, vel: { x: 0, y: TOUCH_SPEED * s, z: 0 } };
  }
  // Apoyado: la base sigue la superficie del planeta mientras se aplasta.
  const y = landedBase(t) - PIVOT * rocketSquashAt(t).sy;
  return { pos: { x: 0, y, z: 0 }, vel: { x: 0, y: 0, z: 0 } };
}

const headingOf = (v) => Math.atan2(v.y, v.x);

/** Rumbo por la tangente, promediado en ±1,5 fotogramas para los pasos de punta. */
function smoothedHeading(t) {
  let x = 0;
  let y = 0;
  for (const [dt, w] of [[-1.5, 1], [-1, 2], [-0.5, 3], [0, 4], [0.5, 3], [1, 2], [1.5, 1]]) {
    const v = trajectory(Math.max(BEATS.orbitStart, t + dt)).vel;
    const n = len2(v) || 1;
    x += (w * v.x) / n;
    y += (w * v.y) / n;
  }
  return headingOf({ x, y });
}

/** Empuje: apagado en órbita, enciende para subir y se apaga arriba. */
const THROTTLE = [
  [BEATS.orbitEnd - 2, 0], [BEATS.orbitEnd + 3, 0.9], [BEATS.apex - 4, 0.45], [BEATS.engineOff, 0],
];

function throttleAt(t) {
  if (t <= THROTTLE[0][0]) return 0;
  for (let i = 1; i < THROTTLE.length; i += 1) {
    const [t1, v1] = THROTTLE[i];
    const [t0, v0] = THROTTLE[i - 1];
    if (t <= t1) return lerp(v0, v1, smoothstep(span(t, t0, t1)));
  }
  return 0;
}

/** Pose completa del cohete. */
export function rocketAt(t) {
  if (t < BEATS.orbitStart) return { visible: false };
  const { pos, vel } = trajectory(t);
  // Cerca del ápice la tangente apunta hacia arriba: el rumbo queda vertical sin girar de golpe.
  const heading = t >= BEATS.apex - 3
    ? lerpAngle(smoothedHeading(Math.min(t, BEATS.apex - 3)), UP, smoothstep(span(t, BEATS.apex - 3, BEATS.apex)))
    : smoothedHeading(t);
  // Escorzo leve: en los extremos de la órbita el cohete va hacia o desde la cámara.
  const facing = len3(vel) > 1e-6 ? clamp(len2(vel) / len3(vel), 0.8, 1) : 1;
  return {
    visible: true,
    pos,
    heading,
    foreshorten: t >= BEATS.orbitEnd ? lerp(facing, 1, smoothstep(span(t, BEATS.orbitEnd, BEATS.orbitEnd + 6))) : facing,
    depthScale: 1 + 0.08 * (pos.z / DEPTH),
    squash: rocketSquashAt(t),
    throttle: throttleAt(t),
    landed: t >= BEATS.touchdown,
  };
}

/** Largo de la llama: empuje con un leve pulso determinista. */
export const flameLength = (rocket, t) => rocket.throttle * (16 + 2 * Math.sin(t * 2.3));

/** Tramo de anillo trazado: de START al ángulo actual (null antes de la órbita). */
export function ringSweep(t) {
  if (t < BEATS.orbitStart) return null;
  return { from: START, to: orbitAngle(t) };
}
