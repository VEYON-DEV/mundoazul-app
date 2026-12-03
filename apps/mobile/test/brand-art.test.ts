import { describe, expect, it } from 'vitest';
import {
  BRAND_COLORS,
  LOCKUP_BOX,
  STARTUP_BOX,
  coreSvg,
  lockupSvg,
  monochromeSvg,
  startupFrameSvg,
  symbolSvg,
  viewBoxOf,
} from '../src/features/brand/brand-art';
import provenance from '../src/features/brand/motion/provenance.json';
import { renderFrame } from '../src/features/brand/motion/scene.js';

async function sha256(text: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}
const colorsIn = (svg: string) => new Set(svg.match(/#[0-9A-Fa-f]{6}/g));

describe('la marca aprobada', () => {
  // Los hashes de cada archivo fuente los revisa `node scripts/brand-assets.mjs check`.
  it('el renderer dibuja los mismos 192 fotogramas aprobados', async () => {
    const frames = Array.from({ length: provenance.frames.count }, (_, f) => renderFrame(f));
    expect(await sha256(frames.join(''))).toBe(provenance.frames.sha256OfAllRenderFrameSvg);
  });

  it('el arranque recorta cada fotograma a la misma caja con su proporción', () => {
    const svg = startupFrameSvg(120);
    expect(svg).toContain(`viewBox="${viewBoxOf(STARTUP_BOX)}"`);
    expect(svg).toContain(`width="${STARTUP_BOX.width}" height="${STARTUP_BOX.height}"`);
    expect(startupFrameSvg(120)).toBe(svg);
  });

  it('sobre fondo claro el nombre usa azul noche y azul planeta, y el cohete sigue blanco', () => {
    const light = lockupSvg({ background: false, onLight: true });
    const text = light.slice(light.indexOf('<g id="texto">'));
    expect(colorsIn(text)).toEqual(new Set([BRAND_COLORS.navy, BRAND_COLORS.blue]));
    expect(light).not.toContain('id="fondo"');
    expect(light.match(/#FFFFFF/g)).toHaveLength(1);
    expect(lockupSvg()).toContain(`viewBox="${viewBoxOf(LOCKUP_BOX)}"`);
  });

  it('el símbolo no lleva nombre y el monocromo usa una sola tinta con recortes', () => {
    expect(symbolSvg(216, true)).not.toContain('id="texto"');
    expect(colorsIn(monochromeSvg(320))).toEqual(new Set(['#FFFFFF', '#000000']));
    expect(coreSvg()).toContain(`fill="${BRAND_COLORS.sky}"`);
  });
});
