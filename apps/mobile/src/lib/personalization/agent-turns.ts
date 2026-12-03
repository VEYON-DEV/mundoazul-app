const listeners = new Set<() => void>();

/** Terminó una respuesta del avatar: sus herramientas pudieron cambiar la ficha, el cuaderno o tu nombre. */
export function agentTurnFinished(): void {
  for (const listener of listeners) {
    try { listener(); } catch { /* Una vista que no pudo recargar no frena a las demás. */ }
  }
}

export function onAgentTurnFinished(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
