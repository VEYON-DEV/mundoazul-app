import type { AvatarConfig } from '@mundoazul/shared';
import { requireNativeView, requireOptionalNativeModule } from 'expo';
import { type ComponentType, memo, useEffect, useState } from 'react';
import { Platform, StyleSheet, type ViewProps } from 'react-native';
import { type HeadAppearance, prepareHeadAppearance } from './head-appearance';
import type { Facing, HeadPhase } from './head-motion';

/*
 * La cabeza 3D viva de tu personaje dentro de MundoAzul, dibujada por la misma
 * vista nativa de la ventana sobre otras apps (CompanionHeadView → Head3dView)
 * con los bytes de buildHeadPacket. Solo dibuja: no toca el micrófono ni
 * arranca servicios. Donde esa vista no existe (iOS, Android < 8, un APK
 * anterior) `liveHeadSupported` es false y quien la usa muestra su control sin
 * cara; si falla al dibujar avisa una vez con onUnavailable. Nunca otra cara.
 */

export interface LiveHeadProps {
  avatar: AvatarConfig;
  phase: HeadPhase;
  /** La frase que dice: una nueva mientras habla renueva su vaivén. */
  phrase: string;
  facing: Facing;
  /** false (pantalla sin foco, app en segundo plano): no dibuja y suelta la GPU. */
  active: boolean;
  size: number;
  /** Movimiento reducido. El nativo lee el ajuste del sistema; aquí solo lo usa el dibujo web. */
  still?: boolean;
  onUnavailable: (reason: string) => void;
}

interface NativeProps extends ViewProps {
  appearance: HeadAppearance | null;
  phase: HeadPhase;
  phrase: string;
  facing: Facing;
  active: boolean;
  onUnavailable: (e: { nativeEvent: { reason: string } }) => void;
}

type ExpoGlobal = { expo?: { getViewConfig?: (module: string, view?: string) => unknown } };

/** Un APK anterior tiene el módulo sin la vista: se pregunta por la vista, no solo por el módulo. */
function nativeView(): ComponentType<NativeProps> | null {
  if (Platform.OS !== 'android' || Number(Platform.Version) < 26) return null;
  try {
    const config = (globalThis as ExpoGlobal).expo?.getViewConfig?.('MundoCompanion');
    if (!requireOptionalNativeModule('MundoCompanion') || !config) return null;
    return requireNativeView<NativeProps>('MundoCompanion');
  } catch {
    return null;
  }
}

const NativeHead = nativeView();

export const liveHeadSupported = NativeHead !== null;

export const LiveHead = memo(function LiveHead({ avatar, phase, phrase, facing, active, size, onUnavailable }: LiveHeadProps) {
  const appearance = useAppearance(avatar, active, onUnavailable);
  if (!NativeHead) return null;
  return (
    <NativeHead
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.head, { width: size, height: size }]}
      appearance={appearance}
      phase={phase}
      phrase={phrase}
      facing={facing}
      active={active && appearance !== null}
      onUnavailable={(e) => onUnavailable(e.nativeEvent.reason)}
    />
  );
});

/**
 * Los bytes de la cabeza, armados fuera del render y solo mientras se ve. El
 * preparador comparte la caché con la ventana sobre otras apps; si no puede
 * armarla (HeadPacketError) se avisa como cabeza no disponible.
 */
function useAppearance(avatar: AvatarConfig, active: boolean, onUnavailable: (reason: string) => void): HeadAppearance | null {
  const [ready, setReady] = useState<{ avatar: AvatarConfig; appearance: HeadAppearance | null } | null>(null);
  useEffect(() => {
    if (!active || ready?.avatar === avatar) return;
    try {
      setReady({ avatar, appearance: prepareHeadAppearance(avatar) });
    } catch (error) {
      // Se anota el intento para no volver a armar (ni avisar) con este mismo personaje.
      setReady({ avatar, appearance: null });
      onUnavailable(error instanceof Error ? error.message : 'head_packet');
    }
  }, [active, avatar, ready, onUnavailable]);
  // Mientras llega la cabeza nueva se queda la anterior: nunca una cara a medias.
  return ready?.appearance ?? null;
}

const styles = StyleSheet.create({
  head: { backgroundColor: 'transparent' },
});
