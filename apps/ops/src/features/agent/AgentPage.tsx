import type { ReactNode } from 'react';
import type { AgentOpsRuntimeVersion, AgentOpsTool, AgentRole, AgentRuntimeResponse } from '@mundoazul/shared';
import { opsApi } from '../../api/ops';
import { closeDialog, openDialog, useRoute } from '../../app/router';
import { useSession } from '../../app/session';
import { formatDateTime, formatInteger, plural, shortDigest } from '../../lib/format';
import { useResource, type Resource } from '../../lib/use-resource';
import { ModalHost } from '../../ui/Dialog';
import { Icon, type IconName } from '../../ui/Icon';
import { Loaded, Notice } from '../../ui/States';
import { Tag } from '../../ui/Status';
import { CatalogDialog } from './CatalogDialog';
import { INSTRUCTIONS_MAX, ROLES, roleSummary } from './config-draft';
import { GuidesDialog, InstructionsDialog } from './EditorialDialogs';
import { HistoryDialog } from './HistoryDialog';
import { RoleDialog } from './RoleDialog';
import { APPLIES_NOTE } from './section-editor';
import { toolEnabled, ToolsDialog } from './ToolsDialog';

function Row({ ver, icon, title, summary, warn }: { ver: string; icon: IconName; title: string; summary: ReactNode; warn?: string }) {
  return (
    <li>
      <button type="button" className="agent-row" onClick={() => openDialog(ver)} data-row={ver}>
        <span className="agent-row-icon"><Icon name={icon} size={30} /></span>
        <span className="agent-row-main">
          <span className="agent-row-title">{title}</span>
          <span className="agent-row-summary">{summary}</span>
          {warn && <span className="agent-row-warn"><Icon name="alerta" size={14} /> {warn}</span>}
        </span>
        <Icon name="abrir" size={18} className="agent-row-go" />
      </button>
    </li>
  );
}

export function AgentPage() {
  const route = useRoute();
  const session = useSession();
  const config = useResource('configuration', signal => opsApi.configuration(signal));
  const tools = useResource('tools', signal => opsApi.tools(signal));
  const history = useResource('history', signal => opsApi.history(signal));
  const onSaved = () => { config.reload(); history.reload(); session.refreshMe(); };
  const dialog = config.data && route.ver ? renderDialog(route.ver, route.item, config.data, tools, history, onSaved) : null;

  return (
    <main className="agent">
      <header className="agent-head">
        <div>
          <h1 className="page-title" tabIndex={-1} data-page-title><Icon name="agente" size={34} /> Agente</h1>
          <p className="lead">{APPLIES_NOTE}</p>
        </div>
        <div className="agent-head-meta">
          {config.data && <p className="muted small">rev. {config.data.revision} · <code title={config.data.digest}>{shortDigest(config.data.digest)}</code> · guardada {formatDateTime(config.data.updated_at)}</p>}
          {!session.canEdit && <Tag icon="lectura">Lectura</Tag>}
          <button type="button" className="btn btn-secondary btn-small" onClick={() => { config.reload(); tools.reload(); history.reload(); }} disabled={config.loading}>
            <Icon name="actualizar" size={16} /> Actualizar
          </button>
        </div>
      </header>
      <Loaded resource={config} lines={10}>
        {data => <AgentSummary data={data} tools={tools} history={history} />}
      </Loaded>
      <ModalHost open={dialog !== null} contentKey={`${route.ver}:${route.item}`} onRequestClose={closeDialog} overlay={session.reauth}
        fallbackFocus={() => document.querySelector<HTMLElement>(`[data-row="${CSS.escape(route.ver ?? '')}"]`)}>
        {dialog}
      </ModalHost>
    </main>
  );
}

function AgentSummary({ data, tools, history }: { data: AgentRuntimeResponse; tools: Resource<AgentOpsTool[]>; history: Resource<AgentOpsRuntimeVersion[]> }) {
  const { configuration } = data;
  const missing = data.credentials.filter(credential => !credential.available);
  const active = tools.data?.filter(tool => toolEnabled(tool, configuration.tools)).length;
  const last = history.data?.[0];
  const roleWarning = (role: AgentRole) => {
    const model = configuration.models.find(item => item.id === configuration[role].model_id);
    if (!model) return 'El modelo no está en el catálogo';
    if (model.lifecycle) return model.lifecycle.state === 'retired' ? 'Modelo retirado' : 'Modelo obsoleto';
    if (model.pricing === null) return 'Sin precio: costos desconocidos';
    return undefined;
  };
  return (
    <div className="agent-sections">
      {missing.length > 0 && (
        <Notice tone="warn" icon="credencial" title={`${plural(missing.length, 'credencial no disponible', 'credenciales no disponibles')}`}>
          {missing.map(credential => credential.ref).join(', ')}. Los modelos que dependen de ellas fallarán.
        </Notice>
      )}
      <section aria-labelledby="roles-title">
        <h2 id="roles-title" className="section-title">Roles</h2>
        <ul className="agent-rows">
          {ROLES.map(role => <Row key={role.id} ver={`rol-${role.id}`} icon={role.id === 'stt' || role.id === 'tts' ? 'voz' : 'agente'}
            title={role.label} summary={roleSummary(configuration, role.id)} warn={roleWarning(role.id)} />)}
        </ul>
      </section>
      <section aria-labelledby="behavior-title">
        <h2 id="behavior-title" className="section-title">Comportamiento</h2>
        <ul className="agent-rows">
          <Row ver="instrucciones" icon="instrucciones" title="Instrucciones" summary={`${formatInteger(configuration.editorial.instructions.trim().length)} de ${formatInteger(INSTRUCTIONS_MAX)} caracteres`} />
          <Row ver="guias" icon="guias" title="Guías" summary={configuration.editorial.skills.length
            ? `${plural(configuration.editorial.skills.length, 'guía', 'guías')}: ${configuration.editorial.skills.map(skill => skill.key).join(', ')}` : 'Sin guías'} />
          <Row ver="herramientas" icon="herramientas" title="Herramientas"
            summary={tools.data ? `${active} de ${tools.data.length} activas` : tools.error ? 'No se pudo leer el catálogo instalado' : 'Cargando…'} />
        </ul>
      </section>
      <section aria-labelledby="catalog-title">
        <h2 id="catalog-title" className="section-title">Catálogo e historial</h2>
        <ul className="agent-rows">
          <Row ver="catalogo" icon="catalogo" title="Catálogo" summary={`${plural(configuration.providers.length, 'proveedor', 'proveedores')} · ${plural(configuration.models.length, 'modelo', 'modelos')} · ${plural(data.credentials.length, 'credencial', 'credenciales')}`} />
          <Row ver="historial" icon="historial" title="Historial"
            summary={last ? `rev. ${last.revision} · ${formatDateTime(last.created_at)} · «${last.reason}»` : `rev. ${data.revision}`} />
        </ul>
      </section>
    </div>
  );
}

function renderDialog(ver: string, item: string | null, config: AgentRuntimeResponse, tools: Resource<AgentOpsTool[]>,
  history: Resource<AgentOpsRuntimeVersion[]>, onSaved: () => void): ReactNode {
  const role = ROLES.find(entry => `rol-${entry.id}` === ver);
  if (role) return <RoleDialog key={ver} role={role.id} config={config} onSaved={onSaved} />;
  if (ver === 'instrucciones') return <InstructionsDialog key={ver} config={config} onSaved={onSaved} />;
  if (ver === 'guias') return <GuidesDialog key={ver} config={config} onSaved={onSaved} />;
  if (ver === 'herramientas') return <ToolsDialog key={ver} config={config} tools={tools} onSaved={onSaved} />;
  if (ver === 'catalogo') return <CatalogDialog key={ver} config={config} item={item} onSaved={onSaved} />;
  if (ver === 'historial') return <HistoryDialog key={ver} config={config} history={history} item={item} onRestored={onSaved} />;
  return null;
}
