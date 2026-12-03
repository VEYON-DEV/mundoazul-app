import { router, useIsFocused } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useProgress } from '../../api/game';
import { useMe } from '../../api/queries';
import { setCurrentIsland } from '../../lib/donde';
import { useVoiceCommands } from '../../lib/voice';
import { useVoice } from '../../lib/voice/context';
import type { ClaseNivel } from '../../ui/mapa-letras/Clase';
import type { NivelMapa } from '../../ui/pantallas/MapaLetras';
import { ACTIVITY_ICON } from '../juego/activity-icons';
import { activityHref, pasearHref } from '../navegacion/destinos';
import { useEnergia } from '../navegacion/modelo';
import { NIVELES_LETRAS, useNivelesLetras } from './niveles-letras';

/*
 * El mapa de niveles del Reino de las Letras: qué nivel toca, qué dice tu personaje al tocar una
 * ficha, la pizarra de cada nivel (en voz alta: para avanzar no hace falta leer) y adónde lleva.
 */

const ISLA = 'conocimiento' as const;

export function useMapaLetrasModelo() {
  const { niveles: estados, indiceActual, detalles, cargando } = useNivelesLetras();
  const progreso = useProgress();
  const me = useMe();
  const voz = useVoice();
  const focused = useIsFocused();
  const listo = progreso.isSuccess && !cargando;

  const [abierta, setAbierta] = useState<number | null>(null);
  const [globo, setGlobo] = useState<{ numero: number; texto: string; key: number } | null>(null);
  const [sacudir, setSacudir] = useState<{ numero: number; key: number } | null>(null);
  const [avance, setAvance] = useState<{ de: number; key: number } | null>(null);
  const llave = useRef(0);

  const niveles: NivelMapa[] = estados.map((n) => ({
    numero: n.numero,
    estado: n.estado,
    titulo: n.actividad ? detalles[n.actividad].titulo : undefined,
    icono: n.actividad ? ACTIVITY_ICON[n.actividad] : undefined,
  }));
  const reales = NIVELES_LETRAS.length;
  const hechos = estados.filter((n) => n.estado === 'hecho').length;
  const tituloActual = indiceActual === null ? null : niveles[indiceActual]?.titulo ?? null;

  const decir = useCallback((numero: number, texto: string, enVozAlta = true) => {
    setGlobo({ numero, texto, key: ++llave.current });
    if (enVozAlta) void voz.speak(texto, { interrupt: true });
  }, [voz]);
  // Para los temporizadores: la voz cambia de identidad mientras habla y no debe cancelarlos.
  const decirLuego = useRef(decir);
  decirLuego.current = decir;

  /* Al llegar: tu personaje te dice qué toca (sin voz: el círculo azul que late ya lo muestra). */
  const saludado = useRef(false);
  useEffect(() => {
    if (!listo || !focused || saludado.current) return;
    saludado.current = true;
    if (tituloActual && indiceActual !== null) decir(indiceActual + 1, `Hoy toca «${tituloActual}». Toca el círculo azul.`, false);
    else decir(reales, 'Ya hiciste todos los niveles que hay. Pronto llegan más.', false);
  }, [listo, focused, tituloActual, indiceActual, reales, decir]);

  /* Al volver de una actividad con un nivel nuevo ganado: celebra y camina al siguiente. Solo con
     el mapa a la vista: si el progreso llega mientras sigue el resultado, espera a que vuelva. */
  const antes = useRef<number | null | undefined>(undefined);
  useEffect(() => {
    if (!listo || !focused) return;
    const previo = antes.current;
    antes.current = indiceActual;
    if (previo === undefined || previo === null || indiceActual === previo) return;
    if (indiceActual !== null && indiceActual < previo) return;
    setAvance({ de: previo, key: ++llave.current });
    const texto = tituloActual ? `¡Muy bien! Ahora sigue «${tituloActual}».` : '¡Terminaste todos los niveles que hay! Pronto llegan más.';
    const numero = indiceActual === null ? reales : indiceActual + 1;
    const id = setTimeout(() => decirLuego.current(numero, texto), 820);
    return () => clearTimeout(id);
  }, [listo, focused, indiceActual, tituloActual, reales]);

  /* El globito se va solo después de un rato. */
  useEffect(() => {
    if (!globo) return;
    const id = setTimeout(() => setGlobo((g) => (g?.key === globo.key ? null : g)), 7000);
    return () => clearTimeout(id);
  }, [globo]);

  useEffect(() => { if (focused) setCurrentIsland(ISLA); }, [focused]);
  useEffect(() => { if (!focused) setAbierta(null); }, [focused]);

  const claseDe = (numero: number): ClaseNivel | null => {
    const n = estados[numero - 1];
    if (!n?.actividad) return null;
    const d = detalles[n.actividad];
    const repaso = n.estado === 'hecho';
    // Una frase corta y propia: la actividad dice su explicación al empezar, no se repite aquí.
    const intro = repaso
      ? `¿Repasamos «${d.titulo}»? Son ${d.minutos} minutos.`
      : `Nivel ${numero}: «${d.titulo}». Son ${d.minutos} minutos. ¿Empezamos?`;
    return {
      numero,
      titulo: d.titulo,
      minutos: d.minutos,
      intro,
      grande: d.pizarra.grande,
      palabras: d.pizarra.palabras,
      pasos: d.pizarra.pasos,
      repaso,
      hechaHoy: d.hechaHoy,
    };
  };
  const clase = abierta === null ? null : claseDe(abierta);

  const tocar = (numero: number) => {
    const n = estados[numero - 1];
    // Antes de que llegue el progreso no se sabe qué nivel toca: no se sacude ni se abre nada.
    if (!n || !listo) return;
    if (n.estado === 'pronto') return decir(numero, 'Aquí va a llegar un nivel nuevo. Muy pronto.');
    if (n.estado === 'cerrado') {
      setSacudir({ numero, key: ++llave.current });
      return decir(numero, tituloActual ? `Primero terminamos «${tituloActual}».` : 'Este nivel todavía no toca.');
    }
    const c = claseDe(numero);
    if (!c) return;
    setGlobo(null);
    setAbierta(numero);
    void voz.speak(c.intro, { interrupt: true });
  };
  const cerrar = () => {
    voz.stop();
    setAbierta(null);
  };
  const empezar = () => {
    const n = abierta === null ? null : estados[abierta - 1];
    voz.stop();
    // La pizarra se cierra cuando la pantalla pierde el foco, no antes: cerrarla aquí devolvería el
    // lienzo 3D del mapa justo cuando la actividad monta el suyo.
    if (n?.actividad) router.push(activityHref(n.actividad, `isla:${ISLA}`));
    else setAbierta(null);
  };
  const pasear = () => router.navigate(pasearHref(ISLA, 'dentro'));
  useVoiceCommands([
    { phrases: ['pasear', 'pasear por la isla', 'entrar al mundo 3d'], label: 'Pasear por la isla', run: pasear },
    { phrases: ['mi nivel', 'abrir mi nivel', 'siguiente nivel'], label: 'Abrir tu nivel', run: () => tocar((indiceActual ?? reales - 1) + 1) },
  ], focused);

  return {
    ...useEnergia(),
    avatar: me.data?.avatar ?? undefined,
    niveles,
    actual: indiceActual,
    hechos,
    reales,
    listo,
    visible: focused,
    clase,
    hablando: voz.speaking,
    globo,
    sacudir,
    avance,
    tocar,
    cerrar,
    empezar,
    pasear,
    volver: () => (router.canGoBack() ? router.back() : router.replace('/mundos')),
  };
}

export type MapaLetrasModelo = ReturnType<typeof useMapaLetrasModelo>;
