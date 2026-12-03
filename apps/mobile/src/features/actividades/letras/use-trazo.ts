import { useEffect, useMemo, useRef, useState } from 'react';
import type { Glifo } from './glifos';
import { muestrearGlifo, revisarTrazo, type EvaluacionTrazo, type Punto, type Tinta } from './trazo';
import type { VozLetra } from './use-voz-letras';
import { faltaTrazo, LETRAS_DICE } from './voz-textos';

interface EstadoTrazo {
  indice: number;
  tinta: Tinta;
  intentos: number;
  primerIntento: number;
  resultado: EvaluacionTrazo | null;
  evaluaciones: number;
  ultimoFallo: { intento: number; faltante: number | null } | null;
}

export function useTrazo(glifos: readonly Glifo[]) {
  const [state, setState] = useState<EstadoTrazo>({
    indice: 0, tinta: [], intentos: 0, primerIntento: 0, resultado: null, evaluaciones: 0, ultimoFallo: null,
  });
  const live = useRef(state);
  const dibujando = useRef(false);
  const glifo = glifos[state.indice] ?? null;
  const guia = useMemo(() => glifo ? muestrearGlifo(glifo) : [], [glifo]);

  const set = (next: EstadoTrazo) => {
    live.current = next;
    setState(next);
  };

  const empezar = (x: number, y: number) => {
    const current = live.current;
    if (dibujando.current || current.indice >= glifos.length || !Number.isFinite(x) || !Number.isFinite(y)) return;
    dibujando.current = true;
    set({ ...current, tinta: [...current.tinta, [{ x, y }]] });
  };
  const mover = (x: number, y: number) => {
    if (!dibujando.current || !Number.isFinite(x) || !Number.isFinite(y)) return;
    const current = live.current;
    const linea = current.tinta.at(-1)!;
    const punto: Punto = { x, y };
    set({ ...current, tinta: [...current.tinta.slice(0, -1), [...linea, punto]] });
  };
  const soltar = (): EvaluacionTrazo | null => {
    if (!dibujando.current) return null;
    dibujando.current = false;
    const current = live.current;
    const actual = glifos[current.indice]!;
    const modelo = actual === glifo ? guia : muestrearGlifo(actual);
    const { resultado, faltante } = revisarTrazo(modelo, current.tinta);
    // Un levantamiento extra permite retomar una línea interrumpida antes de contar el intento.
    const fallo = resultado === 'lejos' || (resultado === 'falta' && current.tinta.length > modelo.length + 1);
    const intentos = current.intentos + Number(fallo);
    const ultimoFallo = fallo ? { intento: intentos, faltante } : null;
    const evaluado = { ...current, resultado, ultimoFallo, evaluaciones: current.evaluaciones + 1 };
    if (resultado === 'bien' || intentos === 3) {
      set({
        ...evaluado, indice: current.indice + 1, tinta: [], intentos: 0,
        primerIntento: current.primerIntento + Number(resultado === 'bien' && intentos === 0),
      });
    } else {
      set({ ...evaluado, intentos, tinta: fallo ? [] : current.tinta });
    }
    return resultado;
  };
  const borrar = () => {
    dibujando.current = false;
    set({ ...live.current, tinta: [] });
  };
  return {
    ...state, glifo, guia, demostrar: state.intentos === 2, terminado: glifos.length > 0 && state.indice === glifos.length,
    empezar, mover, soltar, borrar,
  };
}

export function useRespuestaTrazo(trazo: ReturnType<typeof useTrazo>, hablar: (lineas: readonly VozLetra[]) => Promise<void>) {
  const { evaluaciones, terminado, resultado, ultimoFallo } = trazo;
  const leida = useRef(0);
  useEffect(() => {
    if (leida.current === evaluaciones) return;
    leida.current = evaluaciones;
    if (terminado) return;
    if (resultado === 'bien') {
      void hablar([{ texto: LETRAS_DICE.bien }]);
    } else if (ultimoFallo) {
      const { intento, faltante } = ultimoFallo;
      const aviso = faltante === null ? [] : [{ texto: faltaTrazo(faltante) }];
      if (intento === 2) aviso.push({ texto: LETRAS_DICE.demuestra });
      else if (intento === 3) aviso.push({ texto: LETRAS_DICE.traza });
      else if (faltante === null) aviso.push({ texto: LETRAS_DICE.lejos });
      void hablar(aviso);
    }
  }, [evaluaciones, terminado, resultado, ultimoFallo, hablar]);
}
