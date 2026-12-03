import { useIsFocused } from 'expo-router';
import { useLayoutEffect, useRef, useState } from 'react';
import { requestPreview } from './shared-cache';
import type { PreviewSource, PreviewState } from './types';

const EMPTY: PreviewState = { uri: null, pending: false, unavailable: false };

/** Rendering is demand-driven and stops admitting work when its screen loses focus. */
export function usePreview(source: PreviewSource | null): PreviewState {
  const focused = useIsFocused();
  const latest = useRef(source);
  latest.current = source;
  const key = focused ? source?.key : undefined;
  const scene = typeof source?.escena === 'object' ? source.escena : undefined;
  const persistir = scene?.persistir;
  const visible = scene?.visible;
  const [state, setState] = useState<PreviewState & { key?: string }>(EMPTY);
  useLayoutEffect(() => {
    if (!key || !latest.current) {
      setState(EMPTY);
      return;
    }
    let current = true;
    const lease = requestPreview(latest.current);
    setState({ key, uri: lease.uri ?? null, pending: !lease.uri, unavailable: false });
    if (!lease.uri) {
      lease.promise.then(
        (uri) => {
          if (current) setState({ key, uri, pending: false, unavailable: false });
        },
        () => {
          lease.release();
          if (current) setState({ key, uri: null, pending: false, unavailable: true });
        },
      );
    }
    return () => {
      current = false;
      lease.release();
    };
  }, [key, persistir, visible]);
  if (!key) return EMPTY;
  return state.key === key ? state : { uri: null, pending: true, unavailable: false };
}
