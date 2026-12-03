import { describe, expect, it } from 'vitest';
import { prepareTurnContext } from '../src/agent-runtime/engine/turn-context.js';
import { placeOf } from '../src/agent-runtime/engine/place.js';
import { runtimeDefaults } from '../src/agent-runtime/runtime/defaults.js';
import { loadEnv } from '../src/env.js';

const occurredAt = '2026-10-29T06:00:00.000Z';
const runtime = { digest: 'a'.repeat(64), revision: 1, updated_at: occurredAt, configuration: runtimeDefaults(loadEnv({
  NODE_ENV: 'test', DATABASE_URL: 'unused', BETTER_AUTH_URL: 'http://localhost:3100', BETTER_AUTH_SECRET: 'x'.repeat(32),
})) };
function context(): Parameters<typeof prepareTurnContext>[0] {
  return { root: { id: 'root', contextEpoch: 1, generation: 3, timeZone: 'America/Lima' },
    checkpoint: { summary: null, revision: 0, throughCursor: 0 }, groups: [], memories: [], truncated: false,
    messages: [
      { role: 'user', content: 'Terminó la preparación.', sourceEventId: 'event', sourceCursor: 1, occurredAt, provenance: 'server_event' },
      { role: 'user', content: 'Una pregunta antes.', sourceTurnId: 'voice', sourceCursor: 2, occurredAt, provenance: 'user_speech' },
      { role: 'assistant', content: 'Te escucho.', sourceTurnId: 'voice', sourceCursor: 2, occurredAt, provenance: 'assistant' },
      { role: 'user', content: 'Se retomó la preparación.', sourceTurnId: 'internal', sourceCursor: 3, occurredAt, provenance: 'server_event' },
      { role: 'assistant', content: 'Ya está lista.', sourceTurnId: 'internal', sourceCursor: 3, occurredAt, provenance: 'assistant' },
    ] };
}
const history = [{ activity_id: 'tool', turn_id: 'internal', source_event_id: 'event', step: 0,
  call: { id: 'call', name: 'consultar_trabajos', input: {} }, result: 'Listo.' }];

describe('internal tool history chronology', () => {
  it('anchors to the reentry itself after intervening voice, before falling back to its source event', () => {
    expect(prepareTurnContext(context(), history, runtime, occurredAt, '').history[0]?.afterMessage).toBe(3);
  });
  it('retains the source-event fallback when an older context has no own turn marker', () => {
    const source = context(); source.messages.splice(3);
    expect(prepareTurnContext(source, history, runtime, occurredAt, '').history[0]?.afterMessage).toBe(0);
  });
});

describe('dónde está la persona y qué hora es', () => {
  it('el contexto del turno dice la hora local y el lugar, sin pasarlo al historial', () => {
    const prepared = prepareTurnContext(context(), [], runtime, occurredAt, '', '', placeOf('/actividad/terapia', 'app'));
    expect(prepared.context).toContain('Ahora: jue 29 oct 2026 01:00 (America/Lima).');
    expect(prepared.context).toContain('Dónde está: en la app, en la actividad «Mi prueba física» (Valle del Movimiento); la app la presenta así: «Tres pruebas cortas para encontrar tu letra».');
    expect(prepared.messages.map(message => message.content).join('\n')).not.toContain('Dónde está');
  });
  it('las instrucciones no cambian con la hora, el lugar ni los datos, para releerse del caché', () => {
    const before = prepareTurnContext(context(), [], runtime, occurredAt, 'Pendiente: caminar.', 'Bienvenida.', placeOf('/actividad/terapia', 'app'));
    const after = prepareTurnContext(context(), [], runtime, '2026-10-29T09:41:00.000Z', 'Sin pendientes.', '', placeOf('/cuaderno', 'app'));
    expect(after.instructions).toBe(before.instructions);
    expect(after.context).not.toBe(before.context);
    expect(before.context).toContain('Pendiente: caminar.');expect(before.context).toContain('Bienvenida.');
  });
  it('traduce cada pantalla a palabras y no recita rutas desconocidas', () => {
    expect(placeOf('/cuaderno?page=goals', 'app')).toBe('en la app, en Mi casa › Mi cuaderno › Objetivos.');
    expect(placeOf('/cuaderno?page=facts', 'app')).toBe('en la app, en Mi casa › Mi cuaderno › Mi ficha.');
    expect(placeOf('/cuaderno?page=constructor', 'app')).toBe('en la app, en Cuaderno.');
    expect(placeOf('/mundo?isla=mente', 'app')).toBe('en la app, en Mis mundos, dentro de la isla «Bosque de la Mente».');
    expect(placeOf('/mundo?isla=constructor', 'app')).toBe('en la app, en Mis mundos, el mapa de las islas.');
    expect(placeOf('/mundo', 'app')).toBe('en la app, en Mis mundos, el mapa de las islas.');
    expect(placeOf('/avance', 'app')).toBe('en la app, en Mis logros.');
    expect(placeOf('/actividad/no-existe', 'app')).toBe('en la app.');
    expect(placeOf('/algo/raro', 'app')).toBe('en la app.');
    expect(placeOf(undefined, 'app')).toBe('en la app.');
    expect(placeOf('companion:screen', 'companion')).toBe('fuera de la app, con Acompañarme encendido sobre otra aplicación de su celular.');
    expect(placeOf('/yo', 'companion')).toMatch(/^fuera de la app/);
  });
  it.each([
    ['/hoy', 'en Hoy'],
    ['/mundos', 'en Mundos, el mapa de las islas'],
    ['/isla/mente', 'en la ficha de la isla «Bosque de la Mente»'],
    ['/pasear', 'en Pasear, el recorrido 3D de las islas'],
    ['/pasear?isla=mente', 'en Pasear, dentro de la isla «Bosque de la Mente»'],
    ['/cuaderno', 'en Cuaderno'],
    ['/cuaderno/pagina?page=goals', 'en Cuaderno › Objetivos'],
    ['/cuaderno/pagina?page=otra', 'en una página de Cuaderno'],
    ['/yo', 'en Yo'],
    ['/tienda', 'en Tienda'],
    ['/premios', 'en Premios'],
    ['/cuenta', 'en Cuenta'],
    ['/voz', 'en Mi voz'],
    ['/ropa', 'en Ropa'],
  ])('describe la pantalla actual %s', (route, place) => {
    expect(placeOf(route, 'app')).toBe(`en la app, ${place}.`);
  });
  it('evita afirmar que conoce una isla o una ruta ajena al catálogo', () => {
    expect(placeOf('/isla/no-existe', 'app')).toBe('en la app.');
    expect(placeOf('/pasear?isla=no-existe', 'app')).toBe('en la app, en Pasear, el recorrido 3D de las islas.');
  });
});
