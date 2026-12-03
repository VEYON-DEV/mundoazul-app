import { ActivityIndicator, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';
import { Icon, type IconName } from '../icons';
import { usePresion } from './movimiento';
import { color, fuente, letra, medida } from './tokens';

/*
 * Botón del ADN: una píldora con «borde» debajo que se hunde al tocarla (como una tecla).
 * - principal: tinta oscura, la acción de la pantalla (una sola).
 * - claro: blanca, la principal sobre fondos de color intenso.
 * - vidrio: translúcida con contorno, secundaria sobre color.
 * - suave: sin borde, secundaria sobre blanco.
 * - peligro: roja, solo para confirmar algo que no se deshace.
 */

export type Variante = 'principal' | 'claro' | 'vidrio' | 'suave' | 'peligro';

const CARA: Record<Variante, { fondo: string; texto: string; borde?: string; contorno?: string }> = {
  principal: { fondo: color.tinta, texto: '#FFFFFF', borde: '#050A1C' },
  claro: { fondo: '#FFFFFF', texto: color.tinta, borde: 'rgba(0,0,0,0.2)' },
  vidrio: { fondo: color.vidrio, texto: '#FFFFFF', contorno: 'rgba(255,255,255,0.6)' },
  suave: { fondo: color.niebla, texto: color.tinta },
  peligro: { fondo: color.peligro, texto: '#FFFFFF', borde: '#5E0F18' },
};

const BORDE = 7;

export function Boton({
  texto,
  onPress,
  variante = 'principal',
  icono,
  alto,
  desactivado,
  cargando,
  style,
  etiqueta,
  pista,
  compacto = false,
}: {
  texto: string;
  onPress?: () => void;
  variante?: Variante;
  icono?: IconName;
  /** 72 por defecto para principal/claro; 64 para las secundarias. */
  alto?: number;
  desactivado?: boolean;
  cargando?: boolean;
  style?: StyleProp<ViewStyle>;
  /** Etiqueta para lector de pantalla, si el texto no basta. */
  etiqueta?: string;
  pista?: string;
  /** Para la secundaria angosta junto a la principal: menos relleno y un ícono más chico, para que la palabra entre. */
  compacto?: boolean;
}) {
  const cara = CARA[variante];
  const h = alto ?? (variante === 'vidrio' || variante === 'suave' ? medida.toque : medida.principal);
  const conBorde = Boolean(cara.borde);
  const { estilo, onPressIn, onPressOut, alTocar } = usePresion({ hundir: conBorde ? 5 : 0, achicar: conBorde ? 1 : 0.97 });
  const inactivo = desactivado || cargando;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={etiqueta ?? texto}
      accessibilityHint={pista}
      accessibilityState={{ disabled: Boolean(inactivo), busy: Boolean(cargando) }}
      disabled={inactivo}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      onPress={() => {
        alTocar();
        onPress?.();
      }}
      style={[{ height: h + (conBorde ? BORDE : 0), opacity: desactivado ? 0.4 : 1 }, style]}
    >
      {conBorde ? <View style={[styles.borde, { height: h, top: BORDE, backgroundColor: cara.borde }]} /> : null}
      <Animated.View
        style={[
          styles.cara,
          { height: h, backgroundColor: cara.fondo },
          compacto ? styles.caraCompacta : null,
          cara.contorno ? { borderWidth: 2, borderColor: cara.contorno } : null,
          estilo,
        ]}
      >
        {cargando ? (
          <ActivityIndicator color={cara.texto} />
        ) : (
          <>
            {icono ? <Icon name={icono} size={compacto ? 24 : 30} color={cara.texto} /> : null}
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[letra.boton, styles.texto, { color: cara.texto, fontSize: h >= medida.principal ? 23 : 20 }]}>
              {texto}
            </Text>
          </>
        )}
      </Animated.View>
    </Pressable>
  );
}

/** Píldora chica (52 dp) para acciones dentro de una fila, como «Ya la tomé». */
export function BotonChico({ texto, onPress, claro, etiqueta }: { texto: string; onPress: () => void; claro?: boolean; etiqueta?: string }) {
  const { estilo, onPressIn, onPressOut, alTocar } = usePresion({ hundir: 0, achicar: 0.94 });
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={etiqueta ?? texto}
      hitSlop={8}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      onPress={() => {
        alTocar();
        onPress();
      }}
    >
      <Animated.View style={[styles.chico, claro ? styles.chicoClaro : null, estilo]}>
        <Text style={[styles.chicoTexto, { color: claro ? color.tinta : '#FFFFFF' }]}>{texto}</Text>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  borde: { position: 'absolute', left: 0, right: 0, borderRadius: medida.pildora },
  cara: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, borderRadius: medida.pildora, paddingHorizontal: 22 },
  caraCompacta: { gap: 6, paddingHorizontal: 12 },
  // Que la palabra se achique dentro del botón en vez de salirse del relleno.
  texto: { flexShrink: 1 },
  chico: { height: 52, minWidth: 64, paddingHorizontal: 20, borderRadius: medida.pildora, backgroundColor: color.tinta, alignItems: 'center', justifyContent: 'center' },
  chicoClaro: { backgroundColor: '#FFFFFF', borderWidth: 2, borderColor: color.linea },
  chicoTexto: { fontFamily: fuente.titulo, fontSize: 18 },
});
