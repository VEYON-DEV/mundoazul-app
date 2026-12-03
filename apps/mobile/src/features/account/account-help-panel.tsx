import { StyleSheet, Text, View } from 'react-native';
import { CompanionControls } from '../../lib/voice/CompanionControls';
import { colors, space, type } from '../../theme';
import { Icon } from '../../ui/icons';
import { BigButton, Notice } from '../../ui/kit';
import type { AccountRoomController } from './use-account-room';

const READER_ON = 'Con el lector de pantalla, toca el micrófono para hablarle.';

/**
 * La ventana de ayuda: escribirle en vez de hablar y que te acompañe en otras
 * apps, con su único botón a la vista (sin desplegar nada). Ya encendido va
 * primero, para que Detener se vea sin desplazar.
 */
export function HelpBody({ room }: { room: AccountRoomController }) {
  const { voice, prefs } = room;
  const companion = voice.companion;
  const write = <BigButton label="Escribirle" icon="lista" kind="soft" hint="Abre la tarjeta de tu personaje para escribirle. También puedes mantener presionado el micrófono." onPress={voice.write} />;
  return (
    <View style={styles.body}>
      {companion.active ? null : write}
      {companion.supported && prefs.enabled ? (
        <View style={[styles.companion, companion.active && styles.first]}>
          <View style={styles.title}>
            <Icon name="portal" size={28} color={colors.azul} fill={colors.azulSuave} />
            <Text style={[type.label, styles.grow]} accessibilityRole="header">Acompañarme en otras apps</Text>
          </View>
          <CompanionControls controls={companion} />
        </View>
      ) : null}
      {companion.active ? write : null}
      {voice.screenReaderEnabled ? <Notice tone="info" text={READER_ON} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: space.sm },
  companion: { gap: space.sm, borderTopWidth: 2, borderTopColor: colors.line, paddingTop: space.sm },
  title: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  first: { borderTopWidth: 0, paddingTop: 0 },
  grow: { flex: 1 },
});
