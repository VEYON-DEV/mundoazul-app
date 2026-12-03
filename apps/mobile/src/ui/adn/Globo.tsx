import type { AvatarConfig } from '@mundoazul/shared';
import { useEffect } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';
import { useVoice } from '../../lib/voice/context';
import { AvatarHead } from '../AvatarHead';
import { bajar } from './movimiento';
import { color, fuente, medida, sombra } from './tokens';

/*
 * Lo que dice tu personaje: un globito blanco con su colita (a la izquierda, hacia su cara, o abajo).
 * «Quien»: su cabeza en una ficha + el globito, para pantallas sin escena 3D.
 */

export function Globo({ texto, cola = 'izquierda', style }: { texto: string; cola?: 'izquierda' | 'abajo'; style?: StyleProp<ViewStyle> }) {
  return (
    <Animated.View key={texto} entering={bajar(1)} style={[styles.globo, style]} accessibilityLiveRegion="polite">
      <View style={[styles.cola, cola === 'izquierda' ? styles.colaIzq : styles.colaAbajo]} />
      <Text style={styles.texto}>{texto}</Text>
    </Animated.View>
  );
}

export function Quien({ avatar, texto, hablando, enVozAlta }: { avatar: AvatarConfig; texto: string; hablando?: boolean; /** También lo dice en voz alta cada vez que cambia (como hacía GuideSays). */ enVozAlta?: boolean }) {
  const { speak } = useVoice();
  useEffect(() => {
    if (enVozAlta) void speak(texto);
  }, [enVozAlta, texto, speak]);
  return (
    <View style={styles.quien}>
      <View style={styles.cara}>
        <AvatarHead config={avatar} size={66} text={texto} talking={hablando} ring="transparent" />
      </View>
      <Globo texto={texto} style={{ flex: 1 }} />
    </View>
  );
}

const styles = StyleSheet.create({
  globo: { backgroundColor: '#FFFFFF', borderRadius: 24, paddingVertical: 13, paddingHorizontal: 16, ...sombra.tarjeta },
  texto: { fontFamily: fuente.fuerte, fontSize: 19, lineHeight: 25, color: color.tinta },
  cola: { position: 'absolute', width: 20, height: 20, backgroundColor: '#FFFFFF', borderRadius: 4, transform: [{ rotate: '45deg' }] },
  colaIzq: { left: -7, top: 22 },
  colaAbajo: { left: 30, bottom: -8 },
  quien: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  cara: { width: 74, height: 74, borderRadius: medida.radioFila, backgroundColor: color.marcaClara, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', ...sombra.suave },
});
