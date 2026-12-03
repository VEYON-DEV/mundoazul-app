import type { IslandId } from '@mundoazul/shared';
import { StyleSheet, Text, View } from 'react-native';
import { colors, fonts } from '../theme';
import { MiniPlanet } from './MiniPlanet';

export { lighten } from './MiniPlanet';

/**
 * Esfera de Poder de una isla: su pequeño planeta (que despierta desde abajo
 * con el avance real, ver MiniPlanet) y, debajo, el porcentaje siempre
 * legible. Si cambia (o se pasa `from`), sube con una animación; con
 * movimiento reducido cambia de una vez.
 */
export function SphereRing({
  island,
  color,
  percent,
  from,
  size = 52,
  locked = false,
  label,
}: {
  island: IslandId;
  color: string;
  percent: number;
  from?: number;
  size?: number;
  locked?: boolean;
  label?: string;
}) {
  const pill = Math.max(13, Math.round(size * 0.2));

  return (
    <View
      style={styles.wrap}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`${label ?? 'Esfera'}, ${locked ? 'todavía dormida' : `${percent} por ciento`}`}
    >
      <View style={{ width: size, height: size + (locked ? 0 : pill * 0.9) }}>
        <MiniPlanet island={island} color={color} percent={percent} from={from} size={size} locked={locked} />
        {locked ? null : (
          <View style={[styles.pillRow, { top: size - pill * 0.55 }]}>
            <View style={[styles.pill, { minWidth: pill * 2.8, paddingHorizontal: pill * 0.45, borderColor: color }]}>
              <Text style={[styles.pct, { fontSize: pill, lineHeight: pill * 1.25 }]}>{percent}%</Text>
            </View>
          </View>
        )}
      </View>
      {label ? (
        <Text style={[styles.label, { maxWidth: Math.max(78, size * 1.6) }]} numberOfLines={2}>
          {label}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center' },
  pillRow: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  pill: { alignItems: 'center', borderRadius: 999, borderWidth: 2, backgroundColor: colors.paper },
  pct: { fontFamily: fonts.bold, color: colors.ink },
  label: { fontFamily: fonts.bold, fontSize: 12, lineHeight: 15, color: colors.ink2, textAlign: 'center' },
});
