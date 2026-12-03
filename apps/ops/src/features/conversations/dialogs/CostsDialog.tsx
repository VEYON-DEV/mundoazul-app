import { useState } from 'react';
import type { AgentOpsCosts, AgentOpsTurnDetail } from '@mundoazul/shared';
import { formatMoney, formatTime, plural, shortId } from '../../../lib/format';
import { operationLabel } from '../../../lib/status';
import type { Resource } from '../../../lib/use-resource';
import { DialogFrame, type DialogBack } from '../../../ui/Dialog';
import { Empty, Loaded, Notice } from '../../../ui/States';
import { Unknown } from '../../../ui/Status';
import { Tabs } from '../../../ui/Tabs';
import { turnCosts, type CostGroup } from '../thread-model';

type Tab = 'turno' | 'persona';
const TABS = [{ id: 'turno', label: 'Este turno' }, { id: 'persona', label: 'Esta persona' }] as const;

function CostTable({ rows, caption }: { rows: CostGroup[]; caption: string }) {
  return (
    <div className="table-wrap">
      <table className="table">
        <caption className="sr-only">{caption}</caption>
        <thead><tr><th scope="col">Operación</th><th scope="col">Intentos</th><th scope="col">Sin precio</th><th scope="col">Conocido</th><th scope="col">Total</th></tr></thead>
        <tbody>
          {rows.map(row => (
            <tr key={row.operation}>
              <th scope="row">{operationLabel(row.operation)}</th>
              <td data-label="Intentos">{row.attempts}</td>
              <td data-label="Sin precio">{row.unknown}</td>
              <td data-label="Conocido">{formatMoney(row.known)}</td>
              <td data-label="Total">{row.total === null ? <Unknown /> : formatMoney(row.total)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const totalLine = (known: string, unknown: number, total: string | null) => total !== null
  ? `Total ${formatMoney(total)}` : `${formatMoney(known)} conocido · ${plural(unknown, 'intento sin precio', 'intentos sin precio')} · total desconocido`;

export function CostsDialog({ turnId, turn, costs, back }: {
  turnId: string; turn: Resource<AgentOpsTurnDetail>; costs: Resource<AgentOpsCosts>; back?: DialogBack;
}) {
  const [tab, setTab] = useState<Tab>('turno');
  return (
    <DialogFrame size="m" icon="costos" title="Costos" back={back}
      subtitle={<>{turn.data ? formatTime(turn.data.turn.created_at) : ''} · <code>{shortId(turnId)}</code> · montos en USD</>}>
      <Tabs label="Alcance de costos" tabs={TABS} value={tab} onChange={setTab}>
        {tab === 'turno' && (
          <Loaded resource={turn} lines={4}>
            {detail => {
              if (detail.attempts.length === 0) return <Empty icon="costos" title="Este turno no registró intentos de proveedor" />;
              const summary = turnCosts(detail.attempts);
              return (
                <div className="stack">
                  <p className="total-line">{totalLine(summary.known, summary.unknown, summary.total)}</p>
                  {summary.unknown > 0 && <Notice tone="neutral" title="Costo desconocido (no es cero)">Un intento sin precio deja el total como desconocido.</Notice>}
                  <CostTable caption="Costos de este turno por operación" rows={summary.groups} />
                </div>
              );
            }}
          </Loaded>
        )}
        {tab === 'persona' && (
          <Loaded resource={costs} subject="Los costos por persona" lines={4}>
            {data => (
              <div className="stack">
                <p className="total-line">{totalLine(data.known_amount, data.unknown_attempts, data.total_amount)}</p>
                {!data.coverage.complete && <Notice tone="warn" title="Cobertura incompleta">{data.coverage.reason ?? 'Puede haber uso anterior sin registrar.'}</Notice>}
                {data.operations.length === 0 ? <Empty icon="costos" title="Sin intentos registrados" /> : (
                  <CostTable caption="Costos de esta persona por operación" rows={data.operations.map(operation => ({
                    operation: operation.operation, attempts: operation.attempts, unknown: operation.unknown_attempts,
                    known: operation.known_amount, total: operation.total_amount }))} />
                )}
                <p className="muted small">{plural(data.attempts, 'intento', 'intentos')} en total. La suma la calcula el servidor.</p>
              </div>
            )}
          </Loaded>
        )}
      </Tabs>
    </DialogFrame>
  );
}
