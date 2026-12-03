import { AVATAR_CATALOG_VERSION,AVATAR_FRAMING_VERSION,AVATAR_RENDERER_VERSION,DEFAULT_AVATAR,avatarConfigSchema,avatarPhotoResultSchema,
  type AvatarConfig,type AvatarPhotoResult,type AvatarPhotoRound,type AvatarProposalDraft } from '@mundoazul/shared';
import type { PersonalIdentity } from '../personalization/command-session';

export type PhotoKind='cara'|'cuerpo';
export interface AvatarPhotoAsset {uri:string;data:string;mediaType:'image/jpeg'|'image/png'|'image/webp'}
export interface CandidateRender {images:(AvatarPhotoAsset&{view:'busto'|'figura'})[];release():void}
export interface AvatarPhotoPorts {
  id():string;now?():number;code(error:unknown):string|null;
  prepare(kind:PhotoKind,uri:string,temporary:boolean,signal:AbortSignal):Promise<AvatarPhotoAsset>;
  remove(photo:AvatarPhotoAsset):void|Promise<void>;
  removeSource?(uri:string,temporary:boolean):void|Promise<void>;
  write(owner:PersonalIdentity,body:AvatarPhotoRound,signal:AbortSignal):Promise<unknown>;
  cancel(owner:PersonalIdentity,operationId:string):Promise<void>;
  discard?(owner:PersonalIdentity,target:{proposalId?:string;operationId?:string}):Promise<void>;
  render(config:AvatarConfig,signal:AbortSignal):Promise<CandidateRender>;
}
type Phase='idle'|'preparing'|'looking'|'rendering'|'review'|'unknown'|'error'|'expired'|'cancelled'|'discarding';
export interface AvatarPhotoState {
  phase:Phase;busy:boolean;baseRevision:number;draft:AvatarConfig;result:AvatarPhotoResult|null;message:string|null;
  photos:{kind:PhotoKind;uri:string}[];previews:{view:'busto'|'figura';uri:string}[];
}
export const EMPTY_AVATAR_PHOTO:AvatarPhotoState={phase:'idle',busy:false,baseRevision:0,draft:DEFAULT_AVATAR,result:null,message:null,photos:[],previews:[]};
const busy=(phase:Phase)=>phase==='preparing'||phase==='looking'||phase==='rendering'||phase==='discarding';

/** RAM-only proposal controller. Photos are owned leases; saved avatar authority remains on the server. */
export class AvatarPhotoFlow {
  private owner:PersonalIdentity|null=null;
  private state:AvatarPhotoState={...EMPTY_AVATAR_PHOTO};
  private sequence=0;
  private abort:AbortController|null=null;
  private operation:{id:string;startedAt:string}|null=null;
  private pending:AvatarPhotoRound|null=null;
  private proposalId:string|null=null;
  private original={config:DEFAULT_AVATAR,revision:0};
  private discardTarget:{proposalId?:string;operationId?:string}|null=null;
  private rendered:CandidateRender|null=null;
  private readonly photos=new Map<PhotoKind,AvatarPhotoAsset>();
  private readonly listeners=new Set<()=>void>();
  constructor(private readonly port:AvatarPhotoPorts){}
  snapshot=()=>this.state;
  subscribe=(listener:()=>void)=>{this.listeners.add(listener);return()=>{this.listeners.delete(listener);};};
  owns(owner:PersonalIdentity|null){return this.owner?.userId===owner?.userId&&this.owner?.sessionId===owner?.sessionId;}
  private now(){return (this.port.now??Date.now)();}
  expiresAt(){return this.operation?Date.parse(this.operation.startedAt)+10*60_000:null;}
  private set(change:Partial<AvatarPhotoState>){
    this.state={...this.state,...change,photos:[...this.photos].map(([kind,photo])=>({kind,uri:photo.uri}))};
    this.state.busy=busy(this.state.phase);for(const listener of this.listeners)listener();
  }
  private remove(photo:AvatarPhotoAsset){try{void Promise.resolve(this.port.remove(photo)).catch(()=>{});}catch{/* Startup cleanup retries owned files. */}}
  private clearPhotos(){for(const photo of this.photos.values())this.remove(photo);this.photos.clear();}
  private invalidate(){
    this.sequence++;this.abort?.abort();this.pending=null;
    const operation=this.operation,owner=this.owner;this.operation=null;
    if(operation&&owner)try{void this.port.cancel(owner,operation.id).catch(()=>{});}catch{/* Local authority is already invalidated. */}
    this.rendered?.release();this.rendered=null;
  }
  /** Re-renders or background cache refreshes cannot replace the revision captured when this owner opened the flow. */
  open(owner:PersonalIdentity|null,config:AvatarConfig,baseRevision:number){
    if(this.owns(owner))return;
    this.invalidate();this.clearPhotos();this.owner=owner;
    this.proposalId=null;this.discardTarget=null;this.original={config:avatarConfigSchema.parse(config),revision:baseRevision};
    this.state={...EMPTY_AVATAR_PHOTO,draft:avatarConfigSchema.parse(config),baseRevision};this.set({});
  }
  /** Capture before opening a picker or camera, so its late result cannot enter another account. */
  selection(){
    const owner=this.owner,sequence=this.sequence;
    return {keep:async(kind:PhotoKind,uri:string,temporary:boolean)=>{
      if(!owner||this.owner!==owner||this.sequence!==sequence){await this.removeSource(uri,temporary);return;}
      await this.keep(kind,uri,temporary);
    }};
  }
  private async removeSource(uri:string,temporary:boolean){
    try{await this.port.removeSource?.(uri,temporary);}catch{/* The source journal retries private-cache cleanup at the next photo use. */}
  }
  async keep(kind:PhotoKind,uri:string,temporary:boolean){
    if(!this.owner){await this.removeSource(uri,temporary);return;}
    this.invalidate();this.abort=new AbortController();const sequence=this.sequence;
    this.set({phase:'preparing',message:null,result:null,previews:[]});
    try{
      const photo=await this.port.prepare(kind,uri,temporary,this.abort.signal);
      if(sequence!==this.sequence){this.remove(photo);return;}
      const old=this.photos.get(kind);if(old)this.remove(old);this.photos.set(kind,photo);this.set({phase:'idle'});
    }catch{if(sequence===this.sequence)this.set({phase:'error',message:'No pude preparar la foto. Elige otra o continúa a mano.'});}
  }
  removePhoto(kind:PhotoKind){
    this.invalidate();const photo=this.photos.get(kind);if(photo)this.remove(photo);this.photos.delete(kind);
    this.set({phase:'idle',result:null,previews:[],message:null});
  }
  cancel(){this.invalidate();this.clearPhotos();this.set({phase:'cancelled',previews:[],message:'Se detuvo el ajuste. Tu borrador se conserva para editarlo a mano.'});}
  recover(draft:AvatarProposalDraft){
    if(!this.owner||this.state.busy||this.photos.size||this.state.result||!['idle','cancelled'].includes(this.state.phase))return;
    this.proposalId=draft.id;
    this.set({phase:'expired',draft:draft.config,baseRevision:draft.baseRevision,previews:[],message:draft.outdated?
      'Recuperé las piezas de tu borrador. El personaje guardado cambió; revísalo antes de guardar. Las fotos ya no están disponibles.':
      'Recuperé las piezas de tu borrador. Puedes editarlas a mano; elige fotos de nuevo para otro ajuste.'});
  }
  /** Only a deliberate review action supplies a newer canonical revision; background refreshes never rebase the draft. */
  reviewSaved(config:AvatarConfig,revision:number):boolean{
    if(this.state.busy||this.pending||!Number.isInteger(revision)||revision<0)return false;
    this.invalidate();this.original={config:avatarConfigSchema.parse(config),revision};
    this.set({phase:'idle',baseRevision:revision,result:null,previews:[],message:'Revisaste el personaje guardado. Tu borrador conserva sus piezas.'});return true;
  }
  async discard():Promise<boolean>{
    const owner=this.owner;if(!owner||this.state.busy&&this.state.phase==='discarding')return false;
    this.discardTarget??={...(this.proposalId?{proposalId:this.proposalId}:{}),...(this.operation?{operationId:this.operation.id}:{})};
    const target=this.discardTarget;this.invalidate();this.clearPhotos();const sequence=this.sequence;
    this.set({phase:'discarding',previews:[],message:'Descartando la propuesta…'});
    try{
      if(target.proposalId||target.operationId){if(!this.port.discard)throw Error('unavailable');await this.port.discard(owner,target);}
      if(sequence!==this.sequence)return false;
      this.proposalId=null;this.discardTarget=null;
      this.set({phase:'idle',result:null,draft:this.original.config,baseRevision:this.original.revision,message:null});return true;
    }catch{if(sequence===this.sequence)this.set({phase:'error',message:'No pude confirmar que se descartó el borrador. Puedes comprobar el mismo descarte.'});return false;}
  }
  checkExpiry(){
    if(!this.operation||Date.parse(this.operation.startedAt)+10*60_000>this.now())return;
    this.expire();
  }
  private expire(){this.invalidate();this.clearPhotos();this.set({phase:'expired',previews:[],message:'Las fotos expiraron. Conservé las piezas del borrador; vuelve a elegir fotos para otro ajuste.'});}
  analyze(){return this.begin(0);}
  async refine(){
    this.checkExpiry();
    if(this.state.phase!=='review'||!this.state.result?.canRefine||!this.rendered)return;
    return this.begin(this.state.result.round+1);
  }
  private async begin(round:number){
    if(!this.owner||this.state.busy||this.pending)return;
    if(round===0&&this.state.result)return;
    const face=this.photos.get('cara');
    if(!face){this.set({phase:'error',message:'Primero elige una foto de tu cara. El cuerpo entero es opcional.'});return;}
    this.operation??={id:this.port.id(),startedAt:new Date(this.now()).toISOString()};
    const body:AvatarPhotoRound={operationId:this.operation.id,startedAt:this.operation.startedAt,round,baseRevision:this.state.baseRevision,
      baseConfig:avatarConfigSchema.parse(this.state.draft),catalogVersion:AVATAR_CATALOG_VERSION,rendererVersion:AVATAR_RENDERER_VERSION,framingVersion:AVATAR_FRAMING_VERSION,
      images:[...this.photos].map(([kind,photo])=>({kind,data:photo.data,mediaType:photo.mediaType})),
      ...(round>0&&this.rendered&&this.state.result?{candidate:{config:this.state.result.proposal,
        renders:this.rendered.images.map(({view,data,mediaType})=>({view,data,mediaType}))}}:{})};
    this.pending=body;return this.perform();
  }
  async retry(){if(this.pending&&!this.state.busy&&this.owner)return this.perform();}
  private async perform(){
    const body=this.pending,owner=this.owner;if(!body||!owner)return;
    this.abort?.abort();this.abort=new AbortController();const sequence=++this.sequence;
    this.set({phase:'looking',message:body.round?'Comparando el candidato con tus fotos…':'Mirando tus fotos y las piezas del catálogo…'});
    try{
      const raw=await this.port.write(owner,body,this.abort.signal);
      if(sequence!==this.sequence)return;
      const parsed=avatarPhotoResultSchema.safeParse(raw);
      if(!parsed.success)throw Error('No pude comprobar la propuesta recibida. Conserva tu borrador y comprueba el mismo ajuste.');
      const result=parsed.data;
      if(result.operationId!==body.operationId||result.round!==body.round||result.baseRevision!==body.baseRevision)throw Error('No pude comprobar el recibo de esta propuesta.');
      this.pending=null;this.proposalId=result.proposalId??null;this.set({result,draft:result.proposal});await this.draw(result,sequence,this.abort.signal);
    }catch(error){
      if(sequence!==this.sequence)return;
      const code=this.port.code(error);
      if(code==='expired'){this.expire();return;}
      if(['avatar_conflict','invalid_input','invalid_image','invalid_proposal','no_face','consent_required','unavailable','unauthorized','operation_conflict','cancelled','unknown','rate_limit'].includes(code??'')){
        this.invalidate();
        this.set({phase:'error',result:null,previews:[],message:error instanceof Error?error.message:'Ese ajuste no puede continuar. Conserva tu borrador y elige fotos para otro ajuste.'});
        return;
      }
      this.set({phase:this.pending?'unknown':'error',message:error instanceof Error?error.message:'No pude confirmar el ajuste. Tu borrador sigue disponible.'});
    }
  }
  private async draw(result:AvatarPhotoResult,sequence:number,signal:AbortSignal){
    this.set({phase:'rendering',message:'Dibujando las piezas propuestas…'});
    let rendered:CandidateRender;
    try{rendered=await this.port.render(result.proposal,signal);}catch{throw Error('No pude dibujar el candidato. Conserva tu borrador y vuelve a intentar el dibujo.');}
    if(sequence!==this.sequence||signal.aborted){rendered.release();return;}
    if(rendered.images.length!==2||new Set(rendered.images.map(i=>i.view)).size!==2){rendered.release();throw Error('No pude dibujar las dos vistas del candidato. Tu borrador sigue disponible.');}
    this.rendered?.release();this.rendered=rendered;
    this.set({phase:'review',message:null,previews:rendered.images.map(({view,uri})=>({view,uri}))});
  }
  async retryRender(){
    if(this.state.busy||!this.state.result||!this.owner||this.pending)return;
    this.abort?.abort();this.abort=new AbortController();const sequence=++this.sequence;
    try{await this.draw(this.state.result,sequence,this.abort.signal);}catch(error){if(sequence===this.sequence)this.set({phase:'error',message:error instanceof Error?error.message:'No pude dibujar el candidato.'});}
  }
  manualDraft(){return {config:avatarConfigSchema.parse(this.state.draft),baseRevision:this.state.baseRevision,
    source:this.state.result||this.proposalId?'fotos' as const:'manual' as const,...(this.proposalId?{proposalId:this.proposalId}:{})};}
}
