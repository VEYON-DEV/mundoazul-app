import { randomUUID } from 'node:crypto';
import { beforeAll,beforeEach,afterAll,describe,expect,it } from 'vitest';
import { JuegoService } from '../src/juego/juego.service.js';
import { JourneyStore } from '../src/personalization/journey-store.js';
import { agentTestDatabase } from './agent-test-db.js';

const database=agentTestDatabase(),person={userId:'assessment-history-one',sessionId:'assessment-history-session'};
const answers={answers:{videollamada:'aun' as const},interests:[],music:[],goals:[]};
describe.runIf(database)('versioned initial questionnaire with current legacy projection',()=>{
  const pool=database?.pool!,game=new JuegoService(database?.db!),journey=new JourneyStore(pool);
  beforeAll(async()=>{
    await database!.migrate();await pool.query('INSERT INTO public."user"(id,name,email) VALUES($1,$1,$2) ON CONFLICT DO NOTHING',[person.userId,'assessment-history@example.invalid']);
  });
  beforeEach(async()=>{
    await pool.query('TRUNCATE public.assessments,personalization.journey_state CASCADE');
    await pool.query(`INSERT INTO public.session(id,token,user_id,expires_at) VALUES($1,$1,$2,clock_timestamp()+interval '1 hour')
      ON CONFLICT(id) DO UPDATE SET expires_at=excluded.expires_at`,[person.sessionId,person.userId]);
  });
  afterAll(async()=>{await pool.end();});
  it('keeps both applications instead of overwriting the earlier answers',async()=>{
    await game.saveAssessment(person.userId,{...answers,operationId:randomUUID()},person.sessionId);
    await game.saveAssessment(person.userId,{...answers,answers:{videollamada:'solo'},operationId:randomUUID()},person.sessionId);
    const snapshot=await journey.read(person);
    expect(snapshot.assessments).toHaveLength(2);expect(snapshot.assessments.map(a=>a.answers.videollamada)).toEqual(['solo','aun']);
    expect(snapshot.assessments.every(a=>a.instrument==='mundoazul-initial'&&a.version==='1')).toBe(true);
  });
  it('does not let a stale retry restore old answers or create a third application',async()=>{
    const first={...answers,operationId:randomUUID()};
    await game.saveAssessment(person.userId,first,person.sessionId);
    await game.saveAssessment(person.userId,{...answers,answers:{videollamada:'solo'},operationId:randomUUID()},person.sessionId);
    await game.saveAssessment(person.userId,first,person.sessionId);
    expect((await journey.read(person)).assessments).toHaveLength(2);
    expect((await pool.query('SELECT answers FROM public.assessments WHERE user_id=$1',[person.userId])).rows[0].answers).toEqual({videollamada:'solo'});
    await expect(game.saveAssessment(person.userId,{...first,answers:{videollamada:'ayuda'}},person.sessionId)).rejects.toMatchObject({status:409});
  });
  it('accepts old clients without an operation ID and retains each explicit submission',async()=>{
    await game.saveAssessment(person.userId,answers,person.sessionId);await game.saveAssessment(person.userId,answers,person.sessionId);
    expect((await journey.read(person)).assessments).toHaveLength(2);
  });
  it('rejects a revoked session before creating either legacy data or history',async()=>{
    await pool.query("UPDATE public.session SET expires_at=clock_timestamp()-interval '1 second' WHERE id=$1",[person.sessionId]);
    await expect(game.saveAssessment(person.userId,answers,person.sessionId)).rejects.toMatchObject({status:401});
    expect((await pool.query('SELECT count(*)::int AS n FROM personalization.assessment_submissions WHERE user_id=$1',[person.userId])).rows[0].n).toBe(0);
  });
});
