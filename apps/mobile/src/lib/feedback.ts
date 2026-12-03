import * as Haptics from 'expo-haptics';
import { AccessibilityInfo, Platform } from 'react-native';

/** Vibración suave al tocar (no hace nada en web). */
export function tap(): void {
  if (Platform.OS !== 'web') void Haptics.selectionAsync();
}

export function success(): void {
  if (Platform.OS !== 'web') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
}

let reduceMotion = false;
void AccessibilityInfo.isReduceMotionEnabled().then((v) => (reduceMotion = v));
AccessibilityInfo.addEventListener('reduceMotionChanged', (v) => (reduceMotion = v));

/** Movimiento reducido: sin vuelos de cámara ni giros automáticos. */
export function prefersReducedMotion(): boolean {
  return reduceMotion;
}
