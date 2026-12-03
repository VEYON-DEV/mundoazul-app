import type { AgentOpsCheckpoint } from '@mundoazul/shared';
import { toApiError } from '../../api/http';
import type { MemoryRetryRequest } from '../../api/ops';
import { reasonError } from '../../lib/reason';

/**
 * Qué se ofrece ante un resumen bloqueado. Reintentar exige bloqueo y objetivo de presión, como el servidor;
 * solo admin puede pedirlo. `null`: el resumen no está bloqueado.
 */
export type RepairAccess = 'offer' | 'admin_only' | 'no_target' | null;

export function repairAccess(checkpoint: AgentOpsCheckpoint, canEdit: boolean): RepairAccess {
  if (!checkpoint.blocked_reason) return null;
  if (checkpoint.pressure_target === null) return 'no_target';
  return canEdit ? 'offer' : 'admin_only';
}

export const retryReasonError = (reason: string): string | null => reasonError(reason, 'Escribe por qué reintentas el resumen.');

/** Cuerpo del reintento: la revisión que el operador revisó y el reconocimiento explícito del costo. */
export const retryRequest = (checkpoint: Pick<AgentOpsCheckpoint, 'revision'>, reason: string): MemoryRetryRequest =>
  ({ expected_revision: checkpoint.revision, reason: reason.trim(), acknowledge_cost: true });

/**
 * - `conflict`: el servidor no encoló porque el estado cambió (409).
 * - `rejected`: el servidor rechazó la solicitud antes de encolar.
 * - `uncertain`: no hubo respuesta clara; el trabajo pudo quedar en cola.
 */
export type RepairOutcome = 'conflict' | 'rejected' | 'uncertain';
export interface RepairFailure { outcome: RepairOutcome; title: string; text: string; canRevise: boolean }

/** Ningún fallo se reenvía solo: cada uno dice qué revisar antes de decidir otro intento. */
export function repairFailure(error: unknown): RepairFailure {
  const failure = toApiError(error);
  if (failure.kind === 'conflict') {
    return { outcome: 'conflict', title: 'No se encoló: el estado de la memoria cambió', canRevise: false,
      text: 'Puede haber un resumen en curso, otra revisión del resumen, ya no hay objetivo de presión o la persona no tiene '
        + 'una sesión reciente válida. Actualiza la memoria; si sigue bloqueada, la persona quizá necesite conversar o volver a entrar a la app.' };
  }
  if (['invalid', 'unauthorized', 'forbidden', 'busy', 'not_found', 'not_ported'].includes(failure.kind)) {
    return { outcome: 'rejected', title: 'No se encoló el reintento', text: failure.message,
      canRevise: ['invalid', 'unauthorized', 'busy'].includes(failure.kind) };
  }
  return { outcome: 'uncertain', title: 'No se confirmó si el reintento quedó en cola', canRevise: false,
    text: `${failure.message} Actualiza la memoria y los trabajos antes de decidir otro intento, para no duplicar un trabajo pagado.` };
}
