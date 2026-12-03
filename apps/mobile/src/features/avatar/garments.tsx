import type { AvatarConfig } from '@mundoazul/shared';
import { useRef } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import type { PreviewSource } from '../../lib/previews/types';
import { usePreview } from '../../lib/previews/usePreview';
import { colors } from '../../theme';
import { isSampled, samplePreview } from '../../world/avatar-sample-preview';
import { garmentPreview, isPictured } from './garment-preview';

export { isPictured, PICTURED, type PicturedKey } from './garment-preview';

/*
 * Muestras para elegir viendo: la prenda de verdad (ver garment-preview.ts) o
 * tu cabeza o tu figura con la opción puesta (ver avatar-sample-preview.ts),
 * siempre en 3D y con tus colores. Mientras se dibuja, o si no se pudo, queda
 * un hueco suave: nunca una imagen con otros colores.
 */

/** ¿Este campo se elige viendo una muestra en 3D? */
export const hasSample = (key: string) => isPictured(key) || isSampled(key);

/** La muestra de la opción `id` del campo `field`, puesta sobre tu personaje. */
export function OptionSample({ field, id, config, size = 64 }: { field: string; id: string; config: AvatarConfig; size?: number }) {
  const source = isPictured(field) ? garmentPreview(config, field, id) : isSampled(field) ? samplePreview(config, field, id) : null;
  return <PreviewImage source={source} size={size} />;
}

/**
 * Una imagen del dibujante de miniaturas, con su hueco de espera. Con
 * `keepLast` (el espejo) la imagen anterior queda hasta que llega la nueva.
 */
export function PreviewImage({ source, size, round = 14, keepLast = false }: { source: PreviewSource | null; size: number; round?: number; keepLast?: boolean }) {
  const last = useRef<string | null>(null);
  const fresh = usePreview(source).uri;
  if (fresh) last.current = fresh;
  const uri = keepLast ? last.current : fresh;
  return (
    <View style={{ width: size, height: size }}>
      {uri ? (
        <Animated.View key={uri} entering={FadeIn.duration(160)} style={StyleSheet.absoluteFill}>
          <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="contain" />
        </Animated.View>
      ) : (
        <View style={[styles.waiting, { borderRadius: round }]} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  waiting: { position: 'absolute', top: 8, right: 8, bottom: 8, left: 8, backgroundColor: colors.paper2, borderWidth: 2, borderColor: colors.line },
});
