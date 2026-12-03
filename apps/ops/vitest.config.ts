import { defineConfig } from 'vitest/config';
import { sharedAlias } from './vite.config.js';

export default defineConfig({
  oxc: { jsx: { runtime: 'automatic', importSource: 'react' } },
  resolve: { alias: sharedAlias },
  test: { include: ['test/**/*.test.ts'], environment: 'node' },
});
