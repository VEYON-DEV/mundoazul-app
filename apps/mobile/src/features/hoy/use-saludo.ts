import { useFocusEffect, useIsFocused } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useForeground } from '../../lib/use-foreground';
import { lineToSay } from '../../lib/home-arrival-speech';
import { useVoice } from '../../lib/voice/context';
import { useHomeArrival } from '../account/use-home-arrival';

export function useSaludoDeLlegada(line: string, mensaje?: string | null) {
  const focused = useIsFocused();
  const foreground = useForeground();
  const voice = useVoice();
  const { speak, interacting, speaking } = voice;
  const { enter, leave, ownerKey, view } = useHomeArrival(focused, voice);
  const { pending, caption, sceneReady, presented } = view;
  const [answered, setAnswered] = useState(false);
  const said = useRef<string | null>(null);
  const greeted = useRef(false);

  useFocusEffect(useCallback(() => {
    let active = true;
    setAnswered(false);
    said.current = null;
    greeted.current = false;
    void enter().then(() => { if (active) setAnswered(true); });
    return () => { active = false; leave(); };
  }, [enter, leave, ownerKey]));

  // El texto de Hoy puede aparecer aunque la GPU no admita la escena.
  useEffect(() => {
    if (focused && pending) sceneReady();
  }, [focused, pending, sceneReady]);

  useEffect(() => {
    if (mensaje || !focused || !caption) return;
    const timer = setTimeout(presented, 300);
    return () => clearTimeout(timer);
  }, [focused, caption, presented, mensaje]);

  const says = mensaje ?? caption ?? line;
  useEffect(() => {
    if (caption) greeted.current = true;
    if (mensaje || !focused || !foreground || interacting || speaking) return;
    if (!caption && greeted.current) {
      greeted.current = false;
      said.current = line;
    }
    const text = lineToSay({ visible: focused, inside: false, answered, pending, caption, says, said: said.current });
    if (text === null) return;
    said.current = text;
    void speak(text);
  }, [focused, foreground, interacting, speaking, answered, pending, caption, line, says, speak, mensaje]);

  return says;
}
