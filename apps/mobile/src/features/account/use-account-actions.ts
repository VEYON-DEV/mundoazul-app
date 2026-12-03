import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { authClient } from '../../api/auth-client';
import { forgetPushDevice } from '../../lib/push';
import { exitAccount } from './account-exit';

export function useAccountActions() {
  const qc = useQueryClient();
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const run = async (kind: 'signOut' | 'deleteAccount') => {
    if (busy.current || !mounted.current) return;
    busy.current = true;
    setLeaving(true);
    setError(null);
    const message = await exitAccount(kind, {
      // Primero el celular deja de recibir los avisos de esta cuenta (necesita la sesión abierta).
      signOut: async () => {
        await forgetPushDevice();
        return authClient.signOut();
      },
      deleteAccount: () => authClient.deleteUser(),
      clear: () => qc.clear(),
      leave: () => { if (mounted.current) router.replace('/bienvenida'); },
    });
    if (mounted.current) { setError(message); setLeaving(false); }
    busy.current = false;
  };
  return {
    leaving, error,
    signOut: () => run('signOut'),
    deleteAccount: () => run('deleteAccount'),
    saveWithPhone: () => { if (!busy.current) router.push('/celular'); },
  };
}
export type AccountActions = ReturnType<typeof useAccountActions>;
