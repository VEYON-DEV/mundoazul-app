import type { JourneySnapshot, PersonalPlan, PersonalPlanItem } from '@mundoazul/shared';
import { useState } from 'react';
import { StyleSheet, Text, View, type GestureResponderEvent } from 'react-native';
import type { PersonalNotebookProps } from '../../lib/personalization/journey-view';
import { colors, fonts, radius, space } from '../../theme';
import { Icon } from '../../ui/icons';
import { activityOf, count, ITEM_STATE, itemsByDay, MODE, planWarnings, targetOf } from './journey-catalog';
import { Legend } from './JourneyForms';
import { dayText, lastDay, rangeText, shortDate } from './notebook-dates';
import { PaperButton, Tag, type TagTone } from './notebook-parts';
import { notebook } from './notebook-tokens';

/*
 * Un plan en la hoja de Hoy: sus fechas, sus avisos y sus tareas por día, cada
 * una con su actividad del catálogo. Abrir una actividad no la marca como
 * hecha: «Hecha» solo lo dice el servidor cuando la actividad se registró.
 * Una tarea de hoy pide primero su inicio al servidor: mientras tanto no se
 * abre otra, y si no se abrió, se dice aquí mismo, junto a las tareas. Un plan
 * que ya no está al día (`outdated`) muestra sus tareas pero no abre ninguna
 * nueva, y uno propuesto así ya no se puede empezar. Uno en marcha cuyo último
 * día ya pasó dice que terminó (el servidor lo sigue llamando activo).
 */

const ITEM_TONE: Record<PersonalPlanItem['state'], TagTone> = { pending: 'live', completed: 'done', unavailable: 'warn' };

/** Por qué un plan ya no está al día y qué se puede hacer. */
const OLD: Record<'active' | 'proposed' | 'stale', string> = {
  active: 'Cambió tu ficha o tus objetivos. Pide un plan nuevo.',
  proposed: 'Cambió tu ficha o tus objetivos. Ya no se puede empezar.',
  stale: 'Cambió tu ficha o tus objetivos. Pide un plan nuevo.',
};

export function PlanCard({ plan, snapshot, today, kind, canWrite, launch, onActivity, onActivate, onCancel }: {
  plan: PersonalPlan;
  snapshot: JourneySnapshot;
  today: string;
  kind: 'active' | 'proposed' | 'stale';
  canWrite: boolean;
  /** El inicio de una tarea del plan en marcha. */
  launch?: PersonalNotebookProps['launch'];
  onActivity: (activityId: string, planItemId?: string) => void;
  /** Solo un plan propuesto se puede empezar; uno viejo no se empieza ni se deja. */
  onActivate?: (e: GestureResponderEvent) => void;
  onCancel?: (e: GestureResponderEvent) => void;
}) {
  const old = kind === 'stale' || Boolean(plan.outdated);
  // Un propuesto que se puede empezar muestra sus días para revisarlos; los demás, plegados.
  const [showAll, setShowAll] = useState(kind === 'proposed' && !old);
  const days = itemsByDay(plan);
  const todays = days.find((d) => d.date === today);
  const rest = days.filter((d) => d !== todays);
  const end = lastDay(plan.startDate, plan.days);
  // Sus días ya pasaron: nada que hacer hoy ni que abrir.
  const ended = kind === 'active' && end < today;
  const open = kind === 'active' && !old && !ended ? onActivity : null;
  const title = kind === 'active' ? 'Mi plan' : kind === 'proposed' ? 'Plan propuesto' : 'Plan desactualizado';
  const tag = ended ? (
    <Tag text="Terminado" icon="check" tone="plain" />
  ) : old ? (
    <Tag text="Ya no está al día" icon="alerta" tone="warn" />
  ) : kind === 'active' ? (
    <Tag text="En marcha" icon="objetivos" tone="live" />
  ) : (
    <Tag text="Por revisar" icon="ojo" tone="warn" />
  );
  return (
    <View style={[styles.card, kind === 'proposed' && styles.proposed]}>
      <View style={styles.head}>
        <Text style={styles.title} accessibilityRole="header">
          {title}
        </Text>
        {tag}
      </View>
      <Text style={styles.muted}>
        {ended ? `Terminó el ${shortDate(end)} · ${count(plan.days, 'día', 'días')}` : `${count(plan.days, 'día', 'días')}, ${rangeText(plan.startDate, plan.days)}`}
      </Text>
      {ended ? <Text style={styles.text}>Pídeme uno nuevo cuando quieras.</Text> : old ? <Text style={styles.text}>{OLD[kind]}</Text> : kind === 'proposed' ? <Text style={styles.text}>Revísalo. Solo empieza si tú lo eliges.</Text> : null}
      {(ended || old ? [] : planWarnings(plan)).map((w, i) => (
        <View key={i} style={styles.warning}>
          <Icon name="alerta" size={22} color={notebook.warnInk} />
          <Text style={styles.warningText}>{w}</Text>
        </View>
      ))}
      {kind === 'active' && !ended ? (
        <>
          <Text style={styles.day} accessibilityRole="header">
            Para hoy
          </Text>
          {launch ? <LaunchStatus launch={launch} /> : null}
          {todays ? todays.items.map((item) => <ItemRow key={item.id} item={item} snapshot={snapshot} starting={Boolean(launch?.pending)} onActivity={open} />) : <Text style={styles.text}>Hoy no hay tareas en este plan.</Text>}
          {open && todays?.items.some((i) => i.state === 'pending') ? <Legend text="Abrir una actividad no la marca como hecha. Se marca sola cuando la terminas." /> : null}
        </>
      ) : null}
      {/* Un plan viejo que no se empieza ni se sigue no despliega sus días: ya no sirven. */}
      {rest.length > 0 && kind !== 'stale' && !(kind === 'proposed' && old) ? (
        <>
          {kind === 'active' ? (
            <PaperButton label={showAll ? (ended ? 'Ocultar sus días' : 'Ocultar los otros días') : ended ? `Ver sus días (${rest.length})` : `Ver los otros días (${rest.length})`} icon="calendario" onPress={() => setShowAll(!showAll)} />
          ) : null}
          {showAll
            ? rest.map((d) => (
                <View key={d.date} style={styles.dayBlock}>
                  <Text style={styles.day} accessibilityRole="header">
                    {dayText(d.date, today)}
                  </Text>
                  {d.items.map((item) => (
                    // Solo se empieza lo de hoy: los otros días se leen, no se abren.
                    <ItemRow key={item.id} item={item} snapshot={snapshot} starting={false} onActivity={null} />
                  ))}
                </View>
              ))
            : null}
        </>
      ) : null}
      {plan.items.length === 0 ? <Text style={styles.text}>Este plan no tiene tareas.</Text> : null}
      {onActivate || onCancel ? (
      <View style={styles.actions}>
        {onActivate ? <PaperButton label="Empezar este plan" icon="check" disabled={!canWrite} onPress={onActivate} /> : null}
        {onCancel ? <PaperButton label={kind === 'proposed' ? 'Descartar' : 'Dejar este plan'} tone="danger" icon="cerrar" disabled={!canWrite} onPress={onCancel} /> : null}
      </View>
      ) : null}
    </View>
  );
}

/** Preparando la práctica, o por qué no se abrió (la tarea sigue igual: abrir no es cumplir). */
function LaunchStatus({ launch }: { launch: NonNullable<PersonalNotebookProps['launch']> }) {
  if (launch.pending) {
    return (
      <View style={styles.status} accessibilityLiveRegion="polite">
        <Icon name="reloj" size={22} color={colors.azulHondo} />
        <Text style={styles.statusText}>Preparando tu práctica…</Text>
      </View>
    );
  }
  if (!launch.message) return null;
  return (
    <View style={styles.warning} accessibilityRole="alert">
      <Icon name="alerta" size={22} color={notebook.warnInk} />
      <View style={styles.flex}>
        <Text style={styles.warningTitle}>No se abrió la práctica.</Text>
        <Text style={styles.warningNote}>{launch.message}</Text>
      </View>
    </View>
  );
}

/** Una tarea del plan. `onActivity` null: solo para leer (otro día, o un plan que no empezó o ya no está al día). */
function ItemRow({ item, snapshot, starting, onActivity }: {
  item: PersonalPlanItem;
  snapshot: JourneySnapshot;
  /** Otra tarea se está abriendo: esta espera. */
  starting: boolean;
  onActivity: ((id: string, planItemId: string) => void) | null;
}) {
  const activity = activityOf(item.activityId);
  const { goal, milestone } = targetOf(snapshot, item);
  const mode = MODE[item.mode];
  const name = activity?.title ?? 'Actividad que ya no está';
  const why = [goal ? `Para: ${goal.title}` : null, milestone ? `Paso: ${milestone.title}` : null].filter(Boolean).join(' · ');
  const canOpen = onActivity && activity && item.state !== 'unavailable';
  return (
    <View style={styles.item}>
      <View accessible accessibilityLabel={`${name}, ${item.minutes} minutos${mode ? `, ${mode}` : ''}. ${ITEM_STATE[item.state]}. ${why}`} style={styles.itemText}>
        <View style={styles.itemHead}>
          <Icon name={activity?.icon ?? 'alerta'} size={30} />
          <Text style={styles.itemTitle}>{name}</Text>
        </View>
        <View style={styles.tags}>
          <Tag text={`${item.minutes} min`} icon="reloj" tone="plain" />
          {mode ? <Tag text={mode} icon="cuerpo" tone="plain" /> : null}
          <Tag text={ITEM_STATE[item.state]} icon={item.state === 'completed' ? 'check' : item.state === 'unavailable' ? 'alerta' : 'hitos'} tone={ITEM_TONE[item.state]} />
        </View>
        {why ? <Text style={styles.muted}>{why}</Text> : null}
      </View>
      {canOpen ? <PaperButton label="Abrir actividad" a11yLabel={`Abrir la actividad ${name}`} icon="mundo" disabled={starting} onPress={() => onActivity(activity.id, item.id)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.sm, padding: 14, borderRadius: radius.md, borderWidth: 2, borderColor: notebook.rule, backgroundColor: notebook.card },
  // Propuesto: borde más marcado, entero (un borde punteado al costado parecía un corte).
  proposed: { borderColor: notebook.ruleStrong },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  title: { flexShrink: 1, fontFamily: fonts.display, fontSize: 23, lineHeight: 28, color: colors.ink },
  text: { fontFamily: fonts.body, fontSize: 18, lineHeight: 25, color: colors.ink },
  muted: { fontFamily: fonts.body, fontSize: 17, lineHeight: 23, color: colors.ink2 },
  warning: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, backgroundColor: notebook.warnBack, borderRadius: radius.sm, padding: 10 },
  warningText: { flex: 1, fontFamily: fonts.bold, fontSize: 17, lineHeight: 23, color: notebook.warnInk },
  warningTitle: { fontFamily: fonts.bold, fontSize: 17, lineHeight: 23, color: notebook.warnInk },
  warningNote: { fontFamily: fonts.body, fontSize: 17, lineHeight: 23, color: notebook.warnInk },
  flex: { flex: 1, gap: 2 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: radius.sm, padding: 10, backgroundColor: colors.azulSuave },
  statusText: { flex: 1, fontFamily: fonts.bold, fontSize: 17, lineHeight: 23, color: colors.azulHondo },
  day: { fontFamily: fonts.bold, fontSize: 19, lineHeight: 24, color: colors.ink, marginTop: 6 },
  dayBlock: { gap: space.sm },
  item: { gap: space.sm, padding: 12, borderRadius: radius.sm, backgroundColor: colors.paper, borderWidth: 2, borderColor: notebook.rule },
  itemText: { gap: 6 },
  itemHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  itemTitle: { flex: 1, fontFamily: fonts.bold, fontSize: 20, lineHeight: 26, color: colors.ink },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: 4 },
});
