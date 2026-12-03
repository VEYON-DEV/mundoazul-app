import { ANSWERS, GOALS, INTERESTS, MUSIC, QUESTIONS, type AssessmentSubmission } from '@mundoazul/shared';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, fonts, radius, space } from '../../theme';
import { joinEs } from './fact-catalog';
import { IconTile, PaperButton } from './notebook-parts';
import { whenText } from './notebook-dates';
import { notebook } from './notebook-tokens';

/*
 * Lo que la persona respondió en su cuestionario inicial, solo para leer: la
 * última vez, con su fecha. Es un registro propio, no un diagnóstico ni un
 * puntaje. Una clave que el catálogo no conoce no se muestra (nunca un id).
 * Se ve como un papel archivado y plegado: el título, su fecha y «Ver
 * respuestas»; las respuestas (en etiquetas) se despliegan ahí mismo, para que
 * la ficha no obligue a bajar tanto.
 */

const labelOf = <T extends Record<string, unknown>>(catalog: T, key: string, pick: (v: T[keyof T]) => string) =>
  key in catalog ? pick(catalog[key as keyof T]) : null;

const labels = (keys: readonly string[], catalog: Record<string, string>) =>
  keys.map((k) => labelOf(catalog, k, (v) => v)).filter((v): v is string => v !== null);

export function AssessmentHistory({ assessments, now }: { assessments: readonly AssessmentSubmission[]; now: Date }) {
  const [open, setOpen] = useState(false);
  const sorted = [...assessments].sort((a, b) => Date.parse(b.submittedAt) - Date.parse(a.submittedAt));
  const last = sorted[0];
  if (!last) return null;
  const answered = QUESTIONS.flatMap((q) => {
    const answer = labelOf(ANSWERS, last.answers[q.id] ?? '', (v) => v);
    return answer ? [{ id: q.id, text: q.text, answer }] : [];
  });
  const lists = [
    { title: 'Quería lograr', items: last.goals.map((g) => labelOf(GOALS, g, (v) => v.label)).filter((v): v is string => v !== null) },
    { title: 'Me gusta', items: labels(last.interests, INTERESTS) },
    { title: 'Música', items: labels(last.music, MUSIC) },
  ].filter((l) => l.items.length > 0);

  return (
    <View style={styles.box}>
      <View style={styles.head}>
        <IconTile name="lista" size={34} />
        <Text style={styles.title} accessibilityRole="header">
          Lo que respondí al empezar
        </Text>
      </View>
      <Text style={styles.legend}>Respondido {whenText(last.submittedAt, now)} · solo para leer</Text>
      <PaperButton label={open ? 'Ocultar' : 'Ver respuestas'} a11yLabel={open ? 'Ocultar lo que respondí al empezar' : 'Ver lo que respondí al empezar'} icon={open ? 'cerrar' : 'abajo'} expanded={open} onPress={() => setOpen(!open)} />
      {open ? <Answers lists={lists} answered={answered} /> : null}
    </View>
  );
}

function Answers({ lists, answered }: { lists: { title: string; items: string[] }[]; answered: { id: string; text: string; answer: string }[] }) {
  return (
    <>
      {lists.map((l) => (
        <View key={l.title} style={styles.row} accessible accessibilityLabel={`${l.title}: ${joinEs(l.items)}`}>
          <Text style={styles.label}>{l.title}</Text>
          <View style={styles.chips}>
            {l.items.map((item, index) => (
              <Text key={`${index}:${item}`} style={styles.chip}>
                {item}
              </Text>
            ))}
          </View>
        </View>
      ))}
      {answered.map((a) => (
        <View key={a.id} style={styles.row} accessible accessibilityLabel={`${a.text} ${a.answer}`}>
          <Text style={styles.question}>{a.text}</Text>
          <Text style={styles.answer}>{a.answer}</Text>
        </View>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  box: { gap: space.sm, backgroundColor: notebook.archive, borderRadius: radius.md, borderWidth: 2, borderColor: notebook.rule, padding: 14 },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  title: { flex: 1, fontFamily: fonts.display, fontSize: 23, lineHeight: 28, color: colors.ink },
  legend: { fontFamily: fonts.body, fontSize: 17, lineHeight: 23, color: colors.ink2 },
  row: { gap: 6, paddingTop: space.sm, borderTopWidth: 2, borderTopColor: notebook.rule },
  label: { fontFamily: fonts.bold, fontSize: 17, lineHeight: 22, color: colors.ink2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    fontFamily: fonts.bold,
    fontSize: 18,
    lineHeight: 23,
    color: colors.ink,
    backgroundColor: notebook.card,
    borderWidth: 2,
    borderColor: notebook.rule,
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 4,
    overflow: 'hidden',
  },
  question: { fontFamily: fonts.body, fontSize: 18, lineHeight: 25, color: colors.ink },
  answer: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
    fontFamily: fonts.bold,
    fontSize: 18,
    lineHeight: 23,
    color: colors.azulHondo,
    backgroundColor: colors.azulSuave,
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 4,
    overflow: 'hidden',
  },
});
