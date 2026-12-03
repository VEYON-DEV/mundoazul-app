import { requireOptionalNativeModule } from 'expo';
import { AppRegistry, Platform } from 'react-native';
import type { AppOpenResult, AppWakeState, CompanionEvent, CompanionPortraits, CompanionPresentation, CompanionStatus } from './types';
import type { ScreenObservation,ScreenRect } from '@mundoazul/shared';
export type { AppOpenResult, AppWakeState, CompanionControls, CompanionPortraits } from './types';

export interface CompanionNative {
  status(): Promise<CompanionStatus>;
  start3d?(id: string, revision: string, base64: string): Promise<CompanionStatus>;
  replaceHead?(id: string, expectedRevision: string, revision: string, base64: string): Promise<boolean>;
  start(id: string, portraits: CompanionPortraits): Promise<CompanionStatus>;
  stop(id: string): Promise<void>;
  hide?(id:string):Promise<void>;
  configureWake?(id:string,enabled:boolean):Promise<CompanionStatus>;
  /** «hola» dentro de la app: encendido (preferencia, permiso, app activa) y fase ('idle' en calma). */
  configureAppWake?(enabled:boolean,phase:'idle'|'busy'):Promise<AppWakeState>;
  openObservationSettings?():Promise<void>;
  openAssistantSettings?():Promise<void>;
  configureScreen?(id:string,enabled:boolean):Promise<CompanionStatus>;
  observeScreenImage?(id:string):Promise<{available:boolean;observation?:ScreenObservation;reason?:string}>;
  observeScreen?(id:string):Promise<{available:boolean;observation?:ScreenObservation;reason?:string}>;
  pointScreen?(id:string,observationId:string,revision:number,alias:string|null,rect:ScreenRect|null):Promise<boolean>;
  /** Abre la app que la persona nombró (o su página de Play Store) mientras acompaña; nunca toca ni instala. */
  openApp?(id:string,name:string,store:boolean):Promise<AppOpenResult>;
  renew(id: string): Promise<boolean>;
  update(id: string, phase: string, caption: string, visible: boolean): Promise<void>;
  openSettings(): Promise<void>;
  addListener(name: 'onCompanionEvent', listener: (event: CompanionEvent) => void): { remove(): void };
  addListener(name: 'onAppWake', listener: (event: AppWakeState) => void): { remove(): void };
}
const native = Platform.OS === 'android' && Number(Platform.Version) >= 26 ? requireOptionalNativeModule<CompanionNative>('MundoCompanion') : null;
export const companionNative = native;
export function presentCompanion(id: string, presentation: CompanionPresentation) {
  return native?.update(id, presentation.phase, presentation.caption.slice(0, 240), presentation.visible);
}

// Keeps timers/network on the existing runtime while its Activity is paused.
// Native foreground service + heartbeat are the authority; never starts JS cold.
if (native) AppRegistry.registerHeadlessTask('MundoAzulCompanion', () => async ({ sessionId }: { sessionId: string }) => {
  await new Promise<void>((resolve) => {
    let finished = false;
    const end = () => { if (!finished) { finished = true; subscription.remove(); resolve(); } };
    const subscription = native.addListener('onCompanionEvent', (event) => {
      if (event.sessionId === sessionId && !event.active) end();
    });
    void native.status().then((state) => {
      if (!state.active || state.sessionId !== sessionId) end();
    }).catch(end);
  });
});
