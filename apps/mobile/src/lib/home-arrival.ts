import type { HomeArrivalOffer } from '@mundoazul/shared';
import type { PersonalIdentity } from './personalization/command-session';

export interface HomeArrivalView {pending:boolean;caption:string|null;sceneReady():void;presented():void}
interface Port {
  offer(owner:PersonalIdentity,signal:AbortSignal):Promise<HomeArrivalOffer|null>;
  start(owner:PersonalIdentity,id:string,signal:AbortSignal):Promise<boolean>;
  receipt(owner:PersonalIdentity,id:string,state:'presented'|'spoken',signal:AbortSignal):Promise<void>;
  greet(text:string,beforeListen:()=>Promise<boolean>):Promise<boolean>;
  current(owner:PersonalIdentity):boolean;
  paint(value:{pending:boolean;caption:string|null}):void;
}

/** Admission, paint and speech are separate. An unknown start never replays a greeting. */
export class HomeArrival {
  private sequence=0;
  private owner:PersonalIdentity|null=null;
  private abort:AbortController|null=null;
  private offer:HomeArrivalOffer|null=null;
  private ready=false;
  private starting=false;
  private showing=false;
  constructor(private readonly port:Port){}
  private owns(sequence:number){return sequence===this.sequence&&this.abort!==null&&!this.abort.signal.aborted&&this.owner!==null&&this.port.current(this.owner);}
  async enter(owner:PersonalIdentity):Promise<boolean>{
    this.leave();this.owner={...owner};this.abort=new AbortController();
    const sequence=this.sequence,signal=this.abort.signal;
    this.port.paint({pending:true,caption:null});
    try {
      const offer=await this.port.offer(owner,signal);
      if(!this.owns(sequence))return true;
      this.offer=offer;
      if(!offer){this.port.paint({pending:false,caption:null});return false;}
      void this.start();return true;
    }catch{
      const current=this.owns(sequence);
      if(current)this.port.paint({pending:false,caption:null});
      return !current;
    }
  }
  sceneReady(){if(this.ready)return;this.ready=true;void this.start();}
  private async start(){
    const offer=this.offer,owner=this.owner,abort=this.abort,sequence=this.sequence;
    if(!this.ready||!offer||!owner||!abort||this.starting||!this.owns(sequence))return;
    this.starting=true;
    try {
      const created=await this.port.start(owner,offer.id,abort.signal);
      if(!this.owns(sequence))return;
      this.port.paint({pending:false,caption:created?offer.text:null});
      this.showing=created;
    }catch{if(this.owns(sequence))this.port.paint({pending:false,caption:null});}
  }
  async presented(){
    const offer=this.offer,owner=this.owner,abort=this.abort,sequence=this.sequence;
    if(!this.showing||!offer||!owner||!abort||!this.owns(sequence))return;
    this.showing=false;
    try {
      await this.port.receipt(owner,offer.id,'presented',abort.signal);
      if(!this.owns(sequence))return;
      const spoken=await this.port.greet(offer.text,async()=>{
        if(!this.owns(sequence))return false;
        try{await this.port.receipt(owner,offer.id,'spoken',abort.signal);return this.owns(sequence);}catch{return false;}
      });
      if(spoken&&this.owns(sequence))this.port.paint({pending:false,caption:null});
    }catch{ /* The house and its manual conversation remain available; do not replay an unknown effect. */ }
  }
  leave(){
    this.sequence++;this.abort?.abort();this.abort=null;this.owner=null;this.offer=null;
    this.ready=false;this.starting=false;this.showing=false;
  }
}
