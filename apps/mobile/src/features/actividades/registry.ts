import type { ActivityId } from '@mundoazul/shared';
import type { ComponentType } from 'react';
import Estafa from './digital/Estafa';
import { GuiaFoto, GuiaMensaje } from './digital/GuiaReal';
import Escribir from './letras/Escribir';
import { CompletaPalabra, LeeYElige } from './letras/Lectura';
import Letras from './letras/Letras';
import MiNombre from './letras/MiNombre';
import ListaCompras from './mente/ListaCompras';
import Parejas from './mente/Parejas';
import Caminata from './movimiento/Caminata';
import Rutina from './movimiento/Rutina';
import Terapia from './movimiento/Terapia';
import Agenda from './tiempo/Agenda';
import Medicinas from './tiempo/Medicinas';
import type { ActivityProps } from './types';
import Agua from './vida/Agua';
import Plato from './vida/Plato';

/** Cada actividad del catálogo (packages/shared/src/game.ts) y su pantalla. */
export const ACTIVITY_SCREENS: Record<ActivityId, ComponentType<ActivityProps>> = {
  'lista-compras': ListaCompras,
  parejas: Parejas,
  rutina: Rutina,
  caminata: Caminata,
  terapia: Terapia,
  estafa: Estafa,
  mensaje: GuiaMensaje,
  'foto-familiar': GuiaFoto,
  medicinas: Medicinas,
  agenda: Agenda,
  agua: Agua,
  plato: Plato,
  letras: Letras,
  escribir: Escribir,
  'mi-nombre': MiNombre,
  'lee-y-elige': LeeYElige,
  'completa-palabra': CompletaPalabra,
};
