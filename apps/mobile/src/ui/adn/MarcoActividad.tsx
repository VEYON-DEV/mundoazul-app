import { type Activity, type AvatarConfig, ISLANDS } from '@mundoazul/shared';
import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AvatarHead } from '../AvatarHead';
import { Cabecera } from './Cabecera';
import { aparecer, entrar } from './movimiento';
import { color, fuente, medida, mezcla, sombra } from './tokens';

/*
 * Marco de las actividades que no son a pantalla completa: arriba la escena de su isla con la
 * cápsula de arriba (volver, título, micrófono); debajo, una lámina del color de la isla con tu personaje
 * que habla (tócalo para que lo repita) y la actividad en una tarjeta blanca. Con el teclado
 * abierto, la escena y el globito se pliegan para dejar lugar a lo que se escribe.
 */
export function MarcoActividad({
  activity,
  avatar,
  dice,
  onRepetir,
  cabecera,
  escena,
  teclado,
  celebrando,
  children,
}: {
  activity: Activity;
  avatar: AvatarConfig;
  /** Lo último que dijo tu personaje. */
  dice: string;
  onRepetir: () => void;
  /** El encabezado (ActivityHeader). */
  cabecera: ReactNode;
  /** La escena de la isla (captura o vista viva); sin ella se ve su cielo. */
  escena?: ReactNode;
  teclado: boolean;
  /** Al terminar: la celebración ocupa toda la lámina, sin el globito. */
  celebrando?: boolean;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const isla = ISLANDS.find((i) => i.id === activity.island)!;
  const lamina = mezcla(isla.color, -0.22);
  const altoEscena = insets.top + (teclado ? 96 : 150);
  return (
    <View style={[styles.root, { backgroundColor: lamina }]}>
      <Cabecera isla={isla.id} alto={altoEscena} velo={isla.color} veloDesde={0.35}>
        {teclado ? null : escena}
      </Cabecera>
      <View style={[styles.cabecera, { paddingTop: insets.top + 6 }]}>{cabecera}</View>

      <Animated.View entering={entrar(1)} style={[styles.lamina, { backgroundColor: lamina, marginTop: teclado ? 6 : 22 }]}>
        <LinearGradient colors={[isla.color, lamina]} locations={[0, 0.5]} style={StyleSheet.absoluteFill} />
        {teclado || celebrando ? null : (
          <Pressable accessibilityRole="button" accessibilityLabel={`Tu personaje dice: ${dice}. Toca para escucharlo otra vez.`} onPress={onRepetir} style={styles.quien}>
            <View style={styles.cara}>
              <AvatarHead config={avatar} size={64} text={dice} ring="transparent" />
            </View>
            <Animated.View key={dice} entering={aparecer(240)} style={styles.globo}>
              <View style={styles.cola} />
              <Text style={styles.globoTexto}>{dice}</Text>
            </Animated.View>
          </Pressable>
        )}
        <View style={[styles.tarjeta, { marginBottom: insets.bottom + 10 }, celebrando && styles.sinRelleno]}>{children}</View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  cabecera: { paddingHorizontal: 10, zIndex: 2 },
  lamina: {
    flex: 1,
    borderTopLeftRadius: medida.radioPanel,
    borderTopRightRadius: medida.radioPanel,
    overflow: 'hidden',
    paddingTop: 16,
    paddingHorizontal: 12,
    gap: 12,
    ...sombra.barra,
  },
  quien: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 2 },
  cara: { width: 72, height: 72, borderRadius: medida.radioFila, backgroundColor: 'rgba(255,255,255,0.22)', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  globo: { flex: 1, minHeight: 64, justifyContent: 'center', backgroundColor: '#FFFFFF', borderRadius: 22, paddingVertical: 12, paddingHorizontal: 16, ...sombra.suave },
  cola: { position: 'absolute', left: -7, top: 24, width: 18, height: 18, borderRadius: 3, backgroundColor: '#FFFFFF', transform: [{ rotate: '45deg' }] },
  globoTexto: { fontFamily: fuente.fuerte, fontSize: 19, lineHeight: 25, color: color.tinta },
  tarjeta: { flex: 1, backgroundColor: '#FFFFFF', borderRadius: medida.radioTarjeta, padding: 16, overflow: 'hidden', ...sombra.tarjeta },
  sinRelleno: { padding: 0 },
});
