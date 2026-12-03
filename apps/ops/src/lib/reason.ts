// Motivo auditado de una acción de operador (guardar, restaurar, reintentar). El servidor exige 1 a 280
// caracteres tras recortar; se valida igual antes de enviar.
export const REASON_MAX = 280;

export const reasonError = (reason: string, missing = 'Escribe el motivo del cambio.'): string | null => {
  const trimmed = reason.trim();
  if (!trimmed) return missing;
  return trimmed.length > REASON_MAX ? `Máximo ${REASON_MAX} caracteres.` : null;
};
