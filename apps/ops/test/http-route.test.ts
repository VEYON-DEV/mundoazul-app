import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { apiError } from '../src/api/http';
import { parseRoute, routeSearch } from '../src/app/route-url';
import { LOGO_SHA256 } from '../src/ui/icons/glyphs.generated';

describe('errores de la API', () => {
  it('distingue sesión, permiso, conflicto y ruta no portada', () => {
    expect(apiError(401, { code: 'unauthorized', message: 'Inicia sesión.' }).kind).toBe('unauthorized');
    expect(apiError(403, { code: 'forbidden', message: 'x' }).kind).toBe('forbidden');
    expect(apiError(404, { code: 'not_found', message: 'x' }).kind).toBe('not_found');
    expect(apiError(404, null).kind).toBe('not_ported');
    expect(apiError(501, null).kind).toBe('not_ported');
    expect(apiError(503, null).kind).toBe('unavailable');
  });

  it('conserva la revisión vigente de un 409', () => {
    const error = apiError(409, { code: 'conflict', message: 'Otra sesión guardó.', current: { revision: 7, digest: 'f'.repeat(64) } });
    expect(error.kind).toBe('conflict');
    expect(error.current).toEqual({ revision: 7, digest: 'f'.repeat(64) });
    expect(error.message).toBe('Otra sesión guardó.');
  });

  it('usa un mensaje propio cuando el cuerpo no trae uno', () => {
    expect(apiError(0, null).message).toBe('No hay conexión con el servidor.');
  });
});

describe('estado en la URL', () => {
  it('ida y vuelta de persona, turno fijado y diálogo', () => {
    const route = parseRoute('?persona=u-1&turno=t-9&ver=actividad&item=a-2');
    expect(route).toEqual({ vista: 'conversaciones', persona: 'u-1', turno: 't-9', ver: 'actividad', item: 'a-2', desde: null });
    expect(routeSearch(route)).toBe('?persona=u-1&turno=t-9&ver=actividad&item=a-2');
  });

  it('ignora vistas desconocidas y valores vacíos', () => {
    expect(parseRoute('?vista=otra&persona=').vista).toBe('conversaciones');
    expect(parseRoute('?vista=agente&ver=historial')).toMatchObject({ vista: 'agente', persona: null, ver: 'historial' });
    expect(routeSearch(parseRoute(''))).toBe('');
  });
});

describe('marca', () => {
  it('el logo copiado es idéntico al de la app móvil', () => {
    const mobile = readFileSync(new URL('../../mobile/assets/brand/logo-lockup.svg', import.meta.url));
    const ops = readFileSync(new URL('../src/assets/brand/logo-lockup.svg', import.meta.url));
    const sha = (data: Buffer) => createHash('sha256').update(data).digest('hex');
    expect(sha(ops)).toBe(sha(mobile));
    expect(sha(ops)).toBe(LOGO_SHA256);
  });
});
