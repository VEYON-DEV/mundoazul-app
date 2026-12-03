import { StyleSheet, Text, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { colors, radius, shadow, space, type } from '../theme';
import { Icon } from './icons';
import { PressableScale } from './motion';

/**
 * Grupo de opciones grandes ("chips") con título. Una sola opción (radio) o
 * varias (multi). Se usa en el editor del personaje y en la evaluación.
 */
export function ChipGroup({
  title,
  labels,
  value,
  onPick,
  multi = false,
}: {
  title: string;
  labels: Readonly<Record<string, string>>;
  /** Id elegido, o lista de ids si multi. */
  value: string | readonly string[];
  onPick: (id: string) => void;
  multi?: boolean;
}) {
  const chosen = (id: string) => (Array.isArray(value) ? value.includes(id) : value === id);
  return (
    <View style={[styles.group, shadow.soft]}>
      <Text style={type.label}>{title}</Text>
      <View style={styles.wrap} accessibilityRole={multi ? undefined : 'radiogroup'} accessibilityLabel={title}>
        {Object.entries(labels).map(([id, label]) => {
          const on = chosen(id);
          return (
            <PressableScale
              key={id}
              scaleTo={0.94}
              accessibilityRole={multi ? 'checkbox' : 'radio'}
              accessibilityLabel={label}
              accessibilityState={{ checked: on }}
              onPress={() => onPick(id)}
              style={[styles.chip, on && styles.chipOn]}
            >
              {on ? (
                <Animated.View entering={ZoomIn.springify().damping(10)}>
                  <Icon name="check" size={20} color={colors.paper} />
                </Animated.View>
              ) : null}
              <Text style={[type.label, { fontSize: 18 }, on && { color: colors.paper }]}>{label}</Text>
            </PressableScale>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: space.sm, backgroundColor: colors.paper, borderRadius: radius.lg, padding: 14 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 56,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    borderWidth: 2,
    borderColor: '#DDE6F5',
    backgroundColor: colors.paper,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  chipOn: { borderColor: colors.azul, backgroundColor: colors.azul },
});
