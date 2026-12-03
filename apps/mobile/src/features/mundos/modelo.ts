import { router } from 'expo-router';
import { useWorld } from '../../api/queries';
import { islaHref } from '../navegacion/destinos';
import { useEnergia } from '../navegacion/modelo';
import { listasDeIslas } from './datos';

export function useMundosModelo() {
  const world = useWorld();
  const listas = listasDeIslas(world.data?.islands ?? []);
  return {
    ...useEnergia(),
    ...listas,
    abrir: (id: (typeof listas.islas)[number]['id']) => {
      if (listas.islas.some((isla) => isla.id === id)) router.push(islaHref(id));
    },
    error: world.error?.message ?? null,
  };
}

export type MundosProps = ReturnType<typeof useMundosModelo>;
