import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { AppModule } from './app.module.js';
import type { Auth } from './auth/auth.js';
import { loadEnv } from './env.js';
import { AUTH } from './tokens.js';
import { registerAuthHttp } from './auth/http.js';

const env = loadEnv();

const app = await NestFactory.create<NestFastifyApplication>(
  AppModule.forRoot(env),
  new FastifyAdapter({ trustProxy: true, bodyLimit: 8_000_000 }), // fotos del avatar en base64
  { logger: env.NODE_ENV === 'production' ? ['log', 'warn', 'error'] : undefined },
);
app.setGlobalPrefix('api');
app.enableShutdownHooks();

// Better Auth atiende /api/auth/* directamente sobre Fastify.
const auth = app.get<Auth>(AUTH);
const fastify = app.getHttpAdapter().getInstance();
registerAuthHttp(fastify, auth, env.BETTER_AUTH_URL);

const origins = env.EXTRA_TRUSTED_ORIGINS.split(',').filter(Boolean);
if (origins.length > 0) app.enableCors({ origin: origins, credentials: true, methods: ['GET', 'POST', 'PUT', 'DELETE'] });

await app.listen(env.PORT, '0.0.0.0');
console.log(`API de MundoAzul en http://localhost:${env.PORT}/api`);
