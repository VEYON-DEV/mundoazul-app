import type {
  ActivityId,
  CompleteActivityInput,
  CompleteResponse,
  DayCounter,
  ProgressResponse,
  Reminder,
  ReminderInput,
  ShopItemId,
  TodayResponse,
} from '@mundoazul/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import { api } from './http';
import { useSession } from './queries';

/*
 * Datos del juego: desafíos de hoy, progreso, agenda, tienda.
 * Sin sondeo periódico: se piden al abrir la pantalla y se refrescan solo
 * cuando la persona hace algo (completar, anotar, comprar).
 */

export const todayKey = ['today'] as const;
export const progressKey = ['progress'] as const;
export const progressKeyFor = (userId?: string, sessionId?: string) => [...progressKey, userId, sessionId] as const;
export const remindersKey = ['reminders'] as const;

export function useToday() {
  return useQuery({ queryKey: todayKey, queryFn: () => api<TodayResponse>('/today'), staleTime: 60_000 });
}

export function useProgress<T = ProgressResponse>(select?: (progress: ProgressResponse) => T) {
  const { data: auth } = useSession();
  const userId = auth?.user.id;
  const sessionId = auth?.session.id;
  return useQuery({
    queryKey: progressKeyFor(userId, sessionId),
    enabled: Boolean(userId && sessionId),
    queryFn: ({ signal }) => api<ProgressResponse>('/progress', { signal, sessionId }),
    select,
    staleTime: 60_000,
  });
}

/** Registra una actividad terminada. Devuelve la energía ganada y cómo creció la esfera. */
export function useCompleteActivity() {
  const qc = useQueryClient();
  const auth=useSession(),sessionId=auth.data?.session.id,userId=auth.data?.user.id;
  const ownerKey=JSON.stringify([userId,sessionId]),current=useRef(ownerKey);current.current=ownerKey;
  return useMutation({
    mutationFn: async ({ id, input }: { id: ActivityId; input?: CompleteActivityInput }) => {
      if(!sessionId||!userId)throw Error('Vuelve a entrar antes de guardar la actividad.');
      const started=current.current;
      const result=await api<CompleteResponse>(`/activities/${id}/complete`, { method: 'POST', body: input ?? {},sessionId });
      if(current.current!==started)throw Error('Tu sesión cambió. Revisa la actividad de esta cuenta.');
      return result;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: todayKey });
      void qc.invalidateQueries({ queryKey: progressKey });
    },
  });
}

/** Contador del día (vasos de agua, minutos caminados). Se lee desde useToday().data.counters. */
export function useSetDayCounter(key: DayCounter) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (value: number) => api<void>(`/today/counters/${key}`, { method: 'PUT', body: { value } }),
    onMutate: (value) => {
      // Se ve al instante; si falla, se vuelve a pedir.
      qc.setQueryData<TodayResponse>(todayKey, (d) => (d ? { ...d, counters: { ...d.counters, [key]: value } } : d));
    },
    onError: () => void qc.invalidateQueries({ queryKey: todayKey }),
  });
}

export function useReminders() {
  return useQuery({ queryKey: remindersKey, queryFn: () => api<Reminder[]>('/reminders'), staleTime: 5 * 60_000 });
}

export function useAddReminder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ReminderInput) => api<Reminder>('/reminders', { method: 'POST', body: input }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: remindersKey });
      void qc.invalidateQueries({ queryKey: todayKey });
    },
  });
}

export function useDeleteReminder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<void>(`/reminders/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: remindersKey });
      void qc.invalidateQueries({ queryKey: todayKey });
    },
  });
}

export function useBuy() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (item: ShopItemId) => api<{ credits: number }>(`/shop/${item}/buy`, { method: 'POST' }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: progressKey }),
  });
}
