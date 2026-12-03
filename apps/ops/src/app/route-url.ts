// Estado de navegación en la URL: recargar reabre lo mismo y Atrás cierra el diálogo abierto.
export type View = 'conversaciones' | 'agente';
export interface Route {
  vista: View;
  persona: string | null;
  /** Turno fijado; sin valor se sigue el último turno. */
  turno: string | null;
  /** Diálogo abierto (uno solo). */
  ver: string | null;
  /** Elemento elegido dentro de un diálogo maestro-detalle. */
  item: string | null;
  /** Diálogo desde el que se llegó, para volver dentro del mismo diálogo. */
  desde: string | null;
}

const KEYS = ['persona', 'turno', 'ver', 'item', 'desde'] as const;

export function parseRoute(search: string): Route {
  const params = new URLSearchParams(search);
  const read = (name: string) => {
    const value = params.get(name)?.trim();
    return value ? value.slice(0, 200) : null;
  };
  return { vista: params.get('vista') === 'agente' ? 'agente' : 'conversaciones',
    persona: read('persona'), turno: read('turno'), ver: read('ver'), item: read('item'), desde: read('desde') };
}

export function routeSearch(route: Route): string {
  const params = new URLSearchParams();
  if (route.vista !== 'conversaciones') params.set('vista', route.vista);
  for (const key of KEYS) { const value = route[key]; if (value) params.set(key, value); }
  const search = params.toString();
  return search ? `?${search}` : '';
}
