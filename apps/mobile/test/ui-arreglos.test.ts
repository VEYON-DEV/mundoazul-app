import { describe, expect, it } from 'vitest';
import { cornerColumn } from '../src/features/account/account-model';
import { BUBBLE_AFTER_VOICE_MS, BUBBLE_GAP, BUBBLE_MIN_MS, bubbleLift, bubbleReadMs, bubbleTailX, bubbleTimeLeft } from '../src/features/juego/speech-bubble';

describe('globo de tu personaje en las islas', () => {
  const line = 'Esta es tu ciudad, Diego. ¡Mira, ahí estoy, frente a tu casa!';
  it('da 45 ms por letra para leer, y al menos 4 s', () => {
    expect(bubbleReadMs('Hola.')).toBe(BUBBLE_MIN_MS);
    expect(bubbleReadMs('x'.repeat(200))).toBe(9000);
  });
  it('sin voz se va cuando ya hubo tiempo de leerlo', () => {
    const clock = { text: line, shownAt: 1000, speaking: false, spokeAt: null, screenReader: false };
    expect(bubbleTimeLeft({ ...clock, now: 1000 })).toBe(BUBBLE_MIN_MS);
    expect(bubbleTimeLeft({ ...clock, now: 1000 + BUBBLE_MIN_MS + 1 })).toBe(0);
  });
  it('mientras habla se queda, y se va unos segundos después de terminar', () => {
    const clock = { text: line, shownAt: 0, screenReader: false };
    expect(bubbleTimeLeft({ ...clock, now: 9000, speaking: true, spokeAt: null })).toBeNull();
    // Terminó de decirlo a los 7 s: se queda 2,5 s más, aunque ya hubo tiempo de leerlo.
    expect(bubbleTimeLeft({ ...clock, now: 7000, speaking: false, spokeAt: 7000 })).toBe(BUBBLE_AFTER_VOICE_MS);
    // Una voz corta no lo saca antes del tiempo de lectura.
    expect(bubbleTimeLeft({ ...clock, now: 1500, speaking: false, spokeAt: 1500 })).toBe(BUBBLE_MIN_MS - 1500);
  });
  it('con lector de pantalla no se va solo', () => {
    expect(bubbleTimeLeft({ text: line, shownAt: 0, now: 60_000, speaking: false, spokeAt: null, screenReader: true })).toBeNull();
  });
});

describe('el globo no tapa a tu personaje', () => {
  // 360×740 con letra grande: el globo junto a la cabeza y tu personaje frente a su casa, detrás.
  const spot = [10, 374, 198, 544];
  const avatar = [180, 400, 220, 530, 1];
  it('en su lugar si no lo tapa', () => {
    expect(bubbleLift(spot, [250, 300, 290, 360, 1], 120, false)).toBe(0);
    // Si no se ve (o aún no se sabe dónde está), tampoco se mueve.
    expect(bubbleLift(spot, [180, 400, 220, 530, 0], 120, false)).toBe(0);
    expect(bubbleLift(spot, [], 120, false)).toBe(0);
  });
  it('si lo tapa, sube y queda encima de él, con la colita bajo su centro', () => {
    const dy = bubbleLift(spot, avatar, 120, false);
    expect(spot[3]! + dy).toBe(avatar[1]! - BUBBLE_GAP);
    expect(spot[1]! + dy).toBeGreaterThanOrEqual(120);
    expect(bubbleTailX(spot, [100, 400, 140, 530, 1], 14, 26)).toBe(120 - 10 - 7);
    // Más allá del borde del globo, la colita queda en su última esquina.
    expect(bubbleTailX(spot, avatar, 14, 26)).toBe(188 - 26 - 14);
  });
  it('si arriba no cabe bajo la cabecera, se queda junto a la cabeza', () => {
    expect(bubbleLift(spot, [180, 200, 220, 530, 1], 120, false)).toBe(0);
  });
  it('ya subido, no baja por unos pasos de tu personaje', () => {
    // Se corrió 12 px: todavía muy cerca de su lugar.
    const near = [210, 400, 250, 530, 1];
    near[0] = spot[2]! + 12;
    near[2] = near[0] + 40;
    expect(bubbleLift(spot, near, 120, false)).toBe(0);
    expect(bubbleLift(spot, near, 120, true)).toBeLessThan(0);
  });
});

describe('rincones de la cuenta en Mi casa', () => {
  it('su panel va a la derecha y tu personaje conserva su franja a la izquierda', () => {
    for (const [width, scale] of [[392, 1], [360, 1], [392, 1.3], [360, 1.3]] as const) {
      const column = cornerColumn(width, scale);
      expect(column).toBeGreaterThanOrEqual(216);
      expect(width - 12 - column).toBeGreaterThanOrEqual(96);
    }
    // Con letra grande se ensancha para que ninguna palabra se parta.
    expect(cornerColumn(392, 1.3)).toBeGreaterThan(cornerColumn(392, 1));
    // En una tablet no crece sin fin.
    expect(cornerColumn(1024, 1)).toBe(340);
  });
});
