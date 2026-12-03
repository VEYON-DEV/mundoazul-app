import { defineConfig } from 'vitest/config';

// Los tests viven en una carpeta test/ de cada paquete, fuera de src/.
export default defineConfig({
  // El tsconfig de la app móvil extiende el de Expo, que vite no resuelve: las pruebas usan el base.
  tsconfig: 'tsconfig.base.json',
  test: {
    include: ['packages/*/test/**/*.test.ts', 'apps/api/test/**/*.test.ts', 'apps/mobile/test/**/*.test.ts', 'apps/ops/test/**/*.test.ts'],
  },
});
