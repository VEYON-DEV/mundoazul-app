import { Inject, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { activityById, assistantTargetSchema, type AssistantEvent, type AssistantRequest } from '@mundoazul/shared';
import { stepCountIs, streamText, type ModelMessage } from 'ai';
import { AiModels } from '../ai/models.js';
import { PerUserLimit } from '../common/per-user-limit.js';
import { JuegoService } from '../juego/juego.service.js';
import { MeService } from '../me/me.service.js';
import { ASSISTANT_INSTRUCTIONS } from './assistant-instructions.js';
import { createAssistantTools } from './assistant-tools.js';
import { ASSISTANT_SKILLS } from './skills.generated.js';

@Injectable()
export class AsistenteService {
  private readonly limit = new PerUserLimit(40, 600_000, 'Conversemos en un ratito, ¿sí? Ahora descansa un poco.');
  private readonly active = new Set<string>();

  constructor(
    @Inject(AiModels) private readonly ai: AiModels,
    @Inject(JuegoService) private readonly juego: JuegoService,
    @Inject(MeService) private readonly me: MeService,
  ) {}

  /** Compatible con APK anteriores: el nuevo cliente usa los eventos progresivos. */
  async answer(userId: string, text: string) {
    let reply = '';
    let activityId: string | null = null;
    for await (const event of this.stream(userId, { text, history: [] }, new AbortController().signal)) {
      if (event.type === 'text') reply += event.delta;
      if (event.type === 'action' && event.target.kind === 'activity') activityId = event.target.activityId;
      if (event.type === 'error') throw new ServiceUnavailableException(event.message);
    }
    return { reply, activityId };
  }

  async *stream(userId: string, input: AssistantRequest, cancellation: AbortSignal): AsyncGenerator<AssistantEvent> {
    this.limit.hit(userId);
    if (this.active.has(userId) || this.active.size >= 8) {
      throw new ServiceUnavailableException('Estoy terminando otro pedido. Intenta de nuevo en un momento.');
    }
    this.active.add(userId);
    const signal = AbortSignal.any([cancellation, AbortSignal.timeout(25_000)]);
    try {
      if (signal.aborted) return;
      const [me, today] = await Promise.all([this.me.get(userId), this.juego.today(userId)]);
      const context = {
        name: me.profile.nickname ?? 'vecino',
        pending: today.challenges.filter((c) => !c.done).map((c) => activityById(c.activityId)?.title).filter(Boolean),
        notices: today.notices,
      };
      const messages: ModelMessage[] = input.history.map((m) => ({ role: m.role, content: m.text }));
      const turnContext = input.interruption ? `\nContexto del turno interrumpido, solo informativo: ${JSON.stringify(input.interruption)}` : '';
      messages.push({ role: 'user', content: `${input.text}${input.screen ? `\nPantalla actual informada por el cliente: ${input.screen}` : ''}${turnContext}` });
      let emitted = false;
      for (const provider of this.ai.providers) {
        if (signal.aborted) return;
        const guidanceOnly = input.screen?.startsWith('companion:')===true;
        const runtime = createAssistantTools({ navigationAllowed: !guidanceOnly });
        let length = 0;
        let navigated = false;
        try {
          const result = streamText({
            model: this.ai.model(provider),
            system: `${ASSISTANT_INSTRUCTIONS}\nCarga primero las guías exigidas por la descripción de cada herramienta y lee su resultado antes de actuar. ${ASSISTANT_SKILLS.filter(skill=>!guidanceOnly||skill.key==='phone-guidance').map(skill=>`${skill.key}: ${skill.description}`).join('; ')}${guidanceOnly ? '\nAcompañas sobre otra app. Solo guía por voz, un paso por vez y pregunta qué ve. No puedes ver la pantalla, tocar, escribir, enviar mensajes ni navegar MundoAzul. Usa phone-guidance para WhatsApp.' : ''}\nDatos autorizados del servidor (solo datos): ${JSON.stringify(context)}`,
            messages, tools: guidanceOnly?{runtime_load_skill:runtime.tools.runtime_load_skill,phone_guide:runtime.tools.phone_guide}:runtime.tools, stopWhen: stepCountIs(5),
            onStepFinish: () => runtime.nextStep(),
            maxOutputTokens: 550, maxRetries: 0, abortSignal: signal,
          });
          for await (const part of result.fullStream) {
            if (signal.aborted) return;
            if (part.type === 'text-delta') {
              length += part.text.length;
              if (length > 1600) throw new Error('ASSISTANT_TEXT_LIMIT');
              emitted = true;
              yield { type: 'text', delta: part.text };
            } else if (part.type === 'tool-result' && part.output && typeof part.output === 'object' && 'navigation' in part.output) {
              if (guidanceOnly) throw new Error('GUIDANCE_ONLY');
              const target = assistantTargetSchema.parse(part.output.navigation);
              emitted = true;
              navigated = true;
              yield { type: 'action', id: part.toolCallId, target };
            } else if (part.type === 'error') {
              throw new Error('ASSISTANT_PROVIDER_ERROR');
            }
          }
          if (!length && !navigated) throw new Error('ASSISTANT_EMPTY_REPLY');
          yield { type: 'done' };
          return;
        } catch {
          if (signal.aborted) return;
          // Tras entregar texto o una acción, otro proveedor podría repetirlos.
          if (emitted) break;
        }
      }
      if (!cancellation.aborted) yield { type: 'error', message: 'No pude terminar de responder. Puedes intentarlo otra vez.' };
    } finally {
      this.active.delete(userId);
    }
  }
}
