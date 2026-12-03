import { StyleSheet, Text, View } from 'react-native';
import { colors, radius, shadow, type } from '../theme';
import { PressableScale } from './motion';

/**
 * Selector de secciones de una pantalla ("Mi personaje · Mi cuenta"). Compacto,
 * es más bajo y del ancho de sus nombres, para flotar sobre una escena.
 */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  compact = false,
}: {
  options: Readonly<Record<T, string>>;
  value: T;
  onChange: (v: T) => void;
  compact?: boolean;
}) {
  return (
    <View style={[styles.segment, compact && styles.segmentCompact, shadow.soft]} accessibilityRole="tablist">
      {(Object.keys(options) as T[]).map((k) => {
        const on = k === value;
        return (
          <PressableScale
            key={k}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={options[k]}
            onPress={() => onChange(k)}
            style={[styles.btn, compact ? styles.btnCompact : styles.btnWide, on && styles.on]}
          >
            <Text style={[type.label, { fontSize: compact ? 16 : 17 }, on && { color: colors.paper }]} numberOfLines={1}>
              {options[k]}
            </Text>
          </PressableScale>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  segment: { flexDirection: 'row', backgroundColor: colors.paper, borderRadius: radius.pill, padding: 4, gap: 4 },
  segmentCompact: { alignSelf: 'center', maxWidth: '100%', padding: 3 },
  btn: { borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  btnWide: { flex: 1, minHeight: 50, paddingHorizontal: 6 },
  btnCompact: { flexShrink: 1, minHeight: 48, paddingHorizontal: 18 },
  on: { backgroundColor: colors.azul },
});
