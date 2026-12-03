import { DEFAULT_AVATAR,type AvatarPhotoRound,type AvatarPhotoResult } from '@mundoazul/shared';
import { describe,expect,it } from 'vitest';
import { AvatarPhotoFlow,type AvatarPhotoPorts } from '../src/lib/avatar-photo/session';
const owner={userId:'one',sessionId:'session-one'},other={userId:'two',sessionId:'session-two'};
const asset={uri:'own-photo',data:'A'.repeat(100),mediaType:'image/jpeg' as const};
const result=(body:AvatarPhotoRound):AvatarPhotoResult=>({operationId:body.operationId,round:body.round,baseRevision:body.baseRevision,
  catalogVersion:'avatar-pieces-4.1',proposal:{...(body.candidate?.config??body.baseConfig),hatColor:'#123456'},changes:[],seesCane:false,canRefine:body.round<2});
function fixture(override:Partial<AvatarPhotoPorts>={}){
  const sent:AvatarPhotoRound[]=[],removed:string[]=[],released:string[]=[];
  const flow=new AvatarPhotoFlow({id:()=> '10000000-0000-4000-8000-000000000001',now:()=>Date.parse('2026-10-31T04:36:00Z'),code:()=>null,
    prepare:async()=>asset,remove:photo=>{removed.push(photo.uri);},cancel:async()=>{},
    write:async(_owner,body)=>{sent.push(body);return result(body);},
    render:async()=>({images:[{...asset,uri:'bust',view:'busto'},{...asset,uri:'body',view:'figura'}],release:()=>{released.push('released');}}),...override});
  flow.open(owner,DEFAULT_AVATAR,4);return {flow,sent,removed,released};
}
describe('photo proposal client ownership, exact retry and render binding',()=>{
  it('ends a definitively rejected adjustment without an unknown retry or another automatic provider attempt',async()=>{
    let calls=0;
    const {flow}=fixture({code:()=> 'no_face',write:async()=>{calls++;throw Error('Elige otra foto');}});
    await flow.keep('cara','input',true);await flow.analyze();
    expect(flow.snapshot().phase).toBe('error');expect(flow.snapshot().photos).toHaveLength(1);
    await flow.retry();expect(calls).toBe(1);
  });
  it('rejects picker results from an earlier owner or cancelled selection and cleans their temporary sources',async()=>{
    const cleaned:string[]=[],prepared:string[]=[];
    const {flow}=fixture({removeSource:(uri)=>{cleaned.push(uri);},prepare:async(_kind,uri)=>{prepared.push(uri);return asset;}});
    const selection=flow.selection();flow.open(other,DEFAULT_AVATAR,0);
    await selection.keep('cara','old-owner-camera.jpg',true);
    const cancelled=flow.selection();flow.cancel();await cancelled.keep('cara','cancelled-camera.jpg',true);
    flow.open(null,DEFAULT_AVATAR,0);await flow.keep('cara','closed-camera.jpg',true);
    expect(prepared).toEqual([]);expect(cleaned).toEqual(['old-owner-camera.jpg','cancelled-camera.jpg','closed-camera.jpg']);
    expect(flow.snapshot().photos).toEqual([]);
  });
  it('keeps an unknown request identical until explicit retry and never refines it automatically',async()=>{
    let lost=true;const sent:AvatarPhotoRound[]=[];
    const {flow}=fixture({write:async(_owner,body)=>{sent.push(body);if(lost){lost=false;throw Error('lost');}return result(body);}});
    await flow.keep('cara','input',false);await flow.analyze();expect(flow.snapshot().phase).toBe('unknown');
    await flow.refine();expect(sent).toHaveLength(1);
    await flow.retry();expect(flow.snapshot().phase).toBe('review');expect(sent[0]).toBe(sent[1]);expect(sent[1]?.baseRevision).toBe(4);
  });
  it('rejects a late model response after changing accounts and removes the previous photos',async()=>{
    let finish!:(value:unknown)=>void;let body!:AvatarPhotoRound;
    const {flow,removed}=fixture({write:async(_owner,value)=>{body=value;return new Promise(r=>{finish=r;});}});
    await flow.keep('cara','input',false);const pending=flow.analyze();flow.open(other,DEFAULT_AVATAR,0);finish(result(body));await pending;
    expect(flow.snapshot().result).toBeNull();expect(flow.snapshot().photos).toEqual([]);expect(removed).toEqual(['own-photo']);
  });
  it('uses two actual renders of the preceding config and stops after two refinements',async()=>{
    const {flow,sent}=fixture();await flow.keep('cara','input',false);await flow.analyze();
    const first=flow.snapshot().result!;await flow.refine();await flow.refine();await flow.refine();
    expect(sent.map(r=>r.round)).toEqual([0,1,2]);expect(sent[1]?.candidate?.config).toEqual(first.proposal);
    expect(sent[1]?.candidate?.renders.map(r=>r.view)).toEqual(['busto','figura']);expect(flow.snapshot().result?.canRefine).toBe(false);
  });
  it('releases a late render after cancellation while preserving the proposed pieces',async()=>{
    let finish!:(value:any)=>void;const releases:string[]=[];
    const {flow}=fixture({render:()=>new Promise(r=>{finish=r;})});await flow.keep('cara','input',false);const pending=flow.analyze();
    await new Promise(r=>setTimeout(r,0));flow.cancel();
    finish({images:[],release:()=>{releases.push('released');}});await pending;
    expect(flow.snapshot().phase).toBe('cancelled');expect(flow.snapshot().draft.hatColor).toBe('#123456');expect(releases).toEqual(['released']);
  });
  it('recovers pieces without photos and changes the base only after explicit review of the saved avatar',()=>{
    const {flow}=fixture(),id='10000000-0000-4000-8000-000000000002';
    flow.recover({id,config:{...DEFAULT_AVATAR,hatColor:'#123456'},baseRevision:1,outdated:true,photosAvailable:false,
      createdAt:'2026-10-30T04:00:00Z',expiresAt:'2026-11-06T04:00:00Z'});
    expect(flow.snapshot()).toMatchObject({phase:'expired',baseRevision:1,photos:[],draft:{hatColor:'#123456'}});
    expect(flow.manualDraft()).toMatchObject({baseRevision:1,proposalId:id,source:'fotos'});
    flow.reviewSaved(DEFAULT_AVATAR,4);
    expect(flow.manualDraft()).toMatchObject({baseRevision:4,proposalId:id,config:{hatColor:'#123456'}});
  });
  it('keeps an uncertain discard bound to the same IDs for explicit retry',async()=>{
    let lost=true;const deleted:unknown[]=[];const {flow}=fixture({discard:async(_owner,ids)=>{deleted.push(ids);if(lost){lost=false;throw Error('lost');}}});
    const id='10000000-0000-4000-8000-000000000002';
    flow.recover({id,config:{...DEFAULT_AVATAR,hatColor:'#123456'},baseRevision:1,outdated:false,photosAvailable:false,
      createdAt:'2026-10-30T04:00:00Z',expiresAt:'2026-11-06T04:00:00Z'});
    expect(await flow.discard()).toBe(false);expect(flow.snapshot().draft.hatColor).toBe('#123456');
    expect(await flow.discard()).toBe(true);expect(deleted[0]).toBe(deleted[1]);expect(flow.snapshot().draft).toEqual(DEFAULT_AVATAR);
  });
});
