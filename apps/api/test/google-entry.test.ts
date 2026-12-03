import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAuth } from '../src/auth/auth.js';
import { EntryOptionsController } from '../src/auth/entry-options.controller.js';
import { firstName, nicknameFromGoogle } from '../src/auth/google-nickname.js';
import { loadEnv } from '../src/env.js';
import { agentTestDatabase } from './agent-test-db.js';

const origin = 'http://localhost:3103';
const base = { NODE_ENV: 'test', DATABASE_URL: 'isolated', BETTER_AUTH_URL: origin,
  BETTER_AUTH_SECRET: 'local-test-secret-without-provider-keys', OTP_DELIVERY: 'disabled' };
const withGoogle = { ...base, GOOGLE_CLIENT_ID: 'fixture-client.apps.googleusercontent.com', GOOGLE_CLIENT_SECRET: 'fixture-secret' };

describe('«Continuar con Google» sin servidor', () => {
  it('needs both credentials, treats empty Compose values as absent and tells the app whether to show the button', () => {
    expect(() => loadEnv({ ...base, GOOGLE_CLIENT_ID: 'solo-id' })).toThrow(/juntos/);
    expect(() => loadEnv({ ...base, GOOGLE_CLIENT_SECRET: 'solo-secreto' })).toThrow(/juntos/);
    const off = loadEnv({ ...base, GOOGLE_CLIENT_ID: '', GOOGLE_CLIENT_SECRET: '' });
    expect(new EntryOptionsController(off).get()).toEqual({ google: false });
    expect(new EntryOptionsController(loadEnv(withGoogle)).get()).toEqual({ google: true });
  });

  it('takes only a usable first name to call the person', () => {
    expect(firstName('Rosa María Quispe')).toBe('Rosa');
    expect(firstName('  Ñato ')).toBe('Ñato');
    for (const name of ['', null, '1234', 'Vecino de MundoAzul', '@rosa']) expect(firstName(name), String(name)).toBeNull();
  });
});

const database = agentTestDatabase();

describe.runIf(database)('«Continuar con Google» con PostgreSQL', () => {
  const pool = database?.pool!, owners: string[] = [];
  const google = database ? createAuth(loadEnv(withGoogle), database.db, { send: async () => {} }) : null;
  const plain = database ? createAuth(loadEnv(base), database.db, { send: async () => {} }) : null;
  const social = (auth: NonNullable<typeof google>) => auth.handler(new Request(`${origin}/api/auth/sign-in/social`, {
    method: 'POST', headers: { origin, 'content-type': 'application/json' },
    body: JSON.stringify({ provider: 'google', callbackURL: '/' }),
  }));
  const nickname = async (userId: string) =>
    (await pool.query('SELECT nickname FROM public.profiles WHERE user_id=$1', [userId])).rows[0]?.nickname ?? null;
  beforeAll(async () => { await database!.migrate(); });
  afterAll(async () => {
    for (const id of owners) await pool.query('DELETE FROM public."user" WHERE id=$1', [id]);
    await pool.end();
  });

  it('sends the person to Google asking only for name and email, and is absent without credentials', async () => {
    const response = await social(google!);
    expect(response.status).toBe(200);
    const url = new URL((await response.json()).url);
    expect(url.origin).toBe('https://accounts.google.com');
    expect(url.searchParams.get('redirect_uri')).toBe(`${origin}/api/auth/callback/google`);
    expect(url.searchParams.get('scope')?.split(' ').sort()).toEqual(['email', 'openid', 'profile']);
    expect(url.searchParams.get('prompt')).toBe('select_account');
    expect((await social(plain!)).status).toBeGreaterThanOrEqual(400);
  });

  it('keeps the Google name and email but not the Google photo', async () => {
    const provider = (await google!.$context).socialProviders.find(p => p.id === 'google')!;
    const claims = { sub: 'g-photo', name: 'Rosa María Quispe', email: 'rosa@example.invalid', email_verified: true, picture: 'https://example.invalid/p.jpg' };
    const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
    const info = await provider.getUserInfo({ idToken: `${encode({ alg: 'RS256', typ: 'JWT' })}.${encode(claims)}.sig` });
    expect(info?.user).toMatchObject({ name: 'Rosa María Quispe', email: 'rosa@example.invalid' });
    expect(info?.user.image).toBeUndefined();
  });

  it('calls a new Google person by their first name, keeps no Google tokens and never replaces a chosen name', async () => {
    const context = await google!.$context;
    const { user } = await context.internalAdapter.createOAuthUser(
      { name: 'Rosa María Quispe', email: `${randomUUID()}@example.invalid`, emailVerified: true },
      { providerId: 'google', accountId: randomUUID(), idToken: 'fixture-id-token', accessToken: 'fixture-access', refreshToken: 'fixture-refresh' });
    owners.push(user.id);
    expect(await nickname(user.id)).toBe('Rosa');
    expect((await pool.query('SELECT id_token,access_token,refresh_token FROM public.account WHERE user_id=$1', [user.id])).rows)
      .toEqual([{ id_token: null, access_token: null, refresh_token: null }]);

    // Una cuenta anónima que ya eligió cómo llamarse y se pasa a Google conserva ese nombre.
    const anonymous = randomUUID(), linked = randomUUID(); owners.push(anonymous, linked);
    await pool.query('INSERT INTO public."user"(id,name,email,email_verified) VALUES($1,$2,$3,false),($4,$5,$6,true)',
      [anonymous, 'Vecino de MundoAzul', `${anonymous}@anon.mundoazul.invalid`, linked, 'Carlos Pérez', `${linked}@example.invalid`]);
    await pool.query('INSERT INTO public.profiles(user_id,nickname) VALUES($1,$2)', [anonymous, 'Don Carlos']);
    await nicknameFromGoogle(database!.db, linked, anonymous);
    expect(await nickname(linked)).toBe('Don Carlos');

    const chosen = randomUUID(); owners.push(chosen);
    await pool.query('INSERT INTO public."user"(id,name,email,email_verified) VALUES($1,$2,$3,true)', [chosen, 'Carlos Pérez', `${chosen}@example.invalid`]);
    await pool.query('INSERT INTO public.profiles(user_id,nickname) VALUES($1,$2)', [chosen, 'Don Carlos']);
    await context.internalAdapter.linkAccount({ userId: chosen, providerId: 'google', accountId: randomUUID() });
    expect(await nickname(chosen)).toBe('Don Carlos');

    const phone = randomUUID(); owners.push(phone);
    await pool.query('INSERT INTO public."user"(id,name,email,email_verified) VALUES($1,$2,$3,true)', [phone, 'Ana Torres', `${phone}@example.invalid`]);
    await context.internalAdapter.linkAccount({ userId: phone, providerId: 'credential', accountId: phone });
    expect(await nickname(phone)).toBeNull();
  });
});
