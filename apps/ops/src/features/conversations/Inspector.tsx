import { useId, type ReactNode } from 'react';
import type { ApiError } from '../../api/http';
import { formatDuration, formatMoney, formatTime, plural, shortId } from '../../lib/format';
import { activitySummary, jobStatus, SURFACE, turnStatus } from '../../lib/status';
import { Icon, type IconName } from '../../ui/Icon';
import { StatusChip, Unknown } from '../../ui/Status';
import { turnPlayback } from './playback';
import { turnCosts } from './thread-model';
import type { Conversation } from './use-conversation';

interface Figure { label: string; value: ReactNode }

function Card({ icon, title, sentence, figures, onOpen, error, loading, chip }: {
  icon: IconName; title: string; sentence: ReactNode; figures?: Figure[]; onOpen?: () => void;
  error?: ApiError; loading?: boolean; chip?: ReactNode;
}) {
  const id = useId();
  const body = error ? (error.kind === 'not_ported' ? 'Aún no disponible en este servidor.' : `No se pudo cargar. ${error.message}`)
    : loading ? null : sentence;
  return (
    <section className="card summary-card" aria-labelledby={id} aria-busy={loading || undefined}>
      <header className="card-head">
        <span className="card-icon"><Icon name={icon} size={28} /></span>
        <h3 id={id} className="card-title">{title}</h3>
        {chip}
      </header>
      {body === null ? <p className="card-sentence"><span className="skeleton-line" /></p> : <p className="card-sentence">{body}</p>}
      {figures && !error && !loading && (
        <dl className="figures">
          {figures.slice(0, 3).map(figure => <div key={figure.label}><dt>{figure.label}</dt><dd>{figure.value}</dd></div>)}
        </dl>
      )}
      {onOpen && (
        <button type="button" className="link-btn card-open" onClick={onOpen} disabled={loading && !error}>
          Ver detalle <span className="sr-only">de {title.toLowerCase()}</span><Icon name="abrir" size={14} />
        </button>
      )}
    </section>
  );
}

/** Cinco tarjetas de alto fijo. Nada se expande en su sitio: el detalle vive en el diálogo. */
export function Inspector({ conversation, onOpen }: { conversation: Conversation; onOpen: (ver: string) => void }) {
  const { turn, memory, background, costs, selectedTurnId, detail } = conversation;
  if (!selectedTurnId) {
    return <p className="muted inspector-empty">{detail ? 'Esta persona aún no tiene turnos.' : 'Elige una persona para ver su último turno.'}</p>;
  }
  const data = turn.data?.turn;
  const activities = turn.data?.activities ?? [];
  const turnCost = turn.data ? turnCosts(turn.data.attempts) : null;
  const jobs = background.data?.jobs ?? [];
  const checkpoint = memory.data?.checkpoint;
  const turnError = turn.data ? undefined : turn.error;
  const turnLoading = !turn.data && !turn.error;

  return (
    <div className="inspector-cards">
      <Card icon="conversacion" title="Turno" onOpen={() => onOpen('turno')} error={turnError} loading={turnLoading}
        chip={data && <StatusChip status={turnStatus(data.status)} compact />}
        sentence={data && <>{SURFACE[data.surface] ?? data.surface} · {formatTime(data.created_at)} · {turnPlayback(data).text}</>}
        // Etiquetas cortas: en la tarjeta no cabe «(servidor)». El detalle del turno define cada tiempo.
        figures={data && [
          { label: 'Generación', value: data.metrics.total_ms === undefined ? <Unknown /> : formatDuration(data.metrics.total_ms) },
          { label: 'Primer token', value: data.metrics.llm_first_token_ms === undefined ? <Unknown /> : formatDuration(data.metrics.llm_first_token_ms) },
          { label: 'Primer audio', value: data.metrics.tts_first_audio_ms === undefined ? <Unknown /> : formatDuration(data.metrics.tts_first_audio_ms) },
        ]} />
      <Card icon="herramientas" title="Actividad" onOpen={activities.length ? () => onOpen('actividad') : undefined} error={turnError} loading={turnLoading}
        sentence={activities.length ? activitySummary(activities) : 'Este turno no usó herramientas.'}
        figures={activities.length ? [
          { label: 'Completadas', value: activities.filter(item => item.status === 'completed').length },
          { label: 'Fallaron', value: activities.filter(item => item.status === 'failed').length },
          { label: 'Desconocidas', value: activities.filter(item => item.status === 'unknown').length },
        ] : undefined} />
      <Card icon="memoria" title="Memoria" onOpen={() => onOpen('memoria')} error={memory.data ? undefined : memory.error} loading={!memory.data && !memory.error}
        chip={checkpoint?.blocked_reason ? <StatusChip status={{ label: 'Bloqueado', tone: 'warn' }} compact /> : undefined}
        sentence={checkpoint && (checkpoint.blocked_reason ? `Resumen bloqueado: ${checkpoint.blocked_reason}`
          : checkpoint.revision > 0 ? `Resumen rev. ${checkpoint.revision} · ${plural(memory.data!.memories.length, 'recuerdo', 'recuerdos')}`
            : `Aún no hay resumen · ${plural(memory.data!.memories.length, 'recuerdo', 'recuerdos')}`)}
        figures={checkpoint && [
          { label: 'Recuerdos', value: memory.data!.memories.length },
          { label: 'Turnos literales', value: checkpoint.literal_entries },
          { label: 'Curador pendiente', value: checkpoint.pending_curator },
        ]} />
      <Card icon="trabajos" title="Trabajos" onOpen={jobs.length ? () => onOpen('trabajos') : undefined}
        error={background.data ? undefined : background.error} loading={!background.data && !background.error}
        sentence={jobs[0] ? <>Último: {jobs[0].label} · {jobStatus(jobs[0].status).label} · {shortId(jobs[0].id)}</> : 'Sin trabajos en esta época.'}
        figures={jobs.length ? [
          { label: 'En curso', value: jobs.filter(job => job.status === 'accepted' || job.status === 'running').length },
          { label: 'Completados', value: jobs.filter(job => job.status === 'completed').length },
          { label: 'Fallaron', value: jobs.filter(job => job.status === 'failed').length },
        ] : undefined} />
      <Card icon="costos" title="Costos" onOpen={() => onOpen('costos')} error={turnError} loading={turnLoading}
        sentence={turnCost && (turnCost.unknown
          ? <>{formatMoney(turnCost.known)} conocido · {plural(turnCost.unknown, 'intento sin precio', 'intentos sin precio')} · costo desconocido (no es cero)</>
          : turn.data!.attempts.length ? <>Este turno costó {formatMoney(turnCost.known)}</> : 'Este turno no registró intentos de proveedor.')}
        figures={turnCost ? [
          { label: 'Este turno', value: turnCost.total === null ? <Unknown /> : formatMoney(turnCost.total) },
          { label: 'Esta persona', value: costs.data ? (costs.data.total_amount === null ? <Unknown>Desconocido</Unknown> : formatMoney(costs.data.total_amount))
            : costs.error ? <Unknown>No disponible</Unknown> : '…' },
          { label: 'Sin precio', value: turnCost.unknown },
        ] : undefined} />
    </div>
  );
}

export function InspectorHeading({ conversation }: { conversation: Conversation }) {
  const turn = conversation.detail?.turns.find(item => item.id === conversation.selectedTurnId);
  return (
    <p className="inspector-pin">
      <Icon name="hora" size={18} />
      {conversation.following ? 'Último turno' : 'Turno fijado'} {turn ? formatTime(turn.created_at) : ''} · <code>{shortId(conversation.selectedTurnId)}</code>
    </p>
  );
}
