import type { NotebookNote } from '@mundoazul/shared';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { JourneyViewState } from '../../lib/personalization/journey-view';
import { colors, fonts, radius, space } from '../../theme';
import { JOURNEY_NOUN } from './journey-catalog';
import { whenText } from './notebook-dates';
import { useFocusAnchor } from './notebook-focus';
import { FocusMark, PaperButton } from './notebook-parts';
import { notebook } from './notebook-tokens';
import { PageHeading, Stale, Unready } from './sheet-states';
import type { JourneyDialogController } from './use-journey-dialog';

/*
 * Notas: lo que la persona quiera recordar, con sus palabras. Viven solo en el
 * cuaderno del servidor (no hay otra copia en el celular). Una nota larga se
 * lee entera al pedirlo, dentro de la misma hoja.
 */

/** Más de esto, la nota se muestra recortada hasta que se pide entera. */
const SHORT = 280;

export function NotesPage({ state, c, reload, onBack }: {
  state: JourneyViewState;
  c: JourneyDialogController;
  reload: () => Promise<void>;
  onBack: () => void;
}) {
  const snapshot = state.snapshot;
  const heading = <PageHeading icon="lista" title="Notas" intro="Dime «anota que…» y lo guardo." />;
  if (!snapshot) {
    return (
      <>
        {heading}
        <Unready noun={JOURNEY_NOUN} phase={state.phase} message={state.message} reload={reload} onBack={onBack} />
      </>
    );
  }
  const now = new Date();
  const notes = [...snapshot.notes].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  return (
    <>
      {heading}
      <Stale noun={JOURNEY_NOUN} phase={state.phase} message={state.message} reload={reload} />
      <PaperButton label="Escribir una nota" icon="lista" tone="add" disabled={!c.canWrite} onPress={(e) => c.note(null, e)} />
      {notes.length === 0 ? <Text style={styles.empty}>Aún no hay notas.</Text> : null}
      {notes.map((n) => (
        <NoteCard key={n.id} note={n} now={now} c={c} />
      ))}
    </>
  );
}

function NoteCard({ note, now, c }: { note: NotebookNote; now: Date; c: JourneyDialogController }) {
  const [open, setOpen] = useState(false);
  const long = note.body.length > SHORT || note.body.split('\n').length > 5;
  const edited = note.updatedAt !== note.createdAt;
  const anchor = useFocusAnchor(note.alias);
  return (
    <View ref={anchor.box} onLayout={anchor.onLayout} style={[styles.card, anchor.marked && styles.marked]}>
      {anchor.marked ? <FocusMark /> : null}
      <Text ref={anchor.label} tabIndex={-1} style={styles.title} accessibilityRole="header">
        {note.title}
      </Text>
      <Text style={styles.body} numberOfLines={long && !open ? 5 : undefined}>
        {note.body}
      </Text>
      {long ? <PaperButton label={open ? 'Ver menos' : 'Leer la nota entera'} a11yLabel={open ? `Ver menos de ${note.title}` : `Leer entera la nota ${note.title}`} icon="ojo" onPress={() => setOpen(!open)} /> : null}
      <Text style={styles.muted}>
        Escrita {whenText(note.createdAt, now)}
        {edited ? ` · cambiada ${whenText(note.updatedAt, now)}` : ''}
      </Text>
      <View style={styles.actions}>
        <PaperButton label="Cambiar" a11yLabel={`Cambiar la nota ${note.title}`} disabled={!c.canWrite} onPress={(e) => c.note(note, e)} />
        <PaperButton
          label="Borrar"
          a11yLabel={`Borrar la nota ${note.title}`}
          tone="danger"
          icon="borrar"
          disabled={!c.canWrite}
          onPress={(e) =>
            c.ask(
              {
                change: { type: 'delete_note', noteId: note.id },
                kicker: 'NOTA',
                title: '¿Borro esta nota?',
                subject: note.title,
                text: 'Se borra del cuaderno. No se puede deshacer.',
                yes: 'Sí, borrarla',
                no: 'No, dejarla',
                icon: 'borrar',
                danger: true,
              },
              e,
            )
          }
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { fontFamily: fonts.body, fontSize: 18, lineHeight: 25, color: colors.ink2 },
  card: { gap: space.sm, padding: 14, borderRadius: radius.md, borderWidth: 2, borderColor: notebook.rule, backgroundColor: notebook.card },
  marked: { borderColor: notebook.goldShade, borderWidth: 3 },
  title: { fontFamily: fonts.bold, fontSize: 21, lineHeight: 27, color: colors.ink },
  body: { fontFamily: fonts.body, fontSize: 18, lineHeight: 26, color: colors.ink },
  muted: { fontFamily: fonts.body, fontSize: 16, lineHeight: 21, color: colors.ink2 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
