import { postureOf } from '../../../world/person-anim';
import { ROUTINES, counted, inWords, isWheel, restAfter, usesPose, type Exercise, type State } from './routine-model';
import { PROGRAM_WEEKS, walkDose } from './wheel-routines';

/** Con «+» (riesgo de caídas), lo que no es sentado se hace con alguien cerca. */
export const needsCompany = (s: State, ex: Exercise): boolean => Boolean(s.plan?.plus) && postureOf(ex.move) !== 'seated';

/** La letra que dijiste, antes de cambiar la guardada: espera tu «sí». */
export const wheelQuestion = (pick: { wheel: string; plus: boolean }): string => `¿Es la rueda ${pick.wheel}${pick.plus ? ' más' : ''}? Dime sí, o toca tu letra.`;

/** Narración de la sesión, con instrucciones, transición y cierre. */
export function routineNarration(s: State): string | null {
  const p = s.phase;
  const ex = ROUTINES[s.level]['i' in p ? p.i : 0]!;
  const wheel = isWheel(s.level) ? s.level : null;
  if (p.kind === 'listo') return `${ex.title}. ${ex.how} ${ex.tip} ${seriesLine(ex)}${needsCompany(s, ex) ? 'Hazlo con alguien cerca. ' : ''}Primero mira cómo lo hago una vez.`;
  if (p.kind === 'encuadre' && p.paused) return 'Estamos en pausa. Seguimos cuando tú quieras.';
  if (p.kind === 'encuadre') return 'Primero ponemos el celular. Ponlo vertical, apoyado en una silla, en una mesa o en el piso contra algo firme. Aléjate unos tres pasos, hasta que te veas entero, con la luz de frente. Cuando te vea, seguimos.';
  if (p.kind === 'preparado') return practiceCue(s, ex);
  if (p.kind === 'comprobacion') return ex.serie ? 'Terminó el ritmo de guía de la última serie. ¿Hiciste las series o prefieres repetir esta?' : 'Terminó el ritmo de guía. ¿Hiciste el ejercicio o prefieres repetirlo?';
  if (p.kind === 'pausa') return 'Estamos en pausa. Seguimos cuando tú quieras.';
  if (p.kind === 'descanso') {
    const between = ex.serie && ex.serie.n < ex.serie.of;
    const said = usesPose(s) ? (ex.last ?? `${counted(ex.reps)}. Muy bien.`) : between ? 'Serie terminada.' : 'Ejercicio terminado.';
    if (!between) return `${said} Descansa un momento.`;
    return `${said} ${restAfter(ex) >= 120 ? 'Descansa dos minutos.' : 'Descansa un minuto.'} Si estás listo antes, dime seguir.`;
  }
  if (p.kind === 'fin') {
    if (!wheel) return 'Terminaste tu rutina. Muy bien.';
    const week = s.plan?.week ?? 1;
    return `Terminaste tu rueda de hoy. Muy bien. Tu rueda también tiene caminar. ${walkDose(wheel, week)} Camina a un ritmo que te deje conversar, con un poco de esfuerzo. Puedes hacerlo con la Caminata. ${s.plan?.plus ? 'Camina con alguien cerca. ' : ''}${week > PROGRAM_WEEKS ? 'Ya pasaron doce semanas: pide que te vuelvan a evaluar.' : ''}`.trim();
  }
  return null;
}

function practiceCue(s: State, ex: Exercise): string {
  const series = ex.serie && ex.serie.n > 1 ? `Serie ${inWords(ex.serie.n)} de ${inWords(ex.serie.of)}. ` : '';
  const camera = usesPose(s);
  const mode = camera ? 'Contaré cuando completes tus movimientos.' : 'Llevaré un ritmo de guía; al terminar me dices si lo hiciste.';
  const tip = camera && ex.move === 'armRaise' ? ' Sube solo hasta donde te sea cómodo. Si no te cuenta, dime sin cámara; seguimos con guía.' : '';
  return `${series}Ahora tú. ${mode}${tip} Empezamos al terminar esta frase.`;
}

/** En las ruedas: cuántas series y de cuántas (todas iguales). */
function seriesLine(ex: Exercise): string {
  if (!ex.serie) return '';
  return `Son ${inWords(ex.serie.of)} series de ${inWords(ex.reps)} ${ex.unit}. `;
}
