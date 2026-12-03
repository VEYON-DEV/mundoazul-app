import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';
import { Icon, type IconName } from '../icons';
import { entrar, usePresion } from './movimiento';
import { color, fuente, letra, medida, mezcla, sombra } from './tokens';

/*
 * Fila del ADN: tarjeta blanca de ≥ 84 dp con su ficha de color (ícono), título, detalle y, al final,
 * una flecha, un premio, un visto o un botón. Se hunde un poquito al tocarla. Tarjeta: el contenedor
 * blanco genérico.
 */

export function Ficha({ icono, tinte, tam = 58 }: { icono: IconName; tinte: string; tam?: number }) {
  return (
    <View style={[styles.ficha, { width: tam, height: tam, borderRadius: tam * 0.31, backgroundColor: mezcla(tinte, 0.84) }]}>
      <Icon name={icono} size={tam * 0.64} />
    </View>
  );
}

export function Fila({
  titulo,
  detalle,
  icono,
  tinte = color.marca,
  final = 'flecha',
  onPress,
  hecha,
  orden = 0,
  peligro,
  etiqueta,
  style,
}: {
  titulo: string;
  detalle?: string;
  icono?: IconName;
  tinte?: string;
  /** Lo de la derecha: flecha, visto, nada o un nodo (p. ej. un Premio o un BotonChico). */
  final?: 'flecha' | 'visto' | 'nada' | ReactNode;
  onPress?: () => void;
  hecha?: boolean;
  orden?: number;
  peligro?: boolean;
  etiqueta?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const { estilo, onPressIn, onPressOut, alTocar } = usePresion({ hundir: 3, achicar: 0.985 });
  const derecha =
    final === 'flecha' ? <Icon name="derecha" size={28} color={color.tinta2} /> : final === 'visto' ? <Icon name="check" size={30} color={color.ok} /> : final === 'nada' ? null : final;
  const cuerpo = (
    <Animated.View style={[styles.fila, hecha && styles.hecha, estilo, style]}>
      {icono ? <Ficha icono={icono} tinte={tinte} /> : null}
      <View style={styles.textos}>
        <Text style={[styles.titulo, peligro && { color: color.peligro }]} numberOfLines={2}>
          {titulo}
        </Text>
        {detalle ? (
          <Text style={styles.detalle} numberOfLines={2}>
            {detalle}
          </Text>
        ) : null}
      </View>
      {hecha && final !== 'nada' ? <Icon name="check" size={30} color={color.ok} /> : derecha}
    </Animated.View>
  );
  return (
    <Animated.View entering={entrar(orden)}>
      {onPress ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={etiqueta ?? [titulo, detalle, hecha ? 'hecho' : undefined].filter(Boolean).join('. ')}
          onPressIn={onPressIn}
          onPressOut={onPressOut}
          onPress={() => {
            alTocar();
            onPress();
          }}
        >
          {cuerpo}
        </Pressable>
      ) : (
        <View accessible accessibilityLabel={etiqueta ?? [titulo, detalle].filter(Boolean).join('. ')}>
          {cuerpo}
        </View>
      )}
    </Animated.View>
  );
}

/** Contenedor blanco con esquinas grandes y sombra. */
export function Tarjeta({ children, style, orden = 0 }: { children: ReactNode; style?: StyleProp<ViewStyle>; orden?: number }) {
  return (
    <Animated.View entering={entrar(orden)} style={[styles.tarjeta, style]}>
      {children}
    </Animated.View>
  );
}

/** Separación vertical estándar entre filas. */
export function Pila({ children, hueco = medida.hueco, style }: { children: ReactNode; hueco?: number; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ gap: hueco }, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  fila: {
    minHeight: 84,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: medida.radioFila,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 5,
    borderBottomColor: 'rgba(14,27,61,0.08)',
    ...sombra.suave,
  },
  hecha: { opacity: 0.62 },
  ficha: { alignItems: 'center', justifyContent: 'center' },
  textos: { flex: 1, minWidth: 0 },
  titulo: { fontFamily: fuente.titulo, fontSize: 20, lineHeight: 24, color: color.tinta },
  detalle: { ...letra.texto, fontSize: 17, lineHeight: 22, color: color.tinta2, marginTop: 2 },
  tarjeta: { backgroundColor: '#FFFFFF', borderRadius: medida.radioTarjeta, padding: 18, ...sombra.tarjeta },
});
