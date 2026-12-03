import { router } from 'expo-router';
import { useMe } from '../../api/queries';
import { volver } from '../navegacion/modelo';
import { useAccountActions } from './use-account-actions';
import { useAccountRoom } from './use-account-room';

export function useCuentaModelo() {
  const me = useMe();
  const room = useAccountRoom('cuenta');
  const actions = useAccountActions();
  return {
    room, actions, volver,
    profile: { profile: me.data?.profile, failed: me.isError, retry: () => void me.refetch() },
    abrirRopa: () => router.push('/ropa'),
    confirmarBorrado: () => room.select('borrar'),
    cancelarBorrado: () => room.select('datos'),
  };
}
export type CuentaProps = ReturnType<typeof useCuentaModelo>;

export function useVozModelo() {
  return { room: useAccountRoom('voz'), volver };
}
export type VozProps = ReturnType<typeof useVozModelo>;
