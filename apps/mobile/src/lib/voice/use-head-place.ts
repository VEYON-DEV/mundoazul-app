import { useIsFocused } from 'expo-router';
import { type ComponentRef, useEffect, useRef, useState } from 'react';
import { useWindowDimensions, type View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Facing } from '../../features/companion3d/head-motion';
import { micAnchors, type MicSlot } from './mic-anchor';
import { CANCEL_DP, type CancelToward } from './use-head-gesture';

/*
 * Dónde está la cabeza: su lugar en la ventana (para que la tarjeta del
 * asistente se ponga al lado sin taparla, vía mic-anchor), hacia dónde mira (al
 * centro) y cuánto se movió. Moverla corre su caja con left/top relativos, así
 * su lugar real y el área táctil siempre coinciden; nunca sale de la pantalla
 * ni de las barras del sistema, y al girar el teléfono vuelve a quedar dentro.
 * Se mide el marco de afuera, que no se mueve: la caja es marco + corrimiento,
 * sin restar a una medida vieja un corrimiento nuevo mientras se arrastra.
 */

/** Margen mínimo con los bordes y barras del sistema al mover la cabeza. */
const EDGE = 8;

type Offset = { x: number; y: number };

export function useHeadPlace(size: number, anchor: boolean, movable: boolean) {
  const focused = useIsFocused();
  const win = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const ref = useRef<ComponentRef<typeof View>>(null);
  const slot = useRef<MicSlot | null>(null);
  const [offset, setOffset] = useState<Offset>({ x: 0, y: 0 });
  const [look, setLook] = useState<{ facing: Facing; side: 'left' | 'right'; high: boolean; reach: number }>({ facing: -1, side: 'right', high: false, reach: 0 });
  const live = useRef({ offset, base: null as Offset | null, win, insets, size });
  live.current = { ...live.current, win, insets, size };

  const clamp = (o: Offset): Offset => {
    const { base, win: w, insets: i, size: d } = live.current;
    if (!base) return o;
    const fit = (v: number, min: number, max: number) => (min > max ? 0 : Math.min(max, Math.max(min, v)));
    return {
      x: fit(o.x, i.left + EDGE - base.x, w.width - i.right - EDGE - d - base.x),
      y: fit(o.y, i.top + EDGE - base.y, w.height - i.bottom - EDGE - d - base.y),
    };
  };
  /** Dónde queda la cabeza con este corrimiento: hacia dónde mira, sus pistas y la tarjeta del asistente. */
  const show = (o: Offset) => {
    const { base, win: w, size: d } = live.current;
    if (!base) return;
    const x = base.x + o.x;
    const y = base.y + o.y;
    const side = x + d / 2 > w.width / 2 ? 'right' : 'left';
    const high = y + d / 2 < w.height / 2;
    // Ancho disponible desde el borde de afuera de la cabeza hasta el otro lado de la pantalla.
    const reach = Math.round(side === 'right' ? x + d - EDGE : w.width - x - EDGE);
    setLook((l) => (l.side === side && l.high === high && l.reach === reach ? l : { facing: side === 'right' ? -1 : 1, side, high, reach }));
    slot.current?.update({ x, y, width: d, height: d });
  };
  const apply = (o: Offset) => {
    const prev = live.current.offset;
    if (prev.x === o.x && prev.y === o.y) return;
    live.current.offset = o;
    setOffset(o);
    show(o);
  };

  const measure = () => {
    ref.current?.measureInWindow((x, y, w, h) => {
      if (w <= 0 || h <= 0) return;
      live.current.base = { x, y };
      // Girar el teléfono o cambiar la pantalla de alrededor: vuelve a quedar dentro.
      const o = live.current.offset;
      const fixed = clamp(o);
      if (fixed.x !== o.x || fixed.y !== o.y) apply(fixed);
      else show(o);
    });
  };
  const latest = useRef(measure);
  latest.current = measure;

  useEffect(() => {
    latest.current();
  }, [win.width, win.height, insets.top, insets.bottom, insets.left, insets.right]);

  useEffect(() => {
    if (!anchor || !focused) return;
    slot.current = micAnchors.register(() => latest.current());
    latest.current();
    return () => {
      slot.current?.remove();
      slot.current = null;
    };
  }, [anchor, focused]);

  return {
    /** Para el marco de afuera (no se mueve); la cabeza va dentro con left/top = offset. */
    ref,
    onLayout: () => latest.current(),
    offset,
    ...look,
    /** Arrastre (dp): la cabeza sigue al dedo hasta el borde. */
    nudge(dx: number, dy: number) {
      if (movable) apply(clamp({ x: live.current.offset.x + dx, y: live.current.offset.y + dy }));
    },
    /** Cancelar desliza hacia arriba; hacia abajo solo si arriba no caben CANCEL_DP útiles y abajo hay más. */
    towardAt(y: number): CancelToward {
      const { win: w, insets: i } = live.current;
      const above = y - i.top;
      const below = w.height - i.bottom - y;
      return above < CANCEL_DP && below > above ? 'down' : 'up';
    },
    /** «Mover» del lector o del teclado: al otro lado de la pantalla, a la misma altura. */
    swap(): 'left' | 'right' | null {
      const { base, win: w, size: d, offset: o } = live.current;
      if (!movable || !base) return null;
      const target = clamp({ x: w.width - (base.x + o.x) - d - base.x, y: o.y });
      apply(target);
      return base.x + target.x + d / 2 > w.width / 2 ? 'right' : 'left';
    },
  };
}
