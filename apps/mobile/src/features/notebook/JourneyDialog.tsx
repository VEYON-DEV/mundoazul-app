import { useEffect, useRef } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance, type ViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { JourneyViewState } from '../../lib/personalization/journey-view';
import { colors, fonts, radius, shadow, space } from '../../theme';
import { Icon, type IconName } from '../../ui/icons';
import { BigButton } from '../../ui/kit';
import { moveFocus } from './focus';
import { ActivityPicker, GoalForm, StepFields } from './GoalForm';
import { NoteForm, PlanForm, ProgressForm } from './JourneyForms';
import { limaToday } from './notebook-dates';
import { IconTile, Status, usePinnedChrome } from './notebook-parts';
import { notebook } from './notebook-tokens';
import { RETRY_HINT } from './sheet-states';
import { goalNow, noteNow, stepNow, type JourneyDialog as Dialog, type JourneyDialogController } from './use-journey-dialog';

/*
 * El único diálogo de objetivos, pasos, avances, planes y notas. Elegir una
 * actividad es otro paso del mismo diálogo, nunca otro encima. Escape, Volver
 * o la X cierran salvo mientras se guarda; lo escrito sigue a la vista ante un
 * conflicto, un error o una respuesta dudosa.
 */

const TITLE_ID = 'cuaderno-dialogo-titulo';

export function JourneyDialog({ c, state, reduce }: { c: JourneyDialogController; state: JourneyViewState; reduce: boolean }) {
  const insets = useSafeAreaInsets();
  // Mientras se elige una actividad, Volver o Escape regresan al formulario en vez de cerrar.
  const back = () => {
    const d = c.dialog;
    if (d?.kind === 'goal' && d.picking !== null) return c.edit('goal', (g) => ({ ...g, picking: null }));
    if (d?.kind === 'step' && d.picking) return c.edit('step', (s) => ({ ...s, picking: false }));
    c.close();
  };
  return (
    <Modal visible={c.dialog !== null} transparent animationType={reduce ? 'none' : 'fade'} onRequestClose={back} statusBarTranslucent aria-labelledby={TITLE_ID}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.backdrop, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 12 }]}>
        {c.dialog ? <Card d={c.dialog} c={c} state={state} onBack={back} /> : null}
      </KeyboardAvoidingView>
    </Modal>
  );
}

const picking = (d: Dialog) => (d.kind === 'goal' && d.picking !== null) || (d.kind === 'step' && d.picking);

function head(d: Dialog): { icon: IconName; kicker: string; title: string } {
  switch (d.kind) {
    case 'goal':
      if (d.picking !== null) return { icon: 'mundo', kicker: `PASO ${d.picking + 1}`, title: 'Elegir actividad' };
      return { icon: 'objetivos', kicker: 'OBJETIVO', title: d.base ? 'Cambiar objetivo' : 'Nuevo objetivo' };
    case 'step':
      return { icon: d.picking ? 'mundo' : 'hitos', kicker: d.goal.title, title: d.picking ? 'Elegir actividad' : d.base ? 'Cambiar el paso' : 'Añadir un paso' };
    case 'progress':
      return { icon: 'mano', kicker: d.milestone.title, title: 'Anotar un avance' };
    case 'plan':
      return { icon: 'calendario', kicker: 'PLAN', title: 'Proponer un plan' };
    case 'note':
      return { icon: 'lista', kicker: 'NOTA', title: d.base ? 'Cambiar nota' : 'Escribir una nota' };
    case 'confirm':
      return { icon: d.ask.icon, kicker: d.ask.kicker, title: d.ask.title };
  }
}

function Card({ d, c, state, onBack }: { d: Dialog; c: JourneyDialogController; state: JourneyViewState; onBack: () => void }) {
  const titleRef = useRef<ViewInstance>(null);
  const scroll = useRef<ScrollViewInstance>(null);
  const pinned = usePinnedChrome();
  const h = head(d);
  // Cada paso nuevo (formulario o lista de actividades) lleva el foco a su título.
  const step = `${d.kind}:${picking(d)}`;
  useEffect(() => {
    const t = setTimeout(() => moveFocus(titleRef.current), 80);
    return () => clearTimeout(t);
  }, [step]);
  // El guardado y cada respuesta (conflicto, error, dudosa) se leen arriba del diálogo.
  useEffect(() => scroll.current?.scrollTo({ y: 0, animated: false }), [d.outcome, d.problem, c.busy, step]);

  const actions = <Actions d={d} c={c} state={state} onBack={onBack} />;
  return (
    <View style={[styles.card, shadow.card]} accessibilityViewIsModal>
      <ScrollView ref={scroll} style={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.head}>
          <IconTile name={h.icon} size={28} />
          <View ref={titleRef} tabIndex={-1} style={styles.titleBox}>
            <Text style={styles.kicker} numberOfLines={2}>
              {h.kicker}
            </Text>
            <Text nativeID={TITLE_ID} accessibilityRole="header" style={styles.title}>
              {h.title}
            </Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Cerrar" accessibilityState={{ disabled: c.busy }} disabled={c.busy} onPress={c.close} style={[styles.close, c.busy && styles.off]}>
            <Icon name="cerrar" size={22} color={colors.azulHondo} />
          </Pressable>
        </View>
        <View style={styles.body}>
          <Progress d={d} c={c} state={state} />
          <Body d={d} c={c} />
          {d.problem ? <Status tone="error" text={d.problem} live /> : null}
        </View>
        {pinned ? null : <View style={styles.actions}>{actions}</View>}
      </ScrollView>
      {pinned ? <View style={styles.actions}>{actions}</View> : null}
    </View>
  );
}

function Body({ d, c }: { d: Dialog; c: JourneyDialogController }) {
  const off = c.busy;
  switch (d.kind) {
    case 'goal':
      if (d.picking !== null) {
        const at = d.picking;
        return (
          <ActivityPicker
            selected={d.draft.steps[at]?.activityId ?? null}
            disabled={off}
            onPick={(activityId) => c.edit('goal', (g) => ({ ...g, picking: null, draft: { ...g.draft, steps: g.draft.steps.map((s, i) => (i === at ? { ...s, activityId } : s)) } }))}
          />
        );
      }
      return <GoalForm draft={d.draft} creating={!d.base} disabled={off} onChange={(draft) => c.edit('goal', (g) => ({ ...g, draft }))} onPick={(i) => c.edit('goal', (g) => ({ ...g, picking: i }))} />;
    case 'step':
      if (d.picking) return <ActivityPicker selected={d.draft.activityId} disabled={off} onPick={(activityId) => c.edit('step', (s) => ({ ...s, picking: false, draft: { ...s.draft, activityId } }))} />;
      return (
        <StepFields
          id={d.base ? 'paso-cambiar' : 'paso-nuevo'}
          label={d.base ? 'Cómo se llama el paso' : `Paso ${d.goal.milestones.length + 1}`}
          step={d.draft}
          locked={d.base !== null}
          disabled={off}
          onChange={(draft) => c.edit('step', (s) => ({ ...s, draft }))}
          onPick={() => c.edit('step', (s) => ({ ...s, picking: true }))}
        />
      );
    case 'progress':
      return <ProgressForm draft={d.draft} disabled={off} onChange={(draft) => c.edit('progress', (p) => ({ ...p, draft }))} />;
    case 'plan':
      return <PlanForm draft={d.draft} today={limaToday()} disabled={off} onChange={(draft) => c.edit('plan', (p) => ({ ...p, draft }))} />;
    case 'note':
      return <NoteForm draft={d.draft} disabled={off} onChange={(draft) => c.edit('note', (n) => ({ ...n, draft }))} />;
    case 'confirm':
      return (
        <>
          <View style={styles.preview}>
            <Text style={styles.subject}>{d.ask.subject}</Text>
          </View>
          <Text style={styles.text}>{d.ask.text}</Text>
        </>
      );
  }
}

/** Guardando, respuesta dudosa, conflicto, error o algo que cambió mientras tanto: siempre con lo escrito a la vista. */
function Progress({ d, c, state }: { d: Dialog; c: JourneyDialogController; state: JourneyViewState }) {
  const outcome = d.outcome;
  if (c.busy) return <Status tone="info" text="Guardando en tu cuaderno…" live />;
  if (state.uncertain || outcome?.status === 'unknown') {
    return <Status tone="warn" text={outcome?.message ?? 'No sé si se guardó el último cambio. Puedo comprobarlo repitiendo el mismo pedido.'} live />;
  }
  const notes = [];
  if (outcome?.status === 'conflict') notes.push(<Status key="o" tone="warn" text={outcome.message} live />);
  if (outcome?.status === 'error') notes.push(<Status key="o" tone="error" text={outcome.message} live />);
  if (state.pending) notes.push(<Status key="p" tone="info" text="Espera un momento: estoy guardando otro cambio." live />);
  if (state.phase !== 'ready' || !state.snapshot) notes.push(<Status key="r" tone="warn" text="Tu cuaderno no está al día. Lo escrito sigue aquí; podrás guardarlo cuando vuelva a abrirse." />);
  if (d.kind === 'goal' && d.base) {
    const now = goalNow(state.snapshot, d.base.id);
    if (!now) notes.push(<Status key="g" tone="warn" text="Este objetivo ya no está en tu cuaderno." />);
    else if (now.revision !== d.base.revision) notes.push(<Status key="g" tone="info" text={`Cambió hace poco. Ahora dice: ${now.title}`} />);
  }
  if (d.kind === 'step' && !d.base && d.goal.state === 'completed') notes.push(<Status key="c" tone="info" text="Al añadir un paso por hacer, este objetivo vuelve a estar en marcha." />);
  if (d.kind === 'step' && d.base) {
    const now = stepNow(state.snapshot, d.goal.id, d.base.id);
    if (!now) notes.push(<Status key="s" tone="warn" text="Este paso ya no está en tu cuaderno." />);
    else if (now.title !== d.base.title) notes.push(<Status key="s" tone="info" text={`Cambió hace poco. Ahora dice: ${now.title}`} />);
  }
  if (d.kind === 'note' && d.base) {
    const now = noteNow(state.snapshot, d.base.id);
    if (!now) notes.push(<Status key="n" tone="warn" text="Esta nota ya no está. Si la guardas, quedará como nota nueva." />);
    else if (now.revision !== d.base.revision) notes.push(<Status key="n" tone="info" text={`Cambió hace poco. Ahora se llama: ${now.title}`} />);
  }
  return notes.length ? <>{notes}</> : null;
}

const SAVE: Record<Exclude<Dialog['kind'], 'confirm'>, string> = {
  goal: 'Guardar objetivo',
  step: 'Añadir el paso',
  progress: 'Anotar avance',
  plan: 'Proponer plan',
  note: 'Guardar nota',
};

function Actions({ d, c, state, onBack }: { d: Dialog; c: JourneyDialogController; state: JourneyViewState; onBack: () => void }) {
  if (state.uncertain || d.outcome?.status === 'unknown') {
    return (
      <>
        <BigButton label="Comprobar" hint={RETRY_HINT} icon="girar" loading={c.busy} disabled={state.pending && !c.busy} onPress={c.retry} />
        <BigButton label="Comprobar después" kind="soft" disabled={c.busy} onPress={c.close} />
      </>
    );
  }
  if (picking(d)) return <BigButton label="Volver al formulario" kind="soft" icon="atras" disabled={c.busy} onPress={onBack} />;
  const ready = state.phase === 'ready' && state.snapshot !== null;
  const gone = (d.kind === 'goal' && d.base !== null && !goalNow(state.snapshot, d.base.id)) || (d.kind === 'step' && d.base !== null && !stepNow(state.snapshot, d.goal.id, d.base.id));
  const hold = c.blocked || !ready || gone;
  const tried = d.outcome !== null;
  if (d.kind === 'confirm') {
    return (
      <>
        <BigButton label={tried ? 'Intentar otra vez' : d.ask.yes} kind={d.ask.danger ? 'danger' : 'primary'} icon={d.ask.danger ? 'borrar' : 'check'} loading={c.busy} disabled={hold} onPress={c.submit} />
        <BigButton label={d.ask.no} kind="soft" disabled={c.busy} onPress={c.close} />
      </>
    );
  }
  const save = (d.kind === 'goal' || d.kind === 'step') && d.base ? 'Guardar cambios' : SAVE[d.kind];
  return (
    <>
      <BigButton label={d.outcome?.status === 'conflict' ? 'Guardar lo mío' : tried ? 'Intentar otra vez' : save} icon="check" loading={c.busy} disabled={hold} onPress={c.submit} />
      <BigButton label="Cancelar" kind="soft" disabled={c.busy} onPress={c.close} />
    </>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: notebook.scrim, paddingHorizontal: 12, justifyContent: 'center' },
  card: { maxHeight: '100%', backgroundColor: notebook.sheet, borderRadius: radius.lg, borderWidth: 3, borderColor: notebook.rule, overflow: 'hidden' },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm, padding: 14, paddingBottom: 10, borderBottomWidth: 2, borderBottomColor: notebook.rule },
  // Recibe el foco al cambiar de paso: el margen negativo le da aire al contorno sin mover el texto.
  titleBox: { flex: 1, gap: 2, borderRadius: 8, padding: 4, margin: -4 },
  kicker: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 20, color: colors.ink2 },
  title: { fontFamily: fonts.display, fontSize: 24, lineHeight: 29, color: colors.ink },
  close: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.azulSuave, alignItems: 'center', justifyContent: 'center' },
  off: { opacity: 0.45 },
  scroll: { flexGrow: 0, flexShrink: 1 },
  body: { padding: 14, gap: space.md },
  text: { fontFamily: fonts.body, fontSize: 18, lineHeight: 25, color: colors.ink },
  preview: { backgroundColor: notebook.card, borderWidth: 2, borderColor: notebook.rule, borderRadius: radius.md, padding: 14 },
  subject: { fontFamily: fonts.bold, fontSize: 20, lineHeight: 26, color: colors.ink },
  actions: { padding: 14, paddingTop: 10, gap: space.sm, borderTopWidth: 2, borderTopColor: notebook.rule },
});
