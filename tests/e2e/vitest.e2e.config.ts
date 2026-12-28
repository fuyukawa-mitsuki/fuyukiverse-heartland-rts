import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../..');

export default defineConfig({
  root: repoRoot,
  define: {
    __APP_VERSION__: JSON.stringify('1.2.1'),
    __APP_BUILD__: JSON.stringify(1),
  },
  test: {
    dir: 'tests/e2e',
    include: ['**/*.e2e.ts'],
    environment: 'node',
    testTimeout: 30000,
    hookTimeout: 15000,
  },
});
