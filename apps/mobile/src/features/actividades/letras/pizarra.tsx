import type { LetterDrawing } from '@mundoazul/shared';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  cancelAnimation,
  FadeOut,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
  ZoomIn,
} from 'react-native-reanimated';
import { prefersReducedMotion } from '../../../lib/feedback';
import { color, fuente, medida, resorte, sombra, usePresion } from '../../../ui/adn';
import { Icon, type IconName } from '../../../ui/icons';
import { DibujoLetra } from '../../../ui/illustrations/letras';
import { trocear } from './trocear';

/*
 * La forma del Reino de las Letras: una pizarra verde con marco de madera dorada, fichas de
 * madera clara con su canto (se tocan para oírlas) y láminas blancas clavadas con su dibujo. La
 * tiza es crema sobre verde: el contraste es alto y no cansa.
 */

export const LETRAS = {
  pizarra: ['#3A6C54', '#2E5A46', '#264C3B'] as const,
  marco: '#E8B04A',
  canto: '#B9801C',
  tiza: '#F7F3E6',
  tizaSuave: 'rgba(247,243,230,0.28)',
  madera: '#FBE6BC',
  maderaCanto: '#D29A3E',
  sol: '#FFC53D',
} as const;

/** La pizarra: marco dorado con su canto y el verde con un brillo suave arriba. */
export function Pizarra({ children, style, contenido }: { children: ReactNode; style?: StyleProp<ViewStyle>; contenido?: StyleProp<ViewStyle> }) {
  return (
    <View style={[s.canto, style]}>
      <View style={s.marco}>
        <LinearGradient colors={LETRAS.pizarra} style={[s.tabla, contenido]}>
          {children}
        </LinearGradient>
      </View>
    </View>
  );
}

/** Texto escrito con tiza. `ajustar`: en una sola línea, se achica si no cabe. */
export function Tiza({ children, tamano = 40, style, ajustar = false }: { children: ReactNode; tamano?: number; style?: StyleProp<ViewStyle>; ajustar?: boolean }) {
  return (
    <Text
      style={[s.tiza, { fontSize: tamano, lineHeight: Math.round(tamano * 1.15) }, style as never]}
      maxFontSizeMultiplier={1.3}
      {...(ajustar ? { numberOfLines: 1, adjustsFontSizeToFit: true, minimumFontScale: 0.6 } : {})}
    >
      {children}
    </Text>
  );
}

export type EstadoFicha = 'normal' | 'iluminada' | 'error' | 'senalada' | 'usada';

/**
 * Ficha de madera: se hunde al tocarla, brilla cuando la voz la dice, late cuando te la señala y tiembla si no era.
 * `papel`: tarjeta blanca (para los dibujos). `alto`: más alta que la ficha de siempre. `elegida`: la
 * que la persona tocó, para el lector de pantalla.
 */
export function Ficha({
  texto,
  estado = 'normal',
  onPress,
  etiqueta,
  tamano = 34,
  alto,
  papel = false,
  elegida = false,
  style,
  children,
}: {
  texto: string;
  estado?: EstadoFicha;
  onPress?: () => void;
  etiqueta?: string;
  tamano?: number;
  alto?: number;
  papel?: boolean;
  elegida?: boolean;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}) {
  const { estilo, onPressIn, onPressOut, alTocar } = usePresion({ hundir: 5, achicar: 0.97 });
  const realce = useSharedValue(0);
  const temblor = useSharedValue(0);
  const reducir = prefersReducedMotion();
  useEffect(() => {
    cancelAnimation(realce);
    if (reducir) realce.value = estado === 'iluminada' || estado === 'senalada' ? 1 : 0;
    else if (estado === 'senalada') realce.value = withRepeat(withSequence(withTiming(1, { duration: 520 }), withTiming(0.35, { duration: 520 })), -1, true);
    else realce.value = withSpring(estado === 'iluminada' ? 1 : 0, resorte.alegre);
    if (estado === 'error' && !reducir) temblor.value = withSequence(withTiming(-6, { duration: 60 }), withTiming(6, { duration: 70 }), withTiming(-4, { duration: 60 }), withSpring(0, resorte.presion));
  }, [estado, realce, reducir, temblor]);
  const animado = useAnimatedStyle(() => ({ transform: [{ translateX: temblor.value }, { scale: 1 + realce.value * 0.07 }] }));
  const anillo = useAnimatedStyle(() => ({ opacity: realce.value }));
  const cara = estado === 'error' ? s.caraError : estado === 'iluminada' || estado === 'senalada' ? s.caraLuz : null;
  const usada = estado === 'usada';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={etiqueta ?? texto}
      accessibilityState={{ disabled: usada || !onPress, selected: elegida }}
      disabled={usada || !onPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      onPress={() => {
        alTocar();
        onPress?.();
      }}
      style={[s.fichaHueco, style]}
    >
      <Animated.View style={[animado, usada && s.usada]}>
        <Animated.View pointerEvents="none" style={[s.anillo, anillo]} />
        <Animated.View style={[s.ficha, papel && s.fichaPapel, alto ? { minHeight: alto } : null, cara, estilo]}>
          {children ?? <Text style={[s.fichaTexto, { fontSize: tamano, lineHeight: Math.round(tamano * 1.15) }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={1.2}>
            {texto}
          </Text>}
        </Animated.View>
      </Animated.View>
    </Pressable>
  );
}

/** La palabra con las letras de la lección resaltadas (todas sus apariciones; ver `trocear`). */
export function PalabraResaltada({
  palabra,
  letras,
  tamano = 30,
  colorBase = color.tinta,
  colorLetra = '#C2461F',
}: {
  palabra: string;
  letras: string | readonly string[];
  tamano?: number;
  colorBase?: string;
  colorLetra?: string;
}) {
  const partes = trocear(palabra, letras);
  return (
    <Text style={[s.palabra, { fontSize: tamano, lineHeight: Math.round(tamano * 1.2), color: colorBase }]} maxFontSizeMultiplier={1.3}>
      {partes.map(([texto, marcada], i) => (
        <Text key={i} style={marcada ? [s.marcada, { color: colorLetra }] : null}>
          {texto}
        </Text>
      ))}
    </Text>
  );
}

/** Lámina blanca clavada en la pizarra: el dibujo y, debajo, su palabra. */
export function Lamina({ dibujo, palabra, letra, tamano = 104, inclinar = -2, style }: { dibujo: LetterDrawing; palabra?: string; letra?: string; tamano?: number; inclinar?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[s.lamina, { transform: [{ rotate: `${inclinar}deg` }] }, style]}>
      <Chinche />
      <DibujoLetra id={dibujo} size={tamano} />
      {palabra ? <PalabraResaltada palabra={palabra} letras={letra ?? ''} tamano={Math.round(tamano * 0.27)} /> : null}
    </View>
  );
}

/** La chinche roja que sujeta una lámina o una tarjeta de dibujo. */
export function Chinche() {
  return <View style={s.chinche} />;
}

const PILDORA = {
  sol: { fondo: '#FFE7A3', canto: '#E2B23C', contorno: null },
  blanca: { fondo: '#FFFFFF', canto: 'rgba(14,27,61,0.28)', contorno: color.tinta },
} as const;

/** Píldora de la pizarra con su dibujo y su palabra: amarilla clara para oír, blanca con borde para borrar. */
export function Pildora({
  texto,
  icono,
  onPress,
  tono = 'blanca',
  desactivado = false,
  etiqueta,
  style,
  detras,
}: {
  texto: string;
  icono: IconName;
  onPress: () => void;
  tono?: keyof typeof PILDORA;
  desactivado?: boolean;
  etiqueta?: string;
  style?: StyleProp<ViewStyle>;
  /** Lo que se ve detrás de la píldora (la onda de «Escuchar»). */
  detras?: ReactNode;
}) {
  const { estilo, onPressIn, onPressOut, alTocar } = usePresion({ hundir: 4, achicar: 1 });
  const cara = PILDORA[tono];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={etiqueta ?? texto}
      accessibilityState={{ disabled: desactivado }}
      disabled={desactivado}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      onPress={() => {
        alTocar();
        onPress();
      }}
      style={[s.pildora, desactivado && s.apagada, style]}
    >
      {detras}
      <View style={[s.pildoraCanto, { backgroundColor: cara.canto }]} />
      <Animated.View style={[s.pildoraCara, { backgroundColor: cara.fondo }, cara.contorno ? { borderWidth: 2.5, borderColor: cara.contorno } : null, estilo]}>
        <Icon name={icono} size={30} color={color.tinta} />
        <Text style={s.pildoraTexto} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
          {texto}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

/** «Escuchar»: la píldora amarilla para oír otra vez; late mientras tu personaje habla. */
export function Escuchar({ onPress, hablando, etiqueta = 'Escuchar otra vez', style }: { onPress: () => void; hablando: boolean; etiqueta?: string; style?: StyleProp<ViewStyle> }) {
  const onda = useSharedValue(0);
  const reducir = prefersReducedMotion();
  useEffect(() => {
    cancelAnimation(onda);
    onda.value = hablando && !reducir ? withRepeat(withTiming(1, { duration: 1100 }), -1, false) : withTiming(0, { duration: 200 });
  }, [hablando, onda, reducir]);
  const ondaEstilo = useAnimatedStyle(() => ({ opacity: (1 - onda.value) * 0.6, transform: [{ scaleX: 1 + onda.value * 0.08 }, { scaleY: 1 + onda.value * 0.3 }] }));
  return (
    <Pildora
      texto="Escuchar"
      icono="escuchar"
      tono="sol"
      onPress={onPress}
      etiqueta={etiqueta}
      style={style}
      detras={<Animated.View pointerEvents="none" style={[s.onda, ondaEstilo]} />}
    />
  );
}

/** Verdadero durante `ms` cada vez que `clave` cambia a un valor no nulo (para el visto de «¡bien!»). */
export function useDestello(clave: number | string | null, ms = 1500): boolean {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (clave === null) return;
    setVisible(true);
    const t = setTimeout(() => setVisible(false), ms);
    return () => clearTimeout(t);
  }, [clave, ms]);
  return visible;
}

/**
 * Lo que se está escribiendo, arriba de la pizarra: las letras ya hechas en tiza, la de ahora en
 * dorado y subrayada, las que faltan más tenues pero legibles. `actual` null: todas hechas.
 */
export function FilaModelo({ letras, actual, etiqueta }: { letras: readonly string[]; actual: number | null; etiqueta: string }) {
  return (
    <View style={s.modelo} accessibilityLabel={etiqueta}>
      {letras.map((c, i) => (
        <Text key={i} style={[s.modeloLetra, actual === null || i < actual ? s.modeloHecha : i === actual ? s.modeloActual : null]} maxFontSizeMultiplier={1.2}>
          {c}
        </Text>
      ))}
    </View>
  );
}

/** El sello verde de «¡bien!» en la esquina de la pizarra; `clave` distinta, sello nuevo. */
export function Sello({ clave }: { clave: number | string }) {
  return (
    <Animated.View key={`ok-${clave}`} entering={ZoomIn.springify().damping(12)} exiting={FadeOut.duration(400)} style={s.sello} pointerEvents="none">
      <Icon name="check" size={34} color="#FFFFFF" />
    </Animated.View>
  );
}

const s = StyleSheet.create({
  canto: { backgroundColor: LETRAS.canto, borderRadius: 26, paddingBottom: 6, ...sombra.suave },
  marco: { flexGrow: 1, backgroundColor: LETRAS.marco, borderRadius: 26, padding: 8 },
  tabla: { flexGrow: 1, borderRadius: 18, padding: 14, overflow: 'hidden' },
  tiza: {
    fontFamily: fuente.titulo,
    color: LETRAS.tiza,
    textAlign: 'center',
    textShadowColor: 'rgba(255,255,255,0.28)',
    textShadowRadius: 6,
    textShadowOffset: { width: 0, height: 0 },
  },
  fichaHueco: { minWidth: 76 },
  ficha: {
    minHeight: 76,
    paddingHorizontal: 12,
    borderRadius: 18,
    backgroundColor: LETRAS.madera,
    borderBottomWidth: 6,
    borderBottomColor: LETRAS.maderaCanto,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fichaPapel: { backgroundColor: '#FFFFFF', borderBottomColor: '#F0C75E', paddingTop: 14, ...sombra.suave },
  caraLuz: { backgroundColor: '#FFF4D1', borderBottomColor: '#E2A524' },
  caraError: { backgroundColor: '#FDE7EA', borderBottomColor: '#C25563' },
  usada: { opacity: 0.3 },
  anillo: { position: 'absolute', top: -5, left: -5, right: -5, bottom: -5, borderRadius: 22, borderWidth: 4, borderColor: LETRAS.sol },
  fichaTexto: { fontFamily: fuente.titulo, color: color.tinta, textAlign: 'center' },
  palabra: { fontFamily: fuente.titulo, textAlign: 'center' },
  marcada: { textDecorationLine: 'underline' },
  lamina: { backgroundColor: '#FFFFFF', borderRadius: 14, paddingTop: 14, paddingBottom: 8, paddingHorizontal: 12, alignItems: 'center', ...sombra.suave },
  chinche: { position: 'absolute', top: 5, width: 12, height: 12, borderRadius: 6, backgroundColor: '#E5484D', borderWidth: 2, borderColor: '#9F1D2B' },
  // Del alto de toque del ADN (64) más su canto, como los botones secundarios.
  pildora: { height: medida.toque + 5, minWidth: 120 },
  apagada: { opacity: 0.4 },
  pildoraCanto: { position: 'absolute', left: 0, right: 0, top: 5, height: medida.toque, borderRadius: medida.pildora },
  pildoraCara: { height: medida.toque, borderRadius: medida.pildora, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 14 },
  pildoraTexto: { flexShrink: 1, fontFamily: fuente.titulo, fontSize: 21, color: color.tinta },
  onda: { position: 'absolute', left: 0, right: 0, top: 0, height: medida.toque, borderRadius: medida.pildora, backgroundColor: LETRAS.sol },
  modelo: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'flex-end', gap: 2, minHeight: 56 },
  modeloLetra: { fontFamily: fuente.titulo, fontSize: 40, lineHeight: 48, color: 'rgba(247,243,230,0.5)', paddingHorizontal: 3 },
  modeloActual: { color: LETRAS.sol, textDecorationLine: 'underline' },
  modeloHecha: { color: LETRAS.tiza },
  sello: { position: 'absolute', top: 12, right: 12, width: 56, height: 56, borderRadius: 28, backgroundColor: '#2E9E5B', alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: '#FFFFFF' },
});
