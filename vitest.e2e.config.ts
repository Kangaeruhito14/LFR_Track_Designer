/** The tests that drive the built site in a real browser: `npm run build`, then `npm run test:e2e`. */
import { defineConfig } from 'vitest/config';
import base from './vitest.config.ts';

/** A browser that is made slower for a test gets more time as well. */
const SLOW = Number(process.env.SLOW ?? 1);

export default defineConfig({
  ...base,
  test: { environment: 'node', include: ['tests/e2e/*.e2e.ts'], testTimeout: 60_000 * SLOW, hookTimeout: 30_000, maxWorkers: 4 },
});
