import { activityById, type LetterLessonId } from '@mundoazul/shared';
import { useEffect, useRef, useState } from 'react';
import type { ActivityProps } from '../types';
import {
  armadoActual, avanzarLectura, fichasDisponibles, iniciarLeccion, palabrasDe, responder, rondaActual,
  siguientePaso, type EstadoLeccion,
} from './leccion-modelo';
import { useEntrega } from './use-entrega';
import { useProgresoLetras } from './use-progreso';
import { useComandosLetras, useVozLetras, type VozLetra } from './use-voz-letras';
import { arma, encuentra, esEsta, GLOBO_LETRAS, LETRAS_DICE, tocaste } from './voz-textos';

function narracion(state: EstadoLeccion): VozLetra[] {
  if (state.error) return [{ texto: tocaste(state.error.ficha.texto) }, { texto: esEsta(state.error.correcta.texto) }];
  const { leccion, paso } = state;
  switch (paso) {
    case 'conoce': return [{ texto: leccion.intro }, ...leccion.keys.map(({ word }) => ({ texto: word, globo: leccion.intro }))];
    case 'escucha': return [
      { texto: LETRAS_DICE.escucha },
      ...leccion.syllables.map((texto, indice): VozLetra => ({ texto, iluminada: { tipo: 'silaba', indice } })),
    ];
    case 'encuentra': return [{ texto: encuentra(rondaActual(state)!.objetivo), globo: GLOBO_LETRAS.encuentra }];
    case 'arma': {
      const armado = armadoActual(state)!;
      return [{ texto: arma(armado.word), globo: armado.drawing ? GLOBO_LETRAS.arma : GLOBO_LETRAS.armaOida }];
    }
    case 'lee': return [
      { texto: LETRAS_DICE.lee },
      ...palabrasDe(state.ejercicios.lectura[state.index]!).map((texto, indice): VozLetra => ({
        texto, iluminada: { tipo: 'palabra', indice },
      })),
      { texto: LETRAS_DICE.leela },
    ];
    case 'fin': return [];
  }
}

export function useLeccion({ onComplete, mostrar, registrarRepeticion }: Pick<ActivityProps, 'onComplete' | 'mostrar' | 'registrarRepeticion'>) {
  const progreso = useProgresoLetras();
  const [state, setState] = useState<EstadoLeccion | null>(null);
  const { hablar, hablando, iluminada } = useVozLetras(mostrar);
  const entrega = useEntrega(onComplete);
  const welcome = useRef(false);

  const inicial = progreso.elegibles.find(({ id }) => id === progreso.proxima) ?? progreso.elegibles.at(-1);
  useEffect(() => {
    if (!state && !progreso.cargando && inicial) setState(iniciarLeccion(inicial));
  }, [inicial, progreso.cargando, state]);

  // El objeto de ronda, palabra o error solo cambia cuando hay algo nuevo que decir.
  const paso = state?.paso ?? null;
  const leccion = state?.leccion ?? null;
  const ronda = state ? rondaActual(state) : null;
  const armado = state ? armadoActual(state) : null;
  const lectura = state?.paso === 'lee' ? state.ejercicios.lectura[state.index] ?? null : null;
  const error = state?.error ?? null;
  useEffect(() => {
    if (!state) return;
    const lineas = narracion(state);
    if (!lineas.length) {
      void hablar([]);
      return;
    }
    if (!welcome.current) {
      welcome.current = true;
      lineas.unshift({ texto: activityById('letras')!.intro });
    }
    void hablar(lineas);
  }, [hablar, paso, leccion, ronda, armado, lectura, error]);

  const terminar = (finished: EstadoLeccion) => {
    const { aciertos, respuestas, leccion: lesson } = finished;
    const score = respuestas ? Math.round(100 * aciertos / respuestas) : 100;
    return entrega.guardar({ score, data: { leccion: lesson.id } }, () => progreso.confirmarLeccion(lesson.id));
  };
  const latestFinish = useRef(terminar);
  latestFinish.current = terminar;
  useEffect(() => {
    if (state?.paso === 'fin') void latestFinish.current(state);
  }, [state]);

  const seguir = () => {
    if (state?.paso === 'fin') void terminar(state);
    else setState((current) => {
      if (!current) return current;
      if (current.paso === 'lee') return avanzarLectura(current);
      if (current.paso === 'conoce' || current.paso === 'escucha') return siguientePaso(current);
      return current;
    });
  };
  const elegir = (id: string) => setState((current) => current?.paso === 'encuentra' && rondaActual(current) === ronda ? responder(current, id) : current);
  const tocarParte = (id: string) => setState((current) => current?.paso === 'arma' && armadoActual(current) === armado ? responder(current, id) : current);
  const tocarSilaba = (indice: number) => {
    const texto = leccion?.syllables[indice];
    if (paso === 'escucha' && texto) void hablar([{ texto, iluminada: { tipo: 'silaba', indice } }], true);
  };
  const palabrasLectura = lectura ? palabrasDe(lectura) : [];
  const tocarPalabra = (indice: number) => {
    const texto = palabrasLectura[indice];
    if (texto) void hablar([{ texto, iluminada: { tipo: 'palabra', indice } }], true);
  };
  const escucharOtraVez = () => { if (state) void hablar(narracion(state), true); };
  const elegirLeccion = (id: LetterLessonId) => {
    if (entrega.bloqueada()) return;
    const elegida = progreso.elegibles.find((lesson) => lesson.id === id);
    if (elegida) {
      entrega.limpiarError();
      setState(iniciarLeccion(elegida));
    }
  };

  const fichas = state ? fichasDisponibles(state) : [];
  const puedeSeguir = paso === 'conoce' || paso === 'escucha' || paso === 'lee' || (paso === 'fin' && entrega.errorGuardado);
  useComandosLetras({ repetir: escucharOtraVez, registrarRepeticion, seguir: puedeSeguir ? seguir : undefined },
    paso === 'escucha' ? (leccion?.syllables ?? []).map((texto, index) => ({ id: String(index), texto })) : fichas,
    paso === 'escucha' ? (id) => tocarSilaba(Number(id)) : paso === 'encuentra' ? elegir : tocarParte);

  return {
    progreso, leccion, paso, ronda, armado, fichas, loArmado: state?.armado ?? [], lectura, palabrasLectura,
    iluminada, error, hablando, guardando: entrega.guardando, errorGuardado: entrega.errorGuardado, puedeSeguir,
    seguir, tocarSilaba, elegir, tocarParte, tocarPalabra, escucharOtraVez, elegirLeccion,
  };
}
