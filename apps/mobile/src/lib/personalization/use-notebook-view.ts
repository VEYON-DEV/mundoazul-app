import { useEffect,useRef,useSyncExternalStore } from 'react';
import type { NotebookPage } from '@mundoazul/shared';
import { useSession } from '../../api/queries';
import { api,ApiError } from '../../api/http';
import { NotebookViewRequests } from './view-requests';

export const notebookViewRequests=new NotebookViewRequests({now:Date.now,send:async(owner,id,body,signal)=>{
  try{await api(`/agent/views/${id}/receipt`,{method:'POST',body,signal,sessionId:owner.sessionId});return 'accepted';}
  catch(error){return error instanceof ApiError&&[400,401,403,404,409,410,422].includes(error.status)?'discarded':'unknown';}
}});
export function useNotebookView(){
  const auth=useSession(),userId=auth.data?.user.id,sessionId=auth.data?.session.id;
  const live=useRef({userId,sessionId});live.current={userId,sessionId};
  const request=useSyncExternalStore(notebookViewRequests.subscribe,notebookViewRequests.snapshot,notebookViewRequests.snapshot);
  useEffect(()=>{notebookViewRequests.setIdentity(userId&&sessionId?{userId,sessionId}:null);},[userId,sessionId]);
  const owned=request?.owner.userId===userId&&request?.owner.sessionId===sessionId?request:null;
  return {target:owned?.target??null,onRendered:(view:{page:NotebookPage;focusAlias?:string;step?:number;revision:number})=>{
    if(!owned||owned.owner.userId!==live.current.userId||owned.owner.sessionId!==live.current.sessionId)return;
    const {revision,...target}=view;void notebookViewRequests.observed({kind:'notebook',...target},revision);
  }};
}
