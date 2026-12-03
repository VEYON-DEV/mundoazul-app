/** Una sola indicación de voz por frase; nunca se dibuja ni pasa al TTS del dispositivo. */
export const SPEECH_RENDER_VERSION = 'fish-s2-expressive-low-v1';
export const normalizeSpokenText = (text: string) => text.normalize('NFC').replace(/\s+/g, ' ').trim();

export function expressiveSpeech(text: string): string {
  const clean = normalizeSpokenText(text).replace(/\[[^\]]{1,80}\]/g, '').trim();
  const safety = /dolor|mareo|pecho|falta de aire|detente|descansa|respira|bota el aire|toma aire/i.test(clean);
  const celebrate = /muy bien|excelente|lo lograste|ganaste|terminaste|seguimos|vamos|sigue así/i.test(clean);
  return `[${safety ? 'calm' : celebrate ? 'encouraging' : 'friendly'}] ${clean}`;
}
