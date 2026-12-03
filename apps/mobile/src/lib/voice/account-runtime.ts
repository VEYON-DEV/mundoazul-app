import { router } from 'expo-router';
import { abrirDestino } from '../../features/navegacion/destinos';
import type { AccountEntry } from './account-commands';
import { accountDestination } from './navigation-destinations';

export function openAccountRoom(spot?: AccountEntry): void {
  const destination = accountDestination(spot);
  if (typeof destination === 'string') abrirDestino(router, destination);
  else router.navigate({ ...destination, params: { ...destination.params, visit: String(Date.now()) } });
}
