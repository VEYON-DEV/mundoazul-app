import { describe,expect,it } from 'vitest';
import { DEFAULT_AVATAR,type AvatarPhotoResult } from '@mundoazul/shared';
import { AvatarPhotoOperations } from '../src/avatar-ai/photo-operations.js';
const owner={userId:'one',sessionId:'session-one'},request={operationId:'10000000-0000-4000-8000-000000000001',startedAt:'2026-10-31T04:25:00.000Z',round:0};
const result:AvatarPhotoResult={...request,baseRevision:0,catalogVersion:'avatar-pieces-4.1',proposal:DEFAULT_AVATAR,changes:[],seesCane:false,canRefine:true};
describe('ephemeral photo operations never replay an ambiguous paid round',()=>{
  it('anchors expiry to first server receipt even when the phone clock is far ahead or behind',async()=>{
    for(const offset of[-86_400_000,86_400_000]){
      let now=Date.parse(request.startedAt);const operations=new AvatarPhotoOperations(()=>now);
      const skewed={...request,startedAt:new Date(now+offset).toISOString()};
      expect(await operations.run(owner,skewed,'skewed',null,async()=>result)).toEqual(result);
      now+=11*60_000;
      await expect(operations.run(owner,skewed,'skewed',null,async()=>result)).rejects.toMatchObject({code:'expired'});
    }
  });
  it('returns a completed round exactly once and rejects changed reuse or skipped refinement',async()=>{
    const operations=new AvatarPhotoOperations(()=>Date.parse(request.startedAt));let calls=0;
    const run=()=>{calls++;return Promise.resolve(result);};
    expect(await operations.run(owner,request,'first',null,run)).toEqual(result);
    expect(await operations.run(owner,request,'first',null,run)).toEqual(result);expect(calls).toBe(1);
    await expect(operations.run(owner,request,'changed',null,run)).rejects.toMatchObject({code:'operation_conflict'});
    await expect(operations.run(owner,{...request,round:2},'second',DEFAULT_AVATAR,run)).rejects.toMatchObject({code:'invalid_round'});
  });
  it('holds failed/unknown attempts, expires stale requests and does not call a provider again',async()=>{
    let now=Date.parse(request.startedAt),calls=0;const operations=new AvatarPhotoOperations(()=>now);
    const run=async()=>{calls++;throw Error('connection lost after paid request');};
    await expect(operations.run(owner,request,'first',null,run)).rejects.toThrow();
    await expect(operations.run(owner,request,'first',null,run)).rejects.toMatchObject({code:'unknown'});expect(calls).toBe(1);
    now+=11*60_000;await expect(operations.run(owner,request,'first',null,run)).rejects.toMatchObject({code:'expired'});expect(calls).toBe(1);
  });
  it('allows at most one active operation per person and two provider calls globally',async()=>{
    const operations=new AvatarPhotoOperations(()=>Date.parse(request.startedAt));let finish!:(value:AvatarPhotoResult)=>void;
    const first=operations.run(owner,request,'one',null,()=>new Promise(r=>{finish=r;}));
    await expect(operations.run(owner,{...request,operationId:'10000000-0000-4000-8000-000000000002'},'two',null,async()=>result)).rejects.toMatchObject({code:'busy'});
    await expect(operations.run({...owner,sessionId:'another-session'},request,'one',null,async()=>result)).rejects.toMatchObject({code:'operation_conflict'});
    finish(result);await first;
  });
  it('refuses a third simultaneous provider call even across unrelated people',async()=>{
    const operations=new AvatarPhotoOperations(()=>Date.parse(request.startedAt)),finish:((value:AvatarPhotoResult)=>void)[]=[];
    const pending=[0,1].map(i=>operations.run({...owner,userId:'person-'+i},request,'one',null,()=>new Promise(r=>finish.push(r))));
    await expect(operations.run({...owner,userId:'third'},request,'one',null,async()=>result)).rejects.toMatchObject({code:'busy'});
    finish.forEach(done=>done(result));await Promise.all(pending);
  });
});
