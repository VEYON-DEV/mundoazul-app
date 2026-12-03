import type { ActivityId } from '@mundoazul/shared';
import type { IconName } from '../../ui/icons';

/** Ícono de cada actividad: su marca en la isla, el panel de abajo y la lista. Una actividad nueva exige el suyo. */
export const ACTIVITY_ICON: Record<ActivityId, IconName> = {
  'lista-compras': 'lista',
  parejas: 'dado',
  rutina: 'cuerpo',
  caminata: 'zapatilla',
  terapia: 'objetivos',
  estafa: 'alerta',
  mensaje: 'celular',
  'foto-familiar': 'camara',
  medicinas: 'corazon',
  agenda: 'reloj',
  agua: 'vaso',
  plato: 'plato',
  letras: 'cuaderno',
  escribir: 'lapiz',
  'mi-nombre': 'yo',
  'lee-y-elige': 'foto',
  'completa-palabra': 'ficha',
};
