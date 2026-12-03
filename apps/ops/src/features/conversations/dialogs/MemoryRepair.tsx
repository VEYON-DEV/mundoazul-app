import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { AgentOpsCheckpoint, AgentRuntimeResponse } from '@mundoazul/shared';
import { opsApi, type MemoryRetryAccepted } from '../../../api/ops';
import { getRoute, replaceDialog } from '../../../app/router';
import { formatInteger, shortId } from '../../../lib/format';
import { REASON_MAX } from '../../../lib/reason';
import { useResource, type Resource } from '../../../lib/use-resource';
import { useDirtyGuard } from '../../../ui/Dialog';
import { Icon } from '../../../ui/Icon';
import { Notice } from '../../../ui/States';
import { KeyValue, Unknown } from '../../../ui/Status';
import { repairFailure, retryReasonError, retryRequest, type RepairFailure } from '../memory-repair';

type Step = { phase: 'reason' } | { phase: 'confirm' } | { phase: 'sending' }
  | { phase: 'accepted'; job: MemoryRetryAccepted } | { phase: 'failed'; failure: RepairFailure };

const PROGRESS: Record<Exclude<Step['phase'], 'failed'>, string> = {
  reason: 'Paso 1 de 2 · motivo y costo', confirm: 'Paso 2 de 2 · revisa y confirma',
  sending: 'Enviando una sola solicitud…', accepted: 'Solicitud aceptada',
};

/**
 * Reintento explícito del resumen bloqueado, en dos pasos dentro del mismo diálogo: primero motivo y costo;
 * solo «Confirmar reintento pagado» envía la solicitud, una sola vez. Ningún error se reintenta solo.
 * `checkpoint` es la foto que el operador revisó: su revisión viaja como `expected_revision`.
 */
export function MemoryRepair({ persona, checkpoint, onRefresh, onExit }: {
  persona: string; checkpoint: AgentOpsCheckpoint; onRefresh: () => void; onExit: () => void;
}) {
  const [step, setStep] = useState<Step>({ phase: 'reason' });
  const [reason, setReason] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const config = useResource('configuration', signal => opsApi.configuration(signal));
  const field = useRef<HTMLTextAreaElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const ids = { title: useId(), hint: useId() };
  useDirtyGuard((step.phase === 'reason' && reason.trim() !== '') || step.phase === 'confirm');
  // Cada paso mueve el foco fuera del botón que lo abrió: un Enter repetido nunca confirma por accidente.
  useLayoutEffect(() => { (step.phase === 'reason' ? field.current : heading.current)?.focus(); }, [step.phase]);

  const proceed = () => {
    const error = retryReasonError(reason);
    setProblem(error);
    if (error) field.current?.focus(); else setStep({ phase: 'confirm' });
  };
  const send = async () => {
    setStep({ phase: 'sending' });
    try {
      const job = await opsApi.retryMemory(persona, retryRequest(checkpoint, reason));
      setStep({ phase: 'accepted', job });
      onRefresh();
    } catch (error) {
      setStep({ phase: 'failed', failure: repairFailure(error) });
    }
  };
  const refreshAndExit = () => { onRefresh(); onExit(); };

  const facts = [
    { label: 'Revisión del resumen', value: checkpoint.revision > 0 ? `rev. ${checkpoint.revision}` : 'Sin resumen' },
    { label: 'Objetivo de presión', value: `${formatInteger(checkpoint.pressure_target)} tokens` },
    { label: 'Bloqueo', value: <code>{checkpoint.blocked_reason}</code> },
    { label: 'Modelo del resumen', value: <ModelValue config={config} /> },
  ];

  return (
    <section className="stack" aria-labelledby={ids.title}>
      <div>
        <h3 id={ids.title} ref={heading} tabIndex={-1} className="section-title"><Icon name="memoria" size={22} /> Reintentar el resumen de contexto</h3>
        <p className="muted small" role="status">
          {step.phase === 'failed' ? (step.failure.outcome === 'uncertain' ? 'Solicitud sin confirmar' : 'Solicitud sin encolar') : PROGRESS[step.phase]}
        </p>
      </div>
      {step.phase === 'reason' && (
        <>
          <KeyValue items={facts} />
          <Notice tone="warn" icon="costos" title="Vuelve a ejecutar a propósito un trabajo con modelo y puede generar costo">
            Se encola un trabajo nuevo de «Resumen de contexto» con la configuración vigente. {priceNote(config)} Queda registrado con tu
            motivo y nunca se repite solo: si falla o su resultado queda desconocido, decides tú si reintentar otra vez.
          </Notice>
          <label className="field">
            <span className="field-label">Motivo del reintento <span className="muted small">({reason.trim().length}/{REASON_MAX})</span></span>
            <textarea ref={field} rows={2} maxLength={REASON_MAX + 20} value={reason} aria-invalid={problem ? true : undefined}
              aria-describedby={problem ? ids.hint : undefined} placeholder="Ej.: el resumen anterior quedó sin resultado tras un corte del servidor"
              onChange={event => { setReason(event.target.value); setProblem(null); }} />
            {problem && <span id={ids.hint} className="field-hint is-error">{problem}</span>}
          </label>
          <Actions>
            <button type="button" className="btn btn-quiet" onClick={onExit}>Cancelar</button>
            <button type="button" className="btn btn-primary" onClick={proceed}>Continuar</button>
          </Actions>
        </>
      )}
      {(step.phase === 'confirm' || step.phase === 'sending') && (
        <>
          <KeyValue items={[...facts.filter(fact => fact.label !== 'Bloqueo'), { label: 'Motivo', value: `«${reason.trim()}»`, wide: true }]} />
          <Notice tone="warn" icon="costos" title="Se enviará una sola solicitud">
            Puede generar costo y su precio puede quedar desconocido. «Aceptado» significará que el trabajo quedó en cola, no que el resumen terminó.
          </Notice>
          <Actions>
            <button type="button" className="btn btn-quiet" onClick={() => setStep({ phase: 'reason' })} disabled={step.phase === 'sending'}>Volver</button>
            <button key="confirm" type="button" className="btn btn-primary" onClick={() => void send()} disabled={step.phase === 'sending'}>
              {step.phase === 'sending' ? 'Encolando…' : 'Confirmar reintento pagado'}
            </button>
          </Actions>
        </>
      )}
      {step.phase === 'accepted' && (
        <>
          <Notice tone="info" icon="completado" title="En cola · todavía no completado">
            Trabajo <code>{step.job.alias}</code> (<code>{shortId(step.job.id)}</code>). La memoria y los trabajos se están actualizando.
            Su resultado, entrega y reproducción solo aparecerán en Trabajos cuando haya evidencia.
          </Notice>
          <Actions>
            <button type="button" className="btn btn-quiet" onClick={onExit}>Volver a Memoria</button>
            <button type="button" className="btn btn-primary"
              onClick={() => replaceDialog('trabajos', { item: step.job.id, desde: getRoute().desde })}>Ver en Trabajos</button>
          </Actions>
        </>
      )}
      {step.phase === 'failed' && (
        <>
          <Notice tone={step.failure.outcome === 'rejected' ? 'error' : 'warn'} title={step.failure.title}>{step.failure.text}</Notice>
          <Actions>
            {step.failure.canRevise && <button type="button" className="btn btn-quiet" onClick={() => setStep({ phase: 'reason' })}>Revisar motivo</button>}
            <button type="button" className="btn btn-primary" onClick={refreshAndExit}>Actualizar memoria</button>
          </Actions>
        </>
      )}
    </section>
  );
}

const Actions = ({ children }: { children: ReactNode }) => <div className="button-row">{children}</div>;

function checkpointModel(config: AgentRuntimeResponse) {
  const { models, providers, checkpoint } = config.configuration;
  const model = models.find(item => item.id === checkpoint.model_id);
  return { model, provider: model && providers.find(item => item.id === model.provider_id) };
}

function ModelValue({ config }: { config: Resource<AgentRuntimeResponse> }) {
  if (!config.data) return config.error ? <Unknown>No se pudo leer</Unknown> : <>…</>;
  const { model, provider } = checkpointModel(config.data);
  return model ? <>{model.label} · {provider?.label ?? model.provider_id}</> : <Unknown>No está en el catálogo</Unknown>;
}

/** El precio puede quedar desconocido aunque el modelo tenga precio: se dice siempre, nunca se asume cero. */
function priceNote(config: Resource<AgentRuntimeResponse>): string {
  if (!config.data) return config.error ? 'No se pudo leer la configuración vigente: el precio puede ser desconocido.' : 'Su precio puede quedar desconocido.';
  const { model } = checkpointModel(config.data);
  if (!model) return 'El modelo del resumen no está en el catálogo: su costo quedará como desconocido.';
  return model.pricing === null ? `${model.label} no tiene precio registrado: el costo quedará como desconocido, no como cero.`
    : `${model.label} tiene precio, pero si el intento termina sin uso confirmado su costo quedará como desconocido.`;
}
