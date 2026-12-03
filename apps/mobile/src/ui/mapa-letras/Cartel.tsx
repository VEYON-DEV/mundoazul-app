import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Polygon } from 'react-native-svg';
import { fuente } from '../adn';
import type { Tramo } from './tramos';

/** Cinta con el nombre de un paisaje, del color de sus fichas, con sus dos puntas detrás. */
export function Cartel({ tramo, top }: { tramo: Tramo; top: number }) {
  return (
    <View pointerEvents="none" style={[styles.fila, { top: top - ALTO / 2 }]} accessible accessibilityRole="header" accessibilityLabel={`${tramo.nombre}. ${tramo.sub}`}>
      <View>
        <Svg width={30} height={34} style={[styles.punta, { left: -22 }]}>
          <Polygon points="0,0 30,0 30,34 0,34 9,17" fill={tramo.cd} />
        </Svg>
        <Svg width={30} height={34} style={[styles.punta, { right: -22 }]}>
          <Polygon points="0,0 30,0 21,17 30,34 0,34" fill={tramo.cd} />
        </Svg>
        <View style={[styles.canto, { backgroundColor: tramo.cdd }]} />
        <LinearGradient colors={[tramo.c, tramo.cd]} style={styles.cinta}>
          <Text style={styles.nombre} maxFontSizeMultiplier={1.2}>{tramo.nombre}</Text>
          <Text style={styles.sub} maxFontSizeMultiplier={1.2}>{tramo.sub}</Text>
        </LinearGradient>
      </View>
    </View>
  );
}

const ALTO = 56;

const styles = StyleSheet.create({
  fila: { position: 'absolute', left: 0, right: 0, height: ALTO, alignItems: 'center', zIndex: 2 },
  punta: { position: 'absolute', top: 14 },
  canto: { position: 'absolute', left: 0, right: 0, top: 5, bottom: -5, borderRadius: 14 },
  cinta: {
    borderRadius: 14, borderWidth: 3, borderColor: '#FFFFFF', paddingHorizontal: 20, paddingTop: 6, paddingBottom: 8, alignItems: 'center',
    shadowColor: '#000000', shadowOpacity: 0.28, shadowRadius: 11, shadowOffset: { width: 0, height: 12 }, elevation: 6,
  },
  nombre: { fontFamily: fuente.titulo, fontSize: 17, lineHeight: 20, color: '#FFFFFF', textShadowColor: 'rgba(0,0,0,0.22)', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 0 },
  sub: { fontFamily: fuente.fuerte, fontSize: 13, lineHeight: 16, color: 'rgba(255,255,255,0.94)' },
});
