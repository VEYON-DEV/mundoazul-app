export interface EscenaGlState {
  live: symbol | null;
  captures: number;
  allowCaptureOverlap?: boolean;
}

type Event =
  | { kind: 'claim'; owner: symbol; allowCaptureOverlap?: boolean }
  | { kind: 'release'; owner: symbol }
  | { kind: 'queue' | 'done' };

export function nextEscenaGl(state: EscenaGlState, event: Event): EscenaGlState {
  switch (event.kind) {
    case 'claim': {
      if (state.live || (state.captures && !event.allowCaptureOverlap)) return state;
      return event.allowCaptureOverlap
        ? { ...state, live: event.owner, allowCaptureOverlap: true }
        : { ...state, live: event.owner };
    }
    case 'release': return state.live === event.owner ? { captures: state.captures, live: null } : state;
    case 'queue': return { ...state, captures: state.captures + 1 };
    case 'done': return { ...state, captures: Math.max(0, state.captures - 1) };
  }
}

/** Owns the single live canvas and tracks the offscreen renderer's lifetime. */
class EscenaGl {
  private state: EscenaGlState = { live: null, captures: 0 };
  private readonly listeners = new Set<() => void>();

  snapshot = () => this.state;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  private dispatch(event: Event) {
    const next = nextEscenaGl(this.state, event);
    if (next === this.state) return false;
    this.state = next;
    this.listeners.forEach((listener) => listener());
    return true;
  }

  claimLive(owner: symbol, allowCaptureOverlap = false) {
    if (!this.dispatch({ kind: 'claim', owner, allowCaptureOverlap })) return null;
    return () => { this.dispatch({ kind: 'release', owner }); };
  }

  queueCapture() {
    this.dispatch({ kind: 'queue' });
    return () => { this.dispatch({ kind: 'done' }); };
  }

  async waitForLiveRelease(allowCaptureOverlap = false) {
    const available = () => !this.state.live || (allowCaptureOverlap && this.state.allowCaptureOverlap);
    if (available()) return;
    await new Promise<void>((resolve) => {
      const unsubscribe = this.subscribe(() => {
        if (!available()) return;
        unsubscribe();
        resolve();
      });
    });
  }
}

export const escenaGl = new EscenaGl();
