import { type ComponentRef, useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard, Platform, useWindowDimensions, type View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { placeCard, type Placement } from './assistant-placement';
import { micAnchors, useMicAnchor } from './mic-anchor';

interface Frame {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Medidas de la tarjeta del asistente con lo que hay en pantalla: el micrófono
 * a la vista, el teclado, la muesca y la barra de gestos (ver placeCard). Con
 * letra grande (`compact`) tu personaje se achica para dejar sitio al texto.
 * `area` va en la vista que cubre la ventana: así el micrófono, medido en la
 * ventana, se pasa a sus coordenadas aunque Android corra el origen.
 */
export function useCardPlacement({ stageTop, expanded, phase }: { stageTop: number | null; expanded: boolean; phase: string }) {
  const screen = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardHeight();
  const mic = useMicAnchor();
  const area = useRef<ComponentRef<typeof View>>(null);
  const [frame, setFrame] = useState<Frame | null>(null);
  const onAreaLayout = useCallback(() => {
    area.current?.measureInWindow((x, y, width, height) => {
      if (width > 0 && height > 0) setFrame((f) => (f && f.x === x && f.y === y && f.width === width && f.height === height ? f : { x, y, width, height }));
    });
  }, []);

  // El micrófono pudo moverse con su pantalla sin cambiar de tamaño: en cada paso de la charla se vuelve a medir.
  useEffect(() => {
    if (phase !== 'hidden') micAnchors.remeasure();
  }, [phase]);

  const origin = frame ?? { x: 0, y: 0, width: screen.width, height: screen.height };
  const placement: Placement = placeCard({
    area: { width: origin.width, height: origin.height },
    insets,
    mic: mic && { ...mic, x: mic.x - origin.x, y: mic.y - origin.y },
    stageTop,
    keyboard,
    expanded,
  });
  const compact = screen.width < 380 || screen.height < 700 || screen.fontScale > 1.3;
  return { ...placement, compact, area, onAreaLayout };
}

function useKeyboardHeight(): number {
  const [h, setH] = useState(0);
  useEffect(() => {
    // iOS avisa antes de mostrarse (sin salto); Android solo cuando ya está.
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', (e) => setH(e.endCoordinates.height));
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setH(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return h;
}
