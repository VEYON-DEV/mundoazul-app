import type { AssistantInterruption, AssistantRequest, AssistantTarget } from '@mundoazul/shared';

interface Turn { id: number; generated: string; completedSpeech: string; actions: AssistantTarget[] }

/** Contexto transitorio: nunca se guarda en disco ni se comparte entre cuentas. */
export class ConversationLedger {
  private sequence = 0;
  private current: Turn | null = null;
  private history: AssistantRequest['history'] = [];
  private pending: AssistantInterruption | undefined;

  request(text: string, screen?: string): AssistantRequest {
    const interruption = this.pending;
    this.pending = undefined;
    return {
      text: `${interruption ? '[INTERRUPCIÓN] ' : ''}${text}`.slice(0, 500),
      history: this.history.map((m) => ({ ...m })),
      ...(interruption ? { interruption } : {}),
      ...(screen ? { screen: screen.slice(0, 120) } : {}),
    };
  }

  begin(text: string): number {
    if (this.current) this.interrupt();
    this.add('user', text);
    const id = ++this.sequence;
    this.current = { id, generated: '', completedSpeech: '', actions: [] };
    return id;
  }

  text(id: number, delta: string): boolean {
    if (this.current?.id !== id) return false;
    this.current.generated = (this.current.generated + delta).slice(0, 1600);
    return true;
  }

  spoken(id: number, phrase: string): void {
    if (this.current?.id === id) this.current.completedSpeech = `${this.current.completedSpeech} ${phrase}`.trim().slice(0, 1600);
  }

  action(id: number, target: AssistantTarget): void {
    if (this.current?.id === id && this.current.actions.length < 4) this.current.actions.push(target);
  }

  interrupt(fallback = ''): void {
    const turn = this.current;
    if (turn || fallback) {
      this.pending = {
        generated: turn?.generated ?? fallback.slice(0, 1600),
        completedSpeech: turn?.completedSpeech ?? '', actions: turn?.actions.slice() ?? [],
      };
      if (turn) this.archive(turn);
    }
    this.current = null;
    this.sequence += 1;
  }

  finish(id: number): void {
    if (this.current?.id !== id) return;
    this.archive(this.current);
    this.current = null;
  }

  note(text: string): void { this.add('assistant', text); }

  settle(): void {
    if (this.current) this.archive(this.current);
    this.current = null;
  }

  private archive(turn: Turn): void {
    const actions = turn.actions.length ? `\nAcciones solicitadas: ${JSON.stringify(turn.actions)}` : '';
    if (turn.generated || actions) this.add('assistant', `${turn.generated}${actions}`);
  }

  clear(): void {
    this.current = null;
    this.sequence += 1;
    this.history = [];
    this.pending = undefined;
  }

  private add(role: 'user' | 'assistant', text: string) {
    this.history.push({ role, text: text.slice(0, 1600) });
    this.history = this.history.slice(-8);
  }
}
