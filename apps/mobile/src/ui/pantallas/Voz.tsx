import { StyleSheet, Text } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SpeedBody, VoiceBody, WakeBody } from '../../features/account/account-voice-panel';
import type { AccountRoomController } from '../../features/account/use-account-room';
import { Arriba, color, entrar, Fondo, fuente, medida, Pagina, sombra, Titulo, Volver } from '../adn';

/*
 * Mi voz (violeta): cómo te habla tu personaje. Los tres ajustes a la vista, uno debajo del otro,
 * sin pestañas que tocar: su voz, qué tan rápido habla y cómo llamarlo.
 */

export interface VozVistaProps {
  room: AccountRoomController;
  volver: () => void;
}

export function VozVista({ room, volver }: VozVistaProps) {
  const insets = useSafeAreaInsets();
  return (
    <Fondo tono="uva" tapa>
      <Arriba izquierda={<Volver onPress={volver} />} />
      <Pagina arriba={insets.top + 84} abajo={40 + insets.bottom}>
        <Titulo tinta="#FFFFFF" sub="Cómo te habla tu personaje.">
          Mi voz
        </Titulo>
        <Bloque orden={1} titulo="Su voz">
          <VoiceBody room={room} />
        </Bloque>
        <Bloque orden={2} titulo="Qué tan rápido habla">
          <SpeedBody room={room} />
        </Bloque>
        <Bloque orden={3} titulo="Llamarlo sin tocar">
          <WakeBody room={room} />
        </Bloque>
      </Pagina>
    </Fondo>
  );
}

function Bloque({ titulo, orden, children }: { titulo: string; orden: number; children: React.ReactNode }) {
  return (
    <Animated.View entering={entrar(orden)} style={styles.bloque}>
      <Text accessibilityRole="header" style={styles.titulo}>
        {titulo}
      </Text>
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  bloque: { marginTop: 16, backgroundColor: '#FFFFFF', borderRadius: medida.radioTarjeta, padding: 16, gap: 12, ...sombra.tarjeta },
  titulo: { fontFamily: fuente.titulo, fontSize: 21, color: color.tinta },
});
