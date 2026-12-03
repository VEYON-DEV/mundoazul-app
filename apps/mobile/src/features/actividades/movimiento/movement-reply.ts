import { type VoiceCommand } from '../../../lib/voice/commands';

/** Las respuestas sobre movimiento deben coincidir con una orden completa. */
export function movementReply(phrases: string[], label: string, run: () => void): VoiceCommand {
  return { phrases, label, run, accepts: (text) => phrases.includes(text.replace(/ (?:por favor|porfa)$/, '')) };
}
