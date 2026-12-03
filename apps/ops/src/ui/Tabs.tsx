import { useId, useRef, type KeyboardEvent, type ReactNode } from 'react';

export interface TabItem<T extends string> { id: T; label: string }

/** Pestañas WAI-ARIA (máximo cuatro): flechas, Inicio y Fin mueven y activan. */
export function Tabs<T extends string>({ label, tabs, value, onChange, children }: {
  label: string; tabs: readonly TabItem<T>[]; value: T; onChange: (value: T) => void; children: ReactNode;
}) {
  const base = useId();
  const refs = useRef(new Map<T, HTMLButtonElement>());
  const move = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = tabs.findIndex(tab => tab.id === value);
    const last = tabs.length - 1;
    const next = event.key === 'ArrowRight' ? (index === last ? 0 : index + 1)
      : event.key === 'ArrowLeft' ? (index === 0 ? last : index - 1)
        : event.key === 'Home' ? 0 : event.key === 'End' ? last : null;
    if (next === null) return;
    event.preventDefault();
    const tab = tabs[next]!;
    onChange(tab.id);
    refs.current.get(tab.id)?.focus();
  };
  return (
    <div className="tabs">
      <div role="tablist" aria-label={label} className="tablist" onKeyDown={move}>
        {tabs.map(tab => (
          <button key={tab.id} type="button" role="tab" id={`${base}-${tab.id}`} aria-selected={tab.id === value}
            aria-controls={`${base}-panel`} tabIndex={tab.id === value ? 0 : -1} className="tab"
            ref={node => { if (node) refs.current.set(tab.id, node); else refs.current.delete(tab.id); }}
            onClick={() => onChange(tab.id)}>
            {tab.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`${base}-panel`} aria-labelledby={`${base}-${value}`} className="tabpanel" tabIndex={0}>
        {children}
      </div>
    </div>
  );
}
