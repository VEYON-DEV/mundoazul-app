import { useRef, useState } from 'react';
import type { ActivityProps, ActivityResult } from '../types';

export function useEntrega(onComplete: ActivityProps['onComplete']) {
  const busy = useRef(false);
  const saved = useRef(false);
  const [guardando, setGuardando] = useState(false);
  const [errorGuardado, setErrorGuardado] = useState(false);
  const guardar = async (result: ActivityResult, alGuardar?: () => void) => {
    if (busy.current || saved.current) return;
    busy.current = true;
    setGuardando(true);
    setErrorGuardado(false);
    try {
      if (await onComplete(result) === false) setErrorGuardado(true);
      else {
        saved.current = true;
        alGuardar?.();
      }
    } catch {
      setErrorGuardado(true);
    } finally {
      busy.current = false;
      setGuardando(false);
    }
  };
  return {
    guardando, errorGuardado, guardar,
    bloqueada: () => busy.current || saved.current,
    limpiarError: () => setErrorGuardado(false),
  };
}
