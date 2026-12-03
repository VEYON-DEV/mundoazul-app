import { Body,Controller,Delete,Get,Header,HttpCode,HttpException,Inject,Param,Post,Req,Res,UseGuards } from '@nestjs/common';
import type { FastifyReply,FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { AuthSession } from '../auth/auth.js';
import { CurrentSession,SessionGuard } from '../auth/session.guard.js';
import type { Env } from '../env.js';
import { ENV } from '../tokens.js';
import { assertPersonalRequest } from '../personalization/request-policy.js';
import { AvatarPhotoRounds } from './photo-rounds.js';
import { AvatarPhotoFailure } from './photo-operations.js';

@Controller('me/avatar') @UseGuards(SessionGuard)
export class AvatarPhotoRoundsController {
  constructor(@Inject(AvatarPhotoRounds)private readonly rounds:AvatarPhotoRounds,@Inject(ENV)private readonly env:Env){}
  @Get('proposal') @Header('Cache-Control','no-store')
  latest(@CurrentSession()session:AuthSession,@Req()request:FastifyRequest){
    assertPersonalRequest(session,request,this.env);
    return this.rounds.latest({userId:session.user.id,sessionId:session.session.id});
  }
  @Delete('proposal/:id') @HttpCode(204) @Header('Cache-Control','no-store')
  discard(@CurrentSession()session:AuthSession,@Req()request:FastifyRequest,@Param('id')id:string){
    assertPersonalRequest(session,request,this.env,true);
    if(!z.uuid().safeParse(id).success)throw new HttpException({code:'invalid_input',message:'Esa propuesta no está disponible.'},400);
    return this.rounds.discard({userId:session.user.id,sessionId:session.session.id},id);
  }
  @Post('photo-round') @HttpCode(200) @Header('Cache-Control','no-store')
  async round(@CurrentSession()session:AuthSession,@Req()request:FastifyRequest,@Res({passthrough:true})reply:FastifyReply,@Body()body:unknown){
    assertPersonalRequest(session,request,this.env,true);
    const abort=new AbortController(),close=()=>abort.abort();reply.raw.once('close',close);
    if(request.raw.aborted||reply.raw.destroyed)abort.abort();
    try{return await this.rounds.round({userId:session.user.id,sessionId:session.session.id},body,abort.signal);}
    catch(error){
      if(error instanceof AvatarPhotoFailure){
        const status=error.code==='busy'||error.code==='rate_limit'?429:409;
        const message=error.code==='unknown'?'El ajuste anterior quedó sin confirmar. No volví a llamar al modelo. Conserva tu borrador.':
          error.code==='expired'?'Las fotos de este ajuste expiraron. Conserva tu borrador y vuelve a elegirlas.':
            error.code==='busy'?'Los ajustes por fotos están ocupados. Espera un momento y comprueba el mismo ajuste; no se ha repetido una llamada al modelo.':
              error.code==='rate_limit'?'Llegaste al límite de ajustes por hora. Puedes editar a mano y volver a intentar más tarde.':'Este ajuste ya no puede continuar. Conserva tu borrador y revisa el personaje actual.';
        throw new HttpException({code:error.code,message},status);
      }
      if(error instanceof HttpException)throw error;
      throw new HttpException({code:'unknown',message:'No pude confirmar el ajuste. Conserva tu borrador; no lo volví a solicitar.'},503);
    }finally{reply.raw.removeListener('close',close);}
  }
  @Post('photo-operation/:id/cancel') @HttpCode(204) @Header('Cache-Control','no-store')
  cancel(@CurrentSession()session:AuthSession,@Req()request:FastifyRequest,@Param('id')id:string){
    assertPersonalRequest(session,request,this.env,true);
    if(!z.uuid().safeParse(id).success)throw new HttpException({code:'invalid_input',message:'Ese ajuste no está disponible.'},400);
    this.rounds.cancel({userId:session.user.id,sessionId:session.session.id},id);
  }
  @Delete('photo-operation/:id') @HttpCode(204) @Header('Cache-Control','no-store')
  discardOperation(@CurrentSession()session:AuthSession,@Req()request:FastifyRequest,@Param('id')id:string){
    assertPersonalRequest(session,request,this.env,true);
    if(!z.uuid().safeParse(id).success)throw new HttpException({code:'invalid_input',message:'Ese ajuste no está disponible.'},400);
    return this.rounds.discardOperation({userId:session.user.id,sessionId:session.session.id},id);
  }
}
