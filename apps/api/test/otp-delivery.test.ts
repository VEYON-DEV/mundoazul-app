import { describe, expect, it } from 'vitest';
import { OtpThrottle } from '../src/auth/otp-delivery.js';

describe('OtpThrottle', () => {
  it('pide esperar 30 s entre envíos al mismo número', () => {
    const t = new OtpThrottle();
    expect(t.check('+51987654321', 0)).toBe(0);
    t.record('+51987654321', 0);
    expect(t.check('+51987654321', 10_000)).toBe(20);
    expect(t.check('+51987654321', 30_000)).toBe(0);
    expect(t.check('+51911111111', 10_000)).toBe(0);
  });

  it('corta en 5 envíos cada 30 minutos', () => {
    const t = new OtpThrottle();
    for (let i = 0; i < 5; i++) t.record('+51987654321', i * 60_000);
    expect(t.check('+51987654321', 5 * 60_000)).toBeGreaterThan(0);
    expect(t.check('+51987654321', 31 * 60_000)).toBe(0);
  });
});
