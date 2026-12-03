import type { AgentOpsBackground, AgentOpsDelivery, AgentOpsJob } from '@mundoazul/shared';
import { getRoute, replaceDialog } from '../../../app/router';
import { formatDateTime, formatDuration, formatTime, shortDigest, shortId } from '../../../lib/format';
import { CHANNEL, deliveryStatus, JOB_CODE_TITLE, JOB_KIND, jobStatus } from '../../../lib/status';
import type { Resource } from '../../../lib/use-resource';
import { DialogFrame, type DialogBack } from '../../../ui/Dialog';
import { Icon } from '../../../ui/Icon';
import { Empty, Loaded, Notice } from '../../../ui/States';
import { KeyValue, StatusChip, Unknown } from '../../../ui/Status';
import { deliveryPlayback } from '../playback';

export function JobsDialog({ background, item, back }: {
  background: Resource<AgentOpsBackground>; item: string | null; back?: DialogBack;
}) {
  return (
    <DialogFrame size="l" icon="trabajos" title="Trabajos en segundo plano" back={back}
      subtitle={background.data ? `${background.data.jobs.length} en esta época` : 'Preparaciones, resúmenes y curador'}>
      <Loaded resource={background} subject="Los trabajos" lines={6}>
        {data => {
          if (data.jobs.length === 0) return <Empty icon="trabajos" title="Sin trabajos en esta época" />;
          const selected = data.jobs.find(job => job.id === item) ?? data.jobs[0]!;
          return (
            <div className="master-detail">
              <ul className="md-list" aria-label="Trabajos">
                {data.jobs.map(job => (
                  <li key={job.id}>
                    <button type="button" className="md-item" aria-current={job.id === selected.id ? 'true' : undefined}
                      onClick={() => replaceDialog('trabajos', { item: job.id, desde: getRoute().desde })}>
                      <span className="md-item-title">{job.label}</span>
                      <span className="md-item-meta">{JOB_KIND[job.kind] ?? job.kind} · {formatTime(job.created_at)}</span>
                      <StatusChip status={jobStatus(job.status)} compact />
                    </button>
                  </li>
                ))}
              </ul>
              <div className="md-detail"><JobDetail data={data} job={selected} /></div>
            </div>
          );
        }}
      </Loaded>
    </DialogFrame>
  );
}

function JobDetail({ data, job }: { data: AgentOpsBackground; job: AgentOpsJob }) {
  const events = data.events.filter(event => event.job_id === job.id);
  const deliveries = data.deliveries.filter(delivery => events.some(event => event.id === delivery.event_id));
  const delivered = deliveries.find(delivery => delivery.completed_at);
  const voice = deliveries.find(delivery => delivery.channel === 'avatar_speech' && ['completed', 'interrupted'].includes(delivery.status));
  const played = voice && deliveryPlayback(voice);
  const steps = [
    { label: 'Aceptado', at: job.created_at, done: true },
    { label: 'Completado', at: job.status === 'completed' ? job.finished_at : null, done: job.status === 'completed' },
    { label: 'Entregado', at: delivered?.completed_at ?? null, done: Boolean(delivered), note: delivered ? CHANNEL[delivered.channel] : undefined },
    // Solo una reproducción confirmada marca el paso; una interrupción o un cierre sin voz quedan como nota.
    { label: 'Reproducción', at: voice?.completed_at ?? null, done: played?.tone === 'ok', note: played?.text },
  ];
  return (
    <div className="stack">
      <div className="row-head">
        <p className="row-title">{job.label} · <code>{job.alias}</code></p>
        <StatusChip status={jobStatus(job.status)} />
      </div>
      <ol className="steps" aria-label="Recibo del trabajo">
        {steps.map(step => (
          <li key={step.label} className={step.done ? 'step is-done' : 'step'}>
            <span className="step-mark" aria-hidden="true">{step.done ? <Icon name="completado" size={14} /> : null}</span>
            <span className="step-label">{step.label}</span>
            <span className="step-meta">{step.done || step.note ? `${step.at ? formatTime(step.at) : 'sin hora'}${step.note ? ` · ${step.note}` : ''}` : 'Sin evidencia'}</span>
          </li>
        ))}
      </ol>
      {job.failure_code && (
        <Notice tone={job.status === 'failed' ? 'error' : 'neutral'} title={JOB_CODE_TITLE[job.status] ?? 'Motivo del cierre'}>
          <code>{job.failure_code}</code>
        </Notice>
      )}
      <KeyValue columns={3} items={[
        { label: 'Tipo', value: JOB_KIND[job.kind] ?? job.kind },
        { label: 'Intentos', value: `${job.attempt_count} de ${job.max_attempts}` },
        { label: 'Turno de origen', value: job.origin_turn_id
          ? <button type="button" className="link-btn" onClick={() => replaceDialog('turno', { turno: job.origin_turn_id })}><code>{shortId(job.origin_turn_id)}</code></button>
          : 'Ninguno' },
        { label: 'En cola', value: formatDuration(job.queue_ms) },
        { label: 'Ejecución', value: formatDuration(job.run_ms) },
        { label: 'Programado', value: formatDateTime(job.run_after) },
        { label: 'Época', value: job.context_epoch },
        { label: 'Configuración', value: <code>{shortDigest(job.runtime_digest)}</code> },
        { label: 'Id', value: <code>{shortId(job.id)}</code> },
      ]} />
      <h3 className="section-title">Resultado</h3>
      {job.result ? <p className="quote prose">{job.result}</p> : <p className="muted">Sin resultado registrado.</p>}
      <h3 className="section-title">Entregas</h3>
      {deliveries.length === 0 ? <p className="muted">Sin entregas registradas.</p> : (
        <ul className="stack-tight">
          {deliveries.map(delivery => (
            <li key={delivery.id} className="line-item">
              <span>{CHANNEL[delivery.channel] ?? delivery.channel}</span>
              <StatusChip status={deliveryStatus(delivery.status)} compact />
              {delivery.channel === 'avatar_speech' && <VoiceReceipt delivery={delivery} />}
              {delivery.reentry_turn_id && (
                <button type="button" className="link-btn" onClick={() => replaceDialog('turno', { turno: delivery.reentry_turn_id })}>
                  Turno <code>{shortId(delivery.reentry_turn_id)}</code>
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {deliveries.length > 0 && <p className="muted small">«Entregada» y «Reproducción» confirman lo que hizo la app, no que la persona escuchara o leyera.</p>}
      <h3 className="section-title">Hechos</h3>
      {events.length === 0 ? <p className="muted">Sin hechos registrados.</p> : (
        <ol className="stack-tight">
          {events.map(event => <li key={event.id} className="line-item"><time>{formatTime(event.created_at)}</time><span>{event.fact}</span></li>)}
        </ol>
      )}
    </div>
  );
}

function VoiceReceipt({ delivery }: { delivery: AgentOpsDelivery }) {
  const played = deliveryPlayback(delivery);
  return <span className="muted small">{played.tone === 'unknown' ? <Unknown>{played.text}</Unknown> : played.text}</span>;
}
