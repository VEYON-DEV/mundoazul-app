/** Frases breves: la primera permite comenzar antes y todas caben en la API. */
export function splitSpeech(text: string): string[] {
  const out: string[] = [];
  let current = '';
  for (const raw of text.match(/[^.!?…]+[.!?…]*/g) ?? [text]) {
    const sentence = raw.trim();
    if (!sentence) continue;
    const max = out.length === 0 ? 140 : 260;
    if (current && current.length + sentence.length + 1 > max) {
      out.push(current);
      current = sentence;
    } else current = current ? `${current} ${sentence}` : sentence;
  }
  if (current) out.push(current);
  return out.flatMap((part) => (part.length <= 380 ? [part] : wrap(part, 380)));
}

function wrap(text: string, max: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    if (line && line.length + word.length + 1 > max) { lines.push(line); line = ''; }
    let rest = word;
    while (rest.length > max) { lines.push(rest.slice(0, max)); rest = rest.slice(max); }
    line = line ? `${line} ${rest}` : rest;
  }
  if (line) lines.push(line);
  return lines;
}
