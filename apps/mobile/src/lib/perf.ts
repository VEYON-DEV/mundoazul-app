/** Memoria de JavaScript (Hermes), en MB; null si el motor no la informa. */
function jsHeapMb(): number | null {
  const stats = (globalThis as { HermesInternal?: { getInstrumentedStats?: () => { js_heapSize?: number } } }).HermesInternal?.getInstrumentedStats?.();
  return stats?.js_heapSize ? Math.round(stats.js_heapSize / 1048576) : null;
}

/** Solo en desarrollo: cuenta cuadros por segundo de un lienzo 3D (y la memoria de JS) y los escribe en el log cada 3 s. */
export function createFpsMeter(name: string) {
  let frames = 0;
  let time = 0;
  return (dt: number) => {
    if (!__DEV__) return;
    frames += 1;
    time += dt;
    if (time >= 3) {
      const heap = jsHeapMb();
      console.log(`[fps] ${name}: ${(frames / time).toFixed(1)}${heap === null ? '' : ` · JS ${heap} MB`}`);
      frames = 0;
      time = 0;
    }
  };
}
