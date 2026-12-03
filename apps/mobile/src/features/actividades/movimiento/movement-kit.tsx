import { type ReactNode, useEffect } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { prefersReducedMotion } from '../../../lib/feedback';
import { Icon } from '../../../ui/icons';
import { Boton, color, colorIsla, entrar, fuente, medida, mezcla, resorte, sombra, usePresion } from '../../../ui/adn';

/*
 * El ADN en el Valle del Movimiento, «el escenario»: tu personaje es el protagonista y enseña
 * el ejercicio; abajo quedan placas blancas con su canto, fichas naranjas que se hunden al
 * tocarlas (lo elegido, relleno y con visto) y una sola «Pausa» enorme mientras el cuerpo está
 * ocupado. Lo comparten la Rutina, Mi prueba física y la Caminata.
 */

const ISLA = colorIsla('movimiento');

export const VALLE = {
  color: ISLA,
  /** Relleno de lo elegido: el texto blanco encima se lee bien. */
  fuerte: mezcla(ISLA, -0.12),
  /** Texto e íconos naranjas sobre blanco o sobre `suave` (contraste AA). */
  hondo: mezcla(ISLA, -0.38),
  /** Fondo de fichas, pistas y etiquetas. */
  suave: mezcla(ISLA, 0.88),
  /** Contorno y canto de lo que no está elegido. */
  borde: mezcla(ISLA, 0.62),
  /** Canto de lo elegido. */
  canto: mezcla(ISLA, -0.34),
} as const;

/** Alto de la «Pausa»: la cosa más fácil de tocar de la pantalla. */
export const PAUSA_ALTO = 84;

/** Textos del escenario: nada menor de 18 (las etiquetas de arriba, 16). */
export const letraValle = StyleSheet.create({
  grande: { fontFamily: fuente.titulo, fontSize: 28, lineHeight: 32, letterSpacing: -0.3, color: color.tinta },
  titulo: { fontFamily: fuente.titulo, fontSize: 22, lineHeight: 27, color: color.tinta },
  cuerpo: { fontFamily: fuente.texto, fontSize: 19, lineHeight: 26, color: color.tinta },
  fuerte: { fontFamily: fuente.fuerte, fontSize: 19, lineHeight: 25, color: color.tinta },
  suave: { fontFamily: fuente.texto, fontSize: 18, lineHeight: 24, color: color.tinta2 },
  kicker: { fontFamily: fuente.titulo, fontSize: 16, lineHeight: 20, letterSpacing: 0.6, color: VALLE.hondo },
});

/** Placa blanca con esquinas grandes y su canto abajo; entra subiendo. */
export function Placa({
  children,
  orden = 0,
  fila = false,
  etiqueta,
  vivo,
  style,
}: {
  children: ReactNode;
  orden?: number;
  /** Ícono o anillo a la izquierda y lo demás a la derecha. */
  fila?: boolean;
  /** Si se pasa, la placa se lee de una vez con esta etiqueta. */
  etiqueta?: string;
  vivo?: 'polite' | 'assertive';
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Animated.View
      entering={entrar(orden)}
      style={[styles.placa, fila && styles.fila, style]}
      accessible={etiqueta !== undefined}
      accessibilityLabel={etiqueta}
      accessibilityLiveRegion={vivo}
    >
      {children}
    </Animated.View>
  );
}

/** La única acción mientras el cuerpo trabaja: «Pausa», enorme y a todo lo ancho. */
export function PausaGrande({ onPress }: { onPress: () => void }) {
  return <Boton texto="Pausa" icono="corazon" alto={PAUSA_ALTO} onPress={onPress} style={styles.ancho} />;
}

/** Etiqueta naranja de en qué momento estamos («Te explico», «En pausa»…). */
export function Rotulo({ texto, icono }: { texto: string; icono?: ReactNode }) {
  return (
    <View style={styles.rotulo}>
      {icono}
      <Text style={styles.rotuloTexto}>{texto}</Text>
    </View>
  );
}

/**
 * Ficha que se elige: blanca con contorno naranja; elegida, rellena de naranja y con su visto.
 * Se hunde al tocarla y, al quedar elegida, da un saltito. Sin `onPress` solo muestra
 * (p. ej. el lugar del celular que tu personaje está enseñando).
 */
export function Opcion({
  texto,
  detalle,
  dibujo,
  final,
  on = false,
  onPress,
  etiqueta,
  pista,
  rol = 'button',
  vertical = false,
  letra = false,
  resaltar = false,
  style,
}: {
  texto: string;
  detalle?: string;
  /** Ícono o dibujo, en su ficha redonda. */
  dibujo?: ReactNode;
  /** Lo de la derecha cuando no está elegida (p. ej. una flecha). */
  final?: ReactNode;
  on?: boolean;
  onPress?: () => void;
  etiqueta?: string;
  pista?: string;
  rol?: 'button' | 'radio' | 'switch';
  /** Dibujo arriba y nombre abajo, centrados. */
  vertical?: boolean;
  /** Una letra grande (las ruedas A, B+…). */
  letra?: boolean;
  /** Sin estar elegida, con el contorno marcado (p. ej. tu letra guardada mientras se propone otra). */
  resaltar?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { estilo, onPressIn, onPressOut, alTocar } = usePresion({ hundir: 3, achicar: 0.97 });
  const salto = useSharedValue(1);
  useEffect(() => {
    if (on && !prefersReducedMotion()) salto.value = withSequence(withTiming(1.06, { duration: 90 }), withSpring(1, resorte.presion));
  }, [on, salto]);
  const saltoEstilo = useAnimatedStyle(() => ({ transform: [{ scale: salto.value }] }));
  const centro = vertical || letra;
  const cuerpo = (
    <Animated.View style={[saltoEstilo, styles.llenar]}>
      <Animated.View style={[styles.opcion, centro ? styles.vertical : styles.horizontal, resaltar && styles.resaltada, on && styles.on, estilo]}>
        {dibujo ? <View style={[styles.ficha, on && styles.fichaOn]}>{dibujo}</View> : null}
        <View style={centro ? styles.textosV : styles.textosH}>
          <Text style={[letra ? styles.letra : styles.texto, centro && styles.centro, on && styles.blanco]}>{texto}</Text>
          {detalle ? <Text style={[styles.detalle, centro && styles.centro, on && styles.blanco]}>{detalle}</Text> : null}
        </View>
        {on ? (
          <View style={[styles.visto, centro && styles.vistoEsquina]}>
            <Icon name="check" size={20} color={VALLE.fuerte} />
          </View>
        ) : centro ? null : (
          final
        )}
      </Animated.View>
    </Animated.View>
  );
  if (!onPress)
    return (
      <View style={style} accessible accessibilityLabel={etiqueta ?? texto} accessibilityHint={pista} accessibilityState={{ selected: on }}>
        {cuerpo}
      </View>
    );
  return (
    <Pressable
      accessibilityRole={rol}
      accessibilityLabel={etiqueta ?? texto}
      accessibilityHint={pista}
      accessibilityState={rol === 'button' ? { selected: on } : { checked: on }}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      onPress={() => {
        alTocar();
        onPress();
      }}
      style={style}
    >
      {cuerpo}
    </Pressable>
  );
}

const CANTO = 5;

const styles = StyleSheet.create({
  placa: {
    gap: 10,
    padding: 16,
    borderRadius: 26,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 6,
    borderBottomColor: 'rgba(14,27,61,0.08)',
    ...sombra.suave,
  },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  // A todo lo ancho, tanto en una fila que envuelve como en una columna.
  ancho: { width: '100%' },
  rotulo: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 6, minHeight: 36, paddingLeft: 10, paddingRight: 14, borderRadius: medida.pildora, backgroundColor: VALLE.suave },
  rotuloTexto: { fontFamily: fuente.fuerte, fontSize: 18, lineHeight: 22, color: VALLE.hondo },
  llenar: { flexGrow: 1 },
  opcion: {
    flexGrow: 1,
    minHeight: medida.toque,
    borderRadius: 22,
    borderWidth: 2,
    borderBottomWidth: CANTO,
    borderColor: VALLE.borde,
    backgroundColor: '#FFFFFF',
  },
  horizontal: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, paddingHorizontal: 12 },
  vertical: { alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 10, paddingHorizontal: 6 },
  resaltada: { borderWidth: 3, borderBottomWidth: CANTO, borderColor: VALLE.fuerte, borderBottomColor: VALLE.canto },
  on: { backgroundColor: VALLE.fuerte, borderColor: VALLE.fuerte, borderBottomColor: VALLE.canto },
  ficha: { width: 56, height: 56, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: VALLE.suave },
  fichaOn: { backgroundColor: '#FFFFFF' },
  textosH: { flex: 1, minWidth: 0, gap: 2 },
  textosV: { alignSelf: 'stretch', gap: 2 },
  texto: { fontFamily: fuente.titulo, fontSize: 19, lineHeight: 23, color: color.tinta },
  letra: { fontFamily: fuente.titulo, fontSize: 30, lineHeight: 36, color: VALLE.hondo },
  detalle: { fontFamily: fuente.texto, fontSize: 18, lineHeight: 23, color: color.tinta2 },
  centro: { textAlign: 'center' },
  blanco: { color: '#FFFFFF' },
  visto: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF' },
  vistoEsquina: { position: 'absolute', top: 6, right: 6 },
});
