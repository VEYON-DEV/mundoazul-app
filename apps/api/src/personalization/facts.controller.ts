import { Body, Controller, Get, Header, HttpCode, HttpException, Inject, Post, Req, UseGuards } from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import type { AuthSession } from '../auth/auth.js';
import { CurrentSession, SessionGuard } from '../auth/session.guard.js';
import type { Env } from '../env.js';
import { ENV } from '../tokens.js';
import { PersonalFactStore } from './fact-store.js';
import { PersonalizationFailure } from './failure.js';
import { assertPersonalRequest } from './request-policy.js';

export const PERSONAL_FACTS = Symbol('PERSONAL_FACTS');
const identity = (session: AuthSession) => ({ userId: session.user.id, sessionId: session.session.id });
const statuses: Record<PersonalizationFailure['code'], number> = {
  conflict: 409, already_declared: 409, operation_conflict: 409, not_found: 404,
  session_expired: 401, invalid_input: 400, rate_limit: 429, fact_limit: 422,
};
const messages: Record<PersonalizationFailure['code'], string> = {
  conflict: 'Tu ficha cambió en otro lugar. Revisa la versión actual antes de guardar.',
  already_declared: 'Ya anotaste ese tipo de dato. Vuelve a la ficha y elige Cambiar para corregirlo.',
  operation_conflict: 'Este pedido ya se usó para otro cambio. Revisa tu ficha.',
  not_found: 'Ese dato ya no está en tu ficha.', session_expired: 'Tu sesión terminó. Vuelve a entrar.',
  invalid_input: 'Revisa los datos que quieres guardar.', rate_limit: 'Hiciste varios cambios. Espera un momento antes de continuar.',
  fact_limit: 'Tu ficha tiene muchos datos. Puedes cambiar o quitar alguno antes de añadir otro.',
};

@Controller('personalization/facts')
@UseGuards(SessionGuard)
export class PersonalFactsController {
  constructor(@Inject(PERSONAL_FACTS) private readonly store: PersonalFactStore, @Inject(ENV) private readonly env: Env) {}

  @Get() @Header('Cache-Control', 'no-store')
  read(@CurrentSession() session: AuthSession, @Req() request: FastifyRequest) {
    assertPersonalRequest(session,request,this.env); return this.perform(session, () => this.store.read(identity(session)));
  }

  @Post() @HttpCode(200) @Header('Cache-Control', 'no-store')
  write(@CurrentSession() session: AuthSession, @Req() request: FastifyRequest, @Body() body: unknown) {
    assertPersonalRequest(session,request,this.env,true); return this.perform(session, () => this.store.write(identity(session), body));
  }
  @Post('delete') @HttpCode(200) @Header('Cache-Control', 'no-store')
  remove(@CurrentSession() session: AuthSession, @Req() request: FastifyRequest, @Body() body: unknown) {
    assertPersonalRequest(session,request,this.env,true); return this.perform(session, () => this.store.remove(identity(session), body));
  }
  private async perform<T>(session: AuthSession, action: () => Promise<T>): Promise<T> {
    try { return await action(); }
    catch (error) {
      if (!(error instanceof PersonalizationFailure)) throw new HttpException({ code: 'unavailable', message: 'No se pudo consultar o guardar la ficha. Intenta otra vez.' }, 503);
      const status = statuses[error.code];
      const current = status === 409 ? await this.store.read(identity(session)).catch(() => undefined) : undefined;
      throw new HttpException({ code: error.code, message: messages[error.code], ...(current ? { current } : {}) }, status);
    }
  }
}
