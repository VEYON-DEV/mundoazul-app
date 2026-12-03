import type { AvatarConfig } from '@mundoazul/shared';
import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, fonts, radius, shadow } from '../../theme';
import { AvatarFace } from '../../ui/AvatarFace';
import { ENERGY } from '../../ui/EnergyBadge';
import { EnergyGem, StreakCalendar } from '../../ui/progress-emblems';

const FACE = 72;

/**
 * Lo que llevas juntado, arriba del Avance: tu cara y, a su lado, tu Energía
 * Azul en grande (la misma ficha azul honda del mundo: la que ganas y gastas en
 * la tienda); debajo, los días seguidos (cálidos). Cada ficha lleva su emblema,
 * el número grande y su nombre en texto.
 */
export function ProgressHero({ avatar, energy, streak }: { avatar: AvatarConfig; energy: number; streak: number }) {
  return (
    <View style={[styles.hero, shadow.card]}>
      <View style={styles.face}>
        <AvatarFace config={avatar} size={FACE - 6} />
      </View>
      <View style={styles.stats}>
        <View style={[styles.tile, styles.energy]} accessible accessibilityLabel={`Energía Azul: ${energy}`}>
          <LinearGradient colors={ENERGY.deep} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[StyleSheet.absoluteFill, styles.round]} />
          <EnergyGem size={38} />
          <View style={styles.stack}>
            <Text style={[styles.num, styles.big]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
              {energy}
            </Text>
            <Text style={[styles.label, { color: ENERGY.soft }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
              Energía Azul
            </Text>
          </View>
        </View>
        <View style={styles.pair}>
          <Small label={streak === 1 ? 'Día seguido' : 'Días seguidos'} value={streak} emblem={<StreakCalendar size={26} />} tone={WARM.streak} />
        </View>
      </View>
    </View>
  );
}

const WARM = {
  streak: { bg: '#FFEDE5', rim: '#F5C2AE', label: '#7A3416' },
} as const;

function Small({ label, value, emblem, tone }: { label: string; value: number; emblem: ReactNode; tone: (typeof WARM)[keyof typeof WARM] }) {
  return (
    <View style={[styles.tile, styles.small, { backgroundColor: tone.bg, borderColor: tone.rim }]} accessible accessibilityLabel={`${label}: ${value}`}>
      <View style={styles.row}>
        {emblem}
        <Text style={styles.num} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
          {value}
        </Text>
      </View>
      <Text style={[styles.label, { color: tone.label }]} numberOfLines={2}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: radius.lg, backgroundColor: colors.paper },
  face: {
    width: FACE,
    height: FACE,
    borderRadius: FACE / 2,
    alignItems: 'center',
    justifyContent: 'flex-end',
    overflow: 'hidden',
    backgroundColor: colors.azulSuave,
    borderWidth: 3,
    borderColor: '#BFDBFE',
  },
  stats: { flex: 1, minWidth: 0, gap: 6 },
  tile: { borderRadius: 18, borderWidth: 1.5, paddingHorizontal: 10, paddingVertical: 6 },
  round: { borderRadius: 16 },
  energy: { flexDirection: 'row', alignItems: 'center', gap: 8, borderColor: ENERGY.rim, overflow: 'hidden' },
  stack: { flex: 1, minWidth: 0 },
  pair: { flexDirection: 'row', gap: 6 },
  small: { flex: 1, minWidth: 0, gap: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  num: { flexShrink: 1, fontFamily: fonts.bold, fontSize: 22, lineHeight: 27, color: colors.ink },
  big: { fontSize: 28, lineHeight: 32, color: '#FFFFFF' },
  label: { flexShrink: 1, fontFamily: fonts.bold, fontSize: 14, lineHeight: 18 },
});
