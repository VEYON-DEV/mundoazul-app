import type { ReactNode } from 'react';
import { closeDialog, navigate, openDialog, replaceDialog, useRoute, type Route } from '../../app/router';
import { useSession } from '../../app/session';
import { formatTime, shortId } from '../../lib/format';
import { useMedia } from '../../lib/use-resource';
import { DialogFrame, ModalHost } from '../../ui/Dialog';
import { ContactList } from './ContactList';
import { ActivityDialog } from './dialogs/ActivityDialog';
import { CostsDialog } from './dialogs/CostsDialog';
import { JobsDialog } from './dialogs/JobsDialog';
import { MemoryDialog } from './dialogs/MemoryDialog';
import { TurnDialog } from './dialogs/TurnDialog';
import { Inspector, InspectorHeading } from './Inspector';
import { Thread } from './Thread';
import { useConversation, type Conversation } from './use-conversation';

const DETAILS = ['turno', 'actividad', 'memoria', 'trabajos', 'costos'] as const;

export function ConversationsPage() {
  const route = useRoute();
  const session = useSession();
  const wide = useMedia('(min-width: 1280px)');
  const medium = useMedia('(min-width: 900px)');
  const conversation = useConversation(route.persona, route.turno);
  const persona = route.persona;

  // En pantallas angostas las tarjetas viven en «Resumen del turno»; sus detalles reemplazan ese diálogo.
  const openDetail = (ver: string) => {
    const turno = conversation.selectedTurnId;
    if (route.ver === 'resumen') replaceDialog(ver, { turno, desde: 'resumen' });
    else openDialog(ver, { turno });
  };
  const dialog = persona && route.ver ? renderDialog(route, persona, conversation, wide, openDetail) : null;
  const showList = medium || !persona;
  const showThread = Boolean(persona);

  return (
    <main className={`conversations${wide ? ' is-wide' : ''}${medium ? ' is-medium' : ''}`}>
      {showList && <ContactList selected={persona} onSelect={id => navigate({ persona: id, turno: null, ver: null, item: null, desde: null }, 'push')} />}
      {showThread && (
        <Thread conversation={conversation} wide={wide}
          onBack={medium ? undefined : () => navigate({ persona: null, turno: null, ver: null, item: null, desde: null })} />
      )}
      {medium && !persona && (
        <section className="pane placeholder" aria-label="Conversación">
          <p className="muted">Elige una persona para ver su conversación y el detalle de cada turno.</p>
        </section>
      )}
      {wide && persona && (
        <aside className="pane inspector" aria-labelledby="inspector-title">
          <div className="pane-head">
            <h2 id="inspector-title" className="pane-title">Turno</h2>
            <InspectorHeading conversation={conversation} />
          </div>
          <div className="pane-scroll"><Inspector conversation={conversation} onOpen={openDetail} /></div>
        </aside>
      )}
      <ModalHost open={dialog !== null} contentKey={`${route.ver}:${route.item}:${route.turno}`} onRequestClose={closeDialog}
        overlay={session.reauth}
        fallbackFocus={() => document.querySelector<HTMLElement>(`[data-turn-id="${CSS.escape(conversation.selectedTurnId ?? '')}"]`)}>
        {dialog}
      </ModalHost>
    </main>
  );
}

function renderDialog(route: Route, persona: string, conversation: Conversation, wide: boolean, openDetail: (ver: string) => void): ReactNode {
  const turnId = conversation.selectedTurnId;
  const back = route.desde === 'resumen' && !wide
    ? { label: 'Resumen del turno', onClick: () => replaceDialog('resumen', { turno: turnId }) } : undefined;
  if (route.ver === 'resumen') {
    if (wide || !turnId) return null;
    const turn = conversation.detail?.turns.find(item => item.id === turnId);
    return (
      <DialogFrame size="l" icon="conversacion" title="Resumen del turno"
        subtitle={<>{turn ? formatTime(turn.created_at) : ''} · <code>{shortId(turnId)}</code></>}>
        <Inspector conversation={conversation} onOpen={openDetail} />
      </DialogFrame>
    );
  }
  if (!(DETAILS as readonly string[]).includes(route.ver ?? '')) return null;
  if (route.ver === 'memoria') {
    const reload = () => { conversation.memory.reload(); conversation.background.reload(); };
    return <MemoryDialog persona={persona} memory={conversation.memory} onRepaired={reload} back={back} />;
  }
  if (route.ver === 'trabajos') return <JobsDialog background={conversation.background} item={route.item} back={back} />;
  if (!turnId) return null;
  const scope = { persona, turnId, turn: conversation.turn, back };
  if (route.ver === 'actividad') return <ActivityDialog {...scope} item={route.item} />;
  if (route.ver === 'costos') return <CostsDialog turnId={turnId} turn={conversation.turn} costs={conversation.costs} back={back} />;
  return <TurnDialog {...scope} />;
}
