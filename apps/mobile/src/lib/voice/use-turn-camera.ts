import { useCallback, useEffect, useRef, useState } from 'react';
import { startTurnCamera, type CaptureCameraFrame, type PendingTurnCamera } from './turn-camera';

interface Registration {
  capture: CaptureCameraFrame;
  pending?: PendingTurnCamera;
}

export function useTurnCamera(canCapture: boolean) {
  const active = useRef<Registration | null>(null);
  const [camaraActiva, setCamaraActiva] = useState(false);
  const registrarCamara = useCallback((capture: CaptureCameraFrame) => {
    active.current?.pending?.discard();
    const registration: Registration = { capture };
    active.current = registration;
    setCamaraActiva(true);
    return () => {
      registration.pending?.discard();
      if (active.current !== registration) return;
      active.current = null;
      setCamaraActiva(false);
    };
  }, []);
  const startCameraCapture = useCallback(() => {
    const registration = active.current;
    if (!canCapture || !registration) return;
    registration.pending?.discard();
    registration.pending = startTurnCamera(registration.capture);
    return registration.pending;
  }, [canCapture]);
  useEffect(() => () => { active.current?.pending?.discard(); }, []);
  return { camaraActiva, registrarCamara, startCameraCapture };
}
