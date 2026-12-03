import type { AvatarConfig } from '@mundoazul/shared';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { prefersReducedMotion } from '../../lib/feedback';
import { AvatarHead } from '../AvatarHead';
import { Icon, type IconName } from '../icons';
import { usePresion, useSeguir } from './movimiento';
import { color, fuente, sombra } from './tokens';

/*
 * Barra de abajo, siempre igual: Hoy · Mundos · (tu cara: Hablar) · Cuaderno · Yo.
 * La pestaña activa lleva una píldora que se desliza con resorte; tu cara respira con un anillo
 * que late (más rápido y dorado mientras te escucha).
 */

export type Pestana = 'hoy' | 'mundos' | 'cuaderno' | 'yo';

const PESTANAS: { id: Pestana; texto: string; icono: IconName }[] = [
  { id: 'hoy', texto: 'Hoy', icono: 'casa' },
  { id: 'mundos', texto: 'Mundos', icono: 'mundo' },
  { id: 'cuaderno', texto: 'Cuaderno', icono: 'cuaderno' },
  { id: 'yo', texto: 'Yo', icono: 'yo' },
];
const CENTRO = 96;
const ALTO = 96;

function Tab({ id, texto, icono, activa, onTab }: { id: Pestana; texto: string; icono: IconName; activa: boolean; onTab: (t: Pestana) => void }) {
  const { estilo, onPressIn, onPressOut, alTocar } = usePresion({ hundir: 0, achicar: 0.9 });
  return (
    <Pressable
      style={styles.tab}
      accessibilityRole="tab"
      accessibilityState={{ selected: activa }}
      accessibilityLabel={texto}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      onPress={() => {
        alTocar();
        onTab(id);
      }}
    >
      <Animated.View style={[styles.tabDentro, estilo]}>
        <View style={{ opacity: activa ? 1 : 0.55 }}>
          <Icon name={icono} size={34} color={activa ? color.marca : color.tinta2} />
        </View>
        <Text style={[styles.tabTexto, activa && styles.tabTextoActivo]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
          {texto}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

function Hablar({ avatar, hablando, onHablar }: { avatar: AvatarConfig; hablando: boolean; onHablar: () => void }) {
  const late = useSharedValue(0);
  const { estilo, onPressIn, onPressOut, alTocar } = usePresion({ hundir: 0, achicar: 0.92 });
  useEffect(() => {
    if (prefersReducedMotion()) return;
    late.value = 0;
    late.value = withRepeat(withTiming(1, { duration: hablando ? 1100 : 2400, easing: Easing.out(Easing.quad) }), -1, false);
    return () => cancelAnimation(late);
  }, [hablando, late]);
  const anillo = useAnimatedStyle(() => ({ opacity: 1 - late.value, transform: [{ scale: 1 + late.value * 0.38 }] }));
  return (
    <Pressable
      style={styles.centro}
      accessibilityRole="button"
      accessibilityLabel={hablando ? 'Te escucho. Toca para terminar' : 'Hablar con tu personaje'}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      onPress={() => {
        alTocar();
        onHablar();
      }}
    >
      <Animated.View style={[styles.circuloCaja, estilo]}>
        <Animated.View pointerEvents="none" style={[styles.anillo, { borderColor: hablando ? color.sol : 'rgba(29,78,216,0.4)' }, anillo]} />
        <View style={styles.circulo}>
          <LinearGradient colors={hablando ? ['#FFD66B', '#F6B43A'] : ['#5B8CFF', color.marca]} style={StyleSheet.absoluteFill} />
          <View style={{ marginTop: 10 }}>
            <AvatarHead config={avatar} size={66} talking={hablando} ring="transparent" />
          </View>
        </View>
      </Animated.View>
      <Text style={[styles.tabTexto, { color: color.marca }]}>{hablando ? 'Te escucho' : 'Hablar'}</Text>
    </Pressable>
  );
}

export function BarraInferior({
  activa,
  onTab,
  onHablar,
  hablando,
  avatar,
}: {
  activa: Pestana | null;
  onTab: (t: Pestana) => void;
  onHablar: () => void;
  hablando: boolean;
  avatar: AvatarConfig;
}) {
  const insets = useSafeAreaInsets();
  const [ancho, setAncho] = useState(0);
  const lado = Math.max(0, (ancho - 12 - CENTRO) / 4);
  const indice = PESTANAS.findIndex((p) => p.id === activa);
  const x = indice < 0 ? -200 : 6 + indice * lado + (indice >= 2 ? CENTRO : 0);
  const posicion = useSeguir(x);
  const pildora = useAnimatedStyle(() => ({ transform: [{ translateX: posicion.value }] }));
  return (
    <View style={[styles.barra, { height: ALTO + insets.bottom, paddingBottom: insets.bottom }]} onLayout={(e) => setAncho(e.nativeEvent.layout.width)} accessibilityRole="tablist">
      {ancho > 0 && indice >= 0 ? <Animated.View pointerEvents="none" style={[styles.pildora, { width: lado - 4 }, pildora]} /> : null}
      <View style={styles.fila}>
        {PESTANAS.slice(0, 2).map((p) => (
          <Tab key={p.id} {...p} activa={activa === p.id} onTab={onTab} />
        ))}
        <Hablar avatar={avatar} hablando={hablando} onHablar={onHablar} />
        {PESTANAS.slice(2).map((p) => (
          <Tab key={p.id} {...p} activa={activa === p.id} onTab={onTab} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  barra: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: '#FFFFFF', borderTopLeftRadius: 30, borderTopRightRadius: 30, ...sombra.barra },
  fila: { flexDirection: 'row', alignItems: 'flex-end', height: ALTO, paddingHorizontal: 6, paddingBottom: 10 },
  pildora: { position: 'absolute', top: 10, left: 2, height: 76, borderRadius: 22, backgroundColor: color.niebla },
  tab: { flex: 1, height: 76, paddingHorizontal: 2 },
  tabDentro: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4 },
  tabTexto: { fontFamily: fuente.titulo, fontSize: 15, color: color.tinta2 },
  tabTextoActivo: { color: color.tinta },
  centro: { width: CENTRO, height: ALTO, alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 0 },
  circuloCaja: { position: 'absolute', top: -34, width: 86, height: 86, alignItems: 'center', justifyContent: 'center' },
  anillo: { position: 'absolute', width: 86, height: 86, borderRadius: 43, borderWidth: 4 },
  circulo: {
    width: 86,
    height: 86,
    borderRadius: 43,
    borderWidth: 5,
    borderColor: '#FFFFFF',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: color.marca,
    shadowOpacity: 0.4,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
});
