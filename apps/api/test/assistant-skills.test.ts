import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { createAssistantTools } from '../src/asistente/assistant-tools.js';
import { ASSISTANT_SKILLS } from '../src/asistente/skills.generated.js';

const context = { toolCallId: 'test', messages: [] };

describe('skills bajo demanda del compañero', () => {
  it('fuera de MundoAzul permite guía pero niega todas las navegaciones aun con sus skills', async () => {
    const runtime = createAssistantTools({ navigationAllowed: false });
    for (const skillKey of ['world-navigation', 'movement-companion', 'phone-guidance'] as const) {
      await runtime.tools.runtime_load_skill.execute!({ skillKey }, context);
    }
    runtime.nextStep();
    expect(await runtime.tools.world_visit.execute!({ islandId: 'movimiento' }, context)).toMatchObject({ ok: false, code: 'GUIDANCE_ONLY' });
    expect(await runtime.tools.activity_open.execute!({ activityId: 'rutina' }, context)).toMatchObject({ code: 'GUIDANCE_ONLY' });
    expect(await runtime.tools.screen_open.execute!({ screen: 'yo' }, context)).toMatchObject({ code: 'GUIDANCE_ONLY' });
    expect(await runtime.tools.phone_guide.execute!({ task: 'message' }, context)).toMatchObject({ ok: true });
  });
  it('el artefacto coincide con los Markdown canónicos y su hash', () => {
    const directories = { 'world-navigation': 'navigation', 'movement-companion': 'movement', 'phone-guidance': 'phone-guidance' };
    for (const skill of ASSISTANT_SKILLS) {
      const source = readFileSync(new URL(`../src/asistente/skills/${directories[skill.key]}/v1/SKILL.md`, import.meta.url), 'utf8');
      expect(skill.markdown).toBe(source);
      expect(skill.sha256).toBe(createHash('sha256').update(source).digest('hex'));
    }
  });

  it('rechaza una tool sin guía y rechaza cargarla en el mismo paso', async () => {
    const runtime = createAssistantTools();
    expect(await runtime.tools.world_visit.execute!({ islandId: 'movimiento' }, context)).toMatchObject({ code: 'SKILL_REQUIRED' });
    await runtime.tools.runtime_load_skill.execute!({ skillKey: 'world-navigation' }, context);
    expect(await runtime.tools.world_visit.execute!({ islandId: 'movimiento' }, context)).toMatchObject({ code: 'SKILL_REQUIRED' });
    runtime.nextStep();
    // Recargar la misma versión no invalida una guía que ya se leyó antes.
    await runtime.tools.runtime_load_skill.execute!({ skillKey: 'world-navigation' }, context);
    expect(await runtime.tools.world_visit.execute!({ islandId: 'movimiento' }, context)).toMatchObject({ ok: true, navigation: { kind: 'island', islandId: 'movimiento' } });
    expect(await runtime.tools.world_visit.execute!({ islandId: 'mente' }, context)).toMatchObject({ code: 'ACTION_ALREADY_REQUESTED' });
  });

  it('el asistente anterior no ofrece Mi prueba física: atiende apps que no la traen', () => {
    const schema = createAssistantTools().tools.activity_open.inputSchema as { safeParse(v: unknown): { success: boolean } };
    expect(schema.safeParse({ activityId: 'terapia' }).success).toBe(false);
    expect(schema.safeParse({ activityId: 'rutina' }).success).toBe(true);
  });

  it('una rutina exige su guía de movimiento y respeta las islas dormidas', async () => {
    const runtime = createAssistantTools();
    await runtime.tools.runtime_load_skill.execute!({ skillKey: 'world-navigation' }, context);
    runtime.nextStep();
    expect(await runtime.tools.activity_open.execute!({ activityId: 'rutina' }, context)).toMatchObject({ code: 'SKILL_REQUIRED' });
    expect(await runtime.tools.world_visit.execute!({ islandId: 'autonomia' }, context)).toMatchObject({ code: 'ISLAND_ASLEEP' });
    await runtime.tools.runtime_load_skill.execute!({ skillKey: 'movement-companion' }, context);
    runtime.nextStep();
    expect(await runtime.tools.activity_open.execute!({ activityId: 'rutina' }, context)).toMatchObject({ ok: true });
  });

  it('WhatsApp devuelve orientación y no una acción externa', async () => {
    const runtime = createAssistantTools();
    await runtime.tools.runtime_load_skill.execute!({ skillKey: 'phone-guidance' }, context);
    runtime.nextStep();
    const guide = await runtime.tools.phone_guide.execute!({ task: 'photo' }, context);
    expect(guide).toMatchObject({ ok: true, steps: expect.any(Array) });
    expect(guide).not.toHaveProperty('navigation');
  });
});
