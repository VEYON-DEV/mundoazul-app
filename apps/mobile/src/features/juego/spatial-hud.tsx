import { StyleSheet, Text, View } from 'react-native';
import { VoiceButton } from '../../lib/voice/VoiceButton';
import { color, fuente, medida } from '../../ui/adn';

/*
 * La cara para hablar sobre el mundo: la cabeza viva de tu personaje (el botón de la voz, con
 * todo lo suyo: mantener para hablar, deslizar para cancelar, la luz de «Hey…») y debajo la
 * misma palabra que la cara de la barra de abajo, «Hablar», en una píldora blanca del ADN.
 */

/** El micrófono con su invitación escrita: hablar siempre está a un toque. */
export function TalkToMe() {
  return (
    <View style={styles.talk} pointerEvents="box-none">
      <VoiceButton floating={false} size={66} />
      <Text style={styles.talkText} importantForAccessibility="no" accessibilityElementsHidden>
        Hablar
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  talk: { alignItems: 'center', gap: 4 },
  talkText: {
    overflow: 'hidden',
    paddingHorizontal: 12,
    paddingVertical: 3,
    borderRadius: medida.pildora,
    backgroundColor: '#FFFFFF',
    fontFamily: fuente.titulo,
    fontSize: 17,
    lineHeight: 22,
    color: color.marca,
  },
});
