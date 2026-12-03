import type { FastifyInstance } from 'fastify';
import type { Auth } from './auth.js';

/** Shared production/test adapter: preserve individual Set-Cookie headers and BetterAuth's origin checks. */
export function registerAuthHttp(fastify: FastifyInstance, auth: Auth, baseUrl: string): void {
  fastify.route({
    method: ['GET', 'POST'], url: '/api/auth/*',
    async handler(request, reply) {
      const url = new URL(request.url, baseUrl), headers = new Headers();
      for (const [key, value] of Object.entries(request.headers)) {
        if (value !== undefined) headers.append(key, Array.isArray(value) ? value.join(', ') : value);
      }
      const response = await auth.handler(new Request(url, { method: request.method, headers,
        ...(request.body ? { body: JSON.stringify(request.body) } : {}) }));
      reply.status(response.status);
      response.headers.forEach((value, key) => { if (key !== 'set-cookie') reply.header(key, value); });
      const cookies = response.headers.getSetCookie();
      if (cookies.length) reply.header('set-cookie', cookies);
      return reply.send(response.body ? await response.text() : null);
    },
  });
}
