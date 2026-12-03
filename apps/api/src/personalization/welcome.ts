/*
 * Bienvenida del primer día en Mi casa: el avatar conoce a la persona conversando.
 * Pocas preguntas abiertas, de a una, que se pueden saltar; dice para qué las
 * hace (anotarlas en su ficha) y nunca insiste. No es un cuestionario.
 */

/** Lo esencial que aún falta, en orden; lo ya anotado en la ficha no se pregunta. Cómo llamarla lo pregunta el saludo. */
export function welcomeQuestions(kinds: ReadonlySet<string>): string[] {
  return [
    kinds.has('allergy') ? '' : 'si tiene alguna alergia, y que si quiere la anotas en su ficha',
    kinds.has('medication_reported') ? '' : 'si toma alguna medicina, y que si quiere la anotas en su ficha',
    kinds.has('mobility') ? '' : 'si le gusta caminar o cómo prefiere moverse',
    'si vive con alguien o quién la acompaña (no hace falta anotarlo)',
  ].filter(Boolean);
}

export function welcomeGuide(kinds: ReadonlySet<string>): string {
  return [
    'Bienvenida de su primer día: el saludo ya le preguntó cómo le gusta que la llames; si lo dice, guárdalo. Quieres conocerla conversando, no con un cuestionario.',
    `Cuando no esté hablando de otra cosa, puedes hacer una sola de estas preguntas por turno, en este orden: ${welcomeQuestions(kinds).join('; ')}.`,
    'No repitas lo que ya preguntaste en esta conversación. Si dice que no, que no sabe, cambia de tema o no quiere responder, sigue lo que ella quiera y no vuelvas a esa pregunta.',
    'Guarda solo lo que diga de sí misma, con las herramientas ofrecidas; confirma en pocas palabras lo que anotaste.',
  ].join(' ');
}
