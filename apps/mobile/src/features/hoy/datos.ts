import { activityById, type ActivityId, type JourneySnapshot, type Reminder, type TodayResponse } from '@mundoazul/shared';

export function pasoDeHoy(date: string, journey: JourneySnapshot | null, challenges: TodayResponse['challenges']) {
  const plan = journey?.plans.find(({ state, outdated }) => state === 'active' && !outdated);
  const item = plan?.items
    .filter((task) => task.date === date && task.state === 'pending')
    .sort((a, b) => a.order - b.order)[0];
  const id = item?.activityId ?? challenges.find((challenge) => !challenge.done)?.activityId;
  const activity = id ? activityById(id) : undefined;
  if (!activity) return null;
  return {
    activityId: activity.id,
    titulo: activity.title,
    isla: activity.island,
    minutos: item?.minutes ?? activity.minutes,
    energia: activity.energy,
    planItemId: item?.id,
  };
}

export function agendaDeHoy(date: string, today: TodayResponse | null, reminders: readonly Reminder[]) {
  const medicinas = (today?.date === date ? today.doses : []).map((d) => ({
    tipo: 'medicina' as const, id: d.id, titulo: d.title, hora: d.time, tomada: d.taken,
  }));
  const citas = reminders.flatMap((r) => r.kind === 'cita' && r.date === date
    ? [{ tipo: 'cita' as const, id: r.id, titulo: r.title, hora: r.time ?? null }]
    : []);
  return [...medicinas, ...citas].sort((a, b) => (a.hora ?? '').localeCompare(b.hora ?? ''));
}

export function desafioDeHoy(challenge: { activityId: ActivityId; done: boolean }) {
  return { activityId: challenge.activityId, titulo: activityById(challenge.activityId)?.title ?? challenge.activityId, hecho: challenge.done };
}
