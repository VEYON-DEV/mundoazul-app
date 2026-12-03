import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { colors, fonts, radius, space } from '../../theme';
import { circle, sparkle } from '../../ui/icon-kit';
import { Icon } from '../../ui/icons';
import { useFocusAnchor } from './notebook-focus';
import { usePinnedChrome } from './notebook-parts';
import { notebook } from './notebook-tokens';

/*
 * La cabecera de Mi ficha: una tarjeta azul rey con el ícono de la ficha en su
 * disco crema, el título, cuándo se actualizó y una sola línea de para qué
 * sirve. Compacta, para que los datos aparezcan pronto. Es también el ancla de
 * «mostrar la página»: el pedido se confirma cuando esta cabecera se ve.
 */

const hidden = { accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' } as const;

export function FactsHero({ intro, updated }: {
  /** Para qué sirve la ficha; null mientras abre o si no se pudo abrir. */
  intro: string | null;
  /** «hoy, 10:12», «3 de octubre»; null si nunca se anotó nada. */
  updated: string | null;
}) {
  // Con letra muy grande el disco (decorativo) cede su lugar para que el título no se parta.
  const roomy = usePinnedChrome();
  const anchor = useFocusAnchor(null);
  return (
    <View ref={anchor.box} onLayout={anchor.onLayout} style={styles.hero}>
      <LinearGradient colors={notebook.hero} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <Sparkles />
      <View style={styles.top}>
        {roomy ? (
          <View style={styles.disc} {...hidden}>
            <Icon name="ficha" size={40} />
          </View>
        ) : null}
        <View style={styles.titles}>
          <Text style={styles.title} accessibilityRole="header">
            Mi ficha
          </Text>
          {updated ? (
            <View style={styles.updated}>
              <Icon name="calendario" size={20} color={colors.paper} />
              <Text style={styles.updatedText}>Actualizada {updated}</Text>
            </View>
          ) : null}
        </View>
      </View>
      {intro ? <Text style={styles.intro}>{intro}</Text> : null}
    </View>
  );
}

/** Destellos dorados en la esquina, como el cielo del cuaderno: quietos y ocultos al lector. */
function Sparkles() {
  return (
    <View style={styles.sparkles} pointerEvents="none" {...hidden}>
      <Svg width={88} height={64} viewBox="0 0 88 64">
        <Path d={sparkle(70, 16, 9)} fill={notebook.gold} />
        <Path d={sparkle(48, 8, 4)} fill={notebook.gold} opacity={0.85} />
        <Path d={circle(80, 42, 2.2)} fill={notebook.star} />
        <Path d={circle(58, 30, 1.6)} fill={notebook.star} opacity={0.8} />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: radius.md, overflow: 'hidden', paddingHorizontal: space.md, paddingVertical: 14, gap: space.sm },
  sparkles: { position: 'absolute', top: 0, right: 0 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  disc: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: notebook.sheet,
    borderWidth: 3,
    borderColor: notebook.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titles: { flex: 1, gap: 2 },
  title: { fontFamily: fonts.display, fontSize: 30, lineHeight: 36, color: colors.paper },
  updated: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  updatedText: { flexShrink: 1, fontFamily: fonts.bold, fontSize: 16, lineHeight: 21, color: notebook.heroMuted },
  intro: { fontFamily: fonts.body, fontSize: 18, lineHeight: 25, color: colors.paper },
});
