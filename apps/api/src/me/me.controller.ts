import { Body, Controller, ForbiddenException, Get, HttpCode, Inject, Post, Put, Req, Res, UseGuards } from '@nestjs/common';
import { avatarConfigSchema,avatarConfigV3Schema,toLegacyV3, consentDecisionSchema, profileUpdateSchema } from '@mundoazul/shared';
import { z } from 'zod';
import type { FastifyRequest, FastifyReply } from 'fastify';
import type { AuthSession } from '../auth/auth.js';
import { AvatarAiService } from '../avatar-ai/avatar-ai.service.js';
import { CurrentSession, SessionGuard } from '../auth/session.guard.js';
import { parseBody } from '../validation.js';
import { MeService } from './me.service.js';

const photosSchema = z.object({
  images: z
    .array(
      z.object({
        data: z.string().min(100).max(4_000_000),
        mediaType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
        kind: z.enum(['cara', 'cuerpo']).optional(),
      }),
    )
    .min(1)
    .max(2),
});

const saveAvatarSchema = z.object({
  config: z.union([avatarConfigSchema,avatarConfigV3Schema]),
  source: z.enum(['manual', 'fotos']).default('manual'),
  baseRevision:z.number().int().min(0).max(2_000_000_000).optional(),
  operationId:z.uuid().optional(),
  proposalId:z.uuid().optional(),
});

@Controller('me')
@UseGuards(SessionGuard)
export class MeController {
  constructor(
    @Inject(MeService) private readonly me: MeService,
    @Inject(AvatarAiService) private readonly avatarAi: AvatarAiService,
  ) {}

  @Get()
  async get(@CurrentSession() session: AuthSession,@Req()request:FastifyRequest) {
    const result=await this.me.get(session.user.id);
    return {...result,avatar:result.avatar&&request.headers['x-mundoazul-avatar']!=='4'?toLegacyV3(result.avatar):result.avatar};
  }

  @Put('profile')
  @HttpCode(204)
  async updateProfile(@CurrentSession() session: AuthSession, @Body() body: unknown) {
    await this.me.updateProfile(session.user.id, parseBody(profileUpdateSchema, body));
  }

  @Put('avatar')
  async saveAvatar(@CurrentSession() session: AuthSession, @Body() body: unknown) {
    const input = parseBody(saveAvatarSchema, body);
    const saved=await this.me.saveAvatar(session.user.id,input.config,input.source,{sessionId:session.session.id,
      ...(input.baseRevision!==undefined?{baseRevision:input.baseRevision}:{}),...(input.operationId?{operationId:input.operationId}:{}),
      ...(input.proposalId?{proposalId:input.proposalId}:{})});
    return {avatar:input.config.v===3?toLegacyV3(saved.avatar):saved.avatar,avatarRevision:saved.revision};
  }

  /** Propone un avatar a partir de 1 o 2 fotos. No guarda nada: la persona revisa y guarda. */
  @Post('avatar/fotos')
  @HttpCode(200)
  async avatarFromPhotos(@CurrentSession() session: AuthSession, @Body() body: unknown,
    @Req() request: FastifyRequest, @Res({ passthrough: true }) reply: FastifyReply) {
    if (!(await this.me.hasConsent(session.user.id, 'fotos'))) {
      throw new ForbiddenException('Primero acepta el uso de tus fotos.');
    }
    const input = parseBody(photosSchema, body);
    const abort = new AbortController(), disconnect = () => abort.abort();
    reply.raw.once('close', disconnect);
    if (request.raw.aborted || reply.raw.destroyed) abort.abort();
    reply.header('cache-control', 'private, no-store');
    try { return await this.avatarAi.propose(session.user.id, input.images, session.session.id, abort.signal); }
    finally { reply.raw.removeListener('close', disconnect); }
  }

  @Post('consents')
  @HttpCode(204)
  async recordConsent(@CurrentSession() session: AuthSession, @Body() body: unknown) {
    await this.me.recordConsent(session.user.id, parseBody(consentDecisionSchema, body));
  }
}
