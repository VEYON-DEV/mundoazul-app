import { HttpException } from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import type { AuthSession } from '../auth/auth.js';
import type { Env } from '../env.js';

/** Shared by personal domains; native calls omit Origin, browser writes must use an approved origin. */
export function assertPersonalRequest(session: AuthSession, request: FastifyRequest, env: Env, write = false) {
  const expected = request.headers['x-mundoazul-session'];
  if (expected !== undefined && expected !== session.session.id) {
    throw new HttpException({ code:'session_changed',message:'Tu sesión cambió. Vuelve a abrir tu cuaderno.' },409);
  }
  const origin = request.headers.origin;
  if (!write || origin === undefined) return;
  const allowed = [new URL(env.BETTER_AUTH_URL).origin,...env.EXTRA_TRUSTED_ORIGINS.split(',').filter(Boolean)];
  if (!allowed.includes(origin)) throw new HttpException({ code:'forbidden',message:'Este origen no puede cambiar tu cuaderno.' },403);
}
