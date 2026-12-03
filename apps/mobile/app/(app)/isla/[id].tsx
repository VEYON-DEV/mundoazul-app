import { router, useLocalSearchParams } from 'expo-router';
import type { ReactNode } from 'react';
import { Isla } from '../../../src/features/isla/isla.vista';
import { MapaLetras } from '../../../src/features/isla/mapa-letras.vista';
import { useMapaLetrasModelo } from '../../../src/features/isla/mapa-letras.modelo';
import { useIslaModelo } from '../../../src/features/isla/modelo';
import { Barra } from '../../../src/features/navegacion/barra.vista';
import { irAPestana, islandId } from '../../../src/features/navegacion/destinos';
import { useBarraModelo } from '../../../src/features/navegacion/modelo';

export default function IslaScreen() {
  const barra = useBarraModelo('mundos', (tab) => irAPestana(router, `/${tab}`));
  const id = islandId(useLocalSearchParams().id);
  const abajo = <Barra {...barra} />;
  return id === 'conocimiento' ? <ReinoDeLasLetras barra={abajo} /> : <><IslaComun />{abajo}</>;
}

/** El Reino de las Letras es un mapa de niveles. Mientras su pizarra está abierta, no hay barra. */
function ReinoDeLasLetras({ barra }: { barra: ReactNode }) {
  const modelo = useMapaLetrasModelo();
  return <><MapaLetras {...modelo} />{modelo.clase ? null : barra}</>;
}

function IslaComun() {
  return <Isla {...useIslaModelo()} />;
}
