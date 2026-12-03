import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { agentTurnRequestSchema, assistantTargetSchema } from '@mundoazul/shared';
import type { AgentTurn } from '../src/agent-runtime/conversation/ports.js';
import { createAgentTools, availableToolGuides, type ToolContext } from '../src/agent-runtime/engine/tools.js';
import { TurnGuides } from '../src/agent-runtime/engine/guides.js';
import { placeOf } from '../src/agent-runtime/engine/place.js';
import { AgentScreenHints, AgentScreenScope } from '../src/agent-runtime/engine/screen-guidance.js';
import { runtimeDefaults } from '../src/agent-runtime/runtime/defaults.js';
import { ASSISTANT_INSTRUCTIONS } from '../src/asistente/assistant-instructions.js';
import { AgentPersonalDomain } from '../src/personalization/agent-domain.js';
import { loadEnv } from '../src/env.js';
import { agentTestDatabase } from './agent-test-db.js';

const configuration = runtimeDefaults(loadEnv({ NODE_ENV: 'test', DATABASE_URL: 'test-only', BETTER_AUTH_URL: 'http://localhost:3100', BETTER_AUTH_SECRET: 'x'.repeat(32) }));
function context(extra: Partial<ToolContext> = {}, guidanceOnly = false) {
  const runtime = { configuration } as ToolContext['runtime'];
  return { runtime, guides: new TurnGuides([], availableToolGuides(runtime, guidanceOnly)), guidanceOnly, emitAction: vi.fn(async () => {}),
    jobs: {}, memory: {}, ...extra } as unknown as ToolContext;
}
const signal = new AbortController().signal;
const tool = (c: ToolContext, name: string) => createAgentTools(c).find(t => t.declaration.name === name);

describe('Acompañarme a pedido del avatar', () => {
  it('se ofrece solo a una app que puede encenderlo, nunca mientras ya acompaña', () => {
    expect(tool(context(), 'acompanar_en_otra_app')).toBeUndefined();
    expect(tool(context({ companion: { ready: true } }, true), 'acompanar_en_otra_app')).toBeUndefined();
    const offered = tool(context({ companion: { ready: true } }), 'acompanar_en_otra_app')!;
    expect(offered.declaration.description).toContain('sin preguntar si está segura');
    expect(JSON.stringify(offered.declaration.parameters)).toContain('YouTube');
  });
  it('pide encenderlo con lo que quiere hacer y dice que aún no está encendido', async () => {
    const c = context({ companion: { ready: true } }), open = tool(c, 'acompanar_en_otra_app')!;
    const call = { id: 'help', name: 'acompanar_en_otra_app', input: { app: 'YouTube', tarea: 'buscar videos de cocina' } };
    const result = String(await open.execute(call, signal));
    expect(result).toContain('Pedí a la app encender Acompañarme para YouTube');
    expect(result).toContain('aún no está encendido');
    await open.afterComplete!(call);
    expect(c.emitAction).toHaveBeenCalledWith('help', { kind: 'companion', goal: 'YouTube: buscar videos de cocina' });
    expect(assistantTargetSchema.parse({ kind: 'companion', goal: 'YouTube: buscar videos de cocina' })).toBeTruthy();
  });
  it('sin el permiso de mostrarse sobre otras apps, dice qué falta para explicarlo en una frase', async () => {
    const open = tool(context({ companion: { ready: false } }), 'acompanar_en_otra_app')!;
    expect(open.declaration.description).toContain('el permiso del celular que falta');
    const result = String(await open.execute({ id: 'help', name: 'acompanar_en_otra_app', input: { app: 'WhatsApp' } }, signal));
    expect(result).toContain('Permitir sobre otras apps');
  });
  it('un argumento inválido se corrige sin efecto y comparte la única apertura del turno', async () => {
    const c = context({ companion: { ready: true } }), tools = createAgentTools(c);
    const open = tools.find(t => t.declaration.name === 'acompanar_en_otra_app')!, visit = tools.find(t => t.declaration.name === 'world_visit')!;
    const bad = { id: 'bad', name: 'acompanar_en_otra_app', input: { app: '<b>YouTube</b>' } };
    expect(await open.execute(bad, signal)).toContain('Puedes corregir la llamada');
    await open.afterComplete!(bad);
    expect(await open.execute({ id: 'extra', name: 'acompanar_en_otra_app', input: { app: 'YouTube', clave: 1 } }, signal)).toContain('No ejecuté');
    expect(c.emitAction).not.toHaveBeenCalled();
    expect(await visit.execute({ id: 'go', name: 'world_visit', input: { islandId: 'mente' } }, signal)).toContain('solicitud');
    expect(await open.execute({ id: 'late', name: 'acompanar_en_otra_app', input: { app: 'YouTube' } }, signal)).toContain('Ya pediste otra apertura');
  });
  it('mientras acompaña, el turno sabe qué pidió hacer en la otra app', () => {
    expect(placeOf('companion:screen', 'companion', 'YouTube: buscar videos de cocina')).toContain('«YouTube: buscar videos de cocina»');
    expect(placeOf('companion:screen', 'companion')).toBe('fuera de la app, con Acompañarme encendido sobre otra aplicación de su celular.');
    expect(placeOf('/mundo', 'app', 'YouTube')).toBe('en la app, en Mis mundos, el mapa de las islas.');
    const base = { text: 'Hola', clientTurnId: randomUUID(), companionGoal: 'WhatsApp: mandar una foto' };
    expect(agentTurnRequestSchema.safeParse({ ...base, surface: 'companion' }).success).toBe(true);
    expect(agentTurnRequestSchema.safeParse({ ...base, surface: 'app' }).success).toBe(false);
  });
});

describe('menos confirmaciones, más ayuda', () => {
  it('navegar se hace enseguida: ni la descripción ni el resultado piden un sí', async () => {
    const c = context(), visit = tool(c, 'world_visit')!;
    expect(visit.declaration.description).toContain('sin preguntar si está segura');
    const result = String(await visit.execute({ id: 'go', name: 'world_visit', input: { islandId: 'mente' } }, signal));
    expect(result).toContain('sin preguntar si quiere ir');
    expect(result).not.toMatch(/pendiente de confirmación|Aún no hay confirmación/);
  });
  it('la salud se explica en general; los límites son diagnóstico, dosis propias y emergencias', () => {
    expect(ASSISTANT_INSTRUCTIONS).not.toContain('No diagnostiques ni des consejo médico');
    expect(ASSISTANT_INSTRUCTIONS).toContain('para qué sirve una medicina y cómo suele tomarse');
    expect(ASSISTANT_INSTRUCTIONS).toContain('lo vea con su médico');
    expect(ASSISTANT_INSTRUCTIONS).toContain('servicios de emergencia');
  });
  it('las misiones se proponen cuando hay ocasión y los avisos se programan sin preguntar', async () => {
    const domain = { notices: true, createNotices: vi.fn(async () => 'Programé aviso-1 y aviso-2.') };
    const c = context({ personal: domain as unknown as ToolContext['personal'], turn: { id: 't' } as AgentTurn, identity: { userId: 'u', sessionId: 's' } });
    expect(tool(c, 'crear_mision')!.declaration.description).toContain('¿Te pongo una misión?');
    expect(tool(c, 'crear_mision_charla')!.declaration.description).toContain('créala apenas diga que sí');
    const notice = tool(c, 'programar_aviso')!;
    expect(notice.declaration.description).toContain('sin preguntar si quiere que le avises');
    expect(notice.declaration.description).toContain('sin diagnósticos ni nombres de medicinas');
    // El texto va como cuerpo del aviso al servicio de avisos de Google: nunca la condición, aunque la persona la nombre.
    expect(notice.declaration.description).toContain('deja fuera enfermedades, condiciones y nombres de medicinas aunque la persona los haya dicho');
    const input = { text: 'Hora de tu medicina 💊', date: '2026-11-14', times: ['08:00', '20:00'], daily: true, open: 'medicinas' };
    expect(await notice.execute({ id: 'n', name: 'programar_aviso', input }, signal)).toBe('Programé aviso-1 y aviso-2.');
    expect(domain.createNotices).toHaveBeenCalledWith({ userId: 'u', sessionId: 's' }, { id: 't' }, 'n',
      { text: 'Hora de tu medicina 💊', date: '2026-11-14', daily: true, open: 'medicinas' }, ['08:00', '20:00']);
  });
});

describe('gustos, molestias y pantalla: actúa sin que se lo pidan dos veces', () => {
  const personal = () => context({ personal: { notices: true } as unknown as ToolContext['personal'], turn: { id: 't' } as AgentTurn,
    identity: { userId: 'u', sessionId: 's' } });
  it('los gustos que cuenta se anotan enseguida; la salud, solo si la pide anotar', () => {
    expect(ASSISTANT_INSTRUCTIONS).toContain('Cuando cuente algo que le gusta o le gustaba');
    expect(ASSISTANT_INSTRUCTIONS).toContain('guárdalo en ese mismo turno con la herramienta de notas, con sus palabras, sin preguntar ni esperar más detalles');
    expect(ASSISTANT_INSTRUCTIONS).not.toContain('su respuesta directa a tu oferta de anotarlo');
    expect(ASSISTANT_INSTRUCTIONS).toContain('anótalos solo si te lo pide o acepta tu oferta; nunca los deduzcas');
    const note = tool(personal(), 'anotar_nota')!.declaration.description, fact = tool(personal(), 'anotar_dato')!.declaration.description;
    expect(note).toContain('aunque no pida anotarlo («me gusta la marinera»');
    expect(note).toContain('Dolores, enfermedades o medicinas solo si pide anotarlos');
    expect(fact).toContain('Otros gustos (música, comidas, su equipo, pasatiempos) van con anotar_nota');
    expect(fact).toContain('Alergias, condiciones y medicinas solo si pide anotarlas o acepta tu oferta');
  });
  it('cada gusto va en su nota, nunca dice que abrió sin la herramienta y explica la pantalla de la app donde está', () => {
    expect(ASSISTANT_INSTRUCTIONS).toContain('aunque lo diga de pasada o lo sume a otro que ya contó');
    expect(tool(personal(), 'anotar_nota')!.declaration.description).toContain('si después suma otro gusto, guárdalo en ese mismo turno con una nota nueva; si cuenta varios a la vez, van todos en una sola nota');
    expect(ASSISTANT_INSTRUCTIONS).toContain('Antes de decir que abriste, guardaste, anotaste, activaste o encargaste algo, usa en ese mismo turno la herramienta ofrecida');
    expect(ASSISTANT_INSTRUCTIONS).toContain('Si pregunta cómo usar la pantalla de MundoAzul donde ya está, explícale esa pantalla en uno o dos pasos cortos');
    expect(tool(context(), 'phone_guide')!.declaration.description).toContain('no sirve para las pantallas de MundoAzul');
    expect(placeOf('/actividad/agenda', 'app')).toBe('en la app, en la actividad «Mi agenda» (Torre del Tiempo); la app la presenta así: «Anota tus citas, cumpleaños y fechas importantes».');
  });
  it('nunca dice que anotó sin la herramienta: anota antes de preguntar la hora de un aviso', () => {
    expect(ASSISTANT_INSTRUCTIONS).toContain('si para un aviso falta la hora, anota primero lo que ya te dijo y luego pregúntala');
    expect(tool(personal(), 'programar_aviso')!.declaration.description).toContain('si además pidió anotarlo, anótalo antes con anotar_nota');
    expect(tool(personal(), 'programar_aviso')!.declaration.description).toContain('Con lo que ya te dijo basta: no pidas el nombre de una medicina ni otros datos para el texto, y pregunta solo la hora si falta');
    // Con frases de ejemplo («Lo anoto…», «Anotado…») el modelo las decía sin llamar a la herramienta.
    expect(ASSISTANT_INSTRUCTIONS).not.toMatch(/«(Lo anoto|Anotado)/u);
  });
  it('«¿cómo hago?» y «¿dónde veo?» se atienden mostrando, y una molestia común termina en moverse', () => {
    expect(ASSISTANT_INSTRUCTIONS).toContain('«¿Cómo hago…?», «¿dónde veo…?» o «¿dónde le aprieto?» también piden ayuda concreta');
    expect(ASSISTANT_INSTRUCTIONS).toContain('Si dice «ya» o «dale», ábrela enseguida');
    expect(ASSISTANT_INSTRUCTIONS).toContain('servicios de emergencia');
    expect(ASSISTANT_INSTRUCTIONS).toContain('Evita pronunciar la palabra de activación «hey»');
    expect(tool(personal(), 'abrir_cuaderno')!.declaration.description).toContain('sin preguntar si quiere que la abras');
    expect(tool(context(), 'activity_open')!.declaration.description).toContain('acepte tu propuesta («ya», «dale»)');
  });
  it('acompañando, responde lo que le dicen, señala solo al pedir ayuda con la guía y la deja si se lo piden', () => {
    const at = { id: 't', userId: 'u', sessionId: 's', ephemeralScreen: true } as unknown as AgentTurn, hints = new AgentScreenHints({ fence: async () => {} });
    const base = { id: randomUUID(), revision: 1, packageName: 'com.whatsapp', windowId: 1, displayId: 0 as const, capturedAt: new Date().toISOString(),
      window: { left: 0, top: 0, right: 1080, bottom: 2400 }, geometry: { widthPx: 1080, heightPx: 2400, rotation: 0, densityDpi: 420, bars: [], keyboard: null, cutout: [] } };
    const controls = new AgentScreenScope({ ...base, validForMs: 15000, nodes: [{ alias: 'elemento-1', label: 'Mensaje', role: 'Button', clickable: true, editable: false,
      bounds: { left: 100, top: 2200, right: 600, bottom: 2300 } }] }, { userId: 'u', sessionId: 's' }, at, hints, () => {});
    const image = new AgentScreenScope({ ...base, validForMs: 30000, nodes: [], image: { mediaType: 'image/jpeg', data: 'AAAA', width: 540, height: 1200 } },
      { userId: 'u', sessionId: 's' }, at, hints, () => {});
    expect(image.instructions()).toContain('señálalo con screen_point');
    expect(image.instructions()).toContain('sin preguntar si quiere que señales: así pide ayuda la gente («¿cómo hago?», «¿dónde le aprieto?», «¿y ahora?»)');
    expect(image.instructions(false)).not.toContain('screen_point');
    expect(controls.instructions()).toContain('señálalo con screen_point en ese mismo turno, sin preguntar si quiere que señales');
    // La imagen llega en cada turno: no es un pedido de ayuda con la pantalla.
    expect(image.instructions()).toContain('que llegue no significa que te pida ayuda con la pantalla');
    expect(image.instructions()).not.toContain('La persona pidió ayuda en la pantalla actual');
    for (const scope of [image, controls]) {
      const text = scope.instructions(), point = scope.tool().declaration.description;
      expect(text).toContain('Atiende su último mensaje. Lo que empieza con «Ya le respondiste esto mirando su pantalla» ya lo atendiste');
      expect(text).toContain('contéstale lo que dijo en pocas palabras, sin señalar ni hablar del paso, y pregúntale en una frase si siguen con la guía o la dejan ahí');
      expect(text).toContain('no vuelvas a señalar, dar pasos ni ofrecerla hasta que te pida ayuda otra vez');
      expect(text).toContain('Todo lo que escribes se le dice en voz alta: háblale solo a ella, sin contar qué te dijo ni qué vas a responder');
      expect(point).toContain('no la uses si te dice otra cosa o pidió dejar la guía');
      expect(point).not.toContain('sin esperar que te lo pida');
      // Conducta general, sin frases de ejemplo del caso real: esas van solo en los escenarios de prueba.
      expect(`${text}\n${point}`).not.toMatch(/escuchas|1,? 2,? 3|qué hora/u);
    }
  });
});

const database = agentTestDatabase();
const ana = { userId: 'behavior-ana', sessionId: 'behavior-ana-session' };
describe.runIf(database)('varias horas en un solo aviso, con PostgreSQL real', () => {
  const pool = database?.pool!, domain = new AgentPersonalDomain(pool, { notices: true });
  const turn = { id: randomUUID() } as AgentTurn;
  const tomorrow = () => new Date(Date.now() + 86_400_000 - 5 * 3_600_000).toISOString().slice(0, 10);
  beforeAll(async () => {
    await database!.migrate();
    await pool.query('INSERT INTO public."user"(id,name,email) VALUES($1,$1,$2) ON CONFLICT DO NOTHING', [ana.userId, `${ana.userId}@example.invalid`]);
  });
  beforeEach(async () => {
    await pool.query('DELETE FROM public.avatar_notices WHERE user_id=$1', [ana.userId]);
    await pool.query(`INSERT INTO public.session(id,token,user_id,expires_at) VALUES($1,$1,$2,clock_timestamp()+interval '1 hour')
      ON CONFLICT(id) DO UPDATE SET expires_at=excluded.expires_at`, [ana.sessionId, ana.userId]);
  });
  afterAll(async () => { await pool.end(); });

  it('una medicina de las 8 y de las 20 deja dos avisos diarios, y repetir la llamada no los duplica', async () => {
    const input = { text: 'Hora de tu medicina 💊', date: tomorrow(), daily: true, open: 'medicinas' as const };
    const first = await domain.createNotices(ana, turn, 'meds', input, ['08:00', '20:00', '08:00']);
    expect(first).toMatch(/^Programé aviso-1 cada día a las 08:00.+ Programé aviso-2 cada día a las 20:00/);
    expect(await domain.createNotices(ana, turn, 'meds', input, ['08:00', '20:00']))
      .toBe('Este pedido ya fue atendido: es aviso-1. Este pedido ya fue atendido: es aviso-2.');
    // La primera hora conserva la operación de una llamada de una sola hora.
    expect(await domain.createNotice(ana, turn, 'meds', { ...input, time: '08:00' })).toBe('Este pedido ya fue atendido: es aviso-1.');
    expect((await pool.query('SELECT count(*)::int AS n FROM public.avatar_notices WHERE user_id=$1', [ana.userId])).rows[0].n).toBe(2);
  });
});
