import { StyleSheet, Text, View } from 'react-native';
import { colors, fonts, space } from '../../theme';
import { TextField } from '../../ui/TextField';
import { Choices, Stepper } from './choice-controls';
import { ACTIVITY_OPTIONS, CHANNEL_OPTIONS, KINDS, MOBILITY_OPTIONS, REPORTED_FIELDS, type ReportedKind } from './fact-catalog';
import { MAX_MINUTES, MIN_MINUTES, stepMinutes, toggleActivity, type Draft } from './fact-draft';

/*
 * Lo que se escribe o se elige en el diálogo, según el tipo de dato: texto
 * para lo de salud, una opción, varias actividades del catálogo o los minutos.
 * Opciones en lista vertical de ancho completo: se leen bien con letra grande.
 */

export function FactEditor({ draft, onChange, disabled }: { draft: Draft; onChange: (d: Draft) => void; disabled: boolean }) {
  switch (draft.kind) {
    case 'mobility':
      return <Choices title={KINDS.mobility.title} hint="Elige una." options={MOBILITY_OPTIONS} selected={draft.value ? [draft.value] : []} disabled={disabled} onPick={(value) => onChange({ ...draft, value })} />;
    case 'communication_preference':
      return <Choices title={KINDS.communication_preference.title} hint="Elige una." options={CHANNEL_OPTIONS} selected={draft.value ? [draft.value] : []} disabled={disabled} onPick={(value) => onChange({ ...draft, value })} />;
    case 'preferred_activities':
      return (
        <Choices
          multi
          title={KINDS.preferred_activities.title}
          hint="Elige todas las que quieras."
          options={ACTIVITY_OPTIONS}
          selected={draft.value}
          disabled={disabled}
          onPick={(id) => onChange({ ...draft, value: toggleActivity(draft.value, id) })}
        />
      );
    case 'available_minutes':
      return <Minutes value={draft.value} disabled={disabled} onChange={(value) => onChange({ ...draft, value })} />;
    default:
      return <Reported draft={draft} disabled={disabled} onChange={onChange} />;
  }
}

function Reported({ draft, onChange, disabled }: { draft: Extract<Draft, { kind: ReportedKind }>; onChange: (d: Draft) => void; disabled: boolean }) {
  const labels = REPORTED_FIELDS[draft.kind];
  return (
    <View style={styles.fields}>
      <TextField
        id="ficha-campo-nombre"
        label={labels.name}
        value={draft.name}
        editable={!disabled}
        maxLength={200}
        autoCapitalize="sentences"
        onChangeText={(name) => onChange({ ...draft, name })}
      />
      <TextField
        id="ficha-campo-nota"
        label={labels.note}
        value={draft.note}
        editable={!disabled}
        maxLength={200}
        multiline
        autoCapitalize="sentences"
        onChangeText={(note) => onChange({ ...draft, note })}
      />
      <Text style={styles.hint}>Hasta 200 letras en cada uno. Escribe solo lo que tú quieras contar.</Text>
    </View>
  );
}

function Minutes({ value, onChange, disabled }: { value: number; onChange: (v: number) => void; disabled: boolean }) {
  return (
    <View style={styles.fields}>
      <Text style={styles.hint}>Cuánto tiempo quieres practicar cada vez, de 5 a 60 minutos.</Text>
      <Stepper label={KINDS.available_minutes.title} value={value} min={MIN_MINUTES} max={MAX_MINUTES} unit="minutos" step="5" disabled={disabled} onStep={(dir) => onChange(stepMinutes(value, dir))} />
    </View>
  );
}

const styles = StyleSheet.create({
  fields: { gap: space.sm },
  hint: { fontFamily: fonts.body, fontSize: 17, lineHeight: 23, color: colors.ink2 },
});
