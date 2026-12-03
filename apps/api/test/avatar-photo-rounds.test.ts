import { randomUUID } from 'node:crypto';
import { AVATAR_CATALOG_VERSION,AVATAR_FRAMING_VERSION,AVATAR_RENDERER_VERSION,CONSENTS,DEFAULT_AVATAR } from '@mundoazul/shared';
import { afterAll,beforeAll,beforeEach,describe,expect,it,vi } from 'vitest';
const {propose}=vi.hoisted(()=>({propose:vi.fn()}));
vi.mock('../src/agent-runtime/providers/structured-work.js',()=>({runStructuredRole:propose}));
import type { AgentRuntimeComponents } from '../src/agent-runtime/composition.js';
import { AvatarPhotoRounds } from '../src/avatar-ai/photo-rounds.js';
import { agentTestDatabase } from './agent-test-db.js';

const database=agentTestDatabase(),owner={userId:'avatar-photo-round-person',sessionId:'avatar-photo-round-session'};
// Header-only fixture: this proves request admission/authority, not visual quality or a provider result.
function image(){const b=Buffer.alloc(100);Buffer.from([137,80,78,71,13,10,26,10]).copy(b);b.write('IHDR',12);b.writeUInt32BE(100,16);b.writeUInt32BE(100,20);return {data:b.toString('base64'),mediaType:'image/png' as const};}
const patch={observations:{personVisible:true,hairLength:'corto',facialHair:'ninguno',glassesVisible:false},seesCane:false,
  selection:['PE-01','BA-01','LE-01'],colors:[],levels:[],reason:'Piezas visibles de prueba.'};
describe.runIf(database)('photo rounds with real owner/session/consent/revision and a fake model',()=>{
  const pool=database?.pool!;let service:AvatarPhotoRounds;
  beforeAll(async()=>{await database!.migrate();await pool.query('INSERT INTO public."user"(id,name,email) VALUES($1,$1,$2) ON CONFLICT DO NOTHING',[owner.userId,'photo-round@example.invalid']);});
  beforeEach(async()=>{
    propose.mockReset();propose.mockResolvedValue(patch);
    service=new AvatarPhotoRounds(pool,{} as AgentRuntimeComponents,{load:async()=>[]});
    await pool.query('DELETE FROM public.avatars WHERE user_id=$1',[owner.userId]);await pool.query('DELETE FROM public.consents WHERE user_id=$1',[owner.userId]);
    await pool.query(`INSERT INTO public.session(id,token,user_id,expires_at) VALUES($1,$1,$2,clock_timestamp()+interval '1 hour')
      ON CONFLICT(id) DO UPDATE SET expires_at=excluded.expires_at`,[owner.sessionId,owner.userId]);
  });
  afterAll(async()=>{await pool.end();});
  const input=()=>({operationId:randomUUID(),startedAt:new Date().toISOString(),round:0,baseRevision:0,baseConfig:DEFAULT_AVATAR,
    catalogVersion:AVATAR_CATALOG_VERSION,rendererVersion:AVATAR_RENDERER_VERSION,framingVersion:AVATAR_FRAMING_VERSION,images:[{...image(),kind:'cara'}]});
  const allow=()=>pool.query(`INSERT INTO public.consents(user_id,kind,version,accepted) VALUES($1,'fotos',$2,true)`,[owner.userId,CONSENTS.fotos.version]);
  it('denies missing consent before any model call and caches a completed round without saving an avatar',async()=>{
    const body=input();await expect(service.round(owner,body,new AbortController().signal)).rejects.toMatchObject({status:403});expect(propose).not.toHaveBeenCalled();
    await allow();const first=await service.round(owner,body,new AbortController().signal);
    expect(await service.round(owner,body,new AbortController().signal)).toEqual(first);expect(propose).toHaveBeenCalledTimes(1);
    expect((await pool.query('SELECT count(*)::int AS n FROM public.avatars WHERE user_id=$1',[owner.userId])).rows[0].n).toBe(0);
    expect(propose.mock.calls[0]![4].some((m:{image?:unknown})=>Boolean(m.image))).toBe(true);
  });
  it('requires the current provider disclosure and keeps a pieces-only proposal after cancelling the visual operation',async()=>{
    await pool.query(`INSERT INTO public.consents(user_id,kind,version,accepted) VALUES($1,'fotos','2026-10-borrador-1',true)`,[owner.userId]);
    await expect(service.round(owner,input(),new AbortController().signal)).rejects.toMatchObject({status:403});expect(propose).not.toHaveBeenCalled();
    await allow();const body=input(),result=await service.round(owner,body,new AbortController().signal);expect(result.proposalId).toBeTruthy();
    service.cancel(owner,body.operationId);
    expect((await service.latest(owner))?.id).toBe(result.proposalId);
  });
  it('does not deliver a stale proposal after another editor changes the saved revision',async()=>{
    await allow();propose.mockImplementationOnce(async()=>{await pool.query('INSERT INTO public.avatars(user_id,config,source,revision) VALUES($1,$2::jsonb,\'manual\',1)',[owner.userId,JSON.stringify(DEFAULT_AVATAR)]);return patch;});
    await expect(service.round(owner,input(),new AbortController().signal)).rejects.toMatchObject({status:409});expect(propose).toHaveBeenCalledTimes(1);
  });
  it('does not repeat a model request whose outcome is unknown',async()=>{
    await allow();const body=input();propose.mockRejectedValueOnce(Error('lost model response'));
    await expect(service.round(owner,body,new AbortController().signal)).rejects.toThrow('lost model response');
    await expect(service.round(owner,body,new AbortController().signal)).rejects.toMatchObject({code:'unknown'});expect(propose).toHaveBeenCalledTimes(1);
  });
  it('requires the exact previous candidate and checks revoked consent after the model await',async()=>{
    await allow();const body=input(),first=await service.round(owner,body,new AbortController().signal);
    const next={...body,round:1,candidate:{config:{...first.proposal,hatColor:'#010203'},renders:[{...image(),view:'busto'},{...image(),view:'figura'}]}};
    await expect(service.round(owner,next,new AbortController().signal)).rejects.toMatchObject({code:'operation_conflict'});expect(propose).toHaveBeenCalledTimes(1);
    propose.mockImplementationOnce(async()=>{await pool.query("UPDATE public.consents SET accepted=false WHERE user_id=$1 AND kind='fotos'",[owner.userId]);return patch;});
    await expect(service.round(owner,{...next,candidate:{...next.candidate,config:first.proposal}},new AbortController().signal)).rejects.toMatchObject({status:403});
  });
});
