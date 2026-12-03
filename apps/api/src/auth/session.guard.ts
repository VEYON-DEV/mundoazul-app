import {
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  Inject,
  Injectable,
  UnauthorizedException,
  HttpException,
} from '@nestjs/common';
import { fromNodeHeaders } from 'better-auth/node';
import type { FastifyRequest } from 'fastify';
import { AUTH } from '../tokens.js';
import type { Auth, AuthSession } from './auth.js';

type RequestWithSession = FastifyRequest & { auth?: AuthSession };

/** Exige una sesión de Better Auth (cookie que la app guarda en SecureStore). */
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(@Inject(AUTH) private readonly auth: Auth) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestWithSession>();
    const session = await this.auth.api.getSession({ headers: fromNodeHeaders(request.headers) });
    if (!session) throw new UnauthorizedException('Tu sesión terminó. Vuelve a entrar con tu celular.');
    const expected=request.headers['x-mundoazul-session'];
    if (expected!==undefined && expected!==session.session.id) {
      throw new HttpException({code:'session_changed',message:'Tu sesión cambió. Vuelve a abrir este apartado.'},409);
    }
    request.auth = session;
    return true;
  }
}

export const CurrentSession = createParamDecorator((_data: unknown, context: ExecutionContext): AuthSession => {
  const session = context.switchToHttp().getRequest<RequestWithSession>().auth;
  if (!session) throw new UnauthorizedException();
  return session;
});
