import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

// Los tipos y esquemas compartidos se leen desde su fuente: Ops no depende de compilar packages/shared antes.
export const sharedAlias = { '@mundoazul/shared': fileURLToPath(new URL('../../packages/shared/src/index.ts', import.meta.url)) };

export default defineConfig({
  oxc: { jsx: { runtime: 'automatic', importSource: 'react' } },
  resolve: { alias: sharedAlias },
  server: {
    host: '127.0.0.1',
    port: 5174,
    strictPort: true,
    // OPS_API_PROXY solo existe para apuntar al adaptador simulado de desarrollo (dev/mock-api.mjs).
    proxy: { '/api': { target: process.env.OPS_API_PROXY ?? 'http://127.0.0.1:3000' } },
  },
  build: { target: 'es2023', sourcemap: true },
});
