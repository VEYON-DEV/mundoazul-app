import { StyleSheet, Text, View } from 'react-native';
import type { PersonalNotebookProps } from '../../lib/personalization/journey-view';
import { colors, fonts, radius, space } from '../../theme';
import { Icon } from '../../ui/icons';
import { PaperButton, Tag } from './notebook-parts';
import { notebook } from './notebook-tokens';

/*
 * La agenda de hoy que ya existe en MundoAzul (citas, fechas especiales y
 * tomas de medicina), solo para leer: el cuaderno no guarda otra copia. Si no
 * se pudo traer, lo dice; nunca muestra una agenda vacía en su lugar.
 */

export type AgendaView = NonNullable<PersonalNotebookProps['today']>;

export function TodayAgenda({ today, starting, onActivity }: {
  today: AgendaView;
  /** Se está abriendo una práctica del plan: no se abre otra. */
  starting: boolean;
  onActivity: (activityId: string) => void;
}) {
  const s = today.snapshot;
  return (
    <View style={styles.box}>
      <View style={styles.head}>
        <Icon name="eventos" size={28} />
        <Text style={styles.title} accessibilityRole="header">
          Mi agenda de hoy
        </Text>
      </View>
      {!s ? (
        <Text style={styles.muted} accessibilityLiveRegion="polite">
          {today.phase === 'error' ? 'No pude traer tu agenda de hoy. Tus citas y medicinas siguen anotadas donde siempre.' : 'Revisando tu agenda…'}
        </Text>
      ) : (
        <>
          {today.phase === 'error' ? <Text style={styles.muted}>Puede que no esté al día: no pude actualizarla.</Text> : null}
          {s.notices.map((n, i) => (
            <View key={i} style={styles.row}>
              <Icon name="calendario" size={24} />
              <Text style={styles.text}>{n}</Text>
            </View>
          ))}
          {s.doses.map((d) => (
            <View key={d.id} style={styles.row} accessible accessibilityLabel={`${d.title}, a las ${d.time}. ${d.taken ? 'Ya la tomaste' : 'Por tomar'}.`}>
              <Icon name="corazon" size={24} />
              <View style={styles.dose}>
                <Text style={styles.label}>
                  {d.time} · {d.title}
                </Text>
                <Tag text={d.taken ? 'Ya la tomaste' : 'Por tomar'} icon={d.taken ? 'check' : 'reloj'} tone={d.taken ? 'done' : 'plain'} />
              </View>
            </View>
          ))}
          {s.notices.length === 0 && s.doses.length === 0 ? <Text style={styles.muted}>Nada anotado para hoy.</Text> : null}
          {s.doses.length > 0 ? <PaperButton label="Abrir mis medicinas" icon="corazon" disabled={starting} onPress={() => onActivity('medicinas')} /> : null}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: space.sm, padding: 14, borderRadius: radius.md, borderWidth: 2, borderColor: notebook.rule, backgroundColor: notebook.card },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  title: { flex: 1, fontFamily: fonts.display, fontSize: 23, lineHeight: 28, color: colors.ink },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  dose: { flex: 1, gap: 4 },
  label: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 24, color: colors.ink },
  text: { flex: 1, fontFamily: fonts.body, fontSize: 18, lineHeight: 25, color: colors.ink },
  muted: { fontFamily: fonts.body, fontSize: 17, lineHeight: 23, color: colors.ink2 },
});
