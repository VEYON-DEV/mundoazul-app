import { expect, it } from 'vitest';
import { LETTER_LESSONS } from '../src/letters.js';

const vowel = '[aeiou]';
const token = new RegExp(
  'ch|ll|rr|qu(?=[ei])|gu[ei]|[cg][ei]|(?:[pbtdcgf]r|[pbcfg]l)(?=' + vowel + ')|[a-zñ]',
  'gy',
);

function graphemes(text: string): string[] {
  const words = text.toLowerCase().normalize('NFD').replace(/n\u0303/g, 'ñ').replace(/\p{M}/gu, '').match(/\p{L}+/gu) ?? [];
  return words.flatMap((word) => {
    const result: string[] = [];
    for (let position = 0; position < word.length;) {
      token.lastIndex = position;
      const match = token.exec(word);
      const part = match?.[0] ?? word[position]!;
      result.push(part);
      position += part.length;
    }
    return result;
  });
}

it.each([
  ['¡CH, ll, rr!', ['ch', 'll', 'rr']],
  ['¡Qué quiso!', ['qu', 'e', 'qu', 'i', 's', 'o']],
  ['qu, quo', ['q', 'u', 'q', 'u', 'o']],
  ['Cacique, Gago, Gí', ['c', 'a', 'ci', 'qu', 'e', 'g', 'a', 'g', 'o', 'gi']],
  ['guerra, guía', ['gue', 'rr', 'a', 'gui', 'a']],
  ['fruta, choclo, atlas', ['fr', 'u', 't', 'a', 'ch', 'o', 'cl', 'o', 'a', 't', 'l', 'a', 's']],
  ['¿Ñandú?', ['ñ', 'a', 'n', 'd', 'u']],
] as const)('reconoce grafemas en %s', (text, expected) => {
  expect(graphemes(text)).toEqual(expected);
});

const learned = new Set<string>();
for (const lesson of LETTER_LESSONS) {
  for (const grapheme of lesson.graphemes) learned.add(grapheme);
  const texts = [
    ...lesson.syllables,
    ...lesson.words,
    ...lesson.sentences,
    ...lesson.build.flatMap(({ word, parts }) => [word, ...parts]),
    ...(lesson.id.startsWith('vocales-') ? [] : lesson.keys.map(({ word }) => word)),
  ];
  const unknown = texts.flatMap((text) => {
    const gaps = graphemes(text).filter((part) => !learned.has(part));
    return gaps.length ? [{ text, gaps: [...new Set(gaps)] }] : [];
  });
  it(`lección ${lesson.id} usa grafemas enseñados`, () => {
    expect(unknown).toEqual([]);
  });
}
