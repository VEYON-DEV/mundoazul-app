import { useIsFocused } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { type AccessibilityActionEvent, AccessibilityInfo, type KeyDownEvent, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LiveHead, liveHeadSupported } from '../../features/companion3d/LiveHead';
import { useForeground } from '../use-foreground';
import { colors, space } from '../../theme';
import { HIT } from './assistant-controls';
import { useVoice } from './context';
import { CancelHint, FailHint, HeadPlate, StillHint } from './head-visuals';
import { useHeadGesture } from './use-head-gesture';
import { useHeadPlace } from './use-head-place';
import { MicGlyph } from './visuals';

const SIZE = 80;
/** Cuánto se ve el aviso de que la cabeza no se pudo mostrar (el lector lo oye una vez y queda en su valor). */
const FAIL_NOTICE_MS = 6000;
const FAIL_WORDS = 'No puedo mostrar a tu personaje. Igual puedes tocar aquí para hablar.';
/** Lo que mueve una flecha del teclado (dp). */
const KEY_STEP = 24;

/** Una frase nueva (no cada palabra que llega) renueva el vaivén de la cabeza mientras habla. */
const phraseOf = (reply: string) => String(reply.match(/[.!?…:;](\s|$)|\n/g)?.length ?? 0);

/** En web, solo el foco que llega con el teclado (no el de un clic) dibuja el anillo; en el teléfono, siempre. */
const keyboardFocus = (target: unknown) => (target as { matches?: (q: string) => boolean } | null)?.matches?.(':focus-visible') ?? true;

const WORDS = { idle: 'Listo para ayudarte', listening: 'Te escucho', thinking: 'Pensando', talking: 'Hablando', error: 'Hubo un problema' } as const;

/**
 * La cabeza viva de tu personaje es el botón para hablarle. Mantenerla
 * presionada escucha mientras hablas y soltarla envía; deslizar hacia arriba
 * mientras escucha cancela (una ✕ aparece encima; si arriba no cabe, abajo).
 * Un toque corto deja escuchando hasta que la persona calla (o la toca otra
 * vez): no hay «Listo». Arrastrarla antes de que
 * empiece a escuchar la cambia de lugar, sin salir de la pantalla. Con el
 * lector de pantalla: tocar empieza o termina, y tiene las acciones Cancelar,
 * Mover y Escribir; el teclado nunca se abre solo. Una luz verde avisa que está
 * atento a "Hey <tu nombre>".
 *
 * Si el teléfono no puede dibujar la cabeza 3D queda el micrófono de siempre,
 * nunca otra cara. Mientras su pantalla está enfocada se anota en mic-anchor:
 * la tarjeta del asistente se pone al lado sin taparla. `anchor={false}` es para
 * la que lleva la propia tarjeta cuando la pantalla no tiene una (esa no se
 * mueve: si se la arrastra, dice que se mantenga quieta para hablar).
 */
export function VoiceButton({
  floating = true,
  bottom,
  style,
  size = SIZE,
  anchor = true,
  face = true,
}: {
  floating?: boolean;
  bottom?: number;
  style?: StyleProp<ViewStyle>;
  /** Diámetro (mínimo 56 para que sea fácil de tocar). */
  size?: number;
  anchor?: boolean;
  /** false: solo el micrófono, para pantallas que ya muestran a tu personaje de cuerpo entero. */
  face?: boolean;
}) {
  const voice = useVoice();
  const { listening, preparing, wakeListening, reduceMotion, avatar, headPhase, headPhrase } = voice;
  const insets = useSafeAreaInsets();
  const foreground = useForeground();
  const focused = useIsFocused();
  const live = useRef(voice);
  live.current = voice;
  const d = Math.max(HIT, size);
  const place = useHeadPlace(d, anchor, anchor);
  const { handlers, stage, lift, toward } = useHeadGesture({
    begin: () => live.current.headHoldStart(),
    end: () => live.current.headHoldEnd(),
    cancel: () => live.current.cancelListening(),
    toggle: () => live.current.listen(),
    drag: place.nudge,
    towardAt: place.towardAt,
  });
  const [failed, setFailed] = useState(false);
  const [notice, setNotice] = useState(false);
  const unavailable = useCallback(() => {
    setFailed(true);
    setNotice(true);
    AccessibilityInfo.announceForAccessibility(FAIL_WORDS);
  }, []);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(false), FAIL_NOTICE_MS);
    return () => clearTimeout(t);
  }, [notice]);
  const [keyFocus, setKeyFocus] = useState(false);
  const on = listening || preparing;
  // Mantenerla ya se ve como escuchar, aunque el micrófono o la red tarden.
  const phase = stage === 'held' ? 'listening' : headPhase;
  const head = face && liveHeadSupported && !failed && avatar !== null;
  const dot = Math.max(14, d * 0.22);

  const moveAside = () => {
    const side = place.swap();
    if (side) AccessibilityInfo.announceForAccessibility(`Tu personaje ahora está a la ${side === 'right' ? 'derecha' : 'izquierda'}`);
  };
  const onAction = (e: AccessibilityActionEvent) => {
    const name = e.nativeEvent.actionName;
    if (name === 'activate') live.current.listen();
    else if (name === 'cancelar') live.current.cancelListening();
    else if (name === 'mover') moveAside();
    else if (name === 'escribir') live.current.write();
  };
  const onKey = (e: KeyDownEvent) => {
    const key = e.nativeEvent.key;
    if (key === 'Enter' || key === ' ') live.current.listen();
    else if (key === 'Escape' && on) live.current.cancelListening();
    else if (key.startsWith('Arrow') && !on) {
      const dx = key === 'ArrowLeft' ? -KEY_STEP : key === 'ArrowRight' ? KEY_STEP : 0;
      const dy = key === 'ArrowUp' ? -KEY_STEP : key === 'ArrowDown' ? KEY_STEP : 0;
      place.nudge(dx, dy);
    } else return;
    e.preventDefault?.();
  };
  const actions = [
    { name: 'activate', label: on ? 'Enviar ya' : 'Hablar' },
    ...(on ? [{ name: 'cancelar', label: 'Cancelar' }] : []),
    ...(anchor ? [{ name: 'mover', label: 'Mover al otro lado' }] : []),
    { name: 'escribir', label: 'Escribir en vez de hablar' },
  ];

  return (
    <View
      ref={place.ref}
      onLayout={place.onLayout}
      pointerEvents="box-none"
      style={[floating && [styles.floating, { bottom: bottom ?? insets.bottom + space.md }], style]}
    >
      <View
        style={[{ width: d, height: d, left: place.offset.x, top: place.offset.y }]}
        accessible
        accessibilityRole="button"
        accessibilityLabel={on ? 'Enviar ya' : 'Hablar con tu personaje'}
        accessibilityHint={on ? undefined : 'Toca y habla. Cuando termines, te respondo.'}
        aria-valuetext={[WORDS[phase], wakeListening && !on ? 'Atento a tu nombre' : '', failed ? FAIL_WORDS : ''].filter(Boolean).join('. ')}
        accessibilityActions={actions}
        onAccessibilityAction={onAction}
        focusable
        onKeyDown={onKey}
        onFocus={(e) => setKeyFocus(keyboardFocus(e.nativeEvent.target))}
        onBlur={() => setKeyFocus(false)}
        {...handlers}
      >
        <HeadPlate size={d} phase={phase} stage={stage} live={head} still={reduceMotion} focused={keyFocus}>
          {head ? (
            <LiveHead
              avatar={avatar}
              phase={phase}
              phrase={phraseOf(headPhrase)}
              facing={place.facing}
              active={foreground && focused}
              size={d}
              still={reduceMotion}
              onUnavailable={unavailable}
            />
          ) : (
            <MicGlyph size={d * 0.52} color={colors.paper} />
          )}
        </HeadPlate>
        {stage === 'held' ? <CancelHint size={d} lift={lift} side={place.side} reach={place.reach} toward={toward} /> : null}
        {stage === 'moving' && !anchor ? <StillHint size={d} side={place.side} high={place.high} reach={place.reach} /> : null}
        {notice && stage === 'idle' ? <FailHint size={d} side={place.side} high={place.high} reach={place.reach} /> : null}
        {wakeListening && !on ? (
          <View
            pointerEvents="none"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={[styles.dot, { width: dot, height: dot, borderRadius: dot / 2 }]}
          />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  floating: { position: 'absolute', right: space.md },
  dot: { position: 'absolute', top: 0, right: 0, backgroundColor: colors.okBright, borderWidth: 3, borderColor: colors.paper },
});
