import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

const active = () => AppState.currentState === 'active';
const subscribe = (notify: () => void) => {
  const sub = AppState.addEventListener('change', notify);
  return () => sub.remove();
};

export const useForeground = () => useSyncExternalStore(subscribe, active, () => false);
