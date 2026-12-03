import { createAnthropic } from '@ai-sdk/anthropic';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { APICallError, type LanguageModel } from 'ai';
import type { Env } from '../env.js';
import { ENV } from '../tokens.js';

export type Provider = 'anthropic' | 'google';

/**
 * Modelos de IA de MundoAzul: Claude Haiku 5.5 primero y Gemini si falla (sin
 * saldo, caído, lento), para que nada deje de funcionar. Se usa para el avatar
 * desde fotos y para el asistente.
 */
@Injectable()
export class AiModels {
  private readonly logger = new Logger('IA');

  constructor(@Inject(ENV) private readonly env: Env) {}

  /** Proveedores en orden: el elegido en AVATAR_AI_PROVIDER y después el resto. */
  get providers(): Provider[] {
    const available: Provider[] = [];
    if (this.env.ANTHROPIC_API_KEY) available.push('anthropic');
    if (this.env.GOOGLE_GENERATIVE_AI_API_KEY) available.push('google');
    const first = this.env.AVATAR_AI_PROVIDER;
    return first && available.includes(first) ? [first, ...available.filter((p) => p !== first)] : available;
  }

  model(provider: Provider): LanguageModel {
    if (provider === 'anthropic') {
      return createAnthropic({ apiKey: this.env.ANTHROPIC_API_KEY })(this.env.AVATAR_AI_MODEL ?? 'claude-haiku-5-5');
    }
    return createGoogleGenerativeAI({ apiKey: this.env.GOOGLE_GENERATIVE_AI_API_KEY })('gemini-3.5-flash-lite');
  }

  /**
   * Prueba los proveedores en orden. Devuelve null si ninguno respondió.
   * Nunca registra el pedido (puede tener fotos o datos personales): solo el
   * tipo de error y su código.
   */
  async withFallback<T>(task: string, run: (model: LanguageModel, provider: Provider) => Promise<T>): Promise<T | null> {
    for (const provider of this.providers) {
      const started = Date.now();
      try {
        const out = await run(this.model(provider), provider);
        this.logger.log(`${task}: listo con ${provider} en ${Date.now() - started} ms`);
        return out;
      } catch (e) {
        const status = APICallError.isInstance(e) ? ` ${e.statusCode ?? ''}` : '';
        this.logger.warn(`${task}: ${provider} falló (${e instanceof Error ? e.name : 'error'}${status})`);
      }
    }
    return null;
  }
}
