import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import type { useSceneMusic } from '../../../lib/music/use-scene-music';
import { fuente, medida, sombra, usePresion } from '../../../ui/adn';
import { Icon } from '../../../ui/icons';
import { MusicControl } from '../../../ui/MusicControl';
import { VALLE } from './movement-kit';

/*
 * Interruptores chicos sobre el escenario de la rutina (cámara del dúo y
 * música suave). La cámara solo aparece si se eligió al comenzar, y solo
 * para apagarla: no dice que te ve; eso lo muestra tu lado del dúo. La
 * música es la misma de toda la app, con sus créditos a pedido.
 */

/** Lado mínimo de lo que se toca sobre el escenario. */
const TAP = medida.toque;

export interface CameraTool {
  /** Apaga la cámara: la rutina queda en pausa hasta que decidas seguir sin ella. */
  onOff: () => void;
}

export function RoutineTools({ camera, music }: { camera: CameraTool | null; music: ReturnType<typeof useSceneMusic> }) {
  return (
    <View style={styles.row}>
      {camera ? (
        <Chip label="Cámara" hint="La apaga y pone la rutina en pausa" onPress={camera.onOff} icon={<Icon name="camara" size={26} color="#FFFFFF" />} />
      ) : null}
      <MusicControl music={music} size={TAP} />
    </View>
  );
}

/** Interruptor encendido (relleno, como lo elegido): tocarlo lo apaga. Se hunde como una tecla. */
function Chip({ label, hint, icon, onPress }: { label: string; hint: string; icon: ReactNode; onPress: () => void }) {
  const { estilo, onPressIn, onPressOut, alTocar } = usePresion({ hundir: 3, achicar: 0.97 });
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: true }}
      accessibilityLabel={label}
      accessibilityHint={hint}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      onPress={() => {
        alTocar();
        onPress();
      }}
    >
      <Animated.View style={[styles.chip, estilo]}>
        {icon}
        <Text style={styles.chipText} numberOfLines={1}>
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: TAP,
    paddingHorizontal: 18,
    borderRadius: medida.pildora,
    backgroundColor: VALLE.fuerte,
    borderBottomWidth: 5,
    borderBottomColor: VALLE.canto,
    ...sombra.suave,
  },
  chipText: { fontFamily: fuente.titulo, fontSize: 18, color: '#FFFFFF', flexShrink: 1 },
});
