import { LETTER_LESSONS, LETTER_READING_ROUNDS, type LetterDrawing, type LetterLesson, type LetterLessonId } from '@mundoazul/shared';
import { mezclar, type FichaLetra } from './leccion-modelo';

export type ModoLectura = 'lee-y-elige' | 'completa-palabra';

interface PalabraIlustrada {
  texto: string;
  dibujo: LetterDrawing;
  letra: string | null;
}

export interface OpcionLectura extends FichaLetra {
  dibujo?: LetterDrawing;
}

export interface RondaLectura {
  palabra: string;
  dibujo: LetterDrawing;
  hueco: string | null;
  opciones: readonly OpcionLectura[];
  correcta: string;
}

const vocales = ['vocales-1', 'vocales-2'] as const;
const clavePalabra = (word: string) => word.normalize('NFC').toLowerCase();
const palabrasDelCurriculo = new Set((LETTER_LESSONS as readonly LetterLesson[]).flatMap(({ keys, words, build, sentences }) => [
  ...keys.map(({ word }) => word), ...words, ...build.map(({ word }) => word),
  ...sentences.flatMap((frase) => frase.match(/\p{L}+/gu) ?? []),
]).map(clavePalabra));

// Grafemas que comparten sonido en el español del Perú, con seseo y yeísmo.
const sonidos: Readonly<Partial<Record<string, string>>> = { v: 'b', z: 's', ll: 'y', c: 'k', h: '' };
const sonidosAnteEi: Readonly<Partial<Record<string, string>>> = { c: 's', g: 'j', qu: 'k' };

function sonidoGrafema(grafema: string, siguiente: string): string {
  const contextual = /^[eiéí]$/.test(siguiente) ? sonidosAnteEi[grafema] : undefined;
  return contextual ?? sonidos[grafema] ?? grafema;
}

export function palabrasIlustradas(hechas: readonly LetterLessonId[]): PalabraIlustrada[] {
  const lecciones: readonly LetterLesson[] = LETTER_LESSONS.filter(({ id }) => hechas.includes(id));
  const palabras = new Set<string>();
  const dibujos = new Set<LetterDrawing>();
  const ilustradas: PalabraIlustrada[] = [];
  function agregar(texto: string, dibujo: LetterDrawing, letra: string | null) {
    const clave = clavePalabra(texto);
    if (palabras.has(clave) || dibujos.has(dibujo)) return;
    palabras.add(clave);
    dibujos.add(dibujo);
    ilustradas.push({ texto, dibujo, letra });
  }

  // Ante una palabra o un dibujo repetido, las palabras clave tienen prioridad sobre las de armado.
  for (const { keys } of lecciones) {
    for (const { word, drawing, letter } of keys) {
      agregar(word, drawing, letter);
    }
  }
  for (const { build, keys } of lecciones) {
    for (const { word, drawing } of build) {
      if (!drawing) continue;
      const letra = keys.find(({ letter }) => clavePalabra(word).includes(letter))?.letter ?? null;
      agregar(word, drawing, letra);
    }
  }
  return ilustradas;
}

function opcionesDibujo(objetivo: PalabraIlustrada, banco: readonly PalabraIlustrada[]): OpcionLectura[] {
  const usados = new Set([objetivo.dibujo]);
  const opciones = [{ id: objetivo.texto, texto: objetivo.texto, dibujo: objetivo.dibujo }];
  for (const { texto, dibujo } of banco) {
    if (usados.has(dibujo)) continue;
    usados.add(dibujo);
    opciones.push({ id: texto, texto, dibujo });
    if (opciones.length === 3) break;
  }
  return opciones;
}

function rondaConHueco(objetivo: PalabraIlustrada, banco: readonly string[], random: () => number): RondaLectura | null {
  const { texto, dibujo, letra } = objetivo;
  if (!letra) return null;
  const palabra = clavePalabra(texto);
  const posicion = palabra.indexOf(letra);
  if (posicion < 0) return null;
  const fin = posicion + letra.length;
  const hueco = `${texto.slice(0, posicion)}_${texto.slice(fin)}`;
  const siguiente = palabra.charAt(fin);
  const sonidoCorrecto = sonidoGrafema(letra, siguiente);
  const otras = banco.filter((ficha) => sonidoGrafema(ficha, siguiente) !== sonidoCorrecto
    && !palabrasDelCurriculo.has(clavePalabra(hueco.replace('_', ficha)))).slice(0, 2);
  if (otras.length < 2) return null;
  return { palabra: texto, dibujo, hueco, correcta: letra, opciones: mezclar([letra, ...otras], random).map((texto) => ({ id: texto, texto })) };
}

export function rondasLectura(modo: ModoLectura, hechas: readonly LetterLessonId[], random = Math.random): RondaLectura[] {
  const aprendidas = mezclar(palabrasIlustradas(hechas), random);
  const yaVistas = new Set(aprendidas.map(({ texto }) => clavePalabra(texto)));
  const respaldo = mezclar(palabrasIlustradas(vocales).filter(({ texto }) => !yaVistas.has(clavePalabra(texto))), random);
  const candidatas = [...aprendidas, ...respaldo];
  if (modo === 'lee-y-elige') {
    return candidatas.slice(0, LETTER_READING_ROUNDS).map((objetivo) => ({
      palabra: objetivo.texto, dibujo: objetivo.dibujo, hueco: null, correcta: objetivo.texto,
      opciones: mezclar(opcionesDibujo(objetivo, [...mezclar(aprendidas, random), ...respaldo]), random),
    }));
  }

  const aprendidasPorLetra = new Set<string>(LETTER_LESSONS.filter(({ id }) => hechas.includes(id)).flatMap(({ keys }) => keys.map(({ letter }) => letter)));
  const letrasAprendidas = [...aprendidasPorLetra];
  const letrasRespaldo = palabrasIlustradas(vocales).flatMap(({ letra }) => letra && !aprendidasPorLetra.has(letra) ? [letra] : []);
  // Las vocales completan el banco únicamente cuando faltan distractores aprendidos válidos.
  const rondas = candidatas.flatMap((objetivo) => {
    const banco = [...mezclar(letrasAprendidas, random), ...mezclar(letrasRespaldo, random)];
    return rondaConHueco(objetivo, banco, random) ?? [];
  });
  return rondas.slice(0, LETTER_READING_ROUNDS);
}

export interface PartidaLectura {
  rondas: readonly RondaLectura[];
  indice: number;
  aciertos: number;
  fallos: number;
  respuesta: { tipo: 'acierto' | 'error'; ficha: OpcionLectura } | null;
}

export function iniciarLectura(rondas: readonly RondaLectura[]): PartidaLectura {
  return { rondas, indice: 0, aciertos: 0, fallos: 0, respuesta: null };
}

export function responderLectura(partida: PartidaLectura, id: string): PartidaLectura {
  const ronda = partida.rondas[partida.indice];
  const ficha = ronda?.opciones.find((opcion) => opcion.id === id);
  if (!ronda || !ficha || partida.respuesta?.tipo === 'acierto') return partida;
  if (id !== ronda.correcta) return { ...partida, fallos: partida.fallos + 1, respuesta: { tipo: 'error', ficha } };
  return { ...partida, aciertos: partida.aciertos + Number(partida.fallos === 0), respuesta: { tipo: 'acierto', ficha } };
}

export function estadoFichaLectura(partida: PartidaLectura, id: string): 'normal' | 'error' | 'senalada' | 'iluminada' {
  const { respuesta } = partida;
  if (respuesta?.ficha.id === id) return respuesta.tipo === 'acierto' ? 'iluminada' : 'error';
  if (partida.fallos >= 2 && partida.rondas[partida.indice]?.correcta === id) return 'senalada';
  return 'normal';
}

export function avanzarRondaLectura(partida: PartidaLectura): PartidaLectura {
  return partida.respuesta?.tipo === 'acierto'
    ? { ...partida, indice: partida.indice + 1, fallos: 0, respuesta: null }
    : partida;
}

export function resultadoLectura({ aciertos, rondas, indice }: PartidaLectura) {
  return rondas.length && indice === rondas.length
    ? { score: Math.round(100 * aciertos / rondas.length), data: { aciertos, rondas: rondas.length } }
    : null;
}
