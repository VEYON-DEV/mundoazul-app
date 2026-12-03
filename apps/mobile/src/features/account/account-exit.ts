type ExitKind = 'signOut' | 'deleteAccount';
type Result = { error?: unknown };
export interface AccountExitPorts {
  signOut: () => Promise<Result>;
  deleteAccount: () => Promise<Result>;
  clear: () => void;
  leave: () => void;
}

/** Un fallo de autenticación conserva sesión y caché; nunca muestra excepciones del proveedor. */
export async function exitAccount(kind: ExitKind, p: AccountExitPorts): Promise<string | null> {
  try {
    const result = await (kind === 'signOut' ? p.signOut() : p.deleteAccount());
    if (result.error) return kind === 'signOut'
      ? 'No pude cerrar tu sesión. Revisa tu conexión y vuelve a intentarlo.'
      : 'Por seguridad, cierra sesión, vuelve a entrar con tu código y luego borra tu cuenta.';
    p.clear();
    p.leave();
    return null;
  } catch {
    return 'No pude completar ese cambio. Revisa tu conexión y vuelve a intentarlo.';
  }
}
