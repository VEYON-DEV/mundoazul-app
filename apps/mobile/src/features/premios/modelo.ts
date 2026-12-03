import { ISLANDS, SPHERE_NAME } from '@mundoazul/shared';
import { useProgress } from '../../api/game';
import { abrirTienda, volver } from '../navegacion/modelo';

export function usePremiosModelo() {
  const progress = useProgress();
  const p = progress.data;
  const esferas = ISLANDS.filter((isla) => !isla.home).map((isla) => ({
    id: isla.id, nombre: SPHERE_NAME[isla.id], percent: p?.spheres[isla.id]?.percent ?? 0,
    estado: p?.spheres[isla.id]?.state ?? 'dormida',
  }));
  return {
    energia: p?.credits ?? 0, racha: p?.streak ?? 0, esferas,
    misiones: p?.missions ?? [], logros: p?.achievements ?? [],
    error: progress.error?.message ?? null, abrirTienda, volver,
  };
}
export type PremiosProps = ReturnType<typeof usePremiosModelo>;
