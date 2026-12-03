import type { BlockBatch } from '../blocks';

/*
 * Lo común del cerro del fondo de la Torre del Tiempo: un lote que reparte las
 * cajas entre el de la isla y uno propio, los tonos del pueblo del cerro y el
 * contexto que reciben las piezas (casas, muros, capilla, peña y vegetación).
 */

/**
 * Lote repartido: las primeras `left` cajas van al lote de la isla (las mismas
 * que ponía el cerro de antes, así la variación de tono de la torre, la plaza y
 * los jardines que se arman después no cambia) y el resto, al lote propio.
 */
export class Split {
  constructor(
    private readonly head: BlockBatch,
    private left: number,
    readonly tail: BlockBatch,
  ) {}

  private next(): BlockBatch {
    return this.left-- > 0 ? this.head : this.tail;
  }

  box(w: number, h: number, d: number, color: string, x: number, y: number, z: number, rotY = 0): this {
    this.next().box(w, h, d, color, x, y, z, rotY);
    return this;
  }

  boxC(w: number, h: number, d: number, color: string, cx: number, cy: number, cz: number, rx = 0, ry = 0, rz = 0): this {
    this.next().boxC(w, h, d, color, cx, cy, cz, rx, ry, rz);
    return this;
  }

  /** Cajas que todavía faltaban para completar el lote de la isla. */
  get pending(): number {
    return Math.max(0, this.left);
  }
}

export interface Hill {
  /** Lo fijo (piedra, muros, casas). */
  b: Split;
  /** Copas, cipreses y enredaderas (se mecen con el viento). */
  fol: Split;
  /** Azar propio del cerro: no toca el de la isla. */
  rand: () => number;
  /** Ventana: vidrio apagado en el lote fijo y, si la isla no duerme, encendida en su nivel de la esfera. */
  lit(w: number, h: number, d: number, x: number, y: number, z: number): void;
}

export const rnd = (hill: Hill, a: number, b: number) => a + hill.rand() * (b - a);
export const choose = <V>(hill: Hill, list: readonly V[]): V => list[Math.floor(hill.rand() * list.length)]!;

/**
 * Tonos del cerro: estuco cálido y teja de barro como la plaza, piedra de los
 * muros en hiladas, y lo más alto y lejano (la peña) más claro y frío.
 */
export const H = {
  walls: ['#F7EBD0', '#F1DDB4', '#F4D9BE', '#EFE3CF', '#F6E2A8', '#EBCFAE'],
  roofs: ['#D8774A', '#C4633A', '#E08A5A', '#CE6E45', '#B95A36'],
  shutters: ['#3D5AC8', '#2F7F86', '#4E6FD6', '#5E8C4E'],
  doors: ['#6B4228', '#3D5AC8', '#7A4E2D', '#2F6F77'],
  plinth: '#CDB58C',
  trim: '#E2CC9E',
  frame: '#E9DDC4',
  glass: '#A9C7E8',
  recess: '#5B6A86',
  stone: '#C8AE82',
  stone2: '#BDA174',
  stone3: '#D6C196',
  mortar: '#B39467',
  coping: '#E3D0A6',
  earth: '#B8915E',
  grass: '#A6D07A',
  grass2: '#9FC673',
  lane: '#E8D6AE',
  lane2: '#DCC596',
  rock: '#B7A487',
  rock2: '#A8957A',
  rockLight: '#CFC2A8',
  rockFar: '#D9CFBB',
  rockGrass: '#A9C27E',
  pine: '#3F7340',
  pine2: '#4C8549',
  olive: '#8DAA68',
  olive2: '#A2BC7E',
  bougain: ['#D24C9A', '#B84AA8', '#E46FB0', '#8467D0'],
  soil: '#9A6B45',
  wood: '#8A5A34',
} as const;
