export interface PersonalIdentity { userId: string; sessionId: string }
export interface PersonalViewState<S> {
  phase: 'loading'|'ready'|'unavailable'|'error'; snapshot: S|null; pending: boolean; uncertain: boolean; message: string|null;
}
export interface PersonalFeedback { status: 'saved'|'conflict'|'unknown'|'error'; message: string }
export interface CommandTransport<B> {
  read(identity: PersonalIdentity, signal: AbortSignal): Promise<unknown>;
  write(identity: PersonalIdentity, body: B, signal: AbortSignal): Promise<unknown>;
  status(error: unknown): number|null;
  code?(error: unknown): string|null;
}
interface Contract<S> { parse(raw: unknown): S; result(raw: unknown): {snapshot: S}; noun: 'ficha'|'cuaderno' }
const rejected = new Set(['conflict','already_declared','operation_conflict','not_found','invalid_input','fact_limit',
  'rate_limit','capacity','stale_plan','invalid_transition']);
const feedback = (status: PersonalFeedback['status'], message: string): PersonalFeedback => ({status,message});
export const emptyPersonalState = <S>(): PersonalViewState<S> => ({phase:'loading',snapshot:null,pending:false,uncertain:false,message:null});

/** Canonical owner fence and unknown-outcome policy for personal-domain commands. RAM only. */
export class PersonalCommandSession<S,B> {
  private owner: PersonalIdentity|null = null;
  private sequence = 0;
  private controller: AbortController|null = null;
  private operation: B|null = null;
  private state: PersonalViewState<S> = emptyPersonalState();
  private readonly listeners = new Set<()=>void>();
  constructor(private readonly port: CommandTransport<B>, private readonly contract: Contract<S>) {}
  snapshot = () => this.state;
  subscribe = (listener: ()=>void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  owns(identity: PersonalIdentity|null) { return this.owner?.userId===identity?.userId && this.owner?.sessionId===identity?.sessionId; }
  setIdentity(identity: PersonalIdentity|null) {
    if (this.owns(identity)) return;
    this.sequence++; this.controller?.abort(); this.owner=identity; this.operation=null; this.set(emptyPersonalState());
  }
  protected canWrite() { return Boolean(this.owner && this.state.phase==='ready' && this.state.snapshot && !this.state.pending && !this.operation); }
  protected currentSnapshot() { return this.state.snapshot; }
  protected reject(message: string) { return feedback('error',message); }
  private set(state: PersonalViewState<S>) { this.state=state; for (const listener of this.listeners) listener(); }
  private request() {
    this.controller?.abort(); this.controller=new AbortController();
    const sequence=++this.sequence, owner=this.owner!;
    return {owner,signal:this.controller.signal,current:()=>sequence===this.sequence && this.owns(owner)};
  }
  async reload(): Promise<void> {
    if (!this.owner || this.state.pending) return;
    const request=this.request(), noun=this.contract.noun;
    this.set({...this.state,phase:this.state.snapshot?this.state.phase:'loading',message:null});
    try {
      const snapshot=this.contract.parse(await this.port.read(request.owner,request.signal));
      if (request.current()) this.set({...this.state,phase:'ready',snapshot,message:this.operation?'El último cambio aún necesita confirmación. Reintenta el mismo pedido.':null});
    } catch (error) {
      if (!request.current()) return;
      const status=this.port.status(error);
      this.set({...this.state,phase:status===404?'unavailable':'error',snapshot:status===404||status===401?null:this.state.snapshot,
        message:status===404?`Tu ${noun} todavía no está disponible en esta versión.`:status===401?'Tu sesión terminó. Vuelve a entrar.':`No pude actualizar tu ${noun}. Intenta otra vez.`});
    }
  }
  protected submit(body: B): Promise<PersonalFeedback> {
    if (!this.canWrite()) return Promise.resolve(feedback('error',`Primero revisa el pedido pendiente o vuelve a cargar tu ${this.contract.noun}.`));
    this.operation=body; return this.execute();
  }
  async retry(): Promise<PersonalFeedback> {
    if (!this.operation || this.state.pending || !this.owner) return feedback('error','No hay un pedido pendiente para reintentar.');
    return this.execute();
  }
  private async execute(): Promise<PersonalFeedback> {
    const operation=this.operation!, request=this.request(), noun=this.contract.noun;
    this.set({...this.state,pending:true,message:'Guardando…'});
    try {
      const result=this.contract.result(await this.port.write(request.owner,operation,request.signal));
      if (!request.current()) return feedback('error','Este apartado ya no está abierto.');
      this.operation=null;
      const message=noun==='ficha'?'La ficha quedó actualizada.':'El cuaderno quedó actualizado.';
      this.set({phase:'ready',snapshot:result.snapshot,pending:false,uncertain:false,message}); return feedback('saved',message);
    } catch (error) {
      if (!request.current()) return feedback('error','Este apartado ya no está abierto.');
      const status=this.port.status(error), code=this.port.code?.(error)??'';
      if (this.state.uncertain && !rejected.has(code)) {
        const message=`El pedido anterior sigue sin confirmar. Reintenta el mismo pedido cuando puedas acceder a tu ${noun}.`;
        this.set({...this.state,pending:false,uncertain:true,message,...(status===401?{phase:'error' as const,snapshot:null}:{})}); return feedback('unknown',message);
      }
      if (code==='session_changed') {
        const message=`Tu sesión cambió. Vuelve a abrir tu ${noun}.`; this.operation=null;
        this.set({phase:'error',snapshot:null,pending:false,uncertain:false,message}); return feedback('error',message);
      }
      if (status!==null && ([400,401,403,404,409,410,422].includes(status) || status===429 && code==='rate_limit')) {
        this.operation=null; this.set({...this.state,pending:false,uncertain:false,...(status===401?{snapshot:null,phase:'error' as const}:{})});
        if (status===409 || status===404) await this.reload();
        if (!this.owns(request.owner)) return feedback('error','Este apartado ya no está abierto.');
        const message=code==='fact_limit'?'Tu ficha tiene muchos datos. Puedes cambiar o quitar alguno antes de añadir otro.'
          :code==='capacity'?'Llegaste al límite de este apartado. Puedes editar o retirar lo que ya tienes.'
          :code==='rate_limit'?'Hiciste varios cambios. Espera un momento antes de continuar.'
          :code==='already_declared'?'Ya anotaste ese tipo de dato. Vuelve a la ficha y elige Cambiar para corregirlo.'
          :code==='stale_plan'?'Tu ficha u objetivos cambiaron. Conserva el borrador y propón un plan actualizado.'
          :status===409?`Tu ${noun} cambió. Conserva tu borrador y revisa la versión actual.`
          :status===401?'Tu sesión terminó. Vuelve a entrar.':'No se guardó el cambio. Revisa los datos e inténtalo otra vez.';
        this.set({...this.state,message}); return feedback(status===409?'conflict':'error',message);
      }
      const message='No pude confirmar si se guardó. Reintenta el mismo pedido para comprobarlo.';
      this.set({...this.state,pending:false,uncertain:true,message}); return feedback('unknown',message);
    }
  }
}
