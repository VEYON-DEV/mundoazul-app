import { StyleSheet, Text, View } from 'react-native';
import { colors, fonts, radius, space } from '../../theme';
import { Icon } from '../../ui/icons';
import { Choices, Stepper, type Option } from './choice-controls';
import { LIMITS, type NoteDraft, type PlanDraft, type ProgressDraft } from './journey-draft';
import { addDays, longDate, rangeText } from './notebook-dates';
import { notebook } from './notebook-tokens';
import { PaperField } from './PaperField';

/*
 * Lo que se escribe para anotar un avance, pedir un plan o escribir una nota.
 * Un avance anotado aquí queda como algo que la persona contó: no se confunde
 * con lo que registró una actividad.
 */

const OUTCOMES: readonly Option<ProgressDraft['outcome']>[] = [
  { value: 'progress', label: 'Avancé un poco', icon: 'hitos' },
  { value: 'completed', label: 'Ya lo cumplí', icon: 'check' },
];

export function ProgressForm({ draft, disabled, onChange }: { draft: ProgressDraft; disabled: boolean; onChange: (d: ProgressDraft) => void }) {
  return (
    <View style={styles.form}>
      <Choices title="Cómo te fue" hint="¿Cómo te fue con este paso?" options={OUTCOMES} selected={[draft.outcome]} disabled={disabled} onPick={(outcome) => onChange({ ...draft, outcome })} />
      <PaperField
        id="avance-nota"
        label="Algo más (si quieres)"
        value={draft.note}
        max={LIMITS.progressNote}
        lines={3}
        breaks
        disabled={disabled}
        onChangeText={(note) => onChange({ ...draft, note })}
      />
      <Legend text="Quedará anotado como algo que contaste tú, con la fecha de hoy." />
    </View>
  );
}

export function PlanForm({ draft, today, disabled, onChange }: { draft: PlanDraft; today: string; disabled: boolean; onChange: (d: PlanDraft) => void }) {
  const starts: readonly Option<PlanDraft['start']>[] = [
    { value: 'today', label: 'Desde hoy', icon: 'calendario', note: longDate(today) },
    { value: 'tomorrow', label: 'Desde mañana', icon: 'calendario', note: longDate(addDays(today, 1)) },
  ];
  const start = draft.start === 'today' ? today : addDays(today, 1);
  return (
    <View style={styles.form}>
      <Text style={styles.text}>Lo armo con tus objetivos en marcha y lo que anotaste en tu ficha. Lo verás antes de empezarlo.</Text>
      <Choices title="Cuándo empieza" hint="¿Cuándo empieza?" options={starts} selected={[draft.start]} disabled={disabled} onPick={(s) => onChange({ ...draft, start: s })} />
      <Text style={styles.label}>¿Para cuántos días?</Text>
      <Stepper
        label="Días del plan"
        value={draft.days}
        min={1}
        max={LIMITS.days}
        unit={draft.days === 1 ? 'día' : 'días'}
        step="1"
        disabled={disabled}
        onStep={(dir) => onChange({ ...draft, days: Math.min(LIMITS.days, Math.max(1, draft.days + dir)) })}
      />
      <Text style={styles.muted}>
        Será un plan de {draft.days} {draft.days === 1 ? 'día' : 'días'}, {rangeText(start, draft.days)}.
      </Text>
    </View>
  );
}

export function NoteForm({ draft, disabled, onChange }: { draft: NoteDraft; disabled: boolean; onChange: (d: NoteDraft) => void }) {
  return (
    <View style={styles.form}>
      <PaperField id="nota-titulo" label="Título" value={draft.title} max={LIMITS.title} disabled={disabled} onChangeText={(title) => onChange({ ...draft, title })} />
      <PaperField
        id="nota-texto"
        label="Tu nota"
        hint={`Escribe con tus palabras, hasta ${LIMITS.body} letras.`}
        value={draft.body}
        max={LIMITS.body}
        lines={7}
        breaks
        disabled={disabled}
        onChangeText={(body) => onChange({ ...draft, body })}
      />
    </View>
  );
}

export function Legend({ text }: { text: string }) {
  return (
    <View style={styles.legend}>
      <Icon name="info" size={22} />
      <Text style={styles.legendText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: space.sm },
  label: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 23, color: colors.ink, marginTop: 4 },
  text: { fontFamily: fonts.body, fontSize: 18, lineHeight: 25, color: colors.ink },
  muted: { fontFamily: fonts.body, fontSize: 17, lineHeight: 23, color: colors.ink2 },
  legend: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, backgroundColor: notebook.infoBack, borderRadius: radius.sm, paddingVertical: 10, paddingHorizontal: 12 },
  legendText: { flex: 1, fontFamily: fonts.bold, fontSize: 17, lineHeight: 23, color: colors.azulHondo },
});
