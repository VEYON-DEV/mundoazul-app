import { useIsFocused } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useVoice, useVoiceCommands } from '../../../lib/voice';
import { normalize, type VoiceCommand } from '../../../lib/voice/commands';
import type { ActivityProps } from '../types';
import type { FichaLetra } from './leccion-modelo';

export interface Iluminada { tipo: 'silaba' | 'palabra'; indice: number }
/** `globo`: lo que se lee en el globo si no debe ser lo mismo que se oye (para no soplar la respuesta). */
export interface VozLetra { texto: string; iluminada?: Iluminada; globo?: string }

/** `mostrar` lleva al globo de tu personaje cada indicación que dice (no las sílabas ni palabras que va leyendo). */
export function useVozLetras(mostrar?: (texto: string) => void) {
  const { speak, stop } = useVoice();
  const alGlobo = useRef(mostrar);
  alGlobo.current = mostrar;
  const focused = useIsFocused();
  const generation = useRef(0);
  const active = useRef(false);
  const [hablando, setHablando] = useState(false);
  const [iluminada, setIluminada] = useState<Iluminada | null>(null);

  useEffect(() => () => {
    generation.current += 1;
    if (active.current) stop();
    active.current = false;
  }, [focused, stop]);

  const hablar = useCallback(async (lineas: readonly VozLetra[], explicit = false) => {
    if (!focused) return;
    const turn = ++generation.current;
    if (!lineas.length) {
      if (active.current) stop();
      active.current = false;
      setHablando(false);
      setIluminada(null);
      return;
    }
    active.current = true;
    setHablando(true);
    try {
      for (const linea of lineas) {
        setIluminada(linea.iluminada ?? null);
        if (!linea.iluminada) alGlobo.current?.(linea.globo ?? linea.texto);
        const finished = await speak(linea.texto, { explicit }).catch(() => false);
        if (generation.current !== turn || !finished) break;
      }
    } finally {
      if (generation.current === turn) {
        active.current = false;
        setHablando(false);
        setIluminada(null);
      }
    }
  }, [focused, speak, stop]);

  return { hablar, hablando: focused && hablando, iluminada: focused ? iluminada : null };
}

export function useComandosLetras(acciones: {
  repetir: () => void;
  seguir?: () => void;
  borrar?: () => void;
  registrarRepeticion?: ActivityProps['registrarRepeticion'];
},
  fichas: readonly FichaLetra[] = [], tocar?: (id: string) => void): void {
  const { registrarRepeticion } = acciones;
  const repetir = useRef(acciones.repetir);
  useEffect(() => { repetir.current = acciones.repetir; }, [acciones.repetir]);
  useEffect(() => registrarRepeticion?.(() => repetir.current()), [registrarRepeticion]);

  const comando = (label: string, phrases: string[], run: () => void): VoiceCommand => ({
    label, phrases, run, accepts: (text) => phrases.includes(text), preferOnTie: true,
  });
  const commands = [comando('Escuchar otra vez', ['otra vez', 'repite', 'repetir'], acciones.repetir)];
  if (acciones.seguir) commands.push(comando('Seguir', ['seguir', 'sigue'], acciones.seguir));
  if (acciones.borrar) commands.push(comando('Borrar', ['borrar', 'borra'], acciones.borrar));

  if (tocar) {
    const porVoz = new Map<string, FichaLetra[]>();
    for (const ficha of fichas) {
      const text = normalize(ficha.texto);
      porVoz.set(text, [...(porVoz.get(text) ?? []), ficha]);
    }
    for (const [text, options] of porVoz) {
      const ficha = options[0]!;
      if (text && options.every(({ texto }) => texto === ficha.texto)) {
        commands.push(comando('Tocar ficha', [text], () => tocar(ficha.id)));
      }
    }
  }
  useVoiceCommands(commands);
}
