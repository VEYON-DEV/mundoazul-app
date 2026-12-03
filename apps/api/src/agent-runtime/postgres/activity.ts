import type pg from 'pg';
import type { AgentIdentity, AgentTurn } from '../conversation/ports.js';
import { AgentStoreFailure } from '../conversation/ports.js';
import type { StepExchange, StepRequest, StepToolCall } from '../engine/model.js';
import { ToolImageResult } from '../engine/model-images.js';
import { inAgentTransaction } from './transaction.js';

async function admittedTurn(client: pg.PoolClient, identity: AgentIdentity, turn: AgentTurn, active: boolean) {
  const exists = await client.query(`SELECT 1 FROM agent_runtime.turns t JOIN agent_runtime.conversation_roots r ON r.user_id=t.user_id
    WHERE t.user_id=$1 AND t.id=$2 AND t.session_id=$3 AND t.generation=$4 AND t.context_epoch=r.context_epoch
    AND (NOT $5 OR t.status='active')`, [identity.userId, turn.id, identity.sessionId, turn.generation, active]);
  if (!exists.rowCount) throw new AgentStoreFailure('lease_lost');
}

export class AgentActivityStore {
  private readonly ephemeral=new Map<string,{user:string;session:string;turn:string;call:string;expiresAt:number}>();
  constructor(private readonly pool: pg.Pool) {}
  retireEphemeral(turnId:string){for(const[id,entry]of this.ephemeral)if(entry.turn===turnId)this.ephemeral.delete(id);}
  // The original arguments exist only for this live turn; a process restart cannot replay a screen effect.
  private persisted(turn:AgentTurn,call:StepToolCall){return turn.ephemeralScreen?{id:call.id,name:call.name,input:{omitted:true}}:call;}
  private requireEphemeral(identity:AgentIdentity,turn:AgentTurn,id:string,call:StepToolCall){
    if(!turn.ephemeralScreen)return;
    const item=this.ephemeral.get(id);
    if(!item||item.user!==identity.userId||item.session!==identity.sessionId||item.turn!==turn.id||item.expiresAt<=Date.now()
      ||item.call!==JSON.stringify(call))throw new AgentStoreFailure('conflict');
  }
  recordInput(identity: AgentIdentity, turn: AgentTurn, step: number, request: StepRequest, runtimeDigest: string,
    events: readonly { id: string; content: string; role?: 'user' | 'assistant' }[] = []): Promise<string> {
    return inAgentTransaction(this.pool, identity, async client => {
      await admittedTurn(client, identity, turn, true);
      const input = (await client.query<{ id: string }>(`INSERT INTO agent_runtime.model_inputs(user_id,turn_id,step,runtime_digest)
        VALUES($1,$2,$3,$4) RETURNING id`, [identity.userId, turn.id, step, runtimeDigest])).rows[0]!;
      for (const exchange of [...request.history?.flatMap(group => group.exchanges) ?? [], ...request.exchanges]) {
        if (!exchange.activityId) throw new AgentStoreFailure('conflict');
        this.requireEphemeral(identity,turn,exchange.activityId,exchange.call);
        const modelResult = exchange.result instanceof ToolImageResult ? exchange.result.text : exchange.result;
        const included = await client.query(`INSERT INTO agent_runtime.tool_inclusions(user_id,input_id,activity_id,model_result)
          SELECT c.user_id,$2,c.id,CASE WHEN r.result=$4::jsonb THEN NULL ELSE $4::jsonb END
          FROM agent_runtime.tool_calls c JOIN agent_runtime.tool_results r ON r.activity_id=c.id AND r.user_id=c.user_id
          WHERE c.user_id=$1 AND c.id=$3 AND c.context_epoch=$5 AND c.call=$6::jsonb RETURNING activity_id`,
        [identity.userId, input.id, exchange.activityId, JSON.stringify(modelResult), turn.contextEpoch, JSON.stringify(this.persisted(turn,exchange.call))]);
        if (!included.rowCount) throw new AgentStoreFailure('conflict');
      }
      for (const event of events) {
        const included = await client.query(`INSERT INTO agent_runtime.model_events(user_id,input_id,event_id,model_role,content)
          SELECT user_id,$2,id,$6,$4 FROM agent_runtime.context_events WHERE user_id=$1 AND id=$3 AND context_epoch=$5 RETURNING event_id`,
        [identity.userId, input.id, event.id, event.content, turn.contextEpoch, event.role ?? 'user']);
        if (!included.rowCount) throw new AgentStoreFailure('conflict');
      }
      return input.id;
    });
  }
  async admit(identity: AgentIdentity, turn: AgentTurn, step: number, ordinal: number, call: StepToolCall): Promise<string> {
    for(const[id,item]of this.ephemeral)if(item.expiresAt<=Date.now())this.ephemeral.delete(id);
    if(turn.ephemeralScreen&&this.ephemeral.size>=32)throw new AgentStoreFailure('conflict');
    const id=await inAgentTransaction(this.pool, identity, async client => {
      await admittedTurn(client, identity, turn, true);
      const inserted = (await client.query<{ id: string }>(`INSERT INTO agent_runtime.tool_calls
        (user_id,conversation_id,turn_id,context_epoch,step,ordinal,call_id,name,call) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)
        ON CONFLICT DO NOTHING RETURNING id`, [identity.userId, turn.conversationId, turn.id, turn.contextEpoch,
        step, ordinal, call.id, call.name, JSON.stringify(this.persisted(turn,call))])).rows[0];
      if (!inserted) throw new AgentStoreFailure('conflict');
      return inserted.id;
    });
    if(turn.ephemeralScreen)this.ephemeral.set(id,{user:identity.userId,session:identity.sessionId,turn:turn.id,call:JSON.stringify(call),expiresAt:Date.now()+90000});
    return id;
  }
  complete(identity: AgentIdentity, turn: AgentTurn, activityId: string, exchange: StepExchange): Promise<void> {
    return inAgentTransaction(this.pool, identity, async client => {
      // Settle the actual public result even after interruption; it is not a fresh effect admission.
      await admittedTurn(client, identity, turn, false);
      this.requireEphemeral(identity,turn,activityId,exchange.call);
      const inserted = await client.query(`INSERT INTO agent_runtime.tool_results(activity_id,user_id,result)
        SELECT id,user_id,$4 FROM agent_runtime.tool_calls WHERE user_id=$1 AND turn_id=$2 AND id=$3 AND call=$5::jsonb
        ON CONFLICT DO NOTHING RETURNING activity_id`, [identity.userId, turn.id, activityId, JSON.stringify(exchange.result), JSON.stringify(this.persisted(turn,exchange.call))]);
      if (!inserted.rowCount) {
        const identical = await client.query(`SELECT 1 FROM agent_runtime.tool_results r JOIN agent_runtime.tool_calls c ON c.id=r.activity_id
          WHERE r.user_id=$1 AND r.activity_id=$2 AND r.result=$3::jsonb AND c.turn_id=$4 AND c.call=$5::jsonb`,
          [identity.userId, activityId, JSON.stringify(exchange.result), turn.id, JSON.stringify(this.persisted(turn,exchange.call))]);
        if (!identical.rowCount) throw new AgentStoreFailure('conflict');
      }
      await client.query("UPDATE agent_runtime.tool_calls SET status='completed',finished_at=clock_timestamp() WHERE user_id=$1 AND id=$2", [identity.userId, activityId]);
    });
  }
  history(identity: AgentIdentity, epoch: number, turnIds?: readonly string[]) {
    return inAgentTransaction(this.pool, identity, async client => (await client.query<{
      activity_id: string; turn_id: string; source_event_id: string | null; step: number; call: StepToolCall; result: unknown;
    }>(`SELECT c.id AS activity_id,c.turn_id,e.context_event_id AS source_event_id,c.step,c.call,r.result FROM agent_runtime.tool_calls c
      JOIN agent_runtime.tool_results r ON r.activity_id=c.id AND r.user_id=c.user_id
      JOIN agent_runtime.turns source_turn ON source_turn.user_id=c.user_id AND source_turn.id=c.turn_id AND NOT source_turn.ephemeral_screen
      LEFT JOIN agent_runtime.job_deliveries d ON d.user_id=c.user_id AND d.reentry_turn_id=c.turn_id AND d.channel='avatar_speech'
      LEFT JOIN agent_runtime.job_events e ON e.id=d.event_id AND e.user_id=c.user_id
      WHERE c.user_id=$1 AND c.context_epoch=$2 AND ($3::uuid[] IS NULL OR c.turn_id=ANY($3::uuid[]))
      ORDER BY c.created_at,c.step,c.ordinal LIMIT 16384`, [identity.userId, epoch, turnIds ?? null])).rows);
  }
  fail(identity: AgentIdentity, turn: AgentTurn, activityId: string, unknown: boolean): Promise<void> {
    return inAgentTransaction(this.pool, identity, async client => {
      await admittedTurn(client, identity, turn, false);
      const message = unknown ? 'El resultado de esta operación quedó sin confirmar. Puede haberse realizado. No la repitas automáticamente; consulta su estado.'
        : 'La herramienta no pudo completar esta consulta. No hay una acción confirmada. Puedes responder con el contexto disponible.';
      await client.query(`INSERT INTO agent_runtime.tool_results(activity_id,user_id,result)
        SELECT id,user_id,$4::jsonb FROM agent_runtime.tool_calls WHERE user_id=$1 AND turn_id=$2 AND id=$3 AND status='admitted'
        ON CONFLICT DO NOTHING`, [identity.userId, turn.id, activityId, JSON.stringify(message)]);
      await client.query(`UPDATE agent_runtime.tool_calls SET status=$4,finished_at=clock_timestamp()
        WHERE user_id=$1 AND turn_id=$2 AND id=$3 AND status='admitted'`,
      [identity.userId, turn.id, activityId, unknown ? 'unknown' : 'failed']);
    });
  }
}
