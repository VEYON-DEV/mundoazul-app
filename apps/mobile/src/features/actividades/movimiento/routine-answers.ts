import { normalize } from '../../../lib/voice/commands';

/** Solo interpreta sí/no dentro de la pregunta de cámara. Una negativa nunca la activa. */
export function cameraChoice(text: string): boolean | null {
  const answer = normalize(text).replace(/ (?:por favor|gracias)$/, '');
  if (/^(?:no|no gracias|sin camara|no quiero (?:usar )?(?:la )?camara|prefiero sin camara|no quiero que me veas|prefiero hacerlo solo|solo guia)$/.test(answer)) return false;
  if (/^(?:si|si por favor|si acompaname|con camara|quiero con camara|hagamoslo juntos|quiero que me veas)$/.test(answer)) return true;
  return null;
}

/** Cómo suena cada letra al reconocedor: «be», «ce», «de»… */
const LETTER: Record<string, 'A' | 'B' | 'C' | 'D'> = { a: 'A', b: 'B', be: 'B', ve: 'B', c: 'C', ce: 'C', se: 'C', d: 'D', de: 'D' };

/**
 * La rueda que dices al empezar: «mi rueda» (la guardada) o una letra con o sin
 * «más» («rueda be más», «quiero la rueda C+»). El «más» solo existe en B y C.
 * Con `bare` (la lista de letras ya está a la vista) basta la letra: «la C».
 */
export function wheelAnswer(text: string, bare = false): 'mia' | { wheel: 'A' | 'B' | 'C' | 'D'; plus: boolean } | null {
  const said = normalize(text).replace(/^(?:(?:quiero|vamos con|hagamos|hacer|empezar|empecemos con|es|la|mi|el|con)\s)+/, '').replace(/ (?:por favor|gracias)$/, '');
  if (/^(?:rueda|rueda de ejercicios|rueda de (?:mi|la) (?:doctora|doctor|medico|medica)|rueda que me dieron|pasaporte)$/.test(said)) return 'mia';
  const m = (bare ? /^(?:(?:rueda|letra|pasaporte) )?(a|be|ve|b|ce|se|c|de|d)(?: (mas|plus))?$/ : /^(?:rueda|letra|pasaporte) (a|be|ve|b|ce|se|c|de|d)(?: (mas|plus))?$/).exec(said);
  if (!m) return null;
  const wheel = LETTER[m[1]!]!;
  const plus = Boolean(m[2]);
  return plus && wheel !== 'B' && wheel !== 'C' ? null : { wheel, plus };
}
