import { SHOP, type ProgressResponse, type ShopItemId } from '@mundoazul/shared';
import { useQueryClient } from '@tanstack/react-query';
import { router, useIsFocused } from 'expo-router';
import { useRef, useState } from 'react';
import { progressKeyFor, useBuy, useProgress } from '../../api/game';
import { useSession } from '../../api/queries';
import { success } from '../../lib/feedback';
import { useVoice } from '../../lib/voice/context';
import { abrirDestino, pasearHref } from '../navegacion/destinos';
import { abrirTienda, volver } from '../navegacion/modelo';
import { cambiarCompra, COMPRA_INICIAL, confirmacionDeCompra, itemsDeTienda, type EstadoCompra, type EventoCompra } from './compra';

export function useTiendaModelo() {
  const focused = useIsFocused();
  const progress = useProgress();
  const client = useQueryClient();
  const { data: auth } = useSession();
  const owner = auth?.session.id;
  const progressKey = progressKeyFor(auth?.user.id, owner);
  const buy = useBuy();
  const { speak } = useVoice();
  const live = useRef({ owner, focused, compra: COMPRA_INICIAL as EstadoCompra, burst: 0 });
  const [state, setState] = useState(live.current);
  if (live.current.owner !== owner) live.current = { owner, focused, compra: COMPRA_INICIAL, burst: 0 };
  live.current.focused = focused;
  const { compra, burst } = state.owner === owner ? state : live.current;

  const dispatch = (event: EventoCompra) => {
    if (!owner || live.current.owner !== owner) return COMPRA_INICIAL;
    const current = client.getQueryData<ProgressResponse>(progressKey);
    const before = live.current;
    const next = cambiarCompra(before.compra, event, current?.credits ?? 0, current?.owned ?? []);
    live.current = { owner, focused: before.focused, compra: next, burst: before.burst + (next !== before.compra && next.fase === 'comprada' ? 1 : 0) };
    setState(live.current);
    return next;
  };
  const confirmar = async () => {
    if (live.current.compra.fase !== 'confirmar') return;
    const next = dispatch({ tipo: 'confirmar' });
    if (next.fase !== 'comprando') return;
    const before = client.getQueryData<ProgressResponse>(progressKey);
    try {
      const { credits } = await buy.mutateAsync(next.id);
      if (live.current.owner !== owner) return;
      client.setQueryData<ProgressResponse>(progressKey, (p) => p && p === before
        ? { ...p, credits, owned: p.owned.includes(next.id) ? p.owned : [...p.owned, next.id] }
        : p);
      dispatch({ tipo: 'comprada', id: next.id, quedan: credits });
      if (live.current.focused) {
        success();
        void speak(`¡Listo! Ya puse ${SHOP[next.id].name.toLowerCase()} en tu ciudad.`);
      }
    } catch (error) {
      dispatch({ tipo: 'error', id: next.id, mensaje: error instanceof Error ? error.message : 'No pude confirmar la compra.' });
    }
  };

  const energia = progress.data?.credits ?? 0;
  return {
    energia,
    items: itemsDeTienda(energia, progress.data?.owned ?? []),
    confirmacion: confirmacionDeCompra(compra, energia),
    compra, burst, error: progress.error?.message ?? null,
    pedir: (id: ShopItemId) => { dispatch({ tipo: 'pedir', id }); },
    confirmar,
    cancelar: () => { dispatch({ tipo: 'cancelar' }); },
    verEnMiCiudad: () => router.navigate(pasearHref('ciudad', 'dentro')),
    abrirTienda,
    abrirPremios: () => abrirDestino(router, '/premios'),
    volver,
  };
}
export type TiendaProps = ReturnType<typeof useTiendaModelo>;
