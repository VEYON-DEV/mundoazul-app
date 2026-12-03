import type { MouseEvent } from 'react';
import logoUrl from '../../assets/brand/logo-lockup.svg?url';
import { navigate, openDialog, useRoute, type View } from '../../app/router';
import { useSession } from '../../app/session';
import { routeSearch } from '../../app/route-url';
import { plural } from '../../lib/format';
import { Icon, type IconName } from '../../ui/Icon';
import { Notice } from '../../ui/States';
import { Tag } from '../../ui/Status';
import { AgentPage } from '../agent/AgentPage';
import { ConversationsPage } from '../conversations/ConversationsPage';

const VIEWS: { id: View; label: string; icon: IconName }[] = [
  { id: 'conversaciones', label: 'Conversaciones', icon: 'conversacion' },
  { id: 'agente', label: 'Agente', icon: 'agente' },
];

const EMPTY_ROUTE = { persona: null, turno: null, ver: null, item: null, desde: null };

export function Shell({ inert }: { inert: boolean }) {
  const route = useRoute();
  const session = useSession();
  const { me } = session;

  const go = (event: MouseEvent<HTMLAnchorElement>, view: View) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
    event.preventDefault();
    if (view !== route.vista) navigate({ ...EMPTY_ROUTE, vista: view, persona: view === 'conversaciones' ? route.persona : null }, 'push');
  };

  return (
    <div className="shell" inert={inert}>
      <a className="skip-link" href="#contenido">Saltar al contenido</a>
      <header className="topbar">
        <div className="brand">
          <span className="brand-logo"><img src={logoUrl} alt="MundoAzul" width={88} height={40} /></span>
          <span className="brand-name">Operación</span>
        </div>
        <nav className="views" aria-label="Secciones">
          {VIEWS.map(view => (
            <a key={view.id} href={routeSearch({ ...EMPTY_ROUTE, vista: view.id }) || '?'} className="view-link"
              aria-current={route.vista === view.id ? 'page' : undefined} onClick={event => go(event, view.id)}>
              <Icon name={view.icon} size={22} /> <span>{view.label}</span>
            </a>
          ))}
        </nav>
        <div className="topbar-end">
          <button type="button" className="rev-chip" title={`Digest ${me.runtime.digest}`}
            onClick={() => { navigate({ ...EMPTY_ROUTE, vista: 'agente' }, 'push'); openDialog('historial'); }}>
            <Icon name="historial" size={18} /> rev. {me.runtime.revision}
          </button>
          {me.role === 'admin' ? <Tag icon="admin" tone="info">Admin</Tag> : <Tag icon="lectura">Lectura</Tag>}
          <button type="button" className="btn btn-quiet btn-small" onClick={session.signOut} aria-label="Cerrar sesión">
            <span className="label-long">Cerrar sesión</span><span className="label-short">Salir</span>
          </button>
        </div>
      </header>
      {me.dropped_trace_events > 0 && (
        <div className="topbar-notice">
          <Notice tone="warn" title={`Se descartaron ${plural(me.dropped_trace_events, 'evento de traza', 'eventos de traza')} en este proceso del servidor`}>
            El conteo es solo del proceso que atendió esta sesión; algunas trazas recientes pueden estar incompletas.
          </Notice>
        </div>
      )}
      <div id="contenido" className="page">
        {route.vista === 'agente' ? <AgentPage /> : <ConversationsPage />}
      </div>
    </div>
  );
}
