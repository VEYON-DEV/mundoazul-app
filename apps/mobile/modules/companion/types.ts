export type CompanionPhase = 'idle' | 'listening' | 'thinking' | 'talking' | 'error';
export interface CompanionPresentation {
  phase: CompanionPhase;
  caption: string;
  visible: boolean;
}
export type CompanionPortraits = Record<'idle' | 'listening' | 'thinking' | 'talking', string>;
export interface CompanionStatus {
  active: boolean;
  sessionId: string | null;
  overlayAllowed: boolean;
  reason: string;
  headRevision?: string | null;
  captureReady?: boolean;
  captureEpoch?: number;
  hidden?:boolean;
  wakeSupported?:boolean;
  wakeEnabled?:boolean;
  wakeListening?:boolean;
  wakeReason?:string;
  screenAllowed?:boolean;
  screenEnabled?:boolean;
  /** Por qué no puede mirar aunque esté encendida: este Android, el permiso de imagen o cómo terminó el último intento. */
  screenIssue?:string|null;
  assistantSelected?:boolean;
}
/** «hola» dentro de la app (Acompañarme apagado): su estado real y, al llamarlo, su número de llamado. */
export interface AppWakeState {
  supported: boolean;
  enabled: boolean;
  listening: boolean;
  reason: string;
  wake: number;
  action?: 'state' | 'wake';
}
/** Lo que Android hizo al pedir abrir una app; visible: null si la guía en la pantalla no puede confirmarlo. */
export interface AppOpenResult {
  status: 'opened' | 'store_page' | 'store_search' | 'not_installed' | 'ambiguous' | 'invalid' | 'unavailable';
  label?: string;
  names?: string[];
  visible?: boolean | null;
}
export interface CompanionEvent extends CompanionStatus {
  action?: 'listen' | 'pulse' | 'hold_start' | 'hold_end' | 'hold_cancel' | 'head_unavailable'|'wake'|'wake_state'|'hidden'|'screen_invalidated';
  observationId?:string;
}
export interface CompanionControls {
  supported: boolean;
  active: boolean;
  starting: boolean;
  overlayAllowed: boolean;
  portraitReady: boolean;
  message: string;
  start: () => void;
  stop: () => void;
  openSettings: () => void;
  hide?:()=>void;
  hidden?:boolean;
  wakeSupported?:boolean;
  wakeEnabled?:boolean;
  wakeListening?:boolean;
  screenAllowed?:boolean;
  wakeReason?:string;
  screenEnabled?:boolean;
  screenIssue?:string|null;
  assistantSelected?:boolean;
  openObservationSettings?:()=>void;
  setScreenEnabled?:(enabled:boolean)=>void;
  openAssistantSettings?:()=>void;
}
