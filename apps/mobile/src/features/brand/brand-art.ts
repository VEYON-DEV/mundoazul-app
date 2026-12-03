/*
 * Marca aprobada de Mundo Azul (planeta con anillo y cohete, 2026-10-23) en SVG.
 * Todo sale del renderer de la animación (motion/, copia fiel del laboratorio):
 * el logo estático es su último fotograma, recortado. Lo usan BrandMark,
 * StartupSplash y scripts/brand-assets.mjs, que exporta los PNG nativos.
 * Las cajas están en coordenadas del fotograma (1280 × 720); el script
 * comprueba por píxeles que nada del contenido quede fuera de ellas.
 */
import { drawRocket, drawStars, ringPaths } from './motion/draw.js';
import { renderFrame, sceneAt } from './motion/scene.js';
import { CAMERA, COLORS, FPS, FRAMES, HEIGHT, LAST, PLANET, RING, ROCKET, WIDTH } from './motion/timeline.js';

export const BRAND_COLORS = {
  navy: COLORS.fondo,
  sky: COLORS.nucleo,
  blue: COLORS.planeta,
  gold: COLORS.anillo,
  white: COLORS.mundo,
} as const;

export const BRAND_MOTION = { fps: FPS, frames: FRAMES, lastFrame: LAST } as const;

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

const square = (c: { x: number; y: number }, half: number): Box => ({ x: c.x - half, y: c.y - half, width: half * 2, height: half * 2 });
export const viewBoxOf = (b: Box) => `${b.x} ${b.y} ${b.width} ${b.height}`;

/**
 * Arranque: todo lo que se mueve en los 192 fotogramas (x 295–986, y 160–492),
 * con unos 18 px de aire a cada lado en un teléfono de 360 y el planeta del
 * inicio (640, 380) en el centro, donde el splash nativo dibuja el núcleo.
 */
export const STARTUP_BOX: Box = { x: 255, y: 140, width: 770, height: 480 };

/** Logo final con nombre (contenido x 295–986, y 218–480) y su margen. */
export const LOCKUP_BOX: Box = { x: 247, y: 170, width: 787, height: 358 };

/** Radio del círculo que contiene el símbolo (planeta, anillo, cohete y estrellas) desde el centro del planeta. */
export const SYMBOL_RADIUS = 170;

/** Medio lado del icono opaco (iOS, Android antiguo, favicon): el símbolo ocupa el 78 %. */
export const ICON_HALF = 216;

/** Medio lado del icono adaptable de 108 dp: el símbolo mide 57 dp, dentro de la zona segura de 66 dp. */
export const ADAPTIVE_HALF = 320;

const FULL_VIEWBOX = `viewBox="0 0 ${WIDTH} ${HEIGHT}"`;
const BACKGROUND = /<rect id="fondo"[^>]*\/>/;
const TEXT_LAYER = '<g id="texto">';

function withViewBox(svg: string, box: Box): string {
  if (!svg.includes(FULL_VIEWBOX)) throw new Error('renderFrame cambió su viewBox');
  return svg.replace(FULL_VIEWBOX, `viewBox="${viewBoxOf(box)}"`);
}

/** Fotograma de la animación recortado a la caja de arranque. */
export function startupFrameSvg(frame: number): string {
  return withViewBox(renderFrame(frame, { width: STARTUP_BOX.width, height: STARTUP_BOX.height }), STARTUP_BOX);
}

interface FinalOptions {
  background?: boolean;
  name?: boolean;
  /**
   * Versión para fondo claro, con las mismas tintas: MUNDO en azul noche, AZUL
   * en el azul del planeta y la estrella blanca en dorado para que no se pierda.
   */
  onLight?: boolean;
}

// Las estrellas son los únicos <path> que empiezan con su propia traslación (draw.js, drawStars).
const WHITE_STAR = new RegExp(`(<path transform="translate\\([^)]*\\) scale\\([^)]*\\)" fill=")${COLORS.estrella}"`, 'g');

function finalFrame(box: Box, { background = true, name = true, onLight = false }: FinalOptions): string {
  let svg = withViewBox(renderFrame(LAST, { width: box.width, height: box.height }), box);
  if (!background) svg = svg.replace(BACKGROUND, '');
  const cut = svg.indexOf(TEXT_LAYER);
  const world = svg.slice(0, cut);
  if (!name) return `${world}</svg>`;
  if (!onLight) return svg;
  return world.replace(WHITE_STAR, `$1${COLORS.anillo}"`)
    + recolor(svg.slice(cut), { [COLORS.mundo]: COLORS.fondo, [COLORS.azul]: COLORS.planeta });
}

/** Logo completo: símbolo y «MUNDO AZUL» apilado. */
export const lockupSvg = (options: Omit<FinalOptions, 'name'> = {}) => finalFrame(LOCKUP_BOX, options);

/** Solo el símbolo, centrado en el planeta, en un cuadrado de medio lado `half`. */
export const symbolSvg = (half: number, background: boolean) =>
  finalFrame(square(CAMERA.final, half), { background, name: false });

/** Núcleo celeste del primer instante de la animación: el splash nativo lo muestra mientras carga. */
export const coreSvg = () =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-16 -16 32 32"><circle r="16" fill="${COLORS.nucleo}"/></svg>`;

function recolor(fragment: string, map: Record<string, string>): string {
  return fragment.replace(/(fill|stroke)="(#[0-9A-Fa-f]{6})"/g, (_, attr: string, color: string) => {
    const next = map[color.toUpperCase()];
    if (!next) throw new Error(`Color sin equivalente: ${color}`);
    return `${attr}="${next}"`;
  });
}

const GAP = 7;
const ON = '#FFFFFF';
const OFF = '#000000';

/**
 * Icono monocromo (Android 13+ lo tiñe): una sola tinta con separaciones
 * recortadas entre planeta, anillo y cohete, que en color se distinguen por tono.
 * Sin la media luna de sombra; la ventana del cohete queda como un aro.
 */
export function monochromeSvg(half: number): string {
  const s = sceneAt(LAST);
  const box = square(CAMERA.final, half);
  const ring = ringPaths(s.ring);
  const rocket = drawRocket(s.rocket, 0);
  const all = (color: string) => Object.fromEntries(Object.values(COLORS).map((c) => [c.toUpperCase(), color]));
  const band = (path: string, color: string, extra: number) =>
    recolor(path, all(color)).replace(`stroke-width="${RING.width}"`, `stroke-width="${RING.width + extra}"`);
  // El cohete está escalado: el contorno de separación se expresa en sus unidades.
  const rocketScale = s.rocket.visible ? s.rocket.depthScale * ROCKET.scale : 1;
  const rocketGap = recolor(rocket, all(OFF)).replace(
    /fill="#000000"/g,
    `fill="${OFF}" stroke="${OFF}" stroke-width="${(GAP * 2) / rocketScale}" stroke-linejoin="round"`,
  );
  const rocketInk = recolor(rocket, { ...all(ON), [COLORS.marco.toUpperCase()]: OFF });
  const R = PLANET.radius;
  const world = recolor(drawStars(s.stars), all(ON))
    + band(ring.back, ON, 0)
    + `<circle r="${R + GAP}" fill="${OFF}"/><circle r="${R}" fill="${ON}"/>`
    + band(ring.front, OFF, GAP * 2)
    + band(ring.front, ON, 0)
    + rocketGap
    + rocketInk;
  const area = `x="${box.x}" y="${box.y}" width="${box.width}" height="${box.height}"`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBoxOf(box)}" width="${box.width}" height="${box.height}">`
    + `<mask id="tinta" maskUnits="userSpaceOnUse" ${area}><rect ${area} fill="${OFF}"/>`
    + `<g transform="translate(${CAMERA.final.x} ${CAMERA.final.y})">${world}</g></mask>`
    + `<rect ${area} fill="${ON}" mask="url(#tinta)"/></svg>`;
}
