import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, Platform } from 'react-native';
import { success } from '../../../lib/feedback';
import { useVoice } from '../../../lib/voice';
import type { ActivityProps } from '../types';
import { faseGuia, type FaseGuia, LINEAS, puedeAbrirWhatsApp, TAREAS, type TareaReal, tiendaWhatsApp, WHATSAPP_HOME } from './guia-real';

/**
 * Una tarea de WhatsApp en el celular de verdad. Al abrirla tu personaje dice
 * «salgamos» y recién al terminar de decirlo se enciende Acompañarme con el
 * objetivo (encenderlo corta la voz); así, al salir de MundoAzul ya flota
 * encima sabiendo qué guiar. Al volver se pregunta si lo logró: lo confirma la
 * persona, nunca se da por hecho. Si falta WhatsApp, primero se instala y
 * después se sigue con la tarea. Lo que esta actividad encendió, lo apaga al
 * terminar o salir.
 */
export function useGuiaReal({ inicial, intro, say, onComplete, onExit }: {
  inicial: TareaReal;
  intro: string;
} & Pick<ActivityProps, 'say' | 'onComplete' | 'onExit'>) {
  const voice = useVoice();
  const c = voice.companion;
  const [tarea, setTarea] = useState<TareaReal>(inicial);
  const [intentado, setIntentado] = useState(false);
  const [enVuelo, setEnVuelo] = useState(false);
  const [volvio, setVolvio] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const soporta = c.supported && voice.enabled;
  const fase = faseGuia({ soporta, activo: c.active, encendiendo: c.starting || enVuelo, permitido: c.overlayAllowed, intentado, volvio });
  const live = useRef({ voice, tarea, fase });
  live.current = { voice, tarea, fase };
  /** Esta actividad lo encendió (no estaba ya acompañando). */
  const nuestro = useRef(false);
  const acompanado = useRef(false);
  const instalo = useRef(false);
  const salio = useRef(false);
  const fueAjustes = useRef(false);
  const montada = useRef(false);
  const abriendo = useRef(false);
  const completando = useRef(false);

  const apagarNuestro = useCallback(() => {
    if (!nuestro.current) return false;
    nuestro.current = false;
    live.current.voice.companion.stop();
    return true;
  }, []);

  const encender = useCallback(async (t: TareaReal) => {
    const v = live.current.voice;
    setIntentado(true);
    if (!v.companion.supported || !v.enabled || !v.companion.overlayAllowed) return;
    const ya = v.companion.active;
    setEnVuelo(true);
    try {
      // La actividad muestra su propio paso de permiso: no se va a Ayuda.
      if ((await v.startGuidance(TAREAS[t].objetivo, { openSetup: false })) !== 'started') return;
      acompanado.current = true;
      if (!ya) nuestro.current = true;
      // Se salió de la actividad mientras se encendía (un permiso del sistema a la vista).
      if (!montada.current) apagarNuestro();
    } finally {
      setEnVuelo(false);
    }
  }, [apagarNuestro]);

  const dichos = useRef(new Set<FaseGuia>());
  useEffect(() => {
    let vivo = true;
    montada.current = true;
    // Sin acompañante no se promete guiar afuera: se dejan los pasos aquí.
    if (!soporta) dichos.current.add('sin-acompanante');
    void say(soporta ? intro : LINEAS.sinAcompanante).then(() => { if (vivo) void encender(inicial); });
    return () => { vivo = false; montada.current = false; apagarNuestro(); };
  }, []);

  // Volvió de Ajustes con el permiso: sale con su personaje sin otro toque.
  useEffect(() => {
    if (!fueAjustes.current || !c.overlayAllowed || c.active || c.starting) return;
    fueAjustes.current = false;
    void encender(live.current.tarea);
  }, [c.overlayAllowed]);

  // Salir de MundoAzul con tu personaje afuera (o con los pasos) y volver: ¿lo lograste?
  useEffect(() => {
    const sub = AppState.addEventListener('change', (estado) => {
      const f = live.current.fase;
      if (estado === 'background' && (abriendo.current || f === 'listo' || f === 'sin-acompanante' || f === 'apagado')) salio.current = true;
      else if (estado === 'active' && salio.current) {
        salio.current = false;
        setVolvio(true);
      }
    });
    return () => sub.remove();
  }, []);

  // Una vez por momento, después del saludo. «Listo» espera un instante: encender
  // Acompañarme reinicia la conversación (y su voz) en ese mismo cuadro.
  useEffect(() => {
    if (!intentado) return;
    if (fase === 'volvio') {
      void say(live.current.tarea === 'instalar' ? LINEAS.volvioInstalar : LINEAS.volvio);
      return;
    }
    if (dichos.current.has(fase)) return;
    dichos.current.add(fase);
    if (fase === 'listo') {
      const t = setTimeout(() => void say(LINEAS.listo), 400);
      return () => clearTimeout(t);
    }
    if (fase === 'permiso') void say(LINEAS.permiso);
    if (fase === 'sin-acompanante') void say(LINEAS.sinAcompanante);
  }, [fase, intentado]);

  const permitir = () => {
    fueAjustes.current = true;
    c.openSettings();
  };

  const abrirWhatsApp = async () => {
    const { tarea, fase } = live.current;
    if (abriendo.current || completando.current || !puedeAbrirWhatsApp(tarea, fase)) return;
    abriendo.current = true;
    if (fase === 'volvio') setVolvio(false);
    setAviso(null);
    try {
      await Linking.openURL(WHATSAPP_HOME);
    } catch {
      if (montada.current) {
        if (fase === 'volvio') setVolvio(true);
        setAviso('No pude abrir WhatsApp. Ábrelo desde el inicio del celular o elige «No tengo WhatsApp».');
      }
    } finally {
      abriendo.current = false;
    }
  };

  const abrirTienda = async () => {
    setAviso(null);
    const tienda = tiendaWhatsApp(Platform.OS);
    for (const url of tienda.urls) {
      try {
        await Linking.openURL(url);
        return;
      } catch {
        // Sin esa app de tienda: la siguiente dirección.
      }
    }
    setAviso(`No pude abrir ${tienda.nombre}. Ábrela tú desde el inicio del celular.`);
  };

  /** Le falta WhatsApp: tu personaje pasa a guiar la instalación y después vuelve a la tarea. */
  const instalar = async () => {
    setTarea('instalar');
    setVolvio(false);
    const v = live.current.voice;
    if (v.companion.active) void v.startGuidance(TAREAS.instalar.objetivo);
    await say(LINEAS.instalar);
    await abrirTienda();
  };

  const logrado = async () => {
    if (completando.current) return;
    const v = live.current.voice;
    if (live.current.tarea === 'instalar' && inicial !== 'instalar') {
      instalo.current = true;
      setTarea(inicial);
      setVolvio(false);
      if (v.companion.active) void v.startGuidance(TAREAS[inicial].objetivo);
      void say(v.companion.active ? LINEAS.instalado : LINEAS.instaladoSolo);
      return;
    }
    completando.current = true;
    success();
    // La meta ya se cumplió: si Acompañarme sigue encendido (lo encendió la persona), ya no guía esto.
    v.clearGuidance();
    // Se apaga antes: al apagarse, la conversación se reinicia y cortaría la celebración.
    apagarNuestro();
    const ok = await Promise.resolve(onComplete({ score: 100, data: { tarea: inicial, acompanado: acompanado.current, instaloWhatsApp: instalo.current, confirmadoPor: 'persona' } })).catch(() => false);
    if (ok === false) completando.current = false;
  };

  const todaviaNo = () => {
    setVolvio(false);
    void say(live.current.voice.companion.active ? LINEAS.otraVez : LINEAS.otraVezSolo);
  };

  const despues = () => {
    live.current.voice.clearGuidance();
    // Apagarlo reinicia la conversación y cortaría la despedida.
    if (!apagarNuestro()) void say(LINEAS.despues);
    onExit();
  };

  return {
    fase, tarea, aviso, companion: c, vozApagada: c.supported && !voice.enabled,
    tienda: tiendaWhatsApp(Platform.OS).nombre,
    acciones: { permitir, otraVez: () => void encender(live.current.tarea), abrirWhatsApp, abrirTienda, instalar, logrado, todaviaNo, despues },
  };
}
