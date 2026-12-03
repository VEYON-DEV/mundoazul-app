import { VOICE_PERSONAS } from '@mundoazul/shared';
import { Linking, Platform, StyleSheet, Text, View } from 'react-native';
import type { VoicePersona, VoiceSpeed } from '../../lib/voice/prefs';
import { space, type } from '../../theme';
import { BigButton, Notice } from '../../ui/kit';
import { Choices, SwitchRow } from './account-controls';
import type { AccountRoomController } from './use-account-room';

/*
 * Los tres ajustes del rincón de la voz (la radio, el reloj y la campana).
 * Cada uno muestra solo lo suyo; guardar y hacer sonar la muestra lo decide
 * useAccountRoom, nunca la vista.
 */

const PERSONAS = (Object.keys(VOICE_PERSONAS) as VoicePersona[]).map((id) => ({ id, label: VOICE_PERSONAS[id] }));
const SPEEDS: { id: VoiceSpeed; label: string }[] = [
  { id: 'lenta', label: 'Lenta' },
  { id: 'normal', label: 'Normal' },
  { id: 'rapida', label: 'Rápida' },
];

export function VoiceBody({ room }: { room: AccountRoomController }) {
  const { prefs } = room;
  return (
    <View style={styles.body}>
      <SwitchRow label="Tu personaje habla" on={prefs.enabled} onPress={() => room.setEnabled(!prefs.enabled)} />
      {prefs.enabled ? (
        <>
          <Choices label="Cuál voz" options={PERSONAS} value={prefs.voice} onChange={room.setPersona} />
          <BigButton label="Escuchar ejemplo" icon="escuchar" kind="soft" onPress={room.sample} />
          <Text style={styles.note}>Si la voz de internet no está disponible, el celular puede sonar distinto.</Text>
        </>
      ) : (
        <Text style={type.bodyMuted}>Ahora no habla en voz alta. Lo que dice aparece igual en su globo.</Text>
      )}
    </View>
  );
}

export function SpeedBody({ room }: { room: AccountRoomController }) {
  return (
    <View style={styles.body}>
      <Choices label="Qué tan rápido habla" options={SPEEDS} value={room.prefs.speed} onChange={room.setSpeed} />
      {room.prefs.enabled ? (
        <Text style={type.bodyMuted}>Al elegir, te dice una frase a esa velocidad.</Text>
      ) : (
        <NeedsVoice room={room} />
      )}
    </View>
  );
}

/*
 * En Android se le llama con «hola», «oye» o «hey» (solo o seguido del pedido): lo reconoce
 * el celular sin internet, con un modelo que trae la app, dentro de MundoAzul y mientras tu
 * personaje te acompaña en otras apps porque tú lo iniciaste, con el celular
 * desbloqueado. Con MundoAzul detrás y sin acompañarte no escucha; no hay voz que bajar.
 */
const ANDROID = Platform.OS === 'android';
const WAKE_COPY = ANDROID
  ? {
      missing: 'Este celular no trae el «hola». Toca el micrófono o a tu personaje para hablarle.',
      reader: 'Con el lector de pantalla activo, el «hola» queda en pausa. Toca el micrófono para hablarle.',
      label: 'Llamarlo con «hola»',
      hint: 'Di «hola», «oye» o «hey» y lo que necesitas.',
      when: 'Funciona sin internet, aquí en MundoAzul y mientras tu personaje te acompaña en otras apps. Mientras te habla, espera a que termine.',
    }
  : {
      missing: 'Este celular aún no puede escuchar «Hey»: falta la voz en español sin conexión en sus ajustes de voz.',
      reader: 'Con el lector de pantalla activo, «Hey» queda en pausa. Toca el micrófono para hablarle.',
      label: 'Llamarlo con «Hey»',
      hint: 'Di «Hey» y luego lo que necesitas.',
      when: null,
    };

export function WakeBody({ room }: { room: AccountRoomController }) {
  const { prefs, voice } = room;
  if (!prefs.enabled) return <NeedsVoice room={room} />;
  if (!voice.wakeSupported) {
    return (
      <View style={styles.body}>
        <Notice tone="info" text={WAKE_COPY.missing} />
        {ANDROID ? null : <Text style={type.bodyMuted}>Mientras tanto, toca el micrófono para hablarle.</Text>}
      </View>
    );
  }
  // Con lector, la frase queda en pausa: no se muestra un «Sí» que no funciona, y la elección se guarda.
  if (voice.screenReaderEnabled) {
    return (
      <View style={styles.body}>
        <Notice tone="info" text={WAKE_COPY.reader} />
        {prefs.wakeWord ? <Text style={type.bodyMuted}>Tu elección queda guardada para cuando apagues el lector.</Text> : null}
      </View>
    );
  }
  const on = prefs.wakeWord && voice.micPermission === 'granted';
  return (
    <View style={styles.body}>
      <SwitchRow label={WAKE_COPY.label} hint={WAKE_COPY.hint} on={on} onPress={() => void room.setWake(!on)} />
      {WAKE_COPY.when ? <Text style={type.bodyMuted}>{WAKE_COPY.when}</Text> : null}
      {/* Si negó el micrófono, la frase se guarda apagada: este es el camino para recuperarla. */}
      {voice.micPermission === 'denied' ? (
        <>
          <Notice tone="info" text="Para escucharte, permite el micrófono en los ajustes del celular." />
          <BigButton label="Abrir ajustes" kind="soft" onPress={() => void Linking.openSettings()} />
        </>
      ) : null}
    </View>
  );
}

/** Velocidad y la frase para llamarlo dependen de que tu personaje hable: lleva directo a encenderlo. */
function NeedsVoice({ room }: { room: AccountRoomController }) {
  return (
    <View style={styles.body}>
      <Text style={type.bodyMuted}>Primero enciende la voz de tu personaje.</Text>
      <BigButton label="Ir a Voz" icon="escuchar" kind="soft" onPress={() => room.select('voz')} />
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: space.sm },
  note: { ...type.bodyMuted, fontSize: 15, lineHeight: 20 },
});
