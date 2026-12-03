import { describe, expect, it } from 'vitest';
import { prepararCamara } from '../src/world/escena-camara';
import { escenaGl, nextEscenaGl, type EscenaGlState } from '../src/world/escena-gl';

describe('cámara de Escena', () => {
  it('aplica el giro de la persona y el encuadre en píxeles del prototipo', () => {
    const result = prepararCamara({ r: 5, hc: 2, dyaw: Math.PI / 4, look: 1, fov: 90, feet: 0.8, x: 0.25 }, Math.PI / 4, 400, 200);
    expect(result.posicion[0]).toBeCloseTo(5);
    expect(result.posicion[1]).toBe(2);
    expect(result.posicion[2]).toBeCloseTo(0);
    expect(result.objetivo).toEqual([0, 1, 0]);
    expect(result.fov).toBe(90);
    expect(result.aspect).toBe(2);
    expect(result.offset).toEqual([400, 200, 100, -40, 400, 200]);
  });
});

describe('candado de Escena', () => {
  it('solo admite a un dueño y un tercero no puede liberar su contexto', () => {
    const a = Symbol('a'), b = Symbol('b');
    const start: EscenaGlState = { live: null, captures: 0 };
    const first = nextEscenaGl(start, { kind: 'claim', owner: a });
    expect(first.live).toBe(a);
    expect(nextEscenaGl(first, { kind: 'claim', owner: b })).toBe(first);
    expect(nextEscenaGl(first, { kind: 'release', owner: b })).toBe(first);
    expect(nextEscenaGl(first, { kind: 'release', owner: a })).toEqual(start);
  });

  it('espera la liberación del lienzo y bloquea el siguiente hasta terminar la captura', async () => {
    const release = escenaGl.claimLive(Symbol('lienzo-vivo'));
    expect(release).not.toBeNull();
    let drawing = false;
    let finish!: () => void;
    const finishCapture = escenaGl.queueCapture();
    const done = escenaGl.waitForLiveRelease().then(async () => {
      drawing = true;
      await new Promise<void>((resolve) => { finish = resolve; });
      return 'uri';
    }).finally(finishCapture);
    expect(drawing).toBe(false);
    release?.();
    await new Promise<void>(queueMicrotask);
    expect(drawing).toBe(true);
    expect(escenaGl.claimLive(Symbol('otro'))).toBeNull();
    finish();
    expect(await done).toBe('uri');
    const next = escenaGl.claimLive(Symbol('siguiente'));
    expect(next).not.toBeNull();
    next?.();
  });

  it('bloquea el lienzo antes de que empiece la primera captura y hasta terminar todo lo encolado', () => {
    const endFirst = escenaGl.queueCapture();
    const endSecond = escenaGl.queueCapture();
    expect(escenaGl.claimLive(Symbol('hero'))).toBeNull();
    endFirst();
    expect(escenaGl.claimLive(Symbol('hero'))).toBeNull();
    endSecond();
    const release = escenaGl.claimLive(Symbol('hero'));
    expect(release).not.toBeNull();
    release?.();
  });
});

describe('composición de Escena', () => {
  it('arma una isla real con el personaje y conserva el fondo transparente sin GPU', async () => {
    const { DEFAULT_AVATAR } = await import('@mundoazul/shared');
    const { buildEscena } = await import('../src/world/escena-modelo');
    const frame = buildEscena(DEFAULT_AVATAR, 'mente', 'isla');
    try {
      frame.resize(360, 460);
      frame.step(1 / 30);
      expect(frame.scene.background).toBeNull();
      expect(frame.scene.fog?.color.getHexString()).toBe('eee8ff');
      expect(frame.camera.aspect).toBeCloseTo(360 / 460);
      expect(frame.camera.view?.enabled).toBe(true);
      expect(frame.scene.children.filter((child) => child.type === 'Group')).toHaveLength(2);
    } finally {
      frame.dispose();
    }
  });
});
