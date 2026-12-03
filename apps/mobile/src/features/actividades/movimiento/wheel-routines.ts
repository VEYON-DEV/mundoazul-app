import type { Exercise } from './routine-model';

/*
 * Ruedas del pasaporte de ejercicio que entrega la doctora (programa
 * multicomponente para la fragilidad y el riesgo de caídas). La letra la decide
 * su valoración con pruebas físicas: la app no evalúa ni cambia la letra, solo
 * la sigue. Cada rueda trae sus ejercicios en orden, con las repeticiones, las
 * series y el tiempo sostenido indicados; textos e imágenes son propios.
 */

export type Wheel = 'A' | 'B' | 'C' | 'D';
export const WHEELS: readonly Wheel[] = ['A', 'B', 'C', 'D'];
/** Cada rueda dura doce semanas; después, su profesional vuelve a evaluar. */
export const PROGRAM_WEEKS = 12;

/** Lo que dice cada letra, en palabras simples. */
export const WHEEL_FOR: Record<Wheel, string> = {
  A: 'Para empezar desde la silla, con ayuda para pararse.',
  B: 'Para quien camina con dificultad o con ayuda.',
  C: 'Para quien camina con pequeñas dificultades.',
  D: 'Para quien se mueve sin limitaciones.',
};

/** Descanso entre series: «descansa entre series» (A, B) y dos minutos (C, D). */
const SERIES_REST: Record<Wheel, number> = { A: 60, B: 60, C: 120, D: 120 };

/** Caminar es el primer ejercicio de cada rueda; se hace con la Caminata, a paso de conversación. */
export function walkDose(wheel: Wheel, week: number): string {
  const later = week >= 7;
  switch (wheel) {
    case 'A':
      return 'Cuando tengas más fuerza y te lo indiquen, empieza a caminar de cinco a diez segundos, cinco veces, y ve subiendo hasta uno o dos minutos seguidos.';
    case 'B':
      return later ? 'Camina tres veces de ocho minutos, descansando entre una y otra.' : 'Camina dos minutos, cinco veces, descansando entre una y otra.';
    case 'C':
      return later ? 'Camina tres veces de quince minutos, descansando entre una y otra.' : 'Camina tres veces de diez minutos, descansando entre una y otra.';
    case 'D':
      return later ? 'Camina seguido entre treinta y cuarenta y cinco minutos.' : 'Camina dos veces de veinte minutos, descansando entre una y otra.';
  }
}

/** Las veces de un ejercicio, una tras otra: entre series se descansa lo de la rueda. */
function series(ex: Exercise, of: number, rest: number): Exercise[] {
  return Array.from({ length: of }, (_, k) => ({ ...ex, serie: { n: k + 1, of }, ...(k + 1 < of ? { rest } : {}) }));
}

const PELOTA: Exercise = {
  move: 'ballSqueeze',
  title: 'Aprieta una pelota',
  how: 'Aprieta una pelota blanda con fuerza, cuenta hasta tres y suelta. Cada vez cambia de mano.',
  tip: 'Si no tienes pelota, sirve un calcetín enrollado.',
  reps: 12,
  unit: 'veces',
  view: 0.3,
};

const BOTELLAS: Exercise = {
  move: 'bottleLift',
  title: 'Levanta las botellas',
  how: 'Con una botella de agua en cada mano, a la altura de los hombros, súbelas por encima de la cabeza y bájalas despacio.',
  tip: 'Llena las botellas con el agua que te indicaron.',
  reps: 12,
  unit: 'veces',
  view: 0.3,
};

const TOALLA: Exercise = {
  move: 'towelWring',
  title: 'Estruja una toalla',
  how: 'Toma una toalla con las dos manos y retuércela como para escurrirla, hacia un lado y hacia el otro.',
  tip: 'Aprieta fuerte, sin aguantar la respiración.',
  reps: 12,
  unit: 'veces',
  view: 0.2,
};

const PECHO: Exercise = {
  move: 'chestStretch',
  title: 'Abre el pecho',
  how: 'Sentado, lleva los brazos hacia atrás y agárrate del respaldo. Abre el pecho, quédate así unos diez segundos y suelta.',
  tip: 'Sin dolor y respirando normal.',
  reps: 3,
  unit: 'veces',
  view: 0.85,
  cue: (n) => (n < 3 ? 'Bien. Otra vez, despacio.' : null),
};

const COMO_SENTARTE: Exercise = {
  move: 'partialSquat',
  title: 'Haz como que te sientas',
  how: 'De pie delante de la silla, con las manos en una mesa, baja la cadera como si fueras a sentarte y vuelve a subir sin llegar a sentarte.',
  tip: 'La espalda derecha; baja solo hasta donde te sientas seguro.',
  reps: 12,
  unit: 'veces',
  view: 0.9,
};

const EN_LINEA: Exercise = {
  move: 'tandemWalk',
  title: 'Camina en línea',
  how: 'Camina poniendo un pie justo delante del otro, como sobre una línea. Quince pasos.',
  tip: 'Hazlo junto a una pared o con alguien a tu lado.',
  reps: 15,
  unit: 'pasos',
  view: 0.55,
  cue: () => null,
};

const PUNTAS_TALONES: Exercise = {
  move: 'toeHeelWalk',
  title: 'Camina de puntas y de talones',
  how: 'Camina siete pasos en la punta de los pies y luego siete sobre los talones.',
  tip: 'Junto a una pared o un mueble, por si necesitas apoyarte.',
  reps: 14,
  unit: 'pasos',
  view: 0.8,
  cue: (n) => (n === 7 ? 'Ahora sobre los talones.' : null),
};

const OBSTACULOS: Exercise = {
  move: 'obstacleWalk',
  title: 'Pasa por encima de obstáculos',
  how: 'Camina pasando por encima de cinco obstáculos bajos, como cajas de zapatos, levantando bien los pies.',
  tip: 'Usa cosas bajas y livianas, que no te hagan tropezar.',
  reps: 5,
  unit: 'obstáculos',
  view: 0.85,
};

const OCHOS: Exercise = {
  move: 'figureEight',
  title: 'Camina haciendo ochos',
  how: 'Pon dos botellas en el suelo, separadas unos pasos, y camina alrededor de ellas dibujando un ocho.',
  tip: 'Gira despacio y mira hacia donde vas.',
  reps: 2,
  unit: 'vueltas',
  view: 0.15,
  cue: () => 'Una vuelta. Otra más.',
};

const ESCALONES: Exercise = {
  move: 'stairStep',
  title: 'Sube y baja escalones',
  how: 'Agarrado del pasamanos, sube un escalón con un pie, luego con el otro, y baja igual.',
  tip: 'Siempre con la mano en el pasamanos.',
  reps: 20,
  unit: 'escalones',
  view: 0.9,
  cue: (n) => ({ 5: 'Van cinco. Muy bien.', 10: 'Van diez. Muy bien.', 15: 'Van quince. Muy bien.' })[n] ?? null,
};

const GLOBO: Exercise = {
  move: 'balloonTap',
  title: 'Camina tocando un globo',
  how: 'Camina despacio dándole toques a un globo hacia arriba, para que no caiga.',
  tip: 'Hazlo en un lugar despejado y sin apurarte.',
  reps: 10,
  unit: 'pasos',
  view: 0.3,
  cue: () => null,
};

/** Las ruedas, con los ejercicios de la silla y los estiramientos que ya existen. */
export function wheelRoutines(base: { knee: Exercise; stand: Exercise; stretchArms: Exercise; stretchLegs: Exercise }): Record<Wheel, readonly Exercise[]> {
  const knee: Exercise = { ...base.knee, reps: 12, tip: 'Si te indicaron tobillera, póntela. No aguantes la respiración.' };
  const stand: Exercise = { ...base.stand, reps: 12 };
  const helped: Exercise = {
    ...stand,
    title: 'Levántate con ayuda',
    how: 'Inclínate un poco hacia adelante y párate, con ayuda de los brazos de la silla o de alguien a tu lado. Luego siéntate despacio.',
    tip: 'Si te cuesta mucho, pide ayuda a alguien.',
  };
  const r = (wheel: Wheel, list: [Exercise, number][]) => list.flatMap(([ex, of]) => series(ex, of, SERIES_REST[wheel]));
  return {
    A: r('A', [[PELOTA, 3], [BOTELLAS, 3], [knee, 3], [helped, 3], [EN_LINEA, 3], [base.stretchArms, 3]]),
    B: r('B', [[BOTELLAS, 3], [PELOTA, 3], [COMO_SENTARTE, 3], [PUNTAS_TALONES, 3], [PECHO, 3], [base.stretchArms, 3]]),
    C: r('C', [[TOALLA, 3], [BOTELLAS, 3], [stand, 3], [OBSTACULOS, 8], [OCHOS, 3], [base.stretchLegs, 3], [base.stretchArms, 3]]),
    D: r('D', [[TOALLA, 3], [BOTELLAS, 3], [stand, 3], [ESCALONES, 3], [GLOBO, 2], [OCHOS, 2], [base.stretchArms, 3], [base.stretchLegs, 3]]),
  };
}
