import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
// La raíz no enlaza el paquete compartido: se usa su build, el mismo que leen la app y la API.
import {
  AVATAR_CATALOG_VERSION,
  AVATAR_FRAMING_VERSION,
  AVATAR_RENDERER_VERSION,
  type AvatarCatalogSheet,
  avatarConfigSchema,
  DEFAULT_AVATAR,
} from '../../packages/shared/dist/index.js';

/*
 * Genera las hojas del catálogo visual que el modelo mira para elegir piezas:
 * cada pieza dibujada con el personaje real (sin fotos de nadie y sin llamadas
 * remotas) en Chrome local con WebGL por software, con su alias encima.
 *
 *   node_modules/.bin/tsx tools/avatar-sheets/generate.ts [--chrome=/usr/bin/google-chrome] [--port=9446]
 *
 * Escribe apps/api/assets/avatar-catalog/<versión>/manifest.json y un .jpg por hoja.
 */

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '../..');
const out = path.join(repo, 'apps/api/assets/avatar-catalog', AVATAR_CATALOG_VERSION);
const arg = (name: string, fallback: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const CHROME = arg('chrome', '/usr/bin/google-chrome');
const PORT = Number(arg('port', '9446'));
/** Una celda con menos de esto de dibujo está vacía. */
const MIN_INK = 0.04;

interface Rendered extends AvatarCatalogSheet {
  width: number;
  height: number;
  inked: number[];
  jpeg: string;
}

async function bundle(): Promise<string> {
  const result = await build({
    entryPoints: [path.join(here, 'page.ts')],
    bundle: true,
    write: false,
    format: 'iife',
    platform: 'browser',
    target: 'chrome120',
    absWorkingDir: repo,
    nodePaths: [path.join(repo, 'apps/mobile/node_modules'), path.join(repo, 'node_modules')],
    define: { 'process.env.NODE_ENV': '"production"' },
    logLevel: 'warning',
  });
  return result.outputFiles[0]!.text;
}

/** Un cliente mínimo del protocolo de DevTools: un comando, una respuesta. */
async function devtools(port: number) {
  let url: string | undefined;
  for (let i = 0; i < 50 && !url; i++) {
    url = await fetch(`http://127.0.0.1:${port}/json/version`)
      .then((r) => r.json() as Promise<{ webSocketDebuggerUrl: string }>)
      .then((v) => v.webSocketDebuggerUrl)
      .catch(() => undefined);
    if (!url) await new Promise((r) => setTimeout(r, 200));
  }
  if (!url) throw new Error(`Chrome no respondió en el puerto ${port}.`);
  const socket = new WebSocket(url);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = reject;
  });
  let next = 0;
  const waiting = new Map<number, { resolve(v: unknown): void; reject(e: Error): void }>();
  socket.onmessage = (event) => {
    const message = JSON.parse(String(event.data)) as { id?: number; result?: unknown; error?: { message: string } };
    const wait = message.id === undefined ? undefined : waiting.get(message.id);
    if (!wait) return;
    waiting.delete(message.id!);
    if (message.error) wait.reject(new Error(message.error.message));
    else wait.resolve(message.result);
  };
  const send = <T>(method: string, params: object = {}, sessionId?: string) =>
    new Promise<T>((resolve, reject) => {
      const id = ++next;
      waiting.set(id, { resolve: resolve as (v: unknown) => void, reject });
      socket.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
    });
  const { targetId } = await send<{ targetId: string }>('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send<{ sessionId: string }>('Target.attachToTarget', { targetId, flatten: true });
  const evaluate = async <T>(expression: string): Promise<T> => {
    const r = await send<{ result: { value: T }; exceptionDetails?: { exception?: { description?: string }; text: string } }>(
      'Runtime.evaluate',
      { expression, awaitPromise: true, returnByValue: true },
      sessionId,
    );
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  return { evaluate, close: () => socket.close() };
}

async function main() {
  const script = await bundle();
  const profile = await mkdtemp(path.join(tmpdir(), 'avatar-sheets-'));
  const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-first-run', 'about:blank'], {
    stdio: 'ignore',
  });
  try {
    const page = await devtools(PORT);
    await page.evaluate(script);
    const count = await page.evaluate<number>('avatarSheets.count');
    await mkdir(out, { recursive: true });
    const sheets = [];
    let total = 0;
    for (let i = 0; i < count; i++) {
      const sheet = await page.evaluate<Rendered>(`avatarSheets.sheet(${i})`);
      const empty = sheet.cells.filter((_, k) => sheet.inked[k]! < MIN_INK).map((c) => c.alias);
      if (empty.length) throw new Error(`Celdas sin dibujo en ${sheet.id}: ${empty.join(', ')}`);
      const bytes = Buffer.from(sheet.jpeg.slice(sheet.jpeg.indexOf(',') + 1), 'base64');
      const file = `${sheet.id.toLowerCase()}.jpg`;
      await writeFile(path.join(out, file), bytes);
      total += bytes.length;
      const { id, field, view, cols, cells, width, height } = sheet;
      sheets.push({ id, field, view, cols, cells, file, sha256: createHash('sha256').update(bytes).digest('hex'), width, height });
      console.log(`${file}  ${width}x${height}  ${(bytes.length / 1024).toFixed(0)} KB  dibujo mínimo ${(Math.min(...sheet.inked) * 100).toFixed(1)}%`);
    }
    await page.evaluate('avatarSheets.close()');
    page.close();
    const manifest = {
      catalogVersion: AVATAR_CATALOG_VERSION,
      rendererVersion: AVATAR_RENDERER_VERSION,
      framingVersion: AVATAR_FRAMING_VERSION,
      baseConfig: avatarConfigSchema.parse(DEFAULT_AVATAR),
      sheets,
    };
    await writeFile(path.join(out, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
    console.log(`${sheets.length} hojas, ${(total / 1024 / 1024).toFixed(2)} MB en ${path.relative(repo, out)}`);
  } finally {
    // Chrome sigue escribiendo su perfil hasta salir: se espera antes de borrarlo.
    const closed = new Promise((resolve) => chrome.once('exit', resolve));
    chrome.kill();
    await closed;
    await rm(profile, { recursive: true, force: true });
  }
}

await main();
