import { useIsFocused } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AppState, type GestureResponderEvent, type GestureResponderHandlers } from 'react-native';
import { HOLD_MS, HeadInputGesture, type HeadInputEffect } from './head-input-gesture';

/*
 * Los toques sobre la cabeza, llevados a HeadInputGesture (las reglas de
 * mantener, arrastrar y cancelar son de ese contrato; cancelar va hacia abajo
 * cuando arriba no cabe el deslizar). Todo con el mismo reloj,
 * performance.now, desde que baja el dedo. Un segundo dedo, que el sistema se
 * lleve el toque, desmontar, perder el foco de la pantalla o salir de la app
 * cierran el gesto una sola vez: si ya estaba escuchando, se cancela.
 */

export interface HeadGestureActions {
  /** Pasó HOLD_MS sin moverse: empieza a escuchar mientras se mantiene. */
  begin(): void;
  end(): void;
  cancel(): void;
  /** Toque corto: empieza o termina de escuchar. */
  toggle(): void;
  /** Arrastre antes de armar (dp, desde el último). */
  drag(dx: number, dy: number): void;
  /** Hacia dónde cabe el deslizar de cancelar desde esta altura (pageY, dp). */
  towardAt(y: number): CancelToward;
}

export type CancelToward = 'up' | 'down';

/** Qué se ve: el dedo baja (armando), se mantiene (escucha), mueve la cabeza o nada. */
export type HeadStage = 'idle' | 'arming' | 'held' | 'moving';

/** El deslizar hacia arriba que cancela, en dp (el mismo tope del contrato). */
export const CANCEL_DP = 80;

export function useHeadGesture(actions: HeadGestureActions) {
  const [gesture] = useState(() => new HeadInputGesture(8, CANCEL_DP));
  const [stage, setStageState] = useState<HeadStage>('idle');
  /** 0..1: cuánto se deslizó hacia la zona de cancelar mientras escucha (1 = cancela). */
  const [lift, setLift] = useState(0);
  /** La dirección de cancelar se elige al bajar el dedo y queda fija hasta soltarlo. */
  const [toward, setToward] = useState<CancelToward>('up');
  const act = useRef(actions);
  act.current = actions;
  const live = useRef({ stage: 'idle' as HeadStage, downAt: 0, originY: 0, toward: 'up' as CancelToward, timer: null as ReturnType<typeof setTimeout> | null });

  const setStage = (next: HeadStage) => {
    live.current.stage = next;
    setStageState(next);
  };
  const run = (effects: readonly HeadInputEffect[]) => {
    for (const e of effects) {
      if (e.action === 'BEGIN') {
        setStage('held');
        act.current.begin();
      } else if (e.action === 'END') act.current.end();
      else if (e.action === 'CANCEL') {
        setStage('idle');
        act.current.cancel();
      } else if (e.action === 'TOGGLE') act.current.toggle();
      else {
        if (live.current.stage !== 'moving') setStage('moving');
        act.current.drag(e.dx ?? 0, e.dy ?? 0);
      }
    }
  };
  const stopTimer = () => {
    if (live.current.timer) clearTimeout(live.current.timer);
    live.current.timer = null;
  };
  // Los temporizadores pueden llegar apenas antes: se vuelve a esperar lo que falta.
  const arm = () => {
    live.current.timer = null;
    const now = performance.now();
    const left = HOLD_MS - (now - live.current.downAt);
    if (left > 0) live.current.timer = setTimeout(arm, left + 1);
    else run(gesture.advance(now));
  };
  // Los efectos primero (un soltar tardío trae BEGIN y END juntos) y después el estado final: nunca queda «escuchando» visible.
  const settle = (effects: readonly HeadInputEffect[]) => {
    stopTimer();
    run(effects);
    setStage('idle');
    setLift(0);
  };
  const cancel = () => settle(gesture.cancel());
  const closer = useRef(cancel);
  closer.current = cancel;

  const fingers = (e: GestureResponderEvent) => e.nativeEvent.touches?.length ?? 1;
  const handlers: GestureResponderHandlers = {
    onStartShouldSetResponder: () => true,
    // Mientras escucha o mueve la cabeza, nada de alrededor se lleva el toque.
    onResponderTerminationRequest: () => live.current.stage === 'idle' || live.current.stage === 'arming',
    onResponderGrant: (e) => {
      const now = performance.now();
      const { pageX, pageY } = e.nativeEvent;
      const way = act.current.towardAt(pageY);
      stopTimer();
      live.current.downAt = now;
      live.current.originY = pageY;
      live.current.toward = way;
      setToward(way);
      run(gesture.press(pageX, pageY, now, way));
      setStage('arming');
      live.current.timer = setTimeout(arm, HOLD_MS);
    },
    onResponderStart: (e) => {
      if (fingers(e) > 1) cancel();
    },
    onResponderMove: (e) => {
      if (fingers(e) > 1) return cancel();
      const { pageX, pageY } = e.nativeEvent;
      run(gesture.move(pageX, pageY, performance.now()));
      if (live.current.stage !== 'held') return;
      const slid = live.current.toward === 'down' ? pageY - live.current.originY : live.current.originY - pageY;
      setLift(Math.min(1, Math.max(0, slid / CANCEL_DP)));
    },
    onResponderRelease: () => settle(gesture.release(performance.now())),
    onResponderTerminate: cancel,
  };

  // Desmontar, perder el foco de la pantalla o salir de la app cierran el gesto (una sola vez).
  const focused = useIsFocused();
  useEffect(() => {
    if (!focused) closer.current();
  }, [focused]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') closer.current();
    });
    return () => {
      sub.remove();
      closer.current();
    };
  }, []);

  return { handlers, stage, lift, toward, cancel };
}
