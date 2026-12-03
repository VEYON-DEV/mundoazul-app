import { StyleSheet, Text, View } from 'react-native';
import { colors, fonts } from '../../theme';
import { Icon, type IconName } from '../../ui/icons';

/*
 * Un dato de la ficha tal como se lee: lo dicho en letra grande, la nota debajo
 * y, en la revisión antes de anotarlo, de dónde viene. En la hoja, los datos se
 * ven como fichitas (FactSections).
 */

export function FactValue({ main, note, origin, icon }: { main: string; note: string | null; origin: string | null; icon?: IconName }) {
  return (
    <View style={styles.value}>
      <Text style={styles.main}>{main}</Text>
      {note ? <Text style={styles.note}>{note}</Text> : null}
      {origin ? (
        <View style={styles.origin}>
          {icon ? <Icon name={icon} size={22} color={colors.ink2} /> : null}
          <Text style={styles.originText}>{origin}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  value: { gap: 4 },
  main: { fontFamily: fonts.bold, fontSize: 22, lineHeight: 28, color: colors.ink },
  note: { fontFamily: fonts.body, fontSize: 18, lineHeight: 25, color: colors.ink },
  origin: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, marginTop: 4 },
  originText: { flex: 1, fontFamily: fonts.body, fontSize: 16, lineHeight: 22, color: colors.ink2 },
});
