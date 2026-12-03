import { StyleSheet } from 'react-native';
import { HoyVista } from '../../ui/pantallas/Hoy';
import { Escena } from '../../world/Escena';
import type { HoyProps } from './modelo';

/** Hoy: tu personaje vivo en Mi ciudad y, en la tarjeta del siguiente paso, su foto en esa isla. */
export function Hoy(modelo: HoyProps) {
  const carta = modelo.siguientePaso?.isla ?? null;
  // La escena de arriba no espera a la tarjeta: cada una muestra su foto guardada apenas la tiene.
  return (
    <HoyVista
      {...modelo}
      escena={<Escena island="ciudad" uso="hoy" animada style={StyleSheet.absoluteFill} />}
      carta={carta ? <Escena island={carta} uso="carta" style={StyleSheet.absoluteFill} /> : undefined}
    />
  );
}
