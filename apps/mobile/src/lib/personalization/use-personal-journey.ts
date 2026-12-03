import { randomUUID } from 'expo-crypto';
import { milestoneHistorySchema } from '@mundoazul/shared';
import { useCallback,useEffect,useState,useSyncExternalStore } from 'react';
import { useFocusEffect } from 'expo-router';
import { useSession } from '../../api/queries';
import { api,ApiError } from '../../api/http';
import { EMPTY_JOURNEY,JourneySession } from './journey-session';
import { invalidatePersonalConversation,retiresJourneyText } from './privacy-fence';
import { onAgentTurnFinished } from './agent-turns';

export function usePersonalJourney() {
  const auth=useSession(), userId=auth.data?.user.id, sessionId=auth.data?.session.id;
  const [session]=useState(()=>new JourneySession({operationId:randomUUID,status:error=>error instanceof ApiError?error.status:null,
    code:error=>error instanceof ApiError?error.code??null:null,
    read:(identity,signal)=>api('/personalization/journey',{signal,sessionId:identity.sessionId}),
    write:(identity,body,signal)=>{
      if(retiresJourneyText(body.change))invalidatePersonalConversation(identity.userId);
      return api('/personalization/journey',{method:'POST',body,signal,sessionId:identity.sessionId});
    },
  }));
  const state=useSyncExternalStore(session.subscribe,session.snapshot,session.snapshot);
  useEffect(()=>{
    session.setIdentity(userId&&sessionId?{userId,sessionId}:null); return()=>session.setIdentity(null);
  },[userId,sessionId,session]);
  useFocusEffect(useCallback(()=>{void session.reload();},[userId,sessionId,session]));
  useEffect(()=>onAgentTurnFinished(()=>void session.reload()),[session]);
  const identity=userId&&sessionId?{userId,sessionId}:null;
  return {ownerKey:identity?JSON.stringify([userId,sessionId]):'no-session',state:session.owns(identity)?state:EMPTY_JOURNEY,
    actions:{change:session.change.bind(session),reload:session.reload.bind(session),retry:session.retry.bind(session),
      history:async(milestoneId:string,before?:string,signal?:AbortSignal)=>{
        if(!identity||!session.owns(identity))throw Error('Tu sesión cambió. Abre de nuevo tu cuaderno.');
        const result=milestoneHistorySchema.parse(await api(`/personalization/journey/milestones/${encodeURIComponent(milestoneId)}/entries${before?`?before=${encodeURIComponent(before)}`:''}`,{sessionId:identity.sessionId,signal}));
        if(!session.owns(identity))throw Error('Tu sesión cambió. Abre de nuevo tu cuaderno.');return result;
      }}};
}
