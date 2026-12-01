import { defineConfig } from 'vitest/config';

// Unit tests cover the pure logic: sync merge, schema validation, budget math, TCGdex parsing and keyword search,
// and the monthly report. UI flows are covered by the Playwright suite in tests/e2e.
export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
    restoreMocks: true,
  },
});
