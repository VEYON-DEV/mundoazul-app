import { AppState } from 'react-native';
import { Recognition } from './native';

export type MicPermission = 'granted' | 'denied' | 'undetermined';

/** Automatic invitations only inspect permission; a foreground gesture may ask. */
export function capturePermission(recognizer:{permission(ask:boolean):Promise<MicPermission>},manual:boolean,foreground:boolean){
  return recognizer.permission(manual&&foreground);
}

/** Android puede pausar la app incluso al pedir otra vez un permiso ya concedido. */
export class MicPermissions {
  private request: Promise<MicPermission> | null = null;
  get requesting(): boolean { return this.request !== null; }

  async check(ask: boolean): Promise<MicPermission> {
    if (!Recognition) return 'denied';
    try {
      const current = await Recognition.getPermissionsAsync();
      if (current.granted) return 'granted';
      if (!ask || !current.canAskAgain) return current.canAskAgain ? 'undetermined' : 'denied';
      this.request ??= this.ask().finally(() => { this.request = null; });
      return await this.request;
    } catch { return 'denied'; }
  }

  private async ask(): Promise<MicPermission> {
    const result = await Recognition!.requestPermissionsAsync();
    // La resolución del permiso puede adelantarse al onHostResume de Android.
    if (AppState.currentState !== 'active') await waitForForeground();
    return result.granted ? 'granted' : result.canAskAgain ? 'undetermined' : 'denied';
  }
}

export function waitForForeground(): Promise<void> {
  if (AppState.currentState === 'active') return Promise.resolve();
  return new Promise((resolve) => {
    const timer = setTimeout(() => { sub.remove(); resolve(); }, 2000);
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      clearTimeout(timer); sub.remove(); resolve();
    });
  });
}
