import { describe, expect, it } from 'vitest';
import { priceUsage } from '../src/agent-runtime/runtime/pricing.js';

describe('provider cost provenance', () => {
  const pricing = { currency: 'USD' as const, source_url: 'https://provider.invalid/rates', checked_at: new Date().toISOString(),
    components: [{ unit: 'inputTokens' as const, price: 0.1, per: 1_000_000, minimum: 0, increment: 1 },
      { unit: 'outputTokens' as const, price: 0.5, per: 1_000_000, minimum: 0, increment: 1 }] };
  it('uses exact decimal arithmetic rather than float accumulation', () => {
    expect(priceUsage(pricing, { inputTokens: 1000, outputTokens: 1000 })).toBe('0.000600000000');
  });
  it('keeps absent prices and measurements unknown, including uncatalogued reasoning/cache', () => {
    expect(priceUsage(null, { inputTokens: 1000, outputTokens: 1000 })).toBeNull();
    expect(priceUsage(pricing, { inputTokens: 1000 })).toBeNull();
    expect(priceUsage(pricing, { inputTokens: 1000, outputTokens: 1000, reasoningTokens: 100 })).toBeNull();
  });
});
