/*
 * Órdenes de voz: registro por pantalla, comparación tolerante a errores del
 * reconocedor y la palabra para despertar ("Mini <nombre>"). Sin React ni
 * módulos nativos: es lógica pura.
 */

export interface VoiceCommand {
  /** Frases que la activan; se comparan sin tildes ni mayúsculas ("siguiente", "otra isla"). */
  phrases: string[];
  /** Cómo se muestra en la ayuda de voz ("Siguiente isla"). */
  label: string;
  run: () => void;
  /** Rechaza frases ambiguas antes de la comparación tolerante de este comando. */
  accepts?: (text: string) => boolean;
  /** Una pantalla puede detener una actividad por seguridad antes del matcher general. */
  safety?: (text: string) => boolean;
  /** Gana un empate con una orden general, por ejemplo al repetir un ejercicio. */
  preferOnTie?: boolean;
}

export const matchSafetyCommand = (text: string, commands: VoiceCommand[]): VoiceCommand | null =>
  commands.find((command) => command.safety?.(text)) ?? null;

/* ---------- Registro: la pantalla más reciente manda ---------- */

const stack: { get: () => VoiceCommand[] }[] = [];

/** Registra órdenes (se leen al momento de usarlas) y devuelve cómo quitarlas. */
export function registerCommands(get: () => VoiceCommand[]): () => void {
  const entry = { get };
  stack.push(entry);
  return () => {
    const i = stack.indexOf(entry);
    if (i >= 0) stack.splice(i, 1);
  };
}

/** Órdenes vigentes, de la registración más reciente a la más antigua. */
export function registeredCommands(): VoiceCommand[] {
  return stack
    .slice()
    .reverse()
    .flatMap((e) => e.get());
}

/* ---------- Comparación ---------- */

/** Minúsculas, sin tildes ni signos, espacios simples. «+» se lee «más» («C+» es «c mas»). */
export function normalize(text: string): string {
  return text
    .replace(/\+/g, ' más ')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(prev[j]! + 1, row[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = row;
  }
  return prev[b.length]!;
}

/** Misma palabra salvo un error del reconocedor (dos en palabras largas). */
function similar(a: string, b: string): boolean {
  if (a === b) return true;
  const len = Math.max(a.length, b.length);
  if (len < 4) return false;
  return levenshtein(a, b) <= (len >= 8 ? 2 : 1);
}

const FILLER = new Set(
  'el la los las lo le un una de del a al en con y que mi me por favor quiero puedes ir vamos llevame ahora pues porfa oye ya'.split(' '),
);

/** Palabras con significado (sin "el", "por favor"...); si no queda ninguna, todas. */
function keyWords(words: string[]): string[] {
  const key = words.filter((w) => !FILLER.has(w));
  return key.length > 0 ? key : words;
}

/** 1 = frase exacta; ~0,9 = la frase aparece entera; menos = parecida palabra por palabra. */
function score(heard: string, phrase: string): number {
  if (!phrase) return 0;
  if (heard === phrase) return 1;
  const said = keyWords(heard.split(' '));
  const wanted = keyWords(phrase.split(' '));
  // La frase debe explicar buena parte de lo dicho: "hoy" no le gana a "¿qué tiempo hace hoy?".
  const coverage = Math.min(1, wanted.length / said.length);
  if (coverage < 0.34) return 0;
  if (` ${heard} `.includes(` ${phrase} `)) return 0.8 + 0.15 * coverage;
  const found = wanted.filter((w) => said.some((h) => similar(h, w))).length;
  return (found / wanted.length) * 0.75;
}

const THRESHOLD = 0.6;

/**
 * La orden que mejor calza con lo que se escuchó (el reconocedor da varias
 * alternativas). Ante un empate gana la primera de la lista, dando prioridad
 * a las órdenes que la piden explícitamente.
 */
export function matchCommand(alternatives: string[], commands: VoiceCommand[]): VoiceCommand | null {
  let best: VoiceCommand | null = null;
  let bestScore = THRESHOLD - 0.001;
  for (const alt of alternatives) {
    const heard = normalize(alt);
    if (!heard) continue;
    for (const command of commands) {
      if (command.accepts && !command.accepts(heard)) continue;
      for (const phrase of command.phrases) {
        const s = score(heard, normalize(phrase));
        if (s > bestScore || (s === bestScore && best && command.preferOnTie && !best.preferOnTie)) {
          best = command;
          bestScore = s;
        }
      }
    }
  }
  return best;
}

/* ---------- "Mini <nombre>" ---------- */

const WAKE = new Set(['mini', 'minie', 'minnie', 'miny']);
const LEAD = new Set(['hola', 'oye', 'hey', 'ey', 'ok', 'okey']);
const OPENERS = new Set(['hey', 'ey', 'hola', 'oye']);

/**
 * Busca la palabra para despertar y devuelve lo que se pidió después
 * ("Mini Juan, ¿qué hora es?" → "¿qué hora es?"). Vale "Mini <su nombre>",
 * "hola mini …" y, como frase sola, "Mini" o "Mini <cualquier nombre>".
 * Así "vi una mini serie" (o la tele) no la despierta.
 */
export function parseWake(heard: string, nickname?: string | null): { request: string } | null {
  const raw = heard.split(/\s+/).filter((w) => normalize(w));
  const words = raw.map(normalize);
  const nick = nickname ? (normalize(nickname).split(' ')[0] ?? '') : '';
  const request = (rest: string[]) => ({ request: rest.join(' ').replace(/^[\s,.:;!¡?¿]+/, '') });
  // «Hey», «hola» u «oye» por sí solos activan; solo al principio para ignorar relatos o la tele.
  if (OPENERS.has(words[0] ?? '')) {
    let skip = 1;
    if (words[skip] && WAKE.has(words[skip]!)) skip += 1;
    if (nick && words[skip] && similar(words[skip]!, nick)) skip += 1;
    return request(raw.slice(skip));
  }
  if (nick && LEAD.has(words[0] ?? '') && words[1] && similar(words[1], nick)) return request(raw.slice(2));
  for (let i = words.length - 1; i >= 0; i--) {
    if (!WAKE.has(words[i]!)) continue;
    const rest = raw.slice(i + 1);
    const next = words[i + 1];
    if (next && nick && similar(next, nick)) return request(rest.slice(1));
    if (i > 0 && LEAD.has(words[i - 1]!)) return request(rest.length === 1 ? [] : rest);
    if (i === 0 && rest.length <= 1) return request([]);
  }
  return null;
}

export function wakeHints(nickname?: string | null): string[] {
  return ['hey', 'ey', 'hola', 'oye', 'mini', 'hola mini', ...(nickname ? [`mini ${nickname}`, `hey ${nickname}`, `oye ${nickname}`] : [])];
}
