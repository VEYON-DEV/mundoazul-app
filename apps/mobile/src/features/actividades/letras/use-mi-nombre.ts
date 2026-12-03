import { activityById } from '@mundoazul/shared';
import { useEffect, useRef, useState } from 'react';
import { useMe } from '../../../api/queries';
import type { ActivityProps } from '../types';
import { glifoDe, type Glifo } from './glifos';
import type { Tinta } from './trazo';
import { useEntrega } from './use-entrega';
import { useRespuestaTrazo, useTrazo } from './use-trazo';
import { useComandosLetras, useVozLetras } from './use-voz-letras';
import { LETRAS_DICE } from './voz-textos';

export interface CaracterNombre {
  texto: string;
  glifo: Glifo | null;
}

const TRATAMIENTOS = new Set(['don', 'doña', 'sr', 'sra', 'señor', 'señora', 'abuelo', 'abuela', 'tío', 'tía']);

function primeraPalabra(apodo: string): CaracterNombre[] {
  const palabras = apodo.trim().normalize('NFC').split(/\s+/);
  const nombre = palabras.find((palabra) => !TRATAMIENTOS.has(palabra.toLowerCase().replace(/\.$/, '')));
  const primera = [...(nombre ?? palabras[0] ?? '')];
  const primeraLetra = primera.findIndex((char) => /\p{L}/u.test(char));
  return primera.map((char, index) => {
    const convertido = index === primeraLetra ? char.toUpperCase() : char.toLowerCase();
    const texto = [...convertido].length === 1 ? convertido : char;
    return { texto, glifo: glifoDe(texto) ?? null };
  });
}

function useFirma() {
  const [tinta, setTinta] = useState<Tinta>([]);
  const firmando = useRef(false);
  return {
    tinta,
    empezar(x: number, y: number) {
      firmando.current = true;
      setTinta((current) => [...current, [{ x, y }]]);
    },
    mover(x: number, y: number) {
      if (firmando.current) setTinta((current) => [...current.slice(0, -1), [...current.at(-1)!, { x, y }]]);
    },
    soltar() { firmando.current = false; },
    borrar() { firmando.current = false; setTinta([]); },
  };
}

export function useMiNombre({ onComplete, mostrar, registrarRepeticion }: Pick<ActivityProps, 'onComplete' | 'mostrar' | 'registrarRepeticion'>) {
  const me = useMe();
  const [caracteres, setCaracteres] = useState<CaracterNombre[]>([]);
  const [errorNombre, setErrorNombre] = useState<string | null>(null);
  const [fin, setFin] = useState(false);
  const apodo = me.data?.profile.nickname?.trim();
  useEffect(() => {
    if (apodo) setCaracteres((current) => current.length ? current : primeraPalabra(apodo));
  }, [apodo]);

  const glifos = caracteres.flatMap(({ glifo }) => glifo ? [glifo] : []);
  const trazo = useTrazo(glifos);
  const firma = useFirma();
  const entrega = useEntrega(onComplete);
  const { hablar, hablando } = useVozLetras(mostrar);
  const paso = fin ? 'fin'
    : caracteres.length ? (trazo.terminado || !glifos.length ? 'firma' : 'traza')
    : apodo || (me.isPending && me.fetchStatus === 'fetching') ? 'cargando' : 'pide-nombre';
  const texto = paso === 'pide-nombre' ? LETRAS_DICE.pideNombre : paso === 'firma' ? LETRAS_DICE.firma : LETRAS_DICE.traza;
  const intro = activityById('mi-nombre')!.intro;
  const welcome = useRef(false);

  useEffect(() => {
    if (paso === 'cargando') return;
    if (paso === 'fin') { void hablar([]); return; }
    const lineas = welcome.current ? [{ texto }] : [{ texto: intro }, { texto }];
    welcome.current = true;
    void hablar(lineas);
  }, [paso, texto, hablar, intro]);
  useRespuestaTrazo(trazo, hablar);

  const ponerNombre = (value: string) => {
    if (paso !== 'pide-nombre') return;
    const normalizado = value.trim().normalize('NFC');
    const chars = primeraPalabra(normalizado);
    if (!/^\p{L}{1,12}$/u.test(normalizado) || chars.some(({ glifo }) => !glifo)) {
      setErrorNombre('Escribe un nombre de 1 a 12 letras del alfabeto español, por ejemplo Rosa o José. Quita los espacios y signos.');
      return;
    }
    setErrorNombre(null);
    setCaracteres(chars);
  };
  const listo = () => {
    if (paso !== 'firma' && paso !== 'fin') return;
    setFin(true);
    void entrega.guardar({ score: 100, data: { letras: glifos.length } });
  };
  const escucharOtraVez = () => { void hablar([{ texto: trazo.demostrar ? LETRAS_DICE.demuestra : texto }], true); };
  useComandosLetras({ repetir: escucharOtraVez, registrarRepeticion, seguir: paso === 'firma' || entrega.errorGuardado ? listo : undefined,
    borrar: paso === 'firma' ? firma.borrar : paso === 'traza' ? trazo.borrar : undefined });

  const indiceCaracter = caracteres.map(({ glifo }, index) => glifo ? index : -1).filter((index) => index >= 0)[trazo.indice] ?? null;
  return {
    paso, caracteres, indiceCaracter, trazo, firma, errorNombre, ponerNombre, listo, escucharOtraVez, hablando,
    guardando: entrega.guardando, errorGuardado: entrega.errorGuardado,
  } as const;
}
