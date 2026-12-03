import { type AvatarConfig, DEFAULT_AVATAR } from '@mundoazul/shared';
import { LinearGradient } from 'expo-linear-gradient';
import { type ReactNode, useEffect } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  FadeIn,
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
  ZoomIn,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useVoice } from '../lib/voice/context';
import { colors, motion, radius, shadow, space, TOUCH, type } from '../theme';
import { Icon, type IconName } from './icons';
import { usePresion } from './adn/movimiento';
import { color as adn, fuente } from './adn/tokens';
import { AvatarHead } from './AvatarHead';
import { SkyBackground } from './SkyBackground';

/* ---------- Pantalla ---------- */

export function Screen({
  children,
  scroll = true,
  footer,
  sky = 'sky',
}: {
  children: ReactNode;
  scroll?: boolean;
  footer?: ReactNode;
  sky?: 'sky' | 'dawn' | 'none';
}) {
  return (
    <View style={styles.screen}>
      {sky !== 'none' ? <SkyBackground variant={sky} /> : null}
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
        {scroll ? (
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {children}
          </ScrollView>
        ) : (
          <View style={[styles.content, { flex: 1 }]}>{children}</View>
        )}
        {footer ? (
          <View style={styles.footer}>
            {/* El contenido se desvanece bajo los botones en vez de cortarse. */}
            <LinearGradient colors={['rgba(245,249,255,0)', 'rgba(245,249,255,0.96)']} style={styles.footerFade} pointerEvents="none" />
            <Animated.View entering={FadeInDown.delay(250).springify().damping(18)} style={{ gap: space.sm }}>
              {footer}
            </Animated.View>
          </View>
        ) : null}
      </SafeAreaView>
    </View>
  );
}

/* ---------- Pasos del registro ---------- */

export function Steps({ current, total, label }: { current: number; total: number; label?: string }) {
  // ADN: la cápsula azul marino de arriba, como la de las actividades; el paso de ahora en dorado.
  return (
    <View style={[styles.steps, label ? styles.stepsAncha : null]} accessible accessibilityLabel={`Paso ${current} de ${total}${label ? `: ${label}` : ''}`}>
      <View style={styles.stepBars}>
        {Array.from({ length: total }, (_, i) => (
          <View key={i} style={[styles.stepBar, i < current && styles.stepBarOn, i === current - 1 && styles.stepBarNow]} />
        ))}
      </View>
      <Text style={styles.stepText} numberOfLines={2}>
        Paso {current} de {total}
        {label ? ` · ${label}` : ''}
      </Text>
    </View>
  );
}

/* ---------- Botón grande ---------- */

type ButtonKind = 'primary' | 'ghost' | 'soft' | 'danger' | 'ok' | 'azul';

/*
 * ADN: una píldora con su «borde» debajo que se hunde al tocarla, como una tecla.
 * primary: tinta oscura (la acción del paso); danger: rojo; ghost: blanca con contorno; soft: gris claro.
 */
const FACE: Record<ButtonKind, { bg: string; fg: string; edge?: string; outline?: string }> = {
  primary: { bg: adn.tinta, fg: '#FFFFFF', edge: '#050A1C' },
  danger: { bg: adn.peligro, fg: '#FFFFFF', edge: '#5E0F18' },
  ghost: { bg: '#FFFFFF', fg: adn.tinta, outline: adn.linea },
  soft: { bg: adn.niebla, fg: adn.tinta },
  // Una respuesta «buena» frente a una de peligro (p. ej. «Es de confianza» / «Es una estafa»).
  ok: { bg: adn.okTexto, fg: '#FFFFFF', edge: '#0D4A28' },
  // Azul de la marca: solo donde la voz grabada dice «toca el botón azul».
  azul: { bg: adn.marca, fg: '#FFFFFF', edge: '#12318F' },
};
const EDGE = 6;

export function BigButton({
  label,
  onPress,
  kind = 'primary',
  icon,
  disabled,
  loading,
  style,
  hint,
  compact = false,
}: {
  label: string;
  onPress: () => void;
  kind?: ButtonKind;
  icon?: IconName;
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
  hint?: string;
  /** Más bajo y con letra menor, para flotar sobre una escena sin taparla. */
  compact?: boolean;
}) {
  const face = FACE[kind];
  const off = Boolean(disabled || loading);
  const h = compact ? 56 : TOUCH;
  const edge = face.edge ? EDGE : 0;
  const { estilo, onPressIn, onPressOut, alTocar } = usePresion({ hundir: edge ? 4 : 0, achicar: edge ? 1 : 0.97 });

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ disabled: off, busy: Boolean(loading) }}
      disabled={off}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      onPress={() => {
        alTocar();
        onPress();
      }}
      style={[{ minHeight: h + edge }, off && !loading && styles.btnDisabled, style]}
    >
      {edge ? <View style={[styles.btnEdge, { top: edge, backgroundColor: face.edge }]} /> : null}
      <Animated.View style={[styles.btnFill, { minHeight: h, backgroundColor: face.bg }, face.outline ? { borderWidth: 2, borderColor: face.outline } : null, edge ? { marginBottom: edge } : null, estilo]}>
        {loading ? <ActivityIndicator color={face.fg} /> : icon ? <Icon name={icon} size={28} color={face.fg} /> : null}
        {/* Una sola palabra nunca se parte: se achica para entrar. */}
        <Text style={[styles.btnText, compact && styles.btnTextCompact, { color: face.fg }]} numberOfLines={label.includes(' ') ? 2 : 1} adjustsFontSizeToFit minimumFontScale={0.7}>
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

/* ---------- Tarjeta ---------- */

export function Card({ children, style, order }: { children: ReactNode; style?: StyleProp<ViewStyle>; order?: number }) {
  return (
    <Animated.View
      entering={order === undefined ? undefined : FadeInDown.delay(order * motion.stagger).springify().damping(18)}
      style={[styles.card, shadow.card, style]}
    >
      {children}
    </Animated.View>
  );
}

/* ---------- El guía (tu propio avatar) hablando ---------- */

/**
 * Tu avatar es tu guía (documento del proyecto, sección 11): su cara y una
 * burbuja con el mensaje. Sin voz por ahora; la voz llegará como servicio aparte.
 */
/** Tu personaje te dice algo: en una burbuja y en voz alta. */
export function GuideSays({ text, avatar, size = 72 }: { text: string; avatar?: AvatarConfig | null; size?: number }) {
  const { speak } = useVoice();
  useEffect(() => { void speak(text); }, [text, speak]);
  return (
    <View style={styles.say}>
      <Animated.View entering={ZoomIn.springify().damping(12)}>
        <AvatarHead config={avatar ?? DEFAULT_AVATAR} size={size} text={text} />
      </Animated.View>
      <Animated.View entering={FadeIn.delay(160).duration(300)} style={[styles.bubble, shadow.soft]}>
        <View style={styles.bubbleTail} />
        <Text style={type.body}>{text}</Text>
      </Animated.View>
    </View>
  );
}

/* ---------- Mensajes ---------- */

export function Notice({ text, tone = 'error' }: { text: string; tone?: 'error' | 'ok' | 'info' }) {
  const bg = tone === 'error' ? colors.errorSoft : tone === 'ok' ? colors.okSoft : colors.azulSuave;
  const fg = tone === 'error' ? colors.error : tone === 'ok' ? colors.ok : colors.azulHondo;
  const shake = useSharedValue(0);

  // Los errores se sacuden un poquito para llamar la atención sin asustar.
  useEffect(() => {
    if (tone !== 'error') return;
    shake.value = withSequence(withTiming(-8, { duration: 60 }), withTiming(8, { duration: 60 }), withTiming(-5, { duration: 60 }), withSpring(0));
  }, [shake, text, tone]);
  const shakeStyle = useAnimatedStyle(() => ({ transform: [{ translateX: shake.value }] }));

  return (
    <Animated.View entering={FadeInDown.springify().damping(16)} accessibilityLiveRegion="polite">
      <Animated.View style={[styles.notice, { backgroundColor: bg }, shakeStyle]}>
        <Icon name={tone === 'ok' ? 'check' : tone === 'error' ? 'alerta' : 'info'} size={26} color={fg} fill="transparent" />
        <Text style={[type.label, { color: fg, flex: 1 }]}>{text}</Text>
      </Animated.View>
    </Animated.View>
  );
}

/* ---------- Teclado numérico grande ---------- */

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'borrar'] as const;

export function NumberPad({ onDigit, onDelete }: { onDigit: (d: string) => void; onDelete: () => void }) {
  return (
    <View style={styles.pad}>
      {KEYS.map((k, i) => (k === '' ? <View key={i} style={styles.key} /> : <Key key={i} k={k} onPress={() => (k === 'borrar' ? onDelete() : onDigit(k))} />))}
    </View>
  );
}

function Key({ k, onPress }: { k: (typeof KEYS)[number]; onPress: () => void }) {
  const { estilo, onPressIn, onPressOut, alTocar } = usePresion({ hundir: 4, achicar: 1 });
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={k === 'borrar' ? 'Borrar' : k}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      onPress={() => {
        alTocar();
        onPress();
      }}
      style={styles.key}
    >
      <View style={styles.keyEdge} />
      <Animated.View style={[styles.keyFill, k === 'borrar' && styles.keyDelete, estilo]}>
        {k === 'borrar' ? <Icon name="retroceso" size={32} color={colors.ink} /> : <Text style={styles.keyText}>{k}</Text>}
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper2 },
  content: { padding: space.md, gap: space.md, flexGrow: 1 },
  footer: { paddingHorizontal: space.md, paddingBottom: space.md, paddingTop: space.sm },
  footerFade: { position: 'absolute', left: 0, right: 0, top: -28, bottom: 0 },
  steps: { alignSelf: 'flex-start', maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 20, paddingVertical: 8, borderRadius: 999, backgroundColor: adn.tinta },
  // Con su nombre («Tu personaje») ocupa todo el ancho, como la cápsula de las actividades.
  stepsAncha: { alignSelf: 'stretch' },
  stepBars: { flexDirection: 'row', gap: 6 },
  stepBar: { width: 14, height: 12, borderRadius: 6, backgroundColor: 'rgba(255,255,255,0.3)' },
  stepBarOn: { backgroundColor: '#FFFFFF' },
  stepBarNow: { width: 30, backgroundColor: '#F6D38A' },
  stepText: { flexShrink: 1, fontFamily: fuente.titulo, fontSize: 19, lineHeight: 23, color: '#FFFFFF' },
  btnEdge: { position: 'absolute', left: 0, right: 0, bottom: 0, borderRadius: radius.pill },
  btnFill: {
    borderRadius: radius.pill,
    paddingHorizontal: 22,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  btnDisabled: { opacity: 0.4 },
  btnText: { fontFamily: fuente.titulo, fontSize: 21, lineHeight: 25, textAlign: 'center', flexShrink: 1 },
  btnTextCompact: { fontSize: 19 },
  card: { backgroundColor: colors.paper, borderRadius: radius.lg, padding: space.md, gap: space.sm },
  say: { flexDirection: 'row', alignItems: 'flex-end', gap: space.sm },
  bubble: {
    flex: 1,
    backgroundColor: colors.paper,
    borderRadius: 24,
    borderBottomLeftRadius: 8,
    padding: space.md,
    gap: space.sm,
  },
  bubbleTail: {
    position: 'absolute',
    left: -7,
    bottom: 14,
    width: 16,
    height: 16,
    backgroundColor: colors.paper,
    transform: [{ rotate: '45deg' }],
    borderRadius: 3,
  },
  notice: { borderRadius: radius.md, paddingVertical: 14, paddingHorizontal: space.md, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  pad: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: space.sm },
  key: { width: '31.5%', height: 76 },
  keyEdge: { position: 'absolute', left: 0, right: 0, top: 6, bottom: 0, borderRadius: radius.md, backgroundColor: 'rgba(14,27,61,0.14)' },
  keyFill: {
    height: 70,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  keyDelete: { backgroundColor: '#EEF2F8' },
  keyText: { fontFamily: fuente.titulo, fontSize: 32, color: colors.ink },
});
