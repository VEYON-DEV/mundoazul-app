import { ACTIVITY_IDS, LETTER_LESSON_IDS, LETTER_LESSONS, activityById } from '@mundoazul/shared';
import { describe, expect, it, vi } from 'vitest';
import {
  detallesNivelesLetras, estadoNiveles, NIVELES_LETRAS, TOTAL_NIVELES,
} from '../src/features/isla/niveles-letras';

vi.mock('../src/api/game', () => ({ useProgress: vi.fn() }));
vi.mock('../src/features/actividades/letras/use-progreso', () => ({ useProgresoLetras: vi.fn() }));

describe('estados del mapa de Letras', () => {
  it('publica los cinco niveles en orden y 35 lugares para después', () => {
    const niveles = estadoNiveles([], []);
    expect(TOTAL_NIVELES).toBe(40);
    expect(niveles.map(({ numero }) => numero)).toEqual(Array.from({ length: 40 }, (_, i) => i + 1));
    expect(niveles.slice(0, 5).map(({ actividad, estado }) => [actividad, estado])).toEqual([
      ['letras', 'actual'], ['escribir', 'cerrado'], ['mi-nombre', 'cerrado'],
      ['lee-y-elige', 'cerrado'], ['completa-palabra', 'cerrado'],
    ]);
    expect(niveles.slice(5).every(({ actividad, estado }) => actividad === null && estado === 'pronto')).toBe(true);
  });

  it('conserva los hechos fuera de orden y la lección local desbloquea el segundo nivel', () => {
    const niveles = estadoNiveles(['agua', 'mi-nombre'], ['p']);
    expect(niveles.slice(0, 5).map(({ estado }) => estado)).toEqual(['hecho', 'actual', 'hecho', 'cerrado', 'cerrado']);
  });

  it('sin lecciones también cuenta Letras en doneOnce y no hay actual al terminar todo', () => {
    const niveles = estadoNiveles(ACTIVITY_IDS, []);
    expect(niveles.filter(({ estado }) => estado === 'hecho').map(({ actividad }) => actividad)).toEqual([...NIVELES_LETRAS]);
    expect(niveles.some(({ estado }) => estado === 'actual')).toBe(false);
  });
});

describe('pizarras del mapa de Letras', () => {
  it('presenta la primera pendiente aunque haya lecciones hechas fuera de orden', () => {
    const siguiente = LETTER_LESSONS[1];
    const { letras } = detallesNivelesLetras(['vocales-1', 'p']);
    expect(letras.pizarra).toMatchObject({ grande: siguiente.show.join('  '), palabras: ['ojo', 'uvas'] });
  });

  it('incluso al terminar el currículo muestra una lección que se puede repetir', () => {
    const { letras } = detallesNivelesLetras(LETTER_LESSON_IDS);
    expect(letras.pizarra.grande).toBe(LETTER_LESSONS.at(-1)!.show.join('  '));
    expect(letras.pizarra.palabras).toEqual(['plátano', 'plato', 'flor']);
  });

  it('reusa el catálogo para los niveles y toma hechaHoy del conteo diario', () => {
    const detalles = detallesNivelesLetras(['p'], { escribir: 1 });
    expect(detalles['lee-y-elige'].pizarra).toMatchObject({ grande: 'papa', palabras: [] });
    expect(detalles['completa-palabra'].pizarra).toMatchObject({ grande: 'papa', palabras: [] });
    for (const id of NIVELES_LETRAS) {
      const actividad = activityById(id)!;
      const datos = detalles[id];
      expect(datos).toEqual({ titulo: actividad.title, minutos: actividad.minutes, pizarra: expect.any(Object), hechaHoy: id === 'escribir' });
      expect(datos.pizarra.pasos).toHaveLength(3);
      expect(datos.pizarra.palabras.length).toBeLessThanOrEqual(3);
    }
    expect(detallesNivelesLetras([])['lee-y-elige'].pizarra.grande).toBe('agua');
  });
});
