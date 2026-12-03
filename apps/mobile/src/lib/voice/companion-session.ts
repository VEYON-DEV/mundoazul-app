let nextSession = 0;

/** Owns pending permission/start results as well as running sessions. No persistence. */
export class CompanionOwner {
  private current: { id: string; account: string; started: boolean } | null = null;
  begin(account: string): string {
    const id = `companion-${Date.now()}-${++nextSession}`;
    this.current = { id, account, started: false };
    return id;
  }
  owns(id: string, account: string | null): boolean {
    return this.current?.id === id && this.current.account === account;
  }
  accept(id: string, account: string | null): boolean {
    if (!this.owns(id, account)) return false;
    this.current = { ...this.current!, started: true };
    return true;
  }
  /** Permission dialogs can resume JS before native start. Ignore those reads and stale replies. */
  async readStatus<T>(read: () => Promise<T>): Promise<T | null> {
    const expected = this.current;
    if (expected && !expected.started) return null;
    const status = await read();
    return this.current === expected ? status : null;
  }
  stop(id?: string): boolean {
    if (id && this.current?.id !== id) return false;
    this.current = null;
    return true;
  }
}

/**
 * Encender Acompañarme para guiar en otra app: started, ya flota sobre otras apps;
 * setup, falta un permiso del celular y se abrió Ayuda del personaje con ese paso;
 * unavailable, este celular o esta cuenta no pueden ahora.
 */
export type GuidanceStart = 'started' | 'setup' | 'unavailable';
/** Un pedido de guía sigue valiendo para un inicio a mano poco después (tras dar un permiso). */
export const GUIDANCE_GOAL_TTL_MS = 15 * 60_000;
/** Lo que se pidió hacer en la otra app, en una línea y acotado, o null si no queda nada. */
export function guidanceGoal(text: string, max = 200): string | null {
  const goal = text.replace(/[\p{Cc}\p{Cf}]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, max).trim();
  return goal || null;
}
