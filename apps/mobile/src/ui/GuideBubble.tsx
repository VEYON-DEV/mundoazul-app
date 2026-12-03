import { useState } from 'react';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { colors, fonts, shadow } from '../theme';
import { Icon } from './icons';
import { PressableScale } from './motion';

/** Lo que dice tu personaje: un título corto (opcional) y el mensaje. */
export interface GuideLine {
  title?: string;
  body: string;
}

/** Líneas del mensaje que se ven sin abrir la burbuja. */
const LINES = 2;
/** Abierta, la burbuja no pasa de esta parte de la pantalla: lo demás se desplaza. */
const OPEN_SHARE = 0.4;

/**
 * Burbuja del guía sobre el mundo. Muestra el título y dos líneas (o una sola,
 * `lines={1}`, donde el escenario necesita espacio); si el mensaje no entra, se
 * ve «Ver más» y al tocarla se abre entera, con su propio desplazamiento en vez
 * de crecer sin límite sobre la pantalla. El lector de pantalla siempre recibe
 * el mensaje completo.
 */
export function GuideBubble({ line, lines: maxLines = LINES }: { line: GuideLine; lines?: number }) {
  const { height } = useWindowDimensions();
  const text = [line.title, line.body].filter(Boolean).join(' ');
  const [lines, setLines] = useState(0);
  const [open, setOpen] = useState(false);
  // Un mensaje nuevo llega cerrado y se vuelve a medir.
  const [shown, setShown] = useState(text);
  if (shown !== text) {
    setShown(text);
    setOpen(false);
    setLines(0);
  }
  const long = lines > maxLines;
  // En una línea, la flecha va al lado del texto en vez de debajo.
  const inline = maxLines === 1 && !open;

  const content = (
    <>
      {line.title && !inline ? (
        <Text style={styles.title} numberOfLines={open ? undefined : 2}>
          {line.title}
        </Text>
      ) : null}
      <View>
        {/* Copia invisible sin límite de líneas: dice si el mensaje entra cerrado. Sobresale
            de la burbuja, así que no recibe toques: no tapa lo que haya debajo. */}
        <Text
          style={[styles.body, styles.measure, maxLines === 1 && styles.measureInline]}
          onTextLayout={(e) => setLines(e.nativeEvent.lines.length)}
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {maxLines === 1 ? text : line.body}
        </Text>
        {open ? (
          <ScrollView style={{ maxHeight: height * OPEN_SHARE }} nestedScrollEnabled>
            <Text style={styles.body}>{line.body}</Text>
          </ScrollView>
        ) : inline ? (
          <View style={styles.inline}>
            <Text style={[styles.body, { flex: 1 }]} numberOfLines={1}>
              {text}
            </Text>
            {long ? <Icon name="derecha" size={18} color={colors.azul} fill="transparent" /> : null}
          </View>
        ) : (
          <Text style={styles.body} numberOfLines={maxLines}>
            {line.body}
          </Text>
        )}
      </View>
      {long && !inline ? (
        <View style={styles.more}>
          <Text style={styles.moreText}>{open ? 'Ver menos' : 'Ver más'}</Text>
          <View style={{ transform: [{ rotate: open ? '-90deg' : '90deg' }] }}>
            <Icon name="derecha" size={18} color={colors.azul} fill="transparent" />
          </View>
        </View>
      ) : null}
    </>
  );

  return (
    <Animated.View key={text} entering={FadeIn.duration(260)} style={[styles.bubble, shadow.card]} accessibilityLiveRegion="polite">
      <View style={styles.tail} />
      {long ? (
        <PressableScale
          scaleTo={0.98}
          accessibilityRole="button"
          accessibilityLabel={text}
          accessibilityHint={open ? 'Toca para achicar el mensaje' : 'Toca para leer el mensaje completo'}
          accessibilityState={{ expanded: open }}
          onPress={() => setOpen((v) => !v)}
          style={[styles.inner, maxLines === 1 && styles.innerCompact]}
        >
          {content}
        </PressableScale>
      ) : (
        <View style={[styles.inner, maxLines === 1 && styles.innerCompact]} accessible accessibilityLabel={text}>
          {content}
        </View>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  bubble: { flex: 1, backgroundColor: 'rgba(255,255,255,0.97)', borderRadius: 20, borderTopLeftRadius: 6 },
  tail: {
    position: 'absolute',
    left: -7,
    top: 14,
    width: 14,
    height: 14,
    backgroundColor: 'rgba(255,255,255,0.97)',
    transform: [{ rotate: '45deg' }],
  },
  inner: { paddingHorizontal: 14, paddingVertical: 10, minHeight: 60, justifyContent: 'center', gap: 2 },
  innerCompact: { minHeight: 48, paddingVertical: 8 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  title: { fontFamily: fonts.bold, fontSize: 17, lineHeight: 22, color: colors.ink },
  body: { fontFamily: fonts.body, fontSize: 17, lineHeight: 23, color: colors.ink },
  measure: { position: 'absolute', left: 0, right: 0, top: 0, opacity: 0 },
  /** En una línea se mide con el título y dejando sitio a la flecha. */
  measureInline: { paddingRight: 22 },
  more: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 2, marginTop: 2, minHeight: 28 },
  moreText: { fontFamily: fonts.bold, fontSize: 15, color: colors.azul },
});
