import { expo } from '@better-auth/expo';
import { normalizePeruMobile, TEMP_NAME } from '@mundoazul/shared';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { APIError } from 'better-auth/api';
import { anonymous } from 'better-auth/plugins/anonymous';
import { phoneNumber } from 'better-auth/plugins/phone-number';
import type { Db } from '../db/client.js';
import { schema } from '../db/schema.js';
import { googleSignIn, type Env } from '../env.js';
import { moveAnonymousData } from '../me/link-account.js';
import { anonymousLinkSource, nicknameFromGoogle } from './google-nickname.js';
import { OtpThrottle, type OtpChannel, type OtpDelivery } from './otp-delivery.js';

const DAY = 60 * 60 * 24;

export function createAuth(env: Env, db: Db, delivery: OtpDelivery) {
  const throttle = new OtpThrottle();
  const google = googleSignIn(env);

  return betterAuth({
    appName: 'MundoAzul',
    baseURL: env.BETTER_AUTH_URL,
    secret: env.BETTER_AUTH_SECRET,
    emailAndPassword: { enabled: env.AGENT_RUNTIME_ENABLED, disableSignUp: true },
    database: drizzleAdapter(db, {
      provider: 'pg',
      schema: { user: schema.user, session: schema.session, account: schema.account, verification: schema.verification },
    }),
    trustedOrigins: [`${env.APP_SCHEME}://`, ...env.EXTRA_TRUSTED_ORIGINS.split(',').filter(Boolean),
      ...(env.OPS_PUBLIC_URL ? [new URL(env.OPS_PUBLIC_URL).origin] : [])],
    // La sesión dura 90 días y se renueva sola con el uso: no se vuelve a pedir el código.
    session: { expiresIn: 90 * DAY, updateAge: DAY },
    user: { deleteUser: { enabled: true } },
    // «Continuar con Google»: solo nombre y correo. Ni la foto ni los tokens de Google se
    // guardan (no se usan); tu personaje sale de tu foto o lo armas tú.
    socialProviders: google ? { google: { ...google, prompt: 'select_account', mapProfileToUser: () => ({ image: undefined }) } } : {},
    account: { updateAccountOnSignIn: false },
    databaseHooks: {
      account: {
        create: {
          before: async (account) => {
            if (account.providerId !== 'google') return;
            return { data: { ...account, idToken: null, accessToken: null, refreshToken: null } };
          },
          // Tras guardar la cuenta: con el nombre de Google no hace falta el formulario; el avatar
          // pregunta en el saludo cómo te gusta que te llame. Si falla, se entra igual sin apodo.
          after: async (account, ctx) => {
            if (account.providerId !== 'google') return;
            try { await nicknameFromGoogle(db, account.userId, await anonymousLinkSource()); }
            catch { ctx?.context.logger.error('No se pudo tomar el apodo de Google; la entrada sigue.'); }
          },
        },
      },
    },
    rateLimit: {
      enabled: true,
      window: 60,
      max: 60,
      customRules: {
        '/phone-number/send-otp': { window: 60, max: 3 },
        '/phone-number/verify': { window: 60, max: 10 },
        '/sign-in/anonymous': { window: 60, max: 5 },
        '/sign-in/email': { window: 60, max: 5 },
      },
    },
    plugins: [
      expo(),
      // La app abre directo: se crea una cuenta sin pedir nada. Si después la persona
      // guarda su número, su personaje y sus datos pasan a esa cuenta.
      anonymous({
        emailDomainName: 'anon.mundoazul.invalid',
        generateName: () => TEMP_NAME,
        onLinkAccount: async ({ anonymousUser, newUser, ctx }) => {
          try { await moveAnonymousData(db, anonymousUser.user.id, newUser.user.id); }
          catch (error) {
            // Better Auth creates the target session/cookie before invoking this hook.
            // A rejected merge must leave the browser on its original anonymous account.
            ctx.responseHeaders.delete('set-cookie');
            if ('responseHeaders' in ctx.context && ctx.context.responseHeaders instanceof Headers) {
              ctx.context.responseHeaders.delete('set-cookie');
            }
            ctx.context.newSession = null;
            await ctx.context.internalAdapter.deleteSession(newUser.session.token);
            let cause: unknown = error;
            for (let depth = 0; depth < 5 && cause instanceof Error; depth++, cause = cause.cause) {
              if (cause.message === 'personal_merge_limit') throw new APIError('BAD_REQUEST', {
                code: 'PERSONAL_FICHA_MERGE_LIMIT',
                message: 'Los datos de las dos cuentas siguen guardados y sigues en esta cuenta. Revisa tu ficha, objetivos y notas antes de volver a intentarlo.',
              });
            }
            throw error;
          }
        },
      }),
      phoneNumber({
        otpLength: 6,
        expiresIn: 300,
        allowedAttempts: 3,
        phoneNumberValidator: (value) => normalizePeruMobile(value) === value,
        signUpOnVerification: {
          getTempEmail: (value) => `${value.replace(/\D/g, '')}@tel.mundoazul.invalid`,
          getTempName: () => TEMP_NAME,
        },
        sendOTP: async ({ phoneNumber: to, code }, ctx) => {
          if (env.OTP_DELIVERY === 'disabled') return delivery.send(to, code, 'whatsapp');
          const wait = throttle.check(to);
          if (wait > 0) {
            throw new APIError('TOO_MANY_REQUESTS', { message: `Espera ${wait} segundos para pedir otro código.` });
          }
          const channel: OtpChannel = ctx?.headers?.get('x-otp-channel') === 'sms' ? 'sms' : 'whatsapp';
          throttle.record(to);
          await delivery.send(to, code, channel);
        },
      }),
    ],
  });
}

export type Auth = ReturnType<typeof createAuth>;
export type AuthSession = NonNullable<Awaited<ReturnType<Auth['api']['getSession']>>>;
