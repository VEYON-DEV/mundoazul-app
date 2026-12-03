import { activityById } from '@mundoazul/shared';
import { useEffect, useRef, useState } from 'react';
import type { ActivityProps } from '../types';
import { tareasEscribir, type TareaEscribir } from './tareas-escribir';
import { useEntrega } from './use-entrega';
import { useProgresoLetras } from './use-progreso';
import { useRespuestaTrazo, useTrazo } from './use-trazo';
import { useComandosLetras, useVozLetras } from './use-voz-letras';
import { LETRAS_DICE } from './voz-textos';

export function useEscribir({ onComplete, mostrar, registrarRepeticion }: Pick<ActivityProps, 'onComplete' | 'mostrar' | 'registrarRepeticion'>) {
  const progreso = useProgresoLetras();
  const [tareas, setTareas] = useState<TareaEscribir[]>([]);
  useEffect(() => {
    if (!progreso.cargando && !tareas.length) setTareas(tareasEscribir(progreso.hechas));
  }, [progreso.cargando, progreso.hechas, tareas.length]);

  const glifos = tareas.flatMap(({ glifos: sequence }) => sequence);
  const trazo = useTrazo(glifos);
  const entrega = useEntrega(onComplete);
  const { hablar, hablando } = useVozLetras(mostrar);
  const intro = activityById('escribir')!.intro;
  const texto = trazo.demostrar ? LETRAS_DICE.demuestra : LETRAS_DICE.traza;

  useEffect(() => {
    if (tareas.length) void hablar([{ texto: intro }]);
  }, [tareas.length, hablar, intro]);
  useRespuestaTrazo(trazo, hablar);

  const guardar = () => entrega.guardar({
    score: Math.round(100 * trazo.primerIntento / glifos.length),
    data: { letras: glifos.length },
  });
  const latestSave = useRef(guardar);
  latestSave.current = guardar;
  useEffect(() => {
    if (trazo.terminado) {
      void hablar([]);
      void latestSave.current();
    }
  }, [trazo.terminado, hablar]);

  let indiceEnTarea = trazo.indice;
  const indiceTarea = tareas.findIndex((tarea) => {
    if (indiceEnTarea < tarea.glifos.length) return true;
    indiceEnTarea -= tarea.glifos.length;
    return false;
  });
  const escucharOtraVez = () => { void hablar([{ texto }], true); };
  const seguir = () => { if (trazo.terminado) void guardar(); };
  useComandosLetras({ repetir: escucharOtraVez, registrarRepeticion, borrar: trazo.glifo ? trazo.borrar : undefined,
    seguir: entrega.errorGuardado ? seguir : undefined });

  return {
    tareas, tarea: tareas[indiceTarea] ?? null, indiceTarea, indiceEnTarea, trazo,
    paso: trazo.terminado ? 'fin' : trazo.glifo ? 'traza' : 'cargando', hablando,
    guardando: entrega.guardando, errorGuardado: entrega.errorGuardado, escucharOtraVez, seguir,
  } as const;
}
