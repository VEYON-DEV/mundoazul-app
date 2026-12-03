import { HIP_Y, type PersonRig } from './person';
import { FOREARM, TORSO_H, UPPER_ARM } from './person-body';

/*
 * Animaciones de las personas de bloques. Cada actividad calcula una pose
 * objetivo y el cuerpo se acerca a ella suavemente, así los cambios de
 * actividad se ven naturales y nunca bruscos.
 *
 * Convenciones (el personaje mira hacia +z):
 *  - torso/cabeza rotation.x > 0: se inclina hacia adelante (mira abajo)
 *  - brazo/codo rotation.x < 0: la mano va hacia adelante
 *  - pierna rotation.x < 0: el pie va hacia adelante; rodilla > 0: se dobla
 *  - brazo derecho rotation.z > 0: se levanta hacia el costado (izquierdo, < 0)
 *
 * Ejercicios del Valle del Movimiento: cada uno es un ciclo que se repite.
 * `cycle` cuenta repeticiones (1.0 = una completa); la rutina lo lee para
 * contar en voz alta al mismo ritmo en que se mueve el personaje.
 */

/** Ejercicios de la rutina (ver features/actividades/movimiento) y lo que enseña antes: poner el celular. */
export type ExerciseMove =
  | 'seatedMarch'
  | 'armRaise'
  | 'kneeExtension'
  | 'sitToStand'
  | 'seatedHeelRaise'
  | 'seatedHipAbduction'
  | 'heelRaise'
  | 'sideLegRaise'
  | 'tandemStand'
  | 'armStretch'
  | 'legStretch'
  | 'deepBreath'
  // Ruedas del pasaporte de ejercicio (A–D).
  | 'ballSqueeze'
  | 'bottleLift'
  | 'towelWring'
  | 'chestStretch'
  | 'partialSquat'
  | 'tandemWalk'
  | 'toeHeelWalk'
  | 'obstacleWalk'
  | 'figureEight'
  | 'stairStep'
  | 'balloonTap'
  // Antes de la rutina con cámara: se para, pone el celular delante y vuelve a su silla.
  | 'placePhone'
  // Mi prueba física (SPPB): las tres posturas de equilibrio, sin apoyo, y pararse con los brazos cruzados.
  | 'sppbSideBySide'
  | 'sppbSemiTandem'
  | 'sppbTandem'
  | 'sppbChairStand';

export type Activity =
  | 'walk'
  | 'idle'
  | 'wave'
  | 'talk'
  | 'sit'
  | 'exercise'
  | 'garden'
  | 'read'
  | 'phone'
  | 'cheer'
  | ExerciseMove
  /** Sentado derecho, manos en los muslos, respirando con calma. */
  | 'seatedRest'
  /** De pie al lado de la silla, apoyado con la mano izquierda. */
  | 'holdChair';

/** Dónde está el cuerpo: sentado en la silla, de pie apoyado en ella o de pie libre. */
export type Posture = 'seated' | 'chair' | 'standing';

/** Duración de una repetición (segundos) y postura de cada ejercicio. */
export const EXERCISE_MOVES: Record<ExerciseMove, { period: number; posture: Posture }> = {
  seatedMarch: { period: 1.25, posture: 'seated' },
  armRaise: { period: 4.5, posture: 'seated' },
  kneeExtension: { period: 4, posture: 'seated' },
  sitToStand: { period: 5.5, posture: 'seated' },
  seatedHeelRaise: { period: 3, posture: 'seated' },
  seatedHipAbduction: { period: 3.2, posture: 'seated' },
  // Sube en ~1.3 s, se queda arriba ~3 s y baja en ~1.1 s.
  heelRaise: { period: 6, posture: 'chair' },
  sideLegRaise: { period: 3.5, posture: 'chair' },
  // Lo sostenido (equilibrio y estiramientos): llega en ~2 s, se queda ~10 s y vuelve en ~2 s.
  tandemStand: { period: 14, posture: 'chair' },
  armStretch: { period: 14, posture: 'seated' },
  legStretch: { period: 14, posture: 'seated' },
  deepBreath: { period: 8, posture: 'seated' },
  // Aprieta ~1 s, sostiene ~1 s y suelta; cada vez con la otra mano.
  ballSqueeze: { period: 3.2, posture: 'seated' },
  bottleLift: { period: 4, posture: 'seated' },
  towelWring: { period: 3, posture: 'seated' },
  chestStretch: { period: 14, posture: 'seated' },
  partialSquat: { period: 5, posture: 'standing' },
  // Caminando: una repetición es un paso (en obstáculos, un obstáculo; en ochos, un ocho).
  tandemWalk: { period: 1.4, posture: 'standing' },
  toeHeelWalk: { period: 1.1, posture: 'standing' },
  obstacleWalk: { period: 2.4, posture: 'standing' },
  figureEight: { period: 10, posture: 'standing' },
  stairStep: { period: 4.4, posture: 'standing' },
  balloonTap: { period: 1.3, posture: 'standing' },
  placePhone: { period: 11, posture: 'seated' },
  // Llega a la postura en ~1.5 s, la sostiene ~11 s (más que los 10 de la prueba) y vuelve.
  sppbSideBySide: { period: 14, posture: 'standing' },
  sppbSemiTandem: { period: 14, posture: 'standing' },
  sppbTandem: { period: 14, posture: 'standing' },
  // Más rápido que en la rutina: la prueba pide hacerlo lo más rápido que se pueda, sin apurar el ejemplo.
  sppbChairStand: { period: 3.6, posture: 'seated' },
};

/** Dónde se apoya el celular para que te vea: en otra silla, en una mesa o en el piso. */
export type PhoneStand = 'silla' | 'mesa' | 'piso';
/**
 * Dónde queda el celular (sin escalar): unos tres pasos delante de la silla, en
 * tu personaje, y un poco a su derecha para que desde enfrente no tape a nadie.
 */
export const PHONE_Z = 1.05;
export const PHONE_X = 0.28;
/** Alto del medio del celular ya apoyado, en cada lugar (sin escalar). */
export const PHONE_AT: Record<PhoneStand, number> = { silla: 0.275, mesa: 0.57, piso: 0.12 };
/** En qué parte de la vuelta lo suelta (antes lo lleva en la mano). */
export const PHONE_RELEASE = 0.47;

/** Pasos caminando sobre el camino que corre bajo los pies: cuánto avanza el piso en cada repetición. */
export const GAIT_STRIDE: Partial<Record<ExerciseMove, number>> = {
  tandemWalk: 0.14,
  toeHeelWalk: 0.22,
  obstacleWalk: 0.5,
  balloonTap: 0.2,
};

/** Ochos: distancia de cada botella al cruce del ocho (sin escalar). */
export const EIGHT_REACH = 0.3;
/** Escalón: alto y adónde llega el pie (sin escalar). */
export const STEP = { height: 0.1, z: 0.2 } as const;

export const isExerciseMove = (a: Activity): a is ExerciseMove => a in EXERCISE_MOVES;
/** Ejercicio guiado o su postura de descanso. */
const isCoached = (a: Activity) => isExerciseMove(a) || a === 'seatedRest' || a === 'holdChair';

export function postureOf(a: Activity): Posture {
  if (isExerciseMove(a)) return EXERCISE_MOVES[a].posture;
  if (a === 'seatedRest') return 'seated';
  return a === 'holdChair' ? 'chair' : 'standing';
}

/* Medidas para sentarse (sin escalar: multiplicar por rig.hipY / HIP_Y). */
const SIT_Y = -0.125;
/** Muslo y pierna miden lo mismo: la mitad de la altura de la cadera. */
const LEG = HIP_Y / 2;
/** Sentado, los pies quedan así de adelante de la cadera (bajo las rodillas). */
export const SEAT_FOOT_Z = 0.2;
/** Altura del asiento: donde se apoya la parte de abajo del muslo, justo bajo la rodilla (0,2) como una silla de verdad. */
export const SEAT_HEIGHT = 0.19;
/**
 * Dónde queda la mano izquierda en la pose 'holdChair' (respecto a los pies).
 * La escena pone el respaldo de la silla justo ahí.
 */
export const CHAIR_GRIP = { x: -0.36, y: 0.5, z: 0.22 } as const;

const JOINTS = [
  'hipsY',
  'hipsX',
  'hipsZ',
  'hipsRotY',
  'torsoX',
  'torsoY',
  'torsoZ',
  'headX',
  'headY',
  'headZ',
  'armLX',
  'armLZ',
  'armRX',
  'armRZ',
  'elbowLX',
  'elbowLZ',
  'elbowRX',
  'elbowRZ',
  'legLX',
  'legRX',
  'legLZ',
  'legRZ',
  'kneeLX',
  'kneeRX',
] as const;
type Joint = (typeof JOINTS)[number];
type Pose = Record<Joint, number>;

const rest = (): Pose => Object.fromEntries(JOINTS.map((j) => [j, 0])) as Pose;

/* ---------- Curvas suaves para los ejercicios ---------- */

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
/** Arranca y frena despacio (seno). */
const ease = (x: number) => (1 - Math.cos(Math.PI * clamp01(x))) / 2;
/** 0 → 1 → 0 dentro de una repetición: sube entre a y b, se queda hasta c y baja hasta d. */
function hold(u: number, a: number, b: number, c: number, d: number): number {
  if (u <= a || u >= d) return 0;
  if (u < b) return ease((u - a) / (b - a));
  if (u <= c) return 1;
  return 1 - ease((u - c) / (d - c));
}

/**
 * Ángulos de muslo y rodilla para que el pie quede en (fz, fy) con la cadera
 * en (hz, hy), vistos de costado. Así los pies no resbalan al pararse.
 */
function legIK(hz: number, hy: number, fz: number, fy: number): [leg: number, knee: number] {
  const dz = fz - hz;
  const dy = fy - hy;
  const d = Math.min(LEG * 2 - 1e-4, Math.hypot(dz, dy));
  const bend = Math.acos(d / (LEG * 2));
  return [-(Math.atan2(dz, -dy) + bend), bend * 2];
}

const [SIT_LEG, SIT_KNEE] = legIK(0, HIP_Y + SIT_Y, SEAT_FOOT_Z, 0);

/** Del hombro a la mano (ver la mano en person-upper): el antebrazo sin la punta. */
const HAND = FOREARM - 0.03;
/** Del giro del torso (la cadera) al hombro. */
const SHOULDER_Y = TORSO_H - 0.05;

/**
 * Brazo y codo (rotation.x) para que la mano quede en (tz, ty) visto de costado,
 * con la cadera en (hz, hy) y el torso inclinado `lean`. El codo cae por debajo.
 */
function armIK(hz: number, hy: number, lean: number, tz: number, ty: number): [arm: number, elbow: number] {
  const sz = hz + SHOULDER_Y * Math.sin(lean);
  const sy = hy + SHOULDER_Y * Math.cos(lean);
  const d = Math.min(UPPER_ARM + HAND - 1e-4, Math.hypot(tz - sz, ty - sy));
  const toHand = Math.atan2(tz - sz, sy - ty);
  const upper = toHand - Math.acos((UPPER_ARM ** 2 + d ** 2 - HAND ** 2) / (2 * UPPER_ARM * d));
  const ez = sz + UPPER_ARM * Math.sin(upper);
  const ey = sy - UPPER_ARM * Math.cos(upper);
  const fore = Math.atan2(tz - ez, ey - ty);
  return [-upper - lean, upper - fore];
}
/** Sentado, una pierna estirada adelante con el talón en el piso y la rodilla sin trabar. */
const [REACH_LEG, REACH_KNEE] = legIK(0, HIP_Y + SIT_Y, 0.96 * Math.sqrt((2 * LEG) ** 2 - (HIP_Y + SIT_Y) ** 2), 0);
/** Sentado, manos sobre los muslos con los codos al costado (brazo izquierdo; el derecho es su espejo en z). */
const REST_ARM = { x: -0.03, z: -0.04, elbowX: -1.3, elbowZ: 0.6 } as const;

export interface AnimatorOptions {
  activity?: Activity;
  /** Persona mayor: pasos más cortos y algo inclinada hacia adelante. */
  elder?: boolean;
  /** Desfase para que dos personas no se muevan igual. */
  seed?: number;
}

export class PersonAnimator {
  activity: Activity;
  /** Repeticiones hechas del ejercicio actual (1.0 = una completa). Solo avanza durante un ejercicio. */
  cycle = 0;
  /** Ritmo de los ejercicios: 1 normal; menos de 1, más lento (movimiento reducido). */
  tempo = 1;
  private readonly pose = rest();
  private readonly target = rest();
  private t: number;
  private readonly elder: boolean;
  private lookYaw = 0;
  private lookPitch = 0;
  private lookTargetYaw = 0;
  private lookTargetPitch = 0;
  private nextLook = 0;
  private readonly rand: () => number;
  private lastActivity: Activity;
  /** Segundos de transición lenta que quedan (al entrar o salir de un ejercicio). */
  private soft = 0;
  private snapNext = false;

  constructor(
    readonly rig: PersonRig,
    opts: AnimatorOptions = {},
  ) {
    this.activity = opts.activity ?? 'idle';
    this.lastActivity = this.activity;
    this.elder = opts.elder ?? false;
    let s = (opts.seed ?? 1) * 9301 + 49297;
    this.rand = () => {
      s = (s * 9301 + 49297) % 233280;
      return s / 233280;
    };
    this.t = this.rand() * 10;
  }

  /** Avanza la animación. `walkPhase` sincroniza los pasos con la distancia recorrida. */
  update(dt: number, walkPhase?: number): void {
    this.t += dt;
    this.updateLook(dt);
    const p = this.target;
    for (const j of JOINTS) p[j] = 0;
    const t = this.t;
    const breathe = Math.sin(t * 1.7) * 0.012;

    // Base: de pie, relajado, respirando y mirando alrededor.
    p.hipsY = breathe * 0.4;
    p.hipsX = Math.sin(t * 0.45) * 0.008;
    p.torsoX = (this.elder ? 0.08 : 0.02) + breathe;
    p.headX = this.lookPitch - (this.elder ? 0.06 : 0);
    p.headY = this.lookYaw;
    p.armLZ = -0.07 - breathe;
    p.armRZ = 0.07 + breathe;
    p.elbowLX = -0.12;
    p.elbowRX = -0.12;

    switch (this.activity) {
      case 'walk': {
        const ph = walkPhase ?? t * (this.elder ? 4 : 5.5);
        const stride = this.elder ? 0.42 : 0.6;
        const s = Math.sin(ph);
        const c = Math.cos(ph);
        p.legLX = s * stride;
        p.legRX = -s * stride;
        p.kneeLX = Math.max(0, -c) * (this.elder ? 0.7 : 0.95) + 0.05;
        p.kneeRX = Math.max(0, c) * (this.elder ? 0.7 : 0.95) + 0.05;
        p.armLX = -s * stride * 0.75;
        p.armRX = s * stride * 0.75;
        p.elbowLX = -0.25 - Math.max(0, s) * 0.25;
        p.elbowRX = -0.25 - Math.max(0, -s) * 0.25;
        p.hipsY = Math.abs(c) * 0.022 - 0.01;
        p.hipsRotY = -s * 0.05;
        p.torsoY = s * 0.07;
        p.torsoX = (this.elder ? 0.12 : 0.04) + Math.abs(c) * 0.015;
        p.headY = -s * 0.05 + this.lookYaw * 0.4;
        p.headX = this.lookPitch * 0.5 - (this.elder ? 0.1 : 0.02);
        break;
      }
      case 'wave':
        p.armRZ = 2.65;
        p.armRX = -0.15;
        p.elbowRZ = Math.sin(t * 8) * 0.45;
        p.elbowRX = -0.25;
        p.headZ = -0.08;
        p.headY = 0;
        p.headX = -0.04;
        break;
      case 'cheer':
        p.armLZ = -2.75;
        p.armRZ = 2.75;
        p.elbowLZ = Math.sin(t * 9) * 0.35;
        p.elbowRZ = -Math.sin(t * 9) * 0.35;
        p.hipsY = Math.abs(Math.sin(t * 5.5)) * 0.05;
        p.headX = -0.1;
        p.headY = 0;
        break;
      case 'talk':
        p.headX += Math.sin(t * 4.5) * 0.05;
        p.armLX = -0.35 + Math.sin(t * 2.3) * 0.18;
        p.armRX = -0.3 + Math.sin(t * 2.9 + 1) * 0.2;
        p.elbowLX = -0.9 + Math.sin(t * 3.1) * 0.3;
        p.elbowRX = -0.85 + Math.sin(t * 2.7 + 2) * 0.35;
        p.armLZ = -0.2;
        p.armRZ = 0.2;
        p.torsoY = Math.sin(t * 0.9) * 0.08;
        break;
      case 'sit':
        p.hipsY = -0.18;
        p.legLX = -1.5;
        p.legRX = -1.5;
        p.legLZ = -0.06;
        p.legRZ = 0.06;
        p.kneeLX = 1.5;
        p.kneeRX = 1.5;
        p.torsoX = -0.04 + breathe;
        p.armLX = -0.45;
        p.armRX = -0.45;
        p.elbowLX = -0.55;
        p.elbowRX = -0.55;
        p.armLZ = -0.12;
        p.armRZ = 0.12;
        break;
      case 'exercise': {
        // Tai chi suave: sube los brazos mientras dobla un poco las rodillas.
        const k = (Math.sin(t * 0.8) + 1) / 2;
        p.armLX = -k * 2.5;
        p.armRX = -k * 2.5;
        p.elbowLX = -0.15;
        p.elbowRX = -0.15;
        p.armLZ = -0.25 + k * 0.15;
        p.armRZ = 0.25 - k * 0.15;
        p.legLX = -k * 0.28;
        p.legRX = -k * 0.28;
        p.kneeLX = k * 0.55;
        p.kneeRX = k * 0.55;
        p.legLZ = -0.12;
        p.legRZ = 0.12;
        p.hipsY = -k * 0.07;
        p.torsoX = 0.02;
        p.headX = -k * 0.15;
        p.headY = 0;
        break;
      }
      case 'garden':
        p.torsoX = 0.85;
        p.hipsY = -0.05;
        p.legLX = -0.2;
        p.legRX = 0.05;
        p.kneeLX = 0.4;
        p.kneeRX = 0.2;
        p.armLX = -0.85 + Math.sin(t * 2.6) * 0.18;
        p.armRX = -0.95 + Math.sin(t * 2.6 + 2) * 0.18;
        p.elbowLX = -0.3;
        p.elbowRX = -0.35;
        p.headX = -0.25;
        break;
      case 'read':
        p.armLX = -0.75;
        p.armRX = -0.75;
        p.elbowLX = -1.25;
        p.elbowRX = -1.25;
        p.armLZ = 0.12;
        p.armRZ = -0.12;
        p.headX = 0.38 + Math.sin(t * 0.6) * 0.03;
        p.headY = Math.sin(t * 0.4) * 0.12;
        break;
      case 'phone':
        p.armRX = -0.55;
        p.elbowRX = -1.55;
        p.armRZ = -0.15;
        p.armLX = -0.35;
        p.elbowLX = -1.2 + Math.sin(t * 6) * 0.06;
        p.armLZ = 0.25;
        p.headX = 0.32;
        p.headY = 0.05;
        break;
      case 'idle':
        break;
      default:
        this.exercisePose(p, dt, breathe);
    }
    const coached = isCoached(this.activity);
    if (this.rig.cane && !coached && this.activity !== 'wave' && this.activity !== 'cheer') {
      p.armRX = -0.28;
      p.armRZ = 0.05;
      p.elbowRX = -0.35;
      p.elbowRZ = 0;
    }

    // Al entrar o salir de un ejercicio, el cambio de pose es más lento.
    if (this.activity !== this.lastActivity) {
      if (coached || isCoached(this.lastActivity)) this.soft = 0.8;
      this.lastActivity = this.activity;
    }
    this.soft = Math.max(0, this.soft - dt);

    // Acercarse a la pose objetivo con suavidad.
    const k = this.snapNext ? 1 : 1 - Math.exp(-dt * (this.soft > 0 ? 4 : 9));
    this.snapNext = false;
    for (const j of JOINTS) this.pose[j] += (p[j] - this.pose[j]) * k;
    this.apply();
  }

  /** La próxima pose se aplica de inmediato, sin transición (por ejemplo, al cambiar de lugar). */
  snap() {
    this.snapNext = true;
  }

  /** Ejercicios guiados y sus posturas de descanso. */
  private exercisePose(p: Pose, dt: number, breathe: number) {
    const a = this.activity;
    if (isExerciseMove(a)) this.cycle += (dt * this.tempo) / EXERCISE_MOVES[a].period;
    if (a === 'placePhone') return this.placePhone(p, this.cycle % 1, breathe);
    const u = this.cycle % 1;
    // En los ejercicios alternados, cada repetición cambia de lado (0 = izquierda).
    const left = Math.floor(this.cycle) % 2 === 0;
    if (postureOf(a) === 'seated') this.seat(p, breathe);

    switch (a) {
      case 'seatedRest': {
        // Respiración lenta: el pecho sube y baja.
        p.torsoX += Math.sin(this.t * 1.1) * 0.02;
        break;
      }
      case 'holdChair':
        this.gripChair(p);
        break;
      case 'seatedMarch': {
        // Marcha sentado: sube una rodilla y balancea el brazo contrario.
        const lift = (1 - Math.cos(Math.PI * 2 * u)) / 2;
        const l = left ? lift : 0;
        const r = left ? 0 : lift;
        p.legLX = SIT_LEG - 0.4 * l;
        p.kneeLX = SIT_KNEE + 0.32 * l;
        p.legRX = SIT_LEG - 0.4 * r;
        p.kneeRX = SIT_KNEE + 0.32 * r;
        p.armLX = -0.25 - 0.5 * r + 0.2 * l;
        p.armRX = -0.25 - 0.5 * l + 0.2 * r;
        p.elbowLX = -1.25;
        p.elbowRX = -1.25;
        p.elbowLZ = 0.15;
        p.elbowRZ = -0.15;
        p.armLZ = -0.1;
        p.armRZ = 0.1;
        p.torsoY = (l - r) * 0.05;
        break;
      }
      case 'armRaise': {
        // Brazos arriba por delante (flexión de hombro), despacio, y bajan.
        const k = hold(u, 0.05, 0.42, 0.55, 0.93);
        const straight = ease(k * 1.6);
        p.armLX = lerp(REST_ARM.x, -2.85, k);
        p.armRX = lerp(REST_ARM.x, -2.85, k);
        p.armLZ = lerp(REST_ARM.z, -0.1, k);
        p.armRZ = -p.armLZ;
        p.elbowLX = lerp(REST_ARM.elbowX, -0.06, straight);
        p.elbowRX = p.elbowLX;
        p.elbowLZ = lerp(REST_ARM.elbowZ, 0, straight);
        p.elbowRZ = -p.elbowLZ;
        p.torsoX -= 0.05 * k;
        p.headX -= 0.14 * k;
        break;
      }
      case 'kneeExtension': {
        // Estira una rodilla hasta dejar la pierna recta, sostiene y baja (alternado).
        const k = hold(u, 0.08, 0.4, 0.62, 0.94);
        if (left) {
          p.kneeLX = lerp(SIT_KNEE, 0.06, k);
          p.legLX = SIT_LEG - 0.08 * k;
        } else {
          p.kneeRX = lerp(SIT_KNEE, 0.06, k);
          p.legRX = SIT_LEG - 0.08 * k;
        }
        p.headX += 0.08 * k;
        break;
      }
      case 'sppbSideBySide':
      case 'sppbSemiTandem':
      case 'sppbTandem': {
        // De pie sin apoyo: junta los pies (lado a lado, medio paso o uno delante del otro) y
        // se queda quieto, con los brazos sueltos; en línea los abre un poco para equilibrarse.
        const k = hold(u, 0.01, 0.11, 0.9, 0.99);
        const ahead = a === 'sppbSideBySide' ? 0 : a === 'sppbSemiTandem' ? 0.09 : 0.17;
        const inward = a === 'sppbTandem' ? 0.19 : 0.075;
        p.legLZ = inward * k;
        p.legRZ = -inward * k;
        p.legLX = -ahead * k;
        p.legRX = ahead * k;
        p.kneeLX = 0.03;
        p.kneeRX = 0.03;
        if (a === 'sppbTandem') {
          p.armLZ -= 0.22 * k;
          p.armRZ += 0.22 * k;
        }
        p.torsoZ = 0.01 * Math.sin(this.t * 1.7) * k;
        p.headX += 0.06 * k;
        break;
      }
      case 'sppbChairStand':
      case 'sitToStand': {
        // Se inclina, se para con los brazos al frente, se queda derecho y se sienta despacio.
        // En la prueba de la silla, con los brazos cruzados sobre el pecho.
        const up = hold(u, 0.26, 0.5, 0.62, 0.86);
        const lean = 0.55 * hold(u, 0.06, 0.28, 0.32, 0.52) + 0.5 * hold(u, 0.6, 0.78, 0.82, 0.97);
        const reach = hold(u, 0.04, 0.24, 0.84, 0.98);
        const hz = SEAT_FOOT_Z * (1 - (1 - up) * (1 - up));
        const hy = HIP_Y + SIT_Y * (1 - up);
        const [leg, knee] = legIK(hz, hy, SEAT_FOOT_Z, 0);
        p.hipsZ = hz;
        p.hipsY = hy - HIP_Y;
        p.legLX = leg;
        p.legRX = leg;
        p.kneeLX = knee;
        p.kneeRX = knee;
        p.torsoX = 0.03 + lean;
        p.headX -= lean * 0.6;
        // Los brazos quedan al frente, a la altura del pecho, aunque el torso se incline.
        p.armLX = lerp(REST_ARM.x, -1.4 - lean * 0.8, reach);
        p.armRX = p.armLX;
        p.armLZ = lerp(REST_ARM.z, 0.05, reach);
        p.armRZ = -p.armLZ;
        p.elbowLX = lerp(REST_ARM.elbowX, -0.06, reach);
        p.elbowRX = p.elbowLX;
        p.elbowLZ = lerp(REST_ARM.elbowZ, 0, reach);
        p.elbowRZ = -p.elbowLZ;
        if (a === 'sppbChairStand') this.crossArms(p);
        break;
      }
      case 'seatedHeelRaise': {
        // Sube los talones: las rodillas suben un poquito.
        const k = hold(u, 0.1, 0.38, 0.55, 0.88);
        p.legLX = SIT_LEG - 0.17 * k;
        p.legRX = SIT_LEG - 0.17 * k;
        p.kneeLX = SIT_KNEE + 0.17 * k;
        p.kneeRX = SIT_KNEE + 0.17 * k;
        break;
      }
      case 'seatedHipAbduction': {
        // Abre las rodillas hacia los costados y vuelve a juntarlas.
        const k = hold(u, 0.1, 0.4, 0.55, 0.88);
        p.legLZ = -0.06 - 0.4 * k;
        p.legRZ = 0.06 + 0.4 * k;
        break;
      }
      case 'heelRaise': {
        // De puntillas apoyado en la silla: sube despacio, se queda arriba y baja despacio.
        const k = hold(u, 0.06, 0.28, 0.78, 0.97);
        this.gripChair(p);
        p.hipsY += 0.04 * k;
        // El brazo se acomoda para que la mano siga en el respaldo.
        p.armLZ += 0.18 * k;
        p.elbowLX += 0.2 * k;
        p.elbowLZ -= 0.35 * k;
        p.headX -= 0.05 * k;
        break;
      }
      case 'sideLegRaise': {
        // Pierna al costado, recta, con el cuerpo derecho (alternado).
        const k = hold(u, 0.1, 0.42, 0.56, 0.9);
        this.gripChair(p);
        if (left) {
          p.legLZ = -0.4 * k;
          p.torsoZ = -0.06 * k;
        } else {
          p.legRZ = 0.4 * k;
          p.torsoZ = 0.06 * k;
        }
        p.kneeLX = 0.04;
        p.kneeRX = 0.04;
        break;
      }
      case 'tandemStand': {
        // Equilibrio agarrado de la silla: un pie justo delante del otro, como en una
        // línea; se sostiene y vuelve. Cada repetición cambia el pie de adelante.
        const k = hold(u, 0.02, 0.16, 0.86, 0.99);
        this.gripChair(p);
        p.legLZ = 0.19 * k;
        p.legRZ = -0.19 * k;
        p.legLX = (left ? -0.17 : 0.17) * k;
        p.legRX = -p.legLX;
        p.kneeLX = 0.03;
        p.kneeRX = 0.03;
        // Un vaivén mínimo: se nota que mantiene el equilibrio.
        p.torsoZ = 0.012 * Math.sin(this.t * 1.7) * k;
        break;
      }
      case 'legStretch': {
        // Estiramiento sentado: una pierna adelante con el talón en el piso y se inclina
        // un poco con la espalda derecha; sostiene y vuelve (alternado).
        const k = hold(u, 0.02, 0.16, 0.86, 0.99);
        if (left) {
          p.legLX = lerp(SIT_LEG, REACH_LEG, k);
          p.kneeLX = lerp(SIT_KNEE, REACH_KNEE, k);
        } else {
          p.legRX = lerp(SIT_LEG, REACH_LEG, k);
          p.kneeRX = lerp(SIT_KNEE, REACH_KNEE, k);
        }
        const lean = 0.2 * ease(clamp01(k * 1.6 - 0.6));
        p.torsoX += lean;
        p.headX -= lean * 0.5;
        // Las manos bajan por los muslos hacia las rodillas.
        p.armLX = lerp(REST_ARM.x, -0.42, k);
        p.armRX = p.armLX;
        p.elbowLX = lerp(REST_ARM.elbowX, -0.75, k);
        p.elbowRX = p.elbowLX;
        break;
      }
      case 'ballSqueeze': {
        // Aprieta una pelota con una mano frente al cuerpo, sostiene y suelta; alterna la mano.
        const k = hold(u, 0.08, 0.35, 0.65, 0.88);
        if (left) {
          p.armLX = -0.3;
          p.armLZ = -0.02;
          p.elbowLX = -1.5 - 0.06 * k;
          p.elbowLZ = 0.25;
        } else {
          p.armRX = -0.3;
          p.armRZ = 0.02;
          p.elbowRX = -1.5 - 0.06 * k;
          p.elbowRZ = -0.25;
        }
        p.headX += 0.06;
        break;
      }
      case 'bottleLift': {
        // Una botella en cada mano a la altura de los hombros: sube por encima de la cabeza y baja.
        const k = hold(u, 0.06, 0.4, 0.5, 0.9);
        p.armLX = lerp(-0.25, -2.85, k);
        p.armRX = p.armLX;
        p.armLZ = lerp(-0.55, -0.12, k);
        p.armRZ = -p.armLZ;
        p.elbowLX = lerp(-2.3, -0.1, k);
        p.elbowRX = p.elbowLX;
        p.elbowLZ = lerp(-0.2, 0, k);
        p.elbowRZ = -p.elbowLZ;
        p.headX -= 0.05 * k;
        break;
      }
      case 'towelWring': {
        // Una toalla con las dos manos frente a la panza: la retuerce hacia un lado y al otro.
        const twist = Math.sin(Math.PI * 2 * u);
        p.armLX = -0.55;
        p.armRX = -0.55;
        p.armLZ = 0.16;
        p.armRZ = -0.16;
        p.elbowLX = -1.05 - 0.08 * twist;
        p.elbowRX = -1.05 + 0.08 * twist;
        p.elbowLZ = 0.45 + 0.22 * twist;
        p.elbowRZ = -0.45 + 0.22 * twist;
        p.headX += 0.1;
        break;
      }
      case 'chestStretch': {
        // Sentado, lleva los brazos atrás al respaldo y abre el pecho; sostiene y vuelve.
        const k = hold(u, 0.02, 0.16, 0.86, 0.99);
        p.armLX = lerp(REST_ARM.x, 0.62, k);
        p.armRX = p.armLX;
        p.armLZ = lerp(REST_ARM.z, -0.3, k);
        p.armRZ = -p.armLZ;
        p.elbowLX = lerp(REST_ARM.elbowX, -0.2, k);
        p.elbowRX = p.elbowLX;
        p.elbowLZ = lerp(REST_ARM.elbowZ, 0, k);
        p.elbowRZ = -p.elbowLZ;
        p.torsoX -= 0.07 * k;
        p.headX -= 0.03 * k;
        break;
      }
      case 'partialSquat': {
        // De pie delante de la silla, con las manos en una mesa: baja la cadera como para
        // sentarse, sin llegar, y vuelve a subir.
        const k = hold(u, 0.08, 0.42, 0.52, 0.9);
        const hz = -0.11 * k;
        const hy = HIP_Y - 0.12 * k;
        const [leg, knee] = legIK(hz, hy, 0, 0);
        p.hipsZ = hz;
        p.hipsY = hy - HIP_Y;
        p.legLX = leg;
        p.legRX = leg;
        p.kneeLX = knee;
        p.kneeRX = knee;
        p.torsoX = 0.05 + 0.32 * k;
        p.headX -= 0.22 * k;
        // Las manos se quedan sobre la mesa mientras la cadera baja.
        p.armLX = -0.85 - 0.5 * k;
        p.armRX = p.armLX;
        p.armLZ = -0.06;
        p.armRZ = 0.06;
        p.elbowLX = -0.35 + 0.15 * k;
        p.elbowRX = p.elbowLX;
        break;
      }
      case 'tandemWalk': {
        // Camina con un pie justo delante del otro: pasos cortos y lentos, brazos un poco abiertos.
        this.drillGait(p, this.cycle * Math.PI, { stride: 0.2, knee: 0.45, narrow: 0.1, armsOut: 0.32 });
        p.headX += 0.12;
        break;
      }
      case 'toeHeelWalk': {
        // Siete pasos en puntas de pie (más alto) y siete sobre los talones (cuerpo atrás).
        const toes = Math.floor(this.cycle) % 14 < 7;
        this.drillGait(p, this.cycle * Math.PI, { stride: 0.26, knee: toes ? 0.4 : 0.18, narrow: 0, armsOut: 0.2 });
        p.hipsY += toes ? 0.035 : -0.006;
        p.torsoX += toes ? 0 : -0.05;
        break;
      }
      case 'obstacleWalk': {
        // Dos pasos por obstáculo, levantando bien la rodilla al pasar por encima.
        const ph = this.cycle * Math.PI * 2;
        this.drillGait(p, ph, { stride: 0.32, knee: 1.25, narrow: 0, armsOut: 0.15 });
        const c = Math.cos(ph);
        p.legLX -= 0.55 * Math.max(0, -c);
        p.legRX -= 0.55 * Math.max(0, c);
        p.headX += 0.1;
        break;
      }
      case 'figureEight': {
        // Un ocho alrededor de dos botellas, de frente hacia ti: cruza en el medio y gira despacio.
        const th = Math.PI * 2 * u + Math.PI / 2;
        const a = EIGHT_REACH / 0.55;
        p.hipsX = a * Math.sin(th) * Math.cos(th);
        p.hipsZ = a * Math.cos(th);
        this.drillGait(p, this.cycle * Math.PI * 14, { stride: 0.3, knee: 0.5, narrow: 0, armsOut: 0.08 });
        p.hipsRotY = Math.atan2(a * Math.cos(2 * th), -a * Math.sin(th));
        p.torsoZ = -0.08 * Math.sin(2 * th);
        break;
      }
      case 'stairStep': {
        // Agarrado del pasamanos: sube un escalón con un pie, luego el otro, y baja igual.
        const up = hold(u, 0.22, 0.42, 0.6, 0.8);
        const hz = STEP.z * up;
        const hy = HIP_Y + STEP.height * up - 0.025 * Math.sin(Math.PI * up);
        const footR = this.stepFoot(u, 0.04, 0.22, 0.78, 0.96);
        const footL = this.stepFoot(u, 0.3, 0.46, 0.58, 0.74);
        const [lr, kr] = legIK(hz, hy, footR[0], footR[1]);
        const [ll, kl] = legIK(hz, hy, footL[0], footL[1]);
        p.hipsZ = hz;
        p.hipsY = hy - HIP_Y;
        p.legRX = lr;
        p.kneeRX = kr;
        p.legLX = ll;
        p.kneeLX = kl;
        p.torsoX = 0.08 + 0.08 * Math.sin(Math.PI * up);
        // La mano derecha en el pasamanos.
        p.armRX = -0.75;
        p.armRZ = 0.32;
        p.elbowRX = -0.45;
        p.headX += 0.12;
        break;
      }
      case 'balloonTap': {
        // Camina despacio y, en cada paso, una mano le da un toque al globo hacia arriba.
        this.drillGait(p, this.cycle * Math.PI, { stride: 0.22, knee: 0.4, narrow: 0, armsOut: 0.1 });
        const tap = hold(u, 0.05, 0.3, 0.38, 0.7);
        if (left) {
          p.armLX = -2.4 * tap - 0.4 * (1 - tap);
          p.elbowLX = -0.4;
        } else {
          p.armRX = -2.4 * tap - 0.4 * (1 - tap);
          p.elbowRX = -0.4;
        }
        p.headX -= 0.3;
        break;
      }
      case 'armStretch': {
        // Estiramiento: los brazos suben casi rectos por encima de la cabeza (un poco
        // abiertos, para no cruzarla), se sostienen y bajan despacio. Los codos no se
        // traban y la cabeza mira al frente, sin echarse atrás.
        const k = hold(u, 0.02, 0.16, 0.86, 0.99);
        const straight = ease(k * 1.4);
        p.armLX = lerp(REST_ARM.x, -3.0, k);
        p.armRX = p.armLX;
        p.armLZ = lerp(REST_ARM.z, -0.2, k);
        p.armRZ = -p.armLZ;
        p.elbowLX = lerp(REST_ARM.elbowX, -0.08, straight);
        p.elbowRX = p.elbowLX;
        p.elbowLZ = lerp(REST_ARM.elbowZ, 0, straight);
        p.elbowRZ = -p.elbowLZ;
        // Mientras sostiene, el pecho respira con calma: no aguanta el aire.
        p.torsoX -= (0.03 + 0.015 * Math.sin(this.t * 1.3)) * k;
        p.headX -= 0.03 * k;
        break;
      }
      case 'deepBreath': {
        // Toma aire abriendo los brazos hacia los costados; los baja al soltarlo.
        const k = hold(u, 0.04, 0.42, 0.5, 0.92);
        p.armLX = lerp(REST_ARM.x, -0.12, k);
        p.armRX = p.armLX;
        p.armLZ = lerp(REST_ARM.z, -1.35, k);
        p.armRZ = -p.armLZ;
        p.elbowLX = lerp(REST_ARM.elbowX, -0.1, k);
        p.elbowRX = p.elbowLX;
        p.elbowLZ = lerp(REST_ARM.elbowZ, 0, k);
        p.elbowRZ = -p.elbowLZ;
        p.torsoX -= 0.06 * k;
        p.headX -= 0.1 * k;
        break;
      }
      default:
        break;
    }
  }

  /** Dónde pone el celular al enseñarlo (ver PHONE_AT). */
  stand: PhoneStand = 'silla';

  /**
   * «Primero lo ponemos así»: sentado mira el celular, se para, camina hasta donde
   * va, se agacha lo justo para dejarlo de pie, vuelve de espaldas sin dejar de
   * mirarlo, se sienta y lo saluda (así se ve de lejos, entero).
   */
  private placePhone(p: Pose, u: number, breathe: number) {
    this.seat(p, breathe);
    const at = PHONE_AT[this.stand];
    const near = PHONE_Z - 0.3;
    // De pie: 0 sentado, 1 parado. Camina hasta el celular y vuelve. Se agacha y lo suelta.
    const up = hold(u, 0.08, 0.17, 0.78, 0.87);
    const go = hold(u, 0.18, 0.34, 0.58, 0.75);
    const bend = hold(u, 0.35, 0.43, PHONE_RELEASE + 0.02, 0.56);
    // Más abajo, más se inclina y dobla las rodillas.
    const low = clamp01((0.6 - at) / 0.5);
    const feet = SEAT_FOOT_Z + (near - SEAT_FOOT_Z) * go;
    const hz = SEAT_FOOT_Z * (1 - (1 - up) * (1 - up)) + (near - SEAT_FOOT_Z) * go - 0.08 * low * bend;
    const hy = HIP_Y + SIT_Y * (1 - up) - 0.2 * low * bend;
    const walking = (u > 0.18 && u < 0.34) || (u > 0.58 && u < 0.75);
    if (walking) {
      this.drillGait(p, go * Math.PI * 3, { stride: 0.2, knee: 0.4, narrow: 0, armsOut: 0.06 });
    } else {
      const [leg, knee] = legIK(hz, hy, feet, 0);
      p.hipsY = hy - HIP_Y;
      p.legLX = leg;
      p.legRX = leg;
      p.kneeLX = knee;
      p.kneeRX = knee;
      p.legLZ = 0;
      p.legRZ = 0;
    }
    p.hipsZ = hz;
    // Al pararse y al sentarse se inclina adelante, como en sitToStand.
    const lean = 0.03 + 0.4 * Math.sin(Math.PI * up) + (0.25 + 0.3 * low) * bend;
    p.torsoX = lean;
    const placed = u >= PHONE_RELEASE;
    if (!placed || bend > 0.05) {
      // Lo lleva delante del pecho; al agacharse, la mano baja hasta donde lo deja.
      const tz = lerp(hz + 0.28, PHONE_Z - 0.03, bend);
      const ty = lerp(hy + 0.26, at, bend);
      const [arm, elbow] = armIK(hz, hy, lean, tz, ty);
      p.armRX = arm;
      p.elbowRX = elbow;
      // La mano derecha se abre un poco hacia el costado, donde queda el celular.
      p.armRZ = 0.12 + 0.3 * bend;
      p.elbowRZ = 0;
      p.armLX = arm * 0.8;
      p.elbowLX = elbow * 0.8;
      p.armLZ = -0.12;
      p.elbowLZ = 0;
    } else if (up > 0.5 && !walking) {
      // De pie con las manos libres: los brazos sueltos al costado.
      p.armLX = 0;
      p.armRX = 0;
      p.armLZ = -0.07;
      p.armRZ = 0.07;
      p.elbowLX = -0.12;
      p.elbowRX = -0.12;
      p.elbowLZ = 0;
      p.elbowRZ = 0;
    }
    // Sentado otra vez, lo saluda con la mano: así te va a ver.
    const wave = hold(u, 0.88, 0.92, 0.97, 0.995);
    if (wave > 0) {
      p.armRZ = lerp(p.armRZ, 2.5, wave);
      p.armRX = lerp(p.armRX, -0.2, wave);
      p.elbowRX = lerp(p.elbowRX, -0.25, wave);
      p.elbowRZ = Math.sin(this.t * 8) * 0.4 * wave;
    }
    // Mira el celular: en la mano, abajo al dejarlo, y después de lejos.
    p.headX = placed ? 0.12 - 0.1 * up : 0.3 - 0.1 * bend;
    p.headY = 0;
  }

  /** Paso de caminata de los ejercicios de equilibrio (`ph` avanza π por paso). */
  private drillGait(p: Pose, ph: number, o: { stride: number; knee: number; narrow: number; armsOut: number }) {
    const s = Math.sin(ph);
    const c = Math.cos(ph);
    p.legLX = s * o.stride;
    p.legRX = -s * o.stride;
    p.kneeLX = Math.max(0, -c) * o.knee + 0.04;
    p.kneeRX = Math.max(0, c) * o.knee + 0.04;
    // Pies en línea: las piernas se cierran hacia el medio.
    p.legLZ = o.narrow;
    p.legRZ = -o.narrow;
    p.armLX = -s * o.stride * 0.6;
    p.armRX = s * o.stride * 0.6;
    p.armLZ = -o.armsOut;
    p.armRZ = o.armsOut;
    p.elbowLX = -0.3;
    p.elbowRX = -0.3;
    p.hipsY = Math.abs(c) * 0.015 - 0.008;
    p.torsoX = 0.04;
    p.torsoY = s * 0.04;
  }

  /** Dónde va un pie al subir y bajar un escalón: sube entre a y b, se queda arriba y baja entre c y d. */
  private stepFoot(u: number, a: number, b: number, c: number, d: number): [z: number, y: number] {
    const k = hold(u, a, b, c, d);
    const moving = (u > a && u < b) || (u > c && u < d);
    return [STEP.z * k, STEP.height * k + (moving ? 0.07 * Math.sin(Math.PI * k) : 0)];
  }

  /** Sentado derecho, sin apoyar la espalda, pies en el piso y manos en los muslos. */
  private seat(p: Pose, breathe: number) {
    p.hipsY = SIT_Y;
    p.legLX = SIT_LEG;
    p.legRX = SIT_LEG;
    p.kneeLX = SIT_KNEE;
    p.kneeRX = SIT_KNEE;
    p.legLZ = -0.06;
    p.legRZ = 0.06;
    p.torsoX = 0.03 + breathe;
    p.armLX = REST_ARM.x;
    p.armRX = REST_ARM.x;
    p.armLZ = REST_ARM.z;
    p.armRZ = -REST_ARM.z;
    p.elbowLX = REST_ARM.elbowX;
    p.elbowRX = REST_ARM.elbowX;
    p.elbowLZ = REST_ARM.elbowZ;
    p.elbowRZ = -REST_ARM.elbowZ;
  }

  /** Brazos cruzados sobre el pecho, cada mano hacia el hombro contrario (sigue al torso al inclinarse). */
  private crossArms(p: Pose) {
    p.armLX = -0.62;
    p.armRX = -0.62;
    p.armLZ = 0.12;
    p.armRZ = -0.12;
    p.elbowLX = -1.75;
    p.elbowRX = -1.75;
    p.elbowLZ = 0.95;
    p.elbowRZ = -0.95;
  }

  /** De pie, derecho, con la mano izquierda en el respaldo de la silla (ver CHAIR_GRIP). */
  private gripChair(p: Pose) {
    p.torsoX = 0.02;
    p.armLX = -0.525;
    p.armLZ = -0.56;
    p.elbowLX = -0.45;
    p.elbowLZ = 0.7;
  }

  private updateLook(dt: number) {
    if (this.t > this.nextLook) {
      this.lookTargetYaw = (this.rand() * 2 - 1) * 0.6;
      this.lookTargetPitch = (this.rand() * 2 - 1) * 0.12;
      this.nextLook = this.t + 2.5 + this.rand() * 4;
    }
    const k = 1 - Math.exp(-dt * 2.2);
    this.lookYaw += (this.lookTargetYaw - this.lookYaw) * k;
    this.lookPitch += (this.lookTargetPitch - this.lookPitch) * k;
  }

  /** Mira hacia un ángulo concreto (por ejemplo, hacia la cámara). */
  lookAt(yaw: number, pitch = 0) {
    this.lookTargetYaw = yaw;
    this.lookTargetPitch = pitch;
    this.nextLook = this.t + 3;
  }

  private apply() {
    const r = this.rig;
    const q = this.pose;
    r.hips.position.set(q.hipsX, HIP_Y + q.hipsY, q.hipsZ);
    r.hips.rotation.set(0, q.hipsRotY, 0);
    r.torso.rotation.set(q.torsoX, q.torsoY, q.torsoZ);
    r.head.rotation.set(q.headX, q.headY, q.headZ);
    r.armL.rotation.set(q.armLX, 0, q.armLZ);
    r.armR.rotation.set(q.armRX, 0, q.armRZ);
    r.elbowL.rotation.set(q.elbowLX, 0, q.elbowLZ);
    r.elbowR.rotation.set(q.elbowRX, 0, q.elbowRZ);
    r.legL.rotation.set(q.legLX, 0, q.legLZ);
    r.legR.rotation.set(q.legRX, 0, q.legRZ);
    r.kneeL.rotation.set(q.kneeLX, 0, 0);
    r.kneeR.rotation.set(q.kneeRX, 0, 0);
  }
}
