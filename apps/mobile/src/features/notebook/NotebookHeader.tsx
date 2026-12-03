import type { NotebookPage } from '@mundoazul/shared';
import { useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { colors, fonts, radius } from '../../theme';
import { Icon } from '../../ui/icons';
import { PressableScale } from '../../ui/motion';
import { notebook, TOUCH_MIN } from './notebook-tokens';
import { PageTabs, twoPerRow } from './PageTabs';

/*
 * La cabecera del cuaderno: Volver y las pestañas. Una sola decisión reparte la
 * fila: las pestañas van al lado de Volver solo si les queda lo justo para dos
 * por fila (la misma medida de PageTabs). Al lado, Volver es una baldosa del
 * alto de la fila; si no, las pestañas bajan a su propia fila y Volver pasa a
 * ser una píldora, que no gasta alto. La decisión sale del ancho de la fila y
 * del ancho de la palabra «Volver», que no cambian con la forma de Volver, así
 * que no oscila ni depende de cómo se llegó a ese tamaño.
 */

const GAP = 8;
const TILE_MIN = 68;
const TILE_PAD = 8;
const BORDER = 2;
/** Ancho de la baldosa de Volver para su nombre medido, como lo arma `styles.back`. */
const tileWidth = (label: number) => Math.max(TILE_MIN, label + 2 * (TILE_PAD + BORDER));

export function NotebookHeader({ page, onPage, onBack }: {
  page: NotebookPage;
  onPage: (page: NotebookPage) => void;
  onBack: () => void;
}) {
  const { fontScale } = useWindowDimensions();
  const [row, setRow] = useState(0);
  const [label, setLabel] = useState(0);
  // Sin medir todavía, la fila se reparte sola como siempre; medida, decide la regla.
  const measured = row > 0 && label > 0;
  // Un punto de holgura: PageTabs redondea su ancho hacia abajo.
  const beside = measured && row - tileWidth(label) - GAP >= twoPerRow(fontScale) + 1;
  const alone = measured && !beside;

  return (
    <View style={[styles.row, beside && styles.oneRow]} onLayout={(e) => setRow(e.nativeEvent.layout.width)}>
      <PressableScale accessibilityRole="button" accessibilityLabel="Volver" onPress={onBack} style={[styles.back, alone && styles.backAlone]}>
        <Icon name="atras" size={26} color={colors.azul} />
        <Text style={styles.backText} onLayout={(e) => setLabel(e.nativeEvent.layout.width)}>
          Volver
        </Text>
      </PressableScale>
      {/* Abajo no hace falta forzar el salto: la píldora es más ancha que la baldosa que ya no cabía. */}
      <PageTabs page={page} onPage={onPage} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
  oneRow: { flexWrap: 'nowrap' },
  // Volver al lado de las pestañas: la flecha sobre su nombre, del alto de la fila.
  back: {
    minHeight: TOUCH_MIN,
    minWidth: TILE_MIN,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingHorizontal: TILE_PAD,
    paddingVertical: 6,
    borderRadius: radius.sm,
    borderWidth: BORDER,
    borderColor: notebook.softRule,
    backgroundColor: colors.azulSuave,
  },
  // Volver solo en su fila: la flecha al lado.
  backAlone: { flexDirection: 'row', gap: 6, paddingHorizontal: 16, borderRadius: radius.pill },
  backText: { fontFamily: fonts.bold, fontSize: 17, lineHeight: 21, color: colors.azulHondo },
});
