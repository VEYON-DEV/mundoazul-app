import { homeArrivalOfferSchema,homeArrivalStartSchema } from '@mundoazul/shared';
import { useCallback,useEffect,useRef,useState } from 'react';
import { api } from '../../api/http';
import { useSession } from '../../api/queries';
import { useForeground } from '../../lib/use-foreground';
import { HomeArrival,type HomeArrivalView } from '../../lib/home-arrival';
import type { VoiceApi } from '../../lib/voice/context';

async function request<T>(sessionId:string,path:string,body:unknown,signal:AbortSignal){
  const abort=new AbortController(),cancel=()=>abort.abort();
  signal.addEventListener('abort',cancel,{once:true});
  const timer=setTimeout(cancel,10000);
  try{if(signal.aborted)abort.abort();return await api<T>(path,{method:'POST',body,sessionId,signal:abort.signal});}
  finally{clearTimeout(timer);signal.removeEventListener('abort',cancel);}
}

export function useHomeArrival(active:boolean,voice:VoiceApi){
  const auth=useSession(),foreground=useForeground(),focused=useRef(false);
  const identity=auth.data?{userId:auth.data.user.id,sessionId:auth.data.session.id}:null;
  const ownerKey=identity?JSON.stringify(identity):null;
  const live=useRef({identity,active,foreground,voice});live.current={identity,active,foreground,voice};
  const [state,setState]=useState({pending:true,caption:null as string|null});
  const [session]=useState(()=>new HomeArrival({
    current:owner=>{const L=live.current;return focused.current&&L.active&&L.foreground&&L.identity?.userId===owner.userId&&L.identity.sessionId===owner.sessionId;},
    offer:async(owner,signal)=>homeArrivalOfferSchema.parse(await request(owner.sessionId,'/agent/home-arrival',{},signal)).offer,
    start:async(owner,id,signal)=>{
      if(live.current.voice.interacting||live.current.voice.speaking)return false;
      const created=homeArrivalStartSchema.parse(await request(owner.sessionId,`/agent/home-arrival/${id}/start`,{},signal)).created;
      return created&&!live.current.voice.interacting&&!live.current.voice.speaking;
    },
    receipt:async(owner,id,status,signal)=>{await request(owner.sessionId,`/agent/home-arrival/${id}/receipt`,{state:status},signal);},
    greet:(text,beforeListen)=>live.current.voice.greet(text,beforeListen),paint:setState,
  }));
  const enter=useCallback(async()=>{
    focused.current=true;
    const L=live.current;
    if(!L.identity||!L.active||!L.foreground){setState({pending:false,caption:null});return false;}
    return session.enter(L.identity);
  },[session]);
  const leave=useCallback(()=>{focused.current=false;session.leave();},[session]);
  useEffect(()=>()=>session.leave(),[session,ownerKey]);
  useEffect(()=>{
    if(!foreground||!active){session.leave();setState({pending:false,caption:null});}
    else if(focused.current&&live.current.identity)void session.enter(live.current.identity);
  },[foreground,active,session]);
  const sceneReady=useCallback(()=>session.sceneReady(),[session]);
  const presented=useCallback(()=>{void session.presented();},[session]);
  const view:HomeArrivalView={...state,sceneReady,presented};
  return {view,ownerKey,enter,leave};
}
