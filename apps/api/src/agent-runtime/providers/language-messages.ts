import type { ModelMessage } from 'ai';
import type { LanguageMessage } from '../engine/model.js';
import { VoiceFailure } from '../engine/model.js';

/** Only this adapter translates canonical image data to the SDK; provider adapters own their wire format. */
export function languageMessages(messages: readonly LanguageMessage[], images = false): ModelMessage[] {
  return messages.map(message => {
    if (!message.image) return { role: message.role, content: message.content };
    if (!images || message.role !== 'user') throw new VoiceFailure('invalid_response');
    return { role: 'user', content: [{ type: 'text', text: message.content },
      { type: 'file', data: message.image.data(), mediaType: message.image.mimeType }] };
  });
}
