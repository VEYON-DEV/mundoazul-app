import { personalFactWriteSchema,parsePersonalFactsSnapshot,parsePersonalFactsResult,type PersonalFactValue,
  type PersonalFactWrite,type PersonalFactDelete,type PersonalFactsSnapshot } from '@mundoazul/shared';
import { PersonalCommandSession,emptyPersonalState,type PersonalIdentity } from './command-session';
export type { PersonalIdentity } from './command-session';
export interface PersonalFactsTransport {
  read(identity: PersonalIdentity,signal: AbortSignal): Promise<unknown>;
  write(identity: PersonalIdentity,path:'save'|'delete',body: PersonalFactWrite|PersonalFactDelete,signal: AbortSignal): Promise<unknown>;
  operationId(): string;
  status(error: unknown): number|null;
  code?(error: unknown): string|null;
}
interface Pending {path:'save'|'delete';body:PersonalFactWrite|PersonalFactDelete}
export const EMPTY_PERSONAL_FACTS=emptyPersonalState<PersonalFactsSnapshot>();

/** Ficha-specific validation; identity and retry authority belong to PersonalCommandSession. */
export class PersonalFactsSession extends PersonalCommandSession<PersonalFactsSnapshot,Pending> {
  constructor(private readonly facts: PersonalFactsTransport) {
    super({read:(identity,signal)=>facts.read(identity,signal),status:error=>facts.status(error),code:error=>facts.code?.(error)??null,
      write:(identity,pending,signal)=>facts.write(identity,pending.path,pending.body,signal)},
      {parse:parsePersonalFactsSnapshot,result:parsePersonalFactsResult,noun:'ficha'});
  }
  async save(fact: PersonalFactValue,factId?: string) {
    if (!this.canWrite()) return this.reject('Primero revisa el pedido pendiente o vuelve a cargar tu ficha.');
    const parsed=personalFactWriteSchema.safeParse({operationId:this.facts.operationId(),expectedRevision:this.currentSnapshot()!.revision,
      ...(factId?{factId}:{}),fact,source:{kind:'manual'},authorization:'explicit_request'});
    if (!parsed.success) return this.reject('Revisa los datos antes de guardarlos.');
    return this.submit({path:'save',body:parsed.data});
  }
  async remove(factId: string) {
    if (!this.canWrite() || !this.currentSnapshot()!.facts.some(fact=>fact.id===factId)) return this.reject('Actualiza la ficha antes de borrar ese dato.');
    return this.submit({path:'delete',body:{operationId:this.facts.operationId(),expectedRevision:this.currentSnapshot()!.revision,factId}});
  }
}
