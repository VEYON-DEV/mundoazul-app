import { describe, expect, it } from 'vitest';
import { MIC_GAP, NORMAL_SHARE, placeCard, type PlacementInput } from '../src/lib/voice/assistant-placement';

const PHONE = { width: 369, height: 800 };
const INSETS = { top: 32, bottom: 24 };
/** Micrófono abajo a la derecha, sobre la tarjeta de las islas (Mi mundo). */
const WORLD_MIC = { x: 299, y: 420, width: 58, height: 58 };
/** Micrófono arriba a la derecha, en el encabezado de una actividad o de Mi casa. */
const HEADER_MIC = { x: 299, y: 40, width: 58, height: 58 };
/** El halo del micrófono crece 6 px a cada lado mientras escucha. */
const HALO = 6;

const input = (over: Partial<PlacementInput>): PlacementInput => ({
  area: PHONE, insets: INSETS, mic: WORLD_MIC, stageTop: null, keyboard: 0, expanded: false, ...over,
});

/** Lo más que puede llegar a ocupar la tarjeta, de arriba abajo. */
function span(p: ReturnType<typeof placeCard>, height: number) {
  return p.edge === 'top' ? { top: p.offset, bottom: p.offset + p.maxHeight } : { top: height - p.offset - p.maxHeight, bottom: height - p.offset };
}

describe('lugar de la tarjeta del asistente', () => {
  it('con el micrófono abajo sale encima de él, en un 30 % del alto y apuntándolo', () => {
    const p = placeCard(input({}));
    expect(p).toMatchObject({ edge: 'bottom', ownMic: false });
    expect(p.offset).toBe(PHONE.height - WORLD_MIC.y + MIC_GAP);
    expect(p.maxHeight).toBeLessThanOrEqual(PHONE.height * NORMAL_SHARE);
    expect(p.tail).toBe(WORLD_MIC.x + WORLD_MIC.width / 2 - 10);
  });

  it('con el micrófono arriba sale debajo, sin subir sobre los controles del escenario', () => {
    const p = placeCard(input({ mic: HEADER_MIC }));
    expect(p).toMatchObject({ edge: 'top', offset: HEADER_MIC.y + HEADER_MIC.height + MIC_GAP, ownMic: false });
    expect(p.maxHeight).toBeLessThanOrEqual(PHONE.height * NORMAL_SHARE);
    const staged = placeCard(input({ mic: HEADER_MIC, stageTop: 180 }));
    expect(staged.offset).toBe(180);
    expect(staged.tail).toBeNull();
  });

  it('«Ver todo» crece hasta el borde libre, sin pasar la muesca ni el micrófono', () => {
    const p = placeCard(input({ expanded: true }));
    const s = span(p, PHONE.height);
    expect(p.maxHeight).toBeGreaterThan(PHONE.height * NORMAL_SHARE);
    expect(s.top).toBeGreaterThanOrEqual(INSETS.top);
    expect(s.bottom).toBeLessThanOrEqual(WORLD_MIC.y - HALO);
  });

  it('sin micrófono a la vista va arriba y lleva el suyo', () => {
    for (const mic of [null, { ...WORLD_MIC, y: 900 }, { ...WORLD_MIC, y: -80 }]) {
      const p = placeCard(input({ mic }));
      expect(p).toMatchObject({ edge: 'top', ownMic: true, tail: null });
      expect(p.offset).toBeGreaterThanOrEqual(INSETS.top);
    }
  });

  it('con el teclado abierto queda encima del teclado y el piquito no apunta a nada', () => {
    const p = placeCard(input({ keyboard: 420 }));
    expect(p).toMatchObject({ edge: 'bottom', offset: 430, tail: null });
    expect(span(p, PHONE.height).top).toBeGreaterThanOrEqual(INSETS.top);
    const header = placeCard(input({ mic: HEADER_MIC, keyboard: 320 }));
    expect(span(header, PHONE.height).bottom).toBeLessThanOrEqual(PHONE.height - 320);
  });

  it('en ningún tamaño ni lugar del micrófono la tarjeta lo tapa', () => {
    for (const area of [{ width: 360, height: 640 }, PHONE, { width: 412, height: 915 }]) {
      for (let y = 0; y + 58 <= area.height; y += 20) {
        for (const expanded of [false, true]) {
          const mic = { x: area.width - 70, y, width: 58, height: 58 };
          const p = placeCard({ area, insets: INSETS, mic, stageTop: null, keyboard: 0, expanded });
          const s = span(p, area.height);
          const clear = s.bottom <= mic.y - HALO || s.top >= mic.y + mic.height + HALO;
          expect(clear, `mic y=${y} en ${area.height}${expanded ? ' (ver todo)' : ''}`).toBe(true);
          if (!expanded) expect(p.maxHeight).toBeLessThanOrEqual(Math.max(140, area.height * NORMAL_SHARE));
        }
      }
    }
  });
});
