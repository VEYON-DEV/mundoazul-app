/**
 * Lo que el personaje sabe al salir la persona de MundoAzul con una meta; dato de la app, no palabras suyas.
 * Solo el hecho: queda en el historial y, con su pantalla, el saludo de ese turno no, así que una orden aquí
 * («saluda y da el primer paso») se volvía a cumplir en cada turno siguiente. La orden va en COMPANION_START_TURN.
 */
export function companionStartNote(goal: string): string {
  const clean = goal.replace(/[\p{Cc}\p{Cf}«»]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 200);
  return `salió de MundoAzul y tu personaje empezó a flotar sobre su celular para guiarla en «${clean}». Al empezar, nadie le habló; este aviso ya tuvo su propio turno. Lo que te diga después es lo que debes responder.`;
}

/**
 * El aviso guardado se lee con el texto actual, no con el de cuando se guardó: los avisos viejos decían
 * «saluda… y dale solo el primer paso» y seguían actuando como orden. La meta es lo primero entre «» (la meta no
 * puede contener «»); sin ella, el aviso queda sin meta.
 */
export function currentCompanionStartNote(stored: string): string {
  const goal = /«([^«»]*)»/u.exec(stored)?.[1]?.trim();
  return goal ? companionStartNote(goal) : 'salió de MundoAzul y tu personaje empezó a flotar sobre su celular para acompañarla. Al empezar, nadie le habló; este aviso ya tuvo su propio turno. Lo que te diga después es lo que debes responder.';
}

/** Solo en el turno que inicia la app (companion_start), en el contexto de ese turno. */
export const COMPANION_START_TURN = 'Acaba de empezar la guía y nadie le habló todavía: salúdala en una frase corta y dale solo el primer paso (si para eso hace falta abrir otra app y puedes, ábrela); luego espera a que te hable.';
