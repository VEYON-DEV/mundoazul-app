import { type AvatarConfig, DEFAULT_AVATAR } from '@mundoazul/shared';
import { useEffect, useRef, useState } from 'react';
import { ApiError } from '../../api/http';
import { type Me, useMe, useSaveAvatar, useSession } from '../../api/queries';

/*
 * La sesión de edición del personaje en la casa y en el registro. Al abrir el
 * probador se congela lo guardado (piezas y revisión): los refrescos de fondo
 * nunca cambian la base mientras se edita. Guardar publica con esa revisión;
 * si el personaje cambió en otro lugar, nada se pisa: la persona mira el
 * guardado y su versión queda en «Deshacer». Un borrador abierto por otra
 * cuenta o sesión no se muestra ni se guarda.
 */

/** Lo que el probador abre y Guardar publica: piezas, la revisión de la que parte y de dónde vino. */
export interface AvatarDraft {
  config: AvatarConfig;
  baseRevision: number;
  source: 'manual' | 'fotos';
  proposalId?: string;
}

interface Opening extends AvatarDraft {
  ownerKey: string;
  /** Cambia cada vez que el probador debe empezar de nuevo desde este borrador. */
  n: number;
  /** Lo que «Deshacer» devuelve al abrir (tu versión, después de mirar el guardado). */
  undo?: AvatarConfig;
}

/** Lo guardado en esta cuenta; sin revisión, el servidor todavía no guarda personajes v4. */
function savedDraft(me: Me): AvatarDraft {
  const ready = me.avatarConfigVersion === 4 && Number.isInteger(me.avatarRevision);
  return { config: me.avatar ?? DEFAULT_AVATAR, baseRevision: ready ? me.avatarRevision! : -1, source: 'manual' };
}

/** `active`: el probador (o sus fotos) está abierto; al cerrarlo se olvida la base congelada. */
export function useAvatarEditing(active: boolean, onSaved: () => void) {
  const me = useMe();
  const save = useSaveAvatar();
  const auth = useSession();
  const ownerKey = JSON.stringify([auth.data?.user.id ?? null, auth.data?.session.id ?? null]);
  const live = useRef(ownerKey);
  live.current = ownerKey;
  const savingAttempt = useRef<{ ownerKey: string } | null>(null);
  const resetSave = useRef(save.reset);
  resetSave.current = save.reset;
  // Un aviso del guardado de otra cuenta o sesión no se queda a la vista.
  useEffect(() => {
    if (savingAttempt.current?.ownerKey !== ownerKey) savingAttempt.current = null;
    resetSave.current();
  }, [ownerKey]);
  const [opening, setOpening] = useState<Opening | null>(null);
  const [conflict, setConflict] = useState<AvatarConfig | null>(null);
  const [retry, setRetry] = useState<AvatarConfig | null>(null);
  const [reviewing, setReviewing] = useState<string | null>(null);
  const [blockedMessage, setBlockedMessage] = useState<string | null>(null);

  const mine = opening?.ownerKey === ownerKey ? opening : null;
  const restart = (draft: AvatarDraft, undo?: AvatarConfig) => {
    const pending = save.pendingInput();
    if (pending) draft = { ...pending, source: pending.source ?? 'manual' };
    setOpening((o) => ({ ...draft, ownerKey, n: (o?.n ?? 0) + 1, ...(undo ? { undo } : {}) }));
    setConflict(null);
    setRetry(pending?.config ?? null);
    setReviewing(null);
    setBlockedMessage(null);
  };
  // Congela lo guardado al abrir, y vuelve a empezar si cambió la cuenta o la sesión.
  if (active && !mine && me.data) restart(savedDraft(me.data));
  if (!active && opening) setOpening(null);

  const publish = (draft: AvatarDraft, onFinished?: () => void) => {
    const { config, source, baseRevision, proposalId } = draft;
    const pending = save.pendingInput();
    if (pending && JSON.stringify(pending.config) !== JSON.stringify(config)) {
      setRetry(pending.config);
      setBlockedMessage('El guardado anterior sigue sin confirmar. Comprueba el mismo guardado antes de hacer otro.');
      onFinished?.();
      return;
    }
    const at = ownerKey;
    const attempt = { ownerKey: at };
    savingAttempt.current = attempt;
    const isCurrent = () => live.current === at && savingAttempt.current === attempt;
    setBlockedMessage(null);
    setConflict(null);
    save.mutate(
      pending ?? { config, source, baseRevision, ...(proposalId ? { proposalId } : {}) },
      {
        onSuccess: ({ avatar, avatarRevision }) => {
          if (!isCurrent()) return;
          // Lo guardado es la nueva base; el probador sigue abierto con lo que se ve.
          setOpening((o) => (o && o.ownerKey === at ? { ownerKey: at, n: o.n + 1, config: avatar, baseRevision: avatarRevision, source: 'manual' } : o));
          setRetry(null);
          onSaved();
        },
        onError: (error) => {
          if (!isCurrent()) return;
          if (error instanceof ApiError && error.code === 'avatar_conflict') {
            setConflict(config);
            setRetry(null);
            void me.refetch();
          } else if (error instanceof ApiError && error.status === 404 && proposalId) {
            // Se conserva la base y las piezas para seguir editando a mano tras retirarse la propuesta.
            restart({ config, baseRevision, source: 'manual' });
          } else setRetry(save.pendingInput()?.config ?? null);
        },
        onSettled: () => {
          if (!isCurrent()) return;
          savingAttempt.current = null;
          onFinished?.();
        },
      },
    );
  };

  const canSave = () => live.current === ownerKey && !save.isPending && savingAttempt.current?.ownerKey !== ownerKey;
  const commit = (config: AvatarConfig) => {
    if (mine && mine.baseRevision >= 0 && !conflict && canSave()) publish({ ...mine, config });
  };

  /** La persona pide ver lo guardado ahora: el probador lo muestra y su versión queda en «Deshacer». */
  const reviewSaved = async () => {
    if (!mine || !conflict) return;
    const at = ownerKey;
    const draft = conflict;
    setReviewing(null);
    const fresh = await me.refetch();
    if (live.current !== at) return;
    if (!fresh.data) {
      setReviewing('No pude traer tu personaje guardado. Revisa tu conexión y vuelve a intentarlo.');
      return;
    }
    const saved = savedDraft(fresh.data);
    // La propuesta de fotos sigue siendo tuya: se guarda con ella sobre la nueva base.
    save.reset();
    restart({ ...saved, source: mine.source, ...(mine.proposalId ? { proposalId: mine.proposalId } : {}) }, draft);
  };

  return {
    me,
    /** La base congelada, o null mientras carga. */
    draft: mine,
    unsupported: Boolean(mine && mine.baseRevision < 0),
    open: (draft: AvatarDraft) => {
      save.reset();
      restart(draft);
    },
    resetToSaved: () => {
      if (!me.data || save.pendingInput()) return false;
      save.reset(); restart(savedDraft(me.data)); return true;
    },
    save: commit,
    saveDraft: (draft: AvatarDraft, onFinished: () => void) => {
      if (!canSave()) return false;
      const pending = save.pendingInput();
      restart(draft);
      if (pending || draft.baseRevision < 0) {
        onFinished();
        return true;
      }
      save.reset();
      publish(draft, onFinished);
      return true;
    },
    saving: save.isPending,
    /** Guardar choca con un cambio hecho en otro lugar. */
    conflict: Boolean(conflict),
    reviewSaved,
    /** Un guardado que no se pudo confirmar se reintenta igual, sin cambiar la propuesta. */
    retry: retry ? () => commit(retry) : null,
    error: conflict ? reviewing : (blockedMessage ?? save.error?.message ?? null),
  };
}
