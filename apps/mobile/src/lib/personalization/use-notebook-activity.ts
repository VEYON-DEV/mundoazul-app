import { activityById,planExecutionSchema } from '@mundoazul/shared';
import { randomUUID } from 'expo-crypto';
import { router, useFocusEffect } from 'expo-router';
import { useCallback,useEffect,useRef,useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api,ApiError } from '../../api/http';
import { useSession } from '../../api/queries';
import { activityHref, type ActivityOrigin } from '../../features/navegacion/destinos';
import { PlanLaunch } from './plan-launch';

export function useNotebookActivity(origen: ActivityOrigin = 'cuaderno:today'){
  const auth=useSession(),userId=auth.data?.user.id,sessionId=auth.data?.session.id;
  const key=JSON.stringify([userId,sessionId]),current=useRef(key);current.current=key;
  const openRequest=useRef<symbol|null>(null);
  const [launch]=useState(()=>new PlanLaunch({operationId:randomUUID,status:e=>e instanceof ApiError?e.status:null,
    write:(owner,body,signal)=>api('/personalization/executions',{method:'POST',body,signal,sessionId:owner.sessionId})}));
  const [feedback,setFeedback]=useState({ownerKey:key,pending:false,message:null as string|null});
  useFocusEffect(useCallback(()=>{
    setFeedback(current=>current.pending?{...current,pending:false}:current);
    return()=>{openRequest.current=null;};
  },[]));
  useEffect(()=>{launch.setIdentity(userId&&sessionId?{userId,sessionId}:null);return()=>launch.setIdentity(null);},[userId,sessionId,launch]);
  const open=async(activityId:string,itemId?:string)=>{
    if(!activityById(activityId))return;
    const ownerKey=current.current;
    if(!userId||!sessionId||openRequest.current)return;
    const ticket=Symbol('open-activity');
    openRequest.current=ticket;
    setFeedback({ownerKey,pending:true,message:null});
    try{
      const run=itemId?await launch.start(activityId,itemId):null;
      if(current.current!==ownerKey||openRequest.current!==ticket)return;
      router.push(activityHref(activityId, origen, run?.id));
      setFeedback({ownerKey,pending:false,message:null});
    }catch(error){
      if(current.current===ownerKey&&openRequest.current===ticket)
        setFeedback({ownerKey,pending:false,message:error instanceof Error?error.message:'No pude iniciar la práctica. Reintenta la misma actividad.'});
    }finally{
      if(openRequest.current===ticket)openRequest.current=null;
    }
  };
  return {open,pending:feedback.ownerKey===key&&feedback.pending,message:feedback.ownerKey===key?feedback.message:null};
}

/** A URL supplies only an opaque ID; the actual mode comes from the owner/session-bound server receipt. */
export function usePlanExecution(activityId:string,raw:string|undefined){
  const auth=useSession(),userId=auth.data?.user.id,sessionId=auth.data?.session.id;
  const query=useQuery({queryKey:['personal-plan-execution',userId,sessionId,raw],enabled:Boolean(raw&&userId&&sessionId),retry:false,
    queryFn:async({signal})=>{
      const receipt=planExecutionSchema.parse(await api(`/personalization/executions/${encodeURIComponent(raw!)}`,{signal,sessionId}));
      if(receipt.activityId!==activityId)throw Error('Esta práctica corresponde a otra actividad. Vuelve a tu cuaderno.');
      return receipt;
    }});
  if(!raw)return {phase:'ready' as const,execution:null,message:null};
  if(!userId||!sessionId||query.isPending)return {phase:'loading' as const,execution:null,message:null};
  if(query.isError||!query.data||Date.parse(query.data.expiresAt)<=Date.now())return {phase:'error' as const,execution:null,
    message:query.error instanceof Error?query.error.message:'Esta práctica expiró. Vuelve a iniciarla desde tu cuaderno.'};
  return {phase:'ready' as const,execution:query.data,message:null};
}
