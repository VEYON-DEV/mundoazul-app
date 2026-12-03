import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import type { AgentOpsContactDetail } from '@mundoazul/shared';
import { navigate, openDialog } from '../../app/router';
import { formatAgo, formatTime, initials, plural, shortId } from '../../lib/format';
import { activitySummary, turnStatus } from '../../lib/status';
import { useNow } from '../../lib/use-resource';
import { Icon } from '../../ui/Icon';
import { Empty, LoadError, Skeleton, StaleNote } from '../../ui/States';
import { StatusChip } from '../../ui/Status';
import { buildThread, receipt, type ThreadItem } from './thread-model';
import type { Conversation } from './use-conversation';

const PROVENANCE = { app_activity: 'Actividad en la app', server_event: 'Evento del servidor' } as const;
const NO_ANSWER: Record<string, string> = {
  active: 'Respuesta en curso', superseded: 'Reemplazado por un turno posterior', cancelled: 'Cancelado antes de responder',
  failed: 'Falló antes de responder', completed: 'Completado sin texto de respuesta',
};

export function Thread({ conversation, wide, onBack }: { conversation: Conversation; wide: boolean; onBack?: () => void }) {
  const { contact, detail, selectedTurnId, following } = conversation;
  const now = useNow();
  const items = useMemo(() => (detail ? buildThread(detail, conversation.memory.data?.checkpoint) : []),
    [detail, conversation.memory.data?.checkpoint]);
  const selectedTurn = detail?.turns.find(turn => turn.id === selectedTurnId);

  const select = (turnId: string) => {
    if (wide) navigate({ turno: turnId });
    else openDialog('resumen', { turno: turnId });
  };

  return (
    <section className="pane thread" aria-labelledby="hilo-title">
      <div className="pane-head thread-head">
        {onBack && (
          <button type="button" className="icon-btn" onClick={onBack} aria-label="Volver a Personas"><Icon name="atras" size={20} /></button>
        )}
        <span className="monogram monogram-lg" aria-hidden="true">{initials(detail?.contact.name)}</span>
        <div className="thread-titles">
          <h2 id="hilo-title" className="pane-title">{detail?.contact.name || (contact.loading ? 'Cargando…' : 'Conversación')}</h2>
          {detail && <p className="muted small">{plural(detail.contact.turns, 'turno', 'turnos')} · época {detail.contact.context_epoch}</p>}
        </div>
        <div className="thread-tools">
          <div className="follow" role="status">
            {following ? <span className="follow-state"><span className="live-dot" aria-hidden="true" /> Siguiendo el último turno</span>
              : <span className="follow-state">Turno fijado {selectedTurn ? formatTime(selectedTurn.created_at) : ''} · {shortId(selectedTurnId)}</span>}
            {!following && <button type="button" className="btn btn-quiet btn-small" onClick={() => navigate({ turno: null })}>Seguir el último</button>}
          </div>
          <button type="button" className="btn btn-secondary btn-small" onClick={conversation.refreshAll} disabled={contact.loading}>
            <Icon name="actualizar" size={16} /> Actualizar
          </button>
          {contact.updatedAt && <span className="muted small">Actualizado {formatAgo(contact.updatedAt, now)}</span>}
          {!wide && selectedTurnId && (
            <button type="button" className="btn btn-primary btn-small" onClick={() => openDialog('resumen', { turno: selectedTurnId })}>
              Resumen del turno
            </button>
          )}
        </div>
      </div>
      <ThreadBody conversation={conversation} detail={detail} items={items} onSelect={select} />
    </section>
  );
}

function ThreadBody({ conversation, detail, items, onSelect }: {
  conversation: Conversation; detail: AgentOpsContactDetail | undefined; items: ThreadItem[]; onSelect: (turnId: string) => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const { contact, older, selectedTurnId, following } = conversation;
  const lastId = detail?.turns.at(-1)?.id;
  const persona = detail?.contact.id;

  useLayoutEffect(() => {
    const node = scroller.current;
    if (node && following) node.scrollTop = node.scrollHeight;
  }, [persona, lastId, following]);
  useEffect(() => {
    if (!following && selectedTurnId) scroller.current?.querySelector(`[data-turn-id="${CSS.escape(selectedTurnId)}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [following, selectedTurnId, persona]);

  return (
    <div className="pane-scroll thread-scroll" ref={scroller}>
      <StaleNote updatedAt={contact.updatedAt} error={contact.error} />
      {!detail && contact.error && <LoadError error={contact.error} onRetry={contact.reload} />}
      {!detail && !contact.error && <Skeleton lines={8} label="Cargando conversación" />}
      {detail && detail.before !== null && (
        <div className="older">
          {older.error && <LoadError error={older.error} onRetry={older.load} />}
          <button type="button" className="btn btn-quiet" onClick={older.load} disabled={older.loading}>
            {older.loading ? 'Cargando…' : 'Ver turnos anteriores'}
          </button>
        </div>
      )}
      {detail && items.length === 0 && <Empty icon="conversacion" title="Aún no hay turnos en esta época">La memoria pudo reiniciarse; se muestra la época {detail.contact.context_epoch}.</Empty>}
      {detail && items.length > 0 && (
        <ol className="thread-list">
          {items.map(item => <li key={itemKey(item)}><ThreadRow item={item} name={detail.contact.name} selected={selectedTurnId} onSelect={onSelect} /></li>)}
        </ol>
      )}
    </div>
  );
}

const itemKey = (item: ThreadItem) => (item.kind === 'turn' ? item.turn.id : item.kind === 'event' ? item.event.id : `boundary-${item.revision}`);

function ThreadRow({ item, name, selected, onSelect }: { item: ThreadItem; name: string; selected: string | null; onSelect: (turnId: string) => void }) {
  if (item.kind === 'boundary') {
    return <div className="boundary" role="separator" aria-label={`Resumido hasta aquí · rev. ${item.revision}`}><span>Resumido hasta aquí · rev. {item.revision}</span></div>;
  }
  if (item.kind === 'event') {
    return (
      <div className="event-row">
        <Icon name="eventos" size={20} />
        <p><strong>{PROVENANCE[item.event.provenance] ?? item.event.provenance}</strong> <span className="event-text">{item.event.content}</span></p>
        <time dateTime={item.event.created_at}>{formatTime(item.event.created_at)}</time>
      </div>
    );
  }
  const { turn, user, assistant, activities } = item;
  const isSelected = turn.id === selected;
  const status = turnStatus(turn.status);
  const parts = receipt(turn, assistant);
  const fix = (ver: string) => openDialog(ver, { turno: turn.id });
  return (
    <article className={`turn${isSelected ? ' is-selected' : ''}${assistant.length === 0 ? ' is-muted' : ''}`} aria-label={`Turno de las ${formatTime(turn.created_at)}`}>
      <button type="button" className="turn-select" data-turn-id={turn.id} aria-pressed={isSelected} onClick={() => onSelect(turn.id)}>
        <time dateTime={turn.created_at}>{formatTime(turn.created_at)}</time>
        <span className="turn-id">{shortId(turn.id)}</span>
        {turn.status !== 'completed' && <StatusChip status={status} compact />}
        <span className="sr-only">{isSelected ? '(turno en el inspector)' : 'Ver en el inspector'}</span>
      </button>
      {user.map(message => (
        <div key={message.id} className="bubble bubble-person"><span className="bubble-who">{name || 'Persona'}</span><p>{message.content}</p></div>
      ))}
      {assistant.map(message => (
        <div key={message.id} className="bubble bubble-agent">
          <span className="bubble-who">Agente{message.is_partial ? ' · parcial' : ''}</span><p>{message.content}</p>
        </div>
      ))}
      {assistant.length === 0 && <p className="turn-empty">Sin respuesta · {NO_ANSWER[turn.status] ?? status.label}</p>}
      {(activities.length > 0 || parts.length > 0) && (
        <div className="turn-foot">
          {activities.length > 0 && (
            <button type="button" className="chip-btn" onClick={() => fix('actividad')}>
              <Icon name="herramientas" size={16} /> {activitySummary(activities)}
            </button>
          )}
          {parts.length > 0 && (
            <button type="button" className="receipt" onClick={() => fix('turno')} aria-label={`Recibo: ${parts.map(part => part.text).join(', ')}. Ver detalle del turno`}>
              {parts.map((part, index) => <span key={part.text} className="receipt-part"><span className={`tone-${part.tone}`}>{part.text}</span>{index < parts.length - 1 && <span className="sep" aria-hidden="true">·</span>}</span>)}
            </button>
          )}
        </div>
      )}
    </article>
  );
}
