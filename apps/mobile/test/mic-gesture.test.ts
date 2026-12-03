import { describe, expect, it, vi } from 'vitest';
import { createMicAnchors } from '../src/lib/voice/mic-anchor';
import { MicGesture } from '../src/lib/voice/mic-gesture';

/** El gesto con una cola manual: así se prueba onPress antes y después de onPressOut. */
function setup() {
  const queue: (() => void)[] = [];
  const act = { pressIn: vi.fn(), pressOut: vi.fn(), cancel: vi.fn(), toggle: vi.fn() };
  const gesture = new MicGesture(act, (run) => queue.push(run));
  const flush = () => queue.splice(0).forEach((run) => run());
  return { act, gesture, flush };
}

describe('gesto del micrófono', () => {
  it('mantener y soltar envía una vez, llegue onPress antes o después de onPressOut', () => {
    for (const pressFirst of [true, false]) {
      const { act, gesture, flush } = setup();
      gesture.pressIn();
      gesture.touchStart();
      if (pressFirst) gesture.press();
      gesture.pressOut();
      if (!pressFirst) gesture.press();
      gesture.touchEnd();
      flush();
      expect(act.pressIn).toHaveBeenCalledOnce();
      expect(act.pressOut).toHaveBeenCalledOnce();
      expect(act.cancel).not.toHaveBeenCalled();
      expect(act.toggle).not.toHaveBeenCalled();
    }
  });

  it('deslizar fuera descarta, y volver a entrar con el mismo dedo no abre otro turno', () => {
    const { act, gesture, flush } = setup();
    gesture.touchStart();
    gesture.pressIn();
    gesture.pressOut(); // el dedo sale del botón: sin onPress
    flush();
    expect(act.cancel).toHaveBeenCalledOnce();
    gesture.pressIn(); // el mismo dedo vuelve a entrar
    gesture.press();
    gesture.pressOut();
    gesture.touchEnd();
    flush();
    expect(act.pressIn).toHaveBeenCalledOnce();
    expect(act.pressOut).not.toHaveBeenCalled();
    expect(act.toggle).not.toHaveBeenCalled();

    // Un toque nuevo después de levantar el dedo funciona normal.
    gesture.touchStart();
    gesture.pressIn();
    gesture.press();
    gesture.pressOut();
    flush();
    expect(act.pressIn).toHaveBeenCalledTimes(2);
    expect(act.pressOut).toHaveBeenCalledOnce();
  });

  it('si el fin del toque no llega, el dedo siguiente no queda bloqueado', () => {
    const { act, gesture, flush } = setup();
    gesture.touchStart();
    gesture.pressIn();
    gesture.pressOut(); // el sistema se lleva el toque y nunca avisa el final
    flush();
    expect(act.cancel).toHaveBeenCalledOnce();
    gesture.touchStart();
    gesture.pressIn();
    expect(act.pressIn).toHaveBeenCalledTimes(2);
  });

  it('el doble toque de TalkBack (onPress sin dedo) abre o cierra la escucha', () => {
    const { act, gesture, flush } = setup();
    gesture.press();
    flush();
    gesture.press();
    flush();
    expect(act.toggle).toHaveBeenCalledTimes(2);
    expect(act.pressIn).not.toHaveBeenCalled();
    expect(act.cancel).not.toHaveBeenCalled();
  });

  it('si el botón desaparece bajo el dedo, cancela; si ya se soltó, envía una sola vez', () => {
    const held = setup();
    held.gesture.pressIn();
    held.gesture.dispose();
    held.flush();
    expect(held.act.cancel).toHaveBeenCalledOnce();
    expect(held.act.pressOut).not.toHaveBeenCalled();

    const released = setup();
    released.gesture.pressIn();
    released.gesture.press();
    released.gesture.pressOut(); // la decisión quedó pendiente
    released.gesture.dispose();
    released.flush();
    expect(released.act.pressOut).toHaveBeenCalledOnce();
    expect(released.act.cancel).not.toHaveBeenCalled();
  });
});

describe('micrófono a la vista', () => {
  const box = (y: number) => ({ x: 300, y, width: 58, height: 58 });

  it('manda el último botón anotado y, al quitarlo, vuelve el anterior', () => {
    const anchors = createMicAnchors();
    const listener = vi.fn();
    anchors.subscribe(listener);
    const world = anchors.register(() => {});
    world.update(box(600));
    const header = anchors.register(() => {});
    expect(anchors.current()).toEqual(box(600)); // sin medir todavía no cuenta
    header.update(box(40));
    expect(anchors.current()).toEqual(box(40));
    header.remove();
    expect(anchors.current()).toEqual(box(600));
    world.remove();
    expect(anchors.current()).toBeNull();
    expect(listener).toHaveBeenCalledTimes(4);
  });

  it('ignora medidas vacías, repetidas o de un botón ya quitado', () => {
    const anchors = createMicAnchors();
    const listener = vi.fn();
    anchors.subscribe(listener);
    const slot = anchors.register(() => {});
    slot.update({ x: 0, y: 0, width: 0, height: 0 });
    expect(anchors.current()).toBeNull();
    slot.update(box(600));
    slot.update(box(600));
    slot.remove();
    slot.update(box(500));
    slot.remove();
    expect(anchors.current()).toBeNull();
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('vuelve a medir todos los botones anotados', () => {
    const anchors = createMicAnchors();
    const a = vi.fn();
    const b = vi.fn();
    anchors.register(a);
    anchors.register(b).remove();
    anchors.remeasure();
    expect(a).toHaveBeenCalledOnce();
    expect(b).not.toHaveBeenCalled();
  });
});
