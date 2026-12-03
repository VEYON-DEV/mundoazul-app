interface Conditions {owner:string|null;foreground:boolean;atHome:boolean;enabled:boolean;reader:boolean;micGranted:boolean;companion:boolean}
/** A short, foreground-only exchange. Silence, local commands and navigation retire it. */
export class ConversationContinuation {
  private owner:string|null=null;
  private until=0;
  constructor(private readonly now=()=>Date.now()){}
  begin(owner:string){this.owner=owner;this.until=this.now()+5*60_000;}
  stop(){this.owner=null;this.until=0;}
  next(state:Conditions){
    const allowed=this.owner!==null&&state.owner===this.owner&&this.now()<this.until&&state.foreground&&state.atHome
      &&state.enabled&&!state.reader&&state.micGranted&&!state.companion;
    if(!allowed)this.stop();return allowed;
  }
}
