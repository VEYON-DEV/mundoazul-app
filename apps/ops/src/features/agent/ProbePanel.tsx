import { useEffect, useRef, useState } from 'react';
import type { AgentLlmSlot, AgentModel, AgentOpsProbeResponse, AgentProvider } from '@mundoazul/shared';
import { ApiError, isAbort } from '../../api/http';
import { opsApi } from '../../api/ops';
import { formatDuration, formatMoney, shortId } from '../../lib/format';
import { Icon } from '../../ui/Icon';
import { Notice } from '../../ui/States';
import { KeyValue, StatusChip, Unknown } from '../../ui/Status';
import { ROLES, type LlmRole } from './config-draft';

const TEXT_MAX = 300;

/**
 * Prueba pagada en dos pasos: el operador confirma modelo y proveedor y escribe el texto. Nunca se dispara
 * al abrir el editor ni al cambiar un campo. `role` es el rol que se edita: el servidor prueba con su configuración.
 */
export function ProbePanel({ role, model, provider, reasoning, digest, onDone }: {
  role: LlmRole; model: AgentModel; provider: AgentProvider | undefined; reasoning: AgentLlmSlot['reasoning']; digest: string; onDone: () => void;
}) {
  const [text, setText] = useState('Responde solo con la palabra: listo.');
  const [state, setState] = useState<{ phase: 'confirm' | 'running' | 'done'; result?: AgentOpsProbeResponse; error?: string }>({ phase: 'confirm' });
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);

  const run = async () => {
    abort.current = new AbortController();
    setState({ phase: 'running' });
    try {
      const result = await opsApi.probe({ expected_digest: digest, model_id: model.id, role, reasoning, text: text.trim() }, abort.current.signal);
      setState({ phase: 'done', result });
    } catch (error) {
      if (isAbort(error)) return;
      const message = error instanceof ApiError
        ? (error.kind === 'conflict' ? 'La configuración cambió desde que abriste el editor. Cierra y vuelve a abrir para probar sobre la vigente.' : error.message)
        : 'No se pudo ejecutar la prueba.';
      setState({ phase: 'done', error: message });
    }
  };

  return (
    <section className="probe" aria-labelledby="probe-title">
      <h3 id="probe-title" className="section-title"><Icon name="costos" size={22} /> Prueba pagada del modelo</h3>
      <KeyValue items={[
        { label: 'Rol', value: ROLES.find(item => item.id === role)?.label ?? role }, { label: 'Modelo', value: model.label },
        { label: 'Proveedor', value: provider ? `${provider.label} · ${provider.adapter}` : model.provider_id },
        { label: 'Id remoto', value: <code>{model.remote_id}</code> }, { label: 'Razonamiento', value: reasoning, wide: true },
      ]} />
      {state.phase !== 'done' && (
        <>
          <Notice tone="warn" icon="costos" title="Se registrará un intento; su precio puede ser desconocido">
            La prueba llama al proveedor real y genera costo. {model.pricing === null ? 'Este modelo no tiene precio: el costo quedará como desconocido.' : ''}
          </Notice>
          <label className="field">
            <span className="field-label">Texto de prueba <span className="muted small">({text.trim().length}/{TEXT_MAX})</span></span>
            <textarea rows={2} maxLength={TEXT_MAX} value={text} onChange={event => setText(event.target.value)} disabled={state.phase === 'running'} />
          </label>
          <div className="button-row">
            <button type="button" className="btn btn-quiet" onClick={() => { abort.current?.abort(); onDone(); }}>Cancelar</button>
            <button type="button" className="btn btn-primary" onClick={() => void run()} disabled={state.phase === 'running' || !text.trim()}>
              {state.phase === 'running' ? 'Probando…' : 'Confirmar prueba pagada'}
            </button>
          </div>
        </>
      )}
      {state.phase === 'done' && (
        <div className="stack" role="status">
          {state.error ? <Notice tone="error" title="La prueba no se completó">{state.error}</Notice> : state.result && (
            <>
              <StatusChip status={state.result.ok ? { label: 'Respondió', tone: 'ok' } : { label: 'Falló', tone: 'error' }} />
              <KeyValue columns={3} items={[
                { label: 'Duración', value: formatDuration(state.result.duration_ms) },
                { label: 'Primera salida', value: formatDuration(state.result.first_output_ms) },
                { label: 'Monto', value: state.result.amount === null ? <Unknown>Sin precio</Unknown> : formatMoney(state.result.amount) },
                { label: 'Fallo', value: state.result.error_code ?? 'Ninguno' },
                { label: 'Intento', value: state.result.attempt_id ? <code>{shortId(state.result.attempt_id)}</code> : <Unknown>Sin registro</Unknown> },
              ]} />
              <p className="quote">{state.result.text || 'Sin texto de salida.'}</p>
            </>
          )}
          <div className="button-row"><button type="button" className="btn btn-secondary" onClick={onDone}>Volver al editor</button></div>
        </div>
      )}
    </section>
  );
}
