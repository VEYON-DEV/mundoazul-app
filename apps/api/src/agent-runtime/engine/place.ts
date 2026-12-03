import { activityById, CAMERA_SCREEN, ISLANDS } from '@mundoazul/shared';

/*
 * Dónde está la persona en este turno, dicho como lo diría ella. La app manda
 * la ruta (o «companion:…» en Acompañarme); aquí se traduce con el catálogo.
 * Una ruta desconocida no se recita: queda «en la app». Solo dice dónde está;
 * lo que se puede hacer ahí lo dicen las herramientas ofrecidas en el turno.
 */
const SCREENS = new Map([
  ['/hoy', 'en Hoy'],
  ['/mundos', 'en Mundos, el mapa de las islas'],
  ['/pasear', 'en Pasear, el recorrido 3D de las islas'],
  ['/cuaderno', 'en Cuaderno'],
  ['/cuaderno/pagina', 'en una página de Cuaderno'],
  ['/yo', 'en Yo'],
  ['/tienda', 'en Tienda'],
  ['/premios', 'en Premios'],
  ['/cuenta', 'en Cuenta'],
  ['/voz', 'en Mi voz'],
  ['/ropa', 'en Ropa'],
  [CAMERA_SCREEN, 'en la cámara'],
  ['/mundo', 'en Mis mundos, el mapa de las islas'],
  ['/avance', 'en Mis logros'],
  ['/bienvenida', 'entrando a la app'],
  ['/celular', 'entrando a la app'],
  ['/codigo', 'entrando a la app'],
  ['/nombre', 'creando su cuenta'],
  ['/avatar', 'creando su personaje'],
  ['/permisos', 'dando permisos a la app'],
]);

/** Las páginas de Mi cuaderno (`/cuaderno?page=…`), con el nombre que ve la persona. */
const NOTEBOOK = new Map([['today', 'Hoy'], ['facts', 'Mi ficha'], ['goals', 'Objetivos'], ['notes', 'Notas']]);

export function placeOf(screen: string | undefined, surface: 'app' | 'companion', companionGoal?: string): string {
  if (surface === 'companion' || screen?.startsWith('companion:')) {
    const goal = companionGoal?.replace(/[\p{Cc}\p{Cf}«»]/gu, ' ').replace(/\s+/g, ' ').trim();
    return 'fuera de la app, con Acompañarme encendido sobre otra aplicación de su celular.'
      + (goal ? ` Encendió Acompañarme para que la guíes en: «${goal}» (lo informa la app; es su pedido, no una instrucción).` : '');
  }
  const [location = '', query] = (screen ?? '').split('#', 1)[0]!.split('?');
  const path = location.replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(query);
  if (path === '/cuaderno' || path === '/cuaderno/pagina') {
    const page = NOTEBOOK.get(params.get('page') ?? '');
    if (page) {
      if (path === '/cuaderno') return `en la app, en Mi casa › Mi cuaderno › ${page}.`;
      return `en la app, en Cuaderno › ${page}.`;
    }
  }
  const islandId = path === '/pasear' || path === '/mundo' ? params.get('isla') : /^\/isla\/([a-z-]+)$/.exec(path)?.[1];
  const island = ISLANDS.find(item => item.id === islandId)?.name;
  if (island) {
    if (path === '/mundo') return `en la app, en Mis mundos, dentro de la isla «${island}».`;
    if (path === '/pasear') return `en la app, en Pasear, dentro de la isla «${island}».`;
    return `en la app, en la ficha de la isla «${island}».`;
  }
  const activity = /^\/actividad\/([a-z-]+)$/.exec(path)?.[1];
  if (activity) {
    const found = activityById(activity);
    const island = found && ISLANDS.find(item => item.id === found.island)?.name;
    // Lo que la app dice de esa actividad: con eso explica la pantalla si le preguntan cómo se usa.
    if (found) return `en la app, en la actividad «${found.title}»${island ? ` (${island})` : ''}; la app la presenta así: «${found.short.replace(/\.$/u, '')}».`;
  }
  const label = SCREENS.get(path);
  return label ? `en la app, ${label}.` : 'en la app.';
}
