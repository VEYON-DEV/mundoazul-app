export interface MusicPlayer { loop: boolean; volume: number; play(): void; pause(): void; remove(): void }
export type MusicDucking = boolean | 'speech';
interface Request { scene: string; ducked: MusicDucking; order: number }

/** Un solo reproductor: una limpieza tardía nunca apaga la escena nueva. */
export class SceneMusicBus {
  private requests = new Map<string, Request>();
  private order = 0;
  private current: { scene: string; player: MusicPlayer } | null = null;
  private fade: ReturnType<typeof setInterval> | null = null;
  constructor(private readonly create: (scene: string) => MusicPlayer) {}

  request(owner: string, scene: string, ducked: MusicDucking): void {
    const old = this.requests.get(owner);
    this.requests.set(owner, { scene, ducked, order: old?.scene === scene ? old.order : ++this.order });
    this.sync();
  }
  release(owner: string): void { this.requests.delete(owner); this.sync(); }

  private sync(): void {
    const selected = [...this.requests.values()].sort((a, b) => b.order - a.order)[0];
    if (!selected) { this.close(); return; }
    if (this.current?.scene !== selected.scene) {
      this.close();
      try {
        const player = this.create(selected.scene);
        this.current = { scene: selected.scene, player };
        player.loop = true;
        player.volume = 0;
        player.play();
      } catch { this.close(); return; }
    }
    const target = selected.ducked === 'speech' ? 0.05 : selected.ducked ? 0 : 0.08;
    this.ramp(target, selected.ducked === true ? 120 : 500);
  }
  private ramp(target: number, ms: number): void {
    if (this.fade) clearInterval(this.fade);
    this.fade = null;
    const current = this.current;
    if (!current || current.player.volume === target) return;
    const start = current.player.volume;
    let elapsed = 0;
    this.fade = setInterval(() => {
      elapsed += 40;
      if (this.current !== current) return;
      try { current.player.volume = start + (target - start) * Math.min(1, elapsed / ms); }
      catch { this.close(); return; }
      if (elapsed >= ms && this.fade) { clearInterval(this.fade); this.fade = null; }
    }, 40);
  }
  private close(): void {
    if (this.fade) clearInterval(this.fade);
    this.fade = null;
    const old = this.current;
    this.current = null;
    try { old?.player.pause(); } catch { /* Puede haberlo liberado Android. */ }
    try { old?.player.remove(); } catch { /* Limpieza idempotente. */ }
  }
}
