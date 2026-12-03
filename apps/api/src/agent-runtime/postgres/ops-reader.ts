import type pg from 'pg';
import type { AgentOpsContact, AgentOpsContactDetail, AgentOpsTurnDetail, AgentOpsCosts, AgentOpsBackground,
  AgentOpsCheckpoint, AgentOpsMemory, AgentOpsActivity } from '@mundoazul/shared';
import type { AgentIdentity } from '../conversation/ports.js';
import { RuntimeConfigurationFailure } from '../runtime/validation.js';
import { inOpsTransaction } from './ops-transaction.js';
import { privateConversation, maskPersonal } from './ops-privacy.js';

const numeric = new Set(['context_epoch', 'generation', 'source_cursor', 'through_cursor', 'revision', 'pressure_target']);
const json = <T>(value: unknown): T => JSON.parse(JSON.stringify(value, (key, item: unknown) =>
  numeric.has(key) && typeof item === 'string' && /^\d+$/.test(item) ? Number(item) : item)) as T;
const contactQuery = `SELECT r.user_id AS id,u.name,r.conversation_id,r.context_epoch::int,r.last_activity_at,
 (SELECT count(*)::int FROM agent_runtime.turns t WHERE t.user_id=r.user_id AND t.context_epoch=r.context_epoch) AS turns
 FROM agent_runtime.conversation_roots r JOIN public."user" u ON u.id=r.user_id`;
const activityQuery = `SELECT c.id,c.turn_id,c.step,c.ordinal,c.name,c.call,c.status,c.created_at,c.finished_at,r.result
 FROM agent_runtime.tool_calls c LEFT JOIN agent_runtime.tool_results r ON r.activity_id=c.id AND r.user_id=c.user_id`;
const attemptsQuery = `SELECT a.*,r.provider_id,r.remote_id FROM agent_runtime.provider_attempts a JOIN agent_runtime.rate_cards r ON r.id=a.rate_card_id`;

export class AgentOpsReader {
  constructor(private readonly pool: pg.Pool) {}
  me(identity: AgentIdentity) {
    return inOpsTransaction(this.pool, identity, false, async (client, role) => {
      const runtime = (await client.query('SELECT revision::int,digest FROM agent_runtime.runtime_configuration WHERE singleton')).rows[0];
      return { user_id: identity.userId, role, runtime };
    });
  }
  contacts(identity: AgentIdentity, query = '', before?: string): Promise<AgentOpsContact[]> {
    return inOpsTransaction(this.pool, identity, false, async client => json((await client.query(`${contactQuery}
      WHERE ($1='' OR u.name ILIKE '%'||$1||'%') AND ($2::text IS NULL OR r.user_id>$2)
      ORDER BY r.user_id LIMIT 50`, [query.slice(0, 120), before ?? null])).rows));
  }
  contact(identity: AgentIdentity, userId: string, before?: number): Promise<AgentOpsContactDetail> {
    return inOpsTransaction(this.pool, identity, false, async client => {
      const contact = (await client.query(`${contactQuery} WHERE r.user_id=$1`, [userId])).rows[0];
      if (!contact) throw new RuntimeConfigurationFailure('not_found');
      const turns = (await client.query(`SELECT * FROM agent_runtime.turns WHERE user_id=$1 AND context_epoch=$2
        AND ($3::bigint IS NULL OR source_cursor<$3) ORDER BY source_cursor DESC LIMIT 50`, [userId, contact.context_epoch, before ?? null])).rows.reverse();
      const ids = turns.map(turn => turn.id as string);
      const messages = (await client.query(`SELECT id,turn_id,role,content,is_partial,created_at FROM agent_runtime.messages
        WHERE user_id=$1 AND turn_id=ANY($2::uuid[]) ORDER BY created_at,role DESC`, [userId, ids])).rows;
      const activities = (await client.query(`${activityQuery} WHERE c.user_id=$1 AND c.turn_id=ANY($2::uuid[])
        ORDER BY c.created_at,c.step,c.ordinal`, [userId, ids])).rows.map(activity => ({ ...activity, result: null, detail_available: true }));
      const events = (await client.query(`SELECT * FROM agent_runtime.context_events WHERE user_id=$1 AND context_epoch=$2
        ORDER BY source_cursor DESC LIMIT 50`, [userId, contact.context_epoch])).rows.reverse();
      const detail = { contact, turns, messages, activities, context_events: events,
        before: turns.length === 50 ? Number(turns[0]?.source_cursor) : null };
      return json(await privateConversation(client, userId) ? maskPersonal(detail) : detail);
    });
  }
  turn(identity: AgentIdentity, userId: string, turnId: string): Promise<AgentOpsTurnDetail> {
    return inOpsTransaction(this.pool, identity, false, async client => {
      const turn = (await client.query(`SELECT t.* FROM agent_runtime.turns t JOIN agent_runtime.conversation_roots r ON r.user_id=t.user_id
        WHERE t.user_id=$1 AND t.id=$2 AND t.context_epoch=r.context_epoch`, [userId, turnId])).rows[0];
      if (!turn) throw new RuntimeConfigurationFailure('not_found');
      const messages = (await client.query('SELECT * FROM agent_runtime.messages WHERE user_id=$1 AND turn_id=$2 ORDER BY created_at,role DESC', [userId, turnId])).rows;
      const trace = (await client.query(`SELECT e.id,e.kind,e.step,e.elapsed_ms,e.created_at,
        CASE WHEN p.event_id IS NULL THEN 'unavailable' WHEN p.expires_at<=clock_timestamp() THEN 'expired' ELSE 'recorded' END AS payload_state,
        p.expires_at,NULL AS payload FROM agent_runtime.trace_events e LEFT JOIN agent_runtime.trace_payloads p ON p.event_id=e.id
        WHERE e.user_id=$1 AND e.turn_id=$2 ORDER BY e.created_at,e.id LIMIT 251`, [userId, turnId])).rows;
      const activities = (await client.query(`${activityQuery} WHERE c.user_id=$1 AND c.turn_id=$2 ORDER BY c.step,c.ordinal`, [userId, turnId])).rows;
      const inputs = (await client.query(`SELECT id,step,runtime_digest,created_at FROM agent_runtime.model_inputs
        WHERE user_id=$1 AND turn_id=$2 ORDER BY created_at`, [userId, turnId])).rows;
      for (const input of inputs) {
        input.tools = (await client.query(`SELECT i.activity_id,coalesce(i.model_result,r.result) AS model_result
          FROM agent_runtime.tool_inclusions i JOIN agent_runtime.tool_results r ON r.activity_id=i.activity_id
          WHERE i.user_id=$1 AND i.input_id=$2 ORDER BY i.activity_id LIMIT 200`, [userId, input.id])).rows;
        input.events = (await client.query('SELECT event_id,model_role,content FROM agent_runtime.model_events WHERE user_id=$1 AND input_id=$2 LIMIT 100', [userId, input.id])).rows;
      }
      const attempts = (await client.query(`${attemptsQuery} WHERE a.user_id=$1 AND a.turn_id=$2 ORDER BY a.created_at`, [userId, turnId])).rows;
      const detail = { turn, messages, trace, activities, inputs, attempts };
      return json(await privateConversation(client, userId) ? maskPersonal(detail) : detail);
    });
  }
  trace(identity: AgentIdentity, userId: string, eventId: string) {
    return inOpsTransaction(this.pool, identity, false, async client => {
      const event = (await client.query(`SELECT e.id,e.kind,e.step,e.elapsed_ms,e.created_at,
        CASE WHEN p.event_id IS NULL THEN 'unavailable' WHEN p.expires_at<=clock_timestamp() THEN 'expired' ELSE 'recorded' END AS payload_state,
        p.expires_at,CASE WHEN p.expires_at>clock_timestamp() THEN p.payload ELSE NULL END AS payload
        FROM agent_runtime.trace_events e JOIN agent_runtime.turns t ON t.id=e.turn_id AND t.user_id=e.user_id
        JOIN agent_runtime.conversation_roots r ON r.user_id=t.user_id LEFT JOIN agent_runtime.trace_payloads p ON p.event_id=e.id
        WHERE e.user_id=$1 AND e.id=$2 AND t.context_epoch=r.context_epoch`, [userId, eventId])).rows[0];
      if (!event) throw new RuntimeConfigurationFailure('not_found');
      return json(await privateConversation(client, userId) ? maskPersonal(event) : event);
    });
  }
  activity(identity: AgentIdentity, userId: string, activityId: string): Promise<AgentOpsActivity> {
    return inOpsTransaction(this.pool, identity, false, async client => {
      const row = (await client.query(`${activityQuery} JOIN agent_runtime.conversation_roots root ON root.user_id=c.user_id
        WHERE c.user_id=$1 AND c.id=$2 AND c.context_epoch=root.context_epoch`, [userId, activityId])).rows[0];
      if (!row) throw new RuntimeConfigurationFailure('not_found');
      return json(await privateConversation(client, userId) ? maskPersonal(row) : row);
    });
  }
  memory(identity: AgentIdentity, userId: string): Promise<{ checkpoint: AgentOpsCheckpoint; memories: AgentOpsMemory[] }> {
    return inOpsTransaction(this.pool, identity, false, async client => {
      const root = (await client.query('SELECT * FROM agent_runtime.conversation_roots WHERE user_id=$1', [userId])).rows[0];
      if (!root) throw new RuntimeConfigurationFailure('not_found');
      const checkpoint = (await client.query(`SELECT r.context_epoch::int,coalesce(c.revision,0)::int AS revision,c.summary,
        coalesce(c.through_cursor,0)::float8 AS through_cursor,c.pressure_target::float8,c.pressure_evidence,c.blocked_reason,
        coalesce(c.updated_at,r.last_activity_at) AS updated_at,
        (SELECT count(*)::int FROM agent_runtime.turns t WHERE t.user_id=r.user_id AND t.context_epoch=r.context_epoch AND t.source_cursor>coalesce(c.through_cursor,0)) AS literal_entries,
        (SELECT count(*)::int FROM agent_runtime.turns t LEFT JOIN agent_runtime.curator_state cs ON cs.user_id=t.user_id
          WHERE t.user_id=r.user_id AND t.context_epoch=r.context_epoch AND t.source_cursor>coalesce(cs.through_cursor,0) AND t.status<>'active') AS pending_curator
        FROM agent_runtime.conversation_roots r LEFT JOIN agent_runtime.checkpoints c ON c.user_id=r.user_id AND c.context_epoch=r.context_epoch WHERE r.user_id=$1`, [userId])).rows[0];
      const memories = (await client.query(`SELECT id,quote,source_turn_id,occurred_at,saved_at,tier FROM agent_runtime.memories
        WHERE user_id=$1 AND context_epoch=$2 ORDER BY saved_at DESC,id LIMIT 200`, [userId, root.context_epoch])).rows;
      const detail = { checkpoint, memories };
      return json(await privateConversation(client, userId) ? maskPersonal(detail) : detail);
    });
  }
  costs(identity: AgentIdentity, userId: string): Promise<AgentOpsCosts> {
    return inOpsTransaction(this.pool, identity, false, async client => {
      const person = (await client.query<{ complete: boolean }>(`SELECT u.created_at >=
        (SELECT min(created_at) FROM agent_runtime.runtime_versions) AS complete FROM public."user" u WHERE u.id=$1`, [userId])).rows[0];
      if (!person) throw new RuntimeConfigurationFailure('not_found');
      const rows = (await client.query(`SELECT operation,count(*)::int AS attempts,count(*) FILTER(WHERE amount IS NULL)::int AS unknown_attempts,
        coalesce(sum(amount),0)::text AS known_amount,CASE WHEN count(*) FILTER(WHERE amount IS NULL)=0 THEN coalesce(sum(amount),0)::text ELSE NULL END AS total_amount
        FROM agent_runtime.provider_attempts WHERE user_id=$1 GROUP BY operation ORDER BY operation`, [userId])).rows;
      const total = (await client.query(`SELECT count(*)::int AS attempts,count(*) FILTER(WHERE amount IS NULL)::int AS unknown_attempts,
        coalesce(sum(amount),0)::text AS known_amount,CASE WHEN count(*) FILTER(WHERE amount IS NULL)=0 THEN coalesce(sum(amount),0)::text ELSE NULL END AS total_amount
        FROM agent_runtime.provider_attempts WHERE user_id=$1`, [userId])).rows[0];
      return json({ ...total, total_amount: person.complete ? total.total_amount : null, currency: 'USD', operations: rows,
        coverage: { complete: person.complete === true, reason: person.complete ? null : 'La cuenta existía antes del registro de costos del motor; puede haber uso anterior sin registrar.' } });
    });
  }
  background(identity: AgentIdentity, userId: string): Promise<AgentOpsBackground> {
    return inOpsTransaction(this.pool, identity, false, async client => {
      const jobs = (await client.query(`SELECT j.*,round(extract(epoch FROM (started_at-created_at))*1000)::float8 AS queue_ms,
        round(extract(epoch FROM (finished_at-started_at))*1000)::float8 AS run_ms FROM agent_runtime.jobs j
        JOIN agent_runtime.conversation_roots r ON r.user_id=j.user_id WHERE j.user_id=$1 AND j.context_epoch=r.context_epoch ORDER BY j.created_at DESC LIMIT 100`, [userId])).rows;
      const ids = jobs.map(job => job.id as string);
      const events = (await client.query('SELECT * FROM agent_runtime.job_events WHERE user_id=$1 AND job_id=ANY($2::uuid[]) ORDER BY created_at DESC LIMIT 200', [userId, ids])).rows;
      const deliveries = (await client.query('SELECT * FROM agent_runtime.job_deliveries WHERE user_id=$1 AND event_id=ANY($2::uuid[]) ORDER BY created_at DESC LIMIT 400', [userId, events.map(event => event.id as string)])).rows;
      const detail = { jobs, events, deliveries };
      return json(await privateConversation(client, userId) ? maskPersonal(detail) : detail);
    });
  }
}
