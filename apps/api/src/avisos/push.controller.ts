import { Body, Controller, Delete, HttpCode, Inject, Put, UseGuards } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { z } from 'zod';
import type { AuthSession } from '../auth/auth.js';
import { CurrentSession, SessionGuard } from '../auth/session.guard.js';
import { asUser } from '../db/as-user.js';
import type { Db } from '../db/client.js';
import { DB } from '../tokens.js';
import { parseBody } from '../validation.js';

/*
 * El celular de esta sesión recibe los avisos de tu personaje. La app manda su token de Firebase
 * al entrar (y cuando Firebase lo cambia) y lo quita al cerrar sesión. Registrar un token lo
 * quita de cualquier otra cuenta: el celular es de quien tiene la sesión ahora.
 */
const deviceSchema = z.object({ token: z.string().min(20).max(4096) }).strict();

@Controller('me/push-device')
@UseGuards(SessionGuard)
export class PushDeviceController {
  constructor(@Inject(DB) private readonly db: Db) {}

  @Put()
  @HttpCode(204)
  async register(@CurrentSession() session: AuthSession, @Body() body: unknown): Promise<void> {
    const { token } = parseBody(deviceSchema, body);
    await asUser(this.db, session.user.id, tx => tx.execute(sql`select public.claim_push_device(${token})`));
  }

  @Delete()
  @HttpCode(204)
  async remove(@CurrentSession() session: AuthSession, @Body() body: unknown): Promise<void> {
    const { token } = parseBody(deviceSchema, body);
    await asUser(this.db, session.user.id, tx => tx.execute(sql`delete from push_devices where token = ${token}`));
  }
}
