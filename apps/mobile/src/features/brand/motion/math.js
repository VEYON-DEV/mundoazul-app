/*
 * Utilidades puras y deterministas: interpolación, curvas de tiempo, vectores,
 * color y resortes. Nada aquí depende del navegador ni del reloj.
 */

export const TAU = Math.PI * 2;
export const DEG = Math.PI / 180;

export const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
export const lerp = (a, b, t) => a + (b - a) * t;
/** Progreso 0..1 de `t` dentro de [a, b]. */
export const span = (t, a, b) => clamp((t - a) / (b - a));
export const smoothstep = (t) => t * t * (3 - 2 * t);
export const easeOutCubic = (t) => 1 - (1 - t) ** 3;
export const easeOutQuad = (t) => 1 - (1 - t) * (1 - t);
export const easeInOutSine = (t) => (1 - Math.cos(Math.PI * t)) / 2;

/** Formatea un número para SVG con dos decimales como máximo. */
export const num = (v) => {
  const r = Math.round(v * 100) / 100;
  return Object.is(r, -0) ? '0' : String(r);
};

// ── Vectores 2D y 3D (y crece hacia abajo, z hacia la cámara) ────────────────

export const add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y, z: (a.z ?? 0) + (b.z ?? 0) });
export const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: (a.z ?? 0) - (b.z ?? 0) });
export const scale = (a, k) => ({ x: a.x * k, y: a.y * k, z: (a.z ?? 0) * k });
export const len2 = (a) => Math.hypot(a.x, a.y);
export const len3 = (a) => Math.hypot(a.x, a.y, a.z ?? 0);
export const rotate2 = (a, rad) => ({
  x: a.x * Math.cos(rad) - a.y * Math.sin(rad),
  y: a.x * Math.sin(rad) + a.y * Math.cos(rad),
  z: a.z ?? 0,
});

/** Bézier cúbica en 3D y su derivada respecto de u. */
export function bezier(p0, p1, p2, p3, u) {
  const k = 1 - u;
  const w = [k * k * k, 3 * k * k * u, 3 * k * u * u, u * u * u];
  return {
    x: w[0] * p0.x + w[1] * p1.x + w[2] * p2.x + w[3] * p3.x,
    y: w[0] * p0.y + w[1] * p1.y + w[2] * p2.y + w[3] * p3.y,
    z: w[0] * p0.z + w[1] * p1.z + w[2] * p2.z + w[3] * p3.z,
  };
}

export function bezierTangent(p0, p1, p2, p3, u) {
  const k = 1 - u;
  const w = [3 * k * k, 6 * k * u, 3 * u * u];
  const d = (a, b) => ({ x: b.x - a.x, y: b.y - a.y, z: b.z - a.z });
  const [a, b, c] = [d(p0, p1), d(p1, p2), d(p2, p3)];
  return {
    x: w[0] * a.x + w[1] * b.x + w[2] * c.x,
    y: w[0] * a.y + w[1] * b.y + w[2] * c.y,
    z: w[0] * a.z + w[1] * b.z + w[2] * c.z,
  };
}

/** Interpola ángulos por el camino corto. */
export function lerpAngle(a, b, t) {
  const d = Math.atan2(Math.sin(b - a), Math.cos(b - a));
  return a + d * t;
}

// ── Color ────────────────────────────────────────────────────────────────────

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const hex = (c) => `#${c.map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('')}`;
export const mix = (a, b, t) => {
  const [ca, cb] = [rgb(a), rgb(b)];
  return hex(ca.map((v, i) => lerp(v, cb[i], clamp(t))));
};

// ── Resortes amortiguados (el rebote del estilo) ─────────────────────────────

/**
 * Respuesta de un resorte que va de 0 a 1 desde τ = 0 (fotogramas). `w` es la
 * frecuencia en radianes por fotograma y `z` el amortiguamiento (< 1 rebota).
 */
export function spring(tau, w = 0.6, z = 0.55) {
  if (tau <= 0) return 0;
  const wd = w * Math.sqrt(1 - z * z);
  return 1 - Math.exp(-z * w * tau) * (Math.cos(wd * tau) + ((z * w) / wd) * Math.sin(wd * tau));
}

/** Oscilación que nace en 0 con pendiente `w·√(1−z²)` y se apaga: para aplastar y estirar. */
export function wobble(tau, w = 0.5, z = 0.3) {
  if (tau <= 0) return 0;
  const wd = w * Math.sqrt(1 - z * z);
  return Math.exp(-z * w * tau) * Math.sin(wd * tau);
}
