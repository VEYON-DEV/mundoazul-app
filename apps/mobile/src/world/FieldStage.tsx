import type { AvatarConfig, IslandId } from '@mundoazul/shared';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AvatarPreview } from './AvatarPreview';
import type { Activity } from './person-anim';
import { useStageFrame } from './stage-frame';

/**
 * Tu personaje de pie en una isla, a pantalla completa, y la conversación
 * flotando encima: arriba lo que dice, abajo lo que puedes responder. La
 * cámara lo encuadra entero en el hueco que queda entre las dos.
 */
export function FieldStage({
  config,
  island,
  gesture,
  top,
  bottom,
}: {
  config: AvatarConfig;
  island: IslandId;
  /** Cambia `key` para que haga el gesto una vez (hablar, celebrar). */
  gesture?: { kind: Activity; key: number } | undefined;
  top: ReactNode;
  bottom: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const stage = useStageFrame();
  return (
    <View style={styles.root} onLayout={stage.on.root}>
      {/* De frente y quieto: te está hablando a ti. */}
      <AvatarPreview full config={config} island={island} front={1} spin={false} frame={stage.frame} {...(gesture ? { gesture } : {})} />
      <View style={[styles.top, { paddingTop: insets.top + 6 }]} onLayout={stage.on.top} pointerEvents="box-none">
        {top}
      </View>
      <View style={[styles.bottom, { paddingBottom: insets.bottom + 10 }]} onLayout={stage.on.bottom} pointerEvents="box-none">
        {bottom}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, overflow: 'hidden' },
  top: { position: 'absolute', left: 0, right: 0, top: 0, gap: 10, paddingHorizontal: 14 },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, gap: 10, paddingHorizontal: 14 },
});
