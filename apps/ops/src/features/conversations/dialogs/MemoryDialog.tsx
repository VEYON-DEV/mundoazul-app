import { useState } from 'react';
import type { AgentOpsCheckpoint, AgentOpsMemoryResponse } from '@mundoazul/shared';
import { replaceDialog } from '../../../app/router';
import { useSession } from '../../../app/session';
import { formatDateTime, formatInteger, plural, shortId } from '../../../lib/format';
import type { Resource } from '../../../lib/use-resource';
import { DialogFrame, useFocusTitle, type DialogBack } from '../../../ui/Dialog';
import { JsonView } from '../../../ui/JsonView';
import { Empty, Loaded, Notice } from '../../../ui/States';
import { KeyValue, Tag, Unknown } from '../../../ui/Status';
import { Tabs } from '../../../ui/Tabs';
import { repairAccess } from '../memory-repair';
import { MemoryRepair } from './MemoryRepair';

type Tab = 'resumen' | 'presion' | 'recuerdos';
const TABS = [{ id: 'resumen', label: 'Resumen' }, { id: 'presion', label: 'Presión' }, { id: 'recuerdos', label: 'Recuerdos' }] as const;

/** `onRepaired` recarga memoria y trabajos después de pedir un reintento (o para comprobar el estado tras un fallo). */
export function MemoryDialog({ persona, memory, onRepaired, back }: {
  persona: string; memory: Resource<AgentOpsMemoryResponse>; onRepaired: () => void; back?: DialogBack;
}) {
  const [tab, setTab] = useState<Tab>('resumen');
  // Foto del resumen al empezar el reintento; el refresco periódico no cambia lo que el operador revisó.
  const [repairing, setRepairing] = useState<AgentOpsCheckpoint | null>(null);
  const focusTitle = useFocusTitle();
  const checkpoint = memory.data?.checkpoint;
  return (
    // Durante el reintento no hay «Volver»: saldría sin pasar por la confirmación de descartar el motivo.
    <DialogFrame size="l" icon="memoria" title="Memoria" back={repairing ? undefined : back}
      subtitle={checkpoint ? `Época ${checkpoint.context_epoch} · resumen rev. ${checkpoint.revision}` : 'Resumen, presión y recuerdos'}>
      {repairing ? (
        <MemoryRepair persona={persona} checkpoint={repairing} onRefresh={onRepaired}
          onExit={() => { setRepairing(null); focusTitle(); }} />
      ) : (
        <Loaded resource={memory} subject="La memoria" lines={6}>
          {data => (
            <Tabs label="Secciones de memoria" tabs={TABS} value={tab} onChange={setTab}>
              {tab === 'resumen' && <Summary checkpoint={data.checkpoint} onRepair={() => setRepairing(data.checkpoint)} />}
              {tab === 'presion' && <Pressure checkpoint={data.checkpoint} />}
              {tab === 'recuerdos' && <Memories data={data} />}
            </Tabs>
          )}
        </Loaded>
      )}
    </DialogFrame>
  );
}

const REPAIR_NOTE = {
  admin_only: 'Solo un administrador puede reintentar este resumen.',
  no_target: 'No hay objetivo de presión registrado: no hay un resumen pendiente que reintentar.',
} as const;

function Summary({ checkpoint, onRepair }: { checkpoint: AgentOpsCheckpoint; onRepair: () => void }) {
  const access = repairAccess(checkpoint, useSession().canEdit);
  return (
    <div className="stack">
      {checkpoint.blocked_reason && (
        <Notice tone="warn" title="El resumen está bloqueado">
          {checkpoint.blocked_reason}
          {access !== 'offer' && access !== null && <p>{REPAIR_NOTE[access]}</p>}
        </Notice>
      )}
      {access === 'offer' && (
        <div className="paid-entry">
          <button type="button" className="btn btn-secondary" onClick={onRepair}>Reintentar resumen · genera costo</button>
          <p className="muted small">Encola un resumen nuevo sobre la rev. {checkpoint.revision}. Antes pide motivo y muestra el costo; solo se envía si lo confirmas.</p>
        </div>
      )}
      <KeyValue columns={3} items={[
        { label: 'Revisión', value: checkpoint.revision > 0 ? `rev. ${checkpoint.revision}` : 'Sin resumen' },
        { label: 'Época', value: checkpoint.context_epoch },
        { label: 'Cubre hasta el cursor', value: checkpoint.through_cursor },
        { label: 'Turnos literales', value: checkpoint.literal_entries },
        { label: 'Curador pendiente', value: plural(checkpoint.pending_curator, 'turno', 'turnos') },
        { label: 'Actualizado', value: formatDateTime(checkpoint.updated_at) },
      ]} />
      <h3 className="section-title">Texto del resumen</h3>
      {checkpoint.summary ? <p className="quote prose">{checkpoint.summary}</p>
        : <p className="muted">Todavía no hay resumen: el agente recibe los turnos literales de esta época.</p>}
    </div>
  );
}

function Pressure({ checkpoint }: { checkpoint: AgentOpsCheckpoint }) {
  return (
    <div className="stack">
      <Notice tone="info" title="Estimación al pedir compactar">
        No es el contexto actual ni tokens facturados: es la evidencia que el motor usó para decidir si resumir.
      </Notice>
      <KeyValue items={[
        { label: 'Objetivo de presión', value: checkpoint.pressure_target === null ? <Unknown>Sin objetivo</Unknown> : `${formatInteger(checkpoint.pressure_target)} tokens` },
        { label: 'Bloqueo', value: checkpoint.blocked_reason ?? 'Ninguno' },
      ]} />
      <JsonView label="Evidencia de presión" value={checkpoint.pressure_evidence} empty="Aún no hay evidencia de presión registrada." />
    </div>
  );
}

function Memories({ data }: { data: AgentOpsMemoryResponse }) {
  if (data.memories.length === 0) return <Empty icon="memoria" title="Aún no hay recuerdos en esta época" />;
  return (
    <ul className="stack">
      {data.memories.map(memory => (
        <li key={memory.id} className="card flat">
          <blockquote className="quote">{memory.quote}</blockquote>
          <div className="row-head">
            <p className="muted small">
              <Tag tone={memory.tier === 'recent' ? 'info' : 'neutral'}>{memory.tier === 'recent' ? 'Reciente' : 'Archivo'}</Tag>{' '}
              Ocurrió {formatDateTime(memory.occurred_at)} · guardado {formatDateTime(memory.saved_at)}
            </p>
            <button type="button" className="link-btn" onClick={() => replaceDialog('turno', { turno: memory.source_turn_id })}>
              Ver turno de origen <code>{shortId(memory.source_turn_id)}</code>
            </button>
          </div>
        </li>
      ))}
      {data.memories.length >= 200 && <li className="muted small">Se muestran los 200 recuerdos más recientes.</li>}
    </ul>
  );
}
