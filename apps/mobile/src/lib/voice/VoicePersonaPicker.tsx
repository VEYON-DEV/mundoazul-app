import { StyleSheet, Text, View } from 'react-native';
import { colors, fonts, radius, space, TOUCH, type } from '../../theme';
import { BigButton } from '../../ui/kit';
import { PressableScale } from '../../ui/motion';
import { useVoice } from './context';
import { setVoicePrefs, useVoicePrefs, type VoicePersona } from './prefs';

const SAMPLE = 'Hola, así va a sonar mi voz cuando te hable.';
/** Las dos voces publicadas, por su nombre. La predeterminada suena como Flavio. */
const CHOICES: readonly { id: VoicePersona; name: string }[] = [
  { id: 'masculina', name: 'Flavio · Perú' },
  { id: 'femenina', name: 'Camila · Perú' },
];

/**
 * Qué voz usa tu personaje. La elige la persona (nunca se deduce de sus fotos)
 * y se guarda en este celular al tocarla; la muestra suena solo si la pide.
 */
export function VoicePersonaPicker() {
  const prefs = useVoicePrefs();
  const voice = useVoice();
  const current = prefs.voice === 'femenina' ? 'femenina' : 'masculina';
  return (
    <View style={styles.root}>
      <View style={styles.options} accessibilityRole="radiogroup" accessibilityLabel="Voz de tu personaje">
        {CHOICES.map(({ id, name }) => {
          const on = current === id;
          return (
            <PressableScale
              key={id}
              accessibilityRole="radio"
              accessibilityLabel={`Voz de ${name}`}
              accessibilityState={{ checked: on }}
              onPress={() => {
                // Lo que estaba diciendo con la voz anterior se corta; la nueva suena solo si se pide.
                voice.stop();
                setVoicePrefs({ voice: id });
              }}
              style={[styles.option, on && styles.optionOn]}
            >
              <View style={[styles.dot, on && styles.dotOn]}>{on ? <View style={styles.dotInner} /> : null}</View>
              <Text style={[styles.label, on && { color: colors.azulHondo }]} numberOfLines={2}>
                {name}
              </Text>
            </PressableScale>
          );
        })}
      </View>
      {prefs.enabled ? (
        <BigButton label="Escuchar cómo suena" icon="escuchar" kind="soft" onPress={() => voice.speak(SAMPLE, { explicit: true })} />
      ) : (
        <Text style={type.bodyMuted}>Tu personaje no habla ahora. Puedes activarlo en Mi cuenta.</Text>
      )}
      <Text style={styles.note}>Se guarda al elegirla, aparte de tu personaje. Sin internet, el celular usa su propia voz y puede sonar distinta.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space.sm },
  options: { gap: 8 },
  option: {
    minHeight: TOUCH - 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: colors.line,
    backgroundColor: colors.paper,
  },
  optionOn: { borderColor: colors.azul, backgroundColor: colors.azulSuave },
  dot: { width: 26, height: 26, borderRadius: 13, borderWidth: 2.5, borderColor: colors.sleepShade, alignItems: 'center', justifyContent: 'center' },
  dotOn: { borderColor: colors.azul },
  dotInner: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.azul },
  label: { flex: 1, fontFamily: fonts.bold, fontSize: 18, lineHeight: 23, color: colors.ink },
  note: { ...type.bodyMuted, fontSize: 15, lineHeight: 20 },
});
