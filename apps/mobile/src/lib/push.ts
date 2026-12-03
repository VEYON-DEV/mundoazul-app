import * as Notifications from 'expo-notifications';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { api } from '../api/http';

/*
 * Avisos de tu personaje con la app cerrada (Firebase). Al entrar con sesión, el celular crea el
 * canal «Avisos de tu personaje», pide una vez permiso para mostrar notificaciones y manda su token
 * a la API, que desde ahí le puede mandar lo que tu personaje programó (programar_aviso). Si
 * Firebase cambia el token se vuelve a mandar; al cerrar sesión se quita, para que el celular no
 * reciba avisos de otra cuenta. Un APK sin google-services.json simplemente no registra nada.
 * Tocar el aviso abre su ruta (data.url); eso lo atiende useReminderNotifications.
 */

/** El mismo canal que nombra la API en cada aviso. */
export const PUSH_CHANNEL = 'avisos';

let registered: string | null = null;

async function register(token: string): Promise<void> {
  await api('/me/push-device', { method: 'PUT', body: { token } });
  registered = token;
}

/** Registra este celular mientras la sesión está abierta (va en el layout de las pantallas con sesión). */
export function usePushRegistration(): void {
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    let alive = true;
    void (async () => {
      await Notifications.setNotificationChannelAsync(PUSH_CHANNEL, {
        name: 'Avisos de tu personaje',
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 400, 200, 400],
      });
      const permission = await Notifications.getPermissionsAsync();
      if (!permission.granted && permission.canAskAgain) await Notifications.requestPermissionsAsync();
      const { data } = await Notifications.getDevicePushTokenAsync();
      if (alive && typeof data === 'string') await register(data);
    })().catch(() => undefined);
    const sub = Notifications.addPushTokenListener(({ data }) => {
      if (typeof data === 'string') void register(data).catch(() => undefined);
    });
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
}

/** Antes de cerrar sesión: este celular deja de recibir los avisos de esta cuenta. */
export async function forgetPushDevice(): Promise<void> {
  if (!registered) return;
  const token = registered;
  await api('/me/push-device', { method: 'DELETE', body: { token } }).catch(() => undefined);
  registered = null;
}
