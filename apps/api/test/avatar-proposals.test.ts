import { randomUUID } from 'node:crypto';
import { CONSENTS,DEFAULT_AVATAR,type AgentRuntimeSnapshot } from '@mundoazul/shared';
import { afterAll,beforeAll,beforeEach,describe,expect,it } from 'vitest';
import { AvatarProposalStore } from '../src/avatar-ai/proposal-store.js';
import { AgentAttemptStore } from '../src/agent-runtime/postgres/attempts.js';
import { agentTestDatabase } from './agent-test-db.js';
import { saveAvatarRecord } from '../src/me/avatar-record.js';
const database=agentTestDatabase(),owner={userId:'avatar-proposal-person',sessionId:'avatar-proposal-session'},other={userId:'avatar-proposal-other',sessionId:'avatar-proposal-other-session'};
describe.runIf(database)('durable piece drafts and canonical paid-step keys without storing photos',()=>{
  const pool=database?.pool!,store=new AvatarProposalStore(pool),attempts=new AgentAttemptStore(pool);
  beforeAll(async()=>{
    await database!.migrate();for(const p of[owner,other])await pool.query('INSERT INTO public."user"(id,name,email) VALUES($1,$1,$2) ON CONFLICT DO NOTHING',[p.userId,p.userId+'@example.invalid']);
    await pool.query(`INSERT INTO agent_runtime.rate_cards(runtime_digest,model_id,provider_id,remote_id) VALUES($1,'avatar-proposal-fixture','fixture','fixture') ON CONFLICT DO NOTHING`,['d'.repeat(64)]);
  });
  beforeEach(async()=>{
    await pool.query('DELETE FROM public.avatars WHERE user_id=ANY($1::text[])',[[owner.userId,other.userId]]);
    await pool.query('DELETE FROM public.avatar_proposals WHERE user_id=ANY($1::text[])',[[owner.userId,other.userId]]);
    await pool.query('DELETE FROM agent_runtime.provider_attempts WHERE user_id=ANY($1::text[])',[[owner.userId,other.userId]]);
    await pool.query('DELETE FROM public.consents WHERE user_id=ANY($1::text[])',[[owner.userId,other.userId]]);
    await pool.query('INSERT INTO public.consents(user_id,kind,version,accepted) VALUES($1,\'fotos\',$2,true)',[owner.userId,CONSENTS.fotos.version]);
    for(const p of[owner,other])await pool.query(`INSERT INTO public.session(id,token,user_id,expires_at) VALUES($1,$1,$2,clock_timestamp()+interval '1 hour') ON CONFLICT(id) DO UPDATE SET expires_at=excluded.expires_at`,[p.sessionId,p.userId]);
  });
  afterAll(async()=>{await pool.end();});
  it('recovers only pieces and the original revision after recreating the store; another account sees nothing',async()=>{
    const id=await store.save(owner,{operationId:randomUUID(),round:0,baseRevision:0,proposal:DEFAULT_AVATAR,changes:[],seesCane:false});
    const recovered=await new AvatarProposalStore(pool).latest(owner);
    expect(recovered).toMatchObject({id,config:DEFAULT_AVATAR,baseRevision:0,photosAvailable:false});expect(await store.latest(other)).toBeNull();
    expect(Object.keys((await pool.query('SELECT * FROM public.avatar_proposals WHERE user_id=$1',[owner.userId])).rows[0]).some(k=>/image|photo_data|render_data|uri/.test(k))).toBe(false);
    await store.discard(owner,id);expect(await store.latest(owner)).toBeNull();
  });
  it('keeps an attempted source key immutable across new process instances and cannot charge twice',async()=>{
    const snapshot={digest:'d'.repeat(64),configuration:{avatar:{model_id:'avatar-proposal-fixture'}}} as AgentRuntimeSnapshot,key='avatar:'+randomUUID()+':r0';
    await attempts.admit(owner,null,snapshot,'avatar',undefined,key);
    await expect(new AgentAttemptStore(pool).admit(owner,null,snapshot,'avatar',undefined,key)).rejects.toMatchObject({code:'conflict'});
    expect((await pool.query('SELECT count(*)::int AS n FROM agent_runtime.provider_attempts WHERE user_id=$1 AND source_key=$2',[owner.userId,key])).rows[0].n).toBe(1);
  });
  it('hides superseded recovery drafts after a save while preserving a still-open editor proposal',async()=>{
    const p1={...DEFAULT_AVATAR,hatColor:'#123456'},p2={...DEFAULT_AVATAR,hatColor:'#654321'};
    const first=await store.save(owner,{operationId:randomUUID(),round:0,baseRevision:0,proposal:p1,changes:[{field:'hatColor',before:'#FFFFFF',after:'#123456',reason:'Private photo inference'}],seesCane:true});
    const second=await store.save(owner,{operationId:randomUUID(),round:0,baseRevision:0,proposal:p2,changes:[],seesCane:false});
    expect((await pool.query('SELECT changes,sees_cane FROM public.avatar_proposals WHERE proposal_id=$1',[first])).rows[0]).toEqual({changes:[],sees_cane:false});
    await saveAvatarRecord(database!.db,owner.userId,p2,'fotos',{sessionId:owner.sessionId,baseRevision:0,operationId:randomUUID(),proposalId:second});
    expect(await store.latest(owner)).toBeNull();
    expect((await pool.query('SELECT count(*)::int AS n FROM public.avatar_proposals WHERE proposal_id=$1',[first])).rows[0].n).toBe(1);
    const consciouslyRebased=await saveAvatarRecord(database!.db,owner.userId,p1,'fotos',{sessionId:owner.sessionId,baseRevision:1,operationId:randomUUID(),proposalId:first});
    expect(consciouslyRebased.revision).toBe(2);
  });
});
