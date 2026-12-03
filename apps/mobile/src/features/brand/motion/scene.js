/*
 * Escena completa. `sceneAt` es el único estado temporal: de él salen el
 * planeta, el cohete, el anillo, las estrellas, la cámara y el nombre.
 * `renderFrame` lo convierte en un SVG de 1280 × 720 por capas: fondo,
 * órbita trasera, planeta, órbita frontal y texto. Lo usan la vista previa y el MP4.
 */
import { easeInOutSine, lerp, num, span, spring } from './math.js';
import { BEATS, CAMERA, COLORS, HEIGHT, NAME, WIDTH, phaseAt } from './timeline.js';
import { WORDMARK } from './assets/wordmark.js';
import { flameLength, ringSweep, rocketAt } from './flight.js';
import { planetAt, starsAt } from './planet.js';
import { drawName, drawPlanet, drawRocket, drawStars, planetDefs, ringPaths, squashed } from './draw.js';

/** Letras con su lugar final en pantalla y su giro de entrada; no cambian con el tiempo. */
const LETTERS = WORDMARK.lines.flatMap((l, line) => l.glyphs.map((g, i) => {
  const { scale, top, color, start } = NAME.lines[line];
  return {
    char: g.char, line, d: g.d, center: g.center, unit: scale, color,
    start: start + i * BEATS.stagger,
    turn: (line ? -1 : 1) * (i % 2 ? -11 : 13),
    pivot: { x: NAME.x + (g.x + g.center[0]) * scale, y: top + g.center[1] * scale },
  };
}));

/**
 * Cada letra salta desde abajo con un resorte: giro y altura rebotan; la
 * escala usa un resorte más amortiguado para que las vecinas no se toquen.
 */
function nameAt(t) {
  return LETTERS.map((l) => {
    const p = spring(t - l.start, 0.55, 0.58);
    return { ...l, visible: t > l.start, scale: spring(t - l.start, 0.55, 0.75), rotate: l.turn * (1 - p), dy: 26 * (1 - p) };
  });
}

/** Estado de toda la escena en el fotograma t (admite fracciones). */
export function sceneAt(t) {
  const pan = easeInOutSine(span(t, ...BEATS.pan));
  const rocket = rocketAt(t);
  return {
    t,
    phase: phaseAt(Math.floor(t)).id,
    camera: { x: lerp(CAMERA.hero.x, CAMERA.final.x, pan), y: CAMERA.hero.y },
    planet: planetAt(t),
    stars: starsAt(t),
    rocket,
    flame: rocket.visible ? flameLength(rocket, t) : 0,
    ring: ringSweep(t),
    name: nameAt(t),
  };
}

/** SVG del fotograma. */
export function renderFrame(frame, { width = WIDTH, height = HEIGHT } = {}) {
  const s = sceneAt(frame);
  const ring = ringPaths(s.ring);
  const behind = s.rocket.visible && s.rocket.pos.z < 0;
  const rocket = drawRocket(s.rocket, s.flame);
  const p = s.planet;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" width="${width}" height="${height}">`
    + `<defs>${planetDefs(p.radius)}</defs>`
    + `<rect id="fondo" width="${WIDTH}" height="${HEIGHT}" fill="${COLORS.fondo}"/>`
    + `<g id="mundo" transform="translate(${num(s.camera.x)} ${num(s.camera.y)})">`
    + `<g id="orbita-trasera">${drawStars(s.stars)}${squashed(p, ring.back)}${behind ? rocket : ''}</g>`
    + `<g id="planeta">${squashed(p, drawPlanet(p) + ring.shadow)}</g>`
    + `<g id="orbita-frontal">${squashed(p, ring.front)}${behind ? '' : rocket}</g>`
    + '</g>'
    + `<g id="texto">${drawName(s.name)}</g>`
    + '</svg>';
}
