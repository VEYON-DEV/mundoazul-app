import { describe, expect, it } from 'vitest';
import type { WalkSnapshot } from '../modules/walk-session';
import { walkProgress } from '../src/features/actividades/movimiento/walk-progress';
import { foregroundWalk } from '../src/features/actividades/movimiento/walk-foreground';
const state: WalkSnapshot = { id: 'one', day: '2026-10-23', base: 7, lap: 7, elapsed: 190, status: 'fin' };
describe('avance de caminata', () => {
  it('limita el tiempo recuperado a los minutos restantes y conserva el avance del día', () => {
    expect(walkProgress(state)).toMatchObject({ elapsed: 180, lapSeconds: 600, dayTotal: 10, result: { score: 100, data: { minutos: 3 } } });
    expect(walkProgress({ ...state, elapsed: 61 })).toMatchObject({ dayTotal: 8, result: { score: 80, data: { minutos: 1 } } });
  });
  it('rechaza acciones tardías de otra cuenta o sesión y retira la anterior al cambiar cuenta', async () => {
    await foregroundWalk.start('a', JSON.stringify({ id: 'one', day: state.day, base: 0 }));
    expect(await foregroundWalk.command('b', 'one', 'finish')).toBeNull();
    expect(await foregroundWalk.command('a', 'old', 'discard')).toBeNull();
    expect(await foregroundWalk.status('a')).toMatchObject({ status: 'caminando' });
    await foregroundWalk.reconcileOwner('b');
    expect(await foregroundWalk.status('a')).toBeNull();
  });
});
