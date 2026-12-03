import { PERSONAL_FACT_LABELS, type PersonalFact, type PersonalFactKind } from '@mundoazul/shared';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';
import { colors, fonts, radius, space } from '../../theme';
import { Icon } from '../../ui/icons';
import { PressableScale } from '../../ui/motion';
import { factSentence, factText, GROUPS, KINDS } from './fact-catalog';
import { useFocusAnchor } from './notebook-focus';
import { notebook, TOUCH_MIN } from './notebook-tokens';

/*
 * El contenido de la ficha, corto: una fila por tipo de dato (alergias,
 * medicinas, cómo moverte…) con lo anotado en fichitas. Tocar una fichita abre
 * Cambiar o Quitar; «Anotar» abre el editor. Lo más rápido sigue siendo decirlo:
 * lo que anota el avatar aparece aquí solo.
 */

export interface FactHandlers {
  /** Falso mientras algo se guarda, hay un cambio dudoso o la ficha no está lista. */
  canWrite: boolean;
  onAdd: (kind: PersonalFactKind, e: GestureResponderEvent) => void;
  onEdit: (fact: PersonalFact, e: GestureResponderEvent) => void;
}

const ORDER = GROUPS.flatMap((group) => group.kinds);

/**
 * La cabecera de una fila: lo fijo (ícono, separaciones, margen y borde de la
 * lista) y lo que crece con la letra: la palabra más larga de un título
 * («conversamos», con un poco de holgura) y «+ Anotar». El título puede ir en
 * dos líneas, pero nunca partir una palabra.
 */
const HEAD_FIXED = 26 + 2 * space.sm + 2 * 12 + 2 * 2;
const HEAD_TEXT = 126 + 108;

/** ¿Cabe «+ Anotar» junto al título sin partir sus palabras? Si no, va debajo. */
export const addBeside = (listWidth: number, fontScale: number) => listWidth >= HEAD_FIXED + HEAD_TEXT * fontScale;

export function FactSections({ facts, ...handlers }: FactHandlers & { facts: readonly PersonalFact[] }) {
  const { fontScale } = useWindowDimensions();
  const [width, setWidth] = useState(0);
  const beside = width > 0 && addBeside(width, fontScale);
  const onLayout = (e: LayoutChangeEvent) => {
    const w = Math.round(e.nativeEvent.layout.width);
    setWidth((old) => (old === w ? old : w));
  };
  return (
    <View style={styles.list} onLayout={onLayout}>
      {ORDER.map((kind, i) => (
        <KindRow key={kind} kind={kind} first={i === 0} beside={beside} facts={facts.filter((f) => f.kind === kind)} {...handlers} />
      ))}
    </View>
  );
}

function KindRow({ kind, first, beside, facts, canWrite, onAdd, onEdit }: FactHandlers & { kind: PersonalFactKind; first: boolean; beside: boolean; facts: PersonalFact[] }) {
  const copy = KINDS[kind];
  const empty = facts.length === 0;
  const canAdd = copy.many || empty;
  const add = canAdd ? <AddButton label={copy.many ? 'Anotar' : 'Elegir'} a11yLabel={copy.add} disabled={!canWrite} onPress={(e) => onAdd(kind, e)} /> : null;
  return (
    <View style={[styles.row, !first && styles.ruled]}>
      <View style={styles.head}>
        <Icon name={copy.icon} size={26} />
        <Text style={[styles.title, empty && styles.quiet]} accessibilityRole="header">
          {copy.title}
        </Text>
        {beside ? add : null}
      </View>
      {/* Si «+ Anotar» no cabe junto al título, va al final de lo anotado: el título nunca se parte. */}
      {empty && (beside || !add) ? null : (
        <View style={styles.chips}>
          {facts.map((fact) => (
            <FactChip key={fact.id} fact={fact} disabled={!canWrite} onPress={(e) => onEdit(fact, e)} />
          ))}
          {beside ? null : add}
        </View>
      )}
    </View>
  );
}

/** Un dato anotado: lo dicho y su aclaración. Se toca para cambiarlo o quitarlo; el avatar puede señalarlo. */
function FactChip({ fact, disabled, onPress }: { fact: PersonalFact; disabled: boolean; onPress: (e: GestureResponderEvent) => void }) {
  const { main, note } = factText(fact);
  const anchor = useFocusAnchor(fact.alias);
  const label = PERSONAL_FACT_LABELS[fact.kind];
  return (
    <View ref={anchor.box} onLayout={anchor.onLayout} style={[styles.chipBox, anchor.marked && styles.marked]}>
      {/* Pressable (no PressableScale) para que el avatar pueda llevar el foco del lector a esta fichita. */}
      <Pressable
        ref={anchor.label}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${factSentence(fact)}. Cambiar o quitar.`}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={onPress}
        style={({ pressed }) => [styles.chip, pressed && styles.pressed, disabled && styles.off]}
      >
        <Text style={styles.main}>
          {main}
          {note ? <Text style={styles.note}>{` · ${note}`}</Text> : null}
        </Text>
        <Icon name="cuaderno" size={20} color={colors.azul} />
      </Pressable>
    </View>
  );
}

function AddButton({ label, a11yLabel, disabled, onPress }: { label: string; a11yLabel: string; disabled: boolean; onPress: (e: GestureResponderEvent) => void }) {
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={a11yLabel}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      scaleTo={0.97}
      style={[styles.add, disabled && styles.off]}
    >
      <Icon name="mas" size={20} color={colors.azulHondo} />
      <Text style={styles.addText}>{label}</Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  list: { backgroundColor: notebook.card, borderRadius: radius.md, borderWidth: 2, borderColor: notebook.rule, paddingHorizontal: 12 },
  row: { paddingVertical: 10, gap: 8 },
  ruled: { borderTopWidth: 1.5, borderTopColor: notebook.rule },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: TOUCH_MIN },
  // El título toma lo que deja «+ Anotar»; addBeside asegura que le alcance para sus palabras.
  title: { flex: 1, fontFamily: fonts.bold, fontSize: 19, lineHeight: 24, color: colors.ink },
  quiet: { color: colors.ink2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingLeft: 34 },
  // El borde transparente reserva el lugar del dorado: señalar una fichita no la mueve.
  chipBox: { maxWidth: '100%', borderRadius: radius.pill, borderWidth: 3, borderColor: 'transparent', margin: -3 },
  marked: { borderColor: notebook.goldShade, backgroundColor: notebook.markBack },
  chip: {
    minHeight: TOUCH_MIN,
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: radius.pill,
    borderWidth: 2,
    borderColor: notebook.softRule,
    backgroundColor: colors.paper,
  },
  main: { flexShrink: 1, fontFamily: fonts.bold, fontSize: 19, lineHeight: 24, color: colors.ink },
  note: { fontFamily: fonts.body, fontSize: 17, color: colors.ink2 },
  add: {
    marginLeft: 'auto',
    minHeight: TOUCH_MIN,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    backgroundColor: colors.azulSuave,
  },
  addText: { fontFamily: fonts.bold, fontSize: 17, lineHeight: 22, color: colors.azulHondo },
  pressed: { backgroundColor: colors.azulSuave },
  off: { opacity: 0.5 },
});
