import { describe, expect, it } from 'vitest';
import type { FaceBox, FaceEvent, PoseEvent } from '../modules/smart-camera';
import { P } from '../src/features/actividades/movimiento/pose';
import { checkBody, checkFace, ShotTimer } from '../src/features/avatar/photo-check';

/** Cara bien puesta en el óvalo, de frente y con luz; se puede cambiar algo. */
function face(over: Partial<FaceBox> = {}, frame: Partial<FaceEvent> = {}): FaceEvent {
  return {
    width: 480,
    height: 640,
    light: 0.5,
    faces: 1,
    face: { x: 0.3, y: 0.25, w: 0.4, h: 0.4, yaw: 2, roll: -1, eyesOpen: 0.9, ...over },
    ...frame,
  };
}

/** Persona de pie de la cabeza a los pies, al centro. */
function standing(over: Partial<Record<number, [number, number]>> = {}, light = 0.5): PoseEvent {
  const base: Record<number, [number, number]> = {
    [P.nose]: [0.5, 0.12],
    [P.hipL]: [0.46, 0.5],
    [P.hipR]: [0.54, 0.5],
    [P.ankleL]: [0.47, 0.9],
    [P.ankleR]: [0.53, 0.9],
    ...over,
  };
  const landmarks = Object.entries(base).map(([type, [x, y]]) => ({ type: Number(type), x, y, v: 0.95 }));
  return { width: 480, height: 640, light, landmarks };
}

describe('revisar la foto de la cara', () => {
  it('lista cuando está de frente, centrada, cerca y con luz', () => {
    expect(checkFace(face())).toEqual({ ok: true, tip: expect.stringContaining('perfecto') });
  });

  it('pide luz antes que todo lo demás', () => {
    expect(checkFace(face({ w: 0.1 }, { light: 0.1 })).tip).toMatch(/luz/);
  });

  it('dice qué corregir: sin cara, lejos, de costado, ojos cerrados', () => {
    expect(checkFace({ width: 480, height: 640, light: 0.5, faces: 0 }).tip).toMatch(/óvalo/);
    expect(checkFace(face({ x: 0.4, y: 0.35, w: 0.2, h: 0.2 })).tip).toMatch(/Acerca/);
    expect(checkFace(face({ yaw: 25 })).tip).toMatch(/de frente/);
    expect(checkFace(face({ eyesOpen: 0.1 })).tip).toMatch(/ojos/);
    expect(checkFace(face({ x: 0.55 })).tip).toMatch(/centro/);
  });

  it('no se queja de los ojos si la cámara no pudo saberlo', () => {
    expect(checkFace(face({ eyesOpen: -1 })).ok).toBe(true);
  });
});

describe('revisar la foto de cuerpo entero', () => {
  it('lista con la persona entera al centro', () => {
    expect(checkBody(standing()).ok).toBe(true);
  });

  it('pide que se vean los pies, que se acerque o que se centre', () => {
    const cut = standing();
    cut.landmarks = cut.landmarks.map((p) => (p.type === P.ankleL ? { ...p, v: 0.1 } : p));
    expect(checkBody(cut).tip).toMatch(/cabeza a los pies/);
    expect(checkBody(standing({ [P.nose]: [0.5, 0.4], [P.ankleL]: [0.47, 0.75], [P.ankleR]: [0.53, 0.75] })).tip).toMatch(/cerca/);
    expect(checkBody(standing({ [P.hipL]: [0.16, 0.5], [P.hipR]: [0.24, 0.5] })).tip).toMatch(/centro/);
  });
});

describe('cuenta regresiva de la foto', () => {
  it('empieza tras un momento bien, cuenta 3, 2, 1 y dispara', () => {
    const t = new ShotTimer();
    expect(t.push(true, 0)).toBeNull();
    expect(t.push(true, 1000)).toBe(3);
    expect(t.push(true, 2100)).toBe(2);
    expect(t.push(true, 3100)).toBe(1);
    expect(t.push(true, 4000)).toBe(0);
  });

  it('un parpadeo no la corta, pero moverse un rato sí', () => {
    const t = new ShotTimer();
    t.push(true, 0);
    t.push(true, 1000);
    expect(t.push(false, 1500)).toBe(3);
    expect(t.push(true, 2100)).toBe(2);
    expect(t.push(false, 2200)).toBe(2);
    expect(t.push(false, 2900)).toBeNull();
    expect(t.push(true, 3000)).toBeNull();
  });
});
