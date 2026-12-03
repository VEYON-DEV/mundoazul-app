import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { SessionGuard } from '../src/auth/session.guard.js';
import { AUTH } from '../src/tokens.js';
import { TRANSCRIBE, TranscriptionController } from '../src/voz/transcription.controller.js';
import { TranscriptionSessions } from '../src/voz/transcription-sessions.js';

describe('HTTP de transcripción autenticada', () => {
  let app: NestFastifyApplication;
  const transcribe = vi.fn(async (_pcm: Uint8Array, _signal: AbortSignal) => 'quiero caminar');
  const headers = (owner = 'a') => ({ cookie: `user=${owner}` });
  const audio = Buffer.alloc(6400).toString('base64');
  beforeAll(async () => {
    class TestModule {}
    Module({ controllers: [TranscriptionController], providers: [SessionGuard,
      { provide: AUTH, useValue: { api: { getSession: async ({ headers: h }: { headers: Headers }) => {
        const user = /^user=([ab])$/.exec(h.get('cookie') ?? '')?.[1];
        return user ? { user: { id: user } } : null;
      } } } },
      { provide: TRANSCRIBE, useValue: transcribe },
      { provide: TranscriptionSessions, useFactory: () => new TranscriptionSessions() },
    ] })(TestModule);
    app = await NestFactory.create<NestFastifyApplication>(TestModule, new FastifyAdapter(), { logger: false });
    app.setGlobalPrefix('api'); await app.init();
    await app.getHttpAdapter().getInstance().ready();
  });
  afterAll(async () => { await app.close(); });
  const create = async () => {
    const result = await app.inject({ method: 'POST', url: '/api/voz/transcripciones', headers: headers() });
    expect(result.statusCode).toBe(200);
    return `/api/voz/transcripciones/${result.json<{ id: string }>().id}`;
  };

  it('exige sesión y dueño sin revelar si existe el turno ajeno', async () => {
    expect((await app.inject({ method: 'POST', url: '/api/voz/transcripciones' })).statusCode).toBe(401);
    const url = await create();
    const payload = { audio, sequence: 0, final: true };
    expect((await app.inject({ method: 'POST', url, headers: headers('b'), payload })).statusCode).toBe(404);
    expect((await app.inject({ method: 'DELETE', url, headers: headers('b') })).statusCode).toBe(404);
    expect((await app.inject({ method: 'DELETE', url, headers: headers() })).statusCode).toBe(204);
    expect(transcribe).not.toHaveBeenCalled();
  });

  it('rechaza PCM/base64 inválido, secuencias fuera de rango y campos externos', async () => {
    const url = await create();
    for (const payload of [
      { audio: '!'.repeat(4300), sequence: 0, final: false },
      { audio: Buffer.alloc(3201).toString('base64'), sequence: 0, final: true },
      { audio, sequence: 4, final: true },
      { audio, sequence: 0, final: true, apiKey: 'untrusted' },
      { audio: 'a'.repeat(640004), sequence: 0, final: true },
    ]) expect((await app.inject({ method: 'POST', url, headers: headers(), payload })).statusCode).toBe(400);
    expect(transcribe).not.toHaveBeenCalled();
    await app.inject({ method: 'DELETE', url, headers: headers() });
  });

  it('devuelve la final sin caché y retira el turno; no permite replay', async () => {
    const url = await create();
    const response = await app.inject({ method: 'POST', url, headers: headers(), payload: { audio, sequence: 0, final: true } });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ text: 'quiero caminar', sequence: 0, final: true });
    expect(response.headers['cache-control']).toBe('private, no-store');
    expect(transcribe).toHaveBeenCalledOnce();
    expect((await app.inject({ method: 'POST', url, headers: headers(), payload: { audio, sequence: 0, final: true } })).statusCode).toBe(404);
  });

  it('cancelar durante proveedor aborta y no devuelve una transcripción tardía', async () => {
    const url = await create();
    let resolve!: (text: string) => void;
    let signal!: AbortSignal;
    transcribe.mockImplementationOnce(async (_pcm, parent) => {
      signal = parent;
      return new Promise((done) => { resolve = done; });
    });
    const pending = app.inject({ method: 'POST', url, headers: headers(), payload: { audio, sequence: 0, final: true } });
    await vi.waitFor(() => expect(resolve).toBeTypeOf('function'));
    expect((await app.inject({ method: 'DELETE', url, headers: headers() })).statusCode).toBe(204);
    expect(signal.aborted).toBe(true);
    resolve('dato que ya no debe salir');
    const response = await pending;
    expect(response.statusCode).toBe(503);
    expect(response.body).not.toContain('dato que ya no debe salir');
  });
});
