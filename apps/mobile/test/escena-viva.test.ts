import { DEFAULT_AVATAR } from '@mundoazul/shared';
import { createRoot } from '@react-three/fiber';
import React, { act, createElement, useState } from 'react';
import type { WebGLRenderer } from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import { escenaGl } from '../src/world/escena-gl';
import type { EscenaSurfaceProps } from '../src/world/escena-viva-types';
import { EscenaViva } from '../src/world/escena-viva';

let surface: EscenaSurfaceProps | undefined;
vi.mock('../src/world/escena-superficie', () => ({
  EscenaSurface: (props: EscenaSurfaceProps) => { surface = props; return null; },
}));

afterEach(() => {
  surface = undefined;
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it.each([false, true])('cede el candado al agotar el plazo (contexto creado: %s)', async (contextCreated) => {
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('React', React);
  const root = createRoot({} as HTMLCanvasElement);
  const gl = { render: vi.fn(), setPixelRatio: vi.fn(), setSize: vi.fn() };
  await root.configure({ gl: gl as unknown as WebGLRenderer, frameloop: 'never', dpr: 1 });
  const owner = Symbol('escena de prueba');
  const report = vi.fn();
  function Scene() {
    const [show, setShow] = useState(true);
    return show ? createElement(EscenaViva, {
      owner, avatar: DEFAULT_AVATAR, island: 'movimiento', uso: 'isla',
      onListo(ready) { report(ready); if (!ready) setShow(false); },
    }) : null;
  }
  const tick = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });
  try {
    await act(() => { root.render(createElement(Scene)); });
    expect(escenaGl.snapshot().live).toBe(owner);
    if (contextCreated) {
      await tick(7000);
      surface!.onContextCreate();
    }
    await tick(7999);
    expect(report).not.toHaveBeenCalled();
    await tick(1);
    expect(report).toHaveBeenCalledExactlyOnceWith(false);
    expect(escenaGl.snapshot().live).toBeNull();
  } finally {
    await act(() => root.unmount());
  }
});
