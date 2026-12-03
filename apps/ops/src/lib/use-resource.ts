import { useCallback, useEffect, useRef, useState } from 'react';
import { isAbort, toApiError, type ApiError } from '../api/http';

export interface Resource<T> {
  data: T | undefined;
  error: ApiError | undefined;
  loading: boolean;
  /** Hora local (ms) del último dato correcto. */
  updatedAt: number | undefined;
  reload: () => void;
}

interface State<T> { key: string | null; data: T | undefined; error: ApiError | undefined; loading: boolean; updatedAt: number | undefined }

/**
 * Carga un recurso por clave. Aborta la petición anterior al cambiar la clave o recargar, conserva el
 * último dato si una recarga falla y, con `refreshMs`, refresca solo mientras la pestaña está visible.
 */
export function useResource<T>(key: string | null, load: (signal: AbortSignal) => Promise<T>,
  refreshMs?: number): Resource<T> {
  const loader = useRef(load);
  loader.current = load;
  const controller = useRef<AbortController | null>(null);
  const [state, setState] = useState<State<T>>({ key, data: undefined, error: undefined, loading: key !== null, updatedAt: undefined });

  const run = useCallback((runKey: string) => {
    controller.current?.abort();
    const abort = new AbortController();
    controller.current = abort;
    setState(previous => previous.key === runKey ? { ...previous, loading: true }
      : { key: runKey, data: undefined, error: undefined, loading: true, updatedAt: undefined });
    loader.current(abort.signal).then(
      data => { if (!abort.signal.aborted) setState({ key: runKey, data, error: undefined, loading: false, updatedAt: Date.now() }); },
      (error: unknown) => {
        if (abort.signal.aborted || isAbort(error)) return;
        setState(previous => ({ ...previous, key: runKey, error: toApiError(error), loading: false }));
      });
  }, []);

  useEffect(() => {
    if (key === null) {
      controller.current?.abort();
      setState({ key: null, data: undefined, error: undefined, loading: false, updatedAt: undefined });
      return undefined;
    }
    run(key);
    return () => controller.current?.abort();
  }, [key, run]);

  useEffect(() => {
    if (key === null || !refreshMs) return undefined;
    let timer: number | undefined;
    const schedule = () => {
      window.clearTimeout(timer);
      if (document.visibilityState === 'visible') timer = window.setTimeout(() => { run(key); schedule(); }, refreshMs);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') { run(key); schedule(); }
      else { window.clearTimeout(timer); controller.current?.abort(); setState(previous => ({ ...previous, loading: false })); }
    };
    schedule();
    document.addEventListener('visibilitychange', onVisibility);
    return () => { window.clearTimeout(timer); document.removeEventListener('visibilitychange', onVisibility); };
  }, [key, refreshMs, run]);

  const reload = useCallback(() => { if (key !== null) run(key); }, [key, run]);
  const current = state.key === key;
  return {
    data: current ? state.data : undefined,
    error: current ? state.error : undefined,
    loading: current ? state.loading : key !== null,
    updatedAt: current ? state.updatedAt : undefined,
    reload,
  };
}

/** Reloj de pantalla para textos relativos («Actualizado hace 12 s»). */
export function useNow(intervalMs = 5000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(timer);
  }, [intervalMs]);
  return now;
}

export function useMedia(query: string): boolean {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const update = () => setMatches(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, [query]);
  return matches;
}
