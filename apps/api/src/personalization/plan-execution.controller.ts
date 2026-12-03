import { Body,Controller,Get,Header,HttpCode,HttpException,Inject,Param,Post,Req,UseGuards } from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import type { AuthSession } from '../auth/auth.js';
import { CurrentSession,SessionGuard } from '../auth/session.guard.js';
import { ENV } from '../tokens.js';
import type { Env } from '../env.js';
import { assertPersonalRequest } from './request-policy.js';
import { PersonalPlanExecutionStore } from './plan-execution-store.js';
import { JourneyFailure } from './journey-failure.js';

export const PERSONAL_EXECUTIONS=Symbol('PERSONAL_EXECUTIONS');
@Controller('personalization/executions')
@UseGuards(SessionGuard)
export class PersonalPlanExecutionController {
  constructor(@Inject(PERSONAL_EXECUTIONS)private readonly store:PersonalPlanExecutionStore,@Inject(ENV)private readonly env:Env){}
  @Post() @HttpCode(200) @Header('Cache-Control','no-store')
  start(@CurrentSession()session:AuthSession,@Req()request:FastifyRequest,@Body()body:unknown){
    assertPersonalRequest(session,request,this.env,true);
    return this.perform(()=>this.store.start({userId:session.user.id,sessionId:session.session.id},body));
  }
  @Get(':id') @Header('Cache-Control','no-store')
  read(@CurrentSession()session:AuthSession,@Req()request:FastifyRequest,@Param('id')id:string){
    assertPersonalRequest(session,request,this.env);
    return this.perform(()=>this.store.read({userId:session.user.id,sessionId:session.session.id},id));
  }
  private async perform<T>(action:()=>Promise<T>){
    try{return await action();}catch(error){
      const code=error instanceof JourneyFailure?error.code:'unavailable';
      const status=code==='invalid_input'?400:code==='session_expired'?401:code==='not_found'?404:code==='rate_limit'?429:code==='unavailable'?503:409;
      throw new HttpException({code,message:code==='stale_plan'?'Tu ficha u objetivos cambiaron. Propón un plan actualizado.':'No se pudo iniciar esta práctica. Vuelve a tu cuaderno y revisa el plan.'},status);
    }
  }
}
