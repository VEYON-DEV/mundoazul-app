import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { useVoice, useVoiceCommands, type VoiceCommand } from '../../lib/voice';
import { getVoicePrefs, setVoicePrefs, useVoicePrefs } from '../../lib/voice/prefs';
import { accountExplanation, accountSpot, type AccountSpot } from './account-model';
import { createAccountVoiceActions } from './account-voice-actions';

const explanation = (spot: AccountSpot) => accountExplanation(spot, Platform.OS === 'android');
// En Android se le llama con «hola», «oye» o «hey»; las órdenes con «Hola MundoAzul» siguen valiendo, sin mostrarlas.
const WAKE = Platform.OS === 'android'
  ? {
      on: { label: 'Activar hola', phrases: ['activar hola', 'activar el hola', 'activar hola mundo azul', 'activar hola mundoazul', 'activar hey'] },
      off: { label: 'Desactivar hola', phrases: ['desactivar hola', 'desactivar el hola', 'apagar el hola', 'desactivar hola mundo azul', 'desactivar hola mundoazul', 'desactivar hey', 'apagar hey'] },
    }
  : {
      on: { label: 'Activar Hey', phrases: ['activar hey'] },
      off: { label: 'Desactivar Hey', phrases: ['desactivar hey', 'apagar hey'] },
    };

export function useAccountRoom(screen: 'cuenta' | 'voz') {
  const entrySpot = (value: unknown): AccountSpot => {
    const spot = accountSpot(value);
    if (screen === 'voz') return spot === 'ritmo' || spot === 'hey' ? spot : 'voz';
    return spot === 'ayuda' || spot === 'salir' ? spot : 'datos';
  };
  const params = useLocalSearchParams<{ spot?: string; visit?: string }>();
  const [spot, setSpot] = useState<AccountSpot>(() => entrySpot(params.spot));
  const consumedVisit = useRef(params.visit);
  const prefs = useVoicePrefs();
  const voice = useVoice();
  const focused = useRef(false);
  const live = useRef({ voice, spot });
  live.current = { voice, spot };
  const generation = useRef(0);
  const actions = useMemo(() => createAccountVoiceActions({
    current: () => focused.current,
    enabled: () => getVoicePrefs().enabled,
    patch: setVoicePrefs,
    voice: {
      speak: (text, options) => live.current.voice.speak(text, options),
      stop: () => live.current.voice.stop(),
      requestMic: async () => {
        const id = generation.current;
        const granted = await live.current.voice.requestMic();
        return id === generation.current && granted;
      },
    },
  }), []);

  const select = useCallback((next: AccountSpot) => {
    if (!focused.current) return;
    live.current.voice.stop();
    setSpot(next);
    // El toque/orden ya pidió esta explicación. Con lector, la anuncia su semántica.
    live.current.voice.speak(explanation(next), { explicit: !live.current.voice.screenReaderEnabled });
  }, []);

  useFocusEffect(useCallback(() => {
    focused.current = true;
    const next = accountSpot(live.current.spot);
    if (next !== live.current.spot) setSpot(next);
    if (next !== 'inicio') live.current.voice.speak(explanation(next));
    return () => {
      focused.current = false;
      generation.current += 1;
      actions.invalidate();
      live.current.voice.stop();
    };
  }, [actions]));

  useEffect(() => {
    if (params.visit && params.visit !== consumedVisit.current && focused.current) {
      consumedVisit.current = params.visit;
      select(entrySpot(params.spot));
    }
  }, [params.visit, params.spot, select]);

  const explain = useCallback(() => {
    if (focused.current) {
      live.current.voice.stop();
      const L=live.current;
      L.voice.speak(explanation(L.spot), { explicit: true });
    }
  }, []);

  const commands = useMemo<VoiceCommand[]>(() => [
    { phrases: ['volver a la casa', 'volver a ajustes', 'volver', 'atras'], label: 'Volver', run: () => { if (router.canGoBack()) router.back(); else router.replace('/yo'); } },
    { phrases: ['explicame', 'explicamelo', 'que es esto'], label: 'Explicar este ajuste', run: explain },
    { phrases: ['voz masculina'], label: 'Voz masculina', run: () => actions.setPersona('masculina') },
    { phrases: ['voz femenina'], label: 'Voz femenina', run: () => actions.setPersona('femenina') },
    { phrases: ['voz actual', 'voz predeterminada'], label: 'Voz actual', run: () => actions.setPersona('predeterminada') },
    { phrases: ['habla mas despacio', 'habla mas lento', 'velocidad lenta'], label: 'Hablar despacio', run: () => actions.setSpeed('lenta') },
    { phrases: ['velocidad normal', 'ritmo normal'], label: 'Ritmo normal', run: () => actions.setSpeed('normal') },
    { phrases: ['habla mas rapido', 'velocidad rapida'], label: 'Hablar rápido', run: () => actions.setSpeed('rapida') },
    { phrases: ['activar voz', 'enciende tu voz'], label: 'Activar voz', run: () => actions.setEnabled(true) },
    { phrases: ['apagar voz', 'apaga tu voz'], label: 'Apagar voz', run: () => actions.setEnabled(false) },
    { ...WAKE.on, run: () => { void actions.setWake(true); } },
    { ...WAKE.off, run: () => { void actions.setWake(false); } },
    { phrases: ['escuchar ejemplo', 'escuchar muestra', 'prueba de voz'], label: 'Escuchar ejemplo', run: actions.sample },
  ], [actions, explain]);
  useVoiceCommands((screen === 'cuenta' ? commands.slice(0, 2) : commands).map((command) => ({ ...command, accepts: (text) => !/\bno\b/.test(text) })));

  return { spot, select, prefs, voice, ...actions };
}
export type AccountRoomController = ReturnType<typeof useAccountRoom>;
