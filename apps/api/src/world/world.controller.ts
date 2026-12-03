import { Controller, Get, UseGuards } from '@nestjs/common';
import { ISLANDS, type WorldResponse } from '@mundoazul/shared';
import { SessionGuard } from '../auth/session.guard.js';

/**
 * Estado del mundo para la persona. En el primer corte no hay progreso guardado:
 * se devuelve el estado inicial de cada isla. Las misiones lo cambiarán después.
 */
@Controller('world')
@UseGuards(SessionGuard)
export class WorldController {
  @Get()
  get(): WorldResponse {
    return { islands: ISLANDS.map((island) => ({ id: island.id, state: island.initialState })) };
  }
}
