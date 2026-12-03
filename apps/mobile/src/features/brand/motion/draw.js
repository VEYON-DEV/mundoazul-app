/*
 * Dibujo plano en SVG: rellenos y trazos de un color, sin degradados, filtros
 * ni imágenes. Cada función devuelve un fragmento para su capa.
 */
import { num } from './math.js';
import { COLORS, RING, ROCKET } from './timeline.js';
import { orbitPoint } from './flight.js';

const STEP = Math.PI / 90;
const LIGHT = { x: -Math.SQRT1_2, y: -Math.SQRT1_2 };

/** Recorte al disco del planeta en su tamaño actual. */
export const planetDefs = (radius) => `<clipPath id="disco"><circle r="${num(Math.max(radius, 0.01))}"/></clipPath>`;

/** Escala del planeta (aplastar y estirar) desde su centro; el anillo la comparte. */
export const squashed = (p, body) => (body ? `<g transform="scale(${num(p.sx)} ${num(p.sy)})">${body}</g>` : '');

/** Planeta: onda del núcleo, disco y sombra plana que entra deslizándose. */
export function drawPlanet(p) {
  if (!p.visible) return '';
  let out = '';
  if (p.splash && p.splash.width > 0.05) {
    out += `<circle r="${num(p.splash.radius)}" fill="none" stroke="${COLORS.nucleo}" stroke-width="${num(p.splash.width)}"/>`;
  }
  if (p.shade > 0.0005) {
    // Disco en sombra y, encima, el disco iluminado corrido hacia la luz: queda una media luna.
    const k = p.shade * p.radius;
    out += `<circle r="${num(p.radius)}" fill="${COLORS.sombra}"/>`
      + `<circle cx="${num(LIGHT.x * k)}" cy="${num(LIGHT.y * k)}" r="${num(p.radius)}" fill="${p.color}" clip-path="url(#disco)"/>`;
  } else if (p.radius > 0.01) {
    out += `<circle r="${num(p.radius)}" fill="${p.color}"/>`;
  }
  return out;
}

/** Tramos del anillo que dejó el cohete, separados en detrás (z < 0) y delante. */
function ringRuns(sweep) {
  const runs = [];
  let current = null;
  const total = sweep.to - sweep.from;
  const steps = Math.max(1, Math.ceil(total / STEP));
  for (let i = 0; i <= steps; i += 1) {
    const p = orbitPoint(sweep.from + (total * i) / steps);
    const front = p.z >= 0;
    if (!current || current.front !== front) {
      current = { front, pts: current ? [current.pts[current.pts.length - 1]] : [] };
      runs.push(current);
    }
    current.pts.push(p);
  }
  return runs.filter((r) => r.pts.length > 1);
}

const line = (pts, dy = 0) => `M${pts.map((p) => `${num(p.x)} ${num(p.y + dy)}`).join('L')}`;
const band = (d, color, extra = '') => (d ? `<path d="${d}" fill="none" stroke="${color}" stroke-width="${RING.width}" stroke-linejoin="round"${extra}/>` : '');

/**
 * Anillo: detrás va el trazo entero (así no hay costuras en los extremos) y
 * delante, encima del planeta, solo los tramos con z ≥ 0 y su sombra sobre el disco.
 */
export function ringPaths(sweep) {
  if (!sweep) return { back: '', front: '', shadow: '' };
  const runs = ringRuns(sweep);
  const all = runs.length ? line(runs.flatMap((r, i) => (i ? r.pts.slice(1) : r.pts))) : '';
  const front = runs.filter((r) => r.front);
  return {
    back: band(all, COLORS.anillo),
    front: band(front.map((r) => line(r.pts)).join(''), COLORS.anillo),
    shadow: band(front.map((r) => line(r.pts, RING.width * 0.85)).join(''), COLORS.sombra, ' clip-path="url(#disco)"'),
  };
}

// Cohete con la punta hacia arriba y la base de las aletas en y = 0 (unidades de 70 de alto).
const BODY = 'M0 -70C13 -62 18 -46 18 -30V-10C18 -7 16 -5 13 -5H-13C-16 -5 -18 -7 -18 -10V-30C-18 -46 -13 -62 0 -70Z';
const NOSE = 'M0 -70C8.5 -65 13.5 -57 15.8 -48H-15.8C-13.5 -57 -8.5 -65 0 -70Z';
const FINS = 'M-17 -30C-27 -27 -32 -18 -32 -6C-32 -2 -29 0 -25 0H-17ZM17 -30C27 -27 32 -18 32 -6C32 -2 29 0 25 0H17Z';
const NOZZLE = 'M-3.5 -14H3.5V-3C3.5 -1.4 2 -0.6 0 -0.6C-2 -0.6 -3.5 -1.4 -3.5 -3Z';

function flame(length) {
  if (length < 0.4) return '';
  const end = length;
  return `<path d="M-6 -4C-6.5 ${num(end * 0.35)} -2 ${num(end * 0.8)} 0 ${num(end)}C2 ${num(end * 0.8)} 6.5 ${num(end * 0.35)} 6 -4Z" fill="${COLORS.llama}"/>`;
}

/** Cohete en su pose: rumbo, escorzo a lo largo del eje, escala por profundidad y aplastado sobre la base. */
export function drawRocket(rocket, flameLength) {
  if (!rocket.visible) return '';
  const s = rocket.depthScale * ROCKET.scale;
  const angle = (rocket.heading * 180) / Math.PI + 90;
  const { sx, sy } = rocket.squash;
  return `<g transform="translate(${num(rocket.pos.x)} ${num(rocket.pos.y)}) rotate(${num(angle)}) scale(${num(s * sx)} ${num(s * rocket.foreshorten * sy)}) translate(0 ${ROCKET.pivot})">`
    + flame(flameLength)
    + `<path d="${FINS}" fill="${COLORS.anillo}"/>`
    + `<path d="${BODY}" fill="${COLORS.cohete}"/>`
    + `<path d="${NOSE}${NOZZLE}" fill="${COLORS.anillo}"/>`
    + `<circle cy="-31" r="8.5" fill="${COLORS.marco}"/><circle cy="-31" r="5" fill="${COLORS.ventana}"/>`
    + '</g>';
}

/** Estrella de cuatro puntas con lados curvos. */
export function drawStars(stars) {
  return stars.filter((s) => s.scale > 0.01).map(({ x, y, r, color, scale }) => {
    const k = 0.18;
    return `<path transform="translate(${num(x)} ${num(y)}) scale(${num(r * scale)})" fill="${color}" `
      + `d="M0 -1C${k} -${k} ${k} -${k} 1 0C${k} ${k} ${k} ${k} 0 1C-${k} ${k} -${k} ${k} -1 0C-${k} -${k} -${k} -${k} 0 -1Z"/>`;
  }).join('');
}

/** Nombre: cada letra se mueve, gira y escala de forma uniforme alrededor de su centro. */
export function drawName(letters) {
  return letters.filter((l) => l.visible).map((l) => `<path fill="${l.color}" fill-rule="evenodd" d="${l.d}" `
    + `transform="translate(${num(l.pivot.x)} ${num(l.pivot.y + l.dy)}) rotate(${num(l.rotate)}) scale(${num(l.scale * l.unit)}) translate(${num(-l.center[0])} ${num(-l.center[1])})"/>`).join('');
}
