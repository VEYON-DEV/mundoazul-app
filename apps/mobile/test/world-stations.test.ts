import { ACTIVITIES, ISLANDS, activitiesOf, type IslandId } from '@mundoazul/shared';
import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { stationsOf } from '../src/world/stations';
import { buildTrail, trailPath } from '../src/world/trail';
import type { IslandRuntime } from '../src/world/build-world';

vi.mock('../src/world/build-world', async () => {
  const three = await import('three');
  return { PORTAL_AT: new three.Vector3(8, 0, 10), VIEW: new three.Vector3(0, 0.5, 1).normalize() };
});
import { WorldController } from '../src/world/controller';
import { shotPose } from '../src/world/world-camera';

function island(id: IslandId, sleeping = false): IslandRuntime {
  return {
    meta: ISLANDS.find((i) => i.id === id)!, state: sleeping ? 'dormida' : 'abierta',
    center: new THREE.Vector3(), heart: new THREE.Vector3(0, 1, 0),
    greet: new THREE.Vector3(6.7, 0, 11.4),
    group: new THREE.Group(), portal: new THREE.Group(), size: 30, dist: 40, insideDist: 25,
    stations: stationsOf(id, [0, 1, 0]).map((s) => ({ activity: s.activity, pin: new THREE.Vector3(...s.at), focus: new THREE.Vector3(...s.at) })),
  };
}
afterEach(() => vi.useRealTimers());

describe('destinos del mundo publicados como datos', () => {
  it('mantiene una estación por actividad de su propia isla y en orden del catálogo', () => {
    const ids: string[] = [];
    for (const meta of ISLANDS) {
      const stations = stationsOf(meta.id, [0, 1, 0]);
      expect(stations.map((s) => s.activity)).toEqual(activitiesOf(meta.id).map((a) => a.id));
      for (const station of stations) {
        expect(station.at.every(Number.isFinite)).toBe(true);
        expect(station.path.flat().every(Number.isFinite)).toBe(true);
        ids.push(station.activity);
      }
    }
    expect(new Set(ids).size).toBe(ACTIVITIES.length);
  });
  it('cambiar de estación sigue el cruce común y conserva camino de regreso al portal', () => {
    const trail = buildTrail([[8, 2], [1, 2], [1, 0]], [[[2, -2], [0, -4]], [[7, 0]]]);
    expect(trailPath(trail, trail.ends[0]!, trail.ends[1]!)).toEqual([4, 3, 2, 5]);
    expect(trailPath(trail, trail.ends[1]!, 0)).toEqual([5, 2, 1, 0]);
    expect(trailPath(trail, 3, 3)).toEqual([3]);
    const fallback = buildTrail([[0, 0], [1, 1]], [[]]);
    expect(fallback.ends[0]).toBe(fallback.hub);
  });
});

describe('selección y transiciones de cámara', () => {
  it('solo selecciona dentro de una isla y no permite hacerlo durante la entrada/salida', async () => {
    vi.useFakeTimers();
    const controller = new WorldController([island('mente')], () => true);
    controller.select(1); expect(controller.ui.station).toBeNull();
    expect(controller.enter()).toBe(true);
    controller.select(1); expect(controller.ui.station).toBeNull();
    await vi.advanceTimersByTimeAsync(320);
    expect(controller.ui).toMatchObject({ mode: 'dentro', station: 0, busy: false });
    controller.select(1); expect(controller.ui.station).toBe(1);
    controller.select(99); controller.select(NaN);
    expect(controller.ui.station).toBe(1);
    controller.exit(); controller.select(0);
    expect(controller.ui.station).toBe(1);
    await vi.advanceTimersByTimeAsync(260);
    expect(controller.ui).toMatchObject({ mode: 'islas', station: null, busy: false });
  });
  it('flechas recorren las actividades y el reencuadre respeta movimiento reducido', async () => {
    vi.useFakeTimers();
    const place = island('mente');
    const controller = new WorldController([place], () => true);
    controller.enter(); await vi.advanceTimersByTimeAsync(320);
    controller.step(-1); expect(controller.ui.station).toBe(1);
    // Con movimiento reducido es un corte a la toma de esa estación, que la encuadra con su entorno.
    const framed = shotPose({ t: new THREE.Vector3(), p: new THREE.Vector3() }, place, 'estacion', 0.5, 0, 1);
    expect(controller.target.distanceTo(framed.t)).toBeLessThan(1e-9);
    expect(controller.position.distanceTo(framed.p)).toBeLessThan(1e-9);
    const flat = (v: THREE.Vector3) => new THREE.Vector2(v.x, v.z);
    const focus = flat(place.stations[1]!.focus);
    expect(flat(controller.target).distanceTo(focus)).toBeLessThan(flat(controller.target).distanceTo(flat(place.heart)));
    controller.step(1); expect(controller.ui.station).toBe(0);
    expect(controller.position.toArray().every(Number.isFinite)).toBe(true);
  });
  it('una isla dormida no se abre aunque tenga datos de actividades', () => {
    const controller = new WorldController([island('mente', true)], () => true);
    expect(controller.enter()).toBe(false);
    controller.step(1); expect(controller.ui.mode).toBe('islas');
  });
});
