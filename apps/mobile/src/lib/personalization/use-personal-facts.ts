import { randomUUID } from 'expo-crypto';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { useSession } from '../../api/queries';
import { api, ApiError } from '../../api/http';
import { EMPTY_PERSONAL_FACTS, PersonalFactsSession } from './facts-session';
import { invalidatePersonalConversation } from './privacy-fence';
import { onAgentTurnFinished } from './agent-turns';

export function usePersonalFacts() {
  const auth = useSession();
  const userId = auth.data?.user.id, sessionId = auth.data?.session.id;
  const [session] = useState(() => new PersonalFactsSession({
    operationId: randomUUID, status: error => error instanceof ApiError ? error.status : null,
    code: error => error instanceof ApiError ? error.code ?? null : null,
    read: (identity, signal) => api('/personalization/facts', { signal, sessionId: identity.sessionId }),
    write: (identity, path, body, signal) => {
      if(path==='delete'||'factId' in body&&body.factId)invalidatePersonalConversation(identity.userId);
      return api(path === 'save' ? '/personalization/facts' : '/personalization/facts/delete',
        { method: 'POST', body, signal, sessionId: identity.sessionId });
    },
  }));
  const snapshot = useSyncExternalStore(session.subscribe, session.snapshot, session.snapshot);
  useEffect(() => {
    session.setIdentity(userId && sessionId ? { userId, sessionId } : null);
    void session.reload(); return () => session.setIdentity(null);
  }, [userId, sessionId, session]);
  // Lo que anotaste hablando aparece en tu ficha abierta, sin volver a entrar.
  useEffect(() => onAgentTurnFinished(() => void session.reload()), [session]);
  const identity = userId && sessionId ? { userId, sessionId } : null;
  return {
    // React uses this boundary to retire drafts/receipts as soon as the rendered account changes.
    ownerKey: identity ? JSON.stringify([identity.userId, identity.sessionId]) : 'no-session',
    state: session.owns(identity) ? snapshot : EMPTY_PERSONAL_FACTS,
    actions: { save: session.save.bind(session), remove: session.remove.bind(session), reload: session.reload.bind(session), retry: session.retry.bind(session) },
  };
}
