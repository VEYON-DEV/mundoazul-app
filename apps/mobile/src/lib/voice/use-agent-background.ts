import { useEffect, useRef } from 'react';
import { agentConnection } from './agent-connection';
import { watchAgentBackground } from './agent-background';
import { AssistantHttpError } from './assistant-stream';

export const canAnnounceBackground = (foreground: boolean, screen: string): boolean =>
  foreground && ['/hoy', '/mundos', '/yo'].includes(screen.split('?')[0]!);

interface BackgroundOptions {
  accountId: string | null;
  foreground: boolean;
  allowed: boolean;
  busy: boolean;
  run(): Promise<boolean>;
}
/** Readiness may arrive anywhere. Speech waits for an idle home or world hub. */
export function useAgentBackground(options: BackgroundOptions): () => void {
  const live = useRef(options); live.current = options;
  const pending = useRef({ ready: false, retries: 0, notBefore: 0 });
  const running = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const attempt = useRef<() => void>(() => {});
  const epoch = useRef(0);
  attempt.current = () => {
    const state = pending.current, current = live.current;
    if (!state.ready || state.notBefore > Date.now() || !current.accountId || !current.allowed || current.busy || running.current) return;
    state.ready = false; running.current = true;
    const owner = epoch.current;
    void current.run().then(success => {
      if (owner !== epoch.current || success || pending.current.retries++ >= 5) return;
      // Lease conflicts do not regenerate a reserved delivery: the server owns admission/idempotency.
      pending.current.ready = true; pending.current.notBefore = Date.now() + 15000;
      timer.current = setTimeout(() => attempt.current(), 15000);
    }).finally(() => {
      if (owner === epoch.current) { running.current = false; attempt.current(); }
    });
  };
  useEffect(() => { attempt.current(); }, [options.allowed, options.busy]);
  useEffect(() => {
    const owner = ++epoch.current;
    pending.current = { ready: false, retries: 0, notBefore: 0 }; running.current = false;
    if (!options.accountId || !options.foreground) return;
    const abort = new AbortController();
    let retry: ReturnType<typeof setTimeout> | undefined, failures = 0;
    const connect = async () => {
      try {
        const connection = await agentConnection();
        if (abort.signal.aborted) return;
        for await (const _ready of watchAgentBackground(connection, abort.signal)) {
          failures = 0;
          pending.current = { ready: true, retries: 0, notBefore: 0 };
          attempt.current();
        }
      } catch (failure) {
        if (failure instanceof AssistantHttpError && [401, 403, 404].includes(failure.status)) return;
      }
      const delay = Math.min(60000, 5000 * 2 ** Math.min(failures++, 4)) + Math.floor(Math.random() * 1000);
      if (!abort.signal.aborted) retry = setTimeout(() => { void connect(); }, delay);
    };
    void connect();
    return () => {
      if (epoch.current === owner) epoch.current++;
      abort.abort(); if (retry) clearTimeout(retry); if (timer.current) clearTimeout(timer.current);
    };
  }, [options.accountId, options.foreground]);
  return () => attempt.current();
}
