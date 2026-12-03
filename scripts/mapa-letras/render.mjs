/*
 * Paisaje del mapa del Reino de las Letras: arma la escena (escena.html + las piezas reales del
 * mundo), la renderiza por trozos en un Chrome de escritorio y deja en la app:
 *   apps/mobile/assets/mapa-letras/<trozo>.webp      los trozos, de arriba (castillo) a abajo (inicio)
 *   apps/mobile/src/ui/mapa-letras/trozos.ts         su geometría y el centro de cada nivel (generado)
 *
 *   PLAYWRIGHT_CORE=/ruta/a/playwright-core/index.mjs node scripts/mapa-letras/render.mjs
 *
 * Necesita un Chrome con WebGL (CHROME, por defecto /usr/bin/google-chrome) y playwright-core,
 * que el repo no trae: se indica su ruta. Usa el esbuild del repo e ImageMagick para el WebP.
 * PX (por defecto 1080) es el ancho de cada trozo en píxeles. Es determinista: misma semilla.
 */
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const raiz = fileURLToPath(new URL('../../', import.meta.url));
const aqui = fileURLToPath(new URL('./', import.meta.url));
const PX = Number(process.env.PX ?? 1080);
if (!process.env.PLAYWRIGHT_CORE) throw new Error('Falta PLAYWRIGHT_CORE: la ruta al index.mjs de playwright-core.');
const { chromium } = await import(process.env.PLAYWRIGHT_CORE);

const tmp = mkdtempSync(join(tmpdir(), 'mapa-letras-'));
await build({
  entryPoints: [join(aqui, 'entrada.ts')],
  outfile: join(tmp, 'mz-mapa.js'),
  bundle: true,
  format: 'iife',
  target: 'es2022',
  nodePaths: [join(raiz, 'apps/mobile/node_modules')],
  logLevel: 'warning',
});
copyFileSync(join(aqui, 'escena.html'), join(tmp, 'escena.html'));

const tipos = { '.html': 'text/html', '.js': 'text/javascript' };
const servidor = createServer((req, res) => {
  try {
    const f = join(tmp, new URL(req.url, 'http://x').pathname.replace(/^\/+/, ''));
    const cuerpo = readFileSync(f);
    res.writeHead(200, { 'content-type': tipos[extname(f)] ?? 'application/octet-stream' }).end(cuerpo);
  } catch {
    res.writeHead(404).end();
  }
}).listen(0, '127.0.0.1');
await new Promise((r) => servidor.once('listening', r));
const puerto = servidor.address().port;

const navegador = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--use-angle=vulkan', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-features=Vulkan'] });
try {
  const p = await navegador.newPage({ viewport: { width: 800, height: 800 } });
  const errores = [];
  p.on('pageerror', (e) => errores.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('404')) errores.push(m.text()); });
  await p.goto(`http://127.0.0.1:${puerto}/escena.html?px=${PX}`);
  await p.waitForFunction(() => window.__ready || false, null, { timeout: 240000 });
  if (errores.length) throw new Error(`La escena avisó:\n${errores.join('\n')}`);

  const { INICIO, CIMA, L, CIELO } = await p.evaluate(() => window.LIMITES);
  const TROZOS = [['cima', -4 * L, -4 * L - CIMA], ['cielo', -3 * L, -4 * L], ['glaciar', -2 * L, -3 * L], ['volcan', -L, -2 * L], ['desierto', 0, -L], ['inicio', INICIO, 0]];
  const trozos = [];
  for (const [nombre, z0, z1] of TROZOS) {
    const r = await p.evaluate((o) => window.trozo(o), { z0, z1 });
    const png = join(tmp, `${nombre}.png`), webp = join(raiz, `apps/mobile/assets/mapa-letras/${nombre}.webp`);
    writeFileSync(png, Buffer.from(r.png.split(',')[1], 'base64'));
    const c = spawnSync('convert', [png, '-quality', '84', '-define', 'webp:method=6', webp], { stdio: 'inherit' });
    if (c.status !== 0) throw new Error(`ImageMagick no pudo convertir ${nombre}`);
    trozos.push({ nombre, alto: r.alto, puntos: r.puntos, kb: Math.round(statSync(webp).size / 1024) });
  }
  writeFileSync(join(raiz, 'apps/mobile/src/ui/mapa-letras/trozos.ts'), geometria(trozos, CIELO));
  console.log(trozos.map((t) => `${t.nombre}: ${t.alto}px, ${t.kb} KB`).join('\n'));
} finally {
  await navegador.close();
  servidor.close();
}

/** trozos.ts: todo en fracciones del ancho del mapa, para que encaje igual en cualquier pantalla. */
function geometria(trozos, cielo) {
  const f = (v) => (v / PX).toFixed(4);
  const desde = {};
  let y = 0;
  for (const t of trozos) { desde[t.nombre] = y; y += t.alto; }
  const centros = Array.from({ length: trozos[0].puntos.length }, (_, i) => {
    const t = trozos.find((q) => q.puntos[i][1] >= 0 && q.puntos[i][1] < q.alto);
    if (!t) throw new Error(`El nivel ${i + 1} no cae en ningún trozo`);
    return [t.puntos[i][0], desde[t.nombre] + t.puntos[i][1]];
  });
  const filas = [];
  for (let i = 0; i < centros.length; i += 4) filas.push(`  ${centros.slice(i, i + 4).map(([x, yy]) => `[${f(x)}, ${f(yy)}],`).join(' ')}`);
  return `/*
 * Geometría del mapa del Reino de las Letras. GENERADO por scripts/mapa-letras/render.mjs:
 * no se edita a mano. Todo va en fracciones del ancho del mapa (1 = ancho de la pantalla), así
 * encaja igual en cualquier teléfono. Los trozos se apilan de arriba (el castillo) hacia abajo (el inicio).
 */

export const CIELO_MAPA = '${cielo}';

export const TROZOS_MAPA = [
${trozos.map((t) => `  { nombre: '${t.nombre}', alto: ${f(t.alto)}, fuente: require('../../../assets/mapa-letras/${t.nombre}.webp') as number },`).join('\n')}
] as const;

export const ALTO_MAPA = ${f(y)};

/** Dónde está cada trozo (borde de arriba), en fracciones del ancho. */
export const DESDE_TROZO = {
${trozos.map((t) => `  ${t.nombre}: ${f(desde[t.nombre])},`).join('\n')}
} as const;

/** Centro de la ficha de cada nivel, del 1 al ${centros.length}, en fracciones del ancho. */
export const PUNTOS_NIVEL: readonly (readonly [number, number])[] = [
${filas.join('\n')}
];
`;
}
