/** Forma frases cortas a medida que llega texto; nunca reproduce un token aislado. */
export class SpeechPhrases {
  private pending = '';

  push(delta: string): string[] {
    this.pending = (this.pending + delta).slice(0, 8000);
    const phrases: string[] = [];
    while (this.pending) {
      const sentence = /[.!?…](?:["”»])?(?:\s|$)/u.exec(this.pending);
      let end = sentence ? sentence.index + sentence[0].length : 0;
      if ((!end || end > 220) && this.pending.length >= 220) end = this.pending.lastIndexOf(' ', 220) > 0 ? this.pending.lastIndexOf(' ', 220) : 220;
      if (end <= 0) break;
      const text = this.pending.slice(0, end).trim();
      this.pending = this.pending.slice(end).trimStart();
      if (text) phrases.push(text);
    }
    return phrases;
  }

  finish(): string[] {
    const text = this.pending.trim();
    this.pending = '';
    return text ? [text] : [];
  }
}
