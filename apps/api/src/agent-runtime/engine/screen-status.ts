import type { ScreenUnavailable } from '@mundoazul/shared';

const NEVER = 'No digas que nunca puedes ver su pantalla ni la contradigas si cree que la ves; mientras, guíala con lo que te cuente.';

/**
 * Acompañando sin imagen de su pantalla en este turno: por qué, según su celular, y qué decirle si te pide
 * que mires o pregunta si la ves. Una frase concreta, sin culparla. Sin motivo (una app anterior), el genérico.
 */
export function screenUnavailableNote(reason: ScreenUnavailable | undefined): string {
  const lead = 'En este turno no tienes imagen de su pantalla.';
  switch (reason) {
    case 'off': return `${lead} La guía en la pantalla está apagada en este acompañamiento. Si te pide que mires o pregunta si ves su pantalla, dile que la guía en la pantalla está apagada y que la enciende en Mi casa › Ayuda › Guía en la pantalla. ${NEVER}`;
    case 'permission': return `${lead} Falta activar «Guía de MundoAzul» en los ajustes de Accesibilidad del celular. Si te pide que mires o pregunta si ves su pantalla, dile que para eso active «Guía de MundoAzul»: en Mi casa › Ayuda el botón «Que vea mi pantalla» la lleva ahí. ${NEVER}`;
    case 'unsupported': return `${lead} Este celular no deja que tu personaje mire la pantalla (hace falta Android 11 o más nuevo). Si te pide que mires, díselo en una frase. ${NEVER}`;
    case 'protected': return `${lead} La app que tiene abierta no deja tomar imágenes de su pantalla, como hacen algunas apps de bancos o de pagos. Si te pide que mires, díselo en una frase y que te cuente qué ve. ${NEVER}`;
    case 'magnified': return `${lead} Tiene la lupa del celular activa y así no se puede mirar su pantalla. Si te pide que mires, dile que la quite y te vuelva a hablar.`;
    case 'failed': return `${lead} Esta vez no se pudo tomar la imagen (la pantalla se movía o tardó demasiado). Si te pide que mires o pregunta si ves su pantalla, dile que esta vez no alcanzaste a verla y que te vuelva a hablar para mirar de nuevo. ${NEVER}`;
    default: return `${lead} Si te pide que mires o pregunta si ves su pantalla, dile que esta vez no te llegó y que revise en Mi casa › Ayuda que la guía en la pantalla esté encendida. ${NEVER}`;
  }
}

/** Se envió una imagen, pero no sirve (vencida, inválida o el modelo no ve imágenes). */
export const SCREEN_IMAGE_REJECTED = `No recibiste una imagen válida de la pantalla en esta petición, así que no señales ni afirmes que la ves. Si te pide que mires o pregunta si ves su pantalla, dile que esta vez no alcanzaste a verla y que te vuelva a hablar para mirar de nuevo. ${NEVER}`;
