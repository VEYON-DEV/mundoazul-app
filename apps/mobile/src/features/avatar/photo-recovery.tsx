import type { AvatarConfig } from '@mundoazul/shared';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { space, type } from '../../theme';
import { AvatarFace } from '../../ui/AvatarFace';
import { BigButton, Screen } from '../../ui/kit';

/**
 * Un borrador de fotos que parte de una versión guardada anterior: se miran
 * lado a lado antes de seguir. Solo este toque consciente cambia la base del
 * borrador; nunca un refresco de fondo.
 */
export function SavedVersusDraft({ saved, draft, onReviewed, onClose }: { saved: AvatarConfig; draft: AvatarConfig; onReviewed: () => void; onClose: () => void }) {
  const { width } = useWindowDimensions();
  const size = Math.min(180, (Math.min(width, 520) - 48) / 2);
  return (
    <Screen
      footer={
        <>
          <BigButton label="Ya lo vi: sigo con mis piezas" icon="check" onPress={onReviewed} />
          <BigButton label="Volver" kind="soft" icon="atras" onPress={onClose} />
        </>
      }
    >
      <Text style={type.title} accessibilityRole="header">
        Tu personaje guardado cambió
      </Text>
      <Text style={type.body}>
        Después de empezar este borrador se guardó otra versión de tu personaje. Míralas lado a lado. Si sigues con tus piezas, se guardan sobre la versión de ahora solo cuando tocas Guardar.
      </Text>
      <View style={styles.row}>
        <Side label="Guardado ahora" config={saved} size={size} />
        <Side label="Tu borrador" config={draft} size={size} />
      </View>
    </Screen>
  );
}

function Side({ label, config, size }: { label: string; config: AvatarConfig; size: number }) {
  return (
    <View style={styles.side} accessible accessibilityLabel={label}>
      <AvatarFace config={config} size={size} />
      <Text style={[type.label, styles.label]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'center', gap: space.sm },
  side: { alignItems: 'center', gap: 6, flex: 1 },
  label: { textAlign: 'center', fontSize: 17 },
});
