import { Readable } from 'node:stream';
import { Body, Controller, HttpCode, Inject, Optional, Post, Req, Res, StreamableFile, UseGuards } from '@nestjs/common';
import { assistantRequestSchema } from '@mundoazul/shared';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { AuthSession } from '../auth/auth.js';
import { CurrentSession, SessionGuard } from '../auth/session.guard.js';
import { parseBody } from '../validation.js';
import { AsistenteService } from './asistente.service.js';
import { agentHttpFailure, publicAgentFailure } from '../agent-runtime/http/errors.js';
import { AGENT_COMPONENTS, type AgentRuntimeComponents } from '../agent-runtime/composition.js';

const askSchema = z.object({ text: z.string().trim().min(1).max(500) });

@Controller('asistente')
@UseGuards(SessionGuard)
export class AsistenteController {
  constructor(@Inject(AsistenteService) private readonly asistente: AsistenteService,
    @Optional() @Inject(AGENT_COMPONENTS) private readonly agent?: AgentRuntimeComponents) {}

  @Post()
  @HttpCode(200)
  async ask(@CurrentSession() s: AuthSession, @Body() body: unknown,
    @Req() request: FastifyRequest, @Res({ passthrough: true }) response: FastifyReply) {
    const text = parseBody(askSchema, body).text;
    if (!this.agent) return this.asistente.answer(s.user.id, text);
    const abort = new AbortController(), disconnect = () => abort.abort();
    response.raw.once('close', disconnect);
    if (request.raw.aborted || response.raw.destroyed) abort.abort();
    response.header('cache-control', 'private, no-store');
    try {
      let reply = '', activityId: string | null = null;
      for await (const event of this.agent.engine.streamLegacy({ userId: s.user.id, sessionId: s.session.id }, { text, history: [] }, abort.signal)) {
        if (event.type === 'text') reply += event.delta;
        if (event.type === 'action' && event.target.kind === 'activity') activityId = event.target.activityId;
      }
      return { reply, activityId };
    } catch (error) { return agentHttpFailure(error); }
    finally { response.raw.removeListener('close', disconnect); }
  }

  @Post('stream')
  @HttpCode(200)
  stream(@CurrentSession() s: AuthSession, @Body() body: unknown, @Req() request: FastifyRequest, @Res({ passthrough: true }) reply: FastifyReply) {
    const input = parseBody(assistantRequestSchema, body);
    const controller = new AbortController();
    const disconnect = () => controller.abort();
    reply.raw.once('close', disconnect);
    if (request.raw.aborted || reply.raw.destroyed) controller.abort();
    const events = this.agent ? this.agent.engine.streamLegacy({ userId: s.user.id, sessionId: s.session.id }, input, controller.signal)
      : this.asistente.stream(s.user.id, input, controller.signal);
    const frames = Readable.from((async function* () {
      try {
        for await (const event of events) yield `data: ${JSON.stringify(event)}\n\n`;
      } catch (error) {
        if (!controller.signal.aborted) {
          const message = publicAgentFailure(error);
          yield `data: ${JSON.stringify({ type: 'error', message })}\n\n`;
        }
      } finally {
        controller.abort();
        reply.raw.removeListener('close', disconnect);
      }
    })());
    reply.headers({ 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'private, no-store', 'x-accel-buffering': 'no' });
    return new StreamableFile(frames, { type: 'text/event-stream; charset=utf-8' });
  }
}
