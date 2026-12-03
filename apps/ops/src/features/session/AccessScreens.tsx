import type { ReactNode } from 'react';
import logoUrl from '../../assets/brand/logo-lockup.svg?url';
import { Icon } from '../../ui/Icon';
import { Notice } from '../../ui/States';
import { LoginForm } from './LoginForm';

function AccessLayout({ title, lead, children }: { title: string; lead: string; children: ReactNode }) {
  return (
    <main className="access">
      <section className="access-brand" aria-hidden="true">
        <img src={logoUrl} alt="" width={787} height={358} className="access-logo" />
        <p className="access-tag">Operación del agente</p>
      </section>
      <section className="access-panel">
        <div className="access-card">
          <p className="kicker"><Icon name="acceso" size={18} /> MundoAzul · Operación</p>
          <h1 className="page-title" tabIndex={-1} data-page-title>{title}</h1>
          <p className="lead">{lead}</p>
          {children}
        </div>
      </section>
    </main>
  );
}

export function LoginScreen({ onSignedIn }: { onSignedIn: () => void }) {
  return (
    <AccessLayout title="Entrar a Operación" lead="Usa la cuenta de operador que te asignaron. No hay registro público.">
      <LoginForm onSignedIn={onSignedIn} />
    </AccessLayout>
  );
}

export function ForbiddenScreen({ onSignOut, pending }: { onSignOut: () => void; pending: boolean }) {
  return (
    <AccessLayout title="Sin acceso a Operación" lead="Esta cuenta inició sesión, pero no tiene rol de operador.">
      <Notice tone="neutral" title="Esta cuenta no tiene acceso a Operación">
        Pide a un administrador que te asigne el rol de lectura o de administración.
      </Notice>
      <button type="button" className="btn btn-secondary btn-block" onClick={onSignOut} disabled={pending}>
        {pending ? 'Cerrando sesión…' : 'Cerrar sesión'}
      </button>
    </AccessLayout>
  );
}

export function UnreachableScreen({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <AccessLayout title="No se pudo conectar" lead="Operación no pudo comprobar tu sesión.">
      <Notice tone="error" title="No se pudo cargar">{message}</Notice>
      <button type="button" className="btn btn-primary btn-block" onClick={onRetry}>Reintentar</button>
    </AccessLayout>
  );
}

/** Reingreso tras sesión vencida: tapa la vista o el diálogo sin desmontar borradores. */
export function ReauthPanel({ onSignedIn }: { onSignedIn: () => void }) {
  return (
    <div className="reauth" role="group" aria-labelledby="reauth-title">
      <Icon name="acceso" size={40} />
      <h3 id="reauth-title">Tu sesión venció</h3>
      <p>Vuelve a entrar para continuar. Lo que no guardaste sigue en esta pestaña; antes de guardar se comprobará la revisión vigente.</p>
      <LoginForm onSignedIn={onSignedIn} submitLabel="Volver a entrar" />
    </div>
  );
}
