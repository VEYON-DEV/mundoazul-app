import { assistantTargetSchema, type AgentEvent, type AgentTurnRequest, type AssistantRequest } from '@mundoazul/shared';
import { Platform } from 'react-native';
import { API_URL, authClient } from '../../api/auth-client';
import { api } from '../../api/http';
import { AssistantHttpError, legacyAssistantText, streamAgentTurn, type AgentTransport } from './assistant-stream';
import { voiceFetch } from './voice-fetch';

type Advertised = Pick<AgentTransport,'screenGuidance'|'screenVision'|'notebookViews'|'therapy'|'companionStart'|'appLaunch'|'companionIntro'|'screenStatus'|'camera'>;
/** Lo que anunció la API para esta sesión, la última vez que respondió a tiempo. */
let advertised:{key:string;at:number;value:Advertised}|null=null;
/** Una consulta lenta (datos móviles) no deja a tu personaje sin la pantalla: se usa lo último que anunció. */
const ADVERTISED_MS=30*60_000;

/** Solo lo que la API anunció con 1: cualquier otro valor no habilita nada. */
export function readCapabilities(value:Record<string,unknown>):Advertised{
  return {...(value.screenGuidance===1?{screenGuidance:1 as const}:{}),...(value.screenVision===1?{screenVision:1 as const}:{}),...(value.camera===1?{camera:1 as const}:{}),
    ...(value.viewReceipts===1?{notebookViews:1 as const}:{}),...(value.therapy===1?{therapy:1 as const}:{}),
    ...(value.companionStart===1?{companionStart:1 as const}:{}),...(value.appLaunch===1?{appLaunch:1 as const}:{}),
    ...(value.companionIntro===1?{companionIntro:1 as const}:{}),...(value.screenStatus===1?{screenStatus:1 as const}:{})};
}

export async function agentConnection(sessionId?:string): Promise<AgentTransport> {
  const cookie = Platform.OS === 'web' ? undefined : await authClient.getCookie();
  const connection:AgentTransport={ baseUrl: API_URL, fetcher: voiceFetch,
    web: Platform.OS === 'web', ...(cookie ? { cookie } : {}),...(sessionId?{sessionId}:{}) };
  // New event types require an advertised server capability. Old APIs keep verbal guidance.
  const key=`${API_URL}|${sessionId??''}`;
  const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),1500);
  let fresh:Advertised|null=null;
  try{
    const response=await connection.fetcher(`${API_URL.replace(/\/$/,'')}/api/agent/capabilities`,{
      headers:{accept:'application/json',...(cookie?{cookie}:{}),...(sessionId?{'x-mundoazul-session':sessionId}:{})},credentials:connection.web?'include':'omit',signal:abort.signal});
    if(response.ok&&Number(response.headers.get('content-length')??0)<=1024){
      const text=await response.text();if(text.length<=1024){const value:unknown=JSON.parse(text);if(value&&typeof value==='object')fresh=readCapabilities(value as Record<string,unknown>);}
    }else await response.body?.cancel();
  }catch{/* Unadvertised or unavailable capability never permits transmitting screen nodes. */}
  finally{clearTimeout(timer);}
  if(fresh){
    // La cámara exige un anuncio fresco: un rollback de API puede rechazar sus campos.
    const {camera: _camera,...cached}=fresh;
    advertised={key,at:Date.now(),value:cached};
  }
  // Sin respuesta a tiempo: lo que esta misma API anunció a esta misma sesión hace poco; nunca de otra.
  const value=fresh??(advertised?.key===key&&Date.now()-advertised.at<ADVERTISED_MS?advertised.value:null);
  return value?{...connection,...value}:connection;
}
export async function* requestAgent(input: AssistantRequest, turn: AgentTurnRequest, connection: AgentTransport, signal: AbortSignal): AsyncGenerator<AgentEvent> {
  try {
    yield* streamAgentTurn(turn, input, connection, signal);
  } catch (error) {
    if (!(error instanceof AssistantHttpError) || error.status !== 404 || signal.aborted) throw error;
    if (input.screen?.startsWith('companion:')) {
      yield { type: 'error', message: 'La guía fuera de MundoAzul no está disponible por ahora. Puedes volver a intentarlo más tarde.' };
      return;
    }
    // Compatibilidad de despliegue: una API anterior nunca inició este stream.
    const reply = await api<{ reply: string; activityId: string | null }>('/asistente', { method: 'POST', body: { text: legacyAssistantText(input) }, signal });
    if (signal.aborted) return;
    if (reply.activityId) {
      const target = assistantTargetSchema.parse({ kind: 'activity', activityId: reply.activityId });
      yield { type: 'action', id: 'legacy-navigation', target };
    }
    yield { type: 'text', delta: reply.reply.slice(0, 1600) };
    yield { type: 'done' };
  }
}

