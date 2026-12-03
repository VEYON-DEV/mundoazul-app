import { DEFAULT_AVATAR, type ActivityId, type TodayResponse } from '@mundoazul/shared';
import { useQueryClient } from '@tanstack/react-query';
import { router, useIsFocused } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { todayKey, useCompleteActivity, useReminders, useToday } from '../../api/game';
import { useMe, useSession } from '../../api/queries';
import { success } from '../../lib/feedback';
import { limaHour } from '../../lib/lima-time';
import { useSceneMusic } from '../../lib/music/use-scene-music';
import { useNotebookActivity } from '../../lib/personalization/use-notebook-activity';
import { usePersonalJourney } from '../../lib/personalization/use-personal-journey';
import { useVoice } from '../../lib/voice/context';
import { mensajeDeBono } from '../actividades/resultado-texto';
import { activityHref } from '../navegacion/destinos';
import { useEnergia } from '../navegacion/modelo';
import { limaToday, longDate } from '../notebook/notebook-dates';
import { agendaDeHoy, desafioDeHoy, pasoDeHoy } from './datos';
import { useSaludoDeLlegada } from './use-saludo';

export function useHoyModelo() {
  const { data: me } = useMe();
  const today = useToday();
  const reminders = useReminders();
  const journey = usePersonalJourney();
  const launch = useNotebookActivity('hoy');
  const date = limaToday();
  const snapshot = today.data?.date === date ? today.data : null;
  const challenges = snapshot?.challenges ?? [];
  const siguientePaso = pasoDeHoy(date, journey.state.snapshot, challenges);
  const desafios = challenges.map(desafioDeHoy);
  const pending = desafios.filter((d) => !d.hecho).length;
  const hour = limaHour();
  const greeting = hour >= 5 && hour < 12 ? 'Buenos días' : hour >= 12 && hour < 19 ? 'Buenas tardes' : 'Buenas noches';
  const saludo = me?.profile.nickname ? `${greeting}, ${me.profile.nickname}.` : `${greeting}.`;
  const defaultLine = !desafios.length ? '¿Qué hacemos hoy?' : pending === 0
    ? '¡Ya completaste los desafíos de hoy!'
    : pending === 1 ? 'Tienes un desafío pendiente. ¿Empezamos?' : `Te quedan ${pending} desafíos de hoy. ¿Empezamos?`;
  const { tomar, tomando, error, mensaje } = useTomarMedicina();
  const linea = useSaludoDeLlegada(snapshot?.notices[0] ?? defaultLine, mensaje);
  const music = useSceneMusic('ciudad');
  const agenda = agendaDeHoy(date, snapshot, reminders.data ?? []).map((row) => {
    if (row.tipo === 'cita') return { ...row, abrir: () => router.push(activityHref('agenda', 'hoy')) };
    return {
      ...row,
      tomando: tomando === row.id,
      abrir: () => router.push(activityHref('medicinas', 'hoy')),
      tomar: row.tomada ? undefined : () => tomar(row.id, date),
    };
  });
  return {
    ...useEnergia(),
    avatar: me?.avatar ?? DEFAULT_AVATAR,
    saludo, linea, fecha: longDate(date), siguientePaso, agenda, desafios, music,
    preparando: launch.pending,
    /** Todavía no llega el día de hoy: no decir «ya hiciste lo que tocaba» ni «nada pendiente». */
    cargando: !snapshot && !today.error,
    error: error ?? launch.message ?? today.error?.message ?? reminders.error?.message ?? null,
    empezar: (id: ActivityId) => {
      if (!launch.pending) void launch.open(id, id === siguientePaso?.activityId ? siguientePaso.planItemId : undefined);
    },
  };
}

export type HoyProps = ReturnType<typeof useHoyModelo>;

function useTomarMedicina() {
  const mutation = useCompleteActivity();
  const client = useQueryClient();
  const session = useSession().data?.session.id;
  const { speak } = useVoice();
  const focused = useIsFocused();
  const live = useRef({ session, focused, speak });
  live.current = { session, focused, speak };
  const busy = useRef<string | null>(null);
  const [status, setStatus] = useState<{ id?: string; owner?: string; error?: string; mensaje?: string | null }>({});
  useEffect(() => {
    if (!focused) setStatus((current) => current.mensaje ? { ...current, mensaje: null } : current);
  }, [focused]);
  const tomar = async (id: string, date: string) => {
    if (busy.current || !session || date !== limaToday()) return;
    const row = client.getQueryData<TodayResponse>(todayKey);
    if (row?.date !== date || !row.doses.some((dose) => dose.id === id && !dose.taken)) return;
    busy.current = session;
    setStatus({ id, owner: session });
    try {
      const result = await mutation.mutateAsync({ id: 'medicinas', input: { data: { dose: id } } });
      if (live.current.session !== session) return;
      client.setQueryData<TodayResponse>(todayKey, (current) => current?.date === date
        ? { ...current, doses: current.doses.map((dose) => dose.id === id ? { ...dose, taken: true } : dose) }
        : current);
      success();
      const mensaje = live.current.focused ? mensajeDeBono(result) : null;
      const feedback = { owner: session, mensaje };
      setStatus(feedback);
      if (mensaje) void live.current.speak(mensaje).catch(() => false).then((played) => {
        if (played) setStatus((current) => current === feedback ? { owner: session } : current);
      });
    } catch (error) {
      if (live.current.session === session) setStatus({ owner: session, error: error instanceof Error ? error.message : 'No pude confirmar la toma.' });
    } finally {
      busy.current = null;
    }
  };
  return { tomar, ...(status.owner === session ? { tomando: status.id, error: status.error, mensaje: status.mensaje } : {}) };
}
