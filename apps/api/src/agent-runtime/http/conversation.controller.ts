import { Readable } from 'node:stream';
import { BadRequestException, Body, Controller, Get, Header,HttpCode, Inject, Logger, Param, Post, Req, Res, StreamableFile, UseGuards } from '@nestjs/common';
import { agentPlaybackSchema, agentTurnRequestSchema, type AgentEvent } from '@mundoazul/shared';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { AuthSession } from '../../auth/auth.js';
import { CurrentSession, SessionGuard } from '../../auth/session.guard.js';
import { parseBody } from '../../validation.js';
import { AGENT_COMPONENTS, type AgentRuntimeComponents } from '../composition.js';
import { agentHttpFailure, publicAgentFailure } from './errors.js';
import { InvalidTurnPhoto } from '../engine/turn-photo.js';
import { canLookThroughCamera } from '../engine/camera-tool.js';

const identity = (session: AuthSession) => ({ userId: session.user.id, sessionId: session.session.id });
const interruptSchema = z.object({ playback: agentPlaybackSchema.optional() }).strict();
const deliverySchema = z.object({ started: z.boolean().optional(), playback: agentPlaybackSchema.optional() }).strict();

@Controller('agent')
@UseGuards(SessionGuard)
export class AgentConversationController {
  constructor(@Inject(AGENT_COMPONENTS) private readonly agent: AgentRuntimeComponents) {}
  @Get('capabilities') @Header('Cache-Control','private, no-store')
  async capabilities(@CurrentSession() session:AuthSession){
    const base={screenGuidance:1,personalization:this.agent.env.PERSONALIZATION_ENABLED,viewReceipts:1,therapy:1,companionStart:1,appLaunch:1,companionIntro:1,screenStatus:1};
    try {
      const runtime=await this.agent.runtime.readForTurn(identity(session));
      const model=this.agent.models.create(runtime,'conversation');
      return {...base,...(model.images===true?{screenVision:1}:{}),...(canLookThroughCamera(model)?{camera:1}:{})};
    } catch {return base;}
  }
  @Post('screen-hints/:id/receipt') @HttpCode(200) @Header('Cache-Control','private, no-store')
  async screenReceipt(@CurrentSession() session:AuthSession,@Param('id') id:string,@Body() body:unknown){
    try{return await this.agent.engine.screenReceipt(identity(session),id,body);}catch(error){return agentHttpFailure(error);}
  }
  @Post('app-opens/:id/receipt') @HttpCode(200) @Header('Cache-Control','private, no-store')
  async appReceipt(@CurrentSession() session:AuthSession,@Param('id') id:string,@Body() body:unknown){
    try{return await this.agent.engine.appReceipt(identity(session),id,body);}catch(error){return agentHttpFailure(error);}
  }
  @Post('turns') @HttpCode(200)
  stream(@CurrentSession() session: AuthSession, @Body() body: unknown, @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply) {
    const parsed = agentTurnRequestSchema.safeParse(body);
    if (!parsed.success) {
      if (parsed.error.issues.some(issue => issue.path[0] === 'cameraFrame')) {
        Logger.warn('camera.frame_rejected', AgentConversationController.name);
        throw new BadRequestException('Envía desde la cámara habilitada de MundoAzul una sola foto JPEG de hasta 600 KB con su ancho y alto reales.');
      }
      throw new BadRequestException(z.prettifyError(parsed.error));
    }
    try {
      return this.response(signal => this.agent.engine.stream(identity(session), parsed.data, signal), request, reply);
    } catch (error) {
      if (error instanceof InvalidTurnPhoto) {
        Logger.warn('camera.frame_rejected', AgentConversationController.name);
        throw new BadRequestException(error.message);
      }
      throw error;
    }
  }
  @Post('reentry') @HttpCode(200)
  reenter(@CurrentSession() session: AuthSession, @Body() body: unknown, @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply) {
    parseBody(z.object({}).strict(), body);
    return this.response(signal => this.agent.engine.reenter(identity(session), signal), request, reply);
  }
  @Get('events')
  async cards(@CurrentSession() session: AuthSession, @Res({ passthrough: true }) reply: FastifyReply) {
    reply.header('cache-control', 'private, no-store');
    try { return { cards: await this.agent.deliveries.cards(identity(session)) }; } catch (error) { return agentHttpFailure(error); }
  }
  @Get('events/stream')
  watch(@CurrentSession() session: AuthSession, @Req() request: FastifyRequest, @Res({ passthrough: true }) reply: FastifyReply) {
    const abort = new AbortController(), close = () => abort.abort(), agent = this.agent;
    reply.raw.once('close', close);
    if (request.raw.aborted || reply.raw.destroyed) abort.abort();
    const frames = Readable.from((async function* () {
      yield ': connected\n\n';
      try { for await (const event of agent.notifications.watch(identity(session), abort.signal)) yield `data: ${JSON.stringify(event)}\n\n`; }
      catch { if (!abort.signal.aborted) yield 'data: {"type":"unavailable"}\n\n'; }
      finally { abort.abort(); reply.raw.removeListener('close', close); }
    })());
    reply.headers({ 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'private, no-store',
      'x-content-type-options': 'nosniff', 'x-accel-buffering': 'no' });
    return new StreamableFile(frames, { type: 'text/event-stream; charset=utf-8' });
  }
  @Post('deliveries/:id/receipt') @HttpCode(200)
  async delivery(@CurrentSession() session: AuthSession, @Param('id') id: string, @Body() body: unknown) {
    const input = parseBody(deliverySchema, body);
    try { await this.agent.deliveries.receipt(identity(session), parseBody(z.uuid(), id), input); return { accepted: true }; }
    catch (error) { return agentHttpFailure(error); }
  }
  private response(events: (signal: AbortSignal) => AsyncIterable<AgentEvent>, request: FastifyRequest, reply: FastifyReply) {
    const abort = new AbortController();
    const stream = events(abort.signal);
    const close = () => abort.abort();
    reply.raw.once('close', close);
    if (request.raw.aborted || reply.raw.destroyed) abort.abort();
    const frames = Readable.from((async function* () {
      try {
        for await (const event of stream) yield `data: ${JSON.stringify(event)}\n\n`;
      } catch (error) {
        if (!abort.signal.aborted) {
          const message = publicAgentFailure(error);
          yield `data: ${JSON.stringify({ type: 'error', message })}\n\n`;
        }
      } finally { abort.abort(); reply.raw.removeListener('close', close); }
    })());
    reply.headers({ 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'private, no-store',
      'x-content-type-options': 'nosniff', 'x-accel-buffering': 'no' });
    return new StreamableFile(frames, { type: 'text/event-stream; charset=utf-8' });
  }
  @Post('turns/:id/interrupt') @HttpCode(200)
  async interrupt(@CurrentSession() session: AuthSession, @Param('id') id: string, @Body() body: unknown) {
    const input = parseBody(interruptSchema, body);
    try { await this.agent.engine.interrupt(identity(session), parseBody(z.uuid(), id), input.playback); return { accepted: true }; }
    catch (error) { return agentHttpFailure(error); }
  }
  @Post('turns/:id/playback') @HttpCode(200)
  async playback(@CurrentSession() session: AuthSession, @Param('id') id: string, @Body() body: unknown) {
    const input = parseBody(agentPlaybackSchema, body);
    try { await this.agent.conversations.recordPlayback(identity(session), parseBody(z.uuid(), id), input); return { accepted: true }; }
    catch (error) { return agentHttpFailure(error); }
  }
  @Post('turns/:id/started') @HttpCode(200)
  async started(@CurrentSession() session: AuthSession, @Param('id') id: string, @Body() body: unknown) {
    parseBody(z.object({}).strict(), body);
    try { await this.agent.engine.started(identity(session), parseBody(z.uuid(), id)); return { accepted: true }; }
    catch (error) { return agentHttpFailure(error); }
  }
  @Post('views/:id/receipt') @HttpCode(200) @Header('Cache-Control','private, no-store')
  async view(@CurrentSession() session:AuthSession,@Param('id') id:string,@Body() body:unknown){
    try{return await this.agent.views.receipt(identity(session),id,body);}catch(error){return agentHttpFailure(error);}
  }
}
