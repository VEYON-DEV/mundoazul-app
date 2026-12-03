import { CAMERA_FRAME_MAX_PIXELS, type CameraFrame } from '@mundoazul/shared';
import { imageSize } from 'image-size';
import { LanguageImage } from './model.js';

export class InvalidTurnPhoto extends Error {
  constructor() { super('Envía una sola foto JPEG de hasta 600 KB con su ancho y alto reales (máximo 3 megapíxeles).'); }
}

export function decodeTurnPhoto(photo: CameraFrame): LanguageImage {
  const bytes = Buffer.from(photo.data, 'base64');
  if (!singleJpeg(bytes)) throw new InvalidTurnPhoto();
  let size: ReturnType<typeof imageSize>;
  try { size = imageSize(bytes); }
  catch { throw new InvalidTurnPhoto(); }
  if (size.type !== 'jpg' || size.width !== photo.width || size.height !== photo.height
    || size.width * size.height > CAMERA_FRAME_MAX_PIXELS) throw new InvalidTurnPhoto();
  return new LanguageImage('image/jpeg', bytes);
}

/** Walk JPEG segments and scans to reject incomplete files and concatenated images without decoding pixels. */
function singleJpeg(bytes: Buffer): boolean {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return false;
  let offset = 2, inScan = false, hasScanData = false, hasFrame = false, hasQuantization = false, hasCodingTable = false;
  while (offset < bytes.length) {
    if (inScan) {
      const markerOffset = bytes.indexOf(0xff, offset);
      if (markerOffset < 0) return false;
      if (markerOffset > offset) hasScanData = true;
      offset = markerOffset;
    }
    if (bytes[offset++] !== 0xff) return false;
    while (bytes[offset] === 0xff) offset++;
    const marker = bytes[offset++];
    if (marker === undefined) return false;
    if (inScan && (marker === 0 || (marker >= 0xd0 && marker <= 0xd7))) {
      if (marker === 0) hasScanData = true;
      continue;
    }
    if (marker === 0xd9) return hasScanData && offset === bytes.length;
    if (marker < 0xc0 || (marker >= 0xd0 && marker <= 0xd8) || offset + 2 > bytes.length) return false;
    const length = bytes.readUInt16BE(offset);
    if (length < 2 || offset + length > bytes.length) return false;
    if (marker < 0xd0 && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      if (hasFrame || length < 11 || length !== 8 + 3 * bytes[offset + 7]!) return false;
      hasFrame = true;
    }
    if (marker === 0xdb && length >= 67) hasQuantization = true;
    if ((marker === 0xc4 && length >= 19) || (marker === 0xcc && length >= 4)) hasCodingTable = true;
    if (marker === 0xda && (!hasFrame || !hasQuantization || !hasCodingTable
      || length < 8 || length !== 6 + 2 * bytes[offset + 2]!)) return false;
    offset += length;
    inScan = marker === 0xda;
  }
  return false;
}
