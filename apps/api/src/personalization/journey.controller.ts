import { Body, Controller, Get, Header, HttpCode, HttpException, Inject, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import type { AuthSession } from '../auth/auth.js';
import { CurrentSession, SessionGuard } from '../auth/session.guard.js';
import type { Env } from '../env.js';
import { ENV } from '../tokens.js';
import { JourneyStore } from './journey-store.js';
import { JourneyFailure, type JourneyFailureCode } from './journey-failure.js';
import { assertPersonalRequest } from './request-policy.js';

export const PERSONAL_JOURNEY = Symbol('PERSONAL_JOURNEY');
const status: Record<JourneyFailureCode,number> = { invalid_input:400,session_expired:401,not_found:404,conflict:409,
  operation_conflict:409,rate_limit:429,capacity:422,stale_plan:409,invalid_transition:409,completed_steps:409 };
const messages: Record<JourneyFailureCode,string> = {
  invalid_input:'Revisa los datos antes de guardar.', session_expired:'Tu sesión terminó. Vuelve a entrar.',
  not_found:'Ese objetivo, paso, plan o nota ya no está disponible.', conflict:'Tu cuaderno cambió en otro lugar. Revisa la versión actual.',
  operation_conflict:'Este pedido ya se usó para otro cambio. Revisa tu cuaderno.', rate_limit:'Hiciste varios cambios. Espera un momento antes de continuar.',
  capacity:'Llegaste al límite de este apartado. Puedes editar o retirar lo que ya tienes.',
  stale_plan:'Tu ficha u objetivos cambiaron. Propón un plan actualizado antes de activarlo.',
  invalid_transition:'Ese cambio no está disponible en el estado actual. Revisa tu cuaderno.',
  completed_steps:'Todos los pasos de ese objetivo están hechos. Añade un paso pendiente o retira un avance antes de reabrirlo.',
};

@Controller('personalization/journey')
@UseGuards(SessionGuard)
export class PersonalJourneyController {
  constructor(@Inject(PERSONAL_JOURNEY) private readonly store: JourneyStore, @Inject(ENV) private readonly env: Env) {}
  @Get() @Header('Cache-Control','no-store')
  read(@CurrentSession() session: AuthSession,@Req() request: FastifyRequest) {
    assertPersonalRequest(session,request,this.env);
    return this.perform(session,() => this.store.read({ userId:session.user.id,sessionId:session.session.id }));
  }
  @Get('milestones/:id/entries') @Header('Cache-Control','no-store')
  history(@CurrentSession() session:AuthSession,@Req() request:FastifyRequest,@Param('id') id:string,@Query('before') before:unknown){
    assertPersonalRequest(session,request,this.env);
    return this.perform(session,()=>this.store.history({userId:session.user.id,sessionId:session.session.id},id,before));
  }
  @Post() @HttpCode(200) @Header('Cache-Control','no-store')
  write(@CurrentSession() session: AuthSession,@Req() request: FastifyRequest,@Body() body: unknown) {
    assertPersonalRequest(session,request,this.env,true);
    return this.perform(session,() => this.store.write({ userId:session.user.id,sessionId:session.session.id },body));
  }
  private async perform<T>(session: AuthSession, action: () => Promise<T>) {
    try { return await action(); }
    catch (error) {
      if (!(error instanceof JourneyFailure)) throw new HttpException({ code:'unavailable',message:'No se pudo consultar o guardar tu cuaderno. Intenta otra vez.' },503);
      const code=status[error.code];
      const snapshot=code===409 ? await this.store.read({ userId:session.user.id,sessionId:session.session.id }).catch(() => undefined) : undefined;
      throw new HttpException({ code:error.code,message:messages[error.code],...(snapshot ? { current:snapshot } : {}) },code);
    }
  }
}
