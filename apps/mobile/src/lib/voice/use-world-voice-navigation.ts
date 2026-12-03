import { useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { islandId } from '../../features/navegacion/destinos';
import type { IslandRuntime } from '../../world/build-world';
import type { WorldController } from '../../world/controller';

/** Consume el destino de Pasear con las mismas transiciones que los botones. */
export function useWorldVoiceNavigation(controller: WorldController, islands: IslandRuntime[], ready: boolean): void {
  const { island, modo, visit } = useLocalSearchParams<{ island?: string; modo?: string; visit?: string }>();
  useEffect(() => {
    const id = islandId(island);
    if (!ready || !id) return;
    const index = islands.findIndex((i) => i.meta.id === id);
    const enter = modo !== 'fuera';
    if (index < 0 || (enter && islands[index]?.state === 'dormida')) return;
    let consumed = false;
    let cancelled = false;
    const advance = () => {
      if (cancelled || consumed || controller.ui.busy) return;
      if (controller.ui.mode === 'dentro') {
        if (controller.ui.index !== index || !enter) controller.exit();
        else consumed = true;
        return;
      }
      consumed = true;
      if (controller.ui.index === index) {
        if (enter) controller.enter();
      } else {
        controller.go(index, () => { if (!cancelled && enter) controller.enter(); });
      }
    };
    const unsubscribe = controller.subscribe(advance);
    advance();
    return () => { cancelled = true; unsubscribe(); };
  }, [controller, islands, ready, island, modo, visit]);
}
