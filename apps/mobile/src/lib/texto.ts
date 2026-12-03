/** Une palabras como se dicen: "papa, choclo y palta". */
export function enumerar(palabras: readonly string[]): string {
  if (palabras.length <= 1) return palabras.join('');
  return `${palabras.slice(0, -1).join(', ')} y ${palabras[palabras.length - 1]}`;
}
