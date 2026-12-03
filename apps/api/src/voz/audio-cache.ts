import { randomUUID } from 'node:crypto';
import { mkdir, readdir, readFile, rename, rm, stat, utimes, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

/*
 * Caché de audios en disco con tope de tamaño. Se borra primero lo que hace más
 * tiempo no se pide (LRU). El índice vive en memoria (clave → bytes, en orden de
 * uso) y se arma una sola vez leyendo la carpeta, así que no se recorre el disco
 * en cada pedido. Las claves son hashes sha256: seguras como nombre de archivo.
 */
export class AudioCache {
  private readonly index = new Map<string, number>();
  private total = 0;
  private ready: Promise<void> | null = null;

  constructor(
    private readonly dir: string,
    private readonly maxBytes: number,
  ) {}

  get size(): number {
    return this.total;
  }

  async get(key: string): Promise<Buffer | null> {
    await this.load();
    if (!this.index.has(key)) return null;
    const file = this.file(key);
    try {
      const data = await readFile(file);
      this.touch(key, data.length);
      const now = new Date();
      void utimes(file, now, now).catch(() => {}); // para que el orden sobreviva a un reinicio
      return data;
    } catch {
      this.forget(key);
      return null;
    }
  }

  async put(key: string, data: Buffer): Promise<void> {
    await this.load();
    // Se escribe aparte y se renombra: nunca queda un MP3 a medias con el nombre final.
    const tmp = `${this.file(key)}.${randomUUID()}.tmp`;
    try {
      await writeFile(tmp, data);
      await rename(tmp, this.file(key));
    } catch (e) {
      await rm(tmp, { force: true }).catch(() => {});
      throw e;
    }
    this.touch(key, data.length);
    await this.evict();
  }

  private file(key: string) {
    return join(this.dir, `${key}.mp3`);
  }

  /** Marca la clave como la más reciente (la mueve al final del índice). */
  private touch(key: string, bytes: number) {
    this.forget(key);
    this.index.set(key, bytes);
    this.total += bytes;
  }

  private forget(key: string) {
    const bytes = this.index.get(key);
    if (bytes === undefined) return;
    this.index.delete(key);
    this.total -= bytes;
  }

  private load(): Promise<void> {
    this.ready ??= (async () => {
      await mkdir(this.dir, { recursive: true });
      const found: { key: string; bytes: number; at: number }[] = [];
      for (const name of await readdir(this.dir)) {
        const path = join(this.dir, name);
        if (name.endsWith('.tmp')) {
          await rm(path, { force: true }).catch(() => {}); // restos de un corte a medias
          continue;
        }
        if (!name.endsWith('.mp3')) continue;
        const info = await stat(path).catch(() => null);
        if (info?.isFile()) found.push({ key: name.slice(0, -4), bytes: info.size, at: info.mtimeMs });
      }
      found.sort((a, b) => a.at - b.at);
      for (const f of found) this.touch(f.key, f.bytes);
      await this.evict();
    })();
    return this.ready;
  }

  /** Al pasar el tope se baja al 90 % para no borrar en cada escritura. */
  private async evict() {
    if (this.total <= this.maxBytes) return;
    const target = this.maxBytes * 0.9;
    for (const [key] of this.index) {
      if (this.total <= target) break;
      this.forget(key);
      await rm(this.file(key), { force: true }).catch(() => {});
    }
  }
}
