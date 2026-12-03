import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { MENU, PINS } from '../src/features/account/account-places';
import { ACCOUNT_SPOTS } from '../src/features/account/account-model';
import { type AccountPlace, FULL_FRAME, fitZone, HEAD_Y, lensFor, type OverlayBand, PLACE_AT, placeOverlay, ZONES } from '../src/world/account-views';

// Las marcas de los rincones de la voz y de la cuenta, con la cámara real de la casa
// (como account-stage) y etiquetas del tamaño que miden en el celular: se ven todas,
// ninguna tapa a otra ni al globito. El inicio no tiene marcas: es el menú.
const ORDER: readonly AccountPlace[] = ['armario', 'radio', 'reloj', 'campana', 'ventana', 'album', 'llave', 'trofeo', 'planeta', 'cuaderno'];
const BODY = ORDER.length * 3;

function project(zone: (typeof ZONES)[keyof typeof ZONES], width: number, height: number, band: OverlayBand) {
  const camera = new THREE.PerspectiveCamera(lensFor(width / height), width / height, 0.05, 50);
  // La cámara encuadra el rincón en la parte de la pantalla que deja libre la cabecera y el panel.
  const off = fitZone(camera.position, zone, { ...FULL_FRAME, top: band.top / height, bottom: band.bottom / height }, camera.fov, width / height);
  camera.lookAt(zone.center);
  camera.setViewOffset(width, height, off.x * width, off.y * height, width, height);
  camera.updateMatrixWorld();
  const at: number[] = [];
  const v = new THREE.Vector3();
  const put = (p: THREE.Vector3, flag: boolean) => {
    v.copy(p).project(camera);
    at.push((v.x + 1) * 0.5 * width, (1 - v.y) * 0.5 * height);
    if (flag) at.push(v.z < 1 ? 1 : 0);
  };
  for (const place of ORDER) put(PLACE_AT[place], true);
  put(new THREE.Vector3(zone.stand.x, HEAD_Y, zone.stand.z), false);
  put(new THREE.Vector3(zone.stand.x, 0, zone.stand.z), false);
  return at;
}

/** Ancho y alto de una etiqueta: ícono, texto en negrita y su relleno (×1,3 con texto grande). */
const labelSize = (text: string, scale: number) => [Math.round(46 + 9.6 * scale * text.length), Math.round(48 * Math.max(1, scale * 0.95))];
const overlap = (a: number[], b: number[]) => a[0]! < b[0]! + b[2]! && a[0]! + a[2]! > b[0]! && a[1]! < b[1]! + b[3]! && a[1]! + a[3]! > b[1]!;

describe('marcas de los rincones en el celular', () => {
  // Bajo la cabecera la casa conserva al menos el 45 % del alto; el panel va debajo.
  it.each([
    ['voz', 390, 844, 1],
    ['voz', 360, 740, 1.3],
    ['cuenta', 390, 844, 1],
    ['cuenta', 360, 740, 1.3],
  ] as const)('en %s a %sx%s (texto ×%s) se ven todas, sin taparse', (zone, width, height, scale) => {
    const pins = PINS[zone];
    const band: OverlayBand = { top: 96, bottom: 96 + Math.round(height * 0.45), width };
    const at = project(ZONES[zone], width, height, band);
    const sizes = pins.flatMap((p) => labelSize(p.label, scale));
    const out = placeOverlay(at, BODY, sizes, pins.map((p) => ORDER.indexOf(p.place) * 3), { w: 0, h: 0 }, band);
    const boxes = pins.map((_, i) => [out[3 + i * 4]!, out[4 + i * 4]!, sizes[i * 2]!, sizes[i * 2 + 1]!]);
    expect(pins.filter((_, i) => !Number.isFinite(boxes[i]![0]) || !Number.isFinite(out[5 + i * 4]!)).map((p) => p.label)).toEqual([]);
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) expect({ pair: [pins[i]!.label, pins[j]!.label], overlap: overlap(boxes[i]!, boxes[j]!) }).toMatchObject({ overlap: false });
      const [x, y, w, h] = boxes[i]!;
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x! + w!).toBeLessThanOrEqual(width);
      expect(y).toBeGreaterThanOrEqual(band.top);
      expect(y! + h!).toBeLessThanOrEqual(band.bottom);
    }
  });
});

describe('el menú de la casa', () => {
  it('el inicio no tiene marcas: seis botones, lo más usado primero, cada uno con nombre y pista', () => {
    expect(PINS.inicio).toEqual([]);
    expect(MENU.map((p) => p.label)).toEqual(['Mis mundos', 'Mi cuaderno', 'Mis logros', 'Mi personaje', 'Mi voz', 'Mi cuenta']);
    expect(new Set(MENU.map((p) => p.place)).size).toBe(MENU.length);
    for (const p of MENU) {
      expect(p.hint.length).toBeGreaterThan(0);
      expect(p.hint.length).toBeLessThanOrEqual(48);
      if (p.spot) expect(ACCOUNT_SPOTS).toContain(p.spot);
    }
  });
});
