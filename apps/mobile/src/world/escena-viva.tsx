import { Component, type ReactNode, useCallback, useLayoutEffect, useRef, useState } from 'react';
import { escenaGl } from './escena-gl';
import { EscenaSurface } from './escena-superficie';
import type { EscenaVivaProps } from './escena-viva-types';

const CONTEXT_DEADLINE_MS = 8000;

export function EscenaViva({ owner, onListo, allowCaptureOverlap = false, ...props }: EscenaVivaProps) {
  const [leased, setLeased] = useState(false);
  const dispose = useRef<(() => Promise<unknown> | void) | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const active = useRef(false);
  const report = useRef(onListo);
  report.current = onListo;
  const notify = useRef((ready: boolean) => {
    if (!active.current) return;
    if (!ready) active.current = false;
    clearTimeout(timer.current);
    timer.current = undefined;
    report.current(ready);
  }).current;
  const startDeadline = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => notify(false), CONTEXT_DEADLINE_MS);
  }, [notify]);

  useLayoutEffect(() => {
    let release: (() => void) | null = null;
    let acquiring = false;
    const claim = () => {
      if (release || acquiring) return;
      acquiring = true;
      release = escenaGl.claimLive(owner, allowCaptureOverlap);
      acquiring = false;
      if (release) {
        active.current = true;
        startDeadline();
        setLeased(true);
      }
    };
    const unsubscribe = escenaGl.subscribe(claim);
    claim();
    return () => {
      unsubscribe();
      clearTimeout(timer.current);
      timer.current = undefined;
      active.current = false;
      const destroy = dispose.current;
      dispose.current = null;
      // Native context destruction precedes the next capture or live canvas.
      if (release) {
        const unlock = release;
        void Promise.resolve().then(() => destroy?.()).then(unlock, unlock);
      }
    };
  }, [owner, allowCaptureOverlap, startDeadline]);

  const onContextCreate = useCallback(() => {
    if (active.current) startDeadline();
  }, [startDeadline]);

  return leased ? (
    <SurfaceBoundary onError={() => notify(false)}>
      <EscenaSurface {...props} dispose={dispose} onListo={notify} onContextCreate={onContextCreate} />
    </SurfaceBoundary>
  ) : null;
}

class SurfaceBoundary extends Component<{ onError(): void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onError(); }
  render() { return this.state.failed ? null : this.props.children; }
}
