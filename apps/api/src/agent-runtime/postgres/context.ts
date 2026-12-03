import type pg from 'pg';
import { HOME_GREETING } from '@mundoazul/shared';
import type { ContextMessage, ConversationRoot } from '../conversation/ports.js';
import type { CheckpointExchangeBoundary } from '../memory/token-pressure.js';
import { currentCompanionStartNote } from '../conversation/companion-start.js';

export interface CanonicalSourceRow {
  source_id: string; source_cursor: string; origin: 'voice' | 'app_activity' | 'server_event'; created_at: Date;
  status: string; playback_status: string; heard_ms: number | null; completed_text: string | null;
  user_text: string | null; user_partial: boolean | null; assistant_text: string | null; assistant_partial: boolean | null;
  complete: boolean; literal_messages: number; byte_size: string;
  candidate_count?: number; source_key?: string | null;
}

/** Canonical source, independent of the small UI history. Never promotes unheard generated output. */
export async function readAgentContext(client: pg.PoolClient, userId: string, root: ConversationRoot, tokens = 147456) {
  const checkpoint = (await client.query<{ revision: string; through_cursor: string; summary: string | null }>(
    'SELECT revision,through_cursor,summary FROM agent_runtime.checkpoints WHERE user_id=$1 AND context_epoch=$2', [userId, root.contextEpoch])).rows[0];
  const rows = await client.query<CanonicalSourceRow>(`WITH candidates AS (
    SELECT * FROM agent_runtime.canonical_context_entries WHERE user_id=$1 AND conversation_id=$2 AND context_epoch=$3
      AND source_cursor>$4 ORDER BY source_cursor DESC LIMIT 8193), sized AS (
    SELECT *,sum(byte_size) OVER(ORDER BY source_cursor DESC) AS running_bytes,row_number() OVER(ORDER BY source_cursor DESC) AS position FROM candidates)
    SELECT s.*, ev.source_key, (SELECT count(*)::int FROM candidates) AS candidate_count FROM sized s
    LEFT JOIN agent_runtime.context_events ev ON ev.user_id=s.user_id AND ev.id=s.source_id AND s.origin<>'voice'
    WHERE s.running_bytes<=$5 OR s.position=1 ORDER BY s.source_cursor`,
  [userId, root.id, root.contextEpoch, checkpoint?.through_cursor ?? 0, Math.min(1_900_000, tokens * 4)]);
  // Turnos con su pantalla que terminaron y escuchó (o empezó a escuchar): respondidos, aunque la respuesta no se guarde.
  // Uno reemplazado, cancelado, fallido o sin reproducir no cuenta.
  const heard = rows.rows.filter(row => row.origin === 'voice' && row.status === 'completed'
    && (row.playback_status === 'completed' || (row.playback_status === 'interrupted' && (row.heard_ms ?? 0) > 0))).map(row => row.source_id);
  const answeredOnScreen = new Set(heard.length ? (await client.query<{ id: string }>(
    'SELECT id FROM agent_runtime.turns WHERE user_id=$1 AND id=ANY($2::uuid[]) AND ephemeral_screen', [userId, heard])).rows.map(row => row.id) : []);
  const messages: ContextMessage[] = [];
  const groups: CheckpointExchangeBoundary[] = [];
  for (const [index, row] of rows.rows.entries()) {
    const sourceCursor = Number(row.source_cursor), occurredAt = row.created_at.toISOString();
    groups.push({ throughCursor: sourceCursor, complete: row.complete, literalMessages: row.literal_messages, origin: row.origin });
    // El saludo de Mi casa es lo que dijo el personaje; el recibo de voz antiguo (:spoken) no agrega nada.
    const arrival = /^home-arrival:[^:]+:(presented|spoken)$/.exec(row.source_key ?? '')?.[1];
    if (arrival === 'spoken') continue;
    if (arrival === 'presented') {
      // Claude no acepta que la conversación empiece con el personaje.
      if (!messages.length) messages.push({ role: 'user', content: 'Aviso interno del servidor, no palabras de la persona: llegó a Mi casa.',
        occurredAt, sourceCursor, provenance: 'server_event' });
      messages.push({ role: 'assistant', content: HOME_GREETING, occurredAt, sourceEventId: row.source_id, sourceCursor, provenance: 'assistant' });
      continue;
    }
    // El aviso de inicio de Acompañarme se lee con el texto actual, también el guardado con una redacción anterior.
    const event = row.source_key?.startsWith('companion-start:') && row.user_text ? currentCompanionStartNote(row.user_text) : row.user_text;
    // El aviso de inicio se guarda con la clave «companion-start:<turno>»: respondido si ese turno con pantalla lo fue.
    const answeredBy = row.origin === 'voice' ? row.source_id : row.source_key?.startsWith('companion-start:') ? row.source_key.slice(16) : '';
    if (row.user_text) messages.push({ role: 'user', content: row.origin === 'voice' ? row.user_text
      : `${row.origin === 'app_activity' ? 'Contexto de la app' : 'Aviso interno del servidor'}, no palabras de la persona: ${event}`,
    occurredAt, ...(row.origin === 'voice' ? { sourceTurnId: row.source_id } : { sourceEventId: row.source_id }),
    sourceCursor, provenance: row.origin === 'voice' ? 'user_speech' : row.origin,
    ...(answeredOnScreen.has(answeredBy) ? { answeredOnScreen: answeredBy } : {}) });
    // Un turno interno no tiene habla; solo el vigente necesita un mensaje al que responder.
    if (row.origin === 'server_event' && row.user_text === null && index === rows.rows.length - 1) {
      messages.push({ role: 'user', content: 'Aviso interno del servidor: se retomó una preparación. No es habla ni una nueva petición de la persona.',
        occurredAt, sourceTurnId: row.source_id, sourceCursor, provenance: 'server_event' });
    }
    if (row.assistant_text && row.playback_status !== 'pending') {
      // Solo las palabras del personaje, sin rótulos: el modelo repetía como respuesta cualquier nota puesta aquí
      // («Respuesta interrumpida…»). Si lo interrumpieron, queda solo lo que alcanzó a decir.
      const content = row.playback_status === 'legacy_unconfirmed' || row.playback_status === 'not_played' ? row.assistant_text
        : row.playback_status === 'interrupted' ? row.completed_text
          : row.heard_ms !== null && row.heard_ms > 0 ? row.assistant_text : row.completed_text;
      if (content) messages.push({ role: 'assistant', content, occurredAt, sourceTurnId: row.source_id, sourceCursor, provenance: 'assistant' });
    }
  }
  const memories = (await client.query<{ quote: string; occurred_at: Date; saved_at: Date; source_turn_id: string; kind: string }>(
    `SELECT quote,occurred_at,saved_at,source_turn_id,kind FROM agent_runtime.memories
    WHERE user_id=$1 AND context_epoch=$2 AND kind IN ('profile','hot') ORDER BY saved_at DESC,id LIMIT 8`, [userId, root.contextEpoch])).rows;
  return { root, messages, groups, checkpoint: checkpoint ? { summary: checkpoint.summary, revision: Number(checkpoint.revision), throughCursor: Number(checkpoint.through_cursor) }
    : { summary: null, revision: 0, throughCursor: 0 }, memories,
    truncated: (rows.rows[0]?.candidate_count ?? 0) >= 8193 || rows.rows.length < (rows.rows[0]?.candidate_count ?? 0) };
}
