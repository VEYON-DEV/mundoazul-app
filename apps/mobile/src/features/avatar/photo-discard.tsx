import { useState } from 'react';
import { Text, View } from 'react-native';
import { colors, radius, type } from '../../theme';
import { BigButton } from '../../ui/kit';

/**
 * Descartar es distinto de cancelar: borra la propuesta de fotos y vuelve a tu
 * personaje guardado. Por eso se pide dos veces, aquí mismo, sin ventanas.
 */
export function DiscardProposal({ busy, onDiscard }: { busy: boolean; onDiscard: () => void }) {
  const [asking, setAsking] = useState(false);
  if (!asking) return <BigButton label="Descartar esta propuesta" kind="ghost" icon="borrar" disabled={busy} onPress={() => setAsking(true)} />;
  return (
    <View style={{ gap: 8, padding: 12, borderRadius: radius.md, backgroundColor: colors.errorSoft }} accessibilityLiveRegion="polite">
      <Text style={type.label}>¿Descartar esta propuesta? Se borran sus piezas y vuelves a tu personaje guardado.</Text>
      <BigButton label="Sí, descartar" kind="danger" icon="borrar" loading={busy} onPress={onDiscard} />
      <BigButton label="No, conservarla" kind="soft" disabled={busy} onPress={() => setAsking(false)} />
    </View>
  );
}
