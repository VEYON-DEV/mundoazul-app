import type { PersonalGoal } from '@mundoazul/shared';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, fonts, radius, space } from '../../theme';
import { deleteGoalAsk, MOVES, moveAsk } from './goal-actions';
import { GoalStep } from './GoalStep';
import { count, GOAL_STATE, PRIORITY, stepsDone } from './journey-catalog';
import { LIMITS } from './journey-draft';
import { Legend } from './JourneyForms';
import { useFocusAnchor } from './notebook-focus';
import { FocusMark, PaperButton, Tag } from './notebook-parts';
import { notebook } from './notebook-tokens';
import type { JourneyDialogController } from './use-journey-dialog';
import type { HistoryLoader } from './use-step-history';

/*
 * Un objetivo con sus pasos (GoalStep) y lo que se puede hacer con él. Un
 * objetivo cumplido admite otro paso por hacer (el servidor lo vuelve a poner
 * en marcha); con todos sus pasos cumplidos no se ofrece «ponerlo en marcha»
 * sin más, porque no habría nada pendiente: se dice que añada un paso.
 * A la vista, solo el cambio principal («Lo cumplí», «Retomar»…) y «Más»; lo
 * demás (pausar, guardar aparte, cambiar, borrar) se despliega ahí mismo.
 * «Añadir un paso» va debajo de los pasos.
 */

export function GoalCard({ goal, c, now, revision, history, launching, onActivity }: {
  goal: PersonalGoal;
  c: JourneyDialogController;
  now: Date;
  /** Revisión del cuaderno, para releer las anotaciones anteriores pedidas aparte. */
  revision: number;
  history: HistoryLoader | undefined;
  launching: boolean;
  onActivity: (activityId: string) => void;
}) {
  const state = GOAL_STATE[goal.state];
  const done = stepsDone(goal);
  const off = !c.canWrite;
  const allDone = done === goal.milestones.length;
  const ended = goal.state === 'completed' || goal.state === 'archived';
  const canGrow = goal.state !== 'archived' && goal.milestones.length < LIMITS.steps;
  // El servidor no pone en marcha otra vez un objetivo sin pasos por hacer.
  const moves = MOVES[goal.state].filter((m) => !(ended && allDone && m.to === 'active'));
  const steps = [...goal.milestones].sort((a, b) => a.order - b.order);
  const anchor = useFocusAnchor(goal.alias);
  const [more, setMore] = useState(false);
  const [main, ...rest] = moves;
  const ask = (move: (typeof moves)[number]) => (
    <PaperButton key={move.to} label={move.label} a11yLabel={`${move.label}: ${goal.title}`} icon={move.icon} disabled={off} onPress={(e) => c.ask(moveAsk(goal, move), e)} />
  );
  return (
    <View ref={anchor.box} onLayout={anchor.onLayout} style={[styles.card, anchor.marked && styles.marked]}>
      {anchor.marked ? <FocusMark /> : null}
      <View style={styles.tags}>
        <Tag text={state.chip} icon={state.icon} tone={goal.state === 'active' ? 'live' : goal.state === 'completed' ? 'done' : 'plain'} />
        <Tag text={PRIORITY[goal.priority] ?? 'Importante'} icon="energia" tone="quiet" />
      </View>
      <Text ref={anchor.label} tabIndex={-1} style={styles.title} accessibilityRole="header">
        {goal.title}
      </Text>
      {goal.description ? <Text style={styles.text}>{goal.description}</Text> : null}
      <Text style={styles.muted}>
        {done} de {count(goal.milestones.length, 'paso cumplido', 'pasos cumplidos')}
      </Text>
      <View style={styles.steps}>
        {steps.map((m, i) => (
          <GoalStep key={m.id} goal={goal} m={m} n={i + 1} c={c} now={now} revision={revision} history={history} launching={launching} onActivity={onActivity} />
        ))}
      </View>
      {goal.state === 'completed' && allDone && canGrow ? <Legend text="Todos sus pasos están cumplidos. Para seguir con este objetivo, añade un paso por hacer: volverá a estar en marcha." /> : null}
      {canGrow ? <PaperButton label="Añadir un paso" a11yLabel={`Añadir un paso a ${goal.title}`} icon="hitos" tone="add" disabled={off} onPress={(e) => c.addStep(goal, e)} /> : null}
      <View style={styles.actions}>
        {main ? ask(main) : null}
        <PaperButton
          label={more ? 'Menos' : 'Más'}
          a11yLabel={more ? `Ocultar las otras opciones de ${goal.title}` : `Más opciones para ${goal.title}`}
          icon={more ? 'cerrar' : 'abajo'}
          expanded={more}
          onPress={() => setMore(!more)}
        />
      </View>
      {more ? (
        <View style={styles.actions}>
          {rest.map(ask)}
          <PaperButton label="Cambiar" a11yLabel={`Cambiar ${goal.title}`} disabled={off} onPress={(e) => c.editGoal(goal, e)} />
          <PaperButton label="Borrar" a11yLabel={`Borrar ${goal.title}`} tone="danger" icon="borrar" disabled={off} onPress={(e) => c.ask(deleteGoalAsk(goal), e)} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.sm, padding: 14, borderRadius: radius.md, borderWidth: 2, borderColor: notebook.rule, backgroundColor: notebook.card },
  marked: { borderColor: notebook.goldShade, borderWidth: 3 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  title: { fontFamily: fonts.display, fontSize: 23, lineHeight: 28, color: colors.ink },
  text: { fontFamily: fonts.body, fontSize: 18, lineHeight: 25, color: colors.ink },
  muted: { fontFamily: fonts.body, fontSize: 17, lineHeight: 23, color: colors.ink2 },
  steps: { gap: space.sm },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
