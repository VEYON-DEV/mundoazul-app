import type { NotebookPage } from '@mundoazul/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { useToday } from '../../api/game';
import { useVoice } from '../../lib/voice/context';
import { activityHref, cuadernoHref, notebookPage } from '../navegacion/destinos';
import { useEnergia } from '../navegacion/modelo';
import { limaToday } from './notebook-dates';
import { useNotebookPage } from './use-notebook-page';

export function useCuadernoModelo() {
  const voice = useVoice();
  const today = useToday().data;
  return {
    ...useEnergia(),
    dosisPendientes: today?.date === limaToday() ? today.doses.filter((dose) => !dose.taken).length : undefined,
    abrir: (page: NotebookPage) => router.push(cuadernoHref(page)),
    abrirMedicinas: () => router.push(activityHref('medicinas', 'cuaderno')),
    abrirCitas: () => router.push(activityHref('agenda', 'cuaderno')),
    dictarNota: voice.listen,
  };
}
export type CuadernoProps = ReturnType<typeof useCuadernoModelo>;

export function useCuadernoPaginaModelo() {
  const params = useLocalSearchParams();
  const page = notebookPage(params.page) ?? 'today';
  return useNotebookPage({
    page,
    onPage: (next) => router.setParams({ page: next }),
    onBack: () => router.canGoBack() ? router.back() : router.replace('/cuaderno'),
  });
}
export type CuadernoPaginaProps = ReturnType<typeof useCuadernoPaginaModelo>;
