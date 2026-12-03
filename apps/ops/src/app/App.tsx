import { useCallback, useEffect, useMemo, useState } from 'react';
import type { AgentOpsMe } from '@mundoazul/shared';
import { ApiError, onFixture, onUnauthorized } from '../api/http';
import { authApi, opsApi } from '../api/ops';
import { ForbiddenScreen, LoginScreen, ReauthPanel, UnreachableScreen } from '../features/session/AccessScreens';
import { Shell } from '../features/shell/Shell';
import { Skeleton } from '../ui/States';
import { useRoute } from './router';
import { SessionContext, type Session } from './session';

type Gate = { state: 'checking' } | { state: 'login' } | { state: 'forbidden' } | { state: 'unreachable'; message: string }
  | { state: 'ready'; me: AgentOpsMe };

export function App() {
  const [gate, setGate] = useState<Gate>({ state: 'checking' });
  const [expired, setExpired] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [fixture, setFixture] = useState(false);
  const route = useRoute();

  const check = useCallback(async () => {
    try {
      const me = await opsApi.me();
      setGate({ state: 'ready', me });
      setExpired(false);
    } catch (error) {
      const kind = error instanceof ApiError ? error.kind : 'server';
      if (kind === 'unauthorized') setGate(previous => (previous.state === 'ready' ? previous : { state: 'login' }));
      else if (kind === 'forbidden') { setExpired(false); setGate({ state: 'forbidden' }); }
      else setGate({ state: 'unreachable', message: error instanceof ApiError ? error.message : 'Respuesta inesperada del servidor.' });
    }
  }, []);

  useEffect(() => { void check(); }, [check]);
  useEffect(() => onUnauthorized(() => setExpired(true)), []);
  useEffect(() => onFixture(() => setFixture(true)), []);

  const signOut = useCallback(async () => {
    setSigningOut(true);
    try { await authApi.signOut(); } catch { /* La sesión local se descarta igual; el servidor la vence sola. */ }
    setExpired(false);
    setSigningOut(false);
    setGate({ state: 'login' });
  }, []);

  const me = gate.state === 'ready' ? gate.me : null;
  const reauth = useMemo(() => (expired ? <ReauthPanel onSignedIn={() => void check()} /> : null), [expired, check]);
  const session = useMemo<Session | null>(() => me && {
    me, expired, reauth, canEdit: me.role === 'admin', refreshMe: () => void check(), signOut: () => void signOut(),
  }, [me, expired, reauth, check, signOut]);

  return (
    <>
      {fixture && (
        <p className="fixture-banner" role="note">
          Datos simulados de desarrollo · adaptador local, no es el servicio real ni un proveedor
        </p>
      )}
      {gate.state === 'checking' && <main className="access"><div className="access-panel"><Skeleton lines={4} label="Comprobando sesión" /></div></main>}
      {gate.state === 'login' && <LoginScreen onSignedIn={() => void check()} />}
      {gate.state === 'forbidden' && <ForbiddenScreen onSignOut={() => void signOut()} pending={signingOut} />}
      {gate.state === 'unreachable' && <UnreachableScreen message={gate.message} onRetry={() => void check()} />}
      {session && (
        <SessionContext.Provider value={session}>
          <Shell inert={expired && !route.ver} />
          {expired && !route.ver && <div className="reauth-overlay">{reauth}</div>}
        </SessionContext.Provider>
      )}
    </>
  );
}
