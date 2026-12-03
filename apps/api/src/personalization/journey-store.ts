import { createHash } from 'node:crypto';
import type pg from 'pg';
import { journeyWriteSchema, type JourneyResult } from '@mundoazul/shared';
import type { AgentIdentity,AgentTurn } from '../agent-runtime/conversation/ports.js';
import { inPersonTransaction } from '../db/person-transaction.js';
import { lockedRoot } from '../agent-runtime/postgres/conversation-root.js';
import { JourneyFailure } from './journey-failure.js';
import { readJourney } from './journey-reader.js';
import { changeGoal } from './journey-goals.js';
import { changeNote } from './journey-notes.js';
import { changePlan } from './journey-plans.js';
import { readMilestoneHistory } from './milestone-history.js';
import { markPersonalContext,personalTurnText } from './context-privacy.js';

export class JourneyStore {
  constructor(private readonly pool: pg.Pool) {}

  private transaction<T>(identity: AgentIdentity, action: (client: pg.PoolClient) => Promise<T>): Promise<T> {
    return inPersonTransaction(this.pool,identity,()=>new JourneyFailure('session_expired'),action);
  }
  read(identity: AgentIdentity) { return this.transaction(identity,client => readJourney(client,identity.userId)); }
  history(identity:AgentIdentity,milestoneId:unknown,before?:unknown){return this.transaction(identity,c=>readMilestoneHistory(c,identity.userId,milestoneId,before));}

  async write(identity: AgentIdentity, raw: unknown,turn?:AgentTurn): Promise<JourneyResult> {
    const parsed = journeyWriteSchema.safeParse(raw);
    if (!parsed.success) throw new JourneyFailure('invalid_input');
    const input = parsed.data;
    const digest = createHash('sha256').update(JSON.stringify(input.change)).digest('hex');
    return this.transaction(identity,async client => {
      await lockedRoot(client,identity.userId);
      if(turn)await personalTurnText(client,identity,turn);
      await client.query('INSERT INTO personalization.journey_state(user_id) VALUES($1) ON CONFLICT DO NOTHING', [identity.userId]);
      const state = (await client.query('SELECT revision FROM personalization.journey_state WHERE user_id=$1 FOR UPDATE', [identity.userId])).rows[0]!;
      const previous = (await client.query('SELECT request_digest FROM personalization.journey_operations WHERE user_id=$1 AND operation_id=$2', [identity.userId,input.operationId])).rows[0];
      if (previous) {
        if (previous.request_digest!==null && previous.request_digest!==digest) throw new JourneyFailure('operation_conflict');
        return { applied:false,snapshot:await readJourney(client,identity.userId) };
      }
      if (state.revision!==input.expectedRevision) throw new JourneyFailure('conflict');
      const recent = (await client.query(`SELECT count(*)::int AS n FROM personalization.journey_operations
        WHERE user_id=$1 AND created_at>clock_timestamp()-interval '1 minute'`, [identity.userId])).rows[0]!.n;
      if (recent>=30) throw new JourneyFailure('rate_limit');
      const change=input.change;
      const entityId = change.type==='save_note' || change.type==='delete_note' ? await changeNote(client,identity.userId,change)
        : change.type==='propose_plan' || change.type==='activate_plan' || change.type==='cancel_plan' ? await changePlan(client,identity.userId,change)
          : await changeGoal(client,identity.userId,change);
      const revision=state.revision+1;
      const root=await lockedRoot(client,identity.userId);
      if(turn)await markPersonalContext(client,identity.userId);
      await client.query('UPDATE personalization.journey_state SET revision=$2,updated_at=clock_timestamp() WHERE user_id=$1', [identity.userId,revision]);
      await client.query(`INSERT INTO personalization.journey_operations(user_id,operation_id,request_digest,entity_id,resulting_revision)
        VALUES($1,$2,$3,$4,$5)`, [identity.userId,input.operationId,change.type==='delete_goal'||change.type==='delete_note'?null:digest,entityId,revision]);
      // Un cambio hecho en la app se avisa al personaje; uno de sus herramientas ya está en su resultado.
      if(!turn)await client.query(`INSERT INTO agent_runtime.context_events(user_id,conversation_id,context_epoch,source_key,provenance,content)
        VALUES($1,$2,$3,$4,'app_activity',$5)`, [identity.userId,root.id,root.contextEpoch,`journey:${input.operationId}`,
      `La persona confirmó un cambio de objetivos, plan o notas, revisión ${revision}. Este aviso no contiene sus datos ni pide una respuesta.`]);
      return { applied:true,snapshot:await readJourney(client,identity.userId) };
    });
  }
}
