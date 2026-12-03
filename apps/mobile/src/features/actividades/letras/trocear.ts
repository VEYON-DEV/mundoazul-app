/*
 * Parte una palabra en trozos marcados y sin marcar según las letras de la lección, para
 * resaltarlas. Se compara letra por letra: cada una pierde su acento por separado (la «á» cuenta
 * como «a»), pero la tilde de la «ñ» se queda, porque «ñ» y «n» son letras distintas. Así los
 * trozos siempre son pedazos exactos de la palabra original. Las letras más largas van primero:
 * en la lección «tr, fr», «tres» resalta «tr» y no solo «t».
 */

/** Una letra sin su acento (salvo la tilde de la ñ), en minúscula. */
function plegar(c: string): string {
  return c.normalize('NFD').replace(/[̀-̂̄-ͯ]/g, '').toLowerCase();
}

export function trocear(palabra: string, letras: string | readonly string[]): [string, boolean][] {
  const caracteres = [...palabra.normalize('NFC')];
  const planos = caracteres.map(plegar);
  const buscadas = (typeof letras === 'string' ? [letras] : letras)
    .map((l) => [...l.normalize('NFC')].map(plegar))
    .filter((b) => b.length > 0)
    .sort((a, b) => b.length - a.length);
  const partes: [string, boolean][] = [];
  let i = 0;
  while (i < caracteres.length) {
    const hallada = buscadas.find((b) => b.every((c, k) => planos[i + k] === c));
    const largo = hallada ? hallada.length : 1;
    const texto = caracteres.slice(i, i + largo).join('');
    const marcada = Boolean(hallada);
    const ultima = partes.at(-1);
    if (ultima && ultima[1] === marcada) ultima[0] += texto;
    else partes.push([texto, marcada]);
    i += largo;
  }
  return partes;
}
