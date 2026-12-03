import type { AvatarConfig } from '@mundoazul/shared';
import { useEffect, useRef, useState } from 'react';
import { AppState, Platform, StyleSheet, View } from 'react-native';
import type Svg from 'react-native-svg';
import type { CompanionPortraits } from '../../../modules/companion/types';
import { AvatarFace, type Expression } from '../../ui/AvatarFace';

/*
 * Retratos de tu personaje para la ventana sobre otras apps (solo Android): la
 * misma cara de AvatarFace, en cuatro gestos quietos, pasada a PNG de 192 px
 * en memoria. Se dibuja una vez por configuración, transparente, sin tocarse
 * ni leerse, y se desmonta al terminar (o si Android no responde a tiempo).
 * Si falló, lo intenta una sola vez más al volver a la app. No se guarda nada.
 */

type Pose = keyof CompanionPortraits;

const POSES: { pose: Pose; expression: Expression; mouthOpen: number }[] = [
  { pose: 'idle', expression: 'neutral', mouthOpen: 0 },
  { pose: 'listening', expression: 'feliz', mouthOpen: 0 },
  { pose: 'thinking', expression: 'pensando', mouthOpen: 0 },
  { pose: 'talking', expression: 'neutral', mouthOpen: 0.4 },
];

const PX = 192;
/** Lado en pantalla: basta con que Android lo dibuje; el PNG sale a PX igual. */
const SLOT = 8;
/** Mismo tope que el módulo nativo (un retrato pesa unos pocos KB). */
const MAX_BASE64 = 200_000;
/** Si Android no devuelve los cuatro a tiempo, se suelta todo sin publicar. */
const CAPTURE_MS = 5000;
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;
const DATA_URI = /^data:image\/png;base64,/;

/** Una tanda por avatar: medida, terminada, fallida y si ya usó su único reintento. */
const fresh = (key: string, retried = false) => ({ key, laidOut: false, done: false, failed: false, retried });

/**
 * Publica los cuatro retratos del mismo avatar, o null apenas cambia el avatar
 * o se desmonta. Una tanda vieja nunca se mezcla con la nueva.
 */
export function CompanionPortrait({ avatar, onReady }: { avatar: AvatarConfig; onReady: (portraits: CompanionPortraits | null) => void }) {
  const key = JSON.stringify(avatar);
  const report = useRef(onReady);
  report.current = onReady;
  const faces = useRef<Partial<Record<Pose, Svg | null>>>({});
  const [shot, setShot] = useState(() => fresh(key));
  if (shot.key !== key) setShot(fresh(key));
  const ready = shot.laidOut;
  const retry = shot.failed && !shot.retried;

  useEffect(() => {
    if (Platform.OS !== 'android' || !ready) return;
    let live = true;
    const taken: Partial<CompanionPortraits> = {};
    const finish = (portraits: CompanionPortraits | null) => {
      live = false;
      clearTimeout(timer);
      setShot((s) => (s.key === key ? { ...s, done: true, failed: !portraits } : s));
      if (portraits) report.current(portraits);
    };
    const timer = setTimeout(() => finish(null), CAPTURE_MS);
    const take = (pose: Pose, data: unknown) => {
      if (!live) return;
      const png = typeof data === 'string' ? data.replace(DATA_URI, '') : '';
      if (png.length > MAX_BASE64 || !BASE64.test(png)) return finish(null);
      taken[pose] = png;
      if (POSES.every((p) => taken[p.pose])) finish(taken as CompanionPortraits);
    };
    try {
      for (const { pose } of POSES) {
        const svg = faces.current[pose];
        if (!svg) throw new Error('portrait-missing');
        svg.toDataURL((data) => take(pose, data), { width: PX, height: PX });
      }
    } catch {
      finish(null);
    }
    return () => {
      live = false;
      clearTimeout(timer);
      report.current(null);
    };
  }, [key, ready]);

  // Un solo reintento por avatar, al volver a la app; nunca en bucle.
  useEffect(() => {
    if (!retry) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') setShot((s) => (s.key === key && s.failed && !s.retried ? fresh(key, true) : s));
    });
    return () => sub.remove();
  }, [key, retry]);

  if (Platform.OS !== 'android' || shot.done) return null;
  return (
    <View
      key={key}
      style={styles.stage}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      onLayout={() => setShot((s) => (s.key === key && !s.laidOut ? { ...s, laidOut: true } : s))}
    >
      {POSES.map((p) => (
        <AvatarFace
          key={p.pose}
          config={avatar}
          size={SLOT}
          expression={p.expression}
          mouthOpen={p.mouthOpen}
          svgRef={(svg) => {
            faces.current[p.pose] = svg;
          }}
        />
      ))}
    </View>
  );
}

// Dentro de la pantalla (fuera de ella Android no lo dibuja) pero invisible y sin ocupar lugar.
const styles = StyleSheet.create({
  stage: { position: 'absolute', left: 0, top: 0, flexDirection: 'row', opacity: 0 },
});
