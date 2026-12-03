import { normalize } from '../../../lib/voice/commands';

/** Pausa conservadora ante molestias expresadas; no diagnostica ni prescribe. */
export function needsMovementPause(text: string): boolean {
  const said = normalize(text).replace(/\bno (?:me duele[n]?|(?:tengo|siento) (?:dolor(?:es)?|mareos?))\b/g, '');
  return /\b(?:mareos?|maread[oa]s?|duele[n]?|dolor(?:es)?|desmay\w*)\b/.test(said)
    || /\b(?:falta (?:el )?aire|cuesta respirar|no puedo respirar|me ahogo)\b/.test(said)
    || /\bno (?:quiero|puedo) (?:seguir|continuar)\b/.test(said);
}

/** Pedir descanso de cualquier forma («quiero descansar un rato», «pausa porfa», «espérame»). Una pregunta va al personaje. */
export function wantsRest(text: string): boolean {
  if (text.includes('?')) return false;
  const said = normalize(text);
  if (/\bno (?:quiero )?(?:descans\w*|pausa\w*|parar)\b/.test(said)) return false;
  return /\b(?:descans\w*|pausa\w*|pausemos|detente|detengamos|basta|esperame|espera|un momento|alto)\b/.test(said);
}
