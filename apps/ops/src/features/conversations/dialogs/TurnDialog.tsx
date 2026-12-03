import { useState } from 'react';
import type { AgentOpsTrace, AgentOpsTurnDetail } from '@mundoazul/shared';
import { opsApi } from '../../../api/ops';
import { formatDateTime, formatDuration, formatMoney, formatTime, shortDigest, shortId } from '../../../lib/format';
import { attemptStatus, operationLabel, payloadStatus, SURFACE, turnStatus } from '../../../lib/status';
import { useResource, type Resource } from '../../../lib/use-resource';
import { DialogFrame, type DialogBack } from '../../../ui/Dialog';
import { JsonView } from '../../../ui/JsonView';
import { Empty, Loaded, Notice } from '../../../ui/States';
import { KeyValue, StatusChip, Unknown } from '../../../ui/Status';
import { Tabs } from '../../../ui/Tabs';
import { AUDIO_OUTPUT, METRICS, TIMING_NOTES } from '../audio-timing';
import { PLAYBACK_SCOPE, turnPlayback } from '../playback';
import { receipt } from '../thread-model';

type Tab = 'resumen' | 'contexto' | 'traza' | 'intentos';
const TABS = [{ id: 'resumen', label: 'Resumen' }, { id: 'contexto', label: 'Contexto enviado' },
  { id: 'traza', label: 'Traza' }, { id: 'intentos', label: 'Intentos' }] as const;

export interface TurnScope { persona: string; turnId: string; turn: Resource<AgentOpsTurnDetail>; back?: DialogBack }

export function TurnDialog({ persona, turnId, turn, back }: TurnScope) {
  const [tab, setTab] = useState<Tab>('resumen');
  const created = turn.data?.turn.created_at;
  return (
    <DialogFrame size="l" icon="conversacion" title="Detalle del turno" back={back}
      subtitle={<>{created ? formatTime(created) : ''} · <code>{shortId(turnId)}</code></>}>
      <Loaded resource={turn} lines={8}>
        {detail => (
          <Tabs label="Secciones del turno" tabs={TABS} value={tab} onChange={setTab}>
            {tab === 'resumen' && <Summary detail={detail} />}
            {tab === 'contexto' && <Context detail={detail} />}
            {tab === 'traza' && <Trace persona={persona} trace={detail.trace} />}
            {tab === 'intentos' && <Attempts detail={detail} />}
          </Tabs>
        )}
      </Loaded>
    </DialogFrame>
  );
}

function Summary({ detail }: { detail: AgentOpsTurnDetail }) {
  const { turn, messages } = detail;
  const assistant = messages.filter(message => message.role === 'assistant');
  const playback = turnPlayback(turn);
  return (
    <div className="stack">
      <KeyValue columns={3} items={[
        { label: 'Estado', value: <StatusChip status={turnStatus(turn.status)} /> },
        { label: 'Superficie', value: SURFACE[turn.surface] ?? turn.surface },
        { label: 'Reproducción', value: playback.tone === 'unknown' ? <Unknown>{playback.text}</Unknown> : playback.text },
        { label: 'Creado', value: formatDateTime(turn.created_at) },
        { label: 'Generado', value: turn.generated_at ? formatTime(turn.generated_at) : <Unknown>Sin generar</Unknown> },
        { label: 'Terminado', value: turn.finished_at ? formatTime(turn.finished_at) : <Unknown>Sin cerrar</Unknown> },
        { label: AUDIO_OUTPUT, value: turn.audio_sent_at ? formatTime(turn.audio_sent_at) : <Unknown>Sin registro</Unknown> },
        { label: 'Duración del audio', value: turn.audio_duration_ms === null ? <Unknown>Sin medir</Unknown> : formatDuration(turn.audio_duration_ms) },
        { label: 'Interrumpe a', value: turn.interrupted_turn_id ? <code>{shortId(turn.interrupted_turn_id)}</code> : 'Ningún turno' },
        { label: 'Época · generación', value: `${turn.context_epoch} · ${turn.generation}` },
        { label: 'Cursor', value: turn.source_cursor },
        { label: 'Configuración', value: turn.runtime_digest ? <code title={turn.runtime_digest}>{shortDigest(turn.runtime_digest)}</code> : <Unknown /> },
      ]} />
      <p className="muted small">Recibo: {receipt(turn, assistant).map(part => part.text).join(' · ') || 'sin respuesta'}</p>
      <h3 className="section-title">Tiempos</h3>
      <KeyValue columns={3} items={METRICS.map(([key, label]) => ({
        label, value: turn.metrics[key] === undefined ? <Unknown /> : formatDuration(turn.metrics[key]) }))} />
      <div className="stack-tight muted small">{TIMING_NOTES.map(note => <p key={note}>{note}</p>)}</div>
      <h3 className="section-title">Mensajes</h3>
      {messages.length === 0 ? <p className="muted">Este turno no guardó mensajes.</p> : (
        <ul className="message-list">
          {messages.map(message => (
            <li key={message.id} className={`bubble ${message.role === 'user' ? 'bubble-person' : 'bubble-agent'}`}>
              <span className="bubble-who">{message.role === 'user' ? 'Persona' : 'Agente'}{message.is_partial ? ' · parcial' : ''} · {formatTime(message.created_at)}</span>
              <p>{message.content}</p>
            </li>
          ))}
        </ul>
      )}
      <h3 className="section-title">Reproducción</h3>
      <p>{playback.detail} <span className="muted">{PLAYBACK_SCOPE}</span></p>
      {turn.completed_text !== null && (
        <>
          <p className="muted small">Frases con reproducción confirmada</p>
          <p className="quote">{turn.completed_text || 'Vacío'}</p>
        </>
      )}
    </div>
  );
}

function Context({ detail }: { detail: AgentOpsTurnDetail }) {
  if (detail.inputs.length === 0) return <Empty icon="eventos" title="No hay entradas registradas para este turno" />;
  const names = new Map(detail.activities.map(activity => [activity.id, activity.name]));
  return (
    <ol className="stack">
      {detail.inputs.map(input => (
        <li key={input.id} className="card flat">
          <p className="row-title">Paso {input.step} · {formatTime(input.created_at)} · <code>{shortDigest(input.runtime_digest)}</code></p>
          {input.events.length === 0 && input.tools.length === 0 && <p className="muted small">Sin eventos ni resultados de herramientas en este paso.</p>}
          {input.events.map(event => (
            <div key={event.event_id} className="context-event">
              <p className="muted small">Evento · rol {event.model_role}</p>
              <p className="quote">{event.content}</p>
            </div>
          ))}
          {input.tools.map(tool => (
            <JsonView key={tool.activity_id} label={`Resultado visto · ${names.get(tool.activity_id) ?? shortId(tool.activity_id)}`}
              value={tool.model_result} empty="Idéntico al resultado original" />
          ))}
        </li>
      ))}
    </ol>
  );
}

function Trace({ persona, trace }: { persona: string; trace: AgentOpsTrace[] }) {
  const [selected, setSelected] = useState<string | null>(null);
  const payload = useResource(selected && `trace:${selected}`, signal => opsApi.trace(persona, selected!, signal));
  if (trace.length === 0) return <Empty icon="tiempo" title="Este turno no tiene eventos de traza" />;
  const event = trace.find(item => item.id === selected);
  return (
    <div className="master-detail">
      <ul className="md-list" aria-label="Eventos de traza">
        {trace.map(item => (
          <li key={item.id}>
            <button type="button" className="md-item" aria-current={item.id === selected ? 'true' : undefined} onClick={() => setSelected(item.id)}>
              <span className="md-item-title">{item.kind}</span>
              <span className="md-item-meta">{item.step === null ? 'sin paso' : `paso ${item.step}`} · +{formatDuration(item.elapsed_ms)} · {payloadStatus(item.payload_state).label}</span>
            </button>
          </li>
        ))}
        {trace.length > 250 && <li className="muted small">Se muestran los primeros 250 eventos.</li>}
      </ul>
      <div className="md-detail">
        {!event ? <p className="muted">Elige un evento para ver su carga útil.</p> : (
          <div className="stack">
            <KeyValue items={[{ label: 'Tipo', value: event.kind }, { label: 'Hora', value: formatTime(event.created_at) },
              { label: 'Carga útil', value: <StatusChip status={payloadStatus(event.payload_state)} /> },
              { label: 'Caduca', value: event.expires_at ? formatDateTime(event.expires_at) : '—' }]} />
            {event.payload_state === 'recorded' ? <Loaded resource={payload}>{data => <JsonView label="Carga útil" value={data.payload} />}</Loaded>
              : <Notice tone="neutral" title={event.payload_state === 'expired' ? 'La carga útil caducó (se guarda 24 h)' : 'Este evento no registró carga útil'} />}
          </div>
        )}
      </div>
    </div>
  );
}

function Attempts({ detail }: { detail: AgentOpsTurnDetail }) {
  if (detail.attempts.length === 0) return <Empty icon="costos" title="Este turno no registró intentos de proveedor" />;
  return (
    <ul className="stack">
      {detail.attempts.map(attempt => (
        <li key={attempt.id} className="card flat">
          <div className="row-head">
            <p className="row-title">{operationLabel(attempt.operation)} · {attempt.provider_id} / <code>{attempt.remote_id}</code></p>
            <StatusChip status={attemptStatus(attempt.status)} compact />
          </div>
          <KeyValue columns={3} items={[
            { label: 'Duración', value: formatDuration(attempt.duration_ms) },
            { label: 'Primera salida', value: formatDuration(attempt.first_output_ms) },
            { label: 'Monto', value: attempt.amount === null ? <Unknown>Sin precio</Unknown> : formatMoney(attempt.amount) },
            { label: 'Fallo', value: attempt.failure_code ?? 'Ninguno' },
            { label: 'Inicio', value: formatTime(attempt.created_at) },
            { label: 'Configuración', value: <code>{shortDigest(attempt.runtime_digest)}</code> },
          ]} />
          <JsonView label="Uso reportado" value={Object.keys(attempt.usage).length ? attempt.usage : null} empty="Sin uso reportado" />
        </li>
      ))}
    </ul>
  );
}
