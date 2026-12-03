import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { colors, fonts, radius, shadow, space } from '../../theme';

/*
 * Un campo para escribir en la hoja, con su etiqueta arriba. Un título se
 * escribe en letra grande y se ve entero aunque ocupe dos líneas (sin saltos de
 * línea); lo largo (una nota, una descripción) va en letra de lectura, con alto
 * para varias líneas. Cerca del tope dice cuánto queda.
 */

export function PaperField({ id, label, value, onChangeText, max, lines = 2, breaks = false, hint, disabled }: {
  id: string;
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  max: number;
  /** Alto mínimo, en líneas. */
  lines?: number;
  /** Texto largo: admite saltos de línea y va en letra de lectura. */
  breaks?: boolean;
  hint?: string;
  disabled: boolean;
}) {
  const [focused, setFocused] = useState(false);
  const left = max - value.length;
  const showCount = value.length >= max * 0.8;
  return (
    <View style={styles.field}>
      <Text style={styles.label} nativeID={id}>
        {label}
      </Text>
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      <TextInput
        accessibilityLabelledBy={id}
        aria-label={label}
        value={value}
        // Un título no lleva saltos de línea: Enter o un texto pegado los vuelven espacios.
        onChangeText={breaks ? onChangeText : (text) => onChangeText(text.replace(/[\r\n]+/g, ' '))}
        editable={!disabled}
        maxLength={max}
        multiline
        numberOfLines={lines}
        autoCapitalize="sentences"
        textAlignVertical="top"
        placeholderTextColor="#8A96AD"
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[styles.input, breaks ? styles.long : styles.short, { minHeight: (breaks ? 27 : 28) * lines + 26 }, focused && [styles.focused, shadow.soft], disabled && styles.off]}
      />
      {showCount ? (
        <Text style={[styles.hint, left <= 0 && styles.full]} accessibilityLiveRegion="polite">
          {left <= 0 ? `Llegaste al tope de ${max} letras.` : `Quedan ${left} letras.`}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 6 },
  label: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 23, color: colors.ink },
  hint: { fontFamily: fonts.body, fontSize: 16, lineHeight: 21, color: colors.ink2 },
  full: { fontFamily: fonts.bold, color: colors.error },
  input: {
    borderRadius: radius.md,
    borderWidth: 3,
    borderColor: '#DDE6F5',
    backgroundColor: colors.paper,
    paddingHorizontal: space.md,
    paddingVertical: 11,
    color: colors.ink,
  },
  short: { fontFamily: fonts.bold, fontSize: 21, lineHeight: 28 },
  long: { fontFamily: fonts.body, fontSize: 19, lineHeight: 27 },
  focused: { borderColor: colors.azul },
  off: { opacity: 0.6 },
});
