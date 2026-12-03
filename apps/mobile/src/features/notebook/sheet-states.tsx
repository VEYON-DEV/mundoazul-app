import { useState, type Ref } from 'react';
import { StyleSheet, Text, View, type ViewInstance } from 'react-native';
import { colors, fonts, space } from '../../theme';
import type { IconName } from '../../ui/icons';
import { BigButton } from '../../ui/kit';
import { useFocusAnchor } from './notebook-focus';
import { IconTile, Status, usePinnedChrome, type StatusTone } from './notebook-parts';
import { notebook } from './notebook-tokens';

/*
 * Los estados de una hoja que no está lista (abriendo, cerrada o desactualizada)
 * y el aviso de guardado. Sirven igual para la ficha y para lo demás del
 * cuaderno: solo cambia de qué se habla («tu ficha», «tu cuaderno»).
 */

export type SheetPhase = 'loading' | 'ready' | 'unavailable' | 'error';
export interface Feedback {
  status: 'saved' | 'conflict' | 'unknown' | 'error';
  message: string;
}

/** Comprobar repite el mismo pedido (no anota otra vez): así lo oye el lector. */
export const RETRY_HINT = 'Repite el mismo pedido para saber si se guardó';

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Cargando por primera vez: la pauta de la hoja, quieta, sin ruedita. */
function Loading({ noun }: { noun: string }) {
  return (
    <View style={styles.loading} accessible accessibilityLabel={`Abriendo ${noun}`} accessibilityLiveRegion="polite">
      <Text style={styles.muted}>Abriendo {noun}…</Text>
      {[92, 64, 80, 48, 72].map((w, i) => (
        <View key={i} style={[styles.rule, { width: `${w}%` }]} />
      ))}
    </View>
  );
}

function useReload(reload: () => Promise<void>) {
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      await reload();
    } finally {
      setBusy(false);
    }
  };
  return { busy, run: () => void run() };
}

/** Sin nada que mostrar: no disponible o no se pudo abrir. Ofrece volver o intentar otra vez, sin prometer nada. */
function Closed({ noun, phase, message, reload, onBack }: {
  noun: string;
  phase: 'error' | 'unavailable';
  message: string | null;
  reload: () => Promise<void>;
  onBack: () => void;
}) {
  const r = useReload(reload);
  const unavailable = phase === 'unavailable';
  return (
    <View style={styles.closed}>
      <IconTile name={unavailable ? 'cuaderno' : 'alerta'} size={40} />
      <Text style={styles.closedTitle} accessibilityRole="header">
        {unavailable ? `${capital(noun)} no está disponible por ahora` : `No pude abrir ${noun}`}
      </Text>
      <Text style={styles.text}>{message ?? (unavailable ? 'Ahora no se puede mostrar aquí. Puedes intentarlo otra vez o volver.' : 'Revisa tu conexión e inténtalo otra vez.')}</Text>
      <BigButton label="Intentar de nuevo" icon="girar" loading={r.busy} onPress={r.run} />
      <BigButton label="Volver" kind="soft" onPress={onBack} />
    </View>
  );
}

/** Todavía sin datos: abriendo, o cerrada con su motivo. */
export function Unready({ noun, phase, message, reload, onBack }: { noun: string; phase: SheetPhase; message: string | null; reload: () => Promise<void>; onBack: () => void }) {
  if (phase === 'error' || phase === 'unavailable') return <Closed noun={noun} phase={phase} message={message} reload={reload} onBack={onBack} />;
  return <Loading noun={noun} />;
}

/** Hay datos, pero no están al día (actualizando, error o no disponible): se leen sin editar. */
export function Stale({ noun, phase, message, reload }: { noun: string; phase: SheetPhase; message: string | null; reload: () => Promise<void> }) {
  const r = useReload(reload);
  if (phase === 'ready') return null;
  if (phase === 'loading') return <Status tone="info" text={`Actualizando ${noun}…`} live />;
  const why = message ?? (phase === 'unavailable' ? `${capital(noun)} no está disponible por ahora.` : `No pude actualizar ${noun}.`);
  return (
    <Status tone="warn" text={`${why} Mientras tanto ves lo último que traje y no se puede cambiar.`}>
      <BigButton label="Intentar de nuevo" icon="girar" kind="soft" loading={r.busy} onPress={r.run} />
    </Status>
  );
}

const TONE: Record<Feedback['status'], StatusTone> = { saved: 'ok', conflict: 'warn', unknown: 'warn', error: 'error' };

/**
 * El recibo del servidor, lo que se está guardando o el cambio dudoso; null si
 * no hay nada que decir (así la hoja no deja un pie vacío). Nunca dice
 * «guardado» sin un recibo: lo dudoso solo se aclara repitiendo el pedido.
 */
export function saveNotice({ uncertain, pending, message, receipt, receiptRef, busy, onRetry, onDismiss }: {
  uncertain: boolean;
  pending: boolean;
  message: string | null;
  receipt: Feedback | null;
  receiptRef: Ref<ViewInstance>;
  busy: boolean;
  onRetry: () => void;
  onDismiss: () => void;
}) {
  if (uncertain) {
    // Si ya se comprobó desde aquí, su respuesta; un «guardado» anterior no explica la duda actual.
    const lastTry = receipt && receipt.status !== 'saved' ? receipt.message : null;
    return (
      <View style={styles.stack}>
        <Status tone="warn" text={lastTry ?? message ?? 'No sé si se guardó tu último cambio. Puedo comprobarlo repitiendo el mismo pedido.'} focusRef={receiptRef} />
        <BigButton label="Comprobar" hint={RETRY_HINT} icon="girar" loading={busy} disabled={pending && !busy} onPress={onRetry} />
      </View>
    );
  }
  if (receipt) return <Status tone={TONE[receipt.status]} text={receipt.message} focusRef={receiptRef} onClose={onDismiss} />;
  if (pending) return <Status tone="info" text="Guardando un cambio…" live />;
  return null;
}

/** Título de la página dentro de la hoja, con su ícono y una línea que dice para qué sirve. */
export function PageHeading({ icon, title, intro }: { icon: IconName; title: string; intro: string | null }) {
  // Con letra muy grande el ícono (decorativo) cede su lugar para que el título no se parta.
  const roomy = usePinnedChrome();
  // Un pedido de solo la página se confirma cuando su título se ve.
  const anchor = useFocusAnchor(null);
  return (
    <View ref={anchor.box} onLayout={anchor.onLayout} style={styles.heading}>
      <View style={styles.headingRow}>
        {roomy ? <IconTile name={icon} size={30} /> : null}
        <View style={styles.headingText}>
          <Text style={styles.headingTitle} accessibilityRole="header">
            {title}
          </Text>
        </View>
      </View>
      {intro ? <Text style={styles.text}>{intro}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  text: { fontFamily: fonts.body, fontSize: 18, lineHeight: 25, color: colors.ink },
  muted: { fontFamily: fonts.body, fontSize: 17, lineHeight: 23, color: colors.ink2 },
  loading: { gap: 18, paddingTop: 6 },
  rule: { height: 14, borderRadius: 7, backgroundColor: notebook.rule },
  closed: { gap: space.md, alignItems: 'stretch', paddingTop: space.sm },
  closedTitle: { fontFamily: fonts.display, fontSize: 24, lineHeight: 29, color: colors.ink },
  stack: { gap: space.sm },
  heading: { gap: space.sm },
  headingRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  headingText: { flex: 1 },
  headingTitle: { fontFamily: fonts.display, fontSize: 26, lineHeight: 32, color: colors.ink },
});
