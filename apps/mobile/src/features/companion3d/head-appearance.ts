import type { AvatarConfig } from '@mundoazul/shared';
import { buildHeadPacket, toBase64 } from './head-packet';

export interface HeadAppearance { readonly revision: string; readonly base64: string }
// Shared by the in-app head and the overlay. Keys expire with their avatar object.
const prepared = new WeakMap<AvatarConfig, HeadAppearance>();
export function prepareHeadAppearance(config: AvatarConfig): HeadAppearance {
  const cached = prepared.get(config);
  if (cached) return cached;
  const packet = buildHeadPacket(config);
  const appearance = Object.freeze({ revision: packet.revision, base64: toBase64(packet.bytes) });
  prepared.set(config, appearance);
  return appearance;
}
