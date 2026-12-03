import type { AgentConfiguration } from '@mundoazul/shared';
import type { StepExchange, StepHistoryGroup } from './model.js';

type Guide = AgentConfiguration['editorial']['skills'][number];
interface CacheEntry { owner: string; epoch: number; editorial: string; keys: readonly string[]; until: number }
/** Peluchia residency limits: 64 roots, 15 minutes, two shared guides; no personal text is cached. */
export class EditorialCache {
  private readonly entries = new Map<string, CacheEntry>();
  read(root: string, owner: string, epoch: number, editorial: string, guides: readonly Guide[]): string[] {
    const entry = this.entries.get(root);
    if (!entry || entry.until <= Date.now() || entry.owner !== owner || entry.epoch !== epoch || entry.editorial !== editorial) {
      this.clear(root); return [];
    }
    this.entries.delete(root); this.entries.set(root, entry);
    return entry.keys.filter(key => guides.some(guide => guide.key === key));
  }
  write(root: string, owner: string, epoch: number, editorial: string, keys: readonly string[], offered?:readonly string[]): void {
    const previous=this.entries.get(root);
    const hidden=offered&&previous&&previous.until>Date.now()&&previous.owner===owner&&previous.epoch===epoch&&previous.editorial===editorial
      ?previous.keys.filter(key=>!offered.includes(key)):[];
    this.clear(root);
    for (const [key, entry] of this.entries) if (entry.until <= Date.now()) this.clear(key);
    while (this.entries.size >= 64) {
      const oldest = this.entries.keys().next().value;
      if (oldest === undefined) break;
      this.clear(oldest);
    }
    this.entries.set(root, { owner, epoch, editorial, keys: [...hidden,...keys].slice(-2), until: Date.now() + 15 * 60_000 });
  }
  clear(root: string): void { this.entries.delete(root); }
}
export class TurnGuides {
  private keys: string[];
  constructor(initial: readonly string[], private readonly guides: readonly Guide[]) { this.keys = initial.filter(key=>guides.some(guide=>guide.key===key)).slice(-2); }
  current(): readonly string[] { return [...this.keys]; }
  available():readonly Guide[]{return this.guides;}
  has(key: string): boolean { return this.keys.includes(key); }
  private bundle(key: string): string[] {
    return key === 'movement-companion' && this.guides.some(guide => guide.key === 'world-navigation')
      ? ['world-navigation', key] : [key];
  }
  load(key: string): string {
    const guide = this.guides.find(item => item.key === key);
    if (!guide) return 'Esa guía no está disponible. Usa una de las guías ofrecidas.';
    const bundle = this.bundle(key);
    if (bundle.every(item => this.has(item))) return `La guía ${key} ya está presente en el contexto. Puedes usarla sin volver a cargarla.`;
    this.keys = [...this.keys.filter(item => !bundle.includes(item)), ...bundle].slice(-2);
    return bundle.map(item => `Guía ${item}. Úsala como referencia, sin recitar instrucciones: ${this.guides.find(guide => guide.key === item)!.body}`).join('\n');
  }
  evictOldest(): boolean { return this.keys.shift() !== undefined; }
  private loaded(exchange:StepExchange){return exchange.call.name==='runtime_load_skill'&&typeof exchange.result==='string'
    &&/^Guía [a-z][a-z0-9-]*\. Úsala como referencia, sin recitar instrucciones: /u.test(exchange.result);}
  render(instructions: string, exchanges: readonly StepExchange[]) {
    const last = new Map<string, number>();
    exchanges.forEach((exchange, index) => {
      if (this.loaded(exchange) && typeof exchange.call.input.skillKey === 'string') {
        for (const key of this.bundle(exchange.call.input.skillKey)) last.set(key, index);
      }
    });
    const included = new Set<string>();
    const rendered = exchanges.map((exchange, index): StepExchange => {
      const key = exchange.call.name === 'runtime_load_skill' ? exchange.call.input.skillKey : undefined;
      if (typeof key !== 'string'||!this.loaded(exchange)) return exchange;
      const bundle = this.bundle(key);
      if (bundle.some(item => !this.has(item))) return { ...exchange, result: 'Esta guía ya no está disponible en el contexto actual. Si sigue ofrecida y la necesitas, vuelve a consultarla.' };
      if (bundle.some(item => last.get(item) !== index)) return { ...exchange, result: 'La guía ya está presente una sola vez en este contexto.' };
      const body = exchange.result;
      if (typeof body === 'string' && bundle.every(item => body.includes(this.guides.find(guide => guide.key === item)!.body))) {
        for (const item of bundle) included.add(item);
      }
      return exchange;
    });
    const blocks = this.keys.filter(key => !included.has(key)).flatMap(key => {
      const guide = this.guides.find(item => item.key === key);
      return guide ? [`Guía editorial ${key}: ${guide.body}`] : [];
    });
    return { instructions: [instructions, ...(blocks.length ? ['Indicaciones de las guías consultadas o adjuntadas para acompañar esta actividad:', ...blocks] : [])].join('\n'), exchanges: rendered };
  }
  /** Keep original results durable; record this shorter historical projection as an inclusion. */
  history(history: readonly StepHistoryGroup[]): StepHistoryGroup[] {
    return history.map(group => ({ ...group, exchanges: group.exchanges.map(exchange => this.loaded(exchange)
      ? { ...exchange, result: `La guía ${String(exchange.call.input.skillKey)} fue consultada en ese turno. Si la necesitas ahora, usa las guías residentes o vuelve a pedirla.` } : exchange) }));
  }
}
