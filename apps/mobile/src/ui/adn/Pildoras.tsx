import { useEffect, useRef, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { prefersReducedMotion } from '../../lib/feedback';
import { Icon, type IconName } from '../icons';
import { resorte, usePresion } from './movimiento';
import { color, fuente, medida, mezcla, sombra } from './tokens';

/*
 * Píldoras de arriba: «Volver» (la única forma de volver, solo en subpantallas), la energía
 * (abre la tienda desde cualquier lado) y la fecha. Y las chiquitas: premio y etiqueta.
 */

function PildoraTocable({ children, onPress, etiqueta, pista }: { children: ReactNode; onPress: () => void; etiqueta: string; pista?: string }) {
  const { estilo, onPressIn, onPressOut, alTocar } = usePresion({ hundir: 0, achicar: 0.94 });
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      accessibilityHint={pista}
      hitSlop={8}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      onPress={() => {
        alTocar();
        onPress();
      }}
    >
      <Animated.View style={[styles.pildora, estilo]}>{children}</Animated.View>
    </Pressable>
  );
}

export function Volver({ onPress, texto = 'Volver' }: { onPress: () => void; texto?: string }) {
  return (
    <PildoraTocable onPress={onPress} etiqueta={texto}>
      <Icon name={texto === 'Volver' ? 'atras' : 'cerrar'} size={26} color={color.tinta} />
      <Text style={styles.texto}>{texto}</Text>
    </PildoraTocable>
  );
}

/** Tu Energía Azul: salta un poquito cuando cambia y abre la tienda (sin `onPress`, solo la muestra). */
export function Energia({ valor, onPress }: { valor: number | undefined; onPress?: () => void }) {
  const salto = useSharedValue(1);
  const antes = useRef(valor);
  useEffect(() => {
    if (antes.current !== undefined && valor !== undefined && valor !== antes.current && !prefersReducedMotion()) {
      salto.value = withSequence(withSpring(1.18, resorte.alegre), withSpring(1, resorte.suave));
    }
    antes.current = valor;
  }, [valor, salto]);
  const gema = useAnimatedStyle(() => ({ transform: [{ scale: salto.value }] }));
  const dentro = (
    <>
      <Animated.View style={gema}>
        <Icon name="energia" size={30} />
      </Animated.View>
      <Text style={[styles.texto, styles.numero]}>{valor ?? '—'}</Text>
    </>
  );
  if (!onPress) {
    return (
      <View style={styles.pildora} accessible accessibilityLabel={`Tienes ${valor ?? 0} de Energía Azul`}>
        {dentro}
      </View>
    );
  }
  return (
    <PildoraTocable onPress={onPress} etiqueta={`Energía Azul: ${valor ?? 0}`} pista="Abre la tienda">
      {dentro}
    </PildoraTocable>
  );
}

export function Fecha({ texto }: { texto: string }) {
  return (
    <View style={styles.pildora} accessible accessibilityLabel={texto}>
      <Text style={styles.texto}>{texto}</Text>
    </View>
  );
}

/** Fila de arriba (bajo la barra de estado): Volver y/o algo a la izquierda, energía a la derecha. */
export function Arriba({ izquierda, energia, onEnergia, conEnergia = Boolean(onEnergia) }: { izquierda?: ReactNode; energia?: number; onEnergia?: () => void; conEnergia?: boolean }) {
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="box-none" style={[styles.arriba, { top: insets.top + 12 }]}>
      <View style={{ flexDirection: 'row', gap: 10, flexShrink: 1 }}>{izquierda}</View>
      {conEnergia ? <Energia valor={energia} onPress={onEnergia} /> : null}
    </View>
  );
}

/** «+50» con su gema, para lo que da una actividad o una misión. */
export function Premio({ valor, fondo = color.premio }: { valor: number; fondo?: string }) {
  return (
    <View style={[styles.premio, { backgroundColor: fondo }]} accessible accessibilityLabel={`${valor} de energía`}>
      <Icon name="energia" size={22} />
      <Text style={styles.premioTexto}>{valor}</Text>
    </View>
  );
}

/** Etiqueta tintada con el color de algo (isla, tipo): «12 min», «+60». */
export function Etiqueta({ texto, tinte = color.marca, icono }: { texto: string; tinte?: string; icono?: IconName }) {
  return (
    <View style={[styles.etiqueta, { backgroundColor: mezcla(tinte, 0.84) }]}>
      {icono ? <Icon name={icono} size={20} color={mezcla(tinte, -0.35)} /> : null}
      <Text style={[styles.etiquetaTexto, { color: mezcla(tinte, -0.4) }]}>{texto}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pildora: {
    height: 56,
    paddingHorizontal: 18,
    borderRadius: medida.pildora,
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    ...sombra.suave,
  },
  texto: { fontFamily: fuente.titulo, fontSize: 19, color: color.tinta },
  numero: { fontSize: 21 },
  arriba: { position: 'absolute', left: medida.margen, right: medida.margen, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', zIndex: 10 },
  premio: { flexDirection: 'row', alignItems: 'center', gap: 3, height: 36, paddingLeft: 5, paddingRight: 11, borderRadius: medida.pildora },
  premioTexto: { fontFamily: fuente.titulo, fontSize: 18, color: color.tinta },
  etiqueta: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 36, paddingHorizontal: 10, borderRadius: medida.pildora },
  etiquetaTexto: { fontFamily: fuente.titulo, fontSize: 17 },
});
