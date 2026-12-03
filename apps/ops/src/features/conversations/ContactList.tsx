import { useEffect, useRef, useState } from 'react';
import type { AgentOpsContact } from '@mundoazul/shared';
import { isAbort, toApiError, type ApiError } from '../../api/http';
import { opsApi } from '../../api/ops';
import { formatWhen, initials, plural } from '../../lib/format';
import { useResource } from '../../lib/use-resource';
import { Icon } from '../../ui/Icon';
import { Empty, LoadError, Skeleton, StaleNote } from '../../ui/States';

function useDebounced(value: string, ms: number): string {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), ms);
    return () => window.clearTimeout(timer);
  }, [value, ms]);
  return debounced;
}

export function ContactList({ selected, onSelect }: { selected: string | null; onSelect: (id: string) => void }) {
  const [query, setQuery] = useState('');
  const q = useDebounced(query.trim(), 300);
  const first = useResource(`contacts:${q}`, signal => opsApi.contacts({ q, before: null }, signal));
  const [more, setMore] = useState<{ contacts: AgentOpsContact[]; before: string | null; loading: boolean; error?: ApiError }>(
    { contacts: [], before: null, loading: false });
  const abort = useRef<AbortController | null>(null);

  useEffect(() => { abort.current?.abort(); setMore({ contacts: [], before: null, loading: false }); }, [q, first.data]);

  const contacts = [...(first.data?.contacts ?? []), ...more.contacts];
  const cursor = more.contacts.length ? more.before : first.data?.before ?? null;

  const loadMore = () => {
    if (!cursor) return;
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    setMore(state => ({ ...state, loading: true, error: undefined }));
    opsApi.contacts({ q, before: cursor }, controller.signal).then(
      page => setMore(state => ({ contacts: [...state.contacts, ...page.contacts], before: page.before, loading: false })),
      (error: unknown) => { if (!isAbort(error)) setMore(state => ({ ...state, loading: false, error: toApiError(error, 'No se pudo cargar.') })); });
  };

  return (
    <section className="pane contacts" aria-labelledby="personas-title">
      <div className="pane-head">
        <h1 id="personas-title" className="pane-title" tabIndex={-1} data-page-title>
          <Icon name="personas" size={28} /> Personas
        </h1>
        <label className="search">
          <span className="sr-only">Buscar por nombre</span>
          <input type="search" placeholder="Buscar por nombre" value={query} maxLength={120}
            onChange={event => setQuery(event.target.value)} />
        </label>
      </div>
      <div className="pane-scroll">
        <StaleNote updatedAt={first.updatedAt} error={first.error} />
        {first.data === undefined && first.error && <LoadError error={first.error} onRetry={first.reload} />}
        {first.data === undefined && !first.error && <Skeleton lines={6} label="Cargando personas" />}
        {first.data && contacts.length === 0 && (
          <Empty icon="conversacion" title={q ? 'Nadie coincide con esa búsqueda' : 'Aún no hay conversaciones'}>
            {q ? 'Prueba con otra parte del nombre.' : 'Las personas aparecen aquí después de su primer turno con el agente.'}
          </Empty>
        )}
        {contacts.length > 0 && (
          <ul className="contact-list">
            {contacts.map(contact => (
              <li key={contact.id}>
                <button type="button" className="contact" aria-current={contact.id === selected ? 'true' : undefined}
                  onClick={() => onSelect(contact.id)}>
                  <span className="monogram" aria-hidden="true">{initials(contact.name)}</span>
                  <span className="contact-main">
                    <span className="contact-name">{contact.name || 'Sin nombre'}</span>
                    <span className="contact-meta">{plural(contact.turns, 'turno', 'turnos')} · época {contact.context_epoch}</span>
                  </span>
                  <time className="contact-when" dateTime={contact.last_activity_at}>{formatWhen(contact.last_activity_at)}</time>
                </button>
              </li>
            ))}
          </ul>
        )}
        {more.error && <LoadError error={more.error} onRetry={loadMore} />}
        {cursor && (
          <button type="button" className="btn btn-secondary btn-block" onClick={loadMore} disabled={more.loading}>
            {more.loading ? 'Cargando…' : 'Cargar más personas'}
          </button>
        )}
      </div>
    </section>
  );
}
