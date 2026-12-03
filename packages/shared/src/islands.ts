/*
 * Las 9 islas del mundo. En el primer corte no hay misiones: cada isla se puede
 * visitar por dentro y Pico avisa que pronto habrá retos. Las 3 últimas siguen
 * bajo nubes.
 */

export const ISLAND_IDS = [
  'ciudad',
  'movimiento',
  'mente',
  'digital',
  'tiempo',
  'vida',
  'vinculos',
  'conocimiento',
  'autonomia',
] as const;

export type IslandId = (typeof ISLAND_IDS)[number];
export type IslandState = 'abierta' | 'dormida';

export interface Island {
  id: IslandId;
  name: string;
  /** Área de bienestar, en palabras simples. */
  area: string;
  color: string;
  description: string;
  /** Estado inicial; el servidor puede abrir islas dormidas más adelante. */
  initialState: IslandState;
  home?: true;
}

export const ISLANDS: readonly Island[] = [
  {
    id: 'ciudad',
    name: 'Mi ciudad',
    area: 'Hogar y vida diaria',
    color: '#F2B233',
    description: 'Tu casa, tus vecinos y la plaza. Desde aquí viajas a cada isla.',
    initialState: 'abierta',
    home: true,
  },
  {
    id: 'movimiento',
    name: 'Valle del Movimiento',
    area: 'Actividad física',
    color: '#E8643C',
    description: 'Caminar, estirar y mantener el equilibrio.',
    initialState: 'abierta',
  },
  {
    id: 'mente',
    name: 'Bosque de la Mente',
    area: 'Memoria y atención',
    color: '#8C6CF0',
    description: 'Memoria, palabras y atención entre árboles.',
    initialState: 'abierta',
  },
  {
    id: 'digital',
    name: 'Ciudad Digital',
    area: 'Uso del celular',
    color: '#16A0B8',
    description: 'Celular, WhatsApp, videollamadas y cómo evitar estafas.',
    initialState: 'abierta',
  },
  {
    id: 'tiempo',
    name: 'Torre del Tiempo',
    area: 'Rutinas y recordatorios',
    color: '#5A66D6',
    description: 'Citas, medicinas, cumpleaños y rutinas a tiempo.',
    initialState: 'abierta',
  },
  {
    id: 'vida',
    name: 'Jardín de la Vida',
    area: 'Alimentación y descanso',
    color: '#2E9E5B',
    description: 'Comida, agua, sueño y autocuidado.',
    initialState: 'abierta',
  },
  {
    id: 'vinculos',
    name: 'Plaza de los Vínculos',
    area: 'Familia y comunidad',
    color: '#C23A6B',
    description: 'Amigos, familia y comunidad. Se abre cuando avances en las otras islas.',
    initialState: 'dormida',
  },
  {
    id: 'conocimiento',
    name: 'Reino de las Letras',
    area: 'Leer y escribir',
    color: '#E8B04A',
    description: 'Aprende a leer y escribir a tu ritmo: letras, sílabas, palabras de todos los días y tu nombre.',
    initialState: 'abierta',
  },
  {
    id: 'autonomia',
    name: 'Camino de la Autonomía',
    area: 'Vida diaria',
    color: '#9A5B2E',
    description: 'Hogar, compras, cocina y autocuidado: “yo puedo hacerlo”. Muy pronto.',
    initialState: 'dormida',
  },
];

/** Estados de la Esfera de Poder de cada submundo (documento del proyecto, sección 9). */
export const SPHERE_STATES = ['dormida', 'activa', 'fortalecida', 'avanzada', 'maestra'] as const;
export type SphereState = (typeof SPHERE_STATES)[number];

export interface IslandStatus {
  id: IslandId;
  state: IslandState;
}

export interface WorldResponse {
  islands: IslandStatus[];
}
