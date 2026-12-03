import { PERSONAL_FACT_LABELS, type PersonalFactValue } from '@mundoazul/shared';
import { useEffect, useRef } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance, type ViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { PersonalFactsViewState } from '../../lib/personalization/facts-view';
import { colors, fonts, radius, shadow, space } from '../../theme';
import { Icon } from '../../ui/icons';
import { BigButton } from '../../ui/kit';
import { factSentence, factText, KINDS, originText } from './fact-catalog';
import { readDraft } from './fact-draft';
import { FactEditor } from './FactEditor';
import { FactValue } from './FactEntry';
import { moveFocus } from './focus';
import { IconTile, Status, usePinnedChrome } from './notebook-parts';
import { notebook } from './notebook-tokens';
import { RETRY_HINT } from './sheet-states';
import { currentOf, type FactDialog as Dialog, type FactDialogController } from './use-fact-dialog';

/*
 * El único diálogo de la ficha. Anotar o cambiar tiene dos pasos en la misma
 * hoja (escribir y revisar); quitar pide un «Sí» explícito. Nunca se abre un
 * diálogo encima de otro, y Escape, Volver o la X cierran salvo mientras se guarda.
 */

const TITLE_ID = 'ficha-dialogo-titulo';

export function FactDialog({ c, state, reduce }: { c: FactDialogController; state: PersonalFactsViewState; reduce: boolean }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={c.dialog !== null} transparent animationType={reduce ? 'none' : 'fade'} onRequestClose={c.close} statusBarTranslucent aria-labelledby={TITLE_ID}>
      {/* En Android el diálogo nativo ya se achica con el teclado (adjustResize); en iOS lo hace este contenedor. */}
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.backdrop, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 12 }]}>
        {c.dialog ? <Card d={c.dialog} c={c} state={state} /> : null}
      </KeyboardAvoidingView>
    </Modal>
  );
}

function titleOf(d: Dialog): string {
  if (d.mode === 'remove') return '¿Lo quito de tu ficha?';
  if (d.step === 'review') return '¿Lo anoto así?';
  return d.base ? 'Cambiar o quitar' : KINDS[d.kind].add;
}

function Card({ d, c, state }: { d: Dialog; c: FactDialogController; state: PersonalFactsViewState }) {
  const titleRef = useRef<ViewInstance>(null);
  const scroll = useRef<ScrollViewInstance>(null);
  const pinned = usePinnedChrome();
  const kind = d.mode === 'edit' ? d.kind : d.base.kind;
  const step = d.mode === 'edit' ? d.step : 'remove';
  // Cada paso nuevo lleva el foco a su título, para que el lector diga dónde está.
  useEffect(() => {
    const t = setTimeout(() => moveFocus(titleRef.current), 80);
    return () => clearTimeout(t);
  }, [step]);
  // El guardado y cada respuesta (conflicto, error, dudosa) se leen arriba del diálogo.
  useEffect(() => scroll.current?.scrollTo({ y: 0, animated: false }), [d.outcome, c.busy]);

  return (
    <View style={[styles.card, shadow.card]} accessibilityViewIsModal>
      {/* El título se desplaza con el contenido; las acciones quedan fijas abajo salvo con letra muy grande. */}
      <ScrollView ref={scroll} style={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.head}>
          <IconTile name={KINDS[kind].icon} size={34} />
          <View ref={titleRef} tabIndex={-1} style={styles.titleBox}>
            <Text style={styles.kicker}>{PERSONAL_FACT_LABELS[kind]}</Text>
            <Text nativeID={TITLE_ID} accessibilityRole="header" style={styles.title}>
              {titleOf(d)}
            </Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Cerrar" accessibilityState={{ disabled: c.busy }} disabled={c.busy} onPress={c.close} style={[styles.close, c.busy && styles.off]}>
            <Icon name="cerrar" size={22} color={colors.azulHondo} />
          </Pressable>
        </View>
        <View style={styles.body}>
          <Body d={d} c={c} state={state} />
        </View>
        {pinned ? null : <Actions d={d} c={c} state={state} />}
      </ScrollView>
      {pinned ? <Actions d={d} c={c} state={state} /> : null}
    </View>
  );
}

function Actions(props: { d: Dialog; c: FactDialogController; state: PersonalFactsViewState }) {
  return (
    <View style={styles.actions}>
      <Buttons {...props} />
    </View>
  );
}

function Body({ d, c, state }: { d: Dialog; c: FactDialogController; state: PersonalFactsViewState }) {
  const current = d.base ? currentOf(state.snapshot, d.base.id) : undefined;
  const gone = d.base !== null && !current;
  const moved = Boolean(d.base && current && current.revision !== d.base.revision);
  return (
    <>
      <Progress d={d} c={c} state={state} />
      {gone ? <Status tone="warn" text={d.mode === 'remove' ? 'Ya no está en tu ficha.' : 'Ya no está en tu ficha. Si lo anotas, quedará como nuevo.'} /> : null}
      {moved && current ? <Status tone="info" text={`Cambió hace poco. En tu ficha ahora dice: ${factSentence(current)}`} /> : null}
      {d.mode === 'remove' ? (
        <>
          <Preview fact={d.base} />
          <Text style={styles.text}>Puedes volver a anotarlo cuando quieras.</Text>
        </>
      ) : d.step === 'form' ? (
        <>
          {current ? <Text style={styles.muted}>{originText(current)}</Text> : null}
          <FactEditor draft={d.draft} onChange={c.setDraft} disabled={c.busy} />
          {d.problem ? <Status tone="error" text={d.problem} live /> : null}
        </>
      ) : (
        <Review d={d} />
      )}
    </>
  );
}

/** Lo que quedará anotado, tal como se verá en la hoja; si cambia algo, también lo que decía antes. */
function Review({ d }: { d: Extract<Dialog, { mode: 'edit' }> }) {
  const read = readDraft(d.draft);
  if ('problem' in read) return <Status tone="error" text={read.problem} live />;
  return (
    <>
      <Text style={styles.text}>Así quedará en tu ficha:</Text>
      <Preview fact={read.fact} origin="Lo escribiste tú · ahora" />
      {d.base ? <Text style={styles.muted}>Antes decía: {factSentence(d.base)}</Text> : null}
    </>
  );
}

/** El dato como se lee en la hoja; `origin` solo cuando todavía no está anotado. */
function Preview({ fact, origin }: { fact: PersonalFactValue; origin?: string }) {
  const { main, note } = factText(fact);
  return (
    <View style={styles.preview}>
      <FactValue main={main} note={note} origin={origin ?? null} icon={origin ? 'mano' : undefined} />
    </View>
  );
}

/** Guardando, respuesta dudosa, conflicto o error: siempre con el borrador todavía a la vista. */
function Progress({ d, c, state }: { d: Dialog; c: FactDialogController; state: PersonalFactsViewState }) {
  const outcome = d.outcome;
  if (c.busy) return <Status tone="info" text={d.mode === 'remove' ? 'Quitando de tu ficha…' : 'Guardando en tu ficha…'} live />;
  if (state.uncertain || outcome?.status === 'unknown') {
    return <Status tone="warn" text={outcome?.message ?? 'No sé si se guardó el último cambio. Puedo comprobarlo repitiendo el mismo pedido.'} live />;
  }
  if (outcome?.status === 'conflict') return <Status tone="warn" text={outcome.message} live />;
  if (outcome?.status === 'error') return <Status tone="error" text={outcome.message} live />;
  if (state.pending) return <Status tone="info" text="Espera un momento: estoy guardando otro cambio." live />;
  return null;
}

function Buttons({ d, c, state }: { d: Dialog; c: FactDialogController; state: PersonalFactsViewState }) {
  const unsure = state.uncertain || d.outcome?.status === 'unknown';
  if (unsure) {
    return (
      <>
        <BigButton label="Comprobar" hint={RETRY_HINT} icon="girar" loading={c.busy} disabled={state.pending && !c.busy} onPress={c.retry} />
        <BigButton label="Comprobar después" kind="soft" disabled={c.busy} onPress={c.close} />
      </>
    );
  }
  const hold = c.blocked;
  const tried = d.outcome !== null;
  if (d.mode === 'remove') {
    if (!currentOf(state.snapshot, d.base.id)) return <BigButton label="Volver a la ficha" kind="soft" onPress={c.close} />;
    return (
      <>
        <BigButton label={tried ? 'Intentar quitarlo otra vez' : 'Sí, quitar'} kind="danger" icon="borrar" loading={c.busy} disabled={hold} onPress={c.confirm} />
        <BigButton label="No, dejarlo" kind="soft" disabled={c.busy} onPress={c.close} />
      </>
    );
  }
  if (d.step === 'form') {
    // Un solo paso: Guardar ya revisa lo escrito y, si falta algo, lo dice aquí mismo.
    return (
      <>
        <BigButton label="Guardar" icon="check" loading={c.busy} disabled={hold} onPress={c.confirm} />
        {d.base ? <BigButton label="Quitar de mi ficha" kind="soft" icon="borrar" disabled={c.busy} onPress={c.toRemove} /> : null}
        <BigButton label="Cancelar" kind="soft" disabled={c.busy} onPress={c.close} />
      </>
    );
  }
  return (
    <>
      <BigButton label={tried ? 'Anotar lo mío' : 'Sí, anotar'} icon="check" loading={c.busy} disabled={hold} onPress={c.confirm} />
      <BigButton label="Volver a cambiar" kind="soft" disabled={c.busy} onPress={c.backToForm} />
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
  muted: { fontFamily: fonts.body, fontSize: 17, lineHeight: 23, color: colors.ink2 },
  preview: { backgroundColor: notebook.card, borderWidth: 2, borderColor: notebook.rule, borderRadius: radius.md, padding: 14 },
  actions: { padding: 14, paddingTop: 10, gap: space.sm, borderTopWidth: 2, borderTopColor: notebook.rule },
});
