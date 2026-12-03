import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, fonts, radius, space, TOUCH, type } from '../../theme';
import { Icon, type IconName } from '../../ui/icons';
import { PressableScale } from '../../ui/motion';

/** Fila con interruptor grande que dice «Sí» o «No» (más claro que un switch chiquito). */
export function SwitchRow({ label, hint, on, onPress }: { label: string; hint?: string; on: boolean; onPress: () => void }) {
  return (
    <PressableScale accessibilityRole="switch" aria-checked={on} accessibilityLabel={label} accessibilityHint={hint} onPress={onPress} style={styles.row}>
      <View style={styles.rowText}>
        <Text style={type.label}>{label}</Text>
        {hint ? <Text style={type.bodyMuted}>{hint}</Text> : null}
      </View>
      <View style={[styles.pill, on && styles.pillOn]}>
        <View style={[styles.knob, on && styles.knobOn]} />
        <Text style={[styles.pillText, on && { color: colors.paper }]}>{on ? 'Sí' : 'No'}</Text>
      </View>
    </PressableScale>
  );
}

/**
 * Una fila de un menú sencillo: ícono, nombre (y a lo más una línea corta) y la
 * flecha. Va en la columna angosta de un rincón de la cuenta, junto a tu
 * personaje: ícono y flecha chicos para que el nombre se lea sin partirse.
 */
export function MenuRow({ label, note, icon, tone = 'plain', hint, first = false, onPress }: {
  label: string;
  note?: string;
  icon: IconName;
  tone?: 'plain' | 'main' | 'danger';
  hint?: string;
  first?: boolean;
  onPress: () => void;
}) {
  const ink = tone === 'danger' ? colors.error : tone === 'main' ? colors.azul : colors.ink;
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={note ? `${label}. ${note}` : label} accessibilityHint={hint} scaleTo={0.98} onPress={onPress} style={[styles.menuRow, !first && styles.ruled]}>
      <View style={[styles.menuIcon, tone === 'danger' && styles.menuIconDanger]}>
        <Icon name={icon} size={22} color={tone === 'danger' ? colors.error : colors.azulHondo} />
      </View>
      <View style={styles.rowText}>
        <Text style={[styles.menuLabel, { color: ink }]}>{label}</Text>
        {note ? <Text style={styles.menuNote}>{note}</Text> : null}
      </View>
      <Icon name="derecha" size={18} color={tone === 'danger' ? colors.error : colors.azul} fill="transparent" />
    </PressableScale>
  );
}

/** Las filas de un menú, juntas en una sola tarjeta. */
export function MenuList({ children }: { children: ReactNode }) {
  return <View style={styles.menuList}>{children}</View>;
}

/**
 * Elegir una opción entre pocas (voz, velocidad). Los nombres se leen enteros:
 * si no entran en una fila, bajan a la siguiente. La elegida lleva su visto.
 */
export function Choices<T extends string>({ label, options, value, onChange }: { label: string; options: readonly { id: T; label: string }[]; value: T; onChange: (id: T) => void }) {
  return (
    <View style={styles.choices} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {options.map((o) => {
        const on = o.id === value;
        return (
          <PressableScale
            key={o.id}
            accessibilityRole="radio"
            accessibilityLabel={o.label}
            aria-checked={on}
            onPress={() => onChange(o.id)}
            style={[styles.choice, on && styles.choiceOn]}
          >
            {on ? <Icon name="check" size={20} color={colors.paper} fill="transparent" /> : null}
            <Text style={[styles.choiceText, on && { color: colors.paper }]}>{o.label}</Text>
          </PressableScale>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: TOUCH, paddingVertical: space.xs },
  rowText: { flex: 1, gap: 2 },
  pill: {
    width: 92,
    height: 50,
    borderRadius: radius.pill,
    backgroundColor: colors.sleep,
    borderWidth: 2,
    borderColor: colors.sleepShade,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 4,
    gap: 6,
  },
  pillOn: { backgroundColor: '#1E9E5A', borderColor: '#1E9E5A', flexDirection: 'row-reverse' },
  knob: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.paper, borderWidth: 2, borderColor: colors.sleepShade },
  knobOn: { borderColor: colors.paper },
  pillText: { fontFamily: fonts.display, fontSize: 18, color: colors.ink2 },
  menuList: { borderRadius: radius.lg, backgroundColor: colors.paper, overflow: 'hidden', borderBottomWidth: 5, borderBottomColor: 'rgba(14,27,61,0.08)' },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 64, paddingVertical: 8, paddingHorizontal: 12 },
  ruled: { borderTopWidth: 1.5, borderTopColor: colors.line },
  menuIcon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.azulSuave },
  menuIconDanger: { backgroundColor: colors.errorSoft },
  menuLabel: { fontFamily: fonts.display, fontSize: 19, lineHeight: 24 },
  menuNote: { fontFamily: fonts.body, fontSize: 17, lineHeight: 22, color: colors.ink2 },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  choice: {
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    minHeight: 64,
    paddingHorizontal: 16,
    borderRadius: radius.pill,
    borderWidth: 3,
    borderColor: colors.line,
    backgroundColor: colors.paper,
  },
  choiceOn: { backgroundColor: colors.azul, borderColor: colors.azul },
  choiceText: { fontFamily: fonts.display, fontSize: 18, lineHeight: 23, color: colors.ink, textAlign: 'center' },
});
