import { Linking } from 'react-native';
import type { AssistantState } from '../../lib/voice/assistant-state';
import { useVoice, useVoiceTranscript } from '../../lib/voice/context';
import { openAssistantCamera } from '../../lib/voice/navigation-runtime';

export function useHablarModelo(state: AssistantState) {
  const voice = useVoice();
  const transcript = useVoiceTranscript();
  return {
    fase: state.phase,
    escuchando: voice.listening || voice.preparing || state.phase === 'listening',
    preparando: voice.preparing,
    transcripcion: transcript || state.heard,
    respuesta: state.reply,
    hablar: voice.listen,
    escribir: voice.write,
    // Cierra Hablar y abre la cámara: lo que preguntes ahí, tu personaje lo puede mirar.
    // Solo si el servidor ya puede recibir la foto.
    mostrarCamara: voice.camaraDisponible
      ? () => {
          voice.cancelListening();
          openAssistantCamera();
        }
      : undefined,
    terminar: voice.cancelListening,
    escucharRespuesta: voice.enabled && state.finished && state.reply ? () => void voice.speak(state.reply, { explicit: true }) : undefined,
    abrirAjustes: state.phase === 'error' && voice.micPermission === 'denied' ? () => void Linking.openSettings() : undefined,
  };
}
export type HablarProps = ReturnType<typeof useHablarModelo>;
