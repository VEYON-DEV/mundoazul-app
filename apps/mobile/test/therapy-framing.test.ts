import { createRoot } from '@react-three/fiber';
import { act, createElement } from 'react';
import type { WebGLRenderer } from 'three';
import { afterEach, expect, it, vi } from 'vitest';
import { useTherapy, type Therapy } from '../src/features/actividades/movimiento/use-therapy';

vi.mock('expo-router', () => ({ useIsFocused: () => true }));
vi.mock('../modules/smart-camera', () => ({ askCamera: async () => true, smartCameraAvailable: true }));
vi.mock('../src/api/queries', () => ({ useMe: () => ({}) }));
vi.mock('../src/lib/feedback', () => ({ prefersReducedMotion: () => false, success: vi.fn(), tap: vi.fn() }));
vi.mock('../src/lib/use-foreground', () => ({ useForeground: () => foreground }));
vi.mock('../src/lib/voice', () => ({ useVoice: () => voice, useVoiceCommands: vi.fn() }));
vi.mock('../src/features/actividades/movimiento/passport', () => ({ saveLetter: vi.fn() }));

const voice = { stop: vi.fn(), speaking: false, interacting: false };
let foreground = true;

afterEach(() => {
  foreground = true;
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it.each(['Pausa', 'pauseOnBlur'])('retoma el encuadre tras %s sin que la cámara repita «Te veo»', async (cause) => {
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const root = createRoot({} as HTMLCanvasElement);
  const gl = { render: vi.fn(), setPixelRatio: vi.fn(), setSize: vi.fn() };
  await root.configure({ gl: gl as unknown as WebGLRenderer, frameloop: 'never', dpr: 1 });
  let therapy!: Therapy;
  const onComplete = vi.fn();
  function Framing() {
    therapy = useTherapy({ say: async () => true, onComplete });
    return null;
  }
  const render = () => act(async () => { root.render(createElement(Framing)); });
  try {
    await render();
    await act(() => therapy.start(true));
    expect(therapy.setup).toBe('encuadre');
    await act(() => therapy.onSeen(true));
    await act(() => { vi.advanceTimersByTime(900); });

    if (cause === 'Pausa') await act(() => therapy.pause());
    else {
      foreground = false;
      await render();
    }
    expect(therapy.paused).toBe(true);
    await act(() => { vi.advanceTimersByTime(2000); });
    expect(therapy.setup).toBe('encuadre');

    foreground = true;
    await render();
    await act(() => therapy.resume());
    await act(() => { vi.advanceTimersByTime(1499); });
    expect(therapy.setup).toBe('encuadre');
    await act(() => { vi.advanceTimersByTime(1); });
    expect(therapy.setup).toBeNull();
    expect(therapy.s.kind).toBe('equilibrio');
    expect(therapy.mode).toBe('mira');
    expect(onComplete).not.toHaveBeenCalled();
  } finally {
    await act(() => root.unmount());
  }
});
