import { router } from 'expo-router';
import { useProgress } from '../../api/game';
import { useVoice } from '../../lib/voice/context';
import { abrirDestino, type AppTab } from './destinos';

export interface BarraProps {
  activa: AppTab | null;
  onTab(tab: AppTab): void;
  onHablar(): void;
  hablando: boolean;
}

export function useBarraModelo(activa: AppTab | null, onTab: BarraProps['onTab']): BarraProps {
  const voice = useVoice();
  return { activa, onTab, onHablar: voice.listen, hablando: voice.interacting || voice.listening || voice.preparing };
}

export const abrirTienda = () => abrirDestino(router, '/tienda');
export const volver = () => router.canGoBack() ? router.back() : router.replace('/hoy');

export function useEnergia() {
  return { energia: useProgress().data?.credits ?? 0, abrirTienda };
}
