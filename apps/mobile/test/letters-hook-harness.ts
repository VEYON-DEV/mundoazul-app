import { createRoot } from '@react-three/fiber';
import { act, createElement, type ReactElement } from 'react';
import type { WebGLRenderer } from 'three';
import { vi } from 'vitest';

export async function probarHook<T>(hook: () => T, envolver: (node: ReactElement) => ReactElement = (node) => node) {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const root = createRoot({} as HTMLCanvasElement);
  await root.configure({
    gl: { render: vi.fn(), setPixelRatio: vi.fn(), setSize: vi.fn() } as unknown as WebGLRenderer,
    frameloop: 'never', dpr: 1,
  });
  let value: T;
  function Hook() {
    value = hook();
    return null;
  }
  const renderizar = () => act(async () => { root.render(envolver(createElement(Hook))); });
  await renderizar();
  return { actual: () => value, renderizar, desmontar: async () => { await act(async () => { root.unmount(); }); } };
}
