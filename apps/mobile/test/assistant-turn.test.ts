import { describe, expect, it } from 'vitest';
import { ConversationLedger } from '../src/lib/voice/conversation-ledger';
import { SpeechPhrases } from '../src/lib/voice/speech-phrases';
import { matchSafetyCommand, parseWake } from '../src/lib/voice/commands';
import { needsMovementPause, wantsRest } from '../src/features/actividades/movimiento/movement-safety';
import { declinesAction } from '../src/lib/voice/navigation';
import { nextRepetition, reducer, START, type State } from '../src/features/actividades/movimiento/routine-model';

describe('conversación interrumpible', () => {
  it('conserva texto generado, frases terminadas y acciones; marca solo el próximo pedido', () => {
    const ledger = new ConversationLedger();
    const turn = ledger.begin('Quiero hacer ejercicio');
    ledger.text(turn, 'Vamos al Valle. Después elegimos cómo hacerlo.');
    ledger.spoken(turn, 'Vamos al Valle.');
    ledger.action(turn, { kind: 'activity', activityId: 'rutina' });
    ledger.interrupt();
    const next = ledger.request('Mejor sentado');
    expect(next.text).toBe('[INTERRUPCIÓN] Mejor sentado');
    expect(next.interruption).toEqual({ generated: 'Vamos al Valle. Después elegimos cómo hacerlo.', completedSpeech: 'Vamos al Valle.', actions: [{ kind: 'activity', activityId: 'rutina' }] });
    expect(ledger.request('Gracias').text).toBe('Gracias');
    expect(ledger.text(turn, 'Tarde')).toBe(false);
  });

  it('descarta finales antiguos y acota la historia de conversación', () => {
    const ledger = new ConversationLedger();
    for (let i = 0; i < 20; i++) {
      const turn = ledger.begin(`Pedido ${i}`);
      ledger.text(turn, 'Respuesta');
      ledger.finish(turn);
    }
    expect(ledger.request('Ahora').history.length).toBeLessThanOrEqual(8);
    ledger.clear();
    expect(ledger.request('Nueva cuenta').history).toEqual([]);
  });

  it('un fallo conserva lo generado y las acciones sin fingir interrupción de la persona', () => {
    const ledger = new ConversationLedger();
    const turn = ledger.begin('Ejercicio');
    ledger.text(turn, 'Vamos.');
    ledger.action(turn, { kind: 'activity', activityId: 'rutina' });
    ledger.settle();
    const next = ledger.request('Sigue');
    expect(next.text).toBe('Sigue');
    expect(next.interruption).toBeUndefined();
    expect(next.history.at(-1)?.text).toContain('rutina');
  });

  it('no envía texto sin cerrar mientras sí empieza a hablar antes del final completo', () => {
    const phrases = new SpeechPhrases();
    expect(phrases.push('Vamos al Valle. Todavía')).toEqual(['Vamos al Valle.']);
    expect(phrases.push(' falta una frase')).toEqual([]);
    expect(phrases.finish()).toEqual(['Todavía falta una frase']);
  });

  it('hey aislado activa escucha y hey con un pedido conserva el pedido', () => {
    expect(parseWake('Hey', 'Diego')).toEqual({ request: '' });
    expect(parseWake('hey quiero hacer ejercicio', 'Diego')).toEqual({ request: 'quiero hacer ejercicio' });
    expect(parseWake('ayer le dije hey y se fue', 'Diego')).toBeNull();
    expect(parseWake('Hola', 'Diego')).toEqual({ request: '' });
    expect(parseWake('oye, a descansar', 'Diego')).toEqual({ request: 'a descansar' });
    expect(parseWake('hola mini Diego, qué hora es', 'Diego')).toEqual({ request: 'qué hora es' });
    expect(parseWake('le dije hola a mi vecina', 'Diego')).toBeNull();
  });

  it('una negativa no ejecuta la acción por contener su nombre, pero permite pedir pausa por falta de aire', () => {
    expect(declinesAction('No quiero sentado')).toBe(true);
    expect(declinesAction('No quiero terminar')).toBe(true);
    expect(declinesAction('No puedo respirar')).toBe(false);
    expect(declinesAction('Quiero hacerlo sentado')).toBe(false);
  });
});

function practice(): State {
  let s = reducer(START, { type: 'empezar', level: 'sentado', withCamera: true });
  s = reducer(s, { type: 'camara', enabled: true });
  s = reducer(s, { type: 'encuadrado' });
  s = reducer(s, { type: 'narrado', phase: 'listo', i: 0 });
  s = reducer(s, { type: 'demostrado' });
  return reducer(s, { type: 'narrado', phase: 'preparado', i: 0 });
}

describe('rutina real', () => {
  it.each(['estoy mareado', 'me siento mareada', 'me falta el aire', 'me duele mucho la rodilla', 'no quiero seguir, me duele el pecho', 'no quiero seguir', 'no puedo continuar'])(
    'prioriza la pausa local ante %s, incluso con una negativa', (text) => {
      const pause = { phrases: ['pausa'], label: 'Descansar', safety: needsMovementPause, run() {} };
      expect(matchSafetyCommand(text, [pause])).toBe(pause);
    },
  );

  it('la pausa de seguridad no interpreta una ausencia de molestias como dolor', () => {
    expect(needsMovementPause('no me duele nada')).toBe(false);
    expect(needsMovementPause('no tengo mareos')).toBe(false);
    expect(needsMovementPause('quiero seguir')).toBe(false);
    expect(wantsRest('quiero descansar un ratito')).toBe(true);
    expect(wantsRest('pausa porfa')).toBe(true);
    expect(wantsRest('espérame un momento')).toBe(true);
    expect(wantsRest('¿tú lo pusiste a descansar?')).toBe(false);
    expect(wantsRest('no quiero descansar')).toBe(false);
  });

  it('una molestia durante el descanso detiene el avance hasta una nueva orden de seguir', () => {
    let s = practice();
    expect(s.camera).toBe(true);
    for (let n = 1; n <= 24; n++) s = reducer(s, { type: 'rep', n });
    expect(s.phase.kind).toBe('descanso');
    s = reducer(s, { type: 'descansar' });
    expect(s.phase).toEqual({ kind: 'pausa', i: 0, resume: 'descanso' });
    expect(reducer(s, { type: 'ya' })).toEqual(s);
    expect(reducer(s, { type: 'seguir' }).phase).toEqual({ kind: 'listo', i: 1 });
  });
  it('al retomar la conversación solo cuenta la nueva repetición observada', () => {
    expect(nextRepetition(4, 9)).toBe(5);
    expect(nextRepetition(4, 4)).toBe(4);
    expect(nextRepetition(4, Number.NaN)).toBe(4);
  });
  it('elegir sentado mantiene todos los ejercicios de esa modalidad y rechaza conteos viejos', () => {
    let state = practice();
    for (let n = 1; n <= 3; n++) state = reducer(state, { type: 'rep', n });
    expect(reducer(state, { type: 'rep', n: 2 })).toEqual(state);
    expect(reducer(state, { type: 'rep', n: Number.NaN })).toEqual(state);
    expect(reducer(state, { type: 'descansar' }).phase.kind).toBe('pausa');
    expect(state.level).toBe('sentado');
  });
});
