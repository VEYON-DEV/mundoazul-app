import { StyleSheet } from 'react-native';
import { IslaVista } from '../../ui/pantallas/Isla';
import { Escena } from '../../world/Escena';
import type { IslaProps } from './modelo';

/** Una isla: tu personaje haciendo lo suyo en ella (escena viva) y sus actividades. */
export function Isla(modelo: IslaProps) {
  const id = modelo.isla?.id;
  return <IslaVista {...modelo} escena={id ? <Escena island={id} uso="isla" animada style={StyleSheet.absoluteFill} /> : undefined} />;
}
