import { StyleSheet, Text, TextInput, View } from 'react-native';
import { colors, fonts, radius, space } from '../../theme';
import { Icon, type IconName } from '../../ui/icons';
import { PressableScale } from '../../ui/motion';

/** Lado mínimo de lo que se toca en la tarjeta del asistente. */
export const HIT = 56;

/*
 * Botones de la tarjeta del asistente. Todos miden al menos HIT, dicen con
 * palabras lo que hacen y, con "movimiento reducido", no se hunden al tocarlos.
 */

export function CardButton({
  label,
  hint,
  icon,
  kind = 'primary',
  still,
  onPress,
}: {
  label: string;
  hint?: string;
  icon?: IconName;
  /** primary: lo principal; soft: otra opción; quiet: salir sin hacer nada. */
  kind?: 'primary' | 'soft' | 'quiet';
  still: boolean;
  onPress: () => void;
}) {
  const fg = kind === 'primary' ? colors.paper : kind === 'soft' ? colors.ink : colors.ink2;
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      onPress={onPress}
      scaleTo={still ? 1 : undefined}
      style={[styles.btn, styles[kind]]}
    >
      <Text style={[styles.btnText, { color: fg }]}>{label}</Text>
      {icon ? <Icon name={icon} size={22} color={fg} /> : null}
    </PressableScale>
  );
}

/** Una sola ✕ a la vista: cancela mientras escucha o piensa, cierra en lo demás. El lector dice cuál. */
export function CloseButton({ label, hint, still, onPress }: { label: string; hint?: string; still: boolean; onPress: () => void }) {
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={label} accessibilityHint={hint} onPress={onPress} scaleTo={still ? 1 : undefined} style={styles.close}>
      <Text style={styles.closeX} maxFontSizeMultiplier={1.4} accessible={false}>✕</Text>
    </PressableScale>
  );
}

/**
 * Caja para escribir el pedido; solo se envía al tocar Enviar o la tecla de
 * enviar. El teclado nunca se abre solo: aparece cuando la persona toca la caja.
 */
export function WriteBox({ value, onChange, onSend, still }: { value: string; onChange: (text: string) => void; onSend: () => void; still: boolean }) {
  const empty = !value.trim();
  return (
    <View style={styles.inputRow}>
      <TextInput
        value={value}
        onChangeText={onChange}
        onSubmitEditing={onSend}
        multiline
        submitBehavior="submit"
        returnKeyType="send"
        placeholder="Escribe aquí"
        placeholderTextColor={colors.ink2}
        accessibilityLabel="Lo que necesitas"
        style={styles.input}
      />
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel="Enviar"
        accessibilityState={{ disabled: empty }}
        disabled={empty}
        onPress={onSend}
        scaleTo={still ? 1 : undefined}
        style={[styles.send, empty && styles.sendOff]}
      >
        <Icon name="derecha" size={26} color={colors.paper} />
      </PressableScale>
    </View>
  );
}

const styles = StyleSheet.create({
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: HIT,
    minWidth: HIT * 2,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: radius.pill,
  },
  // ADN: la acción principal en tinta oscura con su borde; la otra, gris claro.
  primary: { backgroundColor: '#0E1B3D', borderBottomWidth: 5, borderBottomColor: '#050A1C' },
  soft: { backgroundColor: '#EEF2F8' },
  quiet: { borderWidth: 2, borderColor: colors.line },
  btnText: { fontFamily: fonts.display, fontSize: 18, flexShrink: 1, textAlign: 'center' },
  close: {
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: HIT,
    minHeight: HIT,
    borderRadius: HIT / 2,
    backgroundColor: colors.paper2,
    borderWidth: 2,
    borderColor: colors.line,
  },
  closeX: { fontFamily: fonts.bold, fontSize: 24, lineHeight: 28, color: colors.ink },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: space.xs },
  input: {
    flex: 1,
    minHeight: HIT,
    maxHeight: 140,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: colors.azul,
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontFamily: fonts.body,
    fontSize: 18,
    color: colors.ink,
    backgroundColor: colors.paper,
    textAlignVertical: 'top',
  },
  send: { width: HIT, height: HIT, borderRadius: HIT / 2, backgroundColor: colors.azul, alignItems: 'center', justifyContent: 'center' },
  sendOff: { opacity: 0.45 },
});
