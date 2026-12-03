import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { CompanionControls as Controls } from '../../../modules/companion/types';
import { colors, radius, space, type } from '../../theme';
import { Icon, type IconName } from '../../ui/icons';
import { BigButton, Notice } from '../../ui/kit';
import { useForeground } from '../use-foreground';

interface Line {
  icon: IconName;
  text: string;
}

/** Qué hace, antes de pedir nada. */
const STEPS: Line[] = [
  { icon: 'portal', text: 'Flota sobre otras apps y te guía paso a paso.' },
  { icon: 'mano', text: 'No toca nada por ti: cada paso lo haces tú.' },
];

/** Lo que hace la guía en la pantalla, dicho antes de abrir Accesibilidad (nunca después). */
const DISCLOSURE: Line[] = [
  { icon: 'ojo', text: 'Cuando le hablas, o al salir de MundoAzul para darte el primer paso, mira tu pantalla en ese momento y la envía al asistente de inteligencia artificial para responderte y marcarte dónde tocar.' },
  { icon: 'candado', text: 'No es video y no se guarda. Las contraseñas quedan tapadas. Puede abrir la app que le pidas, pero no toca, no escribe ni envía nada.' },
];
const RESTRICTED = 'Si aparece bloqueada: en Ajustes › Apps › MundoAzul toca ⋮ y «Permitir ajustes restringidos».';

/** Cómo está el «hola» ahora; sin línea cuando está apagado (los nombres internos nunca se muestran). */
const WAKE: Record<string, string> = {
  preparing: 'Preparando el «hola»…',
  paused: 'El «hola» está en pausa. Tócalo para hablarle.',
  unavailable: 'No pude encender el «hola». Tócalo para hablarle.',
  model_missing: 'Este celular no trae el «hola». Tócalo para hablarle.',
};
const LISTENING = 'Atento a «hola», «oye» o «hey», sin internet.';

/** Lo que de verdad puede hacer la guía en la pantalla: nunca «Encendida» si no puede mirar. */
const SCREEN_ISSUES: Record<string, string> = {
  unsupported_android: 'Este celular no le deja mirar la pantalla: hace falta Android 11 o más nuevo. Te guío con la voz.',
  screenshot_not_allowed: 'Android no le deja mirar la pantalla. En Accesibilidad, apaga y vuelve a encender «Guía de MundoAzul».',
  secure_window: 'La última vez, esa app no dejó mirar su pantalla (pasa con bancos y pagos). Ahí te guío con la voz.',
  magnification: 'La última vez estaba activa la lupa del celular. Quítala y vuelve a hablarle.',
};
const SCREEN_FAILED = 'La última vez no alcanzó a mirar tu pantalla. Vuelve a hablarle y lo intenta otra vez.';

type Waiting = 'overlay' | 'screen' | null;

/**
 * Acompañarme en otras apps (Android). Un solo botón recorre lo que falte, un
 * permiso a la vez: mostrarse sobre otras apps, la guía en la pantalla (se lee
 * antes de abrir Accesibilidad y se puede saltar), micrófono, notificaciones e
 * iniciar. Al volver de Ajustes sigue solo con el paso siguiente. Ya encendido:
 * Detener grande primero, Ocultar y la guía en la pantalla (encendida por defecto).
 */
export function CompanionControls({ controls: c }: { controls: Controls }) {
  const foreground = useForeground();
  const [waiting, setWaiting] = useState<Waiting>(null);
  const [reading, setReading] = useState(false);
  const left = useRef(false);
  const canAskScreen = Boolean(c.openObservationSettings) && !c.screenAllowed;

  const next = (skipScreen = false) => {
    setReading(false);
    if (!c.overlayAllowed) { left.current = false; setWaiting('overlay'); c.openSettings(); return; }
    if (canAskScreen && !skipScreen) { setReading(true); return; }
    setWaiting(null); c.start();
  };
  const openScreenSettings = () => { left.current = false; setReading(false); setWaiting('screen'); c.openObservationSettings?.(); };

  // De vuelta de Ajustes: el paso siguiente, sin otro toque. Sin el permiso de mostrarse, no sigue.
  useEffect(() => {
    if (!waiting) return;
    if (!foreground) { left.current = true; return; }
    if (!left.current) return;
    if (waiting === 'overlay' && !c.overlayAllowed) return;
    setWaiting(null);
    if (c.active) return;
    if (waiting === 'overlay' && canAskScreen) setReading(true);
    else c.start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [foreground, waiting, c.overlayAllowed, c.screenAllowed, c.active]);

  if (!c.supported) return null;
  return (
    <View style={styles.block}>
      {c.message ? <Notice tone="info" text={c.message} /> : null}
      {c.active ? <Running c={c} onAskScreen={() => setReading(true)} reading={reading} />
        : reading ? null : <Start c={c} waiting={waiting} onPress={() => next()} />}
      {reading ? <ScreenDisclosure onAccept={openScreenSettings} onSkip={() => (c.active ? setReading(false) : next(true))} /> : null}
      {c.active ? null : <AssistantChoice c={c} />}
    </View>
  );
}

function Start({ c, waiting, onPress }: { c: Controls; waiting: Waiting; onPress: () => void }) {
  return (
    <>
      <Lines lines={STEPS} />
      <BigButton
        label={c.portraitReady ? 'Acompañarme' : 'Preparando tu personaje'}
        hint="Te pide lo que falte, una cosa a la vez"
        disabled={!c.portraitReady}
        loading={c.starting}
        onPress={onPress}
      />
      {waiting === 'overlay' && !c.overlayAllowed ? <Text style={type.bodyMuted}>En Ajustes, activa MundoAzul y vuelve aquí.</Text> : null}
    </>
  );
}

function ScreenDisclosure({ onAccept, onSkip }: { onAccept: () => void; onSkip: () => void }) {
  return (
    <View style={styles.section}>
      <Text style={type.label} accessibilityRole="header">Para marcarte dónde tocar</Text>
      <Lines lines={DISCLOSURE} />
      <BigButton label="Entiendo, abrir Ajustes" hint="Activa «Guía de MundoAzul» y vuelve aquí" onPress={onAccept} />
      <Text style={type.bodyMuted}>{RESTRICTED}</Text>
      <BigButton label="Ahora no" kind="ghost" hint="Te guía solo con la voz" onPress={onSkip} />
    </View>
  );
}

/** Ya acompaña: Detener siempre a la vista; Ocultar no lo detiene. */
function Running({ c, onAskScreen, reading }: { c: Controls; onAskScreen: () => void; reading: boolean }) {
  const wake = c.wakeListening ? LISTENING : WAKE[c.wakeReason ?? ''];
  return (
    <>
      <BigButton label="Detener" kind="danger" icon="cerrar" hint="Quita a tu personaje de las otras apps y deja de escuchar" onPress={c.stop} />
      {c.hidden ? (
        <Notice tone="info" text="Está oculto. Para verlo, toca Mostrar en la notificación." />
      ) : c.hide ? (
        <BigButton label="Ocultar un rato" kind="soft" icon="ojo" hint="Lo vuelves a ver desde la notificación" onPress={c.hide} />
      ) : null}
      {wake ? <Lines lines={[{ icon: 'escuchar', text: wake }]} /> : null}
      {c.openObservationSettings && !reading ? (
        <View style={styles.section}>
          <Text style={type.label} accessibilityRole="header">Guía en la pantalla</Text>
          {c.screenAllowed ? (
            <ScreenState c={c} />
          ) : (
            <>
              <Text style={type.bodyMuted}>Apagada: te guío con la voz.</Text>
              <BigButton label="Que vea mi pantalla" kind="soft" icon="ojo" onPress={onAskScreen} />
            </>
          )}
        </View>
      ) : null}
    </>
  );
}

/** Encendida solo si puede mirar; si no, por qué y qué hacer. */
function ScreenState({ c }: { c: Controls }) {
  const issue = c.screenEnabled && c.screenIssue ? SCREEN_ISSUES[c.screenIssue] ?? SCREEN_FAILED : null;
  const never = c.screenIssue === 'unsupported_android';
  return (
    <>
      <Text style={type.bodyMuted}>{issue ?? (c.screenEnabled ? 'Encendida: mira la pantalla cuando le hablas.' : 'Apagada: te guío con la voz.')}</Text>
      {c.screenEnabled && c.screenIssue === 'screenshot_not_allowed' ? (
        <BigButton label="Abrir Accesibilidad" kind="soft" icon="ojo" onPress={() => c.openObservationSettings?.()} />
      ) : null}
      {never ? null : <BigButton label={c.screenEnabled ? 'Apagar' : 'Encender'} kind="soft" icon="ojo" onPress={() => c.setScreenEnabled?.(!c.screenEnabled)} />}
    </>
  );
}

/** El gesto de asistente del celular abre MundoAzul solo si la persona lo elige en Ajustes; no escucha por su cuenta. */
function AssistantChoice({ c }: { c: Controls }) {
  if (!c.openAssistantSettings) return null;
  return (
    <View style={styles.section}>
      <Text style={type.label} accessibilityRole="header">Asistente del celular</Text>
      <Text style={type.bodyMuted}>{c.assistantSelected ? 'MundoAzul es tu asistente: el gesto de asistente lo abre.' : 'Elige MundoAzul en Ajustes.'}</Text>
      <BigButton label={c.assistantSelected ? 'Cambiar en Ajustes' : 'Elegir en Ajustes'} kind="ghost" onPress={c.openAssistantSettings} />
    </View>
  );
}

function Lines({ lines }: { lines: Line[] }) {
  return (
    <>
      {lines.map((s) => (
        <View key={s.text} style={styles.step}>
          <Icon name={s.icon} size={28} color={colors.azul} fill={colors.azulSuave} />
          <Text style={[type.body, styles.stepText]}>{s.text}</Text>
        </View>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  block: { gap: space.sm },
  section: { gap: space.sm, paddingTop: space.sm, borderTopWidth: 2, borderTopColor: colors.line, borderRadius: radius.sm },
  step: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  stepText: { flex: 1 },
});
