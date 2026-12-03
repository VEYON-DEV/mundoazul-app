import { createSign } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { z } from 'zod';

/*
 * Envío por Firebase Cloud Messaging (HTTP v1) sin SDK: la cuenta de servicio firma un JWT
 * (RS256) que Google cambia por un token de acceso de una hora, guardado en memoria. Solo pide
 * el permiso de mandar mensajes. La clave vive en un archivo montado en el servidor
 * (FCM_SERVICE_ACCOUNT_FILE), nunca en Git ni en el cliente.
 */

const accountSchema = z.object({
  project_id: z.string().min(1),
  client_email: z.email(),
  private_key: z.string().includes('PRIVATE KEY'),
  token_uri: z.url().default('https://oauth2.googleapis.com/token'),
});
type ServiceAccount = z.infer<typeof accountSchema>;

export interface PushMessage {
  title: string;
  body: string;
  /** Ruta de la app que se abre al tocarlo. */
  url: string;
}
/** sent: Google lo aceptó (no es lo mismo que verlo); gone: ese celular ya no recibe; retry: probar luego. */
export type PushResult = 'sent' | 'gone' | 'retry';

export interface PushSender {
  send(token: string, message: PushMessage): Promise<PushResult>;
}

const SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';
const PACKAGE = 'pe.veyon.mundoazul';
/** El mismo canal que crea la app; con la app cerrada Android lo usa para sonar y mostrarlo arriba. */
export const PUSH_CHANNEL = 'avisos';

const base64url = (value: string | Buffer) => Buffer.from(value).toString('base64url');

export class FcmSender implements PushSender {
  private token: { value: string; expires: number } | null = null;
  private pending: Promise<string> | null = null;

  constructor(private readonly account: ServiceAccount, private readonly http: typeof fetch = fetch) {}

  /** Lee y valida la cuenta de servicio; un archivo roto detiene el arranque en vez de fallar en silencio. */
  static fromFile(path: string, http: typeof fetch = fetch): FcmSender {
    const parsed = accountSchema.safeParse(JSON.parse(readFileSync(path, 'utf8')));
    if (!parsed.success) throw new Error('FCM_SERVICE_ACCOUNT_FILE no es una cuenta de servicio válida.');
    return new FcmSender(parsed.data, http);
  }

  get projectId(): string {
    return this.account.project_id;
  }

  private async accessToken(refresh = false): Promise<string> {
    if (!refresh && this.token && this.token.expires > Date.now() + 60_000) return this.token.value;
    // Una sola petición compartida aunque varios avisos salgan a la vez.
    this.pending ??= this.fetchToken().finally(() => { this.pending = null; });
    return this.pending;
  }

  private async fetchToken(): Promise<string> {
    const now = Math.floor(Date.now() / 1000);
    const header = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
    const claims = base64url(JSON.stringify({ iss: this.account.client_email, scope: SCOPE, aud: this.account.token_uri, iat: now, exp: now + 3600 }));
    const signature = createSign('RSA-SHA256').update(`${header}.${claims}`).sign(this.account.private_key);
    const response = await this.http(this.account.token_uri, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${header}.${claims}.${base64url(signature)}` }),
    });
    if (!response.ok) throw new Error(`fcm_token_${response.status}`);
    const body = (await response.json()) as { access_token?: string; expires_in?: number };
    if (!body.access_token) throw new Error('fcm_token_empty');
    this.token = { value: body.access_token, expires: Date.now() + (body.expires_in ?? 3600) * 1000 };
    return body.access_token;
  }

  async send(token: string, message: PushMessage): Promise<PushResult> {
    const payload = JSON.stringify({
      message: {
        token,
        notification: { title: message.title, body: message.body },
        data: { url: message.url },
        android: {
          priority: 'HIGH',
          ttl: '1800s',
          restricted_package_name: PACKAGE,
          notification: { channel_id: PUSH_CHANNEL, color: '#1D4ED8' },
        },
      },
    });
    const post = async (refresh: boolean) => this.http(`https://fcm.googleapis.com/v1/projects/${this.account.project_id}/messages:send`, {
      method: 'POST',
      headers: { authorization: `Bearer ${await this.accessToken(refresh)}`, 'content-type': 'application/json' },
      body: payload,
    });
    let response = await post(false);
    if (response.status === 401) response = await post(true);
    if (response.ok) return 'sent';
    return classify(response.status, await response.text().catch(() => ''));
  }
}

/** UNREGISTERED o un token inválido: ese celular ya no recibe. Lo demás se reintenta. */
export function classify(status: number, body: string): PushResult {
  if (status === 404 || /UNREGISTERED|SENDER_ID_MISMATCH/.test(body)) return 'gone';
  if (status === 400 && /registration token|"token"/i.test(body)) return 'gone';
  return 'retry';
}
