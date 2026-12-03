import { describe, expect, it } from 'vitest';
import { formatDuration, formatMoney, initials, shortId, sumDecimals } from '../src/lib/format';
import { activityStatus, activitySummary, attemptStatus, jobStatus, turnStatus } from '../src/lib/status';

describe('montos exactos', () => {
  it('suma decimales en texto sin pérdida de punto flotante', () => {
    expect(sumDecimals(['0.1', '0.2'])).toBe('0.3');
    expect(sumDecimals(['0.000412', '0.0031', '0.000845'])).toBe('0.004357');
    expect(sumDecimals(['12345678901234567890.000001', '0.000009'])).toBe('12345678901234567890.00001');
    expect(sumDecimals([])).toBe('0');
  });

  it('rechaza montos que no son decimales', () => {
    expect(() => sumDecimals(['1e-3'])).toThrow();
  });

  it('nunca presenta un monto desconocido como cero', () => {
    expect(formatMoney(null)).toBe('Sin precio');
    expect(formatMoney('0.084')).toContain('0.084');
    expect(formatMoney('0.000014')).toContain('0.000014');
    expect(formatMoney('abc')).toBe('Monto ilegible');
  });
});

describe('formato operativo', () => {
  it('muestra duraciones legibles y desconocido explícito', () => {
    expect(formatDuration(416)).toBe('416 ms');
    expect(formatDuration(27_000)).toBe('27.0 s');
    expect(formatDuration(125_000)).toBe('2 min 5 s');
    expect(formatDuration(null)).toBe('Desconocido');
  });

  it('abrevia ids y arma monogramas', () => {
    expect(shortId('51dfb110-aaaa-4bbb-8ccc-000000000000')).toBe('51dfb110');
    expect(initials('Rosa Quispe Huamán')).toBe('RH');
    expect(initials('')).toBe('?');
  });
});

describe('vocabulario de estado', () => {
  it('traduce estados conocidos con tono y texto', () => {
    expect(turnStatus('failed')).toEqual({ label: 'Falló', tone: 'error' });
    expect(activityStatus('unknown').tone).toBe('unknown');
    expect(jobStatus('accepted').label).not.toBe(jobStatus('completed').label);
    expect(attemptStatus('admitted').label).toBe('Admitido, sin resultado');
  });

  it('marca estados nuevos del servidor como no reconocidos, sin inventar significado', () => {
    expect(attemptStatus('throttled')).toEqual({ label: 'Estado no reconocido: throttled', tone: 'unknown' });
    expect(turnStatus('toString').tone).toBe('unknown');
  });

  it('resume llamadas sin confundir desconocido con fallo', () => {
    expect(activitySummary([{ status: 'completed' }, { status: 'unknown' }])).toBe('2 herramientas · 1 desconocida');
    expect(activitySummary([])).toBe('Sin herramientas');
  });
});
