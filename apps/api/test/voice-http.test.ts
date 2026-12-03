import 'reflect-metadata';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { Readable } from 'node:stream';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AUTH } from '../src/tokens.js';
import { SessionGuard } from '../src/auth/session.guard.js';
import { SpeechSessions } from '../src/voz/speech-sessions.js';
import { TtsService } from '../src/voz/tts.service.js';
import { VozController } from '../src/voz/voz.controller.js';
import { createSpeechSource } from '../../mobile/src/lib/voice/speech-source';

describe('contrato HTTP de voz, sin red ni base de datos', () => {
  let app: NestFastifyApplication;
  const stream = vi.fn(async () => Readable.from([Buffer.from('primer-'), Buffer.from('ultimo')], { objectMode: false }));
  const headers = (user = 'a') => ({ cookie: `user=${user}` });

  beforeAll(async () => {
    class VoiceTestModule {}
    Module({
      controllers: [VozController],
      providers: [SessionGuard,
        { provide: AUTH, useValue: { api: { getSession: async ({ headers: h }: { headers: Headers }) => {
          const user = /^user=([ab])$/.exec(h.get('cookie') ?? '')?.[1];
          return user ? { user: { id: user } } : null;
        } } } },
        { provide: TtsService, useValue: { streamingAvailable: true, stream, resolveVoice: (voice: string) => voice } },
        { provide: SpeechSessions, useFactory: () => new SpeechSessions() },
      ],
    })(VoiceTestModule);
    app = await NestFactory.create<NestFastifyApplication>(VoiceTestModule, new FastifyAdapter(), { logger: false });
    app.setGlobalPrefix('api');
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  });
  afterAll(async () => { await app?.close(); });

  it('exige sesión, texto válido e identificador opaco', async () => {
    expect((await app.inject({ method: 'POST', url: '/api/voz/streams', payload: { text: 'hola' } })).statusCode).toBe(401);
    for (const text of ['', 'a'.repeat(401)]) {
      expect((await app.inject({ method: 'POST', url: '/api/voz/streams', headers: headers(), payload: { text } })).statusCode).toBe(400);
    }
    expect((await app.inject({ url: '/api/voz/streams/not-an-id/audio.mp3', headers: headers() })).statusCode).toBe(400);
    for (const payload of [{ text: 'hola', voice: 'arbitraria' }, { text: 'hola', voiceId: 'modelo-externo' }]) {
      expect((await app.inject({ method: 'POST', url: '/api/voz/streams', headers: headers(), payload })).statusCode).toBe(400);
    }
  });

  it('HEAD no genera audio; GET y DELETE siempre comprueban al dueño', async () => {
    const prepared = await app.inject({ method: 'POST', url: '/api/voz/streams', headers: headers(), payload: { text: 'privado' } });
    expect(prepared.statusCode).toBe(200);
    const { id } = prepared.json<{ id: string }>();
    const url = `/api/voz/streams/${id}/audio.mp3`;
    for (const method of ['GET', 'HEAD'] as const) {
      expect((await app.inject({ method, url, headers: headers('b') })).statusCode).toBe(404);
      expect((await app.inject({ method, url })).statusCode).toBe(401);
    }
    expect((await app.inject({ method: 'DELETE', url: `/api/voz/streams/${id}`, headers: headers('b') })).statusCode).toBe(404);
    expect((await app.inject({ method: 'HEAD', url, headers: headers() })).statusCode).toBe(200);
    expect(stream).not.toHaveBeenCalled();
    const audio = await app.inject({ url, headers: headers() });
    expect(audio.statusCode).toBe(200);
    expect(audio.body).toBe('primer-ultimo');
    expect(audio.headers['content-type']).toBe('audio/mpeg');
    expect(audio.headers['cache-control']).toBe('private, no-store');
    expect(audio.headers['accept-ranges']).toBe('none');
    expect(audio.headers['x-accel-buffering']).toBe('no');
    expect(audio.headers['content-length']).toBeUndefined();
    expect(stream).toHaveBeenCalledWith('a', 'privado', expect.any(AbortSignal), 'predeterminada');
    expect((await app.inject({ method: 'DELETE', url: `/api/voz/streams/${id}`, headers: headers() })).statusCode).toBe(204);
    expect((await app.inject({ url, headers: headers() })).statusCode).toBe(404);
  });

  it('el transporte móvil cancela su sesión con una petición DELETE válida', async () => {
    const statuses: number[] = [];
    const source = await createSpeechSource('hola', new AbortController().signal, {
      baseUrl: 'https://api.test', web: false, cookie: 'user=a',
      fetcher: async (url, init) => {
        const response = await app.inject({
          method: init.method as 'POST' | 'DELETE', url: new URL(url).pathname,
          headers: Object.fromEntries(new Headers(init.headers)),
          ...(init.body ? { payload: String(init.body) } : {}),
        });
        statuses.push(response.statusCode);
        return new Response(response.statusCode === 204 ? null : response.body, { status: response.statusCode });
      },
    });
    await source.close();
    expect(statuses).toEqual([200, 204]);
    expect((await app.inject({ method: 'HEAD', url: new URL(source.uri).pathname, headers: headers() })).statusCode).toBe(404);
  });

  it('confirma la voz seleccionada y GET no permite cambiarla con un query', async () => {
    const response = await app.inject({ method: 'POST', url: '/api/voz/streams', headers: headers(), payload: { text: 'Muestra', voice: 'masculina' } });
    expect(response.statusCode).toBe(200);
    const { id, voice } = response.json<{ id: string; voice: string }>();
    expect(voice).toBe('masculina');
    const audio = await app.inject({ url: `/api/voz/streams/${id}/audio.mp3?voice=femenina`, headers: headers() });
    expect(audio.statusCode).toBe(200);
    expect(stream).toHaveBeenLastCalledWith('a', 'Muestra', expect.any(AbortSignal), 'masculina');
    await app.inject({ method: 'DELETE', url: `/api/voz/streams/${id}`, headers: headers() });
  });
});
