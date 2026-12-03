import { ISLAND_IDS, type JourneySnapshot, type PersonalPlan, type PersonalPlanItem, type Reminder, type TodayResponse } from '@mundoazul/shared';
import { describe, expect, it } from 'vitest';
import { accountDataText } from '../src/features/account/account-name';
import { mensajeDeBono } from '../src/features/actividades/resultado-texto';
import { agendaDeHoy, pasoDeHoy } from '../src/features/hoy/datos';
import { listasDeIslas } from '../src/features/mundos/datos';
import { cambiarCompra, COMPRA_INICIAL, confirmacionDeCompra, itemsDeTienda } from '../src/features/tienda/compra';

const date = '2026-11-28';
const today: TodayResponse = {
  date, challenges: [{ activityId: 'agua', done: true }, { activityId: 'parejas', done: false }],
  bonus: false, notices: ['Mañana tienes una cita.'], doses: [{ id: 'med@08:00', title: 'Medicina', time: '08:00', taken: true }],
  needsAssessment: false, counters: {},
};

function tarea(id: string, changes: Partial<PersonalPlanItem> = {}): PersonalPlanItem {
  return { id, date, order: 0, goalId: null, milestoneId: null, activityId: 'rutina', minutes: 9, mode: 'standard', state: 'pending', ...changes };
}
function cuaderno(items: PersonalPlanItem[], changes: Partial<PersonalPlan> = {}): JourneySnapshot {
  return {
    revision: 1, factsRevision: 1, updatedAt: null, goals: [], assessments: [], notes: [],
    plans: [{
      id: 'plan', version: 1, state: 'active', factsRevision: 1, goalsRevision: 1, rulesVersion: 'personal-plan-1',
      startDate: date, days: 2, createdAt: `${date}T10:00:00Z`, warnings: [], items, ...changes,
    }],
  };
}

describe('Hoy', () => {
  it('usa el mismo anuncio de Medicinas cuando la toma completa una misión o da un bono', () => {
    expect(mensajeDeBono({ bonusReason: '¡Misión cumplida: A tiempo!', bonusCredits: 60 }))
      .toBe('¡Misión cumplida: A tiempo! Ganaste 60 de Energía Azul extra.');
    expect(mensajeDeBono({ bonusReason: null, bonusCredits: 0 })).toBeNull();
  });
  it('recomienda la primera práctica pendiente del plan para el día de Lima, con su id y duración', () => {
    const plan = cuaderno([
      tarea('despues', { order: 4 }), tarea('mañana', { date: '2026-11-29' }),
      tarea('hecha', { state: 'completed' }), tarea('no-disponible', { state: 'unavailable' }), tarea('siguiente', { order: 3 }),
    ]);
    expect(pasoDeHoy(date, plan, today.challenges)).toMatchObject({
      activityId: 'rutina', planItemId: 'siguiente', isla: 'movimiento', minutos: 9, energia: 60,
    });
  });

  it('recomienda el primer desafío pendiente si el plan no está en marcha o ya no aplica', () => {
    for (const plan of [null, cuaderno([tarea('borrador')], { state: 'draft' }), cuaderno([tarea('viejo')], { outdated: true })]) {
      expect(pasoDeHoy(date, plan, today.challenges)).toMatchObject({ activityId: 'parejas', planItemId: undefined });
    }
    expect(pasoDeHoy(date, cuaderno([]), [{ activityId: 'agua', done: true }])).toBeNull();
  });

  it('combina tomas confirmadas con citas del día, sin convertir avisos en citas', () => {
    const reminders: Reminder[] = [
      { id: 'long', kind: 'cita', title: 'Control', time: '11:00', date },
      { id: 'past', kind: 'cita', title: 'Ayer', date: '2026-11-27' },
      { id: 'birthday', kind: 'fecha', title: 'Cumpleaños', date },
    ];
    expect(agendaDeHoy(date, today, reminders)).toEqual([
      { tipo: 'medicina', id: 'med@08:00', titulo: 'Medicina', hora: '08:00', tomada: true },
      { tipo: 'cita', id: 'long', titulo: 'Control', hora: '11:00' },
    ]);
    expect(agendaDeHoy('2026-11-29', today, reminders)).toEqual([]);
  });
});

describe('Mundos', () => {
  it('usa el estado devuelto por el mundo y el catálogo para el total de actividades', () => {
    const { islas, dormidas } = listasDeIslas([{ id: 'vinculos', state: 'abierta' }, { id: 'mente', state: 'dormida' }]);
    expect(islas.find((isla) => isla.id === 'movimiento')).toMatchObject({ actividades: 3 });
    expect(islas.some((isla) => isla.id === 'vinculos')).toBe(true);
    expect(dormidas.some((isla) => isla.id === 'mente')).toBe(true);
    expect([...islas, ...dormidas].map((isla) => isla.id).sort()).toEqual([...ISLAND_IDS].sort());
  });
});

describe('Tienda', () => {
  it('pedir solo prepara la confirmación y cancelar no genera una compra', () => {
    const requested = cambiarCompra(COMPRA_INICIAL, { tipo: 'pedir', id: 'macetas' }, 100, []);
    expect(confirmacionDeCompra(requested, 100)).toEqual({ id: 'macetas', nombre: 'Macetas con flores', precio: 80, quedan: 20 });
    expect(cambiarCompra(requested, { tipo: 'cancelar' }, 100, [])).toEqual(COMPRA_INICIAL);
  });

  it('confirma una sola vez, y solo admite el resultado de esa compra', () => {
    const requested = cambiarCompra(COMPRA_INICIAL, { tipo: 'pedir', id: 'macetas' }, 120, []);
    const pending = cambiarCompra(requested, { tipo: 'confirmar' }, 120, []);
    expect(pending).toEqual({ fase: 'comprando', id: 'macetas' });
    expect(cambiarCompra(pending, { tipo: 'confirmar' }, 120, [])).toBe(pending);
    expect(cambiarCompra(pending, { tipo: 'pedir', id: 'banca' }, 120, [])).toBe(pending);
    expect(cambiarCompra(pending, { tipo: 'comprada', id: 'banca', quedan: 0 }, 120, [])).toBe(pending);
    expect(cambiarCompra(pending, { tipo: 'comprada', id: 'macetas', quedan: 40 }, 120, [])).toEqual({ fase: 'comprada', id: 'macetas', quedan: 40 });
    expect(cambiarCompra(pending, { tipo: 'error', id: 'macetas', mensaje: 'Intenta de nuevo.' }, 120, [])).toEqual({ fase: 'error', id: 'macetas', mensaje: 'Intenta de nuevo.' });
  });

  it('revalida saldo y propiedad al confirmar', () => {
    const requested = cambiarCompra(COMPRA_INICIAL, { tipo: 'pedir', id: 'macetas' }, 80, []);
    expect(cambiarCompra(requested, { tipo: 'confirmar' }, 79, [])).toMatchObject({ fase: 'error' });
    expect(cambiarCompra(requested, { tipo: 'confirmar' }, 80, ['macetas'])).toMatchObject({ fase: 'error' });
    expect(cambiarCompra(COMPRA_INICIAL, { tipo: 'pedir', id: 'macetas' }, 79, [])).toBe(COMPRA_INICIAL);
    expect(itemsDeTienda(70, ['macetas']).find((item) => item.id === 'macetas')).toMatchObject({ tuyo: true, faltan: 10 });
  });
});

describe('Mis datos', () => {
  it('muestra y anuncia Manuel una sola vez aunque el apodo cambie en espacios o mayúsculas', () => {
    expect(accountDataText({ name: 'Manuel', nickname: ' MANUEL ', phoneNumber: null })).toEqual({
      titulo: 'MANUEL', detalle: 'Sin número guardado', etiqueta: 'MANUEL. Sin número guardado',
    });
  });

  it('separa el apodo, el nombre y el número cuando son distintos', () => {
    expect(accountDataText({ name: ' Manuel  Pérez ', nickname: 'Manu', phoneNumber: '999123456' })).toEqual({
      titulo: 'Manu', detalle: 'Manuel Pérez · Celular 999123456', etiqueta: 'Manu. Manuel Pérez · Celular 999123456',
    });
  });
});
