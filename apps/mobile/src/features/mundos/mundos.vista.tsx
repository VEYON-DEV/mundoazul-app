import { StyleSheet } from 'react-native';
import { MundosVista } from '../../ui/pantallas/Mundos';
import { Escena } from '../../world/Escena';
import type { MundosProps } from './modelo';

/** Mundos: cada tarjeta lleva la foto apaisada de tu personaje en su isla (captura guardada, sin 3D vivo). */
export function Mundos(modelo: MundosProps) {
  return <MundosVista {...modelo} carta={(id) => <Escena island={id} uso="ancha" style={StyleSheet.absoluteFill} />} />;
}
