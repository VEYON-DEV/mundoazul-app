import { type AvatarCatalogSheet, catalogSheets, DEFAULT_AVATAR } from '@mundoazul/shared';
import { garmentPreview, isPictured } from '../../apps/mobile/src/features/avatar/garment-preview';
import { closePreviewRenderer, renderPreview } from '../../apps/mobile/src/lib/previews/renderer.web';
import { PREVIEW_SIZE } from '../../apps/mobile/src/lib/previews/types';
import { isSampled, samplePreview } from '../../apps/mobile/src/world/avatar-sample-preview';

/*
 * Se ejecuta en Chrome: dibuja cada hoja del catálogo con el personaje real
 * (DEFAULT_AVATAR con la pieza puesta), el mismo dibujante y encuadre de las
 * muestras del estudio, y escribe el alias encima de cada celda.
 */

/** 4 columnas que llenan 1536 px: celdas de 374 px con su alias encima. */
const LAYOUT = { width: 1536, margin: 8, gap: 8, band: 44, font: 28, cols: 4 } as const;
const CELL = (LAYOUT.width - 2 * LAYOUT.margin - (LAYOUT.cols - 1) * LAYOUT.gap) / LAYOUT.cols;
/** Fondo de la celda: claro, pero distinto del blanco de perlas, camisas y zapatillas. */
const BACKDROP = '#D7E6F4';

function source(cell: AvatarCatalogSheet['cells'][number]) {
  if (isPictured(cell.field)) return garmentPreview(DEFAULT_AVATAR, cell.field, cell.id);
  if (isSampled(cell.field)) return samplePreview(DEFAULT_AVATAR, cell.field, cell.id);
  throw new Error(`Sin vista para ${cell.field}`);
}

function load(uri: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('No se pudo leer el dibujo.'));
    image.src = uri;
  });
}

/** Fracción de píxeles de la celda que no son fondo: una celda vacía da casi cero. */
function coverage(ctx: CanvasRenderingContext2D, x: number, y: number): number {
  const { data } = ctx.getImageData(x, y, CELL, CELL);
  let ink = 0;
  for (let i = 0; i < data.length; i += 4) if (data[i + 3]! > 8) ink++;
  return ink / (CELL * CELL);
}

async function sheet(index: number) {
  const spec = catalogSheets()[index]!;
  const rows = Math.ceil(spec.cells.length / LAYOUT.cols);
  const height = LAYOUT.margin * 2 + rows * (LAYOUT.band + CELL) + (rows - 1) * LAYOUT.gap;
  const canvas = document.createElement('canvas');
  canvas.width = LAYOUT.width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, LAYOUT.width, height);
  const inked: number[] = [];
  for (const [i, cell] of spec.cells.entries()) {
    const x = LAYOUT.margin + (i % LAYOUT.cols) * (CELL + LAYOUT.gap);
    const y = LAYOUT.margin + Math.floor(i / LAYOUT.cols) * (LAYOUT.band + CELL + LAYOUT.gap);
    ctx.fillStyle = '#000000';
    ctx.font = `bold ${LAYOUT.font}px sans-serif`;
    ctx.textBaseline = 'middle';
    ctx.fillText(cell.alias, x + 4, y + LAYOUT.band / 2);
    // El dibujo se mide aparte, sobre transparente, para saber que la pieza está.
    const probe = document.createElement('canvas');
    probe.width = probe.height = CELL;
    const art = await load(await renderPreview(source(cell)));
    probe.getContext('2d')!.drawImage(art, 0, 0, PREVIEW_SIZE, PREVIEW_SIZE, 0, 0, CELL, CELL);
    inked.push(coverage(probe.getContext('2d')!, 0, 0));
    ctx.fillStyle = BACKDROP;
    ctx.fillRect(x, y + LAYOUT.band, CELL, CELL);
    ctx.drawImage(probe, x, y + LAYOUT.band);
  }
  return { ...spec, width: LAYOUT.width, height, inked, jpeg: canvas.toDataURL('image/jpeg', 0.86) };
}

Object.assign(window, { avatarSheets: { count: catalogSheets().length, sheet, close: closePreviewRenderer } });
