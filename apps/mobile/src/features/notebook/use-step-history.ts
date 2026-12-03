import type { MilestoneEntry } from '@mundoazul/shared';
import { useEffect, useRef, useState } from 'react';
import type { JourneyViewActions } from '../../lib/personalization/journey-view';
import { bringsNew, MAX_PAGES, mergeEntries, readPages, type PageLoader } from './step-history-pages';

/*
 * Las anotaciones anteriores de un paso, pedidas al servidor (las más nuevas
 * primero) cuando la hoja solo trae las recientes. Se piden solo al tocar, y
 * un toque sigue de página en página hasta traer alguna que no se veía (las
 * primeras pueden repetir la hoja) o hasta que no haya más. Se pueden
 * cancelar; salir del cuaderno corta el pedido. Si el cuaderno cambia (por
 * ejemplo, al retirar una de ellas) se vuelven a leer las mismas páginas:
 * hasta tenerlas no se puede retirar ninguna, para no actuar sobre una
 * anotación vieja. Nada de esto suma ni resta avance: eso lo dice el servidor
 * en el estado del paso.
 */

export type HistoryLoader = NonNullable<JourneyViewActions['history']>;

export interface StepHistory {
  phase: 'idle' | 'loading' | 'ready' | 'error';
  /** Lo traído, de lo más nuevo a lo más viejo, sin repetir. */
  entries: MilestoneEntry[];
  /** Quedan anotaciones más viejas por traer. */
  more: boolean;
  /** Lo traído puede no estar al día (se está releyendo o no se pudo releer): no se retira nada. */
  stale: boolean;
  /** Se está releyendo lo ya traído porque el cuaderno cambió. */
  refreshing: boolean;
  /** Error al traer más (`more`) o al releer lo ya traído (`refresh`). */
  failed: 'more' | 'refresh' | null;
}

const IDLE: StepHistory = { phase: 'idle', entries: [], more: true, stale: false, refreshing: false, failed: null };

/** `inSheet`: las anotaciones de este paso que ya trae la hoja. */
export function useStepHistory(milestoneId: string, load: HistoryLoader | undefined, revision: number, inSheet: ReadonlySet<string>) {
  const [h, setH] = useState<StepHistory>(IDLE);
  const cursor = useRef<string | null>(null);
  const pages = useRef(0);
  const running = useRef<AbortController | null>(null);
  const seenRevision = useRef(revision);

  const start = () => {
    running.current?.abort();
    const controller = new AbortController();
    running.current = controller;
    return controller;
  };
  const finish = (controller: AbortController) => {
    if (running.current === controller) running.current = null;
  };
  const pagesOf = (l: HistoryLoader): PageLoader => (before, signal) => l(milestoneId, before, signal);

  /** Desde donde quedó, hasta traer algo que no esté en `known` o no haya más. */
  const more = async (known: ReadonlySet<string>) => {
    if (!load || running.current) return;
    const controller = start();
    setH((s) => ({ ...s, phase: 'loading', failed: null }));
    try {
      const read = await readPages(pagesOf(load), cursor.current, controller.signal, bringsNew(known));
      if (!read) return;
      cursor.current = read.next;
      pages.current += read.read;
      setH((s) => ({ ...s, phase: 'ready', entries: mergeEntries(s.entries, read.entries), more: read.next !== null, failed: null }));
    } catch {
      if (!controller.signal.aborted) setH((s) => ({ ...s, phase: 'error', failed: 'more' }));
    } finally {
      finish(controller);
    }
  };

  /** Relee las mismas páginas desde el principio; reemplaza todo de una vez al terminar. */
  const refresh = async () => {
    if (!load || pages.current === 0) return;
    const controller = start();
    const wanted = Math.min(pages.current, MAX_PAGES);
    setH((s) => ({ ...s, phase: 'ready', stale: true, refreshing: true, failed: null }));
    try {
      const read = await readPages(pagesOf(load), null, controller.signal, (r) => r.read >= wanted);
      if (!read) return;
      cursor.current = read.next;
      pages.current = read.read;
      setH({ phase: 'ready', entries: read.entries, more: read.next !== null, stale: false, refreshing: false, failed: null });
    } catch {
      if (!controller.signal.aborted) setH((s) => ({ ...s, phase: 'error', stale: true, refreshing: false, failed: 'refresh' }));
    } finally {
      finish(controller);
    }
  };

  useEffect(() => {
    if (seenRevision.current === revision) return;
    seenRevision.current = revision;
    void refresh();
  }, [revision]); // eslint-disable-line react-hooks/exhaustive-deps

  // Salir del cuaderno (o de la cuenta, que lo vuelve a montar) corta lo que se estaba pidiendo.
  useEffect(() => () => running.current?.abort(), []);

  // Lo que ya se ve: la hoja y lo traído aparte.
  const known = () => new Set([...inSheet, ...h.entries.map((e) => e.id)]);
  return {
    ...h,
    available: Boolean(load),
    loadMore: () => void more(known()),
    retry: () => void (h.failed === 'refresh' ? refresh() : more(known())),
    /** Deja de esperar más anotaciones: lo ya traído queda como estaba. */
    cancel: () => {
      running.current?.abort();
      running.current = null;
      setH((s) => ({ ...s, phase: pages.current ? 'ready' : 'idle', failed: null }));
    },
  };
}

export type StepHistoryController = ReturnType<typeof useStepHistory>;
