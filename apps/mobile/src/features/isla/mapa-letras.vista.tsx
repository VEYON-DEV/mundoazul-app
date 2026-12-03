import { useCallback } from 'react';
import type { Personaje } from '../../ui/mapa-letras/Clase';
import { MapaLetrasVista } from '../../ui/pantallas/MapaLetras';
import { AvatarPreview } from '../../world/AvatarPreview';
import type { MapaLetrasModelo } from './mapa-letras.modelo';

/** El Reino de las Letras como mapa de niveles, con tu personaje (3D) parado en tu nivel. */
export function MapaLetras({ avatar, ...modelo }: MapaLetrasModelo) {
  const personaje = useCallback<Personaje>(
    ({ alto, gesto, alDibujar }) => (avatar ? <AvatarPreview config={avatar} height={alto} bare spin={false} gesture={gesto} onFrame={alDibujar} /> : null),
    [avatar],
  );
  return <MapaLetrasVista {...modelo} personaje={avatar ? personaje : undefined} />;
}
