import { useState } from 'react';
import type { AgentConfiguration, AgentLlmSlot, AgentModel, AgentRole, AgentRuntimeResponse } from '@mundoazul/shared';
import { opsApi } from '../../api/ops';
import { formatInteger } from '../../lib/format';
import { useResource } from '../../lib/use-resource';
import { DialogFrame, useFocusTitle } from '../../ui/Dialog';
import { Loaded, Notice } from '../../ui/States';
import { Tag } from '../../ui/Status';
import { isLlmRole, modelsForRole, PRESSURE_MIN_INPUT, ROLES, slotLimits } from './config-draft';
import { ModelFacts } from './ModelFacts';
import { ProbePanel } from './ProbePanel';
import { useSectionEditor } from './section-editor';

export function RoleDialog({ role, config, onSaved }: { role: AgentRole; config: AgentRuntimeResponse; onSaved: () => void }) {
  const meta = ROLES.find(item => item.id === role)!;
  const editor = useSectionEditor<AgentConfiguration[AgentRole]>(role, config, { onSaved });
  const [probing, setProbing] = useState(false);
  const focusTitle = useFocusTitle();
  const { base, draft, readOnly } = editor;
  const models = modelsForRole(base.configuration, role);
  const model = base.configuration.models.find(item => item.id === draft.model_id);
  const choices = model && !models.includes(model) ? [model, ...models] : models;
  const set = (patch: Partial<AgentConfiguration[AgentRole]>) => editor.setDraft(previous => ({ ...previous, ...patch }) as AgentConfiguration[AgentRole]);

  return (
    <DialogFrame size="m" icon={role === 'stt' || role === 'tts' ? 'voz' : 'agente'} title={meta.label} subtitle={meta.purpose}
      badge={readOnly ? <Tag icon="lectura">Lectura</Tag> : undefined} focusField={!readOnly && !probing}
      footer={probing ? undefined : editor.footer}>
      <div className="stack">
        {editor.panel}
        {probing && model && isLlmRole(role) ? (
          <ProbePanel role={role} model={model} reasoning={(draft as AgentLlmSlot).reasoning} digest={base.digest}
            provider={base.configuration.providers.find(item => item.id === model.provider_id)} onDone={() => { setProbing(false); focusTitle(); }} />
        ) : !editor.hideFields && (
          <fieldset className="form-grid" disabled={readOnly}>
            <legend className="sr-only">Configuración de {meta.label}</legend>
            <label className="field field-wide">
              <span className="field-label">Modelo</span>
              <select value={draft.model_id} onChange={event => set(adjustToModel(base.configuration, role, draft, event.target.value))}>
                {choices.map(item => (
                  <option key={item.id} value={item.id}>
                    {item.label}{item.lifecycle ? ` · ${item.lifecycle.state === 'retired' ? 'retirado' : 'obsoleto'}` : ''}
                    {!item.roles.includes(role) ? ' · no admite este rol' : ''}
                  </option>
                ))}
              </select>
            </label>
            {model ? <ModelFacts model={model} config={base} /> : <Notice tone="error" title="El modelo configurado no está en el catálogo" />}
            {isLlmRole(role) && <LlmFields slot={draft as AgentLlmSlot} model={model} role={role} onChange={set} />}
            {role === 'stt' && (
              <label className="field">
                <span className="field-label">Idioma</span>
                <select value={(draft as AgentConfiguration['stt']).language} onChange={event => set({ language: event.target.value as 'es' })}>
                  <option value="es">Español</option><option value="en">Inglés</option><option value="auto">Detectar</option>
                </select>
              </label>
            )}
            {role === 'tts' && <VoiceFields tts={draft as AgentConfiguration['tts']} onChange={set} />}
          </fieldset>
        )}
        {!probing && !editor.hideFields && !readOnly && model && isLlmRole(role) && (
          <div className="paid-entry">
            <button type="button" className="btn btn-secondary" onClick={() => setProbing(true)}>Probar · genera costo</button>
            <p className="muted small">Prueba el modelo elegido (catálogo de la rev. {base.revision}) con el razonamiento elegido. Solo se ejecuta si lo confirmas.</p>
          </div>
        )}
      </div>
    </DialogFrame>
  );
}

/** Al cambiar de modelo se ajustan los campos a sus capacidades, sin inventar valores fuera de rango. */
function adjustToModel(config: AgentConfiguration, role: AgentRole, slot: AgentConfiguration[AgentRole], modelId: string) {
  if (!isLlmRole(role)) return { model_id: modelId };
  const model = config.models.find(item => item.id === modelId);
  const limits = slotLimits(model);
  const llm = slot as AgentLlmSlot;
  return {
    model_id: modelId,
    reasoning: (limits.efforts as readonly string[]).includes(llm.reasoning) ? llm.reasoning : 'auto',
    max_output_tokens: Math.min(llm.max_output_tokens, limits.maxOutput),
    max_context_tokens: Math.min(llm.max_context_tokens, limits.maxContext),
    temperature: limits.temperature ? llm.temperature : null,
  } satisfies Partial<AgentLlmSlot>;
}

function LlmFields({ slot, model, role, onChange }: {
  slot: AgentLlmSlot; model: AgentModel | undefined; role: AgentRole; onChange: (patch: Partial<AgentLlmSlot>) => void;
}) {
  const limits = slotLimits(model);
  const input = slot.max_context_tokens - slot.max_output_tokens;
  const number = (value: string) => (value === '' ? 0 : Math.trunc(Number(value)));
  return (
    <>
      <label className="field">
        <span className="field-label">Razonamiento</span>
        <select value={slot.reasoning} onChange={event => onChange({ reasoning: event.target.value as AgentLlmSlot['reasoning'] })}>
          {limits.efforts.map(effort => <option key={effort} value={effort}>{effort === 'auto' ? 'auto (el del modelo)' : effort}</option>)}
        </select>
      </label>
      <label className="field">
        <span className="field-label">Temperatura</span>
        <input type="number" min={0} max={2} step={0.1} disabled={!limits.temperature} value={slot.temperature ?? ''}
          placeholder={limits.temperature ? 'Predeterminada' : 'No admitida'}
          onChange={event => onChange({ temperature: event.target.value === '' ? null : Number(event.target.value) })} />
        {!limits.temperature && <span className="field-hint">Este modelo no admite temperatura.</span>}
      </label>
      <label className="field">
        <span className="field-label">Salida máxima (tokens)</span>
        <input type="number" min={1} max={limits.maxOutput} step={1} value={slot.max_output_tokens}
          onChange={event => onChange({ max_output_tokens: number(event.target.value) })} />
        <span className="field-hint">Hasta {formatInteger(limits.maxOutput)}.</span>
      </label>
      <label className="field">
        <span className="field-label">Contexto máximo (tokens)</span>
        <input type="number" min={1024} max={limits.maxContext} step={1024} value={slot.max_context_tokens}
          onChange={event => onChange({ max_context_tokens: number(event.target.value) })} />
        <span className="field-hint">Entre {formatInteger(1024)} y {formatInteger(limits.maxContext)}.</span>
      </label>
      {role === 'conversation' && input < PRESSURE_MIN_INPUT && (
        <div className="field-wide">
          <Notice tone="warn" title="Presupuesto insuficiente: el resumen por presión no se activará">
            Quedan {formatInteger(input)} tokens de entrada; el resumen necesita al menos {formatInteger(PRESSURE_MIN_INPUT)}.
          </Notice>
        </div>
      )}
    </>
  );
}

function VoiceFields({ tts, onChange }: { tts: AgentConfiguration['tts']; onChange: (patch: Partial<AgentConfiguration['tts']>) => void }) {
  const voices = useResource('voices', signal => opsApi.voices(signal));
  return (
    <>
      <div className="field field-wide">
        <span className="field-label" id="voice-label">Voz</span>
        <Loaded resource={voices} lines={2} subject="El catálogo de voces">
          {({ voices: list }) => {
            const known = list.some(voice => voice.id === tts.voice_id);
            const current = list.find(voice => voice.id === tts.voice_id);
            return (
              <>
                <select aria-labelledby="voice-label" value={tts.voice_id} onChange={event => onChange({ voice_id: event.target.value })}>
                  {!known && <option value={tts.voice_id}>Voz configurada ({tts.voice_id.slice(0, 12)})</option>}
                  {list.map(voice => <option key={voice.id} value={voice.id}>{voice.label} · {voice.language}</option>)}
                </select>
                <p className="field-hint">
                  {current?.sample === 'paid' ? 'Esta voz tiene muestra con costo, pero Ops aún no la reproduce.'
                    : 'Muestra de voz no disponible en este servidor: no se reproduce ni se inventa una vista previa.'}
                </p>
              </>
            );
          }}
        </Loaded>
      </div>
      <label className="field">
        <span className="field-label">Estilo</span>
        <select value={tts.style} onChange={event => onChange({ style: event.target.value as AgentConfiguration['tts']['style'] })}>
          <option value="neutral">Neutral</option><option value="happy">Alegre</option><option value="sad">Triste</option>
        </select>
      </label>
    </>
  );
}
