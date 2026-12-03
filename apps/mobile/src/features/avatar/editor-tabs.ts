import type { AvatarConfig, COLOR_FIELDS, LEVEL_FIELDS, SHAPE_FIELDS } from '@mundoazul/shared';
import type { IconName } from '../../ui/icons';
import type { PreviewFocus } from '../../world/AvatarPreview';

/*
 * Categorías del estudio del personaje y sus grupos de opciones. Algunos grupos
 * solo aparecen cuando tienen sentido (el color de la barba, si hay barba).
 * «Voz» no es parte del personaje guardado: se elige y se guarda aparte.
 */

/** accentColor solo existe para clientes v3: ningún control lo muestra ni lo cambia. */
export type ColorKey = Exclude<keyof typeof COLOR_FIELDS, 'accentColor'>;
export type ShapeKey = keyof typeof SHAPE_FIELDS;
export type LevelKey = keyof typeof LEVEL_FIELDS;
export type GroupKey = ColorKey | ShapeKey | LevelKey;

export interface Group {
  /** El nombre puede depender de la pieza («Color de la cinta» en el sombrero de paja). */
  title: string | ((c: AvatarConfig) => string);
  key: GroupKey;
  when?: (c: AvatarConfig) => boolean;
}

export const groupTitle = (g: Group, c: AvatarConfig) => (typeof g.title === 'string' ? g.title : g.title(c));

export interface Tab {
  id: string;
  label: string;
  /** Cómo va escrito bajo su botón del costado, si cambia: con dónde cortar una palabra larga. */
  short?: string;
  icon: IconName;
  focus: PreviewFocus;
  groups: Group[];
}

const hasHair = (c: AvatarConfig) => c.hairStyle !== 'calvo' && c.hat !== 'panuelo-cabeza';

/*
 * Cada ranura de color aparece junto a la pieza que pinta y solo cuando esa
 * pieza se ve (person-*.ts): nunca un «Color» compartido por varias.
 */
const hatTitle = (c: AvatarConfig) =>
  c.hat === 'sombrero-paja' || c.hat === 'sombrero-andino' ? 'Color de la cinta' : c.hat === 'panuelo-cabeza' ? 'Color del pañuelo' : 'Color del sombrero';
const NECK_TITLE: Record<AvatarConfig['neck'], string> = {
  ninguno: 'Color',
  bufanda: 'Color de la bufanda',
  chal: 'Color del chal',
  perlas: 'Color de las perlas',
  collar: 'Color del collar',
  corbata: 'Color de la corbata',
  panuelo: 'Color del pañuelo',
};
const HAND_TITLE: Record<AvatarConfig['hand'], string> = {
  ninguno: 'Color',
  baston: 'Color del bastón',
  bolso: 'Color de la cartera',
  canasta: 'Color de la canasta',
  libro: 'Color de la tapa',
};
/** El pañuelo del saco, los flecos del poncho o los rombos andinos (que el mandil tapa). */
const topTrimUsed = (c: AvatarConfig) => c.top === 'saco' || c.top === 'poncho' || (c.pattern === 'andino' && c.top !== 'mandil');
const topTrimTitle = (c: AvatarConfig) =>
  c.top === 'saco' && c.pattern !== 'andino' ? 'Color del pañuelo del bolsillo' : c.top === 'poncho' && c.pattern !== 'andino' ? 'Color de los flecos' : 'Color del detalle';
/** La pollera se ve con su ribete y su franja salvo bajo un vestido. */
const polleraShown = (c: AvatarConfig) => c.bottom === 'pollera' && c.top !== 'vestido';

export const VOICE_TAB = 'voz';

export const TABS: Tab[] = [
  {
    id: 'cara',
    label: 'Cara',
    icon: 'cara',
    focus: 'cara',
    groups: [
      { title: 'Color de piel', key: 'skin' },
      { title: 'Forma', key: 'faceShape' },
      { title: 'Ancho', key: 'faceWidth' },
      { title: 'Largo', key: 'faceLength' },
      { title: 'Arrugas', key: 'wrinkles' },
      { title: 'Ojeras', key: 'eyeBags' },
      { title: 'Mejillas', key: 'cheeks' },
      { title: 'Lunar o pecas', key: 'mark' },
      { title: 'Orejas', key: 'earSize' },
    ],
  },
  {
    id: 'ojos',
    label: 'Ojos',
    icon: 'ojo',
    focus: 'cara',
    groups: [
      { title: 'Forma', key: 'eyes' },
      { title: 'Color', key: 'eyeColor', when: (c) => c.eyes !== 'sonrientes' },
      { title: 'Tamaño', key: 'eyeSize' },
      { title: 'Distancia', key: 'eyeSpacing' },
      { title: 'Altura', key: 'eyeHeight' },
      { title: 'Pestañas', key: 'lashes' },
      { title: 'Cejas', key: 'brows' },
      { title: 'Grosor de cejas', key: 'browThickness' },
      { title: 'Color de cejas', key: 'browColor' },
      { title: 'Lentes', key: 'glasses' },
      { title: 'Color de lentes', key: 'glassesColor', when: (c) => c.glasses !== 'ninguno' },
    ],
  },
  {
    id: 'boca',
    label: 'Nariz y boca',
    icon: 'boca',
    focus: 'cara',
    groups: [
      { title: 'Nariz', key: 'nose' },
      { title: 'Tamaño de nariz', key: 'noseSize' },
      { title: 'Ancho de nariz', key: 'noseWidth' },
      { title: 'Gesto', key: 'mouth' },
      { title: 'Ancho de boca', key: 'mouthWidth' },
      { title: 'Labios', key: 'lips' },
      { title: 'Labial', key: 'lipstick' },
    ],
  },
  {
    id: 'cabello',
    label: 'Cabello',
    icon: 'cabello',
    focus: 'cara',
    groups: [
      { title: 'Peinado', key: 'hairStyle' },
      { title: 'Color', key: 'hairColor', when: hasHair },
      { title: 'Color del amarre', key: 'hairTieColor', when: (c) => hasHair(c) && ['cola', 'trenza', 'recogido'].includes(c.hairStyle) },
      { title: 'Canas', key: 'hairGray', when: hasHair },
      { title: 'Barba o bigote', key: 'facialHair' },
      { title: 'Color de barba', key: 'beardColor', when: (c) => c.facialHair !== 'ninguno' },
    ],
  },
  {
    id: 'cuerpo',
    label: 'Cuerpo',
    icon: 'cuerpo',
    focus: 'cuerpo',
    groups: [
      { title: 'Contextura', key: 'build' },
      { title: 'Altura', key: 'height' },
      { title: 'Barriga', key: 'belly' },
    ],
  },
  {
    id: 'ropa',
    label: 'Ropa',
    icon: 'ropa',
    focus: 'cuerpo',
    groups: [
      { title: 'Arriba', key: 'top' },
      { title: 'Color', key: 'topColor' },
      { title: 'Estampado', key: 'pattern', when: (c) => c.top !== 'mandil' },
      {
        title: 'Segundo color',
        key: 'topColor2',
        when: (c) => c.pattern !== 'liso' || ['camisa', 'cardigan', 'saco', 'chaleco', 'poncho', 'chompa-v', 'mandil'].includes(c.top),
      },
      { title: topTrimTitle, key: 'topTrimColor', when: topTrimUsed },
      { title: 'Abajo', key: 'bottom', when: (c) => c.top !== 'vestido' },
      { title: 'Color de abajo', key: 'bottomColor', when: (c) => c.top !== 'vestido' },
      { title: 'Color del ribete', key: 'bottomTrimColor', when: polleraShown },
      { title: 'Color de la franja', key: 'bottomColor2', when: polleraShown },
    ],
  },
  {
    id: 'zapatos',
    label: 'Zapatos',
    icon: 'zapato',
    focus: 'cuerpo',
    groups: [
      { title: 'Tipo', key: 'shoes' },
      { title: 'Color', key: 'shoesColor' },
    ],
  },
  {
    id: 'extras',
    label: 'Accesorios',
    short: 'Acceso\u00ADrios',
    icon: 'extras',
    focus: 'cuerpo',
    groups: [
      { title: 'En la cabeza', key: 'hat' },
      { title: hatTitle, key: 'hatColor', when: (c) => c.hat !== 'ninguno' },
      { title: (c) => (c.hat === 'chullo' ? 'Color de las rayas' : 'Color de los puntos'), key: 'hatColor2', when: (c) => c.hat === 'chullo' || c.hat === 'panuelo-cabeza' },
      { title: 'En el cuello', key: 'neck' },
      { title: (c) => NECK_TITLE[c.neck], key: 'neckColor', when: (c) => c.neck !== 'ninguno' },
      { title: 'Aretes', key: 'ears' },
      { title: 'Color de los aretes', key: 'earsColor', when: (c) => c.ears !== 'ninguno' },
      { title: 'En la muñeca', key: 'wrist' },
      { title: (c) => (c.wrist === 'pulsera' ? 'Color de la pulsera' : 'Color del metal'), key: 'wristColor', when: (c) => c.wrist !== 'ninguno' },
      { title: 'En la mano', key: 'hand' },
      { title: (c) => HAND_TITLE[c.hand], key: 'handColor', when: (c) => c.hand !== 'ninguno' },
    ],
  },
  { id: VOICE_TAB, label: 'Voz', icon: 'escuchar', focus: 'cara', groups: [] },
];

/** Grupos que aplican al personaje tal como está ahora. */
export const visibleGroups = (tab: Tab, c: AvatarConfig) => tab.groups.filter((g) => !g.when || g.when(c));

/** Pestañas donde tiene sentido vestir al azar. */
export const OUTFIT_TABS = new Set(['ropa', 'zapatos', 'extras']);

/**
 * Familias de categorías: lo primero que muestra el estudio, para no poner las
 * nueve a la vez. Al elegir una aparecen sus categorías; la de una sola
 * categoría (la voz) la abre directo.
 */
export interface Family {
  id: string;
  label: string;
  icon: IconName;
  /** El encuadre al entrar, antes de elegir una categoría. */
  focus: PreviewFocus;
  tabs: string[];
}

export const FAMILIES: Family[] = [
  { id: 'cabeza', label: 'Cabeza', icon: 'cabello', focus: 'cara', tabs: ['cara', 'ojos', 'boca', 'cabello'] },
  { id: 'figura', label: 'Cuerpo y ropa', icon: 'ropa', focus: 'cuerpo', tabs: ['cuerpo', 'ropa', 'zapatos', 'extras'] },
  { id: VOICE_TAB, label: 'Voz', icon: 'escuchar', focus: 'cara', tabs: [VOICE_TAB] },
];

/** La familia de una categoría (cada una está en exactamente una). */
export const familyOf = (tab: string) => FAMILIES.find((f) => f.tabs.includes(tab))!;

/** La categoría que una familia abre directo, si tiene una sola. */
export const leafTab = (f: Family) => (f.tabs.length === 1 ? f.tabs[0]! : null);
