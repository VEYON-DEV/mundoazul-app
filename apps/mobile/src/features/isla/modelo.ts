import { activitiesOf, ISLANDS, type ActivityId } from '@mundoazul/shared';
import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { useProgress, useToday } from '../../api/game';
import { useWorld } from '../../api/queries';
import { useVoiceCommands } from '../../lib/voice';
import { setCurrentIsland } from '../../lib/donde';
import { ACTIVITY_ICON } from '../juego/activity-icons';
import { activityHref, islandId, pasearHref } from '../navegacion/destinos';
import { useEnergia } from '../navegacion/modelo';
import { limaToday } from '../notebook/notebook-dates';

export function useIslaModelo() {
  const id = islandId(useLocalSearchParams().id);
  const focused = useIsFocused();
  const world = useWorld();
  const progress = useProgress();
  const today = useToday().data;
  const date = limaToday();
  const meta = ISLANDS.find((island) => island.id === id);
  const estado = world.data?.islands.find((island) => island.id === id)?.state ?? meta?.initialState;
  const isla = meta && estado ? { ...meta, estado, esfera: progress.data?.spheres[meta.id] } : null;
  const actividades = id && estado !== 'dormida' ? activitiesOf(id).map((a) => ({
    id: a.id,
    titulo: a.title,
    minutos: a.minutes,
    energia: a.energy,
    hechaHoy: (today?.date === date && today.challenges.some((c) => c.activityId === a.id && c.done))
      || (!today || today.date === date ? (progress.data?.todayCounts[a.id] ?? 0) > 0 : false),
    icono: ACTIVITY_ICON[a.id],
  })) : [];
  useEffect(() => { if (id && focused) setCurrentIsland(id); }, [id, focused]);
  const pasear = () => { if (id && estado !== 'dormida') router.navigate(pasearHref(id, 'dentro')); };
  useVoiceCommands([{ phrases: ['pasear', 'pasear por la isla', 'entrar al mundo 3d'], label: 'Pasear por la isla', run: pasear }], Boolean(isla && estado !== 'dormida'));
  return {
    ...useEnergia(),
    isla, actividades,
    volver: () => router.canGoBack() ? router.back() : router.replace('/mundos'),
    empezar: (activity: ActivityId) => {
      if (id && actividades.some((a) => a.id === activity)) router.push(activityHref(activity, `isla:${id}`));
    },
    pasear,
  };
}

export type IslaProps = ReturnType<typeof useIslaModelo>;
