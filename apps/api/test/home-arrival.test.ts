import { randomUUID } from 'node:crypto';
import { afterAll,beforeAll,beforeEach,describe,expect,it } from 'vitest';
import { HOME_GREETING } from '@mundoazul/shared';
import { HomeArrivalStore } from '../src/agent-runtime/postgres/home-arrivals.js';
import { AgentConversationStore } from '../src/agent-runtime/postgres/conversations.js';
import { agentTestDatabase } from './agent-test-db.js';
import { inAgentTransaction } from '../src/agent-runtime/postgres/transaction.js';

const database=agentTestDatabase(),person={userId:'home-arrival-one',sessionId:'home-arrival-session'},other={userId:'home-arrival-two',sessionId:'home-arrival-other'};
describe.runIf(database)('first-home admission, receipts and canonical context',()=>{
  const pool=database?.pool!,store=new HomeArrivalStore(pool),conversations=new AgentConversationStore(pool);
  beforeAll(async()=>{
    await database!.migrate();
    for(const p of [person,other])await pool.query('INSERT INTO public."user"(id,name,email) VALUES($1,$1,$2) ON CONFLICT DO NOTHING',[p.userId,p.userId+'@example.invalid']);
  });
  beforeEach(async()=>{
    await pool.query('DELETE FROM agent_runtime.home_arrivals WHERE user_id=ANY($1::text[])',[[person.userId,other.userId]]);
    await pool.query('DELETE FROM agent_runtime.conversations WHERE user_id=ANY($1::text[])',[[person.userId,other.userId]]);
    for(const p of [person,other])await pool.query(`INSERT INTO public.session(id,token,user_id,expires_at) VALUES($1,$1,$2,clock_timestamp()+interval '1 hour')
      ON CONFLICT(id) DO UPDATE SET expires_at=excluded.expires_at`,[p.sessionId,p.userId]);
  });
  afterAll(async()=>{await pool.end();});
  it('reserves, admits once and puts the shown greeting in the conversation as the avatar\'s own words',async()=>{
    const offered=await store.offer(person);expect(offered?.text).toBe(HOME_GREETING);
    expect((await store.offer(person))?.id).toBe(offered!.id);
    expect((await conversations.context(person)).messages).toEqual([]);
    expect(await store.start(person,offered!.id)).toEqual({created:true});
    expect(await store.start(person,offered!.id)).toEqual({created:false});
    expect(await store.offer(person)).toBeNull();
    expect((await conversations.context(person)).messages).toEqual([]);
    await store.receipt(person,offered!.id,'presented');await store.receipt(person,offered!.id,'presented');
    // Claude no acepta empezar con el personaje: un aviso de llegada va antes del saludo.
    const shown=[{role:'user',provenance:'server_event',content:'Aviso interno del servidor, no palabras de la persona: llegó a Mi casa.'},
      {role:'assistant',provenance:'assistant',content:HOME_GREETING}];
    let context=await conversations.context(person);expect(context.messages).toMatchObject(shown);expect(context.messages).toHaveLength(2);
    // Terminar de reproducirlo no agrega otro aviso.
    await store.receipt(person,offered!.id,'spoken');await store.receipt(person,offered!.id,'spoken');
    context=await conversations.context(person);expect(context.messages).toMatchObject(shown);expect(context.messages).toHaveLength(2);
    expect((await pool.query(`SELECT count(*)::int AS n FROM agent_runtime.context_events WHERE user_id=$1 AND source_key LIKE '%:spoken'`,[person.userId])).rows[0].n).toBe(0);
    expect((await pool.query('SELECT count(*)::int AS n FROM agent_runtime.turns WHERE user_id=$1',[person.userId])).rows[0].n).toBe(0);
    // Luego habla la persona: aviso de llegada, saludo y su frase.
    const turn=await conversations.begin(person,{clientTurnId:randomUUID(),text:'Hola',surface:'app'});
    context=await conversations.context(person);
    expect(context.messages.map(m=>m.role)).toEqual(['user','assistant','user']);
    await conversations.finish(person,turn,'completed');
  });
  it('does not replay a start after the response was lost or a different session reopens the house',async()=>{
    const offered=await store.offer(person);await store.start(person,offered!.id);
    const second={...person,sessionId:'home-arrival-new-session'};
    // Renueva la sesión si quedó de una corrida anterior: vencida, la base respondería lease_lost.
    await pool.query('INSERT INTO public.session(id,token,user_id,expires_at) VALUES($1,$1,$2,clock_timestamp()+interval \'1 hour\') ON CONFLICT(id) DO UPDATE SET expires_at=excluded.expires_at',[second.sessionId,second.userId]);
    expect(await store.offer(second)).toBeNull();
    expect((await conversations.context(person)).messages).toEqual([]);
  });
  it('gives a near-expiry reservation a fresh delivery window without extending a repeated start',async()=>{
    const offered=await store.offer(person);
    await pool.query("UPDATE agent_runtime.home_arrivals SET lease_until=clock_timestamp()+interval '2 seconds' WHERE user_id=$1",[person.userId]);
    expect((await store.offer(person))!.id).toBe(offered!.id);
    expect(await store.start(person,offered!.id)).toEqual({created:true});
    const admitted=(await pool.query('SELECT lease_until,lease_until>clock_timestamp()+interval \'80 seconds\' AS fresh FROM agent_runtime.home_arrivals WHERE user_id=$1',[person.userId])).rows[0];
    expect(admitted.fresh).toBe(true);
    expect(await store.start(person,offered!.id)).toEqual({created:false});
    expect((await pool.query('SELECT lease_until FROM agent_runtime.home_arrivals WHERE user_id=$1',[person.userId])).rows[0].lease_until).toEqual(admitted.lease_until);
    await store.receipt(person,offered!.id,'presented');await store.receipt(person,offered!.id,'spoken');
    expect((await conversations.context(person)).messages.at(-1)).toMatchObject({role:'assistant',content:HOME_GREETING});
  });
  it('fences another person, an expired session, an expired reservation and a superseding turn',async()=>{
    const offered=await store.offer(person);
    await expect(store.start(other,offered!.id)).rejects.toMatchObject({code:'not_found'});
    await pool.query("UPDATE agent_runtime.home_arrivals SET lease_until=clock_timestamp()-interval '1 second' WHERE user_id=$1",[person.userId]);
    await expect(store.start(person,offered!.id)).rejects.toMatchObject({code:'lease_lost'});
    const renewed=await store.offer(person);expect(renewed!.id).not.toBe(offered!.id);
    await conversations.begin(person,{clientTurnId:randomUUID(),text:'Hola',surface:'app'});
    await expect(store.start(person,renewed!.id)).rejects.toMatchObject({code:'lease_lost'});
    await pool.query("UPDATE public.session SET expires_at=clock_timestamp()-interval '1 second' WHERE id=$1",[person.sessionId]);
    await expect(store.offer(person)).rejects.toMatchObject({code:'lease_lost'});
  });
  it('does not greet over an active conversation and rejects speech before a rendered greeting',async()=>{
    const turn=await conversations.begin(person,{clientTurnId:randomUUID(),text:'Conversemos',surface:'app'});
    expect(await store.offer(person)).toBeNull();await conversations.finish(person,turn,'completed');
    await conversations.recordPlayback(person,turn.id,{heardMs:0,interrupted:false});
    const offered=await store.offer(person);expect(offered).not.toBeNull();
    await store.start(person,offered!.id);
    await expect(store.receipt(person,offered!.id,'spoken')).rejects.toMatchObject({code:'conflict'});
  });
  it('isolates delivery metadata even without a user predicate and erases it with the account',async()=>{
    await store.offer(person);await store.offer(other);
    const seen=await inAgentTransaction(pool,person,client=>client.query('SELECT user_id FROM agent_runtime.home_arrivals'));
    expect(seen.rows).toEqual([{user_id:person.userId}]);
    for(const target of [person.userId,other.userId])await expect(inAgentTransaction(pool,person,client=>client.query('DELETE FROM agent_runtime.home_arrivals WHERE user_id=$1',[target]))).rejects.toMatchObject({code:'42501'});
    await pool.query('DELETE FROM public."user" WHERE id=$1',[other.userId]);
    expect((await pool.query('SELECT count(*)::int AS n FROM agent_runtime.home_arrivals WHERE user_id=$1',[other.userId])).rows[0].n).toBe(0);
  });
});
