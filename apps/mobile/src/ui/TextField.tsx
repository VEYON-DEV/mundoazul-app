import { useState } from 'react';
import { StyleSheet, Text, TextInput, type TextInputProps, View } from 'react-native';
import { colors, fonts, radius, shadow, space, type } from '../theme';

/** Campo de texto grande con su etiqueta; el borde se pinta de azul mientras escribes. */
export function TextField({ label, id, ...input }: TextInputProps & { label: string; id: string }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.field}>
      <Text style={type.label} nativeID={id}>
        {label}
      </Text>
      <TextInput
        accessibilityLabelledBy={id}
        placeholderTextColor="#8A96AD"
        {...input}
        onFocus={(e) => {
          setFocused(true);
          input.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          input.onBlur?.(e);
        }}
        style={[styles.input, focused ? [styles.focused, shadow.soft] : null]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: space.sm },
  input: {
    minHeight: 70,
    borderRadius: radius.md,
    borderWidth: 3,
    borderColor: '#DDE6F5',
    backgroundColor: colors.paper,
    paddingHorizontal: space.md,
    fontFamily: fonts.bold,
    fontSize: 24,
    color: colors.ink,
  },
  focused: { borderColor: colors.azul },
});
