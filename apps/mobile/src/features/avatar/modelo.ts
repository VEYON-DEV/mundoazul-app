import { useState } from 'react';
import { useSceneMusic } from '../../lib/music/use-scene-music';
import { success } from '../../lib/feedback';
import { volver } from '../navegacion/modelo';
import { type AvatarDraft, useAvatarEditing } from './use-avatar-editing';

export function useRopaModelo() {
  const [photos, setPhotos] = useState(false);
  const [burst, setBurst] = useState(0);
  const editing = useAvatarEditing(true, () => {
    success();
    setBurst((b) => b + 1);
  });
  const { me, draft } = editing;
  useSceneMusic('ciudad', !photos);
  return {
    editing, draft, photos, burst, volver,
    consented: me.data?.consents.fotos?.accepted === true && !me.data.consents.fotos.outdated,
    error: me.error?.message ?? null,
    volverDeFotos: () => setPhotos(false),
    descartarFotos: () => {
      if (!editing.resetToSaved()) return false;
      setPhotos(false);
      return true;
    },
    usarFotos: (next: AvatarDraft) => {
      editing.open(next);
      setPhotos(false);
    },
    guardarFotos: (next: AvatarDraft) => editing.saveDraft(next, () => setPhotos(false)),
    abrirFotos: draft && !editing.unsupported && !editing.retry && !editing.saving ? (config: NonNullable<typeof draft>['config']) => {
      editing.open({ ...draft, config });
      setPhotos(true);
    } : undefined,
    guardar: editing.save,
  };
}
export type RopaProps = ReturnType<typeof useRopaModelo>;
