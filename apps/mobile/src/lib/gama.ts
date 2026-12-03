import { File } from 'expo-file-system';
import { Platform } from 'react-native';

const LIMITE_KIB = 3 * 1024 * 1024;
let gamaBaja: boolean | undefined;

export function esGamaBaja(): boolean {
  if (Platform.OS !== 'android') return false;
  return gamaBaja ??= memoriaAndroidBaja();
}

function memoriaAndroidBaja(): boolean {
  try {
    const info = new File('file:///proc/meminfo').textSync();
    const total = Number(/^MemTotal:[ \t]+(\d+)[ \t]+kB\b/m.exec(info)?.[1]);
    if (Number.isFinite(total) && total > 0) return total < LIMITE_KIB;
  } catch {
    // Algunos dispositivos restringen el acceso a procfs.
  }
  return true;
}
