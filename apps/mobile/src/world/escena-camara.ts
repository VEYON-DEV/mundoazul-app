import type { EscenaCamara } from './escena-encuadres';

export function prepararCamara(c: EscenaCamara, phi: number, w: number, h: number) {
  const yaw = phi + c.dyaw;
  const ppu = h / (2 * c.r * Math.tan((c.fov * Math.PI) / 360));
  const px = c.x * w;
  const py = c.feet * h - c.look * ppu;
  return {
    posicion: [Math.sin(yaw) * c.r, c.hc, Math.cos(yaw) * c.r] as const,
    objetivo: [0, c.look, 0] as const,
    aspect: w / h,
    fov: c.fov,
    offset: [w, h, w / 2 - px, h / 2 - py, w, h] as const,
  };
}
