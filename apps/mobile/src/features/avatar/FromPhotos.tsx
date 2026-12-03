import { DEFAULT_AVATAR } from '@mundoazul/shared';
import { type ReactNode, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { useMe, useSession } from '../../api/queries';
import { type AvatarPhotoState, EMPTY_AVATAR_PHOTO } from '../../lib/avatar-photo/session';
import { useAvatarPhotoFlow } from '../../lib/avatar-photo/use-avatar-photo-flow';
import { type } from '../../theme';
import { BigButton, Notice, Screen, Steps } from '../../ui/kit';
import { wearPiece } from '../../world/person-materials';
import { renderCandidate } from './candidate-render';
import { PhotoCapture, usePhotoPicker } from './photo-capture';
import { PhotoConsent } from './photo-consent';
import { DiscardProposal } from './photo-discard';
import { SavedVersusDraft } from './photo-recovery';
import { PhotoReview } from './photo-review';
import { PhotoStage } from './photo-stage';
import type { AvatarDraft } from './use-avatar-editing';

/*
 * Tu personaje desde fotos. Con permiso, la persona elige 1 o 2 fotos, el
 * ajuste propone piezas del catálogo y las dibuja de verdad (busto y figura)
 * para compararlas con sus fotos; puede pedir hasta dos ajustes más, cancelar
 * conservando las piezas o descartar la propuesta. La persona puede guardar el
 * borrador completo desde la revisión o seguir editándolo en el probador.
 */

interface Props {
  /** De dónde parte: lo que se ve en el probador y la revisión guardada al abrirlo. */
  base: AvatarDraft;
  consented: boolean;
  saving: boolean;
  /** Vuelve al probador sin descartar: el borrador sigue como estaba. */
  onBack: () => void;
  /** La propuesta ya se descartó. Devuelve false si el probador no pudo volver a lo guardado (un guardado sin confirmar). */
  onDiscard: () => boolean;
  /** Sigue en el probador con este borrador completo. */
  onDraft: (draft: AvatarDraft) => void;
  onSave: (draft: AvatarDraft) => boolean;
  /** En el registro se muestran los pasos. */
  showSteps?: boolean;
}

export function FromPhotos({ consented, showSteps = true, ...props }: Props) {
  const auth = useSession();
  const userId = auth.data?.user.id;
  const sessionId = auth.data?.session.id;
  const ownerKey = JSON.stringify([userId, sessionId]);
  return userId && sessionId ? <PhotoEntry key={ownerKey} {...props} consented={consented} showSteps={showSteps} /> : null;
}

function PhotoEntry({ base, consented, onBack, onDraft, showSteps, ...props }: Required<Props>) {
  const [accepted, setAccepted] = useState(false);
  if (base.baseRevision < 0) {
    return (
      <Problem showSteps={showSteps} text="Ahora no puedo armar tu personaje con fotos: el servidor todavía no tiene esta versión." tone="info">
        <BigButton label="Armarlo a mano" icon="mano" onPress={() => onDraft(base)} />
        <BigButton label="Volver" kind="soft" icon="atras" onPress={onBack} />
      </Problem>
    );
  }
  if (!consented && !accepted) return <PhotoConsent showSteps={showSteps} onAccepted={() => setAccepted(true)} onManual={() => onDraft(base)} />;
  return <PhotoSession base={base} onBack={onBack} onDraft={onDraft} showSteps={showSteps} {...props} />;
}

function PhotoSession({ base: initial, onBack, onDiscard, onDraft, onSave, saving, showSteps }: Omit<Required<Props>, 'consented'>) {
  const [base] = useState(initial);
  const me = useMe();
  const { flow, state } = useAvatarPhotoFlow({ baseConfig: base.config, baseRevision: base.baseRevision, consented: true, render: renderCandidate });
  const [comparing, setComparing] = useState(false);
  const [discardFailed, setDiscardFailed] = useState(false);
  const [unconfirmedSave, setUnconfirmedSave] = useState(false);
  const submitted = useRef(false);
  const manual = () => onDraft(flow.manualDraft());
  const discard = async () => {
    const ok = await flow.discard();
    setDiscardFailed(!ok);
    if (ok && !onDiscard()) setUnconfirmedSave(true);
  };
  const draft = flow.manualDraft();
  const fromPhotos = draft.source === 'fotos';
  const saved = me.data && Number.isInteger(me.data.avatarRevision) ? { config: me.data.avatar ?? DEFAULT_AVATAR, revision: me.data.avatarRevision! } : null;
  // El borrador parte de otra versión guardada (uno recuperado, o se guardó en otro lugar): se mira antes de seguir.
  const outdated = Boolean(saved && state !== EMPTY_AVATAR_PHOTO && saved.revision !== state.baseRevision && !state.busy);
  const picker = usePhotoPicker(flow, state, !outdated && !fromPhotos);

  if (picker.camera) return picker.camera;
  if (state.phase === 'looking' || state.phase === 'rendering' || state.phase === 'discarding' ||
      (picker.openingCamera && state.phase === 'preparing')) {
    return <PhotoStage state={state} showSteps={showSteps} onCancel={() => flow.cancel()} />;
  }
  if (comparing && saved) {
    return (
      <SavedVersusDraft
        saved={saved.config}
        draft={state.draft}
        onClose={() => setComparing(false)}
        onReviewed={() => {
          if (flow.reviewSaved(saved.config, saved.revision)) setComparing(false);
        }}
      />
    );
  }
  if ((state.phase === 'review' || submitted.current) && state.result) {
    const result = state.result;
    const askCane = (result.seesCane && result.proposal.hand !== 'baston') || (result.proposal.hand === 'baston' && base.config.hand !== 'baston');
    const canAct = () => !submitted.current && !saving && flow.snapshot() === state;
    const withCane = (cane: boolean | null) => {
      // El bastón es una elección de la persona, nunca algo que se deduce de una foto.
      const hand = cane === true ? 'baston' : askCane && draft.config.hand === 'baston' ? base.config.hand : null;
      return hand ? { ...draft, config: wearPiece(draft.config, 'hand', hand) } : draft;
    };
    return (
      <PhotoReview
        state={{ ...state, result }}
        config={draft.config}
        askCane={askCane}
        showSteps={showSteps}
        saving={saving || submitted.current}
        onRefine={() => { if (canAct()) void flow.refine(); }}
        onDiscard={() => { if (canAct()) void discard(); }}
        onSave={(cane) => {
          if (canAct() && (!askCane || cane !== null)) submitted.current = onSave(withCane(cane));
        }}
        onEdit={(cane) => { if (canAct()) onDraft(withCane(cane)); }}
      />
    );
  }
  if (discardFailed && state.phase === 'error') {
    return (
      <Problem showSteps={showSteps} text={state.message ?? 'No pude confirmar que se descartó la propuesta.'}>
        <BigButton label="Comprobar el descarte" icon="rotar" onPress={() => void discard()} />
        <BigButton label="Seguir a mano" kind="soft" icon="mano" onPress={manual} />
      </Problem>
    );
  }
  if (state.phase === 'unknown') {
    return (
      <Problem showSteps={showSteps} tone="info" text={state.message ?? 'No pude confirmar el ajuste.'}>
        <BigButton label="Comprobar el mismo ajuste" icon="rotar" onPress={() => void flow.retry()} />
        <BigButton label="Cancelar el ajuste" kind="soft" icon="cerrar" onPress={() => flow.cancel()} />
      </Problem>
    );
  }
  // El candidato ya llegó pero no se pudo dibujar: se vuelve a dibujar sin preguntar de nuevo.
  if (state.phase === 'error' && state.result) {
    return (
      <Problem showSteps={showSteps} text={state.message ?? 'No pude dibujar el candidato.'}>
        <BigButton label="Volver a dibujar" icon="rotar" onPress={() => void flow.retryRender()} />
        <BigButton label="Seguir a mano" kind="soft" icon="mano" onPress={manual} />
        <DiscardProposal busy={state.busy} onDiscard={() => void discard()} />
      </Problem>
    );
  }
  if (picker.openingCamera && !state.message) return null;
  return (
    <PhotoCapture
      state={state}
      flow={flow}
      picker={picker}
      showSteps={showSteps}
      onBack={onBack}
      onManual={manual}
      notice={
        <FlowNotice
          state={state}
          outdated={outdated}
          fromPhotos={fromPhotos}
          unconfirmedSave={unconfirmedSave}
          onCompare={() => setComparing(true)}
          onDiscard={() => void discard()}
        />
      }
    />
  );
}

/** El aviso del ajuste sobre las fotos: expiró, se canceló, se recuperó un borrador, falló una foto o falta confirmar un guardado. */
function FlowNotice({ state, outdated, fromPhotos, unconfirmedSave, onCompare, onDiscard }: {
  state: AvatarPhotoState;
  outdated: boolean;
  fromPhotos: boolean;
  unconfirmedSave: boolean;
  onCompare: () => void;
  onDiscard: () => void;
}) {
  if (!state.message && !outdated && !fromPhotos && !unconfirmedSave) return null;
  const tone = state.phase === 'error' ? 'error' : state.phase === 'idle' ? 'ok' : 'info';
  return (
    <View style={{ gap: 8 }}>
      {unconfirmedSave ? <Notice tone="info" text="Descarté la propuesta, pero tu guardado anterior sigue sin confirmar. Vuelve al probador y compruébalo antes de seguir." /> : null}
      {state.message ? <Notice tone={tone} text={state.message} /> : null}
      {outdated ? <BigButton label="Ver el guardado" kind="soft" icon="ojo" onPress={onCompare} /> : null}
      {fromPhotos && !state.busy ? <DiscardProposal busy={state.busy} onDiscard={onDiscard} /> : null}
    </View>
  );
}

/** Una pantalla corta con lo que pasó y qué se puede hacer. */
function Problem({ text, tone = 'error', showSteps, children }: { text: string; tone?: 'error' | 'info'; showSteps: boolean; children: ReactNode }) {
  return (
    <Screen footer={<>{children}</>}>
      {showSteps ? <Steps current={1} total={3} label="Tu personaje" /> : null}
      <Text style={type.title} accessibilityRole="header">
        Tu personaje con fotos
      </Text>
      <Notice tone={tone} text={text} />
    </Screen>
  );
}
