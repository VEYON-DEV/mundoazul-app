import { Injectable, Inject, HttpException, UnauthorizedException, type CanActivate, type ExecutionContext } from '@nestjs/common';
import type { FastifyReply } from 'fastify';
import { SessionGuard } from '../../auth/session.guard.js';

@Injectable()
export class OpsSessionGuard implements CanActivate {
  constructor(@Inject(SessionGuard) private readonly sessions: SessionGuard) {}
  async canActivate(context: ExecutionContext): Promise<boolean> {
    context.switchToHttp().getResponse<FastifyReply>().headers({ 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' });
    try { return await this.sessions.canActivate(context); }
    catch (error) {
      if (error instanceof UnauthorizedException) throw new HttpException({ code: 'unauthorized', message: 'Inicia sesión para entrar a Operación.' }, 401);
      throw error;
    }
  }
}
