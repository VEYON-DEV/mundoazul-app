/*
 * Cuándo dice tu personaje la línea de Mis mundos. El saludo de llegada del
 * servidor (el primer día, con su pregunta) va primero y entero: afuera de las
 * islas no se habla hasta saber si hay saludo, ni mientras se prepara o se dice.
 * Al terminarlo la línea solo se muestra (quien llama la marca como dicha), para
 * no hablar encima de la conversación que el saludo abrió.
 */
export interface ArrivalMoment {
  /** La escena ya se ve y la pantalla está enfocada. */
  visible: boolean;
  inside: boolean;
  /** El servidor ya respondió si hay saludo en esta visita. */
  answered: boolean;
  /** El saludo se está preparando. */
  pending: boolean;
  /** El saludo admitido, mientras dura (aunque una nota lo tape). */
  caption: string | null;
  /** Lo que muestra la burbuja. */
  says: string;
  /** Lo último dicho (o mostrado a propósito sin decir) en esta visita. */
  said: string | null;
}

/** El texto que toca decir ahora, o null. */
export function lineToSay(m: ArrivalMoment): string | null {
  if (!m.visible || !m.says) return null;
  if (!m.inside && (!m.answered || m.pending || m.caption !== null)) return null;
  return m.says === m.said ? null : m.says;
}
