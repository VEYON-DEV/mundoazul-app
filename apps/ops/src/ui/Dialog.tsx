import {
  createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode,
} from 'react';
import { setLeaveGuard } from '../app/router';
import { Icon, type IconName } from './Icon';

interface HostContext {
  titleId: string;
  subtitleId: string;
  confirming: boolean;
  requestClose: () => void;
  keepEditing: () => void;
  discard: () => void;
  setDirty: (dirty: boolean) => void;
  overlay: ReactNode;
}

const Host = createContext<HostContext | null>(null);
const useHost = () => {
  const host = useContext(Host);
  if (!host) throw new Error('DialogFrame fuera de ModalHost');
  return host;
};

/** Marca el diálogo como borrador sin guardar: cerrar pedirá confirmación dentro del mismo diálogo. */
export function useDirtyGuard(dirty: boolean) {
  const { setDirty } = useHost();
  useEffect(() => { setDirty(dirty); return () => setDirty(false); }, [dirty, setDirty]);
}

/** Lleva el foco al título del diálogo, p. ej. al salir de un paso cuyo botón deja de existir. */
export function useFocusTitle(): () => void {
  const { titleId } = useHost();
  return useCallback(() => document.getElementById(titleId)?.focus(), [titleId]);
}

/**
 * Único diálogo modal de la app (`<dialog>` nativo con showModal): fondo inerte, Escape y clic en el fondo
 * cierran, el foco entra al título o al primer campo y vuelve al disparador al cerrar.
 */
export function ModalHost({ open, contentKey, onRequestClose, fallbackFocus, overlay, children }: {
  open: boolean; contentKey: string; onRequestClose: () => void; fallbackFocus?: () => HTMLElement | null;
  /** Panel bloqueante (sesión vencida) que tapa el contenido sin desmontarlo. */
  overlay?: ReactNode; children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const returnTo = useRef<HTMLElement | null>(null);
  const pressedBackdrop = useRef(false);
  const dirtyRef = useRef(false);
  const openRef = useRef(open);
  openRef.current = open;
  const closeRef = useRef(onRequestClose);
  closeRef.current = onRequestClose;
  const fallbackRef = useRef(fallbackFocus);
  fallbackRef.current = fallbackFocus;
  const [confirming, setConfirming] = useState(false);
  const titleId = useId();
  const subtitleId = useId();

  const setDirty = useCallback((dirty: boolean) => { dirtyRef.current = dirty; }, []);
  const requestClose = useCallback(() => { if (dirtyRef.current) setConfirming(true); else closeRef.current(); }, []);
  const keepEditing = useCallback(() => setConfirming(false), []);
  const discard = useCallback(() => { dirtyRef.current = false; setConfirming(false); closeRef.current(); }, []);

  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) {
        returnTo.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        dialog.showModal();
        document.documentElement.classList.add('modal-open');
      }
      const field = dialog.querySelector<HTMLElement>('[data-focus-field] :is(input, textarea, select):not(:disabled):not([type=hidden])');
      (field ?? dialog.querySelector<HTMLElement>('[data-dialog-title]'))?.focus();
      dialog.querySelector('.dialog-body')?.scrollTo({ top: 0 });
    } else if (dialog.open) {
      dialog.close();
      document.documentElement.classList.remove('modal-open');
      dirtyRef.current = false;
      setConfirming(false);
      const target = returnTo.current?.isConnected ? returnTo.current
        : fallbackRef.current?.() ?? document.querySelector<HTMLElement>('main [data-page-title]');
      target?.focus();
      returnTo.current = null;
    }
  }, [open, contentKey]);

  useEffect(() => {
    if (!open) return undefined;
    setLeaveGuard({ blocks: () => dirtyRef.current, onBlocked: () => setConfirming(true) });
    return () => setLeaveGuard(null);
  }, [open]);

  useEffect(() => () => document.documentElement.classList.remove('modal-open'), []);

  const context = useMemo<HostContext>(() => ({ titleId, subtitleId, confirming, requestClose, keepEditing, discard, setDirty, overlay }),
    [titleId, subtitleId, confirming, requestClose, keepEditing, discard, setDirty, overlay]);

  return (
    <dialog ref={ref} className="modal" aria-labelledby={titleId} aria-describedby={subtitleId}
      onCancel={event => { event.preventDefault(); requestClose(); }}
      onClose={() => {
        // El navegador puede cerrar sin permiso (Escape repetido): se reabre si hay un borrador.
        if (!openRef.current) return;
        if (dirtyRef.current) { ref.current?.showModal(); setConfirming(true); } else closeRef.current();
      }}
      onPointerDown={event => { pressedBackdrop.current = event.target === event.currentTarget; }}
      onClick={event => { if (pressedBackdrop.current && event.target === event.currentTarget) requestClose(); pressedBackdrop.current = false; }}>
      <Host.Provider value={context}>{open && children}</Host.Provider>
    </dialog>
  );
}

export type DialogSize = 's' | 'm' | 'l';
/** Vuelve, dentro del mismo diálogo, al contenido desde el que se llegó. */
export interface DialogBack { label: string; onClick: () => void }

export function DialogFrame({ size, icon, title, subtitle, badge, back, footer, focusField = false, children }: {
  size: DialogSize; icon?: IconName; title: string; subtitle?: ReactNode; badge?: ReactNode;
  back?: DialogBack; footer?: ReactNode; focusField?: boolean; children: ReactNode;
}) {
  const host = useHost();
  const blocked = host.confirming || host.overlay !== undefined && host.overlay !== null;
  return (
    <div className={`dialog-frame size-${size}`}>
      <header className="dialog-head">
        {back && (
          <button type="button" className="icon-btn" onClick={back.onClick} aria-label={`Volver a ${back.label}`} disabled={blocked}>
            <Icon name="atras" size={20} />
          </button>
        )}
        {icon && <span className="dialog-icon"><Icon name={icon} size={32} /></span>}
        <div className="dialog-titles">
          <h2 id={host.titleId} className="dialog-title" tabIndex={-1} data-dialog-title>{title}</h2>
          <p id={host.subtitleId} className="dialog-subtitle">{subtitle}</p>
        </div>
        {badge}
        <button type="button" className="icon-btn" onClick={host.requestClose} aria-label="Cerrar">
          <Icon name="cerrar" size={20} />
        </button>
      </header>
      {host.overlay ? <div className="dialog-body">{host.overlay}</div> : host.confirming && <DiscardStep />}
      <div className="dialog-body" data-focus-field={focusField ? '' : undefined} hidden={blocked}>{children}</div>
      {footer && <footer className="dialog-foot" hidden={blocked}>{footer}</footer>}
    </div>
  );
}

function DiscardStep() {
  const host = useHost();
  const keepRef = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => keepRef.current?.focus(), []);
  return (
    <>
      <div className="dialog-body">
        <div className="step-panel" role="group" aria-labelledby="discard-title" aria-describedby="discard-text">
          <Icon name="alerta" size={40} />
          <h3 id="discard-title">¿Descartar cambios?</h3>
          <p id="discard-text">Lo que escribiste en este diálogo no se guardó. Si lo descartas, no se podrá recuperar.</p>
        </div>
      </div>
      <footer className="dialog-foot">
        <button type="button" className="btn btn-quiet" onClick={host.discard}>Descartar cambios</button>
        <button type="button" className="btn btn-primary" ref={keepRef} onClick={host.keepEditing}>Seguir editando</button>
      </footer>
    </>
  );
}
