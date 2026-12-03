import type { LetterBuild } from '@mundoazul/shared';
import type { Leccion } from './progreso';

export type PasoLeccion = 'conoce' | 'escucha' | 'encuentra' | 'arma' | 'lee' | 'fin';
export interface FichaLetra { id: string; texto: string }
export interface Ronda { objetivo: string; fichas: readonly FichaLetra[] }
export interface Armado extends LetterBuild { fichas: readonly FichaLetra[] }
export interface Ejercicios {
  pasos: readonly PasoLeccion[];
  rondas: readonly Ronda[];
  armados: readonly Armado[];
  lectura: readonly string[];
}

export function mezclar<T>(values: readonly T[], random: () => number): T[] {
  const result = [...values];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j]!, result[i]!];
  }
  return result;
}

function fichas(textos: readonly string[], prefijo: string, random: () => number): FichaLetra[] {
  return mezclar(textos, random).map((texto, index) => ({ id: `${prefijo}-${index}`, texto }));
}

export function ejerciciosDe(leccion: Leccion, random = Math.random): Ejercicios {
  const silabas = [...new Set(leccion.syllables)];
  // QU y CE enseñan dos sílabas. La tercera ficha también sale de la lección.
  const banco = [...new Set([...silabas, ...leccion.build.flatMap(({ parts }) => parts)])];
  const objetivos = mezclar(silabas, random);
  const rondas = banco.length >= 3 && objetivos.length > 0
    ? Array.from({ length: 3 }, (_, index) => {
        const objetivo = objetivos[index % objetivos.length]!;
        const otras = mezclar(banco.filter((texto) => texto !== objetivo), random).slice(0, 2);
        return { objetivo, fichas: fichas([objetivo, ...otras], `encuentra-${index}`, random) };
      })
    : [];
  const armados = leccion.build.map((word, index) => {
    const distractor = mezclar(banco.filter((texto) => !word.parts.includes(texto)), random)[0];
    return { ...word, fichas: fichas(distractor ? [...word.parts, distractor] : word.parts, `arma-${index}`, random) };
  });
  const lectura = leccion.sentences.length ? leccion.sentences : leccion.words.slice(0, 3);
  const pasos: PasoLeccion[] = ['conoce'];
  if (silabas.length) pasos.push('escucha');
  if (rondas.length) pasos.push('encuentra');
  if (armados.length) pasos.push('arma');
  if (lectura.length) pasos.push('lee');
  pasos.push('fin');
  return { pasos, rondas, armados, lectura };
}

export const palabrasDe = (text: string): string[] => text.match(/\S+/g) ?? [];

export interface ErrorLeccion {
  ficha: FichaLetra;
  correcta: FichaLetra;
}
export interface EstadoLeccion {
  leccion: Leccion;
  ejercicios: Ejercicios;
  paso: PasoLeccion;
  index: number;
  armado: readonly FichaLetra[];
  error: ErrorLeccion | null;
  aciertos: number;
  respuestas: number;
}

export function iniciarLeccion(leccion: Leccion): EstadoLeccion {
  return {
    leccion, ejercicios: ejerciciosDe(leccion), paso: 'conoce', index: 0, armado: [],
    error: null, aciertos: 0, respuestas: 0,
  };
}

export function siguientePaso(state: EstadoLeccion): EstadoLeccion {
  const pasos = state.ejercicios.pasos;
  const paso = pasos[pasos.indexOf(state.paso) + 1] ?? 'fin';
  return { ...state, paso, index: 0, error: null, armado: [] };
}

export function avanzarLectura(state: EstadoLeccion): EstadoLeccion {
  return state.index + 1 < state.ejercicios.lectura.length
    ? { ...state, index: state.index + 1 }
    : siguientePaso(state);
}

export function rondaActual(state: EstadoLeccion): Ronda | null {
  return state.paso === 'encuentra' ? state.ejercicios.rondas[state.index] ?? null : null;
}

export function armadoActual(state: EstadoLeccion): Armado | null {
  return state.paso === 'arma' ? state.ejercicios.armados[state.index] ?? null : null;
}

export function fichasDisponibles(state: EstadoLeccion): readonly FichaLetra[] {
  return rondaActual(state)?.fichas
    ?? armadoActual(state)?.fichas.filter(({ id }) => !state.armado.some((ficha) => ficha.id === id))
    ?? [];
}

export function responder(state: EstadoLeccion, id: string): EstadoLeccion {
  const armando = armadoActual(state);
  const objetivo = rondaActual(state)?.objetivo ?? armando?.parts[state.armado.length];
  const opciones = fichasDisponibles(state);
  const ficha = opciones.find((option) => option.id === id);
  const correcta = opciones.find((option) => option.texto === objetivo);
  if (!ficha || !correcta) return state;
  if (ficha.texto !== objetivo) return { ...state, error: { ficha, correcta } };

  const aciertos = state.aciertos + (state.error === null ? 1 : 0);
  const next = { ...state, aciertos, respuestas: state.respuestas + 1, error: null };
  const armado = [...state.armado, ficha];
  if (armando && armado.length < armando.parts.length) return { ...next, armado };
  const total = armando ? state.ejercicios.armados.length : state.ejercicios.rondas.length;
  return state.index + 1 < total ? { ...next, index: state.index + 1, armado: [] } : siguientePaso(next);
}
