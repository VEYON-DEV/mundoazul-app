import * as SecureStore from 'expo-secure-store';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import { choosePassport, type Passport, readPassport } from './passport-model';
export { choosePassport, type Passport, weekOf, wheelToday } from './passport-model';

/*
 * La rueda que te dio tu doctora, guardada solo en este celular: en el almacén
 * seguro (fuera de las copias de seguridad en la nube) o, en web, en el
 * navegador. No se envía a ningún lado y la app nunca la elige ni la cambia sola:
 * la guardas al elegirla por primera vez en Mi rueda, o en Mi prueba física (al
 * confirmar la de la prueba o con «Ya tengo mi letra»).
 */

const KEY = 'mundoazul.rueda';

function read(): Passport | null {
  try {
    return readPassport(Platform.OS === 'web' ? (globalThis.localStorage?.getItem(KEY) ?? null) : SecureStore.getItem(KEY));
  } catch {
    return null;
  }
}

let passport = read();
const listeners = new Set<() => void>();

export const getPassport = (): Passport | null => passport;

/** Guarda la letra que confirmaste (Mi prueba física): la misma, pasadas las doce semanas, empieza otro programa. */
export function saveLetter(pick: { wheel: Passport['wheel']; plus: boolean }): void {
  setPassport(choosePassport(getPassport(), pick, new Date(), true));
}

export function setPassport(value: Passport | null): void {
  passport = value;
  for (const l of listeners) l();
  try {
    if (Platform.OS === 'web') {
      if (value) globalThis.localStorage?.setItem(KEY, JSON.stringify(value));
      else globalThis.localStorage?.removeItem(KEY);
    } else if (value) SecureStore.setItem(KEY, JSON.stringify(value));
    else void SecureStore.deleteItemAsync(KEY).catch(() => {});
  } catch {
    // Sin dónde guardar: se mantiene mientras la app esté abierta.
  }
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export function usePassport(): Passport | null {
  return useSyncExternalStore(subscribe, getPassport, getPassport);
}
