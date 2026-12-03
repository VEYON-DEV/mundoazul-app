import { Body, Controller, Delete, Get, Head, HttpCode, Inject, Logger, Optional, Param, ParseUUIDPipe, Post, Req, Res, ServiceUnavailableException, StreamableFile, UseGuards, NotFoundException } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { speechRequestSchema } from '@mundoazul/shared';
import type { AuthSession } from '../auth/auth.js';
import { CurrentSession, SessionGuard } from '../auth/session.guard.js';
import { parseBody } from '../validation.js';
import { TtsService } from './tts.service.js';
import { SpeechSessions } from './speech-sessions.js';
import { AGENT_COMPONENTS, type AgentRuntimeComponents } from '../agent-runtime/composition.js';
import { z } from 'zod';
import { agentHttpFailure } from '../agent-runtime/http/errors.js';
import { observeAudioOutput } from './audio-evidence.js';

/** La app parte los textos largos en frases; 400 caracteres son ~25 s de voz. */
const speakSchema = speechRequestSchema.extend({ turnId: z.uuid().optional() });

@Controller('voz')
@UseGuards(SessionGuard)
export class VozController {
  constructor(
    @Inject(TtsService) private readonly tts: TtsService,
    @Inject(SpeechSessions) private readonly sessions: SpeechSessions,
    @Optional() @Inject(AGENT_COMPONENTS) private readonly agent?: AgentRuntimeComponents,
  ) {}

  /** El reproductor nativo hace GET; el texto se entrega previamente por POST. */
  @Post('streams')
  @HttpCode(200)
  async prepare(@CurrentSession() session: AuthSession, @Body() body: unknown) {
    const { text, voice, turnId } = parseBody(speakSchema, body);
    try {
      if (this.agent) {
        const identity = { userId: session.user.id, sessionId: session.session.id };
        const runtime = turnId ? await this.agent.runtime.readPinned(identity, turnId) : await this.agent.runtime.readForTurn(identity);
        this.agent.media.synthesis(identity, runtime, voice, turnId); // Validate without generating or paying for audio.
        return this.sessions.issue(session.user.id, text, voice, { authSessionId: session.session.id, runtime, ...(turnId ? { turnId } : {}) });
      }
      if (!this.tts.streamingAvailable) throw new ServiceUnavailableException('La voz no está disponible ahora.');
      this.tts.resolveVoice(voice);
      return this.sessions.issue(session.user.id, text, voice);
    } catch (error) { return agentHttpFailure(error); }
  }

  @Head('streams/:id/audio.mp3')
  @HttpCode(200)
  head(@CurrentSession() session: AuthSession, @Param('id', new ParseUUIDPipe({ version: '4' })) id: string, @Res({ passthrough: true }) reply: FastifyReply) {
    this.sessions.peek(session.user.id, id);
    this.streamHeaders(reply);
  }

  @Get('streams/:id/audio.mp3')
  async stream(
    @CurrentSession() session: AuthSession,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const started = performance.now();
    const lease = this.sessions.open(session.user.id, id);
    const disconnect = () => lease.abort();
    const cleanup = () => { reply.raw.removeListener('close', disconnect); lease.close(); };
    reply.raw.once('close', disconnect);
    if (request.raw.aborted || reply.raw.destroyed) lease.abort();
    try {
      if (lease.binding && lease.binding.authSessionId !== session.session.id) throw new NotFoundException('Audio no disponible.');
      if (this.agent && lease.binding?.turnId) await this.agent.runtime.readPinned(
        { userId: session.user.id, sessionId: session.session.id }, lease.binding.turnId);
      const configured = this.agent && lease.binding ? this.agent.media.synthesis(
        { userId: session.user.id, sessionId: session.session.id }, lease.binding.runtime, lease.voice, lease.binding.turnId) : undefined;
      let audio = configured ? await this.tts.stream(session.user.id, lease.text, lease.signal, lease.voice, configured)
        : await this.tts.stream(session.user.id, lease.text, lease.signal, lease.voice);
      if (this.agent && lease.binding?.turnId) {
        const turnId = lease.binding.turnId, engine = this.agent.engine;
        audio = observeAudioOutput(audio, lease.signal, started, observation => engine.audioOutput(
          { userId: session.user.id, sessionId: session.session.id }, turnId, observation),
        () => Logger.warn('agent_audio_observation_unavailable'));
      }
      audio.once('close', cleanup);
      this.streamHeaders(reply);
      return new StreamableFile(audio, { type: 'audio/mpeg' });
    } catch (e) {
      cleanup();
      lease.abort();
      return agentHttpFailure(e);
    }
  }

  @Delete('streams/:id')
  @HttpCode(204)
  cancel(@CurrentSession() session: AuthSession, @Param('id', new ParseUUIDPipe({ version: '4' })) id: string) {
    this.sessions.cancel(session.user.id, id);
  }

  private streamHeaders(reply: FastifyReply) {
    reply.headers({ 'content-type': 'audio/mpeg', 'cache-control': 'private, no-store', 'accept-ranges': 'none', 'x-accel-buffering': 'no' });
  }

  /** POST /api/voz {text} → audio/mpeg. */
  @Post()
  @HttpCode(200)
  async speak(@CurrentSession() session: AuthSession, @Body() body: unknown,
    @Req() request: FastifyRequest, @Res({ passthrough: true }) reply: FastifyReply) {
    const { text, voice, turnId } = parseBody(speakSchema, body);
    const abort = new AbortController(), disconnect = () => abort.abort();
    reply.raw.once('close', disconnect);
    if (request.raw.aborted || reply.raw.destroyed) abort.abort();
    reply.header('cache-control', 'private, no-store');
    try {
      let audio: Buffer;
      if (this.agent) {
        const identity = { userId: session.user.id, sessionId: session.session.id };
        const runtime = turnId ? await this.agent.runtime.readPinned(identity, turnId) : await this.agent.runtime.readForTurn(identity);
        const configured = this.agent.media.synthesis(identity, runtime, voice, turnId);
        const signal = AbortSignal.any([abort.signal, AbortSignal.timeout(60000)]);
        const stream = await this.tts.stream(session.user.id, text, signal, voice, configured);
        const chunks: Buffer[] = [];
        for await (const chunk of stream) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array));
        audio = Buffer.concat(chunks);
      } else audio = await this.tts.speak(session.user.id, text, voice);
      return new StreamableFile(audio, { type: 'audio/mpeg', length: audio.length });
    } catch (error) { return agentHttpFailure(error); }
    finally { reply.raw.removeListener('close', disconnect); }
  }
}
