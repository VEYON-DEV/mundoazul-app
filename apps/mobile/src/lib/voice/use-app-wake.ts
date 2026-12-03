import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { companionNative } from '../../../modules/companion';
import type { AppWakeState } from '../../../modules/companion/types';

/**
 * «hola», «oye» o «hey» dentro de MundoAzul en Android, con Acompañarme apagado: el lector local del celular
 * (sin internet hasta el llamado). [enabled]: preferencia, permiso y app delante; [idle]: en calma (mientras
 * tu personaje habla, escucha o piensa queda en pausa, así su propia voz no lo llama). Al llamarlo entrega su
 * número para que el turno reciba lo dicho junto al «hola».
 */
export function useAppWake(enabled: boolean, idle: boolean, onWake: (wake: number) => void) {
  const port = Platform.OS === 'android' && companionNative?.configureAppWake ? companionNative : null;
  // Si está escuchando lo dicen sus eventos; la respuesta al configurar solo dice si este celular lo trae.
  const [state, setState] = useState<AppWakeState | null>(null);
  const [supported, setSupported] = useState(false);
  const wake = useRef(onWake);
  wake.current = onWake;
  useEffect(() => {
    if (!port) return;
    const subscription = port.addListener('onAppWake', (event) => {
      setState(event); setSupported(event.supported === true);
      if (event.action === 'wake' && Number.isSafeInteger(event.wake)) wake.current(event.wake);
    });
    return () => { subscription.remove(); void port.configureAppWake?.(false, 'busy').catch(() => {}); };
  }, [port]);
  useEffect(() => {
    if (!port) return;
    let current = true;
    void port.configureAppWake?.(enabled, idle ? 'idle' : 'busy').then((value) => { if (current) setSupported(value.supported === true); }).catch(() => {});
    return () => { current = false; };
  }, [port, enabled, idle]);
  return { supported, listening: enabled && state?.listening === true };
}
