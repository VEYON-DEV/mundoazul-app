import { BadRequestException, Body, Controller, Delete, Get, HttpCode, Inject, Param, ParseUUIDPipe, Post, Put, UseGuards } from '@nestjs/common';
import { assessmentSchema, completeActivitySchema, DAY_COUNTERS, type DayCounter, dayCounterSchema, reminderInputSchema } from '@mundoazul/shared';
import type { AuthSession } from '../auth/auth.js';
import { CurrentSession, SessionGuard } from '../auth/session.guard.js';
import { parseBody } from '../validation.js';
import { AgendaService } from './agenda.service.js';
import { JuegoService } from './juego.service.js';

/** Desafíos, progreso, agenda, evaluación y tienda. Sin sondeo: la app pide al abrir y al actuar. */
@Controller()
@UseGuards(SessionGuard)
export class JuegoController {
  constructor(
    @Inject(JuegoService) private readonly juego: JuegoService,
    @Inject(AgendaService) private readonly agenda: AgendaService,
  ) {}

  @Get('today')
  today(@CurrentSession() s: AuthSession) {
    return this.juego.today(s.user.id);
  }

  @Put('today/counters/:key')
  @HttpCode(204)
  async setCounter(@CurrentSession() s: AuthSession, @Param('key') key: string, @Body() body: unknown) {
    if (!(DAY_COUNTERS as readonly string[]).includes(key)) throw new BadRequestException('Contador desconocido.');
    await this.juego.setCounter(s.user.id, key as DayCounter, parseBody(dayCounterSchema, body).value);
  }

  @Get('progress')
  progress(@CurrentSession() s: AuthSession) {
    return this.juego.progress(s.user.id);
  }

  @Post('activities/:id/complete')
  @HttpCode(200)
  complete(@CurrentSession() s: AuthSession, @Param('id') id: string, @Body() body: unknown) {
    return this.juego.complete(s.user.id, id, parseBody(completeActivitySchema, body ?? {}),s.session.id);
  }

  @Put('assessment')
  @HttpCode(204)
  async assessment(@CurrentSession() s: AuthSession, @Body() body: unknown) {
    await this.juego.saveAssessment(s.user.id, parseBody(assessmentSchema, body),s.session.id);
  }

  @Post('shop/:item/buy')
  @HttpCode(200)
  buy(@CurrentSession() s: AuthSession, @Param('item') item: string) {
    return this.juego.buy(s.user.id, item);
  }

  @Get('reminders')
  reminders(@CurrentSession() s: AuthSession) {
    return this.agenda.list(s.user.id);
  }

  @Post('reminders')
  addReminder(@CurrentSession() s: AuthSession, @Body() body: unknown) {
    return this.agenda.add(s.user.id, parseBody(reminderInputSchema, body));
  }

  @Delete('reminders/:id')
  @HttpCode(204)
  async removeReminder(@CurrentSession() s: AuthSession, @Param('id', ParseUUIDPipe) id: string) {
    await this.agenda.remove(s.user.id, id);
  }
}
