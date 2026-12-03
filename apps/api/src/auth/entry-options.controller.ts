import { Controller, Get, Inject } from '@nestjs/common';
import { googleSignIn, type Env } from '../env.js';
import { ENV } from '../tokens.js';

/** Público: qué formas de entrar ofrece este servidor. La app muestra solo las disponibles. */
@Controller('entrada')
export class EntryOptionsController {
  constructor(@Inject(ENV) private readonly env: Env) {}

  @Get()
  get(): { google: boolean } {
    return { google: googleSignIn(this.env) !== null };
  }
}
