import { ConversationContinuation } from './conversation-continuation';

/** La pantalla principal, donde tu personaje saluda al llegar: Hoy. */
export const HOME_ROUTE='/hoy';
export interface HomeVoiceState {
  owner:string|null;
  pathname:string;
  appActive:boolean;
  enabled:boolean;
  reader:boolean;
  companionActive:boolean;
  interacting:boolean;
  input:{micPermission:string;cancel():void;listen(manual:boolean):void};
}
interface Ports {
  current():HomeVoiceState;
  prepare(text:string):number;
  owns(token:number):boolean;
  speak(text:string):Promise<boolean>;
}
const conditions=(s:HomeVoiceState)=>({owner:s.owner,foreground:s.appActive,atHome:s.pathname===HOME_ROUTE,
  enabled:s.enabled,reader:s.reader,micGranted:s.input.micPermission==='granted',companion:s.companionActive});

/** Shares the real playback/receipt gates between the greeting and its short continuation. */
export class HomeConversationVoice {
  constructor(private readonly ports:Ports,private readonly continuation:ConversationContinuation){}
  private owns(owner:string,token:number){
    const s=this.ports.current();
    return s.owner===owner&&s.appActive&&s.pathname===HOME_ROUTE&&this.ports.owns(token);
  }
  async greet(text:string,beforeListen:()=>Promise<boolean>){
    const initial=this.ports.current(),owner=initial.owner;
    if(!owner||!initial.appActive||initial.pathname!==HOME_ROUTE||initial.interacting||initial.companionActive||!initial.enabled||initial.reader)return false;
    initial.input.cancel();
    const token=this.ports.prepare(text);
    if(token<0)return false;
    const completed=await this.ports.speak(text);
    if(!completed||!this.owns(owner,token))return false;
    const confirmed=await beforeListen(),s=this.ports.current();
    if(confirmed&&this.owns(owner,token)&&!s.reader&&s.enabled&&s.input.micPermission==='granted'&&!s.companionActive){
      this.continuation.begin(owner);
      s.input.listen(false);
    }
    return completed;
  }
  replyFinished(){
    const s=this.ports.current();
    if(!this.continuation.next(conditions(s)))return false;
    s.input.listen(false);
    return true;
  }
}
