import { randomUUID } from 'node:crypto';
import { DEFAULT_AVATAR,toLegacyV3 } from '@mundoazul/shared';
import { afterAll,beforeAll,beforeEach,describe,expect,it } from 'vitest';
import { saveAvatarRecord } from '../src/me/avatar-record.js';
import { agentTestDatabase } from './agent-test-db.js';
const database=agentTestDatabase(),owner={userId:'avatar-revision-one',sessionId:'avatar-revision-session'};
describe.runIf(database)('avatar revision, legacy writes and session fence',()=>{
  const pool=database?.pool!,db=database?.db!;
  beforeAll(async()=>{await database!.migrate();await pool.query('INSERT INTO public."user"(id,name,email) VALUES($1,$1,$2) ON CONFLICT DO NOTHING',[owner.userId,'avatar-revision@example.invalid']);});
  beforeEach(async()=>{
    await pool.query('DELETE FROM public.avatars WHERE user_id=$1',[owner.userId]);
    await pool.query(`INSERT INTO public.session(id,token,user_id,expires_at) VALUES($1,$1,$2,clock_timestamp()+interval '1 hour')
      ON CONFLICT(id) DO UPDATE SET expires_at=excluded.expires_at`,[owner.sessionId,owner.userId]);
  });
  afterAll(async()=>{await pool.end();});
  const save=(config:unknown,baseRevision?:number,operationId=randomUUID())=>saveAvatarRecord(db,owner.userId,config,'manual',{sessionId:owner.sessionId,baseRevision,operationId});
  it('uses compare-and-swap and a lost-response retry cannot increment twice',async()=>{
    const operation=randomUUID(),first=await save(DEFAULT_AVATAR,0,operation);
    expect(first).toMatchObject({revision:1,avatar:{v:4}});expect(await save(DEFAULT_AVATAR,0,operation)).toEqual(first);
    // Guardar el personaje no deja un aviso en la conversación.
    expect((await pool.query(`SELECT count(*)::int AS n FROM agent_runtime.context_events WHERE user_id=$1 AND source_key LIKE 'avatar_guardado:%'`,[owner.userId])).rows[0].n).toBe(0);
    await expect(save({...DEFAULT_AVATAR,hatColor:'#123456'},0)).rejects.toMatchObject({status:409});
    await expect(save({...DEFAULT_AVATAR,hatColor:'#123456'},0,operation)).rejects.toMatchObject({status:409});
    expect((await pool.query('SELECT revision FROM public.avatars WHERE user_id=$1',[owner.userId])).rows[0].revision).toBe(1);
  });
  it('retains independent accessory colors through old-client writes',async()=>{
    const custom={...DEFAULT_AVATAR,hat:'gorra' as const,hatColor:'#123456',neckColor:'#ABCDEF'};
    await save(custom,0);
    const legacy=toLegacyV3(custom),result=await save({...legacy,mouth:'tranquila'});
    expect(result).toMatchObject({revision:2,avatar:{hatColor:'#123456',neckColor:'#ABCDEF',mouth:'tranquila'}});
  });
  it('does not allow a v4 write without a revision or with an expired session',async()=>{
    await expect(save(DEFAULT_AVATAR)).rejects.toMatchObject({status:400});
    await pool.query("UPDATE public.session SET expires_at=clock_timestamp()-interval '1 second' WHERE id=$1",[owner.sessionId]);
    await expect(save(DEFAULT_AVATAR,0)).rejects.toMatchObject({status:401});
    expect((await pool.query('SELECT count(*)::int AS n FROM public.avatars WHERE user_id=$1',[owner.userId])).rows[0].n).toBe(0);
  });
});
