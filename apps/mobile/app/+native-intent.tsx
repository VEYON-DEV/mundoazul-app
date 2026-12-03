import { avisoHref } from '../src/features/navegacion/destinos';

/*
 * Al volver de Google, el enlace mundoazul:///?cookie=… trae la sesión. La guarda el
 * cliente de Better Auth; el enrutador no debe abrir ese enlace como pantalla.
 */
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }): string | null {
  try {
    if (/[?&]cookie=/.test(path)) return initial ? '/' : null;
    const local = /^[a-z][a-z0-9+.-]*:\/\//i.test(path) ? new URL(path) : null;
    const relative = local ? local.pathname + local.search : path;
    if (/^\/?(?:mundo|avance|yo|cuaderno)(?:\?|$)/.test(relative)) {
      const target = avisoHref(relative.startsWith('/') ? relative : `/${relative}`);
      if (typeof target === 'string') return target;
      if (target) return `${target.pathname}?${new URLSearchParams(target.params)}`;
    }
    return path;
  } catch {
    return initial ? '/' : null;
  }
}
