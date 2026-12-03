import { type AvatarConfig, type AvatarPhotoChange, COLOR_FIELDS, LEVEL_FIELDS, SHAPE_FIELDS, type Swatch } from '@mundoazul/shared';
import { type ColorKey, type Group, type GroupKey, groupTitle, TABS } from './editor-tabs';

/*
 * Lo que cambiaron las fotos, dicho como lo dice el estudio: el nombre del
 * control, la pieza o el tono de antes y de ahora, y por qué. Nunca códigos
 * del catálogo, identificadores ni datos crudos.
 */

export interface ChangeLine {
  key: string;
  title: string;
  before: string;
  after: string;
  reason: string;
}

const GROUPS = new Map<string, Group>(TABS.flatMap((t) => t.groups.map((g) => [g.key, g] as const)));

const isColor = (field: string): field is ColorKey => field in COLOR_FIELDS;
const isShape = (field: string): field is keyof typeof SHAPE_FIELDS => field in SHAPE_FIELDS;
const isLevel = (field: string): field is keyof typeof LEVEL_FIELDS => field in LEVEL_FIELDS;

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** Un tono por su nombre del catálogo, o el más parecido. */
function colorName(field: ColorKey, hex: string): string {
  const presets = Object.values(COLOR_FIELDS[field].presets) as Swatch[];
  const exact = presets.find((p) => p.hex === hex.toUpperCase());
  if (exact) return exact.label;
  const [r, g, b] = rgb(hex);
  const distance = (p: Swatch) => {
    const [pr, pg, pb] = rgb(p.hex);
    return (pr! - r!) ** 2 + (pg! - g!) ** 2 + (pb! - b!) ** 2;
  };
  const near = presets.reduce((best, p) => (distance(p) < distance(best) ? p : best));
  return `Parecido a ${near.label.toLowerCase()}`;
}

/** Cómo se llama ese valor en el estudio. */
export function valueLabel(field: GroupKey, value: string | number): string {
  if (isShape(field)) return (SHAPE_FIELDS[field] as Record<string, string>)[String(value)] ?? 'Otra pieza';
  if (isLevel(field)) {
    const spec = LEVEL_FIELDS[field];
    return spec.labels[Number(value) - spec.min] ?? 'Otra medida';
  }
  if (isColor(field) && typeof value === 'string') return colorName(field, value);
  return 'Otro valor';
}

/** El motivo, sin códigos de pieza, identificadores, tonos en código ni datos entre llaves. */
export function plainReason(reason: string): string {
  const clean = reason
    .replace(/[{[][^}\]]*[}\]]/g, ' ')
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, ' ')
    .replace(/\b[A-Z]{2}-\d{2,3}\b/g, ' ')
    .replace(/#[0-9a-f]{6}\b/gi, ' ')
    .replace(/\(\s*\)/g, ' ')
    .replace(/\s+([,.;:])/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return /\p{L}{3}/u.test(clean) ? clean : 'Así se veía en tus fotos.';
}

/** Las piezas que cambiaron, con su nombre y su motivo, en el orden del estudio. */
export function describeChanges(changes: readonly AvatarPhotoChange[], proposal: AvatarConfig): ChangeLine[] {
  const order = [...GROUPS.keys()];
  return changes
    .filter((c) => GROUPS.has(c.field) && c.before !== c.after)
    .sort((a, b) => order.indexOf(a.field) - order.indexOf(b.field))
    .map((c) => {
      const field = c.field as GroupKey;
      return {
        key: field,
        title: groupTitle(GROUPS.get(field)!, proposal),
        before: valueLabel(field, c.before),
        after: valueLabel(field, c.after),
        reason: plainReason(c.reason),
      };
    });
}
