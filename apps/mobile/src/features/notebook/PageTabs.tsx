import type { NotebookPage } from '@mundoazul/shared';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View, type KeyDownEvent, type ViewInstance } from 'react-native';
import { colors, fonts, radius } from '../../theme';
import { Icon, type IconName } from '../../ui/icons';
import { moveFocus } from './focus';
import { notebook, TOUCH_MIN } from './notebook-tokens';

/*
 * Las cuatro páginas del cuaderno como pestañas sobre una pista de papel. Se
 * acomodan según el ancho y el tamaño de letra: cuatro en fila, dos por fila o
 * una debajo de otra, sin cortar nunca una palabra. Junto a Volver piden lo
 * justo para dos por fila (`twoPerRow`, con lo que decide la cabecera); si no,
 * van en su propia fila. Con teclado, las flechas, Inicio y Fin cambian de
 * página (una sola pestaña entra con Tab, la elegida).
 */

export const PAGES: readonly { id: NotebookPage; label: string; icon: IconName }[] = [
  { id: 'today', label: 'Hoy', icon: 'calendario' },
  { id: 'facts', label: 'Mi ficha', icon: 'ficha' },
  { id: 'goals', label: 'Objetivos', icon: 'objetivos' },
  { id: 'notes', label: 'Notas', icon: 'lista' },
];

const GAP = 4;
/** Borde interior de la pista. */
const PAD = 4;
const ICON = 26;
const LABEL = 17;
/** Ancho de «Objetivos», la etiqueta más larga, con la letra del celular (medido en la hoja). */
const longest = (fontScale: number) => 84 * fontScale;
/** Lo mínimo para dos pestañas por fila (ícono arriba del nombre), con la pista. */
export const twoPerRow = (fontScale: number) => 2 * (longest(fontScale) + 16) + GAP + 2 * PAD;

/** Cuántas pestañas por fila y si el ícono va arriba del nombre o a su lado. */
function layoutFor(width: number, fontScale: number): { columns: number; stacked: boolean } {
  const label = longest(fontScale);
  const col = (n: number) => (width - GAP * (n - 1)) / n;
  if (col(4) >= label + 16) return { columns: 4, stacked: true };
  if (col(2) >= label + ICON + 34) return { columns: 2, stacked: false };
  if (col(2) >= label + 16) return { columns: 2, stacked: true };
  return { columns: 1, stacked: false };
}

const KEYS: Record<string, (i: number) => number> = {
  ArrowRight: (i) => (i + 1) % PAGES.length,
  ArrowDown: (i) => (i + 1) % PAGES.length,
  ArrowLeft: (i) => (i + PAGES.length - 1) % PAGES.length,
  ArrowUp: (i) => (i + PAGES.length - 1) % PAGES.length,
  Home: () => 0,
  End: () => PAGES.length - 1,
};

export function PageTabs({ page, onPage }: { page: NotebookPage; onPage: (page: NotebookPage) => void }) {
  const { fontScale } = useWindowDimensions();
  // Ancho útil dentro de la pista (sin su borde interior).
  const [width, setWidth] = useState(0);
  const tabs = useRef<(ViewInstance | null)[]>([]);
  const { columns, stacked } = width ? layoutFor(width, fontScale) : { columns: 2, stacked: false };
  const tabWidth = width ? Math.floor((width - GAP * (columns - 1)) / columns) : undefined;
  const current = Math.max(0, PAGES.findIndex((p) => p.id === page));

  const onKeyDown = (e: KeyDownEvent) => {
    const next = KEYS[e.nativeEvent.key];
    if (!next) return;
    e.preventDefault();
    const i = next(current);
    onPage(PAGES[i]!.id);
    moveFocus(tabs.current[i]);
  };

  return (
    <View
      role="tablist"
      aria-label="Páginas del cuaderno"
      onLayout={(e) => setWidth(Math.floor(e.nativeEvent.layout.width) - 2 * PAD)}
      style={[styles.list, { flexBasis: twoPerRow(fontScale) }]}
      onKeyDown={onKeyDown}
    >
      {PAGES.map((p, i) => {
        const on = i === current;
        return (
          <Pressable
            key={p.id}
            ref={(node) => {
              tabs.current[i] = node;
            }}
            role="tab"
            aria-selected={on}
            accessibilityState={{ selected: on }}
            accessibilityLabel={`${p.label}, página ${i + 1} de ${PAGES.length}`}
            tabIndex={on ? 0 : -1}
            onPress={() => onPage(p.id)}
            style={[styles.tab, { width: tabWidth }, stacked ? styles.stacked : styles.inline, on && styles.on]}
          >
            {/* Elegida: azul lleno con el ícono en blanco y dorado, y una barra dorada (no solo el color). */}
            <Icon name={p.icon} size={ICON} color={on ? colors.paper : colors.ink} />
            <Text style={[styles.label, on && styles.labelOn]}>{p.label}</Text>
            {on ? <View style={styles.mark} /> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  // Base para dos por fila junto a Volver; en su propia fila se encoge al ancho de la hoja.
  list: {
    flexGrow: 1,
    flexShrink: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: GAP,
    padding: PAD,
    borderRadius: radius.sm + PAD,
    backgroundColor: notebook.tabTrack,
  },
  tab: {
    minHeight: TOUCH_MIN,
    borderRadius: radius.md,
    backgroundColor: notebook.card,
    borderBottomWidth: 4,
    borderBottomColor: notebook.rule,
    alignItems: 'center',
    overflow: 'hidden',
  },
  inline: { flexDirection: 'row', gap: 8, paddingHorizontal: 10, paddingVertical: 6 },
  stacked: { justifyContent: 'center', paddingHorizontal: 4, paddingTop: 5, paddingBottom: 8 },
  on: { backgroundColor: colors.ink, borderBottomColor: '#050A1C' },
  label: { fontFamily: fonts.display, fontSize: LABEL, lineHeight: 22, color: colors.ink },
  labelOn: { color: colors.paper },
  mark: { position: 'absolute', left: 14, right: 14, bottom: 0, height: 4, borderTopLeftRadius: 3, borderTopRightRadius: 3, backgroundColor: notebook.gold },
});
