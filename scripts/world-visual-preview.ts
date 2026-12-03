/*
 * Vista previa de DESARROLLO del mundo 3D: revisa luz, cámara y geometría
 * reales (buildWorld + WorldController + world-render) en un navegador de
 * escritorio, sin sesión, micrófono ni API. No la usa la app.
 *
 *   npx tsx scripts/world-visual-preview.ts          arma output/world-preview-2026-10-26/viewer.js
 *   npx tsx scripts/world-visual-preview.ts --serve  la arma y la sirve en http://localhost:5178
 *                                                   (cada recarga vuelve a armar lo que cambió)
 *
 * Usa el esbuild que ya trae el repo; no instala nada. viewer.js es generado.
 */
import { build, context, type BuildOptions } from 'esbuild';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const dir = `${root}output/world-preview-2026-10-26`;
const port = Number(process.env.PORT ?? 5178);

const options: BuildOptions = {
  entryPoints: [`${dir}/viewer.ts`],
  outfile: `${dir}/viewer.js`,
  bundle: true,
  format: 'esm',
  target: 'es2022',
  sourcemap: true,
  logLevel: 'info',
  // Como Expo en la web: primero las variantes .web, el paquete compartido desde su fuente y una sola copia de three.
  resolveExtensions: ['.web.ts', '.web.tsx', '.ts', '.tsx', '.js', '.mjs'],
  alias: {
    '@mundoazul/shared': `${root}packages/shared/src/index.ts`,
    three: `${root}node_modules/three/build/three.module.js`,
  },
  define: { __DEV__: 'false', 'process.env.EXPO_PUBLIC_FORCE_HOUR': 'undefined' },
};

if (process.argv.includes('--serve')) {
  const ctx = await context(options);
  const { port: actual } = await ctx.serve({ servedir: dir, port, host: '127.0.0.1' });
  console.log(`Vista previa de desarrollo: http://127.0.0.1:${actual}/  (Ctrl+C para salir)`);
} else {
  await build(options);
}
