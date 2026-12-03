import { useState } from 'react';
import type { AgentConfiguration, AgentRuntimeResponse } from '@mundoazul/shared';
import { DialogFrame } from '../../ui/Dialog';
import { Empty } from '../../ui/States';
import { Tag } from '../../ui/Status';
import { INSTRUCTIONS_MAX, SKILLS_MAX } from './config-draft';
import { useSectionEditor } from './section-editor';

const DESCRIPTION_MAX = 200;
const BODY_MAX = 16_000;
const ALIAS = /^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,79}$/;

type Skill = AgentConfiguration['editorial']['skills'][number];

const Counter = ({ value, max }: { value: number; max: number }) => (
  <span className={value > max ? 'counter is-over' : 'counter'} aria-live="polite">{value.toLocaleString('es-PE')} / {max.toLocaleString('es-PE')}</span>
);

export function InstructionsDialog({ config, onSaved }: { config: AgentRuntimeResponse; onSaved: () => void }) {
  const editor = useSectionEditor<string>('instructions', config, { onSaved });
  return (
    <DialogFrame size="l" icon="instrucciones" title="Instrucciones del agente" subtitle="Texto editorial que acompaña cada turno de conversación"
      badge={editor.readOnly ? <Tag icon="lectura">Lectura</Tag> : undefined} focusField={!editor.readOnly} footer={editor.footer}>
      <div className="stack">
        {editor.panel}
        {!editor.hideFields && (
          <label className="field">
            <span className="field-label">Instrucciones <Counter value={editor.draft.trim().length} max={INSTRUCTIONS_MAX} /></span>
            <textarea className="textarea-tall" value={editor.draft} readOnly={editor.readOnly} maxLength={INSTRUCTIONS_MAX + 500}
              onChange={event => editor.setDraft(() => event.target.value)} />
          </label>
        )}
      </div>
    </DialogFrame>
  );
}

export function GuidesDialog({ config, onSaved }: { config: AgentRuntimeResponse; onSaved: () => void }) {
  const editor = useSectionEditor<Skill[]>('skills', config, { onSaved });
  const [selected, setSelected] = useState(0);
  const skills = editor.draft;
  const index = Math.min(selected, Math.max(0, skills.length - 1));
  const skill = skills[index];
  const update = (patch: Partial<Skill>) => editor.setDraft(list => list.map((item, position) => (position === index ? { ...item, ...patch } : item)));
  const add = () => {
    editor.setDraft(list => [...list, { key: `guia-${list.length + 1}`, description: '', body: 'Describe aquí cuándo y cómo usar esta guía.' }]);
    setSelected(skills.length);
  };
  const remove = () => { editor.setDraft(list => list.filter((_, position) => position !== index)); setSelected(Math.max(0, index - 1)); };
  const keyTaken = skill && skills.some((item, position) => position !== index && item.key === skill.key);

  return (
    <DialogFrame size="l" icon="guias" title="Guías" subtitle={`${skills.length} de ${SKILLS_MAX} · el agente las lee antes de usar sus herramientas`}
      badge={editor.readOnly ? <Tag icon="lectura">Lectura</Tag> : undefined} footer={editor.footer}>
      <div className="stack">
        {editor.panel}
        {!editor.hideFields && (
          <div className="master-detail">
            <div className="md-list-wrap">
              <ul className="md-list" aria-label="Guías">
                {skills.map((item, position) => (
                  <li key={position}>
                    <button type="button" className="md-item" aria-current={position === index ? 'true' : undefined} onClick={() => setSelected(position)}>
                      <span className="md-item-title"><code>{item.key || 'sin clave'}</code></span>
                      <span className="md-item-meta">{item.description || 'Sin descripción'}</span>
                    </button>
                  </li>
                ))}
              </ul>
              {!editor.readOnly && (
                <button type="button" className="btn btn-secondary btn-block" onClick={add} disabled={skills.length >= SKILLS_MAX}>
                  {skills.length >= SKILLS_MAX ? `Límite de ${SKILLS_MAX} guías` : 'Agregar guía'}
                </button>
              )}
            </div>
            <div className="md-detail">
              {!skill ? <Empty icon="guias" title="No hay guías">{editor.readOnly ? undefined : 'Agrega una para empezar.'}</Empty> : (
                <fieldset className="stack" disabled={editor.readOnly} key={index}>
                  <legend className="sr-only">Guía {skill.key}</legend>
                  <label className="field">
                    <span className="field-label">Clave</span>
                    <input type="text" value={skill.key} maxLength={80} onChange={event => update({ key: event.target.value })}
                      aria-invalid={!ALIAS.test(skill.key) || keyTaken || undefined} />
                    <span className="field-hint">{keyTaken ? 'Otra guía ya usa esta clave.' : ALIAS.test(skill.key)
                      ? 'Letras, números y _ . : -; empieza con letra o número.' : 'Clave inválida: usa letras, números y _ . : -'}</span>
                  </label>
                  <label className="field">
                    <span className="field-label">Descripción <Counter value={skill.description.length} max={DESCRIPTION_MAX} /></span>
                    <input type="text" value={skill.description} maxLength={DESCRIPTION_MAX + 50} onChange={event => update({ description: event.target.value })} />
                  </label>
                  <label className="field">
                    <span className="field-label">Contenido <Counter value={skill.body.trim().length} max={BODY_MAX} /></span>
                    <textarea className="textarea-tall" value={skill.body} maxLength={BODY_MAX + 500} onChange={event => update({ body: event.target.value })} />
                  </label>
                  {!editor.readOnly && <div className="button-row"><button type="button" className="btn btn-quiet" onClick={remove}>Quitar esta guía</button></div>}
                </fieldset>
              )}
            </div>
          </div>
        )}
      </div>
    </DialogFrame>
  );
}
