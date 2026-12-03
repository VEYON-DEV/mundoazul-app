/*
 * Del núcleo al planeta con peso: el núcleo aparece de golpe y suelta una
 * onda, se encoge un instante y crece hasta el planeta con un rebote. El mismo
 * disco es núcleo y planeta: cambia de tamaño y de color, nunca de centro.
 * Al aterrizar el cohete, el planeta se aplasta y vuelve, como gelatina.
 */
import { clamp, easeOutCubic, lerp, mix, smoothstep, span, spring, wobble } from './math.js';
import { BEATS, COLORS, PLANET, ROCKET, STARS, TOUCH_SPEED } from './timeline.js';

const R = PLANET.radius;
const core = (t) => PLANET.coreRadius * spring(t - BEATS.corePop, 0.7, 0.45)
  * (1 - 0.18 * smoothstep(span(t, ...BEATS.anticipation)));
const START_RADIUS = core(BEATS.inflate);

/** Altura (y) de la superficie en x, con el planeta escalado (sx, sy) desde su centro. */
export const surfaceY = (x, sx, sy) => -R * sy * Math.sqrt(1 - (x / (R * sx)) ** 2);

// Aplastamiento al recibir el cohete: la superficie arranca a la velocidad de contacto.
const W = 0.5;
const Z = 0.3;
const WD = W * Math.sqrt(1 - Z * Z);
const FOOT = ROCKET.foot * ROCKET.scale;
const C = Math.sqrt(1 - (FOOT / R) ** 2);
const SQUASH = TOUCH_SPEED / (R * WD * (C - (0.6 * FOOT * FOOT) / (R * R * C)));

/** Escala del planeta al recibir el cohete (1, 1 en reposo). */
export function squashAt(t) {
  const k = SQUASH * wobble(t - BEATS.touchdown, W, Z);
  return { sx: 1 + 0.6 * k, sy: 1 - k, amount: SQUASH };
}

export function planetAt(t) {
  const grow = spring(t - BEATS.inflate, 0.42, 0.55);
  const radius = t < BEATS.inflate ? core(t) : lerp(START_RADIUS, R, grow);
  // Gelatina al crecer: ancho y alto se alternan y se calman.
  const jelly = 0.06 * wobble(t - BEATS.inflate - 2, 0.45, 0.3);
  const land = squashAt(t);
  const splash = span(t, ...BEATS.splash);
  return {
    visible: t >= BEATS.corePop,
    radius,
    sx: (1 + jelly) * land.sx,
    sy: (1 - jelly) * land.sy,
    color: mix(COLORS.nucleo, COLORS.planeta, smoothstep(span(t, ...BEATS.tint))),
    // Desplazamiento del disco iluminado hacia la luz (arriba a la izquierda), en radios.
    shade: PLANET.shade * easeOutCubic(span(t, ...BEATS.shade)),
    splash: splash > 0 && splash < 1 ? {
      radius: lerp(PLANET.coreRadius, PLANET.coreRadius * 5, easeOutCubic(splash)),
      width: 6 * (1 - splash) ** 1.5,
    } : null,
  };
}

/** Estrellas: aparecen con un rebote tras el contacto; la grande guiña una vez al final. */
export function starsAt(t) {
  return STARS.map((star, i) => {
    const pop = spring(t - BEATS.stars[i], 0.6, 0.45);
    const wink = i === 0 ? 0.35 * Math.sin(Math.PI * clamp(span(t, ...BEATS.twinkle))) : 0;
    return { ...star, scale: pop * (1 + wink) };
  });
}
