import type { VoiceApi } from '../../lib/voice/context';
import type { VoicePrefs, VoiceSpeed, VoicePersona } from '../../lib/voice/prefs';

type Ports = {
  current: () => boolean;
  enabled: () => boolean;
  patch: (patch: Partial<VoicePrefs>) => void;
  voice: Pick<VoiceApi, 'speak' | 'stop' | 'requestMic'>;
};

/** La vista y los comandos comparten acciones; los permisos tardíos no cambian otra pantalla. */
export function createAccountVoiceActions(p: Ports) {
  let permissionRequest = 0;
  const sample = () => {
    if (p.current() && p.enabled()) p.voice.speak('Hola. Así va a sonar mi voz cuando estemos juntos.', { explicit: true });
  };
  return {
    invalidate() { permissionRequest += 1; },
    sample,
    setEnabled(enabled: boolean) {
      if (!p.current()) return;
      p.patch({ enabled });
      if (enabled) p.voice.speak('Listo. Ya puedo hablar contigo.', { explicit: true });
      else p.voice.stop();
    },
    setSpeed(speed: VoiceSpeed) {
      if (!p.current()) return;
      p.voice.stop();
      p.patch({ speed });
      sample();
    },
    setPersona(voice: VoicePersona) {
      if (!p.current()) return;
      p.voice.stop();
      p.patch({ voice });
      sample();
    },
    async setWake(enabled: boolean) {
      const request = ++permissionRequest;
      if (!p.current()) return;
      if (!enabled) { p.patch({ wakeWord: false }); return; }
      let granted = false;
      try { granted = await p.voice.requestMic(); } catch { /* El permiso queda apagado. */ }
      if (!p.current() || request !== permissionRequest) return;
      p.patch({ wakeWord: granted });
      if (granted) p.voice.speak('Listo. Cuando me necesites, llámame.', { explicit: true });
    },
  };
}
