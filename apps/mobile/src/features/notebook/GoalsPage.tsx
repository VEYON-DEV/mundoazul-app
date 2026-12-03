import type { PersonalGoal } from '@mundoazul/shared';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { JourneyViewState } from '../../lib/personalization/journey-view';
import { colors, fonts, space } from '../../theme';
import { GoalCard } from './GoalCard';
import { count, GOAL_ORDER, GOAL_STATE, JOURNEY_NOUN } from './journey-catalog';
import { useFocusAlias } from './notebook-focus';
import { PaperButton } from './notebook-parts';
import { notebook } from './notebook-tokens';
import { PageHeading, Stale, Unready } from './sheet-states';
import type { JourneyDialogController } from './use-journey-dialog';
import type { HistoryLoader } from './use-step-history';

/*
 * Objetivos: los propios de la persona, agrupados por estado (en marcha, por
 * empezar, en pausa, cumplidos y guardados aparte), lo más importante primero.
 * Lo guardado aparte queda plegado para que la hoja no se alargue, salvo que
 * se haya pedido ver uno de esos objetivos.
 */

const byPriority = (a: PersonalGoal, b: PersonalGoal) => a.priority - b.priority || Date.parse(b.updatedAt) - Date.parse(a.updatedAt);

export function GoalsPage({ state, c, reload, onBack, onActivity, history, launching }: {
  state: JourneyViewState;
  c: JourneyDialogController;
  reload: () => Promise<void>;
  onBack: () => void;
  onActivity: (activityId: string) => void;
  /** Anotaciones anteriores de un paso, pedidas aparte. */
  history: HistoryLoader | undefined;
  /** Se está abriendo una práctica del plan. */
  launching: boolean;
}) {
  const [shelf, setShelf] = useState(false);
  const asked = useFocusAlias();
  const snapshot = state.snapshot;
  const heading = <PageHeading icon="objetivos" title="Objetivos" intro="Dime qué quieres lograr y lo armamos." />;
  if (!snapshot) {
    return (
      <>
        {heading}
        <Unready noun={JOURNEY_NOUN} phase={state.phase} message={state.message} reload={reload} onBack={onBack} />
      </>
    );
  }
  const now = new Date();
  const groups = GOAL_ORDER.map((s) => ({ state: s, goals: snapshot.goals.filter((g) => g.state === s).sort(byPriority) })).filter((g) => g.goals.length > 0);
  return (
    <>
      {heading}
      <Stale noun={JOURNEY_NOUN} phase={state.phase} message={state.message} reload={reload} />
      <PaperButton label="Nuevo objetivo" icon="objetivos" tone="add" disabled={!c.canWrite} onPress={c.newGoal} />
      {groups.length === 0 ? <Text style={styles.text}>Aún no hay objetivos.</Text> : null}
      {groups.map(({ state: s, goals }) => {
        const folded = s === 'archived' && !shelf && !goals.some((g) => g.alias === asked);
        return (
          <View key={s} style={styles.group}>
            <Text style={styles.groupTitle} accessibilityRole="header">
              {GOAL_STATE[s].group} ({goals.length})
            </Text>
            {s === 'archived' ? (
              <PaperButton label={folded ? `Ver ${count(goals.length, 'objetivo guardado', 'objetivos guardados')} aparte` : 'Ocultar lo guardado aparte'} icon="cuaderno" onPress={() => setShelf(!shelf)} />
            ) : null}
            {folded ? null : goals.map((g) => <GoalCard key={g.id} goal={g} c={c} now={now} revision={snapshot.revision} history={history} launching={launching} onActivity={onActivity} />)}
          </View>
        );
      })}
    </>
  );
}

const styles = StyleSheet.create({
  text: { fontFamily: fonts.body, fontSize: 18, lineHeight: 25, color: colors.ink },
  group: { gap: space.sm, paddingTop: space.sm, borderTopWidth: 2, borderStyle: 'dashed', borderTopColor: notebook.rule },
  groupTitle: { fontFamily: fonts.bold, fontSize: 20, lineHeight: 26, color: colors.ink },
});
