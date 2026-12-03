import { Logger } from '@nestjs/common';
import { APIError } from 'better-auth/api';
import type { Env } from '../env.js';

/*
 * Envío del código de 6 dígitos. Primero por WhatsApp (plantilla de autenticación
 * con botón de autocompletar en Android); si no llega en 30 s la app pide SMS.
 */

export type OtpChannel = 'whatsapp' | 'sms';

export interface OtpDelivery {
  send(phoneNumber: string, code: string, channel: OtpChannel): Promise<void>;
}

/** Permite cuentas anónimas sin simular envíos ni filtrar códigos en producción. */
export class DisabledOtpDelivery implements OtpDelivery {
  async send(_phoneNumber: string, _code: string, _channel: OtpChannel): Promise<void> {
    throw new APIError('SERVICE_UNAVAILABLE', {
      message: 'Guardar con tu número todavía no está disponible. Puedes seguir usando tu personaje en este celular.',
    });
  }
}

/** Solo desarrollo: imprime el código en el log de la API. */
export class ConsoleOtpDelivery implements OtpDelivery {
  private readonly logger = new Logger('OTP');

  async send(phoneNumber: string, code: string, channel: OtpChannel): Promise<void> {
    this.logger.warn(`Código para ${phoneNumber} por ${channel}: ${code}`);
  }
}

/**
 * WhatsApp Cloud API (Meta). Requiere una plantilla de categoría "Autenticación"
 * aprobada en español, con botón de copiar código o autocompletar.
 * SMS de respaldo: proveedor por elegir; mientras tanto falla con un error claro.
 * Sin probar contra Meta todavía: falta la cuenta de WhatsApp Business.
 */
export class MetaOtpDelivery implements OtpDelivery {
  constructor(
    private readonly config: Pick<
      Env,
      'WHATSAPP_PHONE_NUMBER_ID' | 'WHATSAPP_ACCESS_TOKEN' | 'WHATSAPP_OTP_TEMPLATE' | 'WHATSAPP_GRAPH_VERSION'
    >,
  ) {}

  async send(phoneNumber: string, code: string, channel: OtpChannel): Promise<void> {
    if (channel === 'sms') throw new Error('El envío por SMS todavía no está configurado.');

    const url = `https://graph.facebook.com/${this.config.WHATSAPP_GRAPH_VERSION}/${this.config.WHATSAPP_PHONE_NUMBER_ID}/messages`;
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${this.config.WHATSAPP_ACCESS_TOKEN}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: phoneNumber.replace(/^\+/, ''),
        type: 'template',
        template: {
          name: this.config.WHATSAPP_OTP_TEMPLATE,
          language: { code: 'es' },
          components: [
            { type: 'body', parameters: [{ type: 'text', text: code }] },
            { type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: code }] },
          ],
        },
      }),
    });
    if (!res.ok) {
      throw new Error(`WhatsApp respondió ${res.status}: ${await res.text()}`);
    }
  }
}

export function createOtpDelivery(env: Env): OtpDelivery {
  if (env.OTP_DELIVERY === 'disabled') return new DisabledOtpDelivery();
  return env.OTP_DELIVERY === 'meta' ? new MetaOtpDelivery(env) : new ConsoleOtpDelivery();
}

/**
 * Límite por número (además del límite por IP de Better Auth): un envío cada 30 s
 * y como máximo 5 cada 30 minutos. En memoria: la API corre en un solo VPS.
 */
export class OtpThrottle {
  private readonly sent = new Map<string, number[]>();

  constructor(
    private readonly cooldownMs = 30_000,
    private readonly windowMs = 30 * 60_000,
    private readonly maxPerWindow = 5,
  ) {}

  /** Devuelve los segundos que faltan para poder enviar, o 0 si ya se puede. */
  check(phoneNumber: string, now = Date.now()): number {
    const recent = (this.sent.get(phoneNumber) ?? []).filter((t) => now - t < this.windowMs);
    this.sent.set(phoneNumber, recent);
    const last = recent.at(-1);
    if (last !== undefined && now - last < this.cooldownMs) return Math.ceil((this.cooldownMs - (now - last)) / 1000);
    const oldest = recent[0];
    if (recent.length >= this.maxPerWindow && oldest !== undefined) {
      return Math.ceil((this.windowMs - (now - oldest)) / 1000);
    }
    return 0;
  }

  record(phoneNumber: string, now = Date.now()): void {
    const list = this.sent.get(phoneNumber) ?? [];
    list.push(now);
    this.sent.set(phoneNumber, list);
  }
}
