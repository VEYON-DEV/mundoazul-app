import { useState } from 'react';
import type { AgentOpsRuntimeVersion, AgentRuntimeResponse } from '@mundoazul/shared';
import { ApiError } from '../../api/http';
import { opsApi } from '../../api/ops';
import { replaceDialog } from '../../app/router';
import { useSession } from '../../app/session';
import { formatDateTime, shortDigest } from '../../lib/format';
import { REASON_MAX, reasonError } from '../../lib/reason';
import { useResource, type Resource } from '../../lib/use-resource';
import { DialogFrame, useDirtyGuard } from '../../ui/Dialog';
import { JsonView } from '../../ui/JsonView';
import { Empty, Loaded, Notice } from '../../ui/States';
import { StatusChip, Tag } from '../../ui/Status';
import { readSection, ROLES, sameValue, type Section } from './config-draft';
import { APPLIES_NOTE } from './section-editor';

const SECTIONS: { id: Section; label: string }[] = [...ROLES.map(role => ({ id: role.id as Section, label: role.label })),
  { id: 'instructions', label: 'Instrucciones' }, { id: 'skills', label: 'Guías' }, { id: 'tools', label: 'Herramientas' }, { id: 'catalog', label: 'Catálogo' }];

export function HistoryDialog({ config, history, item, onRestored }: {
  config: AgentRuntimeResponse; history: Resource<AgentOpsRuntimeVersion[]>; item: string | null; onRestored: () => void;
}) {
  return (
    <DialogFrame size="l" icon="historial" title="Historial de configuración" subtitle={`Vigente: rev. ${config.revision} · ${shortDigest(config.digest)}`}>
      <Loaded resource={history} lines={6}>
        {versions => {
          if (versions.length === 0) return <Empty icon="historial" title="Aún no hay revisiones registradas" />;
          const selected = versions.find(entry => String(entry.revision) === item) ?? versions[0]!;
          return (
            <div className="master-detail">
              <ul className="md-list" aria-label="Revisiones">
                {versions.map(version => (
                  <li key={version.revision}>
                    <button type="button" className="md-item" aria-current={version.revision === selected.revision ? 'true' : undefined}
                      onClick={() => replaceDialog('historial', { item: String(version.revision) })}>
                      <span className="md-item-title">rev. {version.revision}{version.digest === config.digest ? ' · vigente' : ''}</span>
                      <span className="md-item-meta">{formatDateTime(version.created_at)} · {version.operator ?? 'Sistema'}</span>
                      <span className="md-item-meta">«{version.reason}»</span>
                    </button>
                  </li>
                ))}
                {versions.length >= 50 && <li className="muted small">Se muestran las 50 revisiones más recientes.</li>}
              </ul>
              <div className="md-detail">
                <Revision key={selected.revision} version={selected} current={config} onRestored={onRestored} />
              </div>
            </div>
          );
        }}
      </Loaded>
    </DialogFrame>
  );
}

function Revision({ version, current, onRestored }: { version: AgentOpsRuntimeVersion; current: AgentRuntimeResponse; onRestored: () => void }) {
  const session = useSession();
  const snapshot = useResource(`digest:${version.digest}`, signal => opsApi.byDigest(version.digest, signal));
  const [compare, setCompare] = useState<Section | null>(null);
  const isCurrent = version.digest === current.digest;
  return (
    <div className="stack">
      <p className="row-title">rev. {version.revision} · <code title={version.digest}>{shortDigest(version.digest)}</code> {isCurrent && <Tag tone="ok">Vigente</Tag>}</p>
      <p className="muted small">{formatDateTime(version.created_at)} · {version.operator ?? 'Sistema'} · «{version.reason}»</p>
      <Loaded resource={snapshot} lines={5}>
        {data => {
          const changed = SECTIONS.filter(section => !sameValue(readSection(data.configuration, section.id), readSection(current.configuration, section.id)));
          return (
            <>
              <h3 className="section-title">Comparada con la vigente (rev. {current.revision})</h3>
              <ul className="section-diff">
                {SECTIONS.map(section => {
                  const differs = changed.includes(section);
                  return (
                    <li key={section.id}>
                      <span>{section.label}</span>
                      <StatusChip compact status={differs ? { label: 'Distinta', tone: 'warn' } : { label: 'Igual', tone: 'neutral' }} />
                      {differs && <button type="button" className="link-btn" onClick={() => setCompare(section.id)} aria-pressed={compare === section.id}>Comparar</button>}
                    </li>
                  );
                })}
              </ul>
              {compare && (
                <div className="compare">
                  <JsonView label={`rev. ${version.revision}`} value={readSection(data.configuration, compare)} />
                  <JsonView label={`Vigente (rev. ${current.revision})`} value={readSection(current.configuration, compare)} />
                </div>
              )}
              {session.canEdit && !isCurrent && <RestoreStep version={version} current={current} onRestored={onRestored} />}
            </>
          );
        }}
      </Loaded>
    </div>
  );
}

function RestoreStep({ version, current, onRestored }: { version: AgentOpsRuntimeVersion; current: AgentRuntimeResponse; onRestored: () => void }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState(`Restaurar rev. ${version.revision}`);
  const [state, setState] = useState<{ phase: 'idle' | 'saving' | 'done' | 'error'; message?: string }>({ phase: 'idle' });
  useDirtyGuard(open && state.phase !== 'done');
  if (!open) {
    return <button type="button" className="btn btn-secondary" onClick={() => setOpen(true)}>Restaurar como rev. {current.revision + 1}</button>;
  }
  const restore = async () => {
    const problem = reasonError(reason);
    if (problem) { setState({ phase: 'error', message: problem }); return; }
    setState({ phase: 'saving' });
    try {
      const saved = await opsApi.restore({ revision: version.revision, expected_digest: current.digest, reason: reason.trim() });
      setState({ phase: 'done', message: `Restaurada como rev. ${saved.revision}.` });
      onRestored();
    } catch (error) {
      setState({ phase: 'error', message: error instanceof ApiError && error.kind === 'conflict'
        ? `Otra persona guardó la rev. ${error.current?.revision ?? '?'} mientras mirabas. Cierra y vuelve a abrir el historial para restaurar sobre la vigente.`
        : error instanceof ApiError ? error.message : 'No se pudo restaurar.' });
    }
  };
  if (state.phase === 'done') return <Notice tone="info" icon="completado" title={state.message ?? 'Restaurada'}>{APPLIES_NOTE}</Notice>;
  return (
    <section className="card flat stack" aria-labelledby="restore-title">
      <h3 id="restore-title" className="section-title">Restaurar rev. {version.revision} como rev. {current.revision + 1}</h3>
      <p className="muted small">Se crea una revisión nueva con este contenido. No cambia los costos históricos. {APPLIES_NOTE}</p>
      <label className="field">
        <span className="field-label">Motivo <span className="muted small">({reason.trim().length}/{REASON_MAX})</span></span>
        <input type="text" value={reason} maxLength={REASON_MAX + 20} onChange={event => setReason(event.target.value)} />
      </label>
      {state.phase === 'error' && <Notice tone="error" title={state.message ?? 'No se pudo restaurar'} />}
      <div className="button-row">
        <button type="button" className="btn btn-quiet" onClick={() => { setOpen(false); setState({ phase: 'idle' }); }}>Cancelar</button>
        <button type="button" className="btn btn-primary" onClick={() => void restore()} disabled={state.phase === 'saving'}>
          {state.phase === 'saving' ? 'Restaurando…' : `Restaurar como rev. ${current.revision + 1}`}
        </button>
      </div>
    </section>
  );
}
