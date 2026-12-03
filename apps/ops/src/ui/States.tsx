import type { ReactNode } from 'react';
import type { ApiError } from '../api/http';
import { formatShortTime } from '../lib/format';
import type { Resource } from '../lib/use-resource';
import { Icon, type IconName } from './Icon';

export function Skeleton({ lines = 3, label = 'Cargando' }: { lines?: number; label?: string }) {
  return (
    <div className="skeleton" role="status" aria-label={label}>
      {Array.from({ length: lines }, (_, index) => <span key={index} className="skeleton-line" />)}
    </div>
  );
}

export function Empty({ icon, title, children }: { icon?: IconName; title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      {icon && <Icon name={icon} size={40} />}
      <p className="empty-title">{title}</p>
      {children && <p className="empty-text">{children}</p>}
    </div>
  );
}

export function Notice({ tone = 'info', icon, title, children, action }: {
  tone?: 'info' | 'error' | 'warn' | 'neutral'; icon?: IconName; title: string; children?: ReactNode; action?: ReactNode;
}) {
  return (
    <div className={`notice notice-${tone}`} role={tone === 'error' ? 'alert' : undefined}>
      <Icon name={icon ?? (tone === 'info' || tone === 'neutral' ? 'info' : 'alerta')} size={22} />
      <div className="notice-body">
        <p className="notice-title">{title}</p>
        {children && <div className="notice-text">{children}</div>}
      </div>
      {action && <div className="notice-action">{action}</div>}
    </div>
  );
}

/** Error de carga: «aún no disponible» es neutro; red y 5xx ofrecen Reintentar. */
export function LoadError({ error, onRetry, subject }: { error: ApiError; onRetry?: () => void; subject?: string }) {
  if (error.kind === 'not_ported') {
    return <Notice tone="neutral" title="Aún no disponible en este servidor">{subject ? `${subject} todavía no está portado.` : undefined}</Notice>;
  }
  if (error.kind === 'not_found') return <Notice tone="neutral" title="No se encontró ese registro">{error.message}</Notice>;
  return (
    <Notice tone="error" title="No se pudo cargar" action={onRetry && <button type="button" className="btn btn-secondary" onClick={onRetry}>Reintentar</button>}>
      {error.message}
    </Notice>
  );
}

/** Se conservan los datos anteriores con su hora cuando una actualización falla. */
export function StaleNote({ updatedAt, error }: { updatedAt: number | undefined; error: ApiError | undefined }) {
  if (!error || !updatedAt) return null;
  return (
    <p className="stale" role="status">
      <Icon name="alerta" size={16} /> Datos de las {formatShortTime(new Date(updatedAt).toISOString())} · no se pudo actualizar
    </p>
  );
}

/** Pinta carga, error o contenido de un recurso sin saltos de diseño. */
export function Loaded<T>({ resource, lines = 3, subject, children }: {
  resource: Resource<T>; lines?: number; subject?: string; children: (data: T) => ReactNode;
}) {
  if (resource.data !== undefined) {
    return <>
      <StaleNote updatedAt={resource.updatedAt} error={resource.error} />
      {children(resource.data)}
    </>;
  }
  if (resource.error) return <LoadError error={resource.error} onRetry={resource.reload} subject={subject} />;
  return <Skeleton lines={lines} />;
}
