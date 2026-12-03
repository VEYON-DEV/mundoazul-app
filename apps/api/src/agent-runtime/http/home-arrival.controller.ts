import { Body,Controller,Header,HttpCode,Inject,Param,Post,Req,UseGuards } from '@nestjs/common';
import { homeArrivalReceiptSchema } from '@mundoazul/shared';
import type { FastifyRequest } from 'fastify';
import { z } from 'zod';
import { CurrentSession,SessionGuard } from '../../auth/session.guard.js';
import type { AuthSession } from '../../auth/auth.js';
import { MeService } from '../../me/me.service.js';
import { assertPersonalRequest } from '../../personalization/request-policy.js';
import { parseBody } from '../../validation.js';
import { AGENT_COMPONENTS,type AgentRuntimeComponents } from '../composition.js';
import { AgentStoreFailure } from '../conversation/ports.js';
import { agentHttpFailure } from './errors.js';

const empty=z.object({}).strict();
const identity=(session:AuthSession)=>({userId:session.user.id,sessionId:session.session.id});
@Controller('agent/home-arrival')
@UseGuards(SessionGuard)
export class HomeArrivalController {
  constructor(@Inject(AGENT_COMPONENTS) private readonly agent:AgentRuntimeComponents,@Inject(MeService) private readonly me:MeService){}
  @Post() @HttpCode(200) @Header('Cache-Control','private, no-store')
  async offer(@CurrentSession() session:AuthSession,@Req() request:FastifyRequest,@Body() body:unknown){
    parseBody(empty,body);assertPersonalRequest(session,request,this.agent.env,true);
    try{return {offer:(await this.me.get(session.user.id)).profile.onboarded?await this.agent.arrivals.offer(identity(session)):null};}
    catch(error){return agentHttpFailure(error);}
  }
  @Post(':id/start') @HttpCode(200) @Header('Cache-Control','private, no-store')
  async start(@CurrentSession() session:AuthSession,@Req() request:FastifyRequest,@Param('id') id:string,@Body() body:unknown){
    parseBody(empty,body);assertPersonalRequest(session,request,this.agent.env,true);const key=parseBody(z.uuid(),id);
    try{await this.eligible(session);return await this.agent.arrivals.start(identity(session),key);}catch(error){return agentHttpFailure(error);}
  }
  @Post(':id/receipt') @HttpCode(200) @Header('Cache-Control','private, no-store')
  async receipt(@CurrentSession() session:AuthSession,@Req() request:FastifyRequest,@Param('id') id:string,@Body() body:unknown){
    const input=parseBody(homeArrivalReceiptSchema,body),key=parseBody(z.uuid(),id);assertPersonalRequest(session,request,this.agent.env,true);
    try{await this.eligible(session);return await this.agent.arrivals.receipt(identity(session),key,input.state);}catch(error){return agentHttpFailure(error);}
  }
  private async eligible(session:AuthSession){if(!(await this.me.get(session.user.id)).profile.onboarded)throw new AgentStoreFailure('lease_lost');}
}
