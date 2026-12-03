import type { MilestoneEntry, PersonalGoal, PersonalMilestone } from '@mundoazul/shared';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, fonts, radius, space } from '../../theme';
import { Icon } from '../../ui/icons';
import { retractAsk } from './goal-actions';
import { activityOf, ENTRY_KIND, MILESTONE_STATE, OUTCOME } from './journey-catalog';
import { whenText } from './notebook-dates';
import { useFocusAnchor } from './notebook-focus';
import { FocusMark, PaperButton, Status, Tag } from './notebook-parts';
import { notebook } from './notebook-tokens';
import type { JourneyDialogController } from './use-journey-dialog';
import { useStepHistory, type HistoryLoader, type StepHistoryController } from './use-step-history';

/*
 * Un paso de un objetivo: su actividad del catálogo (abrirla no lo cumple) y
 * lo anotado en él con su origen. La hoja trae solo las anotaciones
 * recientes; si hay más, se dice cuántas se ven de cuántas y las anteriores se
 * piden al servidor, para leerlas o retirar alguna (el estado del paso sí
 * cuenta todas, y lo calcula el servidor).
 */

const SHOWN = 2;

const newestFirst = (a: MilestoneEntry, b: MilestoneEntry) => Date.parse(b.createdAt) - Date.parse(a.createdAt);

export function GoalStep({ goal, m, n, c, now, revision, history, launching, onActivity }: {
  goal: PersonalGoal;
  m: PersonalMilestone;
  n: number;
  c: JourneyDialogController;
  now: Date;
  /** Revisión del cuaderno: si cambia, lo traído del servidor se vuelve a leer. */
  revision: number;
  history: HistoryLoader | undefined;
  /** Se está abriendo una práctica del plan: no se abre otra. */
  launching: boolean;
  onActivity: (activityId: string) => void;
}) {
  const [all, setAll] = useState(false);
  const entries = [...m.entries].sort(newestFirst);
  const inSheet = new Set(entries.map((e) => e.id));
  const older = useStepHistory(m.id, history, revision, inSheet);
  const anchor = useFocusAnchor(goal.alias, n);
  const activity = activityOf(m.activityId);
  // Lo de la hoja manda: lo traído aparte solo agrega lo que la hoja no tiene.
  const extra = older.entries.filter((e) => !inSheet.has(e.id)).sort(newestFirst);
  // Lo retirado sigue a la vista, marcado; solo deja de contar.
  const shown = all ? entries : entries.slice(0, SHOWN);
  const hidden = entries.length - shown.length;
  const total = Math.max(m.entriesTotal ?? entries.length, entries.length + extra.length);
  const cut = Boolean(m.entriesTruncated) && total > entries.length;
  const doneStep = m.state === 'completed';
  return (
    <View ref={anchor.box} onLayout={anchor.onLayout} style={[styles.step, anchor.marked && styles.marked]}>
      {anchor.marked ? <FocusMark /> : null}
      <View style={styles.stepHead}>
        <View style={[styles.badge, doneStep && styles.badgeDone]}>{doneStep ? <Icon name="check" size={20} color={colors.paper} /> : <Text style={styles.badgeText}>{n}</Text>}</View>
        <View style={styles.stepText}>
          <Text ref={anchor.label} tabIndex={-1} style={styles.stepTitle}>
            {m.title}
          </Text>
          <Tag text={MILESTONE_STATE[m.state]} icon={doneStep ? 'check' : 'hitos'} tone={doneStep ? 'done' : m.state === 'in_progress' ? 'live' : 'plain'} />
        </View>
      </View>
      {activity ? (
        <View style={styles.activity}>
          <Icon name={activity.icon} size={24} />
          <Text style={styles.activityText}>Actividad: {activity.title}</Text>
          <PaperButton label="Abrir" a11yLabel={`Abrir la actividad ${activity.title}. Abrirla no cumple el paso.`} icon="mundo" disabled={launching} onPress={() => onActivity(activity.id)} />
        </View>
      ) : null}
      {/* «Pendiente» lo calcula el servidor con todo lo anotado: entonces nada cuenta todavía. */}
      {total > 0 && m.state === 'pending' ? <Text style={styles.muted}>Nada de lo anotado cuenta todavía.</Text> : null}
      {shown.map((e) => (
        <EntryRow key={e.id} entry={e} step={m.title} c={c} now={now} />
      ))}
      {cut && (all || hidden === 0) ? <Older h={older} extra={extra} sheet={entries.length} total={total} step={m.title} c={c} now={now} /> : null}
      <View style={styles.actions}>
        {/* Dentro del paso basta el verbo: así «Anotar» y «Cambiar» caben juntos en el celular; el lector oye el nombre completo. */}
        {goal.state === 'active' && !doneStep ? <PaperButton label="Anotar" a11yLabel={`Anotar avance en ${m.title}`} icon="mano" disabled={!c.canWrite} onPress={(e) => c.progress(goal, m, e)} /> : null}
        {hidden > 0 || all ? <PaperButton label={all ? 'Ver menos' : cut ? `Ver las últimas ${entries.length} de ${total}` : `Ver todo lo anotado (${entries.length})`} icon="lista" onPress={() => setAll(!all)} /> : null}
        <PaperButton label="Cambiar" a11yLabel={`Cambiar el nombre del paso ${m.title}`} disabled={!c.canWrite} onPress={(e) => c.editStep(goal, m, e)} />
      </View>
    </View>
  );
}

/** Lo anterior a lo que trae la hoja: se pide, se cancela, se reintenta; nunca se da por vacío sin respuesta. */
function Older({ h, extra, sheet, total, step, c, now }: {
  h: StepHistoryController;
  extra: MilestoneEntry[];
  sheet: number;
  total: number;
  step: string;
  c: JourneyDialogController;
  now: Date;
}) {
  const seen = sheet + extra.length;
  const loaded = h.phase !== 'idle' && (extra.length > 0 || !h.more);
  const count = !loaded
    ? `Ves las últimas ${sheet} de ${total} anotaciones. Las anteriores siguen contando.`
    : h.more
      ? `Ves ${seen} de ${total} anotaciones.`
      : `Ves todas las anotaciones de este paso (${seen}).`;
  return (
    <View style={styles.older}>
      {extra.map((e) => (
        <EntryRow key={e.id} entry={e} step={step} c={c} now={now} locked={h.stale} />
      ))}
      <Text style={styles.muted}>{count}</Text>
      {h.refreshing ? <Status tone="info" live text="Actualizando las anotaciones anteriores…" /> : null}
      {h.phase === 'loading' ? (
        <Status tone="info" live text="Buscando anotaciones anteriores…">
          <PaperButton label="Cancelar" a11yLabel="Cancelar la búsqueda de anotaciones anteriores" icon="cerrar" onPress={h.cancel} />
        </Status>
      ) : null}
      {h.phase === 'error' ? (
        <Status tone="warn" live text={h.failed === 'refresh' ? 'No pude volver a leer las anotaciones anteriores: pueden no estar al día.' : 'No pude traer las anotaciones anteriores. Lo que ves sigue igual.'}>
          <PaperButton label="Intentar otra vez" icon="deshacer" onPress={h.retry} />
        </Status>
      ) : null}
      {h.available && h.more && h.phase !== 'loading' && h.phase !== 'error' && !h.refreshing ? (
        <PaperButton label={extra.length ? 'Ver más anteriores' : 'Ver las anotaciones anteriores'} a11yLabel={`Ver anotaciones anteriores de ${step}`} icon="reloj" onPress={h.loadMore} />
      ) : null}
    </View>
  );
}

function EntryRow({ entry, step, c, now, locked = false }: { entry: MilestoneEntry; step: string; c: JourneyDialogController; now: Date; locked?: boolean }) {
  const kind = ENTRY_KIND[entry.kind];
  const gone = entry.retractedAt !== null;
  return (
    <View style={[styles.entry, gone && styles.entryGone]}>
      <View
        accessible
        accessibilityLabel={`${OUTCOME[entry.outcome]}. ${kind.label}, ${whenText(entry.createdAt, now)}.${entry.note ? ` ${entry.note}.` : ''}${gone ? ' Retirado: no cuenta.' : ''}`}
        style={styles.entryText}
      >
        <View style={styles.tags}>
          <Tag text={kind.label} icon={kind.icon} tone={entry.kind === 'activity_record' ? 'done' : entry.kind === 'self_report' ? 'live' : 'plain'} />
          {gone ? <Tag text="Retirado: no cuenta" icon="deshacer" tone="warn" /> : null}
        </View>
        <Text style={[styles.entryMain, gone && styles.struck]}>
          {OUTCOME[entry.outcome]} · {whenText(entry.createdAt, now)}
        </Text>
        {entry.note ? <Text style={[styles.text, gone && styles.struck]}>{entry.note}</Text> : null}
      </View>
      {gone ? null : (
        <View style={styles.actions}>
          <PaperButton label="Retirar" a11yLabel={`Retirar avance del ${whenText(entry.createdAt, now)} en ${step}`} tone="danger" icon="deshacer" disabled={!c.canWrite || locked} onPress={(e) => c.ask(retractAsk(entry, step), e)} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  tags: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  text: { fontFamily: fonts.body, fontSize: 18, lineHeight: 25, color: colors.ink },
  muted: { fontFamily: fonts.body, fontSize: 17, lineHeight: 23, color: colors.ink2 },
  step: { gap: space.sm, padding: 12, borderRadius: radius.sm, borderWidth: 2, borderColor: notebook.rule, backgroundColor: colors.paper },
  marked: { borderColor: notebook.goldShade, borderWidth: 3 },
  stepHead: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  badge: { width: 34, height: 34, borderRadius: 17, borderWidth: 2, borderColor: notebook.ruleStrong, alignItems: 'center', justifyContent: 'center', backgroundColor: notebook.sheet },
  badgeDone: { backgroundColor: colors.ok, borderColor: colors.ok },
  badgeText: { fontFamily: fonts.bold, fontSize: 17, lineHeight: 22, color: colors.ink },
  stepText: { flex: 1, gap: 4 },
  stepTitle: { fontFamily: fonts.bold, fontSize: 19, lineHeight: 25, color: colors.ink },
  activity: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  activityText: { flexGrow: 1, flexShrink: 1, fontFamily: fonts.bold, fontSize: 17, lineHeight: 22, color: colors.ink2 },
  older: { gap: space.sm },
  entry: { gap: 6, paddingTop: 8, borderTopWidth: 1, borderTopColor: notebook.rule },
  entryGone: { opacity: 0.8 },
  entryText: { gap: 4 },
  entryMain: { fontFamily: fonts.bold, fontSize: 17, lineHeight: 23, color: colors.ink },
  struck: { textDecorationLine: 'line-through', color: colors.ink2 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
