import type { ReactNode } from 'react';
import type { StatusLabel, Tone } from '../lib/status';
import { Icon, type IconName } from './Icon';

const TONE_ICON: Partial<Record<Tone, IconName>> = { ok: 'completado', error: 'alerta', warn: 'alerta', unknown: 'info' };

/** Estado con texto, forma y color; el color nunca va solo. */
export function StatusChip({ status, compact = false }: { status: StatusLabel; compact?: boolean }) {
  const icon = TONE_ICON[status.tone];
  return (
    <span className={`chip chip-${status.tone}${compact ? ' chip-compact' : ''}`}>
      {icon ? <Icon name={icon} size={14} /> : <span className="chip-dot" aria-hidden="true" />}
      <span>{status.label}</span>
    </span>
  );
}

export function Tag({ icon, children, tone = 'neutral' }: { icon?: IconName; children: ReactNode; tone?: Tone }) {
  return (
    <span className={`tag tag-${tone}`}>
      {icon && <Icon name={icon} size={16} />}
      <span>{children}</span>
    </span>
  );
}

/** Valor desconocido: neutro con borde discontinuo, nunca verde ni rojo. */
export const Unknown = ({ children = 'Desconocido' }: { children?: ReactNode }) => <span className="unknown">{children}</span>;

export interface KeyValueItem { label: string; value: ReactNode; wide?: boolean }

export function KeyValue({ items, columns = 2 }: { items: readonly KeyValueItem[]; columns?: 1 | 2 | 3 }) {
  return (
    <dl className={`kv kv-${columns}`}>
      {items.map(item => (
        <div key={item.label} className={item.wide ? 'kv-item kv-wide' : 'kv-item'}>
          <dt>{item.label}</dt>
          <dd>{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
