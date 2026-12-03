import { AVATAR_RENDERER_VERSION } from '@mundoazul/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PROPORCION } from '../src/world/escena-encuadres';
import { escenaKey, escenaSize } from '../src/world/escena-modelo';
import type { PreviewSource } from '../src/lib/previews/types';

const disk = vi.hoisted(() => ({
  files: new Map<string, number>(),
  directories: new Set<string>(),
  render: vi.fn<(source: PreviewSource, destination?: string) => Promise<string>>(),
  close: vi.fn<() => Promise<void>>(),
  root: 'file:///app/cache',
}));

vi.mock('expo-file-system', () => {
  const join = (parent: string | { uri: string }, child?: string) =>
    (typeof parent === 'string' ? parent : parent.uri) + (child ? `/${child}` : '');
  class File {
    uri: string;
    constructor(parent: string | { uri: string }, child?: string) { this.uri = join(parent, child); }
    get exists() { return disk.files.has(this.uri); }
    get size() { return this.exists ? 100 : 0; }
    get name() { return this.uri.split('/').at(-1)!; }
    get modificationTime() { return disk.files.get(this.uri); }
    delete() { disk.files.delete(this.uri); }
  }
  class Directory {
    uri: string;
    constructor(parent: string | { uri: string }, child: string) { this.uri = join(parent, child); }
    get exists() { return disk.directories.has(this.uri); }
    create() { disk.directories.add(this.uri); }
    list() {
      return [...disk.files.keys()]
        .filter((uri) => uri.startsWith(`${this.uri}/`) && !uri.slice(this.uri.length + 1).includes('/'))
        .map((uri) => new File(uri));
    }
  }
  return { Directory, File, Paths: { cache: { uri: disk.root } } };
});

const avatar = 'a'.repeat(64);
const path = (key: string) => `${disk.root}/scene-previews/${key}.png`;
const header = escenaKey(avatar, 'ciudad', 'hoy');
const card = escenaKey(avatar, 'mente', 'carta');

function source(key: string, visible: boolean, soloContexto = false): PreviewSource {
  return { key, escena: { visible, soloContexto, persistir: true }, create: vi.fn() };
}

beforeEach(async () => {
  vi.resetModules();
  disk.files.clear();
  disk.directories.clear();
  disk.render.mockReset().mockImplementation(async (_source, destination) => {
    if (!destination) throw new Error('falta destino');
    disk.files.set(destination, Date.now());
    return destination;
  });
  disk.close.mockReset().mockResolvedValue(undefined);
  const { acquireSceneFile } = await import('../src/lib/previews/scene-files');
  vi.doMock('../src/lib/previews/renderer', () => ({
    acquireSceneFile,
    renderPreview: disk.render,
    closePreviewRenderer: disk.close,
    removePreview: vi.fn(),
  }));
});

afterEach(() => {
  vi.doUnmock('../src/lib/previews/renderer');
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('capturas de escena', () => {
  it('incluye la versión, el avatar, el uso, la isla y los píxeles en el nombre', async () => {
    const { scenePreviewFilename } = await import('../src/lib/previews/scene-files');
    const size = { width: 900, height: 520 };
    const key = escenaKey(avatar, 'mente', 'carta', size);
    expect(scenePreviewFilename(key)).toBe(`escena-v2.${AVATAR_RENDERER_VERSION}.${avatar}.mente.carta.900x520.png`);
    expect(key).not.toBe(escenaKey(avatar, 'vida', 'carta', size));
    expect(key).not.toBe(escenaKey(avatar, 'mente', 'isla', size));
    expect(key).not.toBe(escenaKey('b'.repeat(64), 'mente', 'carta', size));
    expect(key).not.toBe(escenaKey(avatar, 'mente', 'carta', { ...size, height: 521 }));
    expect(scenePreviewFilename(escenaKey('../otro-archivo', 'mente', 'carta', size))).toBeNull();
  });

  it('usa la proporción medida y escala a la densidad con el techo del equipo', () => {
    expect(escenaSize('carta', { width: 200, height: 120 }, 3)).toEqual({ width: 600, height: 360 });
    expect(escenaSize('hoy', { width: 360, height: 400 }, 3)).toEqual({ width: 972, height: 1080 });
    expect(escenaSize('hoy', { width: 360, height: 400 }, 3, true)).toEqual({ width: 648, height: 720 });
    for (const uso of Object.keys(PROPORCION) as (keyof typeof PROPORCION)[]) {
      const { w, h } = PROPORCION[uso];
      expect(escenaSize(uso)).toEqual({ width: w, height: h });
    }
  });

  it('devuelve un archivo de una apertura previa sin encolar ni renderizar', async () => {
    disk.files.set(path(header), 1);
    const { requestPreview } = await import('../src/lib/previews/shared-cache');
    const { escenaGl } = await import('../src/world/escena-gl');
    const lease = requestPreview(source(header, true));
    try {
      expect(lease.uri).toBe(path(header));
      expect(await lease.promise).toBe(path(header));
      expect(escenaGl.snapshot().captures).toBe(0);
      expect(disk.render).not.toHaveBeenCalled();
    } finally {
      lease.release();
    }
  });

  it('invalida el avatar y la versión antiguos, y deja los archivos ajenos y los que están en uso', async () => {
    vi.useFakeTimers();
    const { acquireSceneFile } = await import('../src/lib/previews/scene-files');
    const oldAvatar = escenaKey('b'.repeat(64), 'ciudad', 'hoy');
    const oldVersion = header.replace('escena-v2', 'escena-v1');
    const oldRenderer = header.replace(`.${AVATAR_RENDERER_VERSION}.`, '.person-v1.');
    const unrelated = [`${disk.root}/otra-cache/a.png`, `${disk.root}/scene-previews/otro.png`];
    for (const uri of [path(header), path(oldAvatar), path(oldVersion), path(oldRenderer), ...unrelated]) disk.files.set(uri, 1);
    const old = acquireSceneFile(oldAvatar)!;
    const current = acquireSceneFile(header)!;
    await vi.runOnlyPendingTimersAsync();
    expect([...disk.files.keys()]).toEqual([path(header), path(oldAvatar), ...unrelated]);
    old.release();
    await vi.runOnlyPendingTimersAsync();
    expect([...disk.files.keys()]).toEqual([path(header), ...unrelated]);
    current.release();
  });

  it('conserva hasta 48 archivos y desaloja los más viejos que ya no se muestran', async () => {
    vi.useFakeTimers();
    const { acquireSceneFile, SCENE_FILE_LIMIT } = await import('../src/lib/previews/scene-files');
    const keys = Array.from({ length: SCENE_FILE_LIMIT + 2 }, (_, i) => escenaKey(avatar, 'mente', 'carta', { width: i + 1, height: 100 }));
    keys.forEach((key, index) => disk.files.set(path(key), index));
    const pinned = acquireSceneFile(keys[0]!)!;
    await vi.runOnlyPendingTimersAsync();
    expect(disk.files.size).toBe(SCENE_FILE_LIMIT);
    expect([...disk.files.keys()]).toEqual([keys[0]!, ...keys.slice(3)].map(path));
    pinned.release();
  });

  it('prioriza la cabecera que llega después de la tarjeta y cierra GL entre capturas en gama baja', async () => {
    let idle: (() => void) | undefined;
    vi.stubGlobal('requestIdleCallback', (callback: () => void) => { idle = callback; });
    const { requestPreview } = await import('../src/lib/previews/shared-cache');
    const { escenaGl } = await import('../src/world/escena-gl');
    const below = requestPreview(source(card, false, true));
    const top = requestPreview(source(header, true, true));
    try {
      expect(await top.promise).toBe(path(header));
      expect(disk.render.mock.calls.map(([input]) => input.key)).toEqual([header]);
      expect(disk.close).toHaveBeenCalledOnce();
      expect(escenaGl.snapshot().captures).toBe(0);
      idle?.();
      expect(await below.promise).toBe(path(card));
      expect(disk.render.mock.calls.map(([input]) => input.key)).toEqual([header, card]);
      expect(disk.close).toHaveBeenCalledTimes(2);
    } finally {
      below.release();
      top.release();
    }
  });

  it('entrega las capturas lentas y en cola a las tarjetas abiertas con un solo render por clave', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('requestIdleCallback', (callback: () => void) => { callback(); });
    disk.render.mockImplementationOnce(async (_source, destination) => {
      await new Promise<void>((resolve) => { setTimeout(resolve, 43_000); });
      if (!destination) throw new Error('falta destino');
      disk.files.set(destination, Date.now());
      return destination;
    });
    const { requestPreview } = await import('../src/lib/previews/shared-cache');
    const other = escenaKey(avatar, 'vida', 'ancha');
    const first = requestPreview(source(card, false, true));
    const duplicate = requestPreview(source(card, false, true));
    const queued = requestPreview(source(other, false, true));
    const results = Promise.allSettled([first.promise, duplicate.promise, queued.promise]);
    try {
      expect(first.uri).toBeUndefined();
      await vi.advanceTimersByTimeAsync(0);
      await vi.advanceTimersByTimeAsync(12_001);
      expect(disk.render.mock.calls.map(([input]) => input.key)).toEqual([card]);
      expect(disk.files.size).toBe(0);

      await vi.advanceTimersByTimeAsync(31_000);
      expect(disk.files.has(path(card))).toBe(true);
      expect(await results).toEqual([
        { status: 'fulfilled', value: path(card) },
        { status: 'fulfilled', value: path(card) },
        { status: 'fulfilled', value: path(other) },
      ]);
      expect(disk.render.mock.calls.map(([input]) => input.key)).toEqual([card, other]);
    } finally {
      first.release();
      duplicate.release();
      queued.release();
    }
  });

  it('concede la escena viva normal aunque una tarjeta esté capturándose', async () => {
    vi.stubGlobal('requestIdleCallback', (callback: () => void) => { callback(); });
    let finish!: (uri: string) => void;
    disk.render.mockReturnValueOnce(new Promise<string>((resolve) => { finish = resolve; }));
    const { requestPreview } = await import('../src/lib/previews/shared-cache');
    const { escenaGl } = await import('../src/world/escena-gl');
    const below = requestPreview(source(card, false));
    await vi.waitFor(() => expect(disk.render).toHaveBeenCalledOnce());
    const owner = Symbol('Hoy');
    const releaseLive = escenaGl.claimLive(owner, true);
    try {
      expect(escenaGl.snapshot()).toMatchObject({ live: owner, captures: 1 });
      expect(escenaGl.claimLive(Symbol('otro'), true)).toBeNull();
      finish(path(card));
      expect(await below.promise).toBe(path(card));
      await vi.waitFor(() => expect(escenaGl.snapshot().captures).toBe(0));
      expect(escenaGl.snapshot().live).toBe(owner);
    } finally {
      finish(path(card));
      releaseLive?.();
      below.release();
    }
  });
});
