/** Un dictado admite parciales revisables y exactamente un resultado final. */
export class DictationTurn {
  private sequence = 0;
  private current = 0;
  private settled = false;
  private text = '';

  begin(): number {
    this.current = ++this.sequence;
    this.settled = false;
    this.text = '';
    return this.current;
  }

  owns(turn: number): boolean { return turn === this.current; }

  partial(turn: number, text: string): string | null {
    if (!this.owns(turn) || this.settled) return null;
    this.text = text.trim().slice(0, 500);
    return this.text;
  }

  final(turn: number, alternatives: string[]): string[] | null {
    if (!this.owns(turn) || this.settled) return null;
    const clean = alternatives.map((text) => text.trim().slice(0, 500)).filter(Boolean);
    if (!clean.length) return null;
    this.settled = true;
    return clean;
  }

  /** Entrega el último parcial una vez; el coordinador solo lo envía con cierre natural sin error o «Listo». */
  finish(turn: number): string | null {
    if (!this.owns(turn) || this.settled) return null;
    this.settled = true;
    return this.text;
  }

  cancel(): void { this.current = 0; this.text = ''; this.settled = true; }
}
