import { LETTER_ACTIVITY_IDS, LETTER_LESSONS, activityById, type ActivityId, type LetterLessonId, type ProgressResponse } from '@mundoazul/shared';
import { useProgress } from '../../api/game';
import { palabrasIlustradas } from '../actividades/letras/lectura-modelo';
import { useProgresoLetras } from '../actividades/letras/use-progreso';

export const NIVELES_LETRAS = LETTER_ACTIVITY_IDS;
export const TOTAL_NIVELES = 40;
type ActividadLetras = (typeof NIVELES_LETRAS)[number];

export type EstadoNivelLetras = {
  numero: number;
  actividad: ActividadLetras;
  estado: 'hecho' | 'actual' | 'cerrado';
} | {
  numero: number;
  actividad: null;
  estado: 'pronto';
};

export function estadoNiveles(doneOnce: readonly ActivityId[], lessons: readonly LetterLessonId[]): EstadoNivelLetras[] {
  const hechos = new Set(doneOnce);
  if (lessons.length > 0) hechos.add('letras');
  const actual = NIVELES_LETRAS.find((id) => !hechos.has(id));

  return Array.from({ length: TOTAL_NIVELES }, (_, indice) => {
    const numero = indice + 1;
    const actividad = NIVELES_LETRAS[indice];
    if (!actividad) return { numero, actividad: null, estado: 'pronto' };
    const estado = hechos.has(actividad) ? 'hecho' : actividad === actual ? 'actual' : 'cerrado';
    return { numero, actividad, estado };
  });
}

export interface DatosNivelLetras {
  titulo: string;
  minutos: number;
  pizarra: { grande: string; palabras: string[]; pasos: string[] };
  hechaHoy: boolean;
}

export function detallesNivelesLetras(
  lessons: readonly LetterLessonId[],
  todayCounts: ProgressResponse['todayCounts'] = {},
): Record<ActividadLetras, DatosNivelLetras> {
  const leccion = LETTER_LESSONS.find(({ id }) => !lessons.includes(id)) ?? LETTER_LESSONS.at(-1)!;
  const palabras = [...new Set([...leccion.keys.map(({ word }) => word), ...leccion.words])].slice(0, 3);
  const ilustradas = palabrasIlustradas(lessons);
  const respaldo = LETTER_LESSONS[0].keys[0].word;
  const ejemplo = ilustradas.at(-1)?.texto ?? respaldo;
  const ejemploConLetra = ilustradas.findLast(({ letra }) => letra !== null)?.texto ?? respaldo;
  const pizarras: Record<ActividadLetras, DatosNivelLetras['pizarra']> = {
    letras: { grande: leccion.show.join('  '), palabras, pasos: ['La escuchas', 'Tocas las sílabas', 'Lees palabras'] },
    escribir: { grande: 'a e i', palabras: [], pasos: ['Miras la letra', 'Sigues el trazo', 'Escribes una palabra'] },
    'mi-nombre': { grande: 'Tu nombre', palabras: [], pasos: ['Miras tu nombre', 'Trazas cada letra', 'Firmas con el dedo'] },
    'lee-y-elige': { grande: ejemplo, palabras: [], pasos: ['Miras la palabra', 'Tocas el dibujo', 'Escuchas la palabra'] },
    'completa-palabra': { grande: ejemploConLetra, palabras: [], pasos: ['Miras el dibujo', 'Buscas la letra', 'Escuchas la palabra'] },
  };

  return Object.fromEntries(NIVELES_LETRAS.map((id) => {
    const actividad = activityById(id)!;
    const datos: DatosNivelLetras = {
      titulo: actividad.title,
      minutos: actividad.minutes,
      pizarra: pizarras[id],
      hechaHoy: (todayCounts[id] ?? 0) > 0,
    };
    return [id, datos] as const;
  })) as Record<ActividadLetras, DatosNivelLetras>;
}

export function useNivelesLetras() {
  const { data } = useProgress();
  const { hechas, cargando } = useProgresoLetras();
  const niveles = estadoNiveles(data?.doneOnce ?? [], hechas);
  const actual = niveles.findIndex(({ estado }) => estado === 'actual');
  return {
    niveles,
    /** Índice base cero dentro de niveles. */
    indiceActual: actual < 0 ? null : actual,
    detalles: detallesNivelesLetras(hechas, data?.todayCounts),
    cargando,
  };
}
