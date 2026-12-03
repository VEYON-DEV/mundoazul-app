import { describe, expect, it, vi } from 'vitest';
import { matchCommand, matchSafetyCommand } from '../src/lib/voice/commands';
import { routineCommands } from '../src/features/actividades/movimiento/routine-commands';
import { START, reducer, type Phase } from '../src/features/actividades/movimiento/routine-model';

const handlers = () => ({ dispatch: vi.fn(), selectForm: vi.fn(), start: vi.fn(), notReady: vi.fn(), findLetter: vi.fn(), chooseCamera: vi.fn(), pause: vi.fn(), resume: vi.fn(), startPractice: vi.fn(), placed: vi.fn(), demonstrate: vi.fn(), repeatInstruction: vi.fn(), stopCamera: vi.fn(), finish: vi.fn(), wheel: vi.fn(), confirmWheel: vi.fn(), closeWheels: vi.fn() });
const at = (phase: Phase, camera = false) => ({ ...START, level: 'torso' as const, phase, camera });

describe('órdenes posibles en cada etapa de rutina', () => {
  it('no consume órdenes imposibles en práctica: las orienta el asistente', () => {
    const commands = routineCommands(at({ kind: 'ejercicio', i: 0 }), handlers());
    for (const said of ['siguiente', 'lo hice', 'ver demostracion', 'vamos', 'seguir'])
      expect(matchCommand([said], commands), said).toBeNull();
  });
  it('Comenzar y Lo hice solo aparecen donde realmente cambian la etapa', () => {
    const h = handlers();
    matchCommand(['vamos'], routineCommands(at({ kind: 'preparado', i: 0 }), h))!.run();
    expect(h.startPractice).toHaveBeenCalledOnce();
    matchCommand(['lo hice'], routineCommands(at({ kind: 'comprobacion', i: 0 }), h))!.run();
    expect(h.dispatch).toHaveBeenCalledWith({ type: 'hecho' });
    expect(matchCommand(['lo hice'], routineCommands(at({ kind: 'listo', i: 0 }), h))).toBeNull();
  });
  it('repite el ejercicio en la comprobación y conserva la repetición de voz fuera de ella', () => {
    const h = handlers();
    const repeatSpeech = { phrases: ['repite', 'repetir', 'otra vez'], label: 'Repetir', run: vi.fn() };
    const commands = [repeatSpeech, ...routineCommands(at({ kind: 'comprobacion', i: 0 }), h)];
    for (const said of ['repetir', 'repetirlo', 'repetir esta', 'repetir por favor']) {
      matchCommand([said], commands)?.run();
      expect(h.dispatch, said).toHaveBeenLastCalledWith({ type: 'repetir' });
    }
    expect(h.dispatch).toHaveBeenCalledTimes(4);
    expect(repeatSpeech.run).not.toHaveBeenCalled();
    const practice = [repeatSpeech, ...routineCommands(at({ kind: 'ejercicio', i: 0 }), h)];
    matchCommand(['repetir'], practice)?.run();
    expect(repeatSpeech.run).toHaveBeenCalledOnce();
  });
  it('al acomodar el celular, «listo» sigue y «sin cámara» la apaga', () => {
    const h = handlers();
    const commands = routineCommands(at({ kind: 'encuadre' }, true), h);
    matchCommand(['listo'], commands)!.run();
    expect(h.placed).toHaveBeenCalledOnce();
    matchCommand(['sin cámara'], commands)!.run();
    expect(h.stopCamera).toHaveBeenCalledOnce();
    expect(matchCommand(['terminar'], commands)).toBeNull();
  });
  it('vamos comienza también durante la explicación y la demostración', () => {
    for (const kind of ['listo', 'demostracion'] as const) {
      const h = handlers();
      matchCommand(['vamos'], routineCommands(at({ kind, i: 0 }), h))!.run();
      expect(h.startPractice, kind).toHaveBeenCalledOnce();
    }
  });
  it('si la cámara no cuenta, se puede apagar por voz y pasar a guía mediante pausa', () => {
    const h = handlers();
    const s = at({ kind: 'ejercicio', i: 0 }, true);
    const commands = routineCommands(s, h);
    for (const said of ['sin cámara', 'apaga la cámara', 'solo guía'])
      expect(matchCommand([said], commands)?.label).toBe('Seguir sin cámara');
    matchCommand(['sin cámara'], commands)!.run();
    expect(h.stopCamera).toHaveBeenCalledOnce();
    const paused = reducer(s, { type: 'camara-perdida' });
    expect(paused.phase.kind).toBe('pausa');
    expect(paused.camera).toBe(false);
    expect(paused.reps).toBe(0);
    expect(paused.done).toEqual([]);
    expect(reducer(paused, { type: 'seguir' }).phase.kind).toBe('ejercicio');
  });
  it('no interpreta una negación ni un no aislado como permiso de apagar en práctica', () => {
    const commands = routineCommands(at({ kind: 'ejercicio', i: 0 }, true), handlers());
    expect(matchCommand(['no apagues la camara'], commands)).toBeNull();
    expect(matchCommand(['no'], commands)).toBeNull();
  });
  it('el malestar mantiene prioridad en todas las etapas, incluso al elegir cámara', () => {
    for (const phase of [{ kind: 'inicio' }, { kind: 'camara' }, { kind: 'listo', i: 0 }, { kind: 'ejercicio', i: 0 }, { kind: 'comprobacion', i: 0 }] as const) {
      const h = handlers();
      matchSafetyCommand('me duele el hombro', routineCommands(at(phase), h))!.run();
      expect(h.pause).toHaveBeenCalledOnce();
    }
  });
  it('al empezar, la rueda de tu doctora se dice con su letra; la forma de siempre sigue igual', () => {
    const h = handlers();
    const commands = routineCommands(at({ kind: 'inicio' }), h);
    matchCommand(['rueda be más'], commands)!.run();
    expect(h.wheel).toHaveBeenLastCalledWith({ wheel: 'B', plus: true });
    matchCommand(['vamos con la rueda c'], commands)!.run();
    expect(h.wheel).toHaveBeenLastCalledWith({ wheel: 'C', plus: false });
    matchCommand(['rueda de'], commands)!.run();
    expect(h.wheel).toHaveBeenLastCalledWith({ wheel: 'D', plus: false });
    matchCommand(['la rueda de mi doctora'], commands)!.run();
    expect(h.wheel).toHaveBeenLastCalledWith('mia');
    // La D y la A no tienen «más»: no se inventa una letra.
    expect(matchCommand(['rueda d más'], commands)).toBeNull();
    matchCommand(['sentado'], commands)!.run();
    expect(h.selectForm).toHaveBeenLastCalledWith('sentado');
    matchCommand(['sentado y de pie'], commands)!.run();
    expect(h.selectForm).toHaveBeenLastCalledWith('de-pie');
  });
  it('con la lista de letras a la vista basta decir la letra, con «más» o «+»; el «sí» confirma la propuesta', () => {
    const h = handlers();
    const commands = routineCommands(at({ kind: 'inicio' }), h, null, { picking: true, proposed: true });
    for (const [said, wheel, plus] of [['la C', 'C', false], ['C más', 'C', true], ['C+', 'C', true], ['rueda B plus', 'B', true], ['quiero hacer la rueda D', 'D', false]] as const) {
      matchCommand([said], commands)!.run();
      expect(h.wheel, said).toHaveBeenLastCalledWith({ wheel, plus });
    }
    matchCommand(['sí'], commands)!.run();
    expect(h.confirmWheel).toHaveBeenCalledOnce();
    matchCommand(['otras formas'], commands)!.run();
    expect(h.closeWheels).toHaveBeenCalledOnce();
    // Sin la lista a la vista, una letra suelta no es una rueda.
    expect(matchCommand(['la C'], routineCommands(at({ kind: 'inicio' }), handlers()))).toBeNull();
  });
  it('con la forma fijada por tu plan no se ofrece la rueda', () => {
    const commands = routineCommands(at({ kind: 'inicio' }), handlers(), 'torso');
    expect(commands.some((c) => /rueda/i.test(c.label))).toBe(false);
  });
});

it('una forma no equivale a confirmar seguridad; «no estoy listo» no empieza ni reanuda', () => {
  const h = handlers();
  const start = routineCommands(START, h, null, undefined, true);
  matchCommand(['sentado y de pie'], start)!.run();
  expect(h.selectForm).toHaveBeenCalledWith('de-pie');
  expect(h.start).not.toHaveBeenCalled();
  for (const refusal of ['no estoy listo', 'no quiero comenzar', 'no quiero usar la camara']) {
    expect(matchCommand([refusal], start)).toBeNull();
  }
  matchCommand(['no'], start)!.run();
  expect(h.notReady).toHaveBeenCalledOnce();
  matchCommand(['sí por favor'], start)!.run();
  expect(h.start).toHaveBeenCalledOnce();
  const paused = routineCommands(at({ kind: 'pausa', resume: 'ejercicio', i: 0 }), h);
  expect(matchCommand(['no estoy listo'], paused)).toBeNull();
  expect(matchCommand(['no lo hice'], routineCommands(at({ kind: 'comprobacion', i: 0 }), h))?.label).toBe('Repetir ejercicio');
});
