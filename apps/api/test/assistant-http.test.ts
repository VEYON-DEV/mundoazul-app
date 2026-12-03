import 'reflect-metadata';
import { HttpException, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AUTH } from '../src/tokens.js';
import { SessionGuard } from '../src/auth/session.guard.js';
import { AsistenteController } from '../src/asistente/asistente.controller.js';
import { AsistenteService } from '../src/asistente/asistente.service.js';

describe('HTTP autenticado del compañero', () => {
  let app: NestFastifyApplication;
  const stream = vi.fn(async function* () {
    yield { type: 'text', delta: 'Vamos al Valle.' };
    yield { type: 'done' };
  });
  const headers = { cookie: 'user=vecino' };
  beforeAll(async () => {
    class TestModule {}
    Module({ controllers: [AsistenteController], providers: [SessionGuard,
      { provide: AUTH, useValue: { api: { getSession: async ({ headers: h }: { headers: Headers }) =>
        h.get('cookie') === headers.cookie ? { user: { id: 'vecino' } } : null } } },
      { provide: AsistenteService, useValue: { stream, answer: async () => ({ reply: 'Hola', activityId: null }) } },
    ] })(TestModule);
    app = await NestFactory.create<NestFastifyApplication>(TestModule, new FastifyAdapter(), { logger: false });
    app.setGlobalPrefix('api'); await app.init(); await app.getHttpAdapter().getInstance().ready();
  });
  afterAll(async () => { await app?.close(); });

  it('exige sesión y rechaza un actor o argumentos extra enviados por el cliente', async () => {
    const request = { method: 'POST' as const, url: '/api/asistente/stream', payload: { text: 'Hola' } };
    expect((await app.inject(request)).statusCode).toBe(401);
    expect((await app.inject({ ...request, headers, payload: { text: 'Hola', userId: 'otro' } })).statusCode).toBe(400);
  });

  it('serializa eventos sin guardar caché y usa el usuario de la sesión', async () => {
    const result = await app.inject({ method: 'POST', url: '/api/asistente/stream', headers, payload: { text: 'Ejercicio' } });
    expect(result.statusCode).toBe(200);
    expect(result.headers['content-type']).toContain('text/event-stream');
    expect(result.headers['cache-control']).toBe('private, no-store');
    expect(result.headers['content-length']).toBeUndefined();
    expect(result.body).toContain('data: {"type":"text","delta":"Vamos al Valle."}\n\n');
    expect(stream).toHaveBeenCalledWith('vecino', { text: 'Ejercicio', history: [] }, expect.any(AbortSignal));
  });

  it.each([429, 503])('entrega un evento de error amable al rechazar un turno con %s', async (status) => {
    stream.mockImplementationOnce(async function* () { throw new HttpException('Espera un momento.', status); });
    const result = await app.inject({ method: 'POST', url: '/api/asistente/stream', headers, payload: { text: 'Hola' } });
    expect(result.statusCode).toBe(200);
    expect(result.body).toContain('data: {"type":"error","message":"Espera un momento."}\n\n');
  });

  it('no expone excepciones internas dentro del stream', async () => {
    stream.mockImplementationOnce(async function* () { throw new Error('dato interno sensible'); });
    const result = await app.inject({ method: 'POST', url: '/api/asistente/stream', headers, payload: { text: 'Hola' } });
    expect(result.body).toContain('"type":"error"');
    expect(result.body).not.toContain('sensible');
  });
});
