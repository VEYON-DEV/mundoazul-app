import { describe, expect, it } from 'vitest';
import type { AgentOpsDelivery, AgentOpsTurn } from '@mundoazul/shared';
import { deliveryPlayback, turnPlayback } from '../src/features/conversations/playback';
import { THREADS } from '../dev/fixtures.mjs';

type Facts = Pick<AgentOpsTurn, 'playback_status' | 'heard_ms' | 'audio_duration_ms'>;
const turn = (playback_status: AgentOpsTurn['playback_status'], heard_ms: number | null, audio_duration_ms: number | null = 6000): Facts =>
  ({ playback_status, heard_ms, audio_duration_ms });
const delivery = (status: AgentOpsDelivery['status'], heard_ms: number | null) => ({ status, heard_ms });
const LISTENED = /escuch|le[ií]d|ley[oó]/i;
const SECONDS = /\d+(\.\d+)? s\b/;

describe('recibo de reproducción del turno', () => {
  it('pendiente: sin confirmar, sin segundos', () => {
    const result = turnPlayback(turn('pending', null));
    expect(result).toMatchObject({ text: 'Reproducción sin confirmar', tone: 'unknown' });
    expect(result.text).not.toMatch(SECONDS);
  });

  it('completado y medido: muestra solo lo medido', () => {
    expect(turnPlayback(turn('completed', 4200))).toMatchObject({ text: 'Reproducido 4.2 de 6.0 s', tone: 'ok' });
    expect(turnPlayback(turn('completed', 4200, null)).text).toBe('Reproducido 4.2 s');
  });

  it('completado y medido con la duración del mismo recibo: no repite el total', () => {
    expect(turnPlayback(turn('completed', 6000, 6000)).text).toBe('Reproducido 6.0 s');
  });

  it('completado sin medir: confirma la reproducción y no inventa una duración ni la vuelve cero', () => {
    const result = turnPlayback(turn('completed', null));
    expect(result).toMatchObject({ text: 'Reproducción confirmada, duración sin medir', tone: 'ok' });
    expect(result.text).not.toMatch(SECONDS);
    expect(result.detail).toContain('No equivale a 0 s');
  });

  it('interrumpido: con la posición medida o sin medir', () => {
    expect(turnPlayback(turn('interrupted', 2300))).toMatchObject({ text: 'Interrumpido a los 2.3 s', tone: 'warn' });
    expect(turnPlayback(turn('interrupted', 0)).text).toBe('Interrumpido a los 0.0 s');
    const unmeasured = turnPlayback(turn('interrupted', null));
    expect(unmeasured).toMatchObject({ text: 'Interrumpido, duración sin medir', tone: 'warn' });
    expect(unmeasured.text).not.toMatch(SECONDS);
  });

  it('no reproducido: mostrado sin voz automática; ni interrupción, ni lectura, ni el 0 guardado', () => {
    const result = turnPlayback(turn('not_played', 0, null));
    expect(result).toMatchObject({ text: 'Mostrado sin voz automática', tone: 'neutral' });
    expect(result.text).not.toMatch(/0|interrump/i);
    expect(result.detail).toContain('lector de pantalla');
    expect(result.detail).toContain('no consta que se leyera');
  });

  it('versión anterior de la app: ofrecido sin recibo; ni voz desactivada, ni reproducido, ni interrumpido, ni pendiente', () => {
    const result = turnPlayback(turn('legacy_unconfirmed', null));
    expect(result).toMatchObject({ text: 'App anterior, reproducción sin confirmar', tone: 'unknown' });
    expect(result.text).not.toMatch(SECONDS);
    for (const other of [turn('pending', null), turn('not_played', 0), turn('completed', null), turn('interrupted', null)]) {
      expect(result.text).not.toBe(turnPlayback(other).text);
    }
    expect(result.detail).toContain('no confirma la reproducción ni la lectura');
    expect(result.detail).toContain('no equivale a voz desactivada ni a 0 s');
  });

  it('un estado nuevo del servidor no se disfraza de conocido', () => {
    expect(turnPlayback(turn('paused' as AgentOpsTurn['playback_status'], null))).toMatchObject({ text: 'Recibo no reconocido: paused', tone: 'unknown' });
  });

  it('ninguna etiqueta afirma que la persona escuchó o leyó', () => {
    const all = [turn('pending', null), turn('completed', 4200), turn('completed', null), turn('completed', 0), turn('interrupted', 2300),
      turn('interrupted', null), turn('not_played', 0), turn('legacy_unconfirmed', null)].map(turnPlayback);
    for (const result of all) expect(result.text).not.toMatch(LISTENED);
  });
});

describe('recibo de reproducción de una entrega en segundo plano', () => {
  it('completada sin medir: reproducción confirmada, no «sin confirmar»', () => {
    expect(deliveryPlayback(delivery('completed', null))).toMatchObject({ text: 'Reproducción confirmada, duración sin medir', tone: 'ok' });
  });

  it('completada con 0 s: sin voz, porque pudo mostrarse sin voz automática', () => {
    expect(deliveryPlayback(delivery('completed', 0))).toMatchObject({ text: 'Sin voz reproducida', tone: 'neutral' });
  });

  it('medida e interrumpida conservan lo medido', () => {
    expect(deliveryPlayback(delivery('completed', 5100)).text).toBe('Reproducido 5.1 s');
    expect(deliveryPlayback(delivery('interrupted', null)).text).toBe('Interrumpido, duración sin medir');
  });

  it('sin recibo todavía: sin confirmar', () => {
    for (const status of ['pending', 'reserved', 'started', 'expired'] as const) {
      expect(deliveryPlayback(delivery(status, null)).text).toBe('Reproducción sin confirmar');
    }
  });
});

// Mismas reglas que la migración 0013 y validatePlayback: los datos simulados no pueden mostrar estados imposibles.
describe('datos simulados de reproducción', () => {
  const turns = Object.values(THREADS).flatMap(thread => thread.turns) as AgentOpsTurn[];

  it('cumplen las restricciones de la base', () => {
    for (const item of turns) {
      expect(item.playback_status === 'pending', item.id).toBe(item.interrupted === null);
      if (item.playback_status === 'pending') expect(item.heard_ms).toBeNull();
      if (item.playback_status === 'completed') expect(item.interrupted).toBe(false);
      if (item.playback_status === 'interrupted') expect(item.interrupted).toBe(true);
      if (item.playback_status === 'not_played') expect([item.interrupted, item.heard_ms, item.completed_text]).toEqual([false, 0, null]);
      if (item.playback_status === 'legacy_unconfirmed') expect([item.status, item.interrupted, item.heard_ms, item.completed_text]).toEqual(['completed', false, null, null]);
      if (item.playback_status === 'completed' && item.heard_ms === null) expect(item.completed_text?.trim()).toBeTruthy();
    }
  });

  // Como el servidor: duración solo de un recibo completo y medido, «primer audio» solo con salida de audio, sin dictado
  // por turno, y una generación que termina antes de marcar el turno como generado (no incluye la reproducción).
  it('respetan cómo mide el servidor el audio y los tiempos', () => {
    for (const item of turns) {
      expect(item.audio_duration_ms, item.id).toBe(item.playback_status === 'completed' ? item.heard_ms : null);
      expect('tts_first_audio_ms' in item.metrics, item.id).toBe(item.audio_sent_at !== null);
      expect(item.metrics.stt_ms, item.id).toBeUndefined();
      if (item.metrics.total_ms !== undefined) {
        expect(item.metrics.total_ms, item.id).toBeLessThanOrEqual(Date.parse(item.generated_at!) - Date.parse(item.created_at));
      }
    }
  });

  it('la persona de recibos de voz cubre cada estado', () => {
    expect((THREADS['u-voz'].turns as AgentOpsTurn[]).map(item => turnPlayback(item).text)).toEqual([
      'Reproducido 4.2 s', 'Reproducción confirmada, duración sin medir', 'Interrumpido, duración sin medir',
      'Mostrado sin voz automática', 'App anterior, reproducción sin confirmar', 'Reproducción sin confirmar',
    ]);
  });
});
