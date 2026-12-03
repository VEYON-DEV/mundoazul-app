import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AgentOpsBackground, AgentOpsContactDetail, AgentOpsCosts, AgentOpsMemoryResponse, AgentOpsTurnDetail,
} from '@mundoazul/shared';
import { isAbort, toApiError, type ApiError } from '../../api/http';
import { opsApi } from '../../api/ops';
import { useResource, type Resource } from '../../lib/use-resource';
import { latestTurnId, mergeDetails } from './thread-model';

/** Refresco acotado: solo si se sigue el último turno y la pestaña está visible. */
const FOLLOW_MS = 15_000;

export interface Conversation {
  contact: Resource<AgentOpsContactDetail>;
  detail: AgentOpsContactDetail | undefined;
  older: { loading: boolean; error: ApiError | undefined; load: () => void };
  selectedTurnId: string | null;
  following: boolean;
  turn: Resource<AgentOpsTurnDetail>;
  memory: Resource<AgentOpsMemoryResponse>;
  background: Resource<AgentOpsBackground>;
  costs: Resource<AgentOpsCosts>;
  refreshAll: () => void;
}

export function useConversation(persona: string | null, fixedTurn: string | null): Conversation {
  const following = fixedTurn === null;
  const refresh = following ? FOLLOW_MS : undefined;
  const contact = useResource(persona && `contact:${persona}`, signal => opsApi.contact(persona!, null, signal), refresh);
  const [olderPages, setOlderPages] = useState<AgentOpsContactDetail[]>([]);
  const [olderState, setOlderState] = useState<{ loading: boolean; error: ApiError | undefined }>({ loading: false, error: undefined });
  const olderAbort = useRef<AbortController | null>(null);

  useEffect(() => {
    olderAbort.current?.abort();
    setOlderPages([]);
    setOlderState({ loading: false, error: undefined });
  }, [persona]);

  const detail = useMemo(() => (contact.data ? mergeDetails([...olderPages, contact.data]) : undefined), [olderPages, contact.data]);

  const loadOlder = useCallback(() => {
    const before = detail?.before;
    if (!persona || before === null || before === undefined) return;
    olderAbort.current?.abort();
    const abort = new AbortController();
    olderAbort.current = abort;
    setOlderState({ loading: true, error: undefined });
    opsApi.contact(persona, before, abort.signal).then(
      page => { setOlderPages(pages => [page, ...pages]); setOlderState({ loading: false, error: undefined }); },
      (error: unknown) => {
        if (isAbort(error)) return;
        setOlderState({ loading: false, error: toApiError(error, 'No se pudo cargar.') });
      });
  }, [persona, detail?.before]);

  const selectedTurnId = fixedTurn ?? latestTurnId(contact.data);
  const turn = useResource(persona && selectedTurnId && `turn:${persona}:${selectedTurnId}`,
    signal => opsApi.turn(persona!, selectedTurnId!, signal), refresh);
  const memory = useResource(persona && `memory:${persona}`, signal => opsApi.memory(persona!, signal), refresh);
  const background = useResource(persona && `background:${persona}`, signal => opsApi.background(persona!, signal), refresh);
  const costs = useResource(persona && `costs:${persona}`, signal => opsApi.costs(persona!, signal), refresh);

  const refreshAll = useCallback(() => {
    contact.reload(); turn.reload(); memory.reload(); background.reload(); costs.reload();
  }, [contact, turn, memory, background, costs]);

  return { contact, detail, older: { ...olderState, load: loadOlder }, selectedTurnId, following, turn, memory, background, costs, refreshAll };
}
