import type { JourneySnapshot, NotebookPage, PersonalPlan } from '@mundoazul/shared';
import { useState } from 'react';
import { StyleSheet, Text, View, type GestureResponderEvent } from 'react-native';
import type { JourneyViewState, PersonalNotebookProps } from '../../lib/personalization/journey-view';
import { colors, fonts, radius, space } from '../../theme';
import { count, GOAL_STATE, JOURNEY_NOUN, plansOf } from './journey-catalog';
import { limaToday, longDate, rangeText } from './notebook-dates';
import { PaperButton, Tag } from './notebook-parts';
import { notebook } from './notebook-tokens';
import { PlanCard } from './PlanCard';
import { TodayAgenda, type AgendaView } from './TodayAgenda';
import { PageHeading, Stale, Unready } from './sheet-states';
import type { JourneyDialogController } from './use-journey-dialog';

/*
 * Hoy: el plan en marcha con sus tareas de hoy, el plan propuesto por revisar
 * o el que quedó viejo, y un vistazo a los objetivos. Un plan nuevo se pide
 * aquí (de 1 a 7 días) y solo empieza con un «sí» explícito.
 */

export function TodayPage({ state, today: agenda, launch, c, reload, onBack, onActivity, onPage }: {
  state: JourneyViewState;
  /** La agenda que ya existe; sin ella, Hoy no la menciona. */
  today: AgendaView | undefined;
  launch: PersonalNotebookProps['launch'];
  c: JourneyDialogController;
  reload: () => Promise<void>;
  onBack: () => void;
  onActivity: (activityId: string, planItemId?: string) => void;
  onPage: (page: NotebookPage) => void;
}) {
  const today = limaToday();
  const long = longDate(today);
  const heading = <PageHeading icon="calendario" title="Hoy" intro={long.charAt(0).toUpperCase() + long.slice(1)} />;
  // La agenda viene de otro lado: se muestra aunque el resto del cuaderno no esté disponible.
  const agendaBox = agenda ? <TodayAgenda today={agenda} starting={Boolean(launch?.pending)} onActivity={onActivity} /> : null;
  const snapshot = state.snapshot;
  if (!snapshot) {
    return (
      <>
        {heading}
        {agendaBox}
        <Unready noun={JOURNEY_NOUN} phase={state.phase} message={state.message} reload={reload} onBack={onBack} />
      </>
    );
  }
  const { active, proposed, stale } = plansOf(snapshot);
  const subjectOf = (p: PersonalPlan) => `Plan de ${count(p.days, 'día', 'días')}, ${rangeText(p.startDate, p.days)}`;
  const activate = (p: PersonalPlan, e: GestureResponderEvent) =>
    c.ask({
      change: { type: 'activate_plan', planId: p.id },
      kicker: 'PLAN',
      title: '¿Empiezo este plan?',
      subject: subjectOf(p),
      text: active ? 'Reemplaza al plan que tienes ahora. Lo que ya hiciste queda anotado.' : 'Sus tareas aparecerán en Hoy cada día.',
      yes: 'Sí, empezarlo',
      no: 'Todavía no',
      icon: 'calendario',
    }, e);
  const cancel = (p: PersonalPlan, proposal: boolean, e: GestureResponderEvent) =>
    c.ask({
      change: { type: 'cancel_plan', planId: p.id },
      kicker: 'PLAN',
      title: proposal ? '¿Descarto este plan propuesto?' : '¿Dejo este plan?',
      subject: subjectOf(p),
      text: proposal ? 'No empezará. Puedes pedir otro cuando quieras.' : 'Sus tareas dejarán de aparecer en Hoy. Lo que ya hiciste queda anotado.',
      yes: proposal ? 'Sí, descartarlo' : 'Sí, dejarlo',
      no: 'No, mantenerlo',
      icon: 'calendario',
      danger: true,
    }, e);
  const common = { snapshot, today, canWrite: c.canWrite, onActivity };
  return (
    <>
      {heading}
      <Stale noun={JOURNEY_NOUN} phase={state.phase} message={state.message} reload={reload} />
      {agendaBox}
      {stale ? <PlanCard plan={stale} kind="stale" {...common} /> : null}
      {active ? <PlanCard plan={active} kind="active" {...common} launch={launch} onCancel={(e) => cancel(active, false, e)} /> : null}
      {/* El propuesto va donde estaba el botón para pedirlo; sin tareas, o si ya no está al día, no se puede empezar. */}
      {proposed ? <PlanCard plan={proposed} kind="proposed" {...common} onActivate={proposed.items.length && !proposed.outdated ? (e) => activate(proposed, e) : undefined} onCancel={(e) => cancel(proposed, true, e)} /> : null}
      {!active && !proposed ? <Text style={styles.text}>{stale ? 'No hay un plan en marcha.' : 'Aún no hay plan. Pídemelo cuando quieras.'}</Text> : null}
      {proposed && !proposed.outdated ? null : <PaperButton label={active || stale || proposed ? 'Pedir un plan nuevo' : 'Proponer un plan'} icon="calendario" tone="add" disabled={!c.canWrite} onPress={c.proposePlan} />}
      <GoalsGlance snapshot={snapshot} onPage={onPage} />
      <PastPlans snapshot={snapshot} />
    </>
  );
}

/** Cuántos objetivos hay en marcha y el siguiente paso del más importante. */
function GoalsGlance({ snapshot, onPage }: { snapshot: JourneySnapshot; onPage: (page: NotebookPage) => void }) {
  const live = snapshot.goals.filter((g) => g.state === 'active').sort((a, b) => a.priority - b.priority);
  const next = live[0]?.milestones.find((m) => m.state !== 'completed');
  return (
    <View style={styles.glance}>
      <Text style={styles.glanceTitle} accessibilityRole="header">
        Mis objetivos
      </Text>
      <Text style={styles.text}>{live.length ? `${count(live.length, 'objetivo', 'objetivos')} en marcha.` : 'Ningún objetivo en marcha por ahora.'}</Text>
      {next && live[0] ? (
        <Text style={styles.muted}>
          Siguiente paso de «{live[0].title}»: {next.title}
        </Text>
      ) : null}
      <PaperButton label="Ver mis objetivos" icon={GOAL_STATE.active.icon} onPress={() => onPage('goals')} />
    </View>
  );
}

const ENDED: Partial<Record<PersonalPlan['state'], string>> = { superseded: 'Reemplazado', cancelled: 'Dejado' };

/** Planes que ya no siguen. Solo se guardan las versiones recientes, y así se dice. */
function PastPlans({ snapshot }: { snapshot: JourneySnapshot }) {
  const [open, setOpen] = useState(false);
  const past = snapshot.plans.filter((p) => ENDED[p.state]).sort((a, b) => b.version - a.version);
  if (!past.length) return null;
  return (
    <View style={styles.past}>
      <PaperButton label={open ? 'Ocultar planes anteriores' : `Planes anteriores recientes (${past.length})`} icon="lista" onPress={() => setOpen(!open)} />
      {open ? (
        <>
          <Text style={styles.muted}>Se guardan las versiones más recientes de tu plan.</Text>
          {past.map((p) => (
            <View key={p.id} style={styles.pastRow}>
              <Text style={styles.label}>
                Versión {p.version}: {count(p.days, 'día', 'días')}, {rangeText(p.startDate, p.days)}
              </Text>
              <Tag text={ENDED[p.state]!} tone="plain" />
            </View>
          ))}
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  text: { fontFamily: fonts.body, fontSize: 18, lineHeight: 25, color: colors.ink },
  muted: { fontFamily: fonts.body, fontSize: 17, lineHeight: 23, color: colors.ink2 },
  label: { fontFamily: fonts.bold, fontSize: 17, lineHeight: 23, color: colors.ink },
  glance: { gap: space.sm, paddingTop: space.md, borderTopWidth: 2, borderStyle: 'dashed', borderTopColor: notebook.rule },
  glanceTitle: { fontFamily: fonts.display, fontSize: 23, lineHeight: 28, color: colors.ink },
  past: { gap: space.sm },
  pastRow: { gap: 6, padding: 12, borderRadius: radius.sm, borderWidth: 1, borderColor: notebook.rule },
});
