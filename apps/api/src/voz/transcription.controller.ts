import { BadRequestException, Body, Controller, Delete, HttpCode, Inject, Optional, Param, ParseUUIDPipe, Post, Req, Res, ServiceUnavailableException, UseGuards, NotFoundException } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { AuthSession } from '../auth/auth.js';
import { CurrentSession, SessionGuard } from '../auth/session.guard.js';
import type { Env } from '../env.js';
import { ENV } from '../tokens.js';
import { parseBody } from '../validation.js';
import { groqTranscriber, type Transcribe } from './groq-stt.js';
import { TranscriptionSessions } from './transcription-sessions.js';
import { agentHttpFailure } from '../agent-runtime/http/errors.js';
import { AGENT_COMPONENTS, type AgentRuntimeComponents } from '../agent-runtime/composition.js';

const snapshot = z.object({
  audio: z.string().min(4268).max(640_000).regex(/^[A-Za-z0-9+/]*={0,2}$/),
  sequence: z.number().int().min(0).max(3), final: z.boolean(),
}).strict();
export const TRANSCRIBE = Symbol('TRANSCRIBE');
export const transcriptionProvider = { provide: TRANSCRIBE, inject: [ENV], useFactory: (env: Env) => env.GROQ_API_KEY ? groqTranscriber(env.GROQ_API_KEY) : null };

@Controller('voz/transcripciones')
@UseGuards(SessionGuard)
export class TranscriptionController {
  constructor(@Inject(TRANSCRIBE) private readonly transcribe: Transcribe | null,
    @Inject(TranscriptionSessions) private readonly sessions: TranscriptionSessions,
    @Optional() @Inject(AGENT_COMPONENTS) private readonly agent?: AgentRuntimeComponents) {}

  @Post()
  @HttpCode(200)
  async prepare(@CurrentSession() session: AuthSession) {
    try {
      if (this.agent) {
        const runtime = await this.agent.runtime.readForTurn({ userId: session.user.id, sessionId: session.session.id });
        this.agent.media.check(runtime, 'stt');
        return this.sessions.issue(session.user.id, { authSessionId: session.session.id, runtime });
      }
      if (!this.transcribe) throw new ServiceUnavailableException('La transcripción no está disponible ahora.');
      return this.sessions.issue(session.user.id);
    } catch (error) { return agentHttpFailure(error); }
  }

  @Post(':id')
  @HttpCode(200)
  async snapshot(@CurrentSession() session: AuthSession,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string, @Body() body: unknown,
    @Req() request: FastifyRequest, @Res({ passthrough: true }) reply: FastifyReply) {
    const data = parseBody(snapshot, body);
    const pcm = Buffer.from(data.audio, 'base64');
    if (pcm.byteLength < 3200 || pcm.byteLength > 480000 || pcm.byteLength % 2 || pcm.toString('base64') !== data.audio) {
      throw new BadRequestException('El audio no tiene el formato esperado.');
    }
    if (!this.transcribe && !this.agent) throw new ServiceUnavailableException('La transcripción no está disponible ahora.');
    const lease = this.sessions.open(session.user.id, id, data.sequence, data.final);
    const disconnect = () => lease.abort();
    reply.raw.once('close', disconnect);
    if (request.raw.aborted || reply.raw.destroyed) lease.abort();
    reply.header('cache-control', 'private, no-store');
    try {
      if (lease.binding && lease.binding.authSessionId !== session.session.id) throw new NotFoundException('Turno no disponible.');
      const text = this.agent && lease.binding ? await this.agent.media.transcribe(
        { userId: session.user.id, sessionId: session.session.id }, lease.binding.runtime, pcm, lease.signal)
        : await this.transcribe!(pcm, lease.signal);
      lease.signal.throwIfAborted();
      return { text, sequence: data.sequence, final: data.final };
    } catch {
      throw new ServiceUnavailableException('No pude transcribir ahora. Intenta otra vez.');
    } finally { reply.raw.removeListener('close', disconnect); lease.close(); }
  }

  @Delete(':id')
  @HttpCode(204)
  cancel(@CurrentSession() session: AuthSession, @Param('id', new ParseUUIDPipe({ version: '4' })) id: string) {
    this.sessions.cancel(session.user.id, id);
  }
}
