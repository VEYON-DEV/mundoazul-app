import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { agentEventSchema, agentTurnRequestSchema, type AppOpenEvent, type ScreenObservation } from '@mundoazul/shared';
import type { AgentTurn } from '../src/agent-runtime/conversation/ports.js';
import { AgentAppOpens, appOpenResult, appOpenTool } from '../src/agent-runtime/engine/app-launch.js';
import { createAgentTools, availableToolGuides, type ToolContext } from '../src/agent-runtime/engine/tools.js';
import { TurnGuides } from '../src/agent-runtime/engine/guides.js';
import { AgentScreenHints, AgentScreenScope } from '../src/agent-runtime/engine/screen-guidance.js';
import { runtimeDefaults } from '../src/agent-runtime/runtime/defaults.js';
import { loadEnv } from '../src/env.js';

const configuration = runtimeDefaults(loadEnv({ NODE_ENV: 'test', DATABASE_URL: 'test-only', BETTER_AUTH_URL: 'http://localhost:3100', BETTER_AUTH_SECRET: 'x'.repeat(32) }));
const person = { userId: 'app-user', sessionId: 'app-session' };
const turn = { id: randomUUID(), userId: person.userId, sessionId: person.sessionId, conversationId: randomUUID(), contextEpoch: 1, generation: 1,
  sourceCursor: 1, status: 'active', created: true, occurredAt: new Date().toISOString(), interruptedTurnId: null } as AgentTurn;
const signal = new AbortController().signal;
const bytes = readFileSync(new URL('./fixtures/screen-vision.jpg', import.meta.url));
function observation(): ScreenObservation {
  return { id: randomUUID(), revision: 1, packageName: 'com.android.vending', windowId: 8, displayId: 0, window: { left: 0, top: 0, right: 1080, bottom: 2400 },
    geometry: { widthPx: 1080, heightPx: 2400, rotation: 0, densityDpi: 420, bars: [], keyboard: null, cutout: [] }, capturedAt: new Date().toISOString(),
    validForMs: 30000, nodes: [], image: { mediaType: 'image/jpeg', data: bytes.toString('base64'), width: 108, height: 240 } };
}
function context(extra: Partial<ToolContext>, guidanceOnly: boolean) {
  const runtime = { configuration } as ToolContext['runtime'];
  return { runtime, guides: new TurnGuides([], availableToolGuides(runtime, guidanceOnly)), guidanceOnly, emitAction: vi.fn(async () => {}),
    jobs: {}, memory: {}, identity: person, turn, ...extra } as unknown as ToolContext;
}
const names = (c: ToolContext) => createAgentTools(c).map(t => t.declaration.name);

describe('abrir_app: el acompañante abre la app que la persona nombra', () => {
  it('solo se ofrece acompañando y si el celular declaró que puede abrir apps', () => {
    const opens = new AgentAppOpens({ fence: async () => {} }), open = appOpenTool(person, turn, opens, () => {});
    expect(names(context({ openApp: open }, true))).toContain('abrir_app');
    expect(names(context({}, true))).not.toContain('abrir_app');
    expect(names(context({ openApp: open }, false))).not.toContain('abrir_app');
    // Con la imagen de la pantalla: abrir y señalar, nada más.
    const screen = new AgentScreenScope(observation(), person, { ...turn, ephemeralScreen: true } as AgentTurn, new AgentScreenHints({ fence: async () => {} }), () => {});
    expect(names(context({ openApp: open, screen }, true)).sort()).toEqual(['abrir_app', 'screen_point']);
    expect(screen.instructions(true, true)).toContain('ábrela con abrir_app');
    expect(screen.instructions(true, false)).not.toContain('abrir_app');
    expect(screen.instructions(true, true)).toContain('no describas pantallas que aún no ves');
    expect(agentTurnRequestSchema.safeParse({ text: 'abre YouTube', clientTurnId: randomUUID(), surface: 'app', clientCapabilities: { appLaunch: 1 } }).success).toBe(false);
    expect(agentTurnRequestSchema.safeParse({ text: 'abre YouTube', clientTurnId: randomUUID(), surface: 'companion', clientCapabilities: { appLaunch: 1 } }).success).toBe(true);
  });

  it('explica cuándo usarla, sus argumentos con ejemplos y que solo abre', () => {
    const open = appOpenTool(person, turn, new AgentAppOpens({ fence: async () => {} }), () => {});
    expect(open.declaration.description).toContain('en vez de guiarla a buscar el ícono');
    expect(open.declaration.description).toContain('Instalar, Actualizar, Enviar, Pagar');
    expect(open.declaration.parameters).toMatchObject({ additionalProperties: false, required: ['app'] });
    expect(JSON.stringify(open.declaration.parameters)).toContain('YouTube');
    expect(JSON.stringify(open.declaration.parameters)).toContain('Yape');
    expect(open.deadlineMs).toBeGreaterThan(6000);
  });

  it('pide al celular abrirla y devuelve lo que pasó de verdad, con su recibo', async () => {
    const opens = new AgentAppOpens({ fence: async () => {} }), sent: AppOpenEvent[] = [];
    const open = appOpenTool(person, turn, opens, event => sent.push(event));
    const pending = open.execute({ id: 'yt', name: 'abrir_app', input: { app: 'YouTube' } }, signal);
    expect(sent).toEqual([{ type: 'app_open', id: expect.any(String), app: 'YouTube', store: false }]);
    expect(agentEventSchema.parse(sent[0])).toEqual(sent[0]);
    await expect(opens.receipt({ ...person, sessionId: 'otra' }, sent[0]!.id, { status: 'opened', label: 'YouTube', visible: true })).rejects.toThrow();
    await opens.receipt(person, sent[0]!.id, { status: 'opened', label: 'YouTube', visible: true });
    const result = String(await pending);
    expect(result).toContain('Abrí «YouTube» y ya está en su pantalla');
    expect(result).toContain('no sirve para señalar');
  });

  it('no afirma lo que no pudo confirmar y deja elegir sin abrir nada', () => {
    expect(appOpenResult('YouTube', false, { status: 'opened', label: 'YouTube', visible: null })).toContain('no pude confirmar que ya se ve');
    expect(appOpenResult('YouTube', false, null)).toContain('No afirmes que se abrió');
    const missing = appOpenResult('Yape', false, { status: 'not_installed', names: ['Yapa'] });
    expect(missing).toContain('no se abrió nada'); expect(missing).toContain('«Yapa»'); expect(missing).toContain('tienda: true');
    expect(appOpenResult('Yape', true, { status: 'store_search', label: 'Yape', visible: true })).toContain('tú no instalas nada');
    expect(appOpenResult('Mensajes', false, { status: 'ambiguous', names: ['Mensajes'] })).toContain('no abrí ninguna');
    // Los nombres vienen del celular: se citan como dato, sin controles ni comillas que cierren la cita.
    expect(appOpenResult('X', false, { status: 'opened', label: 'Mal»‮o', visible: true })).toContain('«Malo»');
  });

  it('un nombre inválido se corrige sin efecto y abre como mucho dos veces por turno', async () => {
    const opens = new AgentAppOpens({ fence: async () => {} }), emit = vi.fn();
    const open = appOpenTool(person, turn, opens, emit);
    expect(await open.execute({ id: 'bad', name: 'abrir_app', input: { app: '<b>YouTube</b>' } }, signal)).toContain('Puedes corregir la llamada');
    expect(await open.execute({ id: 'extra', name: 'abrir_app', input: { app: 'YouTube', paquete: 'com.google.android.youtube' } }, signal)).toContain('No ejecuté');
    expect(emit).not.toHaveBeenCalled();
    const aborted = new AbortController(); aborted.abort();
    await expect(open.execute({ id: 'a', name: 'abrir_app', input: { app: 'YouTube' } }, aborted.signal)).rejects.toThrow();
    const quick = new AbortController(); setTimeout(() => quick.abort(), 5);
    expect(await open.execute({ id: 'b', name: 'abrir_app', input: { app: 'YouTube', tienda: true } }, quick.signal)).toContain('no confirmó');
    expect(await open.execute({ id: 'c', name: 'abrir_app', input: { app: 'YouTube' } }, signal)).toContain('dos veces');
  });
});
