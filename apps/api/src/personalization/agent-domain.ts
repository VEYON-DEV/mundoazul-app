import { createHash } from 'node:crypto';
import type pg from 'pg';
import { activityById,addDays,HOME_GREETING,limaDate,personalFactSummary,type AssistantTarget,type JourneyChange,type NotebookPage,type PersonalFactValue } from '@mundoazul/shared';
import type { AgentIdentity,AgentTurn } from '../agent-runtime/conversation/ports.js';
import { AgentStoreFailure } from '../agent-runtime/conversation/ports.js';
import { inPersonTransaction } from '../db/person-transaction.js';
import { readPersonalFacts } from './fact-reader.js';
import { readJourney } from './journey-reader.js';
import { PersonalFactStore } from './fact-store.js';
import { JourneyStore } from './journey-store.js';
import { JourneyFailure } from './journey-failure.js';
import { PersonalizationFailure } from './failure.js';
import { markPersonalContext,personalTurnText } from './context-privacy.js';
import { sameDeclaredFact } from './agent-intent.js';
import { welcomeGuide } from './welcome.js';
import { cancelNotice,createNotice,type NewNotice } from '../avisos/avatar-notices.js';
import { cancelMission,completeTalkMission,createMission,createTalkMission,type MissionQuery,type NewMission,type NewTalkMission } from '../juego/avatar-missions.js';

const clip=(text:string,max=12000)=>Buffer.byteLength(text)<=max?text:text.slice(0,Math.floor(max/4))+'… Abre esa página para ver el contenido completo.';
const states:Record<string,string>={draft:'borrador',active:'activo',paused:'en pausa',completed:'terminado',archived:'archivado',
  pending:'pendiente',in_progress:'en progreso',unavailable:'no disponible',superseded:'reemplazado',cancelled:'cancelado',stale:'necesita actualización'};
const dateLabel=(value:string)=>new Intl.DateTimeFormat('es-PE',{dateStyle:'long',timeZone:'America/Lima'}).format(new Date(value.length===10?value+'T12:00:00Z':value));
/** Un plan sigue «activo» en la base después de su último día (inicio + días − 1); para tu personaje ya terminó. */
export function planEnded(plan:{state:string;startDate:string;days:number},today=limaDate()):boolean{
  return plan.state==='active'&&addDays(plan.startDate,plan.days-1)<today;
}
export function planState(plan:{state:string;startDate:string;days:number},today=limaDate()):string{
  return planEnded(plan,today)?`terminó el ${dateLabel(addDays(plan.startDate,plan.days-1))}`:states[plan.state]??plan.state;
}
const pgQuery=(client:pg.PoolClient):MissionQuery=>async(text,params)=>(await client.query(text,params?[...params]:undefined)).rows as Record<string,unknown>[];
export function personalToolOperation(turn:AgentTurn,callId:string){
  const hash=createHash('sha256').update(JSON.stringify(['personal-tool-v1',turn.id,callId])).digest('hex');
  return `${hash.slice(0,8)}-${hash.slice(8,12)}-5${hash.slice(13,16)}-a${hash.slice(17,20)}-${hash.slice(20,32)}`;
}
/** Domain adapters only. The existing agent loop owns admission, effects and public-result journaling. */
export class AgentPersonalDomain{
  private readonly facts:PersonalFactStore;private readonly journey:JourneyStore;
  /** notices: el servidor puede mandar avisos al celular (Firebase configurado); si no, programar_aviso no se ofrece. */
  readonly notices:boolean;
  constructor(private readonly pool:pg.Pool,options:{notices?:boolean}={}){this.notices=options.notices===true;this.facts=new PersonalFactStore(pool);this.journey=new JourneyStore(pool);}
  /** Solo con el turno vigente; qué guardar y cuándo lo decide el personaje, sin reglas de frase. */
  private transaction<T>(identity:AgentIdentity,turn:AgentTurn,run:(client:pg.PoolClient)=>Promise<T>){
    return inPersonTransaction(this.pool,identity,()=>new AgentStoreFailure('lease_lost'),async client=>{
      await personalTurnText(client,identity,turn);return run(client);
    });
  }
  private context(identity:AgentIdentity,turn:AgentTurn){return this.transaction(identity,turn,async client=>{
    await markPersonalContext(client,identity.userId);
    return {facts:await readPersonalFacts(client,identity.userId),journey:await readJourney(client,identity.userId)};
  });}
  /** Misiones de tu personaje: sin validaciones de frase; el premio lo decide el personaje. */
  createMission(identity:AgentIdentity,turn:AgentTurn,callId:string,input:NewMission):Promise<string>{
    return inPersonTransaction(this.pool,identity,()=>new AgentStoreFailure('lease_lost'),
      client=>createMission(pgQuery(client),identity.userId,personalToolOperation(turn,callId),input));
  }
  createTalkMission(identity:AgentIdentity,turn:AgentTurn,callId:string,input:NewTalkMission):Promise<string>{
    return inPersonTransaction(this.pool,identity,()=>new AgentStoreFailure('lease_lost'),
      client=>createTalkMission(pgQuery(client),identity.userId,personalToolOperation(turn,callId),input));
  }
  /** Tu personaje decide que se cumplió conversando; la Energía Azul se acredita una sola vez. */
  completeTalkMission(identity:AgentIdentity,alias:string):Promise<string>{
    return inPersonTransaction(this.pool,identity,()=>new AgentStoreFailure('lease_lost'),client=>completeTalkMission(pgQuery(client),identity.userId,alias));
  }
  createNotice(identity:AgentIdentity,turn:AgentTurn,callId:string,input:NewNotice):Promise<string>{
    return inPersonTransaction(this.pool,identity,()=>new AgentStoreFailure('lease_lost'),
      client=>createNotice(pgQuery(client),identity.userId,personalToolOperation(turn,callId),input));
  }
  /** Varias horas en una llamada (una medicina de las 8 y de las 20): un aviso por hora, cada uno con su propia operación. */
  async createNotices(identity:AgentIdentity,turn:AgentTurn,callId:string,input:Omit<NewNotice,'time'>,times:readonly string[]):Promise<string>{
    const results:string[]=[];
    for(const [index,time] of [...new Set(times)].entries())
      results.push(await this.createNotice(identity,turn,index?`${callId}#${index+1}`:callId,{...input,time}));
    return results.join(' ');
  }
  cancelNotice(identity:AgentIdentity,alias:string):Promise<string>{
    return inPersonTransaction(this.pool,identity,()=>new AgentStoreFailure('lease_lost'),client=>cancelNotice(pgQuery(client),alias));
  }
  cancelMission(identity:AgentIdentity,alias:string):Promise<string>{
    return inPersonTransaction(this.pool,identity,()=>new AgentStoreFailure('lease_lost'),client=>cancelMission(pgQuery(client),alias));
  }
  async read(identity:AgentIdentity,turn:AgentTurn,section:string,alias?:string):Promise<string>{
    const state=await this.context(identity,turn),snapshot=state.journey;
    if(section==='facts')return clip(state.facts.facts.filter(f=>!alias||f.alias===alias).map(f=>`${f.alias}: ${personalFactSummary(f)}. Declarado por la persona, confirmado el ${dateLabel(f.confirmedAt)}.`).join('\n')||'No encontré datos vigentes con esa selección. No infieras diagnósticos ni medicación.');
    if(section==='notes')return clip(snapshot.notes.filter(n=>!alias||n.alias===alias).slice(0,alias?1:20).map(n=>`${n.alias}: ${n.title}.${alias?` Texto escrito por la persona: ${n.body}`:' Abre o consulta su alias para leer el texto.'}`).join('\n')||'No hay notas con esa selección.');
    if(section==='assessments')return snapshot.assessments.slice(0,5).map(a=>`Cuestionario propio de MundoAzul versión ${a.version}, aplicado el ${dateLabel(a.submittedAt)}. No es una evaluación clínica ni un diagnóstico.`).join('\n')||'No hay aplicaciones previas del cuestionario propio.';
    if(section==='plans')return clip(snapshot.plans.filter(p=>!alias||`plan-${p.version}`===alias).map(p=>`plan-${p.version} (versión ${p.version}): ${planState(p)}, ${p.outdated?'necesita actualización':'entradas vigentes'}, desde el ${dateLabel(p.startDate)} por ${p.days} días. ${p.warnings.join(' ')}`).join('\n')||'No hay planes con esa selección.');
    if(section==='today')return clip(snapshot.plans.filter(p=>p.state==='active'&&!planEnded(p)).map(p=>`plan-${p.version}${p.outdated?' necesita actualización; no debe iniciarse':''}: ${p.items.filter(i=>i.date===limaDate()).map(i=>`${activityById(i.activityId)!.title}, ${i.minutes} minutos, ${states[i.state]}`).join('; ')}`).join('\n')||'No hay un plan personal activo para hoy. La agenda y el juego mantienen sus propios registros.');
    return clip(snapshot.goals.filter(g=>!alias||g.alias===alias).map(g=>`${g.alias}: ${g.title}. Estado ${states[g.state]}. ${g.milestones.map((m,i)=>`Paso ${i+1}: ${m.title}; ${states[m.state]}. Avances: ${m.entriesTotal??m.entries.length}; un autoinforme no prueba una acción externa.`).join(' ')}`).join('\n')||'No encontré objetivos con esa selección.');
  }
  async target(identity:AgentIdentity,turn:AgentTurn,page:NotebookPage,alias?:string,step?:number):Promise<Extract<AssistantTarget,{kind:'notebook'}>|null>{
    const state=await this.context(identity,turn);
    if(!alias)return step?null:{kind:'notebook',page};
    if(page==='facts'&&!step&&state.facts.facts.some(f=>f.alias===alias))return {kind:'notebook',page,focusAlias:alias};
    if(page==='notes'&&!step&&state.journey.notes.some(n=>n.alias===alias))return {kind:'notebook',page,focusAlias:alias};
    const goal=state.journey.goals.find(g=>g.alias===alias);
    return page==='goals'&&goal&&(!step||goal.milestones[step-1])?{kind:'notebook',page,focusAlias:alias,...(step?{step}:{})}:null;
  }
  async addFact(identity:AgentIdentity,turn:AgentTurn,callId:string,fact:PersonalFactValue){
    const state=await this.context(identity,turn);
    const previous=await this.transaction(identity,turn,async client=>(await client.query(`SELECT 1 FROM personalization.personal_operations
      WHERE user_id=$1 AND operation_id=$2`,[identity.userId,personalToolOperation(turn,callId)])).rowCount);
    if(previous)return 'Este pedido ya fue atendido. Consulta la ficha vigente; no vuelvas a anotarlo.';
    if(state.facts.facts.some(existing=>sameDeclaredFact(existing,fact)))return 'Ese dato ya está anotado. Abre la ficha si quieres revisarlo o corregirlo; no lo dupliques.';
    return this.effect(async()=>{const saved=await this.facts.write(identity,{operationId:personalToolOperation(turn,callId),expectedRevision:state.facts.revision,
      fact,source:{kind:'conversation',turnId:turn.id},authorization:'confirmed_proposal'},turn);
      if(!saved.applied)return 'Este pedido ya fue atendido. Consulta la ficha vigente; no vuelvas a anotarlo.';
      const created=saved.snapshot.facts.find(f=>!state.facts.facts.some(previous=>previous.id===f.id));
      return `Anoté ${created?.alias??'el dato'}: ${personalFactSummary(fact)}. Es una declaración de la persona; puede revisarla, corregirla o borrarla en su ficha.`;});
  }
  /** How the person wants to be called. */
  async saveName(identity:AgentIdentity,turn:AgentTurn,name:string){
    return this.transaction(identity,turn,async client=>{
      await client.query(`INSERT INTO public.profiles(user_id,nickname) VALUES($1,$2)
        ON CONFLICT(user_id) DO UPDATE SET nickname=excluded.nickname,updated_at=now()`,[identity.userId,name]);
      return `Guardé que le dices ${name}. Lo verá en la app; puede cambiarlo cuando quiera.`;
    });
  }
  /**
   * First day after the welcome greeting: the few open questions not yet answered in the ficha. Only while that
   * greeting is in the current context, which also keeps this conversation private in Ops (ops-privacy).
   */
  async welcome(identity:AgentIdentity):Promise<string>{
    return inPersonTransaction(this.pool,identity,()=>new AgentStoreFailure('lease_lost'),async client=>{
      const arrival=(await client.query<{recent:boolean}>(`SELECT a.started_at>clock_timestamp()-interval '24 hours' AND EXISTS(
          SELECT 1 FROM agent_runtime.context_events e JOIN agent_runtime.conversation_roots r ON r.user_id=e.user_id
          WHERE e.user_id=a.user_id AND e.context_epoch=r.context_epoch AND e.source_key LIKE 'home-arrival:%' AND strpos(e.content,$2)>0) AS recent
        FROM agent_runtime.home_arrivals a WHERE a.user_id=$1`,[identity.userId,HOME_GREETING])).rows[0];
      if(!arrival?.recent)return '';
      const kinds=(await client.query<{kind:string}>(`SELECT DISTINCT kind FROM personalization.personal_facts
        WHERE user_id=$1 AND superseded_at IS NULL AND NOT deleted`,[identity.userId])).rows.map(row=>row.kind);
      return welcomeGuide(new Set(kinds));
    });
  }
  async change(identity:AgentIdentity,turn:AgentTurn,callId:string,raw:PersonalAgentChange){
    const state=await this.context(identity,turn),snapshot=state.journey;
    let change:JourneyChange;
    if(raw.kind==='goal'){
      change={type:'create_goal',goal:{title:raw.title,description:'',priority:2,milestones:raw.steps.map(title=>({title,activityId:null}))}};
    }else if(raw.kind==='plan'){
      change={type:'propose_plan',startDate:limaDate(),days:raw.days};
    }else if(raw.kind==='activate_plan'){
      const plan=snapshot.plans.find(p=>`plan-${p.version}`===raw.alias);
      if(!plan)return 'No encontré ese plan. Consulta las versiones actuales.';
      change={type:'activate_plan',planId:plan.id};
    }else if(raw.kind==='activate_goal'){
      const goal=snapshot.goals.find(g=>g.alias===raw.alias);
      if(!goal)return 'No encontré ese objetivo.';
      change={type:'set_goal_state',goalId:goal.id,state:'active'};
    }else if(raw.kind==='note'){
      change={type:'save_note',title:raw.body.slice(0,80),body:raw.body};
    }else{
      const goal=snapshot.goals.find(g=>g.alias===raw.goal),step=goal?.milestones[raw.step-1];
      if(!goal||!step)return 'No encontré ese objetivo y paso.';
      change={type:'record_progress',milestoneId:step.id,outcome:raw.outcome,note:''};
    }
    return this.effect(async()=>{
      const result=await this.journey.write(identity,{operationId:personalToolOperation(turn,callId),expectedRevision:snapshot.revision,change},turn);
      if(!result.applied)return 'Este pedido ya fue atendido. Consulta el cuaderno actual sin repetir el cambio.';
      if(raw.kind==='goal'){const created=result.snapshot.goals.find(g=>!snapshot.goals.some(old=>old.id===g.id));return `Preparé el objetivo ${created?.alias??''} como borrador. Sus pasos externos quedan por acordar; no se activó ni se acreditó una actividad.`;}
      if(raw.kind==='plan')return `Preparé plan-${result.snapshot.plans[0]!.version} como borrador con actividades publicadas. Falta que la persona lo acepte; no es una prescripción clínica.`;
      if(raw.kind==='note'){
        const created=result.snapshot.notes.find(note=>!snapshot.notes.some(previous=>previous.id===note.id));
        return `Guardé ${created?.alias??'la nota'}: ${created?.title??raw.body.slice(0,80)}. Conserva las palabras de la persona; puede corregirla o borrarla en el cuaderno.`;
      }
      if(raw.kind==='progress')return 'Anoté ese avance como autoinforme de la persona. No prueba un envío, una acción en otra app ni concede premios.';
      return 'Guardé la activación elegida. Puedes consultar el estado actual del cuaderno.';
    });
  }
  private async effect(run:()=>Promise<string>){
    try{return await run();}catch(error){
      if(error instanceof JourneyFailure||error instanceof PersonalizationFailure){
        if(error.code==='conflict'||error.code==='stale_plan')return 'No se aplicó el cambio: la ficha, los objetivos o el plan cambiaron. Consulta su estado y pide una elección actual; no reintentes automáticamente.';
        if(error.code==='already_declared')return 'Ese dato ya está declarado. Abre la ficha para revisar y corregir la entrada existente; no la dupliques.';
        return 'No pude guardar ese cambio. Revisa el cuaderno; no anuncies que está guardado ni repitas el pedido automáticamente.';
      }throw error;
    }
  }
}
export type PersonalAgentChange={kind:'goal';title:string;steps:string[]}|{kind:'plan';days:number}|{kind:'activate_plan';alias:string}|{kind:'activate_goal';alias:string}
  |{kind:'note';body:string}|{kind:'progress';goal:string;step:number;outcome:'progress'|'completed'};
