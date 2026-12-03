/** Solo clasifica errores; no expone mensajes nativos ni cuerpos del proveedor. */
export function dictationError(error: unknown, source: 'capture' | 'transport'): string {
  const value = error && typeof error === 'object' ? error as { code?: unknown; message?: unknown; status?: unknown } : {};
  if (source === 'capture') {
    const code = `${value.code ?? ''} ${value.message ?? ''}`;
    if (code.includes('permission-required')) return 'not-allowed';
    if (code.includes('foreground-required')) return 'foreground';
    if (/capture-(?:busy|stopping)/.test(code)) return 'busy';
    return 'audio-capture';
  }
  if (value.status === 409 || value.status === 429) return 'busy';
  return 'network';
}
