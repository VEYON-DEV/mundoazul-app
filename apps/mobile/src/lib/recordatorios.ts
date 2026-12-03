import { type Reminder, reminderSchedule } from '@mundoazul/shared';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import { useReminders } from '../api/game';
import { abrirDestino, avisoHref } from '../features/navegacion/destinos';

/*
 * Recordatorios en el celular (Torre del Tiempo, documento sección 10.7):
 * cada medicina a su hora, las citas 3 días, 1 día y 2 horas antes, y los
 * cumpleaños el mismo día. Usan las mismas reglas y los mismos textos que
 * dice tu personaje dentro de la app (reminderSchedule). Funcionan con la app
 * cerrada; al tocarlos se abre la actividad que corresponde.
 */

const CHANNEL = 'recordatorios';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

async function allowed(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  return (await Notifications.requestPermissionsAsync()).granted;
}

/** Vuelve a programar todos los avisos a partir de la agenda. */
async function schedule(reminders: readonly Reminder[]): Promise<void> {
  if (Platform.OS === 'web') return;
  await Notifications.cancelAllScheduledNotificationsAsync();
  if (reminders.length === 0 || !(await allowed())) return;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: 'Recordatorios',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 400, 200, 400],
    });
  }
  const now = Date.now();
  for (const r of reminders) {
    if (r.kind === 'medicina') {
      for (const time of r.times) {
        await Notifications.scheduleNotificationAsync({
          content: { title: 'Hora de tu medicina', body: `Toma tu ${r.title}. Cuando la tomes, avísame en MundoAzul.`, data: { url: '/actividad/medicinas' } },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DAILY,
            hour: Number(time.slice(0, 2)),
            minute: Number(time.slice(3, 5)),
            channelId: CHANNEL,
          },
        });
      }
      continue;
    }
    for (const notice of reminderSchedule(r)) {
      if (notice.at.getTime() <= now) continue;
      await Notifications.scheduleNotificationAsync({
        content: { title: r.kind === 'cita' ? 'Tu cita' : 'Fecha especial', body: notice.text, data: { url: '/actividad/agenda' } },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: notice.at, channelId: CHANNEL },
      });
    }
  }
}

/** Mantiene los avisos del celular al día con la agenda (solo cuando cambia) y abre la actividad al tocarlos. */
export function useReminderNotifications(): void {
  const reminders = useReminders();
  const last = useRef('');

  useEffect(() => {
    if (!reminders.data) return;
    const key = JSON.stringify(reminders.data);
    if (key === last.current) return;
    last.current = key;
    void schedule(reminders.data).catch(() => undefined);
  }, [reminders.data]);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    const open = (r: Notifications.NotificationResponse | null) => {
      const url = r?.notification.request.content.data?.url;
      const target = typeof url === 'string' ? avisoHref(url) : null;
      if (typeof target === 'object' && target?.pathname === '/actividad/[id]') router.push(target);
      else if (target) abrirDestino(router, target);
    };
    void Notifications.getLastNotificationResponseAsync().then(open);
    const sub = Notifications.addNotificationResponseReceivedListener(open);
    return () => sub.remove();
  }, []);
}
