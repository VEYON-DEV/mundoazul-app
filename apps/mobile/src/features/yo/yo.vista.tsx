import { StyleSheet } from 'react-native';
import { YoVista } from '../../ui/pantallas/Yo';
import { Escena } from '../../world/Escena';
import type { YoProps } from './modelo';

/** Yo: tu personaje de cuerpo entero en tu ciudad y lo tuyo debajo. */
export function Yo(modelo: YoProps) {
  return <YoVista {...modelo} escena={<Escena island="ciudad" uso="yo" animada style={StyleSheet.absoluteFill} />} />;
}
