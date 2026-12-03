import type { AgentConfiguration, AgentOpsTool, AgentRuntimeResponse } from '@mundoazul/shared';
import { formatDateTime, formatDuration } from '../../lib/format';
import type { Resource } from '../../lib/use-resource';
import { DialogFrame } from '../../ui/Dialog';
import { Loaded } from '../../ui/States';
import { Tag } from '../../ui/Status';
import { useSectionEditor } from './section-editor';

type Overrides = AgentConfiguration['tools'];

const REQUIRES: Record<string, string> = { 'phone-guidance': 'guía telefónica', 'world-navigation': 'navegación del mundo' };

/** Estado efectivo: la sobrescritura manda; si no hay, rige el valor instalado. */
export const toolEnabled = (tool: AgentOpsTool, overrides: Overrides): boolean =>
  overrides.find(item => item.name === tool.name)?.enabled ?? tool.default_enabled;

export function ToolsDialog({ config, tools, onSaved }: { config: AgentRuntimeResponse; tools: Resource<AgentOpsTool[]>; onSaved: () => void }) {
  const editor = useSectionEditor<Overrides>('tools', config, {
    onSaved,
    // Cada sobrescritura que cambió lleva el motivo y la hora de este guardado.
    prepare: (draft, reason, base) => draft.map(item => {
      const previous = base.tools.find(entry => entry.name === item.name);
      return previous && previous.enabled === item.enabled ? previous : { ...item, reason, changed_at: new Date().toISOString() };
    }),
  });
  const toggle = (tool: AgentOpsTool, enabled: boolean) => editor.setDraft(list => {
    const rest = list.filter(item => item.name !== tool.name);
    const previous = editor.base.configuration.tools.find(item => item.name === tool.name);
    if (!previous && enabled === tool.default_enabled) return rest;
    return [...rest, previous && previous.enabled === enabled ? previous : { name: tool.name, enabled, reason: null, changed_at: new Date().toISOString() }];
  });

  return (
    <DialogFrame size="m" icon="herramientas" title="Herramientas" subtitle="Qué puede usar el agente durante una conversación"
      badge={editor.readOnly ? <Tag icon="lectura">Lectura</Tag> : undefined} footer={editor.footer}>
      <div className="stack">
        {editor.panel}
        {!editor.hideFields && (
          <Loaded resource={tools} lines={6} subject="El catálogo de herramientas">
            {installed => (
              <ul className="tool-list">
                {installed.map(tool => {
                  const enabled = toolEnabled(tool, editor.draft);
                  const saved = editor.base.configuration.tools.find(item => item.name === tool.name);
                  return (
                    <li key={tool.name} className="tool">
                      <label className="switch">
                        <input type="checkbox" role="switch" checked={enabled} disabled={editor.readOnly}
                          onChange={event => toggle(tool, event.target.checked)} />
                        <span className="switch-track" aria-hidden="true" />
                        <span className="tool-name">{tool.label === tool.name ? <code>{tool.name}</code> : tool.label}</span>
                        <span className="sr-only">{enabled ? 'activa' : 'inactiva'}</span>
                      </label>
                      <p className="tool-text">{tool.description}</p>
                      <p className="tool-meta">
                        {enabled ? 'Activa' : 'Inactiva'}{tool.background ? ' · trabaja en segundo plano' : ''} · límite {formatDuration(tool.deadline_ms)}
                        {' · '}{tool.interruption === 'completes' ? 'termina aunque interrumpan' : 'se cancela si interrumpen'}
                        {tool.requires.length > 0 && ` · requiere ${tool.requires.map(item => REQUIRES[item] ?? item).join(', ')}`}
                      </p>
                      {saved && <p className="tool-meta">Cambiada {formatDateTime(saved.changed_at)}{saved.reason ? ` · «${saved.reason}»` : ''}</p>}
                    </li>
                  );
                })}
              </ul>
            )}
          </Loaded>
        )}
      </div>
    </DialogFrame>
  );
}
