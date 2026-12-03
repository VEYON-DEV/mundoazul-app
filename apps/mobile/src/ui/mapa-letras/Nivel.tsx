import { memo, useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, Ellipse, Path, RadialGradient, Stop } from 'react-native-svg';
import { prefersReducedMotion } from '../../lib/feedback';
import { fuente, resorte } from '../adn';
import { Icon, type IconName } from '../icons';
import type { Tramo } from './tramos';

/*
 * La ficha de un nivel en el mapa: una ficha brillante del color de su paisaje, con su canto debajo.
 * - hecho: con su estrella dorada (se puede repasar);
 * - actual: más grande, azul con borde de sol y una onda que late;
 * - cerrado: gris con candado (todavía no toca);
 * - pronto: un círculo punteado (llegan niveles nuevos).
 */

export type EstadoNivel = 'hecho' | 'actual' | 'cerrado' | 'pronto';

export const TAM_NIVEL = 62;
export const TAM_ACTUAL = 80;

const AZUL = { c: '#2F63F0', cd: '#173AA6', cdd: '#102C7C', cl: '#9DB9FF' };
const GRIS = { c: '#D3D8E2', cd: '#A4ADBE', cdd: '#7D8698', cl: '#FFFFFF' };

interface Props {
  numero: number;
  estado: EstadoNivel;
  tramo: Tramo;
  icono?: IconName | undefined;
  titulo?: string | undefined;
  /** Cambia para sacudir la ficha (cuando todavía no toca). */
  sacudir?: number;
  /** Cambia para que la ficha salte (cuando se acaba de ganar o abrir). */
  saltar?: number;
  onPress: (numero: number) => void;
}

export const Nivel = memo(function Nivel({ numero, estado, tramo, icono, titulo, sacudir = 0, saltar = 0, onPress }: Props) {
  const tam = estado === 'actual' ? TAM_ACTUAL : TAM_NIVEL;
  const tono = estado === 'actual' ? AZUL : estado === 'cerrado' ? GRIS : tramo;
  const x = useSharedValue(0);
  const escala = useSharedValue(1);
  const onda = useSharedValue(0);

  useEffect(() => {
    if (!sacudir || prefersReducedMotion()) return;
    x.value = withSequence(withTiming(-7, { duration: 60 }), withTiming(7, { duration: 90 }), withTiming(-4, { duration: 80 }), withTiming(0, { duration: 70 }));
  }, [sacudir, x]);
  useEffect(() => {
    if (!saltar || prefersReducedMotion()) return;
    escala.value = 0.55;
    escala.value = withSequence(withSpring(1.2, resorte.alegre), withSpring(1, resorte.suave));
  }, [saltar, escala]);
  useEffect(() => {
    if (estado !== 'actual' || prefersReducedMotion()) return;
    onda.value = 0;
    onda.value = withRepeat(withTiming(1, { duration: 1800, easing: Easing.out(Easing.quad) }), -1, false);
    return () => cancelAnimation(onda);
  }, [estado, onda]);

  const mover = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { scale: escala.value }] }));
  const latir = useAnimatedStyle(() => ({ opacity: 1 - onda.value, transform: [{ scale: 0.8 + onda.value * 0.55 }] }));

  const etiqueta = estado === 'pronto' ? `Nivel ${numero}: muy pronto` : `Nivel ${numero}${titulo ? `: ${titulo}` : ''}${estado === 'hecho' ? ', hecho' : estado === 'cerrado' ? ', todavía no' : ', te toca'}`;
  const r = tam / 2;
  const id = `n${numero}${estado}`;
  return (
    <Pressable onPress={() => onPress(numero)} accessibilityRole="button" accessibilityLabel={etiqueta} hitSlop={8} style={{ width: tam, height: tam + 6 }}>
      <Animated.View style={[{ width: tam, height: tam + 6 }, mover]}>
        {estado === 'actual' ? <Animated.View pointerEvents="none" style={[styles.onda, { borderRadius: r + 14 }, latir]} /> : null}
        {estado === 'pronto' ? (
          <Svg width={tam} height={tam}>
            <Circle cx={r} cy={r} r={r - 4} fill="rgba(255,255,255,0.28)" stroke="#FFFFFF" strokeWidth={3} strokeDasharray="7 6" />
          </Svg>
        ) : (
          <Svg width={tam} height={tam + 6}>
            <Defs>
              <RadialGradient id={id} cx="34%" cy="28%" r="78%">
                <Stop offset="0" stopColor={tono.cl} />
                <Stop offset="0.16" stopColor={tono.cl} />
                <Stop offset="0.55" stopColor={tono.c} />
                <Stop offset="1" stopColor={tono.cd} />
              </RadialGradient>
            </Defs>
            <Circle cx={r} cy={r + 6} r={r - 1} fill={tono.cdd} />
            <Circle cx={r} cy={r} r={r - 2.5} fill={`url(#${id})`} stroke={estado === 'actual' ? '#FFD25A' : estado === 'cerrado' ? '#F4F6FA' : '#FFFFFF'} strokeWidth={estado === 'actual' ? 5 : 4} />
            <Ellipse cx={r * 0.62} cy={r * 0.46} rx={r * 0.3} ry={r * 0.15} fill="rgba(255,255,255,0.6)" transform={`rotate(-28 ${r * 0.62} ${r * 0.46})`} />
          </Svg>
        )}
        <View pointerEvents="none" style={[styles.centro, { width: tam, height: tam }]}>
          {estado === 'pronto' ? (
            <Text style={styles.pronto} maxFontSizeMultiplier={1}>Pronto</Text>
          ) : icono ? (
            <View style={{ opacity: estado === 'cerrado' ? 0.45 : 1 }}>
              <Icon name={icono} size={estado === 'actual' ? 40 : 32} color={estado === 'cerrado' ? '#6F788C' : '#FFFFFF'} />
            </View>
          ) : (
            <Text style={[styles.numero, estado === 'cerrado' && styles.numeroCerrado, estado === 'actual' && { fontSize: 34 }]}>{numero}</Text>
          )}
        </View>
        {estado === 'hecho' ? (
          <View pointerEvents="none" style={styles.estrella}>
            <Svg width={16} height={16} viewBox="0 0 24 24">
              <Path d="M12 2.5l2.9 6 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.2 1.3-6.6L2.5 9.3l6.6-.8z" fill="#FFFFFF" />
            </Svg>
          </View>
        ) : null}
        {estado === 'cerrado' ? (
          <View pointerEvents="none" style={styles.candado}>
            <Svg width={13} height={14} viewBox="0 0 13 14">
              <Path d="M3.5 6V4.5a3 3 0 0 1 6 0V6" fill="none" stroke="#7D8698" strokeWidth={2} />
              <Path d="M3 6h7a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z" fill="#7D8698" />
            </Svg>
          </View>
        ) : null}
      </Animated.View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  centro: { position: 'absolute', left: 0, top: 0, alignItems: 'center', justifyContent: 'center' },
  numero: { fontFamily: fuente.titulo, fontSize: 26, color: '#FFFFFF', textShadowColor: 'rgba(0,0,0,0.28)', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 0 },
  numeroCerrado: { color: '#6F788C', textShadowColor: 'rgba(255,255,255,0.75)', textShadowOffset: { width: 0, height: 1 } },
  pronto: { fontFamily: fuente.titulo, fontSize: 13, color: '#FFFFFF', textShadowColor: 'rgba(0,0,0,0.3)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 1 },
  onda: { position: 'absolute', left: -14, top: -14, right: -14, bottom: -8, borderWidth: 4, borderColor: '#FFD25A' },
  estrella: {
    position: 'absolute', top: -10, right: -10, width: 30, height: 30, borderRadius: 15, borderWidth: 3, borderColor: '#FFFFFF',
    backgroundColor: '#F6B800', alignItems: 'center', justifyContent: 'center', shadowColor: '#9A6A00', shadowOpacity: 1, shadowRadius: 0, shadowOffset: { width: 0, height: 3 }, elevation: 2,
  },
  candado: { position: 'absolute', bottom: 0, right: -8, width: 24, height: 24, borderRadius: 12, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', elevation: 2 },
});
