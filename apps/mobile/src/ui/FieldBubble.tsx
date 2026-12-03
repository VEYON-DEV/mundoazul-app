import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useVoice } from '../lib/voice';
import { colors, fonts, radius, shadow, type } from '../theme';

/**
 * Lo que dice tu personaje, en un globo que flota sobre la escena y apunta
 * hacia él (está justo debajo). También lo dice en voz alta, salvo `silent`:
 * cuando es una pregunta, la pantalla la hace con su turno de respuesta.
 */
export function FieldBubble({
  text,
  kicker,
  lead,
  big = false,
  silent = false,
}: {
  text: string;
  kicker?: string | undefined;
  lead?: string | undefined;
  big?: boolean;
  silent?: boolean;
}) {
  const { speak } = useVoice();
  useEffect(() => {
    if (!silent) speak(lead ? `${lead} ${text}` : text);
  }, [silent, lead, text, speak]);
  return (
    <Animated.View key={text} entering={FadeInDown.springify().damping(16)} style={[styles.bubble, shadow.card]} accessibilityLiveRegion="polite">
      {kicker ? <Text style={type.kicker}>{kicker}</Text> : null}
      {lead ? <Text style={styles.lead}>{lead}</Text> : null}
      <Text style={big ? styles.big : type.body} accessibilityRole={big ? 'header' : 'text'}>
        {text}
      </Text>
      <View style={styles.tail} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  bubble: { gap: 6, paddingHorizontal: 18, paddingVertical: 14, borderRadius: radius.lg, backgroundColor: colors.paper },
  lead: { ...type.bodyMuted, fontSize: 17, lineHeight: 23 },
  big: { fontFamily: fonts.display, fontSize: 25, lineHeight: 31, color: colors.ink },
  tail: {
    position: 'absolute',
    bottom: -9,
    left: '50%',
    width: 20,
    height: 20,
    marginLeft: -10,
    backgroundColor: colors.paper,
    transform: [{ rotate: '45deg' }],
  },
});
