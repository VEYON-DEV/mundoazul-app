import { useMemo, useState } from 'react';
import type { LayoutChangeEvent } from 'react-native';

/** Hueco libre del escenario, en fracciones (0 a 1) desde arriba a la izquierda. */
export interface StageFrame {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

interface Edges {
  width: number;
  height: number;
  top: number;
  bottom: number;
  left: number;
  right: number;
}

const EMPTY: Edges = { width: 0, height: 0, top: 0, bottom: 0, left: 0, right: 0 };

/**
 * Escenario a pantalla completa con la interfaz flotando encima: mide lo que
 * tapa cada lado (cabecera, panel de abajo, columnas de los costados) para que
 * la cámara ponga al personaje en el hueco que queda libre. Cada pieza
 * flotante es hija directa del escenario y pasa el `onLayout` del lado que tapa;
 * una columna de costado puede descontar (`inset`) lo que solo usan sus etiquetas.
 */
export function useStageFrame() {
  const [edges, setEdges] = useState<Edges>(EMPTY);
  const on = useMemo(() => {
    const set = (patch: Partial<Edges>) =>
      setEdges((prev) => ((Object.keys(patch) as (keyof Edges)[]).every((k) => Math.abs(prev[k] - patch[k]!) < 1) ? prev : { ...prev, ...patch }));
    const box = (e: LayoutChangeEvent) => e.nativeEvent.layout;
    return {
      root: (e: LayoutChangeEvent) => set({ width: box(e).width, height: box(e).height }),
      top: (e: LayoutChangeEvent) => set({ top: box(e).y + box(e).height }),
      bottom: (e: LayoutChangeEvent) => set({ bottom: box(e).y }),
      left: (e: LayoutChangeEvent, inset = 0) => set({ left: box(e).x + box(e).width - inset }),
      right: (e: LayoutChangeEvent, inset = 0) => set({ right: box(e).x + inset }),
    };
  }, []);
  const frame = useMemo<StageFrame | undefined>(() => {
    const { width, height } = edges;
    if (!width || !height) return undefined;
    const bottom = edges.bottom > edges.top ? edges.bottom : height;
    const right = edges.right > edges.left ? edges.right : width;
    return { left: edges.left / width, top: edges.top / height, right: right / width, bottom: bottom / height };
  }, [edges]);
  return { frame, edges, on };
}
