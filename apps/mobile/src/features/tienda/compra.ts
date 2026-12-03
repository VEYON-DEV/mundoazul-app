import { SHOP, SHOP_IDS, type ShopItemId } from '@mundoazul/shared';

export type EstadoCompra =
  | { fase: 'lista' }
  | { fase: 'confirmar' | 'comprando'; id: ShopItemId }
  | { fase: 'comprada'; id: ShopItemId; quedan: number }
  | { fase: 'error'; id: ShopItemId; mensaje: string };

export type EventoCompra =
  | { tipo: 'pedir'; id: ShopItemId }
  | { tipo: 'cancelar' | 'confirmar' }
  | { tipo: 'comprada'; id: ShopItemId; quedan: number }
  | { tipo: 'error'; id: ShopItemId; mensaje: string };

export const COMPRA_INICIAL: EstadoCompra = { fase: 'lista' };

export function itemsDeTienda(energia: number, owned: readonly ShopItemId[]) {
  return SHOP_IDS.map((id) => ({
    id, nombre: SHOP[id].name, precio: SHOP[id].price, tuyo: owned.includes(id), faltan: Math.max(0, SHOP[id].price - energia),
  }));
}

export function confirmacionDeCompra(state: EstadoCompra, energia: number) {
  if (state.fase !== 'confirmar' && state.fase !== 'comprando') return null;
  const { name, price } = SHOP[state.id];
  return { id: state.id, nombre: name, precio: price, quedan: Math.max(0, energia - price) };
}

export function cambiarCompra(state: EstadoCompra, event: EventoCompra, energia: number, owned: readonly ShopItemId[]): EstadoCompra {
  const puedeComprar = (id: ShopItemId) => Boolean(SHOP[id]) && !owned.includes(id) && energia >= SHOP[id].price;
  switch (event.tipo) {
    case 'pedir':
      return state.fase !== 'comprando' && puedeComprar(event.id) ? { fase: 'confirmar', id: event.id } : state;
    case 'cancelar':
      return state.fase === 'comprando' ? state : COMPRA_INICIAL;
    case 'confirmar':
      if (state.fase !== 'confirmar') return state;
      return puedeComprar(state.id) ? { fase: 'comprando', id: state.id } : { fase: 'error', id: state.id, mensaje: 'La compra ya no está disponible.' };
    case 'comprada':
    case 'error':
      if (state.fase !== 'comprando' || state.id !== event.id) return state;
      return event.tipo === 'comprada'
        ? { fase: 'comprada', id: event.id, quedan: event.quedan }
        : { fase: 'error', id: event.id, mensaje: event.mensaje };
  }
}
