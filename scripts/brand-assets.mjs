/*
 * Marca de Mundo Azul: recursos de producción desde el renderer aprobado
 * (apps/mobile/src/features/brand). Determinista: librsvg rasteriza el SVG a
 * cada tamaño final e ImageMagick quita el alfa o pasa a WebP sin pérdida.
 *
 *   node scripts/brand-assets.mjs export    PNG y SVG en apps/mobile/assets/brand/ y su manifiesto
 *   node scripts/brand-assets.mjs android   iconos, splash y colores en apps/mobile/android/app/src/main/res/
 *   node scripts/brand-assets.mjs check     procedencia, recortes medidos por píxeles y manifiesto
 *
 * `android` solo reescribe los recursos de marca de un proyecto ya generado,
 * como lo haría `expo prebuild` con app.json: no toca manifiesto, Gradle ni Java.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as art from '../apps/mobile/src/features/brand/brand-art.ts';
import { renderFrame } from '../apps/mobile/src/features/brand/motion/scene.js';
import { FRAMES, HEIGHT, LAST, WIDTH } from '../apps/mobile/src/features/brand/motion/timeline.js';

const mobile = fileURLToPath(new URL('../apps/mobile/', import.meta.url));
const brandDir = join(mobile, 'assets/brand');
const motionDir = join(mobile, 'src/features/brand/motion');
const res = join(mobile, 'android/app/src/main/res');
const NAVY = art.BRAND_COLORS.navy;

const sha256 = (data) => createHash('sha256').update(data).digest('hex');
const write = (path, data) => {
  mkdirSync(join(path, '..'), { recursive: true });
  writeFileSync(path, data);
};

function run(cmd, args, input) {
  const out = spawnSync(cmd, args, { input, maxBuffer: 64 << 20 });
  if (out.status !== 0) throw new Error(`${cmd} falló: ${out.stderr}`);
  return out.stdout;
}

const raster = (svg, width, height = width) => run('rsvg-convert', ['--format=png', `--width=${width}`, `--height=${height}`], svg);
const STRIP = ['-strip', '-define', 'png:exclude-chunk=date,time'];
const opaque = (png) => run('convert', ['png:-', '-background', NAVY, '-alpha', 'remove', '-alpha', 'off', ...STRIP, 'png24:-'], png);
const clean = (png) => run('convert', ['png:-', ...STRIP, 'png32:-'], png);
const webp = (png) => run('convert', ['png:-', '-define', 'webp:lossless=true', '-strip', 'webp:-'], png);

/** Lo que app.json pide al splash y al icono adaptable: el script sigue esos valores. */
function appConfig() {
  const { expo } = JSON.parse(readFileSync(join(mobile, 'app.json'), 'utf8'));
  const splash = expo.plugins.find((p) => Array.isArray(p) && p[0] === 'expo-splash-screen')?.[1];
  if (!splash?.imageWidth || !splash.backgroundColor) throw new Error('app.json: falta imageWidth o backgroundColor en expo-splash-screen');
  return { splash, iconBackground: expo.android.adaptiveIcon.backgroundColor };
}

/** El núcleo centrado en el lienzo de 288 dp del splash de Android 12, como lo compone Expo. */
function splashCanvas(imageWidth) {
  const at = (288 - imageWidth) / 2;
  const core = art.coreSvg().replace('<svg ', `<svg x="${at}" y="${at}" width="${imageWidth}" height="${imageWidth}" `);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 288 288">${core}</svg>`;
}

/** El mismo SVG recortado al círculo inscrito: icono redondo antiguo y prueba del símbolo. */
function clipCircle(svg, radius) {
  const [x, y, w] = svg.match(/viewBox="([^"]+)"/)[1].split(' ').map(Number);
  const open = svg.indexOf('>') + 1;
  return `${svg.slice(0, open)}<clipPath id="redondo"><circle cx="${x + w / 2}" cy="${y + w / 2}" r="${radius ?? w / 2}"/></clipPath>`
    + `<g clip-path="url(#redondo)">${svg.slice(open, -'</svg>'.length)}</g></svg>`;
}

const icon = () => art.symbolSvg(art.ICON_HALF, true);
const foreground = () => art.symbolSvg(art.ADAPTIVE_HALF, false);
const monochrome = () => art.monochromeSvg(art.ADAPTIVE_HALF);
const lockup = () => art.lockupSvg();

const EXPORTS = {
  'icon.png': () => opaque(raster(icon(), 1024)),
  'icon-adaptive-foreground.png': () => clean(raster(foreground(), 1024)),
  'icon-monochrome.png': () => clean(raster(monochrome(), 1024)),
  'splash-core.png': () => clean(raster(art.coreSvg(), 512)),
  'favicon.png': () => opaque(raster(icon(), 48)),
  'logo-lockup.png': () => opaque(raster(lockup(), art.LOCKUP_BOX.width * 2, art.LOCKUP_BOX.height * 2)),
  'logo-lockup.svg': () => `${lockup()}\n`,
};

function exportAssets() {
  const files = {};
  for (const [name, make] of Object.entries(EXPORTS)) {
    const data = make();
    write(join(brandDir, name), data);
    files[name] = sha256(data);
  }
  const provenance = JSON.parse(readFileSync(join(motionDir, 'provenance.json'), 'utf8'));
  const manifest = {
    generator: 'node scripts/brand-assets.mjs export',
    renderer: { source: 'apps/mobile/src/features/brand', framesSha256: provenance.frames.sha256OfAllRenderFrameSvg },
    tools: { rsvg: String(run('rsvg-convert', ['--version'])).trim(), magick: String(run('convert', ['-version'])).split('\n')[0] },
    files,
  };
  write(join(brandDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`assets/brand: ${Object.keys(files).length} archivos y manifest.json`);
}

const DPI = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
const ADAPTIVE_XML = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/iconBackground"/>
    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
    <monochrome android:drawable="@mipmap/ic_launcher_monochrome"/>
</adaptive-icon>`;
const SPLASH_DRAWABLE_XML = `<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
  <item android:drawable="@color/splashscreen_background"/>
  <item>
    <bitmap android:gravity="center" android:src="@drawable/splashscreen_logo"/>
  </item>
</layer-list>
`;

function setColor(xml, name, value) {
  const tag = `<color name="${name}">${value}</color>`;
  const current = new RegExp(`<color name="${name}">[^<]*</color>`);
  return current.test(xml) ? xml.replace(current, tag) : xml.replace('</resources>', `  ${tag}\n</resources>`);
}

function syncAndroid() {
  if (!existsSync(res)) throw new Error(`No hay proyecto Android generado en ${res}`);
  const { splash, iconBackground } = appConfig();
  const svgs = { icon: icon(), round: clipCircle(icon()), foreground: foreground(), monochrome: monochrome(), splash: splashCanvas(splash.imageWidth) };
  for (const [dpi, k] of Object.entries(DPI)) {
    const mipmap = join(res, `mipmap-${dpi}`);
    write(join(mipmap, 'ic_launcher.webp'), webp(opaque(raster(svgs.icon, 48 * k))));
    write(join(mipmap, 'ic_launcher_round.webp'), webp(raster(svgs.round, 48 * k)));
    write(join(mipmap, 'ic_launcher_foreground.webp'), webp(raster(svgs.foreground, 108 * k)));
    write(join(mipmap, 'ic_launcher_monochrome.webp'), webp(raster(svgs.monochrome, 108 * k)));
    write(join(res, `drawable-${dpi}`, 'splashscreen_logo.png'), clean(raster(svgs.splash, 288 * k)));
  }
  write(join(res, 'mipmap-anydpi-v26/ic_launcher.xml'), ADAPTIVE_XML);
  write(join(res, 'mipmap-anydpi-v26/ic_launcher_round.xml'), ADAPTIVE_XML);
  // Con imagen de splash, Expo borra el drawable transparente y dibuja el núcleo en el fondo heredado.
  rmSync(join(res, 'drawable/splashscreen_logo.xml'), { force: true });
  write(join(res, 'drawable/ic_launcher_background.xml'), SPLASH_DRAWABLE_XML);
  const colorsPath = join(res, 'values/colors.xml');
  let colors = readFileSync(colorsPath, 'utf8');
  colors = setColor(colors, 'splashscreen_background', splash.backgroundColor);
  colors = setColor(colors, 'iconBackground', iconBackground);
  writeFileSync(colorsPath, colors);
  const styles = readFileSync(join(res, 'values/styles.xml'), 'utf8');
  if (!styles.includes('@drawable/splashscreen_logo')) console.warn('styles.xml no usa @drawable/splashscreen_logo: revisar Theme.App.SplashScreen');
  console.log(`android/res: iconos en ${Object.keys(DPI).length} densidades, núcleo de ${splash.imageWidth} dp, fondo ${splash.backgroundColor}`);
}

/** Caja del contenido distinto del fondo (x0, y0, x1, y1) o null si el fotograma está vacío. */
function contentBox(png) {
  const [w, h, x, y] = String(run('convert', ['png:-', '-fuzz', '1%', '-format', '%@', 'info:'], png)).split(/[x+]/).map(Number);
  return w && h ? [x, y, x + w, y + h] : null;
}

function check() {
  const failures = [];
  const expect = (ok, message) => { if (!ok) failures.push(message); };
  const provenance = JSON.parse(readFileSync(join(motionDir, 'provenance.json'), 'utf8'));
  for (const [file, hash] of Object.entries(provenance.files)) {
    expect(sha256(readFileSync(join(motionDir, file))) === hash, `motion/${file} ya no es la copia aprobada`);
  }
  const all = createHash('sha256');
  let union = null;
  for (let f = 0; f < FRAMES; f += 1) {
    const svg = renderFrame(f);
    all.update(svg);
    const box = contentBox(raster(svg, WIDTH, HEIGHT));
    if (box) union = union ? [Math.min(union[0], box[0]), Math.min(union[1], box[1]), Math.max(union[2], box[2]), Math.max(union[3], box[3])] : box;
  }
  expect(all.digest('hex') === provenance.frames.sha256OfAllRenderFrameSvg, 'renderFrame ya no produce los fotogramas aprobados');
  const inside = (box, b, margin) => box[0] >= b.x + margin && box[1] >= b.y + margin && box[2] <= b.x + b.width - margin && box[3] <= b.y + b.height - margin;
  expect(inside(union, art.STARTUP_BOX, 8), `la animación (${union}) se sale de STARTUP_BOX`);
  const final = contentBox(raster(renderFrame(LAST), WIDTH, HEIGHT));
  expect(inside(final, art.LOCKUP_BOX, 24), `el logo final (${final}) no cabe en LOCKUP_BOX con margen`);
  // Recortado a SYMBOL_RADIUS, el símbolo no pierde ni un píxel (ambos pasan por el mismo recorte).
  const dir = mkdtempSync(join(tmpdir(), 'marca-'));
  try {
    const symbol = art.symbolSvg(art.ADAPTIVE_HALF, false);
    writeFileSync(join(dir, 'a.png'), raster(clipCircle(symbol, art.ADAPTIVE_HALF * 4), 1160));
    writeFileSync(join(dir, 'b.png'), raster(clipCircle(symbol, art.SYMBOL_RADIUS), 1160));
    const diff = spawnSync('compare', ['-metric', 'AE', join(dir, 'a.png'), join(dir, 'b.png'), 'null:']);
    expect(String(diff.stderr).trim() === '0', `el símbolo se sale de SYMBOL_RADIUS (${String(diff.stderr).trim()} píxeles)`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  const manifest = JSON.parse(readFileSync(join(brandDir, 'manifest.json'), 'utf8'));
  for (const [file, hash] of Object.entries(manifest.files)) {
    expect(sha256(readFileSync(join(brandDir, file))) === hash, `assets/brand/${file} cambió a mano: correr export`);
  }
  console.log(`contenido de la animación: ${union}; logo final: ${final}`);
  if (failures.length) throw new Error(failures.join('\n'));
  console.log('marca: procedencia, recortes y manifiesto correctos');
}

const commands = { export: exportAssets, android: syncAndroid, check };
const command = commands[process.argv[2]];
if (!command) throw new Error('Uso: node scripts/brand-assets.mjs export|android|check');
command();
