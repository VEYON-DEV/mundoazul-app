import { createHash } from 'node:crypto';
import { ACTIVITY_IDS, activityById, ISLANDS, ISLAND_IDS, type AssistantTarget } from '@mundoazul/shared';
import { tool } from 'ai';
import { z } from 'zod';
import { LETTERS_ACTIVITY_GUIDANCE, LETTERS_ISLAND_GUIDANCE } from '../juego/letters-guidance.js';
import { ASSISTANT_SKILLS } from './skills.generated.js';

/** El asistente anterior atiende apps que no traen Mi prueba física: no se la ofrece. */
const LEGACY_ACTIVITIES = ACTIVITY_IDS.filter((id): id is Exclude<typeof id, 'terapia'> => id !== 'terapia');

type SkillKey = (typeof ASSISTANT_SKILLS)[number]['key'];
const skillKeys = ASSISTANT_SKILLS.map((s) => s.key) as [SkillKey, ...SkillKey[]];
const guides = {
  message: ['Abre WhatsApp y elige a la persona.', 'Toca el campo del mensaje y escribe lo que quieres decir.', 'Revisa el destinatario y el texto. Cuando quieras enviarlo, toca Enviar.'],
  photo: ['Abre el chat de la persona en WhatsApp.', 'Busca Adjuntar, normalmente un clip o un signo más, y elige Galería o Fotos.', 'Elige la foto y revisa a quién se la enviarás. Toca Enviar solo cuando estés conforme.'],
  video_call: ['Abre el chat de la persona en WhatsApp.', 'Busca el botón de videollamada, normalmente una cámara en la parte superior.', 'Cuando quieras iniciar la llamada, toca ese botón.'],
} as const;

/** Una carga debe terminar en un paso previo; un batch load+acción no elude la guarda. */
export function createAssistantTools({ navigationAllowed = true }: { navigationAllowed?: boolean } = {}) {
  let step = 0;
  let actionIssued = false;
  const loaded = new Map<SkillKey, number>();
  const requireSkills = (...keys: SkillKey[]) => {
    const missing = keys.filter((key) => !loaded.has(key) || loaded.get(key)! >= step);
    return missing.length ? { ok: false as const, code: 'SKILL_REQUIRED', instruction: `Carga y lee primero: ${missing.join(', ')}. Reintenta en el siguiente paso.` } : null;
  };
  const navigation = (target: AssistantTarget, required: SkillKey[]) => {
    if (!navigationAllowed) return { ok: false as const, code: 'GUIDANCE_ONLY', instruction: 'Estás acompañando sobre otra app. Solo orienta por voz; no navegues MundoAzul ni operes WhatsApp.' };
    const denied = requireSkills(...required);
    if (denied) return denied;
    if (actionIssued) return { ok: false as const, code: 'ACTION_ALREADY_REQUESTED', instruction: 'Ya se solicitó la navegación de este turno. No la repitas.' };
    const island = target.kind === 'island' ? target.islandId : target.kind === 'activity' ? activityById(target.activityId)?.island : null;
    if (island && ISLANDS.find((i) => i.id === island)?.initialState === 'dormida') {
      return { ok: false as const, code: 'ISLAND_ASLEEP', instruction: 'Esta isla todavía está dormida. Ofrece una isla abierta.' };
    }
    actionIssued = true;
    return { ok: true as const, navigation: target, instruction: 'Navegación solicitada. No acredita finalización, ejercicio realizado ni energía.' };
  };
  return {
    nextStep: () => { step += 1; },
    tools: {
      runtime_load_skill: tool({
        description: 'Carga y lee una skill disponible antes de usar herramientas que la exigen.',
        inputSchema: z.object({ skillKey: z.enum(skillKeys.filter(key=>navigationAllowed||key==='phone-guidance') as [SkillKey,...SkillKey[]]).describe('Guía ofrecida: world-navigation para navegación, movement-companion para rutina, phone-guidance para WhatsApp. Usa solo las incluidas en el enum.') }).strict(),
        execute: async ({ skillKey }) => {
          const skill = ASSISTANT_SKILLS.find((s) => s.key === skillKey)!;
          if (createHash('sha256').update(skill.markdown).digest('hex') !== skill.sha256) throw new Error('SKILL_INTEGRITY');
          if (!loaded.has(skillKey)) loaded.set(skillKey, step);
          return { key: skill.key, version: skill.version, markdown: skill.markdown };
        },
      }),
      world_visit: tool({
        description: 'Visita una isla abierta cuando la persona pide ir, por ejemplo al Reino de las Letras. Requiere world-navigation cargada antes. Devuelve el destino solicitado para abrir en la app. ' + LETTERS_ISLAND_GUIDANCE,
        inputSchema: z.object({ islandId: z.enum(ISLAND_IDS).describe(ISLANDS.filter(island=>island.initialState==='abierta').map(island=>`${island.id}: ${island.name}`).join('; ')) }).strict(),
        execute: async ({ islandId }) => navigation({ kind: 'island', islandId }, ['world-navigation']),
      }),
      activity_open: tool({
        description: 'Abre una actividad publicada que la persona quiere hacer. Requiere world-navigation y, para rutina o caminata, movement-companion. Devuelve la solicitud para abrirla en la app. ' + LETTERS_ACTIVITY_GUIDANCE,
        inputSchema: z.object({ activityId: z.enum(LEGACY_ACTIVITIES).describe(LEGACY_ACTIVITIES.map(id=>`${id}: ${activityById(id)!.title}`).join('; ')) }).strict(),
        execute: async ({ activityId }) => navigation({ kind: 'activity', activityId }, activityById(activityId)?.island === 'movimiento' ? ['world-navigation', 'movement-companion'] : ['world-navigation']),
      }),
      screen_open: tool({
        description: 'Abre mundo, avance o yo. Requiere world-navigation cargada antes.',
        inputSchema: z.object({ screen: z.enum(['mundo', 'avance', 'yo']).describe('mundo: mapa; avance: progreso; yo: Mi casa.') }).strict(),
        execute: async ({ screen }) => navigation({ kind: 'screen', screen }, ['world-navigation']),
      }),
      phone_guide: tool({
        description: 'Lee una guía de WhatsApp, sin operar otras apps. Requiere phone-guidance.',
        inputSchema: z.object({ task: z.enum(['message', 'photo', 'video_call']).describe('message: mensaje; photo: foto; video_call: videollamada.') }).strict(),
        execute: async ({ task }) => requireSkills('phone-guidance') ?? { ok: true, steps: guides[task], instruction: 'Da un solo paso y pregunta qué ve. No ves su pantalla ni realizas acciones en WhatsApp.' },
      }),
    },
  };
}
