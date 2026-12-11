import { defineConfig } from 'vitest/config'

// The oracle files only (*.oracle.ts), apart from the unit suite; run them through oracle-gaps
export default defineConfig({
  test: { include: ['src/**/*.oracle.ts'], env: { TZ: 'UTC' } },
})
