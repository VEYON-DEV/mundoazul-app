import { createContext, useContext, type ReactNode } from 'react';
import type { AgentOpsMe } from '@mundoazul/shared';

export interface Session {
  me: AgentOpsMe;
  /** La sesión venció durante el uso: las vistas y el diálogo muestran el reingreso sin perder borradores. */
  expired: boolean;
  /** Bloqueo de reingreso para pintar dentro del diálogo abierto. */
  reauth: ReactNode;
  canEdit: boolean;
  refreshMe: () => void;
  signOut: () => void;
}

export const SessionContext = createContext<Session | null>(null);

export function useSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error('useSession fuera de SessionContext');
  return session;
}
