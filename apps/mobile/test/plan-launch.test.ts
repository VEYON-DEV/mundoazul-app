import { describe,expect,it } from 'vitest';
import { PlanLaunch } from '../src/lib/personalization/plan-launch';
const person={userId:'one',sessionId:'session-one'};
const run={id:'10000000-0000-4000-8000-000000000001',planId:'10000000-0000-4000-8000-000000000002',itemId:'10000000-0000-4000-8000-000000000003',planVersion:1,
  activityId:'parejas',mode:'standard',factsRevision:0,goalsRevision:0,startedAt:'2026-10-31T04:00:00.000Z',expiresAt:'2026-10-31T10:00:00.000Z'};
describe('plan launch outcome and owner fence',()=>{
  it('holds an unknown start for explicit identical retry instead of opening another plan',async()=>{
    const sent:unknown[]=[];let lost=true;
    const launcher=new PlanLaunch({operationId:()=>run.id,status:()=>null,write:async(_owner,body)=>{sent.push(body);if(lost){lost=false;throw Error('lost');}return run;}});
    launcher.setIdentity(person);
    await expect(launcher.start('parejas',run.itemId)).rejects.toThrow();
    await expect(launcher.start('parejas',run.planId)).rejects.toThrow('anterior');
    expect(await launcher.start('parejas',run.itemId)).toEqual(run);
    expect(sent).toHaveLength(2);expect(sent[0]).toBe(sent[1]);
  });
  it('cannot navigate on a late response after account change or mismatched activity',async()=>{
    let finish!:(value:unknown)=>void;
    const launcher=new PlanLaunch({operationId:()=>run.id,status:()=>null,write:()=>new Promise(r=>{finish=r;})});
    launcher.setIdentity(person);const pending=launcher.start('parejas',run.itemId);launcher.setIdentity({...person,sessionId:'new'});finish(run);
    await expect(pending).rejects.toThrow('sesión');
    const invalid=launcher.start('mensaje',run.itemId);finish(run);await expect(invalid).rejects.toThrow('actividad');
  });
});
