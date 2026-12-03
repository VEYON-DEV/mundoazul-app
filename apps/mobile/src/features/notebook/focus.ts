import { AccessibilityInfo, Platform, type GestureResponderEvent } from 'react-native';

/*
 * El foco del teclado (web) o del lector de pantalla (celular): se guarda lo
 * que abrió un diálogo para volver ahí al cerrarlo.
 */

/** Lo que tiene el foco ahora: en la web, el elemento activo; en el celular, el botón tocado. */
export function focusOrigin(e?: GestureResponderEvent): unknown {
  if (Platform.OS === 'web') return typeof document === 'undefined' ? null : document.activeElement;
  return e?.currentTarget ?? null;
}

/** Lleva el foco a un elemento montado; si ya no existe, no hace nada. */
export function moveFocus(node: unknown): void {
  if (!node || typeof node !== 'object') return;
  if (Platform.OS === 'web') {
    const el = node as HTMLElement;
    if (el.isConnected !== false) el.focus?.();
    return;
  }
  try {
    AccessibilityInfo.sendAccessibilityEvent(node as Parameters<typeof AccessibilityInfo.sendAccessibilityEvent>[0], 'focus');
  } catch {
    // El elemento se desmontó (por ejemplo, el dato que se acaba de quitar): el lector conserva su foco.
  }
}
