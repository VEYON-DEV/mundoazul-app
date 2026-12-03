import { describe, expect, it } from 'vitest';
import { JourneySession } from '../src/lib/personalization/journey-session';

const empty = { revision:0,factsRevision:0,updatedAt:null,goals:[],plans:[],notes:[],assessments:[] };
const one = { userId:'one',sessionId:'session-one' }, two = { userId:'two',sessionId:'session-two' };
const change = { type:'save_note' as const,title:'Nota ficticia',body:'Texto ficticio' };

describe('journey account fences and uncertain writes', () => {
  it('retries the identical operation after a lost response and ignores another account', async () => {
    const sent: unknown[]=[];
    let first=true;
    const session=new JourneySession({ operationId:()=>'10000000-0000-4000-8000-000000000001',status:()=>null,
      read:async()=>empty,write:async(_owner,body)=>{sent.push(body);if(first){first=false;throw new Error('lost');}return{applied:false,snapshot:{...empty,revision:1}};} });
    session.setIdentity(one);await session.reload();
    expect((await session.change(change)).status).toBe('unknown');
    expect((await session.change(change)).status).toBe('error');
    expect((await session.retry()).status).toBe('saved');
    expect(sent).toHaveLength(2);expect(sent[0]).toBe(sent[1]);
    session.setIdentity(two);expect(session.snapshot().snapshot).toBeNull();expect(session.snapshot().uncertain).toBe(false);
  });
  it('cannot apply a late read or write after changing account', async () => {
    let finish!: (value:unknown)=>void;
    const session=new JourneySession({operationId:()=>'',status:()=>null,read:()=>new Promise(r=>{finish=r;}),write:async()=>({})});
    session.setIdentity(one);const reading=session.reload();session.setIdentity(two);
    finish({...empty,revision:99});await reading;expect(session.snapshot().snapshot).toBeNull();
  });
  it('preserves a draft after conflict and reloads authoritative state without replaying it', async () => {
    let reads=0;
    const session=new JourneySession({ operationId:()=>'10000000-0000-4000-8000-000000000001',status:()=>409,code:()=>'conflict',
      read:async()=>({...empty,revision:reads++}),write:async()=>{throw new Error('conflict');} });
    session.setIdentity(one);await session.reload();
    expect((await session.change(change)).status).toBe('conflict');
    expect(session.snapshot().snapshot?.revision).toBe(1);expect(session.snapshot().uncertain).toBe(false);
    expect((await session.retry()).status).toBe('error');
  });
  it('keeps an unknown first result unknown when a retry fails with an untyped proxy response', async () => {
    let attempt=0;
    const session=new JourneySession({operationId:()=>'10000000-0000-4000-8000-000000000001',status:()=>attempt===1?null:429,
      read:async()=>empty,write:async()=>{attempt++;throw new Error('network or proxy');}});
    session.setIdentity(one);await session.reload();await session.change(change);
    expect((await session.retry()).status).toBe('unknown');expect(session.snapshot().uncertain).toBe(true);
  });
});
