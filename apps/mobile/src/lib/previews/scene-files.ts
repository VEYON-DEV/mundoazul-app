import { Directory, File, Paths } from 'expo-file-system';
import type { SceneFileLease } from './types';

export const SCENE_FILE_LIMIT = 48;
const SCENE_KEY = /^(escena-v\d+\.[\w~-]+\.[a-f0-9]{64})\.[\w~-]+\.[\w~-]+\.[1-9]\d*x[1-9]\d*$/;
let directory: Directory | undefined;
let currentScope: string | undefined;
let pruneQueued = false;
let overLimit = false;
const pins = new Map<string, number>();

export function scenePreviewFilename(key: string): string | null {
  return SCENE_KEY.test(key) ? `${key}.png` : null;
}

function sceneDirectory(): Directory {
  if (directory?.exists) return directory;
  const own = new Directory(Paths.cache, 'scene-previews');
  own.create({ idempotent: true, intermediates: true });
  return directory = own;
}

export function acquireSceneFile(key: string): SceneFileLease | null {
  const filename = scenePreviewFilename(key);
  const scope = SCENE_KEY.exec(key)?.[1];
  if (!filename || !scope) return null;
  try {
    const file = new File(sceneDirectory(), filename);
    const uri = file.exists && file.size > 0 ? file.uri : null;
    pins.set(filename, (pins.get(filename) ?? 0) + 1);
    if (scope !== currentScope) {
      currentScope = scope;
      scheduleSceneCleanup();
    }
    let released = false;
    return {
      uri,
      destination: file.uri,
      release() {
        if (released) return;
        released = true;
        const count = pins.get(filename) ?? 1;
        if (count > 1) {
          pins.set(filename, count - 1);
          return;
        }
        pins.delete(filename);
        if (scope !== currentScope || overLimit) scheduleSceneCleanup();
      },
    };
  } catch {
    // If the OS reclaims the directory, this request can still use a temporary file.
    return null;
  }
}

export function scheduleSceneCleanup() {
  if (pruneQueued) return;
  pruneQueued = true;
  setTimeout(() => {
    pruneQueued = false;
    try {
      pruneSceneFiles();
    } catch {
      // Reclamation and filesystem failures are recoverable cache misses.
    }
  }, 0);
}

function pruneSceneFiles() {
  if (!directory?.exists) return;
  const files: File[] = [];
  for (const entry of directory.list()) {
    if (!(entry instanceof File) || !entry.name.endsWith('.png')) continue;
    const scope = SCENE_KEY.exec(entry.name.slice(0, -4))?.[1];
    if (!scope) continue;
    if (scope !== currentScope && !pins.has(entry.name) && tryDelete(entry)) continue;
    files.push(entry);
  }
  let remaining = files.length;
  if (remaining > SCENE_FILE_LIMIT) {
    const oldest = files.map((file) => ({ file, time: file.modificationTime ?? 0 }));
    oldest.sort((a, b) => a.time - b.time);
    for (const { file } of oldest) {
      if (remaining <= SCENE_FILE_LIMIT) break;
      if (!pins.has(file.name) && tryDelete(file)) remaining--;
    }
  }
  overLimit = remaining > SCENE_FILE_LIMIT;
}

function tryDelete(file: File): boolean {
  try {
    file.delete();
    return true;
  } catch {
    return false;
  }
}
