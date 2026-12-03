import type { FaceEvent, PoseEvent } from '../../../modules/smart-camera';
import { P, type Point, seen, toFrame } from '../actividades/movimiento/pose';

/*
 * Revisión de la foto antes de tomarla, cuadro a cuadro: que haya luz, que la
 * cara (o el cuerpo entero) esté dentro de la silueta, de frente y quieta.
 * Cada problema trae un consejo corto que tu personaje dice en voz alta.
 * La vista de la cámara tiene la misma forma que el cuadro analizado (3:4),
 * así que las medidas del cuadro sirven para la pantalla.
 * Sin dependencias de React Native: se prueba en apps/mobile/test.
 */

export interface PhotoCheck {
  ok: boolean;
  /** Consejo para la persona (lo dice tu personaje). */
  tip: string;
}

/** Silueta en pantalla, en 0..1 del cuadro (centro, ancho y alto). */
export const SILHOUETTE = {
  cara: { cx: 0.5, cy: 0.45, w: 0.56, h: 0.56 },
  cuerpo: { cx: 0.5, cy: 0.5, w: 0.5, h: 0.88 },
} as const;

const LIGHT = { min: 0.22, max: 0.9 };
const FACE = { minW: 0.28, maxW: 0.7, offCenter: 0.12, maxYaw: 12, maxRoll: 10, eyesOpen: 0.4 };
const BODY = { minHeight: 0.55, offCenter: 0.2 };

const fix = (tip: string): PhotoCheck => ({ ok: false, tip });
const READY: PhotoCheck = { ok: true, tip: '¡Así está perfecto! No te muevas.' };

function checkLight(light: number): PhotoCheck | null {
  if (light < LIGHT.min) return fix('Busca más luz: ponte frente a una ventana.');
  if (light > LIGHT.max) return fix('Hay demasiada luz. Muévete un poquito.');
  return null;
}

/** Foto de la cara (cámara frontal): de frente, de cerca, con luz y los ojos abiertos. */
export function checkFace(e: FaceEvent): PhotoCheck {
  const light = checkLight(e.light);
  if (light) return light;
  const f = e.face;
  if (!f || e.faces === 0) return fix('Pon tu cara dentro del óvalo.');
  if (e.faces > 1) return fix('Que salga solo tu cara.');
  if (f.w < FACE.minW) return fix('Acerca un poco el celular.');
  if (f.w > FACE.maxW) return fix('Aleja un poquito el celular.');
  const oval = SILHOUETTE.cara;
  if (Math.abs(f.x + f.w / 2 - oval.cx) > FACE.offCenter || Math.abs(f.y + f.h / 2 - oval.cy) > FACE.offCenter) {
    return fix('Pon tu cara en el centro del óvalo.');
  }
  if (Math.abs(f.yaw) > FACE.maxYaw || Math.abs(f.roll) > FACE.maxRoll) return fix('Mira de frente, con la cabeza derecha.');
  if (f.eyesOpen >= 0 && f.eyesOpen < FACE.eyesOpen) return fix('Abre bien los ojos.');
  return READY;
}

/** Foto de cuerpo entero: de la cabeza a los pies, al centro y con luz. */
export function checkBody(e: PoseEvent): PhotoCheck {
  const light = checkLight(e.light);
  if (light) return light;
  const pts = seen(toFrame(e.landmarks), P.nose, P.hipL, P.hipR, P.ankleL, P.ankleR);
  if (!pts) return fix('Que se vea todo el cuerpo, de la cabeza a los pies.');
  const [nose, hipL, hipR, ankleL, ankleR] = pts as [Point, Point, Point, Point, Point];
  const feet = Math.max(ankleL.y, ankleR.y);
  if (feet - nose.y < BODY.minHeight) return fix('Un poco más cerca: que el cuerpo llene la silueta.');
  if (Math.abs((hipL.x + hipR.x) / 2 - SILHOUETTE.cuerpo.cx) > BODY.offCenter) return fix('Al centro, dentro de la silueta.');
  return READY;
}

/**
 * Cuenta regresiva para tomar la foto sola: empieza cuando todo está bien un
 * momento seguido y se cancela si algo deja de estar bien por más de un
 * instante (un parpadeo o un temblor no la cortan).
 */
export class ShotTimer {
  private okSince: number | null = null;
  private badSince: number | null = null;
  private startedAt: number | null = null;

  constructor(
    private readonly holdMs = 1000,
    private readonly graceMs = 600,
    private readonly countMs = 3000,
  ) {}

  /** Segundos que faltan (3, 2, 1), 0 para tomarla ya, o null si todavía no empieza. */
  push(ok: boolean, now: number): number | null {
    if (ok) {
      this.badSince = null;
      this.okSince ??= now;
    } else {
      this.okSince = null;
      this.badSince ??= now;
    }
    if (this.startedAt === null) {
      if (this.okSince === null || now - this.okSince < this.holdMs) return null;
      this.startedAt = now;
    }
    if (this.badSince !== null && now - this.badSince > this.graceMs) {
      this.startedAt = null;
      return null;
    }
    const left = this.countMs - (now - this.startedAt);
    return left <= 0 ? 0 : Math.ceil(left / 1000);
  }

  reset(): void {
    this.okSince = this.badSince = this.startedAt = null;
  }
}
