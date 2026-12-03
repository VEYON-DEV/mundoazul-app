import type { NotebookPage } from '@mundoazul/shared';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import type { ScrollViewInstance, ViewInstance } from 'react-native';
import { moveFocus } from './focus';

/*
 * Lo que el asistente pidió mostrar: una página o una entrada (un dato de la
 * ficha, un objetivo, uno de sus pasos o una nota). El cuaderno lleva la hoja
 * hasta esa entrada, la marca y pone ahí el foco del lector; recién cuando la
 * entrada está de verdad a la vista (datos listos, sin diálogo encima y su
 * caja dentro de la parte visible de la hoja) avisa que se mostró. Si la
 * entrada no existe, nunca avisa. Abrir la ruta o montar la hoja no cuenta.
 */

/** Entrada a señalar; `alias: null` es la página entera (se comprueba su título). */
export interface FocusSpot {
  alias: string | null;
  step?: number;
}
export interface RenderedView {
  page: NotebookPage;
  focusAlias?: string;
  step?: number;
  revision: number;
}

interface Anchor {
  spot: FocusSpot;
  box: ViewInstance;
  /** Donde va el foco del lector (el título, o la fila accesible). */
  label: unknown;
}
/** Cada nuevo layout de la entrada pedida vuelve a intentar mostrarla. */
type Laid = Anchor & { seq: number };
interface FocusPort {
  /** Lo que se marca en la hoja: lo pedido ahora o lo último que se mostró en esta página. */
  marked: FocusSpot | null;
  attach(anchor: Anchor): void;
  detach(box: ViewInstance | null): void;
}

const FocusContext = createContext<FocusPort | null>(null);
const same = (a: FocusSpot | null, b: FocusSpot) => a !== null && a.alias === b.alias && a.step === b.step;
/** Al menos esto de la caja (su título) tiene que verse dentro de la hoja. */
const SEEN = 40;
/** Espacio sobre la entrada al llevarla arriba: que no quede pegada al borde. */
const ABOVE = 12;
/** Al cerrar un diálogo el foco vuelve a lo que lo abrió (a los 60 ms): se espera eso antes de mostrar. */
const AFTER_DIALOG = 150;

/**
 * Una entrada que se puede señalar. `box` va en su caja (para medirla y
 * marcarla) y `label` en lo que lee el lector; `marked` la resalta.
 */
export function useFocusAnchor(alias: string | null, step?: number) {
  const port = useContext(FocusContext);
  const box = useRef<ViewInstance>(null);
  const label = useRef<never>(null);
  const spot = { alias, step };
  const marked = Boolean(port && same(port.marked, spot));
  const attach = () => box.current && port?.attach({ spot, box: box.current, label: label.current ?? box.current });
  // Ya en pantalla cuando llega el pedido: no habrá otro layout, así que se avisa al marcarla.
  useEffect(() => {
    if (!marked) return;
    const node = box.current;
    attach();
    return () => port?.detach(node);
  }, [marked]); // eslint-disable-line react-hooks/exhaustive-deps
  return { box, label, marked, onLayout: marked ? attach : undefined };
}

/** El alias pedido ahora, para desplegar lo que lo esconde (lo guardado aparte). */
export const useFocusAlias = () => useContext(FocusContext)?.marked?.alias ?? null;

export interface NotebookFocusInput {
  page: NotebookPage;
  /** Validado por quien monta el cuaderno; `undefined` con `onRendered`: solo la página. */
  focus?: { alias: string; step?: number };
  onRendered?: (view: RenderedView) => void;
  /** Datos de esta página listos (no cargando, no error, no vacío por falta de API). */
  ready: boolean;
  revision: number | null;
  dialogOpen: boolean;
  scroll: RefObject<ScrollViewInstance | null>;
}

/**
 * Lleva la hoja a lo pedido y avisa una sola vez por pedido, solo con la
 * entrada visible. Un pedido sin `onRendered` (o de otra página) no se avisa.
 */
export function useNotebookFocus({ page, focus, onRendered, ready, revision, dialogOpen, scroll }: NotebookFocusInput) {
  const asked: FocusSpot | null = onRendered ? { alias: focus?.alias ?? null, step: focus?.alias ? focus.step : undefined } : null;
  const askedKey = asked ? `${page}|${asked.alias ?? ''}|${asked.step ?? ''}` : null;
  // Lo último mostrado sigue marcado en su página hasta cambiar de página o recibir otro pedido.
  const [held, setHeld] = useState<{ page: NotebookPage; spot: FocusSpot } | null>(null);
  const [anchor, setAnchor] = useState<Laid | null>(null);
  const done = useRef<string | null>(null);
  const live = useRef({ onRendered, revision, dialogOpen, askedKey });
  const closedAt = useRef(0);
  if (live.current.dialogOpen && !dialogOpen) closedAt.current = Date.now();
  live.current = { onRendered, revision, dialogOpen, askedKey };
  if (askedKey === null && done.current !== null) done.current = null;

  const marked = asked ?? (held?.page === page ? held.spot : null);
  const port: FocusPort = {
    marked,
    attach: (next) => setAnchor((prev) => ({ ...next, seq: (prev?.seq ?? 0) + 1 })),
    detach: (box) => setAnchor((prev) => (prev?.box === box ? null : prev)),
  };

  useEffect(() => {
    if (!asked || !askedKey || done.current === askedKey || !ready || revision === null || dialogOpen) return;
    if (!anchor || !same(asked, anchor.spot)) return;
    let cancelled = false;
    const stillAsked = () => !cancelled && live.current.askedKey === askedKey && !live.current.dialogOpen;
    void (async () => {
      const settle = closedAt.current + AFTER_DIALOG - Date.now();
      if (settle > 0) await new Promise((resolve) => setTimeout(resolve, settle));
      const view = scroll.current;
      const inner = view?.getInnerViewRef?.();
      if (!view || !inner) return;
      const at = await measureIn(anchor.box, inner);
      if (!at || !stillAsked()) return;
      // Una página entera se muestra desde arriba; una entrada, con su título arriba.
      view.scrollTo({ y: asked.alias === null ? 0 : Math.max(0, at.y - ABOVE), animated: false });
      await nextFrames();
      const [box, sheet] = await Promise.all([windowBox(anchor.box), windowBox(view as unknown as ViewInstance)]);
      if (!box || !sheet || !stillAsked() || !inView(box, sheet)) return;
      done.current = askedKey;
      if (asked.alias !== null) moveFocus(anchor.label);
      setHeld({ page, spot: asked });
      const { revision: now, onRendered: report } = live.current;
      report?.({ page, ...(asked.alias ? { focusAlias: asked.alias } : {}), ...(asked.step ? { step: asked.step } : {}), revision: now ?? revision });
    })();
    return () => {
      cancelled = true;
    };
  }, [asked?.alias, asked?.step, askedKey, anchor, ready, revision, dialogOpen, page, scroll]); // eslint-disable-line react-hooks/exhaustive-deps

  return port;
}

export function NotebookFocusProvider({ port, children }: { port: FocusPort; children: ReactNode }) {
  return <FocusContext.Provider value={port}>{children}</FocusContext.Provider>;
}

interface Box {
  y: number;
  height: number;
}

function measureIn(node: ViewInstance, ancestor: unknown): Promise<Box | null> {
  return new Promise((resolve) => {
    try {
      node.measureLayout(ancestor as Parameters<ViewInstance['measureLayout']>[0], (_x, y, _w, height) => resolve({ y, height }), () => resolve(null));
    } catch {
      resolve(null);
    }
  });
}

function windowBox(node: ViewInstance): Promise<Box | null> {
  return new Promise((resolve) => {
    try {
      node.measureInWindow((_x, y, width, height) => resolve(width > 0 && height > 0 ? { y, height } : null));
    } catch {
      resolve(null);
    }
  });
}

/** Dos cuadros: el desplazamiento ya se pintó y las medidas son las de pantalla. */
const nextFrames = () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));

/** El comienzo de la entrada (su título) cae dentro de la parte visible de la hoja. */
export function inView(box: Box, sheet: Box): boolean {
  const seen = Math.min(box.height, SEEN);
  return box.y >= sheet.y - 1 && box.y + seen <= sheet.y + sheet.height + 1;
}
