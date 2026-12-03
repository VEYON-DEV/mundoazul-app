import type { CompleteResponse } from '@mundoazul/shared';

export function mensajeDeBono({ bonusReason, bonusCredits }: Pick<CompleteResponse, 'bonusReason' | 'bonusCredits'>) {
  return bonusReason ? `${bonusReason} Ganaste ${bonusCredits} de Energía Azul extra.` : null;
}
