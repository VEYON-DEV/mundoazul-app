import type { AvatarConfig } from '@mundoazul/shared';
import { LinearGradient } from 'expo-linear-gradient';
import { type ReactNode, type Ref, useMemo, useRef } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import type Svg from 'react-native-svg';
import { usePreview } from '../lib/previews/usePreview';
import { mirrorPreview } from '../world/avatar-sample-preview';
import { type Expression, FaceDrawing } from './avatar-face-drawing';

export type { Expression } from './avatar-face-drawing';

/*
 * Retrato de tu personaje: su cara en 3D, la misma del espejo del probador,
 * dibujada una sola vez por el dibujante de miniaturas compartido (nunca un
 * lienzo 3D por retrato) y reusada en el saludo, las burbujas del guía, la
 * tarjeta del asistente y los avisos. Mientras llega la primera imagen queda el
 * fondo suave, nunca una cara distinta; después, la última imagen se queda hasta
 * que llega la nueva. El dibujo vectorial solo aparece si el celular no puede
 * dibujar en 3D, o con `svgRef` (los retratos PNG para la ventana sobre otras apps).
 */

const BACKDROP = ['#BFE3FF', '#E9F5FF'] as const;

export function AvatarFace({
  config,
  size = 56,
  background = true,
  expression = 'neutral',
  mouthOpen = 0,
  eyesClosed = false,
  svgRef,
}: {
  config: AvatarConfig;
  size?: number;
  background?: boolean;
  /** Gesto del dibujo vectorial; la cara en 3D es quieta (la vida se la da quien la contiene). */
  expression?: Expression;
  /** 0..1 mientras habla: abre la boca del dibujo vectorial. */
  mouthOpen?: number;
  /** Parpadeo del dibujo vectorial. */
  eyesClosed?: boolean;
  /** Solo para pasar el retrato a PNG (el personaje sobre otras apps): dibuja la versión vectorial. */
  svgRef?: Ref<Svg>;
}) {
  const drawing = (backdrop: boolean) => (
    <FaceDrawing config={config} size={size} background={backdrop} expression={expression} mouthOpen={mouthOpen} eyesClosed={eyesClosed} svgRef={svgRef} />
  );
  if (svgRef) return drawing(background);
  return <Portrait config={config} size={size} background={background} fallback={drawing(false)} />;
}

function Portrait({ config, size, background, fallback }: { config: AvatarConfig; size: number; background: boolean; fallback: ReactNode }) {
  const source = useMemo(() => mirrorPreview(config), [config]);
  const preview = usePreview(source);
  const last = useRef<string | null>(null);
  if (preview.uri) last.current = preview.uri;
  const uri = last.current;
  return (
    <View style={{ width: size, height: size }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none">
      {background ? <LinearGradient colors={BACKDROP} style={[StyleSheet.absoluteFill, { borderRadius: size * 0.26 }]} /> : null}
      {uri ? <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="contain" fadeDuration={0} /> : preview.unavailable ? fallback : null}
    </View>
  );
}
