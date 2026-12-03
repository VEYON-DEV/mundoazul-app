import { journeyWriteSchema,parseJourneySnapshot,parseJourneyResult,type JourneyChange,type JourneySnapshot,type JourneyWrite } from '@mundoazul/shared';
import { PersonalCommandSession,emptyPersonalState,type CommandTransport } from './command-session';

export interface JourneyTransport extends CommandTransport<JourneyWrite> { operationId(): string }
export const EMPTY_JOURNEY=emptyPersonalState<JourneySnapshot>();
export class JourneySession extends PersonalCommandSession<JourneySnapshot,JourneyWrite> {
  constructor(private readonly journey: JourneyTransport) { super(journey,{parse:parseJourneySnapshot,result:parseJourneyResult,noun:'cuaderno'}); }
  async change(change: JourneyChange) {
    if (!this.canWrite()) return this.reject('Primero revisa el pedido pendiente o vuelve a cargar tu cuaderno.');
    const parsed=journeyWriteSchema.safeParse({operationId:this.journey.operationId(),expectedRevision:this.currentSnapshot()!.revision,change});
    return parsed.success?this.submit(parsed.data):this.reject('Revisa los datos antes de guardarlos.');
  }
}
