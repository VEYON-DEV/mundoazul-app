import { DEFAULT_AVATAR } from '@mundoazul/shared';
import { describe,expect,it } from 'vitest';
import { AvatarSaveSession } from '../src/lib/personalization/avatar-save';
const owner={userId:'one',sessionId:'session-one'},input={config:DEFAULT_AVATAR,baseRevision:5};
describe('avatar proposal save boundary',()=>{
  it('releases an uncertain proposal after a definitive missing-proposal response',async()=>{
    let attempt=0;
    const session=new AvatarSaveSession({operationId:()=> '10000000-0000-4000-8000-000000000001',status:e=>(e as {status?:number}).status??null,code:()=>null,
      write:async()=>{attempt++;if(attempt===1)throw Error('lost');throw Object.assign(Error('proposal missing'),{status:404});}});
    await expect(session.save(owner,input)).rejects.toThrow('lost');expect(session.pendingInput(owner)).not.toBeNull();
    await expect(session.save(owner,input)).rejects.toThrow('missing');expect(session.pendingInput(owner)).toBeNull();
  });
  it('keeps the editor opening revision and exact operation on unknown retry',async()=>{
    const sent:unknown[]=[];let lost=true;
    const session=new AvatarSaveSession({operationId:()=> '10000000-0000-4000-8000-000000000001',status:()=>null,code:()=>null,
      write:async(_owner,body)=>{sent.push(body);if(lost){lost=false;throw Error('lost');}return {avatar:body.config,avatarRevision:6};}});
    await expect(session.save(owner,input)).rejects.toThrow();
    expect(session.pendingInput(owner)).toMatchObject({config:DEFAULT_AVATAR,baseRevision:5,source:'manual'});
    expect(session.pendingInput({...owner,sessionId:'another'})).toBeNull();
    await expect(session.save(owner,{...input,baseRevision:6})).rejects.toThrow('anterior');
    expect(await session.save(owner,input)).toMatchObject({avatarRevision:6});
    expect(session.pendingInput(owner)).toBeNull();
    expect(sent).toHaveLength(2);expect(sent[0]).toBe(sent[1]);expect(sent[0]).toMatchObject({baseRevision:5});
  });
  it('does not accept the prior account response and releases a known conflict for explicit review',async()=>{
    let finish!:(value:unknown)=>void;
    const session=new AvatarSaveSession({operationId:()=> '10000000-0000-4000-8000-000000000001',status:()=>409,code:()=> 'avatar_conflict',write:()=>new Promise(r=>{finish=r;})});
    const saving=session.save(owner,input);session.setIdentity({...owner,sessionId:'new'});finish({avatar:DEFAULT_AVATAR,avatarRevision:6});
    await expect(saving).rejects.toThrow('sesión');
  });
});
