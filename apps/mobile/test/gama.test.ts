import { beforeEach, expect, it, vi } from 'vitest';

const device = vi.hoisted(() => ({ os: 'android', read: vi.fn<() => string>() }));
vi.mock('react-native', () => ({ Platform: { get OS() { return device.os; } } }));
vi.mock('expo-file-system', () => ({ File: class { textSync() { return device.read(); } } }));

beforeEach(() => {
  vi.resetModules();
  device.os = 'android';
  device.read.mockReset();
});

it.each([[2 * 1024 * 1024, true], [3 * 1024 * 1024 - 1, true], [3 * 1024 * 1024, false], [4 * 1024 * 1024, false]])(
  'clasifica el total de %d KiB como gama baja = %s y lee el dato una sola vez', async (total, low) => {
    device.read.mockReturnValue(`MemTotal:       ${total} kB\nMemAvailable:    512000 kB`);
    const { esGamaBaja } = await import('../src/lib/gama');
    expect(esGamaBaja()).toBe(low);
    expect(esGamaBaja()).toBe(low);
    expect(device.read).toHaveBeenCalledOnce();
  },
);

it('usa el modo conservador si Android impide consultar la RAM', async () => {
  device.read.mockImplementation(() => { throw new Error('sin acceso'); });
  const { esGamaBaja } = await import('../src/lib/gama');
  expect(esGamaBaja()).toBe(true);
});

it('conserva la política normal en iOS sin consultar procfs', async () => {
  device.os = 'ios';
  const { esGamaBaja } = await import('../src/lib/gama');
  expect(esGamaBaja()).toBe(false);
  expect(device.read).not.toHaveBeenCalled();
});
