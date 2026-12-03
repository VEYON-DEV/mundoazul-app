import * as THREE from 'three';
import type { IslandRuntime } from './build-world';
import { type CameraPose, clampYaw, clampZoom, fovFor, nearFor, portalPose, type Shot, shotPose, type ViewAdjust } from './world-camera';

/*
 * Cámara del mundo: carrusel de islas (deslizar o flechas), entrada por el
 * portal y, dentro de una isla, la estación elegida: la cámara la encuadra.
 * Con dos dedos se acerca, aleja y gira (también arrastrando dentro de una
 * isla); ese ajuste se queda quieto hasta volver al encuadre inicial o ir a
 * otro lugar. Vive fuera de React; la pantalla se suscribe para dibujar sus
 * controles.
 */

export type WorldMode = 'islas' | 'dentro';

export interface WorldUiState {
  mode: WorldMode;
  index: number;
  busy: boolean;
  /** Estación elegida dentro de la isla (índice en sus `stations`), o null. */
  station: number | null;
  /** La persona acercó, alejó o giró la vista: se ofrece volver al encuadre inicial. */
  adjusted: boolean;
}

interface Flight {
  t: number;
  dur: number;
  fromP: THREE.Vector3;
  fromT: THREE.Vector3;
  toP: THREE.Vector3;
  toT: THREE.Vector3;
  /** Cuánto sube la cámara a mitad de camino (de isla en isla salta por encima del mar). */
  hop: number;
  done?: () => void;
}

/** Vaivén automático dentro de una isla (radianes a cada lado), mientras nadie ajusta la vista. */
const SWAY = 0.3;
/** Con una estación elegida la cámara casi no se mece: sus marcas quedan fáciles de tocar. */
const SWAY_NEAR = 0.15;
/** Altura del salto de la cámara al pasar de una isla a otra. */
const HOP = 3.5;

const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

export class WorldController {
  readonly target = new THREE.Vector3();
  readonly position = new THREE.Vector3();
  private fly: Flight | null = null;
  private state: WorldUiState = { mode: 'islas', index: 0, busy: false, station: null, adjusted: false };
  private listeners = new Set<(s: WorldUiState) => void>();
  private aspect = 0.5;
  /** Lo que ajustó la persona (zoom y giro); el vaivén se suma aparte mientras no ajusta nada. */
  private readonly look: ViewAdjust = { zoom: 1, yaw: 0 };
  private swayYaw = 0;
  private swayPhase = 0;
  private clock = 0;

  /** Lo pone la pantalla: destello de color al cruzar el portal. */
  onFlash: (color: string | null) => void = () => {};
  /** Lo pone la pantalla: qué estación queda elegida al entrar (por ejemplo, el desafío de hoy). */
  pickStation: (isl: IslandRuntime) => number | null = (isl) => (isl.stations.length ? 0 : null);

  constructor(
    private readonly islands: IslandRuntime[],
    private readonly reducedMotion: () => boolean,
  ) {
    const start = this.pose(0, false);
    this.position.copy(start.p);
    this.target.copy(start.t);
  }

  get ui(): WorldUiState {
    return this.state;
  }

  subscribe(fn: (s: WorldUiState) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private set(patch: Partial<WorldUiState>) {
    this.state = { ...this.state, ...patch };
    for (const fn of this.listeners) fn(this.state);
  }

  setAspect(aspect: number) {
    this.aspect = aspect;
  }

  get fov(): number {
    return fovFor(this.aspect);
  }

  private readonly shot: CameraPose = { t: new THREE.Vector3(), p: new THREE.Vector3() };

  /**
   * Dónde va la cámara (p) y a qué mira (t): en el carrusel, tu personaje cerca y la isla detrás;
   * dentro, la estación elegida o el corazón de la isla (en tu ciudad, tu casa).
   * Devuelve vectores reutilizados: copiarlos si se guardan.
   */
  private pose(i: number, inside: boolean, station = this.state.station, sway = 0): CameraPose {
    const shot: Shot = !inside ? 'carrusel' : station === null ? 'corazon' : 'estacion';
    return shotPose(this.shot, this.islands[i]!, shot, this.aspect, this.look.yaw + sway, station, this.look.zoom);
  }

  /** Vuelve al encuadre inicial (zoom 1, sin giro); el vaivén automático retoma desde cero. */
  resetView() {
    this.look.zoom = 1;
    this.look.yaw = 0;
    this.swayYaw = 0;
    this.swayPhase = 0;
    if (this.state.adjusted) this.set({ adjusted: false });
  }

  /** La persona toma la vista: el vaivén de este instante queda en su giro (sin salto) y se detiene. */
  private adjust() {
    if (this.state.adjusted) return;
    this.look.yaw = clampYaw(this.look.yaw + this.swayYaw, this.state.mode === 'dentro');
    this.swayYaw = 0;
    this.set({ adjusted: true });
  }

  /** Pinza con dos dedos: `scale` > 1 al separarlos (acerca), < 1 al juntarlos (aleja). */
  pinch(scale: number) {
    if (this.state.busy || !(scale > 0) || !Number.isFinite(scale)) return;
    this.adjust();
    this.look.zoom = clampZoom(this.look.zoom / scale);
  }

  /** Giro con dos dedos (radianes; positivo en el sentido del reloj en pantalla): el lugar gira como un plato bajo los dedos. */
  twist(radians: number) {
    if (this.state.busy || !Number.isFinite(radians)) return;
    this.adjust();
    this.look.yaw = clampYaw(this.look.yaw + radians, this.state.mode === 'dentro');
  }

  private flyTo(t: THREE.Vector3, p: THREE.Vector3, dur: number, done?: () => void, hop = 0) {
    if (this.reducedMotion() || dur <= 0) {
      this.target.copy(t);
      this.position.copy(p);
      this.fly = null;
      done?.();
      return;
    }
    this.fly = { t: 0, dur, fromP: this.position.clone(), fromT: this.target.clone(), toP: p.clone(), toT: t.clone(), hop, ...(done ? { done } : {}) };
  }

  go(i: number, done?: () => void) {
    if (this.state.mode !== 'islas' || this.state.busy) return;
    const index = Math.max(0, Math.min(this.islands.length - 1, i));
    const hop = index === this.state.index ? 0 : HOP;
    this.resetView();
    this.set({ index });
    const ps = this.pose(index, false);
    this.flyTo(ps.t, ps.p, 1.0, done, hop);
  }

  next() {
    this.go(this.state.index + 1);
  }

  prev() {
    this.go(this.state.index - 1);
  }

  /** Entra a la isla actual por su portal. Devuelve false si la isla duerme. */
  enter(): boolean {
    const isl = this.islands[this.state.index]!;
    if (isl.state === 'dormida' || this.state.mode !== 'islas' || this.state.busy) return false;
    this.set({ busy: true });
    const inside = () => {
      this.onFlash(isl.meta.color);
      setTimeout(() => {
        if (isl.portal) isl.portal.visible = false;
        this.resetView();
        const station = this.pickStation(isl);
        const ps = this.pose(this.state.index, true, station);
        this.target.copy(ps.t);
        this.position.copy(ps.p).add(new THREE.Vector3(0, 6, 0));
        this.flyTo(ps.t, ps.p, 0.9);
        this.set({ mode: 'dentro', busy: false, station });
        this.onFlash(null);
      }, 320);
    };
    if (isl.meta.home) {
      inside();
      return true;
    }
    const ps = portalPose(this.shot, isl);
    this.flyTo(ps.t, ps.p, 1.0, inside);
    return true;
  }

  exit() {
    if (this.state.mode !== 'dentro' || this.state.busy) return;
    const isl = this.islands[this.state.index]!;
    this.set({ busy: true });
    this.onFlash('#DCEBFF');
    setTimeout(() => {
      if (isl.portal) isl.portal.visible = true;
      this.resetView();
      const ps = this.pose(this.state.index, false, null);
      this.position.copy(ps.p);
      this.target.copy(ps.t);
      this.fly = null;
      this.set({ mode: 'islas', busy: false, station: null });
      this.onFlash(null);
    }, 260);
  }

  /** Elige una estación: tu personaje camina hasta ella y la cámara la encuadra. No empieza la actividad. */
  select(station: number) {
    if (this.state.mode !== 'dentro' || this.state.busy) return;
    if (!this.islands[this.state.index]!.stations[station]) return;
    // Tocar la que ya está elegida vuelve a centrarla de frente; elegir otra conserva el ajuste de la persona.
    if (station === this.state.station) this.resetView();
    this.set({ station });
    const ps = this.pose(this.state.index, true, station);
    this.flyTo(ps.t, ps.p, 0.9);
  }

  /** La estación siguiente o la anterior, en ronda (flechas y voz). */
  step(dir: 1 | -1) {
    const n = this.islands[this.state.index]!.stations.length;
    if (!n) return;
    const from = this.state.station ?? (dir > 0 ? -1 : 0);
    this.select((from + dir + n) % n);
  }

  /** "Mi casa": vuela a la ciudad y entra, estés donde estés. */
  home() {
    if (this.state.busy) return;
    if (this.state.mode === 'dentro') {
      if (this.state.index === 0) return;
      const isl = this.islands[this.state.index]!;
      if (isl.portal) isl.portal.visible = true;
      this.set({ mode: 'islas', station: null });
    }
    this.go(0, () => this.enter());
  }

  /** Arrastre horizontal con un dedo dentro de una isla: la cámara gira alrededor. */
  drag(dx: number) {
    if (this.state.mode !== 'dentro' || this.fly || this.state.busy || !dx) return;
    this.adjust();
    this.look.yaw = clampYaw(this.look.yaw - dx * 0.008, true);
  }

  frame(camera: THREE.PerspectiveCamera, dt: number) {
    this.clock += dt;
    const still = this.reducedMotion();
    if (this.fly) {
      const f = this.fly;
      f.t = Math.min(1, f.t + Math.min(dt, 0.25) / f.dur);
      const k = ease(f.t);
      this.position.lerpVectors(f.fromP, f.toP, k);
      this.position.y += Math.sin(Math.PI * k) * f.hop;
      this.target.lerpVectors(f.fromT, f.toT, k);
      if (f.t >= 1) {
        this.fly = null;
        f.done?.();
      }
    } else if (!this.state.busy) {
      const inside = this.state.mode === 'dentro';
      // Vaivén muy suave mientras nadie ajusta la vista: el mundo se siente vivo aunque nadie lo toque.
      let sway = 0;
      if (!still && !this.state.adjusted) {
        if (inside) {
          this.swayPhase += dt * 0.12;
          const amp = this.state.station === null ? SWAY : SWAY_NEAR;
          this.swayYaw += (Math.sin(this.swayPhase) * amp - this.swayYaw) * Math.min(1, dt * 0.6);
        } else this.swayYaw = Math.sin(this.clock * 0.18) * 0.07;
        sway = this.swayYaw;
      }
      const ps = this.pose(this.state.index, inside, this.state.station, sway);
      if (still) {
        this.position.copy(ps.p);
        this.target.copy(ps.t);
      } else {
        const k = Math.min(1, dt * (inside || this.state.adjusted ? 6 : 1.5));
        this.position.lerp(ps.p, k);
        this.target.lerp(ps.t, k);
      }
    }
    const near = nearFor(this.position.distanceTo(this.target));
    if (camera.fov !== this.fov || Math.abs(camera.near - near) > 0.02) {
      camera.fov = this.fov;
      camera.near = near;
      camera.updateProjectionMatrix();
    }
    camera.position.copy(this.position);
    camera.lookAt(this.target);
  }
}
