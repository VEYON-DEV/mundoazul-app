import { useId, useMemo, useState } from 'react';

const LIMIT = 200_000;

function serialize(value: unknown): string {
  if (value === undefined) return '';
  if (typeof value === 'string') return value;
  try { return JSON.stringify(value, null, 2) ?? String(value); } catch { return 'No se pudo mostrar este contenido.'; }
}

/** JSON o texto del servidor como texto plano; nunca como HTML. */
export function JsonView({ value, label, empty = 'Sin datos' }: { value: unknown; label: string; empty?: string }) {
  const [wrap, setWrap] = useState(false);
  const id = useId();
  const text = useMemo(() => serialize(value), [value]);
  if (value === null || value === undefined || text === '') return <p className="muted">{empty}</p>;
  const truncated = text.length > LIMIT;
  return (
    <div className="json">
      <div className="json-bar">
        <span className="json-label" id={id}>{label}</span>
        <label className="check-inline">
          <input type="checkbox" checked={wrap} onChange={event => setWrap(event.target.checked)} /> Ajustar líneas
        </label>
      </div>
      <pre className={wrap ? 'json-body json-wrap' : 'json-body'} tabIndex={0} aria-labelledby={id}>
        {truncated ? `${text.slice(0, LIMIT)}\n…` : text}
      </pre>
      {truncated && <p className="muted small">Se muestran los primeros {LIMIT.toLocaleString('es-PE')} caracteres.</p>}
    </div>
  );
}
