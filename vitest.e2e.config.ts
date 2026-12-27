/** The tests that drive the built site in a real browser: `npm run build`, then `npm run test:e2e`. */
import { defineConfig } from 'vitest/config';
import base from './vitest.config.ts';

export default defineConfig({
  ...base,
  test: { environment: 'node', include: ['tests/e2e/*.e2e.ts'], testTimeout: 60_000, hookTimeout: 30_000, maxWorkers: 4 },
});
