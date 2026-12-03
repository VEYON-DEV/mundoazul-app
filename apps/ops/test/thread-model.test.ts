import { describe, expect, it } from 'vitest';
import type { AgentOpsAttempt, AgentOpsContactDetail, AgentOpsTurn } from '@mundoazul/shared';
import { audioOutput } from '../src/features/conversations/audio-timing';
import { buildThread, latestTurnId, mergeDetails, receipt, turnCosts } from '../src/features/conversations/thread-model';

const turn = (id: string, cursor: number, extra: Partial<AgentOpsTurn> = {}): AgentOpsTurn => ({
  id, client_turn_id: id, context_epoch: 1, generation: 1, source_cursor: cursor, status: 'completed', surface: 'app',
  interrupted_turn_id: null, playback_status: 'completed', heard_ms: 4200, interrupted: false, completed_text: null, runtime_digest: null,
  created_at: '2026-10-28T10:00:00.000Z', finished_at: null, generated_at: '2026-10-28T10:00:01.000Z',
  audio_sent_at: '2026-10-28T10:00:00.800Z', audio_duration_ms: 4200, metrics: {}, ...extra,
});

const detail = (turns: AgentOpsTurn[], before: number | null = null): AgentOpsContactDetail => ({
  contact: { id: 'u', name: 'Rosa', conversation_id: 'c', context_epoch: 1, turns: turns.length, last_activity_at: '2026-10-28T10:00:00.000Z' },
  turns, messages: turns.map(item => ({ id: `${item.id}-m`, turn_id: item.id, role: 'user' as const, content: 'hola', is_partial: false, created_at: item.created_at })),
  activities: [], context_events: [{ id: 'e1', provenance: 'app_activity', source_key: 'k', content: 'Terminó la caminata', source_cursor: 2, created_at: '2026-10-28T10:00:00.000Z' }],
  before,
});

describe('hilo', () => {
  it('ordena eventos y turnos por cursor e inserta la regla del resumen', () => {
    const items = buildThread(detail([turn('t1', 1), turn('t3', 3), turn('t4', 4)]), {
      revision: 2, summary: 's', through_cursor: 3, context_epoch: 1, pressure_target: null, pressure_evidence: null,
      blocked_reason: null, updated_at: '', literal_entries: 1, pending_curator: 0,
    });
    expect(items.map(item => item.kind === 'turn' ? item.turn.id : item.kind)).toEqual(['t1', 'event', 't3', 'boundary', 't4']);
  });

  it('no inserta la regla si no hay resumen', () => {
    expect(buildThread(detail([turn('t1', 1)]), null).some(item => item.kind === 'boundary')).toBe(false);
  });

  it('une páginas anteriores sin duplicar y conserva el cursor más antiguo', () => {
    const older = detail([turn('t1', 1), turn('t2', 2)], null);
    const latest = detail([turn('t2', 2), turn('t3', 3)], 2);
    const merged = mergeDetails([older, latest])!;
    expect(merged.turns.map(item => item.id)).toEqual(['t1', 't2', 't3']);
    expect(merged.before).toBeNull();
    expect(latestTurnId(merged)).toBe('t3');
  });
});

describe('recibo', () => {
  const answer = (is_partial = false) => [{ id: 'm', turn_id: 't', role: 'assistant' as const, content: 'ok', is_partial, created_at: '' }];

  it('separa generado, salida de audio y reproducido', () => {
    expect(receipt(turn('t', 1), answer()).map(part => part.text)).toEqual(['Generado', 'Salida de audio +0.8 s', 'Reproducido 4.2 s']);
  });

  it('dice «sin registro» y «sin confirmar» en vez de suponer', () => {
    const parts = receipt(turn('t', 1, { audio_sent_at: null, playback_status: 'pending', heard_ms: null, interrupted: null }), answer(true));
    expect(parts.map(part => part.text)).toEqual(['Generado parcial', 'Salida de audio sin registro', 'Reproducción sin confirmar']);
    expect(parts.slice(1).map(part => part.tone)).toEqual(['unknown', 'unknown']);
  });

  it('la salida de audio del servidor es independiente de la reproducción', () => {
    expect(receipt(turn('t', 1, { playback_status: 'pending', heard_ms: null, interrupted: null }), answer()).map(part => part.text))
      .toEqual(['Generado', 'Salida de audio +0.8 s', 'Reproducción sin confirmar']);
    expect(receipt(turn('t', 1, { audio_sent_at: null, playback_status: 'not_played', heard_ms: 0 }), answer()).map(part => part.text))
      .toEqual(['Generado', 'Salida de audio sin registro', 'Mostrado sin voz automática']);
  });

  it('la salida de audio no afirma envío, entrega, recepción ni escucha', () => {
    const texts = [turn('t', 1), turn('t', 1, { audio_sent_at: null })].map(item => audioOutput(item).text);
    for (const text of texts) expect(text).not.toMatch(/enviad|env[ií]o|entreg|recib|escuch|son[oó]/i);
  });
});

describe('costos del turno', () => {
  const attempt = (operation: string, amount: string | null): AgentOpsAttempt => ({
    id: `${operation}-${amount}`, turn_id: 't', operation, status: 'completed', provider_id: 'p', remote_id: 'r', runtime_digest: 'd',
    usage: {}, amount, currency: 'USD', duration_ms: null, first_output_ms: null, failure_code: null, created_at: '', finished_at: null,
  });

  it('suma exacto y deja el total desconocido si un intento no tiene precio', () => {
    const result = turnCosts([attempt('stt', '0.000412'), attempt('conversation', '0.0031'), attempt('tts', null)]);
    expect(result.known).toBe('0.003512');
    expect(result.unknown).toBe(1);
    expect(result.total).toBeNull();
    expect(result.groups.find(group => group.operation === 'conversation')?.total).toBe('0.0031');
  });
});
