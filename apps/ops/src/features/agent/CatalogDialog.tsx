import { useState } from 'react';
import type { AgentConfiguration, AgentRuntimeResponse } from '@mundoazul/shared';
import { getRoute, replaceDialog } from '../../app/router';
import { credentialStatus } from '../../lib/status';
import { DialogFrame } from '../../ui/Dialog';
import { KeyValue, StatusChip, Tag } from '../../ui/Status';
import { Tabs } from '../../ui/Tabs';
import { ModelFacts } from './ModelFacts';
import { useSectionEditor } from './section-editor';

type Catalog = Pick<AgentConfiguration, 'providers' | 'models'>;
type Tab = 'modelos' | 'proveedores' | 'credenciales' | 'editar';

/** Catálogo de proveedores, modelos y credenciales. Admin puede editarlo como JSON validado con el esquema. */
export function CatalogDialog({ config, item, onSaved }: { config: AgentRuntimeResponse; item: string | null; onSaved: () => void }) {
  const editor = useSectionEditor<Catalog>('catalog', config, { onSaved });
  const [tab, setTab] = useState<Tab>('modelos');
  const tabs = [{ id: 'modelos', label: 'Modelos' }, { id: 'proveedores', label: 'Proveedores' }, { id: 'credenciales', label: 'Credenciales' },
    ...(editor.readOnly ? [] : [{ id: 'editar', label: 'Editar (JSON)' }])] as { id: Tab; label: string }[];
  const { configuration } = editor.base;
  const model = configuration.models.find(entry => entry.id === item) ?? configuration.models[0];

  return (
    <DialogFrame size="l" icon="catalogo" title="Catálogo" badge={editor.readOnly ? <Tag icon="lectura">Lectura</Tag> : undefined}
      subtitle={`${configuration.providers.length} proveedores · ${configuration.models.length} modelos · rev. ${editor.base.revision}`}
      footer={tab === 'editar' ? editor.footer : undefined}>
      <Tabs label="Secciones del catálogo" tabs={tabs} value={tab} onChange={setTab}>
        {tab === 'modelos' && (
          <div className="master-detail">
            <ul className="md-list" aria-label="Modelos">
              {configuration.models.map(entry => (
                <li key={entry.id}>
                  <button type="button" className="md-item" aria-current={entry.id === model?.id ? 'true' : undefined}
                    onClick={() => replaceDialog('catalogo', { item: entry.id, desde: getRoute().desde })}>
                    <span className="md-item-title">{entry.label}</span>
                    <span className="md-item-meta">{entry.provider_id} · {entry.roles.length} roles{entry.pricing ? '' : ' · sin precio'}</span>
                    {entry.lifecycle && <StatusChip compact status={{ label: entry.lifecycle.state === 'retired' ? 'Retirado' : 'Obsoleto', tone: 'warn' }} />}
                  </button>
                </li>
              ))}
            </ul>
            <div className="md-detail">{model && <ModelFacts model={model} config={editor.base} full />}</div>
          </div>
        )}
        {tab === 'proveedores' && (
          <ul className="stack">
            {configuration.providers.map(provider => {
              const credential = editor.base.credentials.find(entry => entry.ref === provider.credential_ref);
              return (
                <li key={provider.id} className="card flat">
                  <div className="row-head">
                    <p className="row-title">{provider.label} · <code>{provider.id}</code></p>
                    <StatusChip compact status={provider.enabled ? { label: 'Activo', tone: 'ok' } : { label: 'Desactivado', tone: 'neutral' }} />
                  </div>
                  <KeyValue columns={3} items={[
                    { label: 'Adaptador', value: provider.adapter },
                    { label: 'URL base', value: <code className="break">{provider.base_url}</code> },
                    { label: 'Credencial', value: <span className="inline-gap"><code>{provider.credential_ref}</code>
                      <StatusChip compact status={credentialStatus(credential?.available)} /></span> },
                  ]} />
                </li>
              );
            })}
          </ul>
        )}
        {tab === 'credenciales' && (
          <ul className="stack">
            <li className="muted small">Ops solo ve la referencia y si está disponible; el secreto nunca sale del servidor.</li>
            {editor.base.credentials.map(credential => (
              <li key={credential.ref} className="card flat">
                <div className="row-head">
                  <p className="row-title"><code>{credential.ref}</code></p>
                  <StatusChip compact status={credentialStatus(credential.available)} />
                </div>
                <KeyValue items={[{ label: 'Adaptadores', value: credential.adapters.join(', ') || 'Ninguno' },
                  { label: 'Orígenes permitidos', value: credential.allowed_origins.join(', ') || 'Ninguno' }]} />
              </li>
            ))}
          </ul>
        )}
        {tab === 'editar' && <CatalogJson editor={editor} />}
      </Tabs>
    </DialogFrame>
  );
}

function CatalogJson({ editor }: { editor: ReturnType<typeof useSectionEditor<Catalog>> }) {
  const [text, setText] = useState(() => JSON.stringify(editor.draft, null, 2));
  const [parseError, setParseError] = useState<string | null>(null);
  const change = (value: string) => {
    setText(value);
    try {
      const parsed = JSON.parse(value) as Catalog;
      if (!parsed || !Array.isArray(parsed.providers) || !Array.isArray(parsed.models)) throw new Error('Debe tener «providers» y «models».');
      setParseError(null);
      editor.setDraft(() => parsed);
    } catch (error) {
      setParseError(error instanceof Error ? error.message : 'JSON inválido');
    }
  };
  return (
    <div className="stack">
      {editor.panel}
      {!editor.hideFields && (
        <label className="field">
          <span className="field-label">Proveedores y modelos (JSON)</span>
          <textarea className="textarea-code" spellCheck={false} value={text} onChange={event => change(event.target.value)} aria-invalid={parseError ? true : undefined} />
          <span className={parseError ? 'field-hint is-error' : 'field-hint'}>{parseError ?? 'Se valida con el mismo esquema del servidor antes de guardar.'}</span>
        </label>
      )}
    </div>
  );
}
