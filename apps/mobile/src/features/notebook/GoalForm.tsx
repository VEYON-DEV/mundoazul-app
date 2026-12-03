import { PRACTICE_ACTIVITIES, type PracticeActivityId } from '@mundoazul/shared';
import { StyleSheet, Text, View } from 'react-native';
import { colors, fonts, radius, space } from '../../theme';
import { Icon } from '../../ui/icons';
import { ACTIVITY_ICON } from '../juego/activity-icons';
import { Choices, type Option } from './choice-controls';
import { activityOf, PRIORITIES, PRIORITY } from './journey-catalog';
import { emptyStep, LIMITS, type GoalDraft, type StepDraft } from './journey-draft';
import { PaperButton } from './notebook-parts';
import { notebook } from './notebook-tokens';
import { PaperField } from './PaperField';

/*
 * Lo que se escribe para un objetivo: qué se quiere lograr, para qué, qué tan
 * importante es y, al crearlo, sus pasos (de 1 a 12), cada uno con una
 * actividad del catálogo si la persona quiere. La actividad se elige en el
 * mismo diálogo, nunca en otro encima.
 */

const NONE = 'ninguna';
type Pick = PracticeActivityId | typeof NONE;

const ACTIVITY_CHOICES: readonly Option<Pick>[] = [
  { value: NONE, label: 'Sin actividad', icon: 'hitos', note: 'Un paso que haces fuera de MundoAzul.' },
  ...PRACTICE_ACTIVITIES.map((a) => ({ value: a.id, label: a.title, icon: ACTIVITY_ICON[a.id], note: a.short })),
];

const PRIORITY_CHOICES: readonly Option<string>[] = PRIORITIES.map((p) => ({ value: String(p), label: PRIORITY[p]!, icon: p === 1 ? 'energia' : p === 2 ? 'objetivos' : 'latencia' }));

export function GoalForm({ draft, creating, disabled, onChange, onPick }: {
  draft: GoalDraft;
  creating: boolean;
  disabled: boolean;
  onChange: (draft: GoalDraft) => void;
  /** Abre la lista de actividades para ese paso. */
  onPick: (step: number) => void;
}) {
  const setStep = (i: number, step: StepDraft) => onChange({ ...draft, steps: draft.steps.map((s, j) => (j === i ? step : s)) });
  return (
    <View style={styles.form}>
      <PaperField id="objetivo-titulo" label="¿Qué quieres lograr?" value={draft.title} max={LIMITS.title} disabled={disabled} onChangeText={(title) => onChange({ ...draft, title })} />
      <PaperField
        id="objetivo-descripcion"
        label="Para qué o cómo (si quieres)"
        value={draft.description}
        max={LIMITS.description}
        lines={3}
        breaks
        disabled={disabled}
        onChangeText={(description) => onChange({ ...draft, description })}
      />
      <Text style={styles.label}>¿Qué tan importante es?</Text>
      <Choices title="Qué tan importante es" hint={null} options={PRIORITY_CHOICES} selected={[String(draft.priority)]} disabled={disabled} onPick={(p) => onChange({ ...draft, priority: Number(p) })} />
      {creating ? (
        <View style={styles.steps}>
          <Text style={styles.label} accessibilityRole="header">
            Pasos
          </Text>
          <Text style={styles.hint}>De 1 a {LIMITS.steps} pasos. Puedes añadir más después.</Text>
          {draft.steps.map((step, i) => (
            <View key={i} style={styles.step}>
              <StepFields
                id={`objetivo-paso-${i}`}
                label={`Paso ${i + 1}`}
                step={step}
                disabled={disabled}
                onChange={(s) => setStep(i, s)}
                onPick={() => onPick(i)}
              />
              {draft.steps.length > 1 ? (
                <PaperButton label="Quitar este paso" a11yLabel={`Quitar el paso ${i + 1}`} tone="danger" icon="borrar" disabled={disabled} onPress={() => onChange({ ...draft, steps: draft.steps.filter((_, j) => j !== i) })} />
              ) : null}
            </View>
          ))}
          {draft.steps.length < LIMITS.steps ? (
            <PaperButton label="Añadir otro paso" icon="hitos" tone="add" disabled={disabled} onPress={() => onChange({ ...draft, steps: [...draft.steps, emptyStep()] })} />
          ) : (
            <Text style={styles.hint}>Llegaste a {LIMITS.steps} pasos.</Text>
          )}
        </View>
      ) : null}
    </View>
  );
}

/** El título de un paso y su actividad opcional del catálogo (`locked`: al corregir un paso, la actividad no cambia). */
export function StepFields({ id, label, step, locked = false, disabled, onChange, onPick }: {
  id: string;
  label: string;
  step: StepDraft;
  locked?: boolean;
  disabled: boolean;
  onChange: (step: StepDraft) => void;
  onPick: () => void;
}) {
  const activity = activityOf(step.activityId);
  return (
    <View style={styles.form}>
      <PaperField id={id} label={label} value={step.title} max={LIMITS.title} disabled={disabled} onChangeText={(title) => onChange({ ...step, title })} />
      <View style={styles.activity}>
        <Icon name={activity?.icon ?? 'hitos'} size={26} />
        <Text style={styles.activityText}>{activity ? `Actividad: ${activity.title}` : locked ? 'Sin actividad del catálogo' : 'Sin actividad del catálogo (opcional)'}</Text>
      </View>
      {locked ? (
        <Text style={styles.hint}>Aquí solo se corrige el nombre: la actividad y lo anotado siguen igual.</Text>
      ) : (
        <View style={styles.row}>
          <PaperButton label={activity ? 'Cambiar actividad' : 'Elegir actividad'} a11yLabel={`${activity ? 'Cambiar' : 'Elegir'} actividad de ${label.toLowerCase()}`} icon="mundo" disabled={disabled} onPress={onPick} />
          {activity ? <PaperButton label="Sin actividad" a11yLabel={`Quitar la actividad de ${label.toLowerCase()}`} disabled={disabled} onPress={() => onChange({ ...step, activityId: null })} /> : null}
        </View>
      )}
    </View>
  );
}

/** La lista de actividades publicadas, para un paso. Elegir una vuelve al formulario. */
export function ActivityPicker({ selected, disabled, onPick }: { selected: PracticeActivityId | null; disabled: boolean; onPick: (id: PracticeActivityId | null) => void }) {
  return (
    <Choices
      title="Actividad del paso"
      hint="Elige una actividad de MundoAzul para practicar este paso, o ninguna. Abrirla no marca el paso como cumplido."
      options={ACTIVITY_CHOICES}
      selected={[selected ?? NONE]}
      disabled={disabled}
      onPick={(v) => onPick(v === NONE ? null : v)}
    />
  );
}

const styles = StyleSheet.create({
  form: { gap: space.sm },
  label: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 23, color: colors.ink, marginTop: 4 },
  hint: { fontFamily: fonts.body, fontSize: 16, lineHeight: 21, color: colors.ink2 },
  steps: { gap: space.sm, marginTop: space.sm, paddingTop: space.md, borderTopWidth: 2, borderTopColor: notebook.rule },
  step: { gap: space.sm, padding: 12, borderRadius: radius.md, borderWidth: 2, borderColor: notebook.rule, backgroundColor: notebook.card },
  activity: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  activityText: { flex: 1, fontFamily: fonts.bold, fontSize: 17, lineHeight: 22, color: colors.ink2 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
