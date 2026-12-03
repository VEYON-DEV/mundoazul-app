import { describe, expect, it } from 'vitest';
import manifest from '../assets/audio/speech/manifest.json';
import { ACTIVITIES, ISLANDS } from '@mundoazul/shared';
import { ACCOUNT_EXPLANATIONS } from '../src/features/account/account-model';
import { textosFijosLetras } from '../src/features/actividades/letras/voz-textos';
import { isWheel, ROUTINES, START, counted, type Level, type State, type WheelPlan } from '../src/features/actividades/movimiento/routine-model';
import { routineNarration, wheelQuestion } from '../src/features/actividades/movimiento/routine-narration';
import { PASSPORTS } from '../src/features/actividades/movimiento/passport-model';
import { THERAPY_SPEECH } from '../src/features/actividades/movimiento/therapy-speech';
import { WALK_CUES } from '../src/features/actividades/movimiento/walk-narration';
import { normalizeSpokenText, SPEECH_RENDER_VERSION } from '../src/lib/voice/speech-style';
import { splitSpeech } from '../src/lib/voice/speech-text';

/** Con una rueda, lo que se dice cambia con el «+» (solo B y C) y la semana (antes y desde la 7, y pasadas las 12). */
const plansFor = (level: Level): (WheelPlan | null)[] =>
  isWheel(level) ? [1, 7, 13].flatMap((week) => (level === 'B' || level === 'C' ? [false, true] : [false]).map((plus) => ({ plus, week }))) : [null];

describe('cobertura de las grabaciones fijas', () => {
  it('cada explicación, descanso, cuenta y guía de Caminata existe para ambas voces', () => {
    const needed = new Set<string>();
    const add = (text: string | null) => { if (text) splitSpeech(normalizeSpokenText(text)).forEach((p) => needed.add(p)); };
    // Inicio y «Ahora tú» tienen texto nuevo. Usan la ruta de voz dinámica hasta grabar los clips.
    for (const level of Object.keys(ROUTINES) as (keyof typeof ROUTINES)[]) {
      for (let i = 0; i < ROUTINES[level].length; i++) {
        for (const camera of [false, true]) for (const plan of plansFor(level)) {
          for (const kind of ['listo', 'comprobacion', 'pausa', 'descanso', 'fin'] as const) {
            add(routineNarration({ ...START, level, plan, camera, phase: { kind, i } } as State));
          }
        }
        const exercise = ROUTINES[level][i]!;
        for (let rep = 1; rep <= exercise.reps; rep++) add(exercise.cue ? exercise.cue(rep) : counted(rep));
      }
    }
    add('¿Qué letra te dieron? Está en tu pasaporte de ejercicios.');
    add('Tu letra está marcada. Tócala, o elige otra para hoy.');
    THERAPY_SPEECH.forEach(add);
    PASSPORTS.forEach((p) => add(wheelQuestion(p)));
    Object.values(WALK_CUES).forEach(add);
    Object.values(ACCOUNT_EXPLANATIONS).forEach(add);
    // Letras tiene un inventario explícito para una grabación posterior.
    ACTIVITIES.filter(({ island }) => island !== 'conocimiento').forEach((activity) => add(activity.intro));
    ISLANDS.filter(({ id }) => id !== 'conocimiento').forEach((island) => add(island.description));
    expect(manifest.version).toBe(SPEECH_RENDER_VERSION);
    for (const voice of ['masculina', 'femenina']) {
      const bundled = new Set(manifest.clips.filter((r) => r.voice === voice).map((r) => r.text));
      expect([...needed].filter((text) => !bundled.has(text))).toEqual([]);
    }
  });

  it('el inventario de Letras incluye instrucciones y las piezas de su narración', () => {
    expect(textosFijosLetras()).toEqual(expect.arrayContaining([
      'Empezamos por las vocales. Estas tres son la a, la e y la i.',
      'po', '¿Dónde dice «po»?', 'Esa dice «pi».', '«po» es esta.',
      'Arma «papa». Toca las sílabas en orden.', 'mamá.',
      'Ahora firma con tu dedo, a tu manera.',
      'Lee la palabra y toca el dibujo que le corresponde.', 'Mira el dibujo. ¿Qué letra falta en la palabra?',
      'Ese dibujo representa «quinua».', 'quinua', 'Esa dice «rr».',
    ]));
  });
});
