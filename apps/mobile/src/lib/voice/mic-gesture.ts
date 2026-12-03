/*
 * El gesto del botón del micrófono, aparte del dibujo para poder probarlo:
 * mantener presionado habla y soltar envía; un toque corto deja escuchando
 * hasta que la persona calla; deslizar el dedo fuera del botón, o que el sistema
 * corte el toque, descarta lo dicho. Volver a entrar con el mismo dedo no abre
 * otro turno: hace falta levantarlo y tocar de nuevo. Un onPress sin dedo es el
 * doble toque de TalkBack: abre o cierra la escucha.
 */

export interface MicActions {
  pressIn(): void;
  pressOut(): void;
  cancel(): void;
  /** Toque sin dedo (lector de pantalla): empieza o termina de escuchar. */
  toggle(): void;
}

type Step = 'idle' | 'down' | 'released' | 'cancelled';

export class MicGesture {
  private step: Step = 'idle';

  constructor(
    private readonly act: MicActions,
    /** onPress y onPressOut llegan en cualquier orden: se decide después de los dos. */
    private readonly later: (run: () => void) => void = (run) => void setTimeout(run, 0),
  ) {}

  /** Un dedo nuevo toca el botón: un toque descartado antes ya no lo bloquea. */
  touchStart(): void {
    if (this.step === 'cancelled') this.step = 'idle';
  }

  pressIn(): void {
    if (this.step === 'cancelled') return;
    this.step = 'down';
    this.act.pressIn();
  }

  press(): void {
    if (this.step === 'idle') this.act.toggle();
    else if (this.step === 'down') this.step = 'released';
  }

  pressOut(): void {
    this.later(() => {
      if (this.step === 'released') {
        this.step = 'idle';
        this.act.pressOut();
      } else if (this.step === 'down') {
        // Sin onPress: el dedo salió del botón o el sistema se llevó el toque.
        this.step = 'cancelled';
        this.act.cancel();
      }
    });
  }

  /** El dedo se levantó o el sistema terminó el toque, dentro o fuera del botón. */
  touchEnd(): void {
    this.later(() => {
      if (this.step === 'cancelled') this.step = 'idle';
    });
  }

  /** El botón desaparece a mitad del gesto: se cierra como si el dedo se hubiera ido. */
  dispose(): void {
    if (this.step === 'down') this.act.cancel();
    else if (this.step === 'released') this.act.pressOut();
    this.step = 'idle';
  }
}
