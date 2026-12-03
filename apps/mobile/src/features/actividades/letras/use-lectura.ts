import { useIsFocused } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import type { ActivityProps } from '../types';
import {
  avanzarRondaLectura, estadoFichaLectura, iniciarLectura, responderLectura, resultadoLectura, rondasLectura,
  type ModoLectura, type PartidaLectura, type RondaLectura,
} from './lectura-modelo';
import { useEntrega } from './use-entrega';
import { useProgresoLetras } from './use-progreso';
import { useComandosLetras, useVozLetras, type VozLetra } from './use-voz-letras';
import { dibujoTocado, LETRAS_DICE, tocaste } from './voz-textos';

function narracion(modo: ModoLectura, ronda: RondaLectura, respuesta: PartidaLectura['respuesta']): VozLetra[] {
  if (respuesta?.tipo === 'acierto') return [{ texto: ronda.palabra }];
  const esDibujo = modo === 'lee-y-elige';
  const pregunta = { texto: esDibujo ? LETRAS_DICE.eligeDibujo : LETRAS_DICE.letraQueFalta };
  if (!respuesta) return [pregunta];
  const comentario = esDibujo ? dibujoTocado(respuesta.ficha.texto) : tocaste(respuesta.ficha.texto);
  return [{ texto: comentario }, pregunta];
}

export function useLectura(modo: ModoLectura, { activity, onComplete, mostrar, registrarRepeticion }: ActivityProps) {
  const { hechas, cargando } = useProgresoLetras();
  const focused = useIsFocused();
  const [partida, setPartida] = useState<PartidaLectura | null>(null);
  const { hablar, hablando } = useVozLetras(mostrar);
  const entrega = useEntrega(onComplete);
  const introDicha = useRef(false);

  useEffect(() => {
    if (!cargando && !partida) setPartida(iniciarLectura(rondasLectura(modo, hechas)));
  }, [cargando, hechas, modo, partida]);

  const ronda = partida?.rondas[partida.indice];
  const resultado = partida && resultadoLectura(partida);
  const esFin = resultado !== null;
  const guardar = () => { if (resultado) void entrega.guardar(resultado); };
  const ultimoGuardar = useRef(guardar);
  ultimoGuardar.current = guardar;
  useEffect(() => { if (esFin) ultimoGuardar.current(); }, [esFin]);

  useEffect(() => {
    if (!focused || !partida || !ronda) return;
    if (!introDicha.current) {
      introDicha.current = true;
      void hablar([{ texto: activity.intro }]);
      return;
    }

    const voz = hablar(narracion(modo, ronda, partida.respuesta));
    if (partida.respuesta?.tipo !== 'acierto') return;
    let vigente = true;
    let espera: ReturnType<typeof setTimeout> | undefined;
    // Deja visible el acierto incluso si la voz está apagada o no respondió.
    const pausa = new Promise<void>((resolve) => { espera = setTimeout(resolve, 450); });
    void Promise.all([voz, pausa]).then(() => {
      if (vigente) setPartida((actual) => actual === partida ? avanzarRondaLectura(partida) : actual);
    });
    return () => {
      vigente = false;
      clearTimeout(espera);
    };
  }, [activity.intro, focused, hablar, modo, partida, ronda]);

  useEffect(() => {
    if (focused && entrega.errorGuardado) void hablar([{ texto: LETRAS_DICE.lecturaNoGuardada }]);
  }, [entrega.errorGuardado, focused, hablar]);

  const elegir = (id: string) => {
    if (!focused || !ronda) return;
    setPartida((actual) => actual && actual === partida ? responderLectura(actual, id) : actual);
  };
  const escucharOtraVez = () => {
    if (partida && ronda && partida.respuesta?.tipo !== 'acierto') void hablar(narracion(modo, ronda, partida.respuesta), true);
    if (entrega.errorGuardado) void hablar([{ texto: LETRAS_DICE.lecturaNoGuardada }], true);
  };
  const puedeElegir = Boolean(ronda && partida?.respuesta?.tipo !== 'acierto');
  useComandosLetras({ repetir: escucharOtraVez, registrarRepeticion, seguir: entrega.errorGuardado ? guardar : undefined },
    puedeElegir ? ronda?.opciones : undefined, puedeElegir ? elegir : undefined);

  return {
    ronda, hechas: partida?.indice ?? 0, esFin, hablando, puedeElegir, elegir, escucharOtraVez,
    estadoFicha: (id: string) => partida ? estadoFichaLectura(partida, id) : 'normal' as const,
    errorGuardado: entrega.errorGuardado, guardar,
  };
}
