import type { AgentModel } from '@mundoazul/shared';
import type { LanguageUsage } from '../engine/model.js';

const SCALE = 1_000_000_000_000n;
/** Decimal ledger arithmetic. Unknown pricing or measurement always stays unknown. */
function scaled(value: number): bigint {
  if (!Number.isFinite(value) || value < 0) throw new Error('invalid_decimal');
  const expanded = value.toLocaleString('en-US', { useGrouping: false, maximumFractionDigits: 12 });
  if (Number(expanded) !== value) throw new Error('invalid_decimal');
  const [whole, fraction = ''] = expanded.split('.');
  return BigInt(whole!) * SCALE + BigInt(fraction.padEnd(12, '0'));
}
const ceil = (value: bigint, by: bigint): bigint => (value + by - 1n) / by;
export function priceUsage(pricing: AgentModel['pricing'], usage: LanguageUsage): string | null {
  if (!pricing) return null;
  let amount = 0n;
  try {
    for (const component of pricing.components) {
      const quantity = usage[component.unit];
      if (quantity === undefined) return null;
      const minimum = scaled(component.minimum), increment = scaled(component.increment);
      const measured = scaled(quantity), price = scaled(component.price), per = scaled(component.per);
      if (increment <= 0n || per <= 0n) return null;
      const rounded = ceil(measured > minimum ? measured : minimum, increment) * increment;
      amount += ceil(rounded * price, per);
    }
    const supplied = new Set(pricing.components.map(component => component.unit));
    // A reported charged dimension without a tariff cannot silently disappear from the total.
    for (const dimension of ['cachedInputTokens', 'reasoningTokens'] as const) {
      if ((usage[dimension] ?? 0) > 0 && !supplied.has(dimension)) return null;
    }
    return `${amount / SCALE}.${String(amount % SCALE).padStart(12, '0')}`;
  } catch { return null; }
}
