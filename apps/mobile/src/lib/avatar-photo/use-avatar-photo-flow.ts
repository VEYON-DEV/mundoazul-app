import { avatarProposalDraftSchema,type AvatarConfig } from '@mundoazul/shared';
import { randomUUID } from 'expo-crypto';
import { useEffect,useRef,useState,useSyncExternalStore } from 'react';
import { useSession } from '../../api/queries';
import { api,ApiError } from '../../api/http';
import { useForeground } from '../use-foreground';
import { AvatarPhotoFlow,EMPTY_AVATAR_PHOTO,type CandidateRender } from './session';
import { prepareAvatarPhoto,removeAvatarPhoto,removeAvatarPhotoSource } from './photo-files';

export function useAvatarPhotoFlow(options:{baseConfig:AvatarConfig;baseRevision:number;consented:boolean;
  render(config:AvatarConfig,signal:AbortSignal):Promise<CandidateRender>}){
  const auth=useSession(),userId=auth.data?.user.id,sessionId=auth.data?.session.id,foreground=useForeground();
  const ownerKey=JSON.stringify([userId,sessionId]);
  const render=useRef(options.render);render.current=options.render;
  const opening=useRef({ownerKey,config:options.baseConfig,revision:options.baseRevision});
  if(opening.current.ownerKey!==ownerKey)opening.current={ownerKey,config:options.baseConfig,revision:options.baseRevision};
  const [flow]=useState(()=>new AvatarPhotoFlow({id:randomUUID,code:error=>error instanceof ApiError?error.code??(error.status>=400&&error.status<500?'invalid_input':null):null,
    prepare:prepareAvatarPhoto,remove:removeAvatarPhoto,removeSource:removeAvatarPhotoSource,render:(config,signal)=>render.current(config,signal),
    write:(owner,body,signal)=>api('/me/avatar/photo-round',{method:'POST',body,signal,sessionId:owner.sessionId}),
    cancel:(owner,id)=>api('/me/avatar/photo-operation/'+id+'/cancel',{method:'POST',sessionId:owner.sessionId}),
    discard:async(owner,target)=>{
      if(target.operationId)await api('/me/avatar/photo-operation/'+target.operationId,{method:'DELETE',sessionId:owner.sessionId});
      if(target.proposalId)await api('/me/avatar/proposal/'+target.proposalId,{method:'DELETE',sessionId:owner.sessionId});
    },
  }));
  const state=useSyncExternalStore(flow.subscribe,flow.snapshot,flow.snapshot);
  useEffect(()=>{
    const owner=userId&&sessionId?{userId,sessionId}:null,abort=new AbortController();
    flow.open(owner,opening.current.config,opening.current.revision);
    if(owner)void api('/me/avatar/proposal',{signal:abort.signal,sessionId:owner.sessionId}).then(raw=>{
      const parsed=avatarProposalDraftSchema.safeParse(raw);if(!abort.signal.aborted&&flow.owns(owner)&&parsed.success)flow.recover(parsed.data);
    }).catch(()=>{});
    return()=>{abort.abort();flow.open(null,opening.current.config,opening.current.revision);};
  },[userId,sessionId,flow]);
  useEffect(()=>{if(!options.consented)flow.cancel();},[options.consented,flow]);
  useEffect(()=>{if(foreground)flow.checkExpiry();},[foreground,flow]);
  useEffect(()=>{const expiresAt=flow.expiresAt();if(!expiresAt)return;const timer=setTimeout(()=>flow.checkExpiry(),Math.max(0,expiresAt-Date.now()));return()=>clearTimeout(timer);},[state.result?.round,state.phase,flow]);
  const owner=userId&&sessionId?{userId,sessionId}:null;
  return {flow,state:flow.owns(owner)?state:EMPTY_AVATAR_PHOTO,ownerKey};
}
