import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { ROOM } from '../src/world/account-layout';
import { fitZone, lensFor, ZONES, type AccountZone } from '../src/world/account-views';

const SCREENS = [[390, 844], [360, 740], [1440, 900]] as const;

describe('la casa se mira desde dentro y a altura humana', () => {
  it.each(SCREENS)('inicio a %sx%s no vuelve a una cámara de techo', (width, height) => {
    const camera = new Vector3();
    const zone = ZONES.inicio;
    fitZone(camera, zone, { left: 0, right: 1, top: 72 / height, bottom: 1 }, lensFor(width / height), width / height);
    const horizontal = Math.hypot(camera.x - zone.center.x, camera.z - zone.center.z);
    const pitch = Math.atan2(camera.y - zone.center.y, horizontal) * 180 / Math.PI;
    expect(camera.y).toBeGreaterThanOrEqual(1.35);
    expect(camera.y).toBeLessThanOrEqual(2.05);
    expect(pitch).toBeLessThanOrEqual(10);
  });

  for (const [width, height] of SCREENS) {
    it.each(Object.keys(ZONES) as AccountZone[])(`%s mantiene la cámara dentro de la sala a ${width}x${height}`, (name) => {
      const camera = new Vector3();
      fitZone(camera, ZONES[name], { left: 0, right: 1, top: 72 / height, bottom: 1 }, lensFor(width / height), width / height);
      expect(camera.x).toBeGreaterThan(ROOM.X0);
      expect(camera.x).toBeLessThan(ROOM.X1);
      expect(camera.z).toBeGreaterThan(ROOM.Z0);
      expect(camera.z).toBeLessThan(ROOM.Z1);
      expect(camera.y).toBeGreaterThan(0);
      expect(camera.y).toBeLessThan(ROOM.H);
    });
  }
});
