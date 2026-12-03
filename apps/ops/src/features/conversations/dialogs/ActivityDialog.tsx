import { useState } from 'react';
import type { AgentOpsActivity, AgentOpsTurnDetail } from '@mundoazul/shared';
import { getRoute, replaceDialog } from '../../../app/router';
import { opsApi } from '../../../api/ops';
import { formatTime, shortId } from '../../../lib/format';
import { activityStatus, activitySummary } from '../../../lib/status';
import { useResource } from '../../../lib/use-resource';
import { DialogFrame } from '../../../ui/Dialog';
import { JsonView } from '../../../ui/JsonView';
import { Empty, Loaded } from '../../../ui/States';
import { KeyValue, StatusChip } from '../../../ui/Status';
import { Tabs } from '../../../ui/Tabs';
import type { TurnScope } from './TurnDialog';

type Tab = 'entrada' | 'resultado' | 'modelo';
const TABS = [{ id: 'entrada', label: 'Entrada exacta' }, { id: 'resultado', label: 'Resultado original' },
  { id: 'modelo', label: 'Lo que vio el modelo' }] as const;

export function ActivityDialog({ persona, turnId, turn, back, item }: TurnScope & { item: string | null }) {
  return (
    <DialogFrame size="l" icon="herramientas" title="Actividad del turno" back={back}
      subtitle={<>{turn.data ? `${formatTime(turn.data.turn.created_at)} · ${activitySummary(turn.data.activities)}` : ''} · <code>{shortId(turnId)}</code></>}>
      <Loaded resource={turn} lines={6}>
        {detail => detail.activities.length === 0
          ? <Empty icon="herramientas" title="Este turno no usó herramientas" />
          : <ActivityMasterDetail persona={persona} detail={detail} selectedId={item ?? detail.activities[0]!.id} />}
      </Loaded>
    </DialogFrame>
  );
}

function ActivityMasterDetail({ persona, detail, selectedId }: { persona: string; detail: AgentOpsTurnDetail; selectedId: string }) {
  const selected = detail.activities.find(activity => activity.id === selectedId) ?? detail.activities[0]!;
  return (
    <div className="master-detail">
      <ul className="md-list" aria-label="Llamadas a herramientas">
        {detail.activities.map(activity => (
          <li key={activity.id}>
            <button type="button" className="md-item" aria-current={activity.id === selected.id ? 'true' : undefined}
              onClick={() => replaceDialog('actividad', { item: activity.id, desde: getRoute().desde })}>
              <span className="md-item-title">{activity.name}</span>
              <span className="md-item-meta">Paso {activity.step} · orden {activity.ordinal}</span>
              <StatusChip status={activityStatus(activity.status)} compact />
            </button>
          </li>
        ))}
      </ul>
      <div className="md-detail" key={selected.id}>
        <ActivityDetail persona={persona} detail={detail} activity={selected} />
      </div>
    </div>
  );
}

function ActivityDetail({ persona, detail, activity }: { persona: string; detail: AgentOpsTurnDetail; activity: AgentOpsActivity }) {
  const [tab, setTab] = useState<Tab>('entrada');
  const needsResult = activity.result === null && activity.detail_available === true;
  const full = useResource(needsResult ? `activity:${activity.id}` : null, signal => opsApi.activity(persona, activity.id, signal));
  const seen = detail.inputs.flatMap(input => input.tools.filter(tool => tool.activity_id === activity.id).map(tool => ({ step: input.step, value: tool.model_result })));
  return (
    <div className="stack">
      <KeyValue columns={2} items={[
        { label: 'Herramienta', value: activity.name },
        { label: 'Estado', value: <StatusChip status={activityStatus(activity.status)} /> },
        { label: 'Admitida', value: formatTime(activity.created_at) },
        { label: 'Terminó', value: activity.finished_at ? formatTime(activity.finished_at) : 'Sin cierre' },
        { label: 'Llamada', value: <code>{activity.call.id}</code>, wide: true },
      ]} />
      <Tabs label="Contenido de la llamada" tabs={TABS} value={tab} onChange={setTab}>
        {tab === 'entrada' && <JsonView label="Entrada exacta" value={activity.call.input} empty="Sin argumentos" />}
        {tab === 'resultado' && (needsResult
          ? <Loaded resource={full}>{data => <JsonView label="Resultado original" value={data.result} empty="Sin resultado registrado" />}</Loaded>
          : <JsonView label="Resultado original" value={activity.result} empty="Sin resultado registrado" />)}
        {tab === 'modelo' && (seen.length === 0
          ? <p className="muted">El resultado no se incluyó en ninguna entrada al modelo de este turno.</p>
          : seen.map(entry => <JsonView key={entry.step} label={`Paso ${entry.step}`} value={entry.value} empty="Idéntico al resultado original" />))}
      </Tabs>
    </div>
  );
}
